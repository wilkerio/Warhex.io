// Daily challenges, weekly ranking, weekend event and friend invites.
// The server computes everything (see server/network/engage.go); this only stores and shows it.

import { T } from "./Tr.js";

const INVITE_KEY = "warhex_invite_code";
const CODE_RE = /^[A-Z2-9]{8}$/;

class EngageStore {
    constructor () {
        this.state = { challenges: [], top: [], weekend: { on: false, mult: 2 }, points: 0, rank: 0, invite: null };
        this.listeners = new Set();
        this.gainListeners = new Set();
        this.requestFresh = null; // set by the NetworkManager
        this.sendInvite = null; // set by the NetworkManager
        this.captureInviteCode();
    }

    setState (s) {
        if (!s || typeof s !== "object") return;
        const gain = s.gain && typeof s.gain === "object" ? s.gain : null;
        this.state = {
            week: s.week || "",
            weekend: { on: Boolean(s.weekend?.on), mult: Number(s.weekend?.mult) || 2, boss: Boolean(s.weekend?.boss) },
            clans: Array.isArray(s.clans) ? s.clans : [],
            challenges: Array.isArray(s.challenges) ? s.challenges : [],
            bonus: Number(s.bonus) || 0,
            top: Array.isArray(s.top) ? s.top : [],
            points: Math.max(0, Number(s.points) || 0),
            rank: Number(s.rank) || 0,
            invite: s.invite && typeof s.invite === "object" ? s.invite : null
        };
        this.listeners.forEach((fn) => { try { fn(this); } catch {} });
        if (gain) {
            this.forgetInviteCode(); // the invite is settled after a first match
            this.gainListeners.forEach((fn) => { try { fn(gain, this.state); } catch {} });
        }
    }

    onChange (fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    onGain (fn) { this.gainListeners.add(fn); return () => this.gainListeners.delete(fn); }

    // ?convite=CODE on the address: keep it until this account plays a first match
    captureInviteCode () {
        try {
            const raw = new URLSearchParams(window.location.search).get("convite");
            const code = String(raw || "").trim().toUpperCase();
            if (CODE_RE.test(code)) localStorage.setItem(INVITE_KEY, code);
        } catch {}
    }

    pendingInviteCode () {
        try {
            const code = localStorage.getItem(INVITE_KEY) || "";
            return CODE_RE.test(code) ? code : "";
        } catch {
            return "";
        }
    }

    forgetInviteCode () {
        try { localStorage.removeItem(INVITE_KEY); } catch {}
    }

    inviteLink () {
        const code = this.state.invite?.code;
        return code ? `https://warhex.io/?convite=${code}` : "https://warhex.io/";
    }
}

export const Engage = new EngageStore();

export function challengeLabel (c) {
    const g = Number(c.g) || 0;
    const n = c.t === "score" ? g.toLocaleString() : g;
    return T(`challenge.${c.t === "kills" ? "kills" : c.t === "time" ? "time" : "score"}`, { n });
}

export function challengeShort (c) {
    const key = c.t === "kills" ? "killsShort" : c.t === "time" ? "timeShort" : "scoreShort";
    const f = (v) => (c.t === "score" ? Number(v).toLocaleString() : v);
    return T(`challenge.${key}`, { p: f(c.p), g: f(c.g) });
}
