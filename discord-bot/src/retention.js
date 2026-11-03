const fs = require("fs");
const path = require("path");
const { supabase } = require("./supabase");
const { buildCard, BRAND } = require("./templates");

// Two jobs that bring people back (mode BOT_RETENTION: "on" sends, "dry" only logs, anything else is off):
//  1) Streak reminder: in the evening (BRT) people who opted in with /avisos-dm and have a live daily streak that is
//     not done today get ONE DM ("your N day streak ends at midnight"). One DM per person per day, slow queue.
//  2) Boss Sunday: a card in the notices channel on Saturday night ("tomorrow") and on Sunday morning ("today").

const ROOT = path.join(__dirname, "..");
const DM_STATE = path.join(ROOT, "dm_state.json");
const REMIND_STATE = path.join(ROOT, "streak_reminder_state.json");
const EVENT_STATE = path.join(ROOT, "event_posts_state.json");
const GAME = "https://warhex.io";
const EVERY_MS = 30 * 60 * 1000;
const MAX_PER_RUN = 40;
const GAP_MS = 6000;
const DEFAULT_EVENTS_CHANNEL = "1566111779766145055"; // Avisos

const BRT = -3 * 60 * 60 * 1000;
const brt = (d = new Date()) => new Date(d.getTime() + BRT); // read with getUTC* methods
const dayKey = (b) => b.toISOString().slice(0, 10);

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}
function writeJson(file, value) {
  try {
    fs.writeFileSync(file, JSON.stringify(value, null, 2));
  } catch (error) {
    console.warn("[retention] could not save", path.basename(file), error.message);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const REMINDER = {
  pt: (n) => `# 🔥 Sua sequência de ${n} dias vence hoje\nVocê ainda não cumpriu a meta de hoje no **Warhex.io**. Jogue **30 minutos** antes da meia-noite (horário de Brasília) para não perder os ${n} dias e seus prêmios.\n\n-# Para parar de receber estes avisos use /avisos-dm sair`,
  en: (n) => `# 🔥 Your ${n}-day streak ends today\nYou have not met today's goal in **Warhex.io** yet. Play **30 minutes** before midnight (Brasilia time) to keep your ${n} days and rewards.\n\n-# To stop these messages use /avisos-dm leave`,
  es: (n) => `# 🔥 Tu racha de ${n} días termina hoy\nAún no cumpliste la meta de hoy en **Warhex.io**. Juega **30 minutos** antes de la medianoche (hora de Brasilia) para no perder tus ${n} días y premios.\n\n-# Para dejar de recibir estos avisos usa /avisos-dm salir`
};

async function runStreakReminders(client, dryRun) {
  const now = brt();
  const hour = now.getUTCHours() + now.getUTCMinutes() / 60;
  if (hour < 20 || hour > 23.5) return;
  const today = dayKey(now);
  const yesterday = dayKey(brt(new Date(Date.now() - 24 * 3600 * 1000)));

  const sentState = readJson(REMIND_STATE, { day: "", sent: {} });
  if (sentState.day !== today) {
    sentState.day = today;
    sentState.sent = {};
  }
  const dm = readJson(DM_STATE, { users: {} }).users || {};

  const { data: rows, error } = await supabase.from("daily_streak").select("progress_user_id,state").limit(2000);
  if (error) throw error;
  const alive = (rows || []).filter((r) => r.state && r.state.last === yesterday && Number(r.state.streak) >= 2);
  if (!alive.length) return;
  const { data: users, error: uerr } = await supabase.from("users").select("id,discord").in("id", alive.map((r) => r.progress_user_id));
  if (uerr) throw uerr;
  const discordOf = new Map((users || []).filter((u) => u.discord && u.discord.id).map((u) => [u.id, String(u.discord.id)]));

  let sent = 0;
  for (const row of alive) {
    if (sent >= MAX_PER_RUN) break;
    const did = discordOf.get(row.progress_user_id);
    const opt = did && dm[did];
    if (!did || !opt || !opt.on || opt.closed || sentState.sent[did]) continue;
    const lang = REMINDER[opt.lang] ? opt.lang : "pt";
    const n = Number(row.state.streak);
    console.log(`[retention] streak reminder -> ${did} (${n} days)${dryRun ? " [dry]" : ""}`);
    if (!dryRun) {
      try {
        const user = await client.users.fetch(did);
        await user.send(buildCard({
          accent: BRAND.gold,
          parts: [{ text: REMINDER[lang](n) }, { buttons: [{ label: "Jogar · Play · Jugar", emoji: "🎮", url: GAME }] }]
        }));
        sentState.sent[did] = true;
        sent += 1;
        writeJson(REMIND_STATE, sentState);
        await sleep(GAP_MS);
      } catch (e) {
        if (e && e.code === 50007) {
          sentState.sent[did] = true; // DMs closed: do not try again today
        } else {
          console.warn("[retention] DM failed:", e.message || e);
        }
      }
    } else {
      sentState.sent[did] = true;
    }
  }
  if (!dryRun) writeJson(REMIND_STATE, sentState);
}

const EVENT_TEXT = {
  saturday: `# 🐉 Amanhã é o Domingo do Chefe!\nNo domingo, **todos os prêmios de chefe valem em dobro**: pontos de chefe para o golpe e para a ajuda. Combine com o seu clã e junte a galera.\n\n-# Jogo .io de estratégia grátis · Projeto independente`,
  sunday: `# 🐉 Hoje é o Domingo do Chefe!\n**Pontos de chefe em dobro** o dia todo. Derrube o GLACIUS, o SOLARIS e o PYROS, junte o seu clã e ajude quem bate no chefe.\n\n-# Jogo .io de estratégia grátis · Projeto independente`
};

async function runEventPosts(client, dryRun) {
  const now = brt();
  const dow = now.getUTCDay(); // 0 = Sunday
  const hour = now.getUTCHours();
  let kind = null;
  if (dow === 6 && hour >= 20) kind = "saturday";
  else if (dow === 0 && hour >= 10) kind = "sunday";
  if (!kind) return;
  const key = `${kind}-${dayKey(now)}`;
  const state = readJson(EVENT_STATE, {});
  if (state[key]) return;
  console.log(`[retention] boss sunday post (${kind})${dryRun ? " [dry]" : ""}`);
  if (dryRun) return;
  const id = String(process.env.EVENTS_CHANNEL_ID || DEFAULT_EVENTS_CHANNEL).trim();
  const channel = await client.channels.fetch(id);
  await channel.send(buildCard({
    accent: BRAND.red,
    parts: [{ text: EVENT_TEXT[kind] }, { sep: true }, { buttons: [{ label: "Jogar · Play · Jugar", emoji: "🎮", url: GAME }] }]
  }));
  state[key] = Date.now();
  writeJson(EVENT_STATE, state);
}

function startRetention(client, mode) {
  const normalized = String(mode || "").toLowerCase();
  if (normalized !== "on" && normalized !== "dry") {
    console.log("[retention] OFF (set BOT_RETENTION=on to enable, or dry to only log).");
    return;
  }
  const dryRun = normalized === "dry";
  const run = async () => {
    for (const job of [runStreakReminders, runEventPosts]) {
      try {
        await job(client, dryRun);
      } catch (error) {
        console.warn(`[retention] ${job.name} failed:`, error.message || error);
      }
    }
  };
  console.log(`[retention] ${dryRun ? "DRY RUN" : "ON"}, checking every ${EVERY_MS / 60000} min.`);
  setTimeout(run, 40000);
  setInterval(run, EVERY_MS);
}

module.exports = { startRetention, runStreakReminders, runEventPosts };
