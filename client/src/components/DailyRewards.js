// Daily streak + cosmetic packs. The server keeps the clock and the unlocks (nothing here
// counts time), the client only shows the state and asks to equip. Packs are textures for a
// player's units and buildings, and everybody in the match sees them.

export const GOAL_SECONDS = 30 * 60;
const PREF_KEY = "warhex_daily_pref";
const CACHE_KEY = "warhex_daily_cache";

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
        this.pref = this._loadJson(PREF_KEY) || {}; // what the player picked, sent to the server inside a match
        const cached = this._loadJson(CACHE_KEY);
        if (cached) this.state = { ...this.state, ...cached, done: false, secs: 0 };
        ["equipped", "fx", "bush"].forEach((k) => { if (typeof this.pref[k] === "string") this.state[k] = this.pref[k]; });
        this.listeners = new Set();
        this.loggedIn = false;
        this.resolveColor = null; // (playerId) => colour, set by the NetworkManager
        this.sendEquip = null; // (slug) => void
        this.sendPerk = null; // (kind, id) => void
        this.getOwnId = null; // () => id of the local player
        this.fxByPlayer = new Map(); // player id -> effect id
        this._fxMap = new Map();
        this._fxMapAt = 0;
        this.packByPlayer = new Map(); // player id -> pack slug
        this._colorMap = new Map();
        this._lastColor = new Map(); // player id -> last known colour
        this._colorMapAt = 0;
        this._images = {};
        this._patterns = {};
    }

    get streak () { return this.state.streak; }
    get secsToday () { return Math.min(this.state.secs, this.state.goal || GOAL_SECONDS); }
    get goal () { return this.state.goal || GOAL_SECONDS; }
    get doneToday () { return Boolean(this.state.done); }
    get owned () { return this.isOwner() ? PACKS.map((p) => p.slug) : (this.state.packs || []); }

    // The game owner has every pack, effect and bush colour (the server accepts it for the owner account)
    isOwner () {
        try { return Boolean(window.__warhexCore?.networkManager?.isOwnerAccount?.()); } catch { return false; }
    }
    get equipped () { return this.state.equipped || ""; }

    nextPack () { return PACKS.find((p) => p.day > this.streak) || null; }

    _loadJson (key) {
        try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
    }

    _saveJson (key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
    }

    // Inside a match: send the picks that differ from what the server has
    _syncPrefs () {
        const s = this.state;
        const known = (list, id) => !id || list.some((x) => (x.id || x.slug) === id);
        if (typeof this.sendEquip === "function" && typeof this._server?.equipped === "string" && typeof this.pref.equipped === "string"
            && this.pref.equipped !== this._server.equipped && (!this.pref.equipped || this.owned.includes(this.pref.equipped))) this.sendEquip(this.pref.equipped);
        if (typeof this.sendPerk === "function") {
            if (typeof this.pref.fx === "string" && this.pref.fx !== this._server?.fx && known(FX, this.pref.fx)) this.sendPerk("fx", this.pref.fx);
            if (typeof this.pref.bush === "string" && this.pref.bush !== this._server?.bush && known(BUSH, this.pref.bush)) this.sendPerk("bush", this.pref.bush);
        }
        return s;
    }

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
        this._server = { equipped: this.state.equipped, fx: this.state.fx, bush: this.state.bush };
        this._saveJson(CACHE_KEY, { streak: this.state.streak, best: this.state.best, packs: this.state.packs, equipped: this.state.equipped, fx: this.state.fx, bush: this.state.bush });
        // the player's own picks win over what the server had (when the account owns them)
        ["equipped", "fx", "bush"].forEach((k) => { if (typeof this.pref[k] === "string") this.state[k] = this.pref[k]; });
        this._syncPrefs();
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
        this._emit({ packChanged: true });
    }

    clearPlayers () {
        this.packByPlayer.clear();
        this.fxByPlayer.clear();
        this._fxMapAt = 0;
        this._colorMapAt = 0;
        this._lastColor.clear();
    }

    perkOwned (kind, perk) { return this.isOwner() || this.state.best >= perk.day; }

    equipPerk (kind, id) {
        const list = kind === "fx" ? FX : BUSH;
        const perk = list.find((p) => p.id === id);
        if (id && (!perk || !this.perkOwned(kind, perk))) return false;
        this.state[kind] = id || "";
        this.pref[kind] = id || "";
        this._saveJson(PREF_KEY, this.pref);
        if (typeof this.sendPerk === "function") this.sendPerk(kind, id || "");
        this._emit();
        return true;
    }

    // The own pack and effect come from the local state, so they never depend on the server's broadcast arriving in time
    _injectOwn () {
        const id = typeof this.getOwnId === "function" ? this.getOwnId() : null;
        if (id === null || id === undefined) return;
        if (this.state.equipped) this.packByPlayer.set(id, this.state.equipped);
        else this.packByPlayer.delete(id);
        const fx = FX.find((f) => f.id === this.state.fx);
        if (fx) this.fxByPlayer.set(id, fx);
        else this.fxByPlayer.delete(id);
    }

    // Effect worn by another (or this) player; index is 1-based, 0 = none.
    setPlayerFx (playerId, index) {
        if (index > 0 && FX[index - 1]) this.fxByPlayer.set(playerId, FX[index - 1]);
        else this.fxByPlayer.delete(playerId);
        this._fxMapAt = 0;
    }

    // Bullet effect of the player that owns `color`, else null.
    fxFor (color) {
        if (!this.resolveColor) return null;
        const now = performance.now();
        if (now - this._fxMapAt > 1000) {
            this._fxMapAt = now;
            this._injectOwn();
            const next = new Map();
            this.fxByPlayer.forEach((fx, id) => {
                const c = this.resolveColor(id) || this._lastColor.get(id);
                if (c) { this._lastColor.set(id, c); next.set(c, fx); }
            });
            this._fxMap = next;
        }
        if (!this._fxMap.size) return null;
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
        this.state.equipped = slug || "";
        this.pref.equipped = slug || "";
        this._saveJson(PREF_KEY, this.pref);
        if (typeof this.sendEquip === "function") this.sendEquip(slug || "");
        this._emit();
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
    patternFor (color, size = 0) {
        if (!this.resolveColor) return null;
        const now = performance.now();
        if (now - this._colorMapAt > 1000) {
            this._colorMapAt = now;
            this._injectOwn();
            // Keep the last known colour of a player when the lookup misses for a moment (otherwise the texture blinks off)
            const next = new Map();
            this.packByPlayer.forEach((slug, id) => {
                const c = this.resolveColor(id) || this._lastColor.get(id);
                if (c) { this._lastColor.set(id, c); next.set(c, slug); }
            });
            this._colorMap = next;
        }
        if (!this._colorMap.size) return null;
        const slug = this._colorMap.get(color);
        const pat = slug ? this._getPattern(slug) : null;
        // Fit one tile to the body and centre it on the entity (the pattern lives in the entity's local space)
        if (pat && size > 0 && typeof pat.setTransform === "function" && typeof DOMMatrix !== "undefined") {
            const tw = Math.max(36, size * 2.6);
            const k = tw / 160;
            try { pat.setTransform(new DOMMatrix([k, 0, 0, k, -tw / 2, -tw / 2])); } catch {}
        }
        return pat;
    }
}

const DailyRewards = new DailyRewardsManager();
if (typeof window !== "undefined") window.__warhexDaily = DailyRewards; // handy for debugging in the console
export default DailyRewards;
