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
  // 14 dic 2026: las apps sin web pública (p. ej. UtzScan, aún no disponible) muestran «Próximamente» y, al tocarlo, abren un aviso breve
  //              (sin enlace externo), reutilizando el mismo tipo de ventana de la app. En TV no hay navegador: la fila va sin botón.
  function card(a) {
    var btn;
    if (isTV()) btn = "";
    else if (okUrl(a.url)) btn = '<a class="tc-app-dl" href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer" data-app="' + esc(a.id) + '">' + esc(tx(CFG.cta)) + "</a>";
    else btn = '<button type="button" class="tc-app-dl tc-app-soon" data-soon="' + esc(a.id) + '" data-soon-name="' + esc(a.name) + '">' + esc(L("Próximamente", "Coming soon")) + "</button>";
    return '<div class="settings-option tc-app-row tc-creator-row">' +
      '<span class="tc-app-ic tc-app-ic-img" aria-hidden="true"><img src="' + esc(a.icon) + '" alt="" width="46" height="46" loading="lazy" decoding="async"></span>' +
      '<div class="tc-app-main"><div class="label">' + esc(a.name) + '</div><div class="sub-label">' + esc(tx(a.text)) + "</div></div>" + btn + "</div>";
  }

  // Aviso «Próximamente»: misma ventana base de la app (.tc-profile-create-overlay / .tc-profile-create-dialog), sin emojis, sin enlace.
  var tcSoonOpen = false;
  function tcSoonClose() {
    var o = document.getElementById("tc-soon-overlay"); if (!o) return;
    o.classList.remove("open"); o.setAttribute("aria-hidden", "true"); tcSoonOpen = false;
    var back = o.__back; o.__back = null;
    if (back && back.focus && document.contains(back)) { try { back.focus({ preventScroll: true }); } catch (e) { } }
  }
  function tcSoonShow(name) {
    var o = document.getElementById("tc-soon-overlay");
    if (!o) {
      o = document.createElement("div");
      o.className = "tc-profile-create-overlay"; o.id = "tc-soon-overlay";
      o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true");
      o.setAttribute("aria-labelledby", "tc-soon-title"); o.setAttribute("aria-describedby", "tc-soon-text"); o.setAttribute("aria-hidden", "true");
      o.innerHTML = '<section class="tc-profile-create-dialog tc-soon-dialog">' +
        '<h3 id="tc-soon-title"></h3><p class="tc-profile-create-subtitle" id="tc-soon-text"></p>' +
        '<div class="tc-profile-create-actions"><button class="tc-profile-create-btn" type="button" data-soon-close>' + esc(L("Entendido", "Got it")) + "</button></div></section>";
      document.body.appendChild(o);
      o.addEventListener("click", function (e) {
        if (e.target === o || (e.target.closest && e.target.closest("[data-soon-close]"))) tcSoonClose();
      });
      window.addEventListener("keydown", function (e) {
        if (!tcSoonOpen) return;
        if (e.key === "Escape" || e.key === "GoBack" || e.key === "BrowserBack" || e.keyCode === 27 || e.keyCode === 461 || e.keyCode === 10009) {
          e.preventDefault(); e.stopPropagation(); tcSoonClose();
        }
      }, true);
    }
    o.__back = document.activeElement;
    o.querySelector("#tc-soon-title").textContent = L("Próximamente", "Coming soon");
    o.querySelector("#tc-soon-text").textContent = (name || "UtzScan") + " " + L("estará disponible muy pronto.", "will be available very soon.");
    o.classList.add("open"); o.setAttribute("aria-hidden", "false"); tcSoonOpen = true;
    setTimeout(function () { var b = o.querySelector("[data-soon-close]"); if (b) b.focus(); }, 60);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-soon]"); if (!b) return;
    e.preventDefault(); tcSoonShow(b.getAttribute("data-soon-name"));
  });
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
