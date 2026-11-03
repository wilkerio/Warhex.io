import DailyRewards, { PACKS, GOAL_SECONDS } from "./DailyRewards.js";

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
            <div class="daily-grid"></div>
            <button type="button" class="daily-invite" data-invite>Convidar amigo</button>
        </div>`;
    document.body.append(chip, modal);

    const toast = el("div", "");
    toast.id = "daily-toast";
    toast.hidden = true;
    document.body.append(toast);

    const grid = modal.querySelector(".daily-grid");
    const streakEl = modal.querySelector(".daily-streak");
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

    function showToast (fresh) {
        const names = fresh.map((p) => p.name).join(", ");
        toast.innerHTML = fresh.length
            ? `<b>Meta diária cumprida</b><span>Sequência: ${DailyRewards.streak} dias. Novo pacote: ${names}</span>`
            : `<b>Meta diária cumprida</b><span>Sequência: ${DailyRewards.streak} dias</span>`;
        toast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { toast.hidden = true; }, 7000);
    }

    DailyRewards.onChange((_, info) => {
        render();
        if (info?.completed) showToast(info.fresh || []);
    });

    chip.addEventListener("click", () => { render(); modal.hidden = false; });
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });
    modal.querySelector(".daily-close").addEventListener("click", () => { modal.hidden = true; });
    window.addEventListener("keydown", (e) => { if (e.key === "Escape") modal.hidden = true; });
    render();
}
