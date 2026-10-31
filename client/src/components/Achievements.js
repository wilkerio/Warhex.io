// Achievements: long-term goals with a one-time XP reward each.
// Local only (localStorage), account-ready like Progression. Every read/write is guarded.

const ACH_KEY = "warhex_achievements_v1";

// metric: what feeds it. mode: "sum" accumulates, "max" keeps the best value.
export const ACHIEVEMENTS = [
    { id: "builds50", metric: "builds", target: 50, xp: 30 },
    { id: "builds300", metric: "builds", target: 300, xp: 80 },
    { id: "turrets25", metric: "turrets", target: 25, xp: 40 },
    { id: "kills1", metric: "kills", target: 1, xp: 20 },
    { id: "kills25", metric: "kills", target: 25, xp: 60 },
    { id: "kills100", metric: "kills", target: 100, xp: 120 },
    { id: "time5", metric: "timeMin", target: 5, xp: 40 },
    { id: "time15", metric: "timeMin", target: 15, xp: 100 },
    { id: "score5k", metric: "score", target: 5000, xp: 40 },
    { id: "score20k", metric: "score", target: 20000, xp: 100 },
    { id: "matches10", metric: "matches", target: 10, xp: 40 },
    { id: "boss1", metric: "bossKills", target: 1, xp: 100 },
    { id: "bossAssist", metric: "bossAssists", target: 1, xp: 60 },
    { id: "boss3", metric: "bossTypes", target: 3, xp: 200 }
];

const MAX_METRICS = new Set(["timeMin", "score", "bossTypes"]);
export const BOSS_KINDS = ["GLACIUS", "SOLARIS", "PYROS"];

function blank () {
    return { progress: {}, done: {}, bosses: [] };
}

function read () {
    try {
        const raw = JSON.parse(localStorage.getItem(ACH_KEY) || "null");
        if (raw && typeof raw === "object") {
            return {
                progress: raw.progress && typeof raw.progress === "object" ? raw.progress : {},
                done: raw.done && typeof raw.done === "object" ? raw.done : {},
                bosses: Array.isArray(raw.bosses) ? raw.bosses.filter((b) => BOSS_KINDS.includes(b)) : []
            };
        }
    } catch (error) {}
    return blank();
}

function write (state) {
    try {
        localStorage.setItem(ACH_KEY, JSON.stringify(state));
    } catch (error) {}
}

export function getAchievements () {
    const state = read();
    return ACHIEVEMENTS.map((a) => ({
        ...a,
        progress: Math.min(a.target, Number(state.progress[a.metric]) || 0),
        done: Boolean(state.done[a.id])
    }));
}

export function countAchievementsDone () {
    const state = read();
    return ACHIEVEMENTS.filter((a) => state.done[a.id]).length;
}

// Reports a metric. Returns the achievements completed by this call (each only once, ever).
export function reportAchievement (metric, value) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) return [];
    const state = read();
    const current = Number(state.progress[metric]) || 0;
    state.progress[metric] = MAX_METRICS.has(metric) ? Math.max(current, amount) : current + amount;
    const completed = [];
    ACHIEVEMENTS.forEach((a) => {
        if (a.metric === metric && !state.done[a.id] && state.progress[metric] >= a.target) {
            state.done[a.id] = true;
            completed.push({ ...a });
        }
    });
    write(state);
    return completed;
}

// A world boss fell to the player: counts the kill and the distinct bosses beaten.
export function reportBossKill (kind) {
    const completed = reportAchievement("bossKills", 1);
    if (BOSS_KINDS.includes(kind)) {
        const state = read();
        if (!state.bosses.includes(kind)) {
            state.bosses.push(kind);
            write(state);
        }
        completed.push(...reportAchievement("bossTypes", read().bosses.length));
    }
    return completed;
}

// Rank title shown next to the XP bar. Returns the language key suffix for a level.
export function titleKeyForLevel (level) {
    const n = Math.max(1, Math.floor(Number(level) || 1));
    if (n >= 35) return "legend";
    if (n >= 25) return "warlord";
    if (n >= 15) return "commander";
    if (n >= 10) return "tactician";
    if (n >= 5) return "builder";
    return "recruit";
}
