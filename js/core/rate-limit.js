/**
 * TatoCine · js/core/rate-limit.js
 * Limitador de recargas: si la persona recarga la app 10 veces seguidas con ≤ 1,5 s entre cada una se bloquea 2 minutos (pantalla tipo «hora de dormir»,
 * fondo: The Social Network, TMDB 37799). Mientras dura el bloqueo no se hace ninguna petición a TMDB.
 * El estado vive en localStorage, así que recargar o abrir otra pestaña no lo salta. No afecta a nadie más: todo es local.
 * 16 dic 2026 (usuarios: «Demasiadas peticiones sale muy rápido»): antes eran 5 cargas en 1,5 s y 3 min de bloqueo, y contaba CUALQUIER carga:
 *  también las que hace la propia app (cambiar de perfil o de idioma, actualizar la versión, el atrás/adelante del navegador, la TV al volver).
 *  Ahora solo cuentan las recargas de la persona (tipo de navegación «reload» y no marcadas con tcSelfReload()), hacen falta el doble (10) y
 *  el bloqueo dura 2 min. Pulsar F5 sin parar sigue bloqueándose (10 recargas a ≤ 1,5 s ≈ 10-15 s martilleando).
 */
var TC_RATE = { MAX: 10, GAP_MS: 1500, LOCK_MS: 120000, SELF_MS: 15000 };
/** Pura (tests/rate-limit.test.js): siguiente estado de la racha. st = { n, t }; nav = "reload" | "navigate" | "back_forward" | ""; self = la recargó la app. */
function tcRateStep(st, now, nav, self) {
  st = st || { n: 0, t: 0 };
  if (self || (nav && nav !== "reload")) return { st: st, lock: false };          // no es una recarga de la persona: ni suma ni rompe la racha
  var n = now - (st.t || 0) <= TC_RATE.GAP_MS ? (st.n || 0) + 1 : 1;
  if (n >= TC_RATE.MAX) return { st: { n: 0, t: 0 }, lock: true };
  return { st: { n: n, t: now }, lock: false };
}
/** La app va a recargarse sola (perfil, idioma, actualización): esa recarga no cuenta para el limitador. */
function tcSelfReload() { try { sessionStorage.setItem("tcSelfReload", String(Date.now())); } catch (e) { } }
if (typeof module !== "undefined" && module.exports) module.exports = { TC_RATE: TC_RATE, tcRateStep: tcRateStep };
else (function () {
  var KEY = "tatoLoadsV3", LOCK_KEY = "tatoRateLockUntil", BG_KEY = "tatoSocialBg", MOVIE = "/movie/37799";
  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function navType() {
    try { var e = performance.getEntriesByType && performance.getEntriesByType("navigation")[0]; if (e && e.type) return e.type; } catch (e1) { }
    try { var t = performance.navigation.type; return t === 1 ? "reload" : t === 2 ? "back_forward" : "navigate"; } catch (e2) { }
    return "";                                                                    // sin dato: cuenta como antes
  }
  var now = Date.now(), until = Number(read(LOCK_KEY, 0)) || 0, self = false;
  try { var sr = Number(sessionStorage.getItem("tcSelfReload")) || 0; sessionStorage.removeItem("tcSelfReload"); self = now - sr < TC_RATE.SELF_MS; } catch (e) { }
  if (until > now + TC_RATE.LOCK_MS) until = now + TC_RATE.LOCK_MS;               // bloqueos viejos de 3 min (versión anterior): como mucho 2 min desde ya
  if (until <= now) {
    var r = tcRateStep(read(KEY, null), now, navType(), self);
    write(KEY, r.st);
    if (r.lock) { until = now + TC_RATE.LOCK_MS; write(LOCK_KEY, until); }
  }
  if (until <= now) return;
  window.tcRateLocked = true;
  // Este script va en <head> y sin defer: cuenta la recarga al instante, aunque la página se cancele antes de terminar de cargar.
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ui); else ui();
  function ui() {
  var el = document.getElementById("tc-rate-lock");
  if (!el) return;
  var es = (document.documentElement.lang || "es").slice(0, 2) === "es";      // QA-28: los demás idiomas ven inglés (antes español)
  function T(a, b) { return es ? a : b; }
  el.querySelector("h3").textContent = T("Demasiadas peticiones", "Too many requests");
  var time = document.getElementById("tc-rate-lock-time");
  function tick() {
    var left = until - Date.now();
    if (left <= 0) { try { localStorage.removeItem(LOCK_KEY); } catch (e) { } tcSelfReload(); location.reload(); return; }
    var m = Math.floor(left / 60000), s = Math.floor(left % 60000 / 1000);
    time.textContent = (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
    setTimeout(tick, 500);
  }
  el.querySelector(".tc-bed-sub").textContent = T("Recargaste la app muchas veces seguidas. Para no saturar el servicio de TMDB, espera un momento: se desbloquea sola.", "You reloaded the app many times in a row. To avoid overloading TMDB, wait a moment: it unlocks by itself.");
  el.classList.add("open");
  document.body.style.overflow = "hidden";
  tick();
  // Fondo: ruta guardada (sin pedir nada) o una única petición permitida durante el bloqueo.
  function paint(p) { if (/^\/[A-Za-z0-9]+\.jpg$/.test(p || "")) el.style.setProperty("--bed-bg", 'url("https://image.tmdb.org/t/p/w1280' + p + '")'); }
  var saved = read(BG_KEY, ""); paint(saved);
  if (!saved) {
    var tries = 0;
    (function go() {
      if (typeof fetchTMDB !== "function") { if (tries++ < 40) setTimeout(go, 100); return; }
      window.tcRateAllow = true;
      fetchTMDB(MOVIE).then(function (d) { var p = d && d.backdrop_path; if (p) { write(BG_KEY, p); paint(p); } }).catch(function () { }).then(function () { window.tcRateAllow = false; });
    })();
  }
  }
})();
