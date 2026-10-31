const fs = require("fs");
const path = require("path");
const { EmbedBuilder } = require("discord.js");

// Reminds the team to /bump the server on Disboard every 2 hours.
// A bot cannot run another bot's slash command, so this only watches for the DISBOARD
// confirmation and posts a reminder when the cooldown is over. State survives restarts.

const DISBOARD_ID = "302050872383242240";
const COOLDOWN_MS = 2 * 60 * 60 * 1000;
const STATE_FILE = path.join(__dirname, "..", "bump_state.json");
let timer = null;

function load() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return null;
  }
}

function save(state) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state));
  } catch (error) {
    console.error("[Bump] could not save state:", error.message);
  }
}

async function remind(client, channelId) {
  try {
    const channel = await client.channels.fetch(channelId);
    const embed = new EmbedBuilder()
      .setColor(0x8f6bff)
      .setTitle("⏰ Hora do /bump!")
      .setDescription(
        "🇧🇷 Já passaram 2 horas. Digite **/bump** para o servidor subir na lista do Disboard.\n" +
          "🇺🇸 2 hours have passed. Type **/bump** to push the server up on Disboard.\n" +
          "🇪🇸 Pasaron 2 horas. Escribe **/bump** para subir el servidor en Disboard."
      );
    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
  } catch (error) {
    console.error("[Bump] reminder failed:", error.message);
  }
  save({ channelId, dueAt: 0 });
}

function schedule(client, channelId, dueAt) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => remind(client, channelId), Math.max(1000, dueAt - Date.now()));
}

function isBumpDone(message) {
  if (message.author?.id !== DISBOARD_ID) return false;
  const cmd = message.interactionMetadata?.name || message.interaction?.commandName || "";
  if (String(cmd).toLowerCase().includes("bump")) return true;
  const text = (message.embeds || []).map((e) => `${e.title || ""} ${e.description || ""}`).join(" ").toLowerCase();
  return /bump (done|feito|realizado|hecho)|bump efetuado/.test(text);
}

function startBumpReminder(client) {
  const state = load();
  if (state && state.dueAt) schedule(client, state.channelId, state.dueAt);
  client.on("messageCreate", (message) => {
    if (!message.guild || !isBumpDone(message)) return;
    const dueAt = Date.now() + COOLDOWN_MS;
    save({ channelId: message.channelId, dueAt });
    schedule(client, message.channelId, dueAt);
    console.log(`[Bump] bump seen, reminder at ${new Date(dueAt).toISOString()}`);
  });
  console.log("[Bump] reminder ON");
}

module.exports = { startBumpReminder, isBumpDone };
