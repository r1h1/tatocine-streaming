/**
 * TatoCine · js/player/player-rules.js
 * Reglas puras del reproductor (sin DOM ni estado).
 * Script clásico, antes de player-robust.js.
 *
 * Los identificadores OP1/OP1S pertenecían al antiguo MovieMaster.
 * Se conservan las funciones auxiliares antiguas como compatibilidad,
 * pero el sistema actual ya no depende de esos nombres.
 */
var TC_WATCH_TIMES = {
  web: { first: 8000, slow: 20000, vaMax: 45000, vaAfterLoad: 6000 },
  tv: { first: 15000, slow: 30000, vaMax: 60000, vaAfterLoad: 8000 }
};

/**
 * Evalúa si el iframe debe seguir esperando o marcarse como no disponible.
 * kind:
 *   "plain" = reproductor externo sin protocolo de estado conocido.
 *   "va"/"mm" = compatibilidad con las fuentes antiguas.
 */
function tcWatchVerdict(st, T) {
  var start = st.sinceStart || 0;
  var sinceLoad = st.sinceLoad || 0;

  function until(ms) {
    return start >= ms ? { fail: true } : { wait: ms - start };
  }

  if (st.kind === "va") {
    if (st.loaded) {
      return sinceLoad >= T.vaAfterLoad
        ? { fail: true }
        : { wait: T.vaAfterLoad - sinceLoad };
    }
    return until(Math.max(T.vaMax, T.slow));
  }

  if (st.kind === "mm") return until(T.slow);
  if (st.loaded) return { ok: true };
  return until(T.slow);
}

/**
 * Compatibilidad con la antigua selección de audio de MovieMaster.
 * Ya no hay servidores OP1/OP1S en la configuración nueva.
 */
function tcAudioOf(name) {
  return name === "OP1" ? "lat" : name === "OP1S" ? "sub" : "";
}

function tcServerForAudio(audio) {
  return audio === "sub" ? "OP1S" : audio === "lat" ? "OP1" : "";
}

function tcStartServerFor(startName, remembered) {
  var oldAudio = tcAudioOf(remembered && remembered.s);
  return oldAudio && tcAudioOf(startName)
    ? tcServerForAudio(oldAudio)
    : startName;
}

/**
 * ¿Un aviso «terminó» es creíble?
 * knownSec: duración conocida; watchedSec: segundos vistos.
 */
function tcEndedLooksReal(knownSec, watchedSec) {
  var watched = Number(watchedSec) || 0;
  var known = Number(knownSec) || 0;
  return known > 0 ? watched >= known * 0.6 : watched >= 600;
}

/** 2537 → "42:17"; 4000 → "1:06:40". */
function tcFmtClock(sec) {
  sec = Math.max(0, Math.floor(Number(sec) || 0));
  var h = Math.floor(sec / 3600);
  var m = Math.floor((sec % 3600) / 60);
  var s = sec % 60;
  return (h ? h + ":" + (m < 10 ? "0" : "") : "") +
    m + ":" + (s < 10 ? "0" : "") + s;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    TC_WATCH_TIMES: TC_WATCH_TIMES,
    tcWatchVerdict: tcWatchVerdict,
    tcAudioOf: tcAudioOf,
    tcServerForAudio: tcServerForAudio,
    tcStartServerFor: tcStartServerFor,
    tcEndedLooksReal: tcEndedLooksReal,
    tcFmtClock: tcFmtClock
  };
}