import DailyRewards, { PACKS, FX, BUSH, GOAL_SECONDS } from "./DailyRewards.js";
import { T, nameOf, onLanguageChange } from "./Tr.js";
import { clipsSupported, clipsEnabled, setClipsEnabled } from "./Clips.js";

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

    const modal = el("div", "");
    modal.id = "daily-modal";
    modal.hidden = true;
    modal.innerHTML = `
        <div class="daily-card" role="dialog">
            <button class="daily-close" type="button" aria-label="Close">x</button>
            <h2 class="daily-h"></h2>
            <p class="daily-sub daily-intro"></p>
            <div class="daily-streak"></div>
            <div class="daily-bar"><i></i></div>
            <div class="daily-bar-label"></div>
            <div class="daily-upcoming"></div>
            <div class="daily-grid"></div>
            <h3 class="daily-fx-h"></h3>
            <p class="daily-sub daily-fx-sub"></p>
            <div class="daily-perks daily-fx"></div>
            <h3 class="daily-bush-h"></h3>
            <p class="daily-sub daily-bush-sub"></p>
            <div class="daily-perks daily-bush"></div>
            <button type="button" class="daily-invite" data-invite></button>
        </div>`;
    document.body.append(chip, modal);

    const toast = el("div", "");
    toast.id = "daily-toast";
    toast.hidden = true;
    document.body.append(toast);

    const q = (sel) => modal.querySelector(sel);
    const grid = q(".daily-grid");
    const streakEl = q(".daily-streak");
    const upcomingEl = q(".daily-upcoming");
    const fxEl = q(".daily-fx");
    const bushEl = q(".daily-bush");
    const bar = q(".daily-bar i");
    const barLabel = q(".daily-bar-label");
    let toastTimer = 0;

    function render () {
        const streak = DailyRewards.streak;
        const secs = DailyRewards.secsToday;
        const done = DailyRewards.doneToday;
        const pct = Math.round((secs / GOAL_SECONDS) * 100);
        chip.innerHTML = `🔥 <b>${streak}</b> ${streak === 1 ? T("daily.chipDay") : T("daily.chipDays")} · ${done ? T("daily.chipDone") : `${Math.floor(secs / 60)}/30 min`}`;
        chip.classList.toggle("done", done);
        chip.classList.toggle("warn", streak > 0 && !done);
        chip.setAttribute("aria-label", T("daily.title"));
        bar.style.width = `${pct}%`;

        q(".daily-h").textContent = T("daily.title");
        q(".daily-intro").textContent = T("daily.sub");
        q(".daily-fx-h").textContent = T("daily.fxTitle");
        q(".daily-fx-sub").textContent = T("daily.fxSub");
        q(".daily-bush-h").textContent = T("daily.bushTitle");
        q(".daily-bush-sub").textContent = T("daily.bushSub");
        q(".daily-invite").textContent = T("invite.button");

        barLabel.textContent = !DailyRewards.loggedIn
            ? T("daily.loginHint")
            : done
                ? T("daily.doneHint")
                : T("daily.todayHint", { t: mmss(secs) });
        const next = DailyRewards.nextPack();
        streakEl.innerHTML = `<span class="daily-flame"><b>${streak}</b> ${streak === 1 ? T("daily.streakDay") : T("daily.streakDays")}</span>` +
            `<span class="daily-next">${next ? T("daily.nextPack", { name: `<b>${nameOf(next.slug, next.name)}</b>`, day: next.day }) : T("daily.allPacks")}</span>`;

        const rewards = [
            ...PACKS.map((x) => ({ day: x.day, text: T("daily.rewardPack", { name: nameOf(x.slug, x.name) }) })),
            ...FX.map((x) => ({ day: x.day, text: T("daily.rewardFx", { name: nameOf(x.id, x.name) }) })),
            ...BUSH.map((x) => ({ day: x.day, text: T("daily.rewardBush", { name: nameOf(x.id, x.name) }) }))
        ].filter((r) => r.day > streak).sort((a, b) => a.day - b.day);
        const nextDay = rewards.length ? rewards[0].day : 0;
        upcomingEl.innerHTML = rewards.length
            ? `<b>${T("daily.upcoming")}</b>` + rewards.filter((r) => r.day <= nextDay + 3).slice(0, 5)
                .map((r) => `<span><i>${T("daily.day", { n: r.day })}</i> ${r.text}</span>`).join("")
            : `<b>${T("daily.allRewards")}</b>`;

        const perkButtons = (host, kind, list) => {
            host.innerHTML = "";
            const current = kind === "fx" ? DailyRewards.state.fx : DailyRewards.state.bush;
            const none = el("button", `daily-perk${current ? "" : " equipped"}`, `<em>${T("daily.default")}</em><small>${current ? T("daily.equip") : T("daily.equipped")}</small>`);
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
                    `<span class="daily-swatch" style="background:${swatch}"></span><em>${nameOf(x.id, x.name)}</em><small>${owned ? (eq ? T("daily.equipped") : T("daily.equip")) : T("daily.day", { n: x.day })}</small>`);
                b.type = "button";
                b.disabled = !owned;
                b.addEventListener("click", () => DailyRewards.equipPerk(kind, x.id));
                host.append(b);
            });
        };
        perkButtons(fxEl, "fx", FX);
        perkButtons(bushEl, "bush", BUSH);

        grid.innerHTML = "";
        const none = el("button", `daily-pack${DailyRewards.equipped ? "" : " equipped"}`, `<span class="daily-tile daily-tile-none"></span><em>${T("daily.default")}</em><small>${T("daily.noPack")}</small>`);
        none.type = "button";
        none.addEventListener("click", () => DailyRewards.equip(""));
        grid.append(none);
        PACKS.forEach((p) => {
            const owned = DailyRewards.owned.includes(p.slug);
            const eq = DailyRewards.equipped === p.slug;
            const b = el("button", `daily-pack${owned ? "" : " locked"}${eq ? " equipped" : ""}`,
                `<span class="daily-tile" style="background-image:url(./assets/packs/${p.slug}.webp)"></span>` +
                `<em>${nameOf(p.slug, p.name)}</em><small>${owned ? (eq ? T("daily.equipped") : T("daily.equip")) : T("daily.day", { n: p.day })}</small>`);
            b.type = "button";
            b.disabled = !owned;
            b.addEventListener("click", () => DailyRewards.equip(p.slug));
            grid.append(b);
        });
    }

    function showToast (fresh, perks = []) {
        const names = fresh.map((p) => nameOf(p.slug, p.name))
            .concat(perks.map((p) => T(p.kind === "fx" ? "daily.toastFx" : "daily.toastBush", { name: nameOf(p.id, p.name) }))).join(", ");
        toast.innerHTML = `<b>${T("daily.toastDone")}</b><span>${T("daily.toastStreak", { n: DailyRewards.streak })}${names ? `. ${T("daily.toastNew", { names })}` : ""}</span>`;
        toast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { toast.hidden = true; }, 7000);
    }

    DailyRewards.onChange((_, info) => {
        render();
        if (info?.completed) showToast(info.fresh || [], info.freshPerks || []);
    });
    onLanguageChange(render);

    chip.addEventListener("click", () => { render(); modal.hidden = false; });
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });
    q(".daily-close").addEventListener("click", () => { modal.hidden = true; });
    window.addEventListener("keydown", (e) => { if (e.key === "Escape") modal.hidden = true; });
    render();
}

// The customization block (packs, bullet effects, bush colours) mounted inside another screen
export function mountCustomizer (host) {
    if (!host) return;
    const section = (title, sub, cls) => {
        const wrap = el("div", "unit-style-editor-section", "");
        wrap.innerHTML = `<div class="unit-style-editor-title"></div>${sub ? '<p class="daily-sub"></p>' : ""}<div class="${cls}"></div>`;
        host.append(wrap);
        return { title: wrap.querySelector(".unit-style-editor-title"), sub: wrap.querySelector(".daily-sub"), grid: wrap.querySelector("div:last-child") };
    };
    const packs = section("", false, "daily-grid");
    const fx = section("", true, "daily-perks");
    const bush = section("", true, "daily-perks");

    const perkButtons = (host2, kind, list) => {
        host2.innerHTML = "";
        const current = kind === "fx" ? DailyRewards.state.fx : DailyRewards.state.bush;
        const none = el("button", `daily-perk${current ? "" : " equipped"}`, `<em>${T("daily.default")}</em><small>${current ? T("daily.equip") : T("daily.equipped")}</small>`);
        none.type = "button";
        none.addEventListener("click", () => DailyRewards.equipPerk(kind, ""));
        host2.append(none);
        list.forEach((x) => {
            const owned = DailyRewards.perkOwned(kind, x);
            const eq = current === x.id;
            const swatch = kind === "fx"
                ? (x.colors[0] === "rainbow" ? "linear-gradient(90deg,#f33,#fc3,#3f6,#3cf,#a3f)" : `linear-gradient(90deg, transparent, ${x.colors[x.colors.length - 1]}, ${x.colors[0]})`)
                : `linear-gradient(135deg, ${x.pal[2]}, ${x.pal[3]})`;
            const b = el("button", `daily-perk${owned ? "" : " locked"}${eq ? " equipped" : ""}`,
                `<span class="daily-swatch" style="background:${swatch}"></span><em>${nameOf(x.id, x.name)}</em><small>${owned ? (eq ? T("daily.equipped") : T("daily.equip")) : T("daily.day", { n: x.day })}</small>`);
            b.type = "button";
            b.disabled = !owned;
            b.addEventListener("click", () => DailyRewards.equipPerk(kind, x.id));
            host2.append(b);
        });
    };

    const render = () => {
        packs.title.textContent = T("custom.packs");
        fx.title.textContent = T("daily.fxTitle");
        fx.sub.textContent = T("daily.fxSub");
        bush.title.textContent = T("daily.bushTitle");
        bush.sub.textContent = T("daily.bushSub");
        packs.grid.innerHTML = "";
        const none = el("button", `daily-pack${DailyRewards.equipped ? "" : " equipped"}`, `<span class="daily-tile daily-tile-none"></span><em>${T("daily.default")}</em><small>${T("daily.noPack")}</small>`);
        none.type = "button";
        none.addEventListener("click", () => DailyRewards.equip(""));
        packs.grid.append(none);
        PACKS.forEach((p) => {
            const owned = DailyRewards.owned.includes(p.slug);
            const eq = DailyRewards.equipped === p.slug;
            const b = el("button", `daily-pack${owned ? "" : " locked"}${eq ? " equipped" : ""}`,
                `<span class="daily-tile" style="background-image:url(./assets/packs/${p.slug}.webp)"></span>` +
                `<em>${nameOf(p.slug, p.name)}</em><small>${owned ? (eq ? T("daily.equipped") : T("daily.equip")) : T("daily.day", { n: p.day })}</small>`);
            b.type = "button";
            b.disabled = !owned;
            b.addEventListener("click", () => DailyRewards.equip(p.slug));
            packs.grid.append(b);
        });
        perkButtons(fx.grid, "fx", FX);
        perkButtons(bush.grid, "bush", BUSH);
    };
    DailyRewards.onChange(render);
    onLanguageChange(render);
    render();

    // Opt-in video clips of the end of each match
    if (clipsSupported()) {
        const wrap = el("div", "unit-style-editor-section", "");
        wrap.innerHTML = '<label class="clips-toggle"><input type="checkbox"><span></span></label><p class="daily-sub"></p>';
        const box = wrap.querySelector("input");
        box.checked = clipsEnabled();
        box.addEventListener("change", () => setClipsEnabled(box.checked));
        const paint = () => {
            wrap.querySelector("span").textContent = T("clips.label");
            wrap.querySelector("p").textContent = T("clips.hint");
        };
        onLanguageChange(paint);
        paint();
        host.append(wrap);
    }
}
