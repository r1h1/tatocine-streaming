/**
 * TatoCine · js/ui/search-steady.js (12 dic 2026)
 * Regla del dueño: al buscar NO se mueve nada. En computadora, al pulsar Enter la portada muestra el primer resultado y, si su título ocupa más
 * renglones que el anterior (p. ej. «Spider-Man: …» en dos líneas), la portada —que crece de abajo hacia arriba— empujaba la barra de búsqueda
 * 72 px hacia arriba. Mientras haya texto en el buscador, el título de la portada conserva la altura que tenía al empezar a escribir
 * (si el nuevo es más largo, se corta con «…»). Al borrar la búsqueda o cambiar de sección se suelta.
 */
(function searchSteady() {
  var input = document.getElementById("search-input");
  if (!input) return;
  var locked = null, extra = [];
  function title() { return document.querySelector(".hero .hero-title"); }
  function lock() {
    var t = title(); if (!t || locked === t) return;
    unlock();
    var h = t.getBoundingClientRect().height; if (!h) return;
    var lh = parseFloat(getComputedStyle(t).lineHeight) || h, lines = Math.max(1, Math.round(h / lh));
    t.style.height = h + "px"; t.style.overflow = "hidden";
    t.style.display = "-webkit-box"; t.style.webkitBoxOrient = "vertical"; t.style.webkitLineClamp = String(lines);
    locked = t;
    // 14 dic 2026 (QA): «No se encontró…» quitaba la fila de datos y la descripción pasaba a 2 renglones: la barra bajaba 17 px.
    // El año, los datos y la descripción también conservan su alto mientras se busca (lo que sobra se corta, lo que falta queda vacío).
    ["#hero-year", "#hero-meta", "#hero-desc"].forEach(function (sel) {
      var el = document.querySelector(sel); if (!el) return;
      var r = el.getBoundingClientRect(); if (!r.height) return;
      el.style.height = r.height + "px"; el.style.minHeight = r.height + "px"; el.style.overflow = "hidden";
      el.style.display = getComputedStyle(el).display;                 // «No se encontró…» oculta la fila de datos vacía: aquí conserva su sitio
      if (sel === "#hero-desc") {                                       // texto más largo: se corta con «…», sin cambiar de alto
        var dl = parseFloat(getComputedStyle(el).lineHeight) || r.height;
        el.style.display = "-webkit-box"; el.style.webkitBoxOrient = "vertical"; el.style.webkitLineClamp = String(Math.max(1, Math.round(r.height / dl)));
      }
      extra.push(el);
    });
  }
  function unlock() {
    extra.forEach(function (el) { el.style.height = ""; el.style.minHeight = ""; el.style.overflow = ""; el.style.display = ""; el.style.webkitBoxOrient = ""; el.style.webkitLineClamp = ""; });
    extra = [];
    if (!locked) return;
    var t = locked; locked = null;
    t.style.height = ""; t.style.overflow = ""; t.style.display = ""; t.style.webkitBoxOrient = ""; t.style.webkitLineClamp = "";
  }
  function sync() { if (String(input.value || "").trim()) lock(); else unlock(); }
  input.addEventListener("input", sync);
  input.addEventListener("keydown", function (e) { if (e.key === "Enter") sync(); }, true);
  if (typeof decorate === "function" && typeof window.switchView === "function") {
    decorate("switchView", function (orig) { return function () { unlock(); return orig.apply(this, arguments); }; });
  }
})();
