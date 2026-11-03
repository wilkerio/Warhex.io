import Core from "./components/Core.js";
import { initDailyPanel } from "./components/DailyPanel.js";
import { initSeasonPanel } from "./components/SeasonPanel.js";
import { initMobileControls } from "./components/MobileControls.js";
import { initMenuTabs } from "./components/MenuTabs.js";
import { initClips } from "./components/Clips.js";
import { initInvite, initGoalPill } from "./components/MatchExtras.js";
import CrazyGamesBridge from "./integrations/CrazyGamesBridge.js";
import PokiBridge from "./integrations/PokiBridge.js";
import { initDiscordActivity } from "./integrations/DiscordActivity.js";
import { consumeOAuthCallbackSession } from "./network/supabaseClient.js";

const USER_SCRIPT_FILENAME_PATTERN = /\.user\.js(?:$|\?)/i;

function isIPv4Address(hostname) {
    return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname);
}

function getLoadBalancerAddress() {
    const localHosts = new Set(["localhost", "127.0.0.1"]);
    const hostname = window.location.hostname;

    if (localHosts.has(hostname)) {
        return "http://localhost:3002";
    }

    const explicit = (window.__WARHEX_LOAD_BALANCER_URL__ || "").trim();
    if (explicit) {
        return explicit.replace(/\/+$/, "");
    }

    const configured = (window.WARHEX_CONFIG?.loadBalancerUrl || "").trim();
    if (configured) {
        return configured.replace(/\/+$/, "");
    }

    if (isIPv4Address(hostname)) {
        return `${window.location.protocol}//${window.location.host}`;
    }

    return `${window.location.protocol}//api.${hostname}`;
}

function setupUserscriptRuntimeSignals() {
    if (typeof window === "undefined") return;

    if (!Array.isArray(window.__WARHEX_USERSCRIPT_SOURCES__)) {
        window.__WARHEX_USERSCRIPT_SOURCES__ = [];
    }

    const addUserscriptSource = (rawSource) => {
        if (!Array.isArray(window.__WARHEX_USERSCRIPT_SOURCES__)) return;
        let source = String(rawSource || "").trim();
        if (!source) return;
        if (source.length > 220) {
            source = source.slice(0, 220);
        }
        if (window.__WARHEX_USERSCRIPT_SOURCES__.includes(source)) return;
        window.__WARHEX_USERSCRIPT_SOURCES__.push(source);
        if (window.__WARHEX_USERSCRIPT_SOURCES__.length > 12) {
            window.__WARHEX_USERSCRIPT_SOURCES__.shift();
        }
    };

    const looksLikeUserscript = (value) => {
        const text = String(value || "");
        const lower = text.toLowerCase();
        return (
            USER_SCRIPT_FILENAME_PATTERN.test(text) ||
            lower.includes(".user.js") ||
            lower.includes("tampermonkey") ||
            lower.includes("violentmonkey") ||
            lower.includes("greasemonkey")
        );
    };

    window.addEventListener("error", (event) => {
        const source = String(event?.filename || "");
        if (looksLikeUserscript(source)) {
            addUserscriptSource(source);
        }
    }, true);

    window.addEventListener("unhandledrejection", (event) => {
        const reason = event?.reason;
        const text = typeof reason === "string"
            ? reason
            : (reason?.stack || reason?.message || String(reason || ""));
        if (looksLikeUserscript(text)) {
            addUserscriptSource(text);
        }
    }, true);
}

async function bootstrap() {
    try {
        const oauthResult = await consumeOAuthCallbackSession();
        if (oauthResult?.error) {
            console.error("OAuth bootstrap callback failed:", oauthResult.error);
        }
    } catch (oauthError) {
        console.error("OAuth bootstrap processing error:", oauthError);
    }

    // Inside a Discord voice channel (Activity): hook the SDK before the game connects
    try {
        await initDiscordActivity(getLoadBalancerAddress());
    } catch (activityError) {
        console.error("Discord Activity setup failed:", activityError);
    }

    // Portal builds: Poki or CrazyGames. Anywhere else the CrazyGames bridge stays inert (same as before).
    const platformBridge = PokiBridge.detect() ? new PokiBridge() : new CrazyGamesBridge();
    window.__WARHEX_PLATFORM__ = platformBridge;
    window.__WARHEX_CRAZYGAMES_ENV__ = platformBridge.isCrazyGamesEnvironment();

    await platformBridge.init();
    const core = new Core(getLoadBalancerAddress(), 6, platformBridge);
    window.__WARHEX_CORE__ = core;
    window.__warhexCore = core;
}

setupUserscriptRuntimeSignals();

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { initDailyPanel(); initSeasonPanel(); initMobileControls(); initInvite(); initGoalPill(); initMenuTabs(); initClips(); }, { once: true });
} else {
    initDailyPanel();
    initSeasonPanel();
    initMobileControls();
    initInvite();
    initGoalPill();
    initMenuTabs();
    initClips();
}

bootstrap().catch((error) => {
    console.error("Failed to bootstrap game:", error);
});
