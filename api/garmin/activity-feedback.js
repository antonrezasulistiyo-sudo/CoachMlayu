// Read Garmin's saved activity self-evaluation (read-only).
// The Personal API key and bearer token never leave this serverless function.
const BASE = "https://personal.connectapi.garmin.com";
const { requireAccess } = require("../../lib/garmin-auth");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!requireAccess(req, res)) return;
  const key = process.env.GARMIN_PERSONAL_API_KEY;
  if (!key || !key.trim()) {
    return res.status(503).json({ ok: false, error: "GARMIN_PERSONAL_API_KEY tidak tersedia di backend." });
  }

  const raw = req.query.ids;
  const ids = (Array.isArray(raw) ? raw : String(raw || "").split(","))
    .map(v => String(v).trim())
    .filter(v => /^\d{1,20}$/.test(v))
    .filter((v, i, a) => a.indexOf(v) === i)
    .slice(0, 8);
  if (!ids.length) {
    return res.status(400).json({ ok: false, error: "Parameter ids wajib berisi ID aktivitas Garmin." });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const tokenResponse = await fetch(
      BASE + "/personalapitoken-service/personal-api/personal-api-key/token",
      {
        method: "POST",
        headers: { Authorization: "ApiKey " + key.trim(), Accept: "*/*" },
        signal: controller.signal
      }
    );
    if (!tokenResponse.ok) {
      return res.status(tokenResponse.status === 401 ? 401 : 502).json({
        ok: false, error: "Garmin gagal menerbitkan access token (HTTP " + tokenResponse.status + ")."
      });
    }
    const token = (await tokenResponse.text()).trim();
    if (!token) return res.status(502).json({ ok: false, error: "Garmin mengembalikan token kosong." });

    const headers = { Authorization: "Bearer " + token, Accept: "*/*" };
    const details = {};
    // Keep concurrency deliberately low to avoid unnecessary Garmin API traffic.
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      try {
        const response = await fetch(BASE + "/activity-service/activity/" + id, {
          headers, signal: controller.signal
        });
        if (!response.ok) {
          details[id] = { available: false, status: response.status };
          continue;
        }
        const body = await response.json();
        const summary = body && body.summaryDTO ? body.summaryDTO : {};
        const rawRpe = summary.directWorkoutRpe;
        const rawFeel = summary.directWorkoutFeel;
        const numericRpe = rawRpe === null || rawRpe === undefined || rawRpe === ""
          ? null : Number(rawRpe);
        const rpe = numericRpe !== null && Number.isFinite(numericRpe)
          ? Math.max(0, Math.min(10, numericRpe > 10 ? numericRpe / 10 : numericRpe))
          : null;
        const feelMap = {
          0: "Sangat lemah",
          25: "Lemah",
          50: "Normal",
          75: "Kuat",
          100: "Sangat kuat"
        };
        const feelNumber = rawFeel === null || rawFeel === undefined || rawFeel === ""
          ? null : Number(rawFeel);
        details[id] = {
          available: true,
          rpe: rpe,
          feeling: feelNumber !== null && Number.isFinite(feelNumber)
            ? (feelMap[feelNumber] || null) : null,
          feelingValue: feelNumber !== null && Number.isFinite(feelNumber) ? feelNumber : null,
          evaluated: rpe !== null || (feelNumber !== null && Number.isFinite(feelNumber))
        };
      } catch (error) {
        details[id] = { available: false, error: error && error.name === "AbortError" ? "timeout" : "request_failed" };
        if (error && error.name === "AbortError") throw error;
      }
    }
    return res.status(200).json({
      ok: true,
      count: ids.length,
      details,
      fetchedAt: new Date().toISOString()
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      error: error && error.name === "AbortError"
        ? "Permintaan detail aktivitas Garmin timeout."
        : "Tidak dapat membaca evaluasi aktivitas Garmin."
    });
  } finally {
    clearTimeout(timeout);
  }
};
