/**
 * TatoCine · js/player/player-idle.js
 * 8 dic 2026 (pedido del dueño: «no cierran las opciones al estar viendo la película en la opción 1»): a los 3 s sin tocar nada mientras se ve
 * algo EN PANTALLA COMPLETA (desde el 11 dic 2026 solo ahí), se oculta TODO como en la TV: encabezado, panel de servidores y el puntero del mouse, también en pantalla completa.
 * Los reproductores de terceros (MovieMaster) dejan sus controles abiertos mientras el mouse sigue ENCIMA de su iframe, y TatoCine no puede
 * tocarlos (otro origen). Por eso, al quedar inactivo, se pone una capa transparente sobre el video (.pl-shield): para el reproductor el mouse
 * «salió», así que cierra sus controles; el puntero queda oculto. Al mover el mouse, tocar o pulsar una tecla, todo vuelve y la capa se quita
 * (deja pasar los clics al reproductor). En la app de TV no hace falta (la APK ya lo resuelve con el puntero nativo).
 * Script clásico (sin módulos), después de player.js.
 */
(function () {
  var IDLE_MS = 3000, timer = null, modal = null, view = null;
  function isTv() { return document.documentElement.classList.contains("tc-tv") || (document.body && document.body.classList.contains("tv-mode")); }
  // 11 dic 2026 (pedido del dueño): ocultar SOLO en pantalla completa (botón de pantalla completa del reproductor o de TatoCine, o la
  // ventana de la app en pantalla completa con el botón verde del Mac / F11). En ventana normal todo queda visible.
  function isFs() {
    if (document.fullscreenElement || document.webkitFullscreenElement) return true;
    var sw = window.screen && screen.width, sh = window.screen && screen.height;
    return !!sw && Math.abs(window.innerWidth - sw) <= 2 && Math.abs(window.innerHeight - sh) <= 2;
  }
  function playing() { return !!(modal && modal.classList.contains("open")) && !isTv() && isFs(); }
  function blocked() { return !!document.querySelector("#tc-ads-overlay.open, #player-modal select:focus"); }
  function shield() {
    if (!view) return null;
    var s = view.querySelector(".pl-shield");
    if (!s) {
      s = document.createElement("div"); s.className = "pl-shield"; s.setAttribute("aria-hidden", "true");
      view.appendChild(s);
    }
    return s;
  }
  function goIdle() {
    timer = null;
    if (!playing()) return;
    if (blocked()) { arm(); return; }
    shield();
    modal.classList.add("pl-idle");
    document.documentElement.classList.add("pl-idle-doc");
  }
  function wake() {
    if (!modal) return;
    if (modal.classList.contains("pl-idle")) { modal.classList.remove("pl-idle"); document.documentElement.classList.remove("pl-idle-doc"); }
    arm();
  }
  function arm() { clearTimeout(timer); timer = playing() ? setTimeout(goIdle, IDLE_MS) : null; }
  function stop() { clearTimeout(timer); timer = null; if (modal) modal.classList.remove("pl-idle"); document.documentElement.classList.remove("pl-idle-doc"); }
  function init() {
    modal = document.getElementById("player-modal"); view = document.getElementById("player-view");
    if (!modal || !view) return;
    var last = 0;
    var onAct = function (e) {
      if (!playing()) return;
      if (e && e.type === "mousemove") { var now = Date.now(); if (now - last < 120 && !modal.classList.contains("pl-idle")) return; last = now; }
      wake();
    };
    ["mousemove", "mousedown", "touchstart", "keydown", "wheel", "pointerdown"].forEach(function (ev) { document.addEventListener(ev, onAct, { passive: true, capture: true }); });
    // Clic DENTRO del reproductor (otro origen): la ventana pierde el foco → también cuenta como actividad
    window.addEventListener("blur", function () { if (playing()) setTimeout(function () { if (document.activeElement && document.activeElement.tagName === "IFRAME") wake(); }, 0); });
    var fsChange = function () { if (playing()) wake(); else stop(); };
    document.addEventListener("fullscreenchange", fsChange); document.addEventListener("webkitfullscreenchange", fsChange); window.addEventListener("resize", fsChange);
    // Abrir el reproductor, elegir otro servidor o cerrar: se vuelve a contar desde cero
    var wasOpen = false;
    new MutationObserver(function () { var o = modal.classList.contains("open"); if (o === wasOpen) return; wasOpen = o; if (o) wake(); else stop(); }).observe(modal, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(function () { if (playing() && !view.querySelector(".pl-shield") && modal.classList.contains("pl-idle")) shield(); }).observe(view, { childList: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
