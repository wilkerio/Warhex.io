const CRAZYGAMES_HOST_PATTERN = /(^|\.)crazygames\.com$/i;
const CRAZYGAMES_SDK_URL = "https://sdk.crazygames.com/crazygames-sdk-v3.js";

function parseHostname(urlLike) {
    const raw = String(urlLike || "").trim();
    if (!raw) return "";
    try {
        return new URL(raw).hostname.toLowerCase();
    } catch (error) {
        return "";
    }
}

function isCrazyGamesHost(hostname) {
    return CRAZYGAMES_HOST_PATTERN.test(String(hostname || "").toLowerCase());
}

function detectCrazyGamesEnvironment() {
    const params = new URLSearchParams(window.location?.search || "");
    const forcedByQuery = params.get("platform") === "crazygames" || params.get("cg") === "1";
    const locationHost = parseHostname(window.location?.href) || String(window.location?.hostname || "").toLowerCase();
    const onCrazyGamesHost = isCrazyGamesHost(locationHost);
    // Keep detection strict to avoid false positives that disable auth/profile on normal hosts.
    return forcedByQuery || onCrazyGamesHost;
}

function isLocalDevHost(hostname) {
    const host = String(hostname || "").toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host.endsWith(".local");
}

export default class CrazyGamesBridge {
    constructor() {
        this._isCrazyGamesEnvironment = detectCrazyGamesEnvironment() || Boolean(window.__WARHEX_CRAZYGAMES_ENV__);
        this._initialized = false;
        this._gameplayActive = false;
    }

    isCrazyGamesEnvironment() {
        return this._isCrazyGamesEnvironment;
    }

    shouldDisableExternalAds() {
        if (isLocalDevHost(window.location?.hostname)) return false;
        return this._isCrazyGamesEnvironment;
    }

    shouldDisableExternalAuth() {
        if (isLocalDevHost(window.location?.hostname)) return false;
        return this._isCrazyGamesEnvironment;
    }

    async init() {
        if (!this._isCrazyGamesEnvironment || this._initialized) return this._initialized;

        const sdk = await this.ensureSDKLoaded();
        if (!sdk?.init) return false;

        try {
            // Outside the CrazyGames iframe the SDK never answers; do not let that block the game from starting.
            await Promise.race([
                sdk.init(),
                new Promise((_, reject) => setTimeout(() => reject(new Error("CrazyGames SDK init timeout")), 8000))
            ]);
            this._initialized = true;
            console.log("CrazyGames SDK initialized.");
        } catch (error) {
            console.error("CrazyGames SDK init failed:", error);
            this._initialized = false;
        }

        return this._initialized;
    }

    async ensureSDKLoaded() {
        if (window.CrazyGames?.SDK) return window.CrazyGames.SDK;

        await new Promise((resolve, reject) => {
            const existing = document.querySelector('script[data-warhex-crazygames-sdk="1"]');
            if (existing) {
                existing.addEventListener("load", resolve, { once: true });
                existing.addEventListener("error", reject, { once: true });
                return;
            }

            const script = document.createElement("script");
            script.src = CRAZYGAMES_SDK_URL;
            script.async = true;
            script.defer = true;
            script.dataset.warhexCrazygamesSdk = "1";
            script.onload = () => resolve();
            script.onerror = (event) => reject(event);
            document.head.appendChild(script);
        });

        return window.CrazyGames?.SDK || null;
    }

    get game() {
        return window.CrazyGames?.SDK?.game || null;
    }

    // ── Loading events ──────────────────────────────────────────────────────────────────────────
    loadingStart() {
        try { if (this._initialized) this.game?.loadingStart?.(); } catch (error) { console.error("CrazyGames loadingStart failed:", error); }
    }

    loadingStop() {
        try { if (this._initialized) this.game?.loadingStop?.(); } catch (error) { console.error("CrazyGames loadingStop failed:", error); }
    }

    // ── Multiplayer: rooms, invites, instant join ───────────────────────────────────────────────
    // A "room" here is the public server of a mode (overdrive1 / ffa1): friends who accept an invite land on the
    // same server. The servers hold 24 players, so CrazyGames lets us send instant-multiplayer users straight
    // into public gameplay instead of a private room.

    getInviteMode() {
        const mode = String(this.game?.getInviteParam?.("mode") || "").toLowerCase();
        return mode === "ffa" || mode === "overdrive" ? mode : null;
    }

    /** True when the game was opened from the CrazyGames "play with friends" UI or from an invite link. */
    shouldAutoJoin() {
        if (!this._initialized) return false;
        return Boolean(this.game?.isInstantMultiplayer) || this.getInviteMode() !== null;
    }

    /** Pre-select the invited mode so the menu and the load balancer use it. */
    applyInviteMode() {
        const mode = this.getInviteMode();
        if (!mode) return;
        try { localStorage.setItem("menuSelectedMode", mode); } catch (error) { /* storage blocked */ }
        window.__WARHEX_TOP_MENU_MODE__ = mode;
    }

    onMatchStarted(info = {}) {
        if (!this._initialized) return;
        const mode = info.mode === "ffa" ? "ffa" : "overdrive";
        try {
            this.game?.updateRoom?.({ roomId: `${mode}1`, isJoinable: true, inviteParams: { mode } });
        } catch (error) {
            console.error("CrazyGames updateRoom failed:", error);
        }
    }

    onMatchEnded() {
        if (!this._initialized) return;
        try { this.game?.leftRoom?.(); } catch (error) { console.error("CrazyGames leftRoom failed:", error); }
    }

    /** Link to the CrazyGames page of the game that opens this mode directly. */
    inviteLink(mode) {
        try { return this.game?.inviteLink?.({ mode: mode === "ffa" ? "ffa" : "overdrive" }) || null; } catch (error) { return null; }
    }

    /** Called when a friend joins while the game is already open. */
    addJoinRoomListener(listener) {
        try { this.game?.addJoinRoomListener?.(() => listener(this.getInviteMode())); } catch (error) { console.error("CrazyGames join listener failed:", error); }
    }

    // ── Platform settings (mute / chat) ─────────────────────────────────────────────────────────
    watchSettings(listener) {
        if (!this._initialized) return;
        try {
            const game = this.game;
            if (game?.settings) listener(game.settings);
            game?.addSettingsChangeListener?.(listener);
        } catch (error) {
            console.error("CrazyGames settings listener failed:", error);
        }
    }

    gameplayStart() {
        if (!this._initialized || this._gameplayActive) return;
        try {
            window.CrazyGames?.SDK?.game?.gameplayStart?.();
            this._gameplayActive = true;
        } catch (error) {
            console.error("CrazyGames gameplayStart failed:", error);
        }
    }

    gameplayStop() {
        if (!this._initialized || !this._gameplayActive) return;
        try {
            window.CrazyGames?.SDK?.game?.gameplayStop?.();
            this._gameplayActive = false;
        } catch (error) {
            console.error("CrazyGames gameplayStop failed:", error);
        }
    }
}
