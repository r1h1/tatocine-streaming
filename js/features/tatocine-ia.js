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
    anime: ["anime", "animes", "janime", "janimes", "hanime", "anim", "anine", "animee", "anyme", "ani me", "a nime", "lanime", "el anime", "animé", "manga", "otaku", "ghibli", "japones animado", "animacion japonesa", "shonen", "isekai"],
    animation: ["animada", "animadas", "animado", "animados", "animacion", "caricatura", "caricaturas", "dibujos animados", "dibujos", "pixar", "disney", "cartoon", "cartoons", "animated", "animation"]
  };
  var INTENT = {
    all: ["sorprendame", "recomiendeme", "recomiendenos", "que me recomienda", "que me sugiere", "sugierame", "elija por mi", "escoja por mi", "decida por mi", "hagalo usted", "usted hagalo", "busqueme algo", "que deberia ver", "sorprendeme", "sorprendenos", "sorpresa", "al azar", "random", "recomiendame", "recomiendanos", "recomienda", "que me recomiendas", "que recomiendas", "que nos recomiendas", "que me sugieres", "sugiereme", "sugiere",
      "que debo ver", "que deberia ver", "que debería ver", "que veo", "que vemos", "que puedo ver", "que podemos ver", "que miro", "que piensas tu", "que opinas tu", "que me aconsejas", "aconsejame",
      "elige por mi", "elije por mi", "escoge por mi", "decide por mi", "elige por nosotros", "decide por nosotros", "elige todo", "elije todo", "decide todo", "escoge todo", "tu elige todo", "tu decide todo",
      "dame algo", "dame una", "ponme algo", "pon algo", "ponme una", "algo bueno", "algo buena", "una buena", "algo entretenido", "algo entretenida", "algo chido", "algo padre", "algo interesante", "lo mejor", "lo que tu veas", "lo que tu verias", "lo que te guste",
      "no se que ver", "no se que quiero ver", "no se que mirar", "no tengo idea de que ver", "ni idea de que ver", "no se que poner", "no sabemos que ver", "no se me ocurre", "estoy aburrido", "estoy aburrida", "aburrido", "aburrida",
      "basado en mis gustos", "basada en mis gustos", "basado en lo que me gusta", "segun mis gustos", "en base a mis gustos", "con base en mis gustos", "de acuerdo a mis gustos", "mis gustos", "lo que me gusta", "lo que me suele gustar", "lo que yo veo", "segun lo que veo", "segun lo que he visto", "parecido a lo que veo", "como lo que veo", "mi estilo", "a mi gusto",
      "hazlo tu", "tu hazlo", "haz tu", "hazlo", "encargate tu", "te lo dejo a ti", "te lo dejo", "confio en ti", "lo dejo en tus manos", "tu sabes", "tu sabras", "sorprendeme tu", "elige algo", "escoge algo", "busca algo", "buscame algo", "encuentrame algo", "algo para mi", "algo para ver",
      "based on my taste", "based on my tastes", "based on what i like", "my taste", "what i like", "you do it", "do it for me", "do it yourself", "find me something", "something for me", "i trust you", "leave it to you",
      "surprise me", "recommend", "recommend me", "what should i watch", "what should we watch", "what do you recommend", "suggest something", "suggest", "pick for me", "choose for me", "decide for me", "anything good", "i dont know what to watch", "im bored", "bored", "you pick everything", "dealers choice"],
    step: ["elija usted", "usted elija", "elija", "escoja", "escoja usted", "decida usted", "usted decida", "decida", "como guste", "como usted quiera", "lo que usted diga", "elige tu", "elije tu", "elegi vos", "escoge tu", "escojes tu", "decide tu", "decides tu", "tu elige", "tu elije", "tu escoge", "tu decide", "tu decides", "tu dime", "dime tu", "elige", "elije", "escoge", "decide", "como tu quieras", "como quieras", "lo que tu quieras", "lo que quieras", "lo que sea", "lo que gustes",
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
    close: ["cierrate", "cierra", "cierrese", "callate", "callese", "calla", "calles", "te calles", "callarte", "callara", "callaras", "callarse", "guarda silencio", "guarde silencio", "no hables", "no hable", "deja de hablar", "deje de hablar", "dejes de hablar", "be silent", "silencio", "ya no quiero hablar", "no quiero hablar", "ya no quiero", "basta", "ya basta", "adios", "chao", "bye", "hasta luego", "nos vemos", "salir", "sal", "apagate", "detente", "para ya", "stop", "shut up", "close", "goodbye", "be quiet"],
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
    if (has(t, INTENT.close)) o.close = true;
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
    // ficción: van primero («viajes en el tiempo» no es turismo)
    timetravel: /\b(viaj\w* (en|por|a traves del?) (el )?tiempo|maquinas? del tiempo|time travel\w*|time machine)\b/,
    truestory: /\b((basad\w*|inspirad\w*) en (un )?(hechos?|historias?|casos?|la vida) real(es)?|(hechos|historias?|casos?) real(es)?|based on (a )?true stor(y|ies)|true stor(y|ies))\b/,
    zombies: /\b(zombies?|zombis?|muertos vivientes)\b/,
    heist: /\b(robos? (a|de) (un |los )?bancos?|atracos?|asaltos? a (un |los )?bancos?|robar (un )?banco|heists?|bank robber\w*)\b/,
    lawyers: /\b(abogad[oa]s?|juicios?|tribunal\w*|lawyers?|courtroom)\b/,
    doctors: /\b(medic[oa]s|doctor[ea]s|hospital(es)?|cirujan[oa]s?|doctors|hospitals?|medical drama)\b/,
    vampires: /\b(vampir\w*|vampires?)\b/,
    pirates: /\b(piratas|pirates)\b/,
    prison: /\b(carcel(es)?|prision(es)?|presidio|fugas? de (la )?(carcel|prision)|prisons?|jail)\b/,
    spies: /\b(espias?|espionaje|agentes? secretos?|spy|spies|espionage)\b/,
    mafia: /\b(mafia|mafios[oa]s|gangsters?)\b/,
    revenge: /\b(venganzas?|revenge)\b/,
    aliens: /\b(extraterrestres?|marcianos|alienigenas?|aliens|invasion alien\w*)\b/,
    robots: /\b(robots?|androides)\b/,
    survival: /\b(supervivencia|sobrevivir en|survival)\b/,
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
    "sean son hay semana ganadora ganadoras fin para ver mirar quiero queria quisiera me mi mis nos y o u e a en algo alguna alguno esta este eso esa sea pues bueno oye hola gracias tipo onda cosa cosas tema temas " +
    "about of the a an some something with on watch want like please i me my show tal vez tambien muy mas bien").split(" ");
  /* 7 dic 2026 · Prueba real: «hay una película que se llama salvando al soldado Ryan creo yo, no me la puedes poner ahí».
   * Un título dicho por su nombre se busca tal cual (sin preguntar género). El título termina donde empieza el relleno. */
  var TITLE_END = / (creo|creo que|creo yo|no me|no se|me la|me lo|la puedes|lo puedes|puedes|podrias|porfa|por favor|y|pero|que es|que era|esa|ese|ahi|alli|gracias|si no|o algo|algo asi|verdad|mano|amigo|amiga|vos|usted|entonces|o sea|osea|yo creo|asi se llama|de guerra|ya) /;
  function titleOne(rest) {
    rest = " " + rest + " ";
    var cut = rest.search(TITLE_END);
    if (cut >= 0) rest = rest.slice(0, cut + 1);
    var w = rest.trim().split(" ").filter(Boolean);
    while (w.length && /^(la|el|los|las|una|un|uno|a|de|del|que|algo|pelicula|peli|peliculas|serie|series|documental|the|como|te|decia|eso)$/.test(w[0])) w.shift();
    while (w.length && /^(jaja\w*|ja|je\w*|xd+|pls|please|ya|porfa|gracias|ok|okay|oye|mmm|la|el|de)$/.test(w[w.length - 1])) w.pop();
    if (!w.length || w.length > 8 || w.join("").length < 3) return null;
    var real = w.filter(function (x) {                                      // «quiero ver una comedia»: eso es género, no título
      for (var k in KIND) if (KIND[k].indexOf(x) >= 0) return false;
      for (var g in STEM.mood) if (stemHit(x, STEM.mood[g])) return false;
      return QSTOP.indexOf(x) < 0 && !/^(jaja\w*|ja|xd+|pls|ya|porfa|gracias|ok|ahi|alli|otras|cosas|nada|todo|tema)$/.test(x);
    });
    return real.length ? w.join(" ") : null;
  }
  /** Prueba desde lo ÚLTIMO que dijo hacia atrás («…quiero ver el soldado Ryan… no me la puedes poner ahí»: «poner ahí» no es título). */
  function titleQuery(t) {
    var re = / (se llama|se llamaba|llamada|llamado|titulada|titulado|que dice|ponme|ponga|pongame|poneme|ponete|ponela|ponemela|pon|mostrame|muestrame|abri|abre|abreme|busca|buscame|busque|busqueme|buscate|buscar|buscarme|busques|buscala|buscalo|encuentra|encuentrame|encontrar|encuentres|quiero ver|quisiera ver|me gustaria ver|le gustaria ver|ponerme|poner|play|watch|called|titled|put on) /g, m, pos = [];
    while ((m = re.exec(t))) { pos.push(m.index + m[0].length); re.lastIndex = m.index + 1; }
    for (var k = pos.length - 1; k >= 0; k--) { var r = titleOne(t.slice(pos[k]).trim()); if (r) return r; }
    return null;
  }
  /* 7 dic 2026 · «quiero ver toda la saga de Harry Potter», «todo Marvel», «todo el Señor de los Anillos», «la saga Crepúsculo»:
   * pide una saga o serie completa. Devuelve el nombre (se resuelve con colecciones de TMDB, universos o la serie). */
  // «toda la saga de Marvel PARA ENTENDERLE A DOOMSDAY» (prueba real 7 dic 2026): el nombre termina donde empieza el porqué
  var SAGA_END = new RegExp(TITLE_END.source.replace("|y|", "|").replace(/\) $/, "|para|porque|por que|pues|antes de|antes del|despues de|ya que|asi|hoy|esta noche|este fin|con mi|con mis|desde el principio|desde el inicio|empezando) "));
  var FRANCHISE_RE = / ((?:universo )?marvel|marbel|mcu|los vengadores|vengadores|avengers|do+ms ?d[ae]y|dums ?d[ae]y|secret wars|star wars|la guerra de las galaxias|harry potter|animales fantasticos|el senor de los anillos|senor de los anillos|el hobbit|rapidos y furiosos|fast and furious|jurassic park|jurassic world|parque jurasico|toy story|piratas del caribe|john wick|matrix|crepusculo|los juegos del hambre|juegos del hambre|shrek|mision imposible|transformers|x ?men|spider ?man|hombre arana|batman|universo dc|minions|mi villano favorito|el conjuro|rocky|creed|indiana jones|volver al futuro|terminator|james bond|007|el padrino|kung fu panda|madagascar|la era de hielo|cars|frozen|planeta de los simios|alien|mad max|duro de matar|hunger games|lord of the rings|the avengers)(?= )/;
  var FRANCHISE_CUE = / (en orden|orden de|que orden|cual orden|que peliculas|cuales peliculas|cuales son las|cuales debo|que debo ver|que tengo que ver|que hay que ver|debo ver|tengo que ver|necesito ver|ponerme al dia|al corriente|para entender|entenderle|entender|completo|completa|completas|completos|todas|todos|toda|todo|maraton|las de|los de|las peliculas de|las pelis de|saga|coleccion|franquicia|cronologic\w*|desde el principio|desde la primera|de principio a fin|una por una|todas seguidas) /;
  var PARTN = { uno: 1, una: 1, primera: 1, primer: 1, primero: 1, "1": 1, i: 1, one: 1, first: 1, dos: 2, segunda: 2, segundo: 2, "2": 2, ii: 2, two: 2, second: 2,
    tres: 3, tercera: 3, tercero: 3, "3": 3, iii: 3, three: 3, third: 3, cuatro: 4, cuarta: 4, cuarto: 4, "4": 4, iv: 4, four: 4, cinco: 5, quinta: 5, quinto: 5, "5": 5, v: 5, five: 5,
    seis: 6, sexta: 6, sexto: 6, "6": 6, vi: 6, six: 6, siete: 7, septima: 7, septimo: 7, "7": 7, vii: 7, seven: 7, ocho: 8, octava: 8, octavo: 8, "8": 8, viii: 8, eight: 8,
    nueve: 9, novena: 9, "9": 9, ix: 9, nine: 9, diez: 10, decima: 10, "10": 10, x: 10, ten: 10 };
  /** «iron man uno» → {base: "iron man", n: 1} · «la segunda de shrek» → {base: "shrek", n: 2} · «toy story parte 3» → {…3} */
  function partOf(q) {
    var w = String(q || "").trim().split(" ").filter(Boolean), m;
    m = (" " + w.join(" ") + " ").match(/^ (?:la |el )?(primera|segunda|tercera|cuarta|quinta|sexta|septima|octava|novena|decima|primer|segundo|tercero|cuarto|quinto) (?:parte |pelicula |peli )?(?:de |del )(?:la |el |los |las )?(.+) $/);
    if (m && m[2].split(" ").length <= 6) return { base: m[2].trim(), n: PARTN[m[1]] };
    m = (" " + w.join(" ") + " ").match(/^ (?:la )?parte (\w+) (?:de |del )(?:la |el )?(.+) $/);
    if (m && PARTN[m[1]]) return { base: m[2].trim(), n: PARTN[m[1]] };
    if (w.length >= 2 && w[w.length - 2] === "parte" && PARTN[w[w.length - 1]] && w.length >= 3) return { base: w.slice(0, -2).join(" "), n: PARTN[w[w.length - 1]] };
    if (w.length >= 2 && PARTN[w[w.length - 1]] != null) {
      var base = w.slice(0, -1).join(" ");
      if (/^(la|el|de|una|un|top|mi|mis|ver|los|las)$/.test(w[w.length - 2]) || base.replace(/ /g, "").length < 3) return null;   // «ver la uno», «top 1»
      return { base: base, n: PARTN[w[w.length - 1]] };
    }
    return null;
  }
  /** Nombres en español / apodos → nombre que TMDB SÍ encuentra (Claude amplía esta lista con cada prueba real). */
  var TITLE_ALIAS = {
    "el hombre de hierro": "iron man", "hombre de hierro": "iron man", "el hombre arana": "spider-man", "hombre arana": "spider-man", "spiderman": "spider-man",
    "el caballero de la noche": "the dark knight", "caballero oscuro": "the dark knight", "el caballero oscuro": "the dark knight", "los vengadores": "avengers", "vengadores": "avengers",
    "el hombre murcielago": "batman", "la mujer maravilla": "wonder woman", "mujer maravilla": "wonder woman", "el hombre de acero": "man of steel", "pantera negra": "black panther",
    "capitan america": "captain america", "el capitan america": "captain america", "los guardianes de la galaxia": "guardians of the galaxy", "guardianes de la galaxia": "guardians of the galaxy",
    "el hombre hormiga": "ant-man", "hombre hormiga": "ant-man", "la viuda negra": "black widow", "el increible hulk": "the incredible hulk", "rapido y furioso": "rapidos y furiosos",
    "duro de matar": "die hard", "volver al futuro": "back to the future", "el exterminador": "terminator", "terminator": "terminator", "el padrino": "the godfather", "padrino": "the godfather",
    "mi pobre angelito": "home alone", "solo en casa": "home alone", "la era del hielo": "ice age", "la era de hielo": "ice age", "el senor de los anillos": "the lord of the rings",
    "los juegos del hambre": "the hunger games", "piratas del caribe": "pirates of the caribbean", "mision imposible": "mission impossible", "el conjuro": "the conjuring"
  };
  /* Títulos conocidos cuyas palabras chocan con temas/estados de ánimo («el rey león» → animales, «karate kid» → acción, «friends» → con amigos).
   * Dichos solos o tras «quiero ver / ponme…», son SIEMPRE un título. Se amplía con cada fallo real. */
  var FAMOUS = ("el rey leon|rey leon|tiburon|el tiburon|up|el aro|la llorona|el libro de la selva|el gato con botas|el club de la pelea|son como ninos|esposa de mentira|" +
    "el diario de una pasion|karate kid|dragon ball|dragon ball z|dragon ball super|la casa de papel|el juego del calamar|friends|la rosa de guadalupe|el planeta del tesoro|" +
    "el juego del miedo|el exorcista|la monja|coco|cars|frozen|intensamente|intensa mente|los increibles|el resplandor|alien|depredador|anaconda|king kong|godzilla|" +
    "parque jurasico|jurassic park|mundo jurasico|jurassic world|la bella y la bestia|madagascar|kung fu panda|gladiador|titanic|avatar|matrix|forrest gump|corazon valiente|" +
    "la vida es bella|interestelar|el origen|tiempos violentos|click|mi villano favorito|los minions|minions|como si fuera la primera vez|orgullo y prejuicio|la la land|" +
    "aladdin|mulan|moana|encanto|enredados|valiente|ratatouille|wall e|buscando a nemo|buscando a dory|monsters inc|los pitufos|garfield|scooby doo|pokemon|naruto|one piece|" +
    "stranger things|breaking bad|merlina|el chavo del 8|la guerra de las galaxias|star wars|crepusculo|el conjuro|annabelle|chucky|halloween|scream|viernes 13|destino final|" +
    "sonic|mario bros|super mario bros|barbie|oppenheimer|wicked|la sirenita|el hombre arana|hombre arana|el caballero de la noche|el caballero oscuro|pantera negra|" +
    "mujer maravilla|la mujer maravilla|guardianes de la galaxia|los vengadores|vengadores|capitan america|el hombre de hierro|el hombre hormiga|la viuda negra|" +
    "mi pobre angelito|solo en casa|duro de matar|el exterminador|terminator|los juegos del hambre|piratas del caribe|mision imposible|la era de hielo|la era del hielo|" +
    "el gran pez|el lobo de wall street|el pianista|la lista de schindler|el silencio de los inocentes|seven|pecados capitales|el sexto sentido|la mascara|el grinch|" +
    "la momia|el rey escorpion|jumanji|hotel transylvania|zootopia|bichos|cocodrilo dundee|un jefe en panales|el señor de los anillos|el senor de los anillos|" +
    "el hobbit|harry potter|la casa del dragon|juego de tronos|game of thrones|the office|the walking dead|los simpson|padre de familia|bob esponja|rick y morty|the boys|" +
    "el chapulin colorado|betty la fea|yo soy betty la fea|la reina del sur|el senor de los cielos|narcos|dark|you|lupin|elite|vis a vis").split("|");
  var FAMOUS_SET = {}; FAMOUS.forEach(function (k) { FAMOUS_SET[k] = 1; });
  /** «quiero ver el rey león por favor» → "el rey leon" si es un título conocido; si no, null. */
  function famousTitle(t2) {
    var c = stripFill((" " + t2 + " ").replace(/ (quiero|quisiera|me|gustaria|ver|mirar|poner|pon|ponme|poneme|ponga|muestrame|mostrame|busca|buscame|abre|abreme|reproduce|la pelicula|la peli|la serie|pelicula|peli|serie|por favor|porfa|oye|hola|ya|vos|de una vez)(?= )/g, " ")).replace(/ +/g, " ").trim();
    var hit = function (x) { if (FAMOUS_SET[x]) return x; var y = x.replace(/^(el|la|los|las) /, ""); if (FAMOUS_SET[y]) return y;
      var arts = ["el ", "la ", "los ", "las "]; for (var i = 0; i < arts.length; i++) if (FAMOUS_SET[arts[i] + y]) return arts[i] + y; return null; };
    var h = hit(c); if (h) return { q: h };
    // «el hombre de hierro uno» → título conocido + número de parte
    var w = c.split(" "), last = w[w.length - 1];
    if (w.length >= 2 && PARTN[last] != null && !/^(i|v|x)$/.test(last)) { h = hit(w.slice(0, -1).join(" ")); if (h) return { q: h + " " + last, part: PARTN[last], partBase: h }; }
    return null;
  }
  /** «el payaso Pennywise» → «It», «Jack Sparrow» → «Piratas del Caribe» (diccionario CHARACTERS de search-smart.js). */
  function charOf(q) {
    var SS = typeof SMART_SEARCH !== "undefined" ? SMART_SEARCH : (typeof window !== "undefined" && window.SMART_SEARCH);
    if (!SS || !SS.character || !q) return null;
    var c = (" " + sagaKey(q) + " ").replace(/ (el|la|los|las|del|de|al) /g, " ")
      .replace(/ (payaso|personaje|muneco|muneca|asesino|villano|heroe|superheroe|capitan|agente|doctor|dr|detective|monstruo|robot|perro|pez|leon|vaquero|astronauta) /g, " ").replace(/ +/g, " ").trim();
    if (!c || c.length < 3) return null;
    var hit = SS.character(c);
    return hit && sagaKey(hit) !== sagaKey(q) ? hit : null;
  }
  function aliasOf(q) { var k = sagaKey(q); return TITLE_ALIAS[k] || q; }
  function sagaQuery(t) {
    // 8 dic 2026 (prueba real: «quiero ver volver al futuro» daba ciencia ficción por «futuro»): si solo se nombra una franquicia
    // conocida, sin número de parte ni nada más, se muestran TODAS sus películas en orden (la saga)
    var fm = t.match(FRANCHISE_RE);
    if (fm && !/^(do+ms ?d[ae]y|dums ?d[ae]y|secret wars)$/.test(fm[1])) {   // esas son UNA película, no una saga
      var left = (" " + t.replace(fm[0], " ") + " ").replace(/ (quiero|quisiera|me|gustaria|ver|mirar|poner|pon|ponme|poneme|muestrame|mostrame|ensename|busca|buscame|abre|abreme|las|los|la|el|lo|de|del|por|favor|porfa|vos|ya|peliculas|pelis|oye|hola|tatocine|ia|todas|quiero|dale|a|ver)(?= )/g, " ").trim();
      left = stripFill(" " + left + " ").replace(/ (jaja\w*|ja|je\w*|xd+|pls|please|gracias|ok|okay|mmm|eh|e+m+)(?= )/g, " ").trim();
      if (!left) return fm[1];
    }
    var a = sagaOne(t, t.match(/ (?:la |las |el |los |una )?(?:saga|sagas|coleccion|franquicia|universo|trilogia|tetralogia|maraton|todas las (?:peliculas|pelis|partes|temporadas|de)|todos los (?:capitulos|episodios|de)|todo lo de|toda la serie|la serie completa|las peliculas completas) (?:completa |completo |entera |entero |completas )?(?:de |del )?(.+)$/));
    return a || sagaOne(t, t.match(/ (?:todo|toda|todos|todas|toeo|todito|todita|complet[oa]) (?:el |la |los |las |lo )?(?:de |del )?(?:saga |sagas |coleccion |universo |serie )?(?:de |del )?(.+)$/));
  }
  function sagaOne(t, m) {
    if (!m) return null;
    var rest = " " + m[1] + " ";
    rest = rest.replace(/ (la |el )?(saga|sagas|coleccion|trilogia|universo|franquicia|serie|series|peliculas|pelis)( completa| completo| entera| entero| completas)? /g, " ").replace(/ (completa|completo|entera|entero|completas|enterita|enterito|de principio a fin|en orden) /g, " ");
    // Como titleOne, pero sin cortar en «y» («rápidos y furiosos») ni descartar nombres que también son género («Marvel»)
    var cut = rest.search(SAGA_END); if (cut >= 0) rest = rest.slice(0, cut + 1);
    var w = rest.trim().split(" ").filter(Boolean);
    while (w.length && /^(la|el|los|las|una|un|de|del|que|algo|pelicula|peli|peliculas|pelis|serie|series|the)$/.test(w[0])) w.shift();
    while (w.length && /^(jaja\w*|ja|je\w*|xd+|pls|please|ya|porfa|gracias|ok|okay|oye|mmm|la|el|de|y|o|en|orden|bien)$/.test(w[w.length - 1])) w.pop();
    if (!w.length || w.length > 7 || !w.some(function (x) { return QSTOP.indexOf(x) < 0; })) return null;
    var r = w.join(" ");
    r = r.replace(/^(la|el|los|las|de|del) /, "").replace(/ (completa|completo|entera|entero)$/, "").trim();
    if (r.length < 2 || /^(dia|tarde|noche|tiempo|el dia|la noche|lo que sea|mundo|eso|esto|lo demas|bien)$/.test(r)) return null;
    return r;
  }
  /* 7 dic 2026 · «abre anime», «anime en TatoCine», «abrir la pestaña de películas», «llévame a series»: abre la sección de la app.
   * Solo «películas» / «series» / «anime» sin nada más es ambiguo: la IA pregunta si abre la sección, recomienda o busca una. */
  var NAVW = "(peliculas|pelis|pelicula|movies|series|serie|anime|animes|janime|ninos|infantil|infantiles|kids|inicio|principal|home|portada|mi cine|mi lista|mis favoritos|favoritos|guardados|mis guardados)";
  function navView(w) {
    return /^(peliculas|pelis|pelicula|movies)$/.test(w) ? "movies" : /^(series|serie)$/.test(w) ? "series" : /^(anime|animes|janime)$/.test(w) ? "anime" :
      /^(ninos|infantil|infantiles|kids)$/.test(w) ? "kids" : /^(inicio|principal|home|portada)$/.test(w) ? "home" : "list";
  }
  function navQuery(t) {
    var m = t.match(new RegExp(" (?:abre|abrir|abreme|abri|abrime|abras|abra|abrame|abrirme|ir a|ir al|vamos a|vamos al|llevame a|llevame al|lleveme a|lleveme al|ve a|ve al|vaya a|vaya al|pasame a|cambia a|cambiar a|cambiate a|entra a|entra en|entrar a|mostrar|muestrame|muestreme|ensename|enseneme|open|go to) (?:a |al )?(?:la |el |los |las )?(?:pestana|pestanas|seccion|ventana|pagina|apartado|menu|parte|categoria|tab|section)? ?(?:de |del )?(?:las |los |la |el )?" + NAVW + " ")) ||
      t.match(new RegExp(" (?:pestana|seccion|apartado|categoria|tab|section) (?:de |del )?(?:las |los |la |el )?" + NAVW + " ")) ||
      t.match(new RegExp(" " + NAVW + " (?:en|de|del) (?:la app de )?tatocine "));
    if (!m) return null;
    // después del nombre de la sección no debe venir un título («abre la película Titanic» no es la pestaña)
    var after = t.slice(m.index + m[0].length - 1);
    var left = (" " + after + " ").replace(/ (en|de|del) (la app de )?tatocine /g, " ").replace(/ (de la app|del app|en la app|por favor|porfa|pls|please|ya|gracias|ahora|ahorita|rapido|jaja\w*) /g, " ").replace(/ (de la app|del app|en la app|por favor|porfa|pls|please|ya|gracias|ahora|ahorita|rapido|jaja\w*) /g, " ");
    if (left.trim()) return null;
    return navView(m[1]);
  }
  /* 7 dic 2026 · «Como JARVIS dentro de la app»: la IA también maneja TatoCine por voz con lo que la app ya sabe hacer
   * (paleta de comandos: ajustes, perfiles, estadísticas, pantalla completa, texto, contraste…) y con sus datos guardados en
   * el dispositivo (seguir viendo, Mi cine), SOLO para leer y abrir: nunca borra ni cambia datos (eso se hace en Ajustes). */
  function jarvisQuery(t) {
    if (/ (reducir|reduce|quita|quitar|quitale|desactiva|apaga) (el |las |los )?(movimiento|animaciones) /.test(t) || / (reducir movimiento|sin movimiento) /.test(t)) return { act: "cmd", id: "rm" };
    if (/ (borra|borrar|borrame|elimina|eliminar|eliminame|limpia|limpiar|resetea|resetear|reinicia|reiniciar|vacia|vaciar|delete|clear|formatea) /.test(t) &&
      / (historial|favoritos|lista|perfil|perfiles|datos|todo|cache|cookies|cine|seguir viendo|cuenta|vistas|progreso|app|aplicacion|sesion|history|favorites|data) /.test(t)) return { act: "nodelete" };
    if (/ (sigue|segui|seguir|continua|continue|continuar|continuemos|reanuda|reanudar|retoma|retomar|resume|keep watching|continue watching)( con| viendo| reproduciendo)? (lo (ultimo )?que (estaba|estabamos|estuve|estaba yo) (viendo|mirando)|lo ultimo|lo de antes|donde me quede|donde lo deje|donde quede|donde nos quedamos|mi (serie|pelicula)|viendo) /.test(t) ||
      / (lo (ultimo )?que (estaba|estabamos|estuve) (viendo|mirando)|donde me quede|donde lo deje|en que me quede|en que iba|seguir viendo) /.test(t) ||
      / (continu\w*|segui\w*|sigamos|sigue|reanud\w*|retom\w*) (con )?(lo|la|el|las|los) (que|ultimo que) (estoy|estamos|estaba|estabamos|estuve|estuvimos|deje|dejamos) /.test(t) ||
      / (lo que (tengo|tenemos|deje|dejamos) a medias|las que (tengo|deje) a medias|a medias) /.test(t) && / (continu\w*|segui\w*|sigamos|sigue|ver|pon\w*|cual\w*|que) /.test(t)) return { act: "resume" };
    var C = [
      [/ (ajustes|configuracion|configuraciones|preferencias|opciones de la app|settings) /, "settings"],
      [/ (cambia|cambiar|cambiame|cambiemos|otro|elegir|elige|escoger|ver los|abre los|mostrar los|switch) (de |el |mi |los |a otro )?(perfil|perfiles|usuario|usuarios|profile) |(^| )perfiles $/, "profiles"],
      // 8 dic 2026 · «dame mi perfil de cinéfilo», «¿cómo soy según mis películas?», «resumen de lo que he visto», «cuántos minutos he visto»
      [/ (cinefil\w*|como soy|quien soy (yo )?(segun|como|en)|mi perfil (de|como) (cinefil\w*|espectador\w*|peliculero\w*)|que tipo de (espectador\w*|cinefil\w*|persona soy)|que dicen? mis (peliculas|gustos)|resumen de (lo que he visto|lo que vi|mis peliculas|mis series|todo lo que he visto)|mi resumen|cuantos minutos|cuantas horas|cuantas (peliculas|series) (he|llevo)|que (es lo que )?mas veo|what kind of (viewer|movie fan)|my movie profile) /, "cinefilo"],
      [/ (estadisticas|cuanto (tiempo )?(he|llevo|hemos) (visto|mirado)|mi tiempo viendo|stats|statistics) /, "stats"],
      [/ (resumen semanal|resumen de (la|mi|esta) semana|weekly summary) /, "week"],
      [/ (pantalla completa|full ?screen|toda la pantalla) /, "fullscreen"],
      [/ ((letra|letras|texto|fuente) (mas )?(grande|grandes|grandota)|agranda(r)? (la letra|el texto|las letras)|sube (la letra|el texto)|bigger text|larger text) /, "bigger"],
      [/ ((letra|letras|texto|fuente) (mas )?(pequena|pequenas|chica|chiquita|chicas)|achica(r)? (la letra|el texto)|baja (la letra|el texto)|smaller text) /, "smaller"],
      [/ (alto contraste|high contrast) /, "hc"],
      [/ (copia de seguridad|respaldo|respalda|exporta(r)? mis datos|backup) /, "backup"],
      [/ (muestra(me)? el qr|mostrar (el )?qr|codigo qr para|pasar(lo)? a otro (dispositivo|celular|telefono)|show qr) /, "qr-show"],
      [/ (escanea(r)? (un |el )?qr|leer (un |el )?qr|scan (a )?qr) /, "qr-scan"],
      [/ (decidir en pareja|decidamos en pareja|elegir en pareja|couple) /, "couple"]
    ];
    for (var i = 0; i < C.length; i++) if (C[i][0].test(t)) return { act: "cmd", id: C[i][1] };
    if (/ (que tengo (en|guardado en) (mi lista|mis favoritos|mi cine|favoritos)|mis favoritos|mi lista|mis guardados|lo que guarde) /.test(t)) return { act: "nav", view: "list" };
    return null;
  }
  /* 7 dic 2026 (prueba real: «quisiera que puedas buscar la última película que salió Spider-Man» → preguntaba el género).
   * «la última / la más reciente / la primera película de X» → busca X y abre la más nueva (o la primera) ya estrenada. */
  function cleanName(rest) {
    rest = " " + rest + " ";
    var cut = rest.search(SAGA_END); if (cut >= 0) rest = rest.slice(0, cut + 1);
    var w = rest.trim().split(" ").filter(Boolean);
    while (w.length && /^(la|el|los|las|una|un|uno|de|del|que|sobre|algo|pelicula|peli|peliculas|serie|series|the|a|al)$/.test(w[0])) w.shift();
    while (w.length && /^(jaja\w*|ja|xd+|pls|please|ya|porfa|gracias|ok|okay|oye|mmm|la|el|de|y|o|en|bien|esa|ese|eso|aqui|ahi)$/.test(w[w.length - 1])) w.pop();
    return w.length && w.length <= 7 && w.some(function (x) { return QSTOP.indexOf(x) < 0; }) ? w.join(" ") : null;
  }
  function latestQuery(t) {
    var m = t.match(/ (?:la |el |lo )?(ultima|ultimo|ultimas|mas reciente|mas nueva|mas nuevo|recien estrenada|recien salida|nueva|nuevo|primera|primer|primero) (pelicula|peli|serie|entrega|parte|temporada|estreno|que (?:salio|saco|sacaron|estrenaron|hicieron|ha salido|acaba de salir))(?: (?:que|q) (?:salio|saco|sacaron|estrenaron|hicieron|ha salido|acaba de salir|salio de))?(?: (?:de|del|sobre|con))? (.+)$/);
    if (!m) { var m2 = t.match(/ (pelicula|peli|serie|temporada|entrega) (mas reciente|mas nueva|mas nuevo|ultima|ultimo|recien estrenada|primera|primer) (?:(?:que salio|que sacaron) )?(?:de |del |sobre |con )?(.+)$/); if (m2) m = [m2[0], m2[2], m2[1], m2[3]]; }
    if (!m) return null;
    if (/^(nueva|nuevo)$/.test(m[1]) && !/ (la|el) (nueva|nuevo) /.test(t)) return null;   // «una nueva esperanza» es un título
    var q = cleanName(m[3]); if (!q) return null;
    return { q: q, which: /^prim/.test(m[1]) ? "first" : "last", tv: /serie|temporada/.test(m[2]) };
  }
  /* «me acuerdo de una película de un hombre de hierro pero ¿cuál es? no me acuerdo, búscala» → la busca por lo que recuerda */
  function descQuery(t) {
    // 8 dic (prueba real): «la peli de un maje que es narco y mata a todos en Miami» = Scarface → también se busca por descripción
    // cuando se describe a ALGUIEN con «que…» o el lugar/trama con «donde / en la que…», aunque no diga «no me acuerdo».
    var describes = / (pelicula|peli|serie|caricatura|anime|documental|movie) (de|sobre) (un|una|unos|unas)(?: [a-z]+){0,2} (que|quien|el cual|la cual|al que|a la que) /.test(t) ||
      / (pelicula|peli|serie|caricatura|anime|documental) (donde|en la que|en el que|en donde|que trata de|que se trata de) [a-z]+ [a-z]+ [a-z]+ /.test(t);
    if (!describes && !/ (me acuerdo|acuerdo|recuerdo|no me acuerdo|no recuerdo|como se llama|como se llamaba|cual es|cual era|ayudame a (encontrar|buscar)|olvide el nombre|se me olvido|i remember|whats it called) /.test(t)) return null;
    var m = t.match(/ (?:pelicula|peli|serie|caricatura|anime|documental|movie|show) (?:de|del|sobre|donde|en la que|en el que|que trata de|que se trata de|que era de|que habla de|con|about|where) (?:un |una |unos |unas |el |la |los |las )?(.+)$/);
    if (!m) return null;
    var cut = (" " + m[1] + " ").search(/ (pero|no me acuerdo|no recuerdo|cual|como se llama|buscala|buscalo|me la|me lo|puedes|podrias|sabes|y no|que no|creo|tal vez|but) /);
    var d = cleanName(cut >= 0 ? (" " + m[1] + " ").slice(0, cut + 1) : m[1]);
    if (describes) { var full = (cut >= 0 ? (" " + m[1] + " ").slice(0, cut + 1) : m[1]).trim().split(" ").filter(Boolean).slice(0, 16).join(" "); if (full.split(" ").length >= 2) d = full; }
    return d ? { q: d, tv: / (serie|show) /.test(t), plot: describes } : null;
  }
  function navAmbig(t) {
    var m = t.match(/^ (?:(?:y|pues|o|este|oye|a ver|bueno|mmm|hola|ok|okay|eh|ah|la verdad|mira|fijate) )*(?:las |los |unas |unos )?(peliculas|pelis|series|anime|animes) (?:(?:por favor|porfa|pls|ya|jaja|gracias|nada mas|nomas|solo) )*$/);
    return m ? navView(m[1]) : null;
  }
  function freeQuery(t, words) {
    var m = t.match(/ (de|del|sobre|acerca de|que trate de|que trate sobre|que hable de|relacionad[oa] con|about|on) (.+)$/);
    if (!m) return null;
    var w = m[2].trim().split(" ").filter(function (x) {
      if (QSTOP.indexOf(x) >= 0 || NEG.indexOf(x) >= 0 || NUMW[x] || /^\d+$/.test(x)) return false;
      for (var k in KIND) if (KIND[k].indexOf(x) >= 0) return false;
      for (var g in STEM.mood) if (stemHit(x, STEM.mood[g])) return false;
      return !/^(min|mins|minutos?|horas?|horitas?|media|hours?|pareja|familia|amigos|novi[oa]|espos[oa]|hijos|ninos|solo|sola)$/.test(x);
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
  /* 8 dic 2026 · Cómo se habla en los países que más visitan TatoCine (Chile 39 %, Guatemala 31 %, Honduras 19 %): voseo
   * («poneme», «recomendame», «mostrame», «decime»), muletillas («po», «cachai», «al tiro», «va pues», «maje») y palabras locales.
   * Se traducen a la forma neutra que ya entienden las reglas; los títulos no se tocan (solo palabras sueltas completas). */
  var DIALECT = [
    // pedidos educados → «ponme» (prueba real 8 dic: «quisiera que abras Toy Story uno» se buscaba como título entero)
    [/ (yo )?(quisiera|quiero|quiera|me gustaria|deseo|necesito|ocupo) (que )?(me |tu |usted )?(abras|abra|abrieras|pongas|ponga|pusieras|busques|busque|muestres|muestre|reproduzcas|reproduzca|pases|pase|pongas a reproducir) /g, " ponme "],
    [/ (yo )?(quisiera|quiero|me gustaria|deseo|necesito|ocupo) (que )?(me |nos )?(recomiendes|recomiende|recomendaras|sugieras|sugiera|aconsejes|aconseje) /g, " recomiendame "],
    [/ (me |nos )?(podrias|podria|puedes|puede|pudieras) (recomendar|sugerir|aconsejar)(me|nos)? /g, " recomiendame "],
    [/ (me |tu |usted )?(podrias|podria|puedes|puede|pudieras|pudiera|seria posible|serias tan amable de|me haces el favor de|hazme el favor de|haga el favor de)( que)?( me)? (abrir|poner|buscar|mostrar|reproducir|pasar|abrirme|ponerme|buscarme|mostrarme|pasarme) /g, " ponme "],
    [/ (licas|pelicas|pliculas|peliclas|peliculass|pelicolas|policulas|peliculasde) /g, " peliculas "], [/ (lica|pelica|plicula|pelicola) de /g, " pelicula de "],   // el dictado parte «películas» (prueba real 8 dic: «las licas de Rambo»)
    [/ recomendame /g, " recomiendame "], [/ recomendanos /g, " recomiendanos "], [/ poneme /g, " ponme "], [/ ponenos /g, " ponnos "], [/ ponele /g, " ponle "],
    [/ mostrame /g, " muestrame "], [/ mostranos /g, " muestranos "], [/ decime /g, " dime "], [/ contame /g, " cuentame "], [/ elegi /g, " elige "], [/ elegime /g, " eligeme "],
    [/ busca vos /g, " busca "], [/ pasame vos /g, " pasame "], [/ sabes vos /g, " sabes "], [/ queres /g, " quieres "], [/ podes /g, " puedes "], [/ tenes /g, " tienes "],
    [/ al tiro /g, " ya "], [/ altiro /g, " ya "], [/ (va pues|vaya pues|dale pues|ya pues) /g, " "], [/ (po|cachai|cachay|weon|wn|hueon|huevon|maje|mae|vos|bro|brother|loco|loca) /g, " "],
    [/ (cabros chicos|cabritos|chiquillos|patojos|patojas|patojitos|cipotes|cipotas|cipotillos|chamacos|chamaquitos|chiquitines) /g, " ninos "],
    [/ (mi polola|mi pololo|mi jana|mi jaña|mi cachito|mi media naranja) /g, " mi pareja "], [/ (la mara|los cuates|los muchachos|los broders|los panas|la gallada|los cabros) /g, " amigos "],
    [/ (e+m+|e{2,}h*|m{2,}|h+m+|a{2,}h*|u+m+|ehm+|mmm+) /g, " "],
    [/ (bacan|bacanes|chilero|chilera|chileros|chileras|chevere|cheveres|tuanis|macanuda|macanudo|buena onda|filete|cheque) /g, " buena "], [/ (fome|fomes) /g, " aburrida "]
  ];
  function dialect(t) { for (var i = 0; i < DIALECT.length; i++) t = t.replace(DIALECT[i][0], DIALECT[i][1]).replace(DIALECT[i][0], DIALECT[i][1]); return t.replace(/\s+/g, " "); }
  /* 8 dic 2026 · MEMORIA DE LA CONVERSACIÓN (lo que la IA acaba de mostrar): «pon la segunda», «de qué trata la tercera», «ponla»,
   * «quién actúa», «en qué año salió», «cuánto dura», «otra / ya la vi», «más reciente», «más corta», «algo parecido», «guárdala».
   * ctxQuery solo ENTIENDE la frase; qué se hace lo decide ctxDo (lista blanca de acciones) y solo si hay algo reciente en memoria.
   * strong = la frase solo tiene sentido con contexto («pon la segunda»); weak = podría ser una petición nueva («algo más corto»). */
  var ORDS = { primera: 0, primero: 0, primer: 0, first: 0, segunda: 1, segundo: 1, second: 1, tercera: 2, tercero: 2, tercer: 2, third: 2, cuarta: 3, cuarto: 3, fourth: 3,
    quinta: 4, quinto: 4, fifth: 4, sexta: 5, sexto: 5, septima: 6, septimo: 6, setima: 6, octava: 7, octavo: 7, novena: 8, noveno: 8, decima: 9, decimo: 9,
    ultima: -1, ultimo: -1, last: -1, "1": 0, "2": 1, "3": 2, "4": 3, "5": 4, "6": 5, "7": 6, "8": 7, "9": 8, "10": 9,
    uno: 0, dos: 1, tres: 2, cuatro: 3, cinco: 4, seis: 5, siete: 6, ocho: 7, nueve: 8, diez: 9 };
  var ORD_TAIL = " pelicula peli pelis serie opcion de la del las los esas estas esa esta ese ahi lista listado que me mostraste mostro salio salieron recomendaste " +
    "por favor porfa pls please ya gracias jaja ja jeje xd ok okay oye mmm pues bueno este y tambien resultado resultados saga parte one option of them those tu usted nos dijiste pusiste ";
  var ASKS = [
    ["cast", / ((quien|quienes) (actua|actuan|sale|salen|trabaja|trabajan|aparece|aparecen|protagoniza|protagonizan|es el protagonista|es la protagonista|la protagoniza|lo protagoniza|esta en ella|estan en ella)|reparto|elenco|que actores|los actores|protagonistas?|who stars|who is in it|the cast) /],
    ["year", / (de que ano es|que ano es|en que ano|cuando salio|cuando se estreno|cuando la estrenaron|cuando la sacaron|ano de estreno|de cuando es|que tan nueva es|que tan vieja es|what year|when did it come out) /],
    ["runtime", / (cuanto dura|cuanto tiempo dura|que tan larga es|que tan largo es|cuanto mide|su duracion|cuantas horas dura|how long is it) /],
    ["seasons", / (cuantas temporadas|cuantos capitulos|cuantos episodios|how many seasons|how many episodes) /],
    ["director", / (quien (la|lo) dirigio|quien dirigio|quien es el director|quien es la directora|el director|la directora|quien la hizo|who directed) /],
    ["rating", / (es buena|esta buena|vale la pena|que calificacion|que puntuacion|que nota tiene|como esta calificada|que tan buena es|is it good) /],
    ["genre", / (de que genero es|que genero es|que tipo de pelicula es|que tipo de serie es|what genre) /],
    ["plot", / (de que trata|de que se trata|que trata|de que va|sinopsis|la trama|cual es la trama|un resumen|resumen de|cuentame de (ella|esa|esta|la)|cuentame mas|what is it about|whats it about) /]
  ];
  var FILLW = " por favor porfa pls please ya gracias jaja ja jeje xd ok okay oye mmm pues bueno este a ver la verdad hola po ";
  function stripFill(t) {
    var w = t.trim().split(" ");
    while (w.length && FILLW.indexOf(" " + w[0] + " ") >= 0) w.shift();
    while (w.length && FILLW.indexOf(" " + w[w.length - 1] + " ") >= 0) w.pop();
    return " " + w.join(" ") + " ";
  }
  /** «algo parecido a Harry Potter» (un título) ≠ «algo parecido a esa» (lo que se acaba de mostrar). */
  function similarToTitle(t) {
    var m = stripFill(t).match(/ (parecid[ao]s?|similar(es)?|como|estilo) (.*)$/); if (!m) return false;
    var tail = (" " + m[3]).replace(/^ (a |al |de |del )?(la |el |los |las )?/, " ").trim();
    if (!tail || /^(esa|esta|ese|este|ella|eso|esas|esos|that|it|la (primera|segunda|tercera|ultima)|el (primero|segundo|tercero|ultimo)|pelicula|peli|serie|opcion)\b/.test(tail)) return false;
    return tail.split(" ").filter(function (x) { return x.length >= 3; }).length >= 1 && !/^(que|para|pero|y)$/.test(tail.split(" ")[0]);
  }
  function ctxQuery(t) {
    var out = null, words = t.trim().split(" "), idx = null, strong = false;
    // «la segunda», «el tercero», «la opción 2», «número 3», «la última»
    for (var i = 0; i < words.length && idx == null; i++) {
      var w = words[i], prev = words[i - 1] || "", prev2 = words[i - 2] || "";
      if (!(w in ORDS)) continue;
      var numberWord = /^(uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|[0-9]+)$/.test(w);
      var okPrev = /^(opcion|numero|n|no)$/.test(prev) || (!numberWord && /^(la|el|lo|the)$/.test(prev)) || (numberWord && /^(la|el)$/.test(prev) && !/^(las|los)$/.test(prev2) && /^(opcion|numero)$/.test(prev2)) ||
        (numberWord && /^(la|el)$/.test(prev) && /^(pon\w*|reproduc\w*|abr\w*|quiero|dame|ver|guarda\w*|info|a|dale|play|muestra\w*|mostra\w*|de|agrega\w*)$/.test(prev2));
      if (!okPrev) continue;
      var rest = words.slice(i + 1).filter(function (x) { return ORD_TAIL.indexOf(" " + x + " ") < 0; });
      var restTxt = " " + rest.join(" ") + " ";
      if (rest.length && !ASKS.some(function (a) { return a[1].test(restTxt); }) && !/ (parecid\w*|similar\w*|como esa|guarda\w*|info\w*|detalles?) /.test(restTxt)) continue;   // «la primera de John Wick»: es otra cosa
      idx = ORDS[w]; strong = true;
    }
    if (idx == null && / (ponla|ponlo|ponmela|ponmelo|pongala|pongalo|pongamela|ponganmela|reproducela|reproducelo|reproduzcala|dale play|dale a esa|esa misma|ese mismo|esa esta bien|me quedo con esa|me quedo con ese|quiero esa|quiero ese|quiero ver esa|quiero ver ese|pon esa|pon ese|ponga esa|ponga ese|abrela|abrelo|abrala|guardala|guardalo|guardela|guardamela|play it|play that one) /.test(t)) { idx = "sel"; strong = true; }
    var act = null, ask = null;
    for (var a = 0; a < ASKS.length && !ask; a++) if (ASKS[a][1].test(t)) ask = ASKS[a][0];
    if (ask) act = "ask";
    else if (/ (parecid[ao]s?|similar|similares|como esa|como esta|como ese|del estilo de esa|del mismo estilo|mas como esa|mas como esta|something similar|similar to that|like that one) /.test(t) && (idx != null || / (algo|una|uno|otra|otras|otro|otros|dame|pon|ponme|busca|quiero|recomiendame) /.test(t)) && !similarToTitle(t)) act = "similar";
    else if (/ (guarda\w*|agrega\w*|anade\w*|a mi cine|a favoritos|a mi lista|save it) /.test(t) && idx != null) act = "save";
    else if (/ (abr[ea]\w*|abrime|muestra\w*|mostra\w*|ensena\w*|info|informacion|detalles|ficha|details) /.test(t) && idx != null) act = "open";
    else if (/ (pon|ponla|ponlo|ponme|ponmela|pongala|pongamos|reproduce\w*|reproduzca\w*|dale|play|arranca|empieza|inicia|quiero ver|veamos|vamos a ver|mira|ver|esa misma|ese mismo|me quedo con|quiero esa|quiero ese) /.test(t) && idx != null) act = "play";
    else if (/ (otra|otras|otro|otros|otra opcion|otras opciones|ya la vi|ya las vi|ya vi esa|ya vi esas|ya lo vi|ya la he visto|ya las he visto|no me gusta esa|no me gustan esas|no me gusta ninguna|ninguna me gusta|mejor otra|mejor otras|algo diferente|algo distinto|diferentes|distintas|cambialas|show me others) /.test(t) && !/ (otra vez|de nuevo) /.test(t)) act = "more";
    else if (/ (mas reciente|mas recientes|mas nueva|mas nuevas|mas nuevo|mas nuevos|mas actual|mas actuales|de estreno|mas moderna|mas modernas|recientes|newer|more recent) /.test(t)) act = "recent";
    else if (/ (mas corta|mas cortas|mas corto|mas cortos|no tan larga|no tan largas|no tan largo|menos larga|menos largas|que dure menos|dure menos|cortita|cortitas|shorter) /.test(t)) act = "short";
    else if (/ (mas vieja|mas viejas|mas antigua|mas antiguas|mas clasica|de antes|older) /.test(t)) act = "old";
    else if (idx != null) act = "open";
    if (!act) return null;
    out = { act: act, strong: strong };
    if (idx != null) out.idx = idx;
    if (ask) out.ask = ask;
    return out;
  }
  /* 8 dic 2026 · ÓRDENES DE LA APP (pedido del dueño: «que controle todo TatoCine»). Cada una es una acción de una LISTA BLANCA
   * (appDo) que usa funciones reales de la app; el texto nunca se ejecuta. Perfiles: borrar o editar NUNCA (se hace a mano).
   * Lo único que borra es «Continuar viendo», y siempre pregunta antes y deja Deshacer. */
  var COUNTRIES = [["guatemala", "GT"], ["chile", "CL"], ["honduras", "HN"], ["el salvador", "SV"], ["salvador", "SV"], ["nicaragua", "NI"], ["costa rica", "CR"], ["panama", "PA"], ["mexico", "MX"],
    ["peru", "PE"], ["colombia", "CO"], ["venezuela", "VE"], ["ecuador", "EC"], ["bolivia", "BO"], ["paraguay", "PY"], ["uruguay", "UY"], ["argentina", "AR"], ["republica dominicana", "DO"],
    ["puerto rico", "PR"], ["estados unidos", "US"], ["usa", "US"], ["eeuu", "US"], ["espana", "ES"], ["brasil", "BR"], ["canada", "CA"], ["reino unido", "GB"], ["francia", "FR"], ["alemania", "DE"],
    ["italia", "IT"], ["japon", "JP"], ["corea", "KR"], ["india", "IN"], ["australia", "AU"]];
  var SRVN = { uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9 };
  function appQuery(t) {
    var s0 = stripFill(t);
    // Perfiles: eliminar o editar nunca (manual); crear u otro → se abre el selector de perfiles
    if (/ (elimin\w*|borr\w*|quit\w*|delete|remove|edit\w*|modific\w*|renombr\w*) (el |la |un |una |mi |este |ese |al |a )?(perfil|perfiles|usuario|usuarios|profile)/.test(t)) return { a: "noprofile" };
    if (/ (crea\w*|nuevo|nueva|otro|otra|agreg\w*|anad\w*|add|new|hac\w*) (un |una |otro |mi |el )?(perfil|usuario|profile)/.test(t) || / (perfil|usuario) (nuevo|nueva|mas|extra) /.test(t)) return { a: "profiles" };
    if (/ (olvida\w*|borra\w*|elimina\w*|resetea\w*) (todo )?(lo que (has )?aprendi\w*|lo aprendido|tus aprendizajes|lo que sabes de mis (pedidos|respuestas)) /.test(t)) return { a: "forget" };
    // Borrar «Continuar viendo» (con confirmación)
    if (/ (borr\w*|elimin\w*|limpi\w*|vaci\w*|quit\w*|delete|clear|resete\w*) /.test(t) && / (historial|continuar viendo|seguir viendo|lo que (estaba|estoy|estabamos) viendo|vistas|visto|vistos|a medias|history|continue watching) /.test(t) &&
      !/ (favoritos|mi cine|mi lista|perfil|datos|cuenta|todo tatocine|la app|busqueda|busquedas) /.test(t)) return { a: "clearcont" };
    // Servidor predeterminado: «cambia el servidor predeterminado a opción 2»
    var sv = t.match(/ (servidor|server|opcion|op|reproductor)( predeterminad[oa]| por defecto| principal| default)? (a |al |en |por |como )?(la |el )?(opcion |op |servidor |numero )?(uno|dos|tres|cuatro|cinco|seis|siete|[1-9]) /);
    if (sv && / (cambi\w*|pon\w*|usa\w*|us[ae]\w*|dej\w*|establec\w*|configur\w*|predeterminad\w*|por defecto|default|set|elige|elij\w*|quiero) /.test(t) && / (servidor|server|predeterminad\w*|por defecto|default|reproductor) /.test(t))
      return { a: "server", n: SRVN[sv[6]] || Number(sv[6]) };
    // Maratón de películas (de Mi cine). «maratón de Harry Potter» es una saga y sigue su camino.
    var mi = t.indexOf(" maraton "); if (mi < 0) mi = t.indexOf(" marathon ");
    if (mi >= 0) { var after = stripFill(" " + t.slice(mi + 9)).trim(); if (!after || /^(de |en )?(peliculas|pelis|cine|mi cine|peliculas de mi cine|pelis de mi cine|movies)?( de mi cine| en mi cine)?$/.test(after)) return { a: "marathon" }; }
    // Guardar lo ya visto: «guárdame mis últimas películas vistas» / «la última película vista»
    if (/ (guard\w*|agreg\w*|anad\w*|save|mete\w*) /.test(t) && / (vist[ao]s?|que (he|hemos|e) visto|que vi|que vimos|historial|watched) /.test(t)) {
      var one = / (la|el|lo) ultim[ao] (pelicula |peli |serie |que )?(vist[ao]|que (vi|he visto|vimos))| (la|el) ultim[ao] (pelicula|peli|serie) /.test(t) && !/ ultim[ao]s /.test(t);
      return { a: "savewatched", n: one ? 1 : 10, type: / (series|serie) /.test(t) ? "tv" : / (peliculas|pelicula|pelis|peli) /.test(t) ? "movie" : "" };
    }
    // Lo más visto / tendencias de un país
    var reg = null, regName = "";
    for (var c = 0; c < COUNTRIES.length && !reg; c++) if (t.indexOf(" " + COUNTRIES[c][0] + " ") >= 0) { reg = COUNTRIES[c][1]; regName = COUNTRIES[c][0]; }
    if (!reg && / (mi pais|aqui|aca|en este pais|donde vivo) /.test(t)) reg = "me";
    if (/ (mas vist[ao]s?|mas popular\w*|tendencia\w*|top ?(1|10|uno|diez)?|numero (uno|1)|lo que (se ve|ven|mas ven|esta de moda)|de moda|trending|most watched|most popular) /.test(t) && (reg || / (ahora|ahorita|hoy|esta semana|en este momento|actualmente) /.test(t))) {
      return { a: "trend", region: reg === "me" || !reg ? "" : reg, kind: / (serie|series) /.test(t) ? "tv" : "movie",
        one: / (top ?(1|uno)|numero (uno|1)|la mas vist[ao]|el mas vist[ao]|la (pelicula|peli|serie) mas|el (pelicula|serie) mas|la mas popular|cual es la mas) /.test(t) && !/ (top ?(10|diez)|las mas|los mas|tendencias) /.test(t) };
    }
    // Legal
    if (/ (terminos|condiciones|aviso legal|legales|politica de privacidad|politicas|licencia|privacy policy|terms) /.test(t) && (/ (ver|abr\w*|muestr\w*|mostr\w*|quiero|leer|lee\w*|cuales|donde|que dicen|ensen\w*|open|show|llev\w*) /.test(t) || s0.split(" ").filter(Boolean).length <= 3)) return { a: "legal" };
    if (/^ (legal|lo legal|la parte legal|seccion legal) $/.test(s0)) return { a: "legal" };
    // Preguntas sobre TatoCine (respuestas exactas, de ingeniería)
    if (/ (quien|quienes) (es |son |fue |seria )?(el |la |los |las |tu |su |tus |sus )?(creador|creadora|creadores|creadora|creadores|fundador|fundadora|fundadores|dueno|duena|autor|autora|desarrollador\w*|programador\w*|ceo|owner|creator|founder)/.test(t) ||
      (/ (como|cuando|donde) (te |lo |la )?(crearon|hicieron|nacio|naciste) /.test(t) || / quien es (tu|su) (papa|padre|mama|madre|jefe|jefa|dueno|duena) /.test(t)) && !/ (pelicula|serie|peli) /.test(t) ||
      / quien(es)? (te |lo |la |los |las )?(creo|crearon|hizo|hicieron|invento|fundo|programo|programaron|desarrollo|desarrollaron|construyo|diseno) (a )?(tatocine|la app|esta app|la aplicacion|esta aplicacion|esto|esta pagina|la pagina)? ?/.test(t) && !/ (pelicula|serie|peli) /.test(t) ||
      / quien (te |lo |la )?(creo|hizo|invento|fundo|programo|desarrollo|construyo|diseno) (a )?(tatocine|la app|esta app|la aplicacion|esta aplicacion|esto|esta pagina|la pagina)? ?/.test(t) && !/ (pelicula|serie|peli) /.test(t) ||
      / who (made|created|built|founded|owns) /.test(t)) return { a: "about", k: "creator" };
    if (/ (tecnologia\w*|lenguaje\w* de programacion|lenguajes|programad[ao] en|en que lenguaje|que lenguaje|con que (esta |estas |fue |es )?(hech[ao]|construid[ao]|programad[ao]|desarrollad[ao])|codigo fuente|framework\w*|stack|hech[ao] con|construid[ao]|desarrollad[ao] con|built with|made with|tech stack) /.test(t) && !/ (pelicula|serie|documental|docu) /.test(t)) return { a: "about", k: "tech" };
    if (/ (datos|informacion personal|privacidad|espia\w*|rastre\w*|cookies|my data|personal (data|information)|vend\w* (mis|los) datos|roban|robando|robar|roba|robaron|recolect\w*|recopil\w*|que sabe\w* de mi|que guarda\w* de mi|es segur[ao]|me graba\w*|me escucha\w*|privacy|tracking) /.test(t) &&
      !/ (curios\w*|interesante\w*|fun facts|borr\w*|elimin\w*|limpi\w*|resete\w*|exporta\w*|respaldo|copia de seguridad|backup|qr|moviles|pelicula|serie) /.test(t)) return { a: "about", k: "data" };
    if (/ (algoritmo|algorithm|como (me )?recomiend\w*|como (eliges|elige|escoges|escoge|decides|decide) (que|lo que|las|los)|por que me recomiend\w*|como funcionan las recomendaciones|como funciona hecho para ti|como sabes lo que me gusta) /.test(t)) return { a: "about", k: "algo" };
    if (/ (como funcionas|como funciona (la ia|tatocine ia|el asistente|esta ia|la inteligencia|tu cerebro)|como piensas|como me entiendes|como entiendes|como trabajas|eres (chatgpt|una ia|inteligencia artificial|un robot|real|humano|humana|una persona)|usas (chatgpt|inteligencia artificial|ia|internet)|que eres|quien eres|how do you work|what are you|are you (chatgpt|an ai|a robot|human)) /.test(t)) return { a: "about", k: "ia" };
    if (/ (que (puedes|sabes|podes|puede|sabe) hacer|que mas (puedes|sabes|haces)|para que sirves|en que me (puedes|podes|puede) ayudar|que comandos|what can you do) /.test(t)) return { a: "about", k: "caps" };
    return null;
  }
  /** «llámame señora», «soy mujer», «dígame señor»: cómo prefiere que le llame la IA (se guarda en el perfil). */
  function tratoQuery(t, bare) {
    if (/ (llamame|llameme|dime|digame|tratame|trateme|dirigete a mi como|prefiero|soy|me dices|me dice|me llamas|me llama|decime|call me|i am|im) (de |como )?(una |un )?(senora|senorita|dama|mujer|chica|muchacha|ma am|madam|mrs|miss|ms|woman) /.test(t)) return "sra";
    if (/ (llamame|llameme|dime|digame|tratame|trateme|dirigete a mi como|prefiero|soy|me dices|me dice|me llamas|me llama|decime|call me|i am|im) (de |como )?(un |una )?(senor|caballero|hombre|chico|muchacho|sir|mister|mr|man) /.test(t)) return "sr";
    // «prefiero que me digas señor», «que me llames señora», «me gustaría que me trate de señor»
    var V = "(que )?(me |a mi me )?(digas|diga|llames|llame|trates|trate|digan|llamen|hables|hable|dirijas|dirija)( a mi)? (de |como )?(un |una |el |la )?";
    if (new RegExp(" " + V + "(senora|senorita|dama|mujer|madam|mrs|miss) ").test(t)) return "sra";
    if (new RegExp(" " + V + "(senor|caballero|hombre|sir|mister|mr) ").test(t)) return "sr";
    if (bare) {
      // 8 dic 2026 (prueba real en producción): al preguntar el trato, CUALQUIER frase con solo una de las dos palabras vale
      // («prefiero que me digas señor», «que señor», «señor por favor vos»); si dice las dos, se vuelve a preguntar
      var fem = / (senora|senorita|dama|mujer|femenino|madam|mrs|miss|ms|woman|ma am) /.test(t), mas = / (senor|caballero|hombre|masculino|sir|mister|mr|man) /.test(t);
      if (/ (senor|senora|senores) (de|del) (los|las|la|el) /.test(t)) fem = mas = false;   // «El señor de los anillos» es un título
      if (fem && !mas) return "sra";
      if (mas && !fem) return "sr";
      t = stripFill(t);
      if (/^ (la |el )?(senora|senorita|dama|mujer|sra|madam|ma am|mrs|ms|miss|femenino)( por favor| porfa| gracias)? $/.test(t)) return "sra";
      if (/^ (el |la )?(senor|caballero|hombre|sr|sir|mister|mr|masculino)( por favor| porfa| gracias)? $/.test(t)) return "sr";
    }
    return null;
  }
  /** «voz de mujer», «cambia la voz»: "f", "m" o "?" (hay que preguntar). `bare`: responde a la pregunta, vale decir solo «mujer». */
  function vozQuery(text, bare) {
    var t = norm(text), F = "(?:mujer|femenin[oa]|female|wom[ae]n(?: s)?)", M = "(?:hombre|masculin[oa]|varon|male|m[ae]n(?: s)?)";
    if (bare) {
      t = " " + t.replace(/ (?=(la|el|de|del|con|una?|voz|voice|the|an?|que|sea|usa|use|quiero|prefiero|elijo|mejor|pues|por|favor|porfa|gracias|please|i|want|prefer)(?= ))/g, "\n").replace(/\n\S+/g, "").trim() + " ";
      if (new RegExp("^ " + F + " $").test(t)) return "f";
      if (new RegExp("^ " + M + " $").test(t)) return "m";
      return new RegExp(" (" + F + " (o|or) " + M + "|" + M + " (o|or) " + F + ") ").test(t) ? "?" : null;
    }
    var V = " (cambi\\w+|pon\\w*|us[aeo]\\w*|quiero|prefiero|habl\\w+|change|switch|use|set|speak)( me| a| to| con| with| in| de| la| el| tu| su| una| the| your)* ";
    if (new RegExp(V + "(voz (de )?(una )?" + F + "|" + F + " voice) ").test(t)) return "f";
    if (new RegExp(V + "(voz (de )?(un )?" + M + "|" + M + " voice) ").test(t)) return "m";
    return / (cambi\w+|change|switch)( me| de| la| tu| su| the| your)* (voz|voice)( por favor| porfa| please)? $/.test(t) ? "?" : null;
  }
  /* 8 dic 2026 · INTELIGENCIA DE DESCUBRIMIENTO (ideas del «Cinema Intelligence Engine» que sugirió ChatGPT, reescritas en ES5 para que
   * funcione igual en TV, navegadores viejos y apps; el catálogo es TMDB en vivo y los gustos son los del perfil, como siempre):
   *   «algo parecido a Interstellar» → similares · «de terror de los 90» → década · «antiguas que valgan la pena» → clásicos
   *   «algo que casi nadie conozca» → joyas · «algo corto para antes de dormir» · «que me haga pensar» · «giros inesperados»
   *   «nostalgia» · «una saga para el fin de semana» · «el mood de hoy». */
  /* 8 dic 2026 · LISTAS ARMADAS POR LA IA («me armas una lista de Navidad», «hazme un maratón de películas navideñas»,
   * «créame una lista para ver más tarde llamada Navidad con los 5 clásicos de Navidad más vistos de la historia»,
   * «ayúdame a crear una playlist para ver en Año Nuevo con toda mi familia»). Entiende tema (fiestas, género, década, tema,
   * idioma, joyas/clásicos), cantidad, nombre, «Ver más tarde» y familia (si no dice si hay niños, lo pregunta). */
  var PL_HOLI = [
    [/ (navidad\w*|navideñ\w*|navide\w*|christmas|noche ?buena|santa claus) /, 207317, ["Navidad", "Christmas"], "fun"],
    [/ (ano nuevo|fin de ano|new year\w*|31 de diciembre) /, 613, ["Año Nuevo", "New Year"], "fun"],
    [/ (halloween|noche de brujas|dia de muertos|dia de los muertos) /, 3335, ["Halloween", "Halloween"], "horror"],
    [/ (san valentin|dia del amor|14 de febrero|valentine\w*) /, 160404, ["San Valentín", "Valentine's"], "romance"],
    [/ (accion de gracias|thanksgiving) /, 4543, ["Acción de Gracias", "Thanksgiving"], "fun"],
    [/ (verano|vacaciones de verano|summer) /, 13088, ["Verano", "Summer"], null]
  ];
  var PL_GEN = [
    [/ (comedia\w*|chistos\w*|de risa|para reir|graciosa\w*) /, 35, ["Comedias", "Comedies"]],
    [/ (terror|horror|miedo|de sustos|espantos\w*) /, 27, ["Terror", "Horror"]],
    [/ (accion|balazos|peleas) /, 28, ["Acción", "Action"]],
    [/ (romantic\w*|romance\w*|de amor|amorosas) /, 10749, ["Románticas", "Romance"]],
    [/ (ciencia ficcion|sci ?fi|espaciales|del espacio) /, 878, ["Ciencia ficción", "Sci-fi"]],
    [/ (animad\w*|animacion|caricaturas|dibujos animados|de pixar|de disney) /, 16, ["Animadas", "Animated"]],
    [/ (suspenso|suspense|thriller\w*) /, 53, ["Suspenso", "Thrillers"]],
    [/ (drama\w*) /, 18, ["Dramas", "Dramas"]],
    [/ (aventura\w*) /, 12, ["Aventuras", "Adventure"]],
    [/ (fantasia|fantastic\w*|de magia) /, 14, ["Fantasía", "Fantasy"]],
    [/ (crimen\w*|criminal\w*|policiac\w*|de mafia\w*|de gangster\w*) /, 80, ["Crimen", "Crime"]],
    [/ (misterio\w*|detective\w*) /, 9648, ["Misterio", "Mystery"]],
    [/ (guerra|belic\w*) /, 10752, ["Bélicas", "War"]],
    [/ (western\w*|vaquer\w*|del oeste) /, 37, ["Western", "Western"]],
    [/ (musical\w*) /, 10402, ["Musicales", "Musicals"]],
    [/ (documental\w*) /, 99, ["Documentales", "Documentaries"]]
  ];
  var NUMS = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20 };
  function playlistQuery(t) {
    if (!/ (lista|listas|playlist|play list|maraton|coleccion|seleccion) /.test(t)) return null;
    var verb = / (arm\w*|hazme|haz|hacer|haces|hagas|crea\w*|crear|prepar\w*|ayud\w*|genera\w*|dame|quiero|quisiera|necesito|me gustaria|podrias|puedes|pudieras|organiza\w*|junta\w*|recopila\w*|make|create|build) /.test(t);
    if (!verb) return null;
    if (/ (borra|elimina|quita|abre|abreme|muestrame|ver mi|ir a|abrir) (la |mi |mis )?(lista|listas) /.test(t) && !/ (arm|crea|haz|hazme)/.test(t)) return null;
    if (/ (agreg|anad|guard|mete|meter|pon|poner|quit|sac)\w* (esta |esto |este |la |el |eso )?(pelicula |serie )?(a|en|de) (la |mi )?(lista|playlist) /.test(t) && !/ (arm|crea|haz |hazme|prepar)/.test(t)) return null;
    var sp = { n: null, name: null, later: false, family: false, kids: null, holi: null, theme: "" };
    var nm = t.match(/ (?:los |las |unos |unas |top |con )?(\d{1,2}|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte) (?:peliculas|pelis|series|titulos|clasicos|mejores|mas|grandes|buenas|navidenas|de terror|comedias|cintas|films) /);
    if (nm) sp.n = Math.max(3, Math.min(20, /^\d+$/.test(nm[1]) ? +nm[1] : NUMS[nm[1]]));
    var nmm = t.match(/ (?:llamada|llamado|que se llame|con el nombre(?: de)?|de nombre|titulada|titulado|nombre) (?:de )?(.+?)(?= y (?:a|que|con|le|me|ponle|agrega|anade|mete)| con | que | para | donde | ponle | agrega\w* | anade | mete | por favor |$| $)/);
    if (nmm) { var nn = nmm[1].trim().split(" ").slice(0, 4).join(" "); if (nn.length >= 2) sp.name = nn.charAt(0).toUpperCase() + nn.slice(1); }
    if (/ (ver mas tarde|para despues|para luego|watch later) /.test(t) && !sp.name) sp.later = true;
    if (/ (familia|familiar|familiares|en familia|toda la familia|con mis (hijos|papas|padres|sobrinos|primos|abuelos)|con la familia) /.test(t)) sp.family = true;
    if (/ (con (los |mis |unos )?(ninos|ninas|hijos|hijas|peques|nenes|sobrinitos|chiquitos|pequenos)|para (ninos|los ninos|los peques|mis hijos)|infantil\w*|apta para todo publico|para todo publico) /.test(t)) { sp.family = true; sp.kids = true; }
    if (/ (solo adultos|sin ninos|no hay ninos|para adultos|de adultos|no importa el contenido) /.test(t)) sp.kids = false;
    for (var i = 0; i < PL_HOLI.length; i++) if (PL_HOLI[i][0].test(t)) { sp.holi = i; break; }
    // el tema: lo que viene después de «lista / playlist / maratón (de | con | para) …» sin el nombre ni la cantidad
    var th = t.replace(/ (?:llamada|llamado|que se llame|con el nombre(?: de)?|de nombre|titulada|titulado) .+?(?= y | con | que | para |$| $)/, " ");
    var tm = th.match(/ (?:lista|listas|playlist|play list|maraton|coleccion|seleccion) (.*)$/);
    sp.theme = tm ? (" " + tm[1] + " ").replace(/ (para ver mas tarde|ver mas tarde|para despues|por favor|porfa|gracias|y anadir|y agregar|y meter|y poner|anade|agrega|mete|pon|jaja\w*|jeje\w*|pls|plis|ya|ok|okay|oye|mmm|pues|bueno|porfis) /g, " ").replace(/ +/g, " ").trim() : "";
    if (!sp.theme) sp.theme = (" " + th + " ").replace(/ (si|gracias|me|podrias|puedes|pudieras|arma\w*|haz|hazme|hacer|crea\w*|una|un|la|el|lista|playlist|maraton|agrega\w*|anade|por favor|porfa|ver mas tarde|a|de|con|y) /g, " ").replace(/ (si|gracias|me|podrias|puedes|arma\w*|haz|hazme|crea\w*|una|un|la|el|lista|playlist|maraton|agrega\w*|a|de|con|y) /g, " ").replace(/ +/g, " ").trim();
    for (var gi = 0; gi < PL_GEN.length; gi++) if (PL_GEN[gi][0].test(t)) { sp.gen = gi; break; }
    // «quiero hacer un maratón de películas», «maratón de mi cine»: el Maratón de la app, como antes
    if (!/ (lista|listas|playlist|play list|coleccion|seleccion) /.test(t) && sp.holi == null && sp.gen == null && !sp.family && !sp.n && /^(de )?(las |mis |unas )?(peliculas|pelis|series|mi cine|de mi cine)?( de mi cine)?$/.test(sp.theme)) return null;
    if (sp.holi == null && sp.gen == null && !sp.family && sp.theme) {     // «maratón de Star Wars», «lista con las de Harry Potter»: es la saga de siempre
      var sb = parse(" quiero ver " + sp.theme + " ", "kind"); if (sb.saga || sb.universe || sb.sagaAsk || sb.pick) return null;
    }
    sp.top = / (mas vist\w*|mas popular\w*|de la historia|de todos los tiempos|clasic\w*|mejores|imperdibles|famos\w*|tipic\w*|tradicional\w*) /.test(t);
    return sp;
  }
  var pendingPl = null;
  function playlistFlow(sp) {
    var kidP = typeof isKidProfile === "function" && isKidProfile();
    if (kidP || wizardState.kids) sp.kids = true;
    // ¿de qué? (sin fiesta ni tema reconocible)
    var sub = sp.holi == null && sp.theme ? parse(" quiero ver " + sp.theme + " ", "kind") : {};
    if (sp.holi == null && sp.gen == null && !sub.mood && !sub.topic && !sub.since && !sub.until && !sub.disc && !sub.lang && !sub.saga && !sub.kind && !sub.similar && !sub.universe && !sp.family) {
      pendingPl = sp; renderChips(); botSay(["pl_cual"]); focusFirst(); return;
    }
    if (sub.saga || sub.universe) {                                     // «una lista con las de Harry Potter»: la saga en orden, con «Guardar»
      pendingPl = null; if (sub.universe) universeFlow(sub.universe); else sagaFlow({ saga: sub.saga, q: sub.saga, title: true }); return;
    }
    if (sp.family && sp.kids == null) { pendingPl = sp; renderChips(); botSay(["pl_kids"]); focusFirst(); return; }
    pendingPl = null; renderChips();
    busy = true; botSay(["pl_arma"]);
    var n = sp.n || 10, h = sp.holi != null ? PL_HOLI[sp.holi] : null, gn = sp.gen != null ? PL_GEN[sp.gen] : null;
    var kind = sub.kind === "tv" ? "tv" : "movie";
    if (gn && gn[1] === 10752 && kind === "tv") gn = null;
    var mood = sub.mood && sub.mood !== "any" ? WIZARD_OPTIONS.moods.filter(function (m) { return m.k === sub.mood; })[0] : null;
    if (sp.kids && mood && WIZARD_OPTIONS.kidMoods.indexOf(mood.k) < 0) mood = null;
    if (gn) mood = null;                                                // «comedias» = SOLO comedias (el ánimo «diversión» mezclaba otros géneros)
    if (sp.kids && gn && [27, 53, 80, 10752, 9648].indexOf(gn[1]) >= 0) gn = null;
    var base = "&include_adult=false&sort_by=" + (sub.disc === "gems" ? "vote_average.desc" : "vote_count.desc") + "&vote_count.gte=" + (h ? 60 : sub.disc === "gems" ? 300 : 250);
    if (sub.disc === "gems") base += "&vote_count.lte=2500&vote_average.gte=7.1";
    else if (sub.disc === "classic" || sub.disc === "top") base += "&vote_average.gte=7.3";
    else if (!h) base += "&vote_average.gte=6.4";
    var df = kind === "movie" ? "primary_release_date" : "first_air_date";
    if (sub.since) base += "&" + df + ".gte=" + sub.since + "-01-01";
    if (sub.until) base += "&" + df + ".lte=" + sub.until + "-12-31";
    if (!sub.until) base += "&" + df + ".lte=" + new Date().toISOString().slice(0, 10);
    if (sub.lang) base += "&with_original_language=" + sub.lang;
    if (sub.topic && WIZARD_TOPICS[sub.topic]) base += "&with_keywords=" + encodeURIComponent(WIZARD_TOPICS[sub.topic].kw);
    var without = [];
    if (sp.kids) { base += kind === "movie" ? "&certification_country=US&certification.lte=PG" : ""; without = [27, 53, 80, 10752, 9648]; }
    else if (sp.family) { if (kind === "movie") base += "&certification_country=US&certification.lte=PG-13"; without = [27]; }
    if (without.length) base += "&without_genres=" + without.join(",");
    var q1 = base + (h ? "&with_keywords=" + h[1] : "") + (gn ? "&with_genres=" + gn[1] : "") + (mood && mood[kind] ? "&with_genres=" + encodeURIComponent(mood[kind]) : "");
    var q2 = base + (sp.family || sp.kids ? "&with_genres=" + (sp.kids ? "10751|16" : "10751|35|12") : (mood && mood[kind] ? "&with_genres=" + encodeURIComponent(mood[kind]) : h && h[3] ? "&with_genres=" + encodeURIComponent((WIZARD_OPTIONS.moods.filter(function (m) { return m.k === h[3]; })[0] || {})[kind] || "") : ""));
    var get = function (q, pg) { return fetchTMDB("/discover/" + kind, q + "&page=" + pg).then(function (d) { return (d && d.results) || []; }).catch(function () { return []; }); };
    Promise.all([get(q1, 1), get(q1, 2), get(q1, 3)]).then(function (r) {
      var list = [].concat.apply([], r);
      // pocas de la fiesta (Año Nuevo tiene muy pocas): se completa con las más vistas para ver en familia / del ánimo
      return list.length >= n + 4 || !h ? list : Promise.all([get(q2, 1), get(q2, 2)]).then(function (r2) { return list.concat([].concat.apply([], r2)); });
    }).then(function (list) {
      var seen = {}, fresh = [];
      list.forEach(function (x) { if (seen[x.id] || !(x.poster_path || x.backdrop_path) || x.adult || !/[a-zA-Z\u00c0-\u024f]/.test(x.title || x.name || "")) return; seen[x.id] = 1; x._t = kind; fresh.push(x); });
      return (sp.kids ? kidsFilterSearch(fresh.map(function (x) { return kind === "tv" ? mapTvResult(x) : mapMovieResult(x); }), fresh.length).then(function (ok) { var keep = {}; (ok || []).forEach(function (x) { keep[x.id] = 1; }); return fresh.filter(function (x) { return keep[x.id]; }); }) : Promise.resolve(fresh));
    }).then(function (fresh) {
      if (fresh.length >= n || !h || fresh._more) return fresh;          // pocas de la fiesta para niños/familia: se completa con las más vistas en familia
      return Promise.all([get(q2, 1), get(q2, 2), get(q2, 3)]).then(function (r3) {
        var have = {}; fresh.forEach(function (x) { have[x.id] = 1; });
        var extra = [].concat.apply([], r3).filter(function (x) { if (have[x.id] || !(x.poster_path || x.backdrop_path)) return false; have[x.id] = 1; x._t = kind; return true; });
        return (sp.kids ? kidsFilterSearch(extra.map(function (x) { return kind === "tv" ? mapTvResult(x) : mapMovieResult(x); }), extra.length).then(function (ok) { var keep = {}; (ok || []).forEach(function (x) { keep[x.id] = 1; }); return extra.filter(function (x) { return keep[x.id]; }); }) : Promise.resolve(extra))
          .then(function (ex) { return fresh.concat(ex); });
      });
    }).then(function (fresh) {
      busy = false;
      if (fresh.length < 3) { botSay(["pl_none"]); return; }
      // lo más visto primero; a igualdad, lo que va con sus gustos
      fresh.forEach(function (x, i) { x._o = i - (sp.top ? 0 : tasteBonus(x) * 4) + (gn && (x.genre_ids || [])[0] !== gn[1] ? 60 : 0); });   // «comedias»: primero donde la comedia es el género PRINCIPAL
      fresh.sort(function (a, b) { return a._o - b._o; });
      var parts = fresh.slice(0, n).map(function (x) { return { id: x.id, type: kind, title: x.title || x.name, bg: x.backdrop_path || x.poster_path, poster: x.poster_path, year: yearOf(x), rating: x.vote_average, desc: x.overview, genre_ids: x.genre_ids }; });
      var label = h ? L(h[2][0], h[2][1]) + (gn ? " · " + L(gn[2][0], gn[2][1]) : "") : gn ? L(gn[2][0], gn[2][1]) + (sub.since ? L(" de los ", " from the ") + (sub.since >= 2000 ? sub.since : String(sub.since).slice(2)) : "") : mood ? wizardOptionLabel(mood) : sub.topic && WIZARD_TOPICS[sub.topic] ? L(WIZARD_TOPICS[sub.topic].es, WIZARD_TOPICS[sub.topic].en) : sub.since ? L("De los ", "From the ") + (sub.since >= 2000 ? sub.since : String(sub.since).slice(2)) : sub.disc === "gems" ? L("Joyas", "Gems") : sub.disc === "classic" ? L("Clásicos", "Classics") : L("Para ver", "To watch");
      if (sp.family && !h && !gn) label = L("En familia", "Family");
      else if (sp.family) label += L(" en familia", " family");
      var listName = (sp.name || label).slice(0, 24), sub2;
      if (sp.later && typeof toggleLater === "function") {
        var have = {}; (typeof laterList !== "undefined" ? laterList : []).forEach(function (x) { have[x.type + ":" + x.id] = 1; });
        var added = 0; parts.slice().reverse().forEach(function (m) { if (!have[m.type + ":" + m.id]) { toggleLater(m); added++; } });
        botSay(["pl_later"]); sub2 = L("Agregadas a Ver más tarde · " + added + " nuevas", "Added to Watch later · " + added + " new");
        listName = L("Ver más tarde", "Watch later");
      } else if (typeof saveSagaAsList === "function") {
        var res = saveSagaAsList(listName, parts);
        if (!res.ok) { botSay(["pl_none"]); return; }
        listName = res.list.name;
        botSay(["pl_ok"]);
        sub2 = L("Lista «" + listName + "» guardada en Mi cine · " + res.inList + " títulos", "List “" + listName + "” saved in My cinema · " + res.inList + " titles");
        if (typeof showToastAction === "function") showToastAction(sub2, L("Deshacer", "Undo"), function () { res.undo(); }, 9000);
      }
      remember(parts, "saga");
      afterSpeech(function () { stopHandsFree(); swapping = true; openSaga(listName, parts, false, sub2); });
    }).catch(function () { busy = false; botSay(["focus"]); });
  }
  function cineQuery(t) {
    var r = {}, any = false;
    var sm = t.match(/ (?:algo|una|uno|alguna|alguno|peliculas?|pelis?|series?|cosas?|otras?|otra)? ?(?:parecid[oa]s?|similar(?:es)?|del estilo|al estilo|estilo|tipo|como|que se parezcan?) (?:a |de )?(?:la |el |las |los )?(?:pelicula |peli |serie )?(?:de )?(.+)$/);
    if (sm && (/ (parecid\w*|similar\w*|del estilo|al estilo|que se parezcan?) /.test(t) || / (algo|una|uno|alguna|alguno|peliculas?|pelis?|series?|otra|otras|otro|otros) (tipo|como|estilo) /.test(t)) && !/ (como se llama|como se llamaba|como (te|le|se|me|esta|estas|estan)|como (para|cuando|de) )/.test(t)) {
      var nm = " " + sm[1] + " ", nm0 = "";
      while (nm0 !== nm) { nm0 = nm; nm = nm.replace(/ (por favor|porfa|pls|please|gracias|ya|algo|eso|esto|a eso|a esto|esa|ese|jaja\w*|ok|pues|mas|otra|otro|lo anterior|la anterior|la ultima|las anteriores) /, " ").replace(/ +/g, " "); }
      nm = nm.replace(/ (pero|aunque|but) .*$/, " ").trim();
      if (nm.length < 2 || QSTOP.indexOf(nm) >= 0) nm = "";
      if (nm && nm.split(" ").length <= 6 && !/^(algo|eso|esa|ese|esto|lo que|las que|el que|la que)\b/.test(nm) && / (algo|una|uno|peli|pelicula|peliculas|pelis|serie|series|parecid|similar)/.test(t)) return { similar: nm };
    }
    if (/ (saga|trilogia|maraton|coleccion) (para|pa|de) (el|este|un|todo el) (fin de semana|finde|weekend|domingo|sabado)| (una|alguna|cualquier) (saga|trilogia) (buena |larga |completa )?(para|que|pa)? ?(ver|maratonear|el)? /.test(t) && !/ (saga|trilogia) (de|del) (?!(el |este )?(fin|finde))/.test(t)) return { weekend: true };
    var dec = t.match(/ (?:de|en|a) (?:los|las) (?:anos |ano |decada de los )?(?:19)?([2-9]0)s? | (?:de|en) (?:los anos |los |la decada de |la decada del )?(?:(19)([2-9]0)s?|(2000|2010|2020))(?:s)? (?=y |$|que |para |por |con |algo |peli|de )/);
    if (dec) {
      var d = dec[1] ? 1900 + +dec[1] : dec[3] ? 1900 + +dec[3] : +dec[4];
      if (d >= 1920 && d <= 2020) { r.since = d; r.until = d + 9; r.decade = dec[0].replace(/ $/, "") + " "; any = true; }
    }
    if (/ (casi nadie (conoce|conozca|ha visto)|nadie conoce|poco conocid\w*|no (tan|muy) conocid\w*|desconocid\w*|joyas?( ocultas?| escondidas?| perdidas?)?|underrated|subestimad\w*|hidden gems?|que no sea (tan )?famos\w*|no tan famos\w*|de culto) /.test(t)) { r.disc = "gems"; any = true; }
    else if (/ (clasic\w*|antigu[oa]s|viejit[oa]s|vieja escuela|old school|de antes|de las de antes) /.test(t) && !/ mas (antigu|viej|clasic)/.test(t)) { r.disc = "classic"; if (!r.since) r.until = 1989; any = true; }
    else if (/ (obras? maestras?|las mejores (peliculas|pelis|series)|la mejor (pelicula|peli|serie) (de la historia|de todos los tiempos|del mundo)|l[oa]s? mejor(es)? de(l)? (ano )?(19|20)\d\d|(ganador\w*|premiad\w*|nominad\w*) (de|del|al|a los|con el|en los) oscars?|imperdibles?|que (valga|valgan) la pena|que hay que ver|mejor valorad\w*|de las mejores) /.test(t)) { r.disc = "top"; any = true; }
    var yq = t.match(/ (19[2-9]\d|20[0-3]\d) /); if (any && yq && !r.since) r.year = +yq[1];
    if (/ (que estrenos|los estrenos|estrenos (de|hay|esta|nuevos)|que hay (de )?nuevo|novedades|lo mas nuevo|whats new|new releases) /.test(t) && !/ (estrenos?|novedades|nuevo) (de|del) (?!(la|esta|este|el) (semana|mes|ano)|hoy)/.test(t)) { r.year = new Date().getFullYear(); any = true; }
    if (/ (antes de dormir|para dormir|antes de acostarme|algo (corto|cortito|rapido|ligero)|una (corta|cortita)) /.test(t)) { r.time = 90; if (/ dormir| acostarme/.test(t)) r.avoid = ["horror"]; any = true; }
    if (/ (me haga pensar|me ponga a pensar|para pensar|que haga pensar|reflexion\w*|cerebral|inteligente|me vuele la cabeza|volarme la cabeza|mind ?blow\w*|giros? (inesperados?|de trama)|plot twist|final(es)? inesperados?|final(es)? sorpresa|que no me espere) /.test(t)) { r.mood = "suspense"; if (!r.disc) r.disc = "top"; any = true; }
    if (/ (nostalgi\w*|de mi infancia|cuando era (nino|nina|chiquito|chiquita|chico|chica|pequeno|pequena)|de cuando era|retro|ochentera|noventera) /.test(t)) { if (!r.since) { r.since = 1980; r.until = 2005; } any = true; }
    if (/ (mood|animo|onda|vibra) (de|del|para) hoy | (que|q) (me )?(recomiendas|recomiendes|hay) (para )?hoy | de hoy (que )?(me )?recomiendas /.test(t)) {
      var ms = ["fun", "adrenaline", "suspense", "fantasy", "drama", "romance"], dd = new Date(); r.mood = ms[(dd.getFullYear() * 400 + dd.getMonth() * 31 + dd.getDate()) % ms.length]; any = true;
    }
    return any ? r : null;
  }
  var WEEKEND_SAGAS = ["El señor de los anillos", "Harry Potter", "Volver al futuro", "Matrix", "Jurassic Park", "Indiana Jones", "Piratas del Caribe", "John Wick", "Misión imposible",
    "Rápidos y furiosos", "Los juegos del hambre", "El padrino", "Rocky", "Toy Story", "Shrek", "Star Wars", "Terminator", "Alien", "Duro de matar", "Bourne", "Kung Fu Panda", "Cómo entrenar a tu dragón"];
  var KID_SAGAS = ["Toy Story", "Shrek", "Kung Fu Panda", "Cómo entrenar a tu dragón", "Mi villano favorito", "La era de hielo", "Cars", "Madagascar", "Hotel Transylvania", "Paddington"];
  /** «algo parecido a Interstellar»: se busca el título y se piden sus recomendaciones en TMDB (con el porqué). */
  function likeTitleFlow(sq) {
    busy = true; botSay(["search"]);
    var name = aliasOf(sq.q); name = charOf(name) || name;
    tmdbBoth(name).then(function (list) {
      var good = list.filter(function (it) { return (it.vote_count || 0) >= 30 && nameHit(name, it); }).sort(function (a, b) { return (b.vote_count || 0) - (a.vote_count || 0); });
      var seed = good[0];
      if (!seed) { busy = false; botSay(["nolaencontre"]); return; }
      var kind = seed._t === "tv" ? "tv" : "movie", stitle = seed.title || seed.name;
      var safe = function (p) { return p.catch(function () { return null; }); };
      var kwOf = function (k) { return (((k && (k.keywords || k.results)) || [])).map(function (x) { return x.id; }); };
      // Similitud por TEMAS (idea del Cinema Intelligence Engine): candidatas = sugeridas por TMDB + las que comparten palabras clave y género;
      // de cada una se piden sus palabras clave y se mide cuántos temas comparte con la original (coseno). Gana la más parecida y bien valorada.
      var GPRI = [878, 27, 16, 10749, 35, 80, 53, 9648, 14, 10752, 37, 10765, 10759, 99, 18, 28, 12];
      var sg = seed.genre_ids || [], g = GPRI.filter(function (x) { return sg.indexOf(x) >= 0; })[0] || sg[0];
      return safe(fetchTMDB("/" + kind + "/" + Number(seed.id) + "/keywords", "")).then(function (k) {
        var seedKw = kwOf(k), kws = seedKw.slice(0, 14).join("|");
        var disc = function (pg) { return kws ? safe(fetchTMDB("/discover/" + kind, "&with_keywords=" + encodeURIComponent(kws) + (g ? "&with_genres=" + g : "") + "&sort_by=vote_count.desc&vote_count.gte=200&include_adult=false&page=" + pg)) : Promise.resolve(null); };
        return Promise.all([safe(fetchTMDB("/" + kind + "/" + Number(seed.id) + "/recommendations", "&page=1")), disc(1), disc(2)]).then(function (res) {
          var byId = {}, cand = [];
          res.forEach(function (d, ri) { ((d && d.results) || []).forEach(function (x) {
            if (x.id === seed.id || !(x.poster_path || x.backdrop_path) || (x.vote_count || 0) < 150 || x.adult) return;
            if (byId[x.id]) { byId[x.id]._rec = byId[x.id]._rec || ri === 0; return; }
            x._t = kind; x._rec = ri === 0; byId[x.id] = x; cand.push(x);
          }); });
          cand.sort(function (a, b) { return (b.vote_count || 0) - (a.vote_count || 0); });
          cand = cand.slice(0, 26);
          var setA = {}; seedKw.forEach(function (id) { setA[id] = 1; });
          return Promise.all(cand.map(function (x) { return safe(fetchTMDB("/" + kind + "/" + Number(x.id) + "/keywords", "")).then(function (kk) {
            var kb = kwOf(kk), inter = kb.filter(function (id) { return setA[id]; }).length;
            x._shared = inter;
            x._hero = !setA[9715] && !setA[180547] && (kb.indexOf(9715) >= 0 || kb.indexOf(180547) >= 0);   // Interstellar ≠ Avengers
            x._sim = seedKw.length && kb.length ? inter / Math.sqrt(seedKw.length * kb.length) : 0;
          }); })).then(function () { return cand; });
        });
      }).then(function (all) {
        all.forEach(function (x) {
          var share = (x.genre_ids || []).filter(function (gg) { return sg.indexOf(gg) >= 0; }).length;
          x._share = share;
          x._s = (x._hero ? -2 : 0) + tasteBonus(x) * 0.35 + x._sim * 4 + (x._rec ? 0.25 : 0) + share * 0.06 + (x.vote_average || 0) / 20 + Math.log(1 + (x.vote_count || 0)) / 30;
        });
        all = all.filter(function (x) { return x._shared >= 2 || (x._rec && x._share >= 2); });
        all.sort(function (a, b) { return b._s - a._s; });
        return kidsOk(all).then(function (ok) {
          busy = false;
          if (ok) { var keep = {}; ok.forEach(function (x) { keep[x.id] = 1; }); all = all.filter(function (x) { return keep[x.id]; }); }
          all = all.slice(0, 12);
          if (!all.length) { botSay(["nolaencontre"]); return; }
          var picks = all.map(function (it) { var m = toItem(it); m._reason = L("Parecida a «", "Like “") + stitle + L("»", "”") + (tasteBonus(it) >= 0.6 ? L(" · va con sus gustos", " · fits your taste") : "") + (it._shared >= 2 ? L(" · comparte " + it._shared + " temas", " · shares " + it._shared + " themes") : it._share >= 2 ? L(" · mismo tipo de historia", " · same kind of story") : "") + ((it.vote_average || 0) >= 7.5 ? L(" · muy bien valorada", " · highly rated") : ""); return m; });
          afterSpeech(function () { swapping = true; openRecs(picks, L("Parecidas a «", "Similar to “") + stitle + L("»", "”")); });
        });
      });
    }).catch(function () { busy = false; botSay(["focus"]); });
  }
  function weekendSaga() {
    var pool = kidsContext() ? KID_SAGAS : WEEKEND_SAGAS, name = pool[Math.floor(Math.random() * pool.length)];
    sagaFlow({ saga: name, q: name, title: true });
  }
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
  /* 23 dic 2026 · Se resuelve ANTES lo que confunde a los mapas de palabras («anime que NO sea para niños»). Solo quita relleno. */
  var SCENE = [
    [/ (barco|crucero) (que |donde )?(se )?(hunde|hundio|hundia) /, { id: 597, type: "movie" }],
    [/ (ve|veia|mira) (a )?(gente|personas?) muert[ao]s? /, { id: 745, type: "movie" }],
    [/ (mapache que habla|talking raccoon) /, { id: 118340, type: "movie" }]
  ];
  function tidy(t) {
    var r = { t: t };
    if (/ (la|el|una|pelicula|peli|one|movie) (del|de|con|donde|en la que|with) /.test(t)) for (var i = 0; i < SCENE.length; i++) if (SCENE[i][0].test(t)) { r.pick = SCENE[i][1]; return r; }
    if (/ payaso (que |ese que )?(se )?(come|mata|asusta)/.test(t)) { r.universe = "it"; return r; }
    t = t.replace(/ (?:pero )?(?:que )?no (?:sean?|es|son) (?:apt[ao]s? )?(?:para|de) (?:los |las |mis )?(?:ninos|ninas|kids|chiquitos|bebes) /, " ")
      .replace(/ (?:pero )?(?:que |but )?(?:no|not|nada) (?:sean? |es |son )?(?:tan |muy |too |tanto |demasiado )?(?:fuertes?|cursis?|aburrid[oa]s?|pesad[oa]s?|lent[oa]s?|sangrient[oa]s?|gore|gory|tristes?|boring|cheesy) /, " ")
      .replace(/ (?:donde|en (?:la|las) que|que) (?:el|un|los) (?:perr\w*|gat\w*) no (?:se )?(?:muere|muera|mueren|mueran) /, " ")
      .replace(/ (?:para|con) toda la familia /, " en familia ").replace(/ (?:mi abuel\w*|mis abuel\w*) /, " mi familia ")
      .replace(/ (?:que )?(?:se )?(?:termine|acabe|pueda (?:terminar|acabar|ver))? ?en (?:un|el|este) fin de semana /, " ")
      .replace(/ (?:para )?(?:una |la |nuestra |mi )?(?:primera )?cita (?!con )/, " romantica en pareja ")
      .replace(/ (movies|shows|something|films|series) (?:just )?like (?!this|that)/, " algo como ");
    r.cut = t !== r.t; r.t = t; return r;
  }
  function parse(text, step) {
    var t = dialect(norm(text)), out = {};
    if (t === " ") t = norm(text);
    var td = tidy(t); t = td.t;
    if (td.pick) return { pick: td.pick };
    if (td.universe) return { universe: td.universe, which: null };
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
    var plq = playlistQuery(t2); if (plq) return { playlist: plq };
    // «quiero ver It», «las de It», «It capítulo dos», «la más reciente de It» (It (Eso) 2017, Capítulo dos, Bienvenidos a Derry, la de 1990)
    var itm = t2.match(/ (ver|pon|ponme|poneme|abre|abreme|busca|buscame|muestrame|de|del|las|la|peli|pelis|pelicula|peliculas|saga|serie|series|quiero|toda|todas) it( eso)?( (capitulo|parte|chapter) (1|2|uno|dos|one|two)| (2|dos|1|uno))? /);
    if (itm && !/ (it|eso) (es|was|is|que) /.test(t2.slice(t2.indexOf(itm[0]) + itm[0].length - 4))) {
      var itn = itm[5] || itm[6];
      if (itn) return /^(2|dos|two)$/.test(itn) ? { pick: { id: 474350, type: "movie" } } : { pick: { id: 346364, type: "movie" } };
      var itw = / (mas reciente|ultima|ultimo|mas nueva|mas nuevo|la nueva|nueva) /.test(t2) ? "last" : / (primera|primer|original|la vieja|la de 1990|la del 90|de los 90) /.test(t2) ? "first" : null;
      return { universe: "it", which: itw };
    }
    if (/ (welcome to derry|bienvenidos a derry|bienvenido a derry) /.test(t2)) return { pick: { id: 200875, type: "tv" } };
    var cq = cineQuery(t2);
    if (cq && cq.decade) { t = t.replace(cq.decade, " "); t2 = t2.replace(cq.decade, " "); }   // «de los 90» no son 90 minutos
    if (/ (no tengo|tengo) (mucho|tanto) tiempo /.test(t) && / no /.test(t)) out.time = 60;
    else if (/ (una horita|una hora nada mas|no mas de una hora) /.test(t)) out.time = 60;
    else for (var i = 0; i < KW.time.length; i++) if (has(t, KW.time[i][0])) { out.time = KW.time[i][1]; break; }
    if (out.time == null) out.time = timeFrom(t, step);
    var w = pickMap(t2, KW.who); if (w) out.who = w;
    // «anime» que el micrófono entiende como «dime» (prueba real 7 dic 2026): dicho solo al elegir formato es anime
    if (step === "kind" && /^ (y |pues |o |este |mmm )?dime $/.test(t2)) { out.kind = "anime"; }
    // formato: película, serie, documental, anime o animación (en «evitar» las caricaturas son algo a evitar, no un formato)
    if (step !== "avoid") {
      var kd = null, ks = Object.keys(KIND);
      for (var kk = 0; kk < ks.length && !kd; kk++) {
        var hit = has(t2, KIND[ks[kk]]);
        if (hit) { var wi = words.indexOf(hit.split(" ")[0]); if (!(wi >= 0 && negated[wi])) kd = ks[kk]; }
      }
      // «poneme una película de animación» / «una serie animada»: es ANIMACIÓN (caricatura) y además solo películas o solo series.
      // Antes ganaba «película» y salían Parásitos o Tiempos violentos (reporte 8 dic 2026).
      if ((kd === "movie" || kd === "tv") && !(out.avoid && out.avoid.indexOf("animation") >= 0)) {
        var anHit = has(t2, KIND.animation), anI = anHit ? words.indexOf(anHit.split(" ")[0]) : -1;
        if (anHit && !(anI >= 0 && negated[anI]) && !/ (sin|nada de|no quiero|que no sea|que no sean|menos) (\w+ )?(animacion|animad\w*|caricatura\w*|dibujos) /.test(t2)) { out.kindSub = kd; kd = "animation"; }
        else if (has(t2, KIND.anime)) { out.kindSub = kd; kd = "anime"; }
      }
      if (kd === "animation" && (has(t2, KIND.anime) || / japones /.test(t2))) kd = "anime";
      if (kd) { out.kind = kd; if (out.avoid) { out.avoid = out.avoid.filter(function (a) { return !(a === "animation" && (kd === "anime" || kd === "animation")); }); if (!out.avoid.length) delete out.avoid; } }
    }
    if (out.mood === "horror" && out.avoid && out.avoid.indexOf("horror") >= 0) delete out.mood;
    var tp = topicOf(t2, words, negated);
    if (tp) { out.topic = tp; if (!/ (comedia|terror|suspenso|accion|romance|romantic[oa]|drama|miedo) /.test(t2)) { delete out.mood; delete out.mood2; } }   // el tema manda (sin «espacial» → ciencia ficción)
    // país / idioma («películas de Japón», «inspirada en Japón», «coreana», «mexicana»)
    var LANGS = [[/ (japon|japones|japonesa|japonesas|japoneses|japan|japanese) /, "ja"], [/ (corea|coreana|coreanas|coreano|coreanos|korea|korean) /, "ko"],
      [/ (india|indias|hindu|bollywood) /, "hi"], [/ (francia|francesa|francesas|frances|french) /, "fr"], [/ (china|chinas|chino|chinos|chinese) /, "zh"],
      [/ (turca|turcas|turco|turquia|turkish) /, "tr"], [/ (mexicana|mexicanas|mexicano|mexicanos|mexico|latina|latinas|latino|en espanol) /, "es"], [/ (italiana|italianas|italia|italian) /, "it"]];
    for (var li = 0; li < LANGS.length; li++) if (LANGS[li][0].test(t2)) { out.lang = LANGS[li][1]; break; }
    if (cq) {
      if (cq.similar) return { similar: cq.similar, kind: out.kind || null };
      if (cq.weekend) return { weekend: true };
      if (cq.disc) out.disc = cq.disc;
      if (cq.since) out.since = cq.since;
      if (cq.until) out.until = cq.until;
      if (cq.year) { out.year = cq.year; if (out.cmd === "restart") delete out.cmd; }
      if (cq.mood && !out.mood) out.mood = cq.mood;
      if (cq.time && out.time == null) out.time = cq.time;
      if (cq.avoid) out.avoid = (out.avoid || []).concat(cq.avoid);
      if (!out.kind && !cq.since) out.kind = null;
      out.cine = true;
      return out;
    }
    var ym = t2.match(/ (19[2-9]\d|20[0-3]\d) /); if (ym) out.year = +ym[1];
    var fam = step !== "who" && step !== "time" && step !== "trato" && famousTitle(ym ? t2.replace(new RegExp(" (de |del |año )?" + ym[1] + " "), " ") : t2);
    if (fam && !appQuery(t2) && !FRANCHISE_RE.test(t2)) { out = { q: fam.q, title: true, time: null }; if (fam.part) { out.part = fam.part; out.partBase = fam.partBase; } if (ym) out.year = +ym[1]; return out; }
    var tq = titleQuery(t2);
    if (tq && out.lang) tq = null;
    if (tq && out.time != null && !/[a-z]{3,}/.test(tq.replace(/\b(una|uno|algo|de|que|dure|como|unos|unas|mas|menos|min|mins|minutos?|horas?|horitas?|y|media|pelicula|peli|serie)\b/g, ""))) tq = null;   // «una de 90 minutos»
    if (tq && out.year) tq = tq.replace(/ ?(de|del)? (19|20)\d\d$/, "").trim() || null;
    if (tq && (/ (se llama|se llamaba|llamad[oa]|titulad[oa]|called|titled) /.test(t2) || out.year || (!out.mood && !tp))) { out.q = tq; out.title = true; delete out.topic; delete out.mood; delete out.mood2; }
    else if (!out.mood && !tp && !out.lang && step !== "done") { var fq = freeQuery(t2, words); if (fq) out.q = fq; }
    if (/ (me conoces|me conoce|me conocen|sabes quien soy|sabe quien soy|te acuerdas de mi|se acuerda de mi|me recuerdas|me recuerda|me reconoces|me reconoce) /.test(t2) && !/ (pelicula|serie|peli) /.test(t2)) return { know: true };
    var ap = appQuery(t2); if (ap) return { app: ap };
    var jv = jarvisQuery(t2);
    var cx0 = ctxQuery(t2); if (cx0 && cx0.strong && !(jv && cx0.idx === "sel")) { out.ctx = cx0; return out; }   // «ponlo en pantalla completa» es una orden de la app
    var tr0 = tratoQuery(t, step === "trato"); if (tr0) return { trato: tr0 };
    if (jv) { if (jv.act === "nav") return { nav: jv.view }; return { jarvis: jv }; }
    var nv = navQuery(t2);
    if (nv) { out = { nav: nv }; return out; }
    var na = !td.cut && (step === "kind" || step === "mood") ? navAmbig(t2) : null;
    if (na) { out = { ambig: na }; return out; }
    var lq = latestQuery(t2); if (lq) return { latest: lq };
    var dq = descQuery(t2); if (dq) return { desc: dq };
    // «me gustaría ver toda la saga de…» y una pausa: el micrófono entrega la frase sin el nombre → la IA pregunta cuál
    var tEnd = t2; for (var te = 0; te < 3; te++) tEnd = tEnd.replace(/ (por favor|porfa|pls|please|ya|jaja\w*|ja|gracias|ok|okay|mmm|eh|este|pues|bueno|xd) $/, " ");
    if (/ (saga|sagas|coleccion|trilogia|franquicia|universo|maraton|todas las (peliculas|pelis|partes)|todos los (capitulos|episodios)|toda la serie)( completa| completo| entera)?( de| del)?( la| el| los| las)? $/.test(tEnd) || / (todo|toda|todas|todos) (de |del |lo de )?(la |el |los |las )?$/.test(tEnd) && / (ver|mirar|poner|pon|ponme) /.test(t2)) { if (!sagaQuery(t2)) return { sagaAsk: true }; }
    var sg = out.lang ? null : sagaQuery(t2);
    // 8 dic 2026 · Franquicia + intención de verla toda: «las de Marvel», «Marvel completo», «ponerme al día con Marvel», «en qué orden veo Star Wars»,
    // «quiero ver Doomsday, ¿qué películas debo ver?», «las películas de los Vengadores». Sin intención («una de Marvel») sigue siendo recomendación.
    if (!sg && !out.lang) {
      var fr = t2.match(FRANCHISE_RE);
      if (fr && / (do+ms ?d[ae]y|dums ?d[ae]y|secret wars) /.test(t2)) fr = [" doomsday ", "doomsday"];   // «antes de Avengers Doomsday» = todo Marvel, no solo Avengers
      if (fr && !/ (como|tipo|parecid\w*|similar\w*|al estilo|estilo|onda|igual a|igual que) (a )?(la |las |los |el )?(de )?(peliculas |pelis )?(de )?(del )?/.test(t2.slice(0, t2.indexOf(fr[0]) + 1)) && (FRANCHISE_CUE.test(t2) || / (do+ms ?d[ae]y|dums ?d[ae]y|secret wars) .*(debo|tengo que|hay que|necesito) ver /.test(t2))) sg = fr[1].trim();
    }
    // «¿qué tengo que ver antes de Doomsday?», «para entender Doomsday», «prepararme para Avengers Doomsday» = todo Marvel en orden
    if (!sg && !out.lang && / (antes de|antes del|para entender\w*|entender\w*|para llegar (listo |lista )?a|llegar (listo |lista |preparado |preparada )?a|prepararme para|preparar\w* para|previo a|de cara a) (ver )?(la |el )?(pelicula |estreno )?(de )?(avengers |los vengadores |vengadores )?(do+ms ?d[ae]y|dums ?d[ae]y|dun ?d[ae]y|secret wars) /.test(t2)) sg = "doomsday";
    if (sg) sg = sg.replace(/ (en|a|para) (mi cine|mi lista|mis favoritos|favoritos|una lista|mi coleccion)( .*)?$/, "").replace(/ (por favor|porfa|vos|po|ya|gracias)$/, "").trim() || sg;
    if (sg) { out.saga = sg; out.q = sg; out.title = true; if (/ (guard\w*|agreg\w*|anad\w*|save) /.test(t2)) out.sagaSave = true; if (/ (serie|series|capitulos|temporadas|episodios) /.test(t2)) out.sagaTv = true; delete out.topic; delete out.mood; delete out.mood2; }
    var it = intents(t);
    Object.keys(it).forEach(function (k) { out[k] = it[k]; });
    // Solo un nombre («Stranger Things»): si no se entendió nada más, se busca como título (prueba real 7 dic 2026)
    if ((step === "kind" || step === "mood") && !Object.keys(out).some(function (k) { return out[k] != null && ["time", "greet", "laugh", "thanks", "year"].indexOf(k) < 0; })) {
      var FILLER = /^(jaja\w*|ja|je\w*|xd+|hola|oye|ok|okay|pues|bueno|mmm|este|la|el|verdad|mira|fijate|mano|o|sea|osea|y|que|como|digo|porfa|por|favor|gracias|pls|please|ya|a|ver|hey|holi|buenas)$/;
      var t3 = t; for (var gi = 0; gi < 2; gi++) INTENT.greet.concat(INTENT.thanks).sort(function (a, b) { return b.length - a.length; }).forEach(function (g) { t3 = t3.split(" " + g + " ").join(" "); });
      if (out.year) t3 = t3.replace(new RegExp(" (de |del |año )?" + out.year + " "), " ");   // «la momia de 1999»
      var tw = t3.trim().split(" ").filter(Boolean); while (tw.length && FILLER.test(tw[0])) tw.shift(); while (tw.length && FILLER.test(tw[tw.length - 1])) tw.pop();
      var bare = tw.filter(function (x) { return QSTOP.indexOf(x) < 0 && NEG.indexOf(x) < 0 && [INTENT.greet, INTENT.laugh, INTENT.confusedSolo, INTENT.thanks, INTENT.insult].every(function (l) { return l.indexOf(x) < 0; }) && !has(" " + x + " ", INTENT.greet); });
      var timeOnly = out.time != null && !/[a-z]{3,}/.test(tw.join(" ").replace(/\b(una|uno|algo|de|que|dure|unos|unas|mas|menos|min|mins|minutos?|horas?|horitas?|y|media|pelicula|peli|serie|noventa|treinta|sesenta|dos|hora)\b/g, ""));   // «una de 90 minutos»
      if (!timeOnly && bare.length >= 1 && bare.length <= 6 && bare.join("").length >= 4 && tw.length <= 8) { out.q = tw.join(" "); out.title = true; delete out.greet; delete out.laugh; delete out.thanks; }
    }
    // «elige» / «decide» sueltos pueden venir dentro de «elige por mí» (eso ya es todo) o de «quiero una comedia, elige tú la duración»
    // «poneme una película de animación, elige tú»: «animación elige tú» NO es un título (reporte 8 dic 2026)
    if (out.q && out.kind) {
      var qw = (" " + out.q + " ").replace(/ (elige|elije|elegi|escoge|decide|elija|escoja|decida)( tu| usted| vos)? | (tu|usted) (elige|elije|escoge|decide|elija) | por favor | porfa | lo que sea | cualquiera /g, " ").trim().split(" ").filter(function (x) {
        if (!x) return false;
        for (var kk2 in KIND) if (KIND[kk2].indexOf(x) >= 0) return false;
        return !/^(de|del|la|el|una|un|uno|algo|y|o|ver|quiero|ponme|pon|buena|bueno|nueva|nuevas)$/.test(x);
      });
      if (!qw.length) { delete out.q; delete out.title; if (/ (elige|elije|elegi|escoge|decide|elija|escoja|decida) /.test(t2)) out.all = true; }
    }
    // «quiero ver algo de niños / para niños / infantil»: solo contenido apto (mismas reglas que la pestaña Niños)
    if (/ (de|para) (ninos|ninas|nenes|peques|pequenos|chiquitos|bebes|mi hijo|mi hija|mis hijos|mis hijas|ninos chiquitos) | infantil(es)? | apt[ao]s? para (ninos|menores|todo publico)| for kids | kids /.test(t2)) {
      out.kids = true; if (out.q && /^(ninos|ninas|infantil\w*|para ninos|de ninos|kids)$/.test(out.q)) { delete out.q; delete out.title; }
    }
    // «quiero ver algo con mis amigos»: «con mis amigos» es CON QUIÉN, no un título
    if (out.q && out.who && /^(algo |una |uno )?(con|para) (mis |mi |la |el |los |las |toda la |mi propia )?(amig\w*|famili\w*|novi\w*|parej\w*|hij\w*|nin\w*|espos\w*|mama|papa|padres|abuel\w*|herman\w*|primos?|sobrin\w*|compas?|cuates|panas|chamac\w*|peques|chiquitos|solo|sola)( \w+)?$/.test(out.q)) { delete out.q; delete out.title; }
    // «quiero ver las películas de Rambo» = «todas las películas de Rambo» (prueba real 8 dic: preguntaba solo por Rambo 1982)
    if (out.q && !out.saga && !out.part && !out.topic && !out.mood && !out.who && / (las|todas las|todas) (peliculas|pelis|pelicula|movies) (de|del) /.test(t2) && out.q.split(" ").length <= 5) { out.saga = out.q; out.sagaGeneric = true; out.title = true; }
    // «quiero ver las de Robert De Niro»: «las de X» sin género ni tema → saga o persona
    if (out.q && !out.saga && !out.part && !out.topic && !out.mood && !out.who && !out.kind && / (ver|ponme|muestrame|busca|buscame) (todas )?las de /.test(t2) && out.q.split(" ").length <= 4) { out.saga = out.q; out.sagaGeneric = true; out.title = true; }
    // 8 dic 2026 («iron man uno» daba 6 recomendaciones sin sentido): número de parte → esa parte de la saga, en orden de estreno
    if (out.title && out.q && !out.saga) { var pp = partOf(out.q); if (pp) { out.part = pp.n; out.partBase = pp.base; } }
    if (!out.part) {
      // «la segunda de Shrek», «la primera de Harry Potter» (el resto de parse ya quitó «la segunda de»)
      var om = t2.match(/ (?:la |el )?(primera|segunda|tercera|cuarta|quinta|sexta|septima|octava|novena|decima|primer|segundo|tercero|cuarto|quinto) (?:parte |pelicula |peli )?(?:de |del )(?:la |el |los |las )?(.+?) $/);
      var ob = om && (out.q || out.saga);
      if (ob && om[2].indexOf(ob.split(" ")[0]) >= 0) { out.part = PARTN[om[1]]; out.partBase = ob; out.q = ob; out.title = true; delete out.saga; delete out.ctx; delete out.mood; delete out.topic; }
      // «volver al futuro 2», «el padrino dos»: franquicia conocida + número de parte
      var fm2 = t2.match(FRANCHISE_RE);
      if (!out.part && fm2) {
        var rest2 = stripFill((" " + t2.replace(fm2[0], " ") + " ").replace(/ (quiero|quisiera|me|gustaria|ver|mirar|poner|pon|ponme|poneme|muestrame|mostrame|busca|buscame|abre|abreme|la|el|de|del|pelicula|peli|parte|numero|por|favor|porfa|vos|ya|oye|hola)(?= )/g, " ")).trim();
        if (PARTN[rest2] != null) { out = { q: fm2[1] + " " + rest2, title: true, part: PARTN[rest2], partBase: fm2[1], time: out.time === undefined ? null : out.time }; }
      }
    }
    // 8 dic (prueba real: «las películas del payaso Pennywise» ofrecía un documental): personaje conocido → su franquicia
    if (out.title && out.q && !out.part) { var ch = charOf(out.saga || out.q); if (ch) { out.q = ch; if (out.saga || / (peliculas|pelis|saga|todas) /.test(t2)) { out.saga = ch; } } }
    var cx = ctxQuery(t2); if (cx) out.ctx = cx;
    var tr = tratoQuery(t, step === "trato"); if (tr) out.trato = tr;
    return out;
  }

  // ---- Frases (texto) y audio pregrabado ----
  var SAY = {
    // 7 dic 2026: «¿Qué ambiente tienes?» confundía (prueba real): ahora pregunta formato y género con ejemplos
    hello: { es: "Hola, ¿en qué le puedo ayudar hoy?", en: "Hi, how can I help you today?", clip: "hola3" },
    kind: { es: "¿Qué le gustaría ver? ¿Película, serie, documental o anime?", en: "What do you want to watch? A movie, a series, a documentary or anime?", clip: "tipo" },
    mood: { es: "¿De qué género o tema? Por ejemplo comedia, acción, cocina o naturaleza.", en: "What kind or what topic? For example comedy, action, cooking or nature.", clip: "genero" },
    time: { es: "¿Cuánto tiempo tiene?", en: "How much time do you have? If you don't mind, just say “you choose”.", clip: "tiempo2" },
    who: { es: "¿Con quién lo va a ver?", en: "Who are you watching with?", clip: "quien" },
    avoid: { es: "¿Algo que prefiera evitar?", en: "Anything you'd rather avoid?", clip: "evitar" },
    search: { es: "Perfecto, ya le busco algo.", en: "Okay! Looking now.", clip: "buscando" },
    results: { es: "Le recomiendo esto.", en: "Here's what I recommend.", clip: "resultados" },
    more: { es: "Aquí tiene otras opciones.", en: "Here are some others.", clip: "otra" },
    // 7 dic 2026 (pedido de Daniel): cuando no entiende o no oye, responde con calidez y en voz alta, en español neutro (antes: «Enfócate»).
    focus: { es: "Disculpe, no le entendí.", en: "Sorry, I didn't get that.", clip: "perdona" },
    repeat: { es: "No le escuché bien, ¿me lo repite?", en: "I didn't hear you. Say that again?", clip: "repite" },
    here: { es: "Aquí estoy. Toque el micrófono cuando guste.", en: "I'm here. Tap the microphone whenever you want.", clip: "aqui" },
    greet: { es: "Hola, qué gusto saludarle.", en: "Hi there!", clip: "saludo" },
    ex_kind: { es: "Dígame si prefiere película, serie, documental o anime, o diga «elija usted» y yo escojo.", en: "Tell me if you want a movie, a series, a documentary or anime. Or say “you choose” and I'll pick.", clip: "exp-tipo" },
    ex_mood: { es: "Dígame un género como comedia o terror, o un tema como cocina, animales o deportes, o diga «elija usted».", en: "Tell me a genre, like comedy or horror, or a topic, like cooking, animals or sports. Or say “you choose”.", clip: "exp-genero" },
    ex_time: { es: "Dígame cuánto tiempo tiene, por ejemplo una hora o dos horas.", en: "Tell me how much time you have, for example half an hour, an hour or two hours. If it doesn't matter, say “I don't mind”.", clip: "exp-tiempo" },
    ex_who: { es: "Dígame si lo verá solo, en pareja, en familia o con amigos.", en: "That way I can pick something suitable: tell me if you'll watch alone, as a couple, with family or with friends.", clip: "exp-quien" },
    ex_avoid: { es: "Si hay algo que no le guste dígamelo, o diga «nada».", en: "If there's something you don't like, such as horror or war, tell me. If not, just say “nothing”.", clip: "exp-evitar" },
    ex_done: { es: "Puede pedirme otras opciones, algo más corto o empezar de nuevo.", en: "You can ask for others, something shorter, or to start over.", clip: "exp-fin" },
    sorry: { es: "Disculpe, de verdad quiero ayudarle.", en: "Sorry, I want to help.", clip: "perdona2" },
    pick: { es: "Perfecto, yo elijo.", en: "Okay, I'll choose.", clip: "elijo" },
    pickall: { es: "Con gusto, le elijo algo bueno.", en: "Okay! I'll pick something good.", clip: "todo" },
    kidsno: { es: "Eso no está disponible en este perfil, pero tengo opciones muy divertidas. Elija una.", en: "That isn't on your profile, but I have lots of fun things. Pick an option.", clip: "ninos" },
    perdoncallo: { es: "Disculpe, ya me callo. Hasta luego.", en: "Sorry, I'll be quiet. See you later.", clip: "perdoncallo" },
    bye: { es: "Con gusto, hasta luego.", en: "Sure, see you later.", clip: "adios" },
    found: { es: "Aquí la tiene.", en: "Here it is.", clip: "aquitiene" },
    seguimos: { es: "Claro, seguimos donde se quedó.", en: "Sure, let's pick up where you left off.", clip: "seguimos" },
    nadamedias: { es: "Todavía no tiene nada a medias. ¿Qué le gustaría ver?", en: "You don't have anything in progress yet. What would you like to watch?", clip: "nadamedias" },
    noborro: { es: "Por seguridad yo no borro nada. Eso lo puede hacer usted en Ajustes.", en: "For safety I don't delete anything. You can do that in Settings.", clip: "noborro" },
    listo: { es: "Listo.", en: "Done.", clip: "listo" },
    ultima: { es: "Claro, esta es la más reciente.", en: "Sure, this is the latest one.", clip: "ultima" },
    primera: { es: "Claro, esta es la primera.", en: "Sure, this is the first one.", clip: "primera" },
    creoes: { es: "Creo que es esta.", en: "I think it's this one.", clip: "creoes" },
    nolaencontre: { es: "No la encontré con eso. ¿Recuerda algún actor o parte del nombre?", en: "I couldn't find it with that. Do you remember an actor or part of the name?", clip: "nolaencontre" },
    esalguna: { es: "¿Es alguna de estas?", en: "Is it one of these?", clip: "esalguna" },
    sagacual: { es: "Claro que sí, ¿de qué saga?", en: "Sure, which saga?", clip: "sagacual" },
    abro: { es: "Claro, ya se la abro.", en: "Sure, opening it now.", clip: "abro" },
    amb_movies: { es: "¿Quiere que abra la sección de películas, que le recomiende una, o busca una en específico?", en: "Do you want me to open the Movies section, recommend one, or are you looking for a specific one?", clip: "amb-peliculas" },
    amb_series: { es: "¿Quiere que abra la sección de series, que le recomiende una, o busca una en específico?", en: "Do you want me to open the Series section, recommend one, or are you looking for a specific one?", clip: "amb-series" },
    amb_anime: { es: "¿Quiere que abra la sección de anime, que le recomiende uno, o busca uno en específico?", en: "Do you want me to open the Anime section, recommend one, or are you looking for a specific one?", clip: "amb-anime" },
    askname: { es: "Claro, dígame el nombre.", en: "Sure, tell me the name.", clip: "nombre" },
    saga: { es: "Claro que sí, aquí tiene la saga completa en orden.", en: "Sure, here's the whole saga in order.", clip: "saga" },
    serie: { es: "Claro que sí, aquí tiene la serie completa.", en: "Sure, here's the whole series.", clip: "seriecompleta" },
    noadult: { es: "Claro, nada de contenido para adultos.", en: "Sure, no adult content.", clip: "noadulto" },
    thanks: { es: "Con mucho gusto, que lo disfrute.", en: "You're welcome! Enjoy.", clip: "denada" },
    empty: { es: "No encontré nada con eso. ¿Probamos con otra cosa?", en: "Hmm, I found nothing with that. Shall we try something else?", clip: "nada2" },
    // 8 dic 2026 · saludo según la hora y el trato que eligió el perfil (no se adivina por el nombre: se pregunta una vez)
    gm_kid_dia: { es: "Buenos días, mini Stark.", en: "Good morning, mini Stark.", clip: "gm-kid-dia" },
    gm_kid_tarde: { es: "Buenas tardes, mini Stark.", en: "Good afternoon, mini Stark.", clip: "gm-kid-tarde" },
    gm_kid_noche: { es: "Buenas noches, mini Stark.", en: "Good evening, mini Stark.", clip: "gm-kid-noche" },
    gm_sr_dia: { es: "¿Cómo puedo ayudarle, Stark?", en: "How can I help you, Stark?", clip: "gm-sr-dia" },
    gm_sr_tarde: { es: "¿Cómo puedo ayudarle, Stark?", en: "How can I help you, Stark?", clip: "gm-sr-tarde" },
    gm_sr_noche: { es: "¿Cómo puedo ayudarle, Stark?", en: "How can I help you, Stark?", clip: "gm-sr-noche" },
    gm_sra_dia: { es: "¿Cómo puedo ayudarle, Stark?", en: "How can I help you, Stark?", clip: "gm-sra-dia" },
    gm_sra_tarde: { es: "¿Cómo puedo ayudarle, Stark?", en: "How can I help you, Stark?", clip: "gm-sra-tarde" },
    gm_sra_noche: { es: "¿Cómo puedo ayudarle, Stark?", en: "How can I help you, Stark?", clip: "gm-sra-noche" },
    trato: { es: "Antes de empezar, ¿prefiere que le llame señor o señora?", en: "Before we start, would you like me to call you sir or madam?", clip: "trato" },
    tratook_sr: { es: "Entendido, señor. ¿En qué le puedo ayudar?", en: "Understood, sir. How can I help?", clip: "tratook-sr" },
    tratook_sra: { es: "Entendido, señora. ¿En qué le puedo ayudar?", en: "Understood, madam. How can I help?", clip: "tratook-sra" },
    voz: { es: "¿Voz de hombre o de mujer? ¿Cuál quiere que use?", en: "A man's voice or a woman's? Which one should I use?", clip: "voz" },
    noctx: { es: "Primero pídame algo y luego me dice cuál quiere.", en: "First ask me for something, then tell me which one you want.", clip: "noctx" },
    info: { es: "Esto es lo que sé de ella.", en: "Here's what I know about it.", clip: "info" },
    pongo: { es: "Claro, ya se la pongo.", en: "Sure, putting it on now.", clip: "pongo" },
    parecidas: { es: "Claro, aquí tiene algunas parecidas.", en: "Sure, here are some similar ones.", clip: "parecidas" },
    recientes: { es: "Claro, le busco opciones más recientes.", en: "Sure, looking for newer options.", clip: "recientes" },
    cortas: { es: "Claro, le busco opciones más cortas.", en: "Sure, looking for shorter options.", clip: "cortas" },
    antiguas: { es: "Claro, le busco clásicos.", en: "Sure, looking for classics.", clip: "antiguas" },
    guardada: { es: "Listo, la guardé en Mi cine.", en: "Done, I saved it in My cinema.", clip: "guardada" },
    yaguardada: { es: "Esa ya está en Mi cine.", en: "That one is already in My cinema.", clip: "yaguardada" },
    nohay: { es: "Esa opción no está en la lista. Dígame otro número.", en: "That option isn't on the list. Tell me another number.", clip: "nohay" },
    // 8 dic 2026 · órdenes de la app y preguntas sobre TatoCine
    sagaguardada: { es: "Listo, guardé la saga completa en Mi cine.", en: "Done, I saved the whole saga in My cinema.", clip: "sagaguardada" },
    vistasguardadas: { es: "Listo, guardé lo que ha visto en Mi cine.", en: "Done, I saved what you've watched in My cinema.", clip: "vistasguardadas" },
    nadavisto: { es: "Todavía no tiene nada visto para guardar.", en: "You haven't watched anything to save yet.", clip: "nadavisto" },
    cualseguir: { es: "Tiene varias a medias. ¿Con cuál seguimos?", en: "You have several in progress. Which one shall we continue?", clip: "cualseguir" },
    confirmaborrar: { es: "¿Seguro que quiere borrar todo Continuar viendo? Diga sí o toque Borrar.", en: "Are you sure you want to clear all of Continue watching? Say yes or tap Clear.", clip: "confirmaborrar" },
    borrado: { es: "Listo, borré Continuar viendo. Si fue un error toque Deshacer.", en: "Done, I cleared Continue watching. If it was a mistake tap Undo.", clip: "borrado" },
    noborrado: { es: "Perfecto, no borré nada.", en: "Okay, I didn't delete anything.", clip: "noborrado" },
    noperfil: { es: "Por seguridad, eliminar o editar perfiles se hace a mano. Le abro los perfiles.", en: "For safety, deleting or editing profiles is done by hand. I'll open your profiles.", clip: "noperfil" },
    perfiles: { es: "Claro, le abro los perfiles. Ahí puede crear uno nuevo.", en: "Sure, I'll open your profiles. You can create a new one there.", clip: "perfiles" },
    servidor: { es: "Listo, cambié su servidor predeterminado.", en: "Done, I changed your default server.", clip: "servidor" },
    noservidor: { es: "Ese servidor no existe en este dispositivo. Dígame otro número.", en: "That server doesn't exist on this device. Tell me another number.", clip: "noservidor" },
    maraton: { es: "Claro, empieza el maratón de películas.", en: "Sure, the movie marathon is starting.", clip: "maraton" },
    legal: { es: "Claro, le abro la información legal.", en: "Sure, I'll open the legal information.", clip: "legal" },
    top1: { es: "Esta es la más popular ahora mismo.", en: "This is the most popular one right now.", clip: "top1" },
    tops: { es: "Esto es lo más popular ahora mismo.", en: "This is what's most popular right now.", clip: "tops" },
    ninos: { es: "Claro, solo cosas para niños.", en: "Sure, only things for kids.", clip: "ninos" },
    resultado: { es: "Aquí está el resultado.", en: "Here's the result.", clip: "resultado" },
    analisis: { es: "Aquí tiene mi análisis.", en: "Here's my analysis.", clip: "analisis" },
    analizo: { es: "Con gusto, lo analizo.", en: "Sure, I'll analyze it.", clip: "analizo" },
    analizaque: { es: "¿Qué película o serie quiere que analice?", en: "Which movie or series do you want me to analyze?", clip: "analizaque" },
    serefiere: { es: "¿Se refiere a esta?", en: "Do you mean this one?", clip: "serefiere" },
    otraopcion: { es: "¿Entonces es esta?", en: "Then is it this one?", clip: "otraopcion" },
    pista: { es: "No estoy seguro de cuál es. ¿Me dice el año o quién actúa?", en: "I'm not sure which one it is. Can you tell me the year or who's in it?", clip: "pista" },
    abrobuscador: { es: "No la encontré. Le muestro el buscador con lo que dijo.", en: "I couldn't find it. I'll show you the search with what you said.", clip: "abrobuscador" },
    olvidado: { es: "Listo, olvidé lo que aprendí de sus respuestas.", en: "Done, I forgot what I learned from your answers.", clip: "olvidado" },
    pl_kids: { es: "Claro. ¿Hay niños en su familia, o no importa el contenido de la lista?", en: "Sure. Are there kids in your family, or does the content not matter?", clip: "pl-kids" },
    pl_cual: { es: "Claro. ¿De qué quiere la lista? Por ejemplo: Navidad, terror de los ochenta o comedias para ver en familia.", en: "Sure. What should the list be about? For example: Christmas, eighties horror or family comedies.", clip: "pl-cual" },
    pl_arma: { es: "Con gusto, Stark. Le armo la lista.", en: "With pleasure, Stark. Building your list.", clip: "pl-arma" },
    pl_ok: { es: "Listo. La guardé en Mi cine.", en: "Done. I saved it in My cinema.", clip: "pl-ok" },
    pl_later: { es: "Listo. Las agregué a Ver más tarde.", en: "Done. I added them to Watch later.", clip: "pl-later" },
    pl_none: { es: "No encontré suficientes títulos para esa lista. Pruebe con otro tema.", en: "I couldn't find enough titles for that list. Try another theme.", clip: "pl-none" },
    cineperfil: { es: "Este es su perfil de cinéfilo, Stark.", en: "Here's your movie-fan profile, Stark.", clip: "cineperfil" },
    cinevacio: { es: "Todavía no ha visto nada en este perfil. Cuando vea películas y series, le diré qué tipo de cinéfilo es.", en: "You haven't watched anything on this profile yet. Once you watch movies and series, I'll tell you what kind of movie fan you are.", clip: "cinevacio" },
    conozco: { es: "Claro que sí, Stark. Recuerdo lo que le gusta ver en este perfil y aprendo con cada película. ¿Qué le apetece hoy?", en: "Of course, Stark. I remember what you like to watch on this profile and I learn with every movie. What are you in the mood for?", clip: "conozco" },
    ab_creator: { es: "TatoCine lo creó el ingeniero Daniel Rivas, de Guatemala. Es un proyecto de código abierto, gratuito y sin fines de lucro, publicado en GitHub.",
      en: "TatoCine was created by Daniel Rivas, an engineer from Guatemala. It's an open source project, free and non profit, published on GitHub.", clip: "ab-creator" },
    ab_tech: { es: "TatoCine está hecho con HTML, CSS y JavaScript puro, sin frameworks, para que cargue rápido incluso en teléfonos y televisores antiguos. Es una aplicación web progresiva con service worker, así funciona y guarda caché sin conexión. El catálogo viene de la API de TMDB. Las apps de Android y Google TV están hechas en Java, la de Mac y iPhone en Swift y la de Windows con Electron, y todas llevan la misma web por dentro. Yo y el algoritmo de recomendaciones somos motores de reglas en JavaScript que corren en su dispositivo.",
      en: "TatoCine is built with plain HTML, CSS and JavaScript, with no frameworks, so it loads fast even on old phones and TVs. It's a progressive web app with a service worker, so it works and caches offline. The catalog comes from the TMDB API. The Android and Google TV apps are written in Java, the Mac and iPhone app in Swift and the Windows app with Electron, and they all carry the same web inside. I and the recommendation algorithm are rule engines in JavaScript that run on your device.", clip: "ab-tech" },
    ab_data: { es: "TatoCine IA no recolecta sus datos. Sus perfiles, listas, historial y gustos se guardan solo en este dispositivo y nunca se envían a un servidor de TatoCine. No hay cuentas, correos ni contraseñas. Para mostrar el catálogo se consulta a TMDB. La versión web cuenta visitas de forma anónima y sin cookies, como el país y el tipo de dispositivo. El micrófono usa el reconocimiento de voz de su navegador o de su teléfono, y los reproductores externos tienen sus propias políticas.",
      en: "TatoCine AI doesn't collect your data. Your profiles, lists, history and tastes are stored only on this device and are never sent to a TatoCine server. There are no accounts, emails or passwords. TMDB is queried to show the catalog. The web version counts visits anonymously and without cookies, such as country and device type. The microphone uses the speech recognition of your browser or phone, and external players have their own policies.", clip: "ab-data" },
    ab_algo: { es: "El algoritmo de recomendaciones también vive en su dispositivo. Suma señales de lo que usted termina de ver, marca como visto, guarda o le gusta, y esas señales pierden peso con el tiempo. Resta lo que abandona a los pocos minutos o le disgusta. Calcula su afinidad por género, idioma, década, actores, directores y estudios, y mezcla las recomendaciones de TMDB de lo que ya vio. Luego reparte la variedad para no repetir sagas ni géneros, y aprende qué recomendaciones abre y termina para ajustar sus pesos solo.",
      en: "The recommendation algorithm also lives on your device. It adds signals from what you finish, mark as watched, save or like, and those signals lose weight over time. It subtracts what you abandon after a few minutes or dislike. It computes your affinity for genre, language, decade, actors, directors and studios, and mixes in TMDB recommendations of what you watched. Then it spreads variety so sagas and genres don't repeat, and it learns which recommendations you open and finish to tune its own weights.", clip: "ab-algo" },
    ab_ia: { es: "Soy TatoCine IA y funciono dentro de su dispositivo, sin ChatGPT ni servidores de inteligencia artificial. Primero normalizo lo que usted dice: quito tildes y muletillas y entiendo el voseo y las palabras de su país. Luego un motor de reglas reconoce la intención, como recomendar, abrir una sección o preguntar por una película. Recuerdo lo último que le mostré durante veinte minutos para entender frases como pon la segunda. Solo ejecuto acciones de una lista cerrada de funciones de la app, y me probaron con más de setenta mil frases.",
      en: "I'm TatoCine AI and I run inside your device, with no ChatGPT and no artificial intelligence servers. First I normalize what you say: I remove accents and filler words and understand local slang. Then a rule engine recognizes the intent, like recommending, opening a section or asking about a movie. I remember the last thing I showed you for twenty minutes, to understand phrases like play the second one. I only run actions from a closed list of app functions, and I was tested with more than seventy thousand phrases.", clip: "ab-ia" },
    ab_caps: { es: "Puedo recomendarle películas, series, anime y documentales, mostrarle sagas completas y guardarlas en Mi cine, contarle de qué trata una película, quién actúa o cuánto dura, ponerla, buscar algo parecido, seguir lo que estaba viendo, abrir secciones y ajustes, cambiar el servidor predeterminado, iniciar un maratón y mostrarle lo más visto en su país.",
      en: "I can recommend movies, series, anime and documentaries, show you whole sagas and save them in My cinema, tell you what a movie is about, who stars in it or how long it is, play it, find something similar, continue what you were watching, open sections and settings, change the default server, start a marathon and show you what's most watched in your country.", clip: "ab-caps" }
  };
  var audio = null, speakTimer = 0, playToken = 0, clipURL = {}, sayWords = [], lastSpoke = 0, innerPause = false;
  // Sube este número cada vez que se regeneran las voces: los .mp3 se guardan en caché hasta un año (la app de Mac seguía con la voz vieja)
  var CLIP_V = "15";
  function iaLang() { return typeof UI_LANG !== "undefined" && UI_LANG === "en" ? "en" : "es"; }
  /* 23 dic 2026 · Voz de hombre o de mujer: se pregunta la primera vez que se abre la IA y se guarda por perfil. Los clips de mujer llevan
   * «-mujer-» en el nombre (tools/ia-voz.js). Solo se descarga la voz elegida. */
  var VOZ_KEY = "tatoIaVoz";
  function voz() { try { var v = localStorage.getItem(profileStorageKey(VOZ_KEY)); return v === "f" || v === "m" ? v : ""; } catch (e) { return ""; } }
  function clipLang() { return iaLang() + (voz() === "f" ? "-mujer" : ""); }
  function setVoz(v) {
    var first = !voz(), hf = handsFree || first;
    micOff(); micLock = false;                                         // no se oye a sí misma al probar la voz nueva
    try { safeStorageSet(profileStorageKey(VOZ_KEY), v); } catch (e) { }
    preloadClips();
    if (step === "voz") { step = nextStep(); renderChips(); }
    if (first) botSay([greetKey()]); else botSay(["listo"], v === "f" ? L("Voz de mujer.", "Woman's voice.") : L("Voz de hombre.", "Man's voice."));
    focusFirst();
    if (hf && voiceAvailable() && !tapMode && !iaNoAutoMic) { handsFree = true; relisten(); }
  }
  /** 7 dic 2026 · Las frases se descargan al abrir: entre una y otra no hay espera (se sentía «pausada» y robótica). */
  function preloadClips() {
    if (!window.fetch || !window.URL || !URL.createObjectURL) return;
    // 8 dic 2026 (PWA: «la IA cuesta que comience»): antes se pedían los ~90 clips de golpe y el saludo esperaba en la fila.
    // Ahora primero el saludo y lo que se dice al empezar; el resto de a 4, después. Las explicaciones largas, solo al usarse.
    var lang = clipLang(), first = ["trato", greetKey(), "kind", "repeat", "here", "search", "found", "saga", "recs"];
    function one(k, cb) {
      var key = lang + "-" + SAY[k].clip; if (clipURL[key]) { if (cb) cb(); return; }
      clipURL[key] = "sounds/ia/" + key + ".mp3?v=" + CLIP_V;
      fetch(clipURL[key]).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) { if (b) clipURL[key] = URL.createObjectURL(b); }).catch(function () { }).then(function () { if (cb) cb(); });
    }
    first.forEach(function (k) { if (SAY[k]) one(k); });
    var rest = Object.keys(SAY).filter(function (k) { return first.indexOf(k) < 0 && !/^ab_/.test(k); });
    setTimeout(function () {
      var i = 0;
      function lane() { if (i < rest.length && lang === clipLang()) one(rest[i++], lane); }
      lane(); lane(); lane(); lane();
    }, 2500);
  }
  function speakingNow() { var o = document.querySelector("#tc-wizard-overlay .ia-orb"); return !!(o && o.classList.contains("speaking")); }
  function muted() { try { return localStorage.getItem(profileStorageKey(MUTE_KEY)) === "1"; } catch (e) { return false; } }
  var talking = false;
  function setSpeaking(on) { talking = !!on; var o = document.querySelector("#tc-wizard-overlay .ia-orb"); if (o) o.classList.toggle("speaking", !!on); if (!on) lastSpoke = Date.now(); }
  /* 8 dic 2026 · Abre el siguiente modal SOLO cuando la IA terminó la frase (antes se cortaba: «Listo, vamos a da…» y salía el modal). Máximo 10 s. */
  function afterSpeech(fn) {
    var t0 = Date.now();
    (function w() { if (talking && Date.now() - t0 < 10000) { setTimeout(w, 120); return; } setTimeout(fn, 250); })();
  }
  function play(clips) {
    clips = clips.filter(Boolean);
    clearTimeout(speakTimer);
    if (!clips.length) return;
    if (muted()) { setSpeaking(true); speakTimer = setTimeout(function () { setSpeaking(false); }, 1100); return; }
    var lang = clipLang();
    var i = 0, my = ++playToken;                                        // solo el audio vigente puede marcar «terminó de hablar»
    function done() { if (my === playToken) setSpeaking(false); }
    (function next() {
      if (my !== playToken) return;
      if (i >= clips.length) { done(); return; }
      if (!audio) { audio = new Audio(); try { audio.setAttribute("playsinline", ""); audio.preload = "auto"; } catch (e) { } }
      innerPause = true; try { audio.pause(); } catch (e) { } innerPause = false;
      var key = lang + "-" + clips[i++];
      audio.src = clipURL[key] || "sounds/ia/" + key + ".mp3?v=" + CLIP_V;
      // Android: si al abrir el micrófono el sistema pausa la voz, ya no se escucha mientras habla (se vuelve a turnos) y la voz sigue
      audio.onpause = function () {
        if (innerPause || my !== playToken || audio.ended || !(listening && rec)) return;
        try { localStorage.setItem("tatoIaNoBarge", "1"); } catch (e) { }
        rec.__discard = true; try { rec.abort(); } catch (e) { }
        var pp = audio.play(); if (pp && pp.catch) pp.catch(done);
      };      // 7 dic 2026: mismo elemento siempre (antes uno nuevo por frase y el iPhone callaba los errores)
      var guardFn = function () { if (my === playToken && !audio.ended) { try { audio.pause(); } catch (e) { } next(); } };
      var guard = setTimeout(guardFn, 9000);
      audio.onloadedmetadata = function () { if (audio.duration && isFinite(audio.duration) && audio.duration > 7) { clearTimeout(guard); guard = setTimeout(guardFn, (audio.duration + 3) * 1000); } };   // iPhone: si el audio no termina nunca, no se queda «hablando» para siempre
      // 8 dic 2026 (PWA del iPhone: «la IA cuesta que comience»): si el audio ya cargó pero iOS no lo hace sonar en 2,5 s, se sigue
      // sin voz (queda el texto) en vez de esperar 9 s con el micrófono apagado
      var stall = setTimeout(function () { if (my === playToken && !audio.ended && audio.currentTime === 0 && audio.readyState >= 2) { clearTimeout(guard); try { audio.pause(); } catch (e) { } next(); } }, 2500);
      audio.onended = function () { clearTimeout(guard); clearTimeout(stall); next(); };
      audio.onerror = function () { clearTimeout(guard); clearTimeout(stall); done(); };
      setSpeaking(true);
      var p = audio.play();
      if (p && p.catch) p.catch(done);     // sin permiso de audio (autoplay) o reemplazado por otro: queda solo el texto
    })();
  }
  function stopAudio() { clearTimeout(speakTimer); playToken++; try { if (audio) audio.pause(); } catch (e) { } setSpeaking(false); }

  // ---- Estado de la conversación ----
  var step = "mood", log = null, busy = false;
  function q(k) { return L(SAY[k].es, SAY[k].en); }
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

  var ICON_VOZ = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M17 5a5 5 0 0 1 0 6"/><path d="M20 2.5a9 9 0 0 1 0 11"/></svg>';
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
      '<div class="ia-id"><strong>TatoCine IA</strong><small>' + L("Le ayudo a elegir qué ver", "I'll help you pick something") + '</small>' +
      (typeof UI_LOCALE !== "undefined" && UI_LOCALE !== "es" && UI_LOCALE !== "en" && voiceAvailable() ? '<small>' + L("La voz (hablar y escuchar) funciona en español e inglés", "Voice (speaking and listening) works in English and Spanish") + '</small>' : "") + '</div>' +
      '<button type="button" class="ia-mute" data-ia="mute" aria-pressed="' + muted() + '" aria-label="' + (muted() ? L("Activar voz", "Turn voice on") : L("Silenciar voz", "Mute voice")) + '">' + (muted() ? ICON_MUTE : ICON_SOUND) + "</button>" +
      '<button type="button" class="ia-mute ia-voz" data-ia="voz" aria-label="' + L("Cambiar voz", "Change voice") + '" title="' + L("Cambiar voz", "Change voice") + '">' + ICON_VOZ + "</button></div>" +
      '<div class="ia-log" id="ia-log" role="log" aria-live="polite"></div>' +
      '<div class="ia-chips" id="ia-chips"></div>' +
      '<form class="ia-input" id="ia-form" autocomplete="off">' +
      (tv ? "" : '<input type="text" id="ia-text" maxlength="120" placeholder="' + L("Escriba o toque una opción…", "Type or tap an option…") + '" aria-label="' + L("Tu respuesta", "Your answer") + '">') +
      (voiceAvailable() ? '<button type="button" class="ia-mic" data-ia="mic" aria-label="' + L("Hablar", "Speak") + '">' + ICON_MIC + "</button>" : "") +
      (tv ? "" : '<button type="submit" class="ia-send" aria-label="' + L("Enviar", "Send") + '">' + ICON_SEND + "</button>") +
      "</form>" +
      // 8 dic 2026 (pedido del dueño, como el aviso de ChatGPT o Claude)
      '<p class="ia-disclaimer">' + L("TatoCine IA puede cometer errores. TatoCine no se hace responsable de sus recomendaciones ni de su funcionamiento.",
        "TatoCine AI can make mistakes. TatoCine is not responsible for its recommendations or how it works.") + "</p></div>";
  }
  function bubble(who, html) {
    if (!log) return;
    var d = document.createElement("div");
    d.className = "ia-msg " + (who === "bot" ? "bot" : "me");
    d.innerHTML = html;
    if (d.querySelector(".wiz-results")) d.className += " has-results";
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
    return d;
  }
  function botSay(keys, extraText) {
    // 8 dic 2026 (prueba real: ya fuera de la IA decía «Aquí estoy, toque el micrófono…»): los avisos del micrófono solo con la IA abierta
    if (!overlayOpen() && keys.some(function (k) { return k === "here" || k === "repeat"; })) return;
    var txt = keys.map(function (k) { return escapeHTML(q(k)); }).join(" ") + (extraText ? " " + escapeHTML(extraText) : "");
    sayWords = norm(keys.map(function (k) { return q(k); }).join(" ")).trim().split(" ");
    bubble("bot", txt);
    play(keys.map(function (k) { return SAY[k].clip; }));
  }
  function chip(label, value) { return '<button type="button" class="wiz-chip ia-chip" data-ia="chip" data-value="' + escapeHTML(String(value)) + '">' + escapeHTML(label) + "</button>"; }
  function renderChips() {
    var box = document.getElementById("ia-chips"); if (!box) return;
    var kids = kidsContext(), h = "";
    var pickMe = chip(L("Elija usted", "You choose"), step + ":any");
    if (step === "voz") {
      h += chip(L("Hombre", "Man"), "voz:m") + chip(L("Mujer", "Woman"), "voz:f");
    } else if (step === "trato") {
      h += chip(L("Señor", "Sir"), "trato:sr") + chip(L("Señora", "Madam"), "trato:sra");
    } else if (pendingPl && pendingPl.family && pendingPl.kids == null) {
      h += chip(L("Sí, hay niños", "Yes, there are kids"), "plk:yes") + chip(L("No importa el contenido", "Content doesn't matter"), "plk:no");
    } else if (pendingPl) {
      h += chip(L("Navidad", "Christmas"), "cmdpl:navidad") + chip(L("Año Nuevo", "New Year"), "cmdpl:ano nuevo") + chip(L("Terror", "Horror"), "cmdpl:terror") + chip(L("Comedias", "Comedies"), "cmdpl:comedias") + chip(L("En familia", "Family"), "cmdpl:en familia");
    } else if (pendingAmb) {
      h += chip(L("Abrir la sección", "Open the section"), "amb:open") + chip(pendingAmb === "anime" ? L("Recomiéndeme uno", "Recommend one") : L("Recomiéndeme una", "Recommend one"), "amb:rec") + chip(L("Una en específico", "A specific one"), "amb:name");
    } else if (step === "kind") {
      [["movie", "Película", "Movie"], ["tv", "Serie", "Series"], ["doc", "Documental", "Documentary"], ["anime", "Anime", "Anime"]].concat(kids ? [] : [["animation", "Animación", "Animation"]]).forEach(function (k) { h += chip(L(k[1], k[2]), "kind:" + k[0]); });
      h += pickMe;
      h += '<span class="ia-quick-break"></span>';
      h += '<button type="button" class="wiz-chip ia-chip ia-quick" data-ia="chip" data-value="cmd:all">' + L("Recomiéndeme algo", "Recommend me something") + "</button>";
      h += '<button type="button" class="wiz-chip ia-chip ia-quick" data-ia="chip" data-value="cmd:analyze">' + L("Analizar una película", "Analyze a movie") + "</button>";
      h += '<button type="button" class="wiz-chip ia-chip ia-quick" data-act="wizard-couple">' + L("Decidir en pareja", "Decide as a couple") + "</button>";
    } else if (step === "mood") {
      (kids ? WIZARD_OPTIONS.moods.filter(function (m) { return WIZARD_OPTIONS.kidMoods.indexOf(m.k) >= 0; }) : WIZARD_OPTIONS.moods).forEach(function (m) { h += chip(wizardOptionLabel(m), "mood:" + m.k); });
      ["cooking", "nature", "animals", "history", "sports", "music"].forEach(function (k) { var tp = WIZARD_TOPICS[k]; if (tp) h += chip(L(tp.es, tp.en), "topic:" + k); });
      h += pickMe;
      h += '<span class="ia-quick-break"></span>';
      h += '<button type="button" class="wiz-chip ia-chip ia-quick" data-act="wizard-random">' + L("Según sus gustos", "Based on your taste") + "</button>";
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
    if (r.kids) { wizardState.kids = true; got = true; }
    if (r.kind) { wizardState.kind = r.kind; wizardState.kindSub = r.kindSub || null; got = true; if (r.kind === "anime" || r.kind === "animation") wizardState.avoid = (wizardState.avoid || []).filter(function (a) { return a !== "animation"; }); }
    if (r.mood === "any") { wizardState.mood = "any"; wizardState.mood2 = null; got = true; }
    else if (r.mood && kids && WIZARD_OPTIONS.kidMoods.indexOf(r.mood) < 0) { r.kidBlocked = true; }   // perfil Niño: terror, suspenso, romance… nunca
    else if (r.mood && (!kids || WIZARD_OPTIONS.kidMoods.indexOf(r.mood) >= 0)) {
      wizardState.mood = r.mood; got = true;
      wizardState.mood2 = r.mood2 && (!kids || WIZARD_OPTIONS.kidMoods.indexOf(r.mood2) >= 0) ? r.mood2 : null;
    }
    if (r.lang) { wizardState.lang = r.lang; got = true; if (wizardState.mood == null) wizardState.mood = "any"; }
    if (r.year) { wizardState.year = r.year; }
    if (r.title) wizardState.title = true;
    if (r.part) { wizardState.part = r.part; wizardState.partBase = r.partBase; } else if (r.q) { wizardState.part = null; wizardState.partBase = null; }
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
  var pendingAnalyze = false;
  function analyzeIntent(text) {
    var t = norm(text);
    var m = t.match(/^ (?:oye |tatocine |ia |por favor |porfa |quiero que |puede |puedes |podria |podrias )*(?:analiza(?:me|la|lo|r)?|analisis(?: de| sobre)?|haz(?:me)? (?:un |el )?analisis(?: de| sobre)?|hazme un analisis|que opina(?:s)? (?:de|sobre)|que piensa(?:s)? (?:de|sobre)|vale la pena(?: ver)?|analy[sz]e|analysis(?: of)?|what do you think (?:of|about)|is it worth (?:watching|it))( .*)? $/);
    if (!m) return null;
    var rest = (m[1] || "").replace(/ (por favor|porfa|please|gracias|thanks) ?$/g, " ")
      .replace(/^ (?:la |el |los |las |a |an |the )?(?:pelicula|peli|serie|anime|documental|movie|film|series|show)(?: de| llamada| called)? /, " ").trim();
    return rest;
  }
  function analyzeFlow(phrase) {
    if (!phrase) { pendingAnalyze = true; botSay(["analizaque"]); return; }
    window.tcAnalyzeNext = Date.now();                                  // la ficha que se abra en los próximos 90 s arranca su análisis sola
    wizardState.title = true; wizardState.q = phrase; wizardState.part = null; wizardState.year = null; wizardState.kids = false;
    search();
  }
  function analyzePending() { return !!(window.tcAnalyzeNext && Date.now() - window.tcAnalyzeNext < 90000); }
  function answer(text, fromChip) {
    if (busy) return;
    text = String(text || "").replace(/[<>]/g, "").trim().slice(0, 400);
    if (!text) return;
    if (listening && rec) { rec.__discard = true; try { rec.abort(); } catch (e) { } }
    if (handsFree) setTimeout(relisten, 0);
    bubble("me", escapeHTML(text));
    // 23 dic 2026 · Voz de hombre o de mujer. Si en vez de elegir pide algo («una de terror»), se le atiende y se pregunta la próxima vez.
    var low = text.toLowerCase(), vz = fromChip ? fromChip.voz : step === "voz" && low === L("Mujer", "Woman").toLowerCase() ? "f" : step === "voz" && low === L("Hombre", "Man").toLowerCase() ? "m" : vozQuery(text, step === "voz") || vozQuery(text);
    if (vz === "?") { step = "voz"; renderChips(); botSay(["voz"]); focusFirst(); return; }
    if (vz) { setVoz(vz); return; }
    if (step === "voz") { step = nextStep(); renderChips(); preloadClips(); }
    // 9 dic 2026 · «Analizar con la IA»: «analiza Interstellar», «¿vale la pena Dark?», «¿qué opina de Shrek?» → busca el título y abre su ficha con el análisis
    if (!fromChip) {
      var an = analyzeIntent(text);
      if (an === null && pendingAnalyze) { pendingAnalyze = false; an = String(text).trim(); }
      if (an !== null) { analyzeFlow(an); return; }
    }
    var r = fromChip || parse(text, step);
    // «ciérrate», «cállate», «ya no quiero hablar contigo»: se despide corto y se cierra (prueba real 7 dic 2026)
    if (r.close && !r.q && !r.topic && !r.kind && !r.mood && !(r.avoid && r.avoid.length)) { stopHandsFree(); botSay([/ (call\w*|silencio|no hables?|dejes? de hablar|deje de hablar|shut up|be quiet|be silent) /.test(norm(text)) ? "perdoncallo" : "bye"]); afterSpeech(function () { stopAudio(); closeWizard(); }); return; }
    // Trato: «Señor» / «Señora» (la primera vez) o «llámame señora» en cualquier momento
    if (r.trato && kidNow()) { delete r.trato; if (!Object.keys(r).some(function (k) { return r[k] != null && k !== "time"; })) { botSay([greetKey()]); return; } }
    if (r.trato) {
      setTrato(r.trato); pendingAmb = null;
      if (step === "trato") { step = "kind"; renderChips(); botSay([greetKey()]); }
      else { renderChips(); botSay(["tratook_" + r.trato]); }
      focusFirst(); return;
    }
    if (step === "trato") { step = "kind"; renderChips(); }
    // Confirmación pendiente (borrar Continuar viendo): «sí» borra con Deshacer; cualquier otra cosa cancela
    if (pendingConfirm) {
      var pc = pendingConfirm; pendingConfirm = null;
      var yes = r.confirm === "yes" || (!r.confirm && /^ (si|sip|simon|claro|dale|de una|ok|okay|va|vale|yes|yep|confirmo|hazlo|borra\w*|borrar|si borra\w*|si por favor|por favor si|si claro)( por favor| porfa| ya| todo)? $/.test(" " + stripFill(norm(text)).trim() + " "));
      if (pc === "clearcont" && yes) {
        var backup = ((typeof continueWatching !== "undefined" && continueWatching) || []).slice();
        try { safeStorageRemove(profileStorageKey("tatoContinue")); continueWatching = []; if (typeof switchView === "function" && typeof currentView !== "undefined") switchView(currentView, false); } catch (e) { }
        renderChips(); botSay(["borrado"]);
        if (typeof showToastAction === "function") showToastAction(L("Continuar viendo borrado", "Continue watching cleared"), L("Deshacer", "Undo"), function () {
          continueWatching = backup; safeStorageSet(profileStorageKey("tatoContinue"), JSON.stringify(backup)); if (typeof switchView === "function") switchView(currentView, false);
        }, 9000);
        return;
      }
      renderChips(); botSay(["noborrado"]); if (r.confirm) return;
      if (/^ (no|nop|nel|cancela\w*|mejor no|no gracias|dejalo|nada) /.test(" " + stripFill(norm(text)).trim() + " ")) return;
    }
    // Perfil de niños: pedir contenido sexual / para adultos o abrir Ajustes/Apps → se niega (y no busca nada)
    if (typeof isKidProfile === "function" && isKidProfile()) {
      var tk = " " + norm(text) + " ";
      if (/ (porn\w*|porno|nopor|xxx|sexo|sex|sexual\w*|sexy|desnud\w*|encuerad\w*|bichot\w*|erotic\w*|hentai|onlyfans|only fans|cochinad\w*|calenturient\w*|caliente\w*|tetas|nalgas|(de|para) adultos|mayores de (18|edad)|mas 18|playboy) /.test(tk) ||
          / (ajustes|configuracion|configurar|settings|apps|aplicaciones|instalar|descargar la app|servidor\w*|contrasena|pin|control parental|perfil de (adulto|papa|mama)) /.test(tk) && !/ (pelicula|serie|caricatura)s? (de|sobre) /.test(tk) ||
          r.nav && r.nav !== "kids") {
        guess = null; pendingConfirm = null; botSay(["kidsno"]); renderChips(); return;
      }
    }
    if (r.know) { guess = null; step = step === "done" ? "done" : "kind"; renderChips(); botSay(["conozco"]); focusFirst(); return; }
    if (guess && !r.app && !r.jarvis && !r.nav && !r.close && guessReply(text, r)) return;
    if (r.app) { guess = null; pendingAmb = null; pendingSaga = false; appDo(r.app); return; }
    if (r.resumeIdx != null && CTX.raw) { var ri = CTX.raw[r.resumeIdx]; if (ri) { botSay(["seguimos"]); afterSpeech(closeAll(function () { resumeItem(ri); })); } return; }                  // no contestó: se sigue sin guardar nada (se pregunta la próxima vez)
    // Memoria de la conversación: «pon la segunda», «¿de qué trata?», «ponla», «otra», «más reciente», «algo parecido»
    if (r.ctx && !pendingAmb && !pendingSaga && (r.ctx.strong || ((step === "kind" || step === "done") && !r.kind && !r.mood && !r.topic && !r.saga && !r.latest && !r.desc))) {
      ctxDo(r.ctx); return;
    }
    if (r.jarvis) { pendingAmb = null; pendingSaga = false; jarvisDo(r.jarvis); return; }
    if (r.nav) { pendingAmb = null; navTo(r.nav); return; }
    if (pendingAmb) {
      var pa = pendingAmb, tn = norm(text), ch = r.amb;
      if (!ch) ch = / (abr\w*|pestana|seccion|ir|llevame|lleveme|la seccion|esa|eso|lo primero|la primera|si|claro|dale|open) /.test(tn) && !/ (recomi\w*|especific\w*) /.test(tn) ? "open"
        : / (recomi\w*|elij\w*|elige|elija|sugier\w*|sugie\w*|lo segundo|la segunda|sorprend\w*|cualquiera|una buena|uno bueno|recommend) /.test(tn) ? "rec"
        : / (especific\w*|especial|busco|tengo una|tengo uno|se cual|lo tercero|la tercera|nombre|specific) /.test(tn) ? "name" : null;
      pendingAmb = null;
      if (ch === "open") { navTo(pa); return; }
      var kd = pa === "movies" ? "movie" : pa === "series" ? "tv" : "anime";
      if (ch === "rec") { apply({ kind: kd }); advance([]); return; }
      if (ch === "name" && (!r.q || / (especific\w*|especial|nombre|busco|tengo un[oa]?|se cual) /.test(norm(r.q)))) { wizardState.kind = kd; renderChips(); botSay(["askname"]); return; }
      // dijo otra cosa (p. ej. directamente el nombre o un género): se sigue normal con ese formato
      if (!r.kind) r.kind = kd;
    }
    if (pendingSaga && !fromChip && !r.close && !r.nav) {
      pendingSaga = false;
      var nm = r.saga || sagaQuery(" toda la saga de" + norm(text)) || (r.q ? r.q : null);
      if (nm) { r = { saga: nm, sagaTv: r.sagaTv }; sagaFlow(r); return; }
    }
    if (r.sagaAsk && !fromChip) { pendingSaga = true; botSay(["sagacual"]); return; }
    if (r.ambig && !fromChip) { pendingAmb = r.ambig; renderChips(); botSay(["amb_" + r.ambig]); focusFirst(); return; }
    if (r.latest && !fromChip) { latestFlow(r.latest); return; }
    if (r.desc && !fromChip) { descFlow(r.desc); return; }
    if (pendingPl && !r.app && !r.jarvis && !r.nav && !r.close && !r.playlist) {          // respuesta a «¿hay niños?» o «¿de qué la quiere?»
      var ps = pendingPl, tnp = " " + norm(text) + " ";
      if (ps.family && ps.kids == null) {
        if (r.plKids === "yes" || / (si|sip|claro|hay ninos|con ninos|tambien|algunos|unos|mis hijos|chiquitos|peques|ninos) /.test(tnp) && !/ (no hay|ningun|sin ninos|no importa) /.test(tnp)) ps.kids = true;
        else if (r.plKids === "no" || / (no|nop|ninguno|no hay|sin ninos|solo adultos|no importa|da igual|cualquiera|todo) /.test(tnp)) ps.kids = false;
        if (ps.kids != null) { playlistFlow(ps); return; }
      } else if (!r.cmd) {
        var again = playlistQuery(" haz una lista de " + norm(text) + " ");
        if (again) { again.n = again.n || ps.n; again.name = again.name || ps.name; again.later = again.later || ps.later; again.family = again.family || ps.family; if (again.kids == null) again.kids = ps.kids; playlistFlow(again); return; }
      }
      pendingPl = null;
    }
    if (r.playlist) { playlistFlow(r.playlist); return; }
    if (r.plKids && pendingPl) { pendingPl.kids = r.plKids === "yes"; playlistFlow(pendingPl); return; }
    if (r.universe && !fromChip) { universeFlow(r.universe, r.which); return; }
    if (r.pick && !fromChip) { busy = true; fetchTMDB("/" + r.pick.type + "/" + Number(r.pick.id), "").then(function (d) { busy = false; openFound({ id: r.pick.id, type: r.pick.type, title: d && (d.title || d.name) || "" }, ""); }).catch(function () { busy = false; openFound({ id: r.pick.id, type: r.pick.type, title: "" }, ""); }); return; }
    if (r.similar && !fromChip) { likeTitleFlow({ q: r.similar }); return; }
    if (r.weekend && !fromChip) { weekendSaga(); return; }
    if (r.cine && !fromChip) {                                         // descubrimiento: se aplica y se busca ya (lo demás lo decide la IA y sus gustos)
      wizardState.title = false; wizardState.q = null; wizardState.part = null; wizardState.partBase = null; wizardState.topic = null;   // no arrastra el título pedido antes
      apply(r); wizardState.disc = r.disc || null;
      if (r.since || r.until) { wizardState.year = null; wizardState.since = r.since || null; wizardState.until = r.until || null; }
      if (!wizardState.kind) wizardState.kind = "movie";
      if (wizardState.mood == null) wizardState.mood = "any";
      if (wizardState.time == null) wizardState.time = "any";
      if (wizardState.who == null) wizardState.who = "any";
      step = "done"; renderChips(); botSay(["search"]); search(); return;
    }
    if (r.saga && !fromChip) { sagaFlow(r); return; }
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
      if (r.all || r.delegate) { search(); return; }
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
  /* 8 dic 2026 · BÚSQUEDA DE TÍTULOS (pruebas reales: «Avengers Doomsday» abría «Doomsday» de 1928; «iron man uno» daba 6
   * recomendaciones sin sentido). Orden:
   *   1. Lo APRENDIDO en este perfil (frase → título que la persona confirmó antes).
   *   2. «X uno / 2 / la segunda de X»: la parte N de la colección de TMDB, en orden de estreno.
   *   3. Búsqueda directa en TMDB (películas y series, con próximos estrenos). Se exige la palabra PRINCIPAL y votos mínimos.
   *      Si gana claramente uno, se abre; si hay duda, la IA PREGUNTA «¿Se refiere a …?» (Sí / No / Buscar).
   *   4. Si dice «no» a todo: pide el año o quién actúa y vuelve a buscar con esa pista (máx. 3 preguntas); al final, el buscador.
   * Nunca más «Coincide con…» con títulos que solo comparten una palabra corta. */
  var NUMW_RE = /^(uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|primera|segunda|tercera|parte|i|ii|iii|iv|v|vi|vii|\d)$/;
  var LEARN_KEY = "tatoIaLearn";
  function learned() { try { return JSON.parse(localStorage.getItem(profileStorageKey(LEARN_KEY)) || "{}") || {}; } catch (e) { return {}; } }
  function learn(phrase, m) {
    var k = sagaKey(phrase); if (!k || !m || !m.id) return;
    var all = learned(); all[k] = { id: Number(m.id), type: m.type === "tv" ? "tv" : "movie", title: String(m.title || "").slice(0, 120), at: Date.now() };
    var ks = Object.keys(all); if (ks.length > 200) ks.sort(function (x, y) { return all[x].at - all[y].at; }).slice(0, ks.length - 200).forEach(function (x) { delete all[x]; });
    try { safeStorageSet(profileStorageKey(LEARN_KEY), JSON.stringify(all)); } catch (e) { }
  }
  function forgetLearned() {
    try { localStorage.removeItem(profileStorageKey(IA_TASTE_KEY)); } catch (e) { } try { safeStorageRemove(profileStorageKey(LEARN_KEY)); } catch (e) { } }
  function yearOf(it) { return String(it.release_date || it.first_air_date || "").slice(0, 4); }
  function toItem(it) { return { id: it.id, type: it._t || it.media_type || it.type || "movie", title: it.title || it.name, year: yearOf(it) || it.year || "", bg: it.backdrop_path || it.poster_path || it.bg || "",
    poster: it.poster_path || it.poster || "", rating: it.vote_average || it.rating || 0, desc: it.overview || it.desc || "",
    genre_ids: it.genre_ids || (it.genres || []).map(function (g) { return g.id; }) }; }
  /* 8 dic 2026 · LA IA APRENDE Y CONSULTA EL ALGORITMO. Lo que se hace con sus recomendaciones (Ver = mucho, Info = poco,
   * favorito = bastante, «Ver otras» = un poco en contra) se guarda por perfil y entra al MISMO perfil de gustos del algoritmo
   * (tasteExtras → getTasteProfile), con semivida de 120 días. A su vez, la IA ordena similares y búsquedas por trama con ese perfil. */
  var IA_TASTE_KEY = "tatoIaTaste";
  function iaSignal(m, w) {
    try {
      var g = (m && m.genre_ids) || []; if (!g.length) return;
      var all = JSON.parse(localStorage.getItem(profileStorageKey(IA_TASTE_KEY)) || "[]"); if (!Array.isArray(all)) all = [];
      all.push({ g: g.slice(0, 4), w: w, ts: Date.now() });
      safeStorageSet(profileStorageKey(IA_TASTE_KEY), JSON.stringify(all.slice(-300)));
    } catch (e) { }
  }
  function tasteBonus(it) {
    try {
      var prof = getTasteProfile(), max = (prof[0] && prof[0].score) || 0; if (!max) return 0;
      var wt = {}; prof.forEach(function (p) { wt[p.id] = p.score / max; });
      var g = it.genre_ids || [], sum = 0; g.forEach(function (id) { sum += wt[id] || 0; });
      return g.length ? sum / g.length : 0;                               // 0..1
    } catch (e) { return 0; }
  }
  /** Candidatos para un título: {list: [...], sure: bool}. */
  function directTitle(q, year, retry) {
    q = aliasOf(q); q = charOf(q) || q;
    var key = sagaKey(q);
    var words = key.split(" ").filter(function (w) { return w.length > 1 && QSTOP.indexOf(w) < 0 && !NUMW_RE.test(w); });
    if (!words.length) return Promise.resolve({ list: [], sure: false });
    var main = words.slice().sort(function (a, b) { return b.length - a.length; })[0];
    return tmdbBoth(words.join(" ") === key ? q : q).then(function (list) {
      var today = new Date().toISOString().slice(0, 10);
      var hits = list.filter(function (it) {
        var tl = " " + sagaKey(it.title || it.name) + " " + sagaKey(it.original_title || it.original_name) + " ";
        var has = function (w) { return tl.indexOf(" " + w + " ") >= 0 || tl.replace(/ /g, "").indexOf(w) >= 0; };
        if (!has(main) || !words.every(has)) return false;
        var d = it.release_date || it.first_air_date || "", soon = d > today;
        return (it.backdrop_path || it.poster_path) && ((it.vote_count || 0) >= 30 || (soon && (it.popularity || 0) >= 5));
      });
      hits.sort(function (a, b) { return (b.popularity || 0) - (a.popularity || 0); });
      return kidsOk(hits).then(function (ok) {
        if (ok) { var keep = {}; ok.forEach(function (x) { keep[x.id] = 1; }); hits = hits.filter(function (x) { return keep[x.id]; }); }
        var qk = sagaKey(q);
        // dijo «películas» o «serie»: solo de ese tipo (prueba real: «las películas de Scream» ofrecía la serie de 2015)
        var wk = wizardState && (wizardState.kind === "movie" || wizardState.kind === "tv") ? wizardState.kind : null;
        if (wk) { var ofK = hits.filter(function (it) { return it._t === wk; }); if (ofK.length) hits = ofK; }
        if (year) { var iny = hits.filter(function (it) { return Math.abs(Number(yearOf(it)) - Number(year)) <= 1; }); if (iny.length) hits = iny; }
        // Títulos con el MISMO nombre («La momia» 1932/1999/2017, «El rey león» 1994/2019): si hay más de uno, se pregunta
        var exacts = hits.filter(function (it) { return sagaKey(it.title || it.name) === qk || sagaKey(it.original_title || it.original_name) === qk; });
        if (exacts.length) { var ex = {}; exacts.forEach(function (x) { ex[x._t + x.id] = 1; }); hits = exacts.concat(hits.filter(function (x) { return !ex[x._t + x.id]; })); }
        var top = hits[0], second = hits[1];
        var sure = !!top && (hits.length === 1 || exacts.length === 1 || (!exacts.length && (top.popularity || 0) >= 3 * ((second && second.popularity) || 0.1)) ||
          (exacts.length > 1 && (top.popularity || 0) >= 3 * (exacts[1].popularity || 0.1) && (top.vote_count || 0) >= 5 * (exacts[1].vote_count || 1)) ||
          (exacts.length > 1 && year && Math.abs(Number(yearOf(top)) - Number(year)) <= 0 && Number(yearOf(exacts[1])) !== Number(year)));
        return { list: hits.slice(0, 4), sure: sure };
      });
    }).then(function (res) {
      // «licas de rambo»: alguna palabra mal oída deja todo en cero → se reintenta con la palabra principal, y SIEMPRE se pregunta
      if (res.list.length || words.length < 2 || main.length < 4 || retry) return res;
      return directTitle(main, year, true).then(function (r2) { return { list: r2.list, sure: false }; });
    }).catch(function () { return { list: [], sure: false }; });
  }
  /** «iron man uno» → Iron Man (2008): parte N de la colección de TMDB (en orden de estreno). */
  function partTitle(base, n) {
    return directTitle(base).then(function (r) {
      var top = r.list[0]; if (!top) return null;
      if (top._t === "tv") return n === 1 ? toItem(top) : null;
      return fetchTMDB("/movie/" + Number(top.id), "").then(function (d) {
        var col = d && d.belongs_to_collection;
        if (!col) return n === 1 ? toItem(top) : null;
        return fetchTMDB("/collection/" + Number(col.id), "").then(function (c) {
          var parts = ((c && c.parts) || []).filter(function (p) { return p.release_date; }).sort(function (a, b) { return a.release_date < b.release_date ? -1 : 1; });
          var p = parts[n - 1]; if (!p) return null; p._t = "movie"; return toItem(p);
        });
      });
    }).catch(function () { return null; });
  }
  var guess = null;   // { phrase, list, i, asks, hint }
  function openFound(m, phrase) {
    micOff();
    if (phrase) learn(phrase, m);
    guess = null; renderChips();
    botSay([analyzePending() ? "analizo" : m.type === "tv" ? "serie" : "found"]);
    afterSpeech(function () { closeWizard(); if (typeof openDetails === "function") openDetails(m.id, m.type); });
  }
  function askGuess() {
    var m = guess.list[guess.i];
    if (!m) { askHint(); return; }
    guess.asks++;
    bubble("bot", escapeHTML(L("¿Se refiere a «", "Do you mean “") + m.title + L("»", "”") + (m.year ? " (" + m.year + ")" : "") + "?") + guessCard(m));
    var gk = guess.i ? "otraopcion" : "serefiere";
    sayWords = norm(q(gk) + " " + m.title).trim().split(" ");            // filtro de eco: lo que dijo la IA no cuenta como respuesta
    play([SAY[gk].clip]);
    var box = document.getElementById("ia-chips");
    if (box) box.innerHTML = chip(L("Sí, esa", "Yes, that one"), "guess:yes") + chip(L("No", "No"), "guess:no") + chip(L("Buscar «", "Search “") + guess.phrase.slice(0, 24) + L("»", "”"), "guess:search");
  }
  /** Ficha de la candidata dentro de la pregunta: póster, año, tipo, calificación y de qué trata (prueba real: «sin imagen no tiene sentido»). */
  function guessCard(m) {
    var img = "https://image.tmdb.org/t/p/w185";
    var meta = [m.type === "tv" ? L("Serie", "Series") : L("Película", "Movie"), m.year, m.rating ? Number(m.rating).toFixed(1) + " / 10" : ""].filter(Boolean).join(" · ");
    var desc = String(m.desc || "").trim(); if (desc.length > 150) desc = desc.slice(0, 147).replace(/\s+\S*$/, "") + "…";
    // tocar la ficha = «Sí, esa»
    return '<div class="ia-guess" role="button" tabindex="0" data-ia="chip" data-value="guess:yes" data-say="' + escapeHTML(L("Sí, esa", "Yes, that one")) + '" aria-label="' + escapeHTML(L("Sí, es «", "Yes, it's “") + m.title + L("»", "”")) + '">' + (m.poster ? '<img loading="lazy" decoding="async" alt="" src="' + escapeHTML(img + m.poster) + '">' : '<span class="ia-guess-noimg"></span>') +
      '<div class="ia-guess-txt"><strong>' + escapeHTML(m.title) + "</strong><small>" + escapeHTML(meta) + "</small>" + (desc ? "<p>" + escapeHTML(desc) + "</p>" : "") + "</div></div>";
  }
  function askHint() {
    if (guess.asks >= 3 || guess.hint) { giveUpGuess(); return; }
    guess.hint = true; guess.asks++;
    botSay(["pista"]);
    var box = document.getElementById("ia-chips"); if (box) box.innerHTML = chip(L("Buscar «", "Search “") + guess.phrase.slice(0, 24) + L("»", "”"), "guess:search");
  }
  function giveUpGuess() {
    var ph = guess ? guess.phrase : ""; guess = null; renderChips();
    window.tcAnalyzeNext = 0;
    botSay(["abrobuscador"]);
    afterSpeech(function () {
      closeWizard();
      var inp = document.getElementById("search-input") || (typeof $searchInput !== "undefined" ? $searchInput : null);
      if (inp) inp.value = ph;
      if (typeof performSearch === "function" && ph) performSearch(ph);
    });
  }
  /** Respuesta mientras la IA pregunta «¿Se refiere a…?» o pide una pista. Devuelve true si la manejó. */
  function guessReply(text, r) {
    if (!guess) return false;
    // Pedido nuevo en vez de responder («una comedia de los 80», «algo parecido a Titanic», «la saga de Rocky»): se deja la pregunta
    if (!r.guess && (r.cine || r.similar || r.weekend || r.desc || r.saga || r.latest || r.topic || r.mood || r.kids || r.cmd === "random" || r.all)) {
      guess = null; wizardState.title = false; wizardState.q = null; if (step === "done") { step = "kind"; renderChips(); } return false;
    }
    var t = " " + stripFill(norm(text)).trim() + " ";
    var tn0 = " " + norm(text).trim() + " ", cur = guess.list[guess.i];
    var curW = cur ? sagaKey(cur.title).split(" ").filter(function (w) { return w.length > 3; }) : [];
    var yes = r.guess === "yes" || (!r.guess && (/^ (si|sip|simon|claro|esa|esa misma|esa es|exacto|correcto|eso|asi es|yes|yep|si esa|si es esa|si claro|dale|ok|okay)( por favor| porfa| gracias)? $/.test(t) ||
      // «sí Rambo ajá», «sí esa misma», «esa es la que quiero»: empieza afirmando y no dice «no»
      (/^ (si|sip|simon|claro|exacto|correcto|esa|eso|asi es|yes|dale|ok|okay|aja) /.test(tn0) && !/ (no|tampoco|otra|ninguna) /.test(tn0) && !/ (19|20)\d\d /.test(tn0)) ||
      // repite el título ofrecido («Rambo», «Rambo ajá»)
      (curW.length && curW.every(function (w) { return tn0.indexOf(" " + w + " ") >= 0; }) && tn0.split(" ").filter(Boolean).length <= curW.length + 3 && !/ (no|otra|tampoco|peliculas|saga|todas) /.test(tn0))));
    var no = r.guess === "no" || (!r.guess && /^ (no|nop|nel|nope|otra|la otra|ninguna|esa no|no es esa|no esa no|tampoco|no tampoco|siguiente|no gracias)( por favor| porfa)? $/.test(t));
    if (r.guess === "search") { giveUpGuess(); return true; }
    // Durante la pregunta pide algo nuevo («todas las películas de Rambo», otro título): se atiende como pedido nuevo
    if (!yes && !no && (r.saga || (r.title && r.q && !/ (19|20)\d\d /.test(tn0) && !/^ (la|el) (de|que|con|del) /.test(tn0)) || r.all || r.topic || r.mood || r.kind)) { guess = null; return false; }
    if (yes && !guess.hint) { openFound(guess.list[guess.i], guess.phrase); return true; }
    if (no && !guess.hint) { var rj = guess.list[guess.i]; if (rj) guess.rejected[rj.type + rj.id] = 1; guess.i++; if (guess.asks >= 3) { askHint(); return true; } askGuess(); return true; }
    var y = text.match(/\b(19[2-9]\d|20[0-4]\d)\b/);
    // «del 2020 para adelante», «después del 2015», «antes del 2000», «de los 90»
    var dec = tn0.match(/ (?:los |las )?(?:anos )?(?:19)?([2-9]0) ?s? /), range = null;
    if (y && / (para adelante|en adelante|para aca|despues|desde|o mas nueva|mas reciente|reciente|nueva|o despues) /.test(tn0)) range = { from: +y[1], to: 2100 };
    else if (y && / (antes|para atras|o antes|o mas vieja|vieja|antigua) /.test(tn0)) range = { from: 1900, to: +y[1] };
    else if (!y && dec && / (los|de los|anos) /.test(tn0)) { range = { from: 1900 + +dec[1], to: 1909 + +dec[1] }; }
    if (range) y = [String(range.from), String(range.from)];
    var tn = " " + norm(text).trim() + " ";
    var hintish = /^ (la|el|una|uno|es la|es el|era la|era el) (de|que|con|donde|del) | (sale|salia|actua|actuaba|protagoniza\w*|dirig\w*) /.test(tn) ||
      (!!r.q && !r.title && !r.mood && !r.topic && !r.kind && !r.saga);       // solo un nombre («Timothée Chalamet»)
    if (guess.hint || y || hintish) {                                             // pista: año o persona («la de 2010», «la de Robert Downey»)
      var hintTxt = (" " + norm(text) + " ").replace(/ (la|el|de|del|que|sale|salia|actua|actuaba|protagoniza|esta|con|es|era|una|un|pelicula|serie|donde|por|favor|porfa|creo|pues|ahi|en) (?=)/g, " ").replace(/ (la|el|de|del|que|sale|salia|actua|actuaba|esta|con|es|era|una|un|pelicula|serie|donde|por|favor|porfa|creo|pues|ahi|en) /g, " ").replace(/ +/g, " ").trim();
      busy = true; botSay(["search"]);
      hintSearch(guess.phrase, y ? y[1] : "", y ? "" : hintTxt, range).then(function (list) {
        busy = false;
        list = list.filter(function (m) { return !guess.rejected[m.type + m.id]; });
        if (list.length === 1) { openFound(list[0], guess.phrase); return; }
        if (list.length > 1) { guess.list = list; guess.i = 0; guess.hint = false; askGuess(); return; }
        giveUpGuess();
      });
      return true;
    }
    guess = null; if (step === "done") { step = "kind"; renderChips(); } return false;   // dijo otra cosa: se atiende como pedido nuevo (no «no le entendí»)
  }
  /** Con la pista: por año o por persona (sus créditos en TMDB). */
  function hintSearch(phrase, year, person, range) {
    var base = aliasOf((partOf(sagaKey(phrase)) || { base: phrase }).base);
    base = charOf(base) || base;
    var words = sagaKey(base).split(" ").filter(function (w) { return w.length > 1 && QSTOP.indexOf(w) < 0 && !NUMW_RE.test(w); });
    var match = function (it) { var tl = " " + sagaKey(it.title || it.name) + " " + sagaKey(it.original_title || it.original_name) + " "; return words.some(function (w) { return w.length > 2 && tl.indexOf(w) >= 0; }); };
    var job;
    if (year) job = tmdbBoth(base).then(function (l) { return l.filter(function (it) { var yy = Number(yearOf(it)); return (range ? yy >= range.from && yy <= range.to : Math.abs(yy - Number(year)) <= 1) && match(it); }); });
    else if (person && person.length > 2) job = fetchTMDB("/search/person", "&query=" + encodeURIComponent(person)).then(function (d) {
      var pr = ((d && d.results) || [])[0]; if (!pr) return [];
      return fetchTMDB("/person/" + Number(pr.id) + "/combined_credits", "").then(function (c) {
        return ((c && c.cast) || []).concat((c && c.crew) || []).filter(function (it) { return (it.media_type === "movie" || it.media_type === "tv") && match(it); }).map(function (it) { it._t = it.media_type; return it; });
      });
    });
    else job = Promise.resolve([]);
    return job.then(function (l) {
      var seen = {}, out = [];
      l.sort(function (a, b) { return (b.popularity || 0) - (a.popularity || 0); }).forEach(function (it) { var k = (it._t || "movie") + it.id; if (!seen[k] && (it.backdrop_path || it.poster_path)) { seen[k] = 1; out.push(toItem(it)); } });
      return out.slice(0, 3);
    }).catch(function () { return []; });
  }
  function search() {
    if (wizardState.title && wizardState.q && !wizardState.kids) {
      var phrase = wizardState.q;
      var lm = learned()[sagaKey(phrase)];
      if (lm) { openFound(lm, ""); return; }                           // ya se lo confirmó antes
      busy = true;
      var yr = wizardState.year && wizardState.year.from ? wizardState.year.from : (typeof wizardState.year === "number" ? wizardState.year : null);
      var job = wizardState.part ? partTitle(wizardState.partBase, wizardState.part).then(function (m) { return m ? { list: [m], sure: true, part: true } : directTitle(phrase, yr); }) : directTitle(phrase, yr);
      job.then(function (res) {
        busy = false;
        var list = (res.list || []).map(function (x) { return x.type && !x._t ? x : toItem(x); });
        if (list.length && res.sure) { openFound(list[0], ""); return; }
        if (list.length) { guess = { phrase: phrase, list: list, i: 0, asks: 0, hint: false, rejected: {} }; askGuess(); return; }
        searchWizard();
      });
      return;
    }
    searchWizard();
  }
  function searchWizard() {
    busy = true;
    var hold = document.getElementById("tc-wizard-body");
    var tmp = document.createElement("div"); tmp.id = "tc-wizard-body"; tmp.style.display = "none";
    hold.id = "tc-wizard-body-ia"; hold.appendChild(tmp);
    window.tcIaKids = !!wizardState.kids;                              // «algo de niños»: mismas reglas que la pestaña Niños, solo durante esta búsqueda
    runWizard();                                                       // misma búsqueda de «¿Qué ver?» (con relajación de filtros)
    var tries = 0;
    (function wait() {
      var done = tmp.querySelector(".wiz-results .wiz-title, .wiz-empty");
      if (done || tries++ > 400) {
        tmp.id = ""; hold.id = "tc-wizard-body"; busy = false; window.tcIaKids = false;
        var picks = tmp.__picks || [], note = tmp.querySelector(".wiz-note");
        tmp.remove();
        // Pidió un título por su nombre y lo encontramos: se abre directo («no me la puedes poner ahí»)
        var best = wizardState.title && picks.length ? picks.slice().sort(function (x, y) { return (y._match || 0) - (x._match || 0); })[0] : null;
        if (best && (best._match || 0) >= 0.6) {
          botSay(["found"]);
          afterSpeech(function () { closeWizard(); if (typeof openDetails === "function") openDetails(best.id, best.type); });
          return;
        }
        // Título que no salió tal cual («straider tings» = Stranger Things): se compara por cómo suena con lo más visto y mejor valorado
        if (wizardState.title && wizardState.q && !(best && (best._match || 0) >= 0.6)) {
          var qq = wizardState.q; busy = true;
          soundMatch(qq).then(function (hit) {
            busy = false;
            if (hit) { botSay(["found"]); afterSpeech(function () { closeWizard(); if (typeof openDetails === "function") openDetails(hit.id, hit.type); }); return; }
            // Título pedido que no aparece: antes salían 6 «Coincide con…» sin sentido. Ahora pide una pista (año o quién actúa).
            if (wizardState.title) { guess = { phrase: qq, list: [], i: 0, asks: 0, hint: false, rejected: {} }; askHint(); return; }
            if (picks.length) { afterSpeech(function () { swapping = true; openRecs(picks, ""); }); return; }
            if (typeof performSearch === "function") { closeWizard(); try { $searchInput.value = qq; window.scrollTo(0, 0); } catch (e) { } performSearch(qq); }   // el buscador muestra «No se encontró…»
          });
          return;
        }
        if (!picks.length) { bubble("bot", escapeHTML(q("empty"))); play(["nada2"]); step = "done"; renderChips(); return; }
        // Se cierra la conversación y se abre «Recomendaciones de TatoCine IA»
        afterSpeech(function () { swapping = true; openRecs(picks, note ? note.textContent : ""); });
        return;
      }
      setTimeout(wait, 150);
    })();
  }

  var pendingAmb = null, pendingSaga = false;
  function jarvisDo(j) {
    if (j.act === "nodelete") { botSay(["noborro"]); return; }
    if (j.act === "resume") {
      var list = visibleContinue();
      if (list.length > 1 && !j.one) { appDo({ a: "resume" }); return; }   // varias a medias: pregunta cuál (8 dic 2026)
      var last = list[0];
      if (!last) { botSay(["nadamedias"]); return; }
      bubble("bot", escapeHTML(last.title + (last.season ? " · T" + last.season + " E" + last.episode : "")));
      botSay(["seguimos"]);
      afterSpeech(function () {
        stopHandsFree(); stopAudio(); closeWizard();
        var card = document.querySelector(".continue-card");                       // la tarjeta ya sabe abrir el siguiente episodio
        if (card && String(card.dataset.id || "") === String(last.id)) { card.click(); return; }
        if (typeof openPlayer === "function") openPlayer(last.id, last.type, last.title, last.season, last.episode, last.bg);
      });
      return;
    }
    if (j.act === "cmd") {
      if (j.id === "cinefilo") { cinefilo(typeof isKidProfile === "function" && isKidProfile()); return; }
      if (j.id === "couple") { botSay(["abro"]); afterSpeech(function () { stopHandsFree(); stopAudio(); closeWizard(); try { openCouplePicker(); } catch (e) { var b = document.querySelector('[data-act="wizard-couple"]'); if (b) b.click(); } }); return; }
      var c = (typeof cmdList !== "undefined" ? cmdList : []).filter(function (x) { return x.id === j.id; })[0];
      if (!c || (c.adult && typeof isKidProfile === "function" && isKidProfile())) { botSay(["kidsno"]); return; }
      var stays = /^(bigger|smaller|hc|rm)$/.test(j.id);                          // cambios de vista: se ve el efecto sin cerrar
      botSay([stays || j.id === "fullscreen" ? "listo" : "abro"]);
      (stays ? function (f) { setTimeout(f, 300); } : afterSpeech)(function () { if (!stays) { stopHandsFree(); stopAudio(); closeWizard(); } try { c.run(); } catch (e) { } });
    }
  }
  function navTo(v) {
    botSay(["abro"]);
    setTimeout(function () {
      stopHandsFree(); stopAudio(); closeWizard();
      var b = [].slice.call(document.querySelectorAll('.nav-item[data-view="' + v + '"]')).filter(function (e) { return e.offsetParent; })[0];
      if (b) b.click(); else if (typeof switchView === "function") switchView(v);
    }, 900);
  }
  /** Saga o serie completa: universo (Marvel, DC), colección de TMDB (directa o la de la película que se nombró) o la serie entera.
   *  Si no es nada de eso, sigue como búsqueda normal por título. */
  function sagaKey(x) { return norm(String(x || "").replace(/\s*[-:–]\s*(colecci[oó]n|collection|saga|trilog[ií]a)\s*$/i, "").replace(/^(colecci[oó]n|saga|trilog[ií]a)\s+(de\s+)?/i, "")).trim().replace(/^(el|la|los|las|the) /, ""); }
  function sagaSim(a, b) {
    a = sagaKey(a); b = sagaKey(b);
    if (!a || !b) return 0;
    if (a === b) return 1;
    if ((" " + b + " ").indexOf(" " + a + " ") >= 0 || (" " + a + " ").indexOf(" " + b + " ") >= 0) return 0.9;
    return typeof SMART_SEARCH !== "undefined" && SMART_SEARCH.similar ? SMART_SEARCH.similar(SMART_SEARCH.soundKey(a), SMART_SEARCH.soundKey(b)) : 0;
  }
  /* 7 dic 2026 · Sagas y sub-sagas como las dice la gente (colecciones de TMDB revisadas a mano). Lo más específico va primero. */
  var SAGA_ALIAS = [
    [/(saga del? (las )?gemas|saga del? infinito|infinity saga|infinito|thanos)/, { mcu: "infinity", name: "Marvel: Saga del Infinito" }],
    // «la saga de Doomsday» = TODO Marvel desde Iron Man (para entender Doomsday hay que verlo todo); solo «multiverso» pide la sub-saga
    [/(do+ms ?d[ae]y|dums ?d[ae]y|dun ?d[ae]y|doom|secret wars|guerras secretas)/, { mcu: "all", name: "Universo Marvel" }],
    [/(multiverso|multiverse|kang)/, { mcu: "multiverse", name: "Marvel: Saga del Multiverso" }],
    [/(sam raimi|raimi|tobey|toby|maguire)/, { cols: [556], name: "Spider-Man de Sam Raimi" }],
    [/(andrew garfield|garfield|sorprendente hombre arana|amazing)/, { cols: [125574], name: "El sorprendente Hombre Araña" }],
    [/(miles morales|miles|spider ?verse|aranaverso|un nuevo universo|spider ?man animad[oa])/, { cols: [573436], name: "Spider-Man: Un nuevo universo" }],
    [/(tom holland|holland|spider ?man del? (mcu|marvel|los vengadores|avengers))/, { cols: [531241], name: "Spider-Man de Tom Holland" }],
    [/^(el |la )?(saga |coleccion )?(de )?(spider ?man|spiderman|espaider ?man|el hombre arana|hombre arana|spider man todas|todos los spider ?man)$/, { cols: [556, 125574, 531241, 573436], name: "Spider-Man (todas)" }],
    [/^(los )?(avengers|vengadores)$/, { cols: [86311], name: "Avengers" }],
    [/^(el |la )?(universo |saga )?(de )?(marvel|marbel|marvels|marvel studios|mcu)( completo| completa)?$/, { mcu: "all", name: "Universo Marvel" }],
    [/(mundo magico|wizarding|harry potter y animales|animales fantasticos y harry)/, { order: [259316, 338952, 338953, 671, 672, 673, 674, 675, 767, 12444, 12445], name: "El mundo mágico de Harry Potter" }],
    [/^(de )?(el |la )?(saga |coleccion )?(de )?(harry|hari|harri|jarry|jari|jarri|jerry|herry|ari|harry s|hurry)? ?(p[ao]t+e?r+|p[ao]ter|p[ao]tt?ers?|pota|poder|porter|potte|bother)$/, { cols: [1241], name: "Harry Potter" }],
    // Star Wars en el orden recomendado para verla (cronológico de la historia), no por estreno (pedido 7 dic 2026)
    [/(star ?wars|guerra de las galaxias|starwars|estar guars|star guars)/, { order: [1893, 1894, 1895, 348350, 330459, 11, 1891, 1892, 140607, 181808, 181812], name: "Star Wars" }],
    [/(tierra media|anillos y (el )?hobbit|hobbit y (el )?senor)/, { cols: [119, 121938], name: "La Tierra Media" }],
    [/(rocky y creed|creed y rocky)/, { cols: [1575, 553717], name: "Rocky y Creed" }],
    [/(planeta de los simios|simios)/, { cols: [1709, 173710], name: "El planeta de los simios" }],
    [/(nolan|caballero de la noche|caballero oscuro)/, { cols: [263], name: "Batman de Christopher Nolan" }],
    [/(universo del conjuro|el conjuro y annabelle|warren)/, { cols: [313086, 402074], name: "El universo de El Conjuro" }]
  ];
  /** Películas del universo Marvel (MCU) sin cortos, documentales ni «making of»; las próximas con fecha van al final. */
  function mcuParts(mode) {
    var q = "&with_keywords=180547&sort_by=primary_release_date.asc&include_adult=false", today = new Date().toISOString().slice(0, 10);
    return Promise.all([1, 2, 3, 4, 5].map(function (pg) { return fetchTMDB("/discover/movie", q + "&page=" + pg).catch(function () { return null; }); })).then(function (res) {
      var seen = {}, list = [];
      res.forEach(function (d) { ((d && d.results) || []).forEach(function (p) { if (!seen[p.id]) { seen[p.id] = 1; list.push(p); } }); });
      return list.filter(function (p) {
        var d = p.release_date || "", soon = d > today;
        if (!d || (p.genre_ids || []).indexOf(99) >= 0 || /one.?shot|assembled|unidos|creando|podcast|gu[ií]a|to.?do|untitled|making of/i.test(p.title + " " + (p.original_title || ""))) return false;
        if (soon) return mode !== "infinity" && d <= String(+today.slice(0, 4) + 1) + "-12-31";
        if ((p.vote_count || 0) < 1000) return false;
        return mode === "infinity" ? d <= "2019-07-31" : mode === "multiverse" ? d >= "2021-01-01" : true;
      }).sort(function (a, b) { return a.release_date < b.release_date ? -1 : 1; }).map(function (p) {
        return { id: p.id, type: "movie", title: p.title, bg: p.backdrop_path || p.poster_path, poster: p.poster_path, year: (p.release_date || "").slice(0, 4), rating: p.vote_count ? p.vote_average : 0, desc: p.overview, soon: p.release_date > today ? p.release_date : "" };
      });
    });
  }
  /** Películas en un orden fijo (el recomendado para verlas). */
  function orderParts(ids) {
    var today = new Date().toISOString().slice(0, 10);
    return Promise.all(ids.map(function (id) { return fetchTMDB("/movie/" + id).catch(function () { return null; }); })).then(function (all) {
      return all.filter(function (d) { return d && d.id && !d.adult; }).map(function (d) {
        return { id: d.id, type: "movie", title: d.title, bg: d.backdrop_path || d.poster_path, poster: d.poster_path, year: (d.release_date || "").slice(0, 4), rating: d.vote_average, desc: d.overview, soon: d.release_date > today ? d.release_date : "" };
      });
    });
  }
  function colsParts(ids) {
    return Promise.all(ids.map(function (id) { return sagaParts({ key: "c" + id, id: id, name: "" }).catch(function () { return null; }); })).then(function (all) {
      var seen = {}, out = [];
      all.forEach(function (s) { ((s && s.parts) || []).forEach(function (p) { if (!seen[p.id]) { seen[p.id] = 1; out.push(p); } }); });
      return out.sort(function (a, b) { return a.release_date < b.release_date ? -1 : 1; }).map(function (p) { return { id: p.id, type: "movie", title: p.title, bg: p.bg, poster: p.poster, year: p.year, rating: p.rating, desc: p.desc }; });
    });
  }
  function resolveSaga(name, wantsTv) {
    var n = norm(name).trim();
    var uni = typeof SAGA_UNIVERSES !== "undefined" ? SAGA_UNIVERSES : [];
    for (var ai = 0; ai < SAGA_ALIAS.length; ai++) if (SAGA_ALIAS[ai][0].test(n)) return Promise.resolve({ kind: "alias", a: SAGA_ALIAS[ai][1] });
    if (/^((el )?(universo )?(de )?(dc|d c|dc comics|de ce))$/.test(n) && uni[1]) return Promise.resolve({ kind: "uni", entry: uni[1] });
    if (/^(monsterverse|monster verse|godzilla y kong|godzilla vs kong|king kong y godzilla)$/.test(n) && uni[2]) return Promise.resolve({ kind: "uni", entry: uni[2] });
    var qs = "&query=" + encodeURIComponent(name) + "&include_adult=false";
    var safe = function (p) { return p.catch(function () { return null; }); };
    return Promise.all([safe(fetchTMDB("/search/collection", qs)), safe(fetchTMDB("/search/tv", qs)), safe(fetchTMDB("/search/movie", qs))]).then(function (res) {
      var cols = ((res[0] && res[0].results) || []).map(function (c) { return { c: c, s: sagaSim(name, c.name) }; }).sort(function (a, b) { return b.s - a.s; });
      var tvs = ((res[1] && res[1].results) || []).filter(function (x) { return !x.adult; }).map(function (x) { return { x: x, s: Math.max(sagaSim(name, x.name), sagaSim(name, x.original_name)) }; }).sort(function (a, b) { return b.s - a.s || (b.x.popularity || 0) - (a.x.popularity || 0); });
      var mvs = ((res[2] && res[2].results) || []).filter(function (x) { return !x.adult; }).slice(0, 5);
      var col = cols[0] && cols[0].s >= 0.6 ? cols[0].c : null, tv = tvs[0] && tvs[0].s >= 0.75 ? tvs[0].x : null;
      // Primero la saga de películas (El Señor de los Anillos gana a «Los Anillos de Poder»); la serie si se pidió serie/capítulos
      // o si no hay saga («todo Stranger Things», «todo Friends» → la serie con todas sus temporadas)
      if (tv && (wantsTv || (!col && tvs[0].s >= 1 && !mvs.some(function (x) { return sagaSim(name, x.title) >= 1; })))) return { kind: "tv", id: tv.id };
      if (col) return { kind: "col", entry: { key: "c" + col.id, id: col.id, name: sagaKey(col.name) ? col.name.replace(/\s*[-:–]\s*(Colecci[oó]n|Collection)\s*$/i, "") : col.name } };
      // La colección de la película más parecida («rápidos y furiosos», «crepusculo»)
      var looks = mvs.filter(function (x) { return sagaSim(name, x.title) >= 0.6 || sagaSim(name, x.original_title) >= 0.6; });
      var tryCol = function (list, i) {
        if (i >= Math.min(3, list.length)) return null;
        return fetchTMDB("/movie/" + list[i].id).then(function (d) {
          var bc = d && d.belongs_to_collection;
          return bc ? { kind: "col", entry: { key: "c" + bc.id, id: bc.id, name: String(bc.name || "").replace(/\s*[-:–]\s*(Colecci[oó]n|Collection)\s*$/i, "") } } : tryCol(list, i + 1);
        }).catch(function () { return tryCol(list, i + 1); });
      };
      return Promise.resolve(tryCol(looks, 0)).then(function (hit) {
        if (hit) return hit;
        if (tv) return { kind: "tv", id: tv.id };
        // Mal pronunciado («stranger thigns», «jari poter»): por cómo suena entre lo más visto
        return soundMatch(name).then(function (sm) {
          if (!sm) return null;
          if (sm.type === "tv") return { kind: "tv", id: sm.id };
          return fetchTMDB("/movie/" + sm.id).then(function (d) {
            var bc = d && d.belongs_to_collection;
            return bc ? { kind: "col", entry: { key: "c" + bc.id, id: bc.id, name: String(bc.name || "").replace(/\s*[-:–]\s*(Colecci[oó]n|Collection)\s*$/i, "") } } : { kind: "movie", id: sm.id };
          });
        });
      });
    }).catch(function () { return null; });
  }
  /** «las películas de Tom Cruise»: si es una persona conocida, sus películas más vistas (no un documental sobre ella). */
  function personMovies(name) {
    return fetchTMDB("/search/person", "&query=" + encodeURIComponent(name)).then(function (d) {
      var pr = ((d && d.results) || [])[0];
      if (!pr || (pr.popularity || 0) < 3 || sagaSim(pr.name, name) < 0.8) return null;
      return fetchTMDB("/person/" + Number(pr.id) + "/movie_credits", "").then(function (c) {
        var dir = pr.known_for_department === "Directing";
        var seen = {}, list = ((c && (dir ? c.crew : c.cast)) || []).filter(function (m) {
          if (seen[m.id] || (dir && m.job !== "Director")) return false; seen[m.id] = 1;
          return (m.vote_count || 0) >= 150 && (m.poster_path || m.backdrop_path) && (m.genre_ids || []).indexOf(99) < 0;
        }).sort(function (a, b) { return (b.vote_count || 0) - (a.vote_count || 0); }).slice(0, 12).map(function (m) { m._t = "movie"; return toItem(m); });
        return list.length >= 2 ? { name: pr.name, list: list } : null;
      });
    }).catch(function () { return null; });
  }
  /* 8 dic 2026 (prueba real: «quiero ver It», «la más reciente de It» no encontraban nada: «it» es muy corta y en inglés es un pronombre;
   * además la colección de TMDB solo trae las 2 películas). UNIVERSOS: franquicias con películas Y series, en orden de estreno. */
  var UNIVERSES = {
    it: { name: "It", items: [["tv", 19614], ["movie", 346364], ["movie", 474350], ["tv", 200875]] }
  };
  function universeOf(name) { var k = sagaKey(name || ""); return UNIVERSES[k] ? k : null; }
  function universeItems(k) {
    return Promise.all(UNIVERSES[k].items.map(function (x) {
      return fetchTMDB("/" + x[0] + "/" + x[1], "").then(function (d) {
        if (!d || !d.id) return null;
        return { id: d.id, type: x[0], title: d.title || d.name, bg: d.backdrop_path || d.poster_path, poster: d.poster_path, year: String(d.release_date || d.first_air_date || "").slice(0, 4), rating: d.vote_average, desc: d.overview, genre_ids: (d.genres || []).map(function (g) { return g.id; }), soon: (d.release_date || d.first_air_date || "") > new Date().toISOString().slice(0, 10) ? (d.release_date || d.first_air_date) : null };
      }).catch(function () { return null; });
    })).then(function (l) { return l.filter(Boolean); });
  }
  function universeFlow(k, which) {
    busy = true; botSay(["search"]);
    universeItems(k).then(function (parts) {
      busy = false;
      if (!parts.length) { botSay(["nolaencontre"]); return; }
      if (which) {                                                       // «la más reciente / la primera de It»
        var out = parts.filter(function (m) { return !m.soon; });
        var m = which === "first" ? out[0] : out[out.length - 1];
        if (m) { openFound(m, ""); return; }
      }
      botSay(["saga"]);
      afterSpeech(function () { stopHandsFree(); swapping = true; openSaga(UNIVERSES[k].name, parts, false, L("Películas y series en orden de estreno", "Movies and series in release order")); });
    });
  }
  function sagaFlow(r) {
    var uk = universeOf(r.saga); if (uk) { universeFlow(uk); return; }
    busy = true;
    botSay(["search"]);
    // «las películas de Christopher Nolan / Tom Cruise»: primero, ¿es una persona? (si no, «Batman» por sonido)
    (r.sagaGeneric && !r.personTried ? personMovies(r.saga) : Promise.resolve(null)).then(function (pm) {
      if (!pm) return sagaFlowCol(r);
      busy = false;
      var picks = pm.list.map(function (m) { return { id: m.id, type: "movie", title: m.title, bg: m.bg, poster: m.poster, year: m.year, rating: m.rating, desc: m.desc }; });
      stopHandsFree(); swapping = true; openRecs(picks.slice(0, 6), L("Películas de ", "Movies with ") + pm.name + ".", true);
    });
  }
  function sagaFlowCol(r) {
    resolveSaga(r.saga, r.sagaTv).then(function (hit) {
      if (!hit) return null;
      if (r.sagaGeneric && (hit.kind === "tv" || hit.kind === "movie")) return null;   // sin colección real: no se abre un título suelto
      if (r.sagaGeneric && hit.entry && hit.entry.name && sagaSim(hit.entry.name, r.saga) < 0.6) return null;   // la colección debe llamarse como lo pedido
      if (hit.kind === "tv" || hit.kind === "movie") return hit;
      if (hit.kind === "alias") hit = { kind: "uni", entry: { name: hit.a.name }, job: hit.a.mcu ? mcuParts(hit.a.mcu) : hit.a.order ? orderParts(hit.a.order) : colsParts(hit.a.cols), ordered: !!hit.a.order };
      var ordered = !!hit.ordered;
      return (hit.job ? hit.job.then(function (parts) { return { name: hit.entry.name, parts: parts }; }) : sagaParts(hit.entry)).then(function (s) {
        var parts = ((s && s.parts) || []).map(function (p) { return { id: p.id, type: "movie", title: p.title, bg: p.bg, poster: p.poster, year: p.year, rating: p.rating, desc: p.desc, soon: p.soon || "" }; });
        if (!parts.length) return null;
        if (!kidsContext()) return { kind: "list", name: s.name || hit.entry.name, parts: parts, ordered: ordered };
        return kidsFilterSearch(parts, parts.length).then(function (ok) { return ok && ok.length ? { kind: "list", name: s.name || hit.entry.name, parts: ok, ordered: ordered } : { kind: "kids" }; });
      });
    }).catch(function () { return null; }).then(function (hit) {
      busy = false;
      if (hit && hit.kind === "kids") { botSay(["kidsno"]); focusFirst(); return; }
      if (hit && hit.kind === "list") {
        botSay([r.sagaSave ? "sagaguardada" : "saga"]);
        afterSpeech(function () {
          swapping = true; openSaga(hit.name, hit.parts, hit.ordered);
          if (r.sagaSave) { var sb = document.querySelector('#tc-iarec-overlay [data-iarec="save"]'); if (sb && sb.style.display !== "none") saveSaga(sb); }   // «guárdame la saga de Marvel»
        });
        return;
      }
      if (hit && (hit.kind === "tv" || hit.kind === "movie")) { botSay([hit.kind === "tv" ? "serie" : "found"]); afterSpeech(function () { closeWizard(); if (typeof openDetails === "function") openDetails(hit.id, hit.kind); }); return; }
      sagaFlowFallback(r);
    });
  }
  function sagaFlowFallback(r) {
    {
      // No es una saga: se busca como título normal
      var r2 = {}; Object.keys(r).forEach(function (k) { if (k !== "saga") r2[k] = r[k]; });
      apply(r2); fails = 0; step = nextStep(); renderChips();
      if (step === "done") search(); else { botSay([step]); focusFirst(); }
    }
  }
  function soonDate(d) { try { return new Date(d + "T12:00:00").toLocaleDateString(tcLocaleTag(), { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return d; } }
  function tmdbBoth(q, tvOnly) {
    var qs = "&query=" + encodeURIComponent(q) + "&include_adult=false", safe = function (p) { return p.catch(function () { return null; }); };
    return Promise.all([tvOnly ? Promise.resolve(null) : safe(fetchTMDB("/search/movie", qs)), safe(fetchTMDB("/search/tv", qs)), tvOnly ? Promise.resolve(null) : safe(fetchTMDB("/search/movie", qs + "&page=2"))]).then(function (r) {
      var out = [];
      [[r[0], "movie"], [r[2], "movie"], [r[1], "tv"]].forEach(function (x) { ((x[0] && x[0].results) || []).forEach(function (it) { if (!it.adult) { it._t = x[1]; out.push(it); } }); });
      return out;
    });
  }
  function nameHit(q, it) {
    var key = sagaKey(q), words = key.split(" ").filter(function (w) { return w.length > 2 && QSTOP.indexOf(w) < 0; });
    var tl = " " + sagaKey(it.title || it.name) + " " + sagaKey(it.original_title || it.original_name) + " ";
    var all = words.length && words.every(function (w) { return tl.indexOf(w) >= 0 || tl.replace(/ /g, "").indexOf(w) >= 0; });
    return all || Math.max(sagaSim(q, it.title || it.name), sagaSim(q, it.original_title || it.original_name)) >= 0.75;
  }
  function kidsOk(list) { return kidsContext() ? kidsFilterSearch(list.map(function (x) { return x._t === "tv" ? mapTvResult(x) : mapMovieResult(x); }), list.length) : Promise.resolve(null); }
  /* ── Memoria de la conversación (solo en esta sesión; caduca a los 20 min) y ejecutor con LISTA BLANCA de acciones:
   * play (openPlayer / openDetails en series) · open (openDetails) · save (solo agrega a Mi cine, nunca quita) · ask (datos de TMDB) ·
   * more · recent · short · old (afinan la misma búsqueda) · similar (recomendaciones de TMDB de esa misma). Nada se ejecuta desde el texto. */
  var CTX = { items: [], sel: null, at: 0, src: "" };
  var CTX_TTL = 20 * 60 * 1000;
  function remember(items, src, sel) {
    CTX.items = (items || []).filter(function (m) { return m && m.id && !m.soon; }).slice(0, 50).map(function (m) { return { id: m.id, type: m.type || m._t || "movie", title: m.title || m.name || "", bg: m.bg || m.backdrop_path || m.poster_path || "", rating: m.rating || m.vote_average || 0, year: m.year || String(m.release_date || m.first_air_date || "").slice(0, 4) }; });
    CTX.sel = sel ? CTX.items.filter(function (m) { return m.id === sel.id; })[0] || null : (CTX.items.length === 1 ? CTX.items[0] : null);
    CTX.src = src || ""; CTX.at = Date.now();
  }
  function ctxAlive() { return CTX.items.length > 0 && Date.now() - CTX.at < CTX_TTL; }
  function ctxPick(idx) {
    if (idx === "sel" || idx == null) return CTX.sel || (CTX.items.length === 1 || idx == null ? CTX.items[0] : null);
    if (idx === -1) return CTX.items[CTX.items.length - 1];
    return CTX.items[idx] || null;
  }
  function fmtRuntime(min) { if (!min) return ""; var h = Math.floor(min / 60), m = min % 60; return (h ? h + " h " : "") + (m ? m + " min" : ""); }
  function askInfo(m, ask) {
    busy = true;
    var base = "/" + (m.type === "tv" ? "tv" : "movie") + "/" + Number(m.id);
    Promise.all([fetchTMDB(base, ""), fetchTMDB(base + "/credits", "").catch(function () { return null; })]).then(function (r) {
      busy = false;
      var d = r[0] || {}, c = r[1] || {}, lines = [], title = d.title || d.name || m.title;
      var year = String(d.release_date || d.first_air_date || m.year || "").slice(0, 4);
      var cast = (c.cast || []).slice(0, 5).map(function (x) { return x.name; }).join(", ");
      var dirs = (c.crew || []).filter(function (x) { return x.job === "Director"; }).map(function (x) { return x.name; });
      if (!dirs.length && d.created_by) dirs = d.created_by.map(function (x) { return x.name; });
      var rt = d.runtime || (d.episode_run_time && d.episode_run_time[0]) || 0;
      var genres = (d.genres || []).map(function (g) { return g.name; }).join(", ");
      var head = "<strong>" + escapeHTML(title) + "</strong>" + (year ? " · " + year : "");
      if (ask === "cast") lines.push(cast ? L("Actúan: ", "Starring: ") + cast + "." : L("No tengo el reparto de esta.", "I don't have the cast for this one."));
      else if (ask === "year") lines.push(year ? L("Se estrenó en ", "It came out in ") + year + "." : L("No tengo la fecha de estreno.", "I don't have the release date."));
      else if (ask === "runtime") lines.push(rt ? L("Dura ", "It runs ") + fmtRuntime(rt) + (m.type === "tv" ? L(" por capítulo", " per episode") : "") + "." : L("No tengo la duración.", "I don't have the runtime."));
      else if (ask === "seasons") lines.push(d.number_of_seasons ? d.number_of_seasons + (d.number_of_seasons === 1 ? L(" temporada · ", " season · ") : L(" temporadas · ", " seasons · ")) + (d.number_of_episodes || "?") + L(" capítulos.", " episodes.") : L("Es una película, no tiene temporadas.", "It's a movie, it has no seasons."));
      else if (ask === "director") lines.push(dirs.length ? (m.type === "tv" ? L("Creada por ", "Created by ") : L("Dirigida por ", "Directed by ")) + dirs.slice(0, 2).join(", ") + "." : L("No tengo ese dato.", "I don't have that info."));
      else if (ask === "rating") lines.push(d.vote_average ? L("Tiene ", "It has ") + Number(d.vote_average).toFixed(1) + L(" de 10 con ", "/10 from ") + (d.vote_count || 0) + L(" votos.", " votes.") : L("Todavía no tiene calificación.", "It has no rating yet."));
      else if (ask === "genre") lines.push(genres ? L("Género: ", "Genre: ") + genres + "." : L("No tengo el género.", "I don't have the genre."));
      else {
        lines.push(d.overview ? String(d.overview).slice(0, 420) + (String(d.overview).length > 420 ? "…" : "") : L("No tengo la sinopsis de esta.", "I don't have a synopsis for this one."));
        if (cast) lines.push(L("Actúan: ", "Starring: ") + cast + ".");
        if (rt) lines.push(L("Duración: ", "Runtime: ") + fmtRuntime(rt) + ".");
      }
      bubble("bot", head + "<br>" + lines.map(escapeHTML).join("<br>"));
      CTX.sel = m; CTX.at = Date.now();
      play([SAY.info.clip]);
      renderCtxChips(m);
    }).catch(function () { busy = false; botSay(["focus"]); });
  }
  /** Botones rápidos con la que se está hablando: «Ponla», «Más info», «Parecidas». */
  function renderCtxChips(m) {
    var box = document.getElementById("ia-chips"); if (!box || !m) return;
    box.innerHTML = chip(L("Ponla", "Play it"), "ctx:play") + chip(L("Ver ficha", "Open details"), "ctx:open") + chip(L("Parecidas", "Similar"), "ctx:similar") + chip(L("Guardar", "Save"), "ctx:save") +
      '<span class="ia-quick-break"></span>' + chip(L("Empezar de nuevo", "Start over"), "cmd:restart");
  }
  function similarFlow(m) {
    busy = true; botSay(["search"]);
    var base = "/" + (m.type === "tv" ? "tv" : "movie") + "/" + Number(m.id);
    fetchTMDB(base + "/recommendations", "&page=1").then(function (d) {
      var raw = ((d && d.results) || []).filter(function (x) { return !x.adult && x.id !== Number(m.id) && (x.backdrop_path || x.poster_path) && (x.vote_count || 0) >= 20; });
      raw.forEach(function (x) { x._t = x.media_type === "tv" || (m.type === "tv" && !x.title) ? "tv" : "movie"; });
      var list = raw.map(function (x) { return { id: x.id, type: x._t, title: x.title || x.name, bg: x.backdrop_path || x.poster_path, rating: x.vote_average, year: String(x.release_date || x.first_air_date || "").slice(0, 4), genre_ids: x.genre_ids || [] }; });
      return kidsOk(raw).then(function (ok) {
        busy = false;
        if (ok) { var keep = {}; ok.forEach(function (x) { keep[x.id] = 1; }); list = list.filter(function (x) { return keep[x.id]; }); }
        if (!list.length) { botSay(["empty"]); return; }
        wizardPool = list; wizardShown = {};
        var picks = wizardPickThree();
        botSay(["parecidas"]);
        afterSpeech(function () { stopHandsFree(); swapping = true; openRecs(picks, L("Parecidas a «", "Similar to “") + m.title + L("».", "”."), true); });
      });
    }).catch(function () { busy = false; botSay(["focus"]); });
  }
  function ctxDo(cx) {
    var m = ctxPick(cx.idx);
    var needItem = cx.act === "play" || cx.act === "open" || cx.act === "save" || cx.act === "ask" || cx.act === "similar";
    if (needItem && !m) { botSay([cx.idx != null && cx.idx !== "sel" && ctxAlive() ? "nohay" : "noctx"]); focusFirst(); return; }
    if (m) { CTX.sel = m; CTX.at = Date.now(); }
    if ((cx.act === "play" || cx.act === "open") && CTX.src === "resume" && CTX.raw) {
      var rr = CTX.raw.filter(function (x) { return String(x.id) === String(m.id) && x.type === m.type; })[0];
      if (rr) { botSay(["seguimos"]); afterSpeech(closeAll(function () { resumeItem(rr); })); return; }
    }
    if (cx.act === "play") {
      botSay([m.type === "tv" ? "abro" : "pongo"]);
      afterSpeech(function () { stopHandsFree(); stopAudio(); closeWizard(); closeRecs(); if (m.type === "tv") openDetails(m.id, "tv"); else openPlayer(m.id, "movie", m.title, null, null, m.bg); });
    } else if (cx.act === "open") {
      botSay(["abro"]);
      afterSpeech(function () { stopHandsFree(); stopAudio(); closeWizard(); closeRecs(); openDetails(m.id, m.type); });
    } else if (cx.act === "save") {
      var saved = typeof isSaved === "function" && isSaved(m);
      if (saved) { botSay(["yaguardada"]); renderCtxChips(m); return; }
      toggleFavoriteMedia({ id: m.id, type: m.type, title: m.title, bg: m.bg, rating: m.rating, year: m.year }, function () { if (document.getElementById("tc-iarec-overlay")) paintRecs(recPicks); });
      botSay(["guardada"]); renderCtxChips(m);
    } else if (cx.act === "ask") { askInfo(m, cx.ask); }
    else if (cx.act === "similar") { similarFlow(m); }
    else if (cx.act === "more") {
      if (CTX.src === "recs" && wizardPool.length) { botSay(["more"]); var pk = wizardPickThree(); afterSpeech(function () { stopHandsFree(); swapping = true; openRecs(pk, ""); }); }
      else if (hasSearch()) { botSay(["search"]); search(); }
      else { botSay(["noctx"]); focusFirst(); }
    } else if (cx.act === "recent" || cx.act === "old" || cx.act === "short") {
      if (!hasSearch() && !CTX.sel) { botSay(["noctx"]); focusFirst(); return; }
      if (!hasSearch() && CTX.sel) { similarFlow(CTX.sel); return; }
      var y = new Date().getFullYear();
      if (cx.act === "recent") { wizardState.year = null; wizardState.since = y - 3; wizardState.until = null; }
      else if (cx.act === "old") { wizardState.year = null; wizardState.since = null; wizardState.until = 2005; }
      else { var tt = typeof wizardState.time === "number" ? wizardState.time : 120; wizardState.time = Math.max(30, tt - 30); }
      botSay([cx.act === "recent" ? "recientes" : cx.act === "old" ? "antiguas" : "cortas"]); step = "done"; search();
    }
  }
  /* ── Ejecutor de órdenes de la app (lista blanca). Cada caso usa una función que ya existe en TatoCine. ── */
  var pendingConfirm = null;
  function closeAll(fn) { return function () { stopHandsFree(); stopAudio(); closeWizard(); closeRecs(); if (fn) try { fn(); } catch (e) { } }; }
  function visibleContinue() {
    var list = []; try { list = (typeof continueWatching !== "undefined" && continueWatching) || []; } catch (e) { }
    return list.filter(function (m) { return m && m.id && !(m.type === "movie" && (m.pct || 0) >= 92); });
  }
  function resumeItem(last) {
    if (!last) return;
    var card = document.querySelector('.continue-card[data-id="' + String(last.id) + '"]');
    if (card) { card.click(); return; }
    if (typeof openPlayer === "function") openPlayer(last.id, last.type, last.title, last.season, last.episode, last.bg);
  }
  function addToMiCine(items) {
    var added = 0;
    items.forEach(function (m) {
      if (!m || !m.id || !(m.type === "movie" || m.type === "tv")) return;
      var it = { id: Number(m.id), type: m.type, title: String(m.title || "").slice(0, 200), bg: m.bg || "", rating: m.rating || 0, year: m.year || "" };
      if (myList.some(function (x) { return Number(x.id) === it.id && x.type === it.type; })) return;
      myList.push(it); added++;
    });
    if (added) { try { saveMyList(); } catch (e) { } if (typeof currentView !== "undefined" && currentView === "list" && typeof switchView === "function") switchView("list", false); }
    return added;
  }
  function aboutText(k) {
    var extra = "";
    if (k === "creator") extra = L(" Más detalles en Ajustes, Legal, Créditos.", " More details in Settings, Legal, Credits.");
    bubble("bot", escapeHTML(q("ab_" + k) + extra));
    sayWords = norm(q("ab_" + k)).trim().split(" ");
    play([SAY["ab_" + k].clip]);
    var box = document.getElementById("ia-chips");
    if (box) box.innerHTML = (k === "data" || k === "creator" ? chip(L("Ver Legal", "See Legal"), "app:legal") : "") + (k !== "ia" ? chip(L("¿Cómo funcionas?", "How do you work?"), "app:about-ia") : "") +
      (k !== "algo" ? chip(L("¿Cómo funciona el algoritmo?", "How does the algorithm work?"), "app:about-algo") : "") + (k !== "data" ? chip(L("¿Qué datos guardan?", "What data is kept?"), "app:about-data") : "") +
      '<span class="ia-quick-break"></span>' + chip(L("Recomiéndeme algo", "Recommend me something"), "cmd:all");
  }
  /* 8 dic 2026 · PERFIL DE CINÉFILO: lo mismo que Estadísticas (Mi cine / Ajustes) contado por la IA, con una «personalidad»
   * según sus géneros favoritos. Todo se calcula en el dispositivo. */
  var GENRE_SOUL = { 28: ["Amante de la acción", "Action lover"], 12: ["Espíritu aventurero", "Adventurous spirit"], 16: ["Fan de la animación", "Animation fan"],
    35: ["Fan de la comedia", "Comedy fan"], 80: ["Fan del crimen", "Crime fan"], 99: ["Mente curiosa", "Curious mind"], 18: ["Corazón de drama", "Drama heart"],
    10751: ["Fan del cine familiar", "Family movie fan"], 14: ["Alma de fantasía", "Fantasy soul"], 36: ["Fan de la historia", "History fan"], 27: ["Fan del terror", "Horror fan"],
    10402: ["Fan de los musicales", "Musical fan"], 9648: ["Mente de detective", "Detective mind"], 10749: ["Alma romántica", "Romantic soul"], 878: ["Mente de ciencia ficción", "Sci-fi mind"],
    53: ["Fan del suspenso", "Thriller fan"], 10752: ["Fan del cine bélico", "War movie fan"], 37: ["Fan del western", "Western fan"], 10759: ["Amante de la acción", "Action lover"],
    10765: ["Alma de fantasía", "Fantasy soul"], 10762: ["Fan del cine familiar", "Family movie fan"], 10768: ["Fan del cine bélico", "War movie fan"], 10764: ["Fan de los realities", "Reality fan"] };
  function cinefilo(kidP) {
    var items = [], secs = 0, done = 0, genres = [], streak = 0, best = 0, byCat = {};
    try { items = engagedTitles(); } catch (e) { try { items = countedItems((localAnalytics && localAnalytics.items) || []); } catch (e2) { } }   // desde 1 minuto, como el algoritmo
    items.forEach(function (x) { secs += x.secs || 0; var c = x.cat || (typeof categoryOf === "function" ? categoryOf(x) : "movie"); byCat[c] = (byCat[c] || 0) + (x.secs || 1); });
    try { done = completedTitles().length; } catch (e) { }
    try { genres = getTasteProfile().slice(0, 3); } catch (e) { }
    try { streak = currentStreak(); best = Math.max((streakData && streakData.best) || 0, streak); } catch (e) { }
    if (!items.length) { botSay(["cinevacio"]); return; }
    var dur = function (sc) { sc = Math.round(sc); var h = Math.floor(sc / 3600), m = Math.floor((sc % 3600) / 60); return h ? h + " h " + m + " min" : m + " min"; };
    var soul = genres.map(function (g) { var x = GENRE_SOUL[g.id]; return x ? L(x[0], x[1]) : null; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
    var topCat = Object.keys(byCat).sort(function (a, b) { return byCat[b] - byCat[a]; })[0];
    var CAT = { movie: L("películas", "movies"), tv: L("series", "series"), anime: L("anime", "anime"), doc: L("documentales", "documentaries") };
    var top = items.slice().sort(function (a, b) { return (b.secs || 0) - (a.secs || 0) || (b.plays || 0) - (a.plays || 0); }).slice(0, 3).map(function (x) { return x.title; }).filter(Boolean);
    var lines = [];
    lines.push("<strong>" + escapeHTML(L("Su perfil de cinéfilo: ", "Your movie-fan profile: ") + (soul[0] || L("cinéfilo variado", "all-round viewer"))) + "</strong>" + (soul[1] ? escapeHTML(L(", con toques de ", ", with a touch of ") + soul.slice(1).join(L(" y ", " and ")).toLowerCase()) : "") + ".");
    lines.push(escapeHTML(L("Ha visto ", "You've watched ") + dur(secs) + L(" en ", " across ") + items.length + L(" títulos", " titles") + (done ? L(" (" + done + " terminados)", " (" + done + " finished)") : "") + "."));
    if (topCat && CAT[topCat]) lines.push(escapeHTML(L("Lo que más ve: ", "What you watch most: ") + CAT[topCat] + (genres.length ? L(" · géneros favoritos: ", " · favorite genres: ") + genres.map(function (g) { return g.name; }).join(", ").toLowerCase() : "") + "."));
    if (best) lines.push(escapeHTML(L("Racha actual: ", "Current streak: ") + streak + L(" días · mejor racha: ", " days · best: ") + best + L(" días.", " days.")));
    if (top.length) lines.push(escapeHTML(L("Su top: ", "Your top: ") + top.join(" · ") + "."));
    bubble("bot", lines.join("<br>"));
    play(["cineperfil"]);
    if (!kidP) {                                                          // las Estadísticas completas (adultos; en Niños están bloqueadas)
      var log = document.getElementById("ia-log");
      if (log) { var d = document.createElement("div"); d.className = "ia-chips ia-inline-chips"; d.innerHTML = chip(L("Ver estadísticas", "See stats"), "jv:stats"); log.appendChild(d); try { log.scrollTop = log.scrollHeight; } catch (e) { } }
    }
  }
  function appDo(ap) {
    var kidP = typeof isKidProfile === "function" && isKidProfile();
    var guest = typeof isGuestProfile === "function" && isGuestProfile();
    // Perfil de niños: nada de ajustes, servidores, borrar o guardar (pedido del dueño 8 dic: «que tenga bloqueadas»)
    if (kidP && /^(server|clearcont|forget|savewatched|noprofile)$/.test(ap.a)) { botSay(["kidsno"]); return; }
    if (ap.a === "about") { aboutText(ap.k); return; }
    if (ap.a === "cinefilo") { cinefilo(kidP); return; }
    if (ap.a === "forget") { forgetLearned(); botSay(["olvidado"]); return; }
    if (ap.a === "noprofile") { botSay(["noperfil"]); afterSpeech(closeAll(function () { var c = cmdList.filter(function (x) { return x.id === "profiles"; })[0]; if (c) c.run(); })); return; }
    if (ap.a === "profiles") { botSay(["perfiles"]); afterSpeech(closeAll(function () { var c = cmdList.filter(function (x) { return x.id === "profiles"; })[0]; if (c) c.run(); })); return; }
    if (ap.a === "legal") { botSay(["legal"]); afterSpeech(closeAll(function () { openLegalHub(); })); return; }
    if (ap.a === "marathon") {
      if (kidP || guest) { botSay(["kidsno"]); return; }
      botSay(["maraton"]); afterSpeech(closeAll(function () { startMarathon(); })); return;
    }
    if (ap.a === "server") {
      var vis = SERVERS.filter(function (sv) { return serverAvail(sv, "movie") && !(kidP && sv.adultAds); });
      var pick = vis[ap.n - 1];
      if (!pick) { bubble("bot", escapeHTML(L("Hay " + vis.length + " servidores: del 1 al " + vis.length + ".", "There are " + vis.length + " servers: 1 to " + vis.length + "."))); botSay(["noservidor"]); return; }
      setPreferredServer(pick.name);
      botSay(["servidor"], L("Ahora es ", "It's now ") + serverLabel(pick.name, "movie") + ".");
      return;
    }
    if (ap.a === "resume") {
      var list = visibleContinue();
      if (!list.length) { botSay(["nadamedias"]); return; }
      if (list.length === 1) { jarvisDo({ act: "resume", one: true }); return; }
      list = list.slice(0, 6);
      remember(list, "resume"); CTX.raw = list;
      bubble("bot", list.map(function (m, i) { return (i + 1) + ". " + escapeHTML(m.title + (m.season ? " · T" + m.season + " E" + m.episode : "")); }).join("<br>"));
      botSay(["cualseguir"]);
      var box = document.getElementById("ia-chips");
      if (box) box.innerHTML = list.map(function (m, i) { return chip((i + 1) + ". " + String(m.title).slice(0, 28), "resume:" + i); }).join("");
      return;
    }
    if (ap.a === "clearcont") {
      if (kidP) { botSay(["kidsno"]); return; }
      if (!visibleContinue().length && !(continueWatching || []).length) { botSay(["nadamedias"]); return; }
      pendingConfirm = "clearcont";
      var bx = document.getElementById("ia-chips");
      if (bx) bx.innerHTML = chip(L("Sí, borrar", "Yes, clear"), "confirm:yes") + chip(L("No, cancelar", "No, cancel"), "confirm:no");
      botSay(["confirmaborrar"]);
      return;
    }
    if (ap.a === "savewatched") {
      var seen = (typeof watchedList === "function" ? watchedList() : []).slice();
      if (!seen.length) seen = ((typeof continueWatching !== "undefined" && continueWatching) || []).slice();
      if (ap.type) seen = seen.filter(function (m) { return m.type === ap.type; });
      seen = seen.slice(0, ap.n);
      if (!seen.length) { botSay(["nadavisto"]); return; }
      var n = addToMiCine(seen);
      bubble("bot", escapeHTML(seen.map(function (m) { return m.title; }).join(" · ")));
      botSay(n ? ["vistasguardadas"] : ["yaguardada"]);
      if (n && typeof showToast === "function") showToast(L("Mi cine · ", "My cinema · ") + n + L(n === 1 ? " título guardado" : " títulos guardados", n === 1 ? " title saved" : " titles saved"));
      return;
    }
    if (ap.a === "trend") {
      busy = true; botSay(["search"]);
      var region = ap.region || (typeof tcUserRegion === "function" ? tcUserRegion() : "GT");
      var name = typeof tcRegionName === "function" ? tcRegionName(region) : region;
      fetchTMDB("/discover/" + ap.kind, "&watch_region=" + region + "&with_watch_monetization_types=flatrate|free|ads|rent|buy&sort_by=popularity.desc&include_adult=false&page=1").then(function (d) {
        var raw = ((d && d.results) || []).filter(function (x) { return !x.adult && (x.backdrop_path || x.poster_path); });
        raw.forEach(function (x) { x._t = ap.kind; });
        return kidsOk(raw).then(function (ok) {
          busy = false;
          if (ok) { var keep = {}; ok.forEach(function (x) { keep[x.id] = 1; }); raw = raw.filter(function (x) { return keep[x.id]; }); }
          if (!raw.length) { botSay(["empty"]); return; }
          if (ap.one) { var top = raw[0]; showOne(top, "top1", L("N.º 1 en ", "No. 1 in ") + name + " · " + (top.title || top.name)); return; }
          var picks = raw.slice(0, 6).map(function (x) { return ap.kind === "tv" ? mapTvResult(x) : mapMovieResult(x); });
          wizardPool = picks.slice(); wizardShown = {};
          botSay(["tops"]);
          afterSpeech(function () { stopHandsFree(); swapping = true; openRecs(picks, L("Lo más popular ahora en ", "Most popular now in ") + name + ".", true); });
        });
      }).catch(function () { busy = false; botSay(["focus"]); });
      return;
    }
  }
  function hasSearch() { return !!(wizardState && (wizardState.kind || wizardState.mood || wizardState.topic || wizardState.q || wizardState.time || wizardState.who)); }

  /* ── Trato y saludo: «Buenos días / Buenas tardes / Buenas noches, señor o señora Stark». El perfil no guarda género y no se adivina
   * por el nombre: la primera vez se pregunta (botones Señor / Señora) y queda guardado en ese perfil; «llámame señora» lo cambia. */
  var TRATO_KEY = "tatoIaTrato";
  function trato() { try { var v = localStorage.getItem(profileStorageKey(TRATO_KEY)); return v === "sr" || v === "sra" ? v : ""; } catch (e) { return ""; } }
  function setTrato(v) { try { safeStorageSet(profileStorageKey(TRATO_KEY), v); } catch (e) { } }
  function partOfDay(h) { return h >= 5 && h < 12 ? "dia" : h >= 12 && h < 19 ? "tarde" : "noche"; }
  function kidNow() { return typeof isKidProfile === "function" && isKidProfile(); }
  // Perfil de niños: saludo neutro «mini Stark», sin preguntar señor/señora (pedido del dueño 8 dic)
  function greetKey() { return "gm_" + (kidNow() ? "kid" : (trato() || "sr")) + "_" + partOfDay(new Date().getHours()); }
  function showOne(it, clip, note) {
    remember([it], "one", it);
    if (note) bubble("bot", escapeHTML(note));
    botSay([clip]);
    afterSpeech(function () { stopHandsFree(); stopAudio(); closeWizard(); if (typeof openDetails === "function") openDetails(it.id, it._t); });
  }
  /** «la última película de Spider-Man»: la más nueva YA estrenada con ese nombre (o la primera). */
  function latestFlow(lq) {
    var uk = universeOf(lq.q); if (uk) { universeFlow(uk, lq.which); return; }
    busy = true; botSay(["search"]);
    var today = new Date().toISOString().slice(0, 10), q = lq.q.replace(/^spider ?man$/, "spider-man").replace(/^hombre arana$/, "spider-man");
    tmdbBoth(q, lq.tv).then(function (list) {
      var hits = list.filter(function (it) { var d = it.release_date || it.first_air_date || ""; return d && d <= today && (it.vote_count || 0) >= 40 && nameHit(lq.q, it) && (!lq.tv || it._t === "tv"); });
      if (!lq.tv) { var mv = hits.filter(function (it) { return it._t === "movie"; }); if (mv.length) hits = mv; }
      hits.sort(function (a, b) { var x = a.release_date || a.first_air_date, y = b.release_date || b.first_air_date; return lq.which === "first" ? (x < y ? -1 : 1) : (x < y ? 1 : -1); });
      busy = false;
      if (!hits.length) { var r2 = { q: lq.q, title: true }; apply(r2); step = nextStep(); renderChips(); if (step === "done") search(); else { botSay([step]); focusFirst(); } return; }
      var best = hits[0];
      return kidsOk([best]).then(function (ok) {
        if (ok && !ok.length) { botSay(["kidsno"]); return; }
        showOne(best, lq.which === "first" ? "primera" : "ultima", (best.title || best.name) + " · " + String(best.release_date || best.first_air_date || "").slice(0, 4));
      });
    }).catch(function () { busy = false; botSay(["focus"]); });
  }
  /** «me acuerdo de una película de un hombre de hierro»: busca por lo que recuerda; si hay una clara la abre, si no muestra opciones. */
  /* 8 dic 2026 · BÚSQUEDA POR TRAMA («la peli de un maje que es narco y mata a todos en Miami» = Scarface). TMDB no busca por
   * argumento, pero sí por palabras clave: las palabras de la descripción se traducen a palabras clave (inglés) y lugares,
   * se piden las películas que tengan TODAS (cada grupo acepta sinónimos), de la más votada a la menos; si no hay, se suelta
   * la última condición. Se amplía con cada prueba real. */
  var PLOT = [
    [/ (narco\w*|droga\w*|cocaina|coca|cartel\w*|traficante\w*|capo) /, ["drug lord", "drug cartel", "cocaine", "drug dealer", "drug trafficking"]],
    [/ (mafia|mafios\w*|gangster\w*|ganster\w*|padrino|pandill\w*|gang|mafiosos) /, ["mafia", "gangster", "organized crime", "gang"]],
    [/ (tiburon\w*) /, ["shark", "shark attack"]], [/ (zombi\w*|muertos vivientes) /, ["zombie"]], [/ (vampir\w*) /, ["vampire"]],
    [/ (extraterrestre\w*|alien\w*|marcian\w*|ovni\w*) /, ["alien", "extraterrestrial", "alien invasion"]], [/ (robot\w*|androide\w*) /, ["robot", "android"]],
    [/ (dinosaurio\w*) /, ["dinosaur"]], [/ (fantasma\w*|espiritu\w*|embrujad\w*|poseid\w*|demonio\w*) /, ["ghost", "haunted house", "demonic possession", "demon"]],
    [/ (payaso\w*) /, ["clown", "killer clown"]], [/ (boxe\w*|pelea\w* de box) /, ["boxing", "boxer"]], [/ (policia\w*|poli|detective\w*|investigador\w*) /, ["police", "detective", "police officer"]],
    [/ (espia\w*|agente secreto) /, ["spy", "secret agent", "espionage"]], [/ (atraco\w*|robo\w*|asalt\w* (un|al|a un) banco|ladron\w*) /, ["heist", "bank robbery", "robbery", "thief"]],
    [/ (carreras?|corredor\w*|autos|carros|coches) /, ["car race", "street racing", "racing"]], [/ (guerra|soldad\w*|militar\w*|ejercito) /, ["war", "soldier", "world war ii"]],
    [/ (prision|carcel|preso\w*|reo\w*|presidio) /, ["prison", "prison escape"]], [/ (vengan\w*|vengar\w*) /, ["revenge"]],
    [/ (asesino en serie|asesino serial|psicopata\w*) /, ["serial killer", "psychopath"]], [/ (perro\w*|perrit\w*) /, ["dog"]],
    [/ (barco\w*|naufragio|hundimiento|crucero) /, ["ship", "shipwreck", "sinking ship"]], [/ (avion\w*) /, ["airplane", "plane crash"]], [/ (isla\w*) /, ["island", "deserted island"]],
    [/ (espacio|astronauta\w*|nave espacial|planeta\w*) /, ["space", "astronaut", "spacecraft"]], [/ (viaje\w* en el tiempo|viaja en el tiempo|maquina del tiempo) /, ["time travel"]],
    [/ (superheroe\w*|superpoder\w*|poderes) /, ["superhero", "superpower"]], [/ (bruja\w*|hechicer\w*|magia) /, ["witch", "magic", "witchcraft"]], [/ (dragon\w*) /, ["dragon"]],
    [/ (escuela|colegio|preparatoria|secundaria|universidad) /, ["high school", "school", "college"]], [/ (boda\w*|casarse|se casa) /, ["wedding"]], [/ (navidad\w*|santa claus) /, ["christmas"]],
    [/ (hacker\w*|computadora\w*) /, ["hacker", "hacking"]], [/ (terremoto\w*|tsunami|desastre\w*|meteorito|asteroide) /, ["earthquake", "natural disaster", "tsunami", "asteroid"]],
    [/ (secuestr\w*) /, ["kidnapping"]], [/ (abogad\w*|juicio\w*) /, ["lawyer", "trial"]], [/ (doctor\w*|hospital\w*|medic\w*) /, ["doctor", "hospital"]],
    [/ (bail\w*|danza) /, ["dance", "dancing"]], [/ (futbol\w*) /, ["soccer", "football (soccer)"]], [/ (pirata\w*) /, ["pirate"]], [/ (vaquer\w*|oeste) /, ["cowboy", "western"]],
    [/ (samurai\w*|ninja\w*) /, ["samurai", "ninja"]], [/ (lobo\w*|hombre lobo) /, ["werewolf", "wolf"]], [/ (mono\w*|gorila\w*|simio\w*) /, ["ape", "gorilla"]]
  ];
  var PLACES = [[/ miami /, "miami, florida"], [/ (nueva york|new york|manhattan) /, "new york city"], [/ (los angeles|hollywood) /, "los angeles, california"], [/ las vegas /, "las vegas"],
    [/ chicago /, "chicago, illinois"], [/ paris /, "paris, france"], [/ londres /, "london, england"], [/ roma /, "rome, italy"], [/ tokio /, "tokyo, japan"], [/ (mexico|tijuana) /, "mexico"],
    [/ colombia /, "colombia"], [/ texas /, "texas"], [/ cuba /, "cuba"], [/ (africa) /, "africa"], [/ (egipto) /, "egypt"], [/ (titanic) /, "titanic"]];
  var KWID = {};
  function kwId(name) {
    if (KWID[name] !== undefined) return Promise.resolve(KWID[name]);
    return fetchTMDB("/search/keyword", "&query=" + encodeURIComponent(name)).then(function (d) {
      var hit = ((d && d.results) || []).filter(function (k) { return String(k.name).toLowerCase() === name; })[0];
      KWID[name] = hit ? hit.id : null; return KWID[name];
    }).catch(function () { return null; });
  }
  function plotSearch(desc, tv) {
    var t = " " + norm(desc) + " ", groups = [];
    PLOT.forEach(function (p) { if (p[0].test(t)) groups.push(p[1]); });
    PLACES.forEach(function (p) { if (p[0].test(t)) groups.push([p[1]]); });
    if (/ (mata\w*|asesin\w*|terror|miedo|malvad\w*) /.test(t)) groups = groups.map(function (g) { return g[0] === "clown" ? ["killer clown", "evil clown"] : g; });
    if (!groups.length) return Promise.resolve([]);
    return Promise.all(groups.map(function (g) { return Promise.all(g.map(kwId)).then(function (ids) { return ids.filter(Boolean); }); })).then(function (gids) {
      gids = gids.filter(function (g) { return g.length; });
      if (!gids.length) return [];
      var kind = tv ? "tv" : "movie";
      function tryN(n) {
        var kw = gids.slice(0, n).map(function (g) { return g.join("|"); }).join(",");
        return fetchTMDB("/discover/" + kind, "&with_keywords=" + encodeURIComponent(kw) + "&sort_by=vote_count.desc&vote_count.gte=80&include_adult=false").then(function (d) {
          var l = ((d && d.results) || []).filter(function (x) { return x.poster_path || x.backdrop_path; }).map(function (x) { x._t = kind; return x; });
          if (l.length || n <= 1) return l;
          return tryN(n - 1);
        });
      }
      return tryN(gids.length).then(function (l) { return kidsOk(l).then(function (ok) { if (!ok) return l; var keep = {}; ok.forEach(function (x) { keep[x.id] = 1; }); return l.filter(function (x) { return keep[x.id]; }); }); });
    }).catch(function () { return []; });
  }
  function descFlow(dq) {
    busy = true; botSay(["search"]);
    (dq.plot ? plotSearch(dq.q, dq.tv) : Promise.resolve([])).then(function (pl) {
      if (!pl.length) return descByTitle(dq);
      busy = false;
      pl.forEach(function (x, i) { x._ord = i - tasteBonus(x) * 2; }); pl.sort(function (a, b) { return a._ord - b._ord; });   // a igualdad, lo que más le gusta primero
      if (pl.length === 1 || (pl[0].vote_count || 0) > 3 * (pl[1].vote_count || 0)) return showOne(pl[0], "creoes", (pl[0].title || pl[0].name));
      botSay(["esalguna"]);
      var parts = pl.slice(0, 6).map(function (it) { return { id: it.id, type: it._t, title: it.title || it.name, bg: it.backdrop_path || it.poster_path, poster: it.poster_path, year: String(it.release_date || it.first_air_date || "").slice(0, 4), rating: it.vote_average, desc: it.overview }; });
      afterSpeech(function () { stopHandsFree(); swapping = true; openSaga(L("¿Es alguna de estas?", "Is it one of these?"), parts, false, L("Lo que recordó: «", "What you remembered: “") + dq.q + L("»", "”")); });
    });
  }
  function descByTitle(dq) {
    busy = true;
    tmdbBoth(dq.q, dq.tv).then(function (list) {
      busy = false;
      var good = list.filter(function (it) { return (it.vote_count || 0) >= 30; });
      var hits = good.filter(function (it) { return nameHit(dq.q, it); }).sort(function (a, b) { return (b.vote_count || 0) - (a.vote_count || 0); });
      if (hits.length && (hits.length === 1 || (hits[0].vote_count || 0) > 3 * (hits[1].vote_count || 0))) return showOne(hits[0], "creoes", (hits[0].title || hits[0].name));
      var opts = hits.slice(0, 6);
      if (!opts.length) { botSay(["nolaencontre"]); return; }        // sin resultados que de verdad coincidan: no se muestran cosas al azar
      botSay(["esalguna"]);
      var parts = opts.map(function (it) { return { id: it.id, type: it._t, title: it.title || it.name, bg: it.backdrop_path || it.poster_path, poster: it.poster_path, year: String(it.release_date || it.first_air_date || "").slice(0, 4), rating: it.vote_average, desc: it.overview }; });
      afterSpeech(function () { stopHandsFree(); swapping = true; openSaga(L("¿Es alguna de estas?", "Is it one of these?"), parts, false, L("Lo que recordó: «", "What you remembered: “") + dq.q + L("»", "”")); });
    }).catch(function () { busy = false; botSay(["focus"]); });
  }
  /** Modal con TODA la saga en orden de estreno (Ver / Info en cada una). */
  function openSaga(name, parts, ordered, subText) {
    micOff();
    var o = recOverlay();
    o.querySelector("#tc-iarec-title").textContent = name;
    var out = parts.filter(function (m) { return !m.soon; }).length, soonN = parts.length - out;
    o.querySelector("#tc-iarec-sub").textContent = subText ? subText : L("Saga completa · ", "Full saga · ") + out + (out === 1 ? L(" película", " movie") : ordered ? L(" películas en el orden recomendado para verlas", " movies in recommended watch order") : L(" películas en orden de estreno", " movies in release order")) + (soonN ? L(" · " + soonN + " próximamente", " · " + soonN + " coming soon") : "");
    o.querySelector('[data-iarec="back"]').textContent = L("Volver a preguntar", "Ask again");
    var more = o.querySelector('[data-iarec="more"]'); more.style.display = "none";
    var sv = o.querySelector('[data-iarec="save"]'); sagaToSave = subText ? null : { name: name, parts: parts };
    sv.style.display = sagaToSave ? "" : "none"; sv.disabled = false; sv.classList.remove("saved"); sv.innerHTML = SAVE_ICO + "<span>" + L("Guardar", "Save") + "</span>";
    recPicks = parts; remember(parts, "saga");
    o.querySelector("#tc-iarec-body").innerHTML = '<ol class="iar-grid iar-list">' + parts.map(function (m, i) { return iarCard(m, i, true); }).join("") + "</ol>";
    o.classList.add("iasaga");
    showRecsOverlay(o, function () {
    setTimeout(function () { var f = o.querySelector('.iar-grid [data-wiz="play"]'); if (f && typeof IS_TV !== "undefined" && IS_TV) f.focus({ preventScroll: true }); }, 80);
    });
  }

  /** Lo más popular y mejor valorado (se pide una vez por sesión) y el título que SUENA casi igual a lo dicho (≥ 0,75). */
  var popCache = null;
  function soundMatch(text) {
    if (typeof SMART_SEARCH === "undefined" || !SMART_SEARCH.similar) return Promise.resolve(null);
    if (!popCache) {
      var eps = [["/trending/all/week", 1], ["/trending/all/week", 2], ["/trending/all/week", 3], ["/tv/popular", 1], ["/tv/popular", 2], ["/movie/popular", 1], ["/movie/popular", 2],
        ["/tv/top_rated", 1], ["/movie/top_rated", 1]];
      // lo MÁS VOTADO de la historia (donde están los títulos famosos que la gente pide por nombre: Stranger Things, Titanic…)
      [1, 2, 3, 4, 5].forEach(function (pg) { eps.push(["/discover/tv", pg, "&sort_by=vote_count.desc"]); eps.push(["/discover/movie", pg, "&sort_by=vote_count.desc"]); });
      popCache = Promise.all(eps.map(function (e) {
        return fetchTMDB(e[0], "&page=" + e[1] + (e[2] || "")).then(function (d) { return ((d && d.results) || []).map(function (r) { r._t = r.media_type || (/\/tv/.test(e[0]) ? "tv" : "movie"); return r; }); }).catch(function () { return []; });
      })).then(function (all) { return [].concat.apply([], all).filter(function (r) { return (r._t === "movie" || r._t === "tv") && !r.adult; }); });
    }
    var key = SMART_SEARCH.soundKey(text);
    return popCache.then(function (list) {
      var best = null, bs = 0;
      list.forEach(function (r) {
        var sc = Math.max(SMART_SEARCH.similar(key, SMART_SEARCH.soundKey(r.title || r.name || "")), SMART_SEARCH.similar(key, SMART_SEARCH.soundKey(r.original_title || r.original_name || "")));
        if (sc > bs) { bs = sc; best = r; }
      });
      if (!best || bs < 0.75) return null;
      var hit = { id: best.id, type: best._t };
      if (!kidsContext()) return hit;
      return kidsFilterSearch([best._t === "tv" ? mapTvResult(best) : mapMovieResult(best)], 1).then(function (ok) { return ok && ok.length ? hit : null; });   // Niños: falla cerrado
    }).catch(function () { return null; });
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
  var sagaToSave = null;
  var SAVE_ICO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
  var SAVED_ICO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>';
  /** «Guardar»: la saga completa queda como lista en Mi cine (favorites-lists.js · saveSagaAsList). */
  function saveSaga(btn) {
    if (!sagaToSave || typeof saveSagaAsList !== "function") return;
    var r = saveSagaAsList(sagaToSave.name, sagaToSave.parts);
    btn.disabled = true; btn.classList.add("saved"); btn.innerHTML = SAVED_ICO + "<span>" + L("Guardada · " + r.inList + " de " + r.total, "Saved · " + r.inList + " of " + r.total) + "</span>";
    var msg = L("«" + r.list.name + "» en Mi cine · " + r.inList + " de " + r.total, "“" + r.list.name + "” in My cinema · " + r.inList + " of " + r.total) +
      (r.moved ? L(" · " + r.moved + " movidas desde otras listas", " · " + r.moved + " moved from other lists") : "");
    if (!r.ok) msg = L("No se pudo guardar: el almacenamiento está lleno", "Could not save: storage is full");
    if (typeof showToastAction === "function") showToastAction(msg, L("Deshacer", "Undo"), function () { r.undo(); btn.disabled = false; btn.classList.remove("saved"); btn.innerHTML = SAVE_ICO + "<span>" + L("Guardar", "Save") + "</span>"; }, 7000);
    else if (typeof showToast === "function") showToast(msg);
  }
  function recOverlay() {
    var o = document.getElementById("tc-iarec-overlay");
    if (o) return o;
    o = document.createElement("div");
    o.className = "tc-profile-create-overlay"; o.id = "tc-iarec-overlay";
    o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-labelledby", "tc-iarec-title"); o.setAttribute("aria-hidden", "true");
    o.innerHTML = '<section class="tc-profile-create-dialog tc-wizard tc-iarec">' +
      '<div class="modal-header tc-mhead"><div class="tc-mhead-t"><h2 class="modal-title" id="tc-iarec-title"></h2><p class="iarec-sub" id="tc-iarec-sub"></p></div>' +
      '<button class="modal-close" type="button" data-iarec="close" aria-label="' + L("Cerrar", "Close") + '"><svg class="ic-x" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div id="tc-iarec-body"></div>' +
      '<div class="wiz-actions iarec-actions"><button type="button" class="tc-profile-cancel-btn" data-iarec="back"></button><button type="button" class="tc-profile-create-btn" data-iarec="more"></button>' +
      '<button type="button" class="tc-profile-create-btn iarec-save" data-iarec="save" style="display:none"></button></div></section>';
    document.body.appendChild(o);
    o.addEventListener("click", function (e) {
      if (e.target === o) { closeRecs(); return; }
      var el = e.target.closest && e.target.closest("[data-iarec], [data-wiz]"); if (!el) return;
      var a = el.getAttribute("data-iarec"), w = el.getAttribute("data-wiz"), m = recPicks[Number(el.getAttribute("data-i"))];
      if (a === "close") closeRecs();
      else if (a === "back") { closeRecs(); iaNoAutoMic = true; if (typeof openWizard === "function") openWizard(); iaNoAutoMic = false; }
      else if (a === "more") { (recPicks || []).forEach(function (x) { iaSignal(x, -0.12); }); moreRecs(); }
      else if (a === "save") { saveSaga(el); }
      else if (w === "play" && m) { iaSignal(m, 0.8); closeRecs(); openPlayer(m.id, m.type, m.title, null, null, m.bg); }
      else if (w === "info" && m) { iaSignal(m, 0.25); closeRecs(); openDetails(m.id, m.type); }
      else if (w === "fav" && m) { if (!(typeof isSaved === "function" && isSaved(m))) iaSignal(m, 0.6); toggleFavoriteMedia({ id: m.id, type: m.type, title: m.title, bg: m.bg, rating: m.rating, year: m.year }, function () { paintRecs(recPicks); }); }
    });
    return o;
  }
  /* 7 dic 2026 · UNA sola tarjeta para Recomendaciones y Sagas (antes se reusaba la de «¿Qué ver?» y se rompía en Mac, iPhone SE y TV).
   * Ancho: rejilla de tarjetas verticales (imagen 16:9 arriba). Angosto (< 760 px): fila compacta con imagen a la izquierda y botones debajo. */
  function iarIco(k) { return typeof WIZ_ICONS !== "undefined" && WIZ_ICONS[k] ? WIZ_ICONS[k] : ""; }
  function iarCard(m, i, saga) {
    var img = typeof IMG_CARD !== "undefined" ? IMG_CARD : "https://image.tmdb.org/t/p/w300";
    var saved = !saga && typeof isSaved === "function" ? !!isSaved(m) : false;
    var favL = saved ? L("Quitar de favoritos", "Remove from favorites") : L("Agregar a favoritos", "Add to favorites");
    var meta = m.soon ? '<span class="iar-soon">' + escapeHTML(L("Próximamente · estreno ", "Coming soon · ") + soonDate(m.soon)) + "</span>"
      : (saga ? "" : (m.type === "tv" ? L("Serie", "Series") : L("Película", "Movie")) + (m.year ? " · " : "")) + (m.year || "") + (m.rating ? " · " + (typeof icons !== "undefined" && icons.star ? icons.star : "") + Number(m.rating).toFixed(1) : "");
    var tag = saga ? "li" : "article";
    return "<" + tag + ' class="iar-card' + (m.soon ? " iar-is-soon" : "") + '" data-i="' + i + '">' +
      '<div class="iar-media">' + (m.bg ? '<img loading="lazy" decoding="async" alt="" src="' + escapeHTML(img + m.bg) + '" data-fb="card">' : "") + (saga ? '<span class="iar-n">' + (i + 1) + "</span>" : "") + "</div>" +
      '<div class="iar-body"><h4 class="iar-title" data-i18n="skip">' + escapeHTML(m.title) + '</h4><div class="iar-meta">' + meta + "</div>" +
      (!saga && m._reason ? '<p class="iar-reason">' + escapeHTML(m._reason) + "</p>" : "") + "</div>" +
      '<div class="iar-btns">' + (m.soon ? "" : '<button type="button" class="iar-btn iar-primary" data-wiz="play" data-i="' + i + '">' + iarIco("play") + "<span>" + L("Ver", "Watch") + "</span></button>") +
      '<button type="button" class="iar-btn" data-wiz="info" data-i="' + i + '">' + iarIco("info") + "<span>Info</span></button>" +
      (saga ? "" : '<button type="button" class="iar-btn iar-icon' + (saved ? " active" : "") + '" data-wiz="fav" data-i="' + i + '" aria-pressed="' + saved + '" aria-label="' + favL + '" title="' + favL + '">' + iarIco(saved ? "heartFilled" : "heart") + "</button>") +
      "</div></" + tag + ">";
  }
  function paintRecs(picks) {
    recPicks = picks; remember(picks, "recs", CTX.sel);
    var body = document.getElementById("tc-iarec-body"); if (!body) return;
    body.innerHTML = '<div class="iar-grid iar-recs">' + picks.map(function (m, i) { return iarCard(m, i, false); }).join("") + "</div>";
  }
  /** En lista caben más: 6 opciones en vez de 3 (sin repetir). */
  function fillSix(picks) {
    picks = (picks || []).slice();
    if (picks.length >= 6 || !wizardPool.length) return picks;
    var have = {}; picks.forEach(function (m) { have[m.type + ":" + m.id] = 1; });
    for (var n = 0; n < 2 && picks.length < 6; n++) wizardPickThree().forEach(function (m) { var k = m.type + ":" + m.id; if (!have[k] && picks.length < 6) { have[k] = 1; picks.push(m); } });
    return picks;
  }
  function openRecs(picks, note, noSum) {
    micOff();
    picks = fillSix(picks);
    var o = recOverlay();
    o.querySelector("#tc-iarec-title").textContent = L("Recomendaciones", "Recommendations");
    var sm = noSum ? "" : summary();
    o.querySelector("#tc-iarec-sub").textContent = (note ? note + " " : "") + (note && !sm ? "" : "TatoCine IA" + (sm ? " · " + sm : ""));
    o.querySelector('[data-iarec="back"]').textContent = L("Volver a preguntar", "Ask again");
    o.querySelector('[data-iarec="more"]').textContent = L("Ver otras", "See others");
    o.querySelector('[data-iarec="more"]').style.display = ""; o.classList.remove("iasaga");
    o.querySelector('[data-iarec="save"]').style.display = "none"; sagaToSave = null;
    paintRecs(picks);
    showRecsOverlay(o, function () {
      play(["resultados"]);
      setTimeout(function () { var f = o.querySelector('.iar-grid [data-wiz="play"]'); if (f && typeof IS_TV !== "undefined" && IS_TV) f.focus({ preventScroll: true }); }, 80);
    });
  }
  /* 8 dic 2026 (Safari/Mac real: «todavía aparece por 0.5 s el cambio»). Video en WebKit: el fondo de la ventana nueva se pintaba
   * antes que sus tarjetas (imágenes sin descargar/decodificar) → un instante gris. Al venir de la IA, la ventana se muestra
   * solo cuando sus imágenes ya están listas (máx. 0,9 s; mientras tanto la IA sigue en pantalla), y de un solo golpe. */
  function imgsReady(o, maxMs) {
    var urls = [].slice.call(o.querySelectorAll("img")).map(function (im) { return im.getAttribute("src"); }).filter(Boolean).slice(0, 8);
    var each = urls.map(function (u) {
      return new Promise(function (res) {
        var im = new Image(); im.decoding = "async";
        im.onload = function () { if (im.decode) im.decode().then(res, res); else res(); }; im.onerror = res; im.src = u;
      });
    });
    return Promise.race([Promise.all(each), new Promise(function (res) { setTimeout(res, maxMs); })]);
  }
  function showRecsOverlay(o, after) {
    if (!swapping) { openOverlay("tc-iarec-overlay"); swapDone(o); after(); return; }
    var token = {}; showRecsOverlay.tok = token;
    [].slice.call(o.querySelectorAll("img[loading]")).forEach(function (im) { im.removeAttribute("loading"); });   // que no esperen a «verse»
    imgsReady(o, 900).then(function () {
      if (showRecsOverlay.tok !== token) return;
      var w = document.getElementById("tc-wizard-overlay");
      if (!w || !w.classList.contains("open")) { swapping = false; return; }   // cerró la IA mientras cargaba
      o.classList.add("ia-swap"); o.classList.add("ia-swap-prep");
      openOverlay("tc-iarec-overlay"); swapDone(o); after();
    });
  }
  function moreRecs() {
    if (!wizardPool.some(function (x) { return !wizardShown[x.type + ":" + x.id]; })) wizardShown = {};
    var picks = fillSix(wizardPickThree());
    if (picks.length) { paintRecs(picks); play(["otra"]); }
  }
  /* 8 dic 2026 (Safari de Mac y iPhone: «parpadeo horrible antes de las recomendaciones»). Antes se cerraba la IA y DESPUÉS entraba la
   * ventana de recomendaciones con un fundido desde transparente y un desenfoque nuevo: por un instante se veía el inicio detrás.
   * Ahora la nueva se abre ENCIMA, ya visible (sin animación de entrada), y la IA se cierra por debajo dos cuadros después. */
  var swapping = false;
  function swapDone(o) {
    if (!swapping) { o.classList.remove("ia-swap"); return; }           // apertura normal (mismo cuadro): fundido de siempre
    stopHandsFree(); if (listening && rec) { rec.__discard = true; try { rec.abort(); } catch (e) { } }
    o.classList.add("ia-swap");
    // Safari pinta el fondo de la ventana un cuadro antes que su contenido: se abre INVISIBLE, se deja que la pinte
    // completa (2 cuadros) y recién entonces se muestra de golpe; la IA se cierra debajo 2 cuadros después.
    o.classList.add("ia-swap-prep");
    var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
    raf(function () { raf(function () { o.classList.remove("ia-swap-prep");
    raf(function () { raf(function () {
      var w = document.getElementById("tc-wizard-overlay");
      if (w && w.classList.contains("open")) closeWizard();
      swapping = false;                                                  // «ia-swap» se queda hasta cerrar: quitarlo reinicia el fundido en Safari
    }); }); }); });
  }
  function closeRecs() { micLock = false; stopAudio(); var o = document.getElementById("tc-iarec-overlay"); if (o && o.classList.contains("open")) closeOverlay("tc-iarec-overlay"); if (o) setTimeout(function () { if (!o.classList.contains("open")) o.classList.remove("ia-swap"); }, 50); }
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" && e.key !== "GoBack" && e.key !== "BrowserBack") return;
    var o = document.getElementById("tc-iarec-overlay");
    if (o && o.classList.contains("open")) { closeRecs(); e.stopImmediatePropagation(); }
  }, true);

  // ---- Voz (reconocimiento) ----
  var rec = null, listening = false;
  function micState(on, keepUi) { listening = on; if (!on && keepUi) return; var b = document.querySelector("#tc-wizard-overlay .ia-mic"); if (b) { b.classList.toggle("listening", on); b.setAttribute("aria-pressed", on ? "true" : "false"); } var o = document.querySelector("#tc-wizard-overlay .ia-orb"); if (o) o.classList.toggle("listening", on); }
  // Modo manos libres (como ChatGPT): con un toque al micrófono se queda escuchando toda la conversación; vuelve a
  // escuchar solo cuando la IA termina de hablar, hasta que salen las recomendaciones. Otro toque o cerrar lo apaga.
  var handsFree = false, quietTries = 0, relistenTimer = 0;
  function overlayOpen() { var o = document.getElementById("tc-wizard-overlay"); return !!(o && o.classList.contains("open") && document.getElementById("ia-log")) && !resultsOpen() && !micLock; }
  function stopHandsFree() { handsFree = false; quietTries = 0; clearTimeout(relistenTimer); if (!listening) micState(false); }
  /* 8 dic 2026 (pedido del dueño: «luego de mostrar el modal de recomendaciones el micrófono sigue abierto o se abre solo»).
   * Al abrir CUALQUIER ventana de resultados de la IA (Recomendaciones, Saga, «¿Es alguna de estas?», listas) o una ficha, el
   * micrófono se apaga del todo (manos libres, reconocimiento en curso y reintentos) y no vuelve a abrirse solo. */
  var micLock = false, iaNoAutoMic = false;
  function micOff() {
    micLock = true; stopHandsFree(); pendingSpeech = ""; pendingWaits = 0;
    try { if (rec) { rec.__discard = true; rec.abort(); } } catch (e) { }
    try { if (window.TatoNative && TatoNative.voiceCancel) TatoNative.voiceCancel(window.__tcNT || ""); else if (window.TatoNative && TatoNative.voiceStop) TatoNative.voiceStop(window.__tcNT || ""); } catch (e) { }
    window.__tciaListening = false; listening = false; micState(false);
  }
  function resultsOpen() { var o = document.getElementById("tc-iarec-overlay"); return !!(o && o.classList.contains("open")); }
  /* 7 dic 2026 · Como una llamada: en computadora y Android el micrófono queda abierto MIENTRAS la IA habla; si le hablas,
   * se calla y te escucha (lo que se oye de su propia voz se descarta comparándolo con lo que está diciendo).
   * En iPhone el sistema baja o corta el audio al grabar: ahí se turna, pero el micrófono se abre al instante. */
  function nativeVoice() { try { return !!(window.TatoNative && TatoNative.hasVoice && TatoNative.hasVoice()); } catch (e) { return false; } }
  function canBarge() {
    // 7 dic 2026: también en iPhone (pedido: «si le hablo mientras habla no me registra»). Si el sistema pausa la voz al abrir
    // el micrófono, audio.onpause lo detecta, la voz sigue y se vuelve a turnos solo en ese aparato.
    // 7 dic 2026 (prueba real): con el micrófono abierto mientras habla, en el teléfono se escuchaba y se contestaba sola, y en iPhone
    // la voz salía acelerada (el sistema cambia el audio al grabar). Se vuelve a turnos en todos lados: habla, termina y escucha.
    return false;
    if (nativeVoice() || muted() || !(window.SpeechRecognition || window.webkitSpeechRecognition)) return false;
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
    if (tapMode) { stopHandsFree(); micState(false); return; }
    var w0 = Date.now();
    relistenTimer = setTimeout(function wait() {
      if (!handsFree || !overlayOpen()) { stopHandsFree(); return; }
      if (Date.now() - w0 > 25000) { stopHandsFree(); listening = false; micState(false); return; }   // nunca queda «encendido» esperando
      var orb = document.querySelector("#tc-wizard-overlay .ia-orb");
      if (busy || listening || (!canBarge() && orb && orb.classList.contains("speaking"))) { relistenTimer = setTimeout(wait, 80); return; }
      var since = Date.now() - lastSpoke, gap = Math.max(60, 350 - since);   // 0,35 s tras su voz: no se oye a sí misma
      relistenTimer = setTimeout(function () { if (handsFree && !listening && overlayOpen() && !speakingNow()) startRec(); }, gap);
    }, 40);
  }
  /* 8 dic 2026 (prueba real: «hola vos eemmm…» y 5 s pensando → la IA recomendaba algo sin sentido). Si lo dicho está INCOMPLETO
   * (solo saludo o muletillas, o termina en «de», «una», «que», «eemm»…), no se responde: se guarda y se sigue escuchando hasta
   * ~9 s más; lo nuevo se suma a lo anterior. Si ya no dice nada, se responde a lo que alcanzó a decir. Sirve para niños y mayores. */
  var pendingSpeech = "", pendingWaits = 0;
  var HES_RE = /^(e+m+|e{2,}h*|m+|h+m+|a{2,}h*|u+m+|ehm+|eh|ah|em|este+|osea|o|y|pues|bueno|mira|oye)$/;
  var SOFT = { hola: 1, holi: 1, vos: 1, oye: 1, buenas: 1, buenos: 1, dias: 1, tardes: 1, noches: 1, hey: 1, tatocine: 1, ia: 1, mira: 1, fijate: 1, sabes: 1, que: 1, quiero: 1, quisiera: 1, me: 1,
    gustaria: 1, ver: 1, una: 1, un: 1, algo: 1, de: 1, la: 1, el: 1, a: 1, con: 1, para: 1, ok: 1, bueno: 1, pues: 1, este: 1, y: 1, o: 1, po: 1, mae: 1, maje: 1, hello: 1, hi: 1, i: 1, want: 1, to: 1, watch: 1, the: 1 };
  function incomplete(text) {
    var w = norm(text).trim().split(" ").filter(Boolean);
    if (!w.length) return true;
    if (!w.some(function (x) { return !HES_RE.test(x) && !SOFT[x]; })) return true;       // solo saludo, muletillas o «quiero ver una de»
    return HES_RE.test(w[w.length - 1]) || /^(de|del|la|el|los|las|una|un|que|con|para|sobre|mas|muy|como|al|pero|tipo|en|of|a|the|with)$/.test(w[w.length - 1]);
  }
  function heard(text) {
    quietTries = 0;
    var box = document.getElementById("ia-text");
    var all = (pendingSpeech ? pendingSpeech + " " : "") + String(text || "").trim();
    if (handsFree && !tapMode && pendingWaits < 2 && incomplete(all)) {
      pendingSpeech = all.trim(); pendingWaits++;
      if (box) box.value = pendingSpeech + "…";
      relisten(); return;
    }
    pendingSpeech = ""; pendingWaits = 0;
    if (box) box.value = "";
    answer(all);
  }
  /** No dijo nada más tras dudar: se responde a lo que alcanzó a decir. */
  function flushPending() { if (!pendingSpeech) return false; var t = pendingSpeech; pendingSpeech = ""; pendingWaits = 9; heard(t); pendingWaits = 0; return true; }
  function listen() {                                                  // toque al micrófono
    if (listening) {                                                   // escuchando: tocarlo lo apaga
      stopHandsFree();
      try { if (rec) rec.stop(); else TatoNative.voiceStop(window.__tcNT || ""); } catch (e) { }
      micState(false);
      return;
    }
    stopHandsFree(); handsFree = true; quietTries = 0;                 // no escuchando: tocarlo SIEMPRE lo enciende (y sigue en manos libres)
    var keepTap = tapMode; tapMode = false;
    nextIsTap = true; startRec(); tapMode = keepTap;
  }
  var nextIsTap = false;
  // 7 dic 2026 · iPhone (PWA y Safari): la primera vez escuchaba y después ya no, o tras una falla quedaba «escuchando» sin
  // oír nada. Safari falla al crear un reconocimiento nuevo en cada turno y con «continuous»: en iPhone se usa UNO solo
  // (se reutiliza), una frase por turno, se suelta el audio de la voz antes de escuchar y, si en 3 s no arranca de verdad,
  // se rehace desde cero una vez; si tampoco, el micrófono se apaga limpio para que un toque lo vuelva a encender.
  var IOS_SR = /iP(hone|ad|od)/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && (navigator.maxTouchPoints || 0) > 1);
  var srShared = null, srRetry = 0, srEver = false, srDead = false, tapMode = false;
  /* 8 dic 2026 (prueba real en la PWA del iPhone: la 1.ª frase se entendía y después el micrófono ya no oía nada, o quedaba
   * encendido sin escribir nada). Causa: al sonar la voz de la IA, iOS cambia la sesión de audio a «solo reproducir» y el
   * reconocimiento ya no recibe sonido. Arreglo en capas:
   *  1) mientras la IA está abierta, la sesión de audio queda en «reproducir y grabar» (navigator.audioSession, iOS 17+);
   *  2) si un turno no recibió nada, el siguiente usa un reconocimiento NUEVO (no el compartido);
   *  3) si aun así un turno automático no oye nada, pasa a «toque para hablar» (sin volver a hablar, que es lo que lo rompe);
   *  4) ningún turno dura más de 20 s: pase lo que pase, el micrófono se apaga y se usa lo que alcanzó a oír. */
  function audioSessionFor(on) { try { if (IOS_SR && navigator.audioSession) navigator.audioSession.type = on ? "play-and-record" : "auto"; } catch (e) { } }
  function tapToTalk() {
    stopHandsFree(); micState(false); tapMode = true;
    var mb = document.querySelector("#tc-wizard-overlay .ia-mic"); if (mb) mb.classList.add("tap-hint");
    var box = document.getElementById("ia-text"); if (box) box.placeholder = L("Toque el micrófono para responder…", "Tap the mic to answer…");
  }
  function startRec() {
    var userTap = nextIsTap; nextIsTap = false;
    if (resultsOpen() || (micLock && !userTap)) { micState(false); return; }
    if (userTap) micLock = false;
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
    if (IOS_SR && audio && !speakingNow()) { try { audio.onerror = audio.onended = audio.onpause = null; audio.pause(); audio.removeAttribute("src"); audio.load(); } catch (e) { } }   // suelta la sesión de audio
    if (IOS_SR && (srDead || userTap)) { try { if (srShared) { srShared.onend = srShared.onresult = srShared.onerror = srShared.onstart = srShared.onaudiostart = null; srShared.abort(); } } catch (e) { } srShared = null; }
    audioSessionFor(true);
    var mb0 = document.querySelector("#tc-wizard-overlay .ia-mic"); if (mb0) mb0.classList.remove("tap-hint");
    var gotAny = false;
    var me = rec = IOS_SR ? (srShared || (srShared = new SR())) : new SR(); rec.lang = UI_LANG === "en" ? "en-US" : "es-MX";   // español latino (con es-ES «anime» salía «dime»)
    // 7 dic 2026 · En el iPhone el reconocimiento a veces queda «escuchando» para siempre sin entregar nada ni terminar:
    // si en 9 s no llega nada se aborta, y si tras parar no termina en 1,8 s se cierra a mano (se usa lo que se alcanzó a oír).
    var ended = false, stuckDog = 0, base = 0, quietDog = 0, skipTxt = "";
    var qTries = 0;
    (function armQuiet() { quietDog = setTimeout(function () { if (ended) return; if (speakingNow() && ++qTries < 3) { armQuiet(); return; } try { me.abort(); } catch (e) { } stuckDog = setTimeout(function () { if (!ended && typeof me.onend === "function") me.onend(); }, 1200); }, 9000); })();
    // Escucha frases largas con pausas («bueno… hoy no sé qué ver…»): termina tras 1,6 s de silencio
    rec.continuous = !IOS_SR; rec.interimResults = true;
    var started = false, startDog = 0;
    rec.onstart = rec.onaudiostart = function () { started = true; srEver = true; srRetry = 0; clearTimeout(startDog); };
    var hardDog = setTimeout(function () {                              // nunca más de 20 s «escuchando»
      if (ended) return;
      var t = (finalT + interimT).trim();
      ended = true; clearTimeout(quietDog); clearTimeout(stuckDog); clearTimeout(silence); clearTimeout(startDog);
      try { me.onend = me.onresult = me.onerror = me.onstart = me.onaudiostart = null; me.abort(); } catch (e) { }
      srShared = null; srDead = !t; if (rec === me) rec = null;
      listening = false; micState(false);
      if (!overlayOpen()) { stopHandsFree(); return; }                 // ya cerró la IA: silencio
      if (t) heard(t); else if (IOS_SR) tapToTalk(); else { stopHandsFree(); botSay(["here"]); }
    }, 20000);
    rec.onresult = function (ev) {
      gotAny = true;
      finalT = ""; interimT = "";
      for (var i = base; i < ev.results.length; i++) {
        var piece = (ev.results[i][0].transcript || "").trim(); if (!piece) continue;
        var acc = (finalT + interimT).trim(), lo = acc.toLowerCase(), pl = piece.toLowerCase();
        if (acc && pl.indexOf(lo) === 0) { finalT = ""; interimT = ""; }                 // trae todo lo anterior: reemplaza
        else if (acc && (lo === pl || lo.slice(-pl.length) === pl)) continue;          // ya estaba
        if (ev.results[i].isFinal) finalT += piece + " "; else interimT += piece + " ";
      }
      finalT = dedupe(finalT + interimT) + " "; interimT = "";
      // 7 dic 2026 (prueba real en la app de Mac: decía «me gustaría ver Stranger Things», se quedaba en «me» y se cerraba):
      // la app de Mac entrega TODO lo dicho como un solo texto que va creciendo. Antes, si el inicio («me») parecía ruido, se
      // descartaba el resultado entero y todo lo que venía después. Ahora solo se descarta una frase YA TERMINADA que sea ruido
      // o su propia voz, y se recorta por texto (lo nuevo que se diga después sí se escucha).
      if (skipTxt && finalT.toLowerCase().indexOf(skipTxt) === 0) finalT = finalT.slice(skipTxt.length) + " ";
      var isFin = false; for (var fi = base; fi < ev.results.length; fi++) if (ev.results[fi].isFinal) isFin = true;
      var junk = /^\s*(c?n?m+|eme|mm+|hm+|ah+|eh+)(\s+(c?n?m+|eme|mm+))*\s*$/i.test(finalT) || !finalT.trim();
      var recent = Date.now() - lastSpoke < 2500;
      if (isFin && recent && (junk || (step !== "voz" && isEcho(finalT)))) {                // ruido o el final de su propia frase, ya cerrado: se ignora
        skipTxt = (skipTxt + finalT).toLowerCase().replace(/\s+$/, "");
        base = ev.results.length; finalT = ""; if (box) box.value = ""; return;
      }
      if (box) box.value = finalT.trim();                // se ve lo que va entendiendo
      try { localStorage.setItem("tatoVoiceOk", "1"); } catch (e) { }
      clearTimeout(silence);
      clearTimeout(quietDog);
      // 8 dic 2026: 2,2 s de silencio; si va a medias («quiero ver una de…», «eemm»), espera 4,5 s a que termine la idea
      silence = setTimeout(function () { try { me.stop(); } catch (e) { } stuckDog = setTimeout(function () { if (!ended && typeof me.onend === "function") me.onend(); }, 1500); }, incomplete((pendingSpeech ? pendingSpeech + " " : "") + finalT) ? 4500 : 2200);
    };
    rec.onerror = function (ev) {
      var err = ev && ev.error;
      if (err === "aborted" || err === "no-speech") return;            // el silencio se maneja en onend
      failed = true; micState(false); stopHandsFree(); srShared = null;
      if (err === "not-allowed" && !userTap) { botSay(["here"]); return; }   // iPhone: abrir el micrófono solo pide un toque
      if (err === "not-allowed") { bubble("bot", escapeHTML(L("Permita el micrófono en su navegador para hablar conmigo, o escriba su respuesta.", "Allow the microphone in your browser to talk to me, or type your answer."))); return; }
      var ok = false; try { ok = localStorage.getItem("tatoVoiceOk") === "1"; } catch (e) { }
      if (!ok && userTap && (err === "service-not-allowed" || err === "language-not-supported")) {
        // el navegador no tiene servicio de voz (y nunca funcionó aquí): se quita el micrófono y se avisa
        try { localStorage.setItem("tatoVoiceOff2", "1"); } catch (e) { }
        var mb = document.querySelector("#tc-wizard-overlay .ia-mic"); if (mb) mb.remove();
        bubble("bot", escapeHTML(L("La voz no funciona en este navegador. Escriba o toque una opción (en Chrome, Edge, Safari y las apps de TatoCine sí puede hablarme).", "Voice doesn't work in this browser. Type or tap an option (in Chrome, Edge, Safari and the TatoCine apps you can talk to me).")));
        return;
      }
      botSay(["here"]);                                                 // falla pasajera (red, servicio): con calma, se puede volver a intentar
    };
    rec.onend = function () {
      if (ended) return; ended = true; clearTimeout(quietDog); clearTimeout(stuckDog); clearTimeout(startDog); clearTimeout(hardDog);
      srDead = IOS_SR && !gotAny;
      if (rec !== me && rec) return;                                    // ya hay otro reconocimiento en marcha
      var discard = !!me.__discard;
      clearTimeout(silence); micState(false, handsFree && !failed && overlayOpen()); rec = null;   // en conversación el micrófono no «parpadea» entre frases
      if (failed) return;
      if (discard) { relisten(); return; }
      var text = (finalT + interimT).trim();
      if (text) { heard(text); return; }
      if (flushPending()) return;
      if (!handsFree || !overlayOpen()) return;
      if (IOS_SR && !userTap) { tapToTalk(); return; }                // iPhone: un turno automático que no oyó nada → «toque para hablar»
      if (speakingNow() || Date.now() - lastSpoke < 4000) { relisten(); return; }   // mientras hablaba la IA no cuenta como silencio
      // Silencio: sigue escuchando un par de veces; luego se pausa y avisa
      // Silencio: la 2.ª vez pide con cariño que lo repitas (y vuelve a escuchar cuando termina de hablar); si sigue sin oír, se pausa y lo dice
      if (++quietTries <= 3) { if (quietTries === 2) botSay(["repeat"]); relisten(); return; }
      stopHandsFree();
      botSay(["here"]);
    };
    function giveUp() {
      ended = true; clearTimeout(quietDog); clearTimeout(stuckDog); clearTimeout(silence); clearTimeout(hardDog); srDead = true;
      try { me.onend = me.onresult = me.onerror = me.onstart = me.onaudiostart = null; me.abort(); } catch (e) { }
      srShared = null; if (rec === me) rec = null;
      if (srRetry++ < 1 && overlayOpen()) { setTimeout(function () { nextIsTap = userTap; startRec(); }, 350); return; }   // otro intento desde cero
      srRetry = 0; micState(false); stopHandsFree(); botSay(["here"]);                    // apagado limpio: un toque lo vuelve a encender
    }
    try { rec.start(); micState(true); if (IOS_SR && srEver) startDog = setTimeout(function () { if (!started && !ended) giveUp(); }, 3500); }   // la 1.ª vez no: puede estar el permiso en pantalla
    catch (e) {
      if (IOS_SR && srShared && !srRetry) { giveUp(); return; }                          // seguía ocupado: se rehace
      micState(false); stopHandsFree(); if (!userTap) botSay(["here"]);
    }
  }
  // App de TV: con TatoCine IA abierta, la voz (micrófono de la pantalla o botón del mando) contesta aquí y no en el buscador.
  // 7 dic 2026: antes se enganchaba al cargar este archivo, ANTES que voice-search.js (que define tcNativeVoice después):
  // el enganche no ocurría nunca y en la TV todo lo que se le decía a la IA se iba al buscador. Ahora se engancha al terminar de cargar.
  function hookNative() {
    var orig = window.tcNativeVoice, origEv = window.tcNativeVoiceEvent;
    if (typeof orig !== "function" || orig.__tcia) return;
    var mine = function (text) {
      if (micLock || resultsOpen()) { window.__tciaListening = false; micState(false); return; }   // llegó tarde: ya hay resultados, se descarta
      if (!window.__tciaListening && !overlayOpen()) return orig.apply(this, arguments);
      window.__tciaListening = false; micState(false);
      var box = document.getElementById("ia-text"); if (box) box.value = "";
      if (text) heard(String(text));
      else if (flushPending()) { }
      else if (handsFree && ++quietTries <= 3) { if (quietTries === 2) botSay(["repeat"]); relisten(); }
      else { stopHandsFree(); botSay(["here"]); }
    };
    mine.__tcia = true; window.tcNativeVoice = mine;
    window.tcNativeVoiceEvent = function (type, text) {
      if ((micLock || resultsOpen()) && window.__tciaListening === false && type !== "denied") return;
      if (!window.__tciaListening && !overlayOpen()) return origEv && origEv.apply(this, arguments);
      if (type === "start" || type === "ready") { stopAudio(); micState(true); window.__tciaListening = true; return; }   // botón del mando
      if (type === "partial") { var box = document.getElementById("ia-text"); if (box && text) box.value = text; return; }
      if (type === "denied") { window.__tciaListening = false; micState(false); stopHandsFree(); if (origEv) origEv.apply(this, arguments); return; }
      if (type === "error") {                                           // no oyó nada / no entendió: como un silencio, sin avisos del buscador
        window.__tciaListening = false; micState(false);
        if (flushPending()) return;
        if (handsFree && ++quietTries <= 3) { if (quietTries === 2) botSay(["repeat"]); relisten(); } else { stopHandsFree(); botSay(["here"]); }
      }
    };
  }
  if (document.readyState === "complete") setTimeout(hookNative, 0); else if (window.addEventListener) window.addEventListener("load", hookNative);

  function start(restart) {
    var body = document.getElementById("tc-wizard-body"); if (!body) return;
    var ttl = document.getElementById("tc-wizard-title"); if (ttl) ttl.textContent = L("Habla con la IA", "Talk to the AI");
    tapMode = false; srDead = false; guess = null; audioSessionFor(true);
    stopAudio(); busy = false; pendingAmb = null; pendingSaga = false; pendingConfirm = null; pendingSpeech = ""; pendingWaits = 0; window.tcIaKids = false;
    wizardRandom = false;
    wizardState = { disc: null, part: null, partBase: null, kids: false, kindSub: null, since: null, until: null, kind: null, mood: null, time: null, who: null, avoid: [], avoidAsked: false, topic: null, q: null, lang: null, year: null, title: false };
    body.innerHTML = frame();
    log = document.getElementById("ia-log");
    step = voz() ? "kind" : "voz"; fails = 0;
    if (step !== "voz") preloadClips();                                // sin voz elegida aún: no se descarga ninguna
    hookNative();
    // 8 dic (noche): el saludo es «¿Cómo puedo ayudarle, Stark?» (niños: «mini Stark»); ya no se pregunta señor/señora
    { renderChips(); botSay(step === "voz" ? ["voz"] : restart ? ["kind"] : [greetKey()]); }
    focusFirst();
    // Conversación por voz desde que se abre: habla la IA (micrófono apagado) → se abre el micrófono → hablas → se cierra
    // y contesta la IA… hasta dar la recomendación. Se puede apagar tocando el micrófono.
    stopHandsFree(); micLock = false;
    if (voiceAvailable() && !iaNoAutoMic) { handsFree = true; relisten(); }   // al volver de los resultados no se abre solo (toque al micrófono)
  }

  // Delegación de eventos del chat (el resto de botones de los resultados los sigue manejando discover-wizard.js)
  (function bind() {
    var ov = document.getElementById("tc-wizard-overlay"); if (!ov) return;
    // 8 dic 2026 (PWA del iPhone: «al dar X cuesta que se cierre»): la X cierra al levantar el dedo, sin esperar al «click»
    // (que iOS retrasa o pierde mientras el micrófono o la voz están activos). El click que llega después ya no hace nada.
    var xDown = null;
    ov.addEventListener("touchstart", function (e) { var x = e.target.closest && e.target.closest('[data-wiz="close"]'); xDown = x ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
    ov.addEventListener("touchend", function (e) {
      var x = e.target.closest && e.target.closest('[data-wiz="close"]'); if (!x || !xDown) return;
      var t = e.changedTouches && e.changedTouches[0]; if (t && (Math.abs(t.clientX - xDown.x) > 24 || Math.abs(t.clientY - xDown.y) > 24)) return;
      xDown = null; e.preventDefault(); if (ov.classList.contains("open")) closeWizard();
    }, { passive: false });
    ov.addEventListener("click", function (e) {
      var el = e.target.closest && e.target.closest("[data-ia]"); if (!el) return;
      var a = el.getAttribute("data-ia");
      if (a === "chip") {
        var v = el.getAttribute("data-value").split(":"), slot = v[0], val = v.slice(1).join(":"), r = {};
        if (slot === "cmd" && val === "analyze") { bubble("me", escapeHTML(el.textContent)); analyzeFlow(""); return; }
        if (slot === "cmd") r.cmd = val;
        else if (slot === "ctx") r.ctx = { act: val, idx: "sel", strong: true };
        else if (slot === "confirm") r.confirm = val;
        else if (slot === "guess") r.guess = val;
        else if (slot === "jv") r.jarvis = { act: "cmd", id: val };
        else if (slot === "plk") r.plKids = val;
        else if (slot === "cmdpl") { var pq = playlistQuery(" haz una lista de " + val + " "); if (pq && pendingPl) { pq.n = pendingPl.n; pq.name = pendingPl.name; pq.later = pendingPl.later; } r.playlist = pq; }
        else if (slot === "resume") r.resumeIdx = Number(val);
        else if (slot === "app") r.app = /^about-/.test(val) ? { a: "about", k: val.slice(6) } : { a: val };
        else if (slot === "avoid") r.avoid = val === "none" ? [] : (wizardState.avoidAsked ? wizardState.avoid : []).concat([val]).filter(function (x, i, arr) { return arr.indexOf(x) === i; });
        else if (val === "any") { r = { delegate: true }; }
        else r[slot] = slot === "time" && val !== "120+" ? Number(val) : val;
        if (slot === "avoid" && val !== "none") r.avoid = [val];
        if (slot === "guess" && !guess) return;                         // ficha de una pregunta anterior ya respondida
        answer(el.getAttribute("data-say") || el.textContent, r);
      } else if (a === "voz") setVoz(voz() === "f" ? "m" : "f");
      else if (a === "mic") listen();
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
    decorate("closeWizard", function (original) { return function () {
      var r0 = original.apply(this, arguments);                        // primero se cierra (al instante), luego se limpia
      if (!swapping) stopAudio();                                       // al pasar a las recomendaciones sigue la voz de «resultados»
      stopHandsFree(); tapMode = false;
      var rr = rec; rec = null; listening = false; micState(false);
      if (rr) setTimeout(function () { try { rr.onend = rr.onresult = rr.onerror = null; rr.abort(); } catch (e) { } srShared = null; }, 0);
      setTimeout(function () { audioSessionFor(false); }, 300);
      return r0;
    }; });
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
        if (fresh && last) { last.parentNode.replaceChild(fresh, last); var pm = fresh.parentNode; while (pm && pm !== body && !/\bia-msg\b/.test(pm.className || "")) pm = pm.parentNode; if (pm && pm !== body && !/has-results/.test(pm.className)) pm.className += " has-results"; }
        tmp.remove();
        return r;
      };
    });
    decorate("renderWizardForm", function (original) {
      // El formulario viejo ya no se muestra: «Volver»/«Cambiar respuestas» (p. ej. desde «Ver en base a tus gustos») regresan a la conversación
      return function () { if (document.getElementById("tc-wizard-body-ia")) return original.apply(this, arguments); start(true); };
    });
  }
  if (typeof i18nAdd === "function") i18nAdd({ "TatoCine IA": "TatoCine AI", "Lo que aprendió TatoCine IA": "What TatoCine AI learned",
    "Títulos que le confirmó a la IA (solo en este perfil y este dispositivo)": "Titles you confirmed to the AI (only this profile and device)", "Olvidar": "Forget" });
  // Ajustes → «Olvidar»: borra lo aprendido de las confirmaciones («¿Se refiere a…?» → «Sí»)
  if (typeof registerAction === "function") registerAction("ia-forget", function () {
    if (typeof isKidProfile === "function" && isKidProfile()) return;
    forgetLearned();
    if (typeof showToast === "function") showToast(L("TatoCine IA olvidó lo aprendido", "TatoCine AI forgot what it learned"));
  });
  // Voz de la IA fuera de la conversación (barra de búsqueda por voz): solo claves de una lista blanca
  window.tcIaSpeak = function (k) { if ((k === "resultado" || k === "analisis") && SAY[k] && !overlayOpen()) play([SAY[k].clip]); };
  return { parse: parse, norm: norm, dedupe: dedupe, intents: intents, incomplete: incomplete, analyzeIntent: analyzeIntent, vozQuery: vozQuery };
})();
if (typeof module !== "undefined" && module.exports) module.exports = TCIA;
