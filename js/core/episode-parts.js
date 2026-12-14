/**
 * TatoCine · js/core/episode-parts.js
 * Episodios dobles (7 dic 2026, «falta el capítulo 24 de Friends»): TMDB junta algunos episodios de dos partes en uno solo
 * de duración doble (Friends T7E23 «La boda de Monica y Chandler», 44 min), pero los servidores de video los numeran por
 * separado (T7E23 = parte 1 de 22 min, T7E24 = parte 2) y desde ahí van un número adelante (Friends T6 tiene 25 en el
 * servidor y 23 en TMDB). Aquí, en series de episodios cortos (mediana ≤ 32 min), cada episodio que dura entre 1,7 y 2,6
 * veces la mediana se muestra como «Parte 1» y «Parte 2» y los siguientes se renumeran como en los servidores.
 * episode_number pasa a ser el número del servidor; tmdb_episode guarda el original.
 */
function tcSplitEpisodes(eps) {
  eps = (eps || []).slice().sort(function (a, b) { return a.episode_number - b.episode_number; });
  var rt = eps.map(function (e) { return Number(e.runtime) || 0; }).filter(function (r) { return r > 0; }).sort(function (a, b) { return a - b; });
  if (rt.length < 4) return eps;
  var med = rt[Math.floor(rt.length / 2)];
  if (!med || med > 32) return eps;
  var out = [], shift = 0, en = typeof UI_EN !== "undefined" && UI_EN;
  eps.forEach(function (e) {
    var r = Number(e.runtime) || 0, dbl = r >= med * 1.7 && r <= med * 2.6;
    var n = e.episode_number + shift;
    if (!dbl) { out.push(shift ? Object.assign({}, e, { episode_number: n, tmdb_episode: e.episode_number }) : e); return; }
    var half = Math.round(r / 2);
    out.push(Object.assign({}, e, { episode_number: n, tmdb_episode: e.episode_number, part: 1, runtime: half, name: (e.name || "") + (en ? " (Part 1)" : " (Parte 1)") }));
    out.push(Object.assign({}, e, { id: String(e.id) + "b", episode_number: n + 1, tmdb_episode: e.episode_number, part: 2, runtime: half, name: (e.name || "") + (en ? " (Part 2)" : " (Parte 2)") }));
    shift++;
  });
  return out;
}
/** Fecha local de hoy en «AAAA-MM-DD» (el formato de air_date de TMDB). */
function tcTodayKey() {
  var d = new Date();
  return d.getFullYear() + "-" + (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate();
}
/** QA-18 (14 dic 2026): sin los episodios que aún no se emiten. Fuera los de fecha futura; los que no tienen fecha solo se quitan
 *  si otros episodios de la temporada sí la tienen (TMDB ya fechó la serie: sin fecha = anunciado). Si no hay ninguna fecha, se deja todo. */
function tcAiredEpisodes(eps) {
  eps = eps || [];
  var today = tcTodayKey(), dated = eps.some(function (e) { return !!e.air_date; });
  return eps.filter(function (e) { return e.air_date ? e.air_date <= today : !dated; });
}
