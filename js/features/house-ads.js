/**
 * TatoCine · js/features/house-ads.js (11 dic 2026)
 * Banners de ANUNCIOS PROPIOS (apps del creador: TiniTravel, UFOScan…). Configuración y textos: js/data/house-ads.js.
 *  · APAGADOS por defecto (`enabled: false`): no se crea nada en la página ni se descarga ningún icono.
 *  · Vista previa en un navegador: ?tcads=1 (se recuerda; ?tcads=0 la quita).
 *  · Lugares: portada (después de la fila 3 y de la 11), final de búsquedas/secciones/Mi cine, final de la ficha y final de Ajustes.
 *  · Nunca: reproductor, selector de perfiles, perfiles Niño ni televisores (no hay navegador para abrir el enlace).
 *  · Etiqueta clara «Anuncios propios» / «Own ads»: no son de terceros. Al tocarlos se abre el producto en otra pestaña.
 * Script clásico (sin módulos). Sin gap en flex ni `inset` (Chromium 68).
 */
(function houseAds() {
  var CFG = typeof TC_HOUSE_ADS !== "undefined" ? TC_HOUSE_ADS : null;
  if (!CFG || !CFG.items || !CFG.items.length) return;
  var preview = false;
  try {
    var q = /[?&]tcads=([01])\b/.exec(location.search);
    if (q) { if (q[1] === "1") localStorage.setItem("tatoHouseAdsPreview", "1"); else localStorage.removeItem("tatoHouseAdsPreview"); }
    preview = localStorage.getItem("tatoHouseAdsPreview") === "1";
  } catch (e) { }
  if (!CFG.enabled && !preview) return;

  var isTV = document.documentElement.classList.contains("tc-tv") || document.body.classList.contains("tv-mode");
  if (isTV) return;
  var kid = function () { try { return typeof isKidProfile === "function" && isKidProfile(); } catch (e) { return false; } };
  var en = function () { return typeof L === "function" && L("es", "en") === "en"; };
  var txt = function (o) { return o ? (en() ? o.en || o.es : o.es || o.en) || "" : ""; };
  var esc = function (s) { return typeof escapeHTML === "function" ? escapeHTML(String(s)) : String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var okUrl = function (u) { return /^https:\/\/[^\s"'<>]+$/.test(String(u || "")); };
  var turn = Math.floor(Math.random() * 1000);

  function pick(slot) {
    var list = CFG.items.filter(function (a) { return a && okUrl(a.url) && (!a.slots || a.slots.indexOf(slot) >= 0); });
    if (!list.length) return null;
    return list[(turn++) % list.length];
  }
  function bannerHTML(a, slot) {
    return '<a class="tc-hads-card" href="' + esc(a.url) + '" target="_blank" rel="noopener" data-ad="' + esc(a.id) + '" style="--hads-accent:' + esc(a.accent || "#fff") + '">' +
      '<img class="tc-hads-icon" src="' + esc(a.icon) + '" alt="" width="56" height="56" loading="lazy" decoding="async">' +
      '<span class="tc-hads-main"><span class="tc-hads-tag">' + esc(txt(CFG.label) || (en() ? "Own ads" : "Anuncios propios")) + '</span>' +
      '<span class="tc-hads-name">' + esc(a.name) + '</span><span class="tc-hads-text">' + esc(txt(a.text)) + "</span></span>" +
      '<span class="tc-hads-cta">' + esc(txt(a.cta) || (en() ? "Learn more" : "Conocer")) + "</span></a>";
  }
  function makeSlot(slot) {
    if (kid()) return null;
    var a = pick(slot); if (!a) return null;
    var el = document.createElement("aside");
    el.className = "tc-hads tc-hads-" + slot;
    el.setAttribute("aria-label", txt(CFG.label) || "Anuncios propios");
    el.innerHTML = bannerHTML(a, slot);
    return el;
  }

  /* Portada y listas: todo se dibuja dentro de #rows-container; se observa y se agregan los espacios sin tocar esa lógica. */
  var rows = document.getElementById("rows-container");
  if (rows && window.MutationObserver) {
    var busy = false;
    var place = function () {
      if (busy) return; busy = true;
      try {
        var view = typeof currentView !== "undefined" ? currentView : "home";
        var kids = rows.children, rowEls = [], hasCards = false, i;
        for (i = 0; i < kids.length; i++) {
          var c = kids[i];
          if (c.classList.contains("tc-hads")) continue;
          if (c.classList.contains("catalog-row") || c.classList.contains("row")) rowEls.push(c);
          if (!hasCards && c.querySelector && c.querySelector(".card, .movie-card, img")) hasCards = true;
        }
        if (view === "home") {
          [3, 11].forEach(function (n) {
            var r = rowEls[n - 1];
            if (r && !(r.nextElementSibling && r.nextElementSibling.classList.contains("tc-hads"))) { var s = makeSlot("home"); if (s) rows.insertBefore(s, r.nextSibling); }
          });
        } else if (hasCards && !rows.querySelector(".tc-hads-list")) {
          var s2 = makeSlot("list"); if (s2) rows.appendChild(s2);
        }
      } catch (e) { }
      busy = false;
    };
    var t = null;
    new MutationObserver(function () { clearTimeout(t); t = setTimeout(place, 400); }).observe(rows, { childList: true });
  }

  /* Ficha: al final del cuerpo (después de «Para ti»), un anuncio distinto cada vez que se abre. */
  var det = document.getElementById("details-modal"), body = document.getElementById("details-body");
  if (det && body && window.MutationObserver) {
    new MutationObserver(function () {
      if (!det.classList.contains("open")) return;
      var old = body.querySelector(".tc-hads"); if (old) old.parentNode.removeChild(old);
      var s = makeSlot("details"); if (s) body.appendChild(s);
    }).observe(det, { attributes: true, attributeFilter: ["class"] });
  }

  /* Ajustes: al final. */
  var set = document.querySelector("#settings-modal .modal-body");
  if (set) { var s3 = makeSlot("settings"); if (s3) set.appendChild(s3); }
})();
