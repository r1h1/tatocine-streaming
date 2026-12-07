/**
 * TatoCine · _worker.js — microservidor para Cloudflare Pages (modo avanzado; funciona también con subida por ARRASTRE del ZIP).
 * 7 dic 2026 · Solo atiende /api/errlog (ver _routes.json): todo lo demás (páginas, imágenes) lo sirve Cloudflare directo y gratis.
 * Guarda cada error recibido como un archivo diminuto en R2:  errores/AAAA-MM-DD/<id>-<aleatorio>.json
 *   (se ven en Cloudflare → R2 → el bucket → Objects).
 * Requisito (una vez): crear un bucket R2 y enlazarlo al proyecto de Pages como variable «ERRLOG» (Settings → Bindings → R2).
 * Sin ese enlace responde 204 y no hace nada. Sin datos personales: no se guarda la IP.
 */
const clip = (v, n) => String(v == null ? "" : v).slice(0, n);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/errlog") return env.ASSETS.fetch(request);
    if (request.method !== "POST") return new Response(null, { status: 405 });
    if (!env.ERRLOG) return new Response(null, { status: 204 });
    try {
      const text = await request.text();
      if (text.length > 2048) return new Response(null, { status: 413 });
      const b = JSON.parse(text);
      if (!b || typeof b !== "object" || !b.m) return new Response(null, { status: 400 });
      const id = clip(b.id, 16).replace(/[^a-z0-9]/gi, "") || "x";
      const now = new Date(), day = now.toISOString().slice(0, 10);
      const rec = { t: now.toISOString(), k: clip(b.k, 12), m: clip(b.m, 300), w: clip(b.w, 120), v: clip(b.v, 24), p: clip(b.p, 60), lang: clip(b.lang, 12), ua: clip(b.ua, 160), tv: !!b.tv };
      const rand = Math.random().toString(36).slice(2, 8);
      await env.ERRLOG.put(`errores/${day}/${id}-${rand}.json`, JSON.stringify(rec), { httpMetadata: { contentType: "application/json" } });
      return new Response(null, { status: 204 });
    } catch (e) {
      return new Response(null, { status: 204 });          // nunca se le devuelve un error a la app
    }
  },
};
