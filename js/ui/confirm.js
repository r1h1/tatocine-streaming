/* 8 dic 2026 · UNA sola confirmación para toda la app (pedido del dueño: «al borrar en General quiero un modal de confirmación,
 * no doble toque en el mismo botón»). Mismo diseño que «¿Borrar este perfil?» (basurero, título, texto, Cancelar / Sí, borrar).
 * Reemplaza los confirm() del navegador (feos y en algunas TV no aparecen).
 *   tcConfirm({ title, text, ok, cancel, danger }, onOk)
 * Se cierra con Cancelar, Escape/Atrás o tocando fuera. El foco empieza en Cancelar (lo seguro). */
var tcConfirmOpen = false;
function tcConfirm(opts, onOk) {
  opts = opts || {};
  var o = document.getElementById("tc-confirm-overlay");
  if (!o) {
    o = document.createElement("div");
    o.className = "tc-profile-create-overlay"; o.id = "tc-confirm-overlay";
    o.setAttribute("role", "alertdialog"); o.setAttribute("aria-modal", "true");
    o.setAttribute("aria-labelledby", "tc-confirm-title"); o.setAttribute("aria-describedby", "tc-confirm-text"); o.setAttribute("aria-hidden", "true");
    o.innerHTML = '<section class="tc-profile-create-dialog tc-delprof-dialog">' +
      '<span class="tc-delprof-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 11v5m4-5v5"/></svg></span>' +
      '<h3 id="tc-confirm-title"></h3><p class="tc-profile-create-subtitle" id="tc-confirm-text"></p>' +
      '<div class="tc-profile-create-actions"><button class="tc-profile-cancel-btn" type="button" data-cf="no"></button>' +
      '<button class="tc-profile-create-btn tc-delprof-go" type="button" data-cf="yes"></button></div></section>';
    document.body.appendChild(o);
    o.addEventListener("click", function (e) {
      if (e.target === o) { tcConfirmClose(); return; }
      var b = e.target.closest && e.target.closest("[data-cf]"); if (!b) return;
      var fn = o.__ok, yes = b.getAttribute("data-cf") === "yes"; tcConfirmClose();
      if (yes && typeof tcHaptic === "function") tcHaptic("warning");
      if (yes && typeof fn === "function") fn();
    });
    window.addEventListener("keydown", function (e) {               // en window y en captura: antes que los atajos de la app y de la TV
      if (!tcConfirmOpen) return;
      if (e.key === "Escape" || e.key === "GoBack" || e.key === "BrowserBack" || e.keyCode === 27 || e.keyCode === 461 || e.keyCode === 10009) {
        e.preventDefault(); e.stopPropagation(); tcConfirmClose();
      }
    }, true);
  }
  o.__ok = onOk;
  o.__back = document.activeElement;
  o.querySelector("#tc-confirm-title").textContent = opts.title || L("¿Seguro?", "Are you sure?");
  o.querySelector("#tc-confirm-text").textContent = opts.text || "";
  o.querySelector('[data-cf="no"]').textContent = opts.cancel || L("Cancelar", "Cancel");
  var yes = o.querySelector('[data-cf="yes"]');
  yes.textContent = opts.ok || L("Sí, borrar", "Yes, delete");
  yes.classList.toggle("tc-delprof-go", opts.danger !== false);
  o.classList.add("open"); o.setAttribute("aria-hidden", "false"); tcConfirmOpen = true;
  setTimeout(function () { var b = o.querySelector('[data-cf="no"]'); if (b) b.focus(); }, 60);
}
function tcConfirmClose() {
  var o = document.getElementById("tc-confirm-overlay"); if (!o) return;
  o.classList.remove("open"); o.setAttribute("aria-hidden", "true"); tcConfirmOpen = false; o.__ok = null;
  var back = o.__back; o.__back = null;
  if (back && back.focus && document.contains(back)) { try { back.focus({ preventScroll: true }); } catch (e) { } }
}
