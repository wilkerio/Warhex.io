const http = require("http");
const { EmbedBuilder } = require("discord.js");

// In-game feedback. The load balancer (same machine, 127.0.0.1 only) forwards what players write in the
// game's Feedback box and this posts it, as the bot, to the right channel: suggestions and praise go to
// Sugestões, bug reports go to Reportar-Erros. No webhook or extra secret is needed: the bot already has the token.

const PORT = Number(process.env.FEEDBACK_PORT || 8790);
const SUGGESTION_CHANNEL_ID = process.env.FEEDBACK_SUGGESTION_CHANNEL_ID || "1455004969991143434";
const BUG_CHANNEL_ID = process.env.FEEDBACK_BUG_CHANNEL_ID || "1475683251103334582";

const KINDS = {
  sugestao: { channel: SUGGESTION_CHANNEL_ID, title: "💡 Nova sugestão · New suggestion", color: 0x4da3ff },
  bug: { channel: BUG_CHANNEL_ID, title: "🐞 Novo bug · New bug report", color: 0xff5d5d },
  elogio: { channel: SUGGESTION_CHANNEL_ID, title: "💛 Novo elogio · New praise", color: 0xffc857 }
};

function startFeedbackServer(client) {
  if (String(process.env.BOT_FEEDBACK || "on").toLowerCase() === "off") return;
  const server = http.createServer((req, res) => {
    if (req.method !== "POST" || req.url !== "/feedback") {
      res.writeHead(404).end();
      return;
    }
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 8192) req.destroy();
    });
    req.on("end", async () => {
      try {
        const body = JSON.parse(raw);
        const kind = KINDS[body.type] || KINDS.sugestao;
        const text = String(body.text || "").trim().slice(0, 1000);
        const nick = String(body.nick || "anônimo").replace(/[\r\n`*_~|>@]/g, "").trim().slice(0, 32) || "anônimo";
        const lang = ["pt", "es", "en"].includes(body.lang) ? body.lang : "en";
        if (text.length < 5) {
          res.writeHead(400).end();
          return;
        }
        const channel = await client.channels.fetch(kind.channel);
        const embed = new EmbedBuilder()
          .setTitle(kind.title)
          .setDescription(text)
          .setColor(kind.color)
          .addFields({ name: "Jogador", value: nick, inline: true }, { name: "Idioma", value: lang, inline: true })
          .setFooter({ text: "warhex.io" });
        const message = { embeds: [embed], allowedMentions: { parse: [] } };
        if (typeof channel.send === "function") {
          await channel.send(message);
        } else {
          // Forum channel: every feedback becomes its own post (the name is the first words of the text)
          const name = `${kind.title.split(" · ")[0]} ${text.replace(/\s+/g, " ")}`.slice(0, 95);
          const tags = channel.availableTags?.length && channel.flags?.has?.("RequireTag") ? [channel.availableTags[0].id] : undefined;
          await channel.threads.create({ name, message, appliedTags: tags });
        }
        res.writeHead(200).end("ok");
      } catch (error) {
        console.warn("[feedback] could not post:", error.message);
        res.writeHead(502).end();
      }
    });
  });
  server.on("error", (error) => console.warn("[feedback] server error:", error.message));
  server.listen(PORT, "127.0.0.1", () => console.log(`[feedback] listening on 127.0.0.1:${PORT}`));
}

module.exports = { startFeedbackServer };
