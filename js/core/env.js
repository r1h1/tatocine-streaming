/**
 * TatoCine · js/core/env.js
 * Detección de entorno (TV, standalone, desarrollo), utilidades de arranque y aviso de consola.
 * Script clásico (sin módulos): comparte el ámbito global con el resto de js/ para que los
 * manejadores inline y las funciones de otras capas sigan funcionando. Orden de carga: ver index.html.
 */
    var IDLE = window.requestIdleCallback
      ? function (fn) { window.requestIdleCallback(fn, { timeout: 2500 }); }
      : function (fn) { setTimeout(fn, 400); };
    var IS_LOCAL_DEV = (/^(localhost|127\.0\.0\.1|\[::1\]|.*\.localhost)$/.test(location.hostname) && location.port !== "47321") || location.protocol === "file:";   // :47321 = servidor local de las apps (Mac, iPhone, Windows): no es desarrollo
    var IS_TV = /SmartTV|Tizen|Web0S|WebOS|HbbTV|NetCast|BRAVIA|VIDAA|Android TV|AFT[A-Z]|CrKey|GoogleTV|SMART-TV|Xbox|PlayStation|Roku|Hisense|Philips|SonyDTV|Toshiba/i.test(navigator.userAgent) || /[?&]tv=1/.test(location.search);
    if (!IS_TV && document.documentElement.classList.contains("tc-tv")) IS_TV = true;          // detectado en js/boot.js (sin ratón ni pantalla táctil, o agente de TV)
    var IS_STANDALONE = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true || /TatoCine(TV|App)\//.test(navigator.userAgent);   // la APK ya ES la app instalada
    if (IS_TV) document.body.classList.add("tv-mode");
    if (IS_STANDALONE) document.body.classList.add("standalone");

    // ---- Navegador (2 dic 2026): se detecta UNA vez y se marca en <html> para que CSS y JS usen el camino más barato en cada uno ----
    //  tc-br-chromium / tc-br-safari / tc-br-firefox  ·  tc-br-old = Chromium < 80 (TVs 2018–2019, WebView viejos: menos efectos, sin desenfoques)
    var TC_BROWSER = (function () {
      var ua = navigator.userAgent || "", m;
      var r = { engine: "other", major: 0, old: false };
      if ((m = /(?:Chrome|Chromium|CriOS)\/(\d+)/.exec(ua))) { r.engine = "chromium"; r.major = +m[1]; r.old = r.major < 80; }
      else if ((m = /Firefox\/(\d+)/.exec(ua))) { r.engine = "firefox"; r.major = +m[1]; r.old = r.major < 78; }
      else if (/Safari\//.test(ua) && (m = /Version\/(\d+)/.exec(ua))) { r.engine = "safari"; r.major = +m[1]; r.old = r.major < 14; }
      try { var h = document.documentElement.classList; h.add("tc-br-" + r.engine); if (r.old) h.add("tc-br-old"); } catch (e) { }
      return r;
    })();

    // ---- Consola: aviso para evitar engaños (self-XSS) ----
    (function consoleWarning() {
      try {
        console.log("%c¡CUIDADO!", "color:#fff;background:#c62828;font-size:34px;font-weight:800;padding:6px 14px;border-radius:8px");
        console.log("%cEsta consola es solo para desarrolladores. No puedes acceder aquí.\nSi alguien te pidió copiar y pegar algo en esta ventana, es un intento de engaño: pueden robar tus perfiles y tus datos.\nNo pegues ni ejecutes código que no entiendas.", "font-size:15px;line-height:1.7");
        console.log("%cNo modifiques el código, el almacenamiento ni los valores de esta página: cambiar algo desde aquí puede dañar la estabilidad de TatoCine y borrar tus perfiles.\nDo not change code, storage or values from here: it can break TatoCine's stability and erase your profiles.", "color:#ffd54f;font-size:13px;line-height:1.5");
      } catch (e) { }
    })();
