// Watches /version.json; when a new version is published, shows a 5-4-3-2-1 countdown and reloads the page.
const CHECK_EVERY_MS = 45_000;
const COUNTDOWN_FROM = 5;

function isOfficialHost() {
    const host = window.location.hostname;
    return host === "warhex.io" || host === "www.warhex.io";
}

async function fetchVersion() {
    try {
        const response = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) return null;
        const json = await response.json();
        return json && json.v ? String(json.v) : null;
    } catch (error) {
        return null;
    }
}

function showCountdown() {
    if (document.getElementById("wx-update-toast")) return;
    const box = document.createElement("div");
    box.id = "wx-update-toast";
    box.setAttribute("role", "alert");
    box.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:2147483000;padding:14px 22px;border-radius:14px;"
        + "background:rgba(22,10,52,.96);border:1px solid rgba(143,107,255,.7);box-shadow:0 0 30px rgba(143,107,255,.45);"
        + "font:800 16px 'Ubuntu',Arial,sans-serif;color:#f1ecff;text-align:center;max-width:92vw";
    document.body.appendChild(box);
    let left = COUNTDOWN_FROM;
    const render = () => {
        box.innerHTML = `Nova versão do Warhex.io! Atualizando em <span style="color:#60eaff;font-size:22px">${left}</span>…`
            + `<div style="font:600 12px Arial;color:#d8ccff;margin-top:4px">New version! Updating in ${left}…</div>`;
    };
    render();
    const timer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
            clearInterval(timer);
            window.location.reload();
            return;
        }
        render();
    }, 1000);
}

export function initUpdateWatcher() {
    if (!isOfficialHost() || window.__WARHEX_UPDATE_WATCHER__) return;
    window.__WARHEX_UPDATE_WATCHER__ = true;
    let current = null;
    const check = async () => {
        const latest = await fetchVersion();
        if (!latest) return;
        if (current === null) { current = latest; return; }
        if (latest !== current) showCountdown();
    };
    check();
    setInterval(check, CHECK_EVERY_MS);
}
