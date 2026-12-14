/**
 * TatoCine · api/errlog.js — registro de errores de la app (función de Vercel, 7 dic 2026).
 * Recibe un error compacto (POST JSON ≤ 2 KB, solo desde las direcciones de TatoCine) y lo guarda como un archivo diminuto en Vercel Blob:
 *   errores/AAAA-MM-DD/<id>-<aleatorio>.json      (se ven en Vercel → Storage → Blob → Browser)
 * Liviano: el cliente manda cada error distinto como mucho una vez al día por dispositivo y máx. 5 por sesión.
 * Sin datos personales: no se guarda la IP ni nada que identifique a la persona.
 * Requisito (una vez): en Vercel → Storage → Create → Blob, y conectarlo a este proyecto (crea BLOB_READ_WRITE_TOKEN).
 * Sin ese token responde 204 y no hace nada (la app nunca se entera ni se rompe).
 */
const { put } = require("@vercel/blob");

const clip = (v, n) => String(v == null ? "" : v).slice(0, n);
const MAX = 2048;
// 14 dic 2026 (SEC-1): solo se aceptan envíos desde las direcciones de TatoCine (o desde el mismo sitio que recibe la petición).
const ORIGINS = ["https://tatocine.vercel.app", "https://tatocine.bid", "https://www.tatocine.bid", "https://tatocine.de-rivasherrera.workers.dev",
  "https://tatocine.pages.dev", "https://appassets.androidplatform.net"];
function originOk(origin, host) {
  if (!origin) return false;
  if (ORIGINS.includes(origin) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return true;
  try { return !!host && new URL(origin).host === String(host).toLowerCase(); } catch (e) { return false; }
}

module.exports = async (req, res) => {
  if (req.method !== "POST") { res.status(405).end(); return; }
  if (!originOk(req.headers.origin, req.headers.host)) { res.status(403).end(); return; }
  if (Number(req.headers["content-length"] || 0) > MAX) { res.status(413).end(); return; }   // antes de leer el cuerpo
  if (!process.env.BLOB_READ_WRITE_TOKEN) { res.status(204).end(); return; }
  try {
    let b = req.body;
    if (typeof b === "string") { if (b.length > MAX) { res.status(413).end(); return; } b = JSON.parse(b); }
    else if (b && typeof b === "object" && JSON.stringify(b).length > MAX) { res.status(413).end(); return; }   // también si Vercel ya lo convirtió en JSON
    if (!b || typeof b !== "object" || !b.m) { res.status(400).end(); return; }
    const id = clip(b.id, 16).replace(/[^a-z0-9]/gi, "") || "x";
    const day = new Date().toISOString().slice(0, 10);
    const rec = {
      t: new Date().toISOString(), k: clip(b.k, 12), m: clip(b.m, 300), w: clip(b.w, 120), v: clip(b.v, 24),
      lang: clip(b.lang, 12), ua: clip(b.ua, 160), tv: !!b.tv,
    };
    await put(`errores/${day}/${id}.json`, JSON.stringify(rec), { access: "public", addRandomSuffix: true, contentType: "application/json" });
    res.status(204).end();
  } catch (e) {
    res.status(204).end();                                 // nunca se le devuelve un error a la app
  }
};
