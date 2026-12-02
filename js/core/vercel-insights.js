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
    // 2 dic 2026 (bajar consumo del plan Hobby): Speed Insights solo en 1 de cada 10 sesiones (la muestra basta para ver el rendimiento real)
    // y con data-sample-rate; Web Analytics en todas (para contar visitas). Cada sesión decide una vez (sessionStorage).
    var sp = null; try { sp = sessionStorage.getItem("tcSpeedSample"); if (sp === null) { sp = Math.random() < 0.1 ? "1" : "0"; sessionStorage.setItem("tcSpeedSample", sp); } } catch (e) { sp = "0"; }
    var list = ["/_vercel/insights/script.js"]; if (sp === "1") list.push("/_vercel/speed-insights/script.js");
    list.forEach(function (src) {
      var s = document.createElement("script");
      s.defer = true; s.src = src;
      if (src.indexOf("speed") >= 0) s.setAttribute("data-sample-rate", "0.5");
      (document.head || document.documentElement).appendChild(s);
    });
  } catch (e) { }
})();
