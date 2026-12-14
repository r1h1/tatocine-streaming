/**
 * TatoCine · _worker.js — microservidor para Cloudflare Pages (modo avanzado; funciona también con subida por ARRASTRE del ZIP).
 * 7 dic 2026 · Solo atiende /api/errlog (ver _routes.json): todo lo demás (páginas, imágenes) lo sirve Cloudflare directo y gratis.
 * Guarda cada error recibido como un archivo diminuto en R2:  errores/AAAA-MM-DD/<id>-<aleatorio>.json
 *   (se ven en Cloudflare → R2 → el bucket → Objects).
 * Requisito (una vez): crear un bucket R2 y enlazarlo al proyecto de Pages como variable «ERRLOG» (Settings → Bindings → R2).
 * Sin ese enlace responde 204 y no hace nada. Sin datos personales: no se guarda la IP.
 */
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
/** Lee como mucho MAX bytes del cuerpo (aunque no venga Content-Length): null si se pasa. */
async function readCapped(request) {
  if (!request.body) return "";
  const reader = request.body.getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX) { try { await reader.cancel(); } catch (e) { } return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size); let off = 0;
  for (const c of chunks) { all.set(c, off); off += c.byteLength; }
  return new TextDecoder().decode(all);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/errlog") return env.ASSETS.fetch(request);
    if (request.method !== "POST") return new Response(null, { status: 405 });
    if (!originOk(request.headers.get("Origin"), url.host)) return new Response(null, { status: 403 });
    if (Number(request.headers.get("Content-Length") || 0) > MAX) return new Response(null, { status: 413 });   // antes de leer el cuerpo
    if (!env.ERRLOG) return new Response(null, { status: 204 });
    try {
      const text = await readCapped(request);
      if (text === null || text.length > MAX) return new Response(null, { status: 413 });
      const b = JSON.parse(text);
      if (!b || typeof b !== "object" || !b.m) return new Response(null, { status: 400 });
      const id = clip(b.id, 16).replace(/[^a-z0-9]/gi, "") || "x";
      const now = new Date(), day = now.toISOString().slice(0, 10);
      const rec = { t: now.toISOString(), k: clip(b.k, 12), m: clip(b.m, 300), w: clip(b.w, 120), v: clip(b.v, 24), lang: clip(b.lang, 12), ua: clip(b.ua, 160), tv: !!b.tv };
      const rand = Math.random().toString(36).slice(2, 8);
      await env.ERRLOG.put(`errores/${day}/${id}-${rand}.json`, JSON.stringify(rec), { httpMetadata: { contentType: "application/json" } });
      return new Response(null, { status: 204 });
    } catch (e) {
      return new Response(null, { status: 204 });          // nunca se le devuelve un error a la app
    }
  },
};
