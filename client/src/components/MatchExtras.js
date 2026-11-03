// Extra lines on the end-of-match screen (victory title, points gained, daily goal), the share card,
// the friend invite link and the small goal pill shown during the match.
import DailyRewards from "./DailyRewards.js";
import { Season } from "./SeasonPanel.js";
import { Engage, challengeShort } from "./Engage.js";
import { T, seasonName } from "./Tr.js";
import { latestClip, saveLatestClip } from "./Clips.js";

const INVITE_BASE = "https://warhex.io/";

export function inviteLink () {
    // Inside a game portal an invite must point to the portal's own page of the game (outgoing links are not allowed
    // there). CrazyGames builds that link from the mode; Poki has none, so the button does nothing in Poki.
    if (document.documentElement.classList.contains("portal-mode")) {
        let mode = "overdrive";
        try { if (String(localStorage.getItem("menuSelectedMode") || "").toLowerCase() === "ffa") mode = "ffa"; } catch (e) { /* storage blocked */ }
        return window.__WARHEX_PLATFORM__?.inviteLink?.(mode) || "";
    }
    return Engage.state.invite?.code ? Engage.inviteLink() : INVITE_BASE;
}

function toast (text) {
    let t = document.getElementById("invite-toast");
    if (!t) {
        t = document.createElement("div");
        t.id = "invite-toast";
        document.body.append(t);
    }
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.hidden = true; }, 5000);
}

export async function shareInvite () {
    const url = inviteLink();
    if (!url) return;
    const text = T("invite.text");
    try {
        if (navigator.share) {
            await navigator.share({ title: "Warhex.io", text, url });
            return;
        }
    } catch (e) {
        if (e && e.name === "AbortError") return;
    }
    try {
        await navigator.clipboard.writeText(url);
        toast(T("invite.copied"));
    } catch {
        window.prompt(T("invite.copy"), url);
    }
}

// Someone opened a friend's invite link
function greetInvited () {
    try {
        const from = new URLSearchParams(window.location.search).get("convite");
        if (from) toast(T("invite.greet"));
    } catch {}
}

export function initInvite () {
    greetInvited();
    document.addEventListener("click", (e) => {
        const btn = e.target.closest && e.target.closest("[data-invite]");
        if (btn) shareInvite();
    });
}

// ---- end of match: celebration, highlights, share card ----

const TITLES = [
    { min: 0, key: "go.t0", icon: "🪖" },
    { min: 1500, key: "go.t1", icon: "🛡️" },
    { min: 6000, key: "go.t2", icon: "⚔️" },
    { min: 18000, key: "go.t3", icon: "🎖️" },
    { min: 45000, key: "go.t4", icon: "👑" }
];

function titleFor (score) {
    let t = TITLES[0];
    TITLES.forEach((x) => { if (score >= x.min) t = x; });
    return t;
}

function fmtTime (ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(total / 60);
    return m > 0 ? `${m}min ${total % 60}s` : `${total}s`;
}

function confetti (power) {
    if (power <= 0) return;
    const canvas = document.createElement("canvas");
    canvas.id = "go-confetti";
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    document.body.append(canvas);
    const ctx = canvas.getContext("2d");
    const colors = ["#8f6bff", "#60eaff", "#ffc857", "#ff5c6c", "#57f287", "#ffffff"];
    const parts = Array.from({ length: 40 + power * 40 }, () => ({
        x: canvas.width / 2 + (Math.random() - 0.5) * 120,
        y: canvas.height * 0.35,
        vx: (Math.random() - 0.5) * 14,
        vy: -Math.random() * 14 - 4,
        r: 3 + Math.random() * 5,
        c: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * 6
    }));
    const start = performance.now();
    const frame = (now) => {
        const t = now - start;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        parts.forEach((p) => {
            p.vy += 0.35;
            p.x += p.vx;
            p.y += p.vy;
            p.rot += 0.15;
            ctx.save();
            ctx.globalAlpha = Math.max(0, 1 - t / 3200);
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.c;
            ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
            ctx.restore();
        });
        if (t < 3200) requestAnimationFrame(frame);
        else canvas.remove();
    };
    requestAnimationFrame(frame);
}

export function celebrate (power = 2) { confetti(power); }

function countUp (el, to, suffix = "") {
    const start = performance.now();
    const step = (now) => {
        const k = Math.min(1, (now - start) / 900);
        el.textContent = `${Math.round(to * k).toLocaleString()}${suffix}`;
        if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

// The "best moments" card: a picture to share (native share sheet, or a download)
async function shareResultCard (stats, gain) {
    const W = 1080;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = W;
    const ctx = canvas.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, W, W);
    g.addColorStop(0, "#2a1a63");
    g.addColorStop(1, "#0b0820");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, W);
    ctx.strokeStyle = "rgba(143,107,255,0.14)";
    ctx.lineWidth = 3;
    for (let row = 0; row < 12; row += 1) {
        for (let col = 0; col < 12; col += 1) {
            const cx = col * 104 + (row % 2 ? 52 : 0);
            const cy = row * 90;
            ctx.beginPath();
            for (let i = 0; i < 6; i += 1) {
                const a = (Math.PI / 3) * i + Math.PI / 6;
                ctx.lineTo(cx + Math.cos(a) * 56, cy + Math.sin(a) * 56);
            }
            ctx.closePath();
            ctx.stroke();
        }
    }
    const title = titleFor(stats.score);
    ctx.textAlign = "center";
    ctx.fillStyle = "#f5f3ff";
    ctx.font = "800 96px system-ui, sans-serif";
    ctx.fillText("Warhex.io", W / 2, 170);
    ctx.fillStyle = "#60eaff";
    ctx.font = "600 38px system-ui, sans-serif";
    ctx.fillText(T("go.shareFree"), W / 2, 228);
    ctx.fillStyle = "#ffc857";
    ctx.font = "800 120px system-ui, sans-serif";
    ctx.fillText(`${title.icon} ${T(title.key)}`, W / 2, 440);
    const rows = [[`⚔️ ${T("go.shareKills")}`, String(stats.kills)], [`⭐ ${T("go.shareScore")}`, Number(stats.score).toLocaleString()], [`⏱ ${T("go.shareTime")}`, fmtTime(stats.timeMs)]];
    ctx.font = "700 64px system-ui, sans-serif";
    rows.forEach(([label, value], i) => {
        const y = 580 + i * 100;
        ctx.textAlign = "left";
        ctx.fillStyle = "#c9c2f0";
        ctx.fillText(label, 210, y);
        ctx.textAlign = "right";
        ctx.fillStyle = "#ffffff";
        ctx.fillText(value, W - 210, y);
    });
    if (gain && gain.total > 0) {
        ctx.textAlign = "center";
        ctx.fillStyle = "#57f287";
        ctx.font = "800 56px system-ui, sans-serif";
        ctx.fillText(`+${gain.total} ${T("go.plusPoints")}`, W / 2, 900);
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "#c9c2f0";
    ctx.font = "600 44px system-ui, sans-serif";
    ctx.fillText(T("go.shareJoin"), W / 2, 1000);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;
    const file = new File([blob], "warhex-resultado.png", { type: "image/png" });
    try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: "Warhex.io", text: T("go.shareText", { n: Number(stats.score).toLocaleString(), url: inviteLink() }) });
            return;
        }
    } catch (e) {
        if (e && e.name === "AbortError") return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "warhex-resultado.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(T("go.shareSaved"));
}

// Called when the match ends
export function showMatchExtras (stats = {}) {
    const seasonEl = document.getElementById("game-over-season");
    const dailyEl = document.getElementById("game-over-daily");
    const rankEl = document.getElementById("game-over-rank");
    const hlEl = document.getElementById("game-over-highlights");
    const shareBtn = document.getElementById("share-result-button");
    const clipBtn = document.getElementById("clip-button");
    if (clipBtn) {
        clipBtn.hidden = true;
        // the recorder finishes its last segment a moment after the match ends
        setTimeout(() => {
            if (latestClip()) {
                clipBtn.hidden = false;
                clipBtn.textContent = T("clips.save");
                clipBtn.onclick = () => saveLatestClip();
            }
        }, 900);
    }
    if (seasonEl) seasonEl.hidden = true;
    if (dailyEl) dailyEl.hidden = true;

    const score = Math.max(0, Math.floor(Number(stats.score) || 0));
    const kills = Math.max(0, Math.floor(Number(stats.kills) || 0));
    const timeMs = Math.max(0, Number(stats.timeMs) || 0);
    const summary = { score, kills, timeMs };
    const title = titleFor(score);

    if (rankEl) {
        rankEl.hidden = false;
        rankEl.textContent = `${title.icon} ${T(title.key)}`;
        rankEl.classList.remove("pop");
        void rankEl.offsetWidth;
        rankEl.classList.add("pop");
    }
    if (hlEl) {
        const chips = [`⚔️ ${T(kills === 1 ? "go.kill" : "go.kills", { n: kills })}`, `⭐ ${T("go.points", { n: score.toLocaleString() })}`, `⏱ ${fmtTime(timeMs)}`];
        hlEl.hidden = false;
        hlEl.innerHTML = chips.map((c) => `<span>${c}</span>`).join("");
    }
    confetti(score >= 18000 ? 3 : score >= 6000 ? 2 : kills >= 3 || score >= 1500 ? 1 : 0);

    const renderDaily = () => {
        if (!dailyEl) return;
        if (!DailyRewards.loggedIn) {
            dailyEl.hidden = false;
            dailyEl.textContent = T("go.login");
            return;
        }
        const left = Math.max(0, Math.ceil((DailyRewards.goal - DailyRewards.secsToday) / 60));
        const open = (Engage.state.challenges || []).filter((c) => !c.d);
        const parts = [DailyRewards.doneToday
            ? T("go.streakDone", { n: DailyRewards.streak })
            : T("go.streakLeft", { n: DailyRewards.streak, m: left })];
        if (open.length) parts.push(T("go.challenge1", { t: challengeShort(open[0]) }));
        dailyEl.hidden = false;
        dailyEl.textContent = parts.join(" · ");
    };
    renderDaily();

    const renderGain = (gain) => {
        if (!seasonEl || !gain) return;
        seasonEl.hidden = false;
        seasonEl.innerHTML = "";
        const first = document.createElement("strong");
        seasonEl.append(first);
        const total = Number(gain.total) || 0;
        countUp(first, total, ` ${T("go.plusPoints")}${gain.mult > 1 ? ` (${T("go.weekend", { m: gain.mult })})` : ""}`);
        const extra = [];
        if (gain.challenges) extra.push(T("go.challenge", { n: gain.challenges, b: gain.bonus }));
        if (gain.invite) extra.push(T("go.inviteBonus", { n: gain.invite }));
        extra.forEach((l) => {
            const div = document.createElement("div");
            div.textContent = l;
            seasonEl.append(div);
        });
        if (gain.challenges || gain.invite) confetti(1);
        renderDaily();
        if (typeof Season.requestFresh === "function") setTimeout(Season.requestFresh, 300);
    };

    let lastGain = null;
    const offGain = Engage.onGain((gain) => { lastGain = gain; renderGain(gain); });
    const offEngage = Engage.onChange(renderDaily);
    setTimeout(() => { offGain(); offEngage(); }, 15000);
    if (shareBtn) {
        shareBtn.textContent = T("go.share");
        shareBtn.onclick = () => shareResultCard(summary, lastGain);
    }
    const invBtn = document.getElementById("invite-button");
    if (invBtn) invBtn.textContent = T("invite.button");
    DailyRewards.onChange(renderDaily);
}

// Small goal pill during the match: the next daily challenge or the next season skin
export function initGoalPill () {
    if (document.getElementById("goal-pill")) return;
    const pill = document.createElement("div");
    pill.id = "goal-pill";
    pill.hidden = true;
    document.body.append(pill);
    window.addEventListener("warhex:starter-finished", () => { confetti(2); toast(T("starter.invite")); });
    const core = () => window.__warhexCore;
    const text = () => {
        const open = (Engage.state.challenges || []).find((c) => !c.d);
        if (open) return `🎯 ${challengeShort(open)}`;
        const s = Season.state;
        if (s.active) {
            const next = s.tiers.find((t) => s.points < t.p);
            if (next) return `${s.icon || "🎄"} ${T("goal.tier", { n: next.p - s.points, name: seasonName(next.f, next.n) })}`;
        }
        return "";
    };
    setInterval(() => {
        const inMatch = Boolean(core()?.gameManager?.player);
        document.body.classList.toggle("in-match", inMatch);
        const t = inMatch ? text() : "";
        pill.hidden = !t;
        if (t && pill.textContent !== t) pill.textContent = t;
    }, 1500);
}
