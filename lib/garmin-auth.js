"use strict";
// Shared access gate for this single-user CoachMlayu deployment.
// Never expose Garmin credentials or private training data through public API routes.
const crypto = require("crypto");

function requireAccess(req, res) {
  const expected = String(process.env.COACHMLAYU_ACCESS_CODE || "");
  if (!expected || expected.length < 20) {
    res.status(503).json({
      ok: false,
      error: "Akses CoachMlayu belum dikonfigurasi. Tambahkan COACHMLAYU_ACCESS_CODE (minimal 20 karakter) di Vercel."
    });
    return false;
  }
  const header = String((req.headers && req.headers.authorization) || "");
  const match = header.match(/^Bearer\s+(.+)$/i);
  const supplied = match ? match[1] : "";
  const a = Buffer.from(supplied, "utf8");
  const b = Buffer.from(expected, "utf8");
  const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!valid) {
    res.status(401).json({
      ok: false,
      error: "Akses CoachMlayu belum terverifikasi. Masukkan kode akses pada tab Profil."
    });
    return false;
  }
  return true;
}

module.exports = { requireAccess };
