/**
 * TatoCine · js/player/player-rules.js
 * Reglas puras del reproductor (sin DOM ni estado): se prueban con node en tests/player-rules.test.js.
 * Script clásico (sin módulos), antes de player-robust.js.
 *
 * 16 dic 2026 (reportes de usuarios):
 *  · «Pongo servidor dos, sale como que carga y luego dice que no responde»: VideoAPI (OP2) solo avisa que está listo («bridge_ready») ~0,4 s después de
 *    que carga su reproductor interno (vimeos.net + su anuncio previo); el `load` del iframe llega a la vez. Antes se juzgaba a los 8 s (15 s en la TV)
 *    aunque la página siguiera cargando: en un celular o una TV lentos salía «OP2 no respondió» con el video a punto de empezar.
 *    Ahora una página que sigue cargando NO se da por caída antes de `max`; si ya cargó y no avisa, se espera `vaAfterLoad`.
 *  · «En el capítulo dos no se podía escoger el audio»: el idioma (Latino / Original subtitulado = OP1 / OP1S de MovieMaster) se guarda por serie
 *    y se respeta en cada episodio y al volver a abrirla.
 */
var TC_WATCH_TIMES = {
  web: { first: 8000, slow: 20000, vaMax: 45000, vaAfterLoad: 6000 },
  tv: { first: 15000, slow: 30000, vaMax: 60000, vaAfterLoad: 8000 }
};
/**
 * ¿Qué hace el vigilante del reproductor ahora? Nunca cambia de servidor: como mucho avisa «OPn no respondió».
 * st: { kind: "mm" (MovieMaster, avisa con «mm:…») | "va" (VideoAPI, avisa con «bridge_ready») | "plain" (no avisa: basta con que cargue),
 *       loaded: el iframe disparó `load`, sinceStart: ms desde que se montó, sinceLoad: ms desde `load` }
 * T: tiempos (TC_WATCH_TIMES.web / .tv; first y slow pueden venir de PLAYER_LOAD_TIMEOUT / PLAYER_SLOW_TIMEOUT).
 * Devuelve { wait: ms } (volver a mirar dentro de ms) o { fail: true } (mostrar el aviso).
 */
function tcWatchVerdict(st, T) {
  var start = st.sinceStart || 0, sinceLoad = st.sinceLoad || 0;
  function until(ms) { return start >= ms ? { fail: true } : { wait: ms - start }; }
  if (st.kind === "va") {
    // Su aviso llega ~0,4 s después de `load`: si cargó y no avisó, es su página de «Contenido no disponible» o un error.
    if (st.loaded) return sinceLoad >= T.vaAfterLoad ? { fail: true } : { wait: T.vaAfterLoad - sinceLoad };
    return until(Math.max(T.vaMax, T.slow));                     // sigue cargando (anuncio previo, red lenta): no se juzga antes
  }
  if (st.kind === "mm") return until(T.slow);                     // MovieMaster: cargada o no, se espera hasta `slow` (caché fría de la TV)
  if (st.loaded) return { ok: true };                             // los demás: cargar basta
  return until(T.slow);                                           // antes: a los 8 s aunque siguiera cargando
}

/** Variante de audio de un servidor: "lat" (OP1, MovieMaster Latino), "sub" (OP1S, MovieMaster audio original subtitulado) o "" (otro servidor). */
function tcAudioOf(name) { return name === "OP1" ? "lat" : name === "OP1S" ? "sub" : ""; }
function tcServerForAudio(audio) { return audio === "sub" ? "OP1S" : audio === "lat" ? "OP1" : ""; }
/**
 * Servidor con el que se abre un título. Regla del dueño: siempre MovieMaster primero (startName = OP1 u OP1S según el idioma de la app).
 * Si para ESTE título se eligió a mano el otro audio de MovieMaster, se respeta (sigue siendo MovieMaster). Otros servidores recordados no cambian el inicio.
 */
function tcStartServerFor(startName, remembered) {
  var a = tcAudioOf(remembered && remembered.s);
  return a && tcAudioOf(startName) ? tcServerForAudio(a) : startName;
}

/**
 * ¿Un aviso «terminó» del reproductor es creíble? knownSec: duración conocida (TMDB o el reproductor; 0 si no se sabe); watchedSec: lo visto.
 * Los reproductores mandan «ended» falsos (fin de un anuncio, una fuente interna que se cae y cambia a otra): con la duración conocida, debe
 * faltar poco; sin ella, al menos 10 min vistos. Si no, se ignora (antes, sin duración conocida, saltaba a otra película o al siguiente episodio).
 */
function tcEndedLooksReal(knownSec, watchedSec) {
  var w = Number(watchedSec) || 0, k = Number(knownSec) || 0;
  return k > 0 ? w >= k * 0.6 : w >= 600;
}
/** 2537 → "42:17"; 4000 → "1:06:40". */
function tcFmtClock(sec) {
  sec = Math.max(0, Math.floor(Number(sec) || 0));
  var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (s < 10 ? "0" : "") + s;
}

if (typeof module !== "undefined" && module.exports) module.exports = { TC_WATCH_TIMES: TC_WATCH_TIMES, tcWatchVerdict: tcWatchVerdict, tcAudioOf: tcAudioOf, tcServerForAudio: tcServerForAudio, tcStartServerFor: tcStartServerFor, tcEndedLooksReal: tcEndedLooksReal, tcFmtClock: tcFmtClock };
