/* 11 dic 2026 · Sin barra horizontal en NINGUNA fila (pedido del dueño: en la app de Mac con mouse salía una barra gris
   debajo de «Tendencias», «Continuar viendo», etc.). Además de .row-scroll (css/30-studio.css), cualquier contenedor que
   se desplace de lado —incluidas las filas que se crean después— recibe .no-hbar. Las filas se siguen moviendo con
   el trackpad, la rueda + Mayús, las flechas de la fila y el control de la TV. */
(function () {
  'use strict';
  var pending = false;
  function scan() {
    pending = false;
    // fluidez (11 dic 2026, 3.ª): solo contenedores que pueden ser filas, no toda la página en cada cambio
    var all = document.querySelectorAll('.row-scroll, .details-cast, .genre-filters, .fav-seg, .ep-seasons, [class*="row"], [class*="carousel"], [class*="chips"]');
    for (var i = 0; i < all.length; i += 1) {
      var e = all[i];
      if (e.className && typeof e.className === 'string' && e.className.indexOf('no-hbar') >= 0) continue;
      if (e.scrollWidth <= e.clientWidth + 2) continue;
      var ox = window.getComputedStyle(e).overflowX;
      if (ox === 'auto' || ox === 'scroll' || (e.classList.contains('row-scroll') || e.classList.contains('details-cast') || e.classList.contains('genre-filters'))) e.classList.add('no-hbar');
    }
  }
  function later() { if (pending || document.hidden) return; pending = true; setTimeout(scan, 900); }
  /* 11 dic 2026 (2.ª): en la app de Mac el sistema ignoraba scrollbar-width y seguía dibujando la barra. Con mouse o
     trackpad las filas ya no usan el desplazamiento del sistema (html.mouse-rows → overflow-x: hidden): se mueven con
     las flechas de la fila y aquí con el trackpad (deslizar de lado) o Mayús + rueda, con tope en los extremos (sin
     rebote al vacío). En TV y pantallas táctiles no cambia nada. */
  function mouseMode() {
    var mq = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;
    var on = !!(mq && mq.matches) && !(document.body && document.body.classList.contains('tv-mode'));
    document.documentElement.classList.toggle('mouse-rows', on);
    return on;
  }
  function rowOf(t) {
    for (var e = t, i = 0; e && e !== document.body && i < 10; e = e.parentElement, i += 1) {
      if (e.classList && e.classList.contains('no-hbar') && e.scrollWidth > e.clientWidth + 2) return e;
    }
    return null;
  }
  function onWheel(ev) {
    if (!document.documentElement.classList.contains('mouse-rows') || ev.ctrlKey) return;
    var dx = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : (ev.shiftKey ? ev.deltaY : 0);
    if (!dx) return;
    var row = rowOf(ev.target); if (!row) return;
    ev.preventDefault();
    var max = row.scrollWidth - row.clientWidth;
    row.scrollLeft = Math.max(0, Math.min(max, row.scrollLeft + dx * (ev.deltaMode === 1 ? 32 : 1)));
  }
  function start() {
    mouseMode();
    try { window.matchMedia('(hover: hover) and (pointer: fine)').addEventListener('change', mouseMode); } catch (e) { /* navegador viejo */ }
    document.addEventListener('wheel', onWheel, { passive: false });
    scan();
    try { new MutationObserver(later).observe(document.body, { childList: true, subtree: true }); } catch (e) { setInterval(scan, 3000); }
    window.addEventListener('resize', later);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
