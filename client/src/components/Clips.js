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
        rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 1500000 } : { videoBitsPerSecond: 1500000 });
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
