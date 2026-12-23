/**
 * TatoCine · js/features/discover-wizard.js
 * «¿Qué ver?»: cuatro preguntas (ambiente, tiempo, compañía, qué evitar) y tres recomendaciones
 * con el motivo de cada una. Usa los filtros de `discover` de TMDB y los gustos locales del perfil.
 *
 * Responsabilidades (SRP):
 *   - WIZARD_OPTIONS ........ datos de las preguntas (sin lógica)
 *   - wizardQuery/wizardScore  reglas de negocio (consulta y puntuación)
 *   - renderWizard*, delegación: interfaz dentro de #tc-wizard-overlay
 */
var WIZARD_OPTIONS = {
  moods: [
    { k: "suspense", es: "Suspenso", en: "Suspense", movie: "53|9648", tv: "9648|80" },
    { k: "fun", es: "Diversión", en: "Fun", movie: "35", tv: "35" },
    { k: "adrenaline", es: "Adrenalina", en: "Adrenaline", movie: "28|12", tv: "10759" },
    { k: "romance", es: "Romance", en: "Romance", movie: "10749", tv: "18|10766" },
    { k: "fantasy", es: "Fantasía", en: "Fantasy", movie: "14|878", tv: "10765" },
    { k: "drama", es: "Drama", en: "Drama", movie: "18", tv: "18" },
    { k: "horror", es: "Terror", en: "Horror", movie: "27", tv: "9648|10765" }   // 7 dic 2026: se pedía mucho; nunca en perfiles Niño (kidMoods)
  ],
  kidMoods: ["fun", "adrenaline", "fantasy"],      // ánimos permitidos en perfiles Niño
  times: [30, 60, 90, 120, "120+"],
  who: [
    { k: "solo", es: "Solo", en: "Alone" },
    { k: "couple", es: "Pareja", en: "As a couple" },
    { k: "family", es: "Familia", en: "Family" },
    { k: "friends", es: "Amigos", en: "Friends" }
  ],
  avoid: [
    { k: "horror", es: "Terror", en: "Horror", movie: 27, tv: null },
    { k: "romance", es: "Romance", en: "Romance", movie: 10749, tv: null },
    { k: "animation", es: "Animación", en: "Animation", movie: 16, tv: 16 },
    { k: "war", es: "Bélica", en: "War", movie: 10752, tv: 10768 },
    { k: "crime", es: "Crimen", en: "Crime", movie: 80, tv: 80 },
    { k: "adult", es: "Contenido adulto", en: "Adult content", movie: null, tv: null }   // palabras clave + PG-13 (ver wizardQuery)
  ]
};
/** 7 dic 2026 · Temas de TatoCine IA («un documental de cómo hacer un pie»): palabras clave de TMDB (ids verificados en la API). */
var WIZARD_TOPICS = {
  cooking: { es: "Cocina", en: "Cooking", kw: "1918|10637|182282|18293|302354|5320|44447|227635|240810" },
  nature: { es: "Naturaleza", en: "Nature", kw: "18330|221355|9902|270" },
  dinosaurs: { es: "Dinosaurios", en: "Dinosaurs", kw: "12616" },
  animals: { es: "Animales", en: "Animals", kw: "18165|9902|15162|977|2673|15097|12616" },
  music: { es: "Música", en: "Music", kw: "283297|156137|155650" },
  sports: { es: "Deportes", en: "Sports", kw: "6075|13042|390087|209476|6496" },
  history: { es: "Historia", en: "History", kw: "282633|1956" },
  ww2: { es: "Segunda Guerra Mundial", en: "World War II", kw: "1956" },
  space: { es: "Espacio", en: "Space", kw: "9882|3801|250584" },
  science: { es: "Ciencia", en: "Science", kw: "287067" },
  travel: { es: "Viajes", en: "Travel", kw: "9935|284572" },
  cars: { es: "Autos", en: "Cars", kw: "286354" },
  tech: { es: "Tecnología", en: "Technology", kw: "1576|6104|310|389723" },
  fashion: { es: "Moda", en: "Fashion", kw: "15479" },
  art: { es: "Arte", en: "Art", kw: "14893" },
  faith: { es: "Fe y religión", en: "Faith", kw: "11001|258703|244690" },
  health: { es: "Salud", en: "Health", kw: "3721|159999" },
  dance: { es: "Baile", en: "Dance", kw: "1691" },
  christmas: { es: "Navidad", en: "Christmas", kw: "207317" },
  politics: { es: "Política y economía", en: "Politics", kw: "6078|3681" },
  // film: ficción, no se busca como documental
  timetravel: { es: "Viajes en el tiempo", en: "Time travel", kw: "4379", film: true },
  zombies: { es: "Zombis", en: "Zombies", kw: "12377|186565", film: true },
  heist: { es: "Robos y atracos", en: "Heists", kw: "10051|15363", film: true },
  truestory: { es: "Basada en hechos reales", en: "Based on a true story", kw: "9672", film: true },
  lawyers: { es: "Abogados y juicios", en: "Lawyers and trials", kw: "10909|33519|214780", film: true },
  doctors: { es: "Médicos y hospitales", en: "Doctors and hospitals", kw: "13005|11612|208788", film: true },
  vampires: { es: "Vampiros", en: "Vampires", kw: "3133", film: true },
  pirates: { es: "Piratas", en: "Pirates", kw: "12988|185200", film: true },
  prison: { es: "Cárceles y fugas", en: "Prisons and escapes", kw: "378|9777|191047", film: true },
  spies: { es: "Espías", en: "Spies", kw: "470|217282", film: true },
  mafia: { es: "Mafia", en: "Mafia", kw: "10391|6220", film: true },
  revenge: { es: "Venganza", en: "Revenge", kw: "9748", film: true },
  aliens: { es: "Extraterrestres", en: "Aliens", kw: "14909", film: true },
  robots: { es: "Robots", en: "Robots", kw: "14544", film: true },
  survival: { es: "Supervivencia", en: "Survival", kw: "10349", film: true }
};
var WIZARD_ADULT_KW = "445|267122|281741|256466|354470|155301|303750";   // pornografía, sexo, desnudos, erótico…
/** Iconos del asistente: los mismos trazos que el resto de la app (corazón de favoritos incluido). */
var WIZ_ICONS = (function () {
  function svg(inner, fill) { return '<svg viewBox="0 0 24 24" width="16" height="16" fill="' + (fill || "none") + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>"; }
  var heart = '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>';
  return {
    play: svg('<path d="M8 5v14l11-7z"/>', "currentColor"),
    info: svg('<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'),
    heart: svg(heart), heartFilled: svg(heart, "currentColor")
  };
})();
var wizardState = { mood: null, time: null, who: null, avoid: [] };
var wizardPool = [], wizardShown = {}, wizardRun = 0, wizardCurrent = [], wizardRelaxed = false, wizardRandom = false;

function wizardOptionLabel(o) { return L(o.es, o.en); }
function wizardFindMood2() { return wizardState.mood2 && wizardState.mood2 !== wizardState.mood ? WIZARD_OPTIONS.moods.find(function (m) { return m.k === wizardState.mood2; }) || null : null; }
function wizardFindMood() { return WIZARD_OPTIONS.moods.find(function (m) { return m.k === wizardState.mood; }) || null; }

/** Construye la consulta de `discover` ("movie" o "tv"). `relax` quita condiciones para garantizar siempre 3 resultados. */
/** 7 dic 2026 · Formato pedido a TatoCine IA: película, serie, documental, anime o animación ("any"/null = todo). */
function wizardKindOk(kind) { var k = wizardState.kind; if (wizardState.kindSub && (k === "animation" || k === "anime")) return kind === wizardState.kindSub; return !k || k === "any" || k === "doc" || k === "anime" || k === "animation" || k === kind; }
function wizardTime() { var t = wizardState.time; return t === "any" ? null : t; }
function wizardQuery(kind, page, relax) {
  relax = relax || {};
  if (!wizardKindOk(kind)) return null;
  var mood = relax.noMood ? null : wizardFindMood(), kids = kidsContext();
  var time = relax.noTime ? null : wizardTime(), fmt = wizardState.kind;
  if (time === "120+" && kind === "tv") return null;          // «Más de 120 min» solo aplica a películas
  var topic = wizardState.topic && WIZARD_TOPICS[wizardState.topic];
  if (topic) mood = null;                                     // el tema manda (con pocas valoraciones: documentales de nicho)
  var q = "&sort_by=popularity.desc&include_adult=false&vote_count.gte=" + (topic && !topic.film ? 8 : topic ? 60 : kind === "movie" ? 200 : 100) + "&page=" + page;
  if (wizardState.lang) q += "&with_original_language=" + wizardState.lang;
  if (wizardState.year && !relax.noTime) q += kind === "movie" ? "&primary_release_year=" + wizardState.year : "&first_air_date_year=" + wizardState.year;
  // 8 dic 2026 · TatoCine IA «más reciente» / «más antigua»: rango de fechas sobre la misma búsqueda
  if (wizardState.since && !wizardState.year) q += (kind === "movie" ? "&primary_release_date.gte=" : "&first_air_date.gte=") + wizardState.since + "-01-01";
  if (wizardState.until && !wizardState.year) q += (kind === "movie" ? "&primary_release_date.lte=" : "&first_air_date.lte=") + wizardState.until + "-12-31";
  if (wizardState.lang && !topic) q = q.replace(/vote_count\.gte=\d+/, "vote_count.gte=" + (kind === "movie" ? 80 : 40));
  // 8 dic 2026 · Descubrimiento (ideas del «Cinema Intelligence Engine»): joyas poco conocidas, clásicos que valen la pena, lo mejor valorado
  if (wizardState.disc === "gems") q = q.replace(/sort_by=[^&]+/, "sort_by=vote_average.desc").replace(/vote_count\.gte=\d+/, "vote_count.gte=" + (kind === "movie" ? 300 : 120)) + "&vote_count.lte=" + (kind === "movie" ? 2500 : 1200) + "&vote_average.gte=7.1&" + (kind === "movie" ? "primary_release_date" : "first_air_date") + ".lte=" + (new Date().getFullYear() - 1) + "-12-31";
  else if (wizardState.disc === "classic" || wizardState.disc === "top") q = q.replace(/sort_by=[^&]+/, "sort_by=vote_average.desc").replace(/vote_count\.gte=\d+/, "vote_count.gte=" + (kind === "movie" ? 1500 : 500)) + "&vote_average.gte=" + (wizardState.disc === "top" ? "7.6" : "7.4");
  if (topic) {
    q += "&with_keywords=" + encodeURIComponent(topic.kw);
    // «algo de naturaleza» sin formato: documentales (y en series, también programas como los de cocina); al relajar, cualquier cosa
    if (!topic.film && (!fmt || fmt === "any") && !relax.noMood) q += "&with_genres=" + (kind === "movie" ? "99" : encodeURIComponent("99|10764"));
  }
  if ((wizardState.avoid || []).indexOf("adult") >= 0) {      // «sin porno»: nada con esas palabras clave y películas hasta PG-13
    q += "&without_keywords=" + encodeURIComponent(WIZARD_ADULT_KW);
    if (kind === "movie" && !kids && wizardState.who !== "family") q += "&certification_country=US&certification.lte=PG-13";
  }
  // Niños: mismas reglas que la pestaña Niños (clasificación US apta, sin terror/suspenso/crimen/bélico)
  if (kids) q += kind === "movie" ? "&certification_country=US&certification=G" : "&certification_country=US&certification=TV-Y|TV-Y7|TV-G";
  // Dos ánimos a la vez («comedia y romance»): las dos cosas juntas (coma = Y en TMDB); al relajar se quita el segundo
  var mood2 = relax.noMood || relax.noMood2 ? null : wizardFindMood2();
  if (fmt === "doc" || fmt === "anime" || fmt === "animation") {
    // documental (99) o animación (16) Y el género pedido (coma = Y); al relajar se quita el género y queda solo el formato
    var base = fmt === "doc" ? "99" : "16";
    q += "&with_genres=" + encodeURIComponent(base + (mood && mood[kind] && mood.k !== "horror" ? "," + mood[kind].split("|")[0] : ""));
    if (fmt === "anime") q += "&with_original_language=ja";
  }
  else if (mood && mood2 && mood[kind] && mood2[kind]) q += "&with_genres=" + encodeURIComponent(mood[kind].split("|")[0] + "," + mood2[kind].split("|")[0]);
  else if (mood && mood[kind]) q += "&with_genres=" + encodeURIComponent(mood[kind]);
  var without = [];
  if (!relax.noAvoid) WIZARD_OPTIONS.avoid.forEach(function (a) { if (wizardState.avoid.includes(a.k) && a[kind] && !(a.k === "animation" && (fmt === "anime" || fmt === "animation"))) without.push(a[kind]); });
  if (kids) without.push(27, 53, 80, 10752, 9648, 10768);
  else if (wizardState.who === "family" && !relax.noAvoid) { without.push(27, 80); if (kind === "movie") q += "&certification_country=US&certification.lte=PG"; }
  if (wizardNoCartoons(relax) && fmt !== "doc") { without.push(16, 10751); if (kind === "tv") without.push(10762); }
  if (without.length) q += "&without_genres=" + encodeURIComponent(without.join(","));
  if (time === "120+") q += "&with_runtime.gte=121";
  else if (time) {
    q += "&with_runtime.lte=" + time;
    if (kind === "movie") q += "&with_runtime.gte=" + Math.max(60, time - 40);
  }
  return q;
}

/** Puntuación: calidad + popularidad + gustos del perfil + compañía; `jitter` da variedad al pedir otras tres. */
function wizardScore(item, weights, maxWeight) {
  var taste = (item.genre_ids || []).reduce(function (s, id) { return s + (weights[id] || 0); }, 0) / (maxWeight * 2);
  var boost = 0, g = item.genre_ids || [];
  if (wizardState.who === "couple" && g.includes(10749)) boost = 0.12;
  if (wizardState.who === "friends" && (g.includes(35) || g.includes(28) || g.includes(12))) boost = 0.1;
  if (wizardState.who === "family" && (g.includes(10751) || g.includes(16))) boost = 0.15;
  if (item._because) boost += 0.2;                                   // parecida a algo que te gustó
  if (wizardState.q) {                                                // título pedido por su nombre: el que coincide va primero
    var nf = function (x) { return String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); };
    var tt = nf(item.title), qq = nf(wizardState.q).replace(/^(el|la|los|las) /, "");
    var qws = qq.split(" ").filter(function (w) { return w.length >= 3; }), hit = qws.filter(function (w) { return (" " + tt + " ").indexOf(" " + w + " ") >= 0; }).length;
    var ov = qws.length ? hit / qws.length : 0;
    item._match = tt === qq || tt.replace(/^(el|la|los|las) /, "") === qq ? 1 : tt.indexOf(qq) >= 0 || qq.indexOf(tt) >= 0 ? 0.9 : ov;
    if (typeof SMART_SEARCH !== "undefined" && SMART_SEARCH.similar && SMART_SEARCH.soundKey) {   // cómo suena («straider tings»)
      try { item._match = Math.max(item._match, SMART_SEARCH.similar(SMART_SEARCH.soundKey(qq), SMART_SEARCH.soundKey(item.title || "")) >= 0.8 ? 0.85 : 0); } catch (e) { }
    }
    boost += 3 * item._match;
  }
  var noTaste = !(maxWeight > 0) || !weights || !Object.keys(weights).length;
  return 0.6 * ((item.rating || 0) / 10) + 0.25 * Math.min(1, Math.log10((item._pop || 0) + 1) / 3) + 0.45 * Math.min(1.2, taste) + boost +
    Math.random() * (noTaste ? 0.4 : 0.08);                         // sin gustos: al azar entre lo bueno; con gustos: poca variación
}

function wizardReason(item, topTaste) {
  var parts = [], mood = wizardFindMood();
  if (item._because) parts.push(L("Porque viste «", "Because you watched “") + item._because + L("»", "”"));
  var tp = wizardState.topic && WIZARD_TOPICS[wizardState.topic];
  if (tp) parts.push(L("Sobre ", "About ") + L(tp.es, tp.en).toLowerCase());
  if (wizardState.q) parts.push(L("Coincide con «", "Matches “") + wizardState.q + L("»", "”"));
  var mood2 = wizardFindMood2();
  if (mood) parts.push(L("Va con su ánimo: ", "Fits your mood: ") + wizardOptionLabel(mood) + (mood2 ? L(" y ", " and ") + wizardOptionLabel(mood2).toLowerCase() : ""));
  var wt = wizardTime();
  if (wt === "120+") parts.push(L("dura más de 120 min", "runs over 120 min"));
  else if (wt) parts.push(item.type === "movie"
    ? L("dura menos de " + wt + " min", "runs under " + wt + " min")
    : L("episodios de menos de " + wt + " min", "episodes under " + wt + " min"));
  if (wizardState.disc === "gems") parts.unshift(L("Joya poco conocida", "Hidden gem"));
  else if (wizardState.disc === "classic") parts.unshift(L("Clásico que vale la pena", "A classic worth watching"));
  else if (wizardState.disc === "top") parts.unshift(L("De lo mejor valorado", "Among the best rated"));
  if (wizardState.since && wizardState.until && wizardState.until - wizardState.since === 9) parts.unshift(L("De los ", "From the ") + (wizardState.since >= 2000 ? wizardState.since : String(wizardState.since).slice(2)) + L("", "s"));
  if (item.rating >= 7.5) parts.push(L("muy bien valorada (", "highly rated (") + Number(item.rating).toFixed(1) + "/10)");
  if ((item.genre_ids || []).some(function (id) { return topTaste.includes(id); })) parts.push(L("coincide con lo que suele ver", "matches what you usually watch"));
  if (wizardState.who === "family") parts.push(L("apta para ver en familia", "suitable for family viewing"));
  return parts.slice(0, 3).join(" · ");
}

function wizardPickThree() {
  var weights = {}, profile = getTasteProfile();
  profile.forEach(function (p) { weights[p.id] = p.score; });
  var maxWeight = (profile[0] && profile[0].score) || 1;
  var topTaste = profile.slice(0, 3).map(function (p) { return p.id; });
  var fresh = function () { return wizardPool.filter(function (m) { return !wizardShown[m.type + ":" + m.id]; }); };
  if (fresh().length < 3) wizardShown = {};                          // se agotaron: se vuelve a empezar para no quedarse con menos de 3
  var scored = fresh().map(function (m) { return { m: m, s: wizardScore(m, weights, maxWeight) }; }).sort(function (a, b) { return b.s - a.s; });
  var picks = [], counts = { movie: 0, tv: 0 }, used = {};
  scored.forEach(function (x) {                                     // primero, mezcla de películas y series
    if (picks.length >= 3 || (counts[x.m.type] >= 2 && scored.length > 5)) return;
    counts[x.m.type]++; used[x.m.type + ":" + x.m.id] = true; picks.push(x.m);
  });
  scored.forEach(function (x) {                                     // si faltan, se completa con los mejores restantes
    if (picks.length >= 3 || used[x.m.type + ":" + x.m.id]) return;
    used[x.m.type + ":" + x.m.id] = true; picks.push(x.m);
  });
  picks.forEach(function (m) { wizardShown[m.type + ":" + m.id] = true; m._reason = wizardReason(m, topTaste); });
  return picks;
}

/** 7 dic 2026 · Semillas de gusto: lo que te gustó (me gusta) y lo que viste completo o repetiste hace poco, sin lo que no te gustó.
 *  De cada una salen las recomendaciones de TMDB («porque viste X»). Sin historial → [] (la IA elige al azar entre lo mejor). */
function wizardSeeds() {
  var cand = {}, now = Date.now(), wm = typeof watchedMap === "object" && watchedMap ? watchedMap : {};
  (localAnalytics.items || []).forEach(function (it) {
    var k = it.type + ":" + it.id, r = wm[k];
    if (!it.id || (r && r.ur < 0)) return;
    var age = Math.max(0, (now - (it.lastPlayedAt || now)) / 86400000);
    var w = (it.done > 0 ? 2 : 0) + Math.min(3, it.plays || 1) * 0.5 + (r && r.ur > 0 ? 3 : 0);
    cand[k] = { id: it.id, type: it.type, title: it.title, w: w * (0.3 + 0.7 * Math.pow(0.5, age / 30)) };
  });
  Object.keys(wm).forEach(function (k) {
    var r = wm[k]; if (!r || cand[k] || !(r.ur > 0 || r.w)) return;
    var bits = k.split(":"), age = Math.max(0, (now - (r.ts || now)) / 86400000);
    if (bits.length === 2 && (bits[0] === "movie" || bits[0] === "tv")) cand[k] = { id: bits[1], type: bits[0], title: r.t || r.title || "", w: (r.ur > 0 ? 4 : 1.5) * (0.3 + 0.7 * Math.pow(0.5, age / 30)) };
  });
  return Object.keys(cand).map(function (k) { return cand[k]; }).sort(function (a, b) { return b.w - a.w; }).slice(0, 4);
}
function wizardHasTaste() { return wizardSeeds().length > 0 || (typeof getTasteProfile === "function" && getTasteProfile().length > 0); }

/** ¿Encaja una recomendación «porque viste X» con lo que pediste? (ánimo, lo que evitas, familia/niños, tiempo) */
/* 8 dic 2026 (prueba real: un adulto pidió «algo de acción para esta noche» y salieron Las Tortugas Ninja, Toy Story y Phineas y Ferb).
 * En perfiles adultos, si NO se pidió animación, anime, algo familiar o para niños, las caricaturas y lo familiar no entran
 * (TMDB los marca también como «acción/aventura»). Al relajar al máximo (sin «lo que evitas») vuelven, para no quedar en cero. */
function wizardNoCartoons(relax) {
  var fmt = wizardState.kind;
  return !kidsContext() && wizardState.who !== "family" && fmt !== "animation" && fmt !== "anime" && !wizardState.kids && !(relax && relax.noAvoid);
}
function wizardRecFits(m, kind, relax) {
  if (wizardState.topic || wizardState.q) return false;              // tema o título concreto: «porque viste X» no viene al caso
  if (wizardState.disc) return false;                                // joyas / clásicos / lo mejor: solo lo que cumple esos filtros
  var yy = Number(String(m.year || m.release_date || m.first_air_date || "").slice(0, 4));
  if ((wizardState.since && !(yy >= wizardState.since)) || (wizardState.until && !(yy && yy <= wizardState.until))) return false;   // «de los 90»
  var g = m.genre_ids || [], mood = relax.noMood ? null : wizardFindMood(), mood2 = relax.noMood || relax.noMood2 ? null : wizardFindMood2();
  var ids = function (o) { return o && o[kind] ? String(o[kind]).split(/[|,]/).map(Number) : []; };
  if (mood && ids(mood).length && !ids(mood).some(function (id) { return g.includes(id); })) return false;
  if (mood2 && ids(mood2).length && !ids(mood2).some(function (id) { return g.includes(id); })) return false;
  if (!relax.noAvoid && WIZARD_OPTIONS.avoid.some(function (a) { return wizardState.avoid.includes(a.k) && a[kind] && String(a[kind]).split(/[|,]/).map(Number).some(function (id) { return g.includes(id); }); })) return false;
  if ((kidsContext() || wizardState.who === "family") && [27, 53, 80, 10752].some(function (id) { return g.includes(id); })) return false;
  if (wizardNoCartoons(relax) && (g.includes(16) || g.includes(10751) || g.includes(10762))) return false;
  if (!wizardKindOk(kind)) return false;
  var fmt = wizardState.kind;
  if (fmt === "doc" && !g.includes(99)) return false;
  if ((fmt === "anime" || fmt === "animation") && !g.includes(16)) return false;
  if (fmt === "anime" && m._lang && m._lang !== "ja") return false;
  var time = relax.noTime ? null : wizardTime();
  if (kind === "movie" && time && time !== "120+") return false;    // sin duración en la recomendación: solo si no hay límite de tiempo
  if (time === "120+" && kind === "tv") return false;
  return (m.rating || 0) >= 6;
}

/** Reúne candidatos; si con tus respuestas salen menos de 3 se relajan (tiempo → ánimo → lo que evitas) hasta tener 3 como mínimo. */
var WIZARD_RELAX = [{}, { noTime: true }, { noMood2: true }, { noTime: true, noMood2: true }, { noTime: true, noMood: true }, { noTime: true, noMood: true, noAvoid: true }];
function wizardCollect(relax, run) {
  relax = relax || {};
  var jobs = [], taste = wizardHasTaste();
  // Sin gustos: páginas al azar (dentro de lo popular y bien valorado) para que cada vez salga algo distinto
  var pages = taste ? [1, 2, 3] : [1, 2, 3, 4, 5].sort(function () { return Math.random() - 0.5; }).slice(0, 3);
  wizardSeeds().slice(0, 3).forEach(function (seed) {
    jobs.push(fetchTMDB("/" + seed.type + "/" + seed.id + "/recommendations", "&page=1").then(function (d) { return { kind: seed.type, data: d, seed: seed }; }).catch(function () { return null; }));
  });
  if (wizardState.q) pages = [];                                     // «una película de Harry Potter»: se busca por nombre
  // 7 dic 2026: el nombre dicho no siempre es el de TMDB («salvando al soldado Ryan» = «Rescatando al soldado Ryan»):
  // se busca también sin la primera palabra y con las dos últimas, y gana el título que más coincide (wizardScore)
  var qv = [];
  if (wizardState.q) {
    var qw = wizardState.q.split(" ");
    qv.push(wizardState.q);
    if (qw.length >= 3) qv.push(qw.slice(1).join(" "));
    if (qw.length >= 3) qv.push(qw.slice(-2).join(" "));
    if (qw.length === 2) qv.push(qw[1].length >= 4 ? qw[1] : qw[0]);
  }
  qv.forEach(function (qq, qi) {
    (qi ? [1] : [1, 2]).forEach(function (page) {
      ["movie", "tv"].forEach(function (kind) {
        if (!wizardKindOk(kind)) return;
        jobs.push(fetchTMDB("/search/" + kind, "&include_adult=false&page=" + page + "&query=" + encodeURIComponent(qq) + (wizardState.year ? (kind === "movie" ? "&year=" : "&first_air_date_year=") + wizardState.year : "")).then(function (d) { return { kind: kind, data: d, search: true }; }).catch(function () { return null; }));
      });
    });
  });
  pages.forEach(function (page) {
    ["movie", "tv"].forEach(function (kind) {
      var q = wizardQuery(kind, page, relax);
      if (q) jobs.push(fetchTMDB("/discover/" + kind, q).then(function (d) { return { kind: kind, data: d }; }).catch(function () { return null; }));
    });
  });
  return Promise.all(jobs).then(function (r) {
    var avoidIds = {}, pool = [], seen = {}, ok = r.some(Boolean);
    (typeof watchedList === "function" ? watchedList() : []).forEach(function (x) { avoidIds[x.type + ":" + x.id] = true; });
    completedTitles().forEach(function (x) { avoidIds[x.type + ":" + x.id] = true; });
    r.forEach(function (res) {
      if (!res) return;
      ((res.data && res.data.results) || []).forEach(function (raw) {
        var m = res.kind === "tv" ? mapTvResult(raw) : mapMovieResult(raw), key = m.type + ":" + m.id;
        m._pop = raw.popularity; m._lang = raw.original_language;
        if (m.isUpcoming || !m.bg || avoidIds[key] || raw.adult) return;
        // «animación» = caricatura (Pixar, Disney, DreamWorks…); el anime japonés tiene su propia opción (reporte 8 dic 2026)
        if (wizardState.kind === "animation" && raw.original_language === "ja") return;
        if ((wizardState.topic || wizardState.q || wizardState.disc) && !/[a-zA-Z\u00c0-\u024f]/.test(m.title || "")) return;
        if (wizardState.disc && wizardState.kind !== "doc" && (raw.genre_ids || []).indexOf(99) >= 0) return;   // joyas/clásicos: sin documentales (salvo que los pida)   // sin título legible (solo chino, etc.)
        if (res.search) {                                             // resultados por nombre: mismo formato, lo que evitas y familia
          var g = raw.genre_ids || [], fmt = wizardState.kind;
          if (fmt === "doc" && g.indexOf(99) < 0) return;
          if ((fmt === "anime" || fmt === "animation") && g.indexOf(16) < 0) return;
          if (fmt === "anime" && raw.original_language !== "ja") return;
          if (!relax.noAvoid && WIZARD_OPTIONS.avoid.some(function (a) { return wizardState.avoid.indexOf(a.k) >= 0 && a[res.kind] && g.indexOf(a[res.kind]) >= 0; })) return;
          if (wizardState.who === "family" && [27, 53, 80, 10752].some(function (id) { return g.indexOf(id) >= 0; })) return;
        }
        if (res.seed) {                                               // «porque viste X»: solo si encaja con lo que pediste
          if (!wizardRecFits(m, res.kind, relax || {})) return;
          var prev = pool.find(function (x) { return x.type + ":" + x.id === key; });
          if (prev) { prev._because = prev._because || res.seed.title; return; }
          m._because = res.seed.title;
        } else if (seen[key]) {
          return;
        }
        if (seen[key]) return;
        // En familia, una serie debe ser Familiar o Infantil: «animada» no basta (salía Rick y Morty). 7 dic 2026.
        if (wizardState.who === "family" && res.kind === "tv" && !(m.genre_ids.includes(10751) || m.genre_ids.includes(10762))) return;
        seen[key] = true;
        pool.push(m);
      });
    });
    // En Niños cada candidato se verifica con su clasificación real antes de mostrarse (falla cerrado).
    return (kidsContext() ? kidsFilterSearch(pool, 48) : Promise.resolve(pool)).then(function (safe) { return { pool: safe, ok: ok }; });
  });
}
function runWizard() {
  var run = ++wizardRun;
  var body = $("tc-wizard-body");
  body.innerHTML = '<p class="wiz-loading" role="status">' + L("Buscando lo mejor para ti…", "Finding the best picks for you…") + "</p>" + skeletonResults(3);
  var level = 0, anyOk = false;
  (function attempt() {
    wizardCollect(WIZARD_RELAX[level], run).then(function (res) {
      if (run !== wizardRun) return;
      anyOk = anyOk || res.ok;
      if (!res.pool.length && wizardState.q && !wizardState.title) { wizardState.q = null; level = 0; attempt(); return; }   // texto libre sin resultados: se recomienda con lo demás
      if (res.pool.length < 3 && level < WIZARD_RELAX.length - 1 && !(wizardState.q && res.pool.length)) { level++; while (!wizardFindMood2() && WIZARD_RELAX[level].noMood2 && !WIZARD_RELAX[level].noMood && level < WIZARD_RELAX.length - 1) level++; attempt(); return; }
      wizardPool = res.pool;
      wizardShown = {};
      wizardRelaxed = level > 0;
      renderWizardResults(anyOk);
    });
  })();
}

/** «Ver en base a tus gustos»: UNA recomendación al azar, parecida a tus gustos y a lo que viste hace poco, de estrenos recientes y sin repetir lo que ya viste. */
function wizardRandomPick() {
  var weights = {}, profile = getTasteProfile();
  profile.forEach(function (p) { weights[p.id] = p.score; });
  var maxWeight = (profile[0] && profile[0].score) || 1;
  var ranked = wizardPool.filter(function (m) { return !wizardShown[m.type + ":" + m.id]; });
  if (!ranked.length) { wizardShown = {}; ranked = wizardPool.slice(); }
  ranked = ranked.map(function (m) { return { m: m, s: wizardScore(m, weights, maxWeight) + Math.random() * 0.9 }; }).sort(function (a, b) { return b.s - a.s; });
  var pick = ranked.length ? ranked[0].m : null;
  if (pick) { wizardShown[pick.type + ":" + pick.id] = true; pick._reason = L("Parecida a lo que te gusta y aún no la has visto.", "Similar to what you like, and you haven't seen it yet."); }
  return pick;
}
function runWizardRandom() {
  var run = ++wizardRun, kids = kidsContext();
  wizardRandom = true;
  $("tc-wizard-body").innerHTML = '<p class="wiz-loading" role="status">' + L("Tirando el dado…", "Rolling the dice…") + "</p>" + skeletonResults(1);
  var since = new Date(Date.now() - 3 * 365 * 86400000).toISOString().slice(0, 10), page = 1 + Math.floor(Math.random() * 2);
  var top = getTasteProfile().slice(0, 4).map(function (p) { return p.id; }), gq = !kids && top.length ? "&with_genres=" + top.join("|") : "";
  var jobs;
  if (kids) {
    var base = "&without_genres=27,53,80,10752&sort_by=popularity.desc&include_adult=false&page=" + page;
    jobs = [fetchTMDB("/discover/movie", "&certification_country=US&certification=G" + base), fetchTMDB("/discover/tv", "&certification_country=US&certification=TV-Y|TV-Y7|TV-G" + base)];
  } else {
    jobs = [fetchTMDB("/discover/movie", gq + "&primary_release_date.gte=" + since + "&sort_by=popularity.desc&vote_count.gte=150&include_adult=false&page=" + page),
      fetchTMDB("/discover/tv", (top.length ? "&with_genres=" + top.join("|") : "") + "&first_air_date.gte=" + since + "&sort_by=popularity.desc&vote_count.gte=80&include_adult=false&page=" + page)];
    var seeds = engagedTitles().slice().sort(function (a, b) { return (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0); }).slice(0, 3);
    seeds.forEach(function (sd) { jobs.push(fetchTMDB("/" + (sd.type === "tv" ? "tv" : "movie") + "/" + sd.id + "/recommendations")); });
  }
  Promise.all(jobs.map(function (j) { return j.catch(function () { return null; }); })).then(function (r) {
    if (run !== wizardRun) return;
    var avoid = {};
    (localAnalytics.items || []).forEach(function (x) { avoid[x.type + ":" + x.id] = true; });
    myList.forEach(function (x) { avoid[x.type + ":" + x.id] = true; });
    (typeof watchedList === "function" ? watchedList() : []).forEach(function (x) { avoid[x.type + ":" + x.id] = true; });
    var pool = [], seen = {};
    r.forEach(function (res, idx) {
      ((res && res.results) || []).forEach(function (raw) {
        var type = idx === 1 && !kids ? "tv" : (kids && idx === 1) ? "tv" : (idx >= 2 ? (raw.media_type || (raw.first_air_date ? "tv" : "movie")) : "movie");
        var m = type === "tv" ? mapTvResult(raw) : mapMovieResult(raw), k = m.type + ":" + m.id;
        if (!m.bg || m.isUpcoming || raw.adult || seen[k] || avoid[k]) return;
        seen[k] = 1; m.genre_ids = raw.genre_ids || []; pool.push(m);
      });
    });
    wizardPool = pool; wizardShown = {}; wizardRelaxed = false;
    var pick = pool.length ? wizardRandomPick() : null;
    wizardCurrent = pick ? [pick] : [];
    renderWizardResults(r.some(Boolean) && !!pick, true);
  });
}

var WIZ_BACK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>', WIZ_NEXT = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15"/></svg>';
function renderWizardResults(requestOk, reuse) {
  // `reuse`: volver a pintar las mismas tres (p. ej. tras guardar un favorito) sin elegir otras.
  var picks = reuse ? wizardCurrent : wizardRandom ? [wizardRandomPick()].filter(Boolean) : (requestOk === false ? [] : wizardPickThree());
  wizardCurrent = picks;
  var body = $("tc-wizard-body");
  if (!picks.length) {
    body.innerHTML = '<p class="wiz-empty">' + (requestOk === false
      ? L("No se pudo conectar con el catálogo. Revisa tu conexión e inténtalo de nuevo.", "Could not reach the catalog. Check your connection and try again.")
      : L("No encontramos nada con esas condiciones. Prueba con menos filtros.", "We found nothing with those conditions. Try fewer filters.")) +
      '</p><div class="wiz-actions"><button type="button" class="tc-profile-create-btn" data-wiz="back">' + L("Cambiar respuestas", "Change answers") + "</button></div>";
    return;
  }
  body.innerHTML = (wizardRelaxed ? '<p class="wiz-note">' + L("Con tus respuestas había pocas opciones: ampliamos un poco la búsqueda para mostrarte 3.", "There were few matches for your answers, so we widened the search to show you 3.") + "</p>" : "") + '<div class="wiz-results' + (picks.length === 1 ? " wiz-single" : "") + '">' + picks.map(function (m, i) {
    var saved = isSaved(m);
    return '<article class="wiz-result" data-i="' + i + '"><img loading="lazy" decoding="async" alt="" src="' + escapeHTML((picks.length === 1 ? IMG_BG : IMG_CARD) + m.bg) + '" data-fb="card">' +
      '<div class="wiz-info"><h4 class="wiz-title" data-i18n="skip">' + escapeHTML(m.title) + '</h4>' +
      '<div class="wiz-meta">' + (m.type === "tv" ? L("Serie", "Series") : L("Película", "Movie")) + (m.year ? " · " + m.year : "") + (m.rating ? " · " + icons.star + Number(m.rating).toFixed(1) : "") + "</div>" +
      '<p class="wiz-reason">' + escapeHTML(m._reason) + '</p>' +
      '<div class="wiz-btns"><button type="button" class="wiz-btn primary" data-wiz="play" data-i="' + i + '">' + WIZ_ICONS.play + L("Ver", "Watch") + '</button>' +
      '<button type="button" class="wiz-btn" data-wiz="info" data-i="' + i + '">' + WIZ_ICONS.info + 'Info</button>' +
      '<button type="button" class="wiz-btn icon-only' + (saved ? " active" : "") + '" data-wiz="fav" data-i="' + i + '" aria-pressed="' + saved + '" aria-label="' + (saved ? L("Quitar de favoritos", "Remove from favorites") : L("Agregar a favoritos", "Add to favorites")) + '" title="' + (saved ? L("Quitar de favoritos", "Remove from favorites") : L("Agregar a favoritos", "Add to favorites")) + '">' + (saved ? WIZ_ICONS.heartFilled : WIZ_ICONS.heart) + "</button></div></div></article>";
  }).join("") + '</div><div class="wiz-actions"><button type="button" class="tc-profile-cancel-btn wiz-btn-ico" data-wiz="back">' + WIZ_BACK + "<span>" + (wizardRandom ? L("Volver", "Back") : L("Cambiar respuestas", "Change answers")) + '</span></button>' +
    '<button type="button" class="tc-profile-create-btn wiz-btn-ico" data-wiz="more">' + WIZ_NEXT + "<span>" + (wizardRandom ? L("Ver otra", "Show another") : L("Ver otra", "Show another")) + "</span></button></div>";
  body.__picks = picks;
}

var DICE_ICO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" ry="3"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor"/></svg>';
function renderWizardForm() {
  var kids = kidsContext();
  var moods = kids ? WIZARD_OPTIONS.moods.filter(function (m) { return WIZARD_OPTIONS.kidMoods.includes(m.k); }) : WIZARD_OPTIONS.moods;
  function chips(group, items, labelFn, valueFn, multi) {
    return '<div class="wiz-chips' + (items.length === 4 ? " wiz-4" : "") + '" role="group">' + items.map(function (o) {
      var value = valueFn(o), on = multi ? wizardState.avoid.includes(value) : wizardState[group] === value;
      return '<button type="button" class="wiz-chip' + (on ? " active" : "") + '" data-wiz="chip" data-group="' + group + '" data-value="' + value + '" aria-pressed="' + on + '">' + labelFn(o) + "</button>";
    }).join("") + "</div>";
  }
  $("tc-wizard-body").innerHTML =
    '<p class="wiz-q">' + L("¿Qué ambiente tienes?", "What mood are you in?") + "</p>" + chips("mood", moods, wizardOptionLabel, function (o) { return o.k; }) +
    '<p class="wiz-q">' + L("¿Cuánto tiempo tienes?", "How much time do you have?") + "</p>" + chips("time", WIZARD_OPTIONS.times, function (t) { return t === "120+" ? L("Más de 120 min", "Over 120 min") : t + " min"; }, function (t) { return t; }) +
    '<p class="wiz-q">' + L("¿Con quién vas a ver?", "Who are you watching with?") + "</p>" + chips("who", WIZARD_OPTIONS.who, wizardOptionLabel, function (o) { return o.k; }) +
    (kids ? "" : '<p class="wiz-q">' + L("¿Qué prefieres evitar?", "What would you rather avoid?") + "</p>" + chips("avoid", WIZARD_OPTIONS.avoid, wizardOptionLabel, function (o) { return o.k; }, true)) +
    '<div class="wiz-actions"><button type="button" class="tc-profile-create-btn" data-wiz="go"' + (wizardState.mood ? "" : " disabled") + ">" + L("Mostrar recomendaciones", "Show recommendations") + '</button><button type="button" class="tc-profile-cancel-btn wiz-pair" data-act="wizard-random">' + DICE_ICO + '<span>' + L("Ver en base a tus gustos", "Based on your taste") + '</span></button><button type="button" class="tc-profile-cancel-btn wiz-pair" data-act="wizard-couple"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg><span>' + L("Decidir en pareja", "Decide as a couple") + "</span></button></div>";
}

function openWizard() {
  wizardRandom = false;
  wizardState = { mood: null, time: null, who: null, avoid: [] };
  renderWizardForm();
  openOverlay("tc-wizard-overlay");
}
function closeWizard() { wizardRun++; closeOverlay("tc-wizard-overlay"); }

(function bindWizard() {
  var overlay = $("tc-wizard-overlay");
  if (!overlay) return;
  overlay.addEventListener("click", function (e) {
    if (e.target === overlay) { closeWizard(); return; }
    var el = e.target.closest("[data-wiz]");
    if (!el) return;
    var act = el.getAttribute("data-wiz"), picks = $("tc-wizard-body").__picks || [];
    var m = picks[Number(el.getAttribute("data-i"))];
    if (act === "close") closeWizard();
    else if (act === "chip") {
      var g = el.getAttribute("data-group"), v = el.getAttribute("data-value");
      if (g === "avoid") { var i = wizardState.avoid.indexOf(v); if (i > -1) wizardState.avoid.splice(i, 1); else wizardState.avoid.push(v); }
      else { var val = g === "time" && v !== "120+" ? Number(v) : v; wizardState[g] = val === wizardState[g] ? null : val; }
      renderWizardForm();
      var again = overlay.querySelector('[data-group="' + g + '"][data-value="' + v + '"]'); if (again) again.focus();
    }
    else if (act === "go") runWizard();
    else if (act === "back") { wizardRandom = false; renderWizardForm(); }
    else if (act === "more") { if (!wizardPool.some(function (x) { return !wizardShown[x.type + ":" + x.id]; })) wizardShown = {}; renderWizardResults(true); }
    else if (act === "play" && m) { closeWizard(); openPlayer(m.id, m.type, m.title, null, null, m.bg); }
    else if (act === "info" && m) { closeWizard(); openDetails(m.id, m.type); }
    else if (act === "fav" && m) {
      toggleFavoriteMedia({ id: m.id, type: m.type, title: m.title, bg: m.bg, rating: m.rating, year: m.year }, function () { renderWizardResults(true, true); });
    }
  });
  if (typeof i18nAdd === "function") i18nAdd({ "¿Qué ver?": "What to watch?", "Habla con la IA": "Talk to the AI", "Ver en base a tus gustos": "Based on your taste", "Vistas": "Watched" });
})();

registerAction("wizard-random", runWizardRandom);
