// Read-only Garmin activity sync. Personal API key and bearer token stay server-side.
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
    return res.status(503).json({ ok: false, error: "GARMIN_PERSONAL_API_KEY tidak terbaca oleh backend." });
  }
  const rawDays = Number(req.query.days || 90);
  const days = Number.isFinite(rawDays) ? Math.max(7, Math.min(365, Math.floor(rawDays))) : 90;
  const rawLimit = Number(req.query.limit || 100);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 100;
  const end = new Date();
  const start = new Date(end.getTime() - days * 86400000);
  const iso = d => d.toISOString().slice(0, 10);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const tokenRes = await fetch(BASE + "/personalapitoken-service/personal-api/personal-api-key/token", {
      method: "POST",
      headers: { Authorization: "ApiKey " + key.trim(), Accept: "*/*" },
      signal: controller.signal
    });
    if (!tokenRes.ok) {
      return res.status(tokenRes.status === 401 ? 401 : 502).json({
        ok: false, error: "Garmin gagal menerbitkan access token (HTTP " + tokenRes.status + ")."
      });
    }
    const token = (await tokenRes.text()).trim();
    if (!token) return res.status(502).json({ ok: false, error: "Garmin mengembalikan token kosong." });
    const url = new URL(BASE + "/activitylist-service/activities/search/activities");
    url.searchParams.set("start", "0");
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("startDate", iso(start));
    url.searchParams.set("endDate", iso(end));
    const dataRes = await fetch(url.toString(), {
      headers: { Authorization: "Bearer " + token, Accept: "*/*" },
      signal: controller.signal
    });
    if (!dataRes.ok) {
      return res.status(502).json({
        ok: false, error: "Garmin gagal mengirim riwayat aktivitas (HTTP " + dataRes.status + ")."
      });
    }
    const payload = await dataRes.json();
    const activities = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.activities) ? payload.activities : []);
    return res.status(200).json({
      ok: true, days, count: activities.length, fetchedAt: new Date().toISOString(),
      activities
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: err && err.name === "AbortError" ? "Permintaan ke Garmin timeout. Coba lagi." : "Tidak dapat mengambil riwayat aktivitas Garmin."
    });
  } finally {
    clearTimeout(timeout);
  }
};
