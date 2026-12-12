/**
 * TatoCine · js/features/voice-search.js
 * Búsqueda por voz (Web Speech API): micrófono dentro del buscador, con texto parcial mientras hablas.
 * HONESTO con lo que el navegador permita: el reconocimiento lo hace el servicio de voz del propio navegador (Chrome/Edge/Safari). En
 * Brave y Firefox NO existe o no responde, y el micrófono «escucharía» sin fin. Por eso:
 *   - En Brave (o sin API) el botón NO se muestra.
 *   - 7 dic 2026: una falla suelta (red, el iPhone que tarda en abrir el micrófono, un error del servicio) ya NO quita el botón: solo
 *     avisa y se puede volver a intentar. Solo se quita (`tatoVoiceOff2`) si el servicio de voz no existe de verdad: falla 3 veces
 *     seguidas en este navegador y nunca ha funcionado (`tatoVoiceOk`). Antes una sola falla lo quitaba para siempre (PWA del iPhone).
 *   - Si no hablas ("no-speech") solo se avisa, sin quitar nada.
 * No se guarda audio. Idioma según el perfil (ES / EN).
 * App de Google TV / Android TV (GoogleTvTatoCine.apk): el WebView de Android NO trae reconocimiento de voz. Ahí lo hace la app nativa con el servicio de voz
 * de Google TV (micrófono del mando): la primera vez Android pide el permiso de micrófono; mientras hablas, el texto aparece en el buscador
 * (window.tcNativeVoiceEvent("partial", texto)) y al terminar se busca (window.tcNativeVoice(texto)). Pulsar el micrófono otra vez deja de escuchar.
 */
(async function voiceSearch() {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var NATIVE = false;
  try { NATIVE = !!(window.TatoNative && TatoNative.hasVoice && TatoNative.hasVoice()); } catch (e) { }
  var wrap = document.querySelector(".hero-content .search-wrap");
  if ((!SR && !NATIVE) || !wrap || !$searchInput) return;
  if (!NATIVE) {
    try { if (localStorage.getItem("tatoVoiceOff2") === "1") return; } catch (e) { }
    try { if (navigator.brave && navigator.brave.isBrave && await navigator.brave.isBrave()) return; } catch (e) { }
  }
  var btn = document.createElement("button"), rec = null, listening = false, startTimer = null, capTimer = null, gotAudio = false, finalText = "";
  btn.type = "button";
  btn.className = "voice-btn";
  btn.setAttribute("aria-label", L("Buscar por voz", "Search by voice"));
  btn.title = L("Buscar por voz (el navegador procesa el audio)", "Search by voice (the browser processes the audio)");
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  wrap.appendChild(btn);
  function stop() { listening = false; clearTimeout(startTimer); clearTimeout(capTimer); btn.classList.remove("listening"); btn.setAttribute("aria-pressed", "false"); }
  var fails = 0;
  function everWorked() { try { return localStorage.getItem("tatoVoiceOk") === "1"; } catch (e) { return false; } }
  function worked() { fails = 0; try { localStorage.setItem("tatoVoiceOk", "1"); } catch (e) { } }
  /** Falla del reconocimiento: avisa y deja el botón; solo lo quita si el navegador de verdad no tiene servicio de voz. */
  function remove(why) {
    stop(); restorePh();
    fails++;
    if (fails >= 3 && !everWorked()) {
      try { localStorage.setItem("tatoVoiceOff2", "1"); } catch (e) { }
      btn.remove();
      showToast(L("La búsqueda por voz no está disponible en este navegador.", "Voice search isn't available in this browser."));
      return;
    }
    showToast(why || L("La búsqueda por voz no respondió. Toca el micrófono para intentarlo de nuevo.", "Voice search didn't respond. Tap the microphone to try again."));
  }
  // Resultado de la voz del sistema (app de TV): null = no hay reconocedor, "" = cancelado o no se entendió
  var placeholder = $searchInput.getAttribute("placeholder") || "";
  function restorePh() { $searchInput.setAttribute("placeholder", placeholder); }
  // Estado de la voz nativa: ready (escuchando), speech, partial (texto parcial en vivo), end, denied (sin permiso de micrófono), error
  window.tcNativeVoiceEvent = function (type, text) {
    if (type === "ready") {
      listening = true; btn.classList.add("listening"); btn.setAttribute("aria-pressed", "true");
      $searchInput.value = ""; $searchInput.setAttribute("placeholder", L("Escuchando… habla ahora", "Listening… speak now"));
      announce(L("Escuchando", "Listening"));
    } else if (type === "partial" && text) {
      $searchInput.value = String(text).replace(/[<>]/g, "").slice(0, 80);          // la transcripción aparece en el buscador mientras hablas
    } else if (type === "end") {
      $searchInput.setAttribute("placeholder", L("Procesando…", "Processing…"));
    } else if (type === "denied") {
      stop(); restorePh();
      showToast(L("Para buscar por voz, permite el micrófono: Ajustes de la TV → Apps → TatoCine → Permisos → Micrófono.", "To search by voice, allow the microphone: TV Settings → Apps → TatoCine → Permissions → Microphone."));
    } else if (type === "error") {
      stop(); restorePh();
      showToast(L("La búsqueda por voz no respondió. Inténtalo de nuevo.", "Voice search didn't respond. Try again.") + (text ? " (" + text + ")" : ""));
    }
  };
  /* 8 dic 2026 (pedido del dueño: «integrar la IA en la barra de búsqueda»): tras buscar por VOZ, cuando ya están los resultados,
   * TatoCine IA dice «Aquí está el resultado» con su misma voz (respeta el silencio de la IA; máximo 8 s de espera). */
  function sayResult() {
    var box = typeof $rowsContainer !== "undefined" ? $rowsContainer : null, t0 = Date.now();
    (function w() {
      var ready = box && box.children.length && !box.querySelector(".skel");
      if (!ready && Date.now() - t0 < 8000) { setTimeout(w, 200); return; }
      if (ready && typeof window.tcIaSpeak === "function") window.tcIaSpeak("resultado");
    })();
  }
  window.tcNativeVoice = function (text) {
    stop(); restorePh();
    if (text === null) { showToast(L("La búsqueda por voz no está disponible en este televisor.", "Voice search isn't available on this TV.")); return; }
    text = String(text || "").replace(/[<>]/g, "").trim().slice(0, 80);
    if (!text) { showToast(L("No se entendió. Inténtalo de nuevo.", "Didn't catch that. Try again.")); return; }
    $searchInput.value = text;
    announce(L("Buscando: " + text, "Searching: " + text));
    performSearch(text); sayResult();
  };
  btn.addEventListener("click", function () {
    if (NATIVE) {
      if (listening) { try { TatoNative.voiceStop(window.__tcNT || ""); } catch (e) { } return; }       // pulsar otra vez: deja de escuchar y busca lo dicho
      listening = true; btn.classList.add("listening"); btn.setAttribute("aria-pressed", "true");
      try { TatoNative.voiceSearch(window.__tcNT || "", UI_LANG === "en" ? "en" : "es"); } catch (e) { stop(); }
      return;
    }
    if (listening && rec) { try { rec.stop(); } catch (e) { } return; }
    rec = new SR();
    rec.lang = UI_LANG === "en" ? (typeof TC_BCP47 !== "undefined" && TC_BCP47[UI_LOCALE]) || "en-US" : "es-ES";
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    gotAudio = false; finalText = "";
    // Hotfix 7 dic 2026 («la segunda búsqueda por voz con texto en el buscador ya no se detecta»): se vacía el buscador al empezar
    // (el texto anterior ya no se confunde con lo nuevo) y, si el navegador no marca el resultado como final, se usa lo último que entendió.
    var prevValue = $searchInput.value, lastInterim = "";
    $searchInput.value = ""; $searchInput.setAttribute("placeholder", L("Escuchando… habla ahora", "Listening… speak now"));
    rec.onaudiostart = function () { gotAudio = true; clearTimeout(startTimer); };
    rec.onspeechend = function () { try { rec.stop(); } catch (e) { } };
    rec.onresult = function (e) {
      var text = "", fin = false;
      for (var i = e.resultIndex; i < e.results.length; i++) { text += e.results[i][0].transcript; if (e.results[i].isFinal) fin = true; }
      text = String(text).replace(/[<>]/g, "").trim().slice(0, 80);
      if (!text) return;
      gotAudio = true; clearTimeout(startTimer); worked();                    // hubo resultado: funciona (Safari a veces no avisa «audiostart»)
      $searchInput.value = text;                                              // texto parcial mientras hablas
      lastInterim = text;
      if (fin) finalText = text;
    };
    rec.onerror = function (e) {
      var err = e && e.error;
      if (err === "aborted") return;
      if (err === "no-speech") { stop(); restorePh(); if (!String($searchInput.value || "").trim()) $searchInput.value = prevValue; showToast(L("No te escuché. Habla cerca del micrófono e inténtalo de nuevo.", "I didn't hear you. Speak close to the microphone and try again.")); return; }
      if (err === "not-allowed" || err === "service-not-allowed" && gotAudio) { stop(); showToast(L("Permite el micrófono para buscar por voz.", "Allow the microphone to search by voice.")); return; }
      remove();                                                               // network / service-not-allowed / audio-capture / language-not-supported…
    };
    rec.onend = function () {
      var t = finalText || lastInterim;
      var had = listening;
      stop(); restorePh();
      if (had && t) { $searchInput.value = t; announce(L("Buscando: " + t, "Searching: " + t)); performSearch(t); sayResult(); }
      else {
        if (!String($searchInput.value || "").trim()) $searchInput.value = prevValue;    // no se oyó nada: vuelve lo que había
        if (had && gotAudio) showToast(L("No se entendió. Inténtalo de nuevo.", "Didn't catch that. Try again."));
      }
    };
    try {
      rec.start(); listening = true; btn.classList.add("listening"); btn.setAttribute("aria-pressed", "true");
      startTimer = setTimeout(function () { if (listening && !gotAudio) { try { rec.abort(); } catch (e) { } remove(L("El micrófono no respondió. Tócalo para intentarlo de nuevo.", "The microphone didn't respond. Tap it to try again.")); } }, 8000);
      capTimer = setTimeout(function () { if (listening) { try { rec.stop(); } catch (e) { } } }, 12000);          // nunca se queda escuchando sin fin
    } catch (err) { remove(); }
  });
  if (typeof i18nAdd === "function") i18nAdd({ "Buscar por voz": "Search by voice" });
})();
