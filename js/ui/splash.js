/**
 * TatoCine · js/ui/splash.js
 * Pantalla de carga estilo plataforma de streaming: mismo fondo cinematográfico que el selector de perfiles (la última imagen mostrada, guardada en el dispositivo
 * y servida desde la caché de imágenes: sin peticiones nuevas), logo y nombre fijos (sin animación ni barra de progreso) y un fundido corto de salida. Pantalla de carga (el HTML y el CSS van en línea en index.html para pintarse antes que nada). Se retira con un fundido cuando la app ya tiene
 * algo bonito que mostrar: la portada lista, el selector de perfiles con sus tarjetas o la bienvenida. Dura siempre 1,5 s. No hace ninguna petición de red.
 */
(function () {
  // Televisores: todo se veía enorme al 100 %. Se muestra al 80 % con la escala inicial de la ventana (no con CSS zoom, que rompe los 100vh de las ventanas a
  // pantalla completa). Lo respetan los navegadores de TV basados en Android WebView (TV Bro, Google TV, Android TV) y Chromium; ?tvscale=0 lo desactiva.
  // App instalada (PWA en móvil o escritorio) y app de Google TV: SIN zoom (ya está ajustada a la pantalla; a veces se agrandaba por accidente). La web normal
  // en el navegador sigue dejando hacer zoom (accesibilidad). Se bloquean: pellizco (viewport + touch-action + gestos de iOS), Ctrl+rueda / pellizco del
  // touchpad y Ctrl + / Ctrl −. Ctrl+0 se deja: restablece el tamaño si ya estaba agrandada (el navegador recuerda el zoom de cada sitio).
  var app = false;
  try {
    var mq = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
    app = mq("(display-mode: standalone)") || mq("(display-mode: fullscreen)") || mq("(display-mode: minimal-ui)") || mq("(display-mode: window-controls-overlay)") ||
      window.navigator.standalone === true || /TatoCine(TV|App)\//.test(navigator.userAgent);
  } catch (eA) { }
  try {
    var tvScale = document.documentElement.classList.contains("tc-tv") && !/[?&]tvscale=0/.test(location.search);
    var vm = document.querySelector('meta[name="viewport"]'), sc = tvScale ? "0.8" : "1";
    if (vm && (tvScale || app)) vm.setAttribute("content", "width=device-width,initial-scale=" + sc + (app ? ",minimum-scale=" + sc + ",maximum-scale=" + sc + ",user-scalable=no" : "") + ",viewport-fit=cover");
    if (tvScale) document.documentElement.classList.add("tc-tv-scaled");
    // Hotfix 7 dic 2026: tras apagar y encender la TV (o volver de otra app) el WebView podía quedarse con otra escala («zoom enorme»).
    // Se vuelve a aplicar la escala al volver a primer plano, al restaurar la página y al cambiar el tamaño de la ventana.
    if (vm && (tvScale || app)) {
      var want = vm.getAttribute("content"), reapply = function () {
        try { vm.setAttribute("content", want + ",shrink-to-fit=no"); setTimeout(function () { vm.setAttribute("content", want); }, 30); } catch (eR) { }
      };
      window.addEventListener("pageshow", reapply);
      window.addEventListener("resize", function () { clearTimeout(reapply._t); reapply._t = setTimeout(reapply, 250); });
      document.addEventListener("visibilitychange", function () { if (!document.hidden) reapply(); });
    }
  } catch (e0) { }
  if (app) {
    document.documentElement.classList.add("tc-app");
    var stop = function (e) { if (e.cancelable) e.preventDefault(); };
    try {
      window.addEventListener("wheel", function (e) { if (e.ctrlKey || e.metaKey) stop(e); }, { passive: false });          // Ctrl+rueda y pellizco del touchpad
      window.addEventListener("keydown", function (e) {
        if ((e.ctrlKey || e.metaKey) && !e.altKey && (/^[+=\-_]$/.test(e.key) || e.code === "NumpadAdd" || e.code === "NumpadSubtract" || e.code === "Equal" || e.code === "Minus")) stop(e);
      }, true);
      ["gesturestart", "gesturechange", "gestureend"].forEach(function (t) { document.addEventListener(t, stop, { passive: false }); });   // iPhone / iPad
      document.addEventListener("touchmove", function (e) { if (e.touches && e.touches.length > 1) stop(e); }, { passive: false });
    } catch (eZ) { }
  }
  var el = document.getElementById("tc-splash"); if (!el) return;
  var done = false, timer = null;
  // 12 dic 2026 (pedido del dueño): la pantalla de carga usa el MISMO mural de portadas que el selector de perfiles (misma lista,
  // mismo orden del día, mismo tamaño de miniaturas y mismas URLs: lo que se baja aquí queda en caché y el selector sale al instante).
  // Solo se pide lo que cabe en pantalla; las miniaturas aparecen con un fundido al cargar.
  var wallOn = false;
  try {
    if (typeof TC_POSTER_WALL !== "undefined" && TC_POSTER_WALL.length) {
      var de = document.documentElement, light = de.classList.contains("tc-tv");
      var w = Math.max(window.innerWidth || 0, 320), h = Math.max(window.innerHeight || 0, 480);
      var tile = w <= 760 ? 92 : light ? 118 : w >= 1700 ? 132 : 118, gap = w <= 760 ? 9 : 12, tileH = Math.round(tile * 1.5);
      var cols = Math.ceil((w * 1.45) / (tile + gap)) + 1, rows = Math.ceil((h * 1.5) / (tileH + gap)) + 1;
      if (light) { cols = Math.min(cols, 14); rows = Math.min(rows, 6); }
      var size = light ? "w154" : tile * (window.devicePixelRatio || 1) > 160 ? "w185" : "w154";
      var d0 = new Date(), seed = d0.getFullYear() * 1000 + d0.getMonth() * 40 + d0.getDate(), list = TC_POSTER_WALL.slice(), i, j, t;
      for (i = list.length - 1; i > 0; i--) { seed = (seed * 9301 + 49297) % 233280; j = Math.floor((seed / 233280) * (i + 1)); t = list[i]; list[i] = list[j]; list[j] = t; }
      var wall = document.createElement("div"); wall.className = "tc-wall"; wall.setAttribute("aria-hidden", "true");
      var grid = document.createElement("div"); grid.className = "tc-wall-grid";
      grid.style.cssText = "grid-template-columns:repeat(" + cols + "," + tile + "px);grid-auto-rows:" + tileH + "px;grid-gap:" + gap + "px;width:" + (cols * (tile + gap) - gap) + "px";
      var onl = function () { this.className = "on"; };
      for (i = 0; i < cols * rows; i++) {
        var pth = list[i % list.length]; if (!/^\/[A-Za-z0-9_\-]{1,80}\.jpg$/.test(pth)) continue;
        var sp = document.createElement("span"); sp.className = "tc-wall-tile";
        var img = document.createElement("img"); img.alt = ""; img.decoding = "async"; img.width = tile; img.height = tileH; img.onload = onl;
        img.src = "https://image.tmdb.org/t/p/" + size + pth;
        sp.appendChild(img); grid.appendChild(sp);
      }
      wall.appendChild(grid); el.insertBefore(wall, el.firstChild); el.classList.add("tc-splash-wall"); wallOn = true;
    }
  } catch (eW) { }
  if (!wallOn) try {                                                                                 // fondo: si boot.js dejó la imagen COMPLETA guardada, ya se ve desde el primer cuadro; si solo hay la ruta, aparece al cargar
    var seed = localStorage.getItem("tatoSplashBgV1");
    if (seed && /^\/[A-Za-z0-9_-]+\.jpg$/.test(seed) && !document.documentElement.classList.contains("tc-seed-data")) {
      var bg = document.getElementById("tc-splash-bg"), im = new Image();
      im.onload = function () { if (bg && !done) bg.classList.add("on"); };
      im.src = "https://image.tmdb.org/t/p/w780" + seed;
    }
  } catch (e) { }
  function hide() {
    if (done) return; done = true; clearTimeout(timer);
    el.classList.add("out");
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 500);
  }
  // Dura SIEMPRE 1,5 s (haya cargado ya todo o no): ni más rápido ni más lento. (window.__TC_SPLASH_MS solo lo usan las pruebas automáticas.)
  var ms = typeof window.__TC_SPLASH_MS === "number" ? window.__TC_SPLASH_MS : 1500;
  timer = setTimeout(hide, ms);
  window.tcSplashHide = hide;
})();
