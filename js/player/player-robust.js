/**
 * TatoCine · js/player/player-robust.js
 * Vigilancia del iframe, memoria por título, fallback ordenado por idioma
 * y recuperación después de una caída del WebView.
 *
 * Los servidores tienen identificadores permanentes (ESP1, POR1, DEU1…).
 * No se usa la numeración posicional OP1/OP2 ni la lógica de audio de MovieMaster.
 */
var PLAYER_LOAD_TIMEOUT = 8000, PLAYER_SLOW_TIMEOUT = 20000, FALLBACK_ORDER, TITLE_SERVER_KEY = "tatoTitleServer", TITLE_SERVER_MAX = 200;
// Orden de opciones: primero las variantes del idioma de reproducción del perfil,
// después las fuentes generales y finalmente los demás idiomas.
function tcFallbackOrder() {
  var lang = typeof PLAYBACK_LANGUAGE !== "undefined" ? PLAYBACK_LANGUAGE : "es";
  return typeof tcServersForLang === "function"
    ? tcServersForLang(lang)
    : SERVERS.map(function (server) { return server.name; });
}
FALLBACK_ORDER = tcFallbackOrder();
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
  var saved = "";
  try {
    saved = String(
      localStorage.getItem(profileStorageKey("tatoServer")) || ""
    ).replace(/^"|"$/g, "");
  } catch (e) { }

  var server = SERVERS.find(function (item) {
    return item.name === saved;
  });
  var lang = typeof PLAYBACK_LANGUAGE !== "undefined" ? PLAYBACK_LANGUAGE : "es";
  var type = currentMedia ? currentMedia.type : "movie";

  // Una fuente genérica puede conservarse manualmente. Una variante etiquetada
  // con otro idioma no debe sustituir la preferencia de reproducción actual.
  if (
    server &&
    serverAvail(server, type) &&
    (!server.lang || server.lang === lang)
  ) {
    return saved;
  }

  return defaultServerFor();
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
/** «servidor no respondió»: la persona decide (reintentar u otro servidor). why: "missing" (no tiene el título) · "jump" (se cortó a media película) · "" (no cargó) */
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

  var healthy = false;
  var loaded = false;
  var startedAt = Date.now();
  var loadedAt = 0;
  var T = {
    first: PLAYER_LOAD_TIMEOUT,
    slow: PLAYER_SLOW_TIMEOUT,
    vaMax: TC_WATCH_TIMES[tcIsTv() ? "tv" : "web"].vaMax,
    vaAfterLoad: TC_WATCH_TIMES[tcIsTv() ? "tv" : "web"].vaAfterLoad
  };

  function ok() {
    if (healthy) return;
    healthy = true;
    clearTimeout(fb.timer);
    serverIsHealthy(i);
  }

  // Para proveedores externos no podemos inspeccionar el documento cross-origin.
  // Un evento load confirma que el iframe respondió, aunque no garantiza que tenga
  // el título solicitado. El evento nativo tc-player-unavailable cubre errores
  // que la aplicación Android sí puede identificar.
  frame.addEventListener("load", function () {
    loaded = true;
    loadedAt = Date.now();
    ok();
  }, { once: true });

  // Si la persona entra al iframe, no se debe mostrar un aviso de carga mientras
  // está interactuando con el reproductor.
  window.addEventListener("blur", function onBlur() {
    if (activePlayerFrame !== frame) {
      window.removeEventListener("blur", onBlur);
      return;
    }

    setTimeout(function () {
      if (document.activeElement === frame) {
        ok();
        window.removeEventListener("blur", onBlur);
      }
    }, 0);
  });

  // Conserva compatibilidad con el evento que la APK emite cuando una fuente
  // interna salta de opción y con el evento genérico de fuente no disponible.
  window.addEventListener("message", function onMessage(event) {
    if (activePlayerFrame !== frame) {
      window.removeEventListener("message", onMessage);
      return;
    }
    if (event.source !== frame.contentWindow) return;

    var data = event.data;
    if (data && typeof data === "object" && data.type === "tc:opcion") {
      window.removeEventListener("message", onMessage);
      tcServerFailed(i, "jump");
    }
  });

  function step() {
    clearTimeout(fb.timer);

    if (
      healthy ||
      activePlayerFrame !== frame ||
      !$modal.classList.contains("open")
    ) {
      return;
    }

    if (document.hidden) {
      startedAt += 1000;
      if (loadedAt) loadedAt += 1000;
      fb.timer = setTimeout(step, 1000);
      return;
    }

    var now = Date.now();
    var verdict = tcWatchVerdict({
      kind: "plain",
      loaded: loaded,
      sinceStart: now - startedAt,
      sinceLoad: loaded ? now - loadedAt : 0
    }, T);

    if (verdict.ok) {
      ok();
      return;
    }

    if (verdict.wait) {
      fb.timer = setTimeout(step, verdict.wait);
      return;
    }

    notLoaded();
  }

  fb.timer = setTimeout(step, T.first);

  function notLoaded() {
    if (
      healthy ||
      activePlayerFrame !== frame ||
      !$modal.classList.contains("open")
    ) {
      return;
    }

    if (navigator.onLine === false) {
      showToast(L("Sin conexión: revisa tu internet", "Offline: check your connection"));
      return;
    }

    tcServerFailed(i, "");
  }

  window.addEventListener("tc-player-unavailable", function onBad(event) {
    if (activePlayerFrame !== frame) {
      window.removeEventListener("tc-player-unavailable", onBad);
      return;
    }
    if (event.detail && event.detail !== frame.src) return;

    window.removeEventListener("tc-player-unavailable", onBad);
    if (!healthy) tcServerFailed(i, "missing");
  });
}

decorate("setPreferredServer", function (original) {
  // Abrir un título no sustituye el servidor predeterminado de los Ajustes; solo elegirlo a mano.
  return function (name) {
    if (fb.keepGlobal) { preferredServer = name; if (typeof updateSettingsUI === "function") updateSettingsUI(); return; }
    return original(name);
  };
});
decorate("openPlayer", function (original) {
  return function (i, type) {
    clearTimeout(fb.timer);
    tcHideServerFailed();

    fb.current = null;
    fb.manual = false;
    fb.keepGlobal = true;

    FALLBACK_ORDER = tcFallbackOrder();
    PLAYER_LOAD_TIMEOUT = tcIsTv() ? 15000 : 8000;
    PLAYER_SLOW_TIMEOUT = tcIsTv() ? 30000 : 20000;

    var mediaType = type || "movie";
    var lang = typeof PLAYBACK_LANGUAGE !== "undefined" ? PLAYBACK_LANGUAGE : "es";
    var isKid = typeof isKidProfile === "function" && isKidProfile();

    function canStart(name) {
      var server = SERVERS.find(function (item) { return item.name === name; });
      return !!server &&
        serverAvail(server, mediaType) &&
        !(isKid && server.adultAds) &&
        (!server.lang || server.lang === lang);
    }

    // Prioridad: servidor recordado para este título, preferencia del perfil,
    // y finalmente la primera opción disponible del idioma elegido.
    var remembered = titleServers[mediaType + ":" + i];
    var rememberedName = remembered && remembered.s;
    var savedName = persistedServerName();
    var firstForLanguage = FALLBACK_ORDER.find(canStart);

    if (canStart(rememberedName)) {
      preferredServer = rememberedName;
    } else if (canStart(savedName)) {
      preferredServer = savedName;
    } else if (firstForLanguage) {
      preferredServer = firstForLanguage;
    } else {
      preferredServer = defaultServerFor();
    }

    // Si Android está retomando tras cerrar el WebView, conserva exactamente
    // el último servidor de la sesión anterior, siempre que siga disponible.
    if (fb.resumeSrv) {
      var resumeName = fb.resumeSrv;
      var resumeServer = SERVERS.find(function (item) { return item.name === resumeName; });
      if (
        resumeServer &&
        serverAvail(resumeServer, mediaType) &&
        !(isKid && resumeServer.adultAds)
      ) {
        preferredServer = resumeName;
        tcSrvLog("retomado tras caída en " + resumeName);
      }
    }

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