/**
 * TatoCine · js/features/moving-notice.js (16 dic 2026, pedido del dueño)
 * «Nos mudamos de casa»: en la dirección vieja (tatocine.vercel.app) se muestra una pantalla completa encima de todo
 * (también del selector de perfiles) con la dirección nueva, la fecha límite y cómo pasar los datos por QR o por JSON.
 *  - Solo en las direcciones de TC_MOVE_FROM: el mismo ZIP va a Cloudflare, a la TV y a las apps (127.0.0.1) y ahí no sale.
 *  - Una vez por sesión (pestaña): «Pasar mis datos primero» la cierra para entrar al perfil e ir a Ajustes.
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
  var KEY = "tcMoveSeenV1";
  try { if (sessionStorage.getItem(KEY) === "1") return; } catch (e) { }
  var host = TC_MOVE_TO.replace(/^https?:\/\//, "");

  function daysLeft() { return Math.max(0, Math.floor((TC_MOVE_DEADLINE.getTime() - Date.now()) / 86400000)); }
  function leftText() {
    var d = daysLeft();
    if (Date.now() > TC_MOVE_DEADLINE.getTime()) return L("El plazo terminó", "The deadline has passed");
    if (d === 0) return L("Hoy es el último día", "Today is the last day");
    if (d === 1) return L("Queda 1 día", "1 day left");
    return L("Quedan " + d + " días", d + " days left");
  }
  function step(n, html) { return '<li class="mv-step"><span class="mv-num" aria-hidden="true">' + n + '</span><span class="mv-step-t">' + html + "</span></li>"; }
  var B = function (t) { return "<b>" + t + "</b>"; };
  var path = L("Ajustes", "Settings");

  var qrSteps =
    step(1, L("Aquí, entra a tu perfil y abre " + B(path) + " › " + B("Copiar tus datos (QR)") + " › " + B("Mostrar QR") + ".",
      "Here, open your profile and go to " + B(path) + " › " + B("Copy your data (QR)") + " › " + B("Show QR") + ".")) +
    step(2, L("¿Tienes otro teléfono o computadora? Escanea el QR con su cámara: se abre " + B(host) + " y te pregunta si quieres importar.",
      "Another phone or computer? Scan the QR with its camera: " + B(host) + " opens and asks whether to import.")) +
    step(3, L("¿Es el mismo teléfono? Haz una captura de pantalla del QR. Luego en " + B(host) + ", entra a tu perfil, " + B("Ajustes") + " › " + B("Copiar tus datos (QR)") + " › " + B("Escanear") + " y sube la captura.",
      "Same phone? Take a screenshot of the QR. Then on " + B(host) + ", open your profile, " + B("Settings") + " › " + B("Copy your data (QR)") + " › " + B("Scan") + " and upload the screenshot.")) +
    step(4, L("Repite con cada perfil. El QR dura 10 minutos.", "Repeat for each profile. The QR lasts 10 minutes."));
  var jsonSteps =
    step(1, L("Aquí, entra a tu perfil y abre " + B(path) + " › " + B("Copiar tus datos (JSON)") + " › " + B("Exportar") + ". Se descarga un archivo «tatocine-….json».",
      "Here, open your profile and go to " + B(path) + " › " + B("Copy your data (JSON)") + " › " + B("Export") + ". A «tatocine-….json» file is downloaded.")) +
    step(2, L("Abre " + B(host) + " y entra a tu perfil.", "Open " + B(host) + " and enter your profile.")) +
    step(3, L("Ve a " + B("Ajustes") + " › " + B("Copiar tus datos (JSON)") + " › " + B("Importar") + " y elige ese archivo. Se suma a lo que ya tengas: no borra nada.",
      "Go to " + B("Settings") + " › " + B("Copy your data (JSON)") + " › " + B("Import") + " and pick that file. It is added to what you have: nothing is deleted.")) +
    step(4, L("Repite con cada perfil. Si le pusiste contraseña al exportar, te la pedirá al importar.", "Repeat for each profile. If you set a password when exporting, you will be asked for it."));

  var arrow = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var house = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>';
  var copyIc = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
  var clock = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

  var el = document.createElement("div");
  el.className = "mv-overlay";
  el.id = "tc-moving";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-labelledby", "mv-title");
  el.setAttribute("data-i18n", "skip");
  el.innerHTML =
    '<div class="mv-card">' +
      '<div class="mv-hero">' +
        '<span class="mv-house" aria-hidden="true">' + house + "</span>" +
        '<div class="mv-route" aria-hidden="true"><span class="mv-host old">' + escapeHTML(location.hostname || "tatocine.vercel.app") + "</span>" + arrow + '<span class="mv-host new">' + host + "</span></div>" +
      "</div>" +
      '<h2 class="mv-title" id="mv-title">' + L("Nos mudamos de casa", "We're moving") + "</h2>" +
      '<p class="mv-lead">' + L("TatoCine ahora vive en " + B(host) + ". Tienes hasta el " + B("31 de diciembre de 2026") + " para utilizarlo en este servidor: aprovecha para pasar tus datos.",
        "TatoCine now lives at " + B(host) + ". You can keep using this server until " + B("December 31, 2026") + ": use this time to move your data.") + "</p>" +
      '<span class="mv-left' + (daysLeft() <= 7 ? " urgent" : "") + '">' + clock + leftText() + "</span>" +
      '<div class="mv-addr"><span class="mv-addr-l">' + L("Nueva dirección", "New address") + '</span><span class="mv-addr-v">' + host + '</span><button type="button" class="mv-copy" data-mv="copy">' + copyIc + "<span>" + L("Copiar", "Copy") + "</span></button></div>" +
      '<p class="mv-why">' + L("Tus favoritos, listas y lo que viste se guardan en este navegador, así que en la nueva dirección empiezas vacío hasta que los pases. Toma un minuto:",
        "Your favorites, lists and watch history are saved in this browser, so the new address starts empty until you move them. It takes a minute:") + "</p>" +
      '<div class="mv-tabs" role="tablist">' +
        '<button type="button" role="tab" class="mv-tab on" aria-selected="true" data-mv="tab" data-t="qr">' + L("Con QR", "With QR") + "</button>" +
        '<button type="button" role="tab" class="mv-tab" aria-selected="false" data-mv="tab" data-t="json">' + L("Con archivo (JSON)", "With a file (JSON)") + "</button>" +
      "</div>" +
      '<ol class="mv-steps" data-p="qr">' + qrSteps + "</ol>" +
      '<ol class="mv-steps" data-p="json" hidden>' + jsonSteps + "</ol>" +
      '<div class="mv-actions">' +
        '<a class="mv-btn primary" href="' + TC_MOVE_TO + '/" data-mv="go">' + L("Ir a la nueva dirección", "Go to the new address") + arrow + "</a>" +
        '<button type="button" class="mv-btn" data-mv="stay">' + L("Pasar mis datos primero", "Move my data first") + "</button>" +
      "</div>" +
    "</div>";

  function close() {
    try { sessionStorage.setItem(KEY, "1"); } catch (e) { }
    el.classList.remove("open");
    document.documentElement.classList.remove("mv-lock");
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 250);
    var pick = document.querySelector("#tc-profile-overlay.open .tc-profile-select-btn");
    if (pick) try { pick.focus(); } catch (e) { }
  }
  el.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("[data-mv]") : null;
    if (!b) return;
    var a = b.getAttribute("data-mv");
    if (a === "stay") close();
    else if (a === "tab") {
      var t = b.getAttribute("data-t");
      el.querySelectorAll(".mv-tab").forEach(function (x) { var on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-selected", on ? "true" : "false"); });
      el.querySelectorAll(".mv-steps").forEach(function (x) { x.hidden = x.getAttribute("data-p") !== t; });
    } else if (a === "copy") {
      var done = function () { var s = b.querySelector("span"); if (s) { s.textContent = L("Copiada", "Copied"); setTimeout(function () { s.textContent = L("Copiar", "Copy"); }, 1800); } };
      try { navigator.clipboard.writeText(TC_MOVE_TO).then(done, function () { }); } catch (err) { }
    }
  });
  el.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });

  function mount() {
    if (document.getElementById("tc-moving")) return;
    document.body.appendChild(el);
    document.documentElement.classList.add("mv-lock");
    requestAnimationFrame(function () { el.classList.add("open"); });
    setTimeout(function () { var g = el.querySelector('[data-mv="go"]'); if (g) try { g.focus({ preventScroll: true }); } catch (e) { } }, 60);
  }
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
})();
