/**
 * TatoCine · api/errlog.js — registro de errores de la app (función de Vercel, 7 dic 2026).
 * Recibe un error compacto (POST JSON ≤ 2 KB) y lo guarda como un archivo diminuto en Vercel Blob:
 *   errores/AAAA-MM-DD/<id>-<aleatorio>.json      (se ven en Vercel → Storage → Blob → Browser)
 * Liviano: el cliente manda cada error distinto como mucho una vez al día por dispositivo y máx. 5 por sesión.
 * Sin datos personales: no se guarda la IP ni nada que identifique a la persona.
 * Requisito (una vez): en Vercel → Storage → Create → Blob, y conectarlo a este proyecto (crea BLOB_READ_WRITE_TOKEN).
 * Sin ese token responde 204 y no hace nada (la app nunca se entera ni se rompe).
 */
const { put } = require("@vercel/blob");

const clip = (v, n) => String(v == null ? "" : v).slice(0, n);

module.exports = async (req, res) => {
  if (req.method !== "POST") { res.status(405).end(); return; }
  if (!process.env.BLOB_READ_WRITE_TOKEN) { res.status(204).end(); return; }
  try {
    let b = req.body;
    if (typeof b === "string") { if (b.length > 2048) { res.status(413).end(); return; } b = JSON.parse(b); }
    if (!b || typeof b !== "object" || !b.m) { res.status(400).end(); return; }
    const id = clip(b.id, 16).replace(/[^a-z0-9]/gi, "") || "x";
    const day = new Date().toISOString().slice(0, 10);
    const rec = {
      t: new Date().toISOString(), k: clip(b.k, 12), m: clip(b.m, 300), w: clip(b.w, 120), v: clip(b.v, 24),
      p: clip(b.p, 60), lang: clip(b.lang, 12), ua: clip(b.ua, 160), tv: !!b.tv,
    };
    await put(`errores/${day}/${id}.json`, JSON.stringify(rec), { access: "public", addRandomSuffix: true, contentType: "application/json" });
    res.status(204).end();
  } catch (e) {
    res.status(204).end();                                 // nunca se le devuelve un error a la app
  }
};
