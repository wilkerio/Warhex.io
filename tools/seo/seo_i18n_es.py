# Spanish versions of the 8 guide pages (same structure as the Portuguese ones).
ES = {}

ES["o-que-e-warhex"] = dict(
    slug="que-es-warhex",
    title="Qué es Warhex.io: juego .io de estrategia gratis",
    desc="Warhex.io es un juego .io de estrategia gratis en el navegador: construye tu base, defiéndela, derrota jefes y únete a un clan. Sin descargas. Proyecto independiente.",
    h1="Qué es Warhex.io",
    lead="Un juego .io de estrategia que funciona en el navegador: construyes una base, produces Aura, defiendes lo tuyo y atacas a quien se descuida. Gratis, sin descargas, en español, inglés y portugués.",
    eyebrow="Guía · Empieza aquí",
    cta="Quiero jugar ahora, es gratis",
    body="""
<h2>En una frase</h2>
<p><strong>Warhex.io es un juego .io multijugador de base y defensa:</strong> cada partida empieza contigo y una base protegida en un mapa compartido con otros jugadores, tres jefes y bots. Creces construyendo, y pierdes construyendo mal.</p>

<h2>Cómo es una partida</h2>
<ol>
  <li><strong>Naces protegido.</strong> Un anillo verde marca la zona segura del inicio. Dentro nadie te ataca.</li>
  <li><strong>Produces Aura.</strong> Los generadores crean Aura, el recurso que paga todo: torres, muros, cuarteles y tropas.</li>
  <li><strong>Armas la defensa y las tropas.</strong> Soldados, tanques y tanques de asedio salen del cuartel. El comandante es tu pieza más fuerte.</li>
  <li><strong>Sales del anillo y disputas el mapa.</strong> Otros jugadores, bots y tres jefes comparten el espacio contigo.</li>
</ol>

<div class="callout"><p><strong>En 30 segundos:</strong> construye un generador, pon tres torres y un cuartel. El juego muestra estos "Primeros pasos" en pantalla y da XP por cada uno.</p></div>

<h2>Qué lo hace distinto</h2>
<div class="grid">
  <div class="card"><h3>Jefes que unen a todos</h3><p>GLACIUS, SOLARIS y PYROS recorren el mapa. Derrotar a uno exige cooperación. <a href="__LINK_chefes-do-mundo__">Ver los jefes</a>.</p></div>
  <div class="card"><h3>Clanes con traición</h3><p>Alianza, chat privado, espía, etiqueta falsa y golpe. <a href="__LINK_clas-e-traicao__">Ver los clanes</a>.</p></div>
  <div class="card"><h3>Un motivo para volver</h3><p>Racha diaria, desafíos, temporadas y skins. <a href="__LINK_sequencia-diaria__">Ver la racha</a>.</p></div>
</div>

<h2>Para quién es</h2>
<p>Para quien disfruta de los juegos .io de estrategia, de armar defensas y de partidas cortas que aun así tienen profundidad. Si ya jugaste <strong>bloble.io</strong> o parecidos, te sentirás en casa. Mira la <a href="__LINK_alternativa-ao-bloble-io__">comparación con bloble.io</a>.</p>

<h2>Dónde jugar</h2>
<p>En el navegador, en ordenador o móvil, sin instalar nada. En el móvil el juego tiene <strong>controles táctiles</strong>: un joystick para mover la cámara, un botón para enviar tropas y atajos de selección. Para guardar tu progreso (nivel, racha, temporada) inicias sesión con una cuenta.</p>

<h2>Proyecto independiente</h2>
<p>Warhex.io es un juego <strong>independiente</strong> y <strong>sin afiliación con bloble.io</strong> ni con ningún otro juego citado en estas páginas. Los nombres de otros juegos aparecen solo para ayudar a quien busca algo parecido.</p>
""",
    faq=[("¿Warhex.io es gratis?", "Sí. Juegas gratis en el navegador, sin descargar nada."),
         ("¿Necesito una cuenta para jugar?", "No para la primera partida. La cuenta guarda tu nivel, racha diaria y temporada.")],
)

ES["como-jogar"] = dict(
    slug="como-jugar",
    title="Cómo jugar Warhex.io: guía para empezar bien",
    desc="Aprende a jugar Warhex.io: Aura, generadores, torres, cuartel, tropas, comandante, controles en PC y móvil y consejos para tus primeras partidas.",
    h1="Cómo jugar Warhex.io",
    lead="Cinco minutos de lectura y entras a tu primera partida sabiendo qué construir, qué atacar y qué evitar.",
    eyebrow="Guía · Para principiantes",
    cta="Quiero jugar ahora, es gratis",
    body="""
<h2>Paso 1: entra y elige el modo</h2>
<p>Abre <a href="/">warhex.io</a>, elige tu nombre y una skin y haz clic en <strong>Play</strong>. Hoy el juego funciona en el modo <strong>Overdrive</strong>, con ventajas especiales para quien construye bien.</p>

<h2>Paso 2: entiende la Aura</h2>
<p>La <strong>Aura</strong> es el recurso del juego. Aparece en el panel de abajo, con cuánta tienes y cuánta ganas por segundo. Los <strong>generadores</strong> aumentan esa ganancia. Casi todo cuesta Aura: construcciones, tropas y mejoras.</p>

<h2>Paso 3: construye en este orden</h2>
<ol>
  <li><strong>Generador.</strong> Primero la economía. Cuanto antes, mejor.</li>
  <li><strong>Torres.</strong> Tres torres cubren las primeras amenazas.</li>
  <li><strong>Cuartel.</strong> Sin él no hay soldados ni tanques.</li>
  <li><strong>Muros y casas.</strong> Protegen lo importante y aumentan la población.</li>
  <li><strong>Armería.</strong> Compra mejoras para las tropas.</li>
</ol>
<div class="callout"><p>El panel "Primeros pasos" muestra generador, tres torres y cuartel y da <strong>+60 XP</strong> al completar los tres.</p></div>

<h2>Paso 4: tropas y comandante</h2>
<ul>
  <li><strong>Soldado:</strong> barato y rápido, bueno en grupo.</li>
  <li><strong>Tanque:</strong> aguanta más daño.</li>
  <li><strong>Tanque de asedio:</strong> destruye construcciones desde lejos.</li>
  <li><strong>Comandante:</strong> la pieza más fuerte. Dispara y lidera el ataque.</li>
</ul>

<h2>Controles en ordenador</h2>
<table>
  <thead><tr><th>Acción</th><th>Cómo hacerla</th></tr></thead>
  <tbody>
    <tr><td>Mover la cámara</td><td>W, A, S, D</td></tr>
    <tr><td>Elegir una construcción</td><td>Teclas 1 a 7 o clic en la barra de abajo</td></tr>
    <tr><td>Seleccionar tropas</td><td>Clic y arrastrar, o el atajo de seleccionar todas</td></tr>
    <tr><td>Enviar las tropas</td><td>Clic derecho en el destino</td></tr>
    <tr><td>Volver a la base</td><td>Atajo de retirada</td></tr>
  </tbody>
</table>
<p>Las teclas se pueden cambiar en Settings. Los atajos de arriba son los predeterminados.</p>

<h2>Controles en móvil</h2>
<p>En el móvil aparecen los controles táctiles durante la partida: un <strong>joystick</strong> a la izquierda para mover la cámara y una fila de botones con <strong>Enviar tropas</strong>, <strong>Todos</strong>, <strong>Comandante</strong>, <strong>Base</strong> y <strong>Retirar</strong>. Dos dedos hacen zoom.</p>

<h2>Consejos para las primeras partidas</h2>
<ul>
  <li>Generador antes que cualquier cosa. Aura parada es partida perdida.</li>
  <li>Defiende antes de atacar. Perder edificios pronto lo retrasa todo.</li>
  <li>No salgas del anillo verde sin tropas. Fuera puedes ser atacado.</li>
  <li>Ayuda a derrotar jefes. Quien causa daño gana puntos. <a href="__LINK_chefes-do-mundo__">Guía de los jefes</a>.</li>
  <li>Únete a un clan: los aliados no se hieren y tienen chat privado. <a href="__LINK_clas-e-traicao__">Guía de los clanes</a>.</li>
</ul>
""",
    faq=[("¿Qué debo construir primero?", "Un generador. Aumenta la Aura que paga todo lo demás."),
         ("¿Cómo envío las tropas en ordenador?", "Selecciona las tropas y haz clic derecho en el destino.")],
)

ES["chefes-do-mundo"] = dict(
    slug="jefes-del-mundo",
    title="Jefes de Warhex.io: GLACIUS, SOLARIS y PYROS",
    desc="Guía de los jefes del mundo de Warhex.io: GLACIUS, SOLARIS y PYROS. Escudos, ranking de daño, premios, Boss Slayer y el Domingo del Jefe con puntos dobles.",
    h1="Jefes del mundo: GLACIUS, SOLARIS y PYROS",
    lead="Tres jefes recorren el mapa y no perdonan al jugador solitario. Quien coopera gana premios. Quien los ignora se vuelve objetivo.",
    eyebrow="Guía · Jefes",
    cta="Quiero jugar ahora, es gratis",
    body="""
<h2>Quiénes son</h2>
<div class="grid">
  <div class="card"><h3>GLACIUS</h3><p>El jefe de hielo. El más difícil de los tres, y el que más paga.</p></div>
  <div class="card"><h3>SOLARIS</h3><p>El jefe del sol. Dificultad intermedia, premio intermedio.</p></div>
  <div class="card"><h3>PYROS</h3><p>El jefe de fuego. El más fácil para empezar a aprender.</p></div>
</div>
<p>Cada jefe aparece como un jugador especial, con base propia, y reaparece tras ser derrotado. El panel del juego muestra cuáles están en el mapa y cuáles están reapareciendo.</p>

<h2>Cómo derrotar a un jefe</h2>
<ol>
  <li><strong>Rompe los generadores de escudo cian.</strong> Mientras el escudo exista, el núcleo recibe poco daño.</li>
  <li><strong>Después ataca el núcleo.</strong> Los disparos de tanques y del comandante también hieren el núcleo.</li>
  <li><strong>El núcleo no se regenera.</strong> El daño causado queda hecho. Conviene juntar gente.</li>
</ol>
<div class="callout"><p>El juego recuerda por el chat, de vez en cuando, que los jefes son trabajo en equipo. Si hay un jefe vivo, llama a tu clan.</p></div>

<h2>Ranking de daño</h2>
<p>Quien hiere al jefe aparece en el <strong>ranking de daño</strong>. En la tabla, la pestaña <strong>Boss damage</strong> muestra a los jugadores que más golpearon a cada jefe.</p>

<h2>Qué ganas</h2>
<ul>
  <li><strong>Puntos de jefe</strong> para quien da el golpe final. Sirven para funciones de base como la carga de la base y el ataque total.</li>
  <li><strong>1 punto de jefe</strong> para cada jugador que ayudó de verdad.</li>
  <li><strong>Bonos de Aura y de reparación</strong>, que cambian según el jefe.</li>
  <li><strong>Boss Slayer:</strong> una insignia junto a tu nombre y <strong>+20% de generación de Aura por 10 minutos</strong>.</li>
</ul>

<h2>Domingo del Jefe</h2>
<p>Cada <strong>domingo</strong> los puntos de jefe valen <strong>doble</strong>, para quien derrota y para quien ayuda. Discord lo avisa el sábado por la noche y el domingo por la mañana. <a href="__DISCORD__" rel="noopener">Únete a Discord</a> para no perdértelo.</p>
""",
    faq=[("¿Cuántos jefes hay?", "Tres: GLACIUS, SOLARIS y PYROS."),
         ("¿Qué es el Domingo del Jefe?", "Cada domingo los puntos de jefe valen doble.")],
)

ES["clas-e-traicao"] = dict(
    slug="clanes-y-traicion",
    title="Clanes en Warhex.io: alianza, espías y traición",
    desc="Cómo funcionan los clanes de Warhex.io: crear un clan, chat privado, ranking semanal, disfraz de etiqueta, espías, golpe de traición y cómo desenmascarar.",
    h1="Clanes en Warhex.io: alianza, espías y traición",
    lead="El clan es donde confías. Y donde alguien puede traicionarte. Todo cuesta Aura, y el servidor decide.",
    eyebrow="Guía · Clanes",
    cta="Quiero jugar ahora, es gratis",
    body="""
<h2>Crear y unirse</h2>
<ul>
  <li>Cualquier jugador crea un clan con un nombre de <strong>2 a 6 letras o números</strong>.</li>
  <li>El clan tiene <strong>hasta 10 miembros</strong>. Quien quiere entrar envía una solicitud y el <strong>dueño acepta</strong>.</li>
  <li><strong>Los aliados no se hieren.</strong> Las tropas y disparos del mismo clan no se hacen daño.</li>
  <li>El clan tiene un <strong>chat privado</strong>.</li>
</ul>
<p>El botón <strong>Clan</strong> está en la esquina de abajo, junto al panel de Aura.</p>

<h2>Ranking semanal de clanes</h2>
<p>Los puntos que gana cada miembro en las partidas cuentan para el clan. La pestaña <strong>Clanes</strong> de la tabla muestra el <strong>top 5 de la semana</strong>. El ranking se reinicia cada lunes.</p>

<h2>Traición: el lado oscuro</h2>
<p>Cuatro acciones juegan con la confianza. Todas cuestan Aura y todas las verifica el servidor.</p>
<div class="grid">
  <div class="card"><h3>Disfraz</h3><p>Muestra la etiqueta de otro clan sobre tu nombre por unos minutos, sin entrar en él. Es solo visual: no da acceso al chat.</p></div>
  <div class="card"><h3>Espía</h3><p>Entra en el clan sin que nadie lo sepa. Ve el chat del clan y los aliados no lo atacan.</p></div>
  <div class="card"><h3>Golpe</h3><p>El espía sale del clan y destruye al comandante de un miembro. Todos ven el aviso y recibe la etiqueta "TRAIDOR".</p></div>
  <div class="card"><h3>Desenmascarar</h3><p>Los miembros pagan para verificar a alguien. Si es un espía o una etiqueta falsa, cae, y quien lo descubrió gana Aura.</p></div>
</div>

<h2>Cómo protegerte</h2>
<ul>
  <li>Mira la lista de miembros y desconfía de quien no conoces.</li>
  <li>Usa <strong>Verificar</strong> con quien parezca sospechoso. Si aciertas, ganas Aura.</li>
  <li>Cuidado con jugadores que usan la etiqueta de tu clan sin estar en la lista: el panel del clan muestra a los sospechosos.</li>
</ul>
<div class="callout"><p>Los costos de Aura pueden cambiar según se ajusta el juego. El panel del clan siempre muestra el valor actual en el botón.</p></div>
""",
    faq=[("¿Cuántos miembros caben en un clan?", "Hasta 10 miembros."),
         ("¿Puedo traicionar a mi clan?", "Solo quien entró como espía puede dar el golpe, y cuesta Aura.")],
)

ES["skins-e-temporadas"] = dict(
    slug="skins-y-temporadas",
    title="Skins, paquetes y temporadas de Warhex.io",
    desc="Skins de Warhex.io: 40 por nivel, paquetes de textura, efectos de disparo, colores de arbusto, banderas y temporadas de Navidad, Carnaval, Pascua, Junina y Halloween.",
    h1="Skins, paquetes y temporadas",
    lead="Cambias la cara de tu jugador, de tus tropas, de tus construcciones y hasta de tus disparos. Y lo que ganas se queda contigo.",
    eyebrow="Guía · Personalización",
    cta="Quiero jugar ahora, es gratis",
    body="""
<h2>Skins de jugador</h2>
<ul>
  <li><strong>40 skins por nivel:</strong> una nueva en cada nivel de la cuenta, del Recluta al Maestro Hex, con animación al desbloquear.</li>
  <li><strong>Banderas de países</strong> para mostrar desde dónde juegas.</li>
  <li><strong>Skins de apoyo:</strong> 10 skins exclusivas para quienes apoyan el proyecto y para quienes impulsan el servidor de Discord.</li>
</ul>

<h2>Paquetes: texturas para tropas y construcciones</h2>
<p>Un <strong>paquete</strong> cambia el fondo de tus unidades, construcciones y comandante. Todos los jugadores ven el paquete que equipas. Hay <strong>20 paquetes</strong>, como Naturaleza, Camuflaje, Desierto, Océano, Neón, Hielo, Lava, Galaxia y Holográfico, que se desbloquean con la <a href="__LINK_sequencia-diaria__">racha diaria</a>.</p>

<h2>Efectos de disparo y colores de arbusto</h2>
<ul>
  <li><strong>8 efectos de disparo:</strong> estela y brillo en tus balas, como Chispa, Hielo, Fuego, Neón y Arcoíris. Todos los ven.</li>
  <li><strong>8 colores de arbusto:</strong> Otoño, Nieve, Neón, Cristal, Sakura, Lava, Aurora y Noche. El color cambia los arbustos solo en tu pantalla.</li>
</ul>
<p>Todo está en una sola pantalla: <strong>Settings → Personalización</strong>.</p>

<h2>Temporadas</h2>
<p>En cada temporada ganas <strong>puntos jugando</strong> y desbloqueas <strong>4 skins temáticas</strong>. La última es <strong>exclusiva</strong>. Las skins que ganas se quedan contigo <strong>para siempre</strong>, incluso cuando la temporada termina.</p>
<table>
  <thead><tr><th>Temporada</th><th>Periodo</th></tr></thead>
  <tbody>
    <tr><td>Navidad</td><td>1 de diciembre de 2026 a 7 de enero de 2027</td></tr>
    <tr><td>Carnaval</td><td>29 de enero a 15 de febrero de 2027</td></tr>
    <tr><td>Pascua</td><td>14 de marzo a 5 de abril de 2027</td></tr>
    <tr><td>Junina</td><td>5 de junio a 6 de julio de 2027</td></tr>
    <tr><td>Halloween</td><td>10 de octubre a 2 de noviembre de 2027</td></tr>
  </tbody>
</table>

<h3>Cómo ganar puntos de temporada</h3>
<ul>
  <li><strong>5 puntos por baja</strong> y <strong>1 por minuto</strong> jugado, más puntos por tu puntuación en la partida.</li>
  <li>Los <strong>desafíos del día</strong> dan puntos extra.</li>
  <li>El <strong>sábado y el domingo</strong> los puntos valen doble.</li>
  <li>Cada partida suma como máximo 400 puntos, para que nadie termine la temporada en una sola partida.</li>
</ul>
""",
    faq=[("¿Las skins de temporada duran para siempre?", "Sí. Quien ganó una skin de temporada la conserva cuando termina."),
         ("¿Los demás ven mi paquete?", "Sí. Los paquetes y efectos de disparo se ven para todos los jugadores.")],
)

ES["sequencia-diaria"] = dict(
    slug="racha-diaria",
    title="Racha diaria en Warhex.io: premios por día",
    desc="Cómo funciona la racha diaria de Warhex.io: 30 minutos al día, premios por cada día seguido, paquetes, efectos de disparo, colores de arbusto, desafíos y recordatorio en Discord.",
    h1="Racha diaria: juega 30 minutos, gana algo cada día",
    lead="Cada día seguido desbloquea una recompensa distinta. El servidor cuenta el tiempo, así que no hay trampa posible.",
    eyebrow="Guía · Recompensas",
    cta="Quiero empezar mi racha",
    body="""
<h2>Cómo funciona</h2>
<ol>
  <li>Inicia sesión con tu <strong>cuenta</strong>.</li>
  <li>Juega <strong>30 minutos</strong> en el día. El tiempo solo cuenta mientras juegas de verdad: parado no cuenta.</li>
  <li>Al cumplir la meta, el día suma <strong>uno más a la racha</strong> y ganas el premio de ese día.</li>
  <li>Si saltas un día entero, la racha vuelve a cero. El día termina a la <strong>medianoche, hora de Brasilia</strong>.</li>
</ol>
<div class="callout"><p><strong>Sin trampas:</strong> quien cuenta el tiempo es el servidor del juego, no tu navegador.</p></div>

<h2>Qué ganas</h2>
<table>
  <thead><tr><th>Día</th><th>Premio</th></tr></thead>
  <tbody>
    <tr><td>1</td><td>Paquete Naturaleza y efecto de disparo Chispa</td></tr>
    <tr><td>2</td><td>Paquete Camuflaje y arbustos Otoño</td></tr>
    <tr><td>3</td><td>Paquete Desierto y arbustos Nieve</td></tr>
    <tr><td>4</td><td>Efecto de disparo Hielo</td></tr>
    <tr><td>5</td><td>Paquete Océano y arbustos Neón</td></tr>
    <tr><td>6</td><td>Efecto de disparo Fuego</td></tr>
    <tr><td>7</td><td>Paquete Neón</td></tr>
    <tr><td>14</td><td>Paquete Hielo</td></tr>
    <tr><td>30</td><td>Paquete Dorado y efecto de disparo Dorado</td></tr>
    <tr><td>100</td><td>Paquete Holográfico</td></tr>
  </tbody>
</table>
<p>Entre esos días hay más premios: en total son <strong>20 paquetes</strong>, <strong>8 efectos de disparo</strong> y <strong>8 colores de arbusto</strong>. Lo que ganaste <strong>no se pierde</strong> si la racha se rompe. El juego guarda tu mejor racha.</p>

<h2>Desafíos del día</h2>
<p>Cada día hay <strong>tres desafíos</strong>: conseguir bajas, jugar minutos y alcanzar una puntuación en una partida. Cada uno da <strong>puntos de temporada</strong> y del ranking semanal.</p>

<h2>Ranking semanal y fin de semana</h2>
<ul>
  <li>El <strong>ranking semanal</strong> muestra el top 10 y se reinicia cada lunes.</li>
  <li>El <strong>sábado y el domingo</strong> los puntos valen doble.</li>
</ul>

<h2>Recordatorio en Discord</h2>
<p>¿Quieres un aviso antes de que termine tu racha? En nuestro <a href="__DISCORD__" rel="noopener">Discord</a>, usa el comando <strong>/avisos-dm</strong>. Por la noche, si tu racha está por terminar, el bot te envía un mensaje. Puedes salir cuando quieras.</p>
""",
    faq=[("¿Cuánto tiempo debo jugar cada día?", "30 minutos de juego activo."),
         ("¿Pierdo los premios si la racha se rompe?", "No. Lo que ya ganaste se queda contigo.")],
)

ES["alternativa-ao-bloble-io"] = dict(
    slug="alternativa-a-bloble-io",
    title="Alternativa a bloble.io: juega Warhex.io gratis",
    desc="¿Buscas una alternativa a bloble.io? Warhex.io es un juego .io de estrategia independiente de base y defensa, con jefes, clanes y temporadas. Gratis en el navegador.",
    h1="Alternativa a bloble.io",
    lead="Si te gusta bloble.io y quieres algo en la misma línea, con jefes, clanes y progresión, Warhex.io es una buena opción. Sin descargas, gratis, en el navegador.",
    eyebrow="Guía · Comparación",
    cta="Quiero probar Warhex.io ahora",
    body="""
<div class="callout"><p><strong>Aviso:</strong> Warhex.io es un proyecto <strong>independiente</strong>, <strong>sin afiliación con bloble.io</strong>. Esta página existe para quien busca juegos parecidos.</p></div>

<h2>Qué tienen en común bloble.io y Warhex.io</h2>
<ul>
  <li>Son juegos <strong>.io de estrategia</strong> que funcionan en el navegador, sin instalar.</li>
  <li><strong>Construyes y defiendes una base</strong> y mandas tropas.</li>
  <li>Partidas rápidas, con decisiones tácticas todo el tiempo.</li>
</ul>

<h2>Qué añade Warhex.io</h2>
<table>
  <thead><tr><th>Recurso</th><th>En Warhex.io</th></tr></thead>
  <tbody>
    <tr><td>Jefes del mundo</td><td>GLACIUS, SOLARIS y PYROS, que piden cooperación</td></tr>
    <tr><td>Clanes</td><td>Chat privado, ranking semanal, espía y traición</td></tr>
    <tr><td>Progresión</td><td>40 niveles con una skin por nivel, racha diaria y desafíos</td></tr>
    <tr><td>Temporadas</td><td>Skins temáticas que se quedan para siempre</td></tr>
    <tr><td>Personalización</td><td>Paquetes, efectos de disparo y colores de arbusto</td></tr>
    <tr><td>Móvil</td><td>Controles táctiles propios</td></tr>
    <tr><td>Idiomas</td><td>Español, inglés y portugués</td></tr>
    <tr><td>Comunidad</td><td>Servidor de Discord con roles por nivel</td></tr>
  </tbody>
</table>

<h2>Para quién tiene más sentido Warhex.io</h2>
<ul>
  <li>Quien disfruta <strong>defendiendo</strong>, no solo atacando.</li>
  <li>Quien quiere <strong>jugar en grupo</strong>, en clan, contra jefes.</li>
  <li>Quien quiere <strong>un motivo para volver mañana</strong>.</li>
</ul>

<h2>¿Quieres más comparaciones?</h2>
<p>También tenemos guías en inglés: <a href="/warhex-vs-bloble-io/">Warhex.io vs bloble.io</a>, <a href="/games-like-bloble-io/">games like bloble.io</a> y <a href="/best-io-strategy-games/">best .io strategy games</a>.</p>
""",
    faq=[("¿Warhex.io tiene relación con bloble.io?", "No. Es un proyecto independiente, sin afiliación."),
         ("¿Warhex.io se parece a bloble.io?", "En la idea sí: base y defensa en el navegador. Pero tiene sus propios jefes, clanes y temporadas.")],
)

ES["perguntas-frequentes"] = dict(
    slug="preguntas-frecuentes",
    title="Preguntas frecuentes sobre Warhex.io",
    desc="Respuestas rápidas sobre Warhex.io: si es gratis, si funciona en móvil, cómo entrar en un clan, cómo ganar skins, la racha diaria, los jefes y la relación con bloble.io.",
    h1="Preguntas frecuentes",
    lead="Las dudas más comunes de quien llega, con respuesta directa. ¿No encontraste la tuya? Pregunta en Discord.",
    eyebrow="FAQ",
    cta="Quiero jugar ahora",
    body="__FAQ__",
    faq=[
        ("¿Warhex.io es gratis?", "Sí. Juegas gratis en el navegador. Quien quiera apoyar el proyecto puede usar el botón Support y recibe skins exclusivas."),
        ("¿Necesito descargar algo?", "No. El juego funciona directo en el navegador, en ordenador o móvil."),
        ("¿Funciona en el móvil?", "Sí. Durante la partida aparecen controles táctiles: joystick, botón de enviar tropas y atajos. Algunas funciones, como grabar la pantalla, dependen del navegador."),
        ("¿Warhex.io tiene relación con bloble.io?", "No. Warhex.io es un juego independiente, sin afiliación con bloble.io ni con otros juegos."),
        ("¿Necesito una cuenta?", "Para la primera partida no. La cuenta guarda tu nivel, tu racha diaria, tu temporada y tus skins."),
        ("¿Cómo entro en un clan?", "Abre el botón Clan, elige un clan y envía la solicitud. El dueño del clan acepta. También puedes crear el tuyo."),
        ("¿Cómo gano skins?", "Por nivel (40 skins), por las temporadas, por la racha diaria (paquetes, efectos de disparo y colores de arbusto) y por apoyar el proyecto."),
        ("¿Por qué no contó mi racha diaria?", "El tiempo solo cuenta con la sesión iniciada y jugando de verdad. Parado no cuenta, y el día cambia a la medianoche de Brasilia."),
        ("¿Hay jefes en el juego?", "Sí: GLACIUS, SOLARIS y PYROS. Los domingos los puntos de jefe valen doble."),
        ("¿Cómo reporto un error o envío una sugerencia?", "Con el botón Feedback dentro del juego o en nuestro Discord."),
        ("¿Dónde encuentro la comunidad?", "En el Discord oficial, con avisos de actualización, eventos y soporte."),
    ],
)
