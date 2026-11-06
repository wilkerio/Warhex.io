const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require("discord.js");
const { fetchGlobalTop, fetchPlayerPosition } = require("../supabase");
const { formatScore, formatPlaytime } = require("../utils/format");
const { config } = require("../config");

const data = {
  name: "rank",
  description: "Mostra o Top 10 atual ou global",
  options: [
    {
      type: 3,
      name: "modo",
      description: "Ranking atual (ao vivo) ou global",
      required: false,
      choices: [
        { name: "Atual", value: "atual" },
        { name: "Global", value: "global" }
      ]
    }
  ]
};

async function fetchLiveTopFromStatusEndpoint() {
  if (!config.gameStatusUrl) throw new Error("missing_status_endpoint");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(config.gameStatusUrl, { signal: controller.signal });
    if (!response.ok) throw new Error(`status_http_${response.status}`);
    const json = await response.json();

    const raw = Array.isArray(json?.leaderboard) ? json.leaderboard : [];
    const top = raw
      .map((entry) => ({
        displayName: String(entry.name || entry.nickname || entry.username || "Unknown"),
        highscore: Number(entry.score ?? entry.highscore ?? 0) || 0,
        playtime: Number(entry.playtime ?? 0) || 0,
        kills: Number(entry.kills ?? entry.total_kills ?? 0) || 0
      }))
      .sort((a, b) => b.highscore - a.highscore)
      .slice(0, 10);

    if (!top.length) throw new Error("live_leaderboard_unavailable");
    return top;
  } finally {
    clearTimeout(timeout);
  }
}

function shortName(value, max = 14) {
  const str = String(value || "Unknown");
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
}

// Positions 4+ go in a compact table (the podium already shows 1-3)
function buildRankingTable(rest, startAt) {
  if (!rest.length) return "";
  const rows = rest.map((u, i) => {
    const pos = String(startAt + i).padStart(2, " ");
    const name = shortName(u.displayName, 14).padEnd(14, " ");
    const score = formatScore(u.highscore).padStart(6, " ");
    const kills = String(u.kills).padStart(5, " ");
    return `${pos} ${name} ${score} ${kills}`;
  });

  return [
    "```",
    " # Jogador         Score Kills",
    ...rows,
    "```"
  ].join("\n");
}

function buildPodium(top) {
  const medals = ["🥇", "🥈", "🥉"];
  return top.slice(0, 3).map((u, i) =>
    `${medals[i]} **${shortName(u.displayName, 22)}**\n┗ \`${formatScore(u.highscore)}\` pts  ·  \`${u.kills}\` kills  ·  ${formatPlaytime(u.playtime)}`
  ).join("\n");
}

async function execute(interaction) {
  const mode = interaction.options.getString("modo") || "atual";
  await interaction.deferReply();

  try {
    let top = [];
    let titleSuffix = "Ranking global";
    let notice = null;

    if (mode === "atual") {
      try {
        top = await fetchLiveTopFromStatusEndpoint();
        titleSuffix = "Top ao vivo";
      } catch (error) {
        console.warn("/rank atual indisponivel, fallback para global:", error.message);
        top = await fetchGlobalTop(10);
        titleSuffix = "Ranking global";
        notice = "O top ao vivo não está disponível agora, então mostramos o ranking global.";
      }
    } else {
      top = await fetchGlobalTop(10);
    }

    if (!top.length) {
      await interaction.editReply(mode === "atual"
        ? "Nao consegui obter o top atual agora."
        : "Nenhum jogador encontrado no ranking global ainda.");
      return;
    }

    const totalScore = top.reduce((sum, p) => sum + (Number(p.highscore) || 0), 0);
    const totalKills = top.reduce((sum, p) => sum + (Number(p.kills) || 0), 0);

    const embed = new EmbedBuilder()
      .setColor(0x8f6bff)
      .setTitle(`🏆 ${config.brandName} · ${titleSuffix}`)
      .setDescription([
        notice ? `*${notice}*\n` : null,
        buildPodium(top),
        top.length > 3 ? `\n${buildRankingTable(top.slice(3), 4)}` : null
      ].filter(Boolean).join("\n"))
      .addFields(
        { name: "Jogadores", value: String(top.length), inline: true },
        { name: "Score do top", value: formatScore(totalScore), inline: true },
        { name: "Kills do top", value: String(totalKills), inline: true }
      )
      .setFooter({ text: mode === "atual" ? "warhex.io · rode /rank de novo para atualizar" : "warhex.io · ranking global por conta" })
      .setTimestamp();

    // Own position for whoever linked their Discord account in the game.
    try {
      const callerId = interaction?.user?.id || interaction?.member?.user?.id;
      const me = await fetchPlayerPosition(callerId);
      if (me) {
        embed.addFields({
          name: "Sua posição",
          value: me.position
            ? `#${me.position} · ${shortName(me.name, 18)} · ${formatScore(me.score)} pts`
            : `${shortName(me.name, 18)} · ainda sem pontuação`,
          inline: false
        });
      } else if (callerId) {
        embed.addFields({ name: "Sua posição", value: "Conecte sua conta do Discord no jogo (Account → Discord) para aparecer aqui.", inline: false });
      }
    } catch (error) {
      console.warn("/rank: own position unavailable:", error.message);
    }

    const avatar = interaction?.client?.user?.displayAvatarURL?.();
    if (avatar) embed.setThumbnail(avatar);

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Jogar Warhex.io").setURL("https://warhex.io")
    );
    await interaction.editReply({ embeds: [embed], components: [row] });
  } catch (error) {
    console.error("/rank error:", error);
    await interaction.editReply("Erro ao buscar o ranking.");
  }
}

module.exports = { data, execute };
