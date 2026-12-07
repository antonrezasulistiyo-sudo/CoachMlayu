// Vercel serverless function: validates the Garmin Personal API key without exposing it to the browser.
const GARMIN_BASE = "https://personal.connectapi.garmin.com";
const { requireAccess } = require("../../lib/garmin-auth");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  if (!requireAccess(req, res)) return;
  const apiKey = process.env.GARMIN_PERSONAL_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    // Safe runtime diagnostics: never return the secret or its contents.
    return res.status(503).json({
      ok: false,
      error: "GARMIN_PERSONAL_API_KEY tidak terbaca oleh fungsi ini.",
      diagnostic: {
        environment: process.env.VERCEL_ENV || "unknown",
        branch: process.env.VERCEL_GIT_COMMIT_REF || "unknown",
        deploymentHost: process.env.VERCEL_URL || "unknown",
        variablePresent: false
      }
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const tokenResponse = await fetch(
      GARMIN_BASE + "/personalapitoken-service/personal-api/personal-api-key/token",
      {
        method: "POST",
        headers: { Authorization: "ApiKey " + apiKey.trim(), Accept: "*/*" },
        signal: controller.signal
      }
    );

    if (!tokenResponse.ok) {
      return res.status(tokenResponse.status === 401 ? 401 : 502).json({
        ok: false,
        error: tokenResponse.status === 401
          ? "Garmin menolak API Key. Periksa key atau masa berlakunya."
          : "Garmin gagal menerbitkan access token (HTTP " + tokenResponse.status + ")."
      });
    }

    const accessToken = (await tokenResponse.text()).trim();
    if (!accessToken) {
      return res.status(502).json({ ok: false, error: "Garmin mengembalikan token kosong." });
    }

    const typesResponse = await fetch(
      GARMIN_BASE + "/activity-service/activity/activityTypes/simple",
      {
        method: "GET",
        headers: { Authorization: "Bearer " + accessToken, Accept: "*/*" },
        signal: controller.signal
      }
    );

    if (!typesResponse.ok) {
      return res.status(502).json({
        ok: false,
        error: "Token berhasil dibuat, tetapi akses data aktivitas gagal (HTTP " + typesResponse.status + ")."
      });
    }

    const activityTypes = await typesResponse.json();
    const count = Array.isArray(activityTypes) ? activityTypes.length : undefined;
    return res.status(200).json({
      ok: true,
      connected: true,
      message: "Autentikasi berhasil dan Garmin mengizinkan pembacaan data aktivitas.",
      activityTypesCount: count,
      checkedAt: new Date().toISOString()
    });
  } catch (error) {
    const timedOut = error && error.name === "AbortError";
    return res.status(502).json({
      ok: false,
      error: timedOut ? "Koneksi ke Garmin timeout. Coba lagi." : "Tidak dapat menghubungi Garmin dari backend."
    });
  } finally {
    clearTimeout(timeout);
  }
};
