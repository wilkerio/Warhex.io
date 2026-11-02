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

class DailyRewardsManager {
    constructor () {
        this.state = { streak: 0, best: 0, done: false, secs: 0, goal: GOAL_SECONDS, packs: [], equipped: "" };
        this.listeners = new Set();
        this.loggedIn = false;
        this.resolveColor = null; // (playerId) => colour, set by the NetworkManager
        this.sendEquip = null; // (slug) => void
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
        };
        const fresh = Array.isArray(view.fresh) ? PACKS.filter((p) => view.fresh.includes(p.slug)) : [];
        this._emit(Array.isArray(view.fresh) ? { completed: true, fresh } : {});
    }

    // Pack worn by another (or this) player; index is 1-based, 0 = none.
    setPlayerPack (playerId, index) {
        if (index > 0 && PACKS[index - 1]) this.packByPlayer.set(playerId, PACKS[index - 1].slug);
        else this.packByPlayer.delete(playerId);
        this._colorMapAt = 0;
    }

    clearPlayers () {
        this.packByPlayer.clear();
        this._colorMapAt = 0;
    }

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
