// Lightweight game feedback: synthesized SFX (WebAudio, no assets), floating "+XP"
// text and a one-at-a-time achievement toast. Everything fails silently.

const TOAST_MS = 3000;

export default class Feedback {
    constructor (core) {
        this.core = core;
        this.ctx = null;
        this.lastPlay = {};
        this.toastQueue = [];
        this.toastEl = null;
        this.toastTimer = null;
    }

    // Respects the music mute/volume state; modest default level.
    getGain () {
        const music = this.core?.musicManager;
        if (music?.muted) return 0;
        if (music?.muted) return 0; // platform (SDK) or player muted the game
        const master = Number(music?.masterVolume);
        const scale = Number.isFinite(master) ? Math.max(0, Math.min(1, master)) : 1;
        return 0.12 * Math.max(0.25, scale) * (scale === 0 ? 0 : 1);
    }

    getContext () {
        try {
            if (!this.ctx) {
                const Ctor = window.AudioContext || window.webkitAudioContext;
                if (!Ctor) return null;
                this.ctx = new Ctor();
            }
            if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
            return this.ctx;
        } catch (error) {
            return null;
        }
    }

    tone (ctx, { freq, endFreq = freq, start = 0, dur = 0.1, type = "sine", vol = 1 }) {
        const t0 = ctx.currentTime + start;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0);
        if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
        const peak = this.getGain() * vol;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dur + 0.03);
    }

    play (name) {
        try {
            if (this.getGain() <= 0) return;
            const now = Date.now();
            if (now - (this.lastPlay[name] || 0) < 70) return; // avoid stacking on bursts
            this.lastPlay[name] = now;
            const ctx = this.getContext();
            if (!ctx) return;
            switch (name) {
                case "build":
                    this.tone(ctx, { freq: 300, endFreq: 460, dur: 0.09, type: "triangle", vol: 0.8 });
                    break;
                case "levelup":
                    [523, 659, 784, 1047].forEach((f, i) => this.tone(ctx, { freq: f, start: i * 0.09, dur: 0.16, type: "triangle" }));
                    break;
                case "mission":
                    this.tone(ctx, { freq: 660, dur: 0.12, type: "sine" });
                    this.tone(ctx, { freq: 990, start: 0.11, dur: 0.2, type: "sine" });
                    break;
                case "kill":
                    this.tone(ctx, { freq: 220, endFreq: 70, dur: 0.14, type: "sawtooth", vol: 0.6 });
                    this.tone(ctx, { freq: 880, endFreq: 440, dur: 0.06, type: "square", vol: 0.35 });
                    break;
                default:
                    break;
            }
        } catch (error) {}
    }

    // Floating "+N XP" near the top of the HUD.
    floatText (text) {
        try {
            const el = document.createElement("div");
            el.className = "wh-float-xp";
            el.textContent = text;
            document.body.appendChild(el);
            setTimeout(() => el.remove(), 1700);
        } catch (error) {}
    }

    // Achievement toast, top-left, one at a time; extras are queued.
    toast (title, sub = "") {
        this.toastQueue.push({ title, sub });
        if (!this.toastEl) this.nextToast();
    }

    nextToast () {
        const item = this.toastQueue.shift();
        if (!item) {
            this.toastEl = null;
            return;
        }
        try {
            const el = document.createElement("div");
            el.className = "wh-toast";
            el.setAttribute("role", "status");
            const strong = document.createElement("strong");
            strong.textContent = item.title;
            el.appendChild(strong);
            if (item.sub) {
                const span = document.createElement("span");
                span.textContent = item.sub;
                el.appendChild(span);
            }
            document.body.appendChild(el);
            this.toastEl = el;
            requestAnimationFrame(() => el.classList.add("is-visible"));
            clearTimeout(this.toastTimer);
            this.toastTimer = setTimeout(() => {
                el.classList.remove("is-visible");
                setTimeout(() => {
                    el.remove();
                    this.toastEl = null;
                    this.nextToast();
                }, 260);
            }, TOAST_MS);
        } catch (error) {
            this.toastEl = null;
        }
    }
}
