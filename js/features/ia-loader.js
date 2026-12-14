/* 8 dic 2026 · Arranque más rápido: TatoCine IA (tatocine-ia.js, ~280 KB, la quinta parte de todo el JS) ya NO se ejecuta al abrir la app.
 * Su etiqueta sigue en index.html como <script type="text/tc-lazy" data-lazy="ia"> (así conserva su ?v=hash y el Service Worker la guarda
 * para usarla sin conexión), pero el navegador no la descarga ni la ejecuta hasta que:
 *   · se abre la IA («¿Qué ver?», botón de la IA, comando) → se carga y se abre en cuanto llega (desde la caché es inmediato), o
 *   · la app lleva unos segundos abierta y quieta → se carga en segundo plano para que la primera vez ya esté lista.
 * Si no se pudiera cargar (sin conexión y sin caché), «¿Qué ver?» abre el formulario de siempre. */
/* 9 dic 2026: el mismo cargador sirve para «Tu mes en TatoCine» (wrapped.js, 33 KB): <script type="text/tc-lazy" data-lazy="wrapped">. */
var tcLazyState = {}, tcLazyWait = {};
var TC_LAZY_READY = { ia: function () { return !!window.TCIA; }, wrapped: function () { return typeof openWrapped === "function"; } };
function tcLoadLazy(name, cb) {
  var ready = TC_LAZY_READY[name] || function () { return false; };
  if (ready()) { if (cb) cb(true); return; }
  var w = tcLazyWait[name] || (tcLazyWait[name] = []);
  if (cb) w.push(cb);
  if (tcLazyState[name] === 1) return;
  tcLazyState[name] = 1;
  var tag = document.querySelector('script[data-lazy="' + name + '"]');
  if (!tag) { tcLazyState[name] = 0; var w0 = tcLazyWait[name]; tcLazyWait[name] = []; w0.forEach(function (f) { f(false); }); return; }
  var s = document.createElement("script");
  s.src = tag.getAttribute("src");
  s.async = false;
  function done(ok) {
    tcLazyState[name] = ok ? 2 : 0;
    var list = tcLazyWait[name] || []; tcLazyWait[name] = [];
    for (var i = 0; i < list.length; i++) { try { list[i](ok); } catch (e) { if (window.console) console.error(e); } }
  }
  s.onload = function () { done(ready()); };
  s.onerror = function () { if (s.parentNode) s.parentNode.removeChild(s); done(false); };
  (document.head || document.documentElement).appendChild(s);
}
function tcLoadIA(cb) { tcLoadLazy("ia", cb); }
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
  // «Tu mes en TatoCine»: el botón y el comando cargan el archivo si aún no llegó
  var wrapStub = function (el) { tcLoadLazy("wrapped", function (ok) { var f = ok && TC_ACTIONS["open-wrapped"]; if (f && f !== wrapStub) f(el); }); };
  if (typeof registerAction === "function") registerAction("open-wrapped", wrapStub);
  // Precarga en segundo plano cuando la app ya terminó de arrancar
  function idle() { var go = function () { tcLoadIA(); tcLoadLazy("wrapped"); }; if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else go(); }
  // En la TV y en modo ligero no se precarga (memoria y CPU justas): se carga al abrirla con el botón o el comando
  function light() { var de = document.documentElement, b = document.body; return (typeof IS_TV !== "undefined" && IS_TV) || de.classList.contains("tc-tv") || (b && (b.classList.contains("tv-mode") || b.classList.contains("lite"))); }
  function later() { if (!light()) setTimeout(function () { if (!light()) idle(); }, 3500); }
  if (document.readyState === "complete") later(); else window.addEventListener("load", later);
})();
