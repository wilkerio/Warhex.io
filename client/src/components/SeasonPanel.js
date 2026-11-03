import { Engage, challengeLabel } from "./Engage.js";

// Seasons: event with season points, tiers that unlock themed skins, and a top 10.
// The panel also shows the daily challenges, the weekly ranking and the weekend event (Engage store).
// The server computes everything; this only shows it.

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
        <div class="season-card" role="dialog" aria-label="Temporada">
            <button class="season-close" type="button" aria-label="Fechar">x</button>
            <h2 class="season-title"></h2>
            <p class="season-sub"></p>
            <div class="season-weekend" hidden></div>
            <div class="season-me"></div>
            <div class="season-bar"><i></i></div>
            <div class="season-tiers"></div>
            <h3>Desafios de hoje</h3>
            <ul class="season-challenges"></ul>
            <h3>Ranking da semana</h3>
            <p class="season-week-me"></p>
            <ol class="season-weekly"></ol>
            <h3 class="season-top-title">Ranking da temporada</h3>
            <ol class="season-top"></ol>
            <div class="season-invite-box"></div>
            <button type="button" class="season-invite" data-invite>Convidar amigo</button>
            <p class="season-how">Como ganhar pontos: 5 por abate, 1 por minuto jogado e pontos pela sua pontuação em cada partida (máx. 400 por partida). Cada desafio concluído dá bônus. Nos sábados e domingos os pontos valem em dobro. Os skins ganhos ficam com você para sempre.</p>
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

    function render () {
        const s = Season.state;
        const e = Engage.state;
        const hasSeason = Boolean(s.id);
        chip.hidden = false;
        const x2 = e.weekend.on ? ` <span class="x2">x${e.weekend.mult}</span>` : "";
        if (hasSeason) {
            const short = esc(s.name.replace("Temporada de ", "").replace("Temporada ", ""));
            chip.innerHTML = s.active
                ? `${s.icon} ${short} · <b>${s.points}</b> pts${x2}`
                : `${s.icon} ${short} em ${daysLeft(s.start) || 1}d${x2}`;
        } else {
            chip.innerHTML = `🏆 Desafios${x2}`;
        }
        chip.classList.toggle("weekend", e.weekend.on);

        title.textContent = hasSeason ? s.name : "Desafios e ranking";
        sub.textContent = !hasSeason ? "Nova temporada em breve."
            : s.active ? `Termina em ${daysLeft(s.end)} dias`
                : `Começa em ${daysLeft(s.start)} dias. Jogue para ganhar pontos e skins exclusivas.`;
        weekend.hidden = !e.weekend.on;
        weekend.textContent = `Evento de fim de semana: pontos em dobro (x${e.weekend.mult}) até domingo à noite.`;

        barWrap.hidden = tiersEl.hidden = me.hidden = topEl.hidden = topTitle.hidden = !hasSeason;
        if (hasSeason) {
            const max = s.tiers.length ? s.tiers[s.tiers.length - 1].p : 1;
            bar.style.width = `${Math.min(100, Math.round((s.points / max) * 100))}%`;
            const next = s.tiers.find((t) => s.points < t.p);
            me.innerHTML = `<b>${s.points}</b> pontos` + (s.rank ? ` · posição <b>${s.rank}</b>` : "") +
                (next ? ` · próximo: <b>${esc(next.n)}</b> com ${next.p}` : s.tiers.length ? " · todos os prêmios ganhos" : "");
            tiersEl.innerHTML = "";
            s.tiers.forEach((t) => {
                const got = Season.owns(t.s);
                const last = t === s.tiers[s.tiers.length - 1];
                const d = document.createElement("div");
                d.className = `season-tier${got ? " got" : ""}`;
                d.innerHTML = `<span class="season-skin" style="background-image:url(./assets/skins/legendary/${esc(t.f)}.webp)"></span>` +
                    `<em>${esc(t.n)}</em><small>${got ? "Ganho" : `${t.p} pts`}${last ? " · exclusiva" : ""}</small>`;
                tiersEl.append(d);
            });
            topEl.innerHTML = rows(s.top, "Ninguém pontuou ainda. Seja o primeiro.");
        }

        challEl.innerHTML = e.challenges.length
            ? e.challenges.map((c) => `<li class="${c.d ? "done" : ""}"><span>${esc(challengeLabel(c))}</span><b>${c.d ? "Feito" : `${c.p}/${c.g}`}</b></li>`).join("")
            : '<li class="empty">Entre com sua conta para acompanhar os desafios.</li>';
        weekMe.textContent = e.points ? `Você: ${e.points} pontos${e.rank ? ` · posição ${e.rank}` : ""}` : "";
        weeklyEl.innerHTML = rows(e.top, "Ninguém pontuou nesta semana ainda.");

        inviteBox.textContent = e.invite
            ? `Cada amigo que jogar a primeira partida dá +${e.invite.mine} pontos para você e +${e.invite.friend} para ele. Amigos que já entraram: ${e.invite.friends}.`
            : "Entre com sua conta para ganhar pontos quando seus amigos jogarem.";
    }

    const refresh = () => {
        if (typeof Season.requestFresh === "function") Season.requestFresh();
        if (typeof Engage.requestFresh === "function") Engage.requestFresh();
    };
    Season.onChange(render);
    Engage.onChange(render);
    chip.addEventListener("click", () => { render(); modal.hidden = false; refresh(); });
    modal.addEventListener("click", (ev) => { if (ev.target === modal) modal.hidden = true; });
    q(".season-close").addEventListener("click", () => { modal.hidden = true; });
    window.addEventListener("keydown", (ev) => { if (ev.key === "Escape") modal.hidden = true; });
    render();
}
