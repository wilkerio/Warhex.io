const fs = require("fs");
const path = require("path");
const { buildCard, BRAND } = require("./templates");

// Welcome card sent in DM when someone joins the server. Needs the Server Members intent
// (BOT_ENABLE_GUILD_MEMBERS_INTENT=true + the toggle in the Developer Portal).

const GAME_URL = "https://warhex.io";
const BANNER = path.join(__dirname, "..", "assets", "welcome_banner.png");
const SENT_FILE = path.join(__dirname, "..", "data", "welcome_dm_sent.json");

// Channel ids of the official server
const CH = {
  announcements: "1453392052854194259",
  howTo: "1460729887131439387",
  rules: "1455007462930382858",
  ideas: "1455004969991143434",
  bugs: "1475683251103334582"
};
const m = (id) => `<#${id}>`;

function texts() {
  const pt = `# 👋 Bem-vindo(a) ao Warhex.io!
Você acaba de entrar no servidor oficial do **Warhex.io**, jogo .io de estratégia grátis de base e defesa, **independente** (sem afiliação ao bloble.io) 🚀

**Aqui você pode:**
🎮 Acompanhar novidades e atualizações
🧪 Participar de testes (Alpha/Beta)
🐞 Reportar bugs e sugerir melhorias
💬 Conversar com a comunidade e com os devs

👉 Comece por ${m(CH.announcements)} para ficar por dentro de tudo
👉 Aprenda em ${m(CH.howTo)} e leia as ${m(CH.rules)}
👉 Use ${m(CH.ideas)} ou ${m(CH.bugs)} para ajudar no desenvolvimento

Sua participação é muito importante para a evolução do jogo 💙
Qualquer dúvida, é só chamar a equipe. **Bom jogo e boa jornada! 🚀🔥**`;

  const en = `### 🇺🇸 Welcome to Warhex.io!
You just joined the official server of **Warhex.io**, a free **independent** .io base-and-defense strategy game (not affiliated with bloble.io) 🚀
Stay updated with news, join Alpha/Beta tests, report bugs, suggest improvements and chat with the community and the devs. Start with ${m(CH.announcements)}, learn in ${m(CH.howTo)}, read the ${m(CH.rules)} and use ${m(CH.ideas)} or ${m(CH.bugs)} to help development. Your participation matters a lot 💙 If you have any questions, just contact the team. **Enjoy the game and have a great journey! 🚀🔥**`;

  const es = `### 🇪🇸 ¡Bienvenido(a) a Warhex.io!
Acabas de unirte al servidor oficial de **Warhex.io**, juego .io de estrategia gratis de base y defensa, **independiente** (sin afiliación con bloble.io) 🚀
Mantente al día con las novedades, participa en pruebas Alpha/Beta, reporta errores, sugiere mejoras y habla con la comunidad y los desarrolladores. Empieza por ${m(CH.announcements)}, aprende en ${m(CH.howTo)}, lee las ${m(CH.rules)} y usa ${m(CH.ideas)} o ${m(CH.bugs)} para ayudar con el desarrollo. Tu participación es muy importante 💙 Si tienes alguna duda, contacta al equipo. **¡Disfruta del juego y que tengas una gran aventura! 🚀🔥**`;

  return { pt, en, es };
}

function buildWelcomeCard(guildId) {
  const { pt, en, es } = texts();
  const link = (id) => `https://discord.com/channels/${guildId}/${id}`;
  return buildCard({
    accent: BRAND.purple,
    files: [{ path: BANNER, name: "welcome.png" }],
    parts: [
      { image: "welcome.png" },
      { text: pt },
      { sep: true },
      { text: en },
      { text: es },
      { sep: true },
      {
        buttons: [
          { label: "Jogar · Play · Jugar", emoji: "🎮", url: GAME_URL },
          { label: "Como jogar", emoji: "📘", url: link(CH.howTo) },
          { label: "Anúncios", emoji: "📢", url: link(CH.announcements) }
        ]
      }
    ]
  });
}

function readSent() {
  try {
    return new Set(JSON.parse(fs.readFileSync(SENT_FILE, "utf8")));
  } catch {
    return new Set();
  }
}

function markSent(id) {
  const set = readSent();
  set.add(id);
  try {
    fs.writeFileSync(SENT_FILE, JSON.stringify([...set]));
  } catch {}
}

// Sends the welcome DM once per person (rejoining does not repeat it). DMs closed = skipped quietly.
async function sendWelcomeDm(member) {
  if (!member || member.user?.bot) return { ok: false, reason: "bot" };
  if (readSent().has(member.id)) return { ok: false, reason: "already_sent" };
  try {
    await member.send(buildWelcomeCard(member.guild.id));
    markSent(member.id);
    return { ok: true };
  } catch (error) {
    // Code 50007 = the member has DMs from server members turned off
    console.log(`[Welcome DM] not delivered to ${member.id}: ${error.code || error.message}`);
    markSent(member.id);
    return { ok: false, reason: "dm_closed" };
  }
}

module.exports = { sendWelcomeDm, buildWelcomeCard };
