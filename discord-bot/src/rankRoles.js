const fs = require("fs");
const path = require("path");
const { supabase } = require("./supabase");
const { config } = require("./config");

// Discord role for each global rank, position 1 first. Positions 11+ get no role.
const RANK_ROLE_IDS = [
  "1476601671915278367", // Top 1 Global
  "1476601783219519629", // Top 2 Global
  "1476602128016478258", // Top 3 Global
  "1476601787204108368", // Top 4 Mundial
  "1476602785129828454", // Top 5 Elite
  "1476603475419729972", // Top 6 Supremo
  "1476603784300990727", // Top 7 Lendario
  "1476603998449569862", // Top 8 Master
  "1476605042076418128", // Top 9 Internacional
  "1476605204312100914"  // Top 10 Global
];

const SYNC_INTERVAL_MS = 5 * 60 * 1000;
const STATE_FILE = path.resolve(process.cwd(), "rank_roles_state.json");

function loadState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveState(state) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch (error) {
    console.warn("[rank roles] could not save state:", error.message);
  }
}

// Players with a linked Discord account, best first (same order as /rank global).
async function fetchLinkedPlayers() {
  const { data, error } = await supabase
    .from("users")
    .select("id,nickname,highscore,total_kills,playtime,discord")
    .not("discord->>id", "is", null)
    .gt("highscore", 0) // nobody ranks with zero points
    .order("highscore", { ascending: false, nullsFirst: false })
    .order("total_kills", { ascending: false, nullsFirst: false })
    .order("playtime", { ascending: false, nullsFirst: false })
    .limit(60);
  if (error) throw error;
  return (data || []).map((row) => ({
    name: String(row.nickname || "Unknown"),
    score: Number(row.highscore) || 0,
    discordId: String(row.discord.id)
  }));
}

// The ranking only counts players who are linked AND inside the server, so no rank role stays empty.
async function fetchRankedPlayers(guild) {
  const linked = await fetchLinkedPlayers();
  const ranked = [];
  for (const player of linked) {
    if (ranked.length >= RANK_ROLE_IDS.length) break;
    try {
      await guild.members.fetch(player.discordId);
    } catch {
      continue; // linked but not in the server
    }
    ranked.push({ ...player, position: ranked.length + 1 });
  }
  return ranked;
}

// Gives each top-10 player the role of their position and takes back roles that moved or were lost.
// dryRun only reports what it would do.
async function syncRankRoles(client, { dryRun = false } = {}) {
  const guild = await client.guilds.fetch(config.guildId);
  const players = await fetchRankedPlayers(guild);
  const state = loadState(); // roleId -> discord id that holds it, as set by this bot
  const plan = [];

  const desired = new Map(); // roleId -> discord id
  players.forEach((player) => {
    if (player.discordId) desired.set(RANK_ROLE_IDS[player.position - 1], player.discordId);
  });

  // 1) take back roles from whoever no longer deserves them
  for (const roleId of RANK_ROLE_IDS) {
    const holder = state[roleId];
    if (holder && holder !== desired.get(roleId)) {
      plan.push({ action: "remove", roleId, memberId: holder });
    }
  }
  // 2) give roles to the current top players (and drop any other rank role they carry)
  for (const [roleId, memberId] of desired) {
    plan.push({ action: "add", roleId, memberId });
  }

  const report = [];
  for (const step of plan) {
    let member;
    try {
      member = await guild.members.fetch(step.memberId);
    } catch {
      report.push(`${step.action} skipped (not in server): ${step.memberId}`);
      if (step.action === "remove") delete state[step.roleId];
      continue;
    }
    const roleName = guild.roles.cache.get(step.roleId)?.name || step.roleId;
    if (step.action === "remove") {
      if (member.roles.cache.has(step.roleId)) {
        report.push(`- ${roleName} from ${member.user.username}`);
        if (!dryRun) await member.roles.remove(step.roleId, "Warhex rank changed");
      }
      if (!dryRun) delete state[step.roleId];
    } else {
      const stale = RANK_ROLE_IDS.filter((id) => id !== step.roleId && member.roles.cache.has(id));
      for (const id of stale) {
        report.push(`- ${guild.roles.cache.get(id)?.name || id} from ${member.user.username}`);
        if (!dryRun) await member.roles.remove(id, "Warhex rank changed");
      }
      if (!member.roles.cache.has(step.roleId)) {
        report.push(`+ ${roleName} to ${member.user.username}`);
        if (!dryRun) await member.roles.add(step.roleId, "Warhex rank updated");
      }
      if (!dryRun) state[step.roleId] = step.memberId;
    }
  }
  if (!dryRun) saveState(state);

  const ranking = players.map((p) => `${p.position}. ${p.name} (${p.score})`);
  return { ranking, changes: report };
}

// mode: "on" applies changes every 5 minutes, "dry" only logs them, anything else does nothing.
function startRankRoleSync(client, mode) {
  const normalized = String(mode || "").toLowerCase();
  if (normalized !== "on" && normalized !== "dry") {
    console.log("[rank roles] OFF (set BOT_RANK_ROLES=on to enable, or dry to only log).");
    return;
  }
  const dryRun = normalized === "dry";
  const run = async () => {
    try {
      const result = await syncRankRoles(client, { dryRun });
      console.log(`[rank roles] ${dryRun ? "dry run" : "synced"}: ${result.changes.length} change(s)`);
      result.changes.forEach((line) => console.log(`[rank roles]   ${line}`));
    } catch (error) {
      console.warn("[rank roles] sync failed:", error.message);
    }
  };
  console.log(`[rank roles] ${dryRun ? "DRY RUN" : "ON"}, checking every ${SYNC_INTERVAL_MS / 60000} min.`);
  setTimeout(run, 15000);
  setInterval(run, SYNC_INTERVAL_MS);
}

module.exports = { syncRankRoles, startRankRoleSync, RANK_ROLE_IDS };
