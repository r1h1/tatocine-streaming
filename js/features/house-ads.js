/**
 * TatoCine · js/features/house-ads.js — «Del creador de TatoCine» en la pestaña Apps (12 dic 2026, pedido del dueño).
 *  · Las apps del creador (js/data/house-ads.js) salen SOLO en la pestaña Apps, debajo del título, antes de las descargas de TatoCine.
 *  · Ya no hay anuncios en Inicio, secciones, ficha, Ajustes ni ventana periódica (se quitaron). La única ventana es «Sígueme en Instagram».
 *  · Misma tarjeta de la app (fondo #1c1c1e, hilo fino, pastilla blanca) con la firma «Por el creador de TatoCine». Toda la tarjeta es el
 *    enlace directo. En TV no hay navegador para abrir enlaces: la tarjeta se muestra sin enlace.
 * Script clásico (sin módulos). Sin gap en flex ni `inset` (Chromium 68).
 */
(function creatorApps() {
  try { localStorage.removeItem("tatoHouseAdsPreview"); localStorage.removeItem("tatoHouseAdsClockV1"); } catch (e) { }   // restos de la vista previa de anuncios
  var CFG = typeof TC_HOUSE_ADS !== "undefined" ? TC_HOUSE_ADS : null;
  if (!CFG || !CFG.items || !CFG.items.length || typeof decorate !== "function") return;
  var tx = function (o) { return o ? (typeof L === "function" ? L(o.es, o.en) : o.es) : ""; };
  var esc = function (s) { return typeof escapeHTML === "function" ? escapeHTML(String(s)) : String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var okUrl = function (u) { return /^https:\/\/[^\s"'<>]+$/.test(String(u || "")); };
  var isTV = function () { return document.documentElement.classList.contains("tc-tv") || document.body.classList.contains("tv-mode"); };

  // 12 dic 2026: mismo diseño que las filas de descarga de TatoCine (Google TV, Android…): icono, nombre, frase y botón blanco.
  function card(a) {
    var btn = isTV() || !okUrl(a.url) ? "" : '<a class="tc-app-dl" href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer" data-app="' + esc(a.id) + '">' + esc(tx(CFG.cta)) + "</a>";
    return '<div class="settings-option tc-app-row tc-creator-row">' +
      '<span class="tc-app-ic tc-app-ic-img" aria-hidden="true"><img src="' + esc(a.icon) + '" alt="" width="46" height="46" loading="lazy" decoding="async"></span>' +
      '<div class="tc-app-main"><div class="label">' + esc(a.name) + '</div><div class="sub-label">' + esc(tx(a.text)) + "</div></div>" + btn + "</div>";
  }
  decorate("renderAppsView", function (orig) {
    return function () {
      var r = orig.apply(this, arguments);
      try {
        var rows = document.getElementById("rows-container"), head = rows && rows.querySelector(".tc-apps-page .fav-head");
        if (head && !rows.querySelector(".tc-creator-apps")) {
          var el = document.createElement("section");
          el.className = "tc-creator-apps";
          el.setAttribute("aria-label", tx(CFG.title));
          el.innerHTML = '<h2 class="row-title tc-apps-h">' + esc(tx(CFG.title)) + '</h2><p class="tc-apps-intro">' + esc(tx(CFG.sub)) + "</p>" +
            '<div class="tc-apps-grid">' + CFG.items.map(card).join("") + "</div>";
          head.parentNode.insertBefore(el, head.nextSibling);
        }
      } catch (e) { }
      return r;
    };
  });
})();
