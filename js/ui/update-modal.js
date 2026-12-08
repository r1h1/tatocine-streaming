/**
 * TatoCine · js/ui/update-modal.js
 * Ventana de ACTUALIZACIÓN OBLIGATORIA (reemplaza al aviso pequeño). Sale cuando el Service Worker ya descargó una versión nueva: «¡Actualización disponible!», «Cambios:» con los
 * 5 más importantes y un único botón «Actualizar ahora». No tiene ✕, no se cierra con Esc, ni tocando fuera, ni con Tab: así todos terminan en la versión nueva.
 * Cada versión nueva: actualiza TC_RELEASE_NOTES (de 1 a 3 cambios importantes, resumidos: ≤ 250 caracteres en total contando «Y más… ¡Actualiza!»). Si el botón no logra activar la versión nueva en 8 s, recarga la página.
 * SIEMPRE que haya una versión nueva y no se haya actualizado, la ventana vuelve a salir en cada apertura (aunque se cierre la app o la pestaña sin actualizar): además del aviso del
 * Service Worker, la página compara su HUELLA (los ?v= de su index.html) con la de build.json (siempre sin caché) al abrir, al volver a la app y cada hora. La huella la calcula
 * tools/fp.js al estampar/empaquetar; aquí se calcula con el mismo algoritmo.
 */
var TC_RELEASE_NOTES = {
  es: [
    "Nuevo: la IA acierta títulos con número («Iron Man uno», «la segunda de Shrek», «Toy Story 3») y si duda pregunta «¿Se refiere a…?»; aprende lo que usted confirma (se borra en Ajustes).",
    "Nuevo: el buscador entiende temas («películas de boxeo», «series de vampiros», «tiburones») y la IA ya no recomienda caricaturas a adultos si no las piden.",
    "Nuevo: «quiero ver Volver al futuro» o «películas de Creed» muestran toda la saga, «Avengers Doomsday» abre la correcta y al buscar por voz la IA dice «Aquí está el resultado».",
    "Fix: en el iPhone (app instalada) la IA ya no deja de escuchar ni deja el micrófono encendido, entiende «prefiero que me digas señor», arranca al instante y la X cierra al primer toque.",
    "Nuevo: la IA habla más fluido y espera si duda («eemm…»); guarda sagas y lo visto, sigue lo que tiene a medias, borra Continuar viendo, cambia el servidor y muestra lo más visto por país.",
    "Nuevo: tráiler dentro de «Info», portada con movimiento más rápido y la IA explica cómo funciona, qué datos guarda (ninguno en servidores) y quién creó TatoCine.",
    "Nuevo: TatoCine IA le saluda según la hora («Buenas noches, señor Stark») y recuerda lo que muestra: «pon la segunda», «¿de qué trata?», «ponla», «algo parecido».",
    "Recomendaciones en lista compacta (caben más en el celular) y «película de animación» ya solo trae animación.",
    "Al ver una película, a los 3 segundos sin mover nada se oculta todo (controles, servidores y el mouse), también en pantalla completa.",
    "MovieMaster es ahora OP1 y el primer servidor en todos los dispositivos (evita los avisos de virus del navegador).",
    "Nuevo: «Guardar» una saga completa como lista en Mi cine, «Borrar todo» en General y filtros con vidrio; la IA entiende «qué veo antes de Doomsday» y no corta su voz.",
    "Nuevo: la IA tiene voz de asistente estilo mayordomo (masculina, serena y formal) y las recomendaciones y sagas se ven bien en Mac, celular y TV; «la saga de Doomsday» abre todo Marvel.",
    "Nuevo: pídale a la IA «la última película de Spider-Man» o descríbala si no recuerda el nombre («una película de un hombre de hierro»); saluda corto: «¿en qué le puedo ayudar hoy?».",
    "Nuevo: la IA maneja la app por voz como un asistente: «sigue con lo que estaba viendo», «abre los ajustes», «cambia de perfil», «letra más grande»… (nunca borra nada).",
    "Nuevo: sagas completas («toda la saga de Marvel», Harry Potter, Saga del Infinito) y Star Wars en el orden recomendado para verla.",
    "Fix: en el iPhone el micrófono de la IA sigue escuchando después de la primera vez y las recomendaciones se ven completas en pantallas pequeñas.",
    "Fix: en la app de Mac el micrófono ya no se corta al empezar a hablar; entiende la frase completa («me gustaría ver Stranger Things»).",
      "Nuevo: TatoCine IA te recomienda según lo que te gusta («Porque viste…») y, si aún no hay gustos, al azar entre lo mejor.",
      "Fix: TatoCine IA ahora dice en voz alta cuando no te entiende y ya no repite lo que dijiste.",
      "Nuevo: TatoCine IA pregunta si quieres película, serie, documental o anime, te explica cuando no queda claro y elige por ti si le dices «elige tú», «no sé» o «basado en mis gustos».",
    "Fix: TatoCine IA ya no se escucha ni se contesta sola, habla a velocidad normal y la ventana se llama «Habla con la IA».",
    "Nuevo: TatoCine IA abre la película o serie que le pidas por su nombre aunque lo digas a medias o mal pronunciado («el soldado Ryan», «straider tings»), entiende países («películas de Japón»), años y «ciérrate»; habla formal y corrido, y en la TV ya contesta dentro de la IA.",
    "Fix: en la TV el menú se lee al enfocarlo y al buscar la barra se queda arriba.",
    "Nuevo: TatoCine IA como una llamada: voz nueva más natural, va al grano, entiende temas («un documental de cocina», «algo de dinosaurios», «Harry Potter») y «sin porno»; en computadora y Android puedes interrumpirla.",
    "Fix: servidor seguro primero en la web y búsqueda a los resultados."
  ],
  en: [
    "New: the AI gets numbered titles right (“Iron Man one”, “the second Shrek”, “Toy Story 3”), asks “Do you mean…?” when unsure and learns what you confirm (clear it in Settings).",
    "New: search understands topics (“boxing movies”, “vampire series”, “sharks”) and the AI no longer recommends cartoons to adults unless asked.",
    "New: “Back to the Future” or “Creed movies” show the whole saga, “Avengers Doomsday” opens the right one, and voice search answers “Here's the result” in the AI voice.",
    "Fix: on iPhone (installed app) the AI keeps listening, never leaves the mic stuck on, understands “call me sir” right away, starts instantly and the X closes on the first tap.",
    "New: the AI speaks more fluently and waits if you hesitate; it saves sagas and watched titles, resumes, clears Continue watching, changes the server and shows top titles by country.",
    "New: trailer inside “Info”, faster hero motion, and the AI explains how it works, what data it keeps (none on servers) and who created TatoCine.",
    "New: TatoCine AI greets you by time of day (“Good evening, Mr. Stark”) and remembers what it showed: “play the second one”, “what's it about?”, “something similar”.",
    "Recommendations now show as a compact list (more fit on your phone), and “animated movie” only brings animation.",
    "While watching, after 3 seconds without moving everything hides (controls, servers and the mouse), also in full screen.",
    "MovieMaster is now OP1 and the first server on every device (avoids browser virus warnings).",
    "New: “Save” a whole saga as a list in My cinema; the AI understands “what to watch before Doomsday” and no longer cuts its voice when showing results.",
    "New: the AI now speaks with a butler-style assistant voice (calm, British), and recommendations and sagas look right on Mac, phone and TV; “the Doomsday saga” opens all of Marvel.",
    "New: ask the AI for “the latest Spider-Man movie” or describe one you can't name (“a movie about an iron man”); it now greets briefly.",
    "New: the AI runs the app by voice like an assistant: “keep watching”, “open settings”, “switch profile”, “bigger text”… (it never deletes anything).",
    "New: whole sagas (“all of Marvel”, Harry Potter, Infinity Saga) and Star Wars in recommended watch order.",
    "Fix: on iPhone the AI mic keeps listening after the first time, and recommendations fit on small screens.",
    "Fix: on the Mac app the mic no longer cuts off when you start talking; it understands the whole sentence.",
    "Fix: TatoCine AI no longer hears and answers itself, speaks at a normal pace, and the window is now called “Talk to the AI”.",
    "New: TatoCine AI opens the movie or show you ask for by name even if half-said or mispronounced, understands countries, years and “close”; on TV it now answers inside the AI.",
    "Fix: on TV the menu is readable when focused, and the search bar stays on top when searching.",
    "New: TatoCine AI works like a phone call: a new, more natural voice, straight to the point, understands topics (“a cooking documentary”, “dinosaurs”, “Harry Potter”) and “no adult content”; on computers and Android you can interrupt it.",
    "Fix: the microphone no longer turns off after a failure.",
      "New: TatoCine AI recommends based on what you like (“Because you watched…”) and, if there are no tastes yet, at random among the best.",
      "Fix: TatoCine AI now says out loud when it doesn't understand you and no longer repeats what you said.",
      "New: TatoCine AI asks if you want a movie, series, documentary or anime, explains itself when something isn't clear and picks for you if you say “you choose”, “I don't know” or “based on my taste”.",
    "Fix: safe server first on the web and search goes to results."
  ]
};
var tcUpdateApply = null, tcUpdateOpen = false;
function tcShowUpdate(apply) {
  var o = document.getElementById("tc-update-overlay"); if (!o) { if (typeof apply === "function") apply(); return; }
  tcUpdateApply = typeof apply === "function" ? apply : function () { location.reload(); };
  if (tcUpdateOpen) return;
  tcUpdateOpen = true;
  var list = document.getElementById("tc-update-list");
  function paint(notes) {
    list.textContent = "";
    notes.slice(0, 3).forEach(function (t) { var li = document.createElement("li"); li.textContent = t; list.appendChild(li); });
    var more = document.createElement("li"); more.className = "tc-update-more"; more.textContent = L("Y más… ¡Actualiza!", "And more… Update now!"); list.appendChild(more);
  }
  paint(typeof UI_EN !== "undefined" && UI_EN ? TC_RELEASE_NOTES.en : TC_RELEASE_NOTES.es);
  // Las notas de la versión NUEVA vienen en build.json (siempre sin caché): estas de aquí son las de la versión que se está ejecutando
  try {
    fetch("build.json?_=" + Date.now(), { cache: "no-store", credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var n = d && d.notes && (typeof UI_EN !== "undefined" && UI_EN ? d.notes.en : d.notes.es);
      if (Array.isArray(n) && n.length && n.every(function (t) { return typeof t === "string" && t.length > 0 && t.length <= 200; })) paint(n);
    }).catch(function () { });
  } catch (e) { }
  document.getElementById("tc-update-title").textContent = L("¡Actualización disponible!", "Update available!");
  o.querySelector(".tc-update-sub").textContent = L("Cambios:", "Changes:");
  var go = document.getElementById("tc-update-go"); go.textContent = L("Actualizar ahora", "Update now"); go.disabled = false;
  o.classList.add("open"); o.setAttribute("aria-hidden", "false");
  try { document.body.style.overflow = "hidden"; } catch (e) { }
  setTimeout(function () { go.focus(); }, 60);
}
// Nada cierra esta ventana: Esc y Tab se quedan en el botón (capturados antes que cualquier otro manejador de teclado).
document.addEventListener("keydown", function (e) {
  if (!tcUpdateOpen) return;
  if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopImmediatePropagation(); var g = document.getElementById("tc-update-go"); if (g) g.focus(); }
}, true);
document.addEventListener("click", function (e) {                                  // tocar fuera de la tarjeta no hace nada
  var o = document.getElementById("tc-update-overlay");
  if (tcUpdateOpen && o && e.target === o) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
registerAction("update-now", function () {
  var go = document.getElementById("tc-update-go"); if (go.disabled) return;
  go.disabled = true; go.textContent = L("Actualizando…", "Updating…");
  try { tcUpdateApply(); } catch (e) { location.reload(); }
  setTimeout(function () { location.reload(); }, 8000);                            // seguro: si la versión nueva no tomó el control, se recarga igual
});

/** Huella de la versión que se está ejecutando (mismo algoritmo que tools/fp.js: FNV-1a de «archivo:hash» de los <link>/<script> con ?v=, en orden). */
function tcRunningFp() {
  var parts = [], els = document.querySelectorAll('link[href*="?v="], script[src*="?v="]');
  for (var i = 0; i < els.length; i++) {
    var m = /^((?:css|js)\/[^?"]+)\?v=([0-9a-f]+)$/.exec(els[i].getAttribute("href") || els[i].getAttribute("src") || "");
    if (m && m[1].indexOf("js/vendor/") !== 0) parts.push(m[1] + ":" + m[2]);
  }
  var str = parts.join(","), h = 0x811c9dc5;
  for (var k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 0x01000193) >>> 0; }
  return ("00000000" + h.toString(16)).slice(-8);
}
var tcRunFp = tcRunningFp(), tcLastVersionCheck = 0;
/** Pregunta (sin caché) cuál es la última versión publicada; si no es la que se está ejecutando, muestra la ventana obligatoria. Sin red no hace nada. */
function tcCheckForUpdate(force) {
  if (tcUpdateOpen || !window.fetch || (!force && Date.now() - tcLastVersionCheck < 30 * 60 * 1000)) return;   // como mucho cada 30 min (menos peticiones a Vercel)
  tcLastVersionCheck = Date.now();
  fetch("build.json?_=" + Date.now(), { cache: "no-store", credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (d && typeof d.fp === "string" && /^[0-9a-f]{8}$/.test(d.fp) && d.fp !== tcRunFp) tcShowUpdate(tcForceUpdate);
  }).catch(function () { });
}
/** Aplica la versión nueva: activa la que espera; si no hay, la busca; si tampoco, borra el Service Worker y las cachés de la app y recarga desde la red. */
function tcForceUpdate() {
  var done = false;
  function hard() {
    if (done) return; done = true;
    var regs = navigator.serviceWorker && navigator.serviceWorker.getRegistrations ? navigator.serviceWorker.getRegistrations() : Promise.resolve([]);
    regs.then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }).catch(function () { })
      .then(function () { return window.caches ? caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return /^tatocine-(shell|api)/.test(k); }).map(function (k) { return caches.delete(k); })); }) : null; }).catch(function () { })
      .then(function () { location.reload(); });
  }
  if (!("serviceWorker" in navigator)) return hard();
  navigator.serviceWorker.addEventListener("controllerchange", function () { if (!done) { done = true; location.reload(); } });
  navigator.serviceWorker.getRegistration().then(function (reg) {
    if (!reg) return hard();
    function activate(w) { w.postMessage({ type: "SKIP_WAITING" }); }
    if (reg.waiting) return activate(reg.waiting);
    return reg.update().then(function () {
      if (reg.waiting) return activate(reg.waiting);
      var w = reg.installing;
      if (w) { w.addEventListener("statechange", function () { if (w.state === "installed" && reg.waiting) activate(reg.waiting); else if (w.state === "redundant") hard(); }); return; }
      hard();
    });
  }).catch(hard);
  setTimeout(hard, 7000);
}
window.addEventListener("load", function () { setTimeout(function () { tcCheckForUpdate(true); }, 1500); });                         // al abrir la app
document.addEventListener("visibilitychange", function () { if (!document.hidden) tcCheckForUpdate(false); });                       // al volver a ella (como mucho cada 30 min)
setInterval(function () { if (!document.hidden) tcCheckForUpdate(false); }, 3 * 60 * 60 * 1000);                                   // y cada 3 h con la app abierta y a la vista
