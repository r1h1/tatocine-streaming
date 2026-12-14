/**
 * TatoCine · js/features/follow-ig.js (11 dic 2026)
 * Instagram del creador (@tatodrh): novedades, avisos de errores y sugerencias.
 *  · Siempre visible (sin molestar): bienvenida, selector de perfiles (abajo, junto a «TatoCine»), Ajustes y Legal → Créditos.
 *  · Aviso «Sígueme en Instagram» con el MISMO diseño que las demás ventanas de la app (la de «¡Actualización disponible!»: misma tarjeta,
 *    icono en círculo, título y botones; 12 dic 2026), con reglas para que NO sea spam:
 *      - nunca en la primera sesión (la persona nueva ya ve bienvenida, perfiles y aviso legal), ni en perfiles Niño;
 *      - a partir de la 2.ª sesión, unos segundos después de que la portada esté libre (sin ventanas, reproductor ni selector abiertos);
 *      - después, como mucho UNA vez al día (12 dic 2026, pedido del dueño; antes cada 30 días); «Ya lo sigo» o «No volver a mostrar» lo apagan para siempre en este dispositivo.
 *  · En televisores no hay navegador cómodo: en lugar del botón se muestra un código QR para abrir el perfil con el celular.
 * Script clásico (sin módulos).
 */
var TC_IG_HANDLE = "tatodrh", TC_IG_URL = "https://www.instagram.com/tatodrh";
var TC_IG_KEY = "tatoIgFollowV1";          // { n: sesiones, last: fecha del último aviso, off: 1 si no se vuelve a mostrar }
var TC_IG_EVERY_DAYS = 1;

if (typeof i18nAdd === "function") i18nAdd({
  "Sígueme en Instagram": "Follow me on Instagram",
  "Para no perderte las novedades y contarme errores o sugerencias, sígueme en Instagram @tatodrh.": "To keep up with what's new and to tell me about bugs or ideas, follow me on Instagram @tatodrh.",
  "Seguir @tatodrh": "Follow @tatodrh", "Ahora no": "Not now", "Ya lo sigo": "I already follow", "No volver a mostrar": "Don't show again",
  "Escanea el código con tu celular para abrir @tatodrh.": "Scan the code with your phone to open @tatodrh.",
  "Novedades, errores y sugerencias": "News, bugs and suggestions",
  "Instagram del creador: novedades, avisos y un lugar para contarme errores o ideas.": "The creator's Instagram: news, notices and a place to tell me about bugs or ideas.",
  "Sígueme en Instagram @tatodrh": "Follow me on Instagram @tatodrh"
});

function tcIgIcon(size) {
  var s = size || 22;
  return '<svg class="tc-ig-ic" viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5.2"/><circle cx="12" cy="12" r="4.1"/><circle cx="17.4" cy="6.6" r=".9" fill="currentColor" stroke="none"/></svg>';
}
function tcIgIsTV() {
  return document.documentElement.classList.contains("tc-tv") || (document.body && document.body.classList.contains("tv-mode"));
}
function tcIgState() {
  try { var s = JSON.parse(localStorage.getItem(TC_IG_KEY) || "null"); if (s && typeof s === "object") return s; } catch (e) { }
  return { n: 0, last: 0, off: 0 };
}
function tcIgSave(s) { try { localStorage.setItem(TC_IG_KEY, JSON.stringify(s)); } catch (e) { } }
function tcIgOpenProfile() {
  try { window.open(TC_IG_URL, "_blank", "noopener,noreferrer"); } catch (e) { location.href = TC_IG_URL; }
}

/** Botón «@tatodrh» para filas de Ajustes / Legal (el clic lo atiende registerAction «open-ig»). */
function tcIgButtonHTML() {
  return '<a class="danger-btn tc-ig-btn" href="' + TC_IG_URL + '" target="_blank" rel="noopener noreferrer">' + tcIgIcon(16) + "@" + TC_IG_HANDLE + "</a>";
}

/* ---------- Aviso «Sígueme en Instagram» ---------- */
var tcIgOpen = false;
function tcIgClose(mark) {
  var o = document.getElementById("tc-ig-overlay"); if (!o) return;
  o.classList.remove("open"); o.setAttribute("aria-hidden", "true"); tcIgOpen = false;
  if (mark) { var s = tcIgState(); s.off = 1; tcIgSave(s); }
  var back = o.__back; o.__back = null;
  if (back && back.focus && document.contains(back)) { try { back.focus({ preventScroll: true }); } catch (e) { } }
}
function tcIgShow() {
  var tv = tcIgIsTV();
  var o = document.getElementById("tc-ig-overlay");
  if (!o) {
    o = document.createElement("div");
    o.className = "tc-profile-create-overlay tc-ig-overlay"; o.id = "tc-ig-overlay";
    o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true");
    o.setAttribute("aria-labelledby", "tc-ig-title"); o.setAttribute("aria-describedby", "tc-ig-text"); o.setAttribute("aria-hidden", "true");
    o.innerHTML = '<section class="tc-profile-create-dialog tc-update tc-ig-dialog">' +
      '<span class="tc-update-ico" aria-hidden="true">' + tcIgIcon(28) + "</span>" +
      '<h3 id="tc-ig-title">' + L("Sígueme en Instagram", "Follow me on Instagram") + "</h3>" +
      '<p class="tc-ig-text" id="tc-ig-text">' + escapeHTML(L("Para no perderte las novedades y contarme errores o sugerencias, sígueme en Instagram @tatodrh.", "To keep up with what's new and to tell me about bugs or ideas, follow me on Instagram @tatodrh.")) + "</p>" +
      (tv ? '<div class="tc-ig-qr" id="tc-ig-qr"></div><p class="tc-ig-qr-note">' + L("Escanea el código con tu celular para abrir @tatodrh.", "Scan the code with your phone to open @tatodrh.") + "</p>" : "") +
      '<div class="tc-profile-create-actions">' +
      '<button class="tc-profile-cancel-btn" type="button" data-ig="later">' + L("Ahora no", "Not now") + "</button>" +
      (tv ? '<button class="tc-profile-create-btn" type="button" data-ig="have">' + L("Ya lo sigo", "I already follow") + "</button>"
          : '<button class="tc-profile-create-btn tc-ig-go" type="button" data-ig="go">' + L("Seguir @tatodrh", "Follow @tatodrh") + "</button>") +
      "</div>" +
      '<button class="tc-ig-never" type="button" data-ig="never">' + L("No volver a mostrar", "Don't show again") + "</button>" +
      "</section>";
    document.body.appendChild(o);
    o.addEventListener("click", function (e) {
      if (e.target === o) { tcIgClose(false); return; }
      var b = e.target.closest && e.target.closest("[data-ig]"); if (!b) return;
      var act = b.getAttribute("data-ig");
      if (act === "go") { tcIgClose(true); tcIgOpenProfile(); }
      else if (act === "have" || act === "never") tcIgClose(true);
      else tcIgClose(false);
    });
    window.addEventListener("keydown", function (e) {
      if (!tcIgOpen) return;
      if (e.key === "Escape" || e.key === "GoBack" || e.key === "BrowserBack" || e.keyCode === 27 || e.keyCode === 461 || e.keyCode === 10009) {
        e.preventDefault(); e.stopPropagation(); tcIgClose(false);
      }
    }, true);
    if (tv) tcIgDrawQR();
  }
  o.__back = document.activeElement;
  o.classList.add("open"); o.setAttribute("aria-hidden", "false"); tcIgOpen = true;
  var s = tcIgState(); s.last = Date.now(); tcIgSave(s);
  setTimeout(function () { var b = o.querySelector(tv ? '[data-ig="later"]' : ".tc-ig-go"); if (b) b.focus(); }, 60);
}
function tcIgDrawQR() {
  if (typeof qrLoadScript !== "function") return;
  qrLoadScript("js/vendor/qrcode.js?v=4c79be16").then(function () {
    var box = document.getElementById("tc-ig-qr"); if (!box || typeof qrcode !== "function") return;
    var qr = qrcode(0, "M"); qr.addData(TC_IG_URL, "Byte"); qr.make();
    var n = qr.getModuleCount(), quiet = 3, cell = 5, size = (n + quiet * 2) * cell;
    var c = document.createElement("canvas"); c.width = c.height = size;
    c.setAttribute("role", "img"); c.setAttribute("aria-label", "instagram.com/" + TC_IG_HANDLE);
    var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, size, size); x.fillStyle = "#000";
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (qr.isDark(r, k)) x.fillRect((k + quiet) * cell, (r + quiet) * cell, cell, cell);
    box.innerHTML = ""; box.appendChild(c);
  }).catch(function () { });
}

/** ¿Hay algo abierto encima de la portada? (ventanas, selector, bienvenida, reproductor, avisos) */
function tcIgBusy() {
  if (window.tcWelcomeOpen || tcIgOpen || (typeof tcConfirmOpen !== "undefined" && tcConfirmOpen)) return true;
  if (document.body.classList.contains("tc-profile-screen-open")) return true;
  if (document.hidden) return true;
  if (typeof currentView !== "undefined" && currentView !== "home") return true;
  var open = document.querySelectorAll(".modal.open, .tc-profile-create-overlay.open, .tc-profile-overlay.open, [role=dialog].open, [role=alertdialog].open");
  for (var i = 0; i < open.length; i++) if (open[i].offsetParent !== null || getComputedStyle(open[i]).position === "fixed") return true;
  var a = document.activeElement;
  if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA")) return true;           // escribiendo en el buscador
  return false;
}

(function tcIgSchedule() {
  var s = tcIgState();
  s.n = (s.n || 0) + 1; tcIgSave(s);                                     // una sesión = una carga de la app
  if (s.off || s.n < 2) return;
  if (s.last && Date.now() - s.last < TC_IG_EVERY_DAYS * 864e5) return;
  var tries = 0;
  setTimeout(function check() {
    if (++tries > 40) return;                                            // ~2 min intentándolo; si nunca hubo un momento libre, otra sesión
    try {
      if (typeof isKidProfile === "function" && isKidProfile()) return;
      var p = typeof getActiveProfile === "function" ? getActiveProfile() : null; if (p && p.kind === "kid") return;
      if (tcIgBusy()) { setTimeout(check, 3000); return; }
      var s2 = tcIgState();                                                // QA-34: otra pestaña ya lo mostró mientras se esperaba
      if (s2.off || (s2.last && Date.now() - s2.last < TC_IG_EVERY_DAYS * 864e5)) return;
      tcIgShow();
    } catch (e) { }
  }, 9000);
})();

/* ---------- Línea fija en la bienvenida y en el selector de perfiles ---------- */
(function tcIgInline() {
  var tv = tcIgIsTV();
  function line(cls, text) {
    var el = document.createElement(tv ? "span" : "a");
    el.className = "tc-ig-line " + cls;
    if (!tv) { el.href = TC_IG_URL; el.target = "_blank"; el.rel = "noopener noreferrer"; }
    el.innerHTML = tcIgIcon(18) + "<span>" + escapeHTML(text) + "</span>";
    return el;
  }
  try {
    var brand = document.querySelector("#tc-profile-overlay .tc-pf-brand");
    if (brand && !brand.querySelector(".tc-ig-line")) brand.appendChild(line("tc-ig-picker", L("Sígueme en Instagram @tatodrh", "Follow me on Instagram @tatodrh")));
    var w = document.getElementById("tc-welcome");
    if (w) {
      var head = w.querySelector(".modal-header .modal-title");
      if (head && !w.querySelector(".tc-ig-welcome-head")) head.appendChild(line("tc-ig-welcome-head", "@" + TC_IG_HANDLE));
      var first = w.querySelector('.tw-slide[data-i="0"]');
      if (first && !first.querySelector(".tc-ig-line")) first.appendChild(line("tc-ig-welcome", L("Para no perderte las novedades y contarme errores o sugerencias, sígueme en Instagram @tatodrh.", "To keep up with what's new and to tell me about bugs or ideas, follow me on Instagram @tatodrh.")));
    }
  } catch (e) { }
})();
