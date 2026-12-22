/**
 * TatoCine · js/features/onboarding.js
 * 9 dic 2026 · Primer uso que ya personaliza (pendientes: «Elige 3 películas»). Al crear un perfil de adulto, la primera vez que se abre
 * aparece «Elija 3 que ya vio y le gustaron» con lo más visto de la semana. Cada elección cuenta como «me gustó» (watched.js → setUserRating),
 * así «Hecho para ti», «Porque te gustó…» y TatoCine IA aciertan desde el minuto cero. Se puede omitir. Funciona con el control de la TV.
 * profile-ui.js (createLocalProfile) deja la marca tatoProfile_<id>_tatoOnboard = "1".
 */
var ONB_KEY = "tatoOnboard", ONB_MIN = 3, ONB_MAX = 10;
var onbPicked = {}, onbItems = [];

function onbPending() {
  try { return localStorage.getItem(profileStorageKey(ONB_KEY)) === "1"; } catch (e) { return false; }
}
function onbDone() { safeStorageRemove(profileStorageKey(ONB_KEY)); }
function onbCount() { return Object.keys(onbPicked).length; }

function onbOverlay() {
  var o = document.getElementById("tc-onb-overlay");
  if (o) return o;
  o = document.createElement("div");
  o.id = "tc-onb-overlay"; o.className = "tc-profile-create-overlay tc-onb";
  o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-labelledby", "tc-onb-title");
  o.innerHTML = '<section class="tc-profile-create-dialog tc-onb-dialog">' +
    '<h3 id="tc-onb-title">' + escapeHTML(L("Elija 3 que ya vio y le gustaron", "Pick 3 you've seen and liked")) + "</h3>" +
    '<p class="tc-profile-create-subtitle">' + escapeHTML(L("Así «Hecho para ti» y TatoCine IA aciertan desde hoy. Puede elegir hasta " + ONB_MAX + ".", "So “Made for you” and TatoCine AI get it right from day one. You can pick up to " + ONB_MAX + ".")) + "</p>" +
    '<div class="tc-onb-grid" id="tc-onb-grid"><p class="tc-onb-wait">' + escapeHTML(L("Cargando lo más visto…", "Loading what's popular…")) + "</p></div>" +
    '<div class="tc-profile-create-actions tc-onb-actions"><button type="button" class="tc-profile-cancel-btn" data-onb="skip">' + escapeHTML(L("Omitir", "Skip")) + "</button>" +
    '<button type="button" class="tc-profile-create-btn" data-onb="done" disabled></button></div></section>';
  document.body.appendChild(o);
  o.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-onb]"); if (!t) return;
    var a = t.getAttribute("data-onb");
    if (a === "skip") onbClose(false);
    else if (a === "done") { if (onbCount() >= ONB_MIN) onbClose(true); }
    else if (a === "pick") onbToggle(t);
  });
  window.addEventListener("keydown", function (e) {
    if (!o.classList.contains("open")) return;
    if (e.key === "Escape" || e.key === "GoBack" || e.key === "BrowserBack" || e.keyCode === 461 || e.keyCode === 10009) { e.preventDefault(); e.stopPropagation(); onbClose(false); }
  }, true);
  return o;
}
function onbPaintCount() {
  var b = document.querySelector('#tc-onb-overlay [data-onb="done"]'); if (!b) return;
  var n = onbCount();
  b.disabled = n < ONB_MIN;
  b.textContent = n < ONB_MIN ? L("Elija " + (ONB_MIN - n) + " más", "Pick " + (ONB_MIN - n) + " more") : L("Listo · " + n, "Done · " + n);
}
function onbToggle(btn) {
  var k = btn.getAttribute("data-k");
  if (onbPicked[k]) delete onbPicked[k];
  else { if (onbCount() >= ONB_MAX) { showToast(L("Máximo " + ONB_MAX, "Up to " + ONB_MAX)); return; } onbPicked[k] = true; }
  btn.classList.toggle("on", !!onbPicked[k]); btn.setAttribute("aria-pressed", onbPicked[k] ? "true" : "false");
  if (typeof tcHaptic === "function") tcHaptic("select");
  onbPaintCount();
}
function onbRender(list) {
  var g = document.getElementById("tc-onb-grid"); if (!g) return;
  onbItems = list;
  g.innerHTML = list.map(function (m) {
    var k = m.media_type + ":" + m.id, name = m.title || m.name || "";
    return '<button type="button" class="tc-onb-tile" data-onb="pick" data-k="' + escapeHTML(k) + '" aria-pressed="false" aria-label="' + escapeHTML(name) + '">' +
      '<img alt="" loading="lazy" decoding="async" src="' + escapeHTML(IMG_CARD + m.poster_path) + '" data-fb="poster"/>' +
      '<span class="tc-onb-check" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>' +
      '<span class="tc-onb-name">' + escapeHTML(name) + "</span></button>";
  }).join("");
  onbPaintCount();
  setTimeout(function () { var f = g.querySelector(".tc-onb-tile"); if (f) f.focus(); }, 80);
}
function onbOpen() {
  var o = onbOverlay();
  onbPicked = {};
  o.classList.add("open"); document.body.style.overflow = "hidden";
  Promise.all([fetchTMDB("/trending/movie/week", "&page=1"), fetchTMDB("/trending/tv/week", "&page=1"), fetchTMDB("/movie/top_rated", "&page=1")]).then(function (r) {
    var seen = {}, out = [], today = new Date().toISOString().slice(0, 10);
    function add(arr, t) { (arr || []).forEach(function (m) { m.media_type = m.media_type || t; var k = m.media_type + ":" + m.id; if (!m.poster_path || seen[k] || m.adult) return;
      var rd = m.release_date || m.first_air_date || ""; if (!rd || rd > today) return; /* solo lo ya estrenado: «que ya vio» */ seen[k] = 1; out.push(m); }); }
    var mv = (r[0] && r[0].results) || [], tv = (r[1] && r[1].results) || [], top = (r[2] && r[2].results) || [];
    for (var i = 0; i < 20; i++) { add([mv[i]].filter(Boolean), "movie"); add([tv[i]].filter(Boolean), "tv"); if (i < 10) add([top[i]].filter(Boolean), "movie"); }
    onbRender(out.slice(0, 36));
  }).catch(function () { onbClose(false); });
}
function onbClose(save) {
  var o = document.getElementById("tc-onb-overlay"); if (!o) return;
  if (save && typeof setUserRating === "function") {
    onbItems.forEach(function (m) {
      var k = m.media_type + ":" + m.id; if (!onbPicked[k]) return;
      setUserRating({ id: m.id, type: m.media_type, title: m.title || m.name || "", bg: m.backdrop_path || m.poster_path || "" }, 1, m.genre_ids || []);
    });
    showToast(L("Listo: ya conozco un poco sus gustos", "Done: I know your taste a little now"));
    if (typeof currentView !== "undefined" && currentView === "home" && typeof switchView === "function") setTimeout(function () { switchView("home", false); }, 300);
  }
  onbDone();
  o.classList.remove("open"); document.body.style.overflow = "";
}
(function () {
  if (!onbPending()) return;
  var t0 = Date.now();
  (function wait() {
    if (Date.now() - t0 > 30000) return;
    var ready = document.body && document.body.classList.contains("app-ready");
    var busy = document.querySelector("#tc-profile-overlay.open, .tc-kid-lock.open, #tc-legal-overlay.open, #disclaimer-modal.open, .modal.open");
    if (!ready || busy) { setTimeout(wait, 400); return; }
    if (isKidProfile() || isGuestProfile()) { onbDone(); return; }
    onbOpen();
  })();
})();
