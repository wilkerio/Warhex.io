const { supabase, normalizeUserStats } = require("../supabase");
const { buildCard, BRAND } = require("../templates");
const { formatScore, formatPlaytime } = require("../utils/format");

// Public player profile in Discord: /perfil [jogador]. Looks the player up by the Discord
// account linked on the website; nothing is shown for people who did not link one.

const GAME = "https://warhex.io";
const MAX_LEVEL = 40;
const ACHIEVEMENT_TOTAL = 14; // keep in sync with client/src/components/Achievements.js

const data = {
  name: "perfil",
  name_localizations: { "en-US": "profile", "es-ES": "perfil" },
  description: "Mostra o perfil público de um jogador do Warhex.io",
  description_localizations: {
    "en-US": "Shows a Warhex.io player's public profile",
    "es-ES": "Muestra el perfil público de un jugador de Warhex.io"
  },
  options: [
    {
      type: 6,
      name: "jogador",
      name_localizations: { "en-US": "player", "es-ES": "jugador" },
      description: "Quem você quer ver (padrão: você)",
      description_localizations: { "en-US": "Who to look up (default: you)", "es-ES": "A quién ver (por defecto: tú)" },
      required: false
    }
  ]
};

const T = {
  pt: {
    notLinked: "{name} ainda não vinculou o Discord no Warhex.io, então não há perfil para mostrar.",
    notLinkedSelf: "Você ainda não vinculou o Discord no Warhex.io. Entre no jogo com o Discord e jogue uma partida para criar o seu perfil.",
    level: "Nível", rank: "Rank global", score: "Melhor pontuação", kills: "Kills", playtime: "Tempo de jogo",
    bosses: "Chefes derrubados", ach: "Conquistas", slayer: "BOSS SLAYER ativo", none: "sem posição", play: "Jogar",
    titles: { recruit: "Recruta", builder: "Construtor", tactician: "Estrategista", commander: "Comandante", warlord: "Senhor da Guerra", legend: "Lenda" },
    error: "Não consegui buscar o perfil agora. Tente de novo em instantes."
  },
  en: {
    notLinked: "{name} has not linked Discord on Warhex.io yet, so there is no profile to show.",
    notLinkedSelf: "You have not linked Discord on Warhex.io yet. Sign in to the game with Discord and play a match to create your profile.",
    level: "Level", rank: "Global rank", score: "Best score", kills: "Kills", playtime: "Playtime",
    bosses: "Bosses defeated", ach: "Achievements", slayer: "BOSS SLAYER active", none: "unranked", play: "Play",
    titles: { recruit: "Recruit", builder: "Builder", tactician: "Tactician", commander: "Commander", warlord: "Warlord", legend: "Legend" },
    error: "Could not load the profile right now. Try again in a moment."
  },
  es: {
    notLinked: "{name} aún no vinculó Discord en Warhex.io, así que no hay perfil que mostrar.",
    notLinkedSelf: "Aún no vinculaste Discord en Warhex.io. Entra al juego con Discord y juega una partida para crear tu perfil.",
    level: "Nivel", rank: "Ranking global", score: "Mejor puntuación", kills: "Bajas", playtime: "Tiempo de juego",
    bosses: "Jefes derrotados", ach: "Logros", slayer: "BOSS SLAYER activo", none: "sin posición", play: "Jugar",
    titles: { recruit: "Recluta", builder: "Constructor", tactician: "Estratega", commander: "Comandante", warlord: "Señor de la Guerra", legend: "Leyenda" },
    error: "No pude cargar el perfil ahora. Inténtalo de nuevo en un momento."
  }
};

function pickLang(locale) {
  const l = String(locale || "").toLowerCase();
  if (l.startsWith("pt")) return "pt";
  if (l.startsWith("es")) return "es";
  return "en";
}

function titleKey(level) {
  if (level >= 35) return "legend";
  if (level >= 25) return "warlord";
  if (level >= 15) return "commander";
  if (level >= 10) return "tactician";
  if (level >= 5) return "builder";
  return "recruit";
}

const requiredXp = (level) => Math.round(50 * Math.pow(level, 1.1)); // same formula as the game client

function bar(pct, size = 12) {
  const filled = Math.max(0, Math.min(size, Math.round(pct * size)));
  return "▰".repeat(filled) + "▱".repeat(size - filled);
}

async function loadProfile(discordId) {
  const { data: rows, error } = await supabase
    .from("users")
    .select("id,nickname,discord,progression,statistics")
    .filter("discord->>id", "eq", discordId)
    .limit(1);
  if (error) throw error;
  const row = rows && rows[0];
  if (!row) return null;

  const stats = normalizeUserStats(row);
  const level = Math.max(1, Math.min(MAX_LEVEL, Number(row.progression?.level) || 1));
  const xp = Math.max(0, Number(row.progression?.xp) || 0);

  // Global position: same ordering as the rank command and the rank roles (players with score > 0).
  let position = null;
  if (stats.highscore > 0) {
    const { data: all } = await supabase.from("users").select("id,nickname,statistics").limit(1000);
    const ranked = (all || [])
      .map(normalizeUserStats)
      .filter((u) => u.highscore > 0)
      .sort((a, b) => (b.highscore - a.highscore) || (b.kills - a.kills) || (b.playtime - a.playtime));
    const idx = ranked.findIndex((u) => u.id === row.id);
    if (idx >= 0) position = idx + 1;
  }

  let bossKills = 0;
  let slayerActive = false;
  const { data: boss } = await supabase
    .from("boss_progress")
    .select("boss_kills,slayer_until")
    .eq("progress_user_id", row.id)
    .limit(1);
  if (boss && boss[0]) {
    bossKills = Number(boss[0].boss_kills) || 0;
    slayerActive = boss[0].slayer_until ? new Date(boss[0].slayer_until).getTime() > Date.now() : false;
  }

  let achievements = 0;
  const { data: ach } = await supabase
    .from("user_achievements")
    .select("done")
    .eq("progress_user_id", row.id)
    .limit(1);
  if (ach && ach[0] && Array.isArray(ach[0].done)) achievements = ach[0].done.length;

  return {
    achievements,
    name: row.nickname || stats.displayName,
    level,
    xp,
    needed: level < MAX_LEVEL ? requiredXp(level) : 0,
    stats,
    position,
    bossKills,
    slayerActive
  };
}

async function execute(interaction) {
  const lang = pickLang(interaction.locale);
  const t = T[lang];
  await interaction.deferReply();
  try {
    const target = interaction.options.getUser("jogador") || interaction.user;
    const profile = await loadProfile(target.id);
    if (!profile) {
      const self = target.id === interaction.user.id;
      await interaction.editReply({ content: self ? t.notLinkedSelf : t.notLinked.replace("{name}", target.username) });
      return;
    }

    const title = t.titles[titleKey(profile.level)];
    const xpLine = profile.needed
      ? `${bar(profile.xp / profile.needed)}  ${profile.xp}/${profile.needed} XP`
      : `${bar(1)}  MAX`;
    const rankText = profile.position ? `#${profile.position}` : t.none;
    const lines = [
      `# 👤 ${profile.name}`,
      `-# <@${target.id}> · ${t.rank}: **${rankText}**`,
      `**${t.level} ${profile.level} · ${title}**`,
      xpLine,
      "",
      `🏆 ${t.score}: **${formatScore(profile.stats.highscore)}**`,
      `⚔️ ${t.kills}: **${profile.stats.kills}**`,
      `⏱️ ${t.playtime}: **${formatPlaytime(profile.stats.playtime)}**`,
      `🐉 ${t.bosses}: **${profile.bossKills}**${profile.slayerActive ? `  ·  ☠ ${t.slayer}` : ""}`,
      `🏅 ${t.ach}: **${Math.min(ACHIEVEMENT_TOTAL, profile.achievements)}/${ACHIEVEMENT_TOTAL}**`
    ].join("\n");

    const avatar = target.displayAvatarURL({ extension: "png", size: 256 });
    const card = buildCard({
      accent: profile.slayerActive ? BRAND.cyan : BRAND.purple,
      parts: [
        { section: lines, thumb: avatar },
        { sep: "small" },
        { buttons: [{ label: t.play, emoji: "🎮", url: GAME }] }
      ]
    });
    await interaction.editReply({ ...card, allowedMentions: { parse: [] } });
  } catch (error) {
    console.error("perfil failed:", error);
    await interaction.editReply({ content: t.error }).catch(() => {});
  }
}

module.exports = { data, execute };
