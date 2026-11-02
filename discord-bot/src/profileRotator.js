const { ActivityType } = require("discord.js");

// Keeps the bot profile alive: the status line rotates every few minutes and the "About me"
// (application description) rotates a few times a day, in Portuguese, English and Spanish.
// No launch date on purpose; the bloble.io line says it is an independent project.

const STATUS_EVERY_MS = 5 * 60 * 1000;
const BIO_EVERY_MS = 6 * 60 * 60 * 1000;

const SITE = "warhex.io";
const INVITE = "discord.gg/CsVHA7R7Vx";
const YOUTUBE = "https://www.youtube.com/@Warhexio";

const STATUSES = [
  { type: ActivityType.Playing, text: "Warhex.io · warhex.io" },
  { type: ActivityType.Streaming, text: "Warhex.io no YouTube", url: YOUTUBE },
  { type: ActivityType.Watching, text: "os chefes do mundo 🐉" },
  { type: ActivityType.Playing, text: "Warhex.io · grátis no navegador" },
  { type: ActivityType.Competing, text: "o ranking global 🏆" },
  { type: ActivityType.Playing, text: "Warhex.io · discord.gg/CsVHA7R7Vx" },
  { type: ActivityType.Watching, text: "31 easter eggs escondidos 🥚" },
  { type: ActivityType.Playing, text: "Construa. Defenda. Conquiste." },
  { type: ActivityType.Competing, text: "caça aos easter eggs 🥚" },
  { type: ActivityType.Playing, text: "alternativa ao bloble.io" },
  { type: ActivityType.Playing, text: "Warhex.io · juego io gratis" }
];

// The profile card only shows the first ~100 characters, so every bio opens with the links.
const LINKS = `🎮 ${SITE} · 💬 ${INVITE}`;
const BIOS = [
  `${LINKS}
🛡️ Jogo .io de estratégia grátis no navegador. Construa sua base, defenda, enfrente 3 chefes do mundo e suba no ranking global.`,
  `${LINKS}
🥚 Tem 31 easter eggs escondidos no Warhex.io. Ninguém achou todos! Cada achado novo é anunciado em Avisos.`,
  `${LINKS}
🇺🇸 Free .io strategy game in your browser: build, defend and fight world bosses. Fan of base-and-defense games like bloble.io? Independent project, not affiliated.`,
  `${LINKS}
🇪🇸 Juego io de estrategia gratis en el navegador. Construye tu base, derrota a 3 jefes del mundo y sube en el ranking. Proyecto independiente.`,
  `${LINKS}
🏆 Top 1 a Top 10 do ranking ganham cargo exclusivo no Discord. Vincule sua conta no site e entre na disputa.`
];

let statusIndex = Math.floor(Math.random() * STATUSES.length);
let bioIndex = 0;
let statusTimer = null;
let bioTimer = null;

function setStatus(client) {
  const item = STATUSES[statusIndex % STATUSES.length];
  statusIndex += 1;
  try {
    client.user.setPresence({
      status: "online",
      activities: [item.url ? { name: item.text, type: item.type, url: item.url } : { name: item.text, type: item.type }]
    });
  } catch (error) {
    console.error("[Profile] could not set the status:", error.message);
  }
}

async function setBio(client) {
  const text = BIOS[bioIndex % BIOS.length].slice(0, 400);
  bioIndex += 1;
  try {
    if (!client.application) return;
    await client.application.edit({ description: text });
  } catch (error) {
    console.error("[Profile] could not set the bio:", error.message);
  }
}

function startProfileRotator(client) {
  if (String(process.env.BOT_PROFILE_ROTATE || "on").toLowerCase() === "off") return;
  clearInterval(statusTimer);
  clearInterval(bioTimer);
  setStatus(client);
  statusTimer = setInterval(() => setStatus(client), STATUS_EVERY_MS);
  // The bio call is rate limited, so it only starts after a pause and then runs a few times a day
  setTimeout(() => {
    setBio(client);
    bioTimer = setInterval(() => setBio(client), BIO_EVERY_MS);
  }, 60 * 1000);
  console.log("[Profile] rotating the status every 5 min and the bio every 6 h.");
}

module.exports = { startProfileRotator, STATUSES, BIOS };
