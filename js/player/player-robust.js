/**
 * TatoCine · js/player/player-robust.js
 * Reproductor más robusto (se añade con decorate(), sin editar player.js):
 *   1. 15 dic 2026 (pedido del dueño): NUNCA se cambia de servidor solo. Si el elegido no carga en PLAYER_LOAD_TIMEOUT ms (8 s; 15 s en la TV),
 *      no tiene el título o deja de responder, sale el aviso «OPn no respondió» (tcServerFailed) y la persona elige: reintentar u otro servidor.
 *   2. Memoria por título: se recuerda el servidor que elegiste a mano para ESE título.
 *   3. Al cambiar de episodio se mantiene el servidor que está funcionando (antes volvía al inicial).
 *   4. En la app de TV: MovieMaster (OP1) tiene su propia lista interna («Opción 1, 2, 3…») y salta sola entre ellas cuando el vídeo se corta
 *      («Creed», 15 dic 2026: 4 saltos en 40 s sin tocar el control). La APK avisa de ese salto («tc:opcion») y aquí se detiene y se muestra el aviso.
 *      Antes de que el vídeo arranque NO se interviene: ahí esa búsqueda interna es la carga normal. En navegadores no se puede detectar (otro origen).
 * Un servidor «sano»: OP1 cuando envía sus mensajes «mm:…» y OP2 (videoapi) con «bridge_ready» (source «vidapi-player»; su página de
 * «Contenido no disponible» no envía nada); los demás cuando su iframe termina de cargar.
 * Límite: un servidor sin mensajes que responde con una página de error también «carga».
 * 16 dic 2026: una página que sigue cargando ya no se da por caída a los 8 s (OP2 salía «no respondió» cargando su anuncio previo): ver tcWatchVerdict
 * (player-rules.js). Con el reproductor quitado por un salto o al reintentar el mismo servidor se dice por dónde ibas («Ibas en 42:10»).
 */
var PLAYER_LOAD_TIMEOUT = 8000, PLAYER_SLOW_TIMEOUT = 20000, FALLBACK_ORDER, TITLE_SERVER_KEY = "tatoTitleServer", TITLE_SERVER_MAX = 200;
// Orden en que se OFRECEN los servidores. VideoAPI (OP2) y VideoApp (OP3) van al final: cargan un script de anuncios emergentes (aarems.org) que los
// antivirus de Windows marcan como amenaza (7 dic 2026). MovieMaster primero en TODOS los dispositivos (8 dic 2026).
FALLBACK_ORDER = ["OP1", "OP1S", "OP4", "VIM", "OP2", "OP3", "OP5"];
// 12 dic 2026 (pedido del dueño): servidores según el idioma. En español, SIEMPRE Latino (OP1 = MovieMaster lang=LAT). En inglés y los demás
// idiomas, primero subtitulado / audio original (OP1S = MovieMaster lang=SUB; MovieMaster solo acepta LAT y SUB) y después el orden de siempre.
function tcLangIsSpanish() { var l = typeof UI_LANG !== "undefined" ? String(UI_LANG || "es") : "es"; return /^es/i.test(l); }
function tcFallbackOrder() { return tcLangIsSpanish() ? ["OP1", "OP1S", "OP4", "VIM", "OP2", "OP3", "OP5"] : ["OP1S", "OP1", "OP4", "VIM", "OP2", "OP3", "OP5"]; }
var titleServers = readLocalJSON(profileStorageKey(TITLE_SERVER_KEY), {});
if (!titleServers || typeof titleServers !== "object" || Array.isArray(titleServers)) titleServers = {};
var fb = { timer: null, manual: false, keepGlobal: true, current: null, resumeSrv: null };
// 14 dic 2026 (TV de la mamá del dueño, «¡Huye!»: pasaba sola de OP1 a OP2, OP3… y volvía a OP1 aunque OP1 funcionaba):
//  · en la TV, tocar otro servidor mientras uno funciona pide confirmación (el OK del control sobre el panel lo cambiaba sin querer);
//  · tras una caída del motor del WebView se retoma en el MISMO servidor que se veía (antes volvía a OP1);
//  · cada aviso o cambio queda en el registro de errores de la TV (tatocine-errores.json) con su motivo.
function tcSrvLog(msg) {
  try { if (window.TatoNative && TatoNative.errlog) TatoNative.errlog(window.__tcNT || "", "servidor", msg, currentMedia ? String(currentMedia.title || "").slice(0, 60) : ""); } catch (e) { }
}
function tcIsTv() { return typeof IS_TV !== "undefined" ? !!IS_TV : document.documentElement.classList.contains("tc-tv"); }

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
  try { v = String(localStorage.getItem(profileStorageKey("tatoServer")) || "").replace(/^"|"$/g, ""); } catch (e) { }   // QA-34: se guarda con y sin comillas
  return SERVERS.some(function (s) { return s.name === v; }) ? v : defaultServerFor(UI_LANG);
}
/** Los demás servidores disponibles para este título, en el orden en que se ofrecen (nunca el de anuncios para adultos en un perfil infantil). */
function tcOtherServers(i) {
  var kid = typeof isKidProfile === "function" && isKidProfile(), type = currentMedia ? currentMedia.type : "movie";
  function rank(x) { var r = FALLBACK_ORDER.indexOf(SERVERS[x].name); return r < 0 ? 99 + x : r; }
  return SERVERS.map(function (s, x) { return x; }).filter(function (x) {
    return x !== i && !(kid && SERVERS[x].adultAds) && serverAvail(SERVERS[x], type);
  }).sort(function (a, b) { return rank(a) - rank(b); });
}
function tcHideServerFailed() { var o = document.getElementById("tc-srv-fail"); if (o) o.classList.remove("open"); }
/** «OPn no respondió»: la persona decide (reintentar u otro servidor). why: "missing" (no tiene el título) · "jump" (se cortó a media película) · "" (no cargó) */
function tcServerFailed(i, why) {
  if (!$modal.classList.contains("open") || !currentMedia || !SERVERS[i]) return;
  clearTimeout(fb.timer);
  fb.current = null;                                                         // ya no hay un servidor funcionando: elegir otro no pide confirmación
  if (why === "jump") {                                                      // se quita el reproductor: si no, seguiría saltando y sonando detrás del aviso
    try { if (document.fullscreenElement && document.exitFullscreen) { var x = document.exitFullscreen(); if (x && x.catch) x.catch(function () { }); } } catch (eF) { }
    activePlayerFrame = null; $playerView.innerHTML = "";
  }
  tcSrvLog(SERVERS[i].name + " no respondió (" + (why === "jump" ? "el reproductor saltó de opción" : why === "missing" ? "no tiene el título" : why === "ads" ? "sin anuncios" : "no cargó") + "): se pregunta");
  var o = document.getElementById("tc-srv-fail");
  if (!o) {
    o = document.createElement("div"); o.id = "tc-srv-fail"; o.className = "tc-srv-confirm"; o.setAttribute("role", "alertdialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-labelledby", "tc-srv-fail-t");
    o.innerHTML = '<div class="tc-srv-confirm-box"><p class="tc-srv-confirm-t" id="tc-srv-fail-t"></p><p class="tc-srv-fail-d"></p><div class="tc-srv-confirm-a tc-srv-fail-a"></div></div>';
    ($modal || document.body).appendChild(o);
  }
  var type = currentMedia.type, name = serverLabel(SERVERS[i].name, type), box = o.querySelector(".tc-srv-fail-a");
  o.querySelector(".tc-srv-confirm-t").textContent = name + " " + (why === "missing" ? L("no tiene este título", "doesn't have this title") : why === "ads" ? L("solo funciona con anuncios", "only works with ads") : L("no respondió", "did not respond"));
  var pos = tcLastPosition(), at = pos ? " " + L("Ibas en " + (pos.exact ? "" : "aprox. ") + tcFmtClock(pos.s) + ": al volver a abrirlo, adelanta hasta ahí.", "You were at " + (pos.exact ? "" : "about ") + tcFmtClock(pos.s) + ": once it reopens, skip ahead to there.") : "";
  o.querySelector(".tc-srv-fail-d").textContent = L("Elige otro servidor para seguir viendo.", "Pick another server to keep watching.") + (why === "jump" ? at : "");
  box.innerHTML = "";
  function add(x, text, main) {
    var b = document.createElement("button"); b.type = "button"; b.textContent = text; b.setAttribute("data-i", x);
    if (main) b.className = "tc-srv-stay";
    b.onclick = function () { tcHideServerFailed(); fb.manual = true; playEmbed(x, document.getElementById("server-btn-" + x)); };
    box.appendChild(b);
  }
  var retry = why !== "missing" && why !== "ads";
  if (retry) add(i, L("Reintentar", "Retry") + " " + name, true);
  tcOtherServers(i).forEach(function (x, n) { add(x, serverLabel(SERVERS[x].name, type), !retry && n === 0); });
  o.classList.add("open");
  setTimeout(function () { var f = box.querySelector("button"); if (f && o.classList.contains("open")) f.focus(); }, 60);
}
/** Por dónde iba la persona en el episodio/película actual (watch-tracking.js): { s: segundos, exact: dato del reproductor o estimado por reloj } o null. */
function tcLastPosition() {
  try {
    if (typeof watch === "undefined" || !watch || !currentMedia || !(watch.epSecs > 60)) return null;
    if (currentMedia.type === "tv" && watch.epKey !== $seasonSelect.value + ":" + $episodeSelect.value) return null;   // ya es otro episodio
    return { s: watch.epSecs, exact: !!watch.exact };
  } catch (e) { return null; }
}
function serverIsHealthy(i) { fb.current = i; tcHideServerFailed(); }        // si el servidor lento termina respondiendo, el aviso se quita solo
function armPlayerWatchdog(i) {
  clearTimeout(fb.timer);
  var frame = activePlayerFrame;
  if (!frame) return;
  var healthy = false, host = "";
  try { host = new URL(frame.src).hostname; } catch (e) { }
  var mm = /(^|\.)moviemaster\.lat$/.test(host), va = /(^|\.)videoapi\.la$/.test(host);
  var speaks = mm || va;                                   // OP1 («mm:…») y OP2 («vidapi-player») avisan: ahí sí se puede comprobar que funciona
  var loaded = false, t0 = Date.now(), loadedAt = 0, kind = mm ? "mm" : va ? "va" : "plain";
  var T = { first: PLAYER_LOAD_TIMEOUT, slow: PLAYER_SLOW_TIMEOUT, vaMax: TC_WATCH_TIMES[tcIsTv() ? "tv" : "web"].vaMax, vaAfterLoad: TC_WATCH_TIMES[tcIsTv() ? "tv" : "web"].vaAfterLoad };
  function ok() { if (!healthy) { healthy = true; clearTimeout(fb.timer); serverIsHealthy(i); } }
  // Un iframe que carga una página de error también dispara `load`: por eso, donde hay mensajes, solo ellos cuentan.
  // VideoAPI avisa ~0,4 s después de `load`: desde ahí se mira con su propio plazo (antes se juzgaba a los 8 s aunque siguiera cargando).
  frame.addEventListener("load", function () { loaded = true; loadedAt = Date.now(); if (!speaks) ok(); else if (va && !healthy) { clearTimeout(fb.timer); fb.timer = setTimeout(step, T.vaAfterLoad); } });
  // La persona tocó el reproductor (clic/OK dentro del iframe): ya lo está usando → nunca se cambia solo
  window.addEventListener("blur", function onBlur() {
    if (activePlayerFrame !== frame) { window.removeEventListener("blur", onBlur); return; }
    setTimeout(function () { if (document.activeElement === frame) { ok(); window.removeEventListener("blur", onBlur); } }, 0);
  });
  window.addEventListener("message", function onMsg(e) {
    if (activePlayerFrame !== frame) { window.removeEventListener("message", onMsg); return; }
    if (e.source !== frame.contentWindow) return;
    if (mm && e.data && e.data.type === "tc:opcion") { window.removeEventListener("message", onMsg); tcServerFailed(i, "jump"); return; }   // solo app de TV
    var d = e.data, type = typeof d === "string" ? d : (d && typeof d.type === "string" ? d.type : "");
    if (!speaks || (mm && /^mm:/.test(type)) || (va && d && d.source === "vidapi-player")) { ok(); if (!mm) window.removeEventListener("message", onMsg); }
  });
  // 16 dic 2026: una página que SIGUE CARGANDO no se da por caída antes de tiempo (ver tcWatchVerdict en player-rules.js).
  function step() {
    clearTimeout(fb.timer);
    if (healthy || activePlayerFrame !== frame || !$modal.classList.contains("open")) return;
    if (document.hidden) { t0 += 1000; if (loadedAt) loadedAt += 1000; fb.timer = setTimeout(step, 1000); return; }   // pestaña en segundo plano: el reloj se detiene
    var now = Date.now(), v = tcWatchVerdict({ kind: kind, loaded: loaded, sinceStart: now - t0, sinceLoad: loaded ? now - loadedAt : 0 }, T);
    if (v.ok) { ok(); return; }
    if (v.wait) { fb.timer = setTimeout(step, v.wait); return; }
    notLoaded();
  }
  fb.timer = setTimeout(step, T.first);
  // No quita el reproductor: si el servidor lento termina respondiendo, el aviso se cierra solo.
  function notLoaded() {
    if (healthy || activePlayerFrame !== frame || !$modal.classList.contains("open")) return;
    if (navigator.onLine === false) { showToast(L("Sin conexión: revisa tu internet", "Offline: check your connection")); return; }
    tcServerFailed(i, "");
  }
  // App de TV: el documento del reproductor dice «no disponible» → se avisa ya (sin esperar 8 s)
  window.addEventListener("tc-player-unavailable", function onBad(e) {
    if (activePlayerFrame !== frame) { window.removeEventListener("tc-player-unavailable", onBad); return; }
    if (e.detail && e.detail !== frame.src) return;
    window.removeEventListener("tc-player-unavailable", onBad);
    if (!healthy) tcServerFailed(i, "missing");
  });
}

/** 16 dic 2026 · Selector «Audio» junto a temporada y episodio (series): Latino (OP1) u Original subtitulado (OP1S) de MovieMaster.
 *  Está en TODOS los episodios (el menú de idioma de dentro del reproductor depende del proveedor y no siempre aparece) y la elección vale
 *  para los siguientes y al volver a abrir la serie (memoria por título). Elegir aquí es una elección de la persona, nunca un cambio automático. */
function tcAudioSelect() {
  var sel = document.getElementById("tc-audio-select");
  if (sel) return sel;
  var ep = document.getElementById("episode-select");
  if (!ep || !ep.parentNode) return null;
  sel = document.createElement("select"); sel.id = "tc-audio-select"; sel.className = "tv-select";
  ep.parentNode.insertBefore(sel, ep.nextSibling);
  sel.addEventListener("change", function () {
    var name = tcServerForAudio(sel.value), x = -1;
    for (var k = 0; k < SERVERS.length; k++) if (SERVERS[k].name === name) x = k;
    var btn = x >= 0 ? document.getElementById("server-btn-" + x) : null;
    if (!btn) return;
    fb.manual = true; playEmbed(x, btn);
  });
  return sel;
}
function tcSyncAudioSelect(i) {
  var sel = tcAudioSelect();
  if (!sel || !SERVERS[i]) return;
  var a = tcAudioOf(SERVERS[i].name);
  sel.setAttribute("aria-label", L("Idioma del audio", "Audio language"));
  sel.innerHTML = (a ? "" : '<option value="" disabled>' + escapeHTML(L("Audio: el del servidor", "Audio: the server's")) + "</option>") +
    '<option value="lat">' + escapeHTML(L("Audio: Latino", "Audio: Latin Spanish")) + '</option><option value="sub">' + escapeHTML(L("Audio: Original subtitulado", "Audio: Original with subtitles")) + "</option>";
  sel.value = a;
}

decorate("setPreferredServer", function (original) {
  // Abrir un título no sustituye el servidor predeterminado de los Ajustes; solo elegirlo a mano.
  return function (name) {
    if (fb.keepGlobal) { preferredServer = name; if (typeof updateSettingsUI === "function") updateSettingsUI(); return; }
    return original(name);
  };
});
decorate("openPlayer", function (original) {
  return function (i, t) {
    clearTimeout(fb.timer); tcHideServerFailed();
    fb.current = null; fb.manual = false; fb.keepGlobal = true;
    // Siempre empieza con MovieMaster (OP1; Latino en español, subtitulado en los demás idiomas). Si falla, se avisa y la persona elige.
    FALLBACK_ORDER = tcFallbackOrder();
    PLAYER_LOAD_TIMEOUT = tcIsTv() ? 15000 : 8000;            // TV con poca memoria: la página del reproductor tarda más en cargar
    PLAYER_SLOW_TIMEOUT = tcIsTv() ? 30000 : 20000;
    preferredServer = FALLBACK_ORDER[0];
    // 16 dic 2026 («en el capítulo dos no se podía escoger el audio»): el audio elegido a mano para ESTE título (Latino u Original de MovieMaster)
    // se respeta al volver a abrirlo, en cualquier episodio. Sigue siendo MovieMaster: la regla «OP1 primero» no cambia.
    preferredServer = tcStartServerFor(preferredServer, titleServers[t + ":" + i]);
    if (fb.resumeSrv && SERVERS.some(function (s) { return s.name === fb.resumeSrv; })) { preferredServer = fb.resumeSrv; tcSrvLog("retomado tras caída en " + fb.resumeSrv); }
    fb.resumeSrv = null;
    return original.apply(this, arguments);
  };
});
decorate("playEmbed", function (original) {
  return function (i, b) {
    var manual = fb.manual;
    fb.manual = false; tcHideServerFailed();
    if (manual) fb.keepGlobal = false;                                                        // elección explícita
    if (!manual && fb.current != null && fb.current !== i) { i = fb.current; b = document.getElementById("server-btn-" + i) || b; }
    // Volver a abrir el MISMO servidor en el mismo episodio (botón del servidor o «Reintentar» tras un salto): el reproductor vuelve a empezar,
    // así que se dice por dónde ibas para adelantar hasta ahí (TatoCine no puede mover el video de un reproductor de otro sitio).
    var pos = manual && tcActiveServerIdx(-1) === i ? tcLastPosition() : null;
    var before = activePlayerFrame, r = original(i, b);
    if (pos && activePlayerFrame && activePlayerFrame !== before) showToast(L("Ibas en " + (pos.exact ? "" : "aprox. ") + tcFmtClock(pos.s) + ": adelanta el video hasta ahí.", "You were at " + (pos.exact ? "" : "about ") + tcFmtClock(pos.s) + ": skip the video ahead to there."));
    if (activePlayerFrame && currentMedia) activePlayerFrame.title = L("Reproductor de ", "Player for ") + currentMedia.title + " · " + serverLabel(SERVERS[i].name);   // nombre accesible del iframe
    if (manual) { rememberTitleServer(SERVERS[i].name); tcSrvLog("elegido a mano: " + SERVERS[i].name); }
    try { var rs = JSON.parse(localStorage.getItem(TC_RESUME_KEY) || "null"); if (rs) { rs.srv = SERVERS[i].name; localStorage.setItem(TC_RESUME_KEY, JSON.stringify(rs)); } } catch (eR) { }
    if (activePlayerFrame !== before) armPlayerWatchdog(i);                                    // sin cambio de iframe (aviso de anuncios abierto): no se vigila otro servidor
    tcSyncAudioSelect(tcActiveServerIdx(i));
    return r;
  };
});
decorate("closePlayer", function (original) {
  return function () {
    clearTimeout(fb.timer); fb.current = null; fb.keepGlobal = true; tcHideServerFailed();
    preferredServer = persistedServerName(); if (typeof updateSettingsUI === "function") updateSettingsUI();
    return original.apply(this, arguments);
  };
});
(function bindServerPick() {
  var sw = document.getElementById("server-switcher");
  if (!sw) return;
  sw.addEventListener("click", function (e) {
    var btn = e.target.closest(".server-btn");
    if (!btn) return;
    var to = Number(btn.getAttribute("data-i"));
    // TV: con un servidor funcionando, el OK del control sobre el panel lo cambiaba sin querer → se pregunta
    if (tcIsTv() && fb.current != null && to !== fb.current && !btn.hasAttribute("data-ok")) {
      e.preventDefault(); e.stopPropagation();
      try { btn.blur(); } catch (eB) { }
      tcConfirmSwitch(fb.current, to, function () { btn.setAttribute("data-ok", "1"); btn.click(); btn.removeAttribute("data-ok"); });
      return;
    }
    fb.manual = true;
  }, true);
})();

function tcConfirmSwitch(from, to, go) {
  var o = document.getElementById("tc-srv-confirm");
  if (!o) {
    o = document.createElement("div"); o.id = "tc-srv-confirm"; o.className = "tc-srv-confirm"; o.setAttribute("role", "alertdialog"); o.setAttribute("aria-modal", "true");
    o.innerHTML = '<div class="tc-srv-confirm-box"><p class="tc-srv-confirm-t"></p><div class="tc-srv-confirm-a"><button type="button" class="tc-srv-stay"></button><button type="button" class="tc-srv-go"></button></div></div>';
    ($modal || document.body).appendChild(o);
  }
  o.querySelector(".tc-srv-confirm-t").textContent = L(serverLabel(SERVERS[from].name) + " se está reproduciendo. ¿Cambiar a " + serverLabel(SERVERS[to].name) + "?", serverLabel(SERVERS[from].name) + " is playing. Switch to " + serverLabel(SERVERS[to].name) + "?");
  var stay = o.querySelector(".tc-srv-stay"), goB = o.querySelector(".tc-srv-go");
  stay.textContent = L("Seguir en " + serverLabel(SERVERS[from].name), "Stay on " + serverLabel(SERVERS[from].name));
  goB.textContent = L("Cambiar", "Switch");
  function close() { o.classList.remove("open"); try { var a = document.activeElement; if (a && a.blur && (a.classList.contains("server-btn") || o.contains(a))) a.blur(); } catch (eB) { } }
  stay.onclick = function () { close(); tcSrvLog("cambio a " + SERVERS[to].name + " cancelado (se queda " + SERVERS[from].name + ")"); };
  goB.onclick = function () { close(); go(); };
  o.classList.add("open");
}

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
      fb.resumeSrv = r.srv || null;
      openPlayer(r.i, r.t, r.ti, r.s, r.e, r.bg);
    } else if (++tries > 600) clearInterval(t);                          // 10 min esperando que elijas perfil
  }, 1000);
})();
