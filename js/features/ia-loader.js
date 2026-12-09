/* 8 dic 2026 · Arranque más rápido: TatoCine IA (tatocine-ia.js, ~280 KB, la quinta parte de todo el JS) ya NO se ejecuta al abrir la app.
 * Su etiqueta sigue en index.html como <script type="text/tc-lazy" data-lazy="ia"> (así conserva su ?v=hash y el Service Worker la guarda
 * para usarla sin conexión), pero el navegador no la descarga ni la ejecuta hasta que:
 *   · se abre la IA («¿Qué ver?», botón de la IA, comando) → se carga y se abre en cuanto llega (desde la caché es inmediato), o
 *   · la app lleva unos segundos abierta y quieta → se carga en segundo plano para que la primera vez ya esté lista.
 * Si no se pudiera cargar (sin conexión y sin caché), «¿Qué ver?» abre el formulario de siempre. */
var tcIaState = 0, tcIaWaiters = [];
function tcLoadIA(cb) {
  if (window.TCIA) { if (cb) cb(true); return; }
  if (cb) tcIaWaiters.push(cb);
  if (tcIaState === 1) return;
  tcIaState = 1;
  var tag = document.querySelector('script[data-lazy="ia"]');
  var s = document.createElement("script");
  s.src = (tag && tag.getAttribute("src")) || "js/features/tatocine-ia.js";
  s.async = false;
  function done(ok) {
    tcIaState = ok ? 2 : 0;
    var w = tcIaWaiters; tcIaWaiters = [];
    for (var i = 0; i < w.length; i++) { try { w[i](ok); } catch (e) { if (window.console) console.error(e); } }
  }
  s.onload = function () { done(!!window.TCIA); };
  s.onerror = function () { s.parentNode && s.parentNode.removeChild(s); done(false); };
  (document.head || document.documentElement).appendChild(s);
}
(function () {
  if (typeof decorate === "function") decorate("openWizard", function (original) {
    return function () {
      var me = this, a = arguments;
      if (window.TCIA) return original.apply(me, a);
      tcLoadIA(function (ok) { (ok ? window.openWizard : original).apply(me, a); });   // ya cargada, window.openWizard es la versión de la IA
    };
  });
  // Ajustes → «Olvidar lo aprendido» y la voz del buscador: cargan la IA si hace falta y repiten la acción con la versión real
  var forgetStub = function (el) { tcLoadIA(function (ok) { var f = ok && TC_ACTIONS["ia-forget"]; if (f && f !== forgetStub) f(el); }); };
  if (typeof registerAction === "function") registerAction("ia-forget", forgetStub);
  var speakStub = function (k) { tcLoadIA(function (ok) { if (ok && window.tcIaSpeak !== speakStub) window.tcIaSpeak(k); }); };
  window.tcIaSpeak = speakStub;
  if (typeof i18nAdd === "function") i18nAdd({ "TatoCine IA": "TatoCine AI", "Lo que aprendió TatoCine IA": "What TatoCine AI learned",
    "Títulos que le confirmó a la IA (solo en este perfil y este dispositivo)": "Titles you confirmed to the AI (only this profile and device)", "Olvidar": "Forget" });
  // Precarga en segundo plano cuando la app ya terminó de arrancar
  function idle() { if (window.requestIdleCallback) requestIdleCallback(function () { tcLoadIA(); }, { timeout: 4000 }); else tcLoadIA(); }
  function later() { setTimeout(idle, 3500); }
  if (document.readyState === "complete") later(); else window.addEventListener("load", later);
})();
