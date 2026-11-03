// Touch controls for phones/tablets: a stick to move the camera, a "move" mode that turns the
// next tap into a right click (send troops), quick selection buttons and pinch to zoom.
// Everything goes through the same key/mouse paths the game already has, so keybinds still apply.

import { T, onLanguageChange } from "./Tr.js";

const isTouchDevice = () => {
    try {
        return window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
    } catch {
        return false;
    }
};

export function initMobileControls () {
    if (!isTouchDevice() || document.getElementById("mobile-controls")) return;
    document.body.classList.add("touch");

    const root = document.createElement("div");
    root.id = "mobile-controls";
    root.hidden = true;
    root.innerHTML = `
        <div class="mc-stick" aria-label="Move camera"><i></i></div>
        <div class="mc-buttons">
            <button type="button" data-act="move" class="mc-move">${T("mc.move")}</button>
            <button type="button" data-act="selectAllUnits" data-key="e">${T("mc.all")}</button>
            <button type="button" data-act="selectCommander" data-key="c">${T("mc.commander")}</button>
            <button type="button" data-act="centerBaseView" data-key="j">${T("mc.base")}</button>
            <button type="button" data-act="returnToBase" data-key="r">${T("mc.retreat")}</button>
        </div>`;
    document.body.append(root);
    onLanguageChange(() => {
        const labels = { move: "mc.move", selectAllUnits: "mc.all", selectCommander: "mc.commander", centerBaseView: "mc.base", returnToBase: "mc.retreat" };
        root.querySelectorAll(".mc-buttons button").forEach((b) => { if (labels[b.dataset.act]) b.innerHTML = T(labels[b.dataset.act]); });
    });

    const core = () => window.__warhexCore;
    const stick = root.querySelector(".mc-stick");
    const knob = stick.querySelector("i");
    const held = new Set();

    const fireKey = (key, type) => {
        document.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }));
    };
    const setDir = (keys) => {
        ["w", "a", "s", "d"].forEach((k) => {
            const want = keys.has(k);
            if (want && !held.has(k)) { held.add(k); fireKey(k, "keydown"); }
            if (!want && held.has(k)) { held.delete(k); fireKey(k, "keyup"); }
        });
    };

    // --- stick
    let stickId = null;
    const moveStick = (e) => {
        const r = stick.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        let dx = e.clientX - cx;
        let dy = e.clientY - cy;
        const max = r.width / 2;
        const len = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, len / max);
        knob.style.transform = `translate(${(dx / len) * k * max * 0.6}px, ${(dy / len) * k * max * 0.6}px)`;
        const keys = new Set();
        if (k > 0.3) {
            if (dy < -max * 0.3) keys.add("w");
            if (dy > max * 0.3) keys.add("s");
            if (dx < -max * 0.3) keys.add("a");
            if (dx > max * 0.3) keys.add("d");
        }
        setDir(keys);
    };
    const endStick = () => {
        stickId = null;
        knob.style.transform = "";
        setDir(new Set());
    };
    stick.addEventListener("pointerdown", (e) => {
        stickId = e.pointerId;
        stick.setPointerCapture(e.pointerId);
        moveStick(e);
        e.preventDefault();
    });
    stick.addEventListener("pointermove", (e) => { if (e.pointerId === stickId) moveStick(e); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => stick.addEventListener(t, endStick));

    // --- buttons
    let moveMode = false;
    const moveBtn = root.querySelector(".mc-move");
    const setMoveMode = (on) => {
        moveMode = on;
        moveBtn.classList.toggle("on", on);
    };
    root.querySelectorAll(".mc-buttons button").forEach((btn) => {
        btn.addEventListener("click", () => {
            if (btn.dataset.act === "move") { setMoveMode(!moveMode); return; }
            const ui = core()?.uiManager;
            const key = ui?.getHudKeybind?.(btn.dataset.act, btn.dataset.key) || btn.dataset.key;
            fireKey(key, "keydown");
            fireKey(key, "keyup");
        });
    });

    // --- canvas gestures: tap in move mode = right click, two fingers = zoom
    const hookCanvas = () => {
        const canvas = core()?.canvas;
        if (!canvas || canvas.dataset.mcHooked) return !!canvas;
        canvas.dataset.mcHooked = "1";
        canvas.style.touchAction = "none";
        let pinch = 0;
        const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
        canvas.addEventListener("touchstart", (e) => { pinch = e.touches.length === 2 ? dist(e.touches) : 0; }, { passive: true });
        canvas.addEventListener("touchmove", (e) => {
            if (e.touches.length !== 2) return;
            const d = dist(e.touches);
            if (pinch) {
                const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
                const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
                window.dispatchEvent(new WheelEvent("wheel", { deltaY: (pinch - d) * 4, clientX: mx, clientY: my, cancelable: true }));
            }
            pinch = d;
            e.preventDefault();
        }, { passive: false });
        canvas.addEventListener("touchend", (e) => {
            if (!moveMode || e.changedTouches.length !== 1 || e.touches.length) return;
            const t = e.changedTouches[0];
            e.preventDefault(); // no emulated left click
            window.dispatchEvent(new MouseEvent("mousemove", { clientX: t.clientX, clientY: t.clientY }));
            canvas.dispatchEvent(new MouseEvent("contextmenu", { clientX: t.clientX, clientY: t.clientY, button: 2, bubbles: true, cancelable: true }));
        }, { passive: false });
        return true;
    };

    // Show only while playing; keep the other floating chips out of the way on touch screens
    setInterval(() => {
        const inMatch = Boolean(core()?.gameManager?.player);
        root.hidden = !inMatch;
        document.body.classList.toggle("in-match", inMatch);
        const lb = document.querySelector("#leaderboard-container .leaderboard");
        if (!inMatch) {
            setDir(new Set());
            setMoveMode(false);
            if (lb) delete lb.dataset.mcCollapsed;
        } else {
            hookCanvas();
            // The leaderboard starts collapsed on phones so it does not cover the boss bars (tap its "-" to open)
            if (lb && !lb.dataset.mcCollapsed) {
                lb.dataset.mcCollapsed = "1";
                lb.classList.add("hud-panel-collapsed");
            }
        }
    }, 500);
}
