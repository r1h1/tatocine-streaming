/**
 * TatoCine · js/ui/holiday.js
 * Saludo de fiestas (2 dic 2026, pedido del dueño): el 24 de diciembre «¡Feliz Navidad!» y el 31 de diciembre «¡Feliz Año Nuevo!».
 * Sale UNA vez por año en cada dispositivo (web, PWA y app de TV), al entrar a la app, con un mensaje bonito y un solo botón.
 * Se recuerda en localStorage («tatoHoliday»: { "2026-12-24": 1, … }). Espera a que no haya otra ventana abierta (actualización, perfiles).
 * Para probarlo sin esperar a diciembre: tcHolidayOpen("xmas") o tcHolidayOpen("newyear") en la consola.
 */
var tcHolidayIsOpen = false;
function tcHolidayToday(d) {
  d = d || new Date();
  if (d.getMonth() !== 11) return null;
  if (d.getDate() === 24) return "xmas";
  if (d.getDate() === 31) return "newyear";
  return null;
}
function tcHolidayOpen(kind) {
  var o = document.getElementById("tc-holiday-overlay"); if (!o || tcHolidayIsOpen) return;
  var y = new Date().getFullYear();
  var t = document.getElementById("tc-holiday-title"), p = document.getElementById("tc-holiday-text"), s = document.getElementById("tc-holiday-sign"), go = document.getElementById("tc-holiday-go");
  if (kind === "newyear") {
    o.setAttribute("data-kind", "newyear");
    t.textContent = L("¡Feliz Año Nuevo " + (y + 1) + "!", "Happy New Year " + (y + 1) + "!");
    p.textContent = L("Gracias por acompañarnos todo " + y + ". Que el año que empieza te traiga salud, alegría, metas cumplidas y muchas noches de película con los que más quieres.",
      "Thank you for being with us all of " + y + ". May the new year bring you health, joy, goals achieved and many movie nights with the people you love.");
  } else {
    o.setAttribute("data-kind", "xmas");
    t.textContent = L("¡Feliz Navidad!", "Merry Christmas!");
    p.textContent = L("Que esta noche esté llena de paz, abrazos y buenas historias. Gracias por ser parte de TatoCine: disfruta estas fiestas en familia.",
      "May tonight be full of peace, hugs and good stories. Thank you for being part of TatoCine: enjoy the holidays with your family.");
  }
  s.textContent = L("Con cariño, el equipo de TatoCine", "With love, the TatoCine team");
  go.textContent = L("¡Gracias!", "Thank you!");
  o.classList.add("open"); o.setAttribute("aria-hidden", "false");
  tcHolidayIsOpen = true;
  try { document.body.style.overflow = "hidden"; } catch (e) { }
  setTimeout(function () { go.focus(); }, 60);
}
function tcHolidayClose() {
  var o = document.getElementById("tc-holiday-overlay"); if (!o) return;
  o.classList.remove("open"); o.setAttribute("aria-hidden", "true");
  tcHolidayIsOpen = false;
  try { document.body.style.overflow = ""; } catch (e) { }
}
registerAction("holiday-ok", tcHolidayClose);
document.addEventListener("keydown", function (e) {
  if (!tcHolidayIsOpen) return;
  if (e.key === "Escape" || e.key === "Backspace" || e.keyCode === 4) { e.preventDefault(); e.stopImmediatePropagation(); tcHolidayClose(); }
  else if (e.key === "Tab") { e.preventDefault(); var g = document.getElementById("tc-holiday-go"); if (g) g.focus(); }
}, true);
function tcHolidayCheck() {
  var kind = tcHolidayToday(); if (!kind) return;
  var now = new Date(), key = now.getFullYear() + "-12-" + (kind === "xmas" ? "24" : "31"), seen = {};
  try { seen = JSON.parse(localStorage.getItem("tatoHoliday") || "{}") || {}; } catch (e) { seen = {}; }
  if (seen[key]) return;
  // espera a que no haya otra ventana encima (actualización obligatoria, selector de perfiles, aviso legal)
  var tries = 0;
  (function wait() {
    var busy = (typeof tcUpdateOpen !== "undefined" && tcUpdateOpen) || document.querySelector(".tc-profile-create-overlay.open:not(#tc-holiday-overlay)") ||
      document.documentElement.classList.contains("tc-picker-boot") || document.querySelector(".profiles-screen.open, #profiles-screen.open");
    if (busy && tries++ < 60) { setTimeout(wait, 2000); return; }
    seen[key] = 1;
    try { localStorage.setItem("tatoHoliday", JSON.stringify(seen)); } catch (e) { }
    tcHolidayOpen(kind);
  })();
}
window.addEventListener("load", function () { setTimeout(tcHolidayCheck, 2500); });
document.addEventListener("visibilitychange", function () { if (!document.hidden) setTimeout(tcHolidayCheck, 1500); });   // la TV/PWA abierta desde el día anterior
