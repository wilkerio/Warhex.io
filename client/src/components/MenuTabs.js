// Splits the main menu card into two screens so nothing is cut off on short windows:
// "Play" (skin, name, mode, play, tutorial, support) and "Account" (missions, level, stats, login).
// Only toggles a data attribute on #account-container; the existing logic keeps working untouched.

import { T, onLanguageChange } from "./Tr.js";

const KEY = "warhex_menu_tab";

export function initMenuTabs () {
    // For now the game has a single public mode: everybody plays Overdrive (the FFA picker is hidden in CSS)
    try { localStorage.setItem("menuSelectedMode", "overdrive"); } catch {}
    const container = document.getElementById("account-container");
    if (!container || document.getElementById("menu-tabs")) return;

    const bar = document.createElement("div");
    bar.id = "menu-tabs";
    bar.setAttribute("role", "tablist");
    bar.innerHTML = `<button type="button" role="tab" data-tab="play"></button><button type="button" role="tab" data-tab="account"></button>`;
    container.prepend(bar);

    const set = (tab) => {
        container.dataset.tab = tab;
        document.body.dataset.menuTab = tab;
        bar.querySelectorAll("button").forEach((b) => {
            const on = b.dataset.tab === tab;
            b.classList.toggle("on", on);
            b.setAttribute("aria-selected", on ? "true" : "false");
        });
        try { localStorage.setItem(KEY, tab); } catch {}
    };
    const labels = () => {
        bar.querySelector('[data-tab="play"]').textContent = T("tab.play");
        bar.querySelector('[data-tab="account"]').textContent = T("tab.account");
    };

    bar.addEventListener("click", (e) => {
        const b = e.target.closest && e.target.closest("button[data-tab]");
        if (b) set(b.dataset.tab);
    });
    onLanguageChange(labels);

    let saved = "play";
    try { saved = localStorage.getItem(KEY) === "account" ? "account" : "play"; } catch {}
    labels();
    set(saved);
}
