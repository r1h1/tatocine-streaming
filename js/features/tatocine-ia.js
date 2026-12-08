/**
 * TatoCine · js/features/tatocine-ia.js
 * «TatoCine IA»: el asistente de «¿Qué ver?» en forma de conversación (pedido del dueño, 7 dic 2026).
 * NO es una IA: es la misma lógica de «¿Qué ver?» (discover-wizard.js: wizardState, runWizard, wizardPickThree) con una
 * interfaz de chat. Entiende SOLO palabras clave de las cuatro preguntas (ambiente, tiempo, compañía, qué evitar) y unas
 * pocas órdenes («otra», «más corta», «empezar de nuevo», «sorpréndeme»). Si le dices algo que no conoce responde:
 * «No puedo responder eso. Enfócate: <la pregunta actual>».
 *
 *   · Se responde tocando una opción (también con el control de la TV), escribiendo (celular y computadora) o hablando:
 *     Web Speech API en navegadores que la tienen; en la app de Google TV, la voz nativa del mando (tcNativeVoice).
 *   · Una sola frase puede contestar varias preguntas a la vez («suspenso con mi pareja, una hora»): se salta lo ya respondido.
 *   · Voz: frases cortas pregrabadas (sounds/ia/*.mp3, voz neural neutra) para que suene igual en todos los equipos. Lo que
 *     cambia (títulos) solo se muestra como texto. Se puede silenciar (se recuerda por perfil).
 *   · Esfera animada que «respira» y se mueve cuando habla; sin animación en TV/modo ligero/movimiento reducido.
 * Todo en el dispositivo: no se envía texto ni audio a ningún servidor (el reconocimiento de voz lo hace el propio navegador
 * o la TV, igual que la búsqueda por voz).
 */
var TCIA = (function () {
  "use strict";
  var MUTE_KEY = "tatoIaMute";
  var STEPS = ["mood", "time", "who", "avoid"];

  // ---- Palabras clave (sin acentos, en minúsculas). Solo esto entiende. ----
  var KW = {
    mood: {
      suspense: ["suspenso", "suspense", "misterio", "intriga", "thriller", "tension", "mystery", "tense"],
      fun: ["diversion", "divertida", "divertido", "comedia", "reir", "reirme", "reirnos", "risa", "risas", "gracioso", "graciosa", "chistosa", "fun", "funny", "comedy", "laugh"],
      adrenaline: ["adrenalina", "accion", "aventura", "emocion", "emocionante", "pelea", "action", "adventure", "adrenaline", "exciting"],
      romance: ["romance", "romantica", "romantico", "amor", "love", "romantic"],
      fantasy: ["fantasia", "magia", "ciencia ficcion", "scifi", "sci fi", "espacio", "ficcion", "fantasy", "magic", "science fiction", "space"],
      drama: ["drama", "llorar", "triste", "emotiva", "emotivo", "cry", "sad", "emotional"]
    },
    time: [
      [["mas de dos horas", "mas de 2 horas", "mas de 120", "toda la noche", "sin prisa", "mucho tiempo", "over two hours", "more than two hours", "all night", "plenty of time"], "120+"],
      [["hora y media", "90", "noventa", "an hour and a half", "ninety"], 90],
      [["dos horas", "2 horas", "120", "ciento veinte", "two hours"], 120],
      [["media hora", "30", "treinta", "poco tiempo", "rapido", "rapida", "half an hour", "thirty", "little time", "quick"], 30],
      [["una hora", "1 hora", "60", "sesenta", "an hour", "one hour", "sixty"], 60]
    ],
    who: {
      solo: ["solo", "sola", "yo solo", "yo sola", "nadie", "alone", "by myself", "just me"],
      couple: ["pareja", "novia", "novio", "esposa", "esposo", "mi amor", "mi vida", "couple", "girlfriend", "boyfriend", "wife", "husband", "partner"],
      family: ["familia", "ninos", "hijos", "hijas", "papas", "mama", "papa", "abuelos", "family", "kids", "children", "parents"],
      friends: ["amigos", "amigas", "cuates", "panas", "chavos", "compas", "friends", "buddies"]
    },
    avoid: {
      horror: ["terror", "miedo", "horror", "sustos", "scary"],
      romance: ["romance", "romantica", "romanticas", "cursi", "romantic"],
      animation: ["animacion", "animadas", "caricaturas", "dibujos", "animation", "cartoons", "animated"],
      war: ["belica", "belicas", "guerra", "war"],
      crime: ["crimen", "policiaca", "policiacas", "violencia", "violentas", "crime", "violence"]
    },
    none: ["nada", "ninguna", "ninguno", "no", "da igual", "todo bien", "cualquiera", "lo que sea", "nothing", "none", "no thanks", "anything"],
    cmd: {
      more: ["otra", "otras", "otra vez", "siguiente", "another", "next", "more"],
      shorter: ["mas corta", "mas cortas", "menos tiempo", "shorter"],
      restart: ["empezar de nuevo", "de nuevo", "reiniciar", "otra vez desde cero", "start over", "restart"],
      random: ["sorprendeme", "sorpresa", "al azar", "surprise me", "random"]
    }
  };

  function norm(s) {
    var t = String(s || "").toLowerCase(); if (t.normalize) t = t.normalize("NFD");   // Chromium < 34 no tiene normalize
    return " " + t.replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ+ ]/g, " ").replace(/\s+/g, " ").trim() + " ";
  }
  function has(t, words) { for (var i = 0; i < words.length; i++) if (t.indexOf(" " + words[i] + " ") >= 0) return words[i]; return ""; }
  function pickMap(t, map) { var keys = Object.keys(map); for (var i = 0; i < keys.length; i++) if (has(t, map[keys[i]])) return keys[i]; return null; }

  /** Interpreta una frase: devuelve qué respuestas trae (puede traer varias) y si es una orden. Solo palabras clave. */
  function parse(text, step) {
    var t = norm(text), out = {};
    var c = pickMap(t, KW.cmd);
    if (c === "restart" || c === "random" || c === "shorter") out.cmd = c;
    else if (c === "more" && step === "done") out.cmd = c;
    // «qué evitar» va primero cuando es la pregunta actual o hay una negación («sin terror», «nada de guerra»)
    var neg = /\b(sin|nada de|no quiero|evita|evitar|menos|without|no )\b/.test(t);
    var av = [];
    if (step === "avoid" || neg) Object.keys(KW.avoid).forEach(function (k) { if (has(t, KW.avoid[k])) av.push(k); });
    if (av.length) out.avoid = av;
    else if (step === "avoid" && has(t, KW.none)) out.avoid = [];
    var tAvoidless = t;
    if (av.length) av.forEach(function (k) { KW.avoid[k].forEach(function (w) { tAvoidless = tAvoidless.replace(" " + w + " ", " "); }); });
    var m = pickMap(tAvoidless, KW.mood); if (m) out.mood = m;
    for (var i = 0; i < KW.time.length; i++) if (has(t, KW.time[i][0])) { out.time = KW.time[i][1]; break; }
    var w = pickMap(t, KW.who); if (w) out.who = w;
    return out;
  }

  // ---- Frases (texto) y audio pregrabado ----
  var SAY = {
    hello: { es: "¡Hola! Soy TatoCine IA. ¿Qué ambiente tienes hoy?", en: "Hi! I'm TatoCine AI. What mood are you in?", clip: "hola" },
    mood: { es: "¿Qué ambiente tienes?", en: "What mood are you in?", clip: "ambiente" },
    time: { es: "¿Cuánto tiempo tienes?", en: "How much time do you have?", clip: "tiempo" },
    who: { es: "¿Con quién vas a ver?", en: "Who are you watching with?", clip: "quien" },
    avoid: { es: "¿Algo que prefieras evitar?", en: "Anything you'd rather avoid?", clip: "evitar" },
    search: { es: "Perfecto. Déjame buscar.", en: "Perfect. Let me look.", clip: "buscando" },
    results: { es: "Esto es lo que te recomiendo.", en: "Here's what I recommend.", clip: "resultados" },
    more: { es: "Aquí tienes otras opciones.", en: "Here are some other options.", clip: "otra" },
    focus: { es: "No puedo responder eso. Enfócate:", en: "I can't answer that. Let's focus:", clip: "enfocate" },
    empty: { es: "No encontré nada con eso. Probemos con menos filtros.", en: "I found nothing with that. Let's try fewer filters.", clip: "nada" }
  };
  var audio = null, speakTimer = 0;
  function muted() { try { return localStorage.getItem(profileStorageKey(MUTE_KEY)) === "1"; } catch (e) { return false; } }
  function setSpeaking(on) { var o = document.querySelector("#tc-wizard-overlay .ia-orb"); if (o) o.classList.toggle("speaking", !!on); }
  function play(clips) {
    clips = clips.filter(Boolean);
    clearTimeout(speakTimer);
    if (!clips.length) return;
    if (muted()) { setSpeaking(true); speakTimer = setTimeout(function () { setSpeaking(false); }, 1100); return; }
    var lang = typeof UI_LANG !== "undefined" && UI_LANG === "en" ? "en" : "es";
    var i = 0;
    (function next() {
      if (i >= clips.length) { setSpeaking(false); return; }
      try { if (audio) audio.pause(); } catch (e) { }
      audio = new Audio("sounds/ia/" + lang + "-" + clips[i++] + ".mp3");
      audio.onended = next;
      audio.onerror = function () { setSpeaking(false); };
      setSpeaking(true);
      var p = audio.play();
      if (p && p.catch) p.catch(function () { setSpeaking(false); });     // sin permiso de audio (autoplay): queda solo el texto
    })();
  }
  function stopAudio() { clearTimeout(speakTimer); try { if (audio) audio.pause(); } catch (e) { } setSpeaking(false); }

  // ---- Estado de la conversación ----
  var step = "mood", log = null, busy = false;
  function q(k) { return L(SAY[k].es, SAY[k].en); }
  function stepIndex(s) { return STEPS.indexOf(s); }
  function nextStep() {
    var kids = kidsContext();
    for (var i = 0; i < STEPS.length; i++) {
      var s = STEPS[i];
      if (s === "avoid" && kids) continue;
      if (s === "avoid" ? wizardState.avoidAsked : (wizardState[s] != null)) continue;
      return s;
    }
    return "done";
  }

  var ICON_MIC = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  var ICON_SEND = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>';
  var ICON_SOUND = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>';
  var ICON_MUTE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m23 9-6 6M17 9l6 6"/></svg>';

  function voiceAvailable() {
    var nat = false;
    try { nat = !!(window.TatoNative && TatoNative.hasVoice && TatoNative.hasVoice()); } catch (e) { }
    var sr = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    try { if (localStorage.getItem("tatoVoiceOff") === "1") sr = false; } catch (e) { }
    return nat || sr;
  }
  function frame() {
    var tv = typeof IS_TV !== "undefined" && IS_TV;
    return '<div class="ia-wrap">' +
      '<div class="ia-head"><div class="ia-orb" aria-hidden="true"><span></span><i></i></div>' +
      '<div class="ia-id"><strong>TatoCine IA</strong><small>' + L("Te ayudo a elegir qué ver", "I'll help you pick something") + '</small></div>' +
      '<button type="button" class="ia-mute" data-ia="mute" aria-pressed="' + muted() + '" aria-label="' + (muted() ? L("Activar voz", "Turn voice on") : L("Silenciar voz", "Mute voice")) + '">' + (muted() ? ICON_MUTE : ICON_SOUND) + "</button></div>" +
      '<div class="ia-log" id="ia-log" role="log" aria-live="polite"></div>' +
      '<div class="ia-chips" id="ia-chips"></div>' +
      '<form class="ia-input" id="ia-form" autocomplete="off">' +
      (tv ? "" : '<input type="text" id="ia-text" maxlength="120" placeholder="' + L("Escribe o toca una opción…", "Type or tap an option…") + '" aria-label="' + L("Tu respuesta", "Your answer") + '">') +
      (voiceAvailable() ? '<button type="button" class="ia-mic" data-ia="mic" aria-label="' + L("Hablar", "Speak") + '">' + ICON_MIC + "</button>" : "") +
      (tv ? "" : '<button type="submit" class="ia-send" aria-label="' + L("Enviar", "Send") + '">' + ICON_SEND + "</button>") +
      "</form></div>";
  }
  function bubble(who, html) {
    if (!log) return;
    var d = document.createElement("div");
    d.className = "ia-msg " + (who === "bot" ? "bot" : "me");
    d.innerHTML = html;
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
    return d;
  }
  function botSay(keys, extraText) {
    var txt = keys.map(function (k) { return escapeHTML(q(k)); }).join(" ") + (extraText ? " " + escapeHTML(extraText) : "");
    bubble("bot", txt);
    play(keys.map(function (k) { return SAY[k].clip; }));
  }
  function chip(label, value) { return '<button type="button" class="wiz-chip ia-chip" data-ia="chip" data-value="' + escapeHTML(String(value)) + '">' + escapeHTML(label) + "</button>"; }
  function renderChips() {
    var box = document.getElementById("ia-chips"); if (!box) return;
    var kids = kidsContext(), h = "";
    if (step === "mood") {
      (kids ? WIZARD_OPTIONS.moods.filter(function (m) { return WIZARD_OPTIONS.kidMoods.indexOf(m.k) >= 0; }) : WIZARD_OPTIONS.moods).forEach(function (m) { h += chip(wizardOptionLabel(m), "mood:" + m.k); });
      h += '<span class="ia-quick-break"></span>';
      h += '<button type="button" class="wiz-chip ia-chip ia-quick" data-act="wizard-random">' + L("Ver en base a tus gustos", "Based on your taste") + "</button>";
      h += '<button type="button" class="wiz-chip ia-chip ia-quick" data-act="wizard-couple">' + L("Decidir en pareja", "Decide as a couple") + "</button>";
    } else if (step === "time") WIZARD_OPTIONS.times.forEach(function (t) { h += chip(t === "120+" ? L("Más de 120 min", "Over 120 min") : t + " min", "time:" + t); });
    else if (step === "who") WIZARD_OPTIONS.who.forEach(function (o) { h += chip(wizardOptionLabel(o), "who:" + o.k); });
    else if (step === "avoid") { WIZARD_OPTIONS.avoid.forEach(function (o) { h += chip(wizardOptionLabel(o), "avoid:" + o.k); }); h += chip(L("Nada", "Nothing"), "avoid:none"); }
    else if (step === "done") {
      h += chip(L("Otras", "More"), "cmd:more");
      if (wizardState.time && wizardState.time !== 30) h += chip(L("Más corta", "Shorter"), "cmd:shorter");
      h += chip(L("Empezar de nuevo", "Start over"), "cmd:restart");
      h += '<button type="button" class="wiz-chip ia-chip" data-act="wizard-couple">' + L("Decidir en pareja", "Decide as a couple") + "</button>";
    }
    box.innerHTML = h;
  }
  function labelFor(slot, val) {
    if (slot === "mood") { var m = WIZARD_OPTIONS.moods.filter(function (x) { return x.k === val; })[0]; return m ? wizardOptionLabel(m) : val; }
    if (slot === "time") return val === "120+" ? L("más de 120 min", "over 120 min") : val + " min";
    if (slot === "who") { var w = WIZARD_OPTIONS.who.filter(function (x) { return x.k === val; })[0]; return w ? wizardOptionLabel(w).toLowerCase() : val; }
    return val;
  }

  /** Aplica lo entendido. Devuelve true si entendió algo útil. */
  function apply(r) {
    var kids = kidsContext(), got = false;
    if (r.mood && (!kids || WIZARD_OPTIONS.kidMoods.indexOf(r.mood) >= 0)) { wizardState.mood = r.mood; got = true; }
    if (r.time != null) { wizardState.time = r.time; got = true; }
    if (r.who) { wizardState.who = r.who; got = true; }
    if (r.avoid && !kids) { wizardState.avoid = r.avoid; wizardState.avoidAsked = true; got = true; }
    return got;
  }
  function advance() {
    step = nextStep();
    renderChips();
    if (step === "done") { botSay(["search"]); search(); return; }
    botSay([step]);
    focusFirst();
  }
  function focusFirst() {
    if (!(typeof IS_TV !== "undefined" && IS_TV)) return;
    setTimeout(function () { var c = document.querySelector("#ia-chips .ia-chip"); if (c) c.focus({ preventScroll: true }); }, 60);
  }
  function answer(text, fromChip) {
    if (busy) return;
    text = String(text || "").replace(/[<>]/g, "").trim().slice(0, 120);
    if (!text) return;
    bubble("me", escapeHTML(text));
    var r = fromChip || parse(text, step);
    if (r.cmd === "restart") { start(true); return; }
    if (r.cmd === "random") { stopAudio(); if (typeof runWizardRandom === "function") runWizardRandom(); return; }
    if (r.cmd === "more" && step === "done") { search(); return; }
    if (r.cmd === "shorter" && step === "done") {
      var t = wizardState.time === "120+" ? 120 : (wizardState.time || 120);
      wizardState.time = Math.max(30, t - 30);
      botSay(["search"]); search(); return;
    }
    if (step === "done" && apply(r)) { botSay(["search"]); search(); return; }
    if (!apply(r)) {
      bubble("bot", escapeHTML(q("focus") + " " + (step === "done" ? L("¿quieres otras, más cortas o empezar de nuevo?", "want more, shorter ones or start over?") : q(step))));
      play(["focus", step === "done" ? "" : SAY[step].clip]);
      focusFirst();
      return;
    }
    advance();
  }
  function search() {
    busy = true;
    var hold = document.getElementById("tc-wizard-body");
    var tmp = document.createElement("div"); tmp.id = "tc-wizard-body"; tmp.style.display = "none";
    hold.id = "tc-wizard-body-ia"; hold.appendChild(tmp);
    runWizard();                                                       // misma búsqueda de «¿Qué ver?» (con relajación de filtros)
    var tries = 0;
    (function wait() {
      var done = tmp.querySelector(".wiz-results .wiz-title, .wiz-empty");
      if (done || tries++ > 400) {
        tmp.id = ""; hold.id = "tc-wizard-body"; busy = false;
        var picks = tmp.__picks || [], note = tmp.querySelector(".wiz-note");
        tmp.remove();
        if (!picks.length) { bubble("bot", escapeHTML(q("empty"))); play(["nada"]); step = "done"; renderChips(); return; }
        // Se cierra la conversación y se abre «Recomendaciones de TatoCine IA»
        setTimeout(function () { closeWizard(); openRecs(picks, note ? note.textContent : ""); }, 500);
        return;
      }
      setTimeout(wait, 150);
    })();
  }

  // ---- Modal «Recomendaciones de TatoCine IA»: 3 a la vez y «Otras recomendaciones» carga otras 3 ----
  var recPicks = [];
  function summary() {
    var parts = [];
    if (wizardState.mood) parts.push(labelFor("mood", wizardState.mood));
    if (wizardState.time) parts.push(labelFor("time", wizardState.time));
    if (wizardState.who) parts.push(labelFor("who", wizardState.who));
    if (wizardState.avoid && wizardState.avoid.length) parts.push(L("sin ", "no ") + wizardState.avoid.map(function (k) { var o = WIZARD_OPTIONS.avoid.filter(function (x) { return x.k === k; })[0]; return o ? wizardOptionLabel(o).toLowerCase() : k; }).join(", "));
    return parts.join(" · ");
  }
  function recOverlay() {
    var o = document.getElementById("tc-iarec-overlay");
    if (o) return o;
    o = document.createElement("div");
    o.className = "tc-profile-create-overlay"; o.id = "tc-iarec-overlay";
    o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-labelledby", "tc-iarec-title"); o.setAttribute("aria-hidden", "true");
    o.innerHTML = '<section class="tc-profile-create-dialog tc-wizard tc-iarec">' +
      '<button class="tc-profile-create-close" type="button" data-iarec="close" aria-label="' + L("Cerrar", "Close") + '"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<div class="iarec-head"><div class="ia-orb" aria-hidden="true"><span></span><i></i></div><div><h3 id="tc-iarec-title"></h3><p class="iarec-sub" id="tc-iarec-sub"></p></div></div>' +
      '<div id="tc-iarec-body"></div>' +
      '<div class="wiz-actions iarec-actions"><button type="button" class="tc-profile-cancel-btn" data-iarec="back"></button><button type="button" class="tc-profile-create-btn" data-iarec="more"></button></div></section>';
    document.body.appendChild(o);
    o.addEventListener("click", function (e) {
      if (e.target === o) { closeRecs(); return; }
      var el = e.target.closest && e.target.closest("[data-iarec], [data-wiz]"); if (!el) return;
      var a = el.getAttribute("data-iarec"), w = el.getAttribute("data-wiz"), m = recPicks[Number(el.getAttribute("data-i"))];
      if (a === "close") closeRecs();
      else if (a === "back") { closeRecs(); if (typeof openWizard === "function") openWizard(); }
      else if (a === "more") { moreRecs(); }
      else if (w === "play" && m) { closeRecs(); openPlayer(m.id, m.type, m.title, null, null, m.bg); }
      else if (w === "info" && m) { closeRecs(); openDetails(m.id, m.type); }
      else if (w === "fav" && m) { toggleFavoriteMedia({ id: m.id, type: m.type, title: m.title, bg: m.bg, rating: m.rating, year: m.year }, function () { paintRecs(recPicks); }); }
    });
    return o;
  }
  function paintRecs(picks) {
    recPicks = picks;
    var body = document.getElementById("tc-iarec-body"); if (!body) return;
    // Se usa el mismo dibujo de tarjetas de «¿Qué ver?» (renderWizardResults) en un contenedor temporal
    var hold = document.getElementById("tc-wizard-body"); if (!hold) return;
    var tmp = document.createElement("div"); tmp.id = "tc-wizard-body"; tmp.style.display = "none";
    hold.id = "tc-wizard-body-ia"; hold.appendChild(tmp);
    wizardCurrent = picks;
    renderWizardResults(true, true);
    tmp.id = ""; hold.id = "tc-wizard-body";
    var res = tmp.querySelector(".wiz-results");
    body.innerHTML = "";
    if (res) body.appendChild(res);
    tmp.remove();
  }
  function openRecs(picks, note) {
    var o = recOverlay();
    o.querySelector("#tc-iarec-title").textContent = L("Recomendaciones de TatoCine IA", "TatoCine AI recommendations");
    o.querySelector("#tc-iarec-sub").textContent = (note ? note + " " : "") + summary();
    o.querySelector('[data-iarec="back"]').textContent = L("Volver a preguntar", "Ask again");
    o.querySelector('[data-iarec="more"]').textContent = L("Otras recomendaciones", "Other recommendations");
    paintRecs(picks);
    openOverlay("tc-iarec-overlay");
    play(["resultados"]);
    setTimeout(function () { var f = o.querySelector('.wiz-results [data-wiz="play"]'); if (f && typeof IS_TV !== "undefined" && IS_TV) f.focus({ preventScroll: true }); }, 80);
  }
  function moreRecs() {
    if (!wizardPool.some(function (x) { return !wizardShown[x.type + ":" + x.id]; })) wizardShown = {};
    var picks = wizardPickThree();
    if (picks.length) { paintRecs(picks); play(["otra"]); }
  }
  function closeRecs() { stopAudio(); var o = document.getElementById("tc-iarec-overlay"); if (o && o.classList.contains("open")) closeOverlay("tc-iarec-overlay"); }
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" && e.key !== "GoBack" && e.key !== "BrowserBack") return;
    var o = document.getElementById("tc-iarec-overlay");
    if (o && o.classList.contains("open")) { closeRecs(); e.stopImmediatePropagation(); }
  }, true);

  // ---- Voz (reconocimiento) ----
  var rec = null, listening = false;
  function micState(on) { listening = on; var b = document.querySelector("#tc-wizard-overlay .ia-mic"); if (b) { b.classList.toggle("listening", on); b.setAttribute("aria-pressed", on ? "true" : "false"); } var o = document.querySelector("#tc-wizard-overlay .ia-orb"); if (o) o.classList.toggle("listening", on); }
  function listen() {
    stopAudio();
    var nat = false;
    try { nat = !!(window.TatoNative && TatoNative.hasVoice && TatoNative.hasVoice()); } catch (e) { }
    if (nat) {
      if (listening) { try { TatoNative.voiceStop(window.__tcNT || ""); } catch (e) { } return; }
      micState(true); window.__tciaListening = true;
      try { TatoNative.voiceSearch(window.__tcNT || "", UI_LANG === "en" ? "en" : "es"); } catch (e) { micState(false); window.__tciaListening = false; }
      return;
    }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    if (listening && rec) { try { rec.stop(); } catch (e) { } return; }
    rec = new SR(); rec.lang = UI_LANG === "en" ? "en-US" : "es-ES"; rec.continuous = false; rec.interimResults = false;
    rec.onresult = function (ev) { var t = ""; for (var i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; micState(false); answer(t); };
    rec.onerror = function () { micState(false); };
    rec.onend = function () { micState(false); };
    try { rec.start(); micState(true); } catch (e) { micState(false); }
  }
  // App de TV: mientras TatoCine IA escucha, la voz del mando contesta aquí y no en el buscador
  (function hookNative() {
    var orig = window.tcNativeVoice, origEv = window.tcNativeVoiceEvent;
    if (typeof orig !== "function") return;
    window.tcNativeVoice = function (text) {
      if (!window.__tciaListening) return orig.apply(this, arguments);
      window.__tciaListening = false; micState(false);
      if (text) answer(String(text));
    };
    window.tcNativeVoiceEvent = function (type) {
      if (!window.__tciaListening) return origEv && origEv.apply(this, arguments);
      if (type === "denied" || type === "error") { window.__tciaListening = false; micState(false); if (origEv) origEv.apply(this, arguments); }
    };
  })();

  function start(restart) {
    var body = document.getElementById("tc-wizard-body"); if (!body) return;
    stopAudio(); busy = false;
    wizardRandom = false;
    wizardState = { mood: null, time: null, who: null, avoid: [], avoidAsked: false };
    body.innerHTML = frame();
    log = document.getElementById("ia-log");
    step = "mood";
    renderChips();
    botSay(restart ? ["mood"] : ["hello"]);
    focusFirst();
  }

  // Delegación de eventos del chat (el resto de botones de los resultados los sigue manejando discover-wizard.js)
  (function bind() {
    var ov = document.getElementById("tc-wizard-overlay"); if (!ov) return;
    ov.addEventListener("click", function (e) {
      var el = e.target.closest && e.target.closest("[data-ia]"); if (!el) return;
      var a = el.getAttribute("data-ia");
      if (a === "chip") {
        var v = el.getAttribute("data-value").split(":"), slot = v[0], val = v.slice(1).join(":"), r = {};
        if (slot === "cmd") r.cmd = val;
        else if (slot === "avoid") r.avoid = val === "none" ? [] : (wizardState.avoidAsked ? wizardState.avoid : []).concat([val]).filter(function (x, i, arr) { return arr.indexOf(x) === i; });
        else r[slot] = slot === "time" && val !== "120+" ? Number(val) : val;
        if (slot === "avoid" && val !== "none") r.avoid = [val];
        answer(el.textContent, r);
      } else if (a === "mic") listen();
      else if (a === "mute") {
        var m = !muted();
        try { safeStorageSet(profileStorageKey(MUTE_KEY), m ? "1" : "0"); } catch (err) { }
        if (m) stopAudio();
        el.setAttribute("aria-pressed", String(m)); el.innerHTML = m ? ICON_MUTE : ICON_SOUND;
        el.setAttribute("aria-label", m ? L("Activar voz", "Turn voice on") : L("Silenciar voz", "Mute voice"));
      }
    });
    ov.addEventListener("submit", function (e) {
      if (!e.target || e.target.id !== "ia-form") return;
      e.preventDefault();
      var i = document.getElementById("ia-text"); if (!i) return;
      var v = i.value; i.value = ""; answer(v);
    });
  })();

  // «¿Qué ver?» abre la conversación en lugar del formulario; «Cambiar respuestas» también vuelve a empezar la charla
  if (typeof decorate === "function") {
    decorate("openWizard", function (original) {
      return function () { var r = original.apply(this, arguments); start(false); return r; };
    });
    decorate("closeWizard", function (original) { return function () { stopAudio(); if (listening && rec) { try { rec.stop(); } catch (e) { } } return original.apply(this, arguments); }; });
    // Tras guardar un favorito, discover-wizard vuelve a pintar los resultados en #tc-wizard-body: en el chat se reemplaza solo la última tarjeta de resultados
    decorate("renderWizardResults", function (original) {
      return function (ok, reuse) {
        var body = document.getElementById("tc-wizard-body");
        if (!reuse || !body || !body.querySelector(".ia-wrap")) return original.apply(this, arguments);
        var tmp = document.createElement("div"); tmp.id = "tc-wizard-body"; tmp.style.display = "none";
        body.id = "tc-wizard-body-ia"; body.appendChild(tmp);
        var r = original.apply(this, arguments);
        tmp.id = ""; body.id = "tc-wizard-body"; body.__picks = tmp.__picks || body.__picks;
        var fresh = tmp.querySelector(".wiz-results"), all = body.querySelectorAll("#ia-log .wiz-results"), last = all[all.length - 1];
        if (fresh && last) last.parentNode.replaceChild(fresh, last);
        tmp.remove();
        return r;
      };
    });
    decorate("renderWizardForm", function (original) {
      // El formulario viejo ya no se muestra: «Volver»/«Cambiar respuestas» (p. ej. desde «Ver en base a tus gustos») regresan a la conversación
      return function () { if (document.getElementById("tc-wizard-body-ia")) return original.apply(this, arguments); start(true); };
    });
  }
  if (typeof i18nAdd === "function") i18nAdd({ "TatoCine IA": "TatoCine AI" });
  return { parse: parse, norm: norm };
})();
if (typeof module !== "undefined" && module.exports) module.exports = TCIA;
