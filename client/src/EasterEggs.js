// Small hidden surprises: secret nicknames, chat codes and score milestones. Cosmetic only.

// Secret nicknames. Every entry is a "style": ring + emoji above the core, optional orbiting emojis,
// and the colour that glows around that player's soldiers. Legendary ones are hard to guess.
const SECRET_NICKS = {
    warhex: { emoji: "\u{1F451}", ring: "#ffc857", unit: "#ffc857" },
    neon: { emoji: "\u26A1", ring: "#60eaff", unit: "#60eaff" },
    lenda: { emoji: "\u{1F525}", ring: "#ff7a3c", unit: "#ff7a3c" },
    retro: { emoji: "\u{1F579}\uFE0F", ring: "#57f287", unit: "#57f287" },
    pixel: { emoji: "\u{1F308}", ring: "rainbow", unit: "rainbow" },
    moderno: { emoji: "\u2B50", ring: "#ff7ad9", unit: "#ff7ad9" },
    // Legendary
    bigbang: { emoji: "\u{1F30C}", ring: "#8f6bff", unit: "#b79cff", orbit: ["\u2728", "\u2B50", "\u2728"] },
    hexlendario: { emoji: "\u{1F409}", ring: "rainbow", unit: "rainbow", orbit: ["\u{1F525}", "\u{1F525}", "\u{1F525}", "\u{1F525}"] },
    astral: { emoji: "\u{1FA90}", ring: "#60eaff", unit: "#9be7ff", orbit: ["\u{1FA90}", "\u{1F31F}"] },
    eldorado: { emoji: "\u{1F48E}", ring: "#ffd54a", unit: "#ffd54a", orbit: ["\u{1F48E}", "\u{1F4B0}", "\u{1F48E}"] },
    ragnarok: { emoji: "\u26A1", ring: "#9aa7ff", unit: "#c7ceff", orbit: ["\u26A1", "\u26A1", "\u26A1"] },
    kraken: { emoji: "\u{1F419}", ring: "#3dd1c8", unit: "#3dd1c8", orbit: ["\u{1F30A}", "\u{1F30A}", "\u{1F419}"] },
    valhalla: { emoji: "\u{1F6E1}\uFE0F", ring: "#d9e2ff", unit: "#d9e2ff", orbit: ["\u2694\uFE0F", "\u{1F6E1}\uFE0F"] },
    phoenix: { emoji: "\u{1F985}", ring: "#ff6a2a", unit: "#ff9a5a", orbit: ["\u{1F525}", "\u{1FAB6}", "\u{1F525}"] },
    cthulhu: { emoji: "\u{1F441}\uFE0F", ring: "#7cff9a", unit: "#7cff9a", orbit: ["\u{1F441}\uFE0F", "\u{1F441}\uFE0F"] },
    omega: { emoji: "\u267E\uFE0F", ring: "#ffffff", unit: "#ffffff", orbit: ["\u03A9", "\u03A9", "\u03A9"] }
};

// Subscriber pack: wearing one of these skins also gives a matching soldier look, an aura around the
// core and orbiting sparks. The skin id travels with the player, so everybody sees it.
const SKIN_STYLES = {
    161: { emoji: "\u{1F30C}", ring: "#46f0b4", unit: "#46f0b4", orbit: ["\u2728", "\u{1F30C}", "\u2728"], aura: "#46f0b4" },
    162: { emoji: "\u{1F30B}", ring: "#ff8a24", unit: "#ff8a24", orbit: ["\u{1F525}", "\u{1F525}", "\u{1F30B}"], aura: "#ff6a10" },
    163: { emoji: "\u{1F48E}", ring: "rainbow", unit: "rainbow", orbit: ["\u{1F48E}", "\u2728", "\u{1F48E}", "\u2728"], aura: "#e08af0" },
    164: { emoji: "\u{1F329}\uFE0F", ring: "#7ea8ff", unit: "#bcd0ff", orbit: ["\u26A1", "\u26A1", "\u26A1"], aura: "#7ea8ff" },
    165: { emoji: "\u{1F451}", ring: "#ffd36e", unit: "#ffd36e", orbit: ["\u{1F451}", "\u2728", "\u{1F451}"], aura: "#ffc94a" },
    // Supporter pack
    166: { emoji: "\u{1F338}", ring: "#ffb3d1", unit: "#ffb3d1", orbit: ["\u{1F338}", "\u{1F338}", "\u{1F338}"], aura: "#ff9ac4" },
    167: { emoji: "\u{1FABC}", ring: "#3de0e0", unit: "#6af0ff", orbit: ["\u{1FABC}", "\u{1F30A}", "\u{1FABC}"], aura: "#2fd0d8" },
    168: { emoji: "\u{1F305}", ring: "#ff5ad8", unit: "#ff78e0", orbit: ["\u{1F305}", "\u2728"], aura: "#ff4ad0" },
    169: { emoji: "\u{1F48E}", ring: "#4fe09a", unit: "#7affc0", orbit: ["\u{1F48E}", "\u2728", "\u{1F48E}"], aura: "#3fd88a" },
    170: { emoji: "\u{1F607}", ring: "#ffd880", unit: "#fff0b8", orbit: ["\u{1FABD}", "\u2728", "\u{1FABD}"], aura: "#ffe39a" },
    // Welcome gift for the Discord login: a warm golden hearth with embers
    171: { emoji: "\u{1F3E0}", ring: "#ffd27a", unit: "#ffc46b", orbit: ["\u2728", "\u{1F525}", "\u2728", "\u{1F9E1}"], aura: "#ffb450" },
    // Level milestones (10, 20, 30, 40)
    26: { emoji: "\u2B50", ring: "#d9a45a", unit: "#e0b070", orbit: ["\u2B50", "\u2728"], aura: "#d9a45a" },
    36: { emoji: "\u{1F48E}", ring: "#7ee0ff", unit: "#a8ecff", orbit: ["\u{1F48E}", "\u2728", "\u{1F48E}"], aura: "#5fd0f5" },
    46: { emoji: "\u2604\uFE0F", ring: "#ff9ad0", unit: "#ffb8e0", orbit: ["\u2604\uFE0F", "\u2728", "\u2604\uFE0F"], aura: "#ff7ac0" },
    56: { emoji: "\u{1F451}", ring: "#ffd36e", unit: "#ffe08a", orbit: ["\u{1F451}", "\u2728", "\u{1F525}", "\u2728"], aura: "#ffc94a" }
};

// Style of a player: the secret nickname first, then the skin reward.
export function playerStyle (player) {
    return secretNick(player?.name) || SKIN_STYLES[Number(player?.skinID)] || null;
}

export function secretNick (name) {
    const key = String(name || "").toLowerCase().trim();
    return SECRET_NICKS[key] || null;
}

// Ring colour of a secret nick; "rainbow" cycles through the hue wheel.
export function secretRingColor (info) {
    if (!info) return null;
    if (info.ring === "rainbow") return `hsl(${(Date.now() / 12) % 360}, 90%, 62%)`;
    return info.ring;
}

// Colour of the glow around a secret-nick player's soldiers.
export function secretUnitColor (info) {
    if (!info) return null;
    if (info.unit === "rainbow") return `hsl(${(Date.now() / 12) % 360}, 90%, 62%)`;
    return info.unit;
}

function overlayCanvas (ms) {
    const canvas = document.createElement("canvas");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    canvas.style.cssText = "position:fixed;inset:0;z-index:9999;pointer-events:none;";
    document.body.appendChild(canvas);
    const stop = Date.now() + ms;
    return { canvas, ctx: canvas.getContext("2d"), alive: () => Date.now() < stop, remove: () => canvas.remove() };
}

function confetti () {
    const layer = overlayCanvas(4500);
    const colors = ["#8f6bff", "#60eaff", "#ffc857", "#ff5c6c", "#57f287"];
    const bits = Array.from({ length: 140 }, () => ({
        x: Math.random() * layer.canvas.width,
        y: -20 - Math.random() * layer.canvas.height * 0.5,
        vy: 2 + Math.random() * 4,
        vx: -1.5 + Math.random() * 3,
        size: 5 + Math.random() * 6,
        color: colors[(Math.random() * colors.length) | 0]
    }));
    const frame = () => {
        if (!layer.alive()) { layer.remove(); return; }
        layer.ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
        for (const b of bits) {
            b.x += b.vx; b.y += b.vy;
            layer.ctx.fillStyle = b.color;
            layer.ctx.fillRect(b.x, b.y, b.size, b.size * 0.6);
        }
        requestAnimationFrame(frame);
    };
    frame();
}

// Light, see-through weather: sparse emojis that never hide the battlefield.
function emojiWeather (emoji, rising, count = 36, ms = 3500) {
    const layer = overlayCanvas(ms);
    const items = Array.from({ length: count }, () => ({
        x: Math.random() * layer.canvas.width,
        y: Math.random() * layer.canvas.height,
        v: 1.2 + Math.random() * 2.2,
        size: 16 + Math.random() * 14,
        sway: Math.random() * Math.PI * 2
    }));
    const frame = () => {
        if (!layer.alive()) { layer.remove(); return; }
        layer.ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
        layer.ctx.globalAlpha = 0.8;
        for (const it of items) {
            it.y += rising ? -it.v : it.v;
            it.sway += 0.04;
            it.x += Math.sin(it.sway) * 0.8;
            if (it.y > layer.canvas.height + 20) it.y = -20;
            if (it.y < -20) it.y = layer.canvas.height + 20;
            layer.ctx.font = `${it.size}px sans-serif`;
            layer.ctx.fillText(emoji, it.x, it.y);
        }
        requestAnimationFrame(frame);
    };
    frame();
}

function auraPulse () {
    const glow = document.createElement("div");
    glow.style.cssText = "position:fixed;inset:0;z-index:9998;pointer-events:none;box-shadow:inset 0 0 160px 40px rgba(143,107,255,0.65);transition:opacity 1.6s ease;opacity:1;";
    document.body.appendChild(glow);
    requestAnimationFrame(() => { glow.style.opacity = "0"; });
    setTimeout(() => glow.remove(), 1800);
}

const CODES = {
    "/konami": { run: confetti, key: "egg.konami" },
    "/pizza": { run: () => emojiWeather("\u{1F355}", false), key: "egg.pizza" },
    "/gelo": { run: () => emojiWeather("\u2744\uFE0F", false, 48), key: "egg.gelo" },
    "/fogo": { run: () => emojiWeather("\u{1F525}", true, 30), key: "egg.fogo" },
    "/aura": { run: auraPulse, key: "egg.aura" },
    "/bloble": { run: null, key: "egg.bloble" }
};

// Returns true when the chat line was a code (it then is not sent to the server).
export function runChatCode (text, ui) {
    const code = CODES[String(text || "").trim().toLowerCase()];
    if (!code) return false;
    try { code.run?.(); } catch (e) { /* cosmetic: ignore */ }
    ui.addChatMessage("System", ui.t(code.key), "#ffc857");
    ui.core?.networkManager?.sendEgg?.("code:" + String(text).trim().toLowerCase().slice(1));
    return true;
}

const MILESTONES = [
    { score: 1000000, key: "egg.milestone1" },
    { score: 10000000, key: "egg.milestone2" },
    { score: 100000000, key: "egg.milestone3" }
];
let reachedMilestone = -1;

export function checkScoreMilestone (score, ui) {
    for (let i = MILESTONES.length - 1; i > reachedMilestone; i--) {
        if (score >= MILESTONES[i].score) {
            reachedMilestone = i;
            const text = ui.t(MILESTONES[i].key);
            ui.addChatMessage("System", text, "#ffc857");
            ui.showBossBanner?.(text);
            ui.core?.networkManager?.sendEgg?.(["score:1m", "score:10m", "score:100m"][i]);
            return;
        }
    }
}

export function resetScoreMilestones () {
    reachedMilestone = -1;
}

// Smoke cloud for everybody (the /fumaca troll): soft grey puffs drift over the screen for a while.
export function showSmokeCloud (ms = 9000) {
    const layer = overlayCanvas(ms);
    const start = Date.now();
    const puffs = Array.from({ length: 26 }, () => ({
        x: Math.random() * layer.canvas.width,
        y: Math.random() * layer.canvas.height,
        r: 110 + Math.random() * 190,
        vx: -0.35 + Math.random() * 0.7,
        vy: -0.25 + Math.random() * 0.4,
        shade: 150 + Math.floor(Math.random() * 60)
    }));
    const frame = () => {
        if (!layer.alive()) { layer.remove(); return; }
        const t = (Date.now() - start) / ms;
        const fade = t < 0.15 ? t / 0.15 : t > 0.8 ? (1 - t) / 0.2 : 1;
        layer.ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
        for (const p of puffs) {
            p.x += p.vx;
            p.y += p.vy;
            const g = layer.ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
            g.addColorStop(0, `rgba(${p.shade}, ${p.shade}, ${p.shade}, ${0.55 * fade})`);
            g.addColorStop(1, `rgba(${p.shade}, ${p.shade}, ${p.shade}, 0)`);
            layer.ctx.fillStyle = g;
            layer.ctx.beginPath();
            layer.ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            layer.ctx.fill();
        }
        requestAnimationFrame(frame);
    };
    frame();
}
