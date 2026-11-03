// Daily streak + cosmetic packs. The server keeps the clock and the unlocks (nothing here
// counts time), the client only shows the state and asks to equip. Packs are textures for a
// player's units and buildings, and everybody in the match sees them.

export const GOAL_SECONDS = 30 * 60;

// Same order as dailyPacks in server/network/daily_streak.go (the index goes over the wire).
export const PACKS = [
    { day: 1, slug: "natureza", name: "Natureza" },
    { day: 2, slug: "camuflagem", name: "Camuflagem" },
    { day: 3, slug: "deserto", name: "Deserto" },
    { day: 5, slug: "oceano", name: "Oceano" },
    { day: 7, slug: "neon", name: "Neon" },
    { day: 10, slug: "aco", name: "Aço" },
    { day: 14, slug: "gelo", name: "Gelo" },
    { day: 18, slug: "cobre", name: "Cobre" },
    { day: 21, slug: "chamas", name: "Chamas" },
    { day: 25, slug: "sakura", name: "Sakura" },
    { day: 30, slug: "dourado", name: "Dourado" },
    { day: 35, slug: "egito", name: "Egito" },
    { day: 40, slug: "lava", name: "Lava" },
    { day: 45, slug: "tempestade", name: "Tempestade" },
    { day: 50, slug: "toxico", name: "Tóxico" },
    { day: 60, slug: "vazio", name: "Vazio" },
    { day: 70, slug: "aurora", name: "Aurora" },
    { day: 80, slug: "retro", name: "Retrô" },
    { day: 90, slug: "galaxia", name: "Galáxia" },
    { day: 100, slug: "holografico", name: "Holográfico" },
];

// Check-in perks, same ids and order as dailyFx / dailyBush in server/network/daily_perks.go.
// Owned = the account's best streak reached `day`. Effects are seen by everybody; bush colours only by the owner.
export const FX = [
    { day: 1, id: "faisca", name: "Faísca", colors: ["#ffd25a"] },
    { day: 4, id: "gelo", name: "Gelo", colors: ["#9be8ff"] },
    { day: 6, id: "fogo", name: "Fogo", colors: ["#ff7a1c", "#ffd25a"] },
    { day: 8, id: "neon", name: "Neon", colors: ["#ff3df0"] },
    { day: 12, id: "veneno", name: "Veneno", colors: ["#7dff4a"] },
    { day: 16, id: "arcoiris", name: "Arco-íris", colors: ["rainbow"] },
    { day: 20, id: "estelar", name: "Estelar", colors: ["#ffffff", "#8fb0ff"] },
    { day: 30, id: "dourado", name: "Dourado", colors: ["#ffcf3a", "#fff2a8"] },
];

// Palette per bush colour: dark rim, rim band, mid, crown (light, mid)
export const BUSH = [
    { day: 2, id: "outono", name: "Outono", pal: ["#6e3a12", "#8f4d16", "#c06a1c", "#ffc45a", "#e08a2a"] },
    { day: 3, id: "neve", name: "Neve", pal: ["#5d7f9c", "#8fb2cc", "#c3dcee", "#ffffff", "#dcecf7"] },
    { day: 5, id: "neon", name: "Neon", pal: ["#2b0f5c", "#4a1c9c", "#7a2cff", "#ff8cff", "#c04cff"] },
    { day: 9, id: "cristal", name: "Cristal", pal: ["#1a5a78", "#2a86a8", "#52bfe0", "#d8f8ff", "#8fe0f5"] },
    { day: 11, id: "sakura", name: "Sakura", pal: ["#8a3a5a", "#b9577f", "#e486a8", "#ffe0ec", "#ffb6cf"] },
    { day: 13, id: "lava", name: "Lava", pal: ["#3a0f08", "#6a1a0c", "#b3300f", "#ffb23a", "#ff6a1c"] },
    { day: 15, id: "aurora", name: "Aurora", pal: ["#0f3a4a", "#1a6a6a", "#2fa68a", "#c8ffd8", "#7aeabc"] },
    { day: 25, id: "noite", name: "Noite", pal: ["#0a0f2a", "#151f4a", "#25347a", "#8fa8ff", "#5a74d8"] },
];

class DailyRewardsManager {
    constructor () {
        this.state = { streak: 0, best: 0, done: false, secs: 0, goal: GOAL_SECONDS, packs: [], equipped: "", fx: "", bush: "" };
        this.listeners = new Set();
        this.loggedIn = false;
        this.resolveColor = null; // (playerId) => colour, set by the NetworkManager
        this.sendEquip = null; // (slug) => void
        this.sendPerk = null; // (kind, id) => void
        this.fxByPlayer = new Map(); // player id -> effect id
        this._fxMap = new Map();
        this._fxMapAt = 0;
        this.packByPlayer = new Map(); // player id -> pack slug
        this._colorMap = new Map();
        this._colorMapAt = 0;
        this._images = {};
        this._patterns = {};
    }

    get streak () { return this.state.streak; }
    get secsToday () { return Math.min(this.state.secs, this.state.goal || GOAL_SECONDS); }
    get goal () { return this.state.goal || GOAL_SECONDS; }
    get doneToday () { return Boolean(this.state.done); }
    get owned () { return this.state.packs || []; }
    get equipped () { return this.state.equipped || ""; }

    nextPack () { return PACKS.find((p) => p.day > this.streak) || null; }

    // Authoritative state from the server (own account only).
    setServerState (view) {
        if (!view || typeof view !== "object") return;
        const known = new Set(PACKS.map((p) => p.slug));
        this.state = {
            streak: Math.max(0, Number(view.streak) || 0),
            best: Math.max(0, Number(view.best) || 0),
            done: Boolean(view.done),
            secs: Math.max(0, Number(view.secs) || 0),
            goal: Math.max(60, Number(view.goal) || GOAL_SECONDS),
            packs: Array.isArray(view.packs) ? view.packs.filter((p) => known.has(p)) : [],
            equipped: known.has(view.equipped) ? view.equipped : "",
            fx: FX.some((f) => f.id === view.fx) ? view.fx : "",
            bush: BUSH.some((b) => b.id === view.bush) ? view.bush : "",
        };
        const fresh = Array.isArray(view.fresh) ? PACKS.filter((p) => view.fresh.includes(p.slug)) : [];
        const freshPerks = Array.isArray(view.freshPerks) ? view.freshPerks.map((k) => {
            const [kind, id] = String(k).split(":");
            return (kind === "fx" ? FX : BUSH).find((x) => x.id === id) ? { kind, ...(kind === "fx" ? FX : BUSH).find((x) => x.id === id) } : null;
        }).filter(Boolean) : [];
        this._emit(Array.isArray(view.fresh) ? { completed: true, fresh, freshPerks } : {});
    }

    // Pack worn by another (or this) player; index is 1-based, 0 = none.
    setPlayerPack (playerId, index) {
        if (index > 0 && PACKS[index - 1]) this.packByPlayer.set(playerId, PACKS[index - 1].slug);
        else this.packByPlayer.delete(playerId);
        this._colorMapAt = 0;
    }

    clearPlayers () {
        this.packByPlayer.clear();
        this.fxByPlayer.clear();
        this._fxMapAt = 0;
        this._colorMapAt = 0;
    }

    perkOwned (kind, perk) { return this.state.best >= perk.day; }

    equipPerk (kind, id) {
        const list = kind === "fx" ? FX : BUSH;
        const perk = list.find((p) => p.id === id);
        if (id && (!perk || !this.perkOwned(kind, perk))) return false;
        if (typeof this.sendPerk === "function") this.sendPerk(kind, id || "");
        return true;
    }

    // Effect worn by another (or this) player; index is 1-based, 0 = none.
    setPlayerFx (playerId, index) {
        if (index > 0 && FX[index - 1]) this.fxByPlayer.set(playerId, FX[index - 1]);
        else this.fxByPlayer.delete(playerId);
        this._fxMapAt = 0;
    }

    // Bullet effect of the player that owns `color`, else null.
    fxFor (color) {
        if (!this.fxByPlayer.size || !this.resolveColor) return null;
        const now = performance.now();
        if (now - this._fxMapAt > 1000) {
            this._fxMapAt = now;
            this._fxMap.clear();
            this.fxByPlayer.forEach((fx, id) => {
                const c = this.resolveColor(id);
                if (c) this._fxMap.set(c, fx);
            });
        }
        return this._fxMap.get(color) || null;
    }

    // Own bush palette (null = the normal green)
    bushPalette () {
        const b = BUSH.find((x) => x.id === this.state.bush);
        return b ? b.pal : null;
    }

    bushKey () { return this.state.bush || ""; }

    equip (slug) {
        if (slug && !this.owned.includes(slug)) return false;
        if (typeof this.sendEquip === "function") this.sendEquip(slug || "");
        return true;
    }

    onChange (fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    _emit (info = {}) { this.listeners.forEach((fn) => { try { fn(this, info); } catch {} }); }

    _getPattern (slug) {
        if (this._patterns[slug]) return this._patterns[slug];
        let img = this._images[slug];
        if (!img) {
            img = new Image();
            img.src = `./assets/packs/${slug}.webp`;
            this._images[slug] = img;
        }
        if (!img.complete || !img.naturalWidth) return null;
        try {
            const pat = document.createElement("canvas").getContext("2d").createPattern(img, "repeat");
            this._patterns[slug] = pat;
            return pat;
        } catch {
            return null;
        }
    }

    // Texture for units/buildings of the player that owns `color`, else null.
    patternFor (color) {
        if (!this.packByPlayer.size || !this.resolveColor) return null;
        const now = performance.now();
        if (now - this._colorMapAt > 1000) {
            this._colorMapAt = now;
            this._colorMap.clear();
            this.packByPlayer.forEach((slug, id) => {
                const c = this.resolveColor(id);
                if (c) this._colorMap.set(c, slug);
            });
        }
        const slug = this._colorMap.get(color);
        return slug ? this._getPattern(slug) : null;
    }
}

const DailyRewards = new DailyRewardsManager();
export default DailyRewards;
