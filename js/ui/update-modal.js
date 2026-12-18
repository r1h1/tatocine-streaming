/**
 * TatoCine · js/ui/update-modal.js
 * Ventana de ACTUALIZACIÓN OBLIGATORIA (reemplaza al aviso pequeño). Sale cuando el Service Worker ya descargó una versión nueva: «¡Actualización disponible!», «Cambios:» con los
 * 5 más importantes y un único botón «Actualizar ahora». No tiene ✕, no se cierra con Esc, ni tocando fuera, ni con Tab: así todos terminan en la versión nueva.
 * Cada versión nueva: actualiza TC_RELEASE_NOTES (de 1 a 3 cambios importantes, resumidos: ≤ 250 caracteres en total contando «Y más… ¡Actualiza!»). Si el botón no logra activar la versión nueva en 8 s, recarga la página.
 * SIEMPRE que haya una versión nueva y no se haya actualizado, la ventana vuelve a salir en cada apertura (aunque se cierre la app o la pestaña sin actualizar): además del aviso del
 * Service Worker, la página compara su HUELLA (los ?v= de su index.html) con la de build.json (siempre sin caché) al abrir, al volver a la app y cada hora. La huella la calcula
 * tools/fp.js al estampar/empaquetar; aquí se calcula con el mismo algoritmo.
 */
var TC_RELEASE_NOTES = {
  // Cambia en CADA publicación: las 3 mejoras más importantes de esa versión (pedido del dueño, 11 dic 2026).
  es: [
    "Los servidores ahora se llaman por idioma: ESP1 y ESP2. Quitamos los que ya no funcionaban.",
    "En la TV, OK pausa y las flechas adelantan o regresan 10 segundos.",
    "En el celular, la portada se ve completa detrás del buscador."
  ],
  en: [
    "Servers are now named by language: ESP1 and ESP2. We removed the ones that stopped working.",
    "On TV, OK pauses and the arrows skip 10 seconds back or forward.",
    "On phones, the cover is fully visible behind the search bar."
  ]
};
var tcUpdateApply = null, tcUpdateOpen = false;
/** 16 dic 2026 («aparece el mismo actualizar ahora una y otra vez»): al publicar, Cloudflare entrega un rato la versión vieja y la nueva mezcladas. La ventana
 *  no se puede cerrar, así que quien actualizaba y recibía otra vez la vieja quedaba atrapado. Tras pulsar «Actualizar» no vuelve a salir en 10 minutos;
 *  si ya se intentó dos veces seguidas, en 3 horas. Mientras tanto la app se usa normal. */
var TC_UPD_KEY = "tcUpdateTryV1";
function tcUpdateTry() { try { return JSON.parse(localStorage.getItem(TC_UPD_KEY) || "null") || { n: 0, t: 0 }; } catch (e) { return { n: 0, t: 0 }; } }
function tcUpdateCooling(now, l) { var d = now - l.t; return l.n > 0 && d >= 0 && d < (l.n >= 2 ? 3 * 3600e3 : 600e3); }
function tcShowUpdate(apply) {
  if (tcUpdateCooling(Date.now(), tcUpdateTry())) return;
  var o = document.getElementById("tc-update-overlay"); if (!o) { if (typeof apply === "function") apply(); return; }
  tcUpdateApply = typeof apply === "function" ? apply : function () { (typeof tcSelfReload === "function" && tcSelfReload(), location.reload()); };
  if (tcUpdateOpen) return;
  tcUpdateOpen = true;
  var list = document.getElementById("tc-update-list");
  function paint(notes) {
    list.textContent = "";
    notes.slice(0, 3).forEach(function (t) { var li = document.createElement("li"); li.textContent = typeof tcLoc === "function" ? tcLoc(t) : t; list.appendChild(li); });
    var more = document.createElement("li"); more.className = "tc-update-more"; more.textContent = L("Y más… ¡Actualiza!", "And more… Update now!"); list.appendChild(more);
  }
  paint(typeof UI_EN !== "undefined" && UI_EN ? TC_RELEASE_NOTES.en : TC_RELEASE_NOTES.es);
  // Las notas de la versión NUEVA vienen en build.json (siempre sin caché): estas de aquí son las de la versión que se está ejecutando
  try {
    fetch("build.json?_=" + Date.now(), { cache: "no-store", credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var n = d && d.notes && (typeof UI_EN !== "undefined" && UI_EN ? d.notes.en : d.notes.es);
      if (Array.isArray(n) && n.length && n.every(function (t) { return typeof t === "string" && t.length > 0 && t.length <= 200; })) paint(n);
    }).catch(function () { });
  } catch (e) { }
  document.getElementById("tc-update-title").textContent = L("¡Actualización disponible!", "Update available!");
  o.querySelector(".tc-update-sub").textContent = L("Cambios:", "Changes:");
  var go = document.getElementById("tc-update-go"); go.textContent = L("Actualizar ahora", "Update now"); go.disabled = false;
  o.classList.add("open"); o.setAttribute("aria-hidden", "false");
  try { document.body.style.overflow = "hidden"; } catch (e) { }
  setTimeout(function () { go.focus(); }, 60);
}
// Nada cierra esta ventana: Esc y Tab se quedan en el botón (capturados antes que cualquier otro manejador de teclado).
document.addEventListener("keydown", function (e) {
  if (!tcUpdateOpen) return;
  if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopImmediatePropagation(); var g = document.getElementById("tc-update-go"); if (g) g.focus(); }
}, true);
document.addEventListener("click", function (e) {                                  // tocar fuera de la tarjeta no hace nada
  var o = document.getElementById("tc-update-overlay");
  if (tcUpdateOpen && o && e.target === o) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
registerAction("update-now", function () {
  var go = document.getElementById("tc-update-go"); if (go.disabled) return;
  go.disabled = true; go.textContent = L("Actualizando…", "Updating…");
  try { var l = tcUpdateTry(), now = Date.now(); localStorage.setItem(TC_UPD_KEY, JSON.stringify({ n: now - l.t < 6 * 3600e3 ? l.n + 1 : 1, t: now })); } catch (e) { }
  try { tcUpdateApply(); } catch (e) { (typeof tcSelfReload === "function" && tcSelfReload(), location.reload()); }
  setTimeout(function () { (typeof tcSelfReload === "function" && tcSelfReload(), location.reload()); }, 8000);                            // seguro: si la versión nueva no tomó el control, se recarga igual
});

/** Huella de la versión que se está ejecutando (mismo algoritmo que tools/fp.js: FNV-1a de «archivo:hash» de los <link>/<script> con ?v=, en orden). */
function tcFpOf(parts) {
  var str = parts.join(","), h = 0x811c9dc5;
  for (var k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 0x01000193) >>> 0; }
  return ("00000000" + h.toString(16)).slice(-8);
}
/** Huella de un index.html en texto (el que está entregando el servidor ahora mismo). */
function tcHtmlFp(html) {
  var parts = [], re = /(?:href|src)="((?:css|js)\/[^"?]+)\?v=([0-9a-f]+)"/g, m;
  while ((m = re.exec(html))) if (m[1].indexOf("js/vendor/") !== 0) parts.push(m[1] + ":" + m[2]);
  return tcFpOf(parts);
}
function tcRunningFp() {
  var parts = [], els = document.querySelectorAll('link[href*="?v="], script[src*="?v="]');
  for (var i = 0; i < els.length; i++) {
    var m = /^((?:css|js)\/[^?"]+)\?v=([0-9a-f]+)$/.exec(els[i].getAttribute("href") || els[i].getAttribute("src") || "");
    if (m && m[1].indexOf("js/vendor/") !== 0) parts.push(m[1] + ":" + m[2]);
  }
  return tcFpOf(parts);
}
var tcRunFp = tcRunningFp(), tcLastVersionCheck = 0;
/** Pregunta (sin caché) cuál es la última versión publicada; si no es la que se está ejecutando, muestra la ventana obligatoria. Sin red no hace nada. */
function tcCheckForUpdate(force) {
  if (tcUpdateOpen || !window.fetch || (!force && Date.now() - tcLastVersionCheck < 30 * 60 * 1000)) return;   // como mucho cada 30 min (menos peticiones a Vercel)
  tcLastVersionCheck = Date.now();
  fetch("build.json?_=" + Date.now(), { cache: "no-store", credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (d && typeof d.fp === "string" && /^[0-9a-f]{8}$/.test(d.fp) && d.fp !== tcRunFp) {
      // Solo se pide actualizar si el servidor YA entrega esa versión (build.json y la página pueden venir de versiones distintas recién publicado).
      return fetch("./?tcv=" + Date.now(), { cache: "no-store", credentials: "omit" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (h) { if (h && tcHtmlFp(h) === d.fp) tcShowUpdate(tcForceUpdate); });
    }
  }).catch(function () { });
}
/** Aplica la versión nueva: activa la que espera; si no hay, la busca; si tampoco, borra el Service Worker y las cachés de la app y recarga desde la red. */
function tcForceUpdate() {
  var done = false;
  function hard() {
    if (done) return; done = true;
    var regs = navigator.serviceWorker && navigator.serviceWorker.getRegistrations ? navigator.serviceWorker.getRegistrations() : Promise.resolve([]);
    regs.then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }).catch(function () { })
      .then(function () { return window.caches ? caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return /^tatocine-(shell|api)/.test(k); }).map(function (k) { return caches.delete(k); })); }) : null; }).catch(function () { })
      .then(function () { (typeof tcSelfReload === "function" && tcSelfReload(), location.reload()); });
  }
  if (!("serviceWorker" in navigator)) return hard();
  navigator.serviceWorker.addEventListener("controllerchange", function () { if (!done) { done = true; (typeof tcSelfReload === "function" && tcSelfReload(), location.reload()); } });
  navigator.serviceWorker.getRegistration().then(function (reg) {
    if (!reg) return hard();
    function activate(w) { w.postMessage({ type: "SKIP_WAITING" }); }
    if (reg.waiting) return activate(reg.waiting);
    return reg.update().then(function () {
      if (reg.waiting) return activate(reg.waiting);
      var w = reg.installing;
      if (w) { w.addEventListener("statechange", function () { if (w.state === "installed" && reg.waiting) activate(reg.waiting); else if (w.state === "redundant") hard(); }); return; }
      hard();
    });
  }).catch(hard);
  setTimeout(hard, 7000);
}
window.addEventListener("load", function () { setTimeout(function () { tcCheckForUpdate(true); }, 1500); });                         // al abrir la app
document.addEventListener("visibilitychange", function () { if (!document.hidden) tcCheckForUpdate(false); });                       // al volver a ella (como mucho cada 30 min)
setInterval(function () { if (!document.hidden) tcCheckForUpdate(false); }, 3 * 60 * 60 * 1000);                                   // y cada 3 h con la app abierta y a la vista
