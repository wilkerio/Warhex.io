// Seasons: event with season points, tiers that unlock themed skins, and a top 10.
// The panel also shows the daily challenges, the weekly ranking and the weekend event (Engage store).
// The server computes everything; this only shows it, in the language the player picked.
import { Engage, challengeLabel } from "./Engage.js";
import { T, seasonName, onLanguageChange } from "./Tr.js";

class SeasonStore {
    constructor () {
        this.state = { active: false, tiers: [], points: 0, top: [], skins: [] };
        this.listeners = new Set();
        this.requestFresh = null; // set by the NetworkManager
    }

    setState (s) {
        if (!s || typeof s !== "object") return;
        this.state = {
            active: Boolean(s.active),
            id: s.id || "",
            name: s.name || "",
            icon: s.icon || "🎄",
            start: Number(s.start) || 0,
            end: Number(s.end) || 0,
            tiers: Array.isArray(s.tiers) ? s.tiers : [],
            points: Math.max(0, Number(s.points) || 0),
            rank: Number(s.rank) || 0,
            top: Array.isArray(s.top) ? s.top : [],
            skins: Array.isArray(s.skins) ? s.skins.map(Number) : [],
        };
        this.listeners.forEach((fn) => { try { fn(this); } catch {} });
    }

    owns (skinId) { return this.state.skins.includes(Number(skinId)); }
    onChange (fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
}

export const Season = new SeasonStore();

// Calendar shown in the menu before the player joins a match (the server sends the real state once in a match).
const PTS = [100, 300, 700, 1500];
const CAL = [
    { id: "natal-2026", icon: "🎄", pre: "Natal", s: 57, a: [2026, 12, 1], b: [2027, 1, 7] },
    { id: "carnaval-2027", icon: "🎭", pre: "Carnaval", s: 61, a: [2027, 1, 29], b: [2027, 2, 15] },
    { id: "pascoa-2027", icon: "🐰", pre: "Pascoa", s: 65, a: [2027, 3, 14], b: [2027, 4, 5] },
    { id: "junina-2027", icon: "🔥", pre: "Junina", s: 69, a: [2027, 6, 5], b: [2027, 7, 6] },
    { id: "halloween-2027", icon: "🎃", pre: "Halloween", s: 73, a: [2027, 10, 10], b: [2027, 11, 2] }
];
const BRT = (d) => Date.UTC(d[0], d[1] - 1, d[2], 3, 0, 0) / 1000; // midnight in Brasilia

function staticSeason () {
    const now = Date.now() / 1000;
    const c = CAL.find((x) => now < BRT(x.b));
    if (!c) return null;
    return {
        active: now >= BRT(c.a), id: c.id, name: c.id, icon: c.icon, start: BRT(c.a), end: BRT(c.b),
        tiers: PTS.map((p, i) => ({ p, s: c.s + i, f: `${c.pre}_0${i + 1}`, n: `${c.pre}_0${i + 1}` })),
        points: 0, rank: 0, top: [], skins: []
    };
}

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function daysLeft (unix) {
    return Math.max(0, Math.ceil((unix * 1000 - Date.now()) / 86400000));
}

export function initSeasonPanel () {
    if (document.getElementById("season-chip")) return;

    const chip = document.createElement("button");
    chip.id = "season-chip";
    chip.type = "button";
    chip.hidden = true;

    const modal = document.createElement("div");
    modal.id = "season-modal";
    modal.hidden = true;
    modal.innerHTML = `
        <div class="season-card" role="dialog">
            <button class="season-close" type="button" aria-label="Close">x</button>
            <h2 class="season-title"></h2>
            <p class="season-sub"></p>
            <div class="season-weekend" hidden></div>
            <div class="season-me"></div>
            <div class="season-bar"><i></i></div>
            <div class="season-tiers"></div>
            <h3 class="season-h-challenges"></h3>
            <ul class="season-challenges"></ul>
            <h3 class="season-h-weekly"></h3>
            <p class="season-week-me"></p>
            <ol class="season-weekly"></ol>
            <h3 class="season-top-title"></h3>
            <ol class="season-top"></ol>
            <div class="season-invite-box"></div>
            <button type="button" class="season-invite" data-invite></button>
            <p class="season-how"></p>
        </div>`;
    document.body.append(chip, modal);

    const q = (sel) => modal.querySelector(sel);
    const title = q(".season-title");
    const sub = q(".season-sub");
    const weekend = q(".season-weekend");
    const me = q(".season-me");
    const bar = q(".season-bar i");
    const barWrap = q(".season-bar");
    const tiersEl = q(".season-tiers");
    const challEl = q(".season-challenges");
    const weeklyEl = q(".season-weekly");
    const weekMe = q(".season-week-me");
    const topEl = q(".season-top");
    const topTitle = q(".season-top-title");
    const inviteBox = q(".season-invite-box");

    const rows = (list, empty) => (list.length
        ? list.map((r, i) => `<li><span>${i + 1}. ${esc(r.n)}</span><b>${r.p}</b></li>`).join("")
        : `<li class="empty">${empty}</li>`);

    const shortName = (s) => seasonName(s.id, s.name).replace(/^(Temporada de |Temporada |Season of |Season )/i, "").replace(/ Season$/i, "");

    function render () {
        const s = Season.state.id ? Season.state : (staticSeason() || Season.state);
        const e = Engage.state;
        const hasSeason = Boolean(s.id);
        chip.hidden = false;
        const x2 = e.weekend.on ? ` <span class="x2">x${e.weekend.mult}</span>` : "";
        if (hasSeason) {
            const short = esc(shortName(s));
            chip.innerHTML = s.active
                ? `${s.icon} ${short} · <b>${s.points}</b> ${T("season.pts")}${x2}`
                : `${s.icon} ${short} ${T("season.inN", { n: daysLeft(s.start) || 1 })}${x2}`;
        } else {
            chip.innerHTML = `🏆 ${T("challenges.chip")}${x2}`;
        }
        chip.classList.toggle("weekend", e.weekend.on);

        title.textContent = hasSeason ? seasonName(s.id, s.name) : T("challenges.panel");
        sub.textContent = !hasSeason ? T("season.soon")
            : s.active ? T("season.ends", { n: daysLeft(s.end) })
                : T("season.starts", { n: daysLeft(s.start) });
        weekend.hidden = !e.weekend.on;
        weekend.textContent = T("weekend.banner", { m: e.weekend.mult });
        if (e.weekend.boss) {
            weekend.hidden = false;
            weekend.textContent = (e.weekend.on ? `${weekend.textContent} ` : "") + T("weekend.boss");
        }

        barWrap.hidden = tiersEl.hidden = me.hidden = topEl.hidden = topTitle.hidden = !hasSeason;
        if (hasSeason) {
            const max = s.tiers.length ? s.tiers[s.tiers.length - 1].p : 1;
            bar.style.width = `${Math.min(100, Math.round((s.points / max) * 100))}%`;
            const next = s.tiers.find((t) => s.points < t.p);
            me.innerHTML = `<b>${s.points}</b> ${T("season.pts")}` + (s.rank ? ` · ${T("season.rank")} <b>${s.rank}</b>` : "") +
                (next ? ` · ${T("season.next")}: <b>${esc(seasonName(next.f, next.n))}</b> (${next.p})` : s.tiers.length ? ` · ${T("season.allWon")}` : "");
            tiersEl.innerHTML = "";
            s.tiers.forEach((t) => {
                const got = Season.owns(t.s);
                const last = t === s.tiers[s.tiers.length - 1];
                const d = document.createElement("div");
                d.className = `season-tier${got ? " got" : ""}`;
                d.innerHTML = `<span class="season-skin" style="background-image:url(./assets/skins/legendary/${esc(t.f)}.webp)"></span>` +
                    `<em>${esc(seasonName(t.f, t.n))}</em><small>${got ? T("season.got") : `${t.p} ${T("season.pts")}`}${last ? ` · ${T("season.exclusive")}` : ""}</small>`;
                tiersEl.append(d);
            });
            topEl.innerHTML = rows(s.top, T("season.noone"));
        }

        q(".season-h-challenges").textContent = T("challenges.title");
        q(".season-h-weekly").textContent = T("weekly.title");
        topTitle.textContent = T("season.top");
        q(".season-invite").textContent = T("invite.button");
        q(".season-how").textContent = T("season.how");

        challEl.innerHTML = e.challenges.length
            ? e.challenges.map((c) => `<li class="${c.d ? "done" : ""}"><span>${esc(challengeLabel(c))}</span><b>${c.d ? T("challenges.done") : `${c.p}/${c.g}`}</b></li>`).join("")
            : `<li class="empty">${T("challenges.login")}</li>`;
        weekMe.textContent = e.points ? `${T("weekly.me", { p: e.points })}${e.rank ? ` · ${T("season.rank")} ${e.rank}` : ""}` : "";
        weeklyEl.innerHTML = rows(e.top, T("weekly.none"));

        inviteBox.textContent = e.invite
            ? T("invite.info", { mine: e.invite.mine, friend: e.invite.friend, friends: e.invite.friends })
            : T("invite.login");
    }

    const refresh = () => {
        if (typeof Season.requestFresh === "function") Season.requestFresh();
        if (typeof Engage.requestFresh === "function") Engage.requestFresh();
    };
    Season.onChange(render);
    Engage.onChange(render);
    onLanguageChange(render);
    chip.addEventListener("click", () => { render(); modal.hidden = false; refresh(); });
    modal.addEventListener("click", (ev) => { if (ev.target === modal) modal.hidden = true; });
    q(".season-close").addEventListener("click", () => { modal.hidden = true; });
    window.addEventListener("keydown", (ev) => { if (ev.key === "Escape") modal.hidden = true; });
    render();
}
