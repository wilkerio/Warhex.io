// Daily missions: 3 per local day, picked deterministically from a pool by date.
// Local only (localStorage). All functions degrade silently when storage fails.

const MISSIONS_KEY = "warhex_missions_v1";
export const MISSION_BONUS_XP = 40;

// kind: how progress is tracked.
//  sum -> accumulates across the day, max -> best single value of the day
const POOL = [
    { type: "build", kind: "sum", targets: [10, 15, 20] },
    { type: "kills", kind: "sum", targets: [2, 3, 5] },
    { type: "time", kind: "max", targets: [3, 5, 8] }, // minutes alive in one match
    { type: "score", kind: "max", targets: [2000, 4000, 6000] },
    { type: "turret", kind: "sum", targets: [3, 4, 6] }
];

function localDateKey (date = new Date()) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function hashString (text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function generate (dateKey) {
    let seed = hashString(dateKey) || 1;
    const rand = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    const pool = POOL.slice();
    const list = [];
    for (let i = 0; i < 3 && pool.length; i += 1) {
        const def = pool.splice(Math.floor(rand() * pool.length), 1)[0];
        const target = def.targets[Math.floor(rand() * def.targets.length)];
        list.push({ id: `${dateKey}-${def.type}`, type: def.type, kind: def.kind, target, progress: 0, done: false });
    }
    return { date: dateKey, list };
}

function save (state) {
    try {
        localStorage.setItem(MISSIONS_KEY, JSON.stringify(state));
    } catch (error) {}
}

export function getMissions () {
    const today = localDateKey();
    let state = null;
    try {
        state = JSON.parse(localStorage.getItem(MISSIONS_KEY) || "null");
    } catch (error) {
        state = null;
    }
    const valid = state && state.date === today && Array.isArray(state.list) && state.list.length > 0
        && state.list.every((m) => m && typeof m.type === "string" && Number.isFinite(Number(m.target)));
    if (valid) return state;
    state = generate(today);
    save(state);
    return state;
}

// Reports progress for a mission type. Returns the missions completed by this call.
export function reportMission (type, value) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) return [];
    const state = getMissions();
    const completed = [];
    let changed = false;
    state.list.forEach((mission) => {
        if (mission.type !== type || mission.done) return;
        const before = mission.progress;
        mission.progress = mission.kind === "max"
            ? Math.max(mission.progress, amount)
            : mission.progress + amount;
        if (mission.progress >= mission.target) {
            mission.progress = mission.target;
            mission.done = true;
            completed.push({ ...mission });
        }
        if (mission.progress !== before) changed = true;
    });
    if (changed) save(state);
    return completed;
}

export function countCompleted (state = getMissions()) {
    return state.list.filter((m) => m.done).length;
}
