/**
 * TatoCine · js/core/vercel-insights.js
 * Estadísticas de visitas de Vercel (pedido del dueño, 30 nov 2026): Web Analytics (visitantes, páginas vistas, países, dispositivos,
 * navegadores, sistemas, de dónde llegan) y Speed Insights (rendimiento real). Son ANÓNIMAS y SIN cookies; no se mandan datos de perfiles,
 * historial ni búsquedas. Se cargan solo:
 *  · en el sitio publicado en Vercel (*.vercel.app): no en la app de TV (archivos dentro de la APK), ni en localhost, ni en Netlify;
 *  · en navegadores que entienden sus scripts (modernos): en televisores viejos no se cargan para no provocar errores.
 * Se activan en el panel de Vercel → proyecto → Analytics / Speed Insights («Enable»). Si no están activados, el script da 404 y no pasa nada.
 */
(function () {
  try {
    if (!/\.vercel\.app$/i.test(location.hostname) || location.protocol !== "https:") return;
    var probe = document.createElement("script");
    if (!("noModule" in probe) || typeof window.fetch !== "function" || typeof window.Promise !== "function") return;
    ["/_vercel/insights/script.js", "/_vercel/speed-insights/script.js"].forEach(function (src) {
      var s = document.createElement("script");
      s.defer = true; s.src = src;
      (document.head || document.documentElement).appendChild(s);
    });
  } catch (e) { }
})();
