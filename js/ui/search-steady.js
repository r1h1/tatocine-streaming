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
  var locked = null;
  function title() { return document.querySelector(".hero .hero-title"); }
  function lock() {
    var t = title(); if (!t || locked === t) return;
    unlock();
    var h = t.getBoundingClientRect().height; if (!h) return;
    var lh = parseFloat(getComputedStyle(t).lineHeight) || h, lines = Math.max(1, Math.round(h / lh));
    t.style.height = h + "px"; t.style.overflow = "hidden";
    t.style.display = "-webkit-box"; t.style.webkitBoxOrient = "vertical"; t.style.webkitLineClamp = String(lines);
    locked = t;
  }
  function unlock() {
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
