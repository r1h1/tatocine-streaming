/**
 * TatoCine · js/player/tv-remote.js (16 dic 2026, reporte del dueño: «el servidor 2 no me deja pausar» y «el uso con el mando está pésimo»)
 * Control remoto mientras se ve algo, en la app de TV (APK). Antes las flechas SIEMPRE movían un puntero de ratón y OK hacía clic donde estuviera:
 * en OP2 un clic en el centro no pausa, así que no había forma de pausar. Ahora hay tres modos:
 *   video   → el video ocupa toda la pantalla. OK = pausar/seguir · ← → = 10 s · ↑ o Atrás = panel · ↓ = puntero · teclas Play/Pausa/»/«
 *   panel   → servidores, temporada y episodio con foco normal (sin puntero). «Seguir viendo» o → vuelve al video; Atrás cierra.
 *   pointer → el puntero de siempre, para los botones del propio reproductor (subtítulos, calidad) y para los que no se dejan controlar.
 * La APK añade a los documentos del reproductor un script pequeño (PLAYER_REMOTE en MainActivity.java) que obedece {tc:"cmd"} y avisa {type:"tc:st"}
 * usando solo el <video> estándar. Si un reproductor no avisa, todo queda con el puntero, como antes.
 * 18 dic 2026 (dueño: «al darle play se pone sola en pantalla completa… no debería; el usuario debería poder elegir»): al reproducir el video se queda
 * en la ventana del reproductor. La pantalla completa la pide la persona (botón del encabezado, «Pantalla completa» del panel con ↑, o el botón del
 * propio reproductor: la APK convierte esa petición en esta) y es UNA sola: el iframe estirado a toda la pantalla (tv-cine). Atrás la quita sin
 * recargar el video.
 * 23 dic 2026 (dueño: «una vez bajo ya no puedo subir para volver a elegir los servidores»): la lista es más larga que la pantalla y con el puntero solo
 * bajaba. Al entrar el puntero en la lista se pasa al panel (foco normal, la lista se mueve sola); → vuelve al video y Atrás, desde el video, va a la lista.
 * Con o sin pantalla completa, OK pausa y ← → saltan 10 s.
 */
var tcVideoPaused = false;                                                        // lo lee watch-tracking.js: en pausa no se suma tiempo visto
(function tvRemote() {
  var N = window.TatoNative, pm = document.getElementById("player-modal"), view = document.getElementById("player-view");
  if (typeof IS_TV === "undefined" || !IS_TV || !N || !N.playerMode || !pm || !view) return;
  var html = document.documentElement, mode = "", st = null, frame = null, osd = null, osdT = 0, seekBy = 0, seekT = 0, hinted = false, full = false, enter = null;
  var MODES = { pointer: 1, video: 2, panel: 3, dialog: 3 };

  function fresh() { st = { src: null, played: false, paused: true, t: 0, d: 0 }; tcVideoPaused = false; seekBy = 0; clearTimeout(seekT); full = false; }
  fresh();
  function isOpen() { return pm.classList.contains("open"); }
  function dialog() { return pm.querySelector(".tc-srv-confirm.open, .next-ep-prompt") || document.querySelector("#tc-ads-overlay.open"); }
  function native(m, fx, fy, back) { try { N.playerMode(window.__tcNT || "", MODES[m], fx, fy, !!back); } catch (e) { } }
  /** ¿La ventana que habla está dentro del reproductor abierto? (también en marcos anidados) */
  function inTree(w, src, depth) {
    if (!w) return false;
    if (w === src) return true;
    if (depth > 4) return false;
    try { for (var i = 0; i < w.length && i < 12; i++) if (inTree(w[i], src, depth + 1)) return true; } catch (e) { }
    return false;
  }
  function cmd(o) { if (!st.src) return false; o.tc = "cmd"; try { st.src.postMessage(o, "*"); return true; } catch (e) { return false; } }
  function center() {
    var r = view.getBoundingClientRect(), fx = .5, fy = .5;
    // OP1 (MovieMaster) arranca con su botón «Reproducir» abajo a la izquierda: el puntero empieza encima y basta con OK
    if (!st.played && frame && /\/\/([a-z0-9-]+\.)*moviemaster\.lat\//.test(frame.src || "")) { fx = .142; fy = .882; }
    return { x: (r.left + r.width * fx) / window.innerWidth, y: (r.top + r.height * fy) / window.innerHeight };
  }
  function setMode(m) {
    var c;
    mode = m;
    html.classList.toggle("tc-panel", m === "panel" || m === "dialog");
    pm.classList.toggle("tv-cine", full && (m === "video" || m === "pointer"));     // pantalla completa SOLO si la persona la pidió
    html.classList.toggle("tc-pointer", m === "pointer" || m === "video");
    if (m === "video" || m === "pointer") { var a = document.activeElement; if (a && a !== document.body && pm.contains(a)) a.blur(); }
    c = center();
    native(m, c.x, c.y, m === "pointer" && st.played);
    if (m === "panel") { hideOsd(); resumeBtn(); var en = enter; enter = null; focusIn(en || pm.querySelector("#tc-tv-full:not([hidden])") || pm.querySelector("#tc-tv-resume:not([hidden])") || pm.querySelector(".server-btn.active") || pm.querySelector(".server-btn")); }
    if (m === "dialog") { hideOsd(); var d = dialog(); focusIn(d && d.querySelector("button")); }
  }
  function focusIn(el) { if (el) setTimeout(function () { try { window.focus(); el.focus({ preventScroll: true }); el.scrollIntoView({ block: "nearest" }); } catch (e) { } }, 30); }
  function hasSide() { var s = document.getElementById("player-side"); return !!s && s.offsetHeight > 0 && !!s.querySelector(".server-btn"); }
  // El puntero entró en la lista de servidores: se elige con el foco, desde lo que quedó debajo del puntero
  (function () {
    var side = document.getElementById("player-side");
    if (side) side.addEventListener("mousemove", function (e) {
      if (mode !== "pointer" || full || dialog()) return;
      var t = e.target && e.target.closest ? e.target.closest("button, select") : null, best = t, d = Infinity;
      if (!best) Array.prototype.forEach.call(side.querySelectorAll("button, select"), function (b) { if (!b.offsetParent) return; var r = b.getBoundingClientRect(), x = Math.abs(r.top + r.height / 2 - e.clientY) + Math.max(0, e.clientX - r.right); if (x < d) { d = x; best = b; } });
      enter = best; setMode("panel");
    });
  })();
  /** «Seguir viendo»: primer botón del panel mientras hay un video en marcha. */
  function resumeBtn() {
    var b = document.getElementById("tc-tv-resume"), side = document.getElementById("player-side");
    if (!b && side) {
      b = document.createElement("button"); b.type = "button"; b.id = "tc-tv-resume"; b.className = "tc-tv-resume";
      b.addEventListener("click", function () { setMode("video"); showOsd(); });
      side.insertBefore(b, side.firstChild);
    }
    if (b) { b.textContent = L("Seguir viendo", "Keep watching"); b.hidden = !st.played; }
    var f = document.getElementById("tc-tv-full");
    if (!f && side) {
      f = document.createElement("button"); f.type = "button"; f.id = "tc-tv-full"; f.className = "tc-tv-resume";
      f.addEventListener("click", function () { window.tcFull(true); });
      side.insertBefore(f, side.firstChild);
    }
    if (f) { f.textContent = L("Pantalla completa", "Full screen"); f.hidden = !st.played; }
  }
  /** Si el reproductor pidió su pantalla completa, Chromium deja el iframe «en pantalla completa» aunque la APK rechace la vista nativa: se suelta aquí. */
  function exitDocFs() {
    try {
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () { });
      else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch (e) { }
  }
  /** Pantalla completa del reproductor (on: true / false / undefined = alternar). La pide la persona; nunca se activa sola. */
  window.tcFull = function (on) {
    if (!isOpen()) return false;
    full = on === undefined ? !full : !!on;
    if (!full) exitDocFs();
    if (mode === "video" || mode === "pointer") setMode(mode);
    else if (!dialog()) setMode(st.played ? "video" : "pointer");
    if (st.played) showOsd();
    return true;
  };
  // El botón de pantalla completa del encabezado: en la TV usa la misma pantalla completa (no la nativa, que tapa la página y pierde el control)
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("#player-fullscreen-btn") : null;
    if (!b || !isOpen()) return;
    e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    window.tcFull();
  }, true);

  // ---- Aviso en pantalla (pausa, tiempo y ayuda de teclas) ----
  var IC = { play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>', pause: '<path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor" stroke="none"/>',
    back: '<path d="M11 6 5 12l6 6M19 6l-6 6 6 6"/>', fwd: '<path d="m13 6 6 6-6 6M5 6l6 6-6 6"/>', lr: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>', up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>' };
  function ic(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[n] + "</svg>"; }
  function clock(s) { s = Math.max(0, Math.floor(s || 0)); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (x < 10 ? "0" : "") + x; }
  function showOsd(icon, help) {
    if (!isOpen()) return;
    if (!osd || !view.contains(osd)) { osd = document.createElement("div"); osd.className = "tv-osd"; osd.setAttribute("aria-hidden", "true"); view.appendChild(osd); }
    var t = Math.max(0, st.d ? Math.min(st.d, st.t + seekBy) : st.t + seekBy), pct = st.d > 0 ? Math.min(100, t / st.d * 100) : 0;
    osd.innerHTML = '<div class="tv-osd-row"><span class="tv-osd-ic">' + ic(icon || (st.paused ? "pause" : "play")) + '</span><span class="tv-osd-t">' + clock(t) + '</span><span class="tv-osd-bar"><i style="width:' + pct.toFixed(2) + '%"></i></span><span class="tv-osd-t dim">' + (st.d > 0 ? clock(st.d) : "") + "</span></div>" +
      '<div class="tv-osd-help"><span><b>OK</b>' + (st.paused ? L("Seguir", "Resume") : L("Pausar", "Pause")) + "</span><span><b>" + ic("lr") + "</b>" + L("10 segundos", "10 seconds") + "</span><span><b>" + ic("up") + "</b>" + (full ? L("Servidores y capítulos", "Servers and episodes") : L("Pantalla completa, servidores y capítulos", "Full screen, servers and episodes")) + "</span><span><b>" + ic("down") + "</b>" + L("Opciones del reproductor", "Player options") + "</span></div>";
    osd.classList.add("on");
    clearTimeout(osdT); osdT = setTimeout(hideOsd, help ? 6000 : st.paused ? 5000 : 2600);
  }
  function hideOsd() { clearTimeout(osdT); if (osd) osd.classList.remove("on"); }

  function toggle(want) {                                                          // want: undefined = alternar · true = reproducir · false = pausar
    if (!st.played) { var c = center(); try { N.clickAt(window.__tcNT || "", c.x, c.y); } catch (e) { } return; }   // aún no arranca: el primer OK es el clic que pide el reproductor
    var play = want === undefined ? st.paused : want;
    if (!cmd({ c: play ? "play" : "pause" })) return;
    st.paused = !play; tcVideoPaused = !play;
    showOsd(play ? "play" : "pause");
  }
  function seek(by) {
    if (!st.played) return;
    seekBy += by;
    showOsd(by < 0 ? "back" : "fwd");
    clearTimeout(seekT);
    seekT = setTimeout(function () { var b = seekBy; seekBy = 0; st.t = Math.max(0, st.t + b); cmd({ c: "seek", by: b }); }, 380);      // varias pulsaciones seguidas = un solo salto
  }
  /** Teclas que manda la APK (MainActivity.remoteKey). rep = repeticiones al mantener presionada la tecla. */
  window.tcRemote = function (k, rep) {
    if (!isOpen()) return;
    if (k === "idle") { if (mode === "pointer" && st.played && !dialog()) setMode("video"); return; }
    if (k === "playpause") return rep ? undefined : toggle();
    if (k === "play") return rep ? undefined : toggle(true);
    if (k === "pause") return rep ? undefined : toggle(false);
    if (k === "ff") return seek(30);
    if (k === "rw") return seek(-30);
    if (mode !== "video") return;
    if (k === "ok") { if (!rep) toggle(); }
    else if (k === "left") seek(rep > 8 ? -30 : -10);
    else if (k === "right") seek(rep > 8 ? 30 : 10);
    else if (k === "up") { if (!rep) setMode("panel"); }
    else if (k === "down") { if (!rep) { hideOsd(); setMode("pointer"); } }
  };
  /** Atrás: pantalla completa → ventana · puntero → video → panel → cerrar. Devuelve true si ya hizo algo. */
  window.tcRemoteBack = function () {
    if (!isOpen() || dialog()) return false;
    if (full && (mode === "video" || mode === "pointer")) { window.tcFull(false); return true; }   // primero sale de la pantalla completa; el video sigue
    if (!st.played) { if (mode === "pointer" && hasSide()) { setMode("panel"); return true; } return false; }   // el servidor no arranca: primero la lista; otro Atrás cierra
    if (mode === "pointer") { setMode("video"); return true; }
    if (mode === "video") { setMode("panel"); return true; }
    return false;
  };
  /** → desde el borde del panel: vuelve al video. */
  window.tcPanelToVideo = function () { if (mode !== "panel") return false; if (!st.played) { setMode("pointer"); return true; } setMode("video"); showOsd(); return true; };
  /** Dentro de qué se mueve el foco en el panel: el diálogo abierto o el reproductor. */
  window.tcPanelScope = function () { return dialog() || pm; };

  window.addEventListener("message", function (e) {
    var d = e.data;
    if (!d || d.type !== "tc:st" || !isOpen() || !activePlayerFrame || !inTree(activePlayerFrame.contentWindow, e.source, 0)) return;
    if (frame !== activePlayerFrame) return;
    if (st.src && st.src !== e.source && !(Number(d.d) > st.d)) return;                // dos videos (anuncio y película): manda el más largo
    st.src = e.source; st.paused = !!d.p; st.t = Number(d.t) || 0; st.d = Number(d.d) || 0;
    var first = !st.played && !st.paused && st.t > 0.3;
    if (first) st.played = true;
    tcVideoPaused = st.played && st.paused;
    if (first && mode === "pointer" && !dialog()) { setMode("video"); showOsd("play", !hinted); hinted = true; }
  });

  // Abrir, cerrar, otro servidor y diálogos («OPn no respondió», «¿Cambiar?», siguiente episodio)
  function sync() {
    if (!isOpen()) {
      if (mode) { exitDocFs(); mode = ""; frame = null; fresh(); osd = null; html.classList.remove("tc-panel"); pm.classList.remove("tv-cine"); }
      return;
    }
    if (activePlayerFrame !== frame) { if (frame) exitDocFs(); frame = activePlayerFrame; fresh(); resumeBtn(); mode = ""; }
    var d = dialog();
    if (d && mode !== "dialog") setMode("dialog");
    else if (!d && (mode === "dialog" || !mode)) { if (st.played) setMode("video"); else setMode("pointer"); }
  }
  var pend = 0;
  function later() { clearTimeout(pend); pend = setTimeout(sync, 140); }             // después de playerPointer (tv-navigation.js), que espera 120 ms
  new MutationObserver(later).observe(pm, { attributes: true, attributeFilter: ["class"], subtree: true });
  new MutationObserver(later).observe(view, { childList: true });
})();
