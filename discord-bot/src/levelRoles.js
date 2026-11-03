const fs = require("fs");
const path = require("path");
const { supabase } = require("./supabase");
const { config } = require("./config");
const { buildCard, BRAND } = require("./templates");

// Roles by account level for players that linked Discord: Recruta, Soldado, Comandante, General, Lenda Hex.
// The bot creates the roles when they do not exist, keeps each linked member in the right one, and tells
// the server when someone reaches a high rank ("um General está chegando", "Fulano virou Lenda Hex").
// Mode (BOT_LEVEL_ROLES): "on" applies and announces, "dry" only logs, anything else is off.

const TIERS = [
  { key: "recruta", name: "Recruta", min: 1, color: 0x8a93a6, icon: "🪖" },
  { key: "soldado", name: "Soldado", min: 10, color: 0x4d8dff, icon: "🛡️" },
  { key: "comandante", name: "Comandante", min: 20, color: 0x57f287, icon: "⚔️" },
  { key: "general", name: "General", min: 30, color: 0xffc857, icon: "🎖️" },
  { key: "lenda", name: "Lenda Hex", min: 40, color: 0x8f6bff, icon: "👑" }
];
const ANNOUNCE_FROM = 2; // index of the first tier that is announced (Comandante)
const SYNC_INTERVAL_MS = 5 * 60 * 1000;
const STATE_FILE = path.resolve(process.cwd(), "level_roles_state.json");

function loadState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function saveState(state) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch (error) {
    console.warn("[level roles] could not save state:", error.message);
  }
}

function tierIndexFor(level) {
  let idx = 0;
  TIERS.forEach((t, i) => { if (level >= t.min) idx = i; });
  return idx;
}

async function ensureRoles(guild, state, dryRun) {
  for (const tier of TIERS) {
    let role = state.roles[tier.key] ? guild.roles.cache.get(state.roles[tier.key]) : null;
    if (!role) role = guild.roles.cache.find((r) => r.name === tier.name);
    if (!role && !dryRun) {
      role = await guild.roles.create({ name: tier.name, color: tier.color, mentionable: false, reason: "Warhex level role" });
      console.log(`[level roles] created role ${tier.name}`);
    }
    if (role) state.roles[tier.key] = role.id;
  }
}

async function fetchLinkedLevels() {
  const { data, error } = await supabase
    .from("users")
    .select("id,nickname,discord,progression")
    .not("discord->>id", "is", null)
    .limit(1000);
  if (error) throw error;
  return (data || []).map((row) => ({
    name: String(row.nickname || "Jogador").slice(0, 24),
    discordId: String(row.discord.id),
    level: Math.max(1, Math.floor(Number(row.progression && row.progression.level) || 1))
  }));
}

async function findAnnounceChannel(guild) {
  const configured = String(process.env.LEVEL_ANNOUNCE_CHANNEL_ID || "").trim();
  if (configured) {
    const byId = await guild.channels.fetch(configured).catch(() => null);
    if (byId && byId.isTextBased()) return byId;
  }
  const all = await guild.channels.fetch();
  const norm = (v) => String(v || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return all.find((c) => c && c.isTextBased() && !c.isThread() && /chat-geral|general-chat/.test(norm(c.name))) || null;
}

async function announce(channel, text, tier) {
  const payload = buildCard({ accent: tier.color || BRAND.purple, parts: [{ text }] });
  await channel.send(payload);
}

async function syncLevelRoles(client, { dryRun = false } = {}) {
  const guild = await client.guilds.fetch(config.guildId);
  await guild.roles.fetch();
  const saved = loadState();
  const firstRun = !saved; // the first pass only records who is where, no announcements
  const state = saved || { roles: {}, members: {} };
  if (!state.roles) state.roles = {};
  if (!state.members) state.members = {};
  await ensureRoles(guild, state, dryRun);

  const players = await fetchLinkedLevels();
  const channel = firstRun ? null : await findAnnounceChannel(guild);
  const report = [];
  const tierRoleIds = TIERS.map((t) => state.roles[t.key]).filter(Boolean);

  for (const p of players) {
    const idx = tierIndexFor(p.level);
    const mem = state.members[p.discordId] || { tier: -1, warned: -1 };
    let member = null;
    try {
      member = await guild.members.fetch(p.discordId);
    } catch {
      continue; // linked but not in the server
    }

    const roleId = state.roles[TIERS[idx].key];
    const hasIt = roleId && member.roles.cache.has(roleId);
    if (roleId && (!hasIt || mem.tier !== idx)) {
      const stale = tierRoleIds.filter((id) => id !== roleId && member.roles.cache.has(id));
      report.push(`${member.user.username}: ${TIERS[idx].name} (level ${p.level})`);
      if (!dryRun) {
        for (const id of stale) await member.roles.remove(id, "Warhex level changed");
        if (!hasIt) await member.roles.add(roleId, "Warhex level role");
      }
    }

    // Announcements: reached a high rank, or one level away from it
    if (!dryRun && channel && mem.tier >= 0) {
      if (idx > mem.tier && idx >= ANNOUNCE_FROM) {
        const t = TIERS[idx];
        const text = idx === TIERS.length - 1
          ? `# ${t.icon} Uma Lenda Hex nasceu!\n<@${p.discordId}> (**${p.name}**) chegou ao nível **${p.level}** e virou **${t.name}**. Quem será o próximo?`
          : `# ${t.icon} Novo ${t.name}!\n<@${p.discordId}> (**${p.name}**) chegou ao nível **${p.level}** e agora é **${t.name}** no Warhex.io.`;
        await announce(channel, text, t).catch((e) => console.warn("[level roles] announce failed:", e.message));
      } else {
        const nextIdx = idx + 1;
        const next = TIERS[nextIdx];
        if (next && nextIdx >= ANNOUNCE_FROM && p.level === next.min - 1 && mem.warned < nextIdx) {
          const text = `# ${next.icon} ${next.name} a caminho...\n**${p.name}** está a **1 nível** de virar **${next.name}** no Warhex.io. Fique de olho!`;
          await announce(channel, text, next).catch((e) => console.warn("[level roles] announce failed:", e.message));
          mem.warned = nextIdx;
        }
      }
    }
    mem.tier = idx;
    state.members[p.discordId] = mem;
  }
  if (!dryRun) saveState(state);
  return { changes: report, firstRun };
}

function startLevelRoles(client, mode) {
  const normalized = String(mode || "").toLowerCase();
  if (normalized !== "on" && normalized !== "dry") {
    console.log("[level roles] OFF (set BOT_LEVEL_ROLES=on to enable, or dry to only log).");
    return;
  }
  const dryRun = normalized === "dry";
  const run = async () => {
    try {
      const result = await syncLevelRoles(client, { dryRun });
      console.log(`[level roles] ${dryRun ? "dry run" : "synced"}${result.firstRun ? " (first pass, no announcements)" : ""}: ${result.changes.length} change(s)`);
      result.changes.slice(0, 20).forEach((line) => console.log(`[level roles]   ${line}`));
    } catch (error) {
      console.warn("[level roles] sync failed:", error.message);
    }
  };
  console.log(`[level roles] ${dryRun ? "DRY RUN" : "ON"}, checking every ${SYNC_INTERVAL_MS / 60000} min.`);
  setTimeout(run, 25000);
  setInterval(run, SYNC_INTERVAL_MS);
}

module.exports = { syncLevelRoles, startLevelRoles, TIERS };
