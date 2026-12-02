/**
 * TatoCine · js/core/net-quality.js
 * Medidor de red (2 dic 2026, pedido del dueño): si la conexión es muy lenta o inestable avisa una vez por sesión
 * «Tu red es muy inestable: TatoCine puede presentar fallas.» para que la persona sepa que no es la app.
 * Señales (sin pedir nada extra a ningún servidor: solo se miran las peticiones que la app ya hace):
 *   · navigator.connection (si existe): 2G/slow-2G, menos de 0,7 Mbps o latencia de más de 900 ms.
 *   · Tiempos reales de las peticiones al catálogo (PerformanceObserver de recursos de api.themoviedb.org): mediana > 3 s.
 *   · Fallas: 3 o más peticiones fallidas al catálogo en 60 s (tmdb.js avisa con tcNetFail()).
 *   · Cortes: 2 o más «sin conexión» en 2 minutos.
 * Script clásico, compatible con Chromium 68 (sin sintaxis moderna). Se oculta solo cuando la red mejora.
 */
var tcNet = { shown: false, fails: [], drops: [], times: [], banner: null, closed: false };
function tcNetBanner() {
  if (tcNet.banner) return tcNet.banner;
  var b = document.getElementById("tc-net-banner");
  if (!b) return null;
  var x = b.querySelector("button");
  if (x) x.addEventListener("click", function () { tcNet.closed = true; tcNetHide(); });
  tcNet.banner = b;
  return b;
}
function tcNetShow(why) {
  if (tcNet.closed || (typeof navigator !== "undefined" && navigator.onLine === false)) return;   // sin conexión: ya sale el aviso de «Sin conexión»
  var b = tcNetBanner(); if (!b) return;
  var t = b.querySelector(".tc-net-text");
  if (t) t.textContent = L("Tu red es muy inestable: TatoCine puede presentar fallas o tardar en cargar.", "Your network is very unstable: TatoCine may fail or load slowly.");
  b.classList.add("open"); b.setAttribute("aria-hidden", "false");
  tcNet.shown = true; tcNet.why = why;
  clearTimeout(tcNet.hideT); tcNet.hideT = setTimeout(tcNetHide, 12000);    // no estorba: se va sola a los 12 s
}
function tcNetHide() { var b = tcNetBanner(); if (b) { b.classList.remove("open"); b.setAttribute("aria-hidden", "true"); } }
function tcNetConn() {
  var c = navigator.connection; if (!c) return false;
  return /(^|-)2g$/.test(c.effectiveType || "") || (c.downlink > 0 && c.downlink < 0.7) || c.rtt > 900;
}
function tcNetEval(why) {
  if (tcNet.shown) return;
  var now = Date.now();
  tcNet.fails = tcNet.fails.filter(function (t) { return now - t < 60000; });
  tcNet.drops = tcNet.drops.filter(function (t) { return now - t < 120000; });
  var slow = false;
  if (tcNet.times.length >= 4) { var s = tcNet.times.slice(-8).sort(function (a, b) { return a - b; }); slow = s[Math.floor(s.length / 2)] > 3000; }
  if (tcNetConn() || slow || tcNet.fails.length >= 3 || tcNet.drops.length >= 2) tcNetShow(why || (slow ? "lenta" : "falla"));
}
/** tmdb.js la llama cuando una petición al catálogo falla por red/tiempo (no por 404). */
function tcNetFail() { tcNet.fails.push(Date.now()); tcNetEval("falla"); }
(function () {
  try {
    if (window.PerformanceObserver) {
      var po = new PerformanceObserver(function (list) {
        var es = list.getEntries();
        for (var i = 0; i < es.length; i++) if (/api\.themoviedb\.org/.test(es[i].name) && es[i].duration > 0) tcNet.times.push(es[i].duration);
        if (tcNet.times.length > 20) tcNet.times = tcNet.times.slice(-20);
        tcNetEval("lenta");
      });
      po.observe({ entryTypes: ["resource"] });
    }
  } catch (e) { }
  window.addEventListener("offline", function () { tcNet.drops.push(Date.now()); });
  window.addEventListener("online", function () { tcNetEval("cortes"); });
  try { if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener("change", function () { tcNetEval("conexion"); }); } catch (e) { }
  setTimeout(function () { tcNetEval("inicio"); }, 6000);
})();
