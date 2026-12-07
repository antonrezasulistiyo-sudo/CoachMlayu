// Fetch the authenticated user's configured Garmin heart-rate zones.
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
  if (!key || !key.trim()) return res.status(503).json({ ok:false, error:"GARMIN_PERSONAL_API_KEY tidak tersedia di backend." });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const tokenRes = await fetch(BASE + "/personalapitoken-service/personal-api/personal-api-key/token", {
      method:"POST", headers:{ Authorization:"ApiKey " + key.trim(), Accept:"*/*" }, signal:controller.signal
    });
    if (!tokenRes.ok) return res.status(502).json({ok:false,error:"Garmin gagal menerbitkan access token (HTTP "+tokenRes.status+")."});
    const token = (await tokenRes.text()).trim();
    if (!token) return res.status(502).json({ok:false,error:"Garmin mengembalikan token kosong."});
    const dataRes = await fetch(BASE + "/biometric-service/heartRateZones/v2", {
      headers:{ Authorization:"Bearer "+token, Accept:"*/*" }, signal:controller.signal
    });
    if (!dataRes.ok) return res.status(502).json({ok:false,error:"Garmin gagal mengirim pengaturan zona HR (HTTP "+dataRes.status+")."});
    const zones = await dataRes.json();
    return res.status(200).json({ok:true,fetchedAt:new Date().toISOString(),zones});
  } catch (err) {
    return res.status(502).json({ok:false,error:err && err.name==="AbortError" ? "Permintaan Garmin timeout." : "Tidak dapat mengambil zona HR Garmin."});
  } finally { clearTimeout(timeout); }
};
