// Match clips and screen recording.
import fixWebmDuration from "fix-webm-duration";
// Match clips: while "record clips" is on (opt-in, it costs a little performance), the game canvas is recorded in
// short segments. When the match ends the last few seconds are offered as a video the player can save or share.
// Each segment is a complete file, so the clip always plays on its own.

const KEY = "warhex_clips";
const SEGMENT_MS = 8000;

let stream = null;
let rec = null;
let running = false;
let segTimer = 0;
let segStart = 0;
let chunks = [];
let prev = null; // last full segment { blob, ms }
let cur = null; // the final partial segment
let mime = "";

export function clipsSupported () {
    return typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;
}

export function clipsEnabled () {
    try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}

export function setClipsEnabled (on) {
    try { localStorage.setItem(KEY, on ? "1" : "0"); } catch {}
}

function pickMime () {
    const options = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
    return options.find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } }) || "";
}

function startSegment () {
    if (!running || !stream) return;
    chunks = [];
    segStart = Date.now();
    try {
        rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 4000000 } : { videoBitsPerSecond: 4000000 });
    } catch {
        running = false;
        return;
    }
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
        const ms = Date.now() - segStart;
        const blob = new Blob(chunks, { type: mime || "video/webm" });
        if (blob.size > 0) {
            if (running) prev = { blob, ms };
            else cur = { blob, ms };
        }
        if (running) startSegment();
    };
    rec.start();
    clearTimeout(segTimer);
    segTimer = setTimeout(() => { try { rec.state === "recording" && rec.stop(); } catch {} }, SEGMENT_MS);
}

function startRecording (canvas) {
    if (running || !canvas) return;
    try {
        stream = canvas.captureStream(24);
    } catch {
        return;
    }
    mime = pickMime();
    prev = null;
    cur = null;
    running = true;
    startSegment();
}

function stopRecording () {
    if (!running) return;
    running = false;
    clearTimeout(segTimer);
    try { rec && rec.state === "recording" && rec.stop(); } catch {}
    try { stream && stream.getTracks().forEach((t) => t.stop()); } catch {}
    stream = null;
}

// The clip to offer: the final partial segment if it is long enough, else the last full one
export function latestClip () {
    const pick = cur && cur.ms >= 3000 ? cur : (prev || cur);
    return pick && pick.blob && pick.blob.size ? pick : null;
}

export function initClips () {
    if (!clipsSupported()) return;
    setInterval(() => {
        const core = window.__warhexCore;
        const inMatch = Boolean(core?.gameManager?.player);
        if (inMatch && clipsEnabled() && !running) startRecording(core.canvas);
        else if ((!inMatch || !clipsEnabled()) && running) stopRecording();
    }, 1000);
}

export async function saveLatestClip () {
    const clip = latestClip();
    if (!clip) return false;
    const type = clip.blob.type || "video/webm";
    const ext = type.includes("mp4") ? "mp4" : "webm";
    const file = new File([clip.blob], `warhex-clipe.${ext}`, { type });
    try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: "Warhex.io" });
            return true;
        }
    } catch (e) {
        if (e && e.name === "AbortError") return true;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(clip.blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return true;
}

// ---- manual screen recording (from the in-game Menu): the real screen of the tab, with panels and sound
// Uses the browser's screen capture (what you see, HUD included, plus the tab's audio), encoded by the browser.
// Where that does not exist (most phones) it falls back to the game canvas only, without panels or sound.
let manualRec = null;
let manualChunks = [];
let manualStream = null;
let manualTimer = 0;
let manualStartedAt = 0;
const MANUAL_MAX_MS = 10 * 60 * 1000;

export function isManualRecording () {
    return Boolean(manualRec && manualRec.state === "recording");
}

function announce () {
    try { window.dispatchEvent(new Event("warhex:rec-state")); } catch {}
}

// mp4 plays everywhere and can be skipped through; webm is the fallback
function bestRecordingMime () {
    const options = [
        "video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1", "video/mp4",
        "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"
    ];
    return options.find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } }) || "";
}

// WebM from MediaRecorder has no duration, so players cannot seek: write it in
function fixDuration (blob, ms) {
    return new Promise((resolve) => {
        try {
            fixWebmDuration(blob, ms, (fixed) => resolve(fixed || blob));
        } catch {
            resolve(blob);
        }
    });
}

async function openStream () {
    const md = navigator.mediaDevices;
    if (md && typeof md.getDisplayMedia === "function") {
        try {
            const stream = await md.getDisplayMedia({
                video: { frameRate: { ideal: 30, max: 30 } },
                audio: true,
                preferCurrentTab: true,
                selfBrowserSurface: "include",
                systemAudio: "include"
            });
            return { stream, full: true };
        } catch (e) {
            if (e && (e.name === "NotAllowedError" || e.name === "AbortError")) return { cancelled: true };
            // any other failure: fall through to the canvas
        }
    }
    const canvas = window.__warhexCore?.canvas;
    if (canvas && typeof canvas.captureStream === "function") return { stream: canvas.captureStream(30), full: false };
    return null;
}

export async function toggleManualRecording () {
    if (typeof MediaRecorder === "undefined") return "unsupported";
    if (isManualRecording()) {
        clearTimeout(manualTimer);
        try { manualRec.stop(); } catch {}
        return "stopping";
    }
    const opened = await openStream();
    if (!opened) return "unsupported";
    if (opened.cancelled) return "cancelled";
    manualStream = opened.stream;
    const type = bestRecordingMime();
    manualChunks = [];
    try {
        manualRec = new MediaRecorder(manualStream, type
            ? { mimeType: type, videoBitsPerSecond: 6000000, audioBitsPerSecond: 128000 }
            : { videoBitsPerSecond: 6000000, audioBitsPerSecond: 128000 });
    } catch {
        try { manualStream.getTracks().forEach((t) => t.stop()); } catch {}
        return "unsupported";
    }
    manualRec.ondataavailable = (e) => { if (e.data && e.data.size) manualChunks.push(e.data); };
    manualRec.onstop = async () => {
        clearTimeout(manualTimer);
        try { manualStream && manualStream.getTracks().forEach((tr) => tr.stop()); } catch {}
        const ms = Date.now() - manualStartedAt;
        let blob = new Blob(manualChunks, { type: manualRec.mimeType || type || "video/webm" });
        manualChunks = [];
        if (blob.type.includes("webm")) blob = await fixDuration(blob, ms);
        announce();
        if (blob.size) await saveBlob(blob);
    };
    // the browser's own "Stop sharing" bar also ends the recording
    manualStream.getVideoTracks().forEach((tr) => tr.addEventListener("ended", () => { try { manualRec.state === "recording" && manualRec.stop(); } catch {} }));
    manualStartedAt = Date.now();
    manualRec.start(1000);
    manualTimer = setTimeout(() => { try { manualRec.state === "recording" && manualRec.stop(); } catch {} }, MANUAL_MAX_MS);
    announce();
    return opened.full ? "started" : "started-canvas";
}

async function saveBlob (blob) {
    const type = blob.type || "video/webm";
    const ext = type.includes("mp4") ? "mp4" : "webm";
    const file = new File([blob], `warhex-gravacao.${ext}`, { type });
    try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: "Warhex.io" });
            return;
        }
    } catch (e) {
        if (e && e.name === "AbortError") return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
