// Local-first progression + personal bests. Pure helpers plus tiny localStorage
// wrappers; every read/write is guarded so a blocked or corrupt storage never throws.
// Shape is account-ready: {xp, level} can later be merged with server data.

const PROGRESS_KEY = "warhex_progress_v1";
const STATS_KEY = "warhex_stats_v1";
const MAX_MATCH_XP = 3000;

function readJson (key) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch (error) {
        return null;
    }
}

function writeJson (key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {}
}

const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
};

// XP needed to go from `level` to `level + 1`.
export function xpForLevel (level) {
    const n = Math.max(1, Math.floor(num(level, 1)));
    return Math.round(100 * Math.pow(n, 1.3));
}

export function xpForMatch ({ score = 0, kills = 0, timeMs = 0 } = {}) {
    const minutes = Math.floor(num(timeMs) / 60000);
    const xp = Math.floor(num(score) / 100) + Math.floor(num(kills)) * 10 + minutes * 5;
    return Math.max(0, Math.min(MAX_MATCH_XP, xp));
}

export function getProgress () {
    const saved = readJson(PROGRESS_KEY) || {};
    const level = Math.max(1, Math.floor(num(saved.level, 1)));
    const xp = Math.floor(num(saved.xp, 0));
    return { level, xp, needed: xpForLevel(level) };
}

// Adds XP, rolls levels over, persists and reports what changed.
export function addXp (amount) {
    const gained = Math.max(0, Math.floor(num(amount)));
    const before = getProgress();
    let { level, xp } = before;
    xp += gained;
    let needed = xpForLevel(level);
    while (xp >= needed && level < 999) {
        xp -= needed;
        level += 1;
        needed = xpForLevel(level);
    }
    writeJson(PROGRESS_KEY, { xp, level });
    return { gained, level, xp, needed, previousLevel: before.level, leveledUp: level > before.level };
}

export function getStats () {
    const saved = readJson(STATS_KEY) || {};
    return {
        bestScore: num(saved.bestScore),
        bestKills: num(saved.bestKills),
        bestTimeMs: num(saved.bestTimeMs),
        totalMatches: num(saved.totalMatches),
        totalKills: num(saved.totalKills)
    };
}

// Records a finished match; returns whether each personal best was beaten.
export function recordMatch ({ score = 0, kills = 0, timeMs = 0 } = {}) {
    const prev = getStats();
    const s = Math.floor(num(score));
    const k = Math.floor(num(kills));
    const t = Math.floor(num(timeMs));
    const next = {
        bestScore: Math.max(prev.bestScore, s),
        bestKills: Math.max(prev.bestKills, k),
        bestTimeMs: Math.max(prev.bestTimeMs, t),
        totalMatches: prev.totalMatches + 1,
        totalKills: prev.totalKills + k
    };
    writeJson(STATS_KEY, next);
    return {
        stats: next,
        previousBestScore: prev.bestScore,
        newScoreRecord: s > 0 && s > prev.bestScore,
        pointsToRecord: Math.max(0, prev.bestScore - s)
    };
}
