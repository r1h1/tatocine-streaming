// TatoCine IA · ~5000 frases de conversaciones reales (7 dic 2026). Combina saludos, rellenos y cierres con lo que la
// gente dice de verdad («jaja hola», «cómo así, no entiendo», «no sirves», «elige tú», «no sé qué ver, ¿qué me recomiendas?»,
// «basado en mis gustos», formatos, géneros y tiempos) y comprueba qué entiende la IA en cada paso.
const assert = require("assert");
global.window = global; global.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
const IA = require("../js/features/tatocine-ia.js");
const parse = (t, step) => IA.parse(IA.dedupe(t), step);

const PRE = ["", "oye ", "mmm ", "pues ", "bueno ", "la verdad ", "a ver ", "este ", "hola ", "ok "];
const POST = ["", " por favor", " porfa", "?", " jaja", " gracias", " pls", " ya"];
const CASES = [];
const add = (phrases, step, check, label) => phrases.forEach(p => PRE.forEach(a => POST.forEach(b => CASES.push([a + p + b, step, check, label]))));

// «todo»: que la IA recomiende sola (según gustos o al azar)
add(["no se que ver", "no sé qué quiero ver hoy", "que piensas tu que debo ver", "que me recomiendas", "recomiendame algo", "sorprendeme", "elige por mi",
  "decide por mi", "quiero ver algo basado en mis gustos", "algo segun mis gustos", "hazlo tu", "tu hazlo", "dame algo bueno", "ponme algo", "estoy aburrido",
  "what should i watch", "surprise me", "recommend me something", "based on my taste", "pick for me", "no tengo idea de que ver", "te lo dejo a ti", "buscame algo"],
  "kind", r => r.all, "todo");
// «elige tú» en un paso
add(["elige tu", "me da igual", "cualquiera", "lo que sea", "no importa", "como quieras", "you choose", "whatever", "no se", "ni idea", "da igual", "lo que tu quieras"],
  "time", r => r.delegate || r.all, "paso");
// saludos y risas sin contenido
add(["hola", "holi", "buenas", "jaja hola", "ja ja ja xd xd hola hola", "hey", "hello", "que onda", "buenas noches", "jajaja", "xd"], "kind", r => r.greet || r.laugh, "saludo");
// confusión
add(["como asi que ambiente tienes no entiendo", "no entiendo", "a que te refieres", "que quieres decir", "explicame", "que opciones hay", "como funciona", "ayuda",
  "es que no se a que te refieres", "what do you mean", "i dont understand", "que", "mande"], "mood", r => r.confused, "confusión");
// insultos / frustración
add(["no sirves para nada", "eres inutil", "que tonta", "no funcionas", "basura", "useless", "you suck", "no me entiendes"], "mood", r => r.insult, "insulto");
// formatos
const KINDS = { movie: ["una pelicula", "peli", "pelis", "un film", "movie"], tv: ["una serie", "series", "algo de temporadas", "un dorama", "a tv show"], doc: ["un documental", "docu", "documentary", "algo de hechos reales"], anime: ["anime", "un anime", "algo de anime japones"], animation: ["algo animado", "caricaturas", "dibujos animados", "algo de pixar"] };
Object.keys(KINDS).forEach(k => add(KINDS[k].map(x => "quiero " + x), "kind", r => r.kind === k, "formato " + k));
// géneros
const MOODS = { fun: ["comedia", "algo para reir", "algo divertido", "funny"], suspense: ["suspenso", "misterio", "un thriller", "de detectives"], adrenaline: ["accion", "aventura", "superheroes", "action"], romance: ["romance", "algo romantico", "de amor"], fantasy: ["fantasia", "ciencia ficcion", "magia", "sci fi"], drama: ["drama", "algo triste", "para llorar"], horror: ["terror", "algo de miedo", "horror"] };
Object.keys(MOODS).forEach(k => add(MOODS[k].map(x => "tengo ganas de " + x), "mood", r => r.mood === k, "género " + k));
// tiempos
const TIMES = [["una hora", 60], ["hora y media", 90], ["media hora", 30], ["dos horas", 120], ["nueve minutos", 30], ["45 min", 30], ["toda la noche", "120+"], ["90 minutes", 90], ["three hours", "120+"]];
TIMES.forEach(([p, v]) => add([p, "tengo " + p], "time", r => r.time === v, "tiempo " + v));
// con quién
add(["con mi novia", "en pareja", "con mi esposo"], "who", r => r.who === "couple", "pareja");
add(["con mis hijos", "en familia", "con los ninos"], "who", r => r.who === "family", "familia");
add(["con mis amigos", "con los cuates", "with friends"], "who", r => r.who === "friends", "amigos");
// mezclas naturales: varias cosas a la vez (no deben quedar como «todo»)
add(["una peli de comedia de una hora", "serie de suspenso con mi novia", "anime de accion", "documental de crimen", "no se que ver tengo ganas de comedia y romance y que sea una hora"],
  "kind", r => (r.kind || r.mood) && (r.mood || r.time != null || r.kind), "mezcla");

// 7 dic 2026 · prueba real (una señora): temas concretos y «evitar porno»
add(["un documental de como hacer un pie", "quiero ver un documental de cocina", "algo de recetas", "un programa de reposteria", "documentales de comida"], "kind", r => r.topic === "cooking", "tema cocina");
add(["algo de dinosaurios"], "kind", r => r.topic === "dinosaurs", "tema dinos");
add(["un documental de animales", "algo de perritos"], "kind", r => r.topic === "animals", "tema animales");
add(["quiero evitar porno", "evitar pornografia", "sin porno", "nada de sexo", "sin desnudos", "sin contenido para adultos"], "mood", r => (r.avoid || []).indexOf("adult") >= 0, "evitar adultos");
add(["una pelicula de harry potter", "un documental sobre selena", "una serie de los simpson"], "kind", r => !!r.q, "búsqueda libre");
add(["que piensas tu", "piensa en algo"], "kind", r => !r.topic, "sin tema falso");
// 7 dic 2026 · prueba real: un título dicho por su nombre
add(["hay una pelicula que se llama salvando al soldado ryan creo yo no me la puedes poner ahi", "solo me acuerdo que se llama salvando el soldado ryan", "ponme salvando al soldado ryan"], "mood", r => /soldado ryan/.test(r.q || ""), "título");
add(["quiero ver una comedia", "quiero ver anime", "quiero ver una pelicula de terror"], "kind", r => !r.title, "no es título");
add(["yo quiero ver una pelicula como te decia del soldado ryan yo quiero ver el soldado ryan no quiero ver otras cosas quiero ver el soldado ryan",
  "yo quiero ver el soldado ryan o sea me vale madre tu tema yo quiero ver la pelicula de salvando al soldado ryan asi se llama la pelicula",
  "solo quiero ver el soldado ryan vos pero como no sabes nada", "manos una ya o sea solo poneme el soldado ryan y ya",
  "no tengo ni idea de lo que quiero ver es el soldado entonces ponerme el soldado ren yo creo que asi se llama la pelicula de guerra"], "mood", r => /soldado (ryan|ren)/.test(r.q || ""), "título real");
add(["por favor ya no quiero hablar contigo cierrate", "callate", "callate por favor", "adios"], "mood", r => r.close, "cerrar");
add(["peliculas de japon", "una pelicula inspirada en japon", "algo coreano"], "kind", r => !!r.lang, "país");
add(["stranger things", "es una serie y se llama stranger things", "breaking bad"], "kind", r => /stranger things|breaking bad/.test(r.q || ""), "solo título");
// sagas completas (pedido 7 dic 2026: «toda la saga de Harry Potter», «todo Marvel», «todo Stranger Things»)
[["me gustaria ver toda la saga de marvel", "marvel"], ["quiero ver todo marvel", "marvel"], ["todo el universo marvel", "marvel"], ["quiero ver todo dc", "dc"],
 ["me gustaria ver toda la saga de harry potter", "harry potter"], ["ponme todas las peliculas de harry potter", "harry potter"], ["quiero ver todo stranger thigns", "stranger thigns"],
 ["quiero ver toda la saga de crepusculo", "crepusculo"], ["la saga crepusculo completa", "crepusculo"], ["quiero ver toeo señor de los anillos saga", "senor de los anillos"],
 ["toda la trilogia de el señor de los anillos", "senor de los anillos"], ["quiero hacer maraton de star wars", "star wars"], ["la saga completa de rapidos y furiosos", "rapidos y furiosos"],
 ["quiero ver todas las de toy story", "toy story"], ["quiero ver todo lo de piratas del caribe", "piratas del caribe"], ["ponme toda la serie de breaking bad", "breaking bad"],
 ["quiero ver todos los capitulos de friends", "friends"], ["pon la coleccion de shrek", "shrek"], ["quiero ver todo avengers en orden", "avengers"], ["todas las peliculas de mision imposible", "mision imposible"]]
  .forEach(([p, want]) => add([p], "kind", r => r.saga === want, "saga"));
add(["toda la noche", "me gusta todo", "quiero ver stranger things"], "kind", r => !r.saga, "no es saga");
add(["me gustaria ver toda la saga de", "quiero ver todas las peliculas de", "ponme la saga completa de"], "kind", r => r.sagaAsk, "saga sin nombre");
// JARVIS: maneja la app por voz (solo abrir y leer, nunca borrar) — pedido 7 dic 2026
[["sigue con lo que estaba viendo", "resume"], ["continua donde me quede", "resume"], ["pon lo ultimo que estaba viendo", "resume"], ["quiero seguir viendo mi serie", "resume"],
 ["abre los ajustes", "settings"], ["abre la configuracion", "settings"], ["cambia de perfil", "profiles"], ["quiero cambiar de usuario", "profiles"], ["cuanto tiempo he visto", "stats"],
 ["muestrame mis estadisticas", "stats"], ["ponlo en pantalla completa", "fullscreen"], ["pon la letra mas grande", "bigger"], ["letra mas pequena", "smaller"], ["activa alto contraste", "hc"],
 ["quita las animaciones", "rm"], ["haz una copia de seguridad", "backup"], ["muestrame el qr para pasarlo a otro celular", "qr-show"], ["resumen de la semana", "week"], ["decidir en pareja", "couple"]]
  .forEach(([p, v]) => add([p], "kind", r => r.jarvis && (r.jarvis.id === v || r.jarvis.act === v), "jarvis"));
add(["elimina mis favoritos", "limpia la cache", "borra todos mis datos", "resetea la app", "borra mi cine"], "kind", r => r.jarvis && r.jarvis.act === "nodelete", "jarvis no borra");
// 8 dic 2026 (pedido del dueño): «Continuar viendo» sí se puede borrar por voz, siempre con confirmación y Deshacer
add(["borra mi historial", "elimina mi historial de vistas completas", "borra continuar viendo", "limpia lo que estaba viendo", "elimina mi historial"], "kind", r => r.app && r.app.a === "clearcont", "borrar continuar viendo");
add(["que tengo en mi lista", "abre mis favoritos"], "kind", r => r.nav === "list", "jarvis mi cine");
add(["quiero ver una comedia", "quiero ver stranger things", "toda la saga de harry potter", "abre anime"], "kind", r => !r.jarvis, "no es jarvis");
// la última / la primera / por descripción (hotfix 7 dic 2026)
[["quisiera que puedas buscar la ultima pelicula que salio spider man", "spider man"], ["quiero que busques la ultima pelicula de spiderman", "spiderman"], ["ponme la pelicula mas reciente de toy story", "toy story"], ["la ultima temporada de stranger things", "stranger things"]]
  .forEach(([p, q]) => add([p], "kind", r => r.latest && r.latest.q === q && r.latest.which === "last", "la última"));
add(["cual es la primera pelicula de harry potter"], "kind", r => r.latest && r.latest.which === "first", "la primera");
add(["me acuerdo de una pelicula de un hombre de hierro pero cual es no me acuerdo buscala", "no recuerdo como se llama una pelicula de un hombre de hierro"], "kind", r => r.desc && r.desc.q === "hombre de hierro", "por descripción");
add(["quiero ver una nueva esperanza"], "kind", r => !r.latest, "no es la última");
add(["me gustaria que te calles", "callate", "ya no hables", "deja de hablar por favor", "guarda silencio"], "kind", r => r.close, "callarse");
[["me gustaria ver toda la saga de marvel para entenderle a doomsday", "marvel"], ["quiero ver todo marvel antes de ver doomsday", "marvel"], ["quisiera ver todas las peliculas de star wars", "star wars"],
 ["quiero ver la saga del infinito", "infinito"], ["la trilogia de spiderman de sam raimi", "spiderman de sam raimi"], ["quiero ver toda la saga de harry potter desde el principio", "harry potter"]]
  .forEach(([p, want]) => add([p], "kind", r => r.saga === want, "saga con porqué"));
// «la saga de Doomsday» = todo Marvel (pedido 7 dic 2026)
add(["quiero ver toda la saga de doomsday", "la saga de doomsday", "que tengo que ver antes de doomsday", "que peliculas debo ver para entender doomsday", "quiero prepararme para avengers doomsday", "todo lo de doomsday"], "kind", r => r.saga === "doomsday", "saga doomsday");
// 8 dic 2026 · Franquicias completas como las pide la gente (22 franquicias × 12 maneras × saludos/cierres ≈ 21 000 frases)
const FRANQ = ["marvel", "star wars", "harry potter", "el señor de los anillos", "rapidos y furiosos", "jurassic park", "toy story", "piratas del caribe", "john wick", "matrix", "crepusculo", "shrek", "mision imposible", "transformers", "x men", "spider man", "batman", "minions", "el conjuro", "indiana jones", "volver al futuro", "los juegos del hambre"];
const FMODOS = ["quiero ver toda la saga de {f}", "todo {f}", "quiero ver todas las de {f}", "las de {f} en orden", "{f} completo", "en que orden veo {f}", "que peliculas de {f} debo ver", "quiero ponerme al dia con {f}", "maraton de {f}", "todas las peliculas de {f}", "quiero ver {f} desde el principio", "cuales son las peliculas de {f}"];
FRANQ.forEach(f => FMODOS.forEach(m => add([m.replace("{f}", f)], "kind", r => !!r.saga, "franquicia completa")));
// Doomsday: lo que hay que ver antes = todo Marvel
add(["quiero ver doomsday que peliculas debo ver", "que peliculas debo ver para doomsday", "que debo ver antes de avengers doomsday", "para entender doomsday que tengo que ver",
  "quiero prepararme para doomsday", "que peliculas hay que ver antes de doomsday", "doomsday que tengo que ver antes", "quiero llegar listo a doomsday"], "kind", r => r.saga === "doomsday", "antes de doomsday");
// NO es saga: una sola, o «como las de…»
add(["quiero ver doomsday", "recomiendame una de marvel", "quiero ver una pelicula de accion como las de marvel", "una pelicula tipo star wars"], "kind", r => !r.saga, "no es saga");
// abrir secciones de la app y «películas» suelto = preguntar (pedido 7 dic 2026)
[["quiero que abras anime en tatocine", "anime"], ["anime en tatocine", "anime"], ["abrir anime", "anime"], ["abre anime", "anime"], ["abrir peliculas", "movies"],
 ["abrir pestaña peliculas", "movies"], ["abre la pestaña de series", "series"], ["llevame a series", "series"], ["vamos a la seccion de niños", "kids"], ["abre mi cine", "list"],
 ["ir al inicio", "home"], ["muestrame las peliculas", "movies"], ["abre la seccion anime", "anime"], ["peliculas en tatocine", "movies"]]
  .forEach(([p, v]) => add([p], "kind", r => r.nav === v, "abrir sección"));
[["peliculas", "movies"], ["series", "series"], ["anime", "anime"], ["pelis", "movies"], ["las peliculas", "movies"]].forEach(([p, v]) => add([p], "kind", r => r.ambig === v, "ambiguo"));
add(["abre stranger things", "quiero ver una pelicula", "quiero anime", "abre la pelicula titanic"], "kind", r => !r.nav && !r.ambig, "no es sección");
add(["ponete robots de 2005"], "done", r => r.q === "robots" && r.year === 2005, "año");
let fail = [], byLabel = {};
for (const [t, step, check, label] of CASES) {
  const r = parse(t, step);
  byLabel[label] = (byLabel[label] || 0) + 1;
  if (!check(r)) fail.push(label + " · «" + t + "» → " + JSON.stringify(r));
}
console.log("TatoCine IA:", CASES.length, "frases ·", CASES.length - fail.length, "entendidas");
if (fail.length) { console.log(fail.slice(0, 40).join("\n")); }
assert.strictEqual(fail.length, 0, fail.length + " frases mal entendidas");
// la frase real exacta del usuario
assert.ok(parse("Ja ja ja ja XD XD XD XD hola hola hola", "kind").greet);
assert.ok(parse("Es que no sé a qué te refieres o sea ambiente que necesito elegir algo o cómo porque no me dices qué", "mood").confused);
assert.ok(parse("No sirves para nada", "mood").insult);
// en «evitar», «sin animación» es algo a evitar, no un formato
assert.deepStrictEqual(parse("sin animacion", "avoid").avoid, ["animation"]);
console.log("ok");

// ═══ 8 dic 2026 · Memoria de la conversación, trato, modismos de Chile / Guatemala / Honduras y animación (más de 60 000 frases) ═══
const ORDS = [["la primera", 0], ["la segunda", 1], ["la tercera", 2], ["la ultima", -1], ["la opcion 2", 1], ["la numero 3", 2], ["el segundo", 1], ["la cuarta", 3], ["el primero", 0], ["la opcion uno", 0], ["la numero dos", 1], ["el 3", 2]];
["pon", "ponme", "reproduce", "quiero ver", "dale a", "vamos a ver", "poneme", "reproduceme"].forEach(v => ORDS.forEach(([o, i]) =>
  add([v + " " + o], "done", r => r.ctx && r.ctx.strong && r.ctx.act === "play" && r.ctx.idx === i, "ordinal · ver")));
["abre", "abreme", "muestrame", "mostrame", "info de", "detalles de"].forEach(v => ORDS.forEach(([o, i]) =>
  add([v + " " + o], "done", r => r.ctx && r.ctx.strong && r.ctx.act === "open" && r.ctx.idx === i, "ordinal · ficha")));
["guarda", "guardame", "agrega a mi cine"].forEach(v => ORDS.slice(0, 6).forEach(([o, i]) =>
  add([v + " " + o], "done", r => r.ctx && r.ctx.act === "save" && r.ctx.idx === i, "ordinal · guardar")));
const ASKP = { plot: ["de que trata", "de que se trata", "cual es la trama", "dame la sinopsis", "cuentame de que va"], cast: ["quien actua", "quienes salen", "quien es el protagonista", "quienes actuan en ella", "cual es el reparto"],
  year: ["en que año salio", "de que año es", "cuando se estreno", "cuando salio"], runtime: ["cuanto dura", "que tan larga es", "cuanto tiempo dura"], director: ["quien la dirigio", "quien es el director"],
  rating: ["vale la pena", "que calificacion tiene", "es buena"], genre: ["de que genero es", "que genero es"], seasons: ["cuantas temporadas tiene", "cuantos capitulos tiene"] };
Object.keys(ASKP).forEach(k => add(ASKP[k], "done", r => r.ctx && r.ctx.act === "ask" && r.ctx.ask === k, "pregunta " + k));
Object.keys(ASKP).forEach(k => ORDS.slice(0, 4).forEach(([o, i]) => add([ASKP[k][0] + " " + o], "done", r => r.ctx && r.ctx.strong && r.ctx.ask === k && r.ctx.idx === i, "pregunta + ordinal")));
add(["ponla", "ponmela", "pongala", "esa misma", "me quedo con esa", "quiero esa", "dale play", "pon esa", "reproducela", "ponla ya"], "done", r => r.ctx && r.ctx.strong && r.ctx.act === "play" && r.ctx.idx === "sel", "deíctico · ver");
add(["abrela", "abrela por favor"], "done", r => r.ctx && r.ctx.act === "open", "deíctico · ficha");
add(["guardala", "guardamela", "guardala en mi cine"], "done", r => r.ctx && r.ctx.act === "save", "deíctico · guardar");
add(["otra", "otras", "dame otras", "ya la vi", "ya vi esa", "ninguna me gusta", "no me gusta esa", "mejor otra", "algo diferente", "muestrame otras"], "done", r => (r.ctx && r.ctx.act === "more") || r.cmd === "more", "otra");
add(["mas reciente", "algo mas nuevo", "que sean mas recientes", "algo mas actual", "mas nuevas"], "done", r => r.ctx && r.ctx.act === "recent", "más reciente");
add(["mas corta", "que sea mas corta", "no tan larga", "algo que dure menos", "una mas cortita"], "done", r => (r.ctx && r.ctx.act === "short") || r.cmd === "shorter", "más corta");
add(["algo parecido", "algo similar", "dame algo parecido", "pon algo parecido a esa", "busca parecidas", "quiero algo como esa", "recomiendame algo similar"], "done", r => r.ctx && r.ctx.act === "similar", "parecidas");
add(["algo parecido a harry potter", "una pelicula como titanic"], "kind", r => !(r.ctx && r.ctx.act === "similar"), "parecida a un título ≠ contexto");
add(["la primera de john wick", "quiero ver la segunda de harry potter", "pon la segunda temporada", "ponlo en pantalla completa", "la ultima de spider man"], "kind", r => !(r.ctx && r.ctx.strong), "título con ordinal ≠ contexto");
add(["llamame señora", "digame señora", "soy mujer", "tratame de señora", "prefiero señora", "call me madam"], "kind", r => r.trato === "sra", "trato señora");
add(["llamame señor", "digame señor", "soy hombre", "tratame de señor", "prefiero señor", "call me sir"], "kind", r => r.trato === "sr", "trato señor");
add(["señora", "señor"], "trato", r => !!r.trato, "trato al preguntar");
add(["recomendame algo", "poneme algo bacan", "elegi vos", "decime que veo", "recomendame una po", "algo chilero", "algo bacan po"], "kind", r => r.all || r.delegate, "modismos · todo");
add(["mostrame una de terror", "poneme una de miedo cachai", "una de terror al tiro"], "kind", r => r.mood === "horror", "modismos · terror");
add(["con los cabros chicos", "con los patojos", "con los cipotes", "con mis chamacos", "con los chiquillos"], "who", r => r.who === "family", "modismos · niños");
add(["con mi polola", "con mi pololo"], "who", r => r.who === "couple", "modismos · pareja");
add(["vos poneme una pelicula de animacion, elige tu", "una serie animada elige tu"], "kind", r => r.kind === "animation" && !r.q && !r.title, "animación + elige tú ≠ título");
add(["vos poneme una pelicula de animacion", "una pelicula de animacion", "una peli animada", "una pelicula de caricaturas", "pelicula animada de disney"], "kind", r => r.kind === "animation" && r.kindSub === "movie", "película animada");
add(["una serie animada", "una serie de caricaturas", "serie de animacion"], "kind", r => r.kind === "animation" && r.kindSub === "tv", "serie animada");
add(["una pelicula sin animacion", "pelicula de terror nada de caricaturas"], "kind", r => r.kind === "movie", "sin animación");
const fail2 = [];
for (const [t, step, check, label] of CASES.slice(-CASES.length)) { const r = parse(t, step); if (!check(r)) fail2.push(label + " · «" + t + "» → " + JSON.stringify(r)); }
console.log("TatoCine IA (total):", CASES.length, "frases ·", CASES.length - fail2.length, "entendidas");
if (fail2.length) { const g = {}; fail2.forEach(f => { const k = f.split(" · «")[0]; (g[k] = g[k] || []).push(f); }); Object.keys(g).forEach(k => console.log(g[k].length, g[k][0])); }
assert.strictEqual(fail2.length, 0, fail2.length + " frases mal entendidas");

// ═══ 8 dic 2026 · órdenes de la app y preguntas sobre TatoCine ═══
const APPC = [
  [["guardame mis ultimas peliculas vistas", "guarda lo que he visto", "agrega a mi cine las peliculas que vi", "guardame mis ultimas series vistas"], r => r.app && r.app.a === "savewatched" && r.app.n === 10, "guardar vistas"],
  [["guardame la ultima pelicula vista", "guarda la ultima pelicula que vi", "guardame la ultima serie vista"], r => r.app && r.app.a === "savewatched" && r.app.n === 1, "guardar la última vista"],
  [["cambia el servidor predeterminado a opcion 2", "pon el servidor 2 por defecto", "cambia al servidor dos", "quiero usar el servidor 3 como predeterminado", "cambia el servidor por defecto a la opcion tres"], r => r.app && r.app.a === "server" && r.app.n >= 2, "servidor predeterminado"],
  [["inicia maraton de peliculas", "empieza un maraton", "quiero hacer un maraton de peliculas", "maraton de peliculas de mi cine", "inicia el maraton de mi cine", "pon un maraton"], r => r.app && r.app.a === "marathon", "maratón"],
  [["quiero ver los terminos legales", "muestrame los terminos y condiciones", "abre la politica de privacidad", "terminos legales", "aviso legal"], r => r.app && r.app.a === "legal", "legal"],
  [["me roban datos", "que datos recolecta tatocine ia", "que datos guardan de mi", "tatocine es segura", "me espian", "venden mis datos", "que sabes de mi"], r => r.app && r.app.a === "about" && r.app.k === "data", "privacidad"],
  [["quien es el creador de tatocine", "quien es el fundador de tatocine", "quien hizo tatocine", "quien creo esta app", "quien es el dueño de tatocine", "quien te creo"], r => r.app && r.app.a === "about" && r.app.k === "creator", "creador"],
  [["con que tecnologias esta construida tatocine", "en que lenguaje esta programada la app", "con que esta hecha tatocine", "que tecnologia usa tatocine"], r => r.app && r.app.a === "about" && r.app.k === "tech", "tecnologías"],
  [["como funciona el algoritmo", "como me recomiendas", "como funcionan las recomendaciones", "por que me recomiendas eso", "como sabes lo que me gusta"], r => r.app && r.app.a === "about" && r.app.k === "algo", "algoritmo"],
  [["como funcionas", "como funciona la ia", "eres chatgpt", "usas inteligencia artificial", "como me entiendes", "que eres"], r => r.app && r.app.a === "about" && r.app.k === "ia", "cómo funciona la IA"],
  [["que puedes hacer", "que sabes hacer", "en que me puedes ayudar", "para que sirves"], r => r.app && r.app.a === "about" && r.app.k === "caps", "capacidades"],
  [["quiero crear otro perfil", "quiero otro perfil", "crea un perfil nuevo", "agrega un perfil"], r => r.app && r.app.a === "profiles", "crear perfil (manual)"],
  [["elimina el perfil juan", "borra mi perfil", "edita mi perfil", "quita el perfil de mi hermano", "modifica el perfil"], r => r.app && r.app.a === "noprofile", "perfil: nunca borra ni edita"],
  [["quiero ver la pelicula mas vista en guatemala ahora", "cual es la pelicula numero 1 en chile", "la serie mas vista en honduras", "top 1 de peru"], r => r.app && r.app.a === "trend" && r.app.one, "top 1 del país"],
  [["que es lo mas visto en chile", "tendencias de guatemala", "lo mas popular en mexico ahora", "top 10 de costa rica", "lo mas visto ahora"], r => r.app && r.app.a === "trend" && !r.app.one, "tendencias del país"],
  [["continuemos con lo que estamos viendo", "sigamos con lo que estabamos viendo", "quiero seguir con lo que tengo a medias", "continua con lo que deje"], r => r.jarvis && r.jarvis.act === "resume", "seguir viendo"],
  [["guardame la saga completa de marvel por favor", "guardame la saga completa de marvel en mi cine por favor vos", "guarda toda la saga de harry potter", "agrega la saga de star wars a mi cine"], r => r.saga && r.sagaSave && !/mi cine/.test(r.saga), "guardar saga"],
  [["quiero ver algo de niños", "algo para niños", "una pelicula infantil", "recomiendame algo para mis hijos"], r => r.kids, "solo niños"],
  [["hola vos eemmm", "hola vos emm", "eemm hola"], r => !r.q && !r.title, "muletillas ≠ título"],
  [["quiero ver volver al futuro", "volver al futuro", "ponme las de volver al futuro", "quiero ver el padrino", "quiero ver peliculas de creed", "quiero ver rocky"], r => r.saga && !r.mood, "franquicia sola = saga"],
  // 8 dic 2026 · «iron man uno» daba 6 recomendaciones sin sentido: número de parte → esa parte de la saga
  [["iron man uno", "quiero ver iron man 1", "ponme iron man uno", "la primera de harry potter", "quiero ver la primera de harry potter", "el hombre de hierro uno"], r => r.title && r.part === 1 && r.partBase, "parte 1"],
  [["shrek 2", "quiero ver shrek dos", "la segunda de shrek", "el padrino dos", "volver al futuro 2", "quiero ver volver al futuro dos"], r => r.title && r.part === 2 && r.partBase, "parte 2"],
  [["toy story tres", "toy story 3", "quiero ver la tercera de toy story", "toy story parte 3"], r => r.title && r.part === 3 && /toy story/.test(r.partBase), "parte 3"],
  [["rapidos y furiosos 7", "rapidos y furiosos siete"], r => r.title && r.part === 7, "parte 7"],
  [["quiero ver 300", "apollo 13", "quiero ver avengers doomsday"], r => r.title && !r.part, "número que es título"],
  [["top 1 de peru", "pon la 2", "pon la segunda", "de que trata la segunda"], r => !r.part, "no es número de parte"],
  // Títulos conocidos que chocan con temas («el rey león» ≠ animales, «karate kid» ≠ acción, «friends» ≠ con amigos)
  [["el rey leon", "quiero ver el rey leon", "tiburon", "ponme tiburon", "karate kid", "friends", "quiero ver friends", "el juego del calamar", "la casa de papel", "up",
    "el aro", "la llorona", "el libro de la selva", "el gato con botas", "el club de la pelea", "son como niños", "esposa de mentira", "el diario de una pasion",
    "dragon ball", "la rosa de guadalupe", "el planeta del tesoro", "el juego del miedo", "quiero ver la momia", "el rey leon del 2019"], r => r.title && r.q && !r.topic && !r.mood && !r.who && !r.saga, "título conocido"],
  [["quiero ver algo con mis amigos", "una para ver con mi novia", "algo para ver con mi familia"], r => r.who && !r.title, "con quién ≠ título"],
  [["olvida lo que aprendiste", "borra lo que has aprendido"], r => r.app && r.app.a === "forget", "olvidar lo aprendido"],
  // Pruebas reales 8 dic (noche): «las películas de Rambo/Scream» = la saga; el dictado parte «películas» en «licas»
  [["quiero ver las peliculas de rambo", "quiero ver la las peliculas de rambo", "quiero ver las licas de rambo", "las peliculas de scream", "quiero ver las pelis de rocky"], r => r.saga && r.title, "las películas de X = saga"],
  // Pedidos educados: «quisiera que abras…», «¿me podrías poner…?»
  [["quisiera que abras toy story uno", "quiero que me pongas toy story 1", "podrias poner toy story uno", "me podrias abrir toy story uno"], r => r.title && r.part === 1 && r.partBase === "toy story", "pedido educado + parte"],
  [["quisiera que me recomiendes algo", "me podrias recomendar algo"], r => r.all && !r.title, "pedido educado de recomendación"]
];
APPC.forEach(([ph, chk, label]) => add(ph, "kind", chk, label));
const fail3 = [];
for (const [t, step, check, label] of CASES) { const r = parse(t, step); if (!check(r)) fail3.push(label + " · «" + t + "» → " + JSON.stringify(r)); }
console.log("TatoCine IA (con órdenes de la app):", CASES.length, "frases ·", CASES.length - fail3.length, "entendidas");
if (fail3.length) { const g = {}; fail3.forEach(f => { const k = f.split(" · «")[0]; (g[k] = g[k] || []).push(f); }); Object.keys(g).forEach(k => console.log(g[k].length, g[k][0])); }
assert.strictEqual(fail3.length, 0, fail3.length + " frases mal entendidas");
// Paciencia al escuchar: lo incompleto NO se responde todavía (la IA sigue escuchando)
const INC = ["hola vos eemmm", "hola", "oye", "eemm", "quiero ver una de", "ponme una pelicula de", "buenas tardes este", "quiero ver algo con", "mmm"];
const COMP = ["hola vos ponme una de terror", "quiero ver titanic", "algo de risa", "si", "no", "la segunda", "ponme una pelicula de accion", "gracias"];
const badInc = INC.filter(t => !IA.incomplete(t)).concat(COMP.filter(t => IA.incomplete(t)));
console.log("Paciencia al escuchar:", INC.length + COMP.length, "casos ·", badInc.length ? "FALLAN " + badInc.join(" | ") : "ok");
assert.strictEqual(badInc.length, 0);

// 8 dic 2026 · Descubrimiento (ideas del Cinema Intelligence Engine, en ES5): similares, décadas, clásicos, joyas, corto, pensar, saga de fin de semana
const CINE = [
  ["algo parecido a interstellar", r => r.similar === "interstellar"],
  ["series parecidas a breaking bad", r => r.similar === "breaking bad" && r.kind === "tv"],
  ["una pelicula como titanic", r => r.similar === "titanic"],
  ["pon algo parecido a esa por favor", r => !r.similar],
  ["como se llama la pelicula del barco", r => !r.similar],
  ["peliculas de terror de los 90", r => r.mood === "horror" && r.since === 1990 && r.until === 1999 && r.time == null],
  ["una comedia de los 80", r => r.mood === "fun" && r.since === 1980],
  ["peliculas de los 2000", r => r.since === 2000 && r.until === 2009],
  ["una de terror del 2010", r => r.year === 2010 && !r.since],
  ["peliculas antiguas que valgan la pena", r => r.disc === "classic"],
  ["algo que casi nadie conozca", r => r.disc === "gems"],
  ["algo corto para antes de dormir", r => r.time === 90 && (r.avoid || []).indexOf("horror") >= 0],
  ["quiero algo que me haga pensar", r => r.mood === "suspense"],
  ["peliculas con giros inesperados", r => r.mood === "suspense"],
  ["una saga para ver el fin de semana", r => r.weekend],
  ["quiero ver la saga de harry potter", r => r.saga && !r.weekend],
  ["algo nostalgico", r => r.since === 1980 && r.until === 2005],
  ["una de 90 minutos", r => r.time === 90 && !r.title],
  ["quiero ver la lica de un maje que es narco y mata a todos en miami", r => r.desc && r.desc.plot],
  ["quiero ver las de robert de niro", r => r.saga === "robert de niro"]
];
const badCine = CINE.filter(([t, ok]) => !ok(parse(t, "kind")));
console.log("Descubrimiento:", CINE.length, "casos ·", badCine.length ? "FALLAN " + badCine.map(([t]) => t + " → " + JSON.stringify(parse(t, "kind"))).join(" | ") : "ok");
assert.strictEqual(badCine.length, 0);
// 8 dic 2026 (prueba real: «Quién es tu creador» buscaba la película «Pollock: La vida de un creador»)
["Quién es tu creador", "quien te creo", "quienes te crearon", "quien es tu papa", "quien es el creador de tatocine"].forEach(t => { const r = parse(t, "kind"); assert.ok(r.app && r.app.k === "creator", t + " → " + JSON.stringify(r)); });
console.log("Creador: 5 casos · ok");
// 8 dic 2026 (prueba real: «Ya me conoce Tosin» durante una pregunta → «no le entendí»)
["ya me conoces", "Ya me conoce Tosin", "sabes quien soy", "te acuerdas de mi"].forEach(t => { const r = parse(t, "done"); assert.ok(r.know, t + " → " + JSON.stringify(r)); });
console.log("Me conoces: 4 casos · ok");
// 8 dic 2026 (prueba real: «quiero ver It», «la más reciente de It» no encontraban It (Eso), Capítulo dos ni Bienvenidos a Derry)
[["quiero ver It", r => r.universe === "it" && !r.which], ["la mas reciente de It", r => r.universe === "it" && r.which === "last"],
 ["quiero ver it capitulo dos", r => r.pick && r.pick.id === 474350], ["quiero ver welcome to derry", r => r.pick && r.pick.id === 200875],
 ["las peliculas de it", r => r.universe === "it"], ["quiero ver la primera de it", r => r.which === "first"]].forEach(([t, ok]) => assert.ok(ok(parse(t, "kind")), t + " → " + JSON.stringify(parse(t, "kind"))));
console.log("It: 6 casos · ok");
// 8 dic 2026 · perfil de cinéfilo (sin confundirse con «recomiéndame algo según mis gustos»)
["dame mi perfil de como soy", "como soy segun mis peliculas", "dame mi perfil como cinefilo", "dime como soy cinefilo", "soy cinefilo", "dame el resumen de lo que he visto", "cuantos minutos he visto", "que es lo que mas veo"].forEach(t => { const r = parse(t, "kind"); assert.ok(r.jarvis && r.jarvis.id === "cinefilo", t + " → " + JSON.stringify(r)); });
["recomiendame algo segun mis gustos", "algo diferente a lo que he visto", "quiero ver it"].forEach(t => { const r = parse(t, "kind"); assert.ok(!(r.jarvis && r.jarvis.id === "cinefilo"), t + " → " + JSON.stringify(r)); });
console.log("Cinéfilo: 11 casos · ok");
// 8 dic 2026 · listas armadas por la IA
[["si gracias me podrias armar una lista para ver mas tarde llamada navidad y añadir los 5 clásicos de navidad más vistos en la historia", { n: 5, name: "Navidad", holi: 0 }],
 ["me puedes crear una playlist de navidad?", { holi: 0 }], ["puedes hacerme un maraton de peliculas navideñas?", { holi: 0 }],
 ["puedes ayudarme a crear una playlist para ver en año nuevo con toda mi familia?", { holi: 1, family: true, kids: null }],
 ["me armas una lista de terror de los 80", { gen: 1 }], ["puedes hacer una playlist de comedias", { gen: 0 }], ["hazme una lista de navidad para ver con mis hijos", { kids: true }],
 ["agrega 5 comedias a ver más tarde, arma la lista", { later: true, n: 5, gen: 0 }], ["me armas una lista", { holi: null }]
].forEach(([t, w]) => { const r = parse(t, "kind"); assert.ok(r.playlist, t + " → " + JSON.stringify(r)); Object.keys(w).forEach(k => assert.deepStrictEqual(r.playlist[k] === undefined ? null : r.playlist[k], w[k], t + " · " + k + " → " + JSON.stringify(r.playlist))); });
["agrega a la lista general", "abre mis listas", "quiero ver navidad", "recomiendame una pelicula de terror"].forEach(t => { const r = parse(t, "kind"); assert.ok(!r.playlist, t + " → " + JSON.stringify(r)); });
console.log("Listas IA: 13 casos · ok");

// 9 dic 2026 · «Analizar con la IA»: frases que piden analizar un título (y el título que se extrae) y frases que NO lo son
[["analiza interstellar", "interstellar"], ["analizame la pelicula el padrino", "el padrino"], ["¿vale la pena ver la serie Dark?", "dark"], ["que opinas de shrek", "shrek"],
 ["hazme un analisis de toy story por favor", "toy story"], ["oye tatocine analiza breaking bad", "breaking bad"], ["analyze the movie inception", "inception"], ["what do you think about friends", "friends"],
 ["analiza", ""], ["hazme un análisis", ""], ["is it worth watching dune", "dune"]
].forEach(([t, want]) => { const r = IA.analyzeIntent(t); assert.strictEqual(r, want, t + " → " + JSON.stringify(r)); });
["quiero ver interstellar", "recomiendame una comedia", "pon shrek", "una pelicula de analistas", "haz una lista de terror"].forEach(t => assert.strictEqual(IA.analyzeIntent(t), null, t));
console.log("Analizar con IA: 16 casos · ok");

// 23 dic 2026 · Banco nuevo de frases reales que se entendían mal (medido antes: 19 de 60 mal; ahora todas estas bien)
const nuevas = [
  ["anime que no sea para niños", { kind: "anime", kids: undefined }], ["algo de navidad para toda la familia", { topic: "christmas", who: "family", saga: undefined }],
  ["algo de ciencia ficcion con viajes en el tiempo", { topic: "timetravel" }], ["un documental de viajes", { kind: "doc", topic: "travel" }], ["una comedia romantica que no sea cursi", { mood: "fun", mood2: "romance", avoid: undefined }],
  ["peliculas de zombies que no sean de terror", { topic: "zombies", kind: "movie" }], ["una de zombis", { topic: "zombies" }], ["una de robos a bancos", { topic: "heist" }], ["peliculas basadas en hechos reales", { topic: "truestory" }],
  ["series de medicos", { kind: "tv", topic: "doctors" }], ["peliculas de abogados", { topic: "lawyers" }], ["peliculas coreanas de venganza", { lang: "ko", topic: "revenge" }], ["una serie corta que se termine en un fin de semana", { kind: "tv", q: undefined }],
  ["que estrenos hay esta semana", { year: new Date().getFullYear(), q: undefined }], ["que hay de nuevo", { year: new Date().getFullYear(), cmd: undefined }], ["las mejores de 2024", { disc: "top", year: 2024, q: undefined }],
  ["la mejor pelicula de la historia", { disc: "top", q: undefined }], ["peliculas ganadoras del oscar", { disc: "top", q: undefined }], ["similar a stranger things pero mas viejo", { similar: "stranger things" }], ["movies like inception", { similar: "inception" }],
  ["la del payaso que se come niños", { universe: "it" }], ["peli para una primera cita", { who: "couple", mood: "romance" }], ["algo para ver con mi abuelita", { who: "family" }], ["i want something scary but not gory", { mood: "horror", avoid: undefined }],
  // lo que NO debe cambiar
  ["algo para niños", { kids: true }], ["una pelicula para niños", { kids: true }], ["nada de terror", { avoid: ["horror"], mood: undefined }], ["quiero algo de viajes", { topic: "travel" }]
];
nuevas.forEach(([t, w]) => { const r = parse(t, "kind"); Object.keys(w).forEach(k => assert.deepStrictEqual(r[k] == null ? undefined : r[k], w[k], t + " · " + k + " → " + JSON.stringify(r))); });
[["la del barco que se hunde", 597], ["la del tipo que ve gente muerta", 745]].forEach(([t, id]) => assert.strictEqual(parse(t, "kind").pick.id, id, t));
["piratas del caribe", "el pianista", "que paso ayer", "la mafia del amor", "yo robot", "prision break"].forEach(t => { const r = parse(t, "kind"); assert.ok(r.q || r.saga || r.topic, t + " → " + JSON.stringify(r)); console.log("  ", t, JSON.stringify({ q: r.q, topic: r.topic, saga: r.saga })); });
console.log("Banco nuevo: " + (nuevas.length + 2) + " casos · ok");

// 23 dic 2026 · Voz de hombre o de mujer: respuesta a la pregunta (true) y cambio en cualquier momento (false)
[["mujer", true, "f"], ["la de mujer por favor", true, "f"], ["quiero la voz de hombre", true, "m"], ["femenina", true, "f"], ["woman", true, "f"], ["a woman's voice please", true, "f"], ["a man's voice", true, "m"], ["hombre o mujer", true, "?"],
 ["la mujer maravilla", true, null], ["mujer bonita", true, null], ["wonder woman", true, null], ["iron man", true, null], ["una de terror", true, null],
 ["cambia la voz", false, "?"], ["change the voice", false, "?"], ["pon voz de mujer", false, "f"], ["quiero que hables con voz de mujer", false, "f"], ["quiero la voz de hombre", false, "m"], ["use a female voice", false, "f"],
 ["pon la voz", false, null], ["quiero ver la voz", false, null], ["mujer", false, null], ["una pelicula de una mujer con voz de hombre", false, null]
].forEach(([t, bare, want]) => assert.strictEqual(IA.vozQuery(t, bare), want, t));
console.log("Voz de hombre o mujer: 23 casos · ok");
