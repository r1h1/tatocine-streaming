/**
 * TatoCine · js/features/ia-analyze.js
 * «Analizar con IA» (pedido del dueño, 9 dic 2026): dentro de la ficha de una película o serie, TatoCine IA hace un análisis
 * completo del título, sin spoilers:
 *   · Veredicto (calificación, votos, popularidad) y resumen en una frase.
 *   · De qué va: tono (géneros) y temas (palabras clave de TMDB traducidas).
 *   · Para quién es: clasificación por edad y planes ideales (en familia, en pareja, con amigos…).
 *   · Cuánto tiempo pide: duración y a qué hora termina si empieza ahora; en series, horas totales, estado y próximo episodio.
 *   · Qué dice el público: lee las reseñas públicas (TMDB) y resume qué elogian y qué critican (actuaciones, historia, ritmo…).
 *   · Quién está detrás: dirección/creación, reparto principal, estudio, idioma y taquilla (presupuesto vs. recaudación).
 *   · Datos útiles: saga, escena poscréditos, basada en un libro o en hechos reales, secuela o remake.
 *   · Para usted (justo debajo del veredicto): afinidad con sus gustos, si ya la guardó, vio o dejó a medias, y una
 *     recomendación final que cruza su gusto con la nota combinada.
 *   · 11 dic 2026: notas de IMDb, Rotten Tomatoes y Metacritic (vía Wikidata, gratis y sin clave) para que el veredicto
 *     tenga criterio propio: la nota del círculo combina público y crítica, y dice si coinciden o no.
 *   · (Se quitó «Si le gusta, pruebe»: se desbordaba en el celular y repetía «Para ti» de la ficha.)
 * Como el resto de TatoCine IA, NO es un modelo de lenguaje: son reglas sobre datos reales de TMDB, todo en el dispositivo.
 * También se pide hablando con la IA: «analiza Interstellar», «¿vale la pena Dark?» (tatocine-ia.js → window.tcAnalyzeNext).
 */
var IAA_CACHE = {};
var IAA_GENRE = {
  28: ["acción", "action"], 12: ["aventura", "adventure"], 16: ["animación", "animation"], 35: ["comedia", "comedy"], 80: ["crimen", "crime"],
  99: ["documental", "documentary"], 18: ["drama", "drama"], 10751: ["familia", "family"], 14: ["fantasía", "fantasy"], 36: ["historia", "history"],
  27: ["terror", "horror"], 10402: ["música", "music"], 9648: ["misterio", "mystery"], 10749: ["romance", "romance"], 878: ["ciencia ficción", "science fiction"],
  10770: ["película para TV", "TV movie"], 53: ["suspenso", "thriller"], 10752: ["guerra", "war"], 37: ["western", "western"],
  10759: ["acción y aventura", "action & adventure"], 10762: ["infantil", "kids"], 10763: ["noticias", "news"], 10764: ["reality", "reality"],
  10765: ["ciencia ficción y fantasía", "sci-fi & fantasy"], 10766: ["telenovela", "soap"], 10767: ["entrevistas", "talk"], 10768: ["guerra y política", "war & politics"]
};
var IAA_TONE = {
  28: ["adrenalina y escenas de acción", "adrenaline and action scenes"], 12: ["sentido de aventura", "a sense of adventure"], 35: ["humor para reír", "humor to make you laugh"],
  80: ["el mundo del crimen", "the world of crime"], 18: ["emociones fuertes", "strong emotions"], 14: ["mundos fantásticos", "fantasy worlds"],
  27: ["miedo y tensión", "fear and tension"], 9648: ["misterio e intriga", "mystery and intrigue"], 10749: ["una historia de amor", "a love story"],
  878: ["ideas de ciencia ficción", "science-fiction ideas"], 53: ["suspenso constante", "constant suspense"], 10752: ["la crudeza de la guerra", "the harshness of war"],
  36: ["hechos históricos", "historical events"], 10402: ["mucha música", "lots of music"], 99: ["hechos reales", "real events"], 10751: ["valores familiares", "family values"],
  16: ["animación", "animation"], 10759: ["acción y aventura", "action and adventure"], 10765: ["ciencia ficción y fantasía", "sci-fi and fantasy"], 10768: ["guerra y política", "war and politics"]
};
var IAA_PLAN = [
  [[10751, 10762], ["ver en familia, con niños", "watching as a family, with kids"]],
  [[10749], ["una noche en pareja", "a date night"]],
  [[27], ["una noche de sustos con amigos", "a scary night with friends"]],
  [[35], ["relajarse y reír", "relaxing and laughing"]],
  [[28, 10759], ["una noche de palomitas y adrenalina", "a popcorn-and-adrenaline night"]],
  [[53, 9648], ["quedarse al borde del asiento", "staying on the edge of your seat"]],
  [[878, 10765], ["quien disfruta las ideas grandes y los mundos futuristas", "people who enjoy big ideas and futuristic worlds"]],
  [[99], ["aprender algo nuevo", "learning something new"]],
  [[36, 10752, 10768], ["quien disfruta las historias reales y épicas", "people who enjoy real, epic stories"]],
  [[80], ["fans de los casos policiales", "fans of crime stories"]],
  [[18], ["un momento para emocionarse", "a moment to feel something"]],
  [[16], ["fans de la animación", "animation fans"]]
];
var IAA_KW = {
  "based on novel or book": "basada en un libro", "based on true story": "basada en hechos reales", "based on comic": "basada en un cómic", "based on video game": "basada en un videojuego",
  "biography": "biografía", "dystopia": "distopía", "space": "el espacio", "time travel": "viajes en el tiempo", "friendship": "amistad", "revenge": "venganza", "superhero": "superhéroes",
  "love": "amor", "family": "familia", "murder": "asesinato", "serial killer": "asesino en serie", "heist": "atracos", "survival": "supervivencia", "post-apocalyptic future": "mundo postapocalíptico",
  "artificial intelligence (a.i.)": "inteligencia artificial", "robot": "robots", "alien": "extraterrestres", "zombie": "zombis", "vampire": "vampiros", "magic": "magia", "dragon": "dragones",
  "high school": "secundaria", "coming of age": "crecer y madurar", "christmas": "Navidad", "sports": "deporte", "boxing": "boxeo", "football (soccer)": "fútbol", "musical": "musical",
  "world war ii": "Segunda Guerra Mundial", "world war i": "Primera Guerra Mundial", "police": "policía", "detective": "detectives", "mafia": "mafia", "drug cartel": "narcotráfico", "drugs": "drogas",
  "prison": "cárcel", "kidnapping": "secuestro", "spy": "espías", "dinosaur": "dinosaurios", "dog": "perros", "cat": "gatos", "ocean": "el océano", "monster": "monstruos", "ghost": "fantasmas",
  "haunted house": "casa embrujada", "supernatural": "lo sobrenatural", "demon": "demonios", "witch": "brujas", "road trip": "viaje por carretera", "teenager": "adolescentes",
  "father son relationship": "padre e hijo", "father daughter relationship": "padre e hija", "mother daughter relationship": "madre e hija", "mother son relationship": "madre e hijo", "wedding": "bodas",
  "small town": "pueblo pequeño", "hacker": "hackers", "virtual reality": "realidad virtual", "cyberpunk": "cyberpunk", "martial arts": "artes marciales", "samurai": "samuráis",
  "sequel": "secuela", "remake": "remake", "marvel cinematic universe (mcu)": "Universo Marvel", "female protagonist": "protagonista femenina", "psychological thriller": "thriller psicológico",
  "conspiracy": "conspiraciones", "politics": "política", "journalism": "periodismo", "lawyer": "abogados", "hospital": "hospitales", "cooking": "cocina", "nature": "naturaleza",
  "space travel": "viajes espaciales", "black hole": "agujeros negros", "astronaut": "astronautas", "mars": "Marte", "parallel world": "mundos paralelos", "dream": "sueños", "amnesia": "amnesia",
  "twist ending": "final sorpresa", "nonlinear timeline": "historia no lineal", "dark comedy": "comedia negra", "satire": "sátira", "parody": "parodia", "romantic comedy": "comedia romántica",
  "pirate": "piratas", "fairy tale": "cuentos de hadas", "princess": "princesas", "toy": "juguetes", "car race": "carreras", "anthology": "antología", "miniseries": "miniserie",
  "sitcom": "sitcom", "workplace comedy": "comedia de oficina", "aftercreditsstinger": "", "duringcreditsstinger": "", "war": "guerra", "slasher": "slasher", "found footage": "metraje encontrado",
  "wizard": "magos", "school": "escuela", "college": "universidad", "music": "música", "dancing": "baile", "art": "arte", "addiction": "adicciones", "grief": "duelo", "loneliness": "soledad",
  "self-discovery": "descubrirse a uno mismo", "redemption": "redención", "betrayal": "traición", "corruption": "corrupción", "terrorism": "terrorismo", "assassin": "asesinos a sueldo",
  "hitman": "asesinos a sueldo", "bank robbery": "robo de bancos", "car chase": "persecuciones", "explosion": "explosiones", "shark": "tiburones", "jungle": "selva", "desert": "desierto",
  "mexico": "México", "new york city": "Nueva York", "paris, france": "París", "london, england": "Londres", "japan": "Japón", "tokyo, japan": "Tokio", "korea": "Corea"
};
var IAA_LANG = { en: ["inglés", "English"], es: ["español", "Spanish"], ja: ["japonés", "Japanese"], ko: ["coreano", "Korean"], fr: ["francés", "French"], it: ["italiano", "Italian"],
  de: ["alemán", "German"], pt: ["portugués", "Portuguese"], hi: ["hindi", "Hindi"], zh: ["chino", "Chinese"], cn: ["chino", "Chinese"], ru: ["ruso", "Russian"], tr: ["turco", "Turkish"],
  sv: ["sueco", "Swedish"], da: ["danés", "Danish"], no: ["noruego", "Norwegian"], th: ["tailandés", "Thai"], pl: ["polaco", "Polish"], nl: ["neerlandés", "Dutch"] };
// Reseñas (casi todas en inglés): palabras de elogio/crítica y aspectos de los que hablan
var IAA_POS = /\b(great|amazing|brilliant|excellent|masterpiece|masterful|beautiful|beautifully|stunning|incredible|fantastic|perfect|perfectly|best|love|loved|wonderful|superb|outstanding|powerful|gripping|hilarious|funny|fun|enjoyable|impressive|solid|good|awesome|moving|engaging|clever|fresh|strong|memorable|compelling|breathtaking|epic|charming|delightful|riveting|thrilling)\b/g;
var IAA_NEG = /\b(bad|boring|worst|disappointing|disappointed|disappointment|waste|mess|messy|awful|terrible|weak|dull|predictable|poor|poorly|slow|confusing|forgettable|cheap|annoying|bland|overlong|stupid|lazy|clich[eé]d?|flat|tedious|unnecessary|drags|dragged|bloated|nonsense|shallow|generic|uneven|rushed)\b/g;
var IAA_NOT = /\b(not|never|no|isn't|wasn't|aren't|don't|doesn't|didn't|hardly|nothing)\s+(?:\w+\s+)?$/;
var IAA_ASPECTS = [
  ["acting", /\b(acting|performance|performances|cast|actor|actors|actress|portrayal|portrays)\b/, ["las actuaciones", "the acting"]],
  ["story", /\b(story|plot|script|writing|screenplay|narrative|storytelling|written)\b/, ["la historia", "the story"]],
  ["visual", /\b(visual|visuals|visually|cinematography|effects|cgi|photography|imagery|animation|animated|shots?)\b/, ["lo visual", "the visuals"]],
  ["music", /\b(score|music|soundtrack|songs?)\b/, ["la música", "the music"]],
  ["pace", /\b(pacing|pace|paced|runtime|length|long|slow|drags)\b/, ["el ritmo", "the pacing"]],
  ["ending", /\b(ending|finale|twist|climax|conclusion|third act)\b/, ["el final", "the ending"]],
  ["chars", /\b(characters?|villain|hero|protagonist)\b/, ["los personajes", "the characters"]],
  ["humor", /\b(humor|humour|funny|jokes?|laughs?|comedy)\b/, ["el humor", "the humor"]],
  ["action", /\b(action|fights?|battles?|choreography|set pieces?)\b/, ["la acción", "the action"]],
  ["direction", /\b(direction|directing|director|directed)\b/, ["la dirección", "the direction"]]
];

function iaaL(p) { return L(p[0], p[1]); }
function iaaList(arr) {
  arr = arr.filter(Boolean);
  if (arr.length < 2) return arr.join("");
  return arr.slice(0, -1).join(", ") + L(" y ", " and ") + arr[arr.length - 1];
}
function iaaNum(n) { n = Math.round(Number(n) || 0); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, UI_EN ? "," : " "); }
function iaaMoney(n) { n = Number(n) || 0; return n >= 1e9 ? "US$ " + (n / 1e9).toFixed(1).replace(".0", "") + L(" mil M", " B") : "US$ " + Math.round(n / 1e6) + " M"; }
function iaaHours(min) {
  min = Math.round(min);
  var h = Math.floor(min / 60), m = min % 60;
  return h ? h + " h" + (m ? " " + m + " min" : "") : m + " min";
}

/** Clasificación por edad (México o EE. UU.) a texto claro. */
function iaaAge(data, type) {
  var list = [], pick = null, order = UI_EN ? ["US", "MX", "ES", "GB"] : ["MX", "US", "ES", "GB"];
  if (type === "movie" && data.release_dates && data.release_dates.results) {
    data.release_dates.results.forEach(function (r) { var c = (r.release_dates || []).map(function (d) { return d.certification; }).filter(Boolean)[0]; if (c) list.push({ c: r.iso_3166_1, v: c }); });
  } else if (data.content_ratings && data.content_ratings.results) {
    data.content_ratings.results.forEach(function (r) { if (r.rating) list.push({ c: r.iso_3166_1, v: r.rating }); });
  }
  order.forEach(function (c) { if (!pick) pick = list.filter(function (x) { return x.c === c; })[0] || null; });
  if (!pick) return data.adult ? { age: 18, text: L("Solo para adultos", "Adults only") } : null;
  var v = String(pick.v).toUpperCase().replace(/\s+/g, ""), age = null;
  var MAP = { "G": 0, "PG": 7, "PG-13": 13, "R": 17, "NC-17": 18, "AA": 0, "A": 0, "B": 12, "B15": 15, "B-15": 15, "C": 18, "D": 18,
    "TV-Y": 0, "TV-Y7": 7, "TV-G": 0, "TV-PG": 10, "TV-14": 14, "TV-MA": 17, "U": 0, "12A": 12, "15": 15, "18": 18, "7": 7, "12": 12, "13": 13, "16": 16, "TP": 0 };
  if (MAP.hasOwnProperty(v)) age = MAP[v];
  if (age === null) return { age: null, text: L("Clasificación ", "Rated ") + pick.v };
  var txt = age === 0 ? L("Apta para todo público", "Suitable for all ages") : age >= 18 ? L("Solo para adultos (18+)", "Adults only (18+)") : L("Recomendada para mayores de " + age + " años", "Recommended for ages " + age + "+");
  return { age: age, text: txt + " (" + pick.v + ", " + pick.c + ")" };
}

/** Lee las reseñas y resume qué elogian y qué critican. */
function iaaReviews(results) {
  var out = { n: 0, pos: 0, neg: 0, rated: 0, sum: 0, praise: [], crit: [] };
  var asp = {};
  (results || []).slice(0, 25).forEach(function (r) {
    var text = String(r.content || "").toLowerCase().replace(/<[^>]+>/g, " ").replace(/[*_#>]/g, " ");
    if (text.length < 40) return;
    out.n++;
    var rt = r.author_details && Number(r.author_details.rating);
    if (rt) { out.rated++; out.sum += rt; }
    var pTotal = 0, nTotal = 0;
    text.split(/[.!?\n]+/).forEach(function (sen) {
      var p = 0, n = 0, m;
      IAA_POS.lastIndex = 0; while ((m = IAA_POS.exec(sen))) { if (IAA_NOT.test(sen.slice(0, m.index))) n++; else p++; }
      IAA_NEG.lastIndex = 0; while ((m = IAA_NEG.exec(sen))) { if (IAA_NOT.test(sen.slice(0, m.index))) p++; else n++; }
      pTotal += p; nTotal += n;
      if (!p && !n) return;
      IAA_ASPECTS.forEach(function (a) {
        if (!a[1].test(sen)) return;
        var s = asp[a[0]] || (asp[a[0]] = { p: 0, n: 0, label: a[2] });
        if (a[0] === "pace" && /\b(slow|long|drags|overlong)\b/.test(sen) && !p) { s.n++; return; }
        if (p > n) s.p++; else if (n > p) s.n++;
      });
    });
    var good = rt ? rt >= 6 : pTotal >= nTotal;
    if (good) out.pos++; else out.neg++;
  });
  Object.keys(asp).forEach(function (k) {
    var s = asp[k];
    if (s.p >= 2 && s.p >= s.n * 1.5) out.praise.push(s);
    else if (s.n >= 2 && s.n > s.p) out.crit.push(s);
  });
  out.praise.sort(function (a, b) { return b.p - a.p; }); out.crit.sort(function (a, b) { return b.n - a.n; });
  return out;
}

function iaaVerdict(v, n) {
  if (!n || n < 30) return { key: "new", label: L("Aún con pocas valoraciones", "Still few ratings"), text: L("Todavía hay pocos votos para juzgarla con seguridad.", "There are still too few votes to judge it with confidence.") };
  if (v >= 8 && n >= 800) return { key: "top", label: L("Imprescindible", "A must-see"), text: L("Está entre lo mejor valorado por el público.", "It's among the highest rated by audiences.") };
  if (v >= 7.3) return { key: "great", label: L("Muy recomendable", "Highly recommended"), text: L("El público la valora muy bien.", "Audiences rate it very well.") };
  if (v >= 6.5) return { key: "good", label: L("Buena opción", "A good choice"), text: L("Gusta a la mayoría, sin ser una obra maestra.", "Most people like it, though it's not a masterpiece.") };
  if (v >= 5.5) return { key: "mixed", label: L("Opiniones divididas", "Mixed opinions"), text: L("A unos les encanta y a otros no tanto: depende de su gusto.", "Some love it, others not so much: it depends on your taste.") };
  return { key: "low", label: L("Floja según el público", "Weak according to audiences"), text: L("El público no la valora bien; véala si el tema le atrae mucho.", "Audiences don't rate it well; watch it if the topic really appeals to you.") };
}

function iaaSection(icon, title, body) {
  return '<section class="iaa-card"><h4><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icon + "</svg>" + escapeHTML(title) + "</h4>" + body + "</section>";
}
var IAA_IC = {
  tone: '<path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 7v5l3 3"/>',
  who: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3 3 0 0 1 0 6M21 20c0-2.6-1.6-4.8-4-5.6"/>',
  time: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  crowd: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.1A8 8 0 1 1 21 12z"/>',
  team: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M3 11h18M8 7l2-4M14 7l2-4"/>',
  facts: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  you: '<path d="M12 21s-7-4.6-9.3-9A5.3 5.3 0 0 1 12 6.6 5.3 5.3 0 0 1 21.3 12C19 16.4 12 21 12 21z"/>',
  more: '<rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/>'
};
function iaaP(t) { return "<p>" + t + "</p>"; }
function iaaChips(arr) { return arr.length ? '<div class="iaa-chips">' + arr.map(function (t) { return "<span>" + escapeHTML(t) + "</span>"; }).join("") + "</div>" : ""; }

/** Notas de la crítica y el público de fuera (IMDb, Rotten Tomatoes, Metacritic) desde Wikidata, con el código de IMDb de TMDB.
 *  Wikidata es gratis, sin clave y permite consultas desde el navegador. Si no responde en 5 s, el análisis sigue sin ellas. */
function iaaCritics(path) {
  var empty = {};
  var job = fetchTMDB(path + "/external_ids", "").then(function (x) {
    var imdb = x && x.imdb_id; if (!imdb || !/^tt\d+$/.test(imdb)) return empty;
    var q = 'SELECT ?score ?by ?method ?date WHERE { ?item wdt:P345 "' + imdb + '" . ?item p:P444 ?st . ?st ps:P444 ?score . OPTIONAL { ?st pq:P447 ?by } OPTIONAL { ?st pq:P459 ?method } OPTIONAL { ?st pq:P585 ?date } }';
    return fetch("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q), { headers: { Accept: "application/sparql-results+json" } })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        var out = { imdbId: imdb }, best = {};
        ((d && d.results && d.results.bindings) || []).forEach(function (b) {
          var by = (b.by && b.by.value || "").split("/").pop(), m = (b.method && b.method.value || "").split("/").pop(), sc = b.score && b.score.value || "", dt = b.date && b.date.value || "";
          var k = by === "Q37312" ? "imdb" : by === "Q105584" && m === "Q108403393" ? "rt" : by === "Q105584" && /%/.test(sc) && !m ? "rt" : by === "Q150248" ? "mc" : "";
          if (!k) return;
          var n = parseFloat(sc); if (!isFinite(n)) return;
          if (!best[k] || dt > best[k].dt) best[k] = { v: n, dt: dt };
        });
        if (best.imdb && best.imdb.v > 0 && best.imdb.v <= 10) out.imdb = best.imdb.v;
        if (best.rt && best.rt.v >= 0 && best.rt.v <= 100) out.rt = best.rt.v;
        if (best.mc && best.mc.v >= 0 && best.mc.v <= 100) out.mc = best.mc.v;
        return out;
      });
  }).catch(function () { return empty; });
  return Promise.race([job, new Promise(function (r) { setTimeout(function () { r(empty); }, 5000); })]);
}

/** Arma el HTML del análisis a partir de la ficha (base), los extras y las reseñas. */
function iaaBuild(base, extra, reviews, type, id, critics) {
  critics = critics || {};
  var title = base.title || base.name || "";
  var year = (base.release_date || base.first_air_date || "").slice(0, 4);
  var gids = (base.genres || []).map(function (g) { return g.id; });
  var gnames = gids.map(function (g) { return IAA_GENRE[g] ? iaaL(IAA_GENRE[g]) : ""; }).filter(Boolean);
  var v = Number(base.vote_average) || 0, n = Number(base.vote_count) || 0;
  var tmdbV = v;
  // nota de TatoCine: público (TMDB + IMDb) y crítica (Rotten Tomatoes + Metacritic) por partes iguales cuando existen
  var aud = [], crit = [];
  if (tmdbV && n >= 30) aud.push(tmdbV);
  if (critics.imdb) aud.push(critics.imdb);
  if (critics.rt != null) crit.push(critics.rt / 10);
  if (critics.mc != null) crit.push(critics.mc / 10);
  var avg = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
  var audV = aud.length ? avg(aud) : 0, critV = crit.length ? avg(crit) : 0;
  if (aud.length && crit.length) v = audV * 0.55 + critV * 0.45; else if (aud.length) v = audV; else if (crit.length) v = critV;
  if (critics.imdb || crit.length) n = Math.max(n, 30);   // con notas de fuera ya no es «pocas valoraciones»
  var verdict = iaaVerdict(v, n);
  var agree = "";
  if (aud.length && crit.length) {
    if (critV >= 8.2 && audV >= 7.5) agree = L("La crítica y el público coinciden: es de lo mejor.", "Critics and audiences agree: it's among the best.");
    else if (critV - audV >= 1.5) agree = L("La crítica la valora más que el público.", "Critics rate it higher than audiences.");
    else if (audV - critV >= 1.5) agree = L("Al público le gusta más que a la crítica.", "Audiences like it more than critics.");
    else if (critV < 5 && audV < 6) agree = L("Ni la crítica ni el público la recomiendan.", "Neither critics nor audiences recommend it.");
    else agree = L("La crítica y el público opinan parecido.", "Critics and audiences broadly agree.");
  }
  var srcs = [];
  if (critics.imdb) srcs.push('<span class="iaa-src imdb"><b>IMDb</b> ' + critics.imdb.toFixed(1) + "/10</span>");
  if (critics.rt != null) srcs.push('<span class="iaa-src rt"><b>Rotten Tomatoes</b> ' + Math.round(critics.rt) + " %</span>");
  if (critics.mc != null) srcs.push('<span class="iaa-src mc"><b>Metacritic</b> ' + Math.round(critics.mc) + "/100</span>");
  if (tmdbV) srcs.push('<span class="iaa-src tmdb"><b>TMDB</b> ' + tmdbV.toFixed(1) + "/10</span>");
  var crew = (base.credits && base.credits.crew) || [];
  var directors = type === "movie" ? crew.filter(function (c) { return c.job === "Director"; }).map(function (c) { return c.name; }).slice(0, 2) : (base.created_by || []).map(function (c) { return c.name; }).slice(0, 2);
  var castTop = ((base.credits && base.credits.cast) || []).slice(0, 3).map(function (c) { return c.name; });
  var kws = ((extra.keywords && (extra.keywords.keywords || extra.keywords.results)) || []).map(function (k) { return String(k.name || "").toLowerCase(); });
  var h = "";

  // 1) Veredicto
  var kind = type === "tv" ? L("Serie", "Series") : L("Película", "Movie");
  var line = kind + (gnames.length ? L(" de ", " — ") + iaaList(gnames.slice(0, 3)) : "") + (year ? L(" de ", ", ") + year : "") +
    (directors.length ? (type === "tv" ? L(", creada por ", ", created by ") : L(", dirigida por ", ", directed by ")) + iaaList(directors) : "") + ".";
  var pct = Math.max(0, Math.min(100, Math.round(v * 10)));
  h += '<section class="iaa-verdict iaa-' + verdict.key + '"><div class="iaa-score" style="--p:' + pct + '"><b>' + (v ? v.toFixed(1) : "–") + "</b><small>/10</small></div>" +
    '<div class="iaa-vtext"><strong>' + escapeHTML(verdict.label) + "</strong><p>" + escapeHTML(line) + " " + escapeHTML(verdict.text) +
    (agree ? " " + escapeHTML(agree) : "") + "</p>" + (srcs.length > 1 || critics.imdb || critics.rt != null ? '<div class="iaa-srcs">' + srcs.join("") + "</div>" : "") + "</div></section>";

  var cards = "";
  // 2) Para usted (pedido del dueño: arriba de «De qué va»), con una recomendación final que cruza su gusto con la nota
  var you = [], mine = { id: id, type: type };
  try {
    var ur = typeof userRating === "function" ? userRating(mine) : 0;
    if (ur < 0) you.push(L("Usted marcó que no le gustó.", "You marked that you didn't like it."));
    else if (ur > 0) you.push(L("Usted marcó que le gustó.", "You marked that you liked it."));
    var pc = typeof resumePct === "function" ? resumePct(id, type) : 0;
    if (pc) you.push(L("La dejó al " + pc + " %: puede reanudarla desde «Ver».", "You stopped at " + pc + "%: resume it from “Watch”."));
    else if (typeof isWatched === "function" && isWatched(mine)) you.push(L("Ya la vio.", "You've already watched it."));
    if (typeof myList !== "undefined" && myList.some(function (m) { return String(m.id) === String(id) && m.type === type; })) you.push(L("Está en sus favoritos.", "It's in your favorites."));
    if (ur >= 0 && typeof recTasteAffinity === "function") {
      var aff = recTasteAffinity({ id: id, media_type: type, genre_ids: gids, original_language: base.original_language });
      var known = typeof recAffCache !== "undefined" && recAffCache && recAffCache.n >= 1;
      if (!known) you.push(L("Aún no conozco bien sus gustos: cuanto más vea, más preciso será este análisis.", "I don't know your taste well yet: the more you watch, the more precise this gets."));
      else if (aff >= 0) {
        var ap = Math.round(Math.min(1, aff / 0.8) * 100);
        you.push(L("Afinidad con lo que suele ver: ", "Match with what you usually watch: ") + ap + " % · " + (ap >= 70 ? L("muy de su estilo.", "very much your style.") : ap >= 40 ? L("bastante de su estilo.", "quite your style.") : L("diferente a lo habitual: puede ser una buena sorpresa.", "different from usual: it could be a nice surprise.")));
      }
    }
  } catch (e) { }
  try {
    var affP = typeof recTasteAffinity === "function" && typeof recAffCache !== "undefined" && recAffCache && recAffCache.n >= 1 ? Math.min(1, recTasteAffinity({ id: id, media_type: type, genre_ids: gids, original_language: base.original_language }) / 0.8) : -1;
    var urr = typeof userRating === "function" ? userRating(mine) : 0;
    var rec = "";
    if (urr >= 0 && v) {
      if (v >= 7.5 && affP >= 0.4) rec = L("Mi recomendación: véala, es muy buena y va con su estilo.", "My recommendation: watch it, it's very good and fits your style.");
      else if (v >= 7.5 && affP < 0) rec = L("Mi recomendación: véala, vale mucho la pena.", "My recommendation: watch it, it's well worth it.");
      else if (v >= 7.5) rec = L("Mi recomendación: vale la pena aunque no sea su género habitual.", "My recommendation: worth it even if it's not your usual genre.");
      else if (v >= 6.5 && affP < 0) rec = L("Mi recomendación: buena opción para una noche tranquila.", "My recommendation: a good pick for a quiet night.");
      else if (v >= 6.5 && affP >= 0.6) rec = L("Mi recomendación: buena opción si le gusta este tipo de historias.", "My recommendation: a good pick if you like this kind of story.");
      else if (v >= 6.5) rec = L("Mi recomendación: correcta, para cuando no tenga algo mejor en la lista.", "My recommendation: decent, for when nothing better is on your list.");
      else if (affP >= 0.7) rec = L("Mi recomendación: solo si el tema le atrae mucho; la valoran poco.", "My recommendation: only if the topic really draws you in; it's poorly rated.");
      else rec = L("Mi recomendación: hay opciones mejores para su tiempo.", "My recommendation: there are better options for your time.");
    }
    if (rec) you.push(rec);
  } catch (e) { }
  var youHTML = you.length ? iaaSection(IAA_IC.you, L("Para usted", "For you"), you.map(function (t, i) { return iaaP(i === you.length - 1 && /^(Mi recomendación|My recommendation)/.test(t) ? "<strong>" + escapeHTML(t) + "</strong>" : escapeHTML(t)); }).join("")) : "";

  cards += youHTML;
  // 3) De qué va
  var tones = gids.map(function (g) { return IAA_TONE[g] ? iaaL(IAA_TONE[g]) : ""; }).filter(Boolean).slice(0, 3);
  var themes = [];
  kws.forEach(function (k) { if (themes.length >= 6) return; var t = UI_EN ? (IAA_KW.hasOwnProperty(k) && IAA_KW[k] === "" ? "" : k) : IAA_KW[k];
    if (t && UI_EN && typeof UI_LOCALE !== "undefined" && UI_LOCALE !== "en") { var tl = tcLoc(t); t = tl !== t ? tl : ""; }   /* 12 dic 2026: en de/pt/da/tr/ro/pl/zh solo temas traducidos */
    if (t && themes.indexOf(t) < 0) themes.push(t); });
  if (tones.length || themes.length)
    cards += iaaSection(IAA_IC.tone, L("De qué va", "What it's about"), (tones.length ? iaaP(escapeHTML(L("Combina ", "It mixes ") + iaaList(tones) + ".")) : "") + iaaChips(themes));

  // 3) Para quién es
  var age = iaaAge(extra, type), plans = [];
  IAA_PLAN.forEach(function (p) { if (plans.length < 3 && p[0].some(function (g) { return gids.indexOf(g) >= 0; })) plans.push(iaaL(p[1])); });
  if (age && age.age !== null && age.age >= 13) plans = plans.filter(function (p) { return p.indexOf(L("niños", "kids")) < 0; });
  var who = (age ? iaaP("<strong>" + escapeHTML(age.text) + "</strong>") : "") + (plans.length ? iaaP(escapeHTML(L("Ideal para ", "Ideal for ") + iaaList(plans) + ".")) : "");
  if (who) cards += iaaSection(IAA_IC.who, L("Para quién es", "Who it's for"), who);

  // 4) Tiempo
  var tm = "";
  if (type === "movie" && base.runtime) {
    var end = new Date(Date.now() + base.runtime * 60000), hh = end.getHours(), mm = end.getMinutes();
    var endTxt = UI_EN && (typeof UI_LOCALE === "undefined" || UI_LOCALE === "en") ? ((hh % 12) || 12) + ":" + (mm < 10 ? "0" : "") + mm + (hh < 12 ? " am" : " pm") : (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
    var size = base.runtime >= 150 ? L("Es larga: mejor con tiempo y sin prisa.", "It's long: best with time to spare.") : base.runtime <= 95 ? L("Es corta: perfecta para una noche entre semana.", "It's short: perfect for a weeknight.") : L("Duración normal.", "Standard length.");
    tm = iaaP("<strong>" + iaaHours(base.runtime) + "</strong> · " + escapeHTML(size)) + iaaP(escapeHTML(L("Si empieza ahora, termina a las ", "If you start now, it ends at ") + endTxt + "."));
  } else if (type === "tv") {
    var eps = Number(base.number_of_episodes) || 0, rt = (base.episode_run_time && base.episode_run_time[0]) || (base.last_episode_to_air && base.last_episode_to_air.runtime) || 0;
    var seasons = Number(base.number_of_seasons) || 0;
    if (seasons) tm += iaaP("<strong>" + seasons + L(seasons === 1 ? " temporada" : " temporadas", seasons === 1 ? " season" : " seasons") + (eps ? " · " + eps + L(" episodios", " episodes") : "") + "</strong>" + (rt ? escapeHTML(L(" de unos " + rt + " min", " of about " + rt + " min")) : ""));
    if (eps && rt) tm += iaaP(escapeHTML(L("Verla completa toma unas " + Math.round(eps * rt / 60) + " horas", "Watching it all takes about " + Math.round(eps * rt / 60) + " hours") + (eps * rt / 60 > 1 ? L(" (≈ " + Math.max(1, Math.round(eps * rt / 60 / 1.5)) + " noches de hora y media).", " (≈ " + Math.max(1, Math.round(eps * rt / 60 / 1.5)) + " evenings of 90 min).") : ".")));
    var st = base.status || "";
    if (/Ended|Canceled/.test(st)) tm += iaaP(escapeHTML(st === "Canceled" ? L("Fue cancelada: el final puede quedar abierto.", "It was canceled: the ending may be open.") : L("Ya terminó: se puede ver completa, sin esperar.", "It has ended: you can watch it all without waiting.")));
    else if (st) tm += iaaP(escapeHTML(L("Sigue en emisión.", "Still airing.")) + (base.next_episode_to_air && base.next_episode_to_air.air_date ? " " + escapeHTML(L("Próximo episodio: ", "Next episode: ") + base.next_episode_to_air.air_date.split("-").reverse().join("/") + ".") : ""));
  }
  if (tm) cards += iaaSection(IAA_IC.time, L("Cuánto tiempo pide", "How much time it takes"), tm);

  // 5) Qué dice el público
  var rv = iaaReviews(reviews), crowd = "";
  if (rv.n) {
    var share = Math.round(rv.pos / rv.n * 100);
    crowd += iaaP(escapeHTML(L("Leí " + rv.n + (rv.n === 1 ? " reseña" : " reseñas") + " públicas: ", "I read " + rv.n + " public review" + (rv.n === 1 ? "" : "s") + ": ")) + "<strong>" + share + L(" % positivas", "% positive") + "</strong>" +
      (rv.rated ? escapeHTML(L(" (nota media de la crítica: " + (rv.sum / rv.rated).toFixed(1) + "/10)", " (average critic score: " + (rv.sum / rv.rated).toFixed(1) + "/10)")) : "") + ".");
    if (rv.praise.length) crowd += iaaP(escapeHTML(L("Lo que más elogian: ", "Most praised: ") + iaaList(rv.praise.slice(0, 3).map(function (s) { return iaaL(s.label); })) + "."));
    if (rv.crit.length) crowd += iaaP(escapeHTML(L("Lo que critican: ", "Main criticism: ") + iaaList(rv.crit.slice(0, 2).map(function (s) { return iaaL(s.label); })) + "."));
    if (!rv.praise.length && !rv.crit.length) crowd += iaaP(escapeHTML(L("No hay un aspecto que destaquen en común.", "No single aspect stands out across reviews.")));
  } else crowd = iaaP(escapeHTML(L("Aún no hay reseñas publicadas; me guío por los " + iaaNum(n) + " votos del público.", "There are no published reviews yet; I'm going by " + iaaNum(n) + " audience votes.")));
  if (base.popularity > 60) crowd += iaaP(escapeHTML(L("Además, es de lo más visto y comentado en este momento.", "It's also among the most watched and talked about right now.")));
  cards += iaaSection(IAA_IC.crowd, L("Qué dice el público", "What people say"), crowd);

  // 6) Quién está detrás
  var team = "";
  if (directors.length) team += iaaP(escapeHTML((type === "tv" ? L("Creación: ", "Created by: ") : L("Dirección: ", "Directed by: ")) + iaaList(directors) + "."));
  if (castTop.length) team += iaaP(escapeHTML(L("Protagonistas: ", "Starring: ") + iaaList(castTop) + "."));
  var net = type === "tv" ? (base.networks || [])[0] : null, studio = net || (base.production_companies || [])[0];
  var lang = IAA_LANG[base.original_language] ? iaaL(IAA_LANG[base.original_language]) : "";
  if (studio || lang) team += iaaP(escapeHTML([studio ? (net ? L("Cadena o plataforma: ", "Network: ") : L("Estudio: ", "Studio: ")) + studio.name : "", lang ? L("idioma original: ", "original language: ") + lang : ""].filter(Boolean).join(" · ") + "."));
  if (type === "movie" && base.budget > 0 && base.revenue > 0) {
    var ratio = base.revenue / base.budget;
    team += iaaP(escapeHTML(L("Taquilla: costó ", "Box office: it cost ") + iaaMoney(base.budget) + L(" y recaudó ", " and made ") + iaaMoney(base.revenue) + ". " +
      (ratio >= 3 ? L("Un gran éxito: recaudó " + ratio.toFixed(1) + " veces su presupuesto.", "A big hit: it made " + ratio.toFixed(1) + " times its budget.") : ratio >= 1.5 ? L("Le fue bien en cines.", "It did well in theaters.") : ratio >= 1 ? L("Apenas recuperó lo invertido.", "It barely broke even.") : L("No recuperó su presupuesto en cines.", "It didn't recover its budget in theaters."))));
  }
  if (team) cards += iaaSection(IAA_IC.team, L("Quién está detrás", "Who's behind it"), team);

  // 7) Datos útiles
  var facts = [];
  if (base.belongs_to_collection && base.belongs_to_collection.name) facts.push(L("Es parte de la saga «", "It's part of the “") + base.belongs_to_collection.name + L("»: conviene ver las anteriores primero.", "” saga: watch the earlier ones first."));
  if (kws.indexOf("aftercreditsstinger") >= 0 || kws.indexOf("duringcreditsstinger") >= 0) facts.push(L("Tiene escena durante o después de los créditos: no la cierre antes de tiempo.", "It has a mid- or post-credits scene: don't close it too early."));
  if (kws.indexOf("based on true story") >= 0 || kws.indexOf("biography") >= 0) facts.push(L("Está basada en hechos reales.", "It's based on a true story."));
  if (kws.indexOf("based on novel or book") >= 0) facts.push(L("Está basada en un libro.", "It's based on a book."));
  if (kws.indexOf("based on comic") >= 0) facts.push(L("Está basada en un cómic.", "It's based on a comic."));
  if (kws.indexOf("remake") >= 0) facts.push(L("Es una nueva versión de una historia anterior.", "It's a remake of an earlier story."));
  if (kws.indexOf("twist ending") >= 0) facts.push(L("Tiene un final sorpresa: mejor no leer nada antes.", "It has a twist ending: better not to read anything first."));
  if (base.original_language && base.original_language !== (UI_EN ? "en" : "es")) facts.push(L("Si no le gustan los subtítulos, pruebe los servidores en latino del reproductor.", "If you don't like subtitles, try the dubbed servers in the player."));
  if (facts.length) cards += iaaSection(IAA_IC.facts, L("Datos útiles", "Good to know"), facts.map(function (f) { return iaaP(escapeHTML(f)); }).join(""));

  h += '<div class="iaa-grid">' + cards + "</div>";
  h += '<p class="iaa-foot">' + escapeHTML(L("Análisis automático de TatoCine IA con datos de TMDB, notas de IMDb, Rotten Tomatoes y Metacritic (vía Wikidata) y reseñas públicas, sin spoilers. Puede cometer errores.", "Automatic TatoCine AI analysis using TMDB data, IMDb, Rotten Tomatoes and Metacritic scores (via Wikidata) and public reviews, spoiler-free. It can make mistakes.")) + "</p>";
  return h;
}

var IAA_STEPS = [["Leyendo la ficha…", "Reading the details…"], ["Revisando reparto y dirección…", "Checking cast and crew…"], ["Leyendo reseñas del público…", "Reading audience reviews…"], ["Comparando con sus gustos…", "Comparing with your taste…"]];

/** Se llama al pintar cada ficha (ui/details.js): prepara el botón y, si la IA lo pidió, arranca solo. */
function iaAnalyzeSetup(data, type, id, title) {
  var btn = $("details-ia-btn"), box = $("details-ia");
  if (!btn || !box) return;
  box.hidden = true; box.innerHTML = ""; box.removeAttribute("data-key");
  btn.classList.remove("is-on"); btn.setAttribute("aria-expanded", "false");
  var lbl = btn.querySelector("span"); if (lbl) lbl.textContent = L("Analizar con IA", "Analyze with AI");
  btn.onclick = function () { iaAnalyzeRun(data, type, id, title, true); };
  if (window.tcAnalyzeNext && Date.now() - window.tcAnalyzeNext < 90000) { window.tcAnalyzeNext = 0; setTimeout(function () { iaAnalyzeRun(data, type, id, title, false); }, 350); }
}

function iaAnalyzeRun(base, type, id, title, toggle) {
  var btn = $("details-ia-btn"), box = $("details-ia"), key = type + "_" + id;
  // 11 dic 2026: la caché va por idioma (al cambiar el perfil a inglés no queda el análisis en español), pero la clave que se
  // compara con la ficha abierta ($detailsModal.dataset.mediaKey = tipo_id) NO lleva idioma: mezclarlas dejaba el análisis
  // colgado en «Leyendo reseñas del público…» (no se pintaba nunca).
  var cacheKey = key + "_" + (typeof UI_LOCALE !== "undefined" ? UI_LOCALE : typeof UI_LANG !== "undefined" ? UI_LANG : "es");
  if (!btn || !box) return;
  var lbl = btn.querySelector("span");
  if (toggle && !box.hidden && box.getAttribute("data-key") === key) {
    box.hidden = true; btn.classList.remove("is-on"); btn.setAttribute("aria-expanded", "false"); if (lbl) lbl.textContent = L("Analizar con IA", "Analyze with AI"); return;
  }
  box.hidden = false; box.setAttribute("data-key", key);
  btn.classList.add("is-on"); btn.setAttribute("aria-expanded", "true"); if (lbl) lbl.textContent = L("Ocultar análisis", "Hide analysis");
  var head = '<div class="iaa-head"><span class="iaa-orb" aria-hidden="true"></span><div><strong>' + escapeHTML(L("Análisis de TatoCine IA", "TatoCine AI analysis")) + "</strong><small>" + escapeHTML(title) + "</small></div></div>";
  function show(html) {
    if (box.getAttribute("data-key") !== key || $detailsModal.dataset.mediaKey !== key) return;
    box.innerHTML = head + html;
    if (typeof tcHaptic === "function") tcHaptic("success");
    if (typeof window.tcIaSpeak === "function") window.tcIaSpeak("analisis");
  }
  if (IAA_CACHE[cacheKey]) { show(IAA_CACHE[cacheKey]); iaaScroll(box); return; }
  var stepI = 0;
  box.innerHTML = head + '<div class="iaa-loading" role="status"><span class="iaa-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="iaa-step">' + escapeHTML(iaaL(IAA_STEPS[0])) + "</span></div>";
  iaaScroll(box);
  var timer = setInterval(function () { stepI = Math.min(IAA_STEPS.length - 1, stepI + 1); var s = box.querySelector(".iaa-step"); if (s) s.textContent = iaaL(IAA_STEPS[stepI]); }, 550);
  var t0 = Date.now(), path = (type === "tv" ? "/tv/" : "/movie/") + id;
  var extraJob = fetchTMDB(path, "&append_to_response=keywords," + (type === "tv" ? "content_ratings" : "release_dates")).catch(function () { return {}; });
  var revJob = fetchTMDB(path + "/reviews", "&language=en-US&page=1").then(function (r) { return (r && r.results) || []; }).catch(function () { return []; });
  var revEs = UI_EN ? Promise.resolve([]) : fetchTMDB(path + "/reviews", "&language=es-ES&page=1").then(function (r) { return (r && r.results) || []; }).catch(function () { return []; });
  var critJob = iaaCritics(path);
  Promise.all([extraJob, revJob, revEs, critJob]).then(function (res) {
    var html;
    try {
      var extra = res[0] || {};
      ["budget", "revenue", "belongs_to_collection", "production_companies", "networks", "number_of_episodes", "episode_run_time", "last_episode_to_air", "next_episode_to_air", "vote_count", "popularity", "original_language"].forEach(function (k) { if (base[k] === undefined && extra[k] !== undefined) base[k] = extra[k]; });
      html = iaaBuild(base, extra, res[1].concat(res[2]), type, id, res[3]);
      IAA_CACHE[cacheKey] = html;
    } catch (e) {
      if (window.console) console.error("TatoCine IA: análisis", e);
      html = '<p class="iaa-foot">' + escapeHTML(L("No pude terminar el análisis. Inténtelo de nuevo.", "I couldn't finish the analysis. Please try again.")) + "</p>";
    }
    setTimeout(function () { clearInterval(timer); show(html); }, Math.max(0, 1500 - (Date.now() - t0)));   // un instante para que se lea «analizando»
  });
}
function iaaScroll(box) {
  setTimeout(function () { try { box.scrollIntoView({ behavior: document.body.classList.contains("tv-mode") ? "auto" : "smooth", block: "start" }); } catch (e) { } }, 60);
}
