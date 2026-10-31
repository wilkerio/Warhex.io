// First-steps goals for brand-new players: three small building goals with a clear XP reward.
// Local only (localStorage), shown once per browser until finished or dismissed.
// Every read/write is guarded so blocked storage never breaks the game.

const STARTER_KEY = "warhex_starter_v1";
export const STARTER_GOAL_XP = 40;
export const STARTER_FINISH_XP = 60;

export const STARTER_GOALS = [
    { id: "generator", target: 1 },
    { id: "turrets", target: 3 },
    { id: "barracks", target: 1 }
];

function blank () {
    return { progress: {}, done: {}, dismissed: false, rewarded: false };
}

function read () {
    try {
        const raw = JSON.parse(localStorage.getItem(STARTER_KEY) || "null");
        if (raw && typeof raw === "object") {
            return {
                progress: raw.progress && typeof raw.progress === "object" ? raw.progress : {},
                done: raw.done && typeof raw.done === "object" ? raw.done : {},
                dismissed: Boolean(raw.dismissed),
                rewarded: Boolean(raw.rewarded)
            };
        }
    } catch (error) {}
    return blank();
}

function write (state) {
    try {
        localStorage.setItem(STARTER_KEY, JSON.stringify(state));
    } catch (error) {}
}

export function getStarter () {
    return read();
}

export function isStarterFinished (state = read()) {
    return STARTER_GOALS.every((goal) => state.done[goal.id]);
}

export function isStarterVisible () {
    const state = read();
    return !state.dismissed && !(state.rewarded && isStarterFinished(state));
}

// Adds progress to a goal. Returns { completed: [goalIds finished by this call], finished: boolean (all done, first time) }.
export function reportStarter (id, amount = 1) {
    const goal = STARTER_GOALS.find((g) => g.id === id);
    const add = Number(amount);
    if (!goal || !Number.isFinite(add) || add <= 0) return { completed: [], finished: false };
    const state = read();
    if (state.done[id]) return { completed: [], finished: false };
    state.progress[id] = Math.min(goal.target, (Number(state.progress[id]) || 0) + add);
    const completed = [];
    if (state.progress[id] >= goal.target) {
        state.done[id] = true;
        completed.push(id);
    }
    let finished = false;
    if (isStarterFinished(state) && !state.rewarded) {
        state.rewarded = true;
        finished = true;
    }
    write(state);
    return { completed, finished };
}

export function dismissStarter () {
    const state = read();
    state.dismissed = true;
    write(state);
}
