const POKI_SDK_URL = "https://game-cdn.poki.com/scripts/v2/poki-sdk.js";
const SDK_LOAD_TIMEOUT_MS = 6000;

function isLocalDevHost(hostname) {
    const host = String(hostname || "").toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host.endsWith(".local");
}

// Same shape as CrazyGamesBridge so Core / UIManager can use either one.
export default class PokiBridge {
    constructor() {
        this._isPokiEnvironment = Boolean(window.__WARHEX_POKI_ENV__);
        this._initialized = false;
        this._gameplayActive = false;
    }

    static detect() {
        return Boolean(window.__WARHEX_POKI_ENV__);
    }

    isPokiEnvironment() {
        return this._isPokiEnvironment;
    }

    isCrazyGamesEnvironment() {
        return false;
    }

    shouldDisableExternalAds() {
        if (isLocalDevHost(window.location?.hostname)) return false;
        return this._isPokiEnvironment;
    }

    shouldDisableExternalAuth() {
        if (isLocalDevHost(window.location?.hostname)) return false;
        return this._isPokiEnvironment;
    }

    async init() {
        if (!this._isPokiEnvironment || this._initialized) return this._initialized;

        const sdk = await this.ensureSDKLoaded();
        if (!sdk?.init) return false;

        try {
            // init() rejects when an ad blocker is active; the game must keep working in that case.
            await Promise.race([
                sdk.init(),
                new Promise((_, reject) => setTimeout(() => reject(new Error("Poki SDK init timeout")), 8000))
            ]);
            this._initialized = true;
            console.log("Poki SDK initialized.");
        } catch (error) {
            console.warn("Poki SDK init failed (ad blocker?):", error);
            this._initialized = false;
        }

        if (this._initialized) {
            try {
                window.PokiSDK?.gameLoadingFinished?.();
            } catch (error) {
                console.error("Poki gameLoadingFinished failed:", error);
            }
        }

        return this._initialized;
    }

    async ensureSDKLoaded() {
        if (window.PokiSDK) return window.PokiSDK;

        try {
            await new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error("Poki SDK load timeout")), SDK_LOAD_TIMEOUT_MS);
                const script = document.createElement("script");
                script.src = POKI_SDK_URL;
                script.async = true;
                script.dataset.warhexPokiSdk = "1";
                script.onload = () => { clearTimeout(timer); resolve(); };
                script.onerror = (event) => { clearTimeout(timer); reject(event); };
                document.head.appendChild(script);
            });
        } catch (error) {
            console.warn("Poki SDK could not be loaded:", error);
            return null;
        }

        return window.PokiSDK || null;
    }

    gameplayStart() {
        if (!this._initialized || this._gameplayActive) return;
        try {
            window.PokiSDK?.gameplayStart?.();
            this._gameplayActive = true;
        } catch (error) {
            console.error("Poki gameplayStart failed:", error);
        }
    }

    gameplayStop() {
        if (!this._initialized || !this._gameplayActive) return;
        try {
            window.PokiSDK?.gameplayStop?.();
            this._gameplayActive = false;
        } catch (error) {
            console.error("Poki gameplayStop failed:", error);
        }
    }

    // Ad break between rounds (not wired to the UI yet). Always resolves so callers can just await it.
    async commercialBreak() {
        if (!this._initialized) return;
        try {
            await window.PokiSDK?.commercialBreak?.();
        } catch (error) {
            console.warn("Poki commercialBreak failed:", error);
        }
    }
}
