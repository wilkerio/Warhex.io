// Texts of the newer panels (season, daily check-in, challenges, victory screen, mobile controls)
// in the three game languages. The language is the one the player picked (same storage as the menu).

const STORAGE_KEY = "warhex_language";

export function lang () {
    try {
        const v = String(localStorage.getItem(STORAGE_KEY) || "").toLowerCase();
        if (v === "pt" || v === "es" || v === "en") return v;
    } catch {}
    const sel = document.getElementById("language-select");
    const v = String((sel && sel.value) || "en").toLowerCase();
    return v === "pt" || v === "es" ? v : "en";
}

const D = {
    // season panel
    "season.panel": { pt: "Temporada", en: "Season", es: "Temporada" },
    "season.ends": { pt: "Termina em {n} dias", en: "Ends in {n} days", es: "Termina en {n} días" },
    "season.starts": { pt: "Começa em {n} dias. Jogue para ganhar pontos e skins exclusivas.", en: "Starts in {n} days. Play to earn points and exclusive skins.", es: "Empieza en {n} días. Juega para ganar puntos y skins exclusivas." },
    "season.soon": { pt: "Nova temporada em breve.", en: "New season coming soon.", es: "Nueva temporada pronto." },
    "season.inN": { pt: "em {n}d", en: "in {n}d", es: "en {n}d" },
    "season.pts": { pt: "pts", en: "pts", es: "pts" },
    "season.points": { pt: "{n} pontos", en: "{n} points", es: "{n} puntos" },
    "season.rank": { pt: "posição", en: "rank", es: "posición" },
    "season.next": { pt: "próximo", en: "next", es: "siguiente" },
    "season.allWon": { pt: "todos os prêmios ganhos", en: "all rewards earned", es: "todos los premios ganados" },
    "season.got": { pt: "Ganho", en: "Earned", es: "Ganado" },
    "season.exclusive": { pt: "exclusiva", en: "exclusive", es: "exclusiva" },
    "season.top": { pt: "Ranking da temporada", en: "Season ranking", es: "Ranking de la temporada" },
    "season.noone": { pt: "Ninguém pontuou ainda. Seja o primeiro.", en: "Nobody has scored yet. Be the first.", es: "Nadie ha puntuado aún. Sé el primero." },
    "season.how": {
        pt: "Como ganhar pontos: 5 por abate, 1 por minuto jogado e pontos pela sua pontuação em cada partida (máx. 400 por partida). Cada desafio concluído dá bônus. Nos sábados e domingos os pontos valem em dobro. Os skins ganhos ficam com você para sempre.",
        en: "How to earn points: 5 per kill, 1 per minute played and points for your score in each match (max. 400 per match). Each completed challenge gives a bonus. On Saturdays and Sundays points count double. Skins you earn are yours forever.",
        es: "Cómo ganar puntos: 5 por baja, 1 por minuto jugado y puntos por tu puntuación en cada partida (máx. 400 por partida). Cada desafío completado da un bono. Los sábados y domingos los puntos valen el doble. Las skins ganadas son tuyas para siempre."
    },
    "challenges.title": { pt: "Desafios de hoje", en: "Today's challenges", es: "Desafíos de hoy" },
    "challenges.chip": { pt: "Desafios", en: "Challenges", es: "Desafíos" },
    "challenges.panel": { pt: "Desafios e ranking", en: "Challenges and ranking", es: "Desafíos y ranking" },
    "challenges.login": { pt: "Entre com sua conta para acompanhar os desafios.", en: "Log in to track your challenges.", es: "Inicia sesión para seguir tus desafíos." },
    "challenges.done": { pt: "Feito", en: "Done", es: "Hecho" },
    "challenge.kills": { pt: "Faça {n} abates", en: "Get {n} kills", es: "Consigue {n} bajas" },
    "challenge.time": { pt: "Jogue {n} minutos", en: "Play {n} minutes", es: "Juega {n} minutos" },
    "challenge.score": { pt: "Chegue a {n} pontos numa partida", en: "Reach {n} points in one match", es: "Llega a {n} puntos en una partida" },
    "challenge.killsShort": { pt: "Abates {p}/{g}", en: "Kills {p}/{g}", es: "Bajas {p}/{g}" },
    "challenge.timeShort": { pt: "Minutos {p}/{g}", en: "Minutes {p}/{g}", es: "Minutos {p}/{g}" },
    "challenge.scoreShort": { pt: "Pontos {p}/{g}", en: "Points {p}/{g}", es: "Puntos {p}/{g}" },
    "weekly.title": { pt: "Ranking da semana", en: "Weekly ranking", es: "Ranking semanal" },
    "weekly.me": { pt: "Você: {p} pontos", en: "You: {p} points", es: "Tú: {p} puntos" },
    "weekly.none": { pt: "Ninguém pontuou nesta semana ainda.", en: "Nobody has scored this week yet.", es: "Nadie ha puntuado esta semana aún." },
    "weekend.banner": { pt: "Evento de fim de semana: pontos em dobro (x{m}) até domingo à noite.", en: "Weekend event: double points (x{m}) until Sunday night.", es: "Evento de fin de semana: puntos dobles (x{m}) hasta el domingo por la noche." },
    "invite.info": { pt: "Cada amigo que jogar a primeira partida dá +{mine} pontos para você e +{friend} para ele. Amigos que já entraram: {friends}.", en: "Each friend who plays a first match gives you +{mine} points and +{friend} to them. Friends who joined: {friends}.", es: "Cada amigo que juegue su primera partida te da +{mine} puntos y +{friend} a él. Amigos que ya entraron: {friends}." },
    "invite.login": { pt: "Entre com sua conta para ganhar pontos quando seus amigos jogarem.", en: "Log in to earn points when your friends play.", es: "Inicia sesión para ganar puntos cuando tus amigos jueguen." },
    "invite.button": { pt: "Convidar amigo", en: "Invite a friend", es: "Invitar amigo" },
    "invite.text": { pt: "Vem jogar Warhex.io comigo, jogo .io de estratégia grátis! Quando você jogar sua primeira partida, nós dois ganhamos pontos.", en: "Come play Warhex.io with me, a free .io strategy game! When you play your first match, we both earn points.", es: "¡Ven a jugar Warhex.io conmigo, juego .io de estrategia gratis! Cuando juegues tu primera partida, los dos ganamos puntos." },
    "invite.copied": { pt: "Link de convite copiado. Mande para seu amigo.", en: "Invite link copied. Send it to your friend.", es: "Enlace de invitación copiado. Envíaselo a tu amigo." },
    "invite.copy": { pt: "Copie o link de convite:", en: "Copy the invite link:", es: "Copia el enlace de invitación:" },
    "invite.greet": { pt: "Um amigo convidou você para jogar. Entre com sua conta e jogue a primeira partida: vocês dois ganham pontos!", en: "A friend invited you to play. Log in and play your first match: you both earn points!", es: "Un amigo te invitó a jugar. Inicia sesión y juega tu primera partida: ¡los dos ganan puntos!" },
    // daily panel
    "daily.customize": { pt: "Pacotes, efeitos de tiro e cores de moita", en: "Packs, bullet effects and bush colours", es: "Paquetes, efectos de disparo y colores de arbusto" },
    "custom.title": { pt: "Personalização", en: "Customize", es: "Personalización" },
    "custom.help": { pt: "Escolha um pacote para suas unidades e construções, um efeito de tiro e a cor das moitas. A escolha vale na próxima partida.", en: "Pick a pack for your units and buildings, a bullet effect and the bush colour. Your pick applies in your next match.", es: "Elige un paquete para tus unidades y construcciones, un efecto de disparo y el color de los arbustos. Se aplica en tu próxima partida." },
    "custom.packs": { pt: "Pacotes (unidades e construções)", en: "Packs (units and buildings)", es: "Paquetes (unidades y construcciones)" },
    "lb.score": { pt: "Placar", en: "Leaderboard", es: "Posiciones" },
    "lb.boss": { pt: "Dano Boss", en: "Boss damage", es: "Daño a jefes" },
    "lb.bossNone": { pt: "Ninguém bateu em chefe ainda.", en: "Nobody has hit a boss yet.", es: "Nadie ha golpeado a un jefe aún." },
    "clan.disguise": { pt: "🎭 Disfarçar ({c})", en: "🎭 Disguise ({c})", es: "🎭 Disfrazar ({c})" },
    "clan.disguiseTip": { pt: "Mostra a tag desse clã sobre seu nome por 3 minutos, sem entrar nele.", en: "Shows this clan's tag over your name for 3 minutes, without joining.", es: "Muestra la etiqueta de este clan sobre tu nombre por 3 minutos, sin unirte." },
    "clan.infiltrate": { pt: "🕵 Infiltrar ({c})", en: "🕵 Infiltrate ({c})", es: "🕵 Infiltrar ({c})" },
    "clan.infiltrateTip": { pt: "Entra no clã como espião, sem ninguém saber. Dá acesso ao chat e deixa você trair depois.", en: "Joins the clan as a hidden spy. Gives chat access and lets you betray later.", es: "Entra al clan como espía oculto. Da acceso al chat y permite traicionar después." },
    "clan.betray": { pt: "☠ Trair ({c})", en: "☠ Betray ({c})", es: "☠ Traicionar ({c})" },
    "clan.betrayTip": { pt: "Você sai do clã e destrói o comandante desse membro. Todos veem o aviso.", en: "You leave the clan and destroy this member's Commander. Everyone sees the alert.", es: "Sales del clan y destruyes al comandante de este miembro. Todos ven el aviso." },
    "clan.check": { pt: "🔍 Verificar ({c})", en: "🔍 Check ({c})", es: "🔍 Verificar ({c})" },
    "clan.checkTip": { pt: "Se for espião ou tag falsa, é desmascarado e você ganha Aura.", en: "If it is a spy or a fake tag, they are exposed and you earn Aura.", es: "Si es espía o etiqueta falsa, queda expuesto y ganas Aura." },
    "clan.suspects": { pt: "Com a tag do seu clã e fora da lista", en: "Wearing your clan tag but not on the list", es: "Con la etiqueta de tu clan pero fuera de la lista" },
    "clan.spyYou": { pt: "Você é um espião aqui", en: "You are a spy here", es: "Eres un espía aquí" },
    "clan.adminCheck": { pt: "Admin: verificar jogadores com tag de clã", en: "Admin: check players wearing a clan tag", es: "Admin: verificar jugadores con etiqueta de clan" },
    "clan.adminNone": { pt: "Ninguém com tag de clã agora.", en: "Nobody with a clan tag right now.", es: "Nadie con etiqueta de clan ahora." },
    "clan.checkFree": { pt: "🔍 Verificar (grátis)", en: "🔍 Check (free)", es: "🔍 Verificar (gratis)" },
    "lb.clans": { pt: "Clãs", en: "Clans", es: "Clanes" },
    "lb.clansNone": { pt: "Nenhum clã pontuou nesta semana ainda.", en: "No clan has scored this week yet.", es: "Ningún clan ha puntuado esta semana." },
    "lb.clansHead": { pt: "Clãs da semana (pontos dos membros)", en: "Clans this week (members' points)", es: "Clanes de la semana (puntos de los miembros)" },
    "weekend.boss": { pt: "Domingo do Chefe: pontos de chefe em dobro hoje!", en: "Boss Sunday: double boss points today!", es: "Domingo del Jefe: ¡puntos de jefe dobles hoy!" },
    "starter.invite": { pt: "Primeiros passos concluídos! Convide um amigo: vocês dois ganham pontos.", en: "First steps done! Invite a friend: you both earn points.", es: "¡Primeros pasos completados! Invita a un amigo: los dos ganan puntos." },
    "clips.label": { pt: "🎬 Gravar clipes (últimos 8 segundos de cada partida)", en: "🎬 Record clips (last 8 seconds of each match)", es: "🎬 Grabar clips (últimos 8 segundos de cada partida)" },
    "clips.hint": { pt: "Pode pesar em aparelhos fracos. Ao fim da partida você salva ou compartilha o vídeo.", en: "May slow weak devices. After a match you can save or share the video.", es: "Puede pesar en dispositivos débiles. Al terminar la partida puedes guardar o compartir el video." },
    "clips.save": { pt: "🎬 Salvar clipe", en: "🎬 Save clip", es: "🎬 Guardar clip" },
    "notice.noAura": { pt: "Aura insuficiente: custa {0}.", en: "Not enough Aura: it costs {0}.", es: "Aura insuficiente: cuesta {0}." },
    "notice.disguiseNo": { pt: "Não dá para se disfarçar agora.", en: "You cannot disguise right now.", es: "No puedes disfrazarte ahora." },
    "notice.disguiseOn": { pt: "Disfarçado com a tag [{0}] por 3 minutos.", en: "Disguised with the [{0}] tag for 3 minutes.", es: "Disfrazado con la etiqueta [{0}] por 3 minutos." },
    "notice.infiltrateNo": { pt: "Não dá para infiltrar esse clã agora.", en: "You cannot infiltrate that clan right now.", es: "No puedes infiltrar ese clan ahora." },
    "notice.infiltrateOn": { pt: "Você se infiltrou no clã [{0}]. Ninguém sabe.", en: "You infiltrated the [{0}] clan. Nobody knows.", es: "Te infiltraste en el clan [{0}]. Nadie lo sabe." },
    "notice.unmaskNone": { pt: "Nada suspeito: essa pessoa é confiável (ou não é do clã).", en: "Nothing suspicious: this person is trustworthy (or not in the clan).", es: "Nada sospechoso: esta persona es de confianza (o no es del clan)." },
    "notice.unmaskedYou": { pt: "Você foi desmascarado e expulso do clã!", en: "You were exposed and thrown out of the clan!", es: "¡Te desenmascararon y te expulsaron del clan!" },
    "notice.unmasked": { pt: "🕵 {0} foi desmascarado ({1})! +{2} Aura para quem descobriu.", en: "🕵 {0} was exposed ({1})! +{2} Aura for the finder.", es: "🕵 ¡{0} fue desenmascarado ({1})! +{2} Aura para quien lo descubrió." },
    "notice.what.fake": { pt: "tag falsa", en: "fake tag", es: "etiqueta falsa" },
    "notice.what.spy": { pt: "espião", en: "spy", es: "espía" },
    "notice.betrayNo": { pt: "Só um espião pode trair, e precisa escolher um alvo do clã.", en: "Only a spy can betray, and must pick a clan target.", es: "Solo un espía puede traicionar, y debe elegir un objetivo del clan." },
    "notice.betrayed": { pt: "☠ {0} traiu o clã [{1}]!", en: "☠ {0} betrayed the [{1}] clan!", es: "☠ ¡{0} traicionó al clan [{1}]!" },
    "notice.betrayedKill": { pt: "☠ {0} traiu o clã [{1}] e destruiu o comandante de {2}!", en: "☠ {0} betrayed the [{1}] clan and destroyed {2}'s Commander!", es: "☠ ¡{0} traicionó al clan [{1}] y destruyó al comandante de {2}!" },
    "rec.start": { pt: "🎬 Gravar tela", en: "🎬 Record screen", es: "🎬 Grabar pantalla" },
    "rec.stop": { pt: "⏹ Parar e salvar", en: "⏹ Stop and save", es: "⏹ Parar y guardar" },
    "rec.canvasOnly": { pt: "Este navegador só grava a imagem do jogo: sem painéis e sem som.", en: "This browser can only record the game image: no panels and no sound.", es: "Este navegador solo graba la imagen del juego: sin paneles ni sonido." },
    "rec.saved": { pt: "Gravação salva.", en: "Recording saved.", es: "Grabación guardada." },
    "rec.unsupported": { pt: "Seu navegador não permite gravar a tela do jogo.", en: "Your browser cannot record the game screen.", es: "Tu navegador no puede grabar la pantalla del juego." },
    "daily.title": { pt: "Missão diária", en: "Daily check-in", es: "Misión diaria" },
    "daily.sub": { pt: "Jogue 30 minutos por dia para manter a sequência e liberar pacotes de skins, efeitos de tiro e cores de moita.", en: "Play 30 minutes a day to keep your streak and unlock skin packs, bullet effects and bush colours.", es: "Juega 30 minutos al día para mantener la racha y desbloquear paquetes de skins, efectos de disparo y colores de arbusto." },
    "daily.chipDay": { pt: "dia", en: "day", es: "día" },
    "daily.chipDays": { pt: "dias", en: "days", es: "días" },
    "daily.chipDone": { pt: "meta cumprida", en: "goal done", es: "meta cumplida" },
    "daily.loginHint": { pt: "Entre com sua conta para contar a sequência. O tempo é contado pelo servidor.", en: "Log in to count your streak. Time is counted by the server.", es: "Inicia sesión para contar la racha. El servidor cuenta el tiempo." },
    "daily.doneHint": { pt: "Meta de hoje cumprida. Volte amanhã para continuar a sequência.", en: "Today's goal done. Come back tomorrow to keep your streak.", es: "Meta de hoy cumplida. Vuelve mañana para seguir la racha." },
    "daily.todayHint": { pt: "Hoje: {t} de 30:00 (conta só jogando de verdade, parado não conta)", en: "Today: {t} of 30:00 (only counts while really playing, idle time doesn't)", es: "Hoy: {t} de 30:00 (solo cuenta jugando de verdad, parado no cuenta)" },
    "daily.streakDay": { pt: "dia seguido", en: "day streak", es: "día seguido" },
    "daily.streakDays": { pt: "dias seguidos", en: "day streak", es: "días seguidos" },
    "daily.nextPack": { pt: "Próximo pacote: {name} no dia {day}", en: "Next pack: {name} on day {day}", es: "Siguiente paquete: {name} el día {day}" },
    "daily.allPacks": { pt: "Todos os pacotes liberados", en: "All packs unlocked", es: "Todos los paquetes desbloqueados" },
    "daily.upcoming": { pt: "Próximos prêmios", en: "Upcoming rewards", es: "Próximos premios" },
    "daily.allRewards": { pt: "Todos os prêmios liberados", en: "All rewards unlocked", es: "Todos los premios desbloqueados" },
    "daily.day": { pt: "Dia {n}", en: "Day {n}", es: "Día {n}" },
    "daily.rewardPack": { pt: "Pacote {name}", en: "{name} pack", es: "Paquete {name}" },
    "daily.rewardFx": { pt: "Efeito de tiro {name}", en: "{name} bullet effect", es: "Efecto de disparo {name}" },
    "daily.rewardBush": { pt: "Moitas {name}", en: "{name} bushes", es: "Arbustos {name}" },
    "daily.default": { pt: "Padrão", en: "Default", es: "Predeterminado" },
    "daily.noPack": { pt: "Sem pacote", en: "No pack", es: "Sin paquete" },
    "daily.equipped": { pt: "Equipado", en: "Equipped", es: "Equipado" },
    "daily.equip": { pt: "Equipar", en: "Equip", es: "Equipar" },
    "daily.fxTitle": { pt: "Efeitos de tiro", en: "Bullet effects", es: "Efectos de disparo" },
    "daily.fxSub": { pt: "Todos veem o efeito das suas balas.", en: "Everyone sees your bullets' effect.", es: "Todos ven el efecto de tus balas." },
    "daily.bushTitle": { pt: "Cores das moitas", en: "Bush colours", es: "Colores de los arbustos" },
    "daily.bushSub": { pt: "A cor muda as moitas só na sua tela.", en: "The colour only changes bushes on your screen.", es: "El color solo cambia los arbustos en tu pantalla." },
    "daily.toastDone": { pt: "Meta diária cumprida", en: "Daily goal done", es: "Meta diaria cumplida" },
    "daily.toastStreak": { pt: "Sequência: {n} dias", en: "Streak: {n} days", es: "Racha: {n} días" },
    "daily.toastNew": { pt: "Novo: {names}", en: "New: {names}", es: "Nuevo: {names}" },
    "daily.toastFx": { pt: "efeito {name}", en: "{name} effect", es: "efecto {name}" },
    "daily.toastBush": { pt: "moitas {name}", en: "{name} bushes", es: "arbustos {name}" },
    // victory screen
    "go.t0": { pt: "Recruta", en: "Recruit", es: "Recluta" },
    "go.t1": { pt: "Soldado", en: "Soldier", es: "Soldado" },
    "go.t2": { pt: "Comandante", en: "Commander", es: "Comandante" },
    "go.t3": { pt: "General", en: "General", es: "General" },
    "go.t4": { pt: "Lenda Hex", en: "Hex Legend", es: "Leyenda Hex" },
    "go.kill": { pt: "{n} abate", en: "{n} kill", es: "{n} baja" },
    "go.kills": { pt: "{n} abates", en: "{n} kills", es: "{n} bajas" },
    "go.points": { pt: "{n} pontos", en: "{n} points", es: "{n} puntos" },
    "go.plusPoints": { pt: "pontos", en: "points", es: "puntos" },
    "go.weekend": { pt: "fim de semana x{m}", en: "weekend x{m}", es: "fin de semana x{m}" },
    "go.challenge": { pt: "🎯 {n} desafio(s) concluído(s) (+{b})", en: "🎯 {n} challenge(s) completed (+{b})", es: "🎯 {n} desafío(s) completado(s) (+{b})" },
    "go.inviteBonus": { pt: "🤝 bônus de convite: +{n}", en: "🤝 invite bonus: +{n}", es: "🤝 bono de invitación: +{n}" },
    "go.login": { pt: "Entre com sua conta para manter a sequência diária, ganhar pontos de temporada e cumprir desafios.", en: "Log in to keep your daily streak, earn season points and complete challenges.", es: "Inicia sesión para mantener la racha diaria, ganar puntos de temporada y completar desafíos." },
    "go.streakDone": { pt: "Sequência: {n} dias. Meta de hoje cumprida.", en: "Streak: {n} days. Today's goal done.", es: "Racha: {n} días. Meta de hoy cumplida." },
    "go.streakLeft": { pt: "Sequência: {n} dias · faltam {m} min para a meta de hoje.", en: "Streak: {n} days · {m} min left for today's goal.", es: "Racha: {n} días · faltan {m} min para la meta de hoy." },
    "go.challenge1": { pt: "Desafio: {t}", en: "Challenge: {t}", es: "Desafío: {t}" },
    "go.share": { pt: "Compartilhar", en: "Share", es: "Compartir" },
    "go.shareJoin": { pt: "Jogue em warhex.io", en: "Play at warhex.io", es: "Juega en warhex.io" },
    "go.shareFree": { pt: "jogo .io de estratégia grátis", en: "free .io strategy game", es: "juego .io de estrategia gratis" },
    "go.shareKills": { pt: "Abates", en: "Kills", es: "Bajas" },
    "go.shareScore": { pt: "Pontuação", en: "Score", es: "Puntuación" },
    "go.shareTime": { pt: "Tempo", en: "Time", es: "Tiempo" },
    "go.shareText": { pt: "Fiz {n} pontos no Warhex.io! {url}", en: "I scored {n} points in Warhex.io! {url}", es: "¡Hice {n} puntos en Warhex.io! {url}" },
    "go.shareSaved": { pt: "Imagem salva. Poste nas redes e chame os amigos!", en: "Image saved. Post it and call your friends!", es: "Imagen guardada. ¡Publícala y llama a tus amigos!" },
    "goal.tier": { pt: "faltam {n} pts para {name}", en: "{n} pts to {name}", es: "faltan {n} pts para {name}" },
    // mobile controls
    "mc.move": { pt: "Mandar<br>tropas", en: "Send<br>troops", es: "Enviar<br>tropas" },
    "mc.all": { pt: "Todos", en: "All", es: "Todos" },
    "mc.commander": { pt: "Comandante", en: "Commander", es: "Comandante" },
    "mc.base": { pt: "Base", en: "Base", es: "Base" },
    "mc.retreat": { pt: "Recuar", en: "Retreat", es: "Retirar" },
    // menu tabs
    "tab.play": { pt: "Jogar", en: "Play", es: "Jugar" },
    "tab.account": { pt: "Conta", en: "Account", es: "Cuenta" }
};

export function T (key, vars = {}) {
    const entry = D[key];
    if (!entry) return key;
    const text = entry[lang()] || entry.en || key;
    return text.replace(/\{(\w+)\}/g, (_, n) => `${vars[n] ?? ""}`);
}

// Names of packs, effects, bush colours and seasons
const N = {
    natureza: ["Natureza", "Nature", "Naturaleza"], camuflagem: ["Camuflagem", "Camouflage", "Camuflaje"], deserto: ["Deserto", "Desert", "Desierto"],
    oceano: ["Oceano", "Ocean", "Océano"], neon: ["Neon", "Neon", "Neón"], aco: ["Aço", "Steel", "Acero"], gelo: ["Gelo", "Ice", "Hielo"],
    cobre: ["Cobre", "Copper", "Cobre"], chamas: ["Chamas", "Flames", "Llamas"], sakura: ["Sakura", "Sakura", "Sakura"], dourado: ["Dourado", "Golden", "Dorado"],
    egito: ["Egito", "Egypt", "Egipto"], lava: ["Lava", "Lava", "Lava"], tempestade: ["Tempestade", "Storm", "Tormenta"], toxico: ["Tóxico", "Toxic", "Tóxico"],
    vazio: ["Vazio", "Void", "Vacío"], aurora: ["Aurora", "Aurora", "Aurora"], retro: ["Retrô", "Retro", "Retro"], galaxia: ["Galáxia", "Galaxy", "Galaxia"],
    holografico: ["Holográfico", "Holographic", "Holográfico"],
    faisca: ["Faísca", "Spark", "Chispa"], fogo: ["Fogo", "Fire", "Fuego"], veneno: ["Veneno", "Poison", "Veneno"], arcoiris: ["Arco-íris", "Rainbow", "Arcoíris"],
    estelar: ["Estelar", "Stellar", "Estelar"],
    outono: ["Outono", "Autumn", "Otoño"], neve: ["Neve", "Snow", "Nieve"], cristal: ["Cristal", "Crystal", "Cristal"], noite: ["Noite", "Night", "Noche"]
};
const IDX = { pt: 0, en: 1, es: 2 };
export function nameOf (id, fallback) {
    const row = N[id];
    return row ? row[IDX[lang()]] : fallback;
}

// Season names and tier skin names, by tier image file and season id
const S = {
    "natal-2026": ["Temporada de Natal", "Christmas Season", "Temporada de Navidad"],
    "carnaval-2027": ["Temporada de Carnaval", "Carnival Season", "Temporada de Carnaval"],
    "pascoa-2027": ["Temporada de Páscoa", "Easter Season", "Temporada de Pascua"],
    "junina-2027": ["Temporada Junina", "June Festival Season", "Temporada de Fiestas Juninas"],
    "halloween-2027": ["Temporada de Halloween", "Halloween Season", "Temporada de Halloween"],
    Natal_01: ["Gorro de Natal", "Christmas Hat", "Gorro de Navidad"], Natal_02: ["Floco de Neve", "Snowflake", "Copo de Nieve"],
    Natal_03: ["Presente", "Gift", "Regalo"], Natal_04: ["Papai Noel Hex", "Santa Hex", "Papá Noel Hex"],
    Carnaval_01: ["Confete", "Confetti", "Confeti"], Carnaval_02: ["Máscara", "Mask", "Máscara"], Carnaval_03: ["Samba", "Samba", "Samba"], Carnaval_04: ["Rei Momo Hex", "King Momo Hex", "Rey Momo Hex"],
    Pascoa_01: ["Ovo Colorido", "Colourful Egg", "Huevo de Colores"], Pascoa_02: ["Coelhinho", "Bunny", "Conejito"], Pascoa_03: ["Cenoura", "Carrot", "Zanahoria"], Pascoa_04: ["Coelho Dourado Hex", "Golden Bunny Hex", "Conejo Dorado Hex"],
    Junina_01: ["Bandeirinhas", "Bunting", "Banderines"], Junina_02: ["Fogueira", "Bonfire", "Fogata"], Junina_03: ["Milho", "Corn", "Maíz"], Junina_04: ["Chapéu de Palha Hex", "Straw Hat Hex", "Sombrero de Paja Hex"],
    Halloween_01: ["Abóbora", "Pumpkin", "Calabaza"], Halloween_02: ["Teia", "Web", "Telaraña"], Halloween_03: ["Fantasminha", "Little Ghost", "Fantasmita"], Halloween_04: ["Bruxa Hex", "Witch Hex", "Bruja Hex"]
};
export function seasonName (key, fallback) {
    const row = S[key];
    return row ? row[IDX[lang()]] : fallback;
}

// Redraw callbacks when the player changes the language in the menu
const listeners = [];
export function onLanguageChange (fn) { listeners.push(fn); }
if (typeof document !== "undefined") {
    const hook = () => {
        const sel = document.getElementById("language-select");
        if (!sel || sel.dataset.trHooked) return !!sel;
        sel.dataset.trHooked = "1";
        sel.addEventListener("change", () => setTimeout(() => listeners.forEach((fn) => { try { fn(); } catch {} }), 80));
        return true;
    };
    if (!hook()) {
        const iv = setInterval(() => { if (hook()) clearInterval(iv); }, 500);
        setTimeout(() => clearInterval(iv), 15000);
    }
}
