const fs = require("fs");
const path = require("path");
const { EmbedBuilder } = require("discord.js");
const { supabase } = require("./supabase");

// The supporters wall: one message in the Apoiadores channel that the bot keeps up to date. It lists
// whoever holds the Apoiador role (donors) or the Server Booster role (boosters). People are found
// from the website accounts that linked a Discord plus the approved /doei donations, so nobody who
// donated is missed. Each name is the Discord display name.

const CHANNEL_ID = process.env.SUPPORTERS_CHANNEL_ID || "1565900194636374136";
const STATE_FILE = path.join(__dirname, "..", "data", "apoiadores_wall.json");
const DONATIONS_FILE = path.join(__dirname, "..", "donations_log.json");
const EVERY_MS = 30 * 60 * 1000;
const norm = (text) => String(text || "").normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
const clean = (text) => String(text || "").replace(/[`*_~|>@]/g, "").trim().slice(0, 40) || "?";

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}

async function candidateIds() {
  const ids = new Set();
  readJson(DONATIONS_FILE, []).filter((d) => d.status === "approved" && d.user).forEach((d) => ids.add(String(d.user)));
  try {
    const { data } = await supabase.from("users").select("discord").not("discord->>id", "is", null).limit(1000);
    (data || []).forEach((u) => u.discord?.id && ids.add(String(u.discord.id)));
  } catch (error) {
    console.warn("[wall] supabase:", error.message);
  }
  return [...ids];
}

async function updateWall(client) {
  const guild = client.guilds.cache.first();
  if (!guild) return;
  const channel = await client.channels.fetch(CHANNEL_ID).catch(() => null);
  if (!channel || typeof channel.send !== "function") return;

  const donors = [];
  const boosters = [];
  for (const id of await candidateIds()) {
    let member = null;
    try { member = await guild.members.fetch(id); } catch { continue; }
    const names = member.roles.cache.map((r) => norm(r.name));
    if (names.some((n) => n.includes("apoiador"))) donors.push(clean(member.displayName));
    else if (names.some((n) => n.includes("booster"))) boosters.push(clean(member.displayName));
    await new Promise((r) => setTimeout(r, 300));
  }
  donors.sort((a, b) => a.localeCompare(b));
  boosters.sort((a, b) => a.localeCompare(b));

  const list = (arr, icon) => (arr.length ? arr.map((n) => `${icon} ${n}`).join("\n").slice(0, 1000) : "—");
  const embed = new EmbedBuilder()
    .setColor(0xf5a623)
    .setTitle("🏆 Mural dos Apoiadores · Supporters wall · Muro de apoyadores")
    .setDescription("Obrigado por manter o Warhex.io vivo! · Thank you for keeping Warhex.io alive! · ¡Gracias por mantener vivo Warhex.io!")
    .addFields(
      { name: `💝 Apoiadores · Supporters (${donors.length})`, value: list(donors, "💝") },
      { name: `🚀 Boosters (${boosters.length})`, value: list(boosters, "🚀") }
    )
    .setFooter({ text: "Quer ficar fora da lista? Fale com a equipe. · Want off the list? Ask the team." })
    .setTimestamp();

  const state = readJson(STATE_FILE, {});
  let message = null;
  if (state.messageId) message = await channel.messages.fetch(state.messageId).catch(() => null);
  if (message) await message.edit({ embeds: [embed] });
  else {
    const sent = await channel.send({ embeds: [embed] });
    fs.writeFileSync(STATE_FILE, JSON.stringify({ messageId: sent.id }));
  }
}

function startApoiadoresWall(client) {
  if (String(process.env.BOT_SUPPORTERS_WALL || "on").toLowerCase() === "off") return;
  const run = () => updateWall(client).catch((error) => console.warn("[wall] failed:", error.message));
  setTimeout(run, 30000);
  setInterval(run, EVERY_MS);
  console.log("[wall] supporters wall refreshes every 30 min.");
}

module.exports = { startApoiadoresWall, updateWall };
