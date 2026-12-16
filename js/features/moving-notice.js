/**
 * TatoCine · js/features/moving-notice.js (16 dic 2026, pedido del dueño)
 * «Nos mudamos de casa»: en la dirección vieja (tatocine.vercel.app) se muestra una pantalla completa encima de todo
 * (también del selector de perfiles) con la dirección nueva, la fecha límite y cómo pasar los datos por QR o por JSON.
 *  - Solo en las direcciones de TC_MOVE_FROM: el mismo ZIP va a Cloudflare, a la TV y a las apps (127.0.0.1) y ahí no sale.
 *  - Cada vez que se abre el selector de perfiles o la bienvenida. «Continuar aquí» (o la X) la cierra.
 *  - Para probarla en local: localStorage.setItem("tcMoveTest", "1").
 * Los QR hechos aquí llevan a la dirección nueva (ver qr-transfer.js → tcQrLinkBase) y qr-payload.js la acepta.
 */
var TC_MOVE_FROM = ["tatocine.vercel.app"];
var TC_MOVE_TO = "https://tatocine.pages.dev";
var TC_MOVE_DEADLINE = new Date(2026, 11, 31, 23, 59, 59);   // 31 de diciembre de 2026, hora local

function tcIsOldHome() {
  try { if (localStorage.getItem("tcMoveTest") === "1") return true; } catch (e) { }
  return TC_MOVE_FROM.indexOf(String(location.hostname).toLowerCase()) !== -1;
}

(function movingNotice() {
  if (!tcIsOldHome()) return;
  var host = TC_MOVE_TO.replace(/^https?:\/\//, "");

  function daysLeft() { return Math.max(0, Math.floor((TC_MOVE_DEADLINE.getTime() - Date.now()) / 86400000)); }
  function leftText() {
    var d = daysLeft();
    if (Date.now() > TC_MOVE_DEADLINE.getTime()) return L("El plazo terminó", "The deadline has passed");
    if (d === 0) return L("Hoy es el último día", "Today is the last day");
    if (d === 1) return L("Queda 1 día", "1 day left");
    return L("Quedan " + d + " días", d + " days left");
  }
  var B = function (t) { return "<b>" + t + "</b>"; };
  function steps(list) { return '<ol class="mv-steps">' + list.map(function (t) { return "<li>" + t + "</li>"; }).join("") + "</ol>"; }
  // 16 dic 2026 (pedido del dueño): a pantalla completa y con las MISMAS piezas que Ajustes (.modal, .modal-header, .settings-option, .danger-btn), sin estilo propio.
  var ix = '<svg class="ic-x" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var el = document.createElement("div");
  el.className = "modal tc-apps-page mv-page";
  el.id = "tc-moving";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-labelledby", "mv-title");
  el.setAttribute("data-i18n", "skip");
  el.innerHTML = '<div class="settings-content">' +
    '<div class="modal-header"><h2 class="modal-title" id="mv-title">' + L("Nos mudamos de casa", "We're moving") + '</h2><button type="button" class="modal-close" data-mv="stay" aria-label="' + L("Cerrar", "Close") + '">' + ix + "</button></div>" +
    '<div class="modal-body">' +
      '<p class="mv-lead">' + L("Tienes hasta el " + B("31 de diciembre de 2026") + " para utilizar TatoCine en este servidor. Aprovecha a pasar tus datos a la nueva dirección.",
        "You can use TatoCine on this server until " + B("December 31, 2026") + ". Use this time to move your data to the new address.") + "</p>" +
      '<div class="mv-top"><a class="danger-btn mv-go" href="' + TC_MOVE_TO + '/" data-mv="go">' + L("Ir a la nueva dirección", "Go to the new address") + '</a><button type="button" class="danger-btn" data-mv="stay">' + L("Continuar aquí", "Continue here") + "</button></div>" +
      '<div class="settings-option mv-addr"><div class="mv-addr-t"><div class="label">' + host + '</div><div class="sub-label">' + L("Nueva dirección", "New address") + " · " + leftText() + '</div></div><div class="settings-actions">' +
        '<button type="button" class="danger-btn" data-mv="copy">' + L("Copiar", "Copy") + "</button></div></div>" +
      '<div class="mv-cols">' +
        '<div class="settings-option mv-how"><div class="label">' + L("Pasar tus datos con un archivo (JSON)", "Move your data with a file (JSON)") + '</div><div class="sub-label">' + L("Lo más fácil en el mismo dispositivo", "Easiest on the same device") + "</div>" + steps([
          L("Aquí, entra a tu perfil y abre " + B("Ajustes") + ".", "Here, enter your profile and open " + B("Settings") + "."),
          L("En «Copiar tus datos (JSON)» toca " + B("Exportar") + " y luego " + B("Descargar") + ".", "In “Copy your data (JSON)” tap " + B("Export") + ", then " + B("Download") + "."),
          L("Abre " + B(host) + ", entra a tu perfil y abre " + B("Ajustes") + ".", "Open " + B(host) + ", enter your profile and open " + B("Settings") + "."),
          L("Toca " + B("Importar") + " y elige el archivo.", "Tap " + B("Import") + " and choose the file.")]) + "</div>" +
        '<div class="settings-option mv-how"><div class="label">' + L("Pasar tus datos con QR", "Move your data with a QR") + '</div><div class="sub-label">' + L("Para otro teléfono, tableta o computadora", "For another phone, tablet or computer") + "</div>" + steps([
          L("Aquí, entra a tu perfil y abre " + B("Ajustes") + ".", "Here, enter your profile and open " + B("Settings") + "."),
          L("En «Copiar tus datos (QR)» toca " + B("Mostrar QR") + ".", "In “Copy your data (QR)” tap " + B("Show QR") + "."),
          L("Escanéalo con la cámara del otro dispositivo: se abre " + B(host) + ".", "Scan it with the other device's camera: " + B(host) + " opens."),
          L("Elige tu perfil y toca " + B("Importar") + ". El QR dura 10 minutos.", "Choose your profile and tap " + B("Import") + ". The QR lasts 10 minutes.")]) + "</div>" +
      "</div>" +
      '<p class="mv-note">' + L("No se borra nada. Si tienes varios perfiles, repítelo en cada uno. Al terminar, vuelve a instalar TatoCine desde la nueva dirección.",
        "Nothing is deleted. If you have several profiles, repeat it for each one. When you finish, install TatoCine again from the new address.") + "</p>" +
    "</div></div>";

  // Mientras está abierto, lo de atrás (selector o bienvenida) no recibe foco, teclas ni lector de pantalla: antes el selector le quitaba el foco y
  // Escape, Enter o el OK del control actuaban sobre lo que no se veía (QA, 16 dic 2026).
  var muted = [];
  function muteBack(on) {
    if (on) {
      muted = [].filter.call(document.body.children, function (x) { return x !== el && !/^(SCRIPT|STYLE|LINK)$/.test(x.tagName) && !x.hasAttribute("inert"); });
      muted.forEach(function (x) { x.setAttribute("inert", ""); });
    } else { muted.forEach(function (x) { x.removeAttribute("inert"); }); muted = []; }
  }
  function isUp() { return !!el.parentNode; }
  function focusGo() { var g = el.querySelector('[data-mv="go"]'); if (g && isUp() && !el.contains(document.activeElement)) try { g.focus({ preventScroll: true }); } catch (e) { } }
  window.addEventListener("keydown", function (e) {                                     // en window y en captura: antes que los atajos de la app y de la TV
    if (!isUp()) return;
    if (e.key === "Escape" || e.key === "BrowserBack" || e.key === "GoBack" || e.keyCode === 461 || e.keyCode === 10009) { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
    if (e.key === "Tab") {
      var f = [].slice.call(el.querySelectorAll("a[href], button")), i = f.indexOf(document.activeElement);
      e.preventDefault(); e.stopImmediatePropagation();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      return;
    }
    if (!el.contains(document.activeElement)) { e.preventDefault(); e.stopImmediatePropagation(); focusGo(); }
  }, true);
  document.addEventListener("focusin", function (e) { if (isUp() && !el.contains(e.target)) focusGo(); }, true);

  function close() {
    muteBack(false);
    el.classList.remove("open");
    document.documentElement.classList.remove("mv-lock");
    if (el.parentNode) el.parentNode.removeChild(el);
    var pick = document.querySelector("#tc-profile-overlay.open .tc-profile-select-btn");
    if (pick) try { pick.focus(); } catch (e) { }
  }
  el.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("[data-mv]") : null;
    if (!b) return;
    var a = b.getAttribute("data-mv");
    if (a === "stay") close();
    else if (a === "copy") {
      var done = function () { b.textContent = L("Copiada", "Copied"); setTimeout(function () { b.textContent = L("Copiar", "Copy"); }, 1800); };
      try { navigator.clipboard.writeText(TC_MOVE_TO).then(done, function () { }); } catch (err) { }
    }
  });
  function mount() {
    if (document.getElementById("tc-moving")) return;
    document.body.appendChild(el);
    document.documentElement.classList.add("mv-lock");
    var mb = el.querySelector(".settings-content"); if (mb) mb.scrollTop = 0;
    requestAnimationFrame(function () { el.classList.add("open"); });
    muteBack(true);
    if (document.activeElement && document.activeElement !== document.body && !el.contains(document.activeElement)) try { document.activeElement.blur(); } catch (e) { }
    focusGo(); setTimeout(focusGo, 80); setTimeout(focusGo, 400);
  }
  // 16 dic 2026 (pedido del dueño): sale CADA vez que se entra al selector de perfiles o a la bienvenida. La bienvenida termina en el selector:
  // ese paso seguido cuenta como una sola entrada (no sale dos veces).
  function watchEntry() {
    var ids = ["tc-profile-overlay", "tc-welcome"], inside = false, t = 0;
    function isIn() { return ids.some(function (i) { var x = document.getElementById(i); return !!x && x.classList.contains("open"); }); }
    function check() {
      clearTimeout(t);
      if (isIn()) { if (!inside) { inside = true; mount(); } }
      else if (inside) t = setTimeout(function () { if (!isIn()) inside = false; }, 350);
    }
    ids.forEach(function (i) { var x = document.getElementById(i); if (x) new MutationObserver(check).observe(x, { attributes: true, attributeFilter: ["class"] }); });
    check();
  }
  if (document.body) watchEntry(); else document.addEventListener("DOMContentLoaded", watchEntry);
})();
