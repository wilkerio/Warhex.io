// GameDistribution (Azerion) portal bridge. Same shape as CrazyGamesBridge / PokiBridge so Core and UIManager can use any of them.
// Inside GameDistribution the game is served from *.gamedistribution.com (iframe on partner sites); ads come only from their SDK.
const GD_GAME_ID = "faf281da19b6410cbe2e20ba72bd1693"; // public identifier from the GD developer panel (Upload tab)
const GD_SDK_URL = "https://html5.api.gamedistribution.com/main.min.js";
const SDK_LOAD_TIMEOUT_MS = 8000;

function isLocalDevHost(hostname) {
    const host = String(hostname || "").toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host.endsWith(".local");
}

export default class GameDistributionBridge {
    constructor() {
        this._isGdEnvironment = Boolean(window.__WARHEX_GD_ENV__);
        this._initialized = false;
        this._adBreakInstalled = false;
    }

    static detect() {
        return Boolean(window.__WARHEX_GD_ENV__);
    }

    isGameDistributionEnvironment() { return this._isGdEnvironment; }
    isCrazyGamesEnvironment() { return false; }

    shouldDisableExternalAds() {
        if (isLocalDevHost(window.location?.hostname)) return false;
        return this._isGdEnvironment;
    }

    shouldDisableExternalAuth() {
        if (isLocalDevHost(window.location?.hostname)) return false;
        return this._isGdEnvironment;
    }

    async init() {
        if (!this._isGdEnvironment || this._initialized) return this._initialized;

        // The SDK reads GD_OPTIONS when it loads. SDK_GAME_PAUSE / SDK_GAME_START frame every ad: mute while it plays.
        window.GD_OPTIONS = {
            gameId: GD_GAME_ID,
            onEvent: (event) => {
                const name = event?.name;
                if (name === "SDK_GAME_PAUSE") this._setAudioPaused(true);
                else if (name === "SDK_GAME_START") this._setAudioPaused(false);
            }
        };

        const ok = await this._loadSdk();
        this._initialized = ok;
        if (ok) this._installAdBreak();
        return this._initialized;
    }

    _loadSdk() {
        return new Promise((resolve) => {
            if (window.gdsdk) return resolve(true);
            const timer = setTimeout(() => resolve(false), SDK_LOAD_TIMEOUT_MS);
            const script = document.createElement("script");
            script.id = "gamedistribution-jssdk";
            script.src = GD_SDK_URL;
            script.async = true;
            script.onload = () => { clearTimeout(timer); resolve(Boolean(window.gdsdk)); };
            script.onerror = () => { clearTimeout(timer); resolve(false); };
            document.head.appendChild(script);
        });
    }

    _setAudioPaused(paused) {
        try { window.__warhexCore?.musicManager?.setMuted?.(Boolean(paused)); } catch (error) { /* core not ready yet */ }
    }

    // Ad between matches: GD wants ads requested from a user action. The "Play again" click shows the ad first,
    // then the original click is replayed so the game restarts as usual.
    _installAdBreak() {
        if (this._adBreakInstalled) return;
        this._adBreakInstalled = true;
        document.addEventListener("click", async (event) => {
            const button = event.target?.closest?.("#play-again-button, #play-button");
            if (!button || button.dataset.gdAdDone) return;
            // The first "Play" of a page load also gets an ad (pre-roll); later ones only on "Play again".
            if (button.id === "play-button") {
                if (this._prerollShown) return;
                this._prerollShown = true;
            }
            event.stopImmediatePropagation();
            event.preventDefault();
            await this.commercialBreak();
            button.dataset.gdAdDone = "1";
            button.click();
            delete button.dataset.gdAdDone;
        }, true);
    }

    /** Shows an ad; always resolves so callers can just await it. */
    async commercialBreak() {
        if (!this._initialized) return;
        try {
            await window.gdsdk?.showAd?.();
        } catch (error) {
            console.warn("GameDistribution showAd failed:", error);
        }
    }

    gameplayStart() {}
    gameplayStop() {}
}
