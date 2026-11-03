import DailyRewards, { PACKS, FX, BUSH, GOAL_SECONDS } from "./DailyRewards.js";

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function el (tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
}

export function initDailyPanel () {
    if (document.getElementById("daily-chip")) return;

    const chip = el("button", "", "");
    chip.id = "daily-chip";
    chip.type = "button";
    chip.setAttribute("aria-label", "Missão diária");

    const modal = el("div", "");
    modal.id = "daily-modal";
    modal.hidden = true;
    modal.innerHTML = `
        <div class="daily-card" role="dialog" aria-label="Missão diária">
            <button class="daily-close" type="button" aria-label="Fechar">x</button>
            <h2>Missão diária</h2>
            <p class="daily-sub">Jogue 30 minutos por dia para manter a sequência e liberar pacotes de skins para unidades e construções.</p>
            <div class="daily-streak"></div>
            <div class="daily-bar"><i></i></div>
            <div class="daily-bar-label"></div>
            <div class="daily-upcoming"></div>
            <div class="daily-grid"></div>
            <h3>Efeitos de tiro</h3>
            <p class="daily-sub">Todos veem o efeito das suas balas.</p>
            <div class="daily-perks daily-fx"></div>
            <h3>Cores das moitas</h3>
            <p class="daily-sub">A cor muda as moitas só na sua tela.</p>
            <div class="daily-perks daily-bush"></div>
            <button type="button" class="daily-invite" data-invite>Convidar amigo</button>
        </div>`;
    document.body.append(chip, modal);

    const toast = el("div", "");
    toast.id = "daily-toast";
    toast.hidden = true;
    document.body.append(toast);

    const grid = modal.querySelector(".daily-grid");
    const streakEl = modal.querySelector(".daily-streak");
    const upcomingEl = modal.querySelector(".daily-upcoming");
    const fxEl = modal.querySelector(".daily-fx");
    const bushEl = modal.querySelector(".daily-bush");
    const bar = modal.querySelector(".daily-bar i");
    const barLabel = modal.querySelector(".daily-bar-label");
    let toastTimer = 0;

    function render () {
        const streak = DailyRewards.streak;
        const secs = DailyRewards.secsToday;
        const done = DailyRewards.doneToday;
        const pct = Math.round((secs / GOAL_SECONDS) * 100);
        chip.innerHTML = `<b>${streak}</b> ${streak === 1 ? "dia" : "dias"} · ${done ? "meta cumprida" : `${Math.floor(secs / 60)}/30 min`}`;
        chip.classList.toggle("done", done);
        chip.classList.toggle("warn", streak > 0 && !done);
        bar.style.width = `${pct}%`;
        barLabel.textContent = !DailyRewards.loggedIn
            ? "Entre com sua conta para contar a sequência. O tempo é contado pelo servidor."
            : done
                ? "Meta de hoje cumprida. Volte amanhã para continuar a sequência."
                : `Hoje: ${mmss(secs)} de 30:00 (conta só jogando de verdade, parado não conta)`;
        const next = DailyRewards.nextPack();
        streakEl.innerHTML = `<span class="daily-flame"><b>${streak}</b> ${streak === 1 ? "dia seguido" : "dias seguidos"}</span>` +
            `<span class="daily-next">${next ? `Próximo pacote: <b>${next.name}</b> no dia ${next.day}` : "Todos os pacotes liberados"}</span>`;

        const rewards = [
            ...PACKS.map((x) => ({ day: x.day, text: `Pacote ${x.name}` })),
            ...FX.map((x) => ({ day: x.day, text: `Efeito de tiro ${x.name}` })),
            ...BUSH.map((x) => ({ day: x.day, text: `Moitas ${x.name}` }))
        ].filter((r) => r.day > streak).sort((a, b) => a.day - b.day);
        const nextDay = rewards.length ? rewards[0].day : 0;
        upcomingEl.innerHTML = rewards.length
            ? `<b>Próximos prêmios</b>` + rewards.filter((r) => r.day === nextDay || r.day <= nextDay + 3).slice(0, 5)
                .map((r) => `<span><i>Dia ${r.day}</i> ${r.text}</span>`).join("")
            : "<b>Todos os prêmios liberados</b>";

        const perkButtons = (host, kind, list) => {
            host.innerHTML = "";
            const current = kind === "fx" ? DailyRewards.state.fx : DailyRewards.state.bush;
            const none = el("button", `daily-perk${current ? "" : " equipped"}`, `<em>Padrão</em><small>${current ? "Equipar" : "Equipado"}</small>`);
            none.type = "button";
            none.addEventListener("click", () => DailyRewards.equipPerk(kind, ""));
            host.append(none);
            list.forEach((x) => {
                const owned = DailyRewards.perkOwned(kind, x);
                const eq = current === x.id;
                const swatch = kind === "fx"
                    ? (x.colors[0] === "rainbow" ? "linear-gradient(90deg,#f33,#fc3,#3f6,#3cf,#a3f)" : `linear-gradient(90deg, transparent, ${x.colors[x.colors.length - 1]}, ${x.colors[0]})`)
                    : `linear-gradient(135deg, ${x.pal[2]}, ${x.pal[3]})`;
                const b = el("button", `daily-perk${owned ? "" : " locked"}${eq ? " equipped" : ""}`,
                    `<span class="daily-swatch" style="background:${swatch}"></span><em>${x.name}</em><small>${owned ? (eq ? "Equipado" : "Equipar") : `Dia ${x.day}`}</small>`);
                b.type = "button";
                b.disabled = !owned;
                b.addEventListener("click", () => DailyRewards.equipPerk(kind, x.id));
                host.append(b);
            });
        };
        perkButtons(fxEl, "fx", FX);
        perkButtons(bushEl, "bush", BUSH);

        grid.innerHTML = "";
        const none = el("button", `daily-pack${DailyRewards.equipped ? "" : " equipped"}`, `<span class="daily-tile daily-tile-none"></span><em>Padrão</em><small>Sem pacote</small>`);
        none.type = "button";
        none.addEventListener("click", () => DailyRewards.equip(""));
        grid.append(none);
        PACKS.forEach((p) => {
            const owned = DailyRewards.owned.includes(p.slug);
            const eq = DailyRewards.equipped === p.slug;
            const b = el("button", `daily-pack${owned ? "" : " locked"}${eq ? " equipped" : ""}`,
                `<span class="daily-tile" style="background-image:url(./assets/packs/${p.slug}.webp)"></span>` +
                `<em>${p.name}</em><small>${owned ? (eq ? "Equipado" : "Equipar") : `Dia ${p.day}`}</small>`);
            b.type = "button";
            b.disabled = !owned;
            b.addEventListener("click", () => DailyRewards.equip(p.slug));
            grid.append(b);
        });
    }

    function showToast (fresh, perks = []) {
        const names = fresh.map((p) => p.name).concat(perks.map((p) => (p.kind === "fx" ? `efeito ${p.name}` : `moitas ${p.name}`))).join(", ");
        toast.innerHTML = names
            ? `<b>Meta diária cumprida</b><span>Sequência: ${DailyRewards.streak} dias. Novo: ${names}</span>`
            : `<b>Meta diária cumprida</b><span>Sequência: ${DailyRewards.streak} dias</span>`;
        toast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { toast.hidden = true; }, 7000);
    }

    DailyRewards.onChange((_, info) => {
        render();
        if (info?.completed) showToast(info.fresh || [], info.freshPerks || []);
    });

    chip.addEventListener("click", () => { render(); modal.hidden = false; });
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });
    modal.querySelector(".daily-close").addEventListener("click", () => { modal.hidden = true; });
    window.addEventListener("keydown", (e) => { if (e.key === "Escape") modal.hidden = true; });
    render();
}
