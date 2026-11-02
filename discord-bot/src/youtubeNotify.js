const fs = require("fs");
const path = require("path");
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const { notifyMention } = require("./notifyRoles");

// Announces new videos of the Warhex YouTube channel in a Discord channel, in PT / EN / ES,
// with link buttons for the video and the game. Uses the public RSS feed (no API key).
//
// Env:
//   YOUTUBE_CHANNEL         channel id (UC...), @handle or channel URL
//   YOUTUBE_NOTIFY_CHANNEL_ID  Discord channel that receives the notice
//   YOUTUBE_NOTIFY=on       turns the watcher on (anything else = off)

const STATE_FILE = path.join(__dirname, "..", "yt_notify_state.json");
const POLL_MS = 5 * 60 * 1000;
const GAME_URL = process.env.WARHEX_PUBLIC_URL || "https://warhex.io";
const UA = { "User-Agent": "Mozilla/5.0 (compatible; WarhexBot/1.0)" };

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return { seeded: false, seen: [] };
  }
}

function saveState(state) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch (error) {
    console.error("[YouTube] could not save state:", error.message);
  }
}

async function resolveChannelId(raw) {
  const value = String(raw || "").trim();
  if (!value) return null;
  const direct = value.match(/UC[\w-]{22}/);
  if (direct) return direct[0];
  let url = value;
  if (value.startsWith("@")) url = `https://www.youtube.com/${value}`;
  else if (!/^https?:\/\//i.test(value)) url = `https://www.youtube.com/@${value}`;
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`channel page ${res.status}`);
  const html = await res.text();
  const found = html.match(/"channelId":"(UC[\w-]{22})"/) || html.match(/channel_id=(UC[\w-]{22})/);
  return found ? found[1] : null;
}

function decodeXml(text) {
  return String(text || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

// The RSS feed can lag behind by an hour or more (Shorts especially). Reading the channel tabs
// catches a new upload within one poll; titles come from the oEmbed endpoint.
async function fetchTabVideos(handleOrId, known) {
  const base = String(handleOrId).startsWith("UC") ? `https://www.youtube.com/channel/${handleOrId}` : `https://www.youtube.com/${String(handleOrId).startsWith("@") ? handleOrId : "@" + handleOrId}`;
  const found = [];
  for (const tab of ["videos", "shorts"]) {
    try {
      const res = await fetch(`${base}/${tab}`, { headers: { ...UA, "Accept-Language": "pt-BR,pt;q=0.9" } });
      if (!res.ok) continue;
      const html = await res.text();
      const ids = [...new Set([...html.matchAll(/"videoId":"([\w-]{11})"/g)].map((m) => m[1]))].slice(0, 5);
      for (const id of ids) if (!known.has(id) && !found.some((v) => v.id === id)) found.push({ id, title: "", url: `https://www.youtube.com/watch?v=${id}` });
    } catch (error) {
      /* the tab scrape is only a faster second source */
    }
  }
  for (const video of found) {
    try {
      const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(video.url)}&format=json`, { headers: UA });
      if (r.ok) video.title = (await r.json()).title || "";
    } catch (error) { /* title stays empty */ }
  }
  return found;
}

async function fetchVideos(channelId) {
  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, { headers: UA });
  if (!res.ok) throw new Error(`feed ${res.status}`);
  const xml = await res.text();
  const videos = [];
  for (const entry of xml.split("<entry>").slice(1)) {
    const id = (entry.match(/<yt:videoId>([^<]+)</) || [])[1];
    const title = decodeXml((entry.match(/<title>([^<]*)</) || [])[1]);
    if (id) videos.push({ id, title, url: `https://www.youtube.com/watch?v=${id}` });
  }
  return videos; // newest first
}

function buildNotice(video, mention = { content: "", allowedMentions: { parse: [] } }) {
  const embed = new EmbedBuilder()
    .setColor(0x8f6bff)
    .setTitle(video.title || "Warhex.io")
    .setURL(video.url)
    .setDescription(
      [
        "🇧🇷 **Vídeo novo no canal!** Derrube os 3 chefes do mundo e suba no ranking global. Deixe o like e comente o que achou.",
        "🇺🇸 **New video!** Beat the 3 world bosses and climb the global rank. Like and comment what you think.",
        "🇪🇸 **¡Nuevo video!** Derrota a los 3 jefes del mundo y sube en el ranking global. Dale like y comenta."
      ].join("\n\n")
    )
    .setImage(`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`)
    .setFooter({ text: "Warhex.io · warhex.io" });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Assistir · Watch · Ver").setURL(video.url),
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Jogar · Play · Jugar").setURL(GAME_URL)
  );
  return { ...mention, embeds: [embed], components: [row] };
}

async function postVideoNotice(client, discordChannelId, video) {
  const channel = await client.channels.fetch(discordChannelId);
  if (!channel || !channel.isTextBased()) throw new Error("notice channel not found or not text");
  const mention = await notifyMention(channel.guild, "videos");
  return channel.send(buildNotice(video, mention));
}

function startYouTubeNotify(client) {
  if (String(process.env.YOUTUBE_NOTIFY || "").toLowerCase() !== "on") {
    console.log("[YouTube] notices OFF (set YOUTUBE_NOTIFY=on)");
    return;
  }
  const discordChannelId = process.env.YOUTUBE_NOTIFY_CHANNEL_ID;
  if (!discordChannelId || !process.env.YOUTUBE_CHANNEL) {
    console.log("[YouTube] notices need YOUTUBE_CHANNEL and YOUTUBE_NOTIFY_CHANNEL_ID");
    return;
  }

  let channelId = null;
  const tick = async () => {
    try {
      if (!channelId) channelId = await resolveChannelId(process.env.YOUTUBE_CHANNEL);
      if (!channelId) throw new Error("channel id not found");
      const videos = await fetchVideos(channelId);
      const state = loadState();
      if (state.seeded) {
        const known = new Set([...videos.map((v) => v.id), ...state.seen]);
        const extra = await fetchTabVideos(process.env.YOUTUBE_CHANNEL || channelId, known);
        videos.unshift(...extra);
      }
      if (!state.seeded) {
        // First run: remember what already exists so old videos are not announced.
        state.seen = videos.map((v) => v.id);
        state.seeded = true;
        saveState(state);
        console.log(`[YouTube] watching ${channelId}, ${videos.length} existing videos ignored`);
        return;
      }
      const fresh = videos.filter((v) => !state.seen.includes(v.id)).reverse(); // oldest first
      for (const video of fresh) {
        await postVideoNotice(client, discordChannelId, video);
        state.seen.push(video.id);
        saveState(state);
        console.log(`[YouTube] announced ${video.id}`);
      }
    } catch (error) {
      console.error("[YouTube] check failed:", error.message);
    }
  };
  tick();
  setInterval(tick, POLL_MS);
}

module.exports = { startYouTubeNotify, postVideoNotice, resolveChannelId, fetchVideos, fetchTabVideos };
