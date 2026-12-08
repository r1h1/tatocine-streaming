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
  // 7 dic 2026 (prueba real con una señora: «tarda un mundo»): solo dos preguntas como máximo, formato y tema/género.
  // Tiempo, compañía y qué evitar se usan si se dicen solos («de una hora», «con mi esposo», «sin porno»), sin preguntarlos.
  var STEPS = ["kind", "mood"];

  // ---- Palabras clave (sin acentos, en minúsculas). Solo esto entiende. ----
  var KW = {
    mood: {
      suspense: ["suspenso", "suspense", "misterio", "intriga", "thriller", "tension", "mystery", "tense"],
      fun: ["diversion", "divertida", "divertido", "comedia", "reir", "reirme", "reirnos", "risa", "risas", "gracioso", "graciosa", "chistosa", "fun", "funny", "comedy", "laugh"],
      adrenaline: ["adrenalina", "accion", "aventura", "emocion", "emocionante", "pelea", "action", "adventure", "adrenaline", "exciting"],
      romance: ["romance", "romantica", "romantico", "amor", "love", "romantic"],
      fantasy: ["fantasia", "magia", "ciencia ficcion", "scifi", "sci fi", "espacio", "ficcion", "fantasy", "magic", "science fiction", "space"],
      drama: ["drama", "llorar", "triste", "emotiva", "emotivo", "cry", "sad", "emotional"],
      horror: ["terror", "miedo", "horror", "sustos", "susto", "scary", "de miedo", "spooky", "asustar", "asustarme"]
    },
    time: [
      [["mas de dos horas", "mas de 2 horas", "mas de 120", "toda la noche", "sin prisa", "mucho tiempo", "over two hours", "more than two hours", "all night", "plenty of time"], "120+"],
      [["hora y media", "90", "noventa", "an hour and a half", "ninety"], 90],
      [["dos horas", "2 horas", "120", "ciento veinte", "two hours"], 120],
      [["media hora", "30", "treinta", "poco tiempo", "rapido", "rapida", "half an hour", "thirty", "little time", "quick"], 30],
      [["una hora", "1 hora", "60", "sesenta", "an hour", "one hour", "sixty"], 60]
    ],
    who: {
      solo: ["sola", "yo solo", "yo sola", "estoy solo", "estoy sola", "solito", "solita", "con nadie", "alone", "by myself", "just me"],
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

  /* 7 dic 2026 · Intenciones de una conversación real (pruebas con usuarios: «jaja hola», «cómo así, no entiendo», «no sirves»,
   * «elige tú», «no sé qué ver, ¿qué me recomiendas?»). Cubiertas con ~5000 frases en tests/ia-cases.test.js. */
  var KIND = {
    movie: ["pelicula", "peliculas", "peli", "pelis", "pelicul", "film", "filme", "films", "movie", "movies", "largometraje", "cine", "peliculita"],
    tv: ["serie", "series", "seriado", "seriecita", "temporada", "temporadas", "capitulo", "capitulos", "episodio", "episodios", "show", "shows", "novela", "novelas", "telenovela", "telenovelas", "dorama", "doramas", "kdrama", "k drama", "sitcom", "miniserie", "tv show", "tv series", "season", "episodes", "maratonear", "maraton", "binge"],
    doc: ["documental", "documentales", "docu", "docus", "docuserie", "docuseries", "documentary", "documentaries", "true crime", "basada en hechos reales", "hechos reales", "historia real", "real story"],
    anime: ["anime", "animes", "manga", "otaku", "ghibli", "japones animado", "animacion japonesa", "shonen", "isekai"],
    animation: ["animada", "animadas", "animado", "animados", "animacion", "caricatura", "caricaturas", "dibujos animados", "dibujos", "pixar", "disney", "cartoon", "cartoons", "animated", "animation"]
  };
  var INTENT = {
    all: ["sorprendeme", "sorprendenos", "sorpresa", "al azar", "random", "recomiendame", "recomiendanos", "recomienda", "que me recomiendas", "que recomiendas", "que nos recomiendas", "que me sugieres", "sugiereme", "sugiere",
      "que debo ver", "que deberia ver", "que debería ver", "que veo", "que vemos", "que puedo ver", "que podemos ver", "que miro", "que piensas tu", "que opinas tu", "que me aconsejas", "aconsejame",
      "elige por mi", "elije por mi", "escoge por mi", "decide por mi", "elige por nosotros", "decide por nosotros", "elige todo", "elije todo", "decide todo", "escoge todo", "tu elige todo", "tu decide todo",
      "dame algo", "dame una", "ponme algo", "pon algo", "ponme una", "algo bueno", "algo chido", "algo padre", "algo interesante", "lo mejor", "lo que tu veas", "lo que tu verias", "lo que te guste",
      "no se que ver", "no se que quiero ver", "no se que mirar", "no tengo idea de que ver", "ni idea de que ver", "no se que poner", "no sabemos que ver", "no se me ocurre", "estoy aburrido", "estoy aburrida", "aburrido", "aburrida",
      "basado en mis gustos", "basada en mis gustos", "basado en lo que me gusta", "segun mis gustos", "en base a mis gustos", "con base en mis gustos", "de acuerdo a mis gustos", "mis gustos", "lo que me gusta", "lo que me suele gustar", "lo que yo veo", "segun lo que veo", "segun lo que he visto", "parecido a lo que veo", "como lo que veo", "mi estilo", "a mi gusto",
      "hazlo tu", "tu hazlo", "haz tu", "hazlo", "encargate tu", "te lo dejo a ti", "te lo dejo", "confio en ti", "lo dejo en tus manos", "tu sabes", "tu sabras", "sorprendeme tu", "elige algo", "escoge algo", "busca algo", "buscame algo", "encuentrame algo", "algo para mi", "algo para ver",
      "based on my taste", "based on my tastes", "based on what i like", "my taste", "what i like", "you do it", "do it for me", "do it yourself", "find me something", "something for me", "i trust you", "leave it to you",
      "surprise me", "recommend", "recommend me", "what should i watch", "what should we watch", "what do you recommend", "suggest something", "suggest", "pick for me", "choose for me", "decide for me", "anything good", "i dont know what to watch", "im bored", "bored", "you pick everything", "dealers choice"],
    step: ["elige tu", "elije tu", "elegi vos", "escoge tu", "escojes tu", "decide tu", "decides tu", "tu elige", "tu elije", "tu escoge", "tu decide", "tu decides", "tu dime", "dime tu", "elige", "elije", "escoge", "decide", "como tu quieras", "como quieras", "lo que tu quieras", "lo que quieras", "lo que sea", "lo que gustes",
      "cualquiera", "cualquier cosa", "cualquier", "me da igual", "da igual", "me es igual", "igual", "no importa", "no me importa", "importa poco", "sin preferencia", "ninguna preferencia", "no tengo preferencia", "todas", "todos", "ambas", "ambos", "las dos", "los dos", "de todo", "lo que haya",
      "no se", "nose", "ni idea", "no tengo idea", "no estoy seguro", "no estoy segura", "quien sabe", "no lo se", "no sabria", "no sabria decir", "tal vez", "quiza", "puede ser", "x", "equis",
      "you choose", "you pick", "you decide", "your choice", "your call", "up to you", "whatever", "anything", "any", "either", "both", "i dont know", "idk", "dont know", "no idea", "not sure", "doesnt matter", "dont care", "i dont mind", "no preference", "dunno"],
    greet: ["hola", "holi", "holis", "holaa", "olaa", "ola", "buenas", "buen dia", "buenos dias", "buenas tardes", "buenas noches", "hey", "hi", "hello", "hallo", "que tal", "que onda", "que hubo", "quiubo", "quihubo", "saludos", "que pex", "que pedo", "como estas", "como vas", "como te va", "sup", "whats up", "how are you", "good morning", "good evening", "alo", "aló", "oye", "oiga"],
    laugh: ["ja", "jaja", "jajaja", "jajajaja", "je", "jeje", "jejeje", "ji", "jiji", "ha", "haha", "hahaha", "xd", "xdd", "xddd", "lol", "lmao", "jsjs", "jsjsjs", "kk", "kkk"],
    confused: ["no entiendo", "no entendi", "no te entiendo", "no comprendo", "no capto", "a que te refieres", "que quieres decir", "como asi", "como que", "que significa", "que es eso", "que es ambiente", "explicame", "explica", "explicate", "que opciones", "cuales opciones", "que opciones hay", "que puedo elegir", "que puedo decir", "que digo", "que te digo",
      "ayuda", "ayudame", "como funciona", "como funcionas", "que hago", "que tengo que hacer", "que necesito", "que necesitas", "que me preguntas", "que preguntas", "no se a que te refieres", "a que te refieres con", "que es lo que", "que pregunta", "que dijiste", "otra vez que",
      "what do you mean", "i dont understand", "dont understand", "explain", "help", "what options", "confused", "im confused", "sorry what", "what are you asking"],
    confusedSolo: ["que", "como", "eh", "ah", "mande", "perdon", "repite", "cual", "cuales", "what", "huh", "pardon", "which", "ambiente", "mood", "genero", "formato"],
    insult: ["no sirves", "no sirve", "no sirves para nada", "no sirve para nada", "inutil", "inutiles", "tonta", "tonto", "estupida", "estupido", "idiota", "imbecil", "mensa", "menso", "babosa", "baboso", "pendeja", "pendejo", "boba", "bobo", "mala", "malisima", "pesima", "basura", "porqueria", "horrible", "que mal", "que mala", "no funcionas", "no funciona", "no me entiendes", "nunca entiendes", "me caes mal", "callate", "fastidio", "que fastidio", "aburres", "lenta", "torpe", "bruta",
      "useless", "stupid", "dumb", "idiot", "you suck", "sucks", "trash", "garbage", "terrible", "worthless", "shut up", "bad bot", "you are bad", "annoying"],
    thanks: ["gracias", "muchas gracias", "mil gracias", "te agradezco", "genial", "perfecto", "excelente", "chido", "padre", "buenisimo", "me encanta", "thank you", "thanks", "thx", "great", "awesome", "perfect", "cool", "nice"]
  };
  /** Clasifica intenciones de conversación (no las de contenido): todo / paso / saludo / risa / confusión / insulto / gracias. */
  function intents(t) {
    var o = {}, words = t.trim().split(" ");
    if (has(t, INTENT.all)) o.all = true;
    if (has(t, INTENT.step)) o.delegate = true;
    if (has(t, INTENT.greet)) o.greet = true;
    if (words.length && words.every(function (w) { return INTENT.laugh.indexOf(w) >= 0 || /^(j+[aeiou]+)+j*$|^(h+a+)+h*$|^x+d+$|^(js)+j*$/.test(w) || INTENT.greet.indexOf(w) >= 0; })) o.laugh = true;
    else if (words.some(function (w) { return /^(ja){2,}|^(je){2,}|^x+d+$|^(ha){2,}/.test(w); })) o.laugh = true;
    if (has(t, INTENT.confused)) o.confused = true;
    else {
      var FILL = ["es", "eso", "el", "la", "de", "dices", "is", "that", "the", "oye", "mmm", "mm", "pues", "bueno", "verdad", "a", "ver", "este", "hola", "ok", "okay", "por", "favor", "porfa", "pls", "please", "ya", "gracias", "jaja", "ja", "y", "o", "sea", "osea", "pero", "entonces", "dime", "eh"];
      var core = words.filter(function (w) { return FILL.indexOf(w) < 0; });
      if (core.length && core.length <= 2 && core.every(function (w) { return INTENT.confusedSolo.indexOf(w) >= 0; })) o.confused = true;
    }
    if (has(t, INTENT.insult)) o.insult = true;
    if (has(t, INTENT.thanks)) o.thanks = true;
    return o;
  }

  function norm(s) {
    var t = String(s || "").toLowerCase(); if (t.normalize) t = t.normalize("NFD");   // Chromium < 34 no tiene normalize
    return " " + t.replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ+ ]/g, " ").replace(/\s+/g, " ").trim() + " ";
  }
  function has(t, words) { for (var i = 0; i < words.length; i++) if (t.indexOf(" " + words[i] + " ") >= 0) return words[i]; return ""; }
  function pickMap(t, map) { var keys = Object.keys(map); for (var i = 0; i < keys.length; i++) if (has(t, map[keys[i]])) return keys[i]; return null; }

  // Raíces: una palabra cuenta si empieza con alguna («romanticismo», «comedias», «enamorarme»…). Así se le puede hablar natural.
  var STEM = {
    mood: {
      suspense: ["suspens", "misteri", "intrig", "thrill", "tension", "mister", "detectiv", "asesin", "crimen", "policiac", "giro", "psicolog", "investigac", "mystery"],
      fun: ["comedi", "comed", "divert", "gracios", "chistos", "humor", "risa", "reirm", "reirn", "reir", "carcaj", "chiste", "funny", "laugh", "hilari", "ligera", "liviana", "relaj", "alegr", "feliz", "happy", "chill"],
      adrenaline: ["accion", "aventur", "emocionant", "pelea", "adrenalin", "action", "adventur", "exciting", "balaz", "disparo", "explosi", "persecuc", "superhero", "heroe", "marvel", "artes marcial", "karate", "kung"],
      romance: ["romant", "romanc", "enamor", "amoros", "love", "cursi", "pastel", "san valentin", "besos"],
      fantasy: ["fantas", "magi", "ficcion", "espacial", "scifi", "magic", "dragon", "extraterr", "alien", "futur", "robot", "galax", "hechic", "brujas", "elfo"],
      drama: ["drama", "dramat", "llor", "trist", "emotiv", "sad"],
      horror: ["terror", "terrorif", "mied", "horror", "sust", "scary", "spooky", "asust", "paranormal", "zombi", "fantasm"]
    },
    avoid: {
      horror: ["terror", "mied", "horror", "sust", "scary", "spooky"],
      romance: ["romant", "romanc", "cursi"],
      animation: ["animad", "animac", "caricatur", "dibujo", "cartoon", "animat"],
      war: ["belic", "guerra", "war"],
      crime: ["crimen", "crimin", "polic", "violen", "crime"],
      // 7 dic 2026: «quiero evitar porno o pornografía» no se entendía
      adult: ["porno", "pornogra", "porn", "sexo", "sexual", "sexy", "desnud", "erotic", "xxx", "adult", "obscen", "vulgar", "groser", "nudity", "nude"]
    }
  };
  /* 7 dic 2026 · Temas («un documental de cómo hacer un pie», «algo de dinosaurios»): se buscan por palabras clave de TMDB
   * (WIZARD_TOPICS en discover-wizard.js). Palabras completas: «pie» no debe saltar con «piensas». */
  var TOPIC = {
    cooking: /\b(cocin\w*|recetas?|pasteles?|pastelito\w*|pays?|pie|pies|postres?|reposter\w*|hornea\w*|horno|comidas?|chefs?|gastronom\w*|panader\w*|pizzas?|tortas?|galletas?|cupcakes?|chocolate\w*|cook\w*|bak\w*|food|recipes?|cakes?)\b/,
    nature: /\b(naturalez\w*|selvas?|bosques?|planeta tierra|oceanos?|mares|monta(n|ñ)as?|nature|oceans?|planet earth|wildlife)\b/,
    dinosaurs: /\b(dinosaurio\w*|dinos|jurasic\w*|t rex|dinosaurs?|jurassic)\b/,
    animals: /\b(animal\w*|perr\w*|gat[oi]\w*|caball\w*|tiburon\w*|leon\w*|elefante\w*|dinosaurio\w*|ballenas?|aves|pajaros?|dogs?|cats?|horses?|sharks?|dinosaurs?|whales?|birds?)\b/,
    music: /\b(musica\w*|musical\w*|cantantes?|conciertos?|rockeros?|music\w*|singers?|concerts?)\b/,
    sports: /\b(deporte\w*|deportiv\w*|futbol\w*|soccer|beisbol|basquet\w*|baloncesto|boxeo|boxeador\w*|lucha libre|olimpi\w*|atletas?|sports?|football|boxing|basketball|baseball)\b/,
    history: /\b(historia de (la|los|las|el|un|una)|historic\w*|egipt\w*|imperio\w*|romanos|mayas|aztecas|antigua roma|history|historical|ancient)\b/,
    ww2: /\b(segunda guerra mundial|nazis?|hitler|world war (ii|2|two))\b/,
    space: /\b(espacio exterior|universo|astronom\w*|nasa|astronaut\w*|cosmos|planetas|outer space|universe)\b/,
    science: /\b(ciencias?(?! ficcion)|cientific\w*|science(?! fiction)|scientific)\b/,
    travel: /\b(viaj\w*|turismo|turistic\w*|travel\w*|trips?)\b/,
    cars: /\b(autos?|carros?|coches?|motos?|formula 1|formula uno|carreras de autos|cars?|racing)\b/,
    tech: /\b(tecnologia\w*|computadora\w*|inteligencia artificial|internet|hackers?|technology|computers?)\b/,
    fashion: /\b(moda|pasarela|fashion)\b/,
    art: /\b(arte|artistas? plastic\w*|pintura|pintor\w*|museos?|painting|painters?)\b/,
    faith: /\b(religion\w*|religios\w*|dios|biblia|biblic\w*|jesus|cristo|cristian\w*|catolic\w*|christian\w*|bible|god|faith)\b/,
    health: /\b(salud|saludable|dietas?|nutricion|ejercicio|fitness|health|healthy)\b/,
    dance: /\b(baile\w*|bailar\w*|danza\w*|dance\w*|dancing)\b/,
    christmas: /\b(navidad\w*|navidenas?|navidenos?|christmas)\b/,
    politics: /\b(politic\w*|economia|economic\w*|politics|economy)\b/
  };
  function topicOf(t, words, negated) {
    var ks = Object.keys(TOPIC);
    for (var i = 0; i < ks.length; i++) {
      var m = t.match(TOPIC[ks[i]]); if (!m) continue;
      var wi = words.indexOf(m[0].split(" ")[0]);
      if (wi >= 0 && negated[wi]) continue;
      return ks[i];
    }
    return null;
  }
  // Algo concreto que no está en ninguna lista («una película de Harry Potter», «un documental sobre Selena»): se busca por nombre
  var QSTOP = ("un una uno unos unas el la los las lo de del al que q como cómo hacer hace hacen se sobre acerca trate hable hablen relacionado relacionada con por favor porfa " +
    "para ver mirar quiero queria quisiera me mi mis nos y o u e a en algo alguna alguno esta este eso esa sea pues bueno oye hola gracias tipo onda cosa cosas tema temas " +
    "about of the a an some something with on watch want like please i me my show tal vez tambien muy mas bien").split(" ");
  function freeQuery(t, words) {
    var m = t.match(/ (de|del|sobre|acerca de|que trate de|que trate sobre|que hable de|relacionad[oa] con|about|on) (.+)$/);
    if (!m) return null;
    var w = m[2].trim().split(" ").filter(function (x) {
      if (QSTOP.indexOf(x) >= 0 || NEG.indexOf(x) >= 0 || NUMW[x] || /^\d+$/.test(x)) return false;
      for (var k in KIND) if (KIND[k].indexOf(x) >= 0) return false;
      for (var g in STEM.mood) if (stemHit(x, STEM.mood[g])) return false;
      return !/^(min|mins|minutos?|horas?|horitas?|hours?|pareja|familia|amigos|novi[oa]|espos[oa]|hijos|ninos|solo|sola)$/.test(x);
    });
    return w.length && w.length <= 4 && w.join("").length >= 3 ? w.join(" ") : null;
  }
  var NEG = ["sin", "evita", "evitar", "evitemos", "menos", "without", "ni", "odio", "nada", "no", "avoid", "except"];
  function stemHit(word, stems) { for (var i = 0; i < stems.length; i++) if (word.indexOf(stems[i]) === 0) return true; return false; }
  /** Claves de `map` que aparecen en `words`, en el orden en que se dicen. */
  function stemKeys(words, map, skip) {
    var found = [];
    words.forEach(function (w, i) {
      if (skip && skip[i]) return;
      Object.keys(map).forEach(function (k) { if (found.indexOf(k) < 0 && stemHit(w, map[k])) found.push(k); });
    });
    return found;
  }

  /** Interpreta una frase dicha con naturalidad («hoy no sé qué ver, tengo ganas de comedia y algo romántico, como de una hora»):
   *  saca ánimo (hasta dos), tiempo, compañía y qué evitar, aunque vengan juntos y con relleno. */
  // 7 dic 2026 · cualquier cantidad («nueve minutos», «45 min», «three hours», «una peli larga») → la opción más cercana
  var NUMW = { un: 1, uno: 1, una: 1, one: 1, a: 1, an: 1, dos: 2, two: 2, tres: 3, three: 3, cuatro: 4, four: 4, cinco: 5, five: 5, seis: 6, six: 6,
    siete: 7, seven: 7, ocho: 8, eight: 8, nueve: 9, nine: 9, diez: 10, ten: 10, quince: 15, fifteen: 15, veinte: 20, twenty: 20,
    cuarenta: 40, forty: 40, cincuenta: 50, fifty: 50, setenta: 70, seventy: 70, ochenta: 80, eighty: 80, cien: 100, hundred: 100 };
  function nearTime(min) { return min <= 45 ? 30 : min <= 75 ? 60 : min <= 105 ? 90 : min <= 135 ? 120 : "120+"; }
  function timeFrom(t, step) {
    var m = t.match(/ (\d+|[a-z]+) (min|mins|minuto|minutos|minute|minutes|hora|horas|horita|horitas|hour|hours|hr|hrs|h) /);
    if (m) { var n = /^\d+$/.test(m[1]) ? +m[1] : NUMW[m[1]]; if (n) return nearTime(/^(h|hr|hrs|hora|horas|horita|horitas|hour|hours)$/.test(m[2]) ? n * 60 : n); }
    if (step !== "time") return null;
    if (/ (larga|largo|larguita|long|longer|lengthy|epica|epic) /.test(t)) return "120+";
    if (/ (corta|corto|cortita|short|shorter|breve) /.test(t)) return 30;
    var b = t.match(/ (\d+) /); if (b) { var v = +b[1]; return v <= 4 ? nearTime(v * 60) : nearTime(v); }
    return null;
  }
  // El micrófono de Android a veces repite lo dicho («Phone please Phone please»): se queda una sola vez
  function dedupe(txt) {
    var w = txt.trim().split(/\s+/);
    for (var k = Math.floor(w.length / 2); k >= 1; k--) {
      if (w.length % k) continue;
      var head = w.slice(0, k).join(" ").toLowerCase(), rep = true;
      for (var j = k; j < w.length; j += k) if (w.slice(j, j + k).join(" ").toLowerCase() !== head) { rep = false; break; }
      if (rep && w.length > k) return w.slice(0, k).join(" ");
    }
    return txt.trim();
  }
  function parse(text, step) {
    var t = norm(text), out = {};
    var c = pickMap(t, KW.cmd);
    if (c === "restart" || c === "random" || c === "shorter") out.cmd = c;
    else if (c === "more" && step === "done") out.cmd = c;
    // «no sé qué ver» no es una negación de nada: se quita antes de buscar negaciones
    var t2 = t.replace(/ no (se|sabemos|tengo idea) (que|q) (ver|mirar) /g, " ").replace(/ no se /g, " ").replace(/ mi amor /g, " pareja ");
    var words = t2.trim().split(" ");
    // Palabras bajo una negación («sin terror», «nada de guerra», «no quiero algo de miedo»): hasta 4 palabras después
    var negated = {};
    var STOP = ["mejor", "pero", "sino", "y", "mas", "but", "rather", "instead", "and", "prefiero", "quiero"];   // la negación termina aquí
    words.forEach(function (w, i) { if (NEG.indexOf(w) >= 0) for (var j = i + 1; j <= i + 4 && j < words.length && STOP.indexOf(words[j]) < 0; j++) negated[j] = true; });
    var av = [];
    if (step === "avoid") av = stemKeys(words, STEM.avoid);
    else words.forEach(function (w, i) { if (negated[i]) Object.keys(STEM.avoid).forEach(function (k) { if (av.indexOf(k) < 0 && stemHit(w, STEM.avoid[k])) av.push(k); }); });
    if (av.length) out.avoid = av;
    else if (step === "avoid" && has(t, KW.none)) out.avoid = [];
    var moods = stemKeys(words, STEM.mood, step === "avoid" ? null : negated);
    if (!moods.length) { var m = pickMap(t2, KW.mood); if (m) moods = [m]; }
    moods = moods.filter(function (k) { return av.indexOf(k) < 0; });
    if (moods[0]) out.mood = moods[0];
    if (moods[1]) out.mood2 = moods[1];
    if (/ (no tengo|tengo) (mucho|tanto) tiempo /.test(t) && / no /.test(t)) out.time = 60;
    else if (/ (una horita|una hora nada mas|no mas de una hora) /.test(t)) out.time = 60;
    else for (var i = 0; i < KW.time.length; i++) if (has(t, KW.time[i][0])) { out.time = KW.time[i][1]; break; }
    if (out.time == null) out.time = timeFrom(t, step);
    var w = pickMap(t2, KW.who); if (w) out.who = w;
    // formato: película, serie, documental, anime o animación (en «evitar» las caricaturas son algo a evitar, no un formato)
    if (step !== "avoid") {
      var kd = null, ks = Object.keys(KIND);
      for (var kk = 0; kk < ks.length && !kd; kk++) {
        var hit = has(t2, KIND[ks[kk]]);
        if (hit) { var wi = words.indexOf(hit.split(" ")[0]); if (!(wi >= 0 && negated[wi])) kd = ks[kk]; }
      }
      if (kd === "animation" && (has(t2, KIND.anime) || / japones /.test(t2))) kd = "anime";
      if (kd) { out.kind = kd; if (out.avoid) { out.avoid = out.avoid.filter(function (a) { return !(a === "animation" && (kd === "anime" || kd === "animation")); }); if (!out.avoid.length) delete out.avoid; } }
    }
    if (out.mood === "horror" && out.avoid && out.avoid.indexOf("horror") >= 0) delete out.mood;
    var tp = topicOf(t2, words, negated);
    if (tp) { out.topic = tp; if (!/ (comedia|terror|suspenso|accion|romance|romantic[oa]|drama|miedo) /.test(t2)) { delete out.mood; delete out.mood2; } }   // el tema manda (sin «espacial» → ciencia ficción)
    else if (!out.mood && step !== "done") { var fq = freeQuery(t2, words); if (fq) out.q = fq; }
    var it = intents(t);
    Object.keys(it).forEach(function (k) { out[k] = it[k]; });
    // «elige» / «decide» sueltos pueden venir dentro de «elige por mí» (eso ya es todo) o de «quiero una comedia, elige tú la duración»
    return out;
  }

  // ---- Frases (texto) y audio pregrabado ----
  var SAY = {
    // 7 dic 2026: «¿Qué ambiente tienes?» confundía (prueba real): ahora pregunta formato y género con ejemplos
    hello: { es: "¡Hola! ¿Qué quieres ver? Dime algo como «una comedia» o «un documental de cocina».", en: "Hi! What do you want to watch? Say something like “a comedy” or “a cooking documentary”.", clip: "hola2" },
    kind: { es: "¿Qué quieres ver? ¿Película, serie, documental o anime?", en: "What do you want to watch? A movie, a series, a documentary or anime?", clip: "tipo" },
    mood: { es: "¿De qué tipo o de qué tema? Por ejemplo comedia, acción, cocina o naturaleza.", en: "What kind or what topic? For example comedy, action, cooking or nature.", clip: "genero" },
    time: { es: "¿Cuánto tiempo tienes? Si te da igual, dime «elige tú».", en: "How much time do you have? If you don't mind, just say “you choose”.", clip: "tiempo2" },
    who: { es: "¿Con quién vas a ver?", en: "Who are you watching with?", clip: "quien" },
    avoid: { es: "¿Algo que prefieras evitar?", en: "Anything you'd rather avoid?", clip: "evitar" },
    search: { es: "¡Va! Ya te busco.", en: "Okay! Looking now.", clip: "buscando" },
    results: { es: "Mira, te recomiendo esto.", en: "Here's what I recommend.", clip: "resultados" },
    more: { es: "Aquí van otras.", en: "Here are some others.", clip: "otra" },
    // 7 dic 2026 (pedido de Daniel): cuando no entiende o no oye, responde con calidez y en voz alta, en español neutro (antes: «Enfócate»).
    focus: { es: "Perdón, no te entendí.", en: "Sorry, I didn't get that.", clip: "perdona" },
    repeat: { es: "No te escuché. ¿Me repites?", en: "I didn't hear you. Say that again?", clip: "repite" },
    here: { es: "Aquí sigo. Toca el micrófono cuando quieras.", en: "I'm here. Tap the microphone whenever you want.", clip: "aqui" },
    greet: { es: "¡Hola! Qué gusto.", en: "Hi there!", clip: "saludo" },
    ex_kind: { es: "Dime si quieres película, serie, documental o anime. O di «elige tú» y yo escojo.", en: "Tell me if you want a movie, a series, a documentary or anime. Or say “you choose” and I'll pick.", clip: "exp-tipo" },
    ex_mood: { es: "Dime un género, como comedia o terror, o un tema, como cocina, animales o deportes. O di «elige tú».", en: "Tell me a genre, like comedy or horror, or a topic, like cooking, animals or sports. Or say “you choose”.", clip: "exp-genero" },
    ex_time: { es: "Dime cuánto tiempo tienes para ver, por ejemplo media hora, una hora o dos horas. Si no importa, dime «me da igual».", en: "Tell me how much time you have, for example half an hour, an hour or two hours. If it doesn't matter, say “I don't mind”.", clip: "exp-tiempo" },
    ex_who: { es: "Así elijo algo adecuado: dime si lo verás solo, en pareja, en familia o con amigos.", en: "That way I can pick something suitable: tell me if you'll watch alone, as a couple, with family or with friends.", clip: "exp-quien" },
    ex_avoid: { es: "Si hay algo que no te gusta, como el terror o la guerra, dímelo. Si no, dime «nada».", en: "If there's something you don't like, such as horror or war, tell me. If not, just say “nothing”.", clip: "exp-evitar" },
    ex_done: { es: "Puedes pedirme otras, algo más corto o empezar de nuevo.", en: "You can ask for others, something shorter, or to start over.", clip: "exp-fin" },
    sorry: { es: "Perdón, quiero ayudarte.", en: "Sorry, I want to help.", clip: "perdona2" },
    pick: { es: "Va, yo elijo.", en: "Okay, I'll choose.", clip: "elijo" },
    pickall: { es: "¡Va! Te elijo algo bueno.", en: "Okay! I'll pick something good.", clip: "todo" },
    kidsno: { es: "Eso no está en tu perfil, pero tengo cosas muy divertidas. Elige una opción.", en: "That isn't on your profile, but I have lots of fun things. Pick an option.", clip: "ninos" },
    noadult: { es: "Claro, nada de contenido para adultos.", en: "Sure, no adult content.", clip: "noadulto" },
    thanks: { es: "¡De nada! Que lo disfrutes.", en: "You're welcome! Enjoy.", clip: "denada" },
    empty: { es: "Mmm, con eso no encontré nada. ¿Probamos con otra cosa?", en: "Hmm, I found nothing with that. Shall we try something else?", clip: "nada2" }
  };
  var audio = null, speakTimer = 0, playToken = 0, clipURL = {}, sayWords = [], lastSpoke = 0, innerPause = false;
  function iaLang() { return typeof UI_LANG !== "undefined" && UI_LANG === "en" ? "en" : "es"; }
  /** 7 dic 2026 · Las frases se descargan al abrir: entre una y otra no hay espera (se sentía «pausada» y robótica). */
  function preloadClips() {
    if (!window.fetch || !window.URL || !URL.createObjectURL) return;
    var lang = iaLang();
    Object.keys(SAY).forEach(function (k) {
      var key = lang + "-" + SAY[k].clip; if (clipURL[key]) return;
      clipURL[key] = "sounds/ia/" + key + ".mp3";
      fetch(clipURL[key]).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) { if (b) clipURL[key] = URL.createObjectURL(b); }).catch(function () { });
    });
  }
  function speakingNow() { var o = document.querySelector("#tc-wizard-overlay .ia-orb"); return !!(o && o.classList.contains("speaking")); }
  function muted() { try { return localStorage.getItem(profileStorageKey(MUTE_KEY)) === "1"; } catch (e) { return false; } }
  function setSpeaking(on) { var o = document.querySelector("#tc-wizard-overlay .ia-orb"); if (o) o.classList.toggle("speaking", !!on); if (!on) lastSpoke = Date.now(); }
  function play(clips) {
    clips = clips.filter(Boolean);
    clearTimeout(speakTimer);
    if (!clips.length) return;
    if (muted()) { setSpeaking(true); speakTimer = setTimeout(function () { setSpeaking(false); }, 1100); return; }
    var lang = iaLang();
    var i = 0, my = ++playToken;                                        // solo el audio vigente puede marcar «terminó de hablar»
    function done() { if (my === playToken) setSpeaking(false); }
    (function next() {
      if (my !== playToken) return;
      if (i >= clips.length) { done(); return; }
      if (!audio) { audio = new Audio(); try { audio.setAttribute("playsinline", ""); audio.preload = "auto"; } catch (e) { } }
      innerPause = true; try { audio.pause(); } catch (e) { } innerPause = false;
      var key = lang + "-" + clips[i++];
      audio.src = clipURL[key] || "sounds/ia/" + key + ".mp3";
      // Android: si al abrir el micrófono el sistema pausa la voz, ya no se escucha mientras habla (se vuelve a turnos) y la voz sigue
      audio.onpause = function () {
        if (innerPause || my !== playToken || audio.ended || !(listening && rec)) return;
        try { localStorage.setItem("tatoIaNoBarge", "1"); } catch (e) { }
        rec.__discard = true; try { rec.abort(); } catch (e) { }
        var pp = audio.play(); if (pp && pp.catch) pp.catch(done);
      };      // 7 dic 2026: mismo elemento siempre (antes uno nuevo por frase y el iPhone callaba los errores)
      audio.onended = next;
      audio.onerror = done;
      setSpeaking(true);
      var p = audio.play();
      if (p && p.catch) p.catch(done);     // sin permiso de audio (autoplay) o reemplazado por otro: queda solo el texto
    })();
  }
  function stopAudio() { clearTimeout(speakTimer); playToken++; try { if (audio) audio.pause(); } catch (e) { } setSpeaking(false); }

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
      if (s === "kind" && (wizardState.mood != null || wizardState.topic || wizardState.q)) continue;   // ya dijo qué quiere: al grano
      if (s === "mood" && (wizardState.topic || wizardState.q)) continue;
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
    try { if (localStorage.getItem("tatoVoiceOff2") === "1") sr = false; } catch (e) { }
    // Brave trae la API de voz pero sin el servicio que reconoce (lo desactiva por privacidad): el micrófono se encendía 1 s y se apagaba. Ahí no se ofrece.
    try { if (navigator.brave) sr = false; } catch (e) { }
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
    sayWords = norm(keys.map(function (k) { return q(k); }).join(" ")).trim().split(" ");
    bubble("bot", txt);
    play(keys.map(function (k) { return SAY[k].clip; }));
  }
  function chip(label, value) { return '<button type="button" class="wiz-chip ia-chip" data-ia="chip" data-value="' + escapeHTML(String(value)) + '">' + escapeHTML(label) + "</button>"; }
  function renderChips() {
    var box = document.getElementById("ia-chips"); if (!box) return;
    var kids = kidsContext(), h = "";
    var pickMe = chip(L("Elige tú", "You choose"), step + ":any");
    if (step === "kind") {
      [["movie", "Película", "Movie"], ["tv", "Serie", "Series"], ["doc", "Documental", "Documentary"], ["anime", "Anime", "Anime"]].concat(kids ? [] : [["animation", "Animación", "Animation"]]).forEach(function (k) { h += chip(L(k[1], k[2]), "kind:" + k[0]); });
      h += pickMe;
      h += '<span class="ia-quick-break"></span>';
      h += '<button type="button" class="wiz-chip ia-chip ia-quick" data-ia="chip" data-value="cmd:all">' + L("Recomiéndame algo", "Recommend me something") + "</button>";
      h += '<button type="button" class="wiz-chip ia-chip ia-quick" data-act="wizard-couple">' + L("Decidir en pareja", "Decide as a couple") + "</button>";
    } else if (step === "mood") {
      (kids ? WIZARD_OPTIONS.moods.filter(function (m) { return WIZARD_OPTIONS.kidMoods.indexOf(m.k) >= 0; }) : WIZARD_OPTIONS.moods).forEach(function (m) { h += chip(wizardOptionLabel(m), "mood:" + m.k); });
      ["cooking", "nature", "animals", "history", "sports", "music"].forEach(function (k) { var tp = WIZARD_TOPICS[k]; if (tp) h += chip(L(tp.es, tp.en), "topic:" + k); });
      h += pickMe;
      h += '<span class="ia-quick-break"></span>';
      h += '<button type="button" class="wiz-chip ia-chip ia-quick" data-act="wizard-random">' + L("Ver en base a tus gustos", "Based on your taste") + "</button>";
      h += '<button type="button" class="wiz-chip ia-chip ia-quick" data-act="wizard-couple">' + L("Decidir en pareja", "Decide as a couple") + "</button>";
    } else if (step === "time") { WIZARD_OPTIONS.times.forEach(function (t) { h += chip(t === "120+" ? L("Más de 120 min", "Over 120 min") : t + " min", "time:" + t); }); h += chip(L("Me da igual", "I don't mind"), "time:any"); }
    else if (step === "who") { WIZARD_OPTIONS.who.forEach(function (o) { h += chip(wizardOptionLabel(o), "who:" + o.k); }); h += chip(L("Da igual", "Doesn't matter"), "who:any"); }
    else if (step === "avoid") { WIZARD_OPTIONS.avoid.forEach(function (o) { h += chip(wizardOptionLabel(o), "avoid:" + o.k); }); h += chip(L("Nada", "Nothing"), "avoid:none"); }
    else if (step === "done") {
      h += chip(L("Otras", "More"), "cmd:more");
      if (wizardState.time !== 30) h += chip(L("Más corta", "Shorter"), "cmd:shorter");
      h += chip(L("Empezar de nuevo", "Start over"), "cmd:restart");
      h += '<button type="button" class="wiz-chip ia-chip" data-act="wizard-couple">' + L("Decidir en pareja", "Decide as a couple") + "</button>";
    }
    box.innerHTML = h;
  }
  var KIND_LABEL = { movie: ["película", "movie"], tv: ["serie", "series"], doc: ["documental", "documentary"], anime: ["anime", "anime"], animation: ["animación", "animation"] };
  function labelFor(slot, val) {
    if (val === "any") return "";
    if (slot === "kind") { var kl = KIND_LABEL[val]; return kl ? L(kl[0], kl[1]) : val; }
    if (slot === "mood") { var m = WIZARD_OPTIONS.moods.filter(function (x) { return x.k === val; })[0]; return m ? wizardOptionLabel(m) : val; }
    if (slot === "topic") { var tp = typeof WIZARD_TOPICS !== "undefined" && WIZARD_TOPICS[val]; return tp ? L(tp.es, tp.en) : val; }
    if (slot === "time") return val === "120+" ? L("más de 120 min", "over 120 min") : val + " min";
    if (slot === "who") { var w = WIZARD_OPTIONS.who.filter(function (x) { return x.k === val; })[0]; return w ? wizardOptionLabel(w).toLowerCase() : val; }
    return val;
  }

  /** Aplica lo entendido. Devuelve true si entendió algo útil. */
  function apply(r) {
    var kids = kidsContext(), got = false;
    if (r.kind) { wizardState.kind = r.kind; got = true; if (r.kind === "anime" || r.kind === "animation") wizardState.avoid = (wizardState.avoid || []).filter(function (a) { return a !== "animation"; }); }
    if (r.mood === "any") { wizardState.mood = "any"; wizardState.mood2 = null; got = true; }
    else if (r.mood && kids && WIZARD_OPTIONS.kidMoods.indexOf(r.mood) < 0) { r.kidBlocked = true; }   // perfil Niño: terror, suspenso, romance… nunca
    else if (r.mood && (!kids || WIZARD_OPTIONS.kidMoods.indexOf(r.mood) >= 0)) {
      wizardState.mood = r.mood; got = true;
      wizardState.mood2 = r.mood2 && (!kids || WIZARD_OPTIONS.kidMoods.indexOf(r.mood2) >= 0) ? r.mood2 : null;
    }
    if (r.topic) { wizardState.topic = r.topic; wizardState.q = null; got = true; }
    else if (r.q) { wizardState.q = r.q; wizardState.topic = null; got = true; }
    if (r.time != null) { wizardState.time = r.time; got = true; }
    if (r.who) { wizardState.who = r.who; got = true; }
    if (r.avoid && !kids) { wizardState.avoid = r.avoid.filter(function (a) { return !(a === "animation" && (wizardState.kind === "anime" || wizardState.kind === "animation")); }); wizardState.avoidAsked = true; got = true; }
    if (r.avoid && kids) got = true;
    return got;
  }
  /** Cuando se le habla natural y trae varias cosas, confirma en texto lo que entendió (sin audio, para no alargar). */
  function understood(r) {
    var p = [];
    if (r.kind && r.kind !== "any") p.push(labelFor("kind", r.kind));
    if (r.mood && r.mood !== "any") p.push(labelFor("mood", r.mood) + (r.mood2 ? L(" y ", " and ") + labelFor("mood", r.mood2).toLowerCase() : ""));
    if (r.time != null && r.time !== "any") p.push(labelFor("time", r.time));
    if (r.who && r.who !== "any") p.push(L("con ", "with ") + labelFor("who", r.who));
    if (r.topic) p.push(labelFor("topic", r.topic));
    if (r.q) p.push("«" + r.q + "»");
    if (r.avoid && r.avoid.length) p.push(L("sin ", "no ") + r.avoid.map(function (k) { var o = WIZARD_OPTIONS.avoid.filter(function (x) { return x.k === k; })[0]; return o ? wizardOptionLabel(o).toLowerCase() : k; }).join(", "));
    if (p.length >= 2) bubble("bot", escapeHTML(L("Entendido: ", "Got it: ") + p.join(" · ") + "."));
  }
  function advance(pre) {
    fails = 0;
    step = nextStep();
    renderChips();
    if (step === "done") { botSay((pre || []).concat(["search"])); search(); return; }
    botSay((pre || []).concat([step]));
    focusFirst();
  }
  /** «Elige tú» en un paso: la IA decide ese dato (sin filtro: luego pesan tus gustos o el azar). */
  function delegateStep() {
    if (step === "avoid") { wizardState.avoid = []; wizardState.avoidAsked = true; }
    else if (step !== "done") wizardState[step] = "any";
    if (step === "mood") wizardState.mood2 = null;
  }
  /** «No sé qué ver, ¿qué me recomiendas?» / «sorpréndeme»: decide todo lo que falta según tus gustos (o al azar si aún no hay). */
  function delegateAll() {
    ["kind", "mood", "time", "who"].forEach(function (k) { if (wizardState[k] == null) wizardState[k] = "any"; });
    if (!wizardState.avoidAsked) { wizardState.avoid = wizardState.avoid || []; wizardState.avoidAsked = true; }
    wizardState.mood2 = wizardState.mood === "any" ? null : wizardState.mood2;
  }
  var fails = 0;
  function focusFirst() {
    if (!(typeof IS_TV !== "undefined" && IS_TV)) return;
    setTimeout(function () { var c = document.querySelector("#ia-chips .ia-chip"); if (c) c.focus({ preventScroll: true }); }, 60);
  }
  function answer(text, fromChip) {
    if (busy) return;
    text = String(text || "").replace(/[<>]/g, "").trim().slice(0, 400);
    if (!text) return;
    if (listening && rec) { rec.__discard = true; try { rec.abort(); } catch (e) { } }
    if (handsFree) setTimeout(relisten, 0);
    bubble("me", escapeHTML(text));
    var r = fromChip || parse(text, step);
    if (r.cmd === "restart") { start(true); return; }
    if (r.cmd === "random" || r.cmd === "all") { r = { all: true }; }
    if (r.cmd === "more" && step === "done") { search(); return; }
    if (r.cmd === "shorter" && step === "done") {
      var t = typeof wizardState.time === "number" ? wizardState.time : 120;
      wizardState.time = Math.max(30, t - 30);
      botSay(["search"]); search(); return;
    }
    if (step === "done" && apply(r)) { botSay(["search"]); search(); return; }
    if (step === "done") {
      if (r.all) { search(); return; }
      if (r.thanks) { botSay(["thanks"]); return; }
      botSay(r.insult ? ["sorry", "ex_done"] : r.confused || r.delegate ? ["ex_done"] : ["focus", "ex_done"]);
      return;
    }
    var got = apply(r);
    if (got) {
      if (!fromChip) understood(r);
      if (r.all) { delegateAll(); advance(["pickall"]); return; }       // «una comedia, sorpréndeme»: lo demás lo decide la IA
      advance(r.avoid && r.avoid.indexOf("adult") >= 0 ? ["noadult"] : []);
      return;
    }
    // Sin datos: intención de la conversación (prueba real: «jaja hola», «no entiendo», «no sirves», «elige tú», «¿qué me recomiendas?»)
    if (r.all) { delegateAll(); advance(["pickall"]); return; }
    if (r.delegate && step === "kind") { delegateAll(); advance(["pickall"]); return; }   // «no sé», «lo que sea» al empezar = que la IA recomiende
    if (r.delegate) { delegateStep(); advance(["pick"]); return; }
    if (r.kidBlocked) { botSay(["kidsno"]); focusFirst(); return; }
    if (r.insult) { fails = 0; botSay(["sorry", "ex_" + step]); focusFirst(); return; }
    if (r.confused) { botSay(["ex_" + step]); focusFirst(); return; }
    if (r.greet || r.laugh) { botSay(["greet", step]); focusFirst(); return; }
    if (r.thanks) { botSay(["thanks", step]); focusFirst(); return; }
    fails++;
    botSay(fails >= 2 ? ["focus", "ex_" + step] : ["focus", step]);   // a la segunda, explica con ejemplos y ofrece «elige tú»
    focusFirst();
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
        if (!picks.length) { bubble("bot", escapeHTML(q("empty"))); play(["nada2"]); step = "done"; renderChips(); return; }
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
    if (wizardState.kind) parts.push(labelFor("kind", wizardState.kind));
    if (wizardState.mood) parts.push(labelFor("mood", wizardState.mood));
    if (wizardState.topic) parts.push(labelFor("topic", wizardState.topic));
    if (wizardState.q) parts.push("«" + wizardState.q + "»");
    if (wizardState.time) parts.push(labelFor("time", wizardState.time));
    if (wizardState.who) parts.push(labelFor("who", wizardState.who));
    parts = parts.filter(Boolean);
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
  // Modo manos libres (como ChatGPT): con un toque al micrófono se queda escuchando toda la conversación; vuelve a
  // escuchar solo cuando la IA termina de hablar, hasta que salen las recomendaciones. Otro toque o cerrar lo apaga.
  var handsFree = false, quietTries = 0, relistenTimer = 0;
  function overlayOpen() { var o = document.getElementById("tc-wizard-overlay"); return !!(o && o.classList.contains("open") && document.getElementById("ia-log")); }
  function stopHandsFree() { handsFree = false; quietTries = 0; clearTimeout(relistenTimer); }
  /* 7 dic 2026 · Como una llamada: en computadora y Android el micrófono queda abierto MIENTRAS la IA habla; si le hablas,
   * se calla y te escucha (lo que se oye de su propia voz se descarta comparándolo con lo que está diciendo).
   * En iPhone el sistema baja o corta el audio al grabar: ahí se turna, pero el micrófono se abre al instante. */
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  function nativeVoice() { try { return !!(window.TatoNative && TatoNative.hasVoice && TatoNative.hasVoice()); } catch (e) { return false; } }
  function canBarge() {
    if (IOS || nativeVoice() || muted() || !(window.SpeechRecognition || window.webkitSpeechRecognition)) return false;
    try { if (localStorage.getItem("tatoIaNoBarge") === "1") return false; } catch (e) { }
    return true;
  }
  function isEcho(text) {
    var all = norm(text).trim().split(" ").filter(Boolean); if (!all.length) return true;
    var w = all.filter(function (x) { return x.length >= 4; });          // palabras con contenido («quiero», «dinosaurios»), no «de», «un»
    if (!w.length) w = all;
    var hit = w.filter(function (x) { return sayWords.indexOf(x) >= 0; }).length;
    return hit / w.length >= 0.7;
  }
  /** Espera a que la IA termine de hablar (para no escucharse a sí misma) y vuelve a abrir el micrófono. */
  function relisten() {
    clearTimeout(relistenTimer);
    if (!handsFree) return;
    relistenTimer = setTimeout(function wait() {
      if (!handsFree || !overlayOpen()) { stopHandsFree(); return; }
      var orb = document.querySelector("#tc-wizard-overlay .ia-orb");
      if (busy || listening || (!canBarge() && orb && orb.classList.contains("speaking"))) { relistenTimer = setTimeout(wait, 80); return; }
      relistenTimer = setTimeout(function () { if (handsFree && !listening && overlayOpen()) startRec(); }, 60);
    }, 40);
  }
  function heard(text) {
    quietTries = 0;
    var box = document.getElementById("ia-text"); if (box) box.value = "";
    answer(text);
  }
  function listen() {                                                  // toque al micrófono
    if (listening) {                                                   // escuchando: tocarlo lo apaga
      stopHandsFree();
      try { if (rec) rec.stop(); else TatoNative.voiceStop(window.__tcNT || ""); } catch (e) { }
      micState(false);
      return;
    }
    stopHandsFree(); handsFree = true; quietTries = 0;                 // no escuchando: tocarlo SIEMPRE lo enciende (y sigue en manos libres)
    nextIsTap = true; startRec();
  }
  var nextIsTap = false;
  function startRec() {
    var userTap = nextIsTap; nextIsTap = false;
    if (userTap || !canBarge()) stopAudio();                            // tocar el micrófono la interrumpe; en llamada sigue hablando
    var nat = false;
    try { nat = !!(window.TatoNative && TatoNative.hasVoice && TatoNative.hasVoice()); } catch (e) { }
    if (nat) {
      rec = null;
      micState(true); window.__tciaListening = true;
      try { TatoNative.voiceSearch(window.__tcNT || "", UI_LANG === "en" ? "en" : "es"); } catch (e) { micState(false); window.__tciaListening = false; stopHandsFree(); }
      return;
    }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { stopHandsFree(); return; }
    var finalT = "", interimT = "", silence = 0, failed = false, box = document.getElementById("ia-text");
    var me = rec = new SR(); rec.lang = UI_LANG === "en" ? "en-US" : "es-ES";
    // 7 dic 2026 · En el iPhone el reconocimiento a veces queda «escuchando» para siempre sin entregar nada ni terminar:
    // si en 9 s no llega nada se aborta, y si tras parar no termina en 1,8 s se cierra a mano (se usa lo que se alcanzó a oír).
    var ended = false, stuckDog = 0, base = 0, quietDog = 0;
    (function armQuiet() { quietDog = setTimeout(function () { if (ended) return; if (speakingNow()) { armQuiet(); return; } try { me.abort(); } catch (e) { } stuckDog = setTimeout(function () { if (!ended) me.onend(); }, 1200); }, 9000); })();
    // Escucha frases largas con pausas («bueno… hoy no sé qué ver…»): termina tras 1,6 s de silencio
    rec.continuous = true; rec.interimResults = true;
    rec.onresult = function (ev) {
      finalT = ""; interimT = "";
      for (var i = base; i < ev.results.length; i++) {
        var piece = (ev.results[i][0].transcript || "").trim(); if (!piece) continue;
        var acc = (finalT + interimT).trim(), lo = acc.toLowerCase(), pl = piece.toLowerCase();
        if (acc && pl.indexOf(lo) === 0) { finalT = ""; interimT = ""; }                 // trae todo lo anterior: reemplaza
        else if (acc && (lo === pl || lo.slice(-pl.length) === pl)) continue;          // ya estaba
        if (ev.results[i].isFinal) finalT += piece + " "; else interimT += piece + " ";
      }
      finalT = dedupe(finalT + interimT) + " "; interimT = "";
      if (speakingNow()) {
        if (isEcho(finalT)) { base = ev.results.length; finalT = ""; return; }   // es su propia voz: se ignora
        stopAudio();                                                            // la interrumpieron: se calla y escucha
      }
      if (box) box.value = finalT.trim();                // se ve lo que va entendiendo
      try { localStorage.setItem("tatoVoiceOk", "1"); } catch (e) { }
      clearTimeout(silence);
      clearTimeout(quietDog);
      silence = setTimeout(function () { try { me.stop(); } catch (e) { } stuckDog = setTimeout(function () { if (!ended) me.onend(); }, 1500); }, 1100);   // al grano: 1,1 s de silencio y contesta
    };
    rec.onerror = function (ev) {
      var err = ev && ev.error;
      if (err === "aborted" || err === "no-speech") return;            // el silencio se maneja en onend
      failed = true; micState(false); stopHandsFree();
      if (err === "not-allowed" && !userTap) { botSay(["here"]); return; }   // iPhone: abrir el micrófono solo pide un toque
      if (err === "not-allowed") { bubble("bot", escapeHTML(L("Permite el micrófono en tu navegador para hablar conmigo, o escribe tu respuesta.", "Allow the microphone in your browser to talk to me, or type your answer."))); return; }
      var ok = false; try { ok = localStorage.getItem("tatoVoiceOk") === "1"; } catch (e) { }
      if (!ok && userTap && (err === "service-not-allowed" || err === "language-not-supported")) {
        // el navegador no tiene servicio de voz (y nunca funcionó aquí): se quita el micrófono y se avisa
        try { localStorage.setItem("tatoVoiceOff2", "1"); } catch (e) { }
        var mb = document.querySelector("#tc-wizard-overlay .ia-mic"); if (mb) mb.remove();
        bubble("bot", escapeHTML(L("La voz no funciona en este navegador. Escribe o toca una opción (en Chrome, Edge, Safari y las apps de TatoCine sí puedes hablarme).", "Voice doesn't work in this browser. Type or tap an option (in Chrome, Edge, Safari and the TatoCine apps you can talk to me).")));
        return;
      }
      botSay(["here"]);                                                 // falla pasajera (red, servicio): con calma, se puede volver a intentar
    };
    rec.onend = function () {
      if (ended) return; ended = true; clearTimeout(quietDog); clearTimeout(stuckDog);
      if (rec !== me && rec) return;                                    // ya hay otro reconocimiento en marcha
      var discard = !!me.__discard;
      clearTimeout(silence); micState(false); rec = null;
      if (failed) return;
      if (discard) { relisten(); return; }
      var text = (finalT + interimT).trim();
      if (text) { heard(text); return; }
      if (!handsFree || !overlayOpen()) return;
      if (speakingNow() || Date.now() - lastSpoke < 4000) { relisten(); return; }   // mientras hablaba la IA no cuenta como silencio
      // Silencio: sigue escuchando un par de veces; luego se pausa y avisa
      // Silencio: la 2.ª vez pide con cariño que lo repitas (y vuelve a escuchar cuando termina de hablar); si sigue sin oír, se pausa y lo dice
      if (++quietTries <= 3) { if (quietTries === 2) botSay(["repeat"]); relisten(); return; }
      stopHandsFree();
      botSay(["here"]);
    };
    try { rec.start(); micState(true); }
    catch (e) { micState(false); stopHandsFree(); if (!userTap) botSay(["here"]); }
  }
  // App de TV: mientras TatoCine IA escucha, la voz del mando contesta aquí y no en el buscador
  (function hookNative() {
    var orig = window.tcNativeVoice, origEv = window.tcNativeVoiceEvent;
    if (typeof orig !== "function") return;
    window.tcNativeVoice = function (text) {
      if (!window.__tciaListening) return orig.apply(this, arguments);
      window.__tciaListening = false; micState(false);
      if (text) heard(String(text));
      else if (handsFree && ++quietTries <= 3) { if (quietTries === 2) botSay(["repeat"]); relisten(); }
      else { stopHandsFree(); botSay(["here"]); }
    };
    window.tcNativeVoiceEvent = function (type) {
      if (!window.__tciaListening) return origEv && origEv.apply(this, arguments);
      if (type === "denied" || type === "error") { window.__tciaListening = false; micState(false); stopHandsFree(); if (origEv) origEv.apply(this, arguments); }
    };
  })();

  function start(restart) {
    var body = document.getElementById("tc-wizard-body"); if (!body) return;
    stopAudio(); busy = false;
    wizardRandom = false;
    wizardState = { kind: null, mood: null, time: null, who: null, avoid: [], avoidAsked: false, topic: null, q: null };
    body.innerHTML = frame();
    log = document.getElementById("ia-log");
    step = "kind"; fails = 0;
    preloadClips();
    renderChips();
    botSay(restart ? ["kind"] : ["hello"]);
    focusFirst();
    // Conversación por voz desde que se abre: habla la IA (micrófono apagado) → se abre el micrófono → hablas → se cierra
    // y contesta la IA… hasta dar la recomendación. Se puede apagar tocando el micrófono.
    stopHandsFree();
    if (voiceAvailable()) { handsFree = true; relisten(); }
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
        else if (val === "any") { r = { delegate: true }; }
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
    decorate("closeWizard", function (original) { return function () { stopAudio(); stopHandsFree(); if (listening && rec) { try { rec.abort(); } catch (e) { } } return original.apply(this, arguments); }; });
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
  return { parse: parse, norm: norm, dedupe: dedupe, intents: intents };
})();
if (typeof module !== "undefined" && module.exports) module.exports = TCIA;
