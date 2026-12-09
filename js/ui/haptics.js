/* 8 dic 2026 · Vibración suave en la app del iPhone (pendientes: «hápticos en la app de iOS»). Solo existe dentro de la app
 * (WebViewController.swift → HapticBridge); en el navegador, Android, TV y computadora no hace nada.
 *   tcHaptic("select" | "success" | "warning" | "light") */
var TC_HAPTIC = !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.tcHaptic);
function tcHaptic(kind) {
  if (!TC_HAPTIC) return;
  try { window.webkit.messageHandlers.tcHaptic.postMessage(kind || "select"); } catch (e) { }
}
if (TC_HAPTIC) document.addEventListener("click", function (e) {
  var t = e.target, b = t && t.closest ? t.closest('button, [role="button"], a[href], .card, .nav-item, .genre-chip, .wiz-chip, .ia-chip') : null;
  if (!b || b.disabled || b.getAttribute("data-cf") === "yes") return;     // confirmar un borrado lleva su propia vibración (confirm.js)
  tcHaptic("select");
}, true);
