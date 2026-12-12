/**
 * TatoCine · js/player/player-robust.js
 * Reproductor más robusto (se añade con decorate(), sin editar player.js):
 *   1. Cambio automático de servidor: si el servidor elegido no termina de cargar en PLAYER_LOAD_TIMEOUT ms (8 s; antes 12)
 *      se prueba el siguiente (primero los de tu idioma) y se avisa con un mensaje. No toca el servidor
 *      predeterminado de los Ajustes.
 *   2. Memoria por título: se recuerda el último servidor que funcionó (o que elegiste a mano) para ESE título
 *      y se usa la próxima vez; el resto de títulos siguen con tu servidor predeterminado.
 *   3. Al cambiar de episodio se mantiene el servidor que está funcionando (antes volvía al inicial).
 * Un servidor «sano»: OP1 cuando envía sus mensajes «mm:…» y OP2 (videoapi) con «bridge_ready» (source «vidapi-player»; su página de
 * «Contenido no disponible» no envía nada → se pasa al siguiente); los demás cuando su iframe termina de cargar.
 * Si la página de OP1/OP2 ya cargó pero el mensaje no llegó en 8 s (TV con la caché fría: medido 8 s o más), se espera hasta 20 s antes de cambiar.
 * Orden del cambio automático (FALLBACK_ORDER, medido en la TV y el PC, nov 2026): OP1 720p estable → OP4 1080p → OP2 480p → OP3 (videoapp,
 * respaldo de OP2 en otro dominio; antes tukiplay, caído) → OP5 (anuncios; con sandbox). La app de TV además avisa al instante («tc-player-unavailable») si el documento dice «no disponible».
 * Límite: un servidor sin mensajes que responde con una página de error también «carga».
 */
var PLAYER_LOAD_TIMEOUT = 8000, PLAYER_SLOW_TIMEOUT = 20000, FALLBACK_ORDER = ["OP2", "OP1", "OP1S", "VIM", "OP3", "OP4", "OP5"], TITLE_SERVER_KEY = "tatoTitleServer", TITLE_SERVER_MAX = 200;
// Hotfix 7 dic 2026 («me salió advertencia de virus en la compu»): VideoAPI (OP2) y VideoApp (OP3) cargan dentro de su reproductor un script de
// anuncios emergentes (aarems.org, red de «popunder»). El sandbox ya impide que abra ventanas, pero los antivirus de Windows (Defender, Avast,
// ESET…) ven la conexión y avisan «amenaza bloqueada» como si fuera de TatoCine. En navegadores se empieza con MovieMaster (OP1, sin ese script)
// y luego UnLimPlay (OP4); VideoAPI/VideoApp quedan al final como respaldo. En la app de TV (TatoNative) todo sigue igual: la APK bloquea anuncios.
// 8 dic 2026: lo mismo en TODOS los dispositivos (web, PWA, Mac, Windows, Android y TV): MovieMaster primero siempre.
var TC_WEB_SAFE_FIRST = true;
FALLBACK_ORDER = ["OP1", "OP1S", "OP4", "VIM", "OP2", "OP3", "OP5"];
// 12 dic 2026 (pedido del dueño): servidores según el idioma. En español, SIEMPRE Latino (OP1 = MovieMaster lang=LAT). En inglés y los demás
// idiomas, primero subtitulado / audio original (OP1S = MovieMaster lang=SUB; MovieMaster solo acepta LAT y SUB) y después el orden de siempre.
function tcLangIsSpanish() { var l = typeof UI_LANG !== "undefined" ? String(UI_LANG || "es") : "es"; return /^es/i.test(l); }
function tcFallbackOrder() { return tcLangIsSpanish() ? ["OP1", "OP1S", "OP4", "VIM", "OP2", "OP3", "OP5"] : ["OP1S", "OP1", "OP4", "VIM", "OP2", "OP3", "OP5"]; }
var titleServers = readLocalJSON(profileStorageKey(TITLE_SERVER_KEY), {});
if (!titleServers || typeof titleServers !== "object" || Array.isArray(titleServers)) titleServers = {};
var fb = { tried: {}, timer: null, manual: false, auto: false, silent: false, keepGlobal: true, current: null, fellBack: false };

function titleServerKey() { return currentMedia ? currentMedia.type + ":" + currentMedia.id : ""; }
function rememberTitleServer(name) {
  var k = titleServerKey();
  if (!k) return;
  titleServers[k] = { s: name, t: Date.now() };
  var keys = Object.keys(titleServers);
  if (keys.length > TITLE_SERVER_MAX) {
    keys.sort(function (a, b) { return titleServers[a].t - titleServers[b].t; }).slice(0, keys.length - TITLE_SERVER_MAX).forEach(function (x) { delete titleServers[x]; });
  }
  safeStorageSet(profileStorageKey(TITLE_SERVER_KEY), JSON.stringify(titleServers));
}
function persistedServerName() {
  var v = "";
  try { v = localStorage.getItem(profileStorageKey("tatoServer")) || ""; } catch (e) { }
  return SERVERS.some(function (s) { return s.name === v; }) ? v : defaultServerFor(UI_LANG);
}
/** Siguiente servidor sin probar, empezando por los del idioma del perfil. */
function nextServerIndex() {
  var en = UI_LANG === "en";
  function rank(x) { var r = FALLBACK_ORDER.indexOf(SERVERS[x].name); return r < 0 ? 99 + x : r; }
  var order = SERVERS.map(function (s, x) { return x; }).sort(function (a, b) {
    var ra = /^ENG/.test(SERVERS[a].name) === en ? 0 : 1, rb = /^ENG/.test(SERVERS[b].name) === en ? 0 : 1;
    return ra - rb || rank(a) - rank(b);
  });
  var kid = typeof isKidProfile === "function" && isKidProfile();
  for (var i = 0; i < order.length; i++) if (!fb.tried[order[i]] && !(kid && SERVERS[order[i]].adultAds) && serverAvail(SERVERS[order[i]])) return order[i];
  return -1;
}
function serverIsHealthy(i) {
  fb.current = i;
  if (fb.fellBack) { rememberTitleServer(SERVERS[i].name); fb.fellBack = false; }
}
function armPlayerWatchdog(i) {
  clearTimeout(fb.timer);
  var frame = activePlayerFrame;
  if (!frame) return;
  var healthy = false, host = "";
  try { host = new URL(frame.src).hostname; } catch (e) { }
  var mm = /(^|\.)moviemaster\.lat$/.test(host), va = /(^|\.)videoapi\.la$/.test(host);
  var speaks = mm || va;                                   // OP1 («mm:…») y OP2 («vidapi-player») avisan: ahí sí se puede comprobar que funciona
  var loaded = false, slowWait = false;
  function ok() { if (!healthy) { healthy = true; clearTimeout(fb.timer); serverIsHealthy(i); } }
  // Un iframe que carga una página de error también dispara `load`: por eso, donde hay mensajes, solo ellos cuentan.
  frame.addEventListener("load", function () { loaded = true; if (!speaks) ok(); });
  window.addEventListener("message", function onMsg(e) {
    if (activePlayerFrame !== frame) { window.removeEventListener("message", onMsg); return; }
    if (e.source !== frame.contentWindow) return;
    var d = e.data, type = typeof d === "string" ? d : (d && typeof d.type === "string" ? d.type : "");
    if (!speaks || (mm && /^mm:/.test(type)) || (va && d && d.source === "vidapi-player")) { ok(); window.removeEventListener("message", onMsg); }
  });
  function check() {
    fb.timer = setTimeout(function () {
      if (healthy || activePlayerFrame !== frame || !$modal.classList.contains("open")) return;
      if (document.hidden) { check(); return; }                                        // pestaña en segundo plano: no se juzga
      // La página ya cargó pero el aviso no llegó: puede ser la caché fría de la TV (descarga de su reproductor). Se espera hasta PLAYER_SLOW_TIMEOUT.
      if (speaks && loaded && !slowWait) { slowWait = true; fb.timer = setTimeout(switchNow, PLAYER_SLOW_TIMEOUT - PLAYER_LOAD_TIMEOUT); return; }
      switchNow();
    }, PLAYER_LOAD_TIMEOUT);
  }
  check();
  function switchNow(why) {
      if (document.hidden && !healthy && activePlayerFrame === frame) { check(); return; }
      if (healthy || activePlayerFrame !== frame || !$modal.classList.contains("open")) return;
      if (navigator.onLine === false) { showToast(L("Sin conexión: revisa tu internet", "Offline: check your connection")); return; }
      var next = nextServerIndex();
      if (next < 0) { showToast(L("Ningún servidor respondió. Prueba de nuevo en unos minutos.", "No server responded. Try again in a few minutes.")); return; }
      showToast(why === "missing"
        ? L(serverLabel(SERVERS[i].name) + " no tiene este título; probando " + serverLabel(SERVERS[next].name) + "…", serverLabel(SERVERS[i].name) + " doesn't have this title; trying " + serverLabel(SERVERS[next].name) + "…")
        : L(serverLabel(SERVERS[i].name) + " no respondió; probando " + serverLabel(SERVERS[next].name) + "…", serverLabel(SERVERS[i].name) + " did not respond; trying " + serverLabel(SERVERS[next].name) + "…"));
      fb.auto = true;
      playEmbed(next, document.getElementById("server-btn-" + next));
  }
  // App de TV: el documento del reproductor dice «no disponible» → se cambia ya (sin esperar 8 s)
  window.addEventListener("tc-player-unavailable", function onBad(e) {
    if (activePlayerFrame !== frame) { window.removeEventListener("tc-player-unavailable", onBad); return; }
    if (e.detail && e.detail !== frame.src) return;
    window.removeEventListener("tc-player-unavailable", onBad);
    if (!healthy) { clearTimeout(fb.timer); switchNow("missing"); }
  });
}

decorate("setPreferredServer", function (original) {
  // Los cambios automáticos y la memoria por título no sustituyen el servidor predeterminado de los Ajustes.
  return function (name) {
    if (fb.silent || fb.keepGlobal) { preferredServer = name; if (typeof updateSettingsUI === "function") updateSettingsUI(); return; }
    return original(name);
  };
});
decorate("openPlayer", function (original) {
  return function (i, t) {
    clearTimeout(fb.timer);
    fb.tried = {}; fb.current = null; fb.fellBack = false; fb.manual = false; fb.auto = false; fb.keepGlobal = true;
    // 7 dic 2026 (pedido del dueño): SIEMPRE empieza con VideoAPI (nombre interno OP2), en la web y en la TV. Si no carga, el cambio
    // automático sigue FALLBACK_ORDER (MovieMaster → VIM → VideoApp → UnLimPlay → FacilitoPlay). Elegir otro a mano sigue funcionando.
    FALLBACK_ORDER = tcFallbackOrder();
    preferredServer = FALLBACK_ORDER[0];   // 8 dic 2026: SIEMPRE empieza con MovieMaster en todos los dispositivos (12 dic: Latino en español, subtitulado en los demás idiomas)
    return original.apply(this, arguments);
  };
});
decorate("playEmbed", function (original) {
  return function (i, b) {
    var manual = fb.manual, auto = fb.auto;
    fb.manual = false; fb.auto = false;
    if (manual) { fb.tried = {}; fb.fellBack = false; fb.keepGlobal = false; }                // elección explícita: se vuelve a empezar
    if (!manual && !auto && fb.current != null && fb.current !== i) { i = fb.current; b = document.getElementById("server-btn-" + i) || b; }
    fb.tried[i] = true;
    fb.silent = auto;
    fb.fellBack = auto || fb.fellBack;
    var r;
    try { r = original(i, b); } finally { fb.silent = false; }
    if (activePlayerFrame && currentMedia) activePlayerFrame.title = L("Reproductor de ", "Player for ") + currentMedia.title + " · " + serverLabel(SERVERS[i].name);   // nombre accesible del iframe
    if (manual) rememberTitleServer(SERVERS[i].name);
    armPlayerWatchdog(i);
    return r;
  };
});
decorate("closePlayer", function (original) {
  return function () {
    clearTimeout(fb.timer); fb.current = null; fb.keepGlobal = true;
    preferredServer = persistedServerName(); if (typeof updateSettingsUI === "function") updateSettingsUI();
    return original.apply(this, arguments);
  };
});
(function bindServerPick() {
  var sw = document.getElementById("server-switcher");
  if (sw) sw.addEventListener("click", function (e) { if (e.target.closest(".server-btn")) fb.manual = true; }, true);
})();

// 7 dic 2026 · Retomar tras una caída: si Android cierra el motor del WebView en plena película (poca memoria), la app de TV se recupera
// con ?resume=1 y aquí se vuelve a abrir el mismo título (y episodio) en cuanto eliges el perfil. Solo si fue hace menos de 4 h.
var TC_RESUME_KEY = "tcResumeV1";
decorate("openPlayer", function (original) {
  return function (i, t, ti, season, episode, bg) {
    try { localStorage.setItem(TC_RESUME_KEY, JSON.stringify({ i: i, t: t, ti: ti || "", s: season || null, e: episode || null, bg: bg || null, ts: Date.now() })); } catch (e) { }
    return original.apply(this, arguments);
  };
});
decorate("closePlayer", function (original) {
  return function () { try { localStorage.removeItem(TC_RESUME_KEY); } catch (e) { } return original.apply(this, arguments); };
});
(function resumeAfterCrash() {
  if (!/[?&]resume=1/.test(location.search)) return;
  try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { }
  var r = null; try { r = JSON.parse(localStorage.getItem(TC_RESUME_KEY) || "null"); } catch (e) { r = null; }
  if (!r || !r.i || Date.now() - r.ts > 4 * 3600e3) return;
  var tries = 0, t = setInterval(function () {
    var ov = document.getElementById("tc-profile-overlay");
    var ready = document.body.classList.contains("app-ready") && !(ov && ov.classList.contains("open"));
    if (ready && typeof openPlayer === "function") {
      clearInterval(t);
      try { if (typeof showToast === "function") showToast(L("Retomando «" + r.ti + "»", "Resuming “" + r.ti + "”")); } catch (e) { }
      openPlayer(r.i, r.t, r.ti, r.s, r.e, r.bg);
    } else if (++tries > 600) clearInterval(t);                          // 10 min esperando que elijas perfil
  }, 1000);
})();
