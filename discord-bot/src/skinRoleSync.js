const { supabase } = require("./supabase");

// Gives and takes the reward skins from the Discord roles:
//   Assinante  -> Aurora, Obsidian, Prism, Tempest, Royal
//   Apoiador   -> all ten (Sakura, Abyss, Synthwave, Emerald, Halo + the Assinante five)
//   Booster    -> all ten (the role Discord gives to whoever boosts the server)
//   Owner      -> all ten
// It reads the website accounts that linked a Discord (users.discord.id), checks the roles each
// one holds in the server and keeps the user_skins rows in step (only rows this sync created, marked
// unlock_method "role:..."; hand-made rows such as "admin" are never touched).

const PACKS = {
  assinante: ["Aurora", "Obsidian", "Prism", "Tempest", "Royal"],
  apoiador: ["Sakura", "Abyss", "Synthwave", "Emerald", "Halo"]
};
const PACK_IDS = { Aurora: 161, Obsidian: 162, Prism: 163, Tempest: 164, Royal: 165, Sakura: 166, Abyss: 167, Synthwave: 168, Emerald: 169, Halo: 170 };
const EVERY_MS = 10 * 60 * 1000;
const SPACING_MS = 400;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let timer = null;

function norm(text) {
  return String(text || "")
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .toLowerCase();
}

// Role name -> which packs it unlocks
function packsForRoleName(name) {
  const n = norm(name);
  const out = new Set();
  if (n.includes("assinante")) PACKS.assinante.forEach((s) => out.add(s));
  if (n.includes("apoiador")) [...PACKS.assinante, ...PACKS.apoiador].forEach((s) => out.add(s));
  if (n.includes("booster")) [...PACKS.assinante, ...PACKS.apoiador].forEach((s) => out.add(s));
  if (n === "owner") [...PACKS.assinante, ...PACKS.apoiador].forEach((s) => out.add(s));
  return out;
}

async function syncOnce(guild) {
  const { data: users, error } = await supabase.from("users").select("id,discord,skins").not("discord->>id", "is", null).limit(500);
  if (error) throw error;
  const { data: existing, error: e2 } = await supabase.from("user_skins").select("user_id,skin_name,unlock_method").in("skin_name", [...PACKS.assinante, ...PACKS.apoiador]);
  if (e2) throw e2;
  const rowsByUser = new Map();
  (existing || []).forEach((r) => {
    if (!rowsByUser.has(r.user_id)) rowsByUser.set(r.user_id, []);
    rowsByUser.get(r.user_id).push(r);
  });

  let granted = 0, revoked = 0;
  for (const u of users || []) {
    const discordId = String(u.discord?.id || "");
    if (!discordId) continue;
    let member = null;
    try {
      member = await guild.members.fetch(discordId);
    } catch {
      member = null; // not in the server
    }
    const wanted = new Set();
    if (member) member.roles.cache.forEach((role) => packsForRoleName(role.name).forEach((s) => wanted.add(s)));
    const have = rowsByUser.get(u.id) || [];
    const haveNames = new Set(have.map((r) => r.skin_name));

    const toAdd = [...wanted].filter((s) => !haveNames.has(s));
    if (toAdd.length) {
      const { error: ie } = await supabase.from("user_skins").insert(toAdd.map((skin_name) => ({ user_id: u.id, skin_name, unlock_method: "role" })));
      if (!ie) granted += toAdd.length;
      else console.warn("[skin roles] insert failed:", ie.message);
    }
    const toRemove = have.filter((r) => String(r.unlock_method).startsWith("role") && !wanted.has(r.skin_name)).map((r) => r.skin_name);
    if (toRemove.length) {
      const { error: de } = await supabase.from("user_skins").delete().eq("user_id", u.id).in("skin_name", toRemove).like("unlock_method", "role%");
      if (!de) revoked += toRemove.length;
      else console.warn("[skin roles] delete failed:", de.message);
    }
    // The game reads users.skins.unlocked when the player logs in, so keep the pack ids there too
    try {
      const skins = u.skins && typeof u.skins === "object" ? u.skins : {};
      const base = (Array.isArray(skins.unlocked) ? skins.unlocked : [0]).filter((id) => id < 161 || id > 170);
      const packIds = [...wanted].map((n) => PACK_IDS[n]).filter(Boolean).sort((a, b) => a - b);
      const next = [...base, ...packIds];
      const current = Array.isArray(skins.unlocked) ? skins.unlocked : [0];
      if (JSON.stringify(next) !== JSON.stringify(current)) {
        const { error: ue } = await supabase.from("users").update({ skins: { ...skins, unlocked: next } }).eq("id", u.id);
        if (ue) console.warn("[skin roles] users.skins update failed:", ue.message);
      }
    } catch (error) {
      console.warn("[skin roles] users.skins sync failed:", error.message);
    }
    await sleep(SPACING_MS);
  }
  if (granted || revoked) console.log(`[skin roles] +${granted} granted, -${revoked} revoked`);
}

function startSkinRoleSync(client) {
  if (String(process.env.BOT_SKIN_ROLES || "on").toLowerCase() === "off") return;
  const run = async () => {
    try {
      const guild = await client.guilds.fetch(process.env.DISCORD_GUILD_ID || require("./config").config.guildId);
      await syncOnce(guild);
    } catch (error) {
      console.warn("[skin roles] sync failed:", error.message);
    }
  };
  clearInterval(timer);
  setTimeout(run, 20 * 1000);
  timer = setInterval(run, EVERY_MS);
  console.log("[skin roles] syncing reward skins from roles every 10 min.");
}

module.exports = { startSkinRoleSync, syncOnce, packsForRoleName };
