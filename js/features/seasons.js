/**
 * TatoCine · js/features/seasons.js (12 dic 2026) — TEMPORADAS SEGÚN EL PAÍS (pedido del dueño).
 * ─────────────────────────────────────────────────────────────────────────────────────────────
 *  1. Fila «Para estas fechas · …» en Inicio (y en Niños, sin terror ni suspenso, solo apto para todos): Navidad, Semana Santa/Pascua,
 *     San Valentín, Halloween / Día de Muertos, vacaciones de verano e invierno. Usa palabras clave de TMDB (with_keywords) y va justo
 *     después del Top 10. Es una capa aparte: no toca holiday.js (saludo del 24 y 31), ni el tema «Navidad» del buscador, ni las listas de la IA.
 *  2. Tema visual de la temporada con solo CSS (css/32-temporadas.css): html.tc-theme-xmas / -winter / -summer / -halloween / -spring.
 *     Adornos SVG pequeños y un brillo de color; sin animaciones pesadas; en TV y modo ligero, solo el acento.
 *  Hemisferio y clima: país de tcUserRegion() (zona horaria). Verano e invierno solo en países con estaciones marcadas
 *  (Europa, EE. UU., Canadá, Turquía, China, Japón, Corea, Cono Sur, Australia…); en los trópicos solo las fiestas.
 *  Ajustes → «Temporadas»: «Tema» y «Para estas fechas» se pueden apagar (localStorage tatoSeasonsV1).
 * Script clásico. ?tcseason=xmas|holyweek|easter|valentine|halloween|summer|winter fuerza una temporada (para probar).
 */
var TC_SEASON_KEY = "tatoSeasonsV1";
function tcSeasonPrefs() { var p = null; try { p = JSON.parse(localStorage.getItem(TC_SEASON_KEY) || "null"); } catch (e) { } return { theme: !(p && p.theme === false), row: !(p && p.row === false) }; }
function tcSeasonSave(p) { try { localStorage.setItem(TC_SEASON_KEY, JSON.stringify(p)); } catch (e) { } }

/** Domingo de Pascua (algoritmo de Meeus/Butcher, calendario gregoriano). */
function tcEasterDate(y) {
  var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
}
var TC_SEASON_NORTH = /^(US|CA|GB|IE|FR|DE|AT|CH|BE|NL|LU|DK|SE|NO|FI|IS|PL|CZ|SK|HU|RO|BG|HR|SI|RS|BA|ME|MK|AL|GR|IT|ES|PT|TR|UA|MD|LT|LV|EE|BY|RU|CN|JP|KR|MN|KZ)$/;
var TC_SEASON_SOUTH = /^(AR|CL|UY|AU|NZ|ZA)$/;
var TC_SEASON_HOLYWEEK = /^(GT|MX|SV|HN|NI|CR|PA|CO|VE|EC|PE|BO|PY|AR|CL|UY|DO|PR|CU|ES|PT|BR|PH|PL|IT)$/;
var TC_SEASON_DEAD = /^(MX|GT)$/;

function tcSeasonRegion() { try { return typeof tcUserRegion === "function" ? String(tcUserRegion() || "") : ""; } catch (e) { return ""; } }

/** Temporada de hoy para el país: { id, theme, es, en, kw, genres? } o null. */
function tcSeasonNow(date, region) {
  var forced = (location.search.match(/[?&]tcseason=([a-z]+)/) || [])[1];
  var d = date || new Date(), y = d.getFullYear(), md = (d.getMonth() + 1) * 100 + d.getDate(), r = region || tcSeasonRegion();
  var north = TC_SEASON_NORTH.test(r), south = TC_SEASON_SOUTH.test(r);
  var S = {
    xmas: { id: "xmas", theme: "xmas", es: "Navidad", en: "Christmas", kw: "207317|5570|260365" },
    holyweek: { id: "holyweek", theme: "spring", es: "Semana Santa", en: "Holy Week", kw: "209592|230097|3036" },
    easter: { id: "easter", theme: "spring", es: "Pascua", en: "Easter", kw: "9921|9923|230097" },
    valentine: { id: "valentine", theme: "", es: "San Valentín", en: "Valentine's Day", kw: "160404", genres: "10749" },
    halloween: { id: "halloween", theme: "halloween", es: TC_SEASON_DEAD.test(r) ? "Halloween y Día de Muertos" : "Halloween", en: TC_SEASON_DEAD.test(r) ? "Halloween and Day of the Dead" : "Halloween", kw: "3335|209789|232795" },
    summer: { id: "summer", theme: "summer", es: "Vacaciones de verano", en: "Summer vacation", kw: "14714|13088|966" },
    winter: { id: "winter", theme: "winter", es: "Invierno", en: "Winter", kw: "1442|10794" }
  };
  if (forced && S[forced]) return S[forced];
  if (md >= 1120 || md <= 106) return S.xmas;                                                   // 20 nov – 6 ene
  var e = tcEasterDate(y), dd = Math.round((new Date(y, d.getMonth(), d.getDate()) - e) / 864e5);
  if (dd >= -9 && dd <= 1) return TC_SEASON_HOLYWEEK.test(r) ? S.holyweek : S.easter;           // Domingo de Ramos – lunes de Pascua
  if (md >= 201 && md <= 214) return S.valentine;
  if (md >= 1001 && md <= 1102) return S.halloween;
  if ((north && md >= 621 && md <= 831) || (south && (md >= 107 && md <= 228))) return S.summer;
  if ((north && (md >= 107 && md <= 320)) || (south && md >= 621 && md <= 922)) return S.winter;
  return null;
}
/** Tema visual (puede durar más que la fila): Navidad de noviembre a finales de enero; invierno/verano por hemisferio. */
function tcSeasonTheme(date, region) {
  var forced = (location.search.match(/[?&]tcseason=([a-z]+)/) || [])[1];
  var s = tcSeasonNow(date, region);
  if (forced) return s ? s.theme : "";
  var d = date || new Date(), md = (d.getMonth() + 1) * 100 + d.getDate();
  if (md >= 1101 || md <= 131) return "xmas";
  return s ? s.theme : "";
}
function tcApplySeasonTheme() {
  var root = document.documentElement, names = ["xmas", "winter", "summer", "halloween", "spring"];
  names.forEach(function (n) { root.classList.remove("tc-theme-" + n); });
  if (!tcSeasonPrefs().theme) return;
  var t = tcSeasonTheme();
  if (t) root.classList.add("tc-theme-" + t);
}

(function seasonsLayer() {
  tcApplySeasonTheme();
  if (typeof decorate !== "function") return;

  function seasonRow(view) {
    var s = tcSeasonNow();
    if (!s || !tcSeasonPrefs().row) return;
    var kids = view === "kids";
    var snapshot = catalogRequestId;
    var base = "&with_keywords=" + s.kw + "&sort_by=popularity.desc&include_adult=false" + (s.genres ? "&with_genres=" + s.genres : "");
    var mq = kids ? base + "&certification_country=US&certification.lte=G&without_genres=27,53,80,10749" : base + "&vote_count.gte=40";
    var tq = kids ? base.replace(/&with_genres=\d+/, "") + "&with_genres=10762|16&without_genres=80,9648" : base + "&vote_count.gte=10";
    if (kids && s.id === "valentine") return;                                                      // San Valentín no es para la sección Niños
    Promise.all([fetchTMDB("/discover/movie", mq).catch(function () { return null; }), fetchTMDB("/discover/tv", tq).catch(function () { return null; })]).then(function (res) {
      if (snapshot !== catalogRequestId || currentView !== view) return;
      var mv = ((res[0] && res[0].results) || []).filter(function (x) { return x && x.poster_path; }).map(mapMovieResult);
      var tv = ((res[1] && res[1].results) || []).filter(function (x) { return x && x.poster_path; }).map(mapTvResult);
      var out = [], i = 0;
      while ((mv.length || tv.length) && out.length < 20) { if (mv.length && (i % 3 !== 2 || !tv.length)) out.push(mv.shift()); else if (tv.length) out.push(tv.shift()); i++; }
      if (out.length < 6) return;
      var title = L("Para estas fechas · ", "For the season · ") + L(s.es, s.en);
      if ($rowsContainer.querySelector(".tc-season-row")) return;
      renderRow(title, out);
      var rows = $rowsContainer.querySelectorAll(".row.catalog-row"), row = rows[rows.length - 1];
      if (!row) return;
      row.classList.add("tc-season-row");
      row.setAttribute("data-season", s.id);
      // Justo después del Top 10 (o de la segunda fila del catálogo); si aún no existen, se queda donde cayó.
      var all = Array.prototype.slice.call($rowsContainer.querySelectorAll(".row.catalog-row")).filter(function (x) { return x !== row; });
      var anchor = null;
      all.forEach(function (x) { if (!anchor && x.querySelector(".top10-rank-badge")) anchor = x; });
      if (!anchor) anchor = all[view === "kids" ? 0 : 1] || null;
      if (anchor && anchor.nextSibling !== row) anchor.parentNode.insertBefore(row, anchor.nextSibling);
    });
  }
  ["loadHomeView", "loadKidsView"].forEach(function (fn) {
    decorate(fn, function (orig) {
      return function () {
        var r = orig.apply(this, arguments), v = fn === "loadHomeView" ? "home" : "kids", snap = catalogRequestId;
        // espera a que el catálogo principal esté pintado (sin competir con la portada)
        var tries = 0;
        (function wait() {
          if (snap !== catalogRequestId || currentView !== v) return;
          if ($rowsContainer.querySelectorAll(".row.catalog-row").length >= 2 || tries > 40) { seasonRow(v); return; }
          tries++; setTimeout(wait, 250);
        })();
        return r;
      };
    });
  });

  // Ajustes → «Temporadas»: dos botones como los de Accesibilidad.
  function syncButtons() {
    var p = tcSeasonPrefs();
    [["tc-season-theme-btn", p.theme], ["tc-season-row-btn", p.row]].forEach(function (x) {
      var b = document.getElementById(x[0]); if (b) { b.setAttribute("aria-pressed", String(x[1])); b.classList.toggle("on", x[1]); }
    });
  }
  function mountSetting() {
    var anchor = document.querySelector(".settings-option.a11y-option");
    if (!anchor || document.getElementById("settings-seasons")) return;
    var el = document.createElement("div");
    el.className = "settings-option a11y-option";
    el.id = "settings-seasons";
    el.setAttribute("data-adult-only", "");
    el.innerHTML = '<div><div class="label">' + L("Temporadas", "Seasons") + '</div><div class="sub-label">' + L("Tema y películas para estas fechas, según tu país", "Theme and movies for the season, based on your country") + "</div></div>" +
      '<div class="a11y-controls"><button class="danger-btn" type="button" id="tc-season-theme-btn" aria-pressed="true" data-act="tc-season-theme">' + L("Tema", "Theme") + "</button>" +
      '<button class="danger-btn" type="button" id="tc-season-row-btn" aria-pressed="true" data-act="tc-season-row">' + L("Para estas fechas", "For the season") + "</button></div>";
    anchor.parentNode.insertBefore(el, anchor.nextSibling);
    syncButtons();
  }
  if (typeof registerAction === "function") {
    registerAction("tc-season-theme", function () { var p = tcSeasonPrefs(); p.theme = !p.theme; tcSeasonSave(p); tcApplySeasonTheme(); syncButtons(); });
    registerAction("tc-season-row", function () {
      var p = tcSeasonPrefs(); p.row = !p.row; tcSeasonSave(p); syncButtons();
      if (!p.row) { var r = document.querySelector(".tc-season-row"); if (r) r.parentNode.removeChild(r); }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountSetting); else mountSetting();
})();
