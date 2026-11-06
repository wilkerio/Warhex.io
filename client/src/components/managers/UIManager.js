import { BuildingTypes, BuildingVariantTypes, X1DuelModes, calculateRequiredXP, getAvailableBuildingUpgrades, getBuildingDetails, getColorForLevel, PLAYER_NAME_MAX_BYTES, Servers, UnitTypes } from "../../network/constants.js";
import { Season } from "../SeasonPanel.js";
import { T, onLanguageChange } from "../Tr.js";
import { toggleManualRecording, isManualRecording } from "../Clips.js";
import Player from "../../entities/Player.js";
import { mountCustomizer } from "../DailyPanel.js";
import { showMatchExtras } from "../MatchExtras.js";
import Network from "../../network/Network.js";
import SkinCache from "../SkinCache.js";
import * as supabaseClientApi from "../../network/supabaseClient.js";
import { signUp, signIn, signInWithDiscord, updateAuthNickname, getCurrentUser, fetchSkins, updateSelectedSkin, publishBaseLayout, fetchPublicBaseLayouts, fetchGlobalAccountLeaderboard, fetchUserHudSettings, upsertUserHudSettings, resendSignupConfirmation } from "../../network/supabaseClient.js";
import { BuildingManager } from "./BuildingManager.js";
import ThemeManager from "./ThemeManager.js";
import UnitManager from "./UnitManager.js";
import LanguageManager from "./LanguageManager.js";
import Feedback from "../Feedback.js";
import { addXp, getProgress, recordMatch, xpForMatch } from "../Progression.js";
import { getMissions, reportMission, countCompleted, MISSION_BONUS_XP } from "../Missions.js";
import { runChatCode, showSmokeCloud } from "../../EasterEggs.js";
import { getAchievements, countAchievementsDone, reportAchievement, reportBossKill, titleKeyForLevel, BOSS_KINDS } from "../Achievements.js";
import { getStarter, reportStarter, dismissStarter, isStarterVisible, STARTER_GOALS, STARTER_GOAL_XP, STARTER_FINISH_XP } from "../StarterGoals.js";

const baseSnapshotLoader = (ids) => (typeof supabaseClientApi?.fetchBaseLayoutSnapshots === "function" ? supabaseClientApi.fetchBaseLayoutSnapshots(ids) : Promise.resolve(new Map()));

const fetchPublicBaseLayoutByIdSafe = async (layoutId) => {
    if (typeof supabaseClientApi?.fetchPublicBaseLayoutById === "function") {
        return supabaseClientApi.fetchPublicBaseLayoutById(layoutId);
    }
    return { success: false, data: null, error: "detail_fetch_unavailable" };
};

/*
    TODO:
        - Make a general show function instead of 20 seperate ones
          ->func(element, show)
        - Maybe seperate some functionality of the UIManager in smaller Parts
          see MiniMap.js / Leaderboard.js (originally part of UIManager)
*/

// Skins removed from the picker (file names in the skins bucket)
const REMOVED_SKINS = new Set(["bola 8", "emoji", "futebol", "hamburguer", "olho", "skin_01_cyberpunk", "skin_10_samurai", "skin_13_mecha", "skin_20_shadow", "skin_40_mummy", "unicornio"]);

export default class UIManager {
    constructor (core) {
        this.core = core;
        this.languageManager = new LanguageManager();
        this.loadingOverlay = null;
        this.timerInterval = null;
        this.lastSendMessage = "";
        this.lastSendMessageAt = 0;
        this.chatSendHistory = [];
        this.isDraggingChat = false;
        this.isChatInputFocused = false;
        this.upgradePreviewRotation = 0;
        this.upgradeCostElements = []; // Stores elements for later updates 
        this.selectedUpgradeTab = 0;
        this.upgradePanelOpen = false;
        this.upgradeBulkMode = false;
        this.x1PromptElement = null;
        this.x1SendPromptElement = null;
        this.x1RoundWinPromptElement = null;
        this.enemyCoreActionsElement = null;
        this.relocatePromptElement = null;
        this.baseLayoutDialogElement = null;
        this.baseLayoutDialogCleanup = null;
        this.profilePanelElement = null;
        this.prePlaySkinPromptElement = null;
        this.discordJoinPromptElement = null;
        this.x1StatusElement = null;
        this.x1CountdownControlElement = null;
        this.x1CountdownPromptElement = null;
        this.x1CountdownOverlayElement = null;
        this.x1RoundScoreElement = null;
        this.x1RoundScoreElementsByPair = new Map();
        this.x1RoundScoreDataByPair = new Map();
        this.x1RoundScoreAnimationFrame = null;
        this.x1StatusInterval = null;
        this.x1CountdownOverlayInterval = null;
        this.x1PromptTimeout = null;
        this.x1SendPromptTimeout = null;
        this.x1RoundWinPromptTimeout = null;
        this.x1CountdownPromptTimeout = null;
        this._pinAutoBuildMenuOpen = false;
        this._lastGlobalRankLoginState = null;
        this.hudConfig = this.getDefaultHudConfig();
        this.hudCustomizeMode = false;
        this.hudCustomizeBindings = [];
        this.hudSyncTimeout = null;
        this.hudEditSessionOverlay = null;
        this.hudEditSessionState = null;
        this.hudEditPreviewState = null;
        this.hudLayoutDirty = false;
        this.keybindEditorOverlay = null;
        this.unitStyleEditorOverlay = null;
        this._autoBuildShowActions = null;
        this._autoBuildShowMenu = null;
        this._startupRandomSkinApplied = false;
        this.hideMenuSecondaryPanels = false;
        this.discordOnboardingInProgress = false;
        this.soldierSelectionCounterElement = null;
        this._globalLeaderboardRefreshTimer = null;
        this.chatMessageMaxRunes = 120;
        this.chatMessageMaxBytes = 180;
        this.musicControlsElement = null;
        this.musicControlsTrackLabel = null;
        this.musicControlsVolumeLabel = null;
        this.musicControlsPlayPauseButton = null;
        this.musicControlsMuteButton = null;
        this._musicControlsResizeHandler = null;
        this.screenNoticeElement = null;
        this.screenNoticeHideTimeout = null;
        this._baseLayoutHotkeyLoadInFlight = false;
        this._cameraZoomInitialized = false;
        this.tutorialPendingStart = false;
        this.tutorialQuickPending = false;
        this.tutorialQuickMode = false;
        this.feedback = new Feedback(core);
        this.tutorialModeActive = false;
        this.tutorialPollTimer = null;
        this.tutorialStartedAt = 0;
        this.tutorialInitialCameraState = null;
        this.tutorialBaselineCounts = null;
        this.tutorialOverlay = null;
        this.tutorialSteps = [];
        this.tutorialIndex = 0;
        this.tutorialFocusRing = null;
        this.tutorialStepPointer = null;
        this.tutorialCurrentTarget = null;
        this.tutorialLastStepKey = "";
        this.tutorialStepCompletion = {};
        this.tutorialActionMarks = {};
        this.selectedMenuMode = "overdrive";
        
        // Skin navigation properties
        this.currentSkinIndex = 0;
        this.availableSkins = [];
        this.skinPersistTimeout = null;

        this.initializeUIElements();
        this.applyPlatformRestrictions();
        this.ensureSoldierSelectionCounter();
        this.embedPlayControlsIntoAccountCard();
        this.initializeMenuModeSelector();
        this.loadHudConfig();
        this.initializeSkinsFromCache(); // First: load from localStorage cache
        this.loadSupabaseSkins(); // Then: fetch fresh from Supabase (updates cache)
        this.addLoginDialogButtonListener();
        this.addPlayButtonListener();
        this.addContinueButtonListener();
        this.addPlayAgainListener();
        this.initMissionsUI();
        this.initStarterCard();
        this.addMenuDialogButtonListener();
        this.core?.networkManager?.runStartupJoinBlockChecks?.();
        this.addTutorialButtonListener();
        this.addSkinNavigationListeners(); // New: skin navigation
        this.addSkinUseButtonListener(); // New: Use button
        this.addSkinCircleClickListener(); // New: click on circle to open library
        this.addSkinLibraryButtonListener();
        this.addMenuShortcutLinks();
        this.addLegalLinksToggleListener();
        this.addLegalDialogListeners();
        this.addSettingsPanelListener();
        this.initializeCustomizationSettingsUI();
        this.addChatButtonElementListener();
        this.initClanPanel();
        this.addUnitControlsListener();
        this.addAutoBuildMenuButtons();
        this.renderMenuSocials();
        this.updateMenuOnline();
        if (!this._menuOnlineTimer) {
            this._menuOnlineTimer = setInterval(() => {
                if (document.getElementById("menu-container")?.offsetParent) this.updateMenuOnline();
            }, 20000);
        }
        this.addMusicControls();
        this.placeGroupTroopsBesidePower();
        this.applyHudConfig();
        this.loadHudConfigFromAccount();
        this.setupLanguageSelector();
        this.applyLanguage({ refreshLeaderboard: true });
        this.startGlobalLeaderboardAutoRefresh();
        this.maybeShowOAuthError();
        this.maybeHandlePendingSocialOnboarding();
    }

    startGlobalLeaderboardAutoRefresh () {
        if (this._globalLeaderboardRefreshTimer) {
            clearInterval(this._globalLeaderboardRefreshTimer);
        }

        this._globalLeaderboardRefreshTimer = setInterval(() => {
            if (this.core?.gameManager?.player) return;
            if (!document.getElementById("global-leaderboard")) return;
            this._populateGlobalLeaderboard();
        }, 15000);
    }

    t (key, vars = {}) {
        return this.languageManager.t(key, vars);
    }

    tutorialText (pt, en, es) {
        const lang = this.languageManager?.getLanguage?.() || "en";
        if (lang === "pt") return pt;
        if (lang === "es") return es;
        return en;
    }

    normalizeMenuMode (mode) {
        const normalized = String(mode || "").trim().toLowerCase();
        return normalized === "ffa" ? "ffa" : "overdrive";
    }

    rebuildTopMenuButtons () {
        const existing = document.getElementById("autobuild-menu-container");
        if (existing?.parentNode) {
            existing.parentNode.removeChild(existing);
        }
        this._autoBuildShowActions = null;
        this._autoBuildShowMenu = null;
        this._pinAutoBuildMenuOpen = false;
        this.addAutoBuildMenuButtons();
    }

    resolveTopMenuVariant () {
        const storedMode = this.normalizeMenuMode(
            localStorage.getItem("menuSelectedMode")
            || document.getElementById("selected-mode")?.value
            || this.selectedMenuMode
        );
        if (storedMode === "ffa" || storedMode === "overdrive") {
            return storedMode;
        }

        const explicitVariant = String(window.__WARHEX_TOP_MENU_MODE__ || "")
            .trim()
            .toLowerCase();
        if (explicitVariant === "ffa" || explicitVariant === "overdrive") {
            return explicitVariant;
        }

        const hints = [
            window.location?.pathname,
            window.location?.search,
            window.__WARHEX_WS_URL__,
            window.__WARHEX_LOAD_BALANCER_URL__,
            window.WARHEX_CONFIG?.loadBalancerUrl
        ]
            .map((value) => String(value || "").trim().toLowerCase())
            .filter(Boolean);

        if (hints.some((value) => /(?:^|\/)overdrive(?:\d+)?(?:$|[/?#&_-])/.test(value))) {
            return "overdrive";
        }

        if (hints.some((value) => /(?:^|\/)ffa(?:\d+)?(?:$|[/?#&_-])/.test(value) || /(?:^|[?&_-])mode=ffa(?:$|[&#_-])/.test(value))) {
            return "ffa";
        }

        return "overdrive";
    }

    shouldUseCompactFfaTopMenu () {
        return this.resolveTopMenuVariant() === "ffa";
    }

    shouldAllowX1 () {
        return this.resolveTopMenuVariant() !== "ffa";
    }

    getMenuModeMeta () {
        return {
            ffa: {
                title: "FFA",
                description: this.t("menu.mode.ffa.desc")
            },
            overdrive: {
                title: "OVERDRIVE",
                description: this.t("menu.mode.overdrive.desc")
            }
        };
    }

    setMenuModeSelection (mode, { persist = true } = {}) {
        const normalizedMode = this.normalizeMenuMode(mode);
        const modeMeta = this.getMenuModeMeta();
        const selectedModeInput = document.getElementById("selected-mode");
        const modeSelectButton = document.getElementById("mode-select-button");
        const modeOptions = Array.from(document.querySelectorAll(".mode-option"));

        this.selectedMenuMode = normalizedMode;

        if (selectedModeInput) {
            selectedModeInput.value = normalizedMode;
        }

        if (modeSelectButton) {
            modeSelectButton.textContent = `${this.t("menu.currentMode")}: ${modeMeta[normalizedMode]?.title || "OVERDRIVE"}`;
        }

        modeOptions.forEach((option) => {
            const isActive = this.normalizeMenuMode(option.dataset.mode) === normalizedMode;
            option.classList.toggle("active", isActive);
            option.setAttribute("aria-pressed", isActive ? "true" : "false");
        });

        const playButton = document.getElementById("play-button");
        if (playButton) {
            playButton.dataset.menuMode = normalizedMode;
            // Shown next to "Play" so the button says exactly what you are joining
            playButton.dataset.modeLabel = modeMeta[normalizedMode]?.title || normalizedMode.toUpperCase();
        }

        if (persist) {
            localStorage.setItem("menuSelectedMode", normalizedMode);
        }

        this.rebuildTopMenuButtons();
    }

    updateMenuModeSelectorLabels () {
        const modeMeta = this.getMenuModeMeta();
        const modeOptions = Array.from(document.querySelectorAll(".mode-option"));

        modeOptions.forEach((option) => {
            const mode = this.normalizeMenuMode(option.dataset.mode);
            const title = option.querySelector("strong");
            const description = option.querySelector("span");

            if (title) title.textContent = modeMeta[mode]?.title || mode.toUpperCase();
            if (description) description.textContent = modeMeta[mode]?.description || "";
        });

        this.setMenuModeSelection(this.selectedMenuMode, { persist: false });
    }

    initializeMenuModeSelector () {
        const modeSelectButton = document.getElementById("mode-select-button");
        const modeDropdown = document.getElementById("mode-dropdown");
        const selectedModeInput = document.getElementById("selected-mode");
        const modeOptions = Array.from(document.querySelectorAll(".mode-option"));

        if (!modeSelectButton || !modeDropdown || !selectedModeInput || modeOptions.length === 0) return;

        const initialMode = this.resolveTopMenuVariant();
        this.selectedMenuMode = initialMode;

        if (!modeSelectButton.dataset.boundModeSelector) {
            modeSelectButton.dataset.boundModeSelector = "1";
            modeSelectButton.addEventListener("click", (event) => {
                event.stopPropagation();
                modeDropdown.hidden = !modeDropdown.hidden;
            });
        }

        modeOptions.forEach((option) => {
            if (option.dataset.boundModeOption === "1") return;
            option.dataset.boundModeOption = "1";
            option.addEventListener("click", () => {
                this.setMenuModeSelection(option.dataset.mode);
                modeDropdown.hidden = true;
            });
        });

        if (!document.body.dataset.boundMenuModeOutsideClick) {
            document.body.dataset.boundMenuModeOutsideClick = "1";
            document.addEventListener("click", (event) => {
                const target = event.target;
                if (!(target instanceof Node)) return;
                if (modeSelectButton.contains(target) || modeDropdown.contains(target)) return;
                modeDropdown.hidden = true;
            });
        }

        this.updateMenuModeSelectorLabels();
    }

    isLogoutLikeLabel (value = "") {
        const normalize = (text = "") => String(text || "")
            .trim()
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
        const normalized = normalize(value);
        const logoutLocalized = normalize(this.t("menu.logout"));
        return normalized === "logout"
            || normalized === "log out"
            || normalized === "sign out"
            || normalized === "sair"
            || normalized === "sair da conta"
            || normalized === "cerrar sesion"
            || normalized === "encerrar sessao"
            || normalized === logoutLocalized;
    }

    isExternalAuthDisabled () {
        return Boolean(this.core?.platform?.shouldDisableExternalAuth?.());
    }

    applyPlatformRestrictions () {
        if (!this.isExternalAuthDisabled()) return;

        const hide = (element) => {
            if (!element) return;
            element.style.display = "none";
            element.setAttribute("aria-hidden", "true");
        };

        hide(this.DOM?.account?.accountButton);
        hide(this.DOM?.account?.signupButton);
        hide(this.DOM?.account?.loginDialog);
        hide(this.DOM?.account?.signupDialog);
        hide(this.DOM?.account?.signinDialog);

        const accountButtons = document.querySelector(".account-buttons");
        if (accountButtons) {
            accountButtons.style.display = "none";
            accountButtons.setAttribute("aria-hidden", "true");
        }
    }

    ensureSoldierSelectionCounter () {
        if (this.soldierSelectionCounterElement?.isConnected) return;

        const gameContainer = this.DOM?.game?.container || document.getElementById("game-container");
        if (!gameContainer) return;

        let counter = document.getElementById("soldier-selection-counter");
        if (!counter) {
            counter = document.createElement("div");
            counter.id = "soldier-selection-counter";
            counter.style.display = "none";

            const label = document.createElement("span");
            label.className = "soldier-counter-label";

            const value = document.createElement("span");
            value.className = "soldier-counter-value";

            const description = document.createElement("div");
            description.className = "soldier-counter-description";
            description.style.display = "none";

            counter.appendChild(label);
            counter.appendChild(value);
            counter.appendChild(description);
            gameContainer.appendChild(counter);
        }

        this.soldierSelectionCounterElement = counter;
    }

    updateSoldierSelectionCounter (selectedCount = 0, totalCount = 0, options = {}) {
        this.ensureSoldierSelectionCounter();
        const counter = this.soldierSelectionCounterElement;
        if (!counter) return;

        const hasCustomValue = typeof options?.valueText === "string" && options.valueText.length > 0;
        if (!hasCustomValue && totalCount <= 0) {
            counter.style.display = "none";
            return;
        }

        const labelText = options?.labelText || "Soldiers";
        const valueText = hasCustomValue ? options.valueText : `${selectedCount}/${totalCount}`;
        const descriptionText = options?.descriptionText || "";
        const label = counter.querySelector(".soldier-counter-label");
        const value = counter.querySelector(".soldier-counter-value");
        const description = counter.querySelector(".soldier-counter-description");

        if (label) label.textContent = labelText;
        if (value) value.textContent = valueText;
        if (description) {
            if (descriptionText) {
                description.textContent = descriptionText;
                description.style.display = "block";
            } else {
                description.textContent = "";
                description.style.display = "none";
            }
        }

        counter.style.display = "flex";
    }

    setupLanguageSelector () {
        const select = document.getElementById("language-select");
        if (!select || select.dataset.boundLanguageSelect) return;
        select.dataset.boundLanguageSelect = "1";
        select.value = this.languageManager.getLanguage();
        select.addEventListener("change", () => {
            this.languageManager.setLanguage(select.value);
            this.applyLanguage({ refreshLeaderboard: true });
        });
    }

    // Community links shown under the menu card. Empty url = not shown (nothing invented).
    // Fill in youtube / tiktok / facebook with the real channel links.
    static SOCIAL_LINKS = {
        discord: "", // already in the footer links
        youtube: "",
        tiktok: "",
        facebook: ""
    };

    renderMenuSocials () {
        const nav = document.getElementById("menu-socials");
        if (!nav) return;
        nav.textContent = "";
        const names = { discord: "Discord", youtube: "YouTube", tiktok: "TikTok", facebook: "Facebook" };
        Object.entries(UIManager.SOCIAL_LINKS).forEach(([key, url]) => {
            if (!url) return;
            const a = document.createElement("a");
            a.href = url;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            a.className = `menu-social menu-social-${key}`;
            a.textContent = names[key];
            nav.appendChild(a);
        });
        nav.hidden = nav.children.length === 0;
    }

    // "N playing now" next to the logo; hidden when the count is unavailable or zero
    async updateMenuOnline () {
        const box = document.getElementById("menu-online");
        const text = document.getElementById("menu-online-text");
        if (!box || !text) return;
        try {
            const base = String(this.core?.networkManager?.network?.loadBalancerAddress || "").replace(/\/$/, "");
            if (!base) return;
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 4000);
            const response = await fetch(`${base}/online`, { signal: controller.signal });
            clearTimeout(timer);
            const { online } = await response.json();
            const count = Number(online) || 0;
            box.hidden = count <= 0;
            text.textContent = this.t("menu.online", { count });
        } catch (error) {
            box.hidden = true;
        }
    }

    applyLanguage ({ refreshLeaderboard = false } = {}) {
        const setText = (selector, key) => {
            const el = document.querySelector(selector);
            if (el) el.textContent = this.t(key);
        };
        const setPlaceholder = (selector, key) => {
            const el = document.querySelector(selector);
            if (el) el.placeholder = this.t(key);
        };

        document.documentElement.lang = this.languageManager.getLanguage();
        const lang = this.languageManager.getLanguage();
        const changelogButtonLabel = lang === "pt"
            ? "Atualizações"
            : (lang === "es" ? "Actualizaciones" : "Changelog");
        const changelogSubtitle = lang === "pt"
            ? "Últimas atualizações e correções"
            : (lang === "es" ? "Ultimas actualizaciones y correcciones" : "Latest updates and fixes");

        setText("#language-label", "language.label");
        const languageSelect = document.getElementById("language-select");
        if (languageSelect) {
            languageSelect.setAttribute("aria-label", this.t("language.label"));
            const en = languageSelect.querySelector('option[value="en"]');
            const pt = languageSelect.querySelector('option[value="pt"]');
            const es = languageSelect.querySelector('option[value="es"]');
            if (en) en.textContent = this.t("language.english");
            if (pt) pt.textContent = this.t("language.portuguese");
            if (es) es.textContent = this.t("language.spanish");
        }

        setText("#play-button", "menu.play");
        const tutorialLabel = this.languageManager.getLanguage() === "pt" ? "Tutorial" : (this.languageManager.getLanguage() === "es" ? "Tutorial" : "Tutorial");
        const tutorialButton = document.getElementById("tutorial-button");
        if (tutorialButton) tutorialButton.textContent = tutorialLabel;
        setPlaceholder("#player-name", "menu.playerName");
        setText("#account-button", this.core?.networkManager?.loggedIn ? "menu.logout" : "menu.login");
        setText("#signup-button", "menu.signUp");
        setText("#discord-button", "menu.discord");
        setText("#discord-open-button", "menu.discord");
        setText("#shop-button", "menu.shop");
        setText("#skin-name-display", "menu.default");
        setText("#skin-use-button", "menu.use");
        this.updateMenuModeSelectorLabels();
        setText("#skin-library-dialog h1", "menu.yourSkins");
        setText("#privacy-open-button", "legal.privacyPolicy");
        setText("#terms-open-button", "legal.termsOfUse");
        setText("#about-open-button", "legal.about");
        const changelogOpenButton = document.querySelector("#changelog-open-button");
        if (changelogOpenButton) changelogOpenButton.textContent = changelogButtonLabel;

        setText("#menu-dialog h2", "menu.connectionRejected");
        const rejected = document.querySelectorAll("#menu-dialog p");
        if (rejected[0]) rejected[0].textContent = this.t("menu.connectionDesc1");
        if (rejected[1]) rejected[1].textContent = this.t("menu.connectionDesc2");
        if (rejected[2]) rejected[2].textContent = this.t("menu.connectionDesc3");
        if (rejected[3]) rejected[3].textContent = this.t("menu.connectionTryAgain");
        setText("#menu-dialog-button", "menu.okay");

        setText("#login-dialog h2", "dialog.accessFeatures");
        const loginIntro = document.querySelector("#login-dialog .menu-card > p");
        if (loginIntro) {
            loginIntro.innerHTML = `${this.t("dialog.loginReserved")}<br><strong>${this.t("dialog.loginPerks")}</strong>`;
        }
        const benefitItems = document.querySelectorAll("#login-dialog .login-benefits li");
        if (benefitItems[0]) benefitItems[0].textContent = this.t("dialog.benefit1");
        if (benefitItems[1]) benefitItems[1].textContent = this.t("dialog.benefit2");
        if (benefitItems[2]) benefitItems[2].textContent = this.t("dialog.benefit3");
        if (benefitItems[3]) benefitItems[3].textContent = this.t("dialog.benefit4");
        if (benefitItems[4]) benefitItems[4].textContent = this.t("dialog.benefit5");
        setText("#guest-button", "dialog.continueGuest");
        setText("#signup-dialog h2", "dialog.createAccount");
        setText("#signup-dialog p", "dialog.createAccountDesc");
        setPlaceholder("#signup-email", "dialog.email");
        setPlaceholder("#signup-nickname", "dialog.nickname");
        setPlaceholder("#signup-password", "dialog.password");
        const defaultDiscordLabel = lang === "pt" ? "Cadastrar com Discord" : (lang === "es" ? "Registrarse con Discord" : "Sign up with Discord");
        const defaultSigninDiscordLabel = lang === "pt" ? "Entrar com Discord" : (lang === "es" ? "Iniciar con Discord" : "Continue with Discord");
        const discordLabel = this.t("dialog.signUpDiscord");
        const signinDiscordLabel = this.t("dialog.signInDiscord");
        const discordBtn = document.querySelector("#signup-discord");
        const signinDiscordBtn = document.querySelector("#signin-discord");
        if (discordBtn) discordBtn.textContent = (!discordLabel || discordLabel === "dialog.signUpDiscord") ? defaultDiscordLabel : discordLabel;
        if (signinDiscordBtn) signinDiscordBtn.textContent = (!signinDiscordLabel || signinDiscordLabel === "dialog.signInDiscord") ? defaultSigninDiscordLabel : signinDiscordLabel;
        setText("#signup-submit", "dialog.createAccountBtn");
        setText("#signup-cancel", "dialog.cancel");
        setText("#signin-dialog h2", "dialog.loginTitle");
        setText("#signin-dialog p", "dialog.loginDesc");
        setPlaceholder("#signin-email", "dialog.email");
        setPlaceholder("#signin-password", "dialog.password");
        setText("#signin-submit", "menu.login");
        setText("#signin-cancel", "dialog.cancel");

        setText("#privacy-dialog h2", "legal.privacyPolicy");
        setText("#terms-dialog h2", "legal.termsOfUse");
        setText("#about-dialog h2", "legal.about");
        this.renderSupportDialog();
        this.renderFeedbackTexts();
        const changelogDialogTitle = document.querySelector("#changelog-dialog h2");
        if (changelogDialogTitle) changelogDialogTitle.textContent = changelogButtonLabel;
        document.querySelectorAll(".privacy-updated").forEach((el) => {
            if (el.closest("#about-dialog")) {
                el.textContent = this.t("legal.aboutTagline");
            } else if (el.closest("#changelog-dialog")) {
                el.textContent = changelogSubtitle;
            } else {
                el.textContent = this.t("legal.lastUpdated");
            }
        });
        this.renderLocalizedChangelog();

        setText("#game-over-content h1 span:first-child", "game.killedBy");
        setText("#go-label-score", "menu.score");
        setText("#go-label-time", "game.time");
        setText("#go-label-kills", "menu.kills");
        setText("#play-again-button", "go.playAgain");
        setText("#continue-button", "go.menu");
        setText("#daily-missions-label", "missions.title");
        this.renderMissions?.();
        setText("#game-settings .slider button", "game.settings");
        setText("#game-settings .theme-settings p", "game.theme");
        const removeGridLabel = document.querySelector('label[for="remove-grid-checkbox"]');
        if (removeGridLabel) {
            removeGridLabel.childNodes.forEach((node) => {
                if (node.nodeType === 3) node.textContent = ` ${this.t("game.disableGrid")}`;
            });
        }
        setText("#destroy-button p:first-child", "game.destroy");
        setText("#chat .header h3", "game.chatTitle");
        setText("#chat-messages .message .text", "game.chatWelcome");
        setPlaceholder("#chat-message-input", "game.message");
        setText("#chat-button", "game.send");
        this.syncGroupTroopsState(Boolean(this.groupUnitsActive), false);
        setText("#top-menu-pulltab", "game.menu");
        setText("#menu-tagline", "menu.tagline");
        this.updateMenuOnline?.();
        const topThemeBtn = document.getElementById("top-theme-btn");
        if (topThemeBtn) topThemeBtn.textContent = this.t("settings.title");
        const topDiscordBtn = document.getElementById("top-discord-btn");
        if (topDiscordBtn) topDiscordBtn.textContent = this.t("menu.discord");
        const statsLabels = document.querySelectorAll("#stats-container > div > p:first-child");
        if (statsLabels[0]) statsLabels[0].textContent = `${this.t("stats.highscore")}:`;
        if (statsLabels[1]) statsLabels[1].textContent = `${this.t("stats.playtime")}:`;
        if (statsLabels[2]) statsLabels[2].textContent = `${this.t("stats.totalKills")}:`;

        if (this.unitStyleEditorOverlay) this.showUnitStyleEditor(true);
        if (this.keybindEditorOverlay) this.showKeybindEditor(true);
        if (this.hudEditSessionOverlay) {
            setText("#hud-edit-session-overlay .hud-edit-session-help", "hud.editHelp");
            setText("#hud-edit-session-overlay .hud-edit-btn.models", "hud.models");
            setText("#hud-edit-session-overlay .hud-edit-btn.keys", "hud.keybinds");
            setText("#hud-edit-session-overlay .hud-edit-btn.save", "hud.save");
            setText("#hud-edit-session-overlay .hud-edit-btn.reset", "hud.factoryDefaults");
            setText("#hud-edit-session-overlay .hud-edit-btn.close", "hud.exit");
        }

        this.updateAccountButton();
        if (refreshLeaderboard) this._populateGlobalLeaderboard();
    }

    getDefaultHudConfig () {
        return {
            version: 1,
            hud: {
                chat: { x: null, y: null, width: null, height: null },
                leaderboard: { x: null, y: null, width: null, height: null },
                globalRank: { x: null, y: null, width: null, height: null },
                resources: { x: null, y: null, width: null, height: null },
                protection: { x: null, y: null, width: null, height: null },
                toolbar: { x: null, y: null, width: null, height: null },
                upgrades: { x: null, y: null, width: null, height: null }
            },
            keybinds: {
                selectArmy: "q",
                selectCommander: "c",
                selectAllUnits: "e",
                toggleMap: "m",
                returnToBase: "r",
                viewAllPlayers: "h",
                centerBaseView: "j",
                toggleGroupTroops: "z",
                defensePlacement: "",
                defenseRemount: "",
                toggleHudMiniMap: "",
                toggleHudChat: "",
                toggleHudLeaderboard: "",
                toggleHudToolbar: "",
                toggleHudGroupTroopsPanel: "",
                selectSoldiersOnly: "x",
                selectTanksOnly: "v",
                selectSiegeOnly: "b",
                selectCommanderSoldiers: "",
                selectCommanderTanks: "",
                selectCommanderSiege: "",
                selectCommanderSoldiersTanks: "",
                selectCommanderSoldiersSiege: "",
                selectCommanderTanksSiege: "",
                selectCommanderArmy: "",
                upgrade1: "q",
                upgrade2: "e",
                upgrade3: "t",
                upgradeDestroy: "r",
                upgradeBarracksToggle: "f",
                upgradeAllMode: "y",
                upgradeDestroyAll: "u"
            },
            upgradeHotkeys: {},
            defenseRemount: {
                sellWallsInSlots: true,
                sellConflictingInSlots: true,
                upgradeTargets: {}
            },
            cameraControls: {
                speed: 3,
                zoom: 1.5,
                scrollSpeed: 1.5
            },
            unitShapes: {
                soldier: "triangle",
                tank: "triangle",
                siege: "triangle"
            },
            unitStyles: {
                soldierModel: "model1",
                tankModel: "model1",
                siegeModel: "model1"
            },
            hudVisibility: {
                miniMap: true,
                toolbar: true,
                groupTroops: true
            },
            collapsedPanels: {
                chat: false,
                leaderboard: false,
                toolbar: false,
                groupTroops: false
            }
        };
    }

    mergeHudConfig (incoming = {}) {
        const defaults = this.getDefaultHudConfig();
        const hud = incoming?.hud || {};
        return {
            ...defaults,
            ...incoming,
            hud: {
                ...defaults.hud,
                ...hud,
                chat: { ...defaults.hud.chat, ...(hud.chat || {}) },
                leaderboard: { ...defaults.hud.leaderboard, ...(hud.leaderboard || {}) },
                globalRank: { ...defaults.hud.globalRank, ...(hud.globalRank || {}) },
                resources: { ...defaults.hud.resources, ...(hud.resources || {}) },
                protection: { ...defaults.hud.protection, ...(hud.protection || {}) },
                toolbar: { ...defaults.hud.toolbar, ...(hud.toolbar || {}) },
                upgrades: { ...defaults.hud.upgrades, ...(hud.upgrades || {}) }
            },
            keybinds: {
                ...defaults.keybinds,
                ...(incoming?.keybinds || {})
            },
            upgradeHotkeys: (incoming?.upgradeHotkeys && typeof incoming.upgradeHotkeys === "object")
                ? { ...incoming.upgradeHotkeys }
                : {},
            defenseRemount: this.normalizeDefenseRemountConfig(incoming?.defenseRemount),
            cameraControls: {
                ...defaults.cameraControls,
                ...((incoming?.cameraControls && typeof incoming.cameraControls === "object") ? incoming.cameraControls : {})
            },
            unitShapes: {
                ...defaults.unitShapes,
                ...(incoming?.unitShapes || {})
            },
            unitStyles: {
                ...defaults.unitStyles,
                ...(incoming?.unitStyles || {})
            },
            hudVisibility: {
                ...defaults.hudVisibility,
                ...((incoming?.hudVisibility && typeof incoming.hudVisibility === "object") ? incoming.hudVisibility : {})
            },
            collapsedPanels: {
                ...defaults.collapsedPanels,
                ...(incoming?.collapsedPanels || {})
            }
        };
    }

    loadHudConfig () {
        try {
            const raw = localStorage.getItem("warhex_hud_config");
            if (!raw) {
                this.hudConfig = this.getDefaultHudConfig();
                return;
            }
            this.hudConfig = this.mergeHudConfig(JSON.parse(raw));
        } catch (error) {
            console.warn("Failed to load HUD config:", error);
            this.hudConfig = this.getDefaultHudConfig();
        }
    }

    saveHudConfigLocal () {
        try {
            localStorage.setItem("warhex_hud_config", JSON.stringify(this.hudConfig));
        } catch (error) {
            console.warn("Failed to save HUD config locally:", error);
        }
    }

    scheduleHudConfigSync () {
        this.saveHudConfigLocal();
        if (this.hudSyncTimeout) clearTimeout(this.hudSyncTimeout);
        this.hudSyncTimeout = setTimeout(() => this.saveHudConfigRemote(), 500);
    }

    isAccountHudSyncReady () {
        const networkManager = this.core?.networkManager;
        const loggedIn = Boolean(networkManager?.loggedIn);
        const userId = String(networkManager?.userId || "").trim();
        const looksLikeAuthUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId);
        return loggedIn && looksLikeAuthUuid;
    }

    async loadHudConfigFromAccount () {
        try {
            if (!this.isAccountHudSyncReady()) return;
            const userId = this.core?.networkManager?.userId;
            if (!userId) return;
            const result = await fetchUserHudSettings(userId);
            if (result?.success && result.data) {
                this.hudConfig = this.mergeHudConfig(result.data);
                this.saveHudConfigLocal();
                this.applyHudConfig();
                this.applyCameraControlsFromHudConfig({ applyZoom: true });
                this.refreshCustomizationSettingsUI();
            }
        } catch (error) {
            console.warn("Failed to load HUD config from account:", error);
        }
    }

    async saveHudConfigRemote () {
        try {
            if (!this.isAccountHudSyncReady()) return;
            const userId = this.core?.networkManager?.userId;
            if (!userId) return;
            await upsertUserHudSettings(userId, this.hudConfig);
        } catch (error) {
            console.warn("Failed to save HUD config to account:", error);
        }
    }

    normalizeKeybindValue (keyValue) {
        if (keyValue === null || keyValue === undefined) return "";
        const raw = String(keyValue);
        if (raw === " ") return "space";
        const normalized = raw.trim().toLowerCase();
        if (!normalized) return "";

        const aliases = {
            ctrl: "control",
            ctl: "control",
            esc: "escape",
            del: "delete",
            ins: "insert",
            return: "enter",
            spacebar: "space",
            left: "arrowleft",
            right: "arrowright",
            up: "arrowup",
            down: "arrowdown",
            cmd: "meta",
            win: "meta",
            windows: "meta",
            option: "alt",
            pgup: "pageup",
            pgdn: "pagedown",
            xbutton1: "mouse4",
            xbutton2: "mouse5",
            mouseleft: "mouse1",
            mouseright: "mouse3",
            mousemiddle: "mouse2",
            mousebutton1: "mouse1",
            mousebutton2: "mouse2",
            mousebutton3: "mouse3",
            mousebutton4: "mouse4",
            mousebutton5: "mouse5"
        };

        return aliases[normalized] || normalized;
    }

    isReservedGameplayKeybind (keyValue) {
        const normalized = this.normalizeKeybindValue(keyValue);
        return normalized === "delete";
    }

    getReservedGameplayKeybindNotice (keyValue) {
        const normalized = this.normalizeKeybindValue(keyValue);
        if (normalized === "delete") {
            return "Key DELETE is reserved for Sell/Destroy. Choose another key.";
        }
        return "";
    }

    formatKeybindLabel (keyValue) {
        const normalized = this.normalizeKeybindValue(keyValue);
        if (!normalized) return this.t("hud.none");
        if (/^mouse\d+$/.test(normalized)) {
            return `MOUSE ${normalized.slice(5)}`;
        }
        const displayAliases = {
            control: "CTRL",
            meta: "META",
            alt: "ALT",
            shift: "SHIFT",
            enter: "ENTER",
            tab: "TAB",
            escape: "ESC",
            backspace: "BACKSPACE",
            delete: "DELETE",
            insert: "INSERT",
            home: "HOME",
            end: "END",
            pageup: "PAGE UP",
            pagedown: "PAGE DOWN",
            arrowup: "ARROW UP",
            arrowdown: "ARROW DOWN",
            arrowleft: "ARROW LEFT",
            arrowright: "ARROW RIGHT",
            space: "SPACE"
        };
        return displayAliases[normalized] || normalized.toUpperCase();
    }

    getHudKeybind (actionName, fallbackKey) {
        const all = this.hudConfig?.keybinds || {};
        if (Object.prototype.hasOwnProperty.call(all, actionName)) {
            return this.normalizeKeybindValue(all[actionName]);
        }
        return this.normalizeKeybindValue(fallbackKey);
    }

    normalizeDefenseRemountUpgradeTarget (value) {
        if (value === null || value === undefined) return "saved";
        if (Number.isFinite(Number(value))) {
            const numeric = Math.floor(Number(value));
            return numeric > 0 ? `variant:${numeric}` : "saved";
        }
        const raw = String(value).trim().toLowerCase();
        if (!raw) return "saved";
        if (raw === "saved" || raw === "none") return raw;
        const variantMatch = /^variant:(\d+)$/.exec(raw) || /^(\d+)$/.exec(raw);
        if (variantMatch) {
            const numeric = Math.floor(Number(variantMatch[1]));
            if (Number.isFinite(numeric) && numeric > 0) {
                return `variant:${numeric}`;
            }
        }
        return "saved";
    }

    normalizeDefenseRemountConfig (incoming = {}) {
        const defaults = this.getDefaultHudConfig().defenseRemount || {};
        const safeIncoming = (incoming && typeof incoming === "object") ? incoming : {};
        const rawTargets = (safeIncoming.upgradeTargets && typeof safeIncoming.upgradeTargets === "object")
            ? safeIncoming.upgradeTargets
            : {};
        const upgradeTargets = {};
        Object.keys(rawTargets).forEach((typeKey) => {
            const normalizedType = String(Math.floor(Number(typeKey)));
            if (!/^-?\d+$/.test(normalizedType)) return;
            const normalizedTarget = this.normalizeDefenseRemountUpgradeTarget(rawTargets[typeKey]);
            if (normalizedTarget === "saved") return;
            upgradeTargets[normalizedType] = normalizedTarget;
        });

        return {
            sellWallsInSlots: safeIncoming.sellWallsInSlots === undefined
                ? Boolean(defaults.sellWallsInSlots)
                : Boolean(safeIncoming.sellWallsInSlots),
            sellConflictingInSlots: safeIncoming.sellConflictingInSlots === undefined
                ? Boolean(defaults.sellConflictingInSlots)
                : Boolean(safeIncoming.sellConflictingInSlots),
            upgradeTargets
        };
    }

    getDefenseRemountConfig () {
        const normalized = this.normalizeDefenseRemountConfig(this.hudConfig?.defenseRemount);
        if (!this.hudConfig || typeof this.hudConfig !== "object") {
            return normalized;
        }
        this.hudConfig.defenseRemount = normalized;
        return normalized;
    }

    setDefenseRemountFlag (flagKey, value) {
        if (!this.hudConfig || typeof this.hudConfig !== "object") return;
        const normalized = this.getDefenseRemountConfig();
        if (!Object.prototype.hasOwnProperty.call(normalized, flagKey)) return;
        normalized[flagKey] = Boolean(value);
        this.hudConfig.defenseRemount = normalized;
        this.scheduleHudConfigSync();
        this.refreshKeybindEditorUI();
    }

    setDefenseRemountUpgradeTarget (buildingType, nextValue) {
        const safeType = Math.floor(Number(buildingType));
        if (!Number.isFinite(safeType)) return;
        if (!this.hudConfig || typeof this.hudConfig !== "object") return;

        const normalized = this.getDefenseRemountConfig();
        const key = String(safeType);
        const target = this.normalizeDefenseRemountUpgradeTarget(nextValue);
        if (target === "saved") {
            delete normalized.upgradeTargets[key];
        } else {
            normalized.upgradeTargets[key] = target;
        }
        this.hudConfig.defenseRemount = normalized;
        this.scheduleHudConfigSync();
        this.refreshKeybindEditorUI();
    }

    getDefenseRemountUpgradeTarget (buildingType) {
        const safeType = Math.floor(Number(buildingType));
        if (!Number.isFinite(safeType)) return "saved";
        const config = this.getDefenseRemountConfig();
        const key = String(safeType);
        return this.normalizeDefenseRemountUpgradeTarget(config?.upgradeTargets?.[key] || "saved");
    }

    formatEnumLabel (rawValue) {
        return String(rawValue || "")
            .toLowerCase()
            .split("_")
            .filter(Boolean)
            .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
            .join(" ");
    }

    getBuildingTypeLabel (buildingType) {
        const safeType = Number(buildingType);
        const buildingKey = Object.keys(BuildingTypes).find((key) => Number(BuildingTypes[key]) === safeType);
        return this.formatEnumLabel(buildingKey || `Type ${safeType}`);
    }

    getReachableBuildingUpgradeVariants (buildingType) {
        const safeType = Number(buildingType);
        if (!Number.isFinite(safeType)) return [];

        const visited = new Set();
        const queue = [];
        const out = [];
        const baseDetails = getBuildingDetails(safeType, 0);
        const initialNext = Array.isArray(baseDetails?.next) ? baseDetails.next : [];
        initialNext.forEach((variant) => queue.push(Number(variant)));

        while (queue.length > 0) {
            const variant = Number(queue.shift());
            if (!Number.isFinite(variant) || variant <= 0 || visited.has(variant)) continue;
            visited.add(variant);

            const details = getBuildingDetails(safeType, variant);
            if (!details || Number(details?.variant) !== variant) continue;
            out.push(variant);

            const nextList = Array.isArray(details?.next) ? details.next : [];
            nextList.forEach((nextVariant) => {
                const numeric = Number(nextVariant);
                if (!Number.isFinite(numeric) || numeric <= 0 || visited.has(numeric)) return;
                queue.push(numeric);
            });
        }

        return out.sort((a, b) => a - b);
    }

    getUpgradeHotkeyDefinitions () {
        const defs = [];
        const known = new Set();
        const addDef = (id, label, section) => {
            const safeId = String(id || "");
            if (!safeId || known.has(safeId)) return;
            known.add(safeId);
            defs.push({
                id: safeId,
                label: String(label || safeId),
                section: String(section || "Other")
            });
        };

        const visibleArmoryVariants = new Set([
            Number(BuildingVariantTypes?.ARMORY?.POWER_ARMOR),
            Number(BuildingVariantTypes?.ARMORY?.BOOSTER_ENGINES),
            Number(BuildingVariantTypes?.ARMORY?.PANZER_CANNONS),
            Number(BuildingVariantTypes?.ARMORY?.CLOAKING_DEVICE)
        ].filter((value) => Number.isFinite(value) && value > 0));

        Object.keys(BuildingTypes).forEach((buildingKey) => {
            const buildingType = Number(BuildingTypes[buildingKey]);
            if (!Number.isFinite(buildingType)) return;
            if (buildingType === BuildingTypes.PORTAL) return;

            const typeLabel = this.formatEnumLabel(buildingKey);
            addDef(`sell-type:${buildingType}`, `Sell All ${typeLabel}`, `${typeLabel} Sell`);

            const upgradeVariants = (buildingType === BuildingTypes.ARMORY)
                ? Array.from(visibleArmoryVariants).sort((a, b) => a - b)
                : this.getReachableBuildingUpgradeVariants(buildingType);

            upgradeVariants.forEach((variant) => {
                const details = getBuildingDetails(buildingType, variant);
                if (!details) return;
                const upgradeName = String(details?.name || `Variant ${variant}`);
                const upgradeId = (buildingType === BuildingTypes.ARMORY)
                    ? `armory:${variant}`
                    : `building:${buildingType}:${variant}`;

                addDef(upgradeId, `${typeLabel}: ${upgradeName}`, `${typeLabel} Upgrades`);
                addDef(
                    `sell-variant:${buildingType}:${variant}`,
                    `${typeLabel}: Sell ${upgradeName}`,
                    `${typeLabel} Sell`
                );
            });
        });

        return defs.sort((a, b) => {
            const sectionCompare = String(a.section).localeCompare(String(b.section));
            if (sectionCompare !== 0) return sectionCompare;
            return String(a.label).localeCompare(String(b.label));
        });
    }

    getUpgradeHotkeyDefinitionById (upgradeId) {
        const normalizedId = String(upgradeId || "");
        if (!normalizedId) return null;
        const defs = this.getUpgradeHotkeyDefinitions();
        return defs.find((entry) => entry.id === normalizedId) || null;
    }

    getUpgradeHotkeyLabel (upgradeId) {
        const found = this.getUpgradeHotkeyDefinitionById(upgradeId);
        if (found?.label) return found.label;
        return `Upgrade ${String(upgradeId || "").trim() || "Hotkey"}`;
    }

    getUpgradeHotkeyValue (upgradeId) {
        const id = String(upgradeId || "");
        if (!id) return "";
        const hotkeys = (this.hudConfig?.upgradeHotkeys && typeof this.hudConfig.upgradeHotkeys === "object")
            ? this.hudConfig.upgradeHotkeys
            : {};
        return this.normalizeKeybindValue(hotkeys[id] || "");
    }

    setUpgradeHotkeyValue (upgradeId, keyValue, options = {}) {
        const id = String(upgradeId || "");
        if (!id) return { ok: false };
        const normalized = this.normalizeKeybindValue(keyValue);
        if (!this.hudConfig.upgradeHotkeys || typeof this.hudConfig.upgradeHotkeys !== "object") {
            this.hudConfig.upgradeHotkeys = {};
        }

        if (normalized === "unidentified" || normalized === "process") {
            this.refreshKeybindEditorUI();
            return { ok: false };
        }

        if (!normalized) {
            delete this.hudConfig.upgradeHotkeys[id];
            this.scheduleHudConfigSync();
            this.refreshCustomizationSettingsUI();
            this.refreshKeybindEditorUI();
            return { ok: true };
        }

        if (this.isReservedGameplayKeybind(normalized)) {
            if (options?.warnOnConflict !== false) {
                this.notifySystemWarning(this.getReservedGameplayKeybindNotice(normalized));
            }
            this.refreshCustomizationSettingsUI();
            this.refreshKeybindEditorUI();
            return { ok: false, reserved: true };
        }

        const conflict = this.findConfiguredKeyConflict(normalized, {
            excludeScope: "upgrade-item",
            excludeId: id
        });
        if (conflict && options?.warnOnConflict !== false) {
            this.showKeyConflictNotice(normalized, conflict, { assigned: true });
        }

        this.hudConfig.upgradeHotkeys[id] = normalized;
        this.scheduleHudConfigSync();
        this.refreshCustomizationSettingsUI();
        this.refreshKeybindEditorUI();
        return { ok: true, conflict: conflict || null };
    }

    getUpgradeHotkeyIdForItem (buildingType, upgradeInfo, options = {}) {
        const variant = Number(upgradeInfo?.variant);
        if (!Number.isFinite(variant)) return "";

        const isArmory = Boolean(options?.isArmory);
        if (isArmory) {
            return `armory:${variant}`;
        }

        const safeBuildingType = Number(buildingType);
        if (!Number.isFinite(safeBuildingType)) return "";
        return `building:${safeBuildingType}:${variant}`;
    }

    getUpgradeHotkeyBindingForItem (buildingType, upgradeInfo, options = {}) {
        const upgradeId = this.getUpgradeHotkeyIdForItem(buildingType, upgradeInfo, options);
        const configured = this.getUpgradeHotkeyValue(upgradeId);
        if (configured) {
            return {
                upgradeId,
                key: configured,
                label: this.formatKeybindLabel(configured)
            };
        }

        const index = Number(options?.index);
        const fallbackActions = ["upgrade1", "upgrade2", "upgrade3"];
        const fallbackKeyByAction = { upgrade1: "q", upgrade2: "e", upgrade3: "t" };
        const fallbackAction = Number.isFinite(index) ? (fallbackActions[index] || "") : "";
        const fallbackValue = fallbackAction
            ? this.getHudKeybind(fallbackAction, fallbackKeyByAction[fallbackAction] || "")
            : "";

        return {
            upgradeId,
            key: "",
            label: fallbackValue ? this.formatKeybindLabel(fallbackValue) : "-"
        };
    }

    stopPreviewAnimationsIn (containerElement) {
        if (!containerElement || !containerElement.querySelectorAll) return;
        const canvases = containerElement.querySelectorAll("canvas");
        canvases.forEach((canvas) => {
            if (typeof canvas?.stopAnimation === "function") {
                canvas.stopAnimation();
            }
        });
    }

    appendUpgradeHotkeyPreview (rowElement, def, options = {}) {
        if (!rowElement || !def?.id) return;
        const size = Math.max(24, Number(options?.size) || 40);
        const preview = document.createElement("canvas");
        preview.className = "hud-upgrade-hotkey-preview";
        preview.width = size;
        preview.height = size;

        const rawId = String(def.id || "");
        const armoryMatch = /^armory:(\d+)$/.exec(rawId);
        const buildingVariantMatch = /^(?:building|sell-variant):(\d+):(\d+)$/.exec(rawId);
        const sellTypeMatch = /^sell-type:(\d+)$/.exec(rawId);

        const previewColor = this.core?.gameManager?.player?.color || "#6dd7ff";
        const resolveScale = (renderable, fallback = 0.46) => {
            const canvasSize = Math.max(1, Math.min(preview.width, preview.height));
            const detailSize = Number(renderable?.details?.size);
            const rawSize = Number.isFinite(detailSize) && detailSize > 0
                ? detailSize
                : Number(renderable?.size);
            if (!Number.isFinite(rawSize) || rawSize <= 0) return fallback;
            // detail size behaves as a radius for most entities; fit full diameter in the preview box.
            const diameter = rawSize * 2;
            const maxDrawable = canvasSize * 0.78;
            const fitScale = maxDrawable / diameter;
            return Math.max(0.08, Math.min(fallback, fitScale));
        };
        try {
            if (armoryMatch) {
                const armoryVariant = Number(armoryMatch[1]);
                const details = getBuildingDetails(BuildingTypes.ARMORY, armoryVariant);
                const unitType = Number(details?.unitType);
                const unitVariant = Number(details?.unitVariant);
                if (Number.isFinite(unitType) && Number.isFinite(unitVariant)) {
                    const UnitClass = UnitManager.getUnitClassByType(unitType);
                    if (UnitClass) {
                        const renderable = new UnitClass(previewColor, { x: 0, y: 0 }, unitVariant);
                        this.animatePreview(preview, renderable, {
                            scale: resolveScale(renderable, 0.46),
                            rotationSpeed: 0
                        });
                    }
                }
            } else if (buildingVariantMatch) {
                const buildingType = Number(buildingVariantMatch[1]);
                const buildingVariant = Number(buildingVariantMatch[2]);
                const BuildingClass = BuildingManager.getBuildingClassByType(buildingType);
                if (BuildingClass) {
                    const renderable = new BuildingClass(previewColor, { x: 0, y: 0 }, buildingVariant);
                    this.animatePreview(preview, renderable, {
                        scale: resolveScale(renderable, 0.46),
                        rotationSpeed: 0
                    });
                }
            } else if (sellTypeMatch) {
                const buildingType = Number(sellTypeMatch[1]);
                const BuildingClass = BuildingManager.getBuildingClassByType(buildingType);
                if (BuildingClass) {
                    const renderable = new BuildingClass(previewColor, { x: 0, y: 0 }, 0);
                    this.animatePreview(preview, renderable, {
                        scale: resolveScale(renderable, 0.46),
                        rotationSpeed: 0
                    });
                }
            }
        } catch (error) {}
        rowElement.appendChild(preview);
    }

    findUpgradeHotkeyActionIdByKey (keyValue) {
        const key = this.normalizeKeybindValue(keyValue);
        if (!key) return "";
        const hotkeys = (this.hudConfig?.upgradeHotkeys && typeof this.hudConfig.upgradeHotkeys === "object")
            ? this.hudConfig.upgradeHotkeys
            : {};
        const validIds = new Set(this.getUpgradeHotkeyDefinitions().map((entry) => String(entry?.id || "")));
        const matchingIds = Object.keys(hotkeys).filter((upgradeId) => {
            if (!validIds.has(String(upgradeId || ""))) return false;
            return this.normalizeKeybindValue(hotkeys[upgradeId]) === key;
        });
        if (matchingIds.length <= 1) return matchingIds[0] || "";
        this.notifySystemWarning(this.t("ui.keyMultiUpgrade", { key: this.formatKeybindLabel(key) }));
        return "";
    }

    triggerGlobalUpgradeHotkey (keyValue) {
        const upgradeId = this.findUpgradeHotkeyActionIdByKey(keyValue);
        if (!upgradeId) return false;
        const matchBuilding = /^building:(\d+):(\d+)$/.exec(upgradeId);
        const matchArmory = /^armory:(\d+)$/.exec(upgradeId);
        const matchSellVariant = /^sell-variant:(\d+):(\d+)$/.exec(upgradeId);
        const matchSellType = /^sell-type:(\d+)$/.exec(upgradeId);

        if (matchSellVariant) {
            const buildingType = Number(matchSellVariant[1]);
            const targetVariant = Number(matchSellVariant[2]);
            if (!Number.isFinite(buildingType) || !Number.isFinite(targetVariant)) {
                return true;
            }
            this.core?.buildingManager?.sellAllOwnedBuildings?.(buildingType, {
                variant: targetVariant,
                triggerLabel: this.getUpgradeHotkeyLabel(upgradeId)
            });
            return true;
        }
        if (matchSellType) {
            const buildingType = Number(matchSellType[1]);
            if (!Number.isFinite(buildingType)) {
                return true;
            }
            this.core?.buildingManager?.sellAllOwnedBuildings?.(buildingType, {
                triggerLabel: this.getUpgradeHotkeyLabel(upgradeId)
            });
            return true;
        }

        let buildingType = null;
        let targetVariant = null;
        if (matchBuilding) {
            buildingType = Number(matchBuilding[1]);
            targetVariant = Number(matchBuilding[2]);
        } else if (matchArmory) {
            buildingType = Number(BuildingTypes.ARMORY);
            targetVariant = Number(matchArmory[1]);
        } else {
            return false;
        }
        if (!Number.isFinite(buildingType) || !Number.isFinite(targetVariant)) {
            return true;
        }
        this.core?.buildingManager?.upgradeAllOwnedBuildingsToVariant?.(buildingType, targetVariant, {
            triggerLabel: this.getUpgradeHotkeyLabel(upgradeId)
        });
        return true;
    }

    getCameraControlValue (key, fallback = null) {
        const raw = this.hudConfig?.cameraControls?.[key];
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : fallback;
    }

    setCameraControlValue (key, rawValue, options = {}) {
        if (!this.hudConfig.cameraControls || typeof this.hudConfig.cameraControls !== "object") {
            this.hudConfig.cameraControls = { ...this.getDefaultHudConfig().cameraControls };
        }
        const defaults = this.getDefaultHudConfig().cameraControls;
        const normalizedRaw = typeof rawValue === "string"
            ? rawValue.trim().replace(",", ".")
            : rawValue;
        let parsed = Number(normalizedRaw);
        if (!Number.isFinite(parsed)) {
            parsed = Number(defaults?.[key]);
        }
        if (!Number.isFinite(parsed)) return;

        if (key === "speed") {
            parsed = Math.max(0.5, Math.min(20, parsed));
            parsed = Math.round(parsed * 10) / 10;
        } else if (key === "zoom") {
            parsed = Math.max(0.05, Math.min(8, parsed));
            parsed = Math.round(parsed * 100) / 100;
        } else if (key === "scrollSpeed") {
            parsed = Math.max(0.1, Math.min(10, parsed));
            parsed = Math.round(parsed * 100) / 100;
        }

        this.hudConfig.cameraControls[key] = parsed;
        this.scheduleHudConfigSync();
        this.applyCameraControlsFromHudConfig({ applyZoom: key === "zoom" || options?.applyZoom === true });
        this.refreshCustomizationSettingsUI();
    }

    applyCameraControlsFromHudConfig (options = {}) {
        const camera = this.core?.camera;
        if (!camera) return;

        const speed = this.getCameraControlValue("speed", 3);
        if (Number.isFinite(speed)) {
            camera.cameraSpeed = Math.max(0.5, Math.min(20, speed));
        }

        const scrollSpeed = this.getCameraControlValue("scrollSpeed", 1.5);
        const clampedScrollSpeed = Number.isFinite(scrollSpeed)
            ? Math.max(0.1, Math.min(10, scrollSpeed))
            : 1.5;
        this.core.mouseWheelZoomSensitivity = clampedScrollSpeed * 0.001;

        if (!options?.applyZoom) return;
        const desiredZoom = this.getCameraControlValue("zoom", camera.zoom);
        if (!Number.isFinite(desiredZoom)) return;
        const minZoom = Number.isFinite(camera.minZoom) ? camera.minZoom : 0.02;
        const maxZoom = Number.isFinite(camera.maxZoom) ? camera.maxZoom : 50;
        const clampedZoom = Math.max(minZoom, Math.min(maxZoom, desiredZoom));
        camera.zoom = clampedZoom;
        camera.targetZoom = clampedZoom;
    }

    getKeybindActionDefinitions () {
        return [
            { key: "selectArmy", label: this.t("key.action.selectArmy"), group: this.t("key.group.selection") },
            { key: "selectSoldiersOnly", label: this.t("key.action.selectSoldiersOnly"), group: this.t("key.group.selection") },
            { key: "selectTanksOnly", label: this.t("key.action.selectTanksOnly"), group: this.t("key.group.selection") },
            { key: "selectSiegeOnly", label: this.t("key.action.selectSiegeOnly"), group: this.t("key.group.selection") },
            { key: "selectCommander", label: this.t("key.action.selectCommander"), group: this.t("key.group.selection") },
            { key: "selectAllUnits", label: this.t("key.action.selectAllUnits"), group: this.t("key.group.selection") },
            { key: "selectCommanderSoldiers", label: this.t("key.action.selectCommanderSoldiers"), group: this.t("key.group.selection") },
            { key: "selectCommanderTanks", label: this.t("key.action.selectCommanderTanks"), group: this.t("key.group.selection") },
            { key: "selectCommanderSiege", label: this.t("key.action.selectCommanderSiege"), group: this.t("key.group.selection") },
            { key: "selectCommanderSoldiersTanks", label: this.t("key.action.selectCommanderSoldiersTanks"), group: this.t("key.group.selection") },
            { key: "selectCommanderSoldiersSiege", label: this.t("key.action.selectCommanderSoldiersSiege"), group: this.t("key.group.selection") },
            { key: "selectCommanderTanksSiege", label: this.t("key.action.selectCommanderTanksSiege"), group: this.t("key.group.selection") },
            { key: "selectCommanderArmy", label: this.t("key.action.selectCommanderArmy"), group: this.t("key.group.selection") },
            { key: "toggleMap", label: this.t("key.action.toggleMap"), group: this.t("key.group.hud") },
            { key: "returnToBase", label: this.t("key.action.returnToBase"), group: this.t("key.group.hud") },
            { key: "viewAllPlayers", label: this.t("key.action.viewAllPlayers"), group: this.t("key.group.hud") },
            { key: "centerBaseView", label: this.t("key.action.centerBaseView"), group: this.t("key.group.hud") },
            { key: "toggleGroupTroops", label: this.t("key.action.toggleGroupTroops"), group: this.t("key.group.hud") },
            { key: "defensePlacement", label: this.t("key.action.defensePlacement"), group: this.t("key.group.defense") },
            { key: "defenseRemount", label: this.t("key.action.defenseRemount"), group: this.t("key.group.defense") },
            { key: "toggleHudChat", label: this.t("key.action.toggleHudChat"), group: this.t("key.group.hud") },
            { key: "toggleHudLeaderboard", label: this.t("key.action.toggleHudLeaderboard"), group: this.t("key.group.hud") },
            { key: "toggleHudToolbar", label: this.t("key.action.toggleHudToolbar"), group: this.t("key.group.hud") },
            { key: "toggleHudGroupTroopsPanel", label: this.t("key.action.toggleHudGroupTroopsPanel"), group: this.t("key.group.hud") },
            { key: "upgrade1", label: this.t("key.action.upgrade1"), group: this.t("key.group.upgrades") },
            { key: "upgrade2", label: this.t("key.action.upgrade2"), group: this.t("key.group.upgrades") },
            { key: "upgrade3", label: this.t("key.action.upgrade3"), group: this.t("key.group.upgrades") },
            { key: "upgradeDestroy", label: this.t("key.action.upgradeDestroy"), group: this.t("key.group.upgrades") },
            { key: "upgradeBarracksToggle", label: this.t("key.action.upgradeBarracksToggle"), group: this.t("key.group.upgrades") },
            { key: "upgradeAllMode", label: this.t("key.action.upgradeAllMode"), group: this.t("key.group.upgrades") },
            { key: "upgradeDestroyAll", label: this.t("key.action.upgradeDestroyAll"), group: this.t("key.group.upgrades") }
        ];
    }

    getHudKeybindLabel (actionKey) {
        const defs = this.getKeybindActionDefinitions();
        const found = defs.find((def) => def.key === actionKey);
        return found?.label || actionKey;
    }

    findHudKeybindConflict (actionKey, keyValue) {
        const normalized = this.normalizeKeybindValue(keyValue);
        if (!normalized) return null;
        const all = this.hudConfig?.keybinds || {};
        const keys = Object.keys(all);
        for (let i = 0; i < keys.length; i += 1) {
            const k = keys[i];
            if (k === actionKey) continue;
            const candidate = this.normalizeKeybindValue(all[k]);
            if (candidate && candidate === normalized) {
                return {
                    actionKey: k,
                    label: this.getHudKeybindLabel(k)
                };
            }
        }
        return null;
    }

    setHudKeybindValue (actionKey, keyValue, options = {}) {
        const { warnOnConflict = true } = options || {};
        const normalized = this.normalizeKeybindValue(keyValue);
        if (!this.hudConfig.keybinds) this.hudConfig.keybinds = {};

        if (normalized === "unidentified" || normalized === "process") {
            return { ok: false };
        }

        if (!normalized) {
            this.hudConfig.keybinds[actionKey] = "";
            this.scheduleHudConfigSync();
            this.refreshCustomizationSettingsUI();
            this.refreshKeybindEditorUI();
            return { ok: true };
        }

        if (this.isReservedGameplayKeybind(normalized)) {
            if (warnOnConflict) {
                this.notifySystemWarning(this.getReservedGameplayKeybindNotice(normalized));
            }
            this.refreshCustomizationSettingsUI();
            this.refreshKeybindEditorUI();
            return { ok: false, reserved: true };
        }

        const conflict = this.findConfiguredKeyConflict(normalized, {
            excludeScope: "hud",
            excludeId: actionKey
        }) || this.findHudKeybindConflict(actionKey, normalized);
        if (conflict && warnOnConflict) {
            this.showKeyConflictNotice(normalized, conflict, { assigned: true });
        }

        this.hudConfig.keybinds[actionKey] = normalized;
        this.scheduleHudConfigSync();
        this.refreshCustomizationSettingsUI();
        this.refreshKeybindEditorUI();
        return { ok: true, conflict: conflict || null };
    }

    getUnitStyleOption (key, fallback) {
        const v = this.hudConfig?.unitStyles?.[key];
        return (typeof v === "string" && v.trim()) ? v : fallback;
    }

    showUnitStyleEditor (show = true) {
        if (!show) {
            if (this.unitStyleEditorOverlay?.parentNode) {
                this.unitStyleEditorOverlay.parentNode.removeChild(this.unitStyleEditorOverlay);
            }
            this.unitStyleEditorOverlay = null;
            return;
        }
        this.showUnitStyleEditor(false);

        const overlay = document.createElement("div");
        overlay.className = "unit-style-editor-overlay";
        overlay.innerHTML = `
            <div class="unit-style-editor-card">
                <div class="unit-style-editor-header">
                    <h3>${T("custom.title")}</h3>
                    <button type="button" class="unit-style-editor-close">x</button>
                </div>
                <p class="unit-style-editor-help">${T("custom.help")}</p>
                <div class="unit-style-editor-section">
                    <div class="unit-style-editor-title">Shapes</div>
                    <div class="unit-style-editor-shapes">
                        <label>Soldier
                            <select data-shape-key="soldier">
                                <option value="round">Round</option>
                                <option value="triangle">Triangle</option>
                            </select>
                        </label>
                        <label>Tank
                            <select data-shape-key="tank">
                                <option value="round">Round</option>
                                <option value="triangle">Triangle</option>
                            </select>
                        </label>
                        <label>Siege
                            <select data-shape-key="siege">
                                <option value="round">Round</option>
                                <option value="triangle">Triangle</option>
                            </select>
                        </label>
                    </div>
                </div>
                <div class="unit-style-customizer"></div>
                <div class="unit-style-editor-footer">
                    <button type="button" class="unit-style-editor-reset">${this.t("hud.reset")}</button>
                    <button type="button" class="unit-style-editor-done">${this.t("hud.close")}</button>
                </div>
            </div>
        `;

        overlay.addEventListener("click", (e) => {
            if (e.target === overlay) this.showUnitStyleEditor(false);
        });
        overlay.querySelector(".unit-style-editor-close")?.addEventListener("click", () => this.showUnitStyleEditor(false));
        mountCustomizer(overlay.querySelector(".unit-style-customizer"));
        overlay.querySelector(".unit-style-editor-done")?.addEventListener("click", () => this.showUnitStyleEditor(false));
        overlay.querySelector(".unit-style-editor-reset")?.addEventListener("click", () => {
            this.hudConfig.unitShapes = { ...this.getDefaultHudConfig().unitShapes };
            this.hudConfig.unitStyles = { ...this.getDefaultHudConfig().unitStyles };
            this.scheduleHudConfigSync();
            this.refreshCustomizationSettingsUI();
            this.refreshUnitStyleEditorUI();
            this.applyHudConfig();
        });

        overlay.querySelectorAll("[data-shape-key]").forEach((select) => {
            select.addEventListener("change", () => {
                const key = select.dataset.shapeKey;
                this.hudConfig.unitShapes[key] = select.value;
                this.scheduleHudConfigSync();
                this.refreshCustomizationSettingsUI();
                this.applyHudConfig();
                this.refreshUnitStyleEditorUI();
            });
        });

        document.body.appendChild(overlay);
        this.unitStyleEditorOverlay = overlay;
        this.refreshUnitStyleEditorUI();
    }

    refreshUnitStyleEditorUI () {
        const overlay = this.unitStyleEditorOverlay;
        if (!overlay) return;
        overlay.querySelectorAll("[data-shape-key]").forEach((select) => {
            const key = select.dataset.shapeKey;
            select.value = this.hudConfig?.unitShapes?.[key] || "triangle";
        });

        const models = ["model1", "model2", "model3", "model4", "model5"];
        const units = [
            { key: "soldier", label: "Soldier" },
            { key: "tank", label: "Tank" },
            { key: "siege", label: "Siege" }
        ];
        units.forEach((unit) => {
            const grid = overlay.querySelector(`[data-model-grid="${unit.key}"]`);
            if (!grid) return;
            grid.innerHTML = "";
            const selected = this.getUnitStyleOption(`${unit.key}Model`, "model1");
            models.forEach((model, index) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "unit-model-card";
                if (model === selected) btn.classList.add("selected");
                btn.innerHTML = `
                    <div class="unit-model-preview ${model} ${this.hudConfig?.unitShapes?.[unit.key] || "round"} unit-type-${unit.key}"></div>
                    <div class="unit-model-label">${unit.label} ${index + 1}</div>
                `;
                btn.addEventListener("click", () => {
                    if (!this.hudConfig.unitStyles) this.hudConfig.unitStyles = {};
                    this.hudConfig.unitStyles[`${unit.key}Model`] = model;
                    this.scheduleHudConfigSync();
                    this.refreshUnitStyleEditorUI();
                    this.applyHudConfig();
                });
                grid.appendChild(btn);
            });
        });
    }

    applyHudConfig () {
        if (typeof window !== "undefined") {
            window.__warhexHudConfig = this.hudConfig;
        }
        const applyPanel = (selector, cfg, fallback, options = {}) => {
            const el = typeof selector === "string" ? document.querySelector(selector) : selector;
            if (!el) return;

            const viewportWidth = Math.max(320, Number(window?.innerWidth) || document.documentElement.clientWidth || 1920);
            const viewportHeight = Math.max(240, Number(window?.innerHeight) || document.documentElement.clientHeight || 1080);
            const parseNumber = (value) => {
                if (value === null || value === undefined || value === "") return null;
                const parsed = Number(value);
                return Number.isFinite(parsed) ? parsed : null;
            };

            const rawX = parseNumber(cfg?.x);
            const rawY = parseNumber(cfg?.y);
            const rawWidth = parseNumber(cfg?.width);
            const rawHeight = parseNumber(cfg?.height);

            const hasCustomPosition = rawX != null || rawY != null;
            const clampedX = rawX == null ? null : Math.max(0, Math.min(viewportWidth - 80, rawX));
            const clampedY = rawY == null ? null : Math.max(0, Math.min(viewportHeight - 60, rawY));
            const clampedWidth = rawWidth == null ? null : Math.max(160, Math.min(viewportWidth - 8, rawWidth));
            const clampedHeight = rawHeight == null ? null : Math.max(80, Math.min(viewportHeight - 8, rawHeight));

            el.style.position = "fixed";
            el.style.left = clampedX != null ? `${clampedX}px` : (fallback.left ?? "");
            el.style.top = clampedY != null ? `${clampedY}px` : (fallback.top ?? "");
            el.style.right = clampedX != null ? "auto" : (fallback.right ?? "");
            el.style.bottom = clampedY != null ? "auto" : (fallback.bottom ?? "");
            el.style.width = clampedWidth != null ? `${clampedWidth}px` : "";
            el.style.maxWidth = clampedWidth != null ? `${clampedWidth}px` : "";
            el.style.height = clampedHeight != null ? `${clampedHeight}px` : "";
            el.style.maxHeight = clampedHeight != null ? `${clampedHeight}px` : "";
            if (options.clearTransformOnCustom) {
                el.style.transform = hasCustomPosition ? "none" : "";
            }
        };

        applyPanel("#chat", this.hudConfig?.hud?.chat, { right: "0px", bottom: "0px" });
        applyPanel("#leaderboard-container .leaderboard", this.hudConfig?.hud?.leaderboard, { right: "0px", top: "0px" });
        applyPanel("#global-leaderboard", this.hudConfig?.hud?.globalRank, { right: "0px", top: "0px" });
        applyPanel("#resource-container", this.hudConfig?.hud?.resources, { left: "8px", bottom: "8px" });
        applyPanel("#shield", this.hudConfig?.hud?.protection, { left: "8px", bottom: "80px" });
        applyPanel("#toolbar-container", this.hudConfig?.hud?.toolbar, { bottom: "0px", left: "" }, { clearTransformOnCustom: true });
        applyPanel("#upgrade-container", this.hudConfig?.hud?.upgrades, { left: "8px", top: "" });
        this.applyCameraControlsFromHudConfig({ applyZoom: !this._cameraZoomInitialized });
        this._cameraZoomInitialized = true;
        this.ensureHudCollapseControls();
        this.applyHudCollapsedStates();
        this.applyHudVisibilityStates();
    }

    ensureHudCollapseControls () {
        const specs = [
            { key: "chat", selector: "#chat", placement: "absolute" },
            { key: "leaderboard", selector: "#leaderboard-container .leaderboard", placement: "absolute" },
            { key: "toolbar", selector: "#toolbar-container", placement: "absolute" },
            { key: "groupTroops", selector: "#unit-controls-container", placement: "inline" }
        ];
        specs.forEach((spec) => {
            const el = document.querySelector(spec.selector);
            if (!el) return;

            let btn = el.querySelector(`.hud-collapse-toggle[data-hud-collapse="${spec.key}"]`);
            if (!btn) {
                btn = document.createElement("button");
                btn.type = "button";
                btn.className = `hud-collapse-toggle ${spec.placement === "inline" ? "inline" : "floating"}`;
                btn.dataset.hudCollapse = spec.key;
                btn.title = this.t("hud.minimizeExpand");
                btn.addEventListener("click", (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    const current = Boolean(this.hudConfig?.collapsedPanels?.[spec.key]);
                    this.setHudPanelCollapsed(spec.key, !current);
                });
            }

            if (spec.key === "leaderboard") {
                const title = el.querySelector("h2");
                if (title) {
                    btn.classList.remove("floating");
                    btn.classList.add("inline", "leaderboard-inline");
                    if (btn.parentElement !== title) title.appendChild(btn);
                } else if (btn.parentElement !== el) {
                    btn.classList.remove("inline", "leaderboard-inline");
                    btn.classList.add("floating");
                    el.appendChild(btn);
                }
            } else {
                if (btn.parentElement !== el) el.appendChild(btn);
            }
        });
    }

    setHudPanelCollapsed (key, collapsed) {
        if (!this.hudConfig.collapsedPanels) {
            this.hudConfig.collapsedPanels = { ...this.getDefaultHudConfig().collapsedPanels };
        }
        this.hudConfig.collapsedPanels[key] = Boolean(collapsed);
        this.applyHudCollapsedStates();
        this.scheduleHudConfigSync();
    }

    toggleHudPanelCollapsed (key) {
        const current = Boolean(this.hudConfig?.collapsedPanels?.[key]);
        this.setHudPanelCollapsed(key, !current);
        return !current;
    }

    getHudPanelVisible (key, fallback = true) {
        if (!key) return Boolean(fallback);
        const value = this.hudConfig?.hudVisibility?.[key];
        if (value === null || value === undefined) return Boolean(fallback);
        return value !== false;
    }

    setHudPanelVisible (key, visible, options = {}) {
        if (!key) return;
        if (!this.hudConfig.hudVisibility || typeof this.hudConfig.hudVisibility !== "object") {
            this.hudConfig.hudVisibility = { ...this.getDefaultHudConfig().hudVisibility };
        }
        this.hudConfig.hudVisibility[key] = Boolean(visible);
        this.applyHudVisibilityStates();
        if (options?.persist !== false) {
            this.scheduleHudConfigSync();
        }
    }

    toggleHudPanelVisibility (key, options = {}) {
        const next = !this.getHudPanelVisible(key, true);
        this.setHudPanelVisible(key, next, options);
        return next;
    }

    toggleHudMiniMapVisibility (options = {}) {
        const next = !this.getHudPanelVisible("miniMap", true);
        this.setHudPanelVisible("miniMap", next, options);
        return next;
    }

    applyHudCollapsedStates () {
        const states = this.hudConfig?.collapsedPanels || {};
        const bind = (selector, key) => {
            const el = document.querySelector(selector);
            if (!el) return;
            const collapsed = Boolean(states[key]);
            el.classList.toggle("hud-panel-collapsed", collapsed);
            const btn = el.querySelector(`.hud-collapse-toggle[data-hud-collapse="${key}"]`);
            if (btn) {
                btn.textContent = collapsed ? "+" : "-";
                btn.setAttribute("aria-label", collapsed ? this.t("hud.expandPanel") : this.t("hud.minimizePanel"));
                btn.title = collapsed ? this.t("hud.expand") : this.t("hud.minimize");
            }
        };

        bind("#chat", "chat");
        bind("#leaderboard-container .leaderboard", "leaderboard");
        bind("#toolbar-container", "toolbar");
        bind("#unit-controls-container", "groupTroops");
    }

    applyHudVisibilityStates () {
        if (this.menuOpen) {
            this.showMiniMap(false);
            this.showToolbar(false);
            this.showUnitControls(false);
            return;
        }
        this.showMiniMap(this.getHudPanelVisible("miniMap", true));
        this.showToolbar(this.getHudPanelVisible("toolbar", true));
        this.showUnitControls(this.getHudPanelVisible("groupTroops", true));
    }

    saveHudLayoutFromPanels ({ onlyIfDirty = false } = {}) {
        if (onlyIfDirty && !this.hudLayoutDirty) {
            return false;
        }
        this.captureHudPanelLayout("#chat", "chat");
        this.captureHudPanelLayout("#leaderboard-container .leaderboard", "leaderboard");
        this.captureHudPanelLayout("#global-leaderboard", "globalRank");
        this.captureHudPanelLayout("#resource-container", "resources");
        this.captureHudPanelLayout("#shield", "protection");
        this.captureHudPanelLayout("#toolbar-container", "toolbar");
        this.captureHudPanelLayout("#upgrade-container", "upgrades");
        this.scheduleHudConfigSync();
        this.hudLayoutDirty = false;
        return true;
    }

    captureHudPanelLayout (selector, targetConfigKey) {
        const el = document.querySelector(selector);
        if (!el || !this.hudConfig?.hud?.[targetConfigKey]) return;
        const rect = el.getBoundingClientRect();
        const zoomFactor = Math.max(0.01, Number(getComputedStyle(el).zoom) || 1);
        this.hudConfig.hud[targetConfigKey] = {
            x: Math.round(rect.left / zoomFactor),
            y: Math.round(rect.top / zoomFactor),
            width: Math.round(rect.width / zoomFactor),
            height: Math.round(rect.height / zoomFactor)
        };
    }

    resetHudLayoutConfig () {
        this.hudConfig.hud = this.getDefaultHudConfig().hud;
        this.applyHudConfig();
        this.scheduleHudConfigSync();
    }

    setHudCustomizeMode (enabled) {
        this.hudCustomizeMode = Boolean(enabled);
        document.body.classList.toggle("hud-customize-mode", this.hudCustomizeMode);
        if (this.hudCustomizeMode) {
            this.hudLayoutDirty = false;
            this.enableHudDragResize();
        } else {
            this.disableHudDragResize();
        }
        this.refreshCustomizationSettingsUI();
    }

    enableHudDragResize () {
        this.disableHudDragResize();
        const targets = [
            { selector: "#chat", key: "chat" },
            { selector: "#leaderboard-container .leaderboard", key: "leaderboard" },
            { selector: "#global-leaderboard", key: "globalRank" },
            { selector: "#resource-container", key: "resources" },
            { selector: "#shield", key: "protection" },
            { selector: "#toolbar-container", key: "toolbar" },
            { selector: "#upgrade-container", key: "upgrades" }
        ];

        targets.forEach(({ selector, key }) => {
            const el = document.querySelector(selector);
            if (!el) return;
            el.classList.add("hud-customizable");
            el.dataset.hudKey = key;

            let handle = el.querySelector(".hud-resize-handle");
            if (!handle) {
                handle = document.createElement("div");
                handle.className = "hud-resize-handle";
                el.appendChild(handle);
            }

            const canStart = (event) => {
                if (!this.hudCustomizeMode) return false;
                const tag = event.target?.tagName?.toLowerCase();
                if (["input", "textarea", "button", "select"].includes(tag)) return false;
                return true;
            };

            const onDragMouseDown = (event) => {
                if (!canStart(event)) return;
                if (event.target === handle) return;
                event.preventDefault();
                const rect = el.getBoundingClientRect();
                const pointerOffsetX = event.clientX - rect.left;
                const pointerOffsetY = event.clientY - rect.top;
                el.style.right = "auto";
                el.style.bottom = "auto";
                const zoomFactor = Math.max(0.01, Number(getComputedStyle(el).zoom) || 1);
                el.style.left = `${Math.round(rect.left / zoomFactor)}px`;
                el.style.top = `${Math.round(rect.top / zoomFactor)}px`;

                const onMove = (e) => {
                    const leftVisual = Math.max(0, Math.min(window.innerWidth - 80, e.clientX - pointerOffsetX));
                    const topVisual = Math.max(0, Math.min(window.innerHeight - 60, e.clientY - pointerOffsetY));
                    el.style.left = `${Math.round(leftVisual / zoomFactor)}px`;
                    el.style.top = `${Math.round(topVisual / zoomFactor)}px`;
                };
                const onUp = () => {
                    document.removeEventListener("mousemove", onMove);
                    document.removeEventListener("mouseup", onUp);
                    this.hudLayoutDirty = true;
                    this.captureHudPanelLayout(selector, key);
                    this.scheduleHudConfigSync();
                };
                document.addEventListener("mousemove", onMove);
                document.addEventListener("mouseup", onUp);
            };

            const onResizeMouseDown = (event) => {
                if (!this.hudCustomizeMode) return;
                event.preventDefault();
                event.stopPropagation();
                const startX = event.clientX;
                const startY = event.clientY;
                const rect = el.getBoundingClientRect();
                const zoomFactor = Math.max(0.01, Number(getComputedStyle(el).zoom) || 1);
                const startW = rect.width;
                const startH = rect.height;
                el.style.left = `${Math.round(rect.left / zoomFactor)}px`;
                el.style.top = `${Math.round(rect.top / zoomFactor)}px`;
                el.style.right = "auto";
                el.style.bottom = "auto";

                const onMove = (e) => {
                    const dw = (e.clientX - startX);
                    const dh = (e.clientY - startY);
                    const widthVisual = Math.max(180, Math.min(window.innerWidth - rect.left, startW + dw));
                    const heightVisual = Math.max(100, Math.min(window.innerHeight - rect.top, startH + dh));
                    const widthCss = Math.round(widthVisual / zoomFactor);
                    const heightCss = Math.round(heightVisual / zoomFactor);
                    el.style.width = `${widthCss}px`;
                    el.style.maxWidth = `${widthCss}px`;
                    el.style.height = `${heightCss}px`;
                    el.style.maxHeight = `${heightCss}px`;
                };
                const onUp = () => {
                    document.removeEventListener("mousemove", onMove);
                    document.removeEventListener("mouseup", onUp);
                    this.hudLayoutDirty = true;
                    this.captureHudPanelLayout(selector, key);
                    this.scheduleHudConfigSync();
                };
                document.addEventListener("mousemove", onMove);
                document.addEventListener("mouseup", onUp);
            };

            el.addEventListener("mousedown", onDragMouseDown);
            handle.addEventListener("mousedown", onResizeMouseDown);
            this.hudCustomizeBindings.push({ el, handle, onDragMouseDown, onResizeMouseDown });
        });
    }

    disableHudDragResize () {
        this.hudCustomizeBindings.forEach(({ el, handle, onDragMouseDown, onResizeMouseDown }) => {
            el?.classList?.remove("hud-customizable");
            if (el && onDragMouseDown) el.removeEventListener("mousedown", onDragMouseDown);
            if (handle && onResizeMouseDown) handle.removeEventListener("mousedown", onResizeMouseDown);
        });
        this.hudCustomizeBindings = [];
    }

    initializeCustomizationSettingsUI () {
        const settingsPanel = this.DOM?.settings?.panel;
        if (!settingsPanel || settingsPanel.querySelector("#hud-customization-panel")) return;

        const wrap = document.createElement("div");
        wrap.id = "hud-customization-panel";
        wrap.className = "hud-customization-panel";
        const t = (key) => this.t(key);
        wrap.innerHTML = `
            <section class="settings-section">
                <h4 class="settings-section-title">${t("settings.camera")}</h4>
                <div class="hud-camera-controls">
                    <label class="settings-slider">
                        <span class="settings-slider-head">${t("settings.cameraSpeed")} <output data-for="hud-camera-speed"></output></span>
                        <input id="hud-camera-speed" type="range" min="0.5" max="12" step="0.5" value="3">
                    </label>
                    <label class="settings-slider">
                        <span class="settings-slider-head">${t("settings.cameraZoom")} <output data-for="hud-camera-zoom"></output></span>
                        <input id="hud-camera-zoom" type="range" min="0.3" max="3" step="0.05" value="1.5">
                    </label>
                    <label class="settings-slider">
                        <span class="settings-slider-head">${t("settings.scrollSpeed")} <output data-for="hud-camera-scroll-speed"></output></span>
                        <input id="hud-camera-scroll-speed" type="range" min="0.1" max="5" step="0.1" value="1.5">
                    </label>
                </div>
            </section>
            <section class="settings-section">
                <h4 class="settings-section-title">${t("settings.units")}</h4>
                <div class="hud-unit-shape-controls">
                    <label>${t("settings.soldierShape")}
                        <select id="hud-shape-soldier">
                            <option value="triangle">${t("settings.shapeTriangle")}</option>
                            <option value="round">${t("settings.shapeRound")}</option>
                        </select>
                    </label>
                    <label>${t("settings.tankShape")}
                        <select id="hud-shape-tank">
                            <option value="triangle">${t("settings.shapeTriangle")}</option>
                            <option value="round">${t("settings.shapeRound")}</option>
                        </select>
                    </label>
                    <label>${t("settings.siegeShape")}
                        <select id="hud-shape-siege">
                            <option value="triangle">${t("settings.shapeTriangle")}</option>
                            <option value="round">${t("settings.shapeRound")}</option>
                        </select>
                    </label>
                    <button type="button" id="hud-open-model-screen" class="hud-open-model-btn">${t("settings.unitModels")}</button>
                </div>
            </section>
            <section class="settings-section">
                <h4 class="settings-section-title">${t("settings.hudAndKeys")}</h4>
                <div class="hud-customization-actions">
                    <button type="button" id="hud-open-keybind-screen" class="settings-btn-primary">${t("settings.keybindManager")}</button>
                    <button type="button" id="hud-customize-toggle">${t("settings.editHud")}</button>
                    <button type="button" id="hud-customize-save">${t("settings.saveLayout")}</button>
                    <button type="button" id="hud-customize-reset" class="settings-btn-danger">${t("settings.resetHud")}</button>
                </div>
                <p class="hud-customization-help">${t("settings.hudHelp")}</p>
            </section>
        `;
        settingsPanel.appendChild(wrap);

        // Group the static Theme + Grid blocks from index.html under one "Visual" heading
        const themeBlock = settingsPanel.querySelector(".theme-settings");
        const gridBlock = settingsPanel.querySelector(".misc-settings");
        if (themeBlock && !settingsPanel.querySelector(".settings-visual-section")) {
            const visual = document.createElement("section");
            visual.className = "settings-section settings-visual-section";
            const heading = document.createElement("h4");
            heading.className = "settings-section-title";
            heading.textContent = this.t("settings.visual");
            themeBlock.parentNode.insertBefore(visual, themeBlock);
            visual.append(heading, themeBlock);
            if (gridBlock) visual.appendChild(gridBlock);
        }

        const openKeyScreenBtn = wrap.querySelector("#hud-open-keybind-screen");
        const openModelScreenBtn = wrap.querySelector("#hud-open-model-screen");
        const toggleBtn = wrap.querySelector("#hud-customize-toggle");
        const saveBtn = wrap.querySelector("#hud-customize-save");
        const resetBtn = wrap.querySelector("#hud-customize-reset");
        const bindMouseHotkeyInput = (el) => {
            if (!el) return;
            el.addEventListener("contextmenu", (event) => {
                event.preventDefault();
            });
            el.addEventListener("mousedown", (event) => {
                if (!Number.isInteger(event.button) || event.button < 1) return;
                event.preventDefault();
                event.stopPropagation();
                const mouseKey = this.normalizeKeybindValue(`mouse${event.button + 1}`);
                if (!mouseKey) return;
                el.value = mouseKey;
                el.dispatchEvent(new Event("input"));
            });
        };
        const bindInput = (id, path, key) => {
            const el = wrap.querySelector(id);
            if (!el) return;
            el.addEventListener("input", () => {
                const value = this.normalizeKeybindValue(el.value);
                el.value = value;
                if (path === "keybinds") {
                    const result = this.setHudKeybindValue(key, value, { warnOnConflict: true });
                    if (!result?.ok) {
                        el.value = this.normalizeKeybindValue(this.hudConfig?.keybinds?.[key] || "");
                    }
                    return;
                }
                if (path === "unitShapes") this.hudConfig.unitShapes[key] = value || this.getDefaultHudConfig().unitShapes[key];
                this.scheduleHudConfigSync();
            });
            el.addEventListener("keydown", (e) => {
                if (e.key === "Tab") return;
                e.preventDefault();
                if (e.key === "Backspace" || e.key === "Delete") {
                    el.value = "";
                    el.dispatchEvent(new Event("input"));
                    return;
                }
                const pressed = this.normalizeKeybindValue(e.key);
                if (!pressed || pressed === "escape") return;
                el.value = pressed;
                el.dispatchEvent(new Event("input"));
            });
            bindMouseHotkeyInput(el);
        };
        const bindSelect = (id, key) => {
            const el = wrap.querySelector(id);
            if (!el) return;
            el.addEventListener("change", () => {
                this.hudConfig.unitShapes[key] = el.value;
                this.scheduleHudConfigSync();
            });
        };
        const bindCameraInput = (id, key) => {
            const el = wrap.querySelector(id);
            if (!el) return;
            const output = wrap.querySelector(`output[data-for="${el.id}"]`);
            const showValue = () => {
                if (output) output.textContent = `${Number(el.value).toFixed(key === "zoom" ? 2 : 1)}×`;
            };
            const applyFromField = () => {
                showValue();
                this.setCameraControlValue(key, el.value, { applyZoom: key === "zoom" });
            };
            // Sliders apply live so the effect is visible while dragging
            el.addEventListener("input", applyFromField);
            el.addEventListener("change", applyFromField);
            showValue();
            this._refreshCameraSliderLabels = () => wrap.querySelectorAll('input[type="range"]').forEach((input) => {
                input.dispatchEvent(new CustomEvent("warhex:label"));
            });
            el.addEventListener("warhex:label", showValue);
        };

        openKeyScreenBtn?.addEventListener("click", () => this.showKeybindEditor(true));
        openModelScreenBtn?.addEventListener("click", () => this.showUnitStyleEditor(true));
        toggleBtn?.addEventListener("click", () => this.setHudCustomizeMode(!this.hudCustomizeMode));
        saveBtn?.addEventListener("click", () => {
            this.saveHudLayoutFromPanels({ onlyIfDirty: true });
            this.setHudCustomizeMode(false);
        });
        resetBtn?.addEventListener("click", () => this.resetHudLayoutConfig());

        bindInput("#hud-key-select-army", "keybinds", "selectArmy");
        bindInput("#hud-key-select-commander", "keybinds", "selectCommander");
        bindInput("#hud-key-select-all", "keybinds", "selectAllUnits");
        bindInput("#hud-key-toggle-map", "keybinds", "toggleMap");
        bindInput("#hud-key-group-troops", "keybinds", "toggleGroupTroops");
        bindInput("#hud-key-select-soldiers-only", "keybinds", "selectSoldiersOnly");
        bindInput("#hud-key-select-tanks-only", "keybinds", "selectTanksOnly");
        bindInput("#hud-key-select-siege-only", "keybinds", "selectSiegeOnly");
        bindInput("#hud-key-upgrade-1", "keybinds", "upgrade1");
        bindInput("#hud-key-upgrade-2", "keybinds", "upgrade2");
        bindInput("#hud-key-upgrade-3", "keybinds", "upgrade3");
        bindInput("#hud-key-upgrade-destroy", "keybinds", "upgradeDestroy");
        bindInput("#hud-key-upgrade-barracks", "keybinds", "upgradeBarracksToggle");
        bindInput("#hud-key-upgrade-all-mode", "keybinds", "upgradeAllMode");
        bindInput("#hud-key-upgrade-destroy-all", "keybinds", "upgradeDestroyAll");
        bindCameraInput("#hud-camera-speed", "speed");
        bindCameraInput("#hud-camera-zoom", "zoom");
        bindCameraInput("#hud-camera-scroll-speed", "scrollSpeed");
        bindSelect("#hud-shape-soldier", "soldier");
        bindSelect("#hud-shape-tank", "tank");
        bindSelect("#hud-shape-siege", "siege");

        this.refreshCustomizationSettingsUI();
    }

    refreshCustomizationSettingsUI () {
        const wrap = document.getElementById("hud-customization-panel");
        if (!wrap) return;
        const setVal = (sel, value) => {
            const el = wrap.querySelector(sel);
            if (el && value != null) el.value = value;
        };
        setVal("#hud-key-select-army", this.hudConfig?.keybinds?.selectArmy ?? "q");
        setVal("#hud-key-select-commander", this.hudConfig?.keybinds?.selectCommander ?? "c");
        setVal("#hud-key-select-all", this.hudConfig?.keybinds?.selectAllUnits ?? "e");
        setVal("#hud-key-toggle-map", this.hudConfig?.keybinds?.toggleMap ?? "m");
        setVal("#hud-key-group-troops", this.hudConfig?.keybinds?.toggleGroupTroops ?? "z");
        setVal("#hud-key-select-soldiers-only", this.hudConfig?.keybinds?.selectSoldiersOnly ?? "x");
        setVal("#hud-key-select-tanks-only", this.hudConfig?.keybinds?.selectTanksOnly ?? "v");
        setVal("#hud-key-select-siege-only", this.hudConfig?.keybinds?.selectSiegeOnly ?? "b");
        setVal("#hud-key-upgrade-1", this.hudConfig?.keybinds?.upgrade1 ?? "q");
        setVal("#hud-key-upgrade-2", this.hudConfig?.keybinds?.upgrade2 ?? "e");
        setVal("#hud-key-upgrade-3", this.hudConfig?.keybinds?.upgrade3 ?? "t");
        setVal("#hud-key-upgrade-destroy", this.hudConfig?.keybinds?.upgradeDestroy ?? "r");
        setVal("#hud-key-upgrade-barracks", this.hudConfig?.keybinds?.upgradeBarracksToggle ?? "f");
        setVal("#hud-key-upgrade-all-mode", this.hudConfig?.keybinds?.upgradeAllMode ?? "y");
        setVal("#hud-key-upgrade-destroy-all", this.hudConfig?.keybinds?.upgradeDestroyAll ?? "u");
        setVal("#hud-camera-speed", String(this.getCameraControlValue("speed", 3)));
        setVal("#hud-camera-zoom", String(this.getCameraControlValue("zoom", 1.5)));
        setVal("#hud-camera-scroll-speed", String(this.getCameraControlValue("scrollSpeed", 1.5)));
        this._refreshCameraSliderLabels?.();
        setVal("#hud-shape-soldier", this.hudConfig?.unitShapes?.soldier || "triangle");
        setVal("#hud-shape-tank", this.hudConfig?.unitShapes?.tank || "triangle");
        setVal("#hud-shape-siege", this.hudConfig?.unitShapes?.siege || "triangle");
        this.renderUpgradeHotkeySettingsUI(wrap);
        const keyScreenBtn = wrap.querySelector("#hud-open-keybind-screen");
        if (keyScreenBtn) keyScreenBtn.textContent = this.t("ui.keybindManager");
        const toggleBtn = wrap.querySelector("#hud-customize-toggle");
        if (toggleBtn) toggleBtn.textContent = this.hudCustomizeMode ? this.t("settings.stopEditHud") : this.t("settings.editHud");
    }

    renderUpgradeHotkeySettingsUI (wrap = null) {
        const panel = wrap || document.getElementById("hud-customization-panel");
        if (!panel) return;
        const list = panel.querySelector("#hud-upgrade-hotkey-list");
        if (!list) return;

        this.stopPreviewAnimationsIn(list);
        list.innerHTML = "";
        const defs = this.getUpgradeHotkeyDefinitions();
        const validIds = new Set(defs.map((def) => def.id));
        if (this.hudConfig?.upgradeHotkeys && typeof this.hudConfig.upgradeHotkeys === "object") {
            let removedAny = false;
            Object.keys(this.hudConfig.upgradeHotkeys).forEach((id) => {
                if (!validIds.has(id)) {
                    delete this.hudConfig.upgradeHotkeys[id];
                    removedAny = true;
                }
            });
            if (removedAny) {
                this.scheduleHudConfigSync();
            }
        }
        let renderedSection = "";
        defs.forEach((def) => {
            const currentSection = String(def.section || "Other");
            if (renderedSection !== currentSection) {
                renderedSection = currentSection;
                const sectionTitle = document.createElement("div");
                sectionTitle.className = "hud-upgrade-hotkey-group";
                sectionTitle.dataset.hotkeySection = currentSection;
                sectionTitle.textContent = currentSection;
                list.appendChild(sectionTitle);
            }

            const row = document.createElement("label");
            row.className = "hud-upgrade-hotkey-row";

            this.appendUpgradeHotkeyPreview(row, def, { size: 30 });

            const title = document.createElement("span");
            title.className = "hud-upgrade-hotkey-label";
            title.textContent = def.label;

            const input = document.createElement("input");
            input.type = "text";
            input.maxLength = 24;
            input.value = this.getUpgradeHotkeyValue(def.id);
            input.placeholder = this.t("ui.setKey");
            input.dataset.upgradeHotkeyId = def.id;

            input.addEventListener("input", () => {
                const normalized = this.normalizeKeybindValue(input.value);
                input.value = normalized;
                const result = this.setUpgradeHotkeyValue(def.id, normalized, { warnOnConflict: true });
                if (!result?.ok) {
                    input.value = this.getUpgradeHotkeyValue(def.id);
                }
            });

            input.addEventListener("keydown", (event) => {
                if (event.key === "Tab") return;
                event.preventDefault();
                if (event.key === "Backspace" || event.key === "Delete") {
                    input.value = "";
                    input.dispatchEvent(new Event("input"));
                    return;
                }
                const pressed = this.normalizeKeybindValue(event.key);
                if (!pressed || pressed === "escape") return;
                input.value = pressed;
                input.dispatchEvent(new Event("input"));
            });
            input.addEventListener("contextmenu", (event) => {
                event.preventDefault();
            });
            input.addEventListener("mousedown", (event) => {
                if (!Number.isInteger(event.button) || event.button < 1) return;
                event.preventDefault();
                event.stopPropagation();
                const mouseKey = this.normalizeKeybindValue(`mouse${event.button + 1}`);
                if (!mouseKey) return;
                input.value = mouseKey;
                input.dispatchEvent(new Event("input"));
            });

            row.appendChild(title);
            row.appendChild(input);
            list.appendChild(row);
        });
    }

    openCustomizationCenter (options = {}) {
        const { enableHudEdit = false } = options;
        this.showGameSettingsButton(false);
        this.showGameSettingsPanel(true);
        this.initializeCustomizationSettingsUI();
        this.refreshCustomizationSettingsUI();
        if (enableHudEdit) {
            this.setHudCustomizeMode(true);
        }
        const panel = document.getElementById("hud-customization-panel");
        if (panel && typeof panel.scrollIntoView === "function") {
            panel.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }

    showKeybindEditor (show = true) {
        if (!show) {
            if (typeof this.keybindCaptureCleanup === "function") {
                this.keybindCaptureCleanup();
            }
            this.keybindCaptureCleanup = null;
            this.stopPreviewAnimationsIn(this.keybindEditorOverlay);
            if (this.keybindEditorOverlay?.parentNode) {
                this.keybindEditorOverlay.parentNode.removeChild(this.keybindEditorOverlay);
            }
            this.keybindEditorOverlay = null;
            return;
        }

        this.showKeybindEditor(false);

        const overlay = document.createElement("div");
        overlay.className = "keybind-editor-overlay";
        overlay.innerHTML = `
            <div class="keybind-editor-card">
                <div class="keybind-editor-header">
                    <h3>${this.t("kb.title")}</h3>
                    <button type="button" class="keybind-editor-close" aria-label="${this.t("hud.close")}">&times;</button>
                </div>
                <p class="keybind-editor-help">${this.t("kb.help")}</p>
                <div class="keybind-editor-toolbar">
                    <input type="search" id="keybind-editor-filter" placeholder="${this.t("kb.search")}" aria-label="${this.t("kb.search")}" />
                </div>
                <div class="keybind-editor-list"></div>
                <div class="keybind-editor-footer">
                    <button type="button" class="keybind-editor-reset">${this.t("hud.resetKeybinds")}</button>
                    <button type="button" class="keybind-editor-done">${this.t("hud.close")}</button>
                </div>
            </div>
        `;
        overlay.addEventListener("click", (e) => {
            if (e.target === overlay) this.showKeybindEditor(false);
        });
        overlay.querySelector("#keybind-editor-filter")?.addEventListener("input", () => this.refreshKeybindEditorUI());
        overlay.querySelector(".keybind-editor-close")?.addEventListener("click", () => this.showKeybindEditor(false));
        overlay.querySelector(".keybind-editor-done")?.addEventListener("click", () => this.showKeybindEditor(false));
        overlay.querySelector(".keybind-editor-reset")?.addEventListener("click", () => {
            const defaults = this.getDefaultHudConfig();
            this.hudConfig.keybinds = { ...defaults.keybinds };
            this.hudConfig.upgradeHotkeys = {};
            this.hudConfig.defenseRemount = this.normalizeDefenseRemountConfig(defaults.defenseRemount);
            this.scheduleHudConfigSync();
            this.refreshCustomizationSettingsUI();
            this.refreshKeybindEditorUI();
        });

        document.body.appendChild(overlay);
        this.keybindEditorOverlay = overlay;
        this.refreshKeybindEditorUI();
    }

    refreshKeybindEditorUI () {
        const overlay = this.keybindEditorOverlay;
        if (!overlay) return;
        const list = overlay.querySelector(".keybind-editor-list");
        if (!list) return;
        this.stopPreviewAnimationsIn(list);
        list.innerHTML = "";
        const filterInput = overlay.querySelector("#keybind-editor-filter");
        const filter = String(filterInput?.value || "").trim().toLowerCase();

        const sectionsWrap = document.createElement("div");
        sectionsWrap.className = "keybind-editor-sections";
        list.appendChild(sectionsWrap);

        const createSection = (title, subtitle = "") => {
            const section = document.createElement("section");
            section.className = "keybind-editor-section";
            const header = document.createElement("div");
            header.className = "keybind-editor-group";
            header.textContent = title;
            section.appendChild(header);
            if (subtitle) {
                const note = document.createElement("p");
                note.className = "keybind-editor-section-note";
                note.textContent = subtitle;
                section.appendChild(note);
            }
            const body = document.createElement("div");
            body.className = "keybind-editor-section-body";
            section.appendChild(body);
            sectionsWrap.appendChild(section);
            return body;
        };

        const startCapture = (valueElement, onSetValue, onClearValue) => {
            valueElement.textContent = this.t("hud.pressKey");
            const cleanup = () => {
                document.removeEventListener("keydown", onKey, true);
                document.removeEventListener("mousedown", onMouse, true);
                if (this.keybindCaptureCleanup === cleanup) {
                    this.keybindCaptureCleanup = null;
                }
            };
            if (typeof this.keybindCaptureCleanup === "function") {
                this.keybindCaptureCleanup();
            }
            this.keybindCaptureCleanup = cleanup;
            const onKey = (event) => {
                if (event.key === "Tab") return;
                event.preventDefault();
                event.stopPropagation();
                const key = this.normalizeKeybindValue(event.key);
                if (key === "escape") {
                    cleanup();
                    this.refreshKeybindEditorUI();
                    return;
                }
                if (key === "backspace" || key === "delete") {
                    cleanup();
                    onClearValue?.();
                    return;
                }
                if (!key) return;
                cleanup();
                onSetValue?.(key);
            };
            const onMouse = (event) => {
                if (!Number.isInteger(event.button) || event.button < 1) return;
                event.preventDefault();
                event.stopPropagation();
                const key = this.normalizeKeybindValue(`mouse${event.button + 1}`);
                if (!key) return;
                cleanup();
                onSetValue?.(key);
            };
            document.addEventListener("keydown", onKey, true);
            document.addEventListener("mousedown", onMouse, true);
        };

        const createRow = (labelText, valueText, options) => {
            const row = document.createElement("div");
            row.className = "keybind-editor-row";

            if (options?.previewDef) {
                row.classList.add("has-preview");
                this.appendUpgradeHotkeyPreview(row, options.previewDef, { size: 24 });
            }

            const label = document.createElement("div");
            label.className = "keybind-editor-label";
            label.textContent = labelText;

            // The key cap is the control: click it, press a key. No separate Set button.
            const value = document.createElement("button");
            value.type = "button";
            value.className = "keybind-editor-value";
            value.textContent = valueText;
            value.title = this.t("kb.clickToChange");
            const isUnset = valueText === this.t("hud.none");
            if (isUnset) value.classList.add("is-unset");
            value.addEventListener("click", () => {
                value.classList.add("is-capturing");
                startCapture(
                    value,
                    (nextValue) => options?.onSet?.(nextValue),
                    () => options?.onClear?.()
                );
            });

            const clearBtn = document.createElement("button");
            clearBtn.type = "button";
            clearBtn.className = "keybind-editor-clear";
            clearBtn.textContent = "\u00D7";
            clearBtn.title = this.t("hud.clear");
            clearBtn.setAttribute("aria-label", `${this.t("hud.clear")}: ${labelText}`);
            clearBtn.hidden = isUnset;
            clearBtn.addEventListener("click", () => options?.onClear?.());

            row.appendChild(label);
            row.appendChild(value);
            row.appendChild(clearBtn);
            return row;
        };

        const remountTypeOrder = [
            BuildingTypes.WALL,
            BuildingTypes.SIMPLE_TURRET,
            BuildingTypes.SNIPER_TURRET,
            BuildingTypes.ARMORY,
            BuildingTypes.GENERATOR,
            BuildingTypes.HOUSE
        ];
        const defenseSearchPool = [
            "defense remount rebuild remontar defend wall cleanup conflict upgrade",
            ...remountTypeOrder.map((buildingType) => `${this.getBuildingTypeLabel(buildingType)} upgrade`)
        ].map((entry) => String(entry || "").toLowerCase());
        const matchesDefenseSettingsFilter = !filter || defenseSearchPool.some((entry) => entry.includes(filter));
        const appendDefenseRemountSettings = (targetBody) => {
            if (!targetBody || !matchesDefenseSettingsFilter) return;
            const config = this.getDefenseRemountConfig();
            const createSettingRow = (labelText, controlElement) => {
                const row = document.createElement("div");
                row.className = "keybind-editor-setting-row";
                const label = document.createElement("div");
                label.className = "keybind-editor-setting-label";
                label.textContent = labelText;
                row.appendChild(label);
                row.appendChild(controlElement);
                return row;
            };

            const wallToggle = document.createElement("label");
            wallToggle.className = "keybind-editor-setting-toggle";
            const wallToggleInput = document.createElement("input");
            wallToggleInput.type = "checkbox";
            wallToggleInput.checked = Boolean(config.sellWallsInSlots);
            wallToggleInput.addEventListener("change", () => {
                this.setDefenseRemountFlag("sellWallsInSlots", wallToggleInput.checked);
            });
            const wallToggleText = document.createElement("span");
            wallToggleText.textContent = this.t("ui.sellWallsRebuild");
            wallToggle.appendChild(wallToggleInput);
            wallToggle.appendChild(wallToggleText);
            targetBody.appendChild(createSettingRow("Wall Cleanup", wallToggle));

            const conflictToggle = document.createElement("label");
            conflictToggle.className = "keybind-editor-setting-toggle";
            const conflictToggleInput = document.createElement("input");
            conflictToggleInput.type = "checkbox";
            conflictToggleInput.checked = Boolean(config.sellConflictingInSlots);
            conflictToggleInput.addEventListener("change", () => {
                this.setDefenseRemountFlag("sellConflictingInSlots", conflictToggleInput.checked);
            });
            const conflictToggleText = document.createElement("span");
            conflictToggleText.textContent = this.t("ui.sellConflicts");
            conflictToggle.appendChild(conflictToggleInput);
            conflictToggle.appendChild(conflictToggleText);
            targetBody.appendChild(createSettingRow("Conflict Handling", conflictToggle));

            remountTypeOrder.forEach((buildingType) => {
                if (!Number.isFinite(Number(buildingType))) return;
                const typeLabel = this.getBuildingTypeLabel(buildingType);
                const select = document.createElement("select");
                select.className = "keybind-editor-setting-select";

                const currentTarget = this.getDefenseRemountUpgradeTarget(buildingType);
                const addOption = (value, labelText) => {
                    const option = document.createElement("option");
                    option.value = value;
                    option.textContent = labelText;
                    select.appendChild(option);
                };
                addOption("saved", "Follow saved layout");
                addOption("none", "No auto-upgrade");

                const variants = this.getReachableBuildingUpgradeVariants(buildingType)
                    .filter((variant) => Number.isFinite(Number(variant)) && Number(variant) > 0);
                variants.forEach((variant) => {
                    const details = getBuildingDetails(buildingType, variant);
                    const variantName = String(details?.name || `Variant ${variant}`);
                    addOption(`variant:${variant}`, variantName);
                });
                if (![...select.options].some((option) => option.value === currentTarget)) {
                    addOption(currentTarget, `Custom ${currentTarget}`);
                }
                select.value = currentTarget;
                select.addEventListener("change", () => {
                    this.setDefenseRemountUpgradeTarget(buildingType, select.value);
                });

                const searchLine = `${typeLabel} ${select.value} defense remount wall conflict upgrade`.toLowerCase();
                if (filter && !searchLine.includes(filter)) {
                    return;
                }
                targetBody.appendChild(createSettingRow(`${typeLabel} Upgrade`, select));
            });
        };

        const defs = this.getKeybindActionDefinitions();
        const groupedActions = new Map();
        defs.forEach((def) => {
            const groupName = String(def.group || "Other");
            if (!groupedActions.has(groupName)) groupedActions.set(groupName, []);
            groupedActions.get(groupName).push(def);
        });

        groupedActions.forEach((entries, groupName) => {
            const isDefenseGroup = entries.some((entry) => entry.key === "defensePlacement" || entry.key === "defenseRemount");
            const visibleEntries = entries.filter((entry) => {
                if (!filter) return true;
                const haystack = `${entry.label} ${groupName}`.toLowerCase();
                return haystack.includes(filter);
            });
            if (visibleEntries.length === 0 && !(isDefenseGroup && matchesDefenseSettingsFilter)) return;
            const body = createSection(groupName);
            visibleEntries.forEach((entry) => {
                body.appendChild(createRow(
                    entry.label,
                    this.formatKeybindLabel(this.hudConfig?.keybinds?.[entry.key] || ""),
                    {
                        onSet: (nextValue) => this.setHudKeybindValue(entry.key, nextValue, { warnOnConflict: true }),
                        onClear: () => this.setHudKeybindValue(entry.key, "")
                    }
                ));
            });
            if (isDefenseGroup) {
                appendDefenseRemountSettings(body);
            }
        });

        const upgradeDefs = this.getUpgradeHotkeyDefinitions();
        const groupedUpgrades = new Map();
        upgradeDefs.forEach((def) => {
            const groupName = String(def.section || "Other");
            if (!groupedUpgrades.has(groupName)) groupedUpgrades.set(groupName, []);
            groupedUpgrades.get(groupName).push(def);
        });

        groupedUpgrades.forEach((entries, groupName) => {
            const visibleEntries = entries.filter((entry) => {
                if (!filter) return true;
                const haystack = `${entry.label} ${groupName}`.toLowerCase();
                return haystack.includes(filter);
            });
            if (visibleEntries.length === 0) return;
            const body = createSection(groupName, this.t("kb.upgradeSection"));
            visibleEntries.forEach((entry) => {
                body.appendChild(createRow(
                    entry.label,
                    this.formatKeybindLabel(this.getUpgradeHotkeyValue(entry.id)),
                    {
                        previewDef: entry,
                        onSet: (nextValue) => this.setUpgradeHotkeyValue(entry.id, nextValue, { warnOnConflict: true }),
                        onClear: () => this.setUpgradeHotkeyValue(entry.id, "")
                    }
                ));
            });
        });

        if (!sectionsWrap.children.length) {
            const empty = document.createElement("div");
            empty.className = "keybind-editor-empty";
            empty.textContent = this.t("ui.noKeybinds");
            list.appendChild(empty);
        }
    }

    startHudEditSession () {
        if (this.hudEditSessionOverlay) return;

        this.hudEditSessionState = {
            menuWasOpen: Boolean(this.menuOpen)
        };
        if (this.menuOpen) {
            this.showMenuUIElements(false);
            this.showGameUIElements(true);
        }

        this.setHudEditPreviewPanels(true);
        this.setHudCustomizeMode(true);
        this.createHudEditSessionOverlay();
    }

    finishHudEditSession ({ save = true, restoreFactory = false } = {}) {
        if (restoreFactory) {
            this.resetHudLayoutConfig();
        } else if (save) {
            this.saveHudLayoutFromPanels({ onlyIfDirty: true });
        } else {
            // Restore the last saved layout if the user exits without saving.
            this.applyHudConfig();
        }

        this.setHudCustomizeMode(false);
        this.setHudEditPreviewPanels(false);
        this.showUnitStyleEditor(false);
        this.showKeybindEditor(false);

        if (this.hudEditSessionOverlay?.parentNode) {
            this.hudEditSessionOverlay.parentNode.removeChild(this.hudEditSessionOverlay);
        }
        this.hudEditSessionOverlay = null;

        if (this.hudEditSessionState?.menuWasOpen) {
            this.showGameUIElements(false);
            this.showMenuUIElements(true);
        }
        this.hudEditSessionState = null;
    }

    setHudEditPreviewPanels (show) {
        const upgrades = this.DOM?.game?.upgrades;
        if (!upgrades?.container || !upgrades?.list) return;

        if (show) {
            if (this.hudEditPreviewState) return;
            const titleEl = document.querySelector("#upgrade-container h1");
            this.hudEditPreviewState = {
                containerDisplay: upgrades.container.style.display,
                title: titleEl?.textContent || "",
                listHTML: upgrades.list.innerHTML,
                destroyHTML: upgrades.destroyButton?.innerHTML || "",
                destroyDisplay: upgrades.destroyButton?.style.display || ""
            };

            if (titleEl) titleEl.textContent = this.t("hud.previewUpgrades");
            upgrades.list.innerHTML = `
                <div class="upgrade-item"><div class="upgrade-description"><p class="title">Upgrade 1</p><p>Move this panel in HUD Edit.</p></div><p class="upgrade-cost">500 Power</p></div>
                <div class="upgrade-item"><div class="upgrade-description"><p class="title">Upgrade 2</p><p>Resize to your taste.</p></div><p class="upgrade-cost">800 Power</p></div>
                <div class="upgrade-item"><div class="upgrade-description"><p class="title">Upgrade 3</p><p>Preview slot for positioning.</p></div><p class="upgrade-cost">1200 Power</p></div>
            `;
            if (upgrades.destroyButton) {
                upgrades.destroyButton.style.display = "flex";
                upgrades.destroyButton.innerHTML = `<p>${this.t("game.destroySell")}</p><p class="refund-amount">+500 Aura</p>`;
            }
            upgrades.container.style.display = "flex";
        } else if (this.hudEditPreviewState) {
            const prev = this.hudEditPreviewState;
            const titleEl = document.querySelector("#upgrade-container h1");
            if (titleEl) titleEl.textContent = prev.title;
            upgrades.list.innerHTML = prev.listHTML;
            if (upgrades.destroyButton) {
                upgrades.destroyButton.innerHTML = prev.destroyHTML;
                upgrades.destroyButton.style.display = prev.destroyDisplay;
            }
            upgrades.container.style.display = prev.containerDisplay;
            this.hudEditPreviewState = null;
        }
    }

    createHudEditSessionOverlay () {
        const overlay = document.createElement("div");
        overlay.id = "hud-edit-session-overlay";
        overlay.className = "hud-edit-session-overlay";
        overlay.innerHTML = `
            <div class="hud-edit-session-card">
                <div class="hud-edit-session-title">HUD Edit Mode</div>
                <div class="hud-edit-session-help">${this.t("hud.editHelp")}</div>
                <div class="hud-edit-session-actions">
                    <button type="button" class="hud-edit-btn models">${this.t("hud.models")}</button>
                    <button type="button" class="hud-edit-btn keys">${this.t("hud.keybinds")}</button>
                    <button type="button" class="hud-edit-btn save">${this.t("hud.save")}</button>
                    <button type="button" class="hud-edit-btn reset">${this.t("hud.factoryDefaults")}</button>
                    <button type="button" class="hud-edit-btn close">${this.t("hud.exit")}</button>
                </div>
            </div>
        `;

        overlay.querySelector(".hud-edit-btn.models")?.addEventListener("click", () => {
            this.showUnitStyleEditor(true);
        });
        overlay.querySelector(".hud-edit-btn.keys")?.addEventListener("click", () => {
            this.showKeybindEditor(true);
        });
        overlay.querySelector(".hud-edit-btn.save")?.addEventListener("click", () => {
            this.finishHudEditSession({ save: true });
        });
        overlay.querySelector(".hud-edit-btn.reset")?.addEventListener("click", () => {
            this.finishHudEditSession({ save: false, restoreFactory: true });
        });
        overlay.querySelector(".hud-edit-btn.close")?.addEventListener("click", () => {
            this.finishHudEditSession({ save: false });
        });

        document.body.appendChild(overlay);
        this.hudEditSessionOverlay = overlay;
    }

    placeGroupTroopsBesidePower () {
        // Group Troops is an army command, so it sits at the start of the build bar
        const toolbarContainer = document.getElementById("toolbar-container");
        const unitControls = this.DOM?.game?.unitControls?.container;
        if (!toolbarContainer || !unitControls) return;

        if (unitControls.parentElement !== toolbarContainer) {
            toolbarContainer.insertBefore(unitControls, toolbarContainer.firstChild);
        }
    }

    // Initialize skins from localStorage cache immediately (no async wait)
    initializeSkinsFromCache() {
        try {
            // Try to load cached skins from localStorage
            const cachedSkins = localStorage.getItem('supabaseSkins');
            const cachedName = localStorage.getItem('equippedSkinName') || null;
            if (cachedSkins) {
                const parsedSkins = JSON.parse(cachedSkins);
                const skins = this.sanitizeSupabaseSkins(parsedSkins);
                if (Array.isArray(skins) && skins.length > 0) {
                    SkinCache.supabaseSkins = skins;
                    // rebuild maps when loading from cache
                    SkinCache.supabaseIdMap = new Map();
                    SkinCache.supabaseNameToId = new Map();
                    skins.forEach(s => {
                        SkinCache.supabaseIdMap.set(s.numericId, s);
                        SkinCache.supabaseNameToId.set(s.name, s.numericId);
                    });

                    this.availableSkins = this.buildAvailableSkins(skins);
                    this.preloadSkinImages();
                    console.log('Skins loaded from localStorage cache:', skins.length);
                    
                    // Restore selected skin index by name
                    if (cachedName && cachedName !== 'null') {
                        const skinIndex = this.availableSkins.findIndex(s => s.name === cachedName);
                        if (skinIndex !== -1) {
                            this.currentSkinIndex = skinIndex;
                        }
                    }
                    
                    // Update UI immediately
                    this.updateSkinCircle();
                    this.updateUseButton();
                    this.applyStartupRandomSkin();
                    return;
                }

                // Cache exists but has no valid Supabase entries; clear it to avoid stale skins in UI.
                if (Array.isArray(parsedSkins) && parsedSkins.length > 0) {
                    console.warn('Ignoring stale non-Supabase skin cache entries.');
                    localStorage.removeItem('supabaseSkins');
                }
            }
        } catch (error) {
            console.warn('Could not load skins from cache:', error);
        }

        // Strict mode: only Default while waiting for Supabase fetch.
        this.availableSkins = this.buildAvailableSkins([]);
        this.currentSkinIndex = 0;
        this.updateSkinCircle();
        this.updateUseButton();
        this.applyStartupRandomSkin();
    }

    isSupabaseSkinUrl(url) {
        if (typeof url !== 'string') return false;
        const trimmed = url.trim();
        if (!trimmed) return false;
        if (!/^https?:\/\//i.test(trimmed)) return false;
        try {
            const parsed = new URL(trimmed);
            const host = String(parsed.hostname || '').toLowerCase();
            const path = String(parsed.pathname || '').toLowerCase();
            // Never allow local bundled assets in this list.
            if (path.includes('/assets/skins/') || path.startsWith('assets/skins/')) return false;
            if (path.includes('/storage/v1/object/public/skins/')) return true;
            if (host.includes('supabase') && path.includes('/skins/')) return true;
            return host.endsWith('.supabase.co');
        } catch {
            return false;
        }
    }

    sanitizeSupabaseSkins(rawSkins) {
        if (!Array.isArray(rawSkins) || rawSkins.length === 0) return [];
        return rawSkins.filter((skin) => {
            if (!skin || typeof skin !== 'object') return false;
            const name = typeof skin.name === 'string' ? skin.name.trim() : '';
            const url = typeof skin.url === 'string' ? skin.url.trim() : '';
            if (!name || name.toLowerCase() === 'default') return false;
            if (REMOVED_SKINS.has(name.toLowerCase())) return false; // taken out of the game on purpose
            const source = typeof skin.source === 'string' ? skin.source.trim().toLowerCase() : '';
            const bucket = typeof skin.bucket === 'string' ? skin.bucket.trim().toLowerCase() : '';
            if ((source === 'supabase-storage' || source === 'supabase-catalog') && bucket === 'skins' && /^https?:\/\//i.test(url)) {
                return true;
            }
            return this.isSupabaseSkinUrl(url);
        });
    }

    buildAvailableSkins(rawSkins) {
        const defaultSkin = { name: 'Default', id: 0, numericId: 0, url: null };
        const sourceSkins = SkinCache.applyLocalSkinArt(this.sanitizeSupabaseSkins(rawSkins));
        if (sourceSkins.length === 0) {
            return [defaultSkin];
        }

        const cleaned = [];
        const seenNames = new Set();
        const seenUrls = new Set();
        let nextNumericId = 200;

        for (const skin of sourceSkins) {
            if (!skin) continue;

            const name = typeof skin.name === 'string' ? skin.name.trim() : '';
            const url = typeof skin.url === 'string' && skin.url.trim() ? skin.url.trim() : null;

            // Ignore broken entries from stale cache.
            if (!name || name.toLowerCase() === 'default') continue;

            const keyName = name.toLowerCase();
            const keyUrl = url || '';
            if (seenNames.has(keyName) || (keyUrl && seenUrls.has(keyUrl))) continue;

            const numericId = Number.isInteger(skin.numericId)
                ? skin.numericId
                : (Number.isInteger(skin.id) ? skin.id : nextNumericId++);

            cleaned.push({
                ...skin,
                id: skin.id ?? name,
                name,
                url,
                numericId
            });

            seenNames.add(keyName);
            if (keyUrl) seenUrls.add(keyUrl);
        }

        return [defaultSkin, ...cleaned];
    }

    async loadSupabaseSkins() {
        try {
            const fetchedSkins = await fetchSkins();
            const skins = this.sanitizeSupabaseSkins(fetchedSkins);
            if (skins.length > 0) {
                // Save to cache
                SkinCache.setSupabaseSkins(skins);
                console.log('Supabase skins fetched and cached:', skins.length);
                
                // Build available skins array (default + supabase skins)
                this.availableSkins = this.buildAvailableSkins(skins);
                this.preloadSkinImages();
                
                // Get currently equipped skin
                const equippedSkinName = localStorage.getItem('equippedSkinName') || null;
                
                // Find index of equipped skin
                if (equippedSkinName && equippedSkinName !== '' && equippedSkinName !== 'null') {
                    const skinIndex = this.availableSkins.findIndex(s => s.name === equippedSkinName);
                    if (skinIndex !== -1) {
                        this.currentSkinIndex = skinIndex;
                    }
                }
                
                // Update circle display
                this.updateSkinCircle();
                this.updateUseButton();
                this.populateSkinLibrary();
                this.applyStartupRandomSkin();
            } else {
                console.warn('No valid Supabase skins found - using default skin only');
                this.availableSkins = this.buildAvailableSkins([]);
                this.currentSkinIndex = 0;
                this.updateSkinCircle();
                this.updateUseButton();
                this.populateSkinLibrary();
                this.applyStartupRandomSkin();
            }
        } catch (error) {
            console.error('Error loading Supabase skins:', error);
            if (!Array.isArray(this.availableSkins) || this.availableSkins.length === 0) {
                this.availableSkins = this.buildAvailableSkins([]);
                this.currentSkinIndex = 0;
                this.updateSkinCircle();
                this.updateUseButton();
                this.populateSkinLibrary();
                this.applyStartupRandomSkin();
            }
        }
    }

    // Skin images are served with "Cache-Control: no-cache", so every picker open
    // re-downloaded them. Keeping decoded Image objects alive lets the browser reuse
    // them from memory for the rest of the session.
    preloadSkinImages() {
        if (!this._skinImagePreloads) this._skinImagePreloads = new Map();
        const urls = (this.availableSkins || [])
            .map((skin) => skin?.url)
            .filter((url) => url && !this._skinImagePreloads.has(url));
        if (urls.length === 0) return;

        const run = () => {
            urls.forEach((url) => {
                const img = new Image();
                img.decoding = "async";
                img.src = url;
                this._skinImagePreloads.set(url, img);
            });
        };
        if (typeof window.requestIdleCallback === "function") {
            window.requestIdleCallback(run, { timeout: 2000 });
        } else {
            setTimeout(run, 300);
        }
    }

    applyStartupRandomSkin() {
        if (this._startupRandomSkinApplied) return;
        if (!Array.isArray(this.availableSkins) || this.availableSkins.length === 0) return;

        this._startupRandomSkinApplied = true;

        // Respect a skin the player already picked; only randomize on a first visit
        const savedName = localStorage.getItem('equippedSkinName');
        if (savedName !== null) {
            const savedIndex = savedName === ''
                ? 0
                : this.availableSkins.findIndex((skin) => skin.name === savedName);
            if (savedIndex !== -1) {
                this.currentSkinIndex = savedIndex;
                this.updateSkinCircle();
                return;
            }
        }

        const minIndex = this.availableSkins.length > 1 ? 1 : 0; // Prefer non-default skin when available
        const maxIndex = this.availableSkins.length - 1;
        this.currentSkinIndex = Math.floor(Math.random() * (maxIndex - minIndex + 1)) + minIndex;

        // Auto-equip the random skin so player doesn't need to press "Equipped".
        this.selectCurrentSkin({ persistRemote: true, refreshLibrary: false });
    }

    initializeUIElements () {
        const elementSelectors = {
            // Menu-related elements
            menu: {
                screen: "menu-container",
                playButton: "play-button",
                tutorialButton: "tutorial-button",
                menuButton: "menu-button",
                menuSettingsButton: "menu-settings-button",
                playerNameInput: "player-name",
                loggedInNickname: "logged-in-nickname",
            },

            // Game UI elements
            game: {
                container: "game-container",
                over: {
                    container: "game-over-container",
                    content: "game-over-content", // ! Look this up
                    killedBy: "killed-by-container", // ! Look this up
                    continueButton: "continue-button",
                },
                toolbar: "toolbar-container",
                unitControls: {
                    container: "unit-controls-container",
                    groupUnitsButton: "group-units-button",
                },
                upgrades: {
                    container: "upgrade-container",
                    list: "upgrade-list",
                    destroyButton: "destroy-button",
                    exitButton: "upgrade-container-exit",
                    tabs: "upgrade-tabs",
                },
                resources: {
                    container: "resource-container",
                    power: "power",
                    shield: "shield",
                },
                miniMap: "minimap-container",
                leaderboard: "leaderboard-container",
                metrics: "game-metrics",
            },

            // Chat UI
            chat: {
                container: "chat",
                messages: "chat-messages",
                input: "chat-message-input",
                button: "chat-button",
                suggestions: "chat-suggestions-container",
            },

            // Game settings
            settings: {
                button: "#game-settings .slider button",
                panel: "#game-settings .settings",
                exitButton: "game-settings-exit",
                themeSelect: "theme-select",
                removeGridCheckbox: "remove-grid-checkbox",
            },

            // Account 
            account: {
                guestButton: "guest-button",
                accountButton: "account-button",
                signupButton: "signup-button",
                loginDialog: "login-dialog",
                signupDialog: "signup-dialog",
                signinDialog: "signin-dialog",
                handle: "account-handle",
                statsContainer: "stats-container",
                // Signup dialog inputs
                signupEmail: "signup-email",
                signupNickname: "signup-nickname",
                signupPassword: "signup-password",
                signupDiscord: "signup-discord",
                signupSubmit: "signup-submit",
                signupCancel: "signup-cancel",
                // Signin dialog inputs
                signinEmail: "signin-email",
                signinPassword: "signin-password",
                signinDiscord: "signin-discord",
                signinSubmit: "signin-submit",
                signinCancel: "signin-cancel",
                progression: {
                    progressIcon: "#level-progression .progress-icon",
                    progressBar: "#level-progression .progress-bar",
                    progressText: "#level-progression .progress-text"
                }
            },

            legal: {
                supportOpenButton: "support-open-button",
                supportDialog: "support-dialog",
                supportCloseButton: "support-dialog-close",
                changelogOpenButton: "changelog-open-button",
                changelogDialog: "changelog-dialog",
                changelogCloseButton: "changelog-dialog-close",
                privacyOpenButton: "privacy-open-button",
                privacyDialog: "privacy-dialog",
                privacyCloseButton: "privacy-dialog-close",
                termsOpenButton: "terms-open-button",
                termsDialog: "terms-dialog",
                termsCloseButton: "terms-dialog-close",
                aboutOpenButton: "about-open-button",
                aboutDialog: "about-dialog",
                aboutCloseButton: "about-dialog-close",
                languageSelect: "language-select",
                languageLabel: "language-label",
            },

            // Skins
            skins: {
                libraryList: "skin-container",
                previewButton: "skin-preview-circle",
                libraryDialog: "skin-library-dialog",
                libraryExit: "skin-library-exit",
                containerMenu: "skin-container-menu",
                carousel: {
                    prevButton: "skin-carousel-prev",
                    nextButton: "skin-carousel-next",
                    prevButtonMenu: "skin-carousel-prev-menu",
                    nextButtonMenu: "skin-carousel-next-menu",
                },
            },
        };

        // Initialize the dom property
        this.DOM = {};


        // Recursively initialize elements into `this.DOM`
        const initializeElements = (selectors, parent) => {
            Object.entries(selectors).forEach(([key, value]) => {
                if (typeof value === "string") {
                    parent[key] = value.startsWith("#") || value.includes(" ")
                        ? document.querySelector(value)
                        : document.getElementById(value);
                } else if (typeof value === "object" && value !== null) {
                    parent[key] = {};
                    initializeElements(value, parent[key]);
                }
            });
        };


        initializeElements(elementSelectors, this.DOM);

        this.menuOpen = false;

        this.showGameUIElements(false);
        this.showGameUIElements(false);

        this._populateGlobalLeaderboard();

        // Add event listeners for chat input focus and blur
        if (this.DOM.chat.input) {
            const inputMax = Math.max(1, Math.floor(Number(this.chatMessageMaxRunes) || 120));
            this.DOM.chat.input.maxLength = inputMax;
            this.DOM.chat.input.addEventListener("focus", () => {
                this.core.camera.enableControls(false);
                this.isChatInputFocused = true;
            });
            this.DOM.chat.input.addEventListener("blur", () => {
                this.core.camera.enableControls(true);
                this.isChatInputFocused = false;
                setTimeout(() => this.hidePlayerSuggestions(), 100); // Delay to allow click on suggestion
            });
            // @ suggestions: arrows move, Tab/Enter pick, Esc closes (capture phase, so Enter does not send)
            this.DOM.chat.input.addEventListener("keydown", (e) => {
                const box = this.DOM.chat.suggestions;
                if (!box || box.style.display === "none" || !this._suggestPlayers?.length) return;
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    this.moveSuggestion(e.key === "ArrowDown" ? 1 : -1);
                } else if (e.key === "Tab" || e.key === "Enter") {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    this.acceptSuggestion(this._suggestIndex);
                } else if (e.key === "Escape") {
                    e.preventDefault();
                    this.hidePlayerSuggestions();
                }
            }, true);
            // The mouse wheel scrolls the list instead of zooming the game behind it
            this.DOM.chat.suggestions?.addEventListener("wheel", (e) => e.stopPropagation(), { passive: true });
            this.DOM.chat.input.addEventListener("input", (e) => {
                this.applyChatInputLengthLimit(e.target);
                const value = e.target.value;
                const atIndex = value.lastIndexOf('@');
                if (atIndex !== -1) {
                    const query = value.substring(atIndex + 1);
                    this.showPlayerSuggestions(query);
                } else {
                    this.hidePlayerSuggestions();
                }
            });
        }

        if (this.DOM.game.upgrades.exitButton) {
            this.DOM.game.upgrades.exitButton.addEventListener("click", () => {
                this.core.buildingManager.deselectBuildings();
                this.hideUpgrades();
            });
        }

        // Retrieve saved color, player name, and region from local storage
        const savedPlayerName = localStorage.getItem("playerName");

        if (savedPlayerName) {
            this.DOM.menu.playerNameInput.value = savedPlayerName;
        } else if (this.DOM?.menu?.playerNameInput) {
            const guestName = this.generateGuestNickname();
            this.DOM.menu.playerNameInput.value = guestName;
            this.DOM.menu.playerNameInput.placeholder = guestName;
        }

        this.updateResources();

        // Populate theme selection dropdown and apply the saved theme
        this.populateThemeSelect();

        this.DOM.settings.themeSelect.value = ThemeManager.currentTheme;

        // Initialize remove-grid checkbox from localStorage
        if (this.DOM.settings.removeGridCheckbox) {
            this.DOM.settings.removeGridCheckbox.checked = localStorage.getItem('showGrid') === 'false';
            this.DOM.settings.removeGridCheckbox.addEventListener('change', (e) => {
                localStorage.setItem('showGrid', e.target.checked ? 'false' : 'true');
                // No need to reapply theme, grid is rendered every frame
                this.closeSettingsAfterChoice();
            });
        }
    }

    async _populateSkinLibrary () {
        const userData = this.core.networkManager.userData;
        if (!userData) {
            console.warn("No user data present.");
            return;
        }

        const addSkin = (skinData) => {
            let div = document.querySelector(`.skin-list-item[data-skin-id='${skinData.id}']`);

            if (!div) {
                // If the skin is not already in the list, create a new entry
                div = document.createElement("div");
                div.classList.add("skin-list-item");
                div.setAttribute("data-skin-id", skinData.id);

                const skinDetails = document.createElement("div");
                skinDetails.classList.add("skin-details");

                const skinTitle = document.createElement("h1");
                skinTitle.textContent = skinData.name;

                const skinImage = document.createElement("img");
                skinImage.src = `./assets/skins/${skinData.folder || "veteran"}/${skinData.name}.webp`;
                skinImage.setAttribute("loading", "lazy");

                skinDetails.appendChild(skinTitle);
                skinDetails.appendChild(skinImage);

                div.appendChild(skinDetails);
            }

            // Check if the skin is unlocked or level-locked
            const isEquipped = skinData.id === userData.skins.equipped;
            const isUnlocked = this.isOwnerView() || skinData.entitled || (skinData.requiredLevel && skinData.requiredLevel <= userData.progression.level);

            let button = div.querySelector("button");
            let levelLocked = div.querySelector(".skin-level-locked");

            if (isUnlocked || isEquipped) {
                // Show the button if the skin is unlocked or equipped
                if (!button) {
                    // If the button doesn't exist, create it
                    button = document.createElement("button");
                    button.textContent = isEquipped ? "Deselect" : "Select";
                    button.classList.toggle("selected", isEquipped);

                    button.addEventListener("click", () => {
                        const isSelected = button.classList.contains("selected");

                        // Deselect all other buttons first
                        const allButtons = this.DOM.skins.libraryList.querySelectorAll(".selected");
                        allButtons.forEach(btn => {
                            btn.classList.remove("selected");
                            btn.textContent = this.t("ui.select");
                        });

                        if (isSelected) {
                            userData.skins.equipped = 0;
                            localStorage.setItem("equippedSkin", 0);
                            this.updateAccount();
                        } else {
                            userData.skins.equipped = skinData.id;
                            localStorage.setItem("equippedSkin", Number(skinData.id));
                            this.updateAccount();
                        }

                        button.classList.toggle("selected", !isSelected);
                        button.textContent = isSelected ? "Select" : "Deselect";
                    });

                    div.appendChild(button);
                } else {
                    // Update the existing button state
                    button.classList.toggle("selected", isEquipped);
                    button.textContent = isEquipped ? "Deselect" : "Select";
                }

                // Remove the "Level Locked" message if it's there
                if (levelLocked) {
                    levelLocked.remove();
                }
            } else {
                // If the skin is level-locked, show the "Level Locked" message and hide the button
                if (!levelLocked) {
                    levelLocked = document.createElement("div");
                    levelLocked.classList.add("skin-level-locked");

                    const lockImage = document.createElement("img");
                    lockImage.src = "./assets/icons/lock.svg";

                    const requiredLevel = document.createElement("p");
                    requiredLevel.innerText = this.t("ui.levelN", { level: skinData.requiredLevel });

                    levelLocked.appendChild(lockImage);
                    levelLocked.appendChild(requiredLevel);

                    div.appendChild(levelLocked);
                }

                // Remove the button if it exists
                if (button) {
                    button.remove();
                }
            }

            // Append the skin item div to the library list (if it's a new entry)
            if (!div.parentElement) {
                this.DOM.skins.libraryList.appendChild(div);
            }
        };

        const veteranSkins = SkinCache.getAllSkinsByCategory("veteran");
        veteranSkins.forEach(skinData => {
            addSkin(skinData);
        });

        // Apoiador / Assinante pack: only the skins this account owns
        SkinCache.legendary
            .filter((sk) => sk.id >= 172 || this.isOwnerView() || this.levelSkinUnlocked(sk) || (sk.id >= 161 && Array.isArray(userData.skins?.unlocked) && userData.skins.unlocked.includes(sk.id)))
            .forEach((sk) => addSkin({ id: sk.id, name: sk.name, folder: "legendary", entitled: true }));

        //! TODO: Remove when all veteran skins are implemented
        const lastSkin = veteranSkins[veteranSkins.length - 1];
        for (let i = lastSkin.requiredLevel + 5; i <= 100; i += 5) {
            const skinData = {
                id: "soon-" + i,
                name: "Soon!",
                requiredLevel: i,
            };
            addSkin(skinData);
        }
    }

    async _populateGlobalLeaderboard () {
        try {
            const leaderboard = document.getElementById("global-leaderboard");
            if (!leaderboard) {
                if (!this._globalRankElementRetryScheduled) {
                    this._globalRankElementRetryScheduled = true;
                    setTimeout(() => {
                        this._globalRankElementRetryScheduled = false;
                        this._populateGlobalLeaderboard();
                    }, 450);
                }
                return;
            }
            if (this._globalRankLoading) return;
            this._globalRankLoading = true;

            const formatPlaytime = (seconds) => {
                const total = Math.max(0, Number(seconds || 0));
                const hours = Math.floor(total / 3600);
                const minutes = Math.floor((total % 3600) / 60);
                if (hours > 0) return `${hours}h ${minutes}m`;
                return `${minutes}m`;
            };

            const formatScore = (score) => {
                const value = Math.max(0, Number(score || 0));
                if (value >= 1000000) return `${(value / 1000000).toFixed(2).replace(/\.?0+$/, "")}M`;
                return value >= 1000 ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k` : String(value);
            };

            leaderboard.classList.add("global-account-leaderboard");
            leaderboard.innerHTML = `
                <h2>${this.t("menu.globalRank")}</h2>
                <div class="global-rank-subtitle">${this.t("menu.top10Accounts")}</div>
                <div class="global-rank-head">
                    <span>#</span>
                    <span>${this.t("menu.name")}</span>
                    <span>${this.t("menu.score")}</span>
                    <span>${this.t("menu.playtimeShort")}</span>
                    <span>${this.t("menu.kills")}</span>
                </div>
                <div class="global-rank-list"></div>
            `;
            const rowsContainer = leaderboard.querySelector(".global-rank-list");
            if (rowsContainer) {
                const loading = document.createElement("div");
                loading.className = "global-rank-empty";
                loading.textContent = this.t("menu.loadingGlobalTop");
                rowsContainer.appendChild(loading);
            }

            const leaderboardData = await fetchGlobalAccountLeaderboard(10);
            this.globalLeaderboard = leaderboardData;
            if (rowsContainer) rowsContainer.innerHTML = "";

            if (!leaderboardData.length) {
                const empty = document.createElement("div");
                empty.className = "global-rank-empty";
                empty.textContent = this.t("menu.globalRankUnavailable");
                (rowsContainer || leaderboard).appendChild(empty);
                leaderboard.style.display = "flex";
                return;
            }

            leaderboardData.forEach((entry, index) => {
                const row = document.createElement("div");
                row.className = "global-rank-row";
                const isOwnerRow = Boolean(
                    this.core?.networkManager?.isOwnerDisplayName?.(entry.name)
                );
                if (isOwnerRow) {
                    row.classList.add("owner-row");
                }
                row.innerHTML = `
                    <span class="rank">${index + 1}</span>
                    <span class="name" title="${entry.name}">${entry.name}</span>
                    <span class="score">${formatScore(entry.highscore)}</span>
                    <span class="playtime">${formatPlaytime(entry.playtime)}</span>
                    <span class="kills">${Number(entry.kills || 0).toLocaleString(this.languageManager.getLanguage())}</span>
                `;
                (rowsContainer || leaderboard).appendChild(row);
            });

            leaderboard.style.display = "flex";
        } catch (error) {
            console.error("Failed to fetch leaderboard:", error);
            const leaderboard = document.getElementById("global-leaderboard");
            if (leaderboard) {
                leaderboard.classList.add("global-account-leaderboard");
                leaderboard.innerHTML = `
                    <h2>${this.t("menu.globalRank")}</h2>
                    <div class="global-rank-subtitle">${this.t("menu.top10Accounts")}</div>
                    <div class="global-rank-empty">${this.t("menu.globalRankLoadError")}</div>
                `;
                leaderboard.style.display = "flex";
            }
        } finally {
            this._globalRankLoading = false;
            // Retry once shortly after startup if it loaded empty while session/network was still initializing.
            if (!this._globalRankRetried) {
                this._globalRankRetried = true;
                setTimeout(() => this._populateGlobalLeaderboard(), 2500);
            }
        }
    }

    embedPlayControlsIntoAccountCard () {
        const playerInputContainer = document.querySelector(".player-input-container");
        const accountContainer = document.getElementById("account-container");
        const discordShopLinks = document.getElementById("discord-shop-links");

        if (!playerInputContainer || !accountContainer) return;
        if (playerInputContainer.dataset.embeddedIntoAccount === "1") return;

        // Keep the name + play row anchored at the top of the account card.
        accountContainer.insertBefore(playerInputContainer, discordShopLinks || accountContainer.firstChild);
        playerInputContainer.dataset.embeddedIntoAccount = "1";

        const topPlayerSettings = document.querySelector(".player-settings");
        if (topPlayerSettings) topPlayerSettings.style.display = "none";
    }

    addLoginDialogButtonListener () {
        if (this.isExternalAuthDisabled()) return;

        const accountButton = this.DOM.account.accountButton || document.getElementById("account-button");
        const signupButton = this.DOM.account.signupButton || document.getElementById("signup-button");
        const guestButton = this.DOM.account.guestButton || document.getElementById("guest-button");
        const signupSubmit = this.DOM.account.signupSubmit || document.getElementById("signup-submit");
        const signupCancel = this.DOM.account.signupCancel || document.getElementById("signup-cancel");
        const signupDiscord = this.DOM.account.signupDiscord || document.getElementById("signup-discord");
        const signinDiscord = this.DOM.account.signinDiscord || document.getElementById("signin-discord");
        const signinSubmit = this.DOM.account.signinSubmit || document.getElementById("signin-submit");
        const signinCancel = this.DOM.account.signinCancel || document.getElementById("signin-cancel");

        // Account button - opens signin dialog or logs out
        if (accountButton && !accountButton.dataset.boundLoginClick) {
            accountButton.dataset.boundLoginClick = "1";
            accountButton.addEventListener("click", () => {
                this.handleAccountButtonClick(accountButton);
            });
        }

        // Fallback for cases where the account button is re-created and loses listeners.
        if (!document.body.dataset.boundAccountDelegatedClick) {
            document.body.dataset.boundAccountDelegatedClick = "1";
            document.addEventListener("click", (event) => {
                const target = event.target;
                if (!(target instanceof HTMLElement)) return;
                const accountBtn = target.closest("#account-button");
                if (accountBtn instanceof HTMLElement) {
                    this.handleAccountButtonClick(accountBtn);
                    return;
                }
                const signupBtn = target.closest("#signup-button");
                if (signupBtn instanceof HTMLElement) {
                    this.showSignupDialog(true);
                }
            });
        }

        // Signup button - opens signup dialog
        if (signupButton && !signupButton.dataset.boundSignupClick) {
            signupButton.dataset.boundSignupClick = "1";
            signupButton.addEventListener("click", () => {
                this.showSignupDialog(true);
            });
        }

        // Guest button - closes login dialog
        if (guestButton && !guestButton.dataset.boundGuestClick) {
            guestButton.dataset.boundGuestClick = "1";
            guestButton.addEventListener("click", () => {
                this.showLoginDialog(false);
            });
        }

        const handleSignupSubmit = async () => {
            const email = String(this.DOM.account.signupEmail?.value || "").trim();
            const nickname = this.normalizeNicknameForAccount(this.DOM.account.signupNickname?.value || "");
            const password = String(this.DOM.account.signupPassword?.value || "");

            if (!email || !nickname || !password) {
                alert(this.t("error.signupMissing"));
                return;
            }

            // Basic nickname validation
            if (this.getUnicodeCharacterCount(nickname) < 3) {
                alert(this.t("error.nicknameShort"));
                return;
            }

            if (signupSubmit) signupSubmit.disabled = true;
            try {
                const signupData = await signUp(email, password, nickname);
                const signupSession = signupData?.session || null;
                const signupUserId = signupSession?.user?.id || null;

                if (signupUserId && this.core?.networkManager?.hydrateAuthenticatedSession) {
                    await this.core.networkManager.hydrateAuthenticatedSession(signupSession);
                    this.showSignupDialog(false);
                    this.showSigninDialog(false);
                    this.updateAccount();
                    this.updateAccountButton();
                    return;
                }

                // If email confirmation is enabled in Supabase, session is null here.
                this.showSignupDialog(false);
                this.showSigninDialog(true);
                if (this.DOM?.account?.signinEmail) {
                    this.DOM.account.signinEmail.value = email.toLowerCase();
                }
                alert(this.t("success.accountCreated"));
            } catch (error) {
                const rawMessage = String(error?.message || "");
                const normalized = rawMessage.toLowerCase();
                const alreadyRegistered = normalized.includes("already registered") || normalized.includes("user already");
                if (alreadyRegistered) {
                    this.showSignupDialog(false);
                    this.showSigninDialog(true);
                    if (this.DOM?.account?.signinEmail) {
                        this.DOM.account.signinEmail.value = email.toLowerCase();
                    }
                    alert(this.t("error.loginFailed", { message: "Conta já existe. Faça login." }));
                    return;
                }
                alert(this.t("error.signupFailed", { message: error.message }));
            } finally {
                if (signupSubmit) signupSubmit.disabled = false;
            }
        };

        // Signup dialog handlers
        if (signupSubmit && !signupSubmit.dataset.boundSignupSubmit) {
            signupSubmit.dataset.boundSignupSubmit = "1";
            signupSubmit.addEventListener("click", handleSignupSubmit);
        }

        if (signupCancel && !signupCancel.dataset.boundSignupCancel) {
            signupCancel.dataset.boundSignupCancel = "1";
            signupCancel.addEventListener("click", () => {
                this.showSignupDialog(false);
            });
        }

        const signupEmailInput = this.DOM.account.signupEmail || document.getElementById("signup-email");
        const signupNicknameInput = this.DOM.account.signupNickname || document.getElementById("signup-nickname");
        const signupPasswordInput = this.DOM.account.signupPassword || document.getElementById("signup-password");
        const onSignupEnter = async (event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            await handleSignupSubmit();
        };
        if (signupEmailInput && !signupEmailInput.dataset.boundSignupEnter) {
            signupEmailInput.dataset.boundSignupEnter = "1";
            signupEmailInput.addEventListener("keydown", onSignupEnter);
        }
        if (signupNicknameInput && !signupNicknameInput.dataset.boundSignupEnter) {
            signupNicknameInput.dataset.boundSignupEnter = "1";
            signupNicknameInput.addEventListener("keydown", onSignupEnter);
        }
        if (signupPasswordInput && !signupPasswordInput.dataset.boundSignupEnter) {
            signupPasswordInput.dataset.boundSignupEnter = "1";
            signupPasswordInput.addEventListener("keydown", onSignupEnter);
        }

        if (signupDiscord && !signupDiscord.dataset.boundSignupDiscord) {
            signupDiscord.dataset.boundSignupDiscord = "1";
            signupDiscord.addEventListener("click", async () => {
                await this.startSocialOAuth("discord");
            });
        }

        if (signinDiscord && !signinDiscord.dataset.boundSigninDiscord) {
            signinDiscord.dataset.boundSigninDiscord = "1";
            signinDiscord.addEventListener("click", async () => {
                await this.startSocialOAuth("discord");
            });
        }

        const handleSigninSubmit = async () => {
            const email = String(this.DOM.account.signinEmail?.value || "").trim();
            const password = String(this.DOM.account.signinPassword?.value || "");

            if (!email || !password) {
                alert(this.t("error.signinMissing"));
                return;
            }

            if (signinSubmit) signinSubmit.disabled = true;
            try {
                const authData = await signIn(email, password);
                const session = authData?.session || null;
                const sessionUserId = session?.user?.id || null;

                if (sessionUserId && this.core?.networkManager?.hydrateAuthenticatedSession) {
                    await this.core.networkManager.hydrateAuthenticatedSession(session);
                } else {
                    await this.core.networkManager.checkLoginStatus();
                }

                try { localStorage.removeItem("warhex_oauth_pending_provider"); } catch (e) {}
                this.showSigninDialog(false);
                this.updateAccount();
                this.updateAccountButton();
            } catch (error) {
                const rawMessage = String(error?.message || "");
                const normalized = rawMessage.toLowerCase();
                const emailNotConfirmed = normalized.includes("email not confirmed")
                    || normalized.includes("email_not_confirmed");
                if (emailNotConfirmed) {
                    try {
                        await resendSignupConfirmation(email);
                    } catch (resendError) {
                        console.warn("Could not resend signup confirmation email:", resendError);
                    }
                    alert("Seu e-mail ainda não foi confirmado. Enviamos um novo e-mail de confirmação.");
                    return;
                }
                alert(this.t("error.loginFailed", { message: error.message }));
            } finally {
                if (signinSubmit) signinSubmit.disabled = false;
            }
        };

        // Signin dialog handlers
        if (signinSubmit && !signinSubmit.dataset.boundSigninSubmit) {
            signinSubmit.dataset.boundSigninSubmit = "1";
            signinSubmit.addEventListener("click", handleSigninSubmit);
        }

        const signinEmailInput = this.DOM.account.signinEmail || document.getElementById("signin-email");
        const signinPasswordInput = this.DOM.account.signinPassword || document.getElementById("signin-password");
        const onSigninEnter = async (event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            await handleSigninSubmit();
        };
        if (signinEmailInput && !signinEmailInput.dataset.boundSigninEnter) {
            signinEmailInput.dataset.boundSigninEnter = "1";
            signinEmailInput.addEventListener("keydown", onSigninEnter);
        }
        if (signinPasswordInput && !signinPasswordInput.dataset.boundSigninEnter) {
            signinPasswordInput.dataset.boundSigninEnter = "1";
            signinPasswordInput.addEventListener("keydown", onSigninEnter);
        }

        if (signinCancel && !signinCancel.dataset.boundSigninCancel) {
            signinCancel.dataset.boundSigninCancel = "1";
            signinCancel.addEventListener("click", () => {
                this.showSigninDialog(false);
            });
        }
    }

    handleAccountButtonClick (buttonElement = null) {
        if (this.isExternalAuthDisabled()) return;

        const accountButton = buttonElement || this.DOM.account.accountButton || document.getElementById("account-button");
        const actionFromDataset = String(accountButton?.dataset?.authAction || "").toLowerCase();
        const buttonText = (accountButton?.textContent || "").trim().toLowerCase();
        const logoutLikeLabel = this.isLogoutLikeLabel(buttonText);
        const shouldLogout = actionFromDataset === "logout" || Boolean(this.core?.networkManager?.loggedIn) || logoutLikeLabel;
        if (shouldLogout) {
            const networkManager = this.core?.networkManager;
            let fallbackTimer = null;
            const forceLocalLogout = () => {
                try { supabaseClientApi.clearLocalAuthState?.(); } catch (e) {}
                try { localStorage.removeItem("blobl_user_data"); } catch (e) {}
                window.location.reload();
            };
            fallbackTimer = setTimeout(forceLocalLogout, 3000);
            Promise.resolve(networkManager?.logout?.())
                .finally(() => {
                    if (fallbackTimer) clearTimeout(fallbackTimer);
                });
        } else {
            this.showSigninDialog(true);
        }
    }

    showSignupDialog (show) {
        const dialog = this.DOM.account.signupDialog || document.getElementById("signup-dialog");
        if (dialog) {
            dialog.style.display = show ? "flex" : "none";
        }
    }

    showSigninDialog (show) {
        const dialog = this.DOM.account.signinDialog || document.getElementById("signin-dialog");
        if (dialog) {
            dialog.style.display = show ? "flex" : "none";
        }
    }

    getUnicodeCharacterCount (value = "") {
        return Array.from(String(value || "")).length;
    }

    normalizeNicknameForAccount (value = "") {
        const sanitized = String(value || "")
            .replace(/[\u0000-\u001F\u007F]/g, "")
            .trim()
            .replace(/\s+/g, " ");
        if (!sanitized) return "";
        return Array.from(sanitized).slice(0, 20).join("");
    }

    resolveOAuthNicknameFromUser (user) {
        const metadata = user?.user_metadata || {};
        const candidates = [
            metadata.preferred_username,
            metadata.user_name,
            metadata.full_name,
            metadata.name,
            metadata.nickname,
            (user?.email || "").split("@")[0]
        ];
        for (const candidate of candidates) {
            const normalized = this.normalizeNicknameForAccount(candidate);
            if (this.getUnicodeCharacterCount(normalized) >= 3) return normalized;
        }
        return "";
    }

    async promptOAuthNicknameChoice (provider = "Discord") {
        const user = await getCurrentUser();
        const ownerEmail = this.core?.networkManager?.extractEmailFromAuthUser?.(user)
            || user?.email
            || user?.user_metadata?.email
            || this.core?.networkManager?.getCurrentKnownEmail?.()
            || "";
        const isOwnerAccount = Boolean(
            this.core?.networkManager?.isOwnerAccount?.()
            || this.core?.networkManager?.isOwnerEmail?.(ownerEmail)
            || this.core?.networkManager?.isOwnerRole?.(this.core?.networkManager?.userData?.role)
        );
        if (isOwnerAccount) {
            const baseOwnerName = this.normalizeNicknameForAccount(
                this.core?.networkManager?.userData?.nickname
                || this.resolveOAuthNicknameFromUser(user)
                || "Owner"
            );
            const ownerName = this.core?.networkManager?.applyOwnerTagToName?.(baseOwnerName) || baseOwnerName;
            return ownerName || "OWNER";
        }

        const oauthNickname = this.resolveOAuthNicknameFromUser(user);
        const currentNickname = this.core?.networkManager?.userData?.nickname || "";
        const defaultNickname = currentNickname || oauthNickname || "Player";

        const useOAuthNickname = confirm(this.t("dialog.oauthNicknameChoice", { provider, nickname: oauthNickname || provider }));
        let targetNickname = "";

        if (useOAuthNickname && oauthNickname) {
            targetNickname = oauthNickname;
        } else {
            const custom = prompt(this.t("dialog.customNicknamePrompt"), defaultNickname);
            if (custom == null) return null;
            targetNickname = this.normalizeNicknameForAccount(custom);
        }

        if (this.getUnicodeCharacterCount(targetNickname) < 3) {
            alert(this.t("error.nicknameShort"));
            return null;
        }

        return targetNickname;
    }

    async startSocialOAuth (provider = "discord") {
        const normalizedProvider = String(provider || "").toLowerCase();
        if (normalizedProvider === "google") {
            alert(this.t("error.googleProviderDisabled"));
            return;
        }
        try {
            localStorage.setItem("warhex_oauth_pending_provider", normalizedProvider);
        } catch (e) {}

        try {
            await signInWithDiscord();
        } catch (error) {
            try { localStorage.removeItem("warhex_oauth_pending_provider"); } catch (e) {}
            const rawMessage = String(error?.message || "");
            const normalizedMessage = rawMessage.toLowerCase();
            const providerDisabled = normalizedMessage.includes("unsupported provider") || normalizedMessage.includes("provider is not enabled");
            if (providerDisabled) {
                alert(this.t(normalizedProvider === "google" ? "error.googleProviderDisabled" : "error.discordProviderDisabled"));
                return;
            }
            alert(this.t("error.discordLoginFailed", { message: error.message }));
        }
    }

    async maybeHandlePendingSocialOnboarding () {
        if (this.discordOnboardingInProgress) return;
        let pendingProvider = "";
        try {
            pendingProvider = String(localStorage.getItem("warhex_oauth_pending_provider") || "").toLowerCase();
        } catch (e) {
            pendingProvider = "";
        }
        if (!pendingProvider) return;
        if (!this.core?.networkManager?.loggedIn) return;

        this.discordOnboardingInProgress = true;
        try {
            try { localStorage.removeItem("warhex_oauth_pending_provider"); } catch (e) {}

            const providerLabel = pendingProvider === "google" ? "Google" : "Discord";
            const existingNickname = this.normalizeNicknameForAccount(this.core?.networkManager?.userData?.nickname || "");
            const isOwnerAccount = Boolean(this.core?.networkManager?.isOwnerAccount?.());
            let selectedNickname = null;

            // Do not ask nickname again if account already has one.
            if (this.getUnicodeCharacterCount(existingNickname) >= 3 || isOwnerAccount) {
                selectedNickname = null;
            } else {
                selectedNickname = await this.promptOAuthNicknameChoice(providerLabel);
            }
            if (selectedNickname) {
                await updateAuthNickname(selectedNickname);
                try {
                    await this.core?.networkManager?.updateUserData?.({ nickname: selectedNickname });
                } catch (e) {}
                try {
                    if (this.core?.networkManager?.userData) {
                        this.core.networkManager.userData.nickname = selectedNickname;
                    }
                } catch (e) {}
                this.updateAccount();
                this.updateAccountButton();
            }

            if (pendingProvider === "discord") {
                const shouldOpenInvite = confirm(this.t("dialog.discordJoinPrompt"));
                if (shouldOpenInvite) {
                    window.open("https://discord.gg/CsVHA7R7Vx", "_blank", "noopener,noreferrer");
                }
            }
        } catch (error) {
            alert(this.t("error.discordLoginFailed", { message: error?.message || "Unknown error" }));
        } finally {
            this.discordOnboardingInProgress = false;
        }
    }

    async updateAccount () {
        const MAX_LEVEL = 40;
        const networkManager = this.core?.networkManager;

        // Default values in case userData is null or incomplete
        const defaultUserData = {
            discord: { username: "guest" },
            progression: { level: 1, xp: 0 },
            skins: { equipped: null, unlocked: [] },
            statistics: { highscore: 0, playtime: 0, kills: 0 }
        };

        // Helper function to ensure properties exist and are correctly initialized
        const ensureProperty = (obj, path, defaultValue) => {
            const keys = path.split('.');
            let current = obj;

            // Traverse the path and ensure the properties exist
            for (let key of keys) {
                if (!current[key]) {
                    current[key] = key === keys[keys.length - 1] ? defaultValue : {};
                }
                current = current[key];
            }
            return current;
        };

        // Get userData, falling back to defaultUserData if it's missing or null
        const userData = networkManager?.userData || defaultUserData;

        // Ensure all necessary properties are initialized
        ensureProperty(userData, 'discord', { username: 'guest' });
        ensureProperty(userData, 'progression', { level: 1, xp: 0 });
        ensureProperty(userData, 'skins', { equipped: null, unlocked: [] });
        ensureProperty(userData, 'statistics', { highscore: 0, playtime: 0, kills: 0 });

        // Ensure progression values are valid numbers
        if (typeof userData.progression.level !== 'number') {
            userData.progression.level = 1;
        }
        if (typeof userData.progression.xp !== 'number') {
            userData.progression.xp = 0;
        }

        // Ensure skins.unlocked is an array
        if (!Array.isArray(userData.skins.unlocked)) {
            userData.skins.unlocked = [];
        }

        // Update the username
        const username = userData.nickname || userData.discord?.username || 'Unknown User';
        const isGuest = !userData.nickname && username === 'guest';
        // Guests already see their name in the input; tell them what logging in is for instead
        this.DOM.account.handle.textContent = isGuest ? this.t("menu.guestHint") : `@${username}`;
        this.DOM.account.handle.classList.toggle("is-guest", isGuest);
        if (userData.nickname) {
            this.DOM.account.handle.style.color = "#32CD32"; // Lime green for logged in users
        } else {
            this.DOM.account.handle.style.color = ""; // Default color for guests
        }

        // Update player name input based on login status
        const isLoggedIn = Boolean(networkManager?.loggedIn);
        if (isLoggedIn && userData.nickname) {
            const displayName = this.core?.networkManager?.applyOwnerTagToName?.(userData.nickname) || userData.nickname;
            // Hide input and show nickname
            this.DOM.menu.playerNameInput.value = displayName;
            localStorage.setItem("playerName", displayName);
            this.DOM.menu.playerNameInput.style.display = 'none';
            this.DOM.menu.loggedInNickname.style.display = 'block';
            this.DOM.menu.loggedInNickname.textContent = this.t("ui.playingAs", { name: displayName });
        } else {
            // Show input and hide nickname
            this.DOM.menu.playerNameInput.style.display = 'block';
            this.DOM.menu.loggedInNickname.style.display = 'none';
        }

        // Handle progression data safely
        // Guests use the local progression; accounts keep the server-synced one.
        const localProgress = networkManager?.loggedIn ? null : getProgress();
        let level = localProgress ? localProgress.level : (userData.progression?.level || 1);
        let userXP = localProgress ? localProgress.xp : (userData.progression?.xp || 0);

        this.checkLevelSkinReveal(Math.min(level, MAX_LEVEL));

        // Cap the level and XP at MAX_LEVEL
        if (level > MAX_LEVEL) {
            level = MAX_LEVEL;
            userXP = 0; // Ensure XP doesn't exceed when max level is reached
        }

        const requiredXP = localProgress ? localProgress.needed : (level < MAX_LEVEL ? calculateRequiredXP(level) : 0);
        const progressBarColor = getColorForLevel(level);
        const progressPercentage = level < MAX_LEVEL ? Math.max(10, requiredXP ? (userXP / requiredXP) * 100 : 0) : 100;

        this.DOM.account.progression.progressIcon.textContent = level;
        this.DOM.account.progression.progressIcon.style.backgroundColor = progressBarColor;
        this.DOM.account.progression.progressText.textContent =
            (level < MAX_LEVEL ? `${userXP} / ${requiredXP} XP` : `Max Level`) + ` \u00b7 ${this.t(`title.${titleKeyForLevel(level)}`)}`;
        this.DOM.account.progression.progressBar.style.setProperty("--progress", `${progressPercentage}%`);
        this.DOM.account.progression.progressBar.setAttribute("aria-valuenow", String(Math.round(progressPercentage)));

        // Keep the existing skin carousel DOM intact; only refresh its data/state.
        if (this.DOM?.skins?.previewButton) {
            this.updateSkinCircle();
        }

        // Clear previous stats
        this.DOM.account.statsContainer.innerHTML = '';

        // Format playtime from seconds
        const formatPlaytime = (playtimeInSeconds) => {
            if (!playtimeInSeconds) return "0m";
            const hours = Math.floor(playtimeInSeconds / 3600);
            const minutes = Math.floor((playtimeInSeconds % 3600) / 60);
            return `${hours}h ${minutes}m`;
        };

        const formatScore = (score) => {
            if (score >= 1_000_000) {
                return (score / 1_000_000).toFixed(2).replace(/\.00$/, '') + 'M';
            } else if (score >= 1_000) {
                return (score / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
            }
            return score.toString();
        };

        // Create and append stats dynamically
        const statsData = [
            { label: this.t("stats.highscore"), value: formatScore(userData.statistics?.highscore) || "0" },
            { label: this.t("stats.playtime"), value: formatPlaytime(userData.statistics?.playtime) },
            { label: this.t("stats.xp"), value: level < MAX_LEVEL ? `${userXP} / ${requiredXP}` : this.t("stats.maxLevel") },
            { label: this.t("stats.totalKills"), value: userData.statistics?.kills || "0" }
        ];

        statsData.forEach(stat => {
            const statDiv = document.createElement('div');

            const label = document.createElement('p');
            label.textContent = `${stat.label}:`;
            statDiv.appendChild(label);

            const value = document.createElement('p');
            value.textContent = stat.value;
            statDiv.appendChild(value);

            this.DOM.account.statsContainer.appendChild(statDiv);
        });
    }

    updateAccountButton () {
        if (this.isExternalAuthDisabled()) {
            const accountButtonsContainer = document.querySelector(".account-buttons");
            if (accountButtonsContainer) {
                accountButtonsContainer.style.display = "none";
                accountButtonsContainer.setAttribute("aria-hidden", "true");
            }
            if (this.DOM?.account?.accountButton) this.DOM.account.accountButton.style.display = "none";
            if (this.DOM?.account?.signupButton) this.DOM.account.signupButton.style.display = "none";
            const myProfileButton = document.getElementById("my-profile-button");
            if (myProfileButton) myProfileButton.style.display = "none";
            return;
        }

        const ensureMyProfileButton = () => {
            const accountButtonsContainer = document.querySelector(".account-buttons");
            if (!accountButtonsContainer) return null;

            let btn = document.getElementById("my-profile-button");
            if (!btn) {
                btn = document.createElement("button");
                btn.id = "my-profile-button";
                btn.type = "button";
                btn.textContent = this.t("menu.myProfile");
                btn.style.display = "none";
                btn.style.background = "rgba(20, 10, 40, 0.7)";
                btn.style.border = "1px solid rgba(180, 160, 255, 0.3)";
                btn.style.color = "#e0d6ff";
                btn.style.borderRadius = "10px";
                btn.style.fontSize = "13px";
                btn.style.fontWeight = "700";
                btn.style.padding = "10px 12px";
                btn.style.cursor = "pointer";
                btn.style.flex = "1";
                btn.style.whiteSpace = "nowrap";
                accountButtonsContainer.insertBefore(btn, this.DOM.account.accountButton || null);
            }
            // index.html already ships this button without a handler, so bind it here, once
            if (!btn.dataset.profileBound) {
                btn.addEventListener("click", () => this.showMyProfilePanel(true));
                btn.dataset.profileBound = "1";
            }
            return btn;
        };

        const myProfileButton = ensureMyProfileButton();
        if (myProfileButton) myProfileButton.textContent = this.t("menu.myProfile");
        const isLoggedInNow = Boolean(this.core?.networkManager?.loggedIn);
        const accountContainer = document.getElementById("account-container");
        const accountDividers = accountContainer ? Array.from(accountContainer.querySelectorAll("hr")) : [];
        const discordButton = document.getElementById("discord-button");
        const shopButton = document.getElementById("shop-button");

        const applyLoggedButtonStyle = (button) => {
            if (!button) return;
            button.style.background = "rgba(20, 10, 40, 0.7)";
            button.style.border = "1px solid rgba(180, 160, 255, 0.3)";
            button.style.color = "#e0d6ff";
            button.style.borderRadius = "10px";
            button.style.fontSize = "13px";
            button.style.fontWeight = "700";
            button.style.padding = "10px 12px";
            button.style.cursor = "pointer";
            button.style.flex = "1 1 0";
            button.style.width = "0";
            button.style.whiteSpace = "nowrap";
            button.style.minHeight = "40px";
            button.style.display = "flex";
            button.style.alignItems = "center";
            button.style.justifyContent = "center";
            button.style.transform = "none";
            button.style.marginTop = "0";
            button.style.boxSizing = "border-box";
        };

        if (this.DOM.account.accountButton) {
            // Always re-bind current DOM node action (defensive against node recreation).
            this.DOM.account.accountButton.onclick = () => this.handleAccountButtonClick(this.DOM.account.accountButton);
            // Keep both buttons visually matched when My Profile is present.
            applyLoggedButtonStyle(this.DOM.account.accountButton);
            if (isLoggedInNow) {
                // Clear any existing classes before setting the "Logout" state
                this.DOM.account.accountButton.classList.remove("login");
                this.DOM.account.accountButton.textContent = this.t("menu.logout");
                this.DOM.account.accountButton.dataset.authAction = "logout";
                if (myProfileButton) {
                    applyLoggedButtonStyle(myProfileButton);
                    myProfileButton.style.display = "flex";
                }
                // Hide signup button when logged in
                if (this.DOM.account.signupButton) {
                    this.DOM.account.signupButton.style.display = "none";
                }
                if (discordButton) discordButton.style.display = "none";
                if (shopButton) shopButton.style.display = "none";
                accountDividers.forEach((hr) => { hr.style.display = "none"; });
                this.maybeHandlePendingSocialOnboarding();
            } else {
                this.DOM.account.accountButton.classList.remove("login");
                this.DOM.account.accountButton.textContent = this.t("menu.login");
                this.DOM.account.accountButton.dataset.authAction = "login";
                // Keep same visual language as My Profile/Logout while logged out.
                applyLoggedButtonStyle(this.DOM.account.accountButton);
                if (myProfileButton) myProfileButton.style.display = "none";
                // Show signup button when not logged in
                if (this.DOM.account.signupButton) {
                    applyLoggedButtonStyle(this.DOM.account.signupButton);
                    this.DOM.account.signupButton.textContent = this.t("menu.signUp");
                    this.DOM.account.signupButton.style.display = "flex";
                    this.DOM.account.signupButton.style.alignItems = "center";
                    this.DOM.account.signupButton.style.justifyContent = "center";
                }
                // Guest view stays clean/minimal.
                if (discordButton) discordButton.style.display = "none";
                if (shopButton) shopButton.style.display = "none";
                accountDividers.forEach((hr) => { hr.style.display = "none"; });
            }
            this.DOM.account.accountButton.style.display = "flex";
        }

        // Refresh global rank when auth state changes (startup/login/logout),
        // because the first fetch may happen before the session/user data is ready.
        if (this._lastGlobalRankLoginState !== isLoggedInNow) {
            this._lastGlobalRankLoginState = isLoggedInNow;
            this._populateGlobalLeaderboard();
            if (isLoggedInNow) {
                this.loadHudConfigFromAccount();
            }
        }

        // Main account card stays minimal; detailed stats live in My Profile.
        if (this.DOM?.account?.statsContainer) {
            this.DOM.account.statsContainer.style.display = "none";
        }
        const accountProgress = document.getElementById("level-progression");
        if (accountProgress) {
            accountProgress.style.display = "";
        }
        // Also update the account display
        this.updateAccount();
    }

    showMyProfilePanel (show) {
        if (!show) {
            if (this.profilePanelElement?.parentNode) {
                this.profilePanelElement.parentNode.removeChild(this.profilePanelElement);
            }
            this.profilePanelElement = null;
            return;
        }

        this.showMyProfilePanel(false);

        const userData = this.core?.networkManager?.userData || {};
        const stats = userData.statistics || {};
        const progression = userData.progression || {};
        const nickname = userData.nickname || userData.discord?.username || "Guest";

        const formatPlaytime = (seconds) => {
            const total = Math.max(0, Number(seconds || 0));
            const h = Math.floor(total / 3600);
            const m = Math.floor((total % 3600) / 60);
            return h > 0 ? `${h}h ${m}m` : `${m}m`;
        };
        const formatScore = (score) => {
            const n = Math.max(0, Number(score || 0));
            if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
            if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
            return String(n);
        };

        const overlay = document.createElement("div");
        overlay.style.position = "fixed";
        overlay.style.inset = "0";
        overlay.style.background = "rgba(0, 0, 0, 0.45)";
        overlay.style.zIndex = "20040";
        overlay.style.display = "flex";
        overlay.style.alignItems = "center";
        overlay.style.justifyContent = "center";

        const card = document.createElement("div");
        card.style.width = "min(420px, 92vw)";
        card.style.background = "rgba(20, 10, 40, 0.92)";
        card.style.border = "1px solid rgba(180, 160, 255, 0.35)";
        card.style.borderRadius = "14px";
        card.style.boxShadow = "0 14px 36px rgba(0,0,0,0.45), 0 0 18px rgba(180,160,255,0.14)";
        card.style.backdropFilter = "blur(10px)";
        card.style.padding = "16px";
        card.style.color = "#e0d6ff";
        card.style.fontFamily = "'Segoe UI', sans-serif";

        const header = document.createElement("div");
        header.style.display = "flex";
        header.style.alignItems = "center";
        header.style.justifyContent = "space-between";
        header.style.marginBottom = "10px";

        const title = document.createElement("div");
        title.textContent = this.t("profile.title");
        title.style.fontSize = "20px";
        title.style.fontWeight = "900";
        title.style.color = "#9fe8ff";

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.textContent = "x";
        closeBtn.style.background = "rgba(180, 160, 255, 0.14)";
        closeBtn.style.border = "1px solid rgba(180, 160, 255, 0.22)";
        closeBtn.style.color = "#e0d6ff";
        closeBtn.style.borderRadius = "8px";
        closeBtn.style.width = "30px";
        closeBtn.style.height = "30px";
        closeBtn.style.cursor = "pointer";
        closeBtn.addEventListener("click", () => this.showMyProfilePanel(false));

        header.appendChild(title);
        header.appendChild(closeBtn);

        const subtitle = document.createElement("div");
        subtitle.textContent = `@${nickname}`;
        subtitle.style.color = "#b4a0ff";
        subtitle.style.fontWeight = "700";
        subtitle.style.marginBottom = "12px";

        const profileLevel = Math.max(1, Number(progression.level || 1));
        const maxLevel = 40;
        const requiredXP = profileLevel < maxLevel ? calculateRequiredXP(profileLevel) : 0;
        const currentXP = Math.max(0, Number(progression.xp || 0));
        const progressPct = profileLevel < maxLevel && requiredXP > 0
            ? Math.max(4, Math.min(100, (currentXP / requiredXP) * 100))
            : 100;

        const xpPanel = document.createElement("div");
        xpPanel.style.marginBottom = "12px";
        xpPanel.style.padding = "10px";
        xpPanel.style.border = "1px solid rgba(180, 160, 255, 0.18)";
        xpPanel.style.borderRadius = "10px";
        xpPanel.style.background = "rgba(255,255,255,0.03)";

        const xpTop = document.createElement("div");
        xpTop.style.display = "flex";
        xpTop.style.justifyContent = "space-between";
        xpTop.style.alignItems = "center";
        xpTop.style.gap = "8px";

        const xpLabel = document.createElement("div");
        xpLabel.textContent = this.t("ui.levelN", { level: profileLevel });
        xpLabel.style.fontWeight = "800";
        xpLabel.style.color = "#eaf6ff";

        const xpValue = document.createElement("div");
        xpValue.textContent = profileLevel < maxLevel ? `${currentXP} / ${requiredXP} XP` : "Max Level";
        xpValue.style.fontSize = "12px";
        xpValue.style.color = "#bdb2df";

        const xpBarWrap = document.createElement("div");
        xpBarWrap.style.marginTop = "8px";
        xpBarWrap.style.height = "10px";
        xpBarWrap.style.borderRadius = "999px";
        xpBarWrap.style.background = "rgba(180,160,255,0.14)";
        xpBarWrap.style.border = "1px solid rgba(180,160,255,0.14)";
        xpBarWrap.style.overflow = "hidden";

        const xpBar = document.createElement("div");
        xpBar.style.height = "100%";
        xpBar.style.width = `${progressPct}%`;
        xpBar.style.background = "linear-gradient(90deg, rgba(97,176,255,0.95), rgba(180,160,255,0.95))";
        xpBar.style.boxShadow = "0 0 10px rgba(120,180,255,0.35)";

        xpTop.appendChild(xpLabel);
        xpTop.appendChild(xpValue);
        xpBarWrap.appendChild(xpBar);
        xpPanel.appendChild(xpTop);
        xpPanel.appendChild(xpBarWrap);

        const grid = document.createElement("div");
        grid.style.display = "grid";
        grid.style.gridTemplateColumns = "1fr 1fr";
        grid.style.gap = "8px";

        const rows = [
            [this.t("stats.highscore"), formatScore(stats.highscore)],
            [this.t("stats.playtime"), formatPlaytime(stats.playtime)],
            [this.t("stats.xp"), `${Number(progression.xp || 0)} / ${calculateRequiredXP(Math.max(1, Number(progression.level || 1)))}`],
            [this.t("stats.totalKills"), Number(stats.kills || 0).toLocaleString(this.languageManager.getLanguage())]
        ];

        rows.forEach(([label, value]) => {
            const item = document.createElement("div");
            item.style.padding = "10px";
            item.style.border = "1px solid rgba(180, 160, 255, 0.18)";
            item.style.borderRadius = "10px";
            item.style.background = "rgba(255,255,255,0.03)";

            const l = document.createElement("div");
            l.textContent = label;
            l.style.fontSize = "12px";
            l.style.color = "#bdb2df";
            l.style.marginBottom = "4px";

            const v = document.createElement("div");
            v.textContent = value;
            v.style.fontSize = "15px";
            v.style.fontWeight = "800";
            v.style.color = "#eaf6ff";

            item.appendChild(l);
            item.appendChild(v);
            grid.appendChild(item);
        });

        const actions = document.createElement("div");
        actions.style.display = "flex";
        actions.style.gap = "10px";
        actions.style.marginTop = "14px";
        actions.style.flexWrap = "wrap";

        const mkBtn = (label, onClick, bg, border) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = label;
            btn.style.flex = "1";
            btn.style.padding = "10px 12px";
            btn.style.borderRadius = "10px";
            btn.style.border = border;
            btn.style.background = bg;
            btn.style.color = "#eaf6ff";
            btn.style.fontWeight = "700";
            btn.style.cursor = "pointer";
            btn.addEventListener("click", onClick);
            return btn;
        };

        const discordBtn = mkBtn(
            "Discord",
            () => document.getElementById("discord-button")?.click(),
            "rgba(88, 101, 242, 0.28)",
            "1px solid rgba(120, 130, 255, 0.45)"
        );
        const shopBtn = mkBtn(
            "Shop",
            () => document.getElementById("shop-button")?.click(),
            "rgba(46, 204, 113, 0.22)",
            "1px solid rgba(66, 220, 126, 0.4)"
        );
        const hudEditBtn = mkBtn(
            "Editar HUD",
            () => {
                this.showMyProfilePanel(false);
                this.startHudEditSession();
            },
            "rgba(96, 234, 255, 0.14)",
            "1px solid rgba(96, 234, 255, 0.35)"
        );

        const footer = document.createElement("div");
        footer.style.display = "flex";
        footer.style.justifyContent = "flex-end";
        footer.style.marginTop = "12px";

        const closeFooter = mkBtn(
            "Close",
            () => this.showMyProfilePanel(false),
            "rgba(180, 160, 255, 0.12)",
            "1px solid rgba(180, 160, 255, 0.25)"
        );
        closeFooter.style.flex = "0 0 auto";
        closeFooter.style.minWidth = "110px";

        actions.appendChild(discordBtn);
        actions.appendChild(shopBtn);
        actions.appendChild(hudEditBtn);

        // Safety cleanup for stale cached builds/UI: remove any legacy "Config" button if present.
        Array.from(actions.querySelectorAll("button")).forEach((btn) => {
            if ((btn.textContent || "").trim().toLowerCase() === "config") {
                btn.remove();
            }
        });
        footer.appendChild(closeFooter);

        overlay.addEventListener("click", (event) => {
            if (event.target === overlay) this.showMyProfilePanel(false);
        });

        card.appendChild(header);
        card.appendChild(subtitle);
        card.appendChild(xpPanel);
        card.appendChild(grid);
        card.appendChild(actions);
        card.appendChild(footer);
        overlay.appendChild(card);

        document.body.appendChild(overlay);
        this.profilePanelElement = overlay;
    }

    getNeutralSkinPreviewDataUrl() {
        const nonSkinPalette = [
            "#60eaff", "#c0d7f6", "#61b0ff", "#ae97f6", "#61ffb0",
            "#a6ff60", "#a1cd84", "#3fc6a8", "#fff070", "#ffb061",
            "#d88166", "#ff794f", "#ff605f", "#f697b0", "#ff6ef1"
        ];
        const storedIndex = Number(localStorage.getItem("defaultColorIndex")) || 0;
        const safeIndex = Math.max(0, Math.min(nonSkinPalette.length - 1, storedIndex));
        const neutralColor = nonSkinPalette[safeIndex];

        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <radialGradient id="g" cx="35%" cy="30%" r="75%">
      <stop offset="0%" stop-color="${neutralColor}"/>
      <stop offset="72%" stop-color="${neutralColor}"/>
      <stop offset="100%" stop-color="#2f3444"/>
    </radialGradient>
  </defs>
  <circle cx="64" cy="64" r="60" fill="url(#g)" stroke="#7f8799" stroke-width="4"/>
  <circle cx="64" cy="64" r="22" fill="none" stroke="#dbe4ff" stroke-width="5" opacity="0.9"/>
  <circle cx="64" cy="64" r="8" fill="#dbe4ff" opacity="0.95"/>
</svg>`;
        return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    }

    getDefaultPaletteColor() {
        const nonSkinPalette = this.getNonSkinPalette();
        const storedIndex = Number(localStorage.getItem("defaultColorIndex")) || 0;
        const safeIndex = Math.max(0, Math.min(nonSkinPalette.length - 1, storedIndex));
        return nonSkinPalette[safeIndex];
    }

    getNonSkinPalette() {
        return [
            "#60eaff", "#c0d7f6", "#61b0ff", "#ae97f6", "#61ffb0",
            "#a6ff60", "#a1cd84", "#3fc6a8", "#fff070", "#ffb061",
            "#d88166", "#ff794f", "#ff605f", "#f697b0", "#ff6ef1"
        ];
    }

    getNearestPaletteIndex(hexColor) {
        if (!hexColor || typeof hexColor !== "string") return 0;
        const normalized = /^#[0-9a-fA-F]{6}$/.test(hexColor) ? hexColor : null;
        if (!normalized) return 0;

        const toRgb = (hex) => ({
            r: parseInt(hex.slice(1, 3), 16),
            g: parseInt(hex.slice(3, 5), 16),
            b: parseInt(hex.slice(5, 7), 16),
        });

        const target = toRgb(normalized);
        const palette = this.getNonSkinPalette();

        let bestIndex = 0;
        let bestDistance = Infinity;

        for (let i = 0; i < palette.length; i++) {
            const p = toRgb(palette[i]);
            const dr = target.r - p.r;
            const dg = target.g - p.g;
            const db = target.b - p.b;
            const distance = dr * dr + dg * dg + db * db;
            if (distance < bestDistance) {
                bestDistance = distance;
                bestIndex = i;
            }
        }

        return bestIndex;
    }

    async updateToolbarAccentForSkin(currentSkin) {
        let accent = this.getDefaultPaletteColor();

        if (currentSkin && currentSkin.name && currentSkin.name !== "Default") {
            try {
                const mapped = this.getMappedSkinAccent(currentSkin.name);
                if (mapped) {
                    accent = mapped;
                }
                if (!mapped) {
                    let cached = null;

                    // 1) Prefer numeric ID path (works for default/veteran/premium and Supabase IDs).
                    const numericId = Number(currentSkin.numericId ?? currentSkin.id);
                    if (Number.isFinite(numericId) && numericId > 0) {
                        cached = await SkinCache.getSkinById(numericId);
                    }

                    // 2) Fallback to name lookup (mainly Supabase skins by name).
                    if (!cached?.image && currentSkin.name) {
                        cached = await SkinCache.getSkinByName(currentSkin.name);
                    }

                    // 3) Final fallback: deterministic accent by skin name, so it never snaps to blue.
                    if (cached?.image) {
                        const extracted = this.extractDominantColorFromImage(cached.image);
                        if (extracted) {
                            accent = extracted;
                        } else {
                            accent = this.getHashedFallbackAccent(currentSkin.name);
                        }
                    } else {
                        accent = this.getHashedFallbackAccent(currentSkin.name);
                    }
                }
            } catch (error) {
                console.warn("Failed to derive accent color from skin image:", error);
                accent = this.getHashedFallbackAccent(currentSkin.name);
            }
        }

        // Always quantize to server palette so toolbar and placed entities stay identical.
        const resolved = this.applyServerPaletteColor(accent);
        localStorage.setItem("toolbarAccentColor", resolved);
        if (this.core?.toolbar) {
            this.core.toolbar.changeColor(resolved);
        }
    }

    applyServerPaletteColor(accent) {
        const palette = this.getNonSkinPalette();
        const nearest = this.getNearestPaletteIndex(accent);
        const safeIndex = Math.max(0, Math.min(palette.length - 1, nearest));
        const resolved = palette[safeIndex] || this.getDefaultPaletteColor();

        localStorage.setItem("defaultColorIndex", String(safeIndex));

        // Keep local prediction color aligned with server palette before first snapshots arrive.
        if (this.core?.gameManager?.player) {
            this.core.gameManager.player.color = resolved;
        }

        return resolved;
    }

    normalizeSkinKey(name) {
        if (!name || typeof name !== "string") return "";
        return name
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "");
    }

    getMappedSkinAccent(name) {
        const key = this.normalizeSkinKey(name);
        if (!key) return null;

        const byName = {
            default: "#60eaff",
            alemanha: "#f2d23b",
            germany: "#f2d23b",
            arabiasaudita: "#2dbd4f",
            saudiarabia: "#2dbd4f",
            argentina: "#74c6ff",
            armenia: "#e45757",
            belgica: "#f0cd45",
            belgium: "#f0cd45",
            bola8: "#d9d9d9",
            eightball: "#d9d9d9",
            brazil: "#35b84f",
            brasil: "#35b84f",
            canada: "#ff5a66",
            catar: "#8d315a",
            qatar: "#8d315a",
            chile: "#4c67d9",
            china: "#ff4a57",
            coreiadosul: "#4c67d9",
            southkorea: "#4c67d9",
            eua: "#d94a57",
            usa: "#d94a57",
            franca: "#4c67d9",
            france: "#4c67d9",
            futebol: "#f2f2f2",
            football: "#f2f2f2",
            hamburger: "#d89045",
            hamburguer: "#d89045",
            iraque: "#43b855",
            iraq: "#43b855",
            irlanda: "#4ecf63",
            ireland: "#4ecf63",
            italia: "#4ecf63",
            italy: "#4ecf63",
            japao: "#f35a6a",
            japan: "#f35a6a",
            lituania: "#e8cd4b",
            lithuania: "#e8cd4b",
            luxemburgo: "#6ec7ff",
            luxembourg: "#6ec7ff",
            monaco: "#e25662",
            olho: "#83c157",
            eye: "#83c157",
            reinounido: "#5c6fe2",
            unitedkingdom: "#5c6fe2",
            uk: "#5c6fe2",
            russia: "#5f74e0",
            sucia: "#5f74e0",
            sweden: "#5f74e0",
            suica: "#f25c66",
            switzerland: "#f25c66",
            turquia: "#e44856",
            turkey: "#e44856",
            ucrania: "#5d84ff",
            ukraine: "#5d84ff",
            unicornio: "#ff8fcf",
            unicorn: "#ff8fcf",
            gd: "#cab6a4",
            ussr: "#d64b74",
            israel: "#4f7ddf",
            trump: "#f05b4f",
            putin: "#4f7ddf",
            fly: "#c68b5d",
            spider: "#ffe624",
            goldfish: "#34d6ff",
            jellyfish: "#d85df7",
            frog: "#68cb4d",
            wizard: "#4f7ddf",
            penguin: "#84b7f3",
            void: "#6f6677",
            ratking: "#a4815f",
        };

        return byName[key] || null;
    }

    getHashedFallbackAccent(name) {
        const palette = [
            "#43c044", "#ffd338", "#f85b5b", "#4bb6ff", "#9d7dff",
            "#ff8f3d", "#38d9c1", "#ff6ac1", "#8fd14f", "#d18d4a"
        ];
        if (!name || typeof name !== "string") {
            return this.getDefaultPaletteColor();
        }
        let hash = 0;
        for (let i = 0; i < name.length; i++) {
            hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
        }
        return palette[hash % palette.length];
    }

    extractDominantColorFromImage(image) {
        try {
            if (!image || !image.naturalWidth || !image.naturalHeight) return null;
            const size = 40;
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (!ctx) return null;

            ctx.drawImage(image, 0, 0, size, size);
            const data = ctx.getImageData(0, 0, size, size).data;
            const buckets = new Map();

            for (let i = 0; i < data.length; i += 4) {
                const alpha = data[i + 3];
                if (alpha < 100) continue;
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];

                const { s, v } = this.rgbToHsv(r, g, b);
                // Ignore gray-ish/washed pixels and almost black/white pixels.
                if (s < 0.22 || v < 0.18 || v > 0.97) continue;

                const qr = Math.round(r / 24) * 24;
                const qg = Math.round(g / 24) * 24;
                const qb = Math.round(b / 24) * 24;
                const key = `${qr},${qg},${qb}`;

                const weight = (0.35 + s * 0.9 + v * 0.25);
                buckets.set(key, (buckets.get(key) || 0) + weight);
            }

            if (!buckets.size) return null;

            let bestKey = null;
            let bestScore = -1;
            for (const [key, score] of buckets.entries()) {
                if (score > bestScore) {
                    bestScore = score;
                    bestKey = key;
                }
            }

            if (!bestKey) return null;
            const [r, g, b] = bestKey.split(",").map((n) => Number(n));
            const tuned = this.tuneAccentColor(r, g, b);

            return `#${[tuned.r, tuned.g, tuned.b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
        } catch {
            return null;
        }
    }

    rgbToHsv(r, g, b) {
        const rn = r / 255;
        const gn = g / 255;
        const bn = b / 255;
        const max = Math.max(rn, gn, bn);
        const min = Math.min(rn, gn, bn);
        const delta = max - min;

        let h = 0;
        const s = max === 0 ? 0 : delta / max;
        const v = max;

        if (delta !== 0) {
            if (max === rn) h = ((gn - bn) / delta) % 6;
            else if (max === gn) h = (bn - rn) / delta + 2;
            else h = (rn - gn) / delta + 4;
            h *= 60;
            if (h < 0) h += 360;
        }

        return { h, s, v };
    }

    hsvToRgb(h, s, v) {
        const c = v * s;
        const x = c * (1 - Math.abs((h / 60) % 2 - 1));
        const m = v - c;
        let rp = 0, gp = 0, bp = 0;

        if (h < 60) [rp, gp, bp] = [c, x, 0];
        else if (h < 120) [rp, gp, bp] = [x, c, 0];
        else if (h < 180) [rp, gp, bp] = [0, c, x];
        else if (h < 240) [rp, gp, bp] = [0, x, c];
        else if (h < 300) [rp, gp, bp] = [x, 0, c];
        else [rp, gp, bp] = [c, 0, x];

        return {
            r: Math.round((rp + m) * 255),
            g: Math.round((gp + m) * 255),
            b: Math.round((bp + m) * 255)
        };
    }

    tuneAccentColor(r, g, b) {
        const hsv = this.rgbToHsv(r, g, b);
        const tunedS = Math.max(0.45, hsv.s);
        const tunedV = Math.max(0.52, Math.min(0.9, hsv.v));
        return this.hsvToRgb(hsv.h, tunedS, tunedV);
    }

    async updateSkinCircle() {
        const circle = document.getElementById('skin-preview-circle');
        let img = document.getElementById('current-skin-img');
        let nameDisplay = document.getElementById('skin-name-display');
        const prevBtn = document.getElementById('skin-carousel-prev-menu');
        const nextBtn = document.getElementById('skin-carousel-next-menu');
        
        if (!circle) {
            return; // Elements not ready yet
        }

        // Self-heal preview structure in case another UI flow replaced circle.innerHTML.
        if (!img) {
            img = document.createElement('img');
            img.id = 'current-skin-img';
            img.alt = 'Skin';
            img.style.display = 'none';
            circle.appendChild(img);
        }
        if (!nameDisplay) {
            nameDisplay = document.createElement('p');
            nameDisplay.id = 'skin-name-display';
            nameDisplay.textContent = this.t("ui.default");
            circle.appendChild(nameDisplay);
        }
        
        const currentSkin = this.availableSkins[this.currentSkinIndex];
        const skinLabel = document.getElementById('menu-skin-label');
        if (skinLabel) {
            skinLabel.textContent = currentSkin?.name || 'Default';
        }
        
        if (currentSkin) {
            nameDisplay.textContent = '';
            nameDisplay.style.display = 'none';
            
            if (currentSkin.url) {
                img.src = currentSkin.url;
                img.style.display = 'block';
            } else if (currentSkin.name && currentSkin.name !== 'Default') {
                try {
                    const cached = await SkinCache.getSkinByName(currentSkin.name);
                    if (cached?.url) {
                        img.src = cached.url;
                        img.style.display = 'block';
                    } else if (cached?.image?.src) {
                        img.src = cached.image.src;
                        img.style.display = 'block';
                    } else {
                        img.style.display = 'none';
                    }
                } catch (error) {
                    console.warn('Failed to load skin preview image:', error);
                    img.style.display = 'none';
                }
            } else {
                // Default/no-skin must still show a neutral preview icon.
                if (!localStorage.getItem("defaultColorIndex")) {
                    localStorage.setItem("defaultColorIndex", "0");
                }
                img.src = this.getNeutralSkinPreviewDataUrl();
                img.style.display = 'block';
            }
        }
        
        // Keep nav buttons interactive; carousel is circular.
        if (prevBtn) prevBtn.disabled = false;
        if (nextBtn) nextBtn.disabled = false;
        
        // Update Use button state
        this.updateUseButton();
        this.bindSkinNavButtons();
    }
    
    updateUseButton() {
        const useBtn = document.getElementById('skin-use-button');
        if (!useBtn) return;

        // Auto-equip flow: keep button hidden.
        useBtn.style.display = 'none';

        const currentSkin = this.availableSkins[this.currentSkinIndex];
        const dbSelected = this.core?.networkManager?.userData?.selected_skin ?? null;
        const localSelected = localStorage.getItem('equippedSkinName') || '';
        const equippedName = dbSelected ?? localSelected;

        const currentName = currentSkin?.name === 'Default' ? '' : (currentSkin?.name || '');
        const isEquipped = currentName === equippedName;

        useBtn.textContent = isEquipped ? 'Equipped' : 'Use';
        useBtn.classList.toggle('selected', isEquipped);
        useBtn.disabled = isEquipped;
    }

    addSkinNavigationListeners() {
        this.bindSkinNavButtons();
    }

    async goPrevSkin(e) {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        const total = this.availableSkins.length;
        if (total <= 1) return;
        this.currentSkinIndex = (this.currentSkinIndex - 1 + total) % total;
        await this.selectCurrentSkin({ persistRemote: true, refreshLibrary: false });
    }

    async goNextSkin(e) {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        const total = this.availableSkins.length;
        if (total <= 1) return;
        this.currentSkinIndex = (this.currentSkinIndex + 1) % total;
        await this.selectCurrentSkin({ persistRemote: true, refreshLibrary: false });
    }

    async goRandomSkin(e) {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        const total = this.availableSkins.length;
        if (total <= 1) return;
        const minIndex = 1; // never roll the plain Default skin
        let next = this.currentSkinIndex;
        while (next === this.currentSkinIndex && total > 2) {
            next = Math.floor(Math.random() * (total - minIndex)) + minIndex;
        }
        this.currentSkinIndex = next;
        await this.selectCurrentSkin({ persistRemote: true, refreshLibrary: false });
    }

    bindSkinNavButtons() {
        const prevBtn = document.getElementById('skin-carousel-prev-menu');
        const nextBtn = document.getElementById('skin-carousel-next-menu');

        if (prevBtn && !prevBtn.dataset.boundNav) {
            prevBtn.addEventListener('click', (e) => this.goPrevSkin(e));
            prevBtn.dataset.boundNav = '1';
        }

        if (nextBtn && !nextBtn.dataset.boundNav) {
            nextBtn.addEventListener('click', (e) => this.goNextSkin(e));
            nextBtn.dataset.boundNav = '1';
        }

        const randomBtn = document.getElementById('skin-random-menu');
        if (randomBtn && !randomBtn.dataset.boundNav) {
            randomBtn.addEventListener('click', (e) => this.goRandomSkin(e));
            randomBtn.dataset.boundNav = '1';
        }
    }

    applySelectedSkinToLocalPlayer(currentSkin) {
        const player = this.core?.gameManager?.player;
        if (!player) return;

        if (!currentSkin || currentSkin.name === 'Default') {
            player.skinID = null;
            player.skin = null;
            player.skinLoaded = false;
            return;
        }

        player.skinID = currentSkin.name;
        player.skinLoadAttempts = 0;
        player._loadSkin(currentSkin.name);
    }
    
    addSkinUseButtonListener() {
        const useBtn = document.getElementById('skin-use-button');
        if (useBtn) {
            useBtn.addEventListener('click', () => {
                this.selectCurrentSkin();
            });
        }
    }
    
    async selectCurrentSkin(options = {}) {
        const { persistRemote = true, refreshLibrary = true } = options;
        const currentSkin = this.availableSkins[this.currentSkinIndex];
        if (!currentSkin) return;
        const networkManager = this.core && this.core.networkManager;
        
        const skinName = currentSkin.name === 'Default' ? null : currentSkin.name;
        const rawSkinNumeric = currentSkin.numericId ?? currentSkin.id ?? 0;
        const skinNumeric = Number(rawSkinNumeric) || 0;

        // Save to localStorage (name for DB/UI, numeric for network byte)
        localStorage.setItem('equippedSkin', skinNumeric);
        localStorage.setItem('equippedSkinName', skinName || '');
        
        console.log('Skin equipped:', skinName);

        // Update UI immediately
        this.updateSkinCircle();
        this.updateUseButton();
        this.updateAccount();
        this.applySelectedSkinToLocalPlayer(currentSkin);
        await this.updateToolbarAccentForSkin(currentSkin);
        
        // If logged in, save to database
        const isLoggedIn = Boolean(networkManager && networkManager.loggedIn);
        const userId = networkManager ? networkManager.userId : null;
        
        if (persistRemote && isLoggedIn && userId) {
            if (this.skinPersistTimeout) {
                clearTimeout(this.skinPersistTimeout);
            }
            this.skinPersistTimeout = setTimeout(async () => {
                try {
                    await updateSelectedSkin(userId, skinName);
                    console.log('Skin saved to database');
                    if (networkManager && networkManager.userData) {
                        networkManager.userData.selected_skin = skinName;
                        if (networkManager.userData.skins) {
                            networkManager.userData.skins.equipped = skinNumeric;
                        }
                    }
                } catch (error) {
                    console.error('Error saving skin to database:', error);
                }
            }, 250);
        }
        
        // Update library if open
        if (refreshLibrary) {
            this.populateSkinLibrary();
        }
    }
    
    addSkinCircleClickListener() {
        const circle = document.getElementById('skin-preview-circle');
        if (circle) {
            circle.addEventListener('click', () => {
                // Populate skins before showing dialog
                this.populateSkinLibrary();
                this.showSkinLibraryDialog(true);
                document.querySelector('#skin-grid-container .skin-item.equipped')?.scrollIntoView({ block: 'nearest' });
            });
        }
    }
    
    // The file names of the skins are not nice labels ("Franca", "ussia", "skin_01_cyberpunk"):
    // show proper names. Note: the file "Russia" actually holds the Greek flag and "ussia" the Russian one.
    prettySkinName (name) {
        const map = {
            "Default": "Padrão", "Alemanha": "Alemanha", "Arabia saudita": "Arábia Saudita", "Argentina": "Argentina",
            "Armenia": "Armênia", "Belgica": "Bélgica", "Bola 8": "Bola 8", "Brazil": "Brasil", "Canada": "Canadá",
            "Catar": "Catar", "Chile": "Chile", "China": "China", "Coreia do Sul": "Coreia do Sul", "Emoji": "Emoji",
            "Eua": "EUA", "Franca": "França", "Futebol": "Futebol", "Hamburguer": "Hambúrguer", "Iraque": "Iraque",
            "Irlanda": "Irlanda", "Italia": "Itália", "Japao": "Japão", "lituania": "Lituânia", "Luxemburgo": "Luxemburgo",
            "Monaco": "Mônaco", "Olho": "Olho", "Reino Unido": "Reino Unido", "Russia": "Grécia", "ussia": "Rússia",
            "Suecia": "Suécia", "Suica": "Suíça", "Turquia": "Turquia", "Ucrania": "Ucrânia", "Unicornio": "Unicórnio",
            "skin_01_cyberpunk": "Cyberpunk", "skin_10_samurai": "Samurai", "skin_13_mecha": "Mecha",
            "skin_20_shadow": "Sombra", "skin_40_mummy": "Múmia", "Hearth": "Boas-vindas", "Natal_01": "Gorro de Natal", "Natal_02": "Floco de Neve", "Natal_03": "Presente", "Natal_04": "Papai Noel Hex", "Carnaval_01": "Confete", "Carnaval_02": "Máscara", "Carnaval_03": "Samba", "Carnaval_04": "Rei Momo Hex", "Pascoa_01": "Ovo Colorido", "Pascoa_02": "Coelhinho", "Pascoa_03": "Cenoura", "Pascoa_04": "Coelho Dourado Hex", "Junina_01": "Bandeirinhas", "Junina_02": "Fogueira", "Junina_03": "Milho", "Junina_04": "Chapéu de Palha Hex", "Halloween_01": "Abóbora", "Halloween_02": "Teia", "Halloween_03": "Fantasminha", "Halloween_04": "Bruxa Hex", "Nivel_01": "Nv. 1 · Recruta", "Nivel_02": "Nv. 2 · Cadete", "Nivel_03": "Nv. 3 · Soldado", "Nivel_04": "Nv. 4 · Cabo", "Nivel_05": "Nv. 5 · Sargento", "Nivel_06": "Nv. 6 · Tenente", "Nivel_07": "Nv. 7 · Capitão", "Nivel_08": "Nv. 8 · Major", "Nivel_09": "Nv. 9 · Coronel", "Nivel_10": "Nv. 10 · General", "Nivel_11": "Nv. 11 · Quartzo", "Nivel_12": "Nv. 12 · Ametista", "Nivel_13": "Nv. 13 · Topázio", "Nivel_14": "Nv. 14 · Jade", "Nivel_15": "Nv. 15 · Opala", "Nivel_16": "Nv. 16 · Safira", "Nivel_17": "Nv. 17 · Rubi", "Nivel_18": "Nv. 18 · Esmeralda", "Nivel_19": "Nv. 19 · Turmalina", "Nivel_20": "Nv. 20 · Diamante", "Nivel_21": "Nv. 21 · Brasa", "Nivel_22": "Nv. 22 · Maré", "Nivel_23": "Nv. 23 · Brisa", "Nivel_24": "Nv. 24 · Relâmpago", "Nivel_25": "Nv. 25 · Geada", "Nivel_26": "Nv. 26 · Duna", "Nivel_27": "Nv. 27 · Raiz", "Nivel_28": "Nv. 28 · Orquídea", "Nivel_29": "Nv. 29 · Cometa", "Nivel_30": "Nv. 30 · Supernova", "Nivel_31": "Nv. 31 · Fênix", "Nivel_32": "Nv. 32 · Dragão", "Nivel_33": "Nv. 33 · Titã", "Nivel_34": "Nv. 34 · Quimera", "Nivel_35": "Nv. 35 · Hidra", "Nivel_36": "Nv. 36 · Leviatã", "Nivel_37": "Nv. 37 · Valquíria", "Nivel_38": "Nv. 38 · Oráculo", "Nivel_39": "Nv. 39 · Imortal", "Nivel_40": "Nv. 40 · Mestre Hex", "Mexico": "México", "Colombia": "Colômbia", "Bolivia": "Bolívia", "Polonia": "Polônia", "Finlandia": "Finlândia", "Austria": "Áustria", "India": "Índia", "Indonesia": "Indonésia", "Nigeria": "Nigéria", "Australia": "Austrália", "Nova_Zelandia": "Nova Zelândia", "Romenia": "Romênia", "Bulgaria": "Bulgária", "Costa_Rica": "Costa Rica"
        };
        const key = String(name || "");
        if (map[key]) return map[key];
        const cleaned = key.replace(/^skin_\d+_/i, "").replace(/[_-]+/g, " ").trim();
        return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : key;
    }

    // Reward skins (Assinante / Apoiador packs) the account owns go to the top of the list
    addPackSkins () {
        try {
            const unlocked = this.core?.networkManager?.userData?.skins?.unlocked;
            if (!Array.isArray(unlocked) || !Array.isArray(this.availableSkins)) return false;
            let added = false;
            let insertAt = Math.min(1, this.availableSkins.length);
            SkinCache.legendary.filter((sk) => sk.id >= 172 || this.isOwnerView() || this.levelSkinUnlocked(sk) || (sk.id >= 161 && unlocked.includes(sk.id))).forEach((sk) => {
                SkinCache.supabaseNameToId.set(sk.name, sk.id);
                if (this.availableSkins.some((a) => a.name === sk.name)) return;
                this.availableSkins.splice(insertAt++, 0, { name: sk.name, id: sk.id, numericId: sk.id, url: `./assets/skins/legendary/${sk.name}.webp`, pack: true });
                added = true;
            });
            return added;
        } catch (error) {
            return false;
        }
    }

    // Level rewards: level L unlocks skin id 16 + L
    getOwnLevel () {
        try {
            const nm = this.core?.networkManager;
            if (nm?.loggedIn) return Number(nm.userData?.progression?.level) || 1;
            return Number(getProgress().level) || 1;
        } catch (error) {
            return 1;
        }
    }

    // The game owner sees every skin unlocked (the server does not check skins, they are cosmetic)
    isOwnerView () {
        try { return Boolean(this.core?.networkManager?.isOwnerAccount?.()); } catch { return false; }
    }

    levelSkinUnlocked (skin) {
        const id = Number(skin?.id);
        if (this.isOwnerView() && id >= 17 && id <= 76) return true;
        if (id >= 57 && id <= 76) return Season.owns(id);
        return id >= 17 && id <= 56 && this.getOwnLevel() >= id - 16;
    }

    // Shows the "new skin" celebration when the level went up since the last time we looked
    checkLevelSkinReveal (level) {
        try {
            const nm = this.core?.networkManager;
            const key = `warhex_level_skin_seen_${nm?.loggedIn && nm.userId ? nm.userId : 'guest'}`;
            const stored = localStorage.getItem(key);
            localStorage.setItem(key, String(level));
            if (stored === null) return; // first visit: just remember, no celebration for old levels
            const before = Number(stored) || 0;
            if (level > before) setTimeout(() => this.showLevelSkinReveal(before, level), 1600);
        } catch (error) { /* storage blocked */ }
    }

    showLevelSkinReveal (fromLevel, toLevel) {
        const fresh = SkinCache.legendary.filter((sk) => sk.id >= 17 && sk.id <= 56 && sk.id - 16 > fromLevel && sk.id - 16 <= toLevel);
        if (!fresh.length) return;
        document.getElementById('level-skin-reveal')?.remove();
        const top = fresh[fresh.length - 1];
        const lvl = top.id - 16;
        const overlay = document.createElement('div');
        overlay.id = 'level-skin-reveal';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-live', 'polite');
        const milestone = lvl % 10 === 0;
        if (milestone) overlay.classList.add('milestone');
        for (let i = 0; i < 26; i++) {
            const bit = document.createElement('span');
            bit.className = 'lsr-confetti';
            bit.style.left = `${Math.round(Math.random() * 100)}%`;
            bit.style.animationDelay = `${(Math.random() * 1.2).toFixed(2)}s`;
            bit.style.animationDuration = `${(2.4 + Math.random() * 1.8).toFixed(2)}s`;
            bit.style.setProperty('--h', String(Math.floor(Math.random() * 360)));
            overlay.appendChild(bit);
        }
        const card = document.createElement('div');
        card.className = 'lsr-card';
        const title = document.createElement('div');
        title.className = 'lsr-title';
        title.textContent = this.t('levelSkin.title');
        const token = document.createElement('div');
        token.className = 'lsr-token';
        const img = document.createElement('img');
        img.alt = '';
        img.src = `./assets/skins/legendary/${top.name}.webp`;
        token.appendChild(img);
        const name = document.createElement('div');
        name.className = 'lsr-name';
        name.textContent = this.prettySkinName(top.name);
        const sub = document.createElement('div');
        sub.className = 'lsr-sub';
        sub.textContent = fresh.length > 1
            ? this.t('levelSkin.many', { n: fresh.length, level: toLevel })
            : this.t('levelSkin.one', { level: lvl });
        const actions = document.createElement('div');
        actions.className = 'lsr-actions';
        const view = document.createElement('button');
        view.type = 'button';
        view.textContent = this.t('levelSkin.view');
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'secondary';
        close.textContent = this.t('levelSkin.close');
        const dismiss = () => { overlay.classList.add('leaving'); setTimeout(() => overlay.remove(), 320); };
        view.onclick = () => { dismiss(); this.populateSkinLibrary?.(); this.showSkinLibraryDialog(true); };
        close.onclick = dismiss;
        overlay.addEventListener('click', (ev) => { if (ev.target === overlay) dismiss(); });
        actions.append(view, close);
        card.append(title, token, name, sub, actions);
        overlay.appendChild(card);
        document.body.appendChild(overlay);
        try { this.feedback.play('levelup'); } catch (error) { /* sound is optional */ }
        setTimeout(() => { if (overlay.isConnected) dismiss(); }, 12000);
    }

    // Tab of a skin in "Your Skins": flags, special (packs / hidden) or everything else
    skinCategory (skin) {
        const id = Number(skin?.numericId ?? skin?.id);
        if (Number.isFinite(id) && id >= 172 && id < 200) return 'flags';
        if (SkinCache.localFlagNames.has(skin?.name) || skin?.name === 'Arabia saudita') return 'flags';
        if (Number.isFinite(id) && id >= 17 && id <= 56) return 'levels';
        if (Number.isFinite(id) && id >= 57 && id <= 76) return 'special';
        if (skin?.pack || (Number.isFinite(id) && id >= 151 && id <= 171)) return 'special';
        return 'other';
    }

    populateSkinLibrary() {
        this.addPackSkins();
        const container = document.getElementById('skin-grid-container');
        if (!container) {
            console.warn('Skin grid container not found');
            return; // Container not ready yet
        }
        
        console.log('Populating skin library with', this.availableSkins.length, 'skins');
        
        container.innerHTML = '';

        let currentEquippedName = localStorage.getItem('equippedSkinName') || '';

        const makePlaceholder = (name) => {
            const placeholder = document.createElement('div');
            placeholder.classList.add('skin-placeholder');
            placeholder.setAttribute('aria-hidden', 'true');
            placeholder.textContent = name === 'Default'
                ? ''
                : name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
            return placeholder;
        };

        this.availableSkins.forEach((skin, index) => {
            if (!skin || !skin.name) return;
            const skinCard = document.createElement('button');
            skinCard.type = 'button';
            skinCard.classList.add('skin-item');
            const shownName = this.prettySkinName(skin.name);
            skinCard.title = shownName;
            skinCard.dataset.cat = this.skinCategory(skin);
            skinCard.dataset.name = `${shownName} ${skin.name}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

            const isEquipped = (skin.name === 'Default' && (!currentEquippedName || currentEquippedName === '')) ||
                               (skin.name === currentEquippedName);

            if (isEquipped) {
                skinCard.classList.add('equipped');
                skinCard.setAttribute('aria-pressed', 'true');
            }

            const token = document.createElement('div');
            token.classList.add('skin-token');
            if (skin.url) {
                const img = document.createElement('img');
                img.src = skin.url;
                img.alt = '';
                img.loading = 'lazy';
                // Broken or expired image URLs fall back to initials instead of an empty card
                img.addEventListener('error', () => img.replaceWith(makePlaceholder(skin.name)), { once: true });
                token.appendChild(img);
            } else {
                token.appendChild(makePlaceholder(skin.name));
            }
            skinCard.appendChild(token);

            const label = document.createElement('span');
            label.classList.add('skin-label');
            label.textContent = shownName;
            skinCard.appendChild(label);

            if (isEquipped) {
                const badge = document.createElement('span');
                badge.classList.add('skin-equipped-badge');
                badge.textContent = this.t("ui.equipped");
                skinCard.appendChild(badge);
            }

            skinCard.addEventListener('click', async () => {
                this.currentSkinIndex = index;
                this.updateSkinCircle();
                await this.selectCurrentSkin();
                this.showSkinLibraryDialog(false); // Close dialog after selection
            });

            container.appendChild(skinCard);
        });

        const emptyState = document.createElement('p');
        emptyState.classList.add('skin-empty');
        emptyState.textContent = this.t("ui.noSkinMatch");
        emptyState.hidden = true;
        container.appendChild(emptyState);

        const countEl = document.getElementById('skin-library-count');
        const searchEl = document.getElementById('skin-library-search');
        const cards = Array.from(container.querySelectorAll('.skin-item'));
        const tabs = [['all', 'ui.skinTabAll'], ['flags', 'ui.skinTabFlags'], ['special', 'ui.skinTabSpecial'], ['levels', 'ui.skinTabLevels'], ['other', 'ui.skinTabOther']];
        let tabsEl = document.getElementById('skin-library-tabs');
        if (!tabsEl) {
            tabsEl = document.createElement('div');
            tabsEl.id = 'skin-library-tabs';
            tabsEl.setAttribute('role', 'tablist');
            container.parentNode.insertBefore(tabsEl, container);
        }
        if (!this.skinTab) this.skinTab = 'all';
        const applyFilter = () => {
            const query = (searchEl?.value || '').trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
            let visible = 0;
            cards.forEach(card => {
                const match = (!query || card.dataset.name.includes(query)) && (this.skinTab === 'all' || card.dataset.cat === this.skinTab);
                card.hidden = !match;
                if (match) visible++;
            });
            emptyState.hidden = visible > 0;
            if (countEl) {
                countEl.textContent = (query || this.skinTab !== 'all') ? `${visible} of ${cards.length}` : `${cards.length} skins`;
            }
        };
        const renderTabs = () => {
            tabsEl.innerHTML = '';
            tabs.forEach(([key, label]) => {
                const count = key === 'all' ? cards.length : cards.filter((c) => c.dataset.cat === key).length;
                if (key !== 'all' && count === 0) return;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'skin-tab' + (this.skinTab === key ? ' active' : '');
                btn.setAttribute('role', 'tab');
                btn.setAttribute('aria-selected', this.skinTab === key ? 'true' : 'false');
                btn.textContent = `${this.t(label)} (${count})`;
                btn.onclick = () => { this.skinTab = key; renderTabs(); applyFilter(); };
                tabsEl.appendChild(btn);
            });
        };
        if (this.skinTab !== 'all' && !cards.some((c) => c.dataset.cat === this.skinTab)) this.skinTab = 'all';
        renderTabs();
        if (searchEl) {
            searchEl.oninput = applyFilter;
        }
        applyFilter();
    }


    populateThemeSelect () {
        if (!this.DOM.settings.themeSelect) return;

        // Clear existing options
        this.DOM.settings.themeSelect.innerHTML = "";

        // Populate the dropdown with available themes
        Object.keys(this.core.themeManager.themeProperties).forEach(themeKey => {
            const option = document.createElement("option");
            option.value = themeKey;
            option.textContent = themeKey.charAt(0).toUpperCase() + themeKey.slice(1);
            this.DOM.settings.themeSelect.appendChild(option);
        });

        // Set the saved theme as selected
        if (this.theme) {
            this.DOM.settings.themeSelect.value = this.theme;
        }
    }

    animatePreview (previewCanvas, renderable, options = {}) {
        const context = previewCanvas.getContext("2d");
        let animationFrameId; // Store the animation frame ID
        const parsedScale = Number(options?.scale);
        const scale = Number.isFinite(parsedScale) ? Math.max(0.1, Math.min(2, parsedScale)) : 0.8;
        const parsedRotationSpeed = Number(options?.rotationSpeed);
        const rotationSpeed = Number.isFinite(parsedRotationSpeed) ? parsedRotationSpeed : 0.001;
        let lastTime = 0; // Initialize lastTime to 0

        renderable.rotationAngle = this.upgradePreviewRotation; // Initialize rotation angle for the building

        const renderFrame = (deltaTime) => {
            // Update rotation angle using deltaTime
            if (rotationSpeed !== 0) {
                this.upgradePreviewRotation += rotationSpeed;
            }
            renderable.rotationAngle = this.upgradePreviewRotation;

            // Clear the previous frame
            context.clearRect(0, 0, previewCanvas.width, previewCanvas.height);

            // Save the current context state
            context.save();
            context.lineJoin = "round";
            context.lineCap = "round";
            // Translate context to the center of the canvas
            context.translate(previewCanvas.width / 2, previewCanvas.height / 2);

            // Rotate the context
            context.rotate(this.upgradePreviewRotation);

            // Apply the scale
            context.scale(scale, scale);

            // Translate context back to the top-left corner
            context.translate(-previewCanvas.width / 2, -previewCanvas.height / 2);

            // Render the building
            renderable.render(context, { x: -previewCanvas.width / 2, y: -previewCanvas.height / 2 }, deltaTime);

            // Restore the original context state
            context.restore();

            if (renderable?.previewBadge === "spotter-blocked") {
                // Draw badge in fixed canvas coordinates so it is always visible.
                context.save();
                const cx = previewCanvas.width - 18;
                const cy = 18;

                context.fillStyle = "#555555";
                context.strokeStyle = "#3d3d3d";
                context.lineWidth = 2;
                context.beginPath();
                context.arc(cx, cy, 7, 0, Math.PI * 2);
                context.fill();
                context.stroke();
                context.closePath();

                context.strokeStyle = "#ff2d2d";
                context.lineWidth = 3;
                context.beginPath();
                context.moveTo(cx - 6, cy - 6);
                context.lineTo(cx + 6, cy + 6);
                context.moveTo(cx + 6, cy - 6);
                context.lineTo(cx - 6, cy + 6);
                context.stroke();
                context.closePath();
                context.restore();
            }
        };

        const animate = (currentTime) => {
            // Calculate deltaTime (time difference between frames)
            const deltaTime = currentTime - lastTime;
            lastTime = currentTime;
            renderFrame(deltaTime);
            // Request the next frame
            animationFrameId = requestAnimationFrame(animate);
        };

        // Static preview mode (no spinning) for better readability in compact keybind lists.
        if (rotationSpeed === 0) {
            renderFrame(16);
            previewCanvas.stopAnimation = () => {};
            return;
        }

        // Start animated mode
        animate(0); // Start with currentTime as 0

        // Method to stop the animation
        previewCanvas.stopAnimation = () => {
            if (animationFrameId) {
                cancelAnimationFrame(animationFrameId);
                animationFrameId = null;
            }
        };
    }

    createCloakingPreviewRenderable (baseRenderable) {
        return {
            previewBadge: "spotter-blocked",
            render: (context, camera, deltaTime) => {
                baseRenderable.render(context, camera, deltaTime);
            }
        };
    }

    createRepairPreviewRenderable () {
        let time = 0;
        return {
            render: (context, camera, deltaTime = 16) => {
                time += deltaTime;
                const t = time * 0.004;
                const cx = 40;
                const cy = 40;
                const pulse = 0.5 + (Math.sin(t * 2.2) * 0.5);

                // Back glow
                const glow = context.createRadialGradient(cx, cy, 8, cx, cy, 34);
                glow.addColorStop(0, "rgba(180, 160, 255, 0.24)");
                glow.addColorStop(1, "rgba(180, 160, 255, 0)");
                context.fillStyle = glow;
                context.beginPath();
                context.arc(cx, cy, 34, 0, Math.PI * 2);
                context.fill();

                // Core base plate (symbolizing headquarters)
                context.fillStyle = "rgba(40, 22, 72, 0.95)";
                context.strokeStyle = "rgba(180, 160, 255, 0.45)";
                context.lineWidth = 2;
                context.beginPath();
                for (let i = 0; i < 6; i++) {
                    const a = (-Math.PI / 2) + (i * Math.PI / 3);
                    const x = cx + Math.cos(a) * 17;
                    const y = cy + Math.sin(a) * 17;
                    if (i === 0) context.moveTo(x, y);
                    else context.lineTo(x, y);
                }
                context.closePath();
                context.fill();
                context.stroke();

                // Repair ring pulse
                context.strokeStyle = `rgba(110, 255, 182, ${0.22 + pulse * 0.38})`;
                context.lineWidth = 3;
                context.beginPath();
                context.arc(cx, cy, 22 + (pulse * 2.5), 0, Math.PI * 2);
                context.stroke();

                // Plus sign (repair/restore)
                context.strokeStyle = "rgba(160, 255, 214, 0.95)";
                context.lineWidth = 4;
                context.beginPath();
                context.moveTo(cx - 6, cy);
                context.lineTo(cx + 6, cy);
                context.moveTo(cx, cy - 6);
                context.lineTo(cx, cy + 6);
                context.stroke();

                // Small orbiting spark
                const sa = t * 1.8;
                const sx = cx + Math.cos(sa) * 24;
                const sy = cy + Math.sin(sa) * 24;
                context.fillStyle = "rgba(213, 255, 239, 0.95)";
                context.beginPath();
                context.arc(sx, sy, 2.2, 0, Math.PI * 2);
                context.fill();
            }
        };
    }

    createRelocateBasePreviewRenderable () {
        let time = 0;
        return {
            render: (context, camera, deltaTime = 16) => {
                time += deltaTime;
                const t = time * 0.0035;
                const pulse = 0.5 + (Math.sin(t * 2) * 0.5);

                const drawHex = (x, y, r, fill, stroke, alpha = 1) => {
                    context.save();
                    context.globalAlpha = alpha;
                    context.fillStyle = fill;
                    context.strokeStyle = stroke;
                    context.lineWidth = 2;
                    context.beginPath();
                    for (let i = 0; i < 6; i++) {
                        const a = (-Math.PI / 2) + (i * Math.PI / 3);
                        const px = x + Math.cos(a) * r;
                        const py = y + Math.sin(a) * r;
                        if (i === 0) context.moveTo(px, py);
                        else context.lineTo(px, py);
                    }
                    context.closePath();
                    context.fill();
                    context.stroke();
                    context.restore();
                };

                // Origin / destination pads
                drawHex(26, 48, 11, "rgba(38, 22, 68, 0.95)", "rgba(180,160,255,0.35)", 0.7);
                drawHex(54, 31, 11, "rgba(46, 28, 86, 0.95)", "rgba(180,160,255,0.6)", 1);

                // Curved trajectory
                context.strokeStyle = "rgba(180, 160, 255, 0.55)";
                context.lineWidth = 2;
                context.setLineDash([4, 4]);
                context.beginPath();
                context.moveTo(29, 43);
                context.quadraticCurveTo(40, 17, 50, 34);
                context.stroke();
                context.setLineDash([]);

                // Moving relocation pulse along the curve
                const p = (t % 1);
                const x = (1 - p) * (1 - p) * 29 + 2 * (1 - p) * p * 40 + p * p * 50;
                const y = (1 - p) * (1 - p) * 43 + 2 * (1 - p) * p * 17 + p * p * 34;
                context.fillStyle = "rgba(207, 197, 255, 0.95)";
                context.beginPath();
                context.arc(x, y, 2 + (pulse * 0.8), 0, Math.PI * 2);
                context.fill();

                // Arrow head near destination
                context.strokeStyle = "rgba(180, 160, 255, 0.9)";
                context.lineWidth = 2.5;
                context.beginPath();
                context.moveTo(46, 26);
                context.lineTo(55, 30);
                context.lineTo(49, 38);
                context.stroke();
            }
        };
    }

    showCoreUpgrades (onUpgradeSelect) {
        // Inline helper to fetch available upgrades based on type
        const getAvailableUpgrades = () => {
            //! Get available upgrades for the core from constants.js

            // Test data for available upgrades
            const options = [
                {
                    name: "Commander",
                    description: "Powerful unit, you can only have 1",
                    cost: 1500,
                    unitType: UnitTypes.COMMANDER
                },
                {
                    name: "Repair",
                    description: "Repair your base and restore health. Costs 5 kills.",
                    cost: 5,
                    currency: "points",
                    unitType: null // No unit type associated
                },
                {
                    name: "Relocate Base",
                    description: "Move your whole base to an empty slot.",
                    cost: 4000 + 1000 * Math.min(8, Number(this.core.gameManager.resources.relocateCount) || 0),
                    unitType: null
                },
            ];

            // Filter options based on the gameManager"s state
            return options.filter(option => {
                if (option.unitType === UnitTypes.COMMANDER) {
                    return !this.core.gameManager.hasCommander;
                }
                return true; // Include other options
            });
        };


        // Inline helper to create and append upgrade items to the list
        const createUpgradeItem = (upgradeInfo, index) => {
            const upgradeItem = document.createElement("div");
            upgradeItem.classList.add("upgrade-item");
            upgradeItem.dataset.upgradeName = String(upgradeInfo?.name || "");
            if (upgradeInfo?.name === "Repair") {
                // Prevent accidental 6000-power spend from hotkeys.
                upgradeItem.dataset.clickOnly = "1";
            }

            const preview = document.createElement("canvas");
            preview.classList.add("preview");
            preview.width = 80;
            preview.height = 80;

            let renderable;
            if (upgradeInfo.unitType) {
                const UnitClass = UnitManager.getUnitClassByType(upgradeInfo.unitType);
                renderable = new UnitClass(this.core.gameManager.player.color, { x: 0, y: 0 }, 0);
            } else if (upgradeInfo.name === "Repair") {
                renderable = this.createRepairPreviewRenderable();
            } else if (upgradeInfo.name === "Relocate Base") {
                renderable = this.createRelocateBasePreviewRenderable();
            }

            if (renderable) {
                this.animatePreview(preview, renderable);
            }

            const description = document.createElement("div");
            description.classList.add("description");

            // name stays the internal id (used by click handlers); labels are translated
            const hqKey = { Commander: "commander", Repair: "repair", "Relocate Base": "relocate" }[upgradeInfo.name];
            const title = hqKey ? this.t(`hq.${hqKey}.name`) : upgradeInfo.name;
            const text = hqKey ? this.t(`hq.${hqKey}.desc`) : upgradeInfo.description;
            description.innerHTML = `
                <p class="header"></p>
                <p class="text"></p>
                <p class="cost"></p>
            `;
            description.querySelector(".header").textContent = title;
            description.querySelector(".text").textContent = text;
            this.upgradeCostElements.push({ cost: upgradeInfo.cost, element: description.querySelector(".cost"), showMissing: true, currency: upgradeInfo.currency });

            upgradeItem.appendChild(preview);
            upgradeItem.appendChild(description);

            upgradeItem.addEventListener("click", () => {
                this.tutorialActionMarks.coreUpgradeAt = Date.now();
                if (String(upgradeInfo?.name || "").toLowerCase() === "commander") {
                    this.tutorialActionMarks.commanderBuyAt = Date.now();
                }
                onUpgradeSelect(upgradeInfo);
            });

            this.DOM.game.upgrades.list.appendChild(upgradeItem);

            this._updateCost();
        };

        // Inline helper to handle "no upgrades" or "coming soon" messages
        const handleEmptyUpgrades = (availableUpgrades) => {
            if (availableUpgrades.length === 0) {
                const noUpgradesItem = document.createElement("div");
                noUpgradesItem.classList.add("upgrade-item", "coming-soon");
                noUpgradesItem.innerHTML = "<p>No upgrades available</p>";
                this.DOM.game.upgrades.list.appendChild(noUpgradesItem);
            }
        };

        // Start processing
        const availableUpgrades = getAvailableUpgrades();

        // Set the building name in the header
        document.querySelector("#upgrade-container h1").textContent = this.t("ui.headquarters");

        // Stop and clear previous animations, then clear the upgrade list
        this.hideUpgrades();
        this.DOM.game.upgrades.list.innerHTML = "";
        this.DOM.game.upgrades.container.dataset.mode = "core";


        // Populate available upgrades
        availableUpgrades.forEach((upgradeInfo, index) => createUpgradeItem(upgradeInfo, index));

        // Handle cases with no or fewer upgrades than expected
        handleEmptyUpgrades(availableUpgrades);

        this.DOM.game.upgrades.destroyButton.style.display = "none";

        // Show the upgrade container
        this.DOM.game.upgrades.container.style.display = "flex";
    }

    showUpgrades (building, onUpgradeSelect, onDestroyClicked) {
        this.hideUpgrades(false);
        this.DOM.game.upgrades.list.innerHTML = "";
        this.DOM.game.upgrades.container.dataset.mode = "building";

        const oldDestroyAllButton = document.getElementById("upgrade-destroy-all-button");
        if (oldDestroyAllButton?.parentNode) {
            oldDestroyAllButton.parentNode.removeChild(oldDestroyAllButton);
        }

        // Set up destroy button
        this.DOM.game.upgrades.destroyButton.removeEventListener("click", this.destroyClickHandler);
        this.destroyClickHandler = () => {
            this.tutorialActionMarks.sellAt = Date.now();
            onDestroyClicked?.();
        };
        this.DOM.game.upgrades.destroyButton.addEventListener("click", this.destroyClickHandler);

        if (onUpgradeSelect === null) {
            // MULTIPLE BUILDING TYPES
            document.querySelector("#upgrade-container h1").textContent = this.t("game.multipleBuildings");
            
            let totalRefund = 0;
            building.buildings.forEach(b => {
                const buildingDetails = getBuildingDetails(b.type, b.variant);
                if (buildingDetails) {
                    totalRefund += Math.floor(buildingDetails.cost / 2);
                }
            });
            this.DOM.game.upgrades.destroyButton.innerHTML = `<p>${this.t("game.destroy")}</p><p class="refund-amount">+${totalRefund} Aura</p>`;
            this._clearUpgradeTabsElement();

            // Show a summary of the multiple selection: total count and counts per building type
            if (this.DOM.game.upgrades.list) {
                this.DOM.game.upgrades.list.innerHTML = "";

                const countsByType = new Map();
                building.buildings.forEach(b => {
                    const details = getBuildingDetails(b.type, b.variant);
                    const name = details ? details.name : (Object.keys(BuildingTypes).find(k => BuildingTypes[k] === b.type) || this.t("game.unknown"));
                    countsByType.set(name, (countsByType.get(name) || 0) + 1);
                });

                const summary = document.createElement("div");
                summary.classList.add("multiple-selection-summary");
                const totalEl = document.createElement("p");
                totalEl.classList.add("summary-total");
                totalEl.textContent = this.t("game.totalSelected", { count: building.count });
                summary.appendChild(totalEl);

                countsByType.forEach((count, name) => {
                    const line = document.createElement("p");
                    line.classList.add("summary-line");
                    line.textContent = `${name}: ${count}`;
                    summary.appendChild(line);
                });

                this.DOM.game.upgrades.list.appendChild(summary);
            }
        } else {
            // SINGLE BUILDING TYPE
            const isArmory = BuildingTypes.ARMORY === building.type;
            const isBarracks = BuildingTypes.BARRACKS === building.type;
            const keyUpgradeAllMode = String(this.getHudKeybind("upgradeAllMode", "y") || "y").toUpperCase();
            const allCount = Number.isFinite(Number(building?.allCount))
                ? Number(building.allCount)
                : Number(building.count || 0);
            const canBulkAcrossBase = !isArmory;

            const getAvailableUpgrades = () => {
                const purchasedVariants = building.purchasedUpgrades ? Array.from(building.purchasedUpgrades) : [];
                return getAvailableBuildingUpgrades(building.type, building.variant, purchasedVariants);
            };

            const attachNextEvolutionTooltip = (upgradeItem, upgradeInfo) => {
                if (typeof upgradeInfo?.variant !== "number") return;

                const details = getBuildingDetails(building.type, upgradeInfo.variant);
                if (!details) return;

                const nextVariants = Array.isArray(details.next) ? details.next : [];
                const nextNames = nextVariants
                    .map((variant) => getBuildingDetails(building.type, variant)?.name)
                    .filter(Boolean);

                const tooltip = document.createElement("div");
                tooltip.classList.add("upgrade-next-tooltip");

                if (nextNames.length > 0) {
                    tooltip.innerHTML = `<p class="title">Next Evolutions</p>`;

                    const list = document.createElement("div");
                    list.classList.add("next-upgrade-icon-list");

                    nextVariants.forEach((variant, idx) => {
                        const nextDetails = getBuildingDetails(building.type, variant);
                        if (!nextDetails) return;

                        const item = document.createElement("div");
                        item.classList.add("next-upgrade-icon-item");

                        const canvas = document.createElement("canvas");
                        canvas.width = 56;
                        canvas.height = 56;
                        canvas.classList.add("next-upgrade-icon-canvas");

                        try {
                            if (isArmory) {
                                const name = nextDetails.name || `Upgrade ${idx + 1}`;
                                canvas.dataset.fallbackLabel = name;
                            } else {
                                const BuildingClass = BuildingManager.getBuildingClassByType(building.type);
                                const renderable = new BuildingClass(building.color, { x: 0, y: 0 }, variant);
                                this.animatePreview(canvas, renderable);
                            }
                        } catch (error) {
                            canvas.dataset.fallbackLabel = nextDetails.name || `Upgrade ${idx + 1}`;
                        }

                        const label = document.createElement("p");
                        label.classList.add("next-upgrade-icon-label");
                        label.textContent = nextDetails.name || `Upgrade ${idx + 1}`;

                        if (canvas.dataset.fallbackLabel) {
                            const fallback = document.createElement("div");
                            fallback.classList.add("next-upgrade-icon-fallback");
                            fallback.textContent = "UP";
                            item.appendChild(fallback);
                        } else {
                            item.appendChild(canvas);
                        }

                        item.appendChild(label);
                        list.appendChild(item);
                    });

                    tooltip.appendChild(list);
                } else {
                    tooltip.innerHTML = `
                        <p class="title">Next Evolutions</p>
                        <p class="line muted">Max upgrade reached</p>
                    `;
                }

                upgradeItem.appendChild(tooltip);
            };

            const createUpgradeItem = (upgradeInfo, index) => {
                const upgradeItem = document.createElement("div");
                upgradeItem.classList.add("upgrade-item");

                const preview = document.createElement("canvas");
                preview.classList.add("preview");
                preview.width = 80;
                preview.height = 80;

                let renderable;
                if (isArmory) {
                    const unitType = upgradeInfo.unitType ?? this.selectedUpgradeTab;
                    const unitVariant = upgradeInfo.unitVariant ?? upgradeInfo.variant;
                    const UnitClass = UnitManager.getUnitClassByType(unitType);
                    const baseRenderable = new UnitClass(building.color, { x: 0, y: 0 }, unitVariant);
                    renderable = /cloaking device/i.test(upgradeInfo.name)
                        ? this.createCloakingPreviewRenderable(baseRenderable)
                        : baseRenderable;
                } else {
                    const BuildingClass = BuildingManager.getBuildingClassByType(building.type);
                    renderable = new BuildingClass(building.color, { x: 0, y: 0 }, upgradeInfo.variant);
                }

                if (renderable) {
                    this.animatePreview(preview, renderable);
                }

                const description = document.createElement("div");
                description.classList.add("description");
                description.style.cursor = "pointer";
                preview.style.cursor = "pointer";

                const hotkeyBinding = this.getUpgradeHotkeyBindingForItem(building.type, upgradeInfo, {
                    isArmory,
                    selectedUnitType: this.selectedUpgradeTab,
                    index
                });
                description.innerHTML = `
                    <p class="header">${upgradeInfo.name}</p>
                    <p class="text">${upgradeInfo.description}</p>
                    <p class="hotkey">[${hotkeyBinding.label}]</p>
                    <p class="cost">${upgradeInfo.cost} Power</p>
                `;
                this.upgradeCostElements.push({ cost: upgradeInfo.cost, element: description.querySelector(".cost") });

                upgradeItem.appendChild(preview);
                upgradeItem.appendChild(description);
                if (hotkeyBinding.upgradeId) {
                    upgradeItem.dataset.upgradeHotkeyId = hotkeyBinding.upgradeId;
                }
                if (hotkeyBinding.key) {
                    upgradeItem.dataset.upgradeHotkey = hotkeyBinding.key;
                } else {
                    delete upgradeItem.dataset.upgradeHotkey;
                }
                attachNextEvolutionTooltip(upgradeItem, upgradeInfo);

                const triggerUpgradeFromItem = () => {
                    this.tutorialActionMarks.buildingUpgradeAt = Date.now();
                    const baseCost = Number.isFinite(Number(upgradeInfo.baseCost))
                        ? Number(upgradeInfo.baseCost)
                        : (Number(upgradeInfo.cost) / Math.max(1, Number(building.count) || 1));
                    const upgradeAll = Boolean(this.upgradeBulkMode && canBulkAcrossBase);
                    const upgradeData = isArmory
                        ? {
                            unitType: upgradeInfo.unitType ?? this.selectedUpgradeTab,
                            unitVariant: upgradeInfo.unitVariant ?? upgradeInfo.variant,
                            buildingVariant: upgradeInfo.variant,
                            cost: upgradeInfo.cost,
                            baseCost,
                            upgradeAll
                        }
                        : { buildingVariant: upgradeInfo.variant, cost: upgradeInfo.cost, baseCost, upgradeAll };
                    onUpgradeSelect(upgradeData);
                };
                upgradeItem.addEventListener("click", triggerUpgradeFromItem);
                preview.addEventListener("click", (event) => {
                    event.stopPropagation();
                    triggerUpgradeFromItem();
                });
                description.addEventListener("click", (event) => {
                    event.stopPropagation();
                    triggerUpgradeFromItem();
                });

                this.DOM.game.upgrades.list.appendChild(upgradeItem);

                this._updateCost();
            };

            const handleEmptyUpgrades = (availableUpgrades) => {
                if (isArmory && availableUpgrades.length < 2) {
                    for (let i = 0; i < 2 - availableUpgrades.length; i++) {
                        const comingSoonItem = document.createElement("div");
                        comingSoonItem.classList.add("upgrade-item", "coming-soon");
                        comingSoonItem.innerHTML = "<p>In the lab - upgrades incoming!</p>";
                        this.DOM.game.upgrades.list.appendChild(comingSoonItem);
                    }
                } else if (availableUpgrades.length === 0) {
                    const noUpgradesItem = document.createElement("div");
                    noUpgradesItem.classList.add("upgrade-item", "coming-soon");
                    noUpgradesItem.innerHTML = "<p>No upgrades available</p>";
                    this.DOM.game.upgrades.list.appendChild(noUpgradesItem);
                }
            };

            const availableUpgrades = getAvailableUpgrades();
            const nonPluralizable = new Set(["Barracks"]);
            const buildingLabel = nonPluralizable.has(building.name)
                ? building.name
                : building.count === 1
                    ? building.name
                    : `${building.name}s`;

            document.querySelector("#upgrade-container h1").textContent =
                building.count > 1 ? `${buildingLabel} (${building.count})` : buildingLabel;

            if (isBarracks && building.count === 1) {
                this._populateBarrackActivationSettings(building, onUpgradeSelect);
            } else {
                this._clearUpgradeTabsElement();
            }

            if (canBulkAcrossBase) {
                const bulkActions = document.createElement("div");
                bulkActions.id = "upgrade-bulk-actions";

                const bulkToggleButton = document.createElement("button");
                bulkToggleButton.type = "button";
                bulkToggleButton.id = "upgrade-bulk-toggle-button";
                bulkToggleButton.classList.add("upgrade-bulk-action-btn");

                const refreshBulkModeButton = () => {
                    bulkToggleButton.classList.toggle("active", this.upgradeBulkMode);
                    bulkToggleButton.textContent = this.upgradeBulkMode
                        ? `AutoUpgrade: ON [${keyUpgradeAllMode}]`
                        : `AutoUpgrade: OFF [${keyUpgradeAllMode}]`;
                };
                refreshBulkModeButton();

                bulkToggleButton.addEventListener("click", () => {
                    this.upgradeBulkMode = !this.upgradeBulkMode;
                    refreshBulkModeButton();
                    this.addChatMessage(
                        "System",
                        this.upgradeBulkMode ? "AutoUpgrade enabled." : "AutoUpgrade disabled.",
                        "#60c1ff"
                    );
                });
                bulkActions.appendChild(bulkToggleButton);

                this.DOM.game.upgrades.list.appendChild(bulkActions);

                const buildingDetailsForAll = getBuildingDetails(building.type, building.variant);
                if (buildingDetailsForAll) {
                    const refundAmountAll = Number.isFinite(Number(building?.allRefund))
                        ? Math.max(0, Math.floor(Number(building.allRefund)))
                        : Math.floor(buildingDetailsForAll.cost * allCount / 2);
                    const destroyAllButton = document.createElement("button");
                    destroyAllButton.type = "button";
                    destroyAllButton.id = "upgrade-destroy-all-button";
                    destroyAllButton.classList.add("upgrade-destroy-all-button");
                    destroyAllButton.innerHTML = `
                        <p>Sell All</p>
                        <p class="refund-amount">+${refundAmountAll} Power</p>
                    `;
                    destroyAllButton.addEventListener("click", () => {
                        this.tutorialActionMarks.sellAt = Date.now();
                        onDestroyClicked?.({ applyAll: true });
                    });
                    this.DOM.game.upgrades.container.appendChild(destroyAllButton);
                }
            }

            availableUpgrades.forEach((upgradeInfo, index) => {
                if (upgradeInfo && (upgradeInfo.baseCost || upgradeInfo.cost)) {
                    const baseCost = upgradeInfo.baseCost ?? upgradeInfo.cost;
                    const calculatedCost = baseCost * building.count;
                    const upgradeInfoCopy = { ...upgradeInfo, baseCost, cost: calculatedCost };
                    createUpgradeItem(upgradeInfoCopy, index);
                } else {
                    console.warn(`Invalid upgradeInfo at index ${index}:`, upgradeInfo);
                }
            });
            
            handleEmptyUpgrades(availableUpgrades);

            const buildingDetails = getBuildingDetails(building.type, building.variant);
            if (buildingDetails) {
                const refundAmount = Math.floor(buildingDetails.cost * building.count / 2);
                this.DOM.game.upgrades.destroyButton.innerHTML = `<p>${this.t("game.destroy")}</p><p class="refund-amount">+${refundAmount} Aura</p>`;
            }
        }

        // Show the upgrade container
        this.DOM.game.upgrades.container.style.display = "flex";
    }

    updateBarrackActivationTab (tab = null) {
        const tabContainer = this.DOM.game.upgrades.tabs;
        const amountActive = this.core.gameManager.activeBarracks.current;
        const maxActive = this.core.gameManager.activeBarracks.max;

        // If no tab is passed, get the first tab in the container
        if (!tab && tabContainer) {
            // Look for the tab that has the correct data-type attribute
            tab = tabContainer.querySelector(".tab[data-type='barracks-activation-toggle']");
        }

        if (tab) {
            tab.innerHTML = `
                <p class="text">${amountActive}/${maxActive} Activated</p>
                <p class="hotkey">[F]</p>
            `;
        }
    }

    _populateBarrackActivationSettings (building, onUpgradeSelect) {
        let amountActive = this.core.gameManager.activeBarracks.current;
        let maxActive = this.core.gameManager.activeBarracks.max;

        const tabContainer = this.DOM.game.upgrades.tabs;
        tabContainer.innerHTML = ""; // Clear existing tabs

        this.selectedUpgradeTab = 0; // Deselect tab

        const tab = document.createElement("div");
        tab.classList.add("tab");
        tab.setAttribute("data-type", "barracks-activation-toggle");
        tab.classList.toggle("selected", building.activated);
        tab.innerHTML = `
        <p class="text">${amountActive}/${maxActive} Activated</p>
        <p class="hotkey">[F]</p>`;

        // Add click listener for changing selected upgrade tab
        const tabClickHandler = () => {
            let updated = false;

            // Update active amount and toggle tab selection
            if (amountActive < maxActive && !building.activated) {
                amountActive++;
                this.core.gameManager.increaseActiveBarracks(1);
                tab.classList.add("selected");
                updated = true;
            } else if (building.activated) {
                // If the building is already activated, toggle it off
                amountActive--;
                this.core.gameManager.decreaseActiveBarracks(1);
                tab.classList.remove("selected");
                updated = true;
            }

            // Only proceed if the tab was updated (status changed)
            if (updated) {
                // Toggle the building"s activation state
                building.activated = !building.activated;

                // Trigger the upgrade selection handler
                onUpgradeSelect();
            }
        };

        tab.addEventListener("click", tabClickHandler);
        tabContainer.appendChild(tab);

        // Rally point button
        const barracks = building.buildings?.[0];
        const bm = this.core.buildingManager;
        if (!barracks) return;
        const rallyTab = document.createElement("div");
        rallyTab.classList.add("tab", "rally-tab");
        rallyTab.setAttribute("data-type", "barracks-rally");
        const hasRally = Boolean(this.core.gameManager.player?.rallies?.has(barracks.id));
        rallyTab.classList.toggle("selected", hasRally || bm?.rallyPickId === barracks.id);
        rallyTab.innerHTML = `<p class="text">${this.t(hasRally ? "rally.clear" : "rally.set")}</p>`;
        rallyTab.addEventListener("click", () => {
            if (!bm) return;
            if (this.core.gameManager.player?.rallies?.has(barracks.id)) {
                bm.clearRally(barracks);
                rallyTab.classList.remove("selected");
                rallyTab.firstElementChild.textContent = this.t("rally.set");
            } else if (bm.rallyPickId === barracks.id) {
                bm.cancelRallyMode(true);
                rallyTab.classList.remove("selected");
            } else {
                bm.startRallyMode(barracks);
                rallyTab.classList.add("selected");
            }
        });
        tabContainer.appendChild(rallyTab);
    }

    _clearUpgradeTabsElement () {
        const tabContainer = this.DOM.game.upgrades.tabs;
        tabContainer.innerHTML = ""; // Clear existing tabs
    }

    _updateCost () {
        const powerNow = Number(this.core.gameManager.resources.power.current) || 0;
        const pointsNow = Number(this.core.gameManager.resources.repairPoints) || 0;
        this.upgradeCostElements.forEach(i => {
            const { cost, element, showMissing, currency } = i;
            const current = currency === "points" ? pointsNow : powerNow;
            const affordable = cost <= current;
            if (currency === "points") {
                element.style.color = affordable ? "#bff6ff" : "#ff9b9b";
                element.closest(".upgrade-item")?.classList.toggle("unaffordable", !affordable);
                element.textContent = affordable ? `${cost} kills` : `${cost} kills (${current}/${cost})`;
                return;
            }
            element.style.color = affordable ? "#bff6ff" : "#ff9b9b";
            element.closest(".upgrade-item")?.classList.toggle("unaffordable", !affordable);
            if (showMissing) {
                element.textContent = affordable
                    ? `${cost} Aura`
                    : this.t("hq.costMissing", { cost, missing: cost - current });
            }
        });
    }

    hideUpgrades (resetBulkMode = true) {
        if (this.DOM.game.upgrades.container.style.display === "none") return;
        this.upgradeCostElements = []; // Clear
        if (resetBulkMode) {
            this.upgradeBulkMode = false;
        }

        const destroyAllButton = document.getElementById("upgrade-destroy-all-button");
        if (destroyAllButton?.parentNode) {
            destroyAllButton.parentNode.removeChild(destroyAllButton);
        }


        // Make the destroy button visible in case it got set to none (see showCoreUpgrades())
        this.DOM.game.upgrades.destroyButton.style.display = "flex";


        // Stop and remove previous animations
        Array.from(this.DOM.game.upgrades.list.querySelectorAll("canvas")).forEach(canvas => {
            if (canvas.stopAnimation) {
                canvas.stopAnimation();
            }
        });

        // Clone the tab container and replace it to remove event listeners
        const tabContainerClone = this.DOM.game.upgrades.tabs.cloneNode();
        this.DOM.game.upgrades.tabs.parentNode.replaceChild(tabContainerClone, this.DOM.game.upgrades.tabs);
        this.DOM.game.upgrades.tabs = tabContainerClone; // Update reference

        this.DOM.game.upgrades.container.style.display = "none"; // Hide the panel
        this.DOM.game.upgrades.container.dataset.mode = "";
    }

    addChatMessage (username, message, color, player = null) {
        const safeUsername = String(username || "");
        const safeMessage = String(message || "").trim();
        if (!safeMessage) return;

        if (safeUsername.toLowerCase() === "system") {
            const lowerColor = String(color || "").toLowerCase();
            const isWarn = lowerColor.includes("ffcc66") || lowerColor.includes("ffa");
            const isSuccess = lowerColor.includes("7cfc00") || lowerColor.includes("6bff");
            if (isWarn) {
                this.showScreenNotice(safeMessage, {
                    textColor: "#ffeec9",
                    borderColor: "rgba(255, 205, 120, 0.82)"
                });
                return;
            }
            if (isSuccess) {
                this.showScreenNotice(safeMessage, {
                    textColor: "#e8ffef",
                    borderColor: "rgba(120, 255, 165, 0.78)",
                    background: "linear-gradient(145deg, rgba(14, 48, 34, 0.92), rgba(18, 62, 40, 0.92))"
                });
                return;
            }
            // Plain info (tips, links) goes to the chat feed instead of covering
            // the middle of the arena; only warnings/successes get the centre notice.
        }

        if (!this.DOM.chat.messages) return;

        // Create a new chat message div
        const messageDiv = document.createElement("div");
        messageDiv.classList.add("message");

        // Check for mention
        if (this.core.gameManager.player && safeMessage.includes('@' + this.core.gameManager.player.name)) {
            messageDiv.classList.add("mention-highlight");
        }

        // Create and set username span
        const usernameSpan = document.createElement("span");
        usernameSpan.classList.add("name");
        // System lines show a translated label; player names stay as typed
        usernameSpan.textContent = safeUsername.toLowerCase() === "system" ? this.t("chat.systemLabel") : safeUsername;
        if (safeUsername.toLowerCase() === "warhex") usernameSpan.classList.add("warhex-bot-name");
        usernameSpan.style.color = color;
        const currentPlayerName = String(this.core?.gameManager?.player?.name || "");
        const isSelfByPlayer = Boolean(player && player.isClient);
        const isSelfByName = Boolean(currentPlayerName) && safeUsername === currentPlayerName;
        const isSelfByOwnerName = Boolean(this.core?.networkManager?.isOwnerDisplayName?.(safeUsername));
        const isSelfMessage = isSelfByPlayer || isSelfByName || isSelfByOwnerName;
        if (isSelfMessage) {
            messageDiv.classList.add("self-message");
            usernameSpan.classList.add("self-name");
            usernameSpan.style.color = "#ffffff";
        } else if (this.core?.networkManager?.isOwnerDisplayName?.(safeUsername)) {
            messageDiv.classList.add("owner-message");
            usernameSpan.classList.add("owner-name");
        }
        if (player) {
            usernameSpan.style.cursor = "pointer";
            // Add click event listener to usernameSpan
            usernameSpan.addEventListener("click", () => this.handleUsernameClick(player));
        }

        // Create and set message span
        const messageSpan = document.createElement("span");
        messageSpan.classList.add("text");
        messageSpan.textContent = safeMessage;

        // Append username and message spans to message div
        messageDiv.appendChild(usernameSpan);
        messageDiv.appendChild(messageSpan);

        // Append the new message div to the chat messages container
        this.DOM.chat.messages.appendChild(messageDiv);

        // Scroll to the bottom to show the latest message
        this.DOM.chat.messages.scrollTop = this.DOM.chat.messages.scrollHeight;
    }

    showScreenNotice (message, options = {}) {
        if (!message) return;
        const {
            durationMs = 2800,
            textColor = "#fff4d6",
            borderColor = "rgba(255, 205, 120, 0.82)",
            background = "linear-gradient(145deg, rgba(26, 16, 46, 0.95), rgba(34, 20, 60, 0.95))"
        } = options || {};

        if (!this.screenNoticeElement) {
            const element = document.createElement("div");
            element.style.position = "fixed";
            element.style.left = "50%";
            element.style.top = "72px";
            element.style.transform = "translateX(-50%)";
            element.style.zIndex = "25050";
            element.style.maxWidth = "min(82vw, 780px)";
            element.style.padding = "10px 14px";
            element.style.borderRadius = "10px";
            element.style.fontFamily = "'Ubuntu', 'Trebuchet MS', sans-serif";
            element.style.fontSize = "13px";
            element.style.fontWeight = "800";
            element.style.letterSpacing = "0.02em";
            element.style.pointerEvents = "none";
            element.style.boxShadow = "0 10px 22px rgba(0,0,0,0.42), 0 0 12px rgba(149, 124, 255, 0.28)";
            element.style.opacity = "0";
            element.style.transition = "opacity 140ms ease";
            document.body.appendChild(element);
            this.screenNoticeElement = element;
        }

        if (this.screenNoticeHideTimeout) {
            clearTimeout(this.screenNoticeHideTimeout);
            this.screenNoticeHideTimeout = null;
        }

        this.screenNoticeElement.textContent = String(message);
        this.screenNoticeElement.style.color = textColor;
        this.screenNoticeElement.style.background = background;
        this.screenNoticeElement.style.border = `1px solid ${borderColor}`;
        this.screenNoticeElement.style.opacity = "1";

        this.screenNoticeHideTimeout = setTimeout(() => {
            if (!this.screenNoticeElement) return;
            this.screenNoticeElement.style.opacity = "0";
        }, Math.max(900, Number(durationMs) || 2800));
    }

    notifySystemWarning (message) {
        const text = String(message || "").trim();
        if (!text) return;
        this.showScreenNotice(text, {
            textColor: "#ffeec9",
            borderColor: "rgba(255, 205, 120, 0.82)"
        });
    }

    warnNotEnoughPower (cost) {
        const current = Number(this.core?.gameManager?.resources?.power?.current) || 0;
        const missing = Math.max(0, Math.ceil(Number(cost) - current));
        if (missing <= 0) return;
        // Clicking repeatedly should not stack identical notices
        const now = Date.now();
        if (now - (this._lastPowerWarningAt || 0) < 1200) return;
        this._lastPowerWarningAt = now;
        this.notifySystemWarning(this.t("game.notEnoughPower", { missing }));
    }

    notifySystemInfo (message) {
        const text = String(message || "").trim();
        if (!text) return;
        this.showScreenNotice(text, {
            textColor: "#eaf4ff",
            borderColor: "rgba(120, 205, 255, 0.82)",
            background: "linear-gradient(145deg, rgba(14, 23, 56, 0.95), rgba(20, 35, 72, 0.95))"
        });
    }

    handleUsernameClick (player) {
        this.tutorialActionMarks.leaderboardNickAt = Date.now();
        this.core.camera.setPosition(player.position, true);
    }

    syncGroupTroopsState (active = false, syncServer = false) {
        this.groupUnitsActive = Boolean(active);

        const groupUnitsButton = this.DOM?.game?.unitControls?.groupUnitsButton;
        if (groupUnitsButton) {
            groupUnitsButton.classList.toggle("active", this.groupUnitsActive);
            groupUnitsButton.setAttribute("aria-pressed", this.groupUnitsActive ? "true" : "false");
            const groupLabel = this.groupUnitsActive
                ? this.t("game.groupTroopsOn")
                : this.t("game.groupTroopsOff");
            const groupKey = String(this.getHudKeybind?.("toggleGroupTroops", "z") || "").toUpperCase();
            groupUnitsButton.textContent = "";
            const indicator = document.createElement("span");
            indicator.className = "group-toggle-indicator";
            indicator.setAttribute("aria-hidden", "true");
            const labelEl = document.createElement("span");
            labelEl.textContent = groupLabel;
            groupUnitsButton.append(indicator, labelEl);
            if (groupKey) {
                const kbd = document.createElement("kbd");
                kbd.className = "hud-kbd";
                kbd.textContent = groupKey;
                groupUnitsButton.appendChild(kbd);
            }
        }

        const topGroupToggle = document.getElementById("top-group-toggle-btn");
        if (topGroupToggle) {
            topGroupToggle.textContent = this.groupUnitsActive
                ? this.t("game.groupTroopsOn")
                : this.t("game.groupTroopsOff");
            if (this.groupUnitsActive) {
                topGroupToggle.style.background = "rgba(44, 22, 76, 0.78)";
                topGroupToggle.style.borderColor = "rgba(180, 160, 255, 0.55)";
                topGroupToggle.style.boxShadow = "0 6px 16px rgba(180, 160, 255, 0.20)";
                topGroupToggle.style.color = "#e9ddff";
            } else {
                topGroupToggle.style.background = "rgba(20, 10, 40, 0.6)";
                topGroupToggle.style.borderColor = "rgba(180, 160, 255, 0.3)";
                topGroupToggle.style.boxShadow = "0 4px 12px rgba(180, 160, 255, 0.14)";
                topGroupToggle.style.color = "#e0d6ff";
            }
        }

        if (syncServer) {
            const networkManager = this.core?.networkManager;
            const inMatch = Boolean(this.core?.gameManager?.player);
            if (inMatch && networkManager && typeof networkManager.sendToggleGroupUnits === "function") {
                networkManager.sendToggleGroupUnits(this.groupUnitsActive);
            }
        }
    }

    addUnitControlsListener() {
        const groupUnitsButton = this.DOM?.game?.unitControls?.groupUnitsButton;
        if (!groupUnitsButton) return;
        if (groupUnitsButton.dataset.groupToggleBound === "1") return;
        groupUnitsButton.dataset.groupToggleBound = "1";

        // Guarantee default state as OFF in UI without sending gameplay packet pre-join.
        this.syncGroupTroopsState(false, false);

        groupUnitsButton.addEventListener("click", (event) => {
            event.stopPropagation();
            this.syncGroupTroopsState(!this.groupUnitsActive, true);
        });
    }

    addAutoBuildMenuButtons () {
        const gameContainer = this.DOM?.game?.container;
        if (!gameContainer) return;
        if (document.getElementById("autobuild-menu-container")) return;
        const useCompactFfaTopMenu = this.shouldUseCompactFfaTopMenu();

        const container = document.createElement("div");
        container.id = "autobuild-menu-container";
        container.style.position = "absolute";
        container.style.top = "8px";
        container.style.left = "50%";
        container.style.transform = "translateX(-50%)";
        container.style.display = "none";
        container.style.width = useCompactFfaTopMenu
            ? "min(220px, calc(100vw - 32px))"
            : "min(560px, calc(100vw - 32px))";
        container.style.height = useCompactFfaTopMenu ? "34px" : "46px";
        container.style.zIndex = "30";
        container.style.pointerEvents = "auto";
        container.style.filter = "drop-shadow(0 5px 10px rgba(0, 0, 0, 0.24))";

        const pullTab = document.createElement("button");
        pullTab.id = "top-menu-pulltab";
        pullTab.type = "button";
        pullTab.textContent = this.t("game.menu");
        pullTab.style.pointerEvents = "auto";
        pullTab.style.position = "absolute";
        pullTab.style.left = "50%";
        pullTab.style.transform = "translateX(-50%)";
        pullTab.style.top = "0";
        pullTab.style.width = "72px";
        pullTab.style.height = "24px";
        pullTab.style.padding = "0";
        pullTab.style.border = "1px solid rgba(180, 160, 255, 0.3)";
        pullTab.style.borderRadius = "10px";
        pullTab.style.background = "rgba(20, 10, 40, 0.6)";
        pullTab.style.boxShadow = "0 6px 16px rgba(180, 160, 255, 0.14)";
        pullTab.style.color = "#e0d6ff";
        pullTab.style.cursor = "pointer";
        pullTab.style.fontWeight = "700";
        pullTab.style.fontSize = "10px";
        pullTab.style.letterSpacing = "0.3px";
        pullTab.style.textShadow = "0 1px 0 rgba(0, 0, 0, 0.35)";
        pullTab.style.transition = "transform 0.16s ease, box-shadow 0.2s ease, filter 0.2s ease";
        pullTab.addEventListener("mouseenter", () => {
            pullTab.style.transform = "translateX(-50%) translateY(-1px)";
            pullTab.style.boxShadow = "0 10px 26px rgba(180, 160, 255, 0.24)";
            pullTab.style.filter = "none";
        });
        pullTab.addEventListener("mouseleave", () => {
            pullTab.style.transform = "translateX(-50%)";
            pullTab.style.boxShadow = "0 8px 24px rgba(180, 160, 255, 0.16)";
            pullTab.style.filter = "none";
        });

        const actionsPanel = document.createElement("div");
        actionsPanel.id = "top-menu-actions-panel";
        actionsPanel.style.position = "absolute";
        actionsPanel.style.left = "50%";
        actionsPanel.style.transform = "translateX(-50%)";
        actionsPanel.style.top = "0";
        actionsPanel.style.width = "100%";
        actionsPanel.style.maxWidth = useCompactFfaTopMenu
            ? "min(220px, calc(100vw - 32px))"
            : "min(560px, calc(100vw - 32px))";
        actionsPanel.style.height = useCompactFfaTopMenu ? "30px" : "44px";
        actionsPanel.style.display = "none";
        actionsPanel.style.padding = "3px";
        actionsPanel.style.boxSizing = "border-box";
        actionsPanel.style.borderRadius = "11px";
        actionsPanel.style.border = "1px solid rgba(180, 160, 255, 0.3)";
        actionsPanel.style.background = "rgba(20, 10, 40, 0.6)";
        actionsPanel.style.boxShadow = "0 6px 18px rgba(180, 160, 255, 0.16)";
        actionsPanel.style.backdropFilter = "blur(8px)";
        actionsPanel.style.gap = "3px";
        actionsPanel.style.gridTemplateColumns = useCompactFfaTopMenu
            ? "repeat(2, minmax(0, 1fr))"
            : "repeat(6, minmax(0, 1fr))";
        actionsPanel.style.gridAutoRows = useCompactFfaTopMenu ? "24px" : "18px";
        actionsPanel.style.alignItems = "stretch";

        const createActionButton = (label, onClick) => {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = label;
            button.style.width = "100%";
            button.style.maxWidth = "none";
            button.style.height = "18px";
            button.style.padding = "0 5px";
            button.style.border = "1px solid rgba(180, 160, 255, 0.28)";
            button.style.borderRadius = "6px";
            button.style.background = "rgba(20, 10, 40, 0.52)";
            button.style.boxShadow = "none";
            button.style.color = "#e0d6ff";
            button.style.cursor = "pointer";
            button.style.fontWeight = "700";
            button.style.letterSpacing = "0.1px";
            button.style.fontSize = "9px";
            button.style.userSelect = "none";
            button.style.whiteSpace = "nowrap";
            button.style.overflow = "hidden";
            button.style.textOverflow = "ellipsis";
            button.style.textShadow = "0 1px 0 rgba(0, 0, 0, 0.35)";
            button.style.transition = "transform 0.12s ease, background 0.15s ease, border-color 0.15s ease";
            button.addEventListener("mouseenter", () => {
                if (button.dataset.pressed === "true") return;
                button.style.transform = "translateY(-1px)";
                button.style.borderColor = "rgba(180, 160, 255, 0.42)";
                button.style.background = "rgba(30, 15, 60, 0.7)";
            });
            button.addEventListener("mouseleave", () => {
                if (button.dataset.pressed === "true") {
                    button.style.transform = "translateY(1px)";
                    return;
                }
                button.style.transform = "translateY(0)";
                button.style.borderColor = "rgba(180, 160, 255, 0.28)";
                button.style.background = "rgba(20, 10, 40, 0.52)";
            });
            button.addEventListener("mousedown", () => {
                button.dataset.pressed = "true";
                button.style.transform = "translateY(1px)";
                button.style.background = "rgba(16, 8, 32, 0.78)";
            });
            const resetPress = () => {
                button.dataset.pressed = "false";
                button.style.transform = "translateY(0)";
                button.style.background = "rgba(20, 10, 40, 0.52)";
            };
            button.addEventListener("mouseup", resetPress);
            button.addEventListener("blur", resetPress);
            button.addEventListener("click", onClick);
            return button;
        };

        const autogensBtn = createActionButton(this.t("hud.autogens"), () => {
            this.tutorialActionMarks.autogensAt = Date.now();
            this.core.buildingManager.autoPlaceGenerators();
        });
        autogensBtn.id = "top-autogens-btn";
        const externatkBtn = createActionButton("ExternaTK", () => {
            this.tutorialActionMarks.externatkAt = Date.now();
            this.core.buildingManager.placeExternalAtkArmory();
        });
        externatkBtn.id = "top-externatk-btn";
        const defendBtn = createActionButton(this.t("hud.defend"), () => {
            this.tutorialActionMarks.defendAt = Date.now();
            const playerName = String(this.core?.gameManager?.player?.name || "").trim();
            const isNick01 = playerName === "01";
            this.core.buildingManager.activateDefendMode({
                auto: isNick01,
                promptRemountKey: false,
                forceRemountKey: isNick01 ? "z" : "",
                skipPlacementHotkeyPrompt: isNick01,
                allowWithoutAnyDefenseHotkey: isNick01
            });
        });
        defendBtn.id = "top-defend-btn";
        const saveBaseBtn = createActionButton(this.t("hud.saveBase"), () => {
            this.tutorialActionMarks.saveBaseAt = Date.now();
            this.showSaveBaseLayoutDialog();
        });
        saveBaseBtn.id = "top-save-base-btn";
        const loadBaseBtn = createActionButton(this.t("hud.loadBase"), () => {
            this.tutorialActionMarks.loadBaseAt = Date.now();
            this.showLoadBaseLayoutDialog();
        });
        loadBaseBtn.id = "top-load-base-btn";
        // Boss point price tag on the buttons that spend one
        for (const costBtn of [externatkBtn, loadBaseBtn]) {
            const badge = document.createElement("span");
            badge.textContent = "☠1";
            badge.style.cssText = "margin-left:6px;padding:1px 6px;border-radius:999px;font-size:0.78em;font-weight:800;color:#bff6ff;background:rgba(96,234,255,0.14);border:1px solid rgba(96,234,255,0.45);";
            costBtn.appendChild(badge);
            costBtn.title = this.t("hud.bossCostTip");
        }
        const topDiscordBtn = createActionButton(this.t("menu.discord"), () => {
            window.open("https://discord.gg/CsVHA7R7Vx", "_blank", "noopener,noreferrer");
        });
        topDiscordBtn.id = "top-discord-btn";
        const themeBtn = createActionButton(this.t("settings.title"), () => {
            this.tutorialActionMarks.themeAt = Date.now();
            this.positionSettingsPanelForTopMenu(themeBtn);
            this._pinAutoBuildMenuOpen = false;
            if (typeof this._autoBuildShowMenu === "function") {
                this._autoBuildShowMenu();
            }
            this.showGameSettingsButton(false);
            this.showGameSettingsPanel(true);
        });
        themeBtn.style.height = useCompactFfaTopMenu ? "24px" : "20px";
        themeBtn.id = "top-theme-btn";
        themeBtn.style.gridColumn = useCompactFfaTopMenu ? "auto" : "3 / span 2";
        themeBtn.style.background = "rgba(24, 12, 48, 0.62)";
        themeBtn.style.borderColor = "rgba(180, 160, 255, 0.34)";
        themeBtn.style.color = "#b4a0ff";
        themeBtn.style.fontSize = useCompactFfaTopMenu ? "10px" : "9px";
        if (useCompactFfaTopMenu) {
            topDiscordBtn.style.height = "24px";
            topDiscordBtn.style.fontSize = "10px";
        }

        const showActions = () => {
            this.tutorialActionMarks.topMenuAt = Date.now();
            pullTab.style.display = "none";
            actionsPanel.style.display = "grid";
        };
        const showMenu = () => {
            if (this._pinAutoBuildMenuOpen) return;
            actionsPanel.style.display = "none";
            pullTab.style.display = "block";
        };
        let hoverOpenTimer = null;
        let hoverCloseTimer = null;
        const supportsHover = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(hover: hover)").matches;
        const clearHoverTimers = () => {
            if (hoverOpenTimer) clearTimeout(hoverOpenTimer);
            if (hoverCloseTimer) clearTimeout(hoverCloseTimer);
            hoverOpenTimer = null;
            hoverCloseTimer = null;
        };
        const scheduleShow = () => {
            if (!supportsHover) return;
            if (hoverCloseTimer) clearTimeout(hoverCloseTimer);
            if (actionsPanel.style.display === "grid") return;
            hoverOpenTimer = setTimeout(() => showActions(), 90);
        };
        const scheduleHide = () => {
            if (!supportsHover) return;
            if (this._pinAutoBuildMenuOpen) return;
            if (hoverOpenTimer) clearTimeout(hoverOpenTimer);
            hoverCloseTimer = setTimeout(() => showMenu(), 150);
        };
        if (supportsHover) {
            pullTab.addEventListener("mouseenter", scheduleShow);
            container.addEventListener("mouseenter", scheduleShow);
            container.addEventListener("mouseleave", scheduleHide);
            actionsPanel.addEventListener("mouseenter", scheduleShow);
            actionsPanel.addEventListener("mouseleave", scheduleHide);
        } else {
            // Touch fallback: still allow tap to open/close.
            pullTab.addEventListener("click", showActions);
            container.addEventListener("mouseleave", showMenu);
        }
        container.addEventListener("remove", clearHoverTimers);
        this._autoBuildShowActions = showActions;
        this._autoBuildShowMenu = showMenu;

        const musicBtn = createActionButton(this.t("hud.music"), () => {
            this._pinAutoBuildMenuOpen = false;
            if (typeof this._autoBuildShowMenu === "function") {
                this._autoBuildShowMenu();
            }
            this.toggleMusicPanel();
        });
        musicBtn.id = "top-music-btn";
        musicBtn.style.height = themeBtn.style.height;
        musicBtn.style.background = themeBtn.style.background;
        musicBtn.style.borderColor = themeBtn.style.borderColor;
        // Grouped by what they act on: base automation | base layouts | settings
        const recBtn = createActionButton(T("rec.start"), async () => {
            this._pinAutoBuildMenuOpen = false;
            if (typeof this._autoBuildShowMenu === "function") this._autoBuildShowMenu();
            const result = await toggleManualRecording();
            if (result === "unsupported") this.notifySystemInfo(T("rec.unsupported"));
            else if (result === "started-canvas") this.notifySystemInfo(T("rec.canvasOnly"));
        });
        recBtn.id = "top-rec-btn";
        recBtn.style.height = themeBtn.style.height;
        recBtn.style.background = themeBtn.style.background;
        recBtn.style.borderColor = themeBtn.style.borderColor;
        const paintRec = () => {
            const on = isManualRecording();
            recBtn.textContent = on ? T("rec.stop") : T("rec.start");
            recBtn.classList.toggle("recording", on);
        };
        window.addEventListener("warhex:rec-state", paintRec);
        onLanguageChange(paintRec);
        const settingsGroup = [themeBtn, musicBtn, recBtn, topDiscordBtn];
        const topMenuGroups = useCompactFfaTopMenu
            ? [settingsGroup]
            : [[autogensBtn, externatkBtn, defendBtn], [saveBaseBtn, loadBaseBtn], settingsGroup];
        topMenuGroups.forEach((group, groupIndex) => {
            if (groupIndex > 0) {
                const separator = document.createElement("span");
                separator.className = "top-menu-sep";
                separator.setAttribute("aria-hidden", "true");
                actionsPanel.appendChild(separator);
            }
            group.forEach((button) => {
                button.classList.add("top-menu-btn");
                actionsPanel.appendChild(button);
            });
        });
        container.appendChild(pullTab);
        container.appendChild(actionsPanel);
        gameContainer.appendChild(container);
    }

    addMusicControls () {
        const gameContainer = this.DOM?.game?.container;
        if (!gameContainer) return;
        if (document.getElementById("music-controls-container")) return;

        const container = document.createElement("div");
        container.id = "music-controls-container";
        container.style.position = "static";
        container.style.zIndex = "35";
        container.style.display = "none";
        container.style.flexDirection = "column";
        container.style.alignItems = "flex-start";
        container.style.gap = "6px";
        container.style.pointerEvents = "auto";
        const swallowMusicEvent = (event) => event.stopPropagation();
        ["pointerdown", "mousedown", "touchstart", "click"].forEach((eventName) => {
            container.addEventListener(eventName, swallowMusicEvent);
        });


        const panel = document.createElement("div");
        panel.className = "music-panel";
        panel.hidden = true;

        const header = document.createElement("div");
        header.className = "music-panel-header";
        const trackLabel = document.createElement("div");
        trackLabel.className = "music-track";
        trackLabel.textContent = this.t("music.loading");
        const closeButton = document.createElement("button");
        closeButton.type = "button";
        closeButton.className = "music-close";
        closeButton.textContent = "×";
        closeButton.setAttribute("aria-label", this.t("music.close"));
        closeButton.addEventListener("click", () => this.toggleMusicPanel(false));
        header.append(trackLabel, closeButton);

        const runMusicAction = async (action) => {
            const musicManager = this.core?.musicManager;
            if (!musicManager) return;
            await musicManager.handleUserGestureStart();
            await action(musicManager);
            this.refreshMusicControls();
        };

        const createControlButton = (icon, label, onClick) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "music-btn";
            button.textContent = icon;
            button.title = label;
            button.setAttribute("aria-label", label);
            button.addEventListener("click", onClick);
            return button;
        };

        const prevButton = createControlButton("⏮", this.t("music.prev"), () => runMusicAction((musicManager) => musicManager.playPrevious()));
        const playPauseButton = createControlButton("▶", this.t("music.play"), () => runMusicAction((musicManager) => musicManager.togglePlayPause()));
        playPauseButton.classList.add("music-btn-main");
        const nextButton = createControlButton("⏭", this.t("music.next"), () => runMusicAction((musicManager) => musicManager.playNext()));

        const transport = document.createElement("div");
        transport.className = "music-transport";
        transport.append(prevButton, playPauseButton, nextButton);

        const muteButton = createControlButton("🔊", this.t("music.mute"), () => runMusicAction((musicManager) => {
            musicManager.setMuted(!musicManager.muted);
        }));
        const volumeSlider = document.createElement("input");
        volumeSlider.type = "range";
        volumeSlider.min = "0";
        volumeSlider.max = "100";
        volumeSlider.step = "5";
        volumeSlider.className = "music-volume";
        volumeSlider.setAttribute("aria-label", this.t("music.volume"));
        volumeSlider.addEventListener("input", () => runMusicAction((musicManager) => {
            if (musicManager.muted) musicManager.setMuted(false);
            musicManager.setMasterVolume(Number(volumeSlider.value) / 100);
        }));
        const volumeLabel = document.createElement("span");
        volumeLabel.className = "music-volume-value";

        const volumeRow = document.createElement("div");
        volumeRow.className = "music-volume-row";
        volumeRow.append(muteButton, volumeSlider, volumeLabel);

        panel.append(header, transport, volumeRow);

        // Opened from the top Menu ("Music"); no separate launcher on the HUD anymore
        container.appendChild(panel);
        gameContainer.appendChild(container);

        this.musicControlsElement = container;
        this.musicControlsPanel = panel;
        this.musicControlsTrackLabel = trackLabel;
        this.musicControlsVolumeLabel = volumeLabel;
        this.musicControlsVolumeSlider = volumeSlider;
        this.musicControlsPlayPauseButton = playPauseButton;
        this.musicControlsMuteButton = muteButton;

        const musicManager = this.core?.musicManager;
        if (musicManager?.setOnStateChange) {
            musicManager.setOnStateChange(() => this.refreshMusicControls());
        }
        if (!this._musicControlsResizeHandler) {
            this._musicControlsResizeHandler = () => this.updateMusicControlsPosition();
            window.addEventListener("resize", this._musicControlsResizeHandler);
        }
        this.anchorMusicControlsToPower();
        this.updateMusicControlsPosition();
        this.refreshMusicControls();
    }

    toggleMusicPanel (open) {
        const panel = this.musicControlsPanel;
        if (!panel) return;
        const shouldOpen = typeof open === "boolean" ? open : panel.hidden;
        panel.hidden = !shouldOpen;
        if (shouldOpen) this.refreshMusicControls();
    }

    refreshMusicControls () {
        if (!this.musicControlsTrackLabel || !this.musicControlsVolumeLabel) return;
        const musicManager = this.core?.musicManager;
        const playPause = this.musicControlsPlayPauseButton;
        const mute = this.musicControlsMuteButton;
        const slider = this.musicControlsVolumeSlider;
        if (!musicManager || typeof musicManager.getState !== "function") {
            this.musicControlsTrackLabel.textContent = this.t("music.unavailable");
            this.musicControlsVolumeLabel.textContent = "0%";
            if (slider) slider.value = "0";
            return;
        }

        const state = musicManager.getState();
        const rawTitle = state?.trackTitle || "";
        this.musicControlsTrackLabel.textContent = rawTitle || "No track";
        this.musicControlsTrackLabel.title = rawTitle;
        const volumePct = state?.muted ? 0 : Math.round((state?.masterVolume || 0) * 100);
        this.musicControlsVolumeLabel.textContent = `${volumePct}%`;
        if (slider && document.activeElement !== slider) slider.value = String(volumePct);

        if (playPause) {
            playPause.textContent = state?.playing ? "⏸" : "▶";
            playPause.title = state?.playing ? this.t("music.pause") : this.t("music.play");
            playPause.setAttribute("aria-label", playPause.title);
        }
        if (mute) {
            mute.textContent = state?.muted ? "🔇" : "🔊";
            mute.title = state?.muted ? this.t("music.unmute") : this.t("music.mute");
            mute.setAttribute("aria-label", mute.title);
        }
    }

    anchorMusicControlsToPower () {
        const musicControls = this.musicControlsElement || document.getElementById("music-controls-container");
        const resourceContainer = this.DOM?.game?.resources?.container || document.getElementById("resource-container");
        const powerElement = this.DOM?.game?.resources?.power || document.getElementById("power");
        if (!musicControls || !resourceContainer || !powerElement) return;

        let powerStack = document.getElementById("resource-power-stack");
        if (!powerStack) {
            powerStack = document.createElement("div");
            powerStack.id = "resource-power-stack";
            powerStack.style.display = "flex";
            powerStack.style.flexDirection = "column";
            powerStack.style.alignItems = "flex-start";
            powerStack.style.gap = "0.45rem";
            resourceContainer.insertBefore(powerStack, resourceContainer.firstChild);
        }

        if (powerElement.parentElement !== powerStack) {
            powerStack.appendChild(powerElement);
        }
        if (musicControls.parentElement !== powerStack) {
            powerStack.insertBefore(musicControls, powerElement);
        }

        // Keep music controls in normal flow, anchored by the resource layout.
        musicControls.style.position = "static";
        musicControls.style.left = "auto";
        musicControls.style.right = "auto";
        musicControls.style.bottom = "auto";
    }

    updateMusicControlsPosition () {
        const musicControls = this.musicControlsElement || document.getElementById("music-controls-container");
        if (!musicControls) return;
        this.anchorMusicControlsToPower();
    }

    positionSettingsPanelForTopMenu (anchorElement) {
        if (!this.DOM?.settings?.panel) return;
        const panel = this.DOM.settings.panel;
        // Keep Theme panel fixed and centered regardless of which top button opened it.
        panel.style.left = "50%";
        panel.style.top = "84px";
        panel.style.right = "auto";
        panel.style.bottom = "auto";
        panel.style.transform = "translateX(-50%)";
    }

    closeSettingsAfterChoice () {
        // If HUD edit session is active, fully close it and restore last saved HUD layout.
        if (this.hudEditSessionOverlay) {
            this.finishHudEditSession({ save: false });
            return;
        }

        // Safety: never leave edit-mode artifacts behind when closing settings.
        if (this.hudCustomizeMode) {
            this.setHudCustomizeMode(false);
            this.setHudEditPreviewPanels(false);
            this.showUnitStyleEditor(false);
            this.showKeybindEditor(false);
            this.applyHudConfig();
        }

        this.showGameSettingsPanel(false);
        this._pinAutoBuildMenuOpen = false;
        if (typeof this._autoBuildShowMenu === "function") {
            this._autoBuildShowMenu();
        }
    }

    addChatButtonElementListener () {
        if (!this.DOM.chat.button || !this.DOM.chat.input) return;

        this.DOM.chat.button.addEventListener("click", () => {
            this.applyChatInputLengthLimit(this.DOM.chat.input);
            const message = this.DOM.chat.input.value.trim();
            if (!message) return;

            const now = Date.now();
            const normalized = message.toLowerCase().replace(/\s+/g, " ").trim();

            // Keep only recent entries for spam checks.
            this.chatSendHistory = this.chatSendHistory.filter((entry) => now - entry.time <= 20000);

            // Repeated same message too soon.
            if (normalized === this.lastSendMessage && (now - this.lastSendMessageAt) < 3000) {
                this.addChatMessage("System", this.t("chat.repeat"));
                return;
            }

            // Flood protection: too many messages in short interval.
            const shortWindow = this.chatSendHistory.filter((entry) => now - entry.time <= 2500);
            if (shortWindow.length >= 4) {
                this.addChatMessage("System", this.t("chat.fast"));
                return;
            }

            // Repeated message pattern in a longer window.
            const sameCount = this.chatSendHistory.filter((entry) => entry.text === normalized).length;
            if (sameCount >= 2) {
                this.addChatMessage("System", this.t("chat.spam"));
                return;
            }

            this.DOM.chat.input.value = ""; // Clear input
            const clanCmd = /^\/c\s+(.+)$/i.exec(message);
            if (clanCmd) {
                if (this.clanState?.me) this.core.networkManager.sendClan({ a: "chat", t: clanCmd[1].slice(0, 100) });
                else this.addChatMessage("System", this.t("clan.none"));
                return;
            }
            if (runChatCode(message, this)) return;
            this.core.networkManager.sendChatMessage(message);
            this.warhexAssistant(message);
            this.tutorialActionMarks.chatAt = now;
            this.lastSendMessage = normalized;
            this.lastSendMessageAt = now;
            this.chatSendHistory.push({ text: normalized, time: now });
        });

        this.DOM.chat.input.addEventListener("keypress", (event) => {
            if (event.key === "Enter") {
                event.preventDefault(); // Prevent default enter key behavior
                this.DOM.chat.button.click(); // Trigger chat button click
            }
        });
    }

    initClanPanel () {
        if (this.clanBtn) return;
        this.clanState = this.clanState || { me: null, list: [], pending: 0 };
        const btn = document.createElement("button");
        btn.type = "button";
        btn.id = "clan-button";
        btn.className = "chat-move-button clan-button";
        btn.addEventListener("click", () => {
            this.clanPanelOpen = !this.clanPanelOpen;
            btn.classList.remove("flash");
            this.renderClanPanel();
        });
        document.body.appendChild(btn);
        const panel = document.createElement("div");
        panel.id = "clan-panel";
        panel.hidden = true;
        document.body.appendChild(panel);
        this.clanBtn = btn;
        this.clanPanel = panel;
        this.clanPanelOpen = false;
        btn.hidden = true;
        const place = () => this.positionClanUi();
        window.addEventListener("resize", place);
        setInterval(() => {
            const inGame = !!this.core?.gameManager?.player;
            btn.hidden = !inGame;
            if (!inGame && this.clanPanelOpen) { this.clanPanelOpen = false; this.renderClanPanel(); }
            place();
        }, 700);
        this.renderClanPanel();
    }

    // The Clan button lives at the top of the Aura stack (bottom-left), so it never fights the top toolbar or the
    // leaderboard. The panel opens right above it. Only the button's own position is read.
    positionClanUi () {
        try {
            const btn = this.clanBtn;
            const panel = this.clanPanel;
            if (!btn) return;
            const stack = document.getElementById("resource-container");
            if (stack && btn.parentElement !== stack) stack.insertBefore(btn, stack.firstChild);
            if (!panel || !this.clanPanelOpen) return;
            const r = btn.getBoundingClientRect();
            if (!r.width) return;
            panel.style.left = Math.max(8, Math.round(r.left)) + "px";
            panel.style.right = "auto";
            panel.style.top = "auto";
            panel.style.bottom = Math.round(window.innerHeight - r.top + 8) + "px";
            panel.style.maxHeight = Math.max(140, Math.round(r.top - 70)) + "px";
        } catch (error) {}
    }

    flashClanButton () {
        if (!this.clanBtn || this.clanPanelOpen) return;
        this.clanBtn.classList.add("flash");
        clearTimeout(this._clanFlashTimer);
        this._clanFlashTimer = setTimeout(() => this.clanBtn.classList.remove("flash"), 4000);
    }

    renderClanPanel () {
        const panel = this.clanPanel;
        if (!panel) return;
        const st = this.clanState || { me: null, list: [], pending: 0 };
        const me = st.me;
        this.clanBtn.textContent = me ? `[${me.name}]` : this.t("clan.clan");
        // Owner sees how many players are waiting to join, on the button itself
        const waiting = me && me.owner && Array.isArray(me.requests) ? me.requests.length : 0;
        if (waiting > 0) {
            const badge = document.createElement("span");
            badge.className = "clan-badge";
            badge.textContent = String(waiting);
            this.clanBtn.appendChild(badge);
            this.clanBtn.title = this.t("clan.waiting", { n: waiting });
        } else {
            this.clanBtn.removeAttribute("title");
        }
        this.clanBtn.classList.toggle("has-requests", waiting > 0);
        if (waiting > (this._clanWaitingPrev || 0)) {
            try { this.feedback.toast(this.t("clan.clan"), this.t("clan.waiting", { n: waiting })); } catch (error) {}
        }
        this._clanWaitingPrev = waiting;
        panel.hidden = !this.clanPanelOpen;
        if (!this.clanPanelOpen) return;
        const net = this.core.networkManager;
        const keepCreate = panel.querySelector(".clan-create-input")?.value || "";
        const keepChat = panel.querySelector(".clan-chat-input")?.value || "";
        const hadChatFocus = document.activeElement?.classList?.contains("clan-chat-input");
        panel.textContent = "";
        const el = (tag, cls, text) => {
            const e = document.createElement(tag);
            if (cls) e.className = cls;
            if (text !== undefined) e.textContent = text;
            return e;
        };
        const btn = (label, cls, fn, disabled) => {
            const b = el("button", "clan-btn " + (cls || ""), label);
            b.type = "button";
            if (disabled) b.disabled = true;
            else b.addEventListener("click", fn);
            return b;
        };
        const head = el("div", "clan-head");
        head.appendChild(el("span", "clan-title", me ? `[${me.name}] ${me.members.length}/10` : this.t("clan.title")));
        head.appendChild(btn("x", "clan-close", () => { this.clanPanelOpen = false; this.renderClanPanel(); }));
        panel.appendChild(head);

        if (!me) {
            const list = el("div", "clan-list");
            if (!st.list || !st.list.length) list.appendChild(el("div", "clan-empty", this.t("clan.none")));
            (st.list || []).forEach((c) => {
                const row = el("div", "clan-row");
                row.appendChild(el("span", "clan-name", c.name));
                row.appendChild(el("span", "clan-count", `${c.n}/10`));
                if (st.pending === c.id) row.appendChild(btn(this.t("clan.cancel"), "", () => net.sendClan({ a: "cancel" })));
                else row.appendChild(btn(c.n >= 10 ? this.t("clan.full") : this.t("clan.req"), "", () => net.sendClan({ a: "join", id: c.id }), c.n >= 10 || !!st.pending));
                // Intrigue: wear this clan's tag for a while, or slip in as a hidden spy (both cost Aura)
                const dis = btn(T("clan.disguise", { c: 800 }), "", () => net.sendClan({ a: "disguise", id: c.id }));
                dis.title = T("clan.disguiseTip");
                row.appendChild(dis);
                const inf = btn(T("clan.infiltrate", { c: 2500 }), "bad", () => net.sendClan({ a: "infiltrate", id: c.id }), c.n >= 10);
                inf.title = T("clan.infiltrateTip");
                row.appendChild(inf);
                list.appendChild(row);
            });
            panel.appendChild(list);
            this.appendClanAdminCheck(panel, el, btn, net);
            const form = el("div", "clan-create");
            const input = el("input", "clan-create-input");
            input.type = "text";
            input.maxLength = 6;
            input.placeholder = this.t("clan.ph");
            input.value = keepCreate;
            const msg = el("div", "clan-msg");
            const submit = () => {
                const v = input.value.trim();
                if (!/^[A-Za-z0-9]{2,6}$/.test(v)) { msg.textContent = this.t("clan.bad"); return; }
                msg.textContent = "";
                net.sendClan({ a: "create", n: v });
            };
            input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") submit(); });
            input.addEventListener("keyup", (e) => e.stopPropagation());
            form.appendChild(input);
            form.appendChild(btn(this.t("clan.create"), "", submit));
            panel.appendChild(form);
            panel.appendChild(msg);
            return;
        }

        if (me.owner && me.requests && me.requests.length) {
            panel.appendChild(el("div", "clan-sub", this.t("clan.pending")));
            me.requests.forEach((r) => {
                const row = el("div", "clan-row");
                row.appendChild(el("span", "clan-name", r.name));
                row.appendChild(btn(this.t("clan.accept"), "ok", () => net.sendClan({ a: "accept", m: r.m })));
                row.appendChild(btn(this.t("clan.reject"), "bad", () => net.sendClan({ a: "reject", m: r.m })));
                panel.appendChild(row);
            });
        }
        this.appendClanAdminCheck(panel, el, btn, net);
        panel.appendChild(el("div", "clan-sub", this.t("clan.members")));
        const members = el("div", "clan-list");
        me.members.forEach((m) => {
            const row = el("div", "clan-row");
            row.appendChild(el("span", "clan-name", (m.owner ? "★ " : "") + m.name));
            if (m.owner) row.appendChild(el("span", "clan-count", this.t("clan.owner")));
            else if (me.owner) row.appendChild(btn(this.t("clan.kick"), "bad", () => net.sendClan({ a: "kick", m: m.m })));
            if (!m.owner) {
                if (me.spy) {
                    const tr = btn(T("clan.betray", { c: 1500 }), "bad", () => net.sendClan({ a: "betray", m: m.m }));
                    tr.title = T("clan.betrayTip");
                    row.appendChild(tr);
                } else if (m.name !== String(this.core.gameManager?.player?.name || "")) {
                    const ck = btn(T("clan.check", { c: 150 }), "", () => net.sendClan({ a: "unmask", m: m.m }));
                    ck.title = T("clan.checkTip");
                    row.appendChild(ck);
                }
            }
            members.appendChild(row);
        });
        panel.appendChild(members);
        if (me.spy) panel.appendChild(el("div", "clan-sub", "🕵 " + T("clan.spyYou")));
        // Players wearing our clan's tag who are not on our list: fake tags
        const names = new Set(me.members.map((x) => x.name));
        const suspects = (this.core.gameManager?.players || []).filter((p) => p && p.id !== this.core.gameManager?.player?.id
            && Player.clanTags.get(p.id) === me.name && !names.has(p.name));
        if (suspects.length) {
            panel.appendChild(el("div", "clan-sub", T("clan.suspects")));
            suspects.forEach((p) => {
                const row = el("div", "clan-row");
                row.appendChild(el("span", "clan-name", p.name || "?"));
                const ck = btn(T("clan.check", { c: 150 }), "bad", () => net.sendClan({ a: "unmask", p: p.id }));
                ck.title = T("clan.checkTip");
                row.appendChild(ck);
                panel.appendChild(row);
            });
        }
        const chat = el("div", "clan-create");
        const ci = el("input", "clan-chat-input");
        ci.type = "text";
        ci.maxLength = 100;
        ci.placeholder = this.t("clan.chat");
        ci.value = keepChat;
        const send = () => {
            const v = ci.value.trim();
            if (!v) return;
            ci.value = "";
            net.sendClan({ a: "chat", t: v });
        };
        ci.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") send(); });
        ci.addEventListener("keyup", (e) => e.stopPropagation());
        chat.appendChild(ci);
        chat.appendChild(btn(this.t("clan.send"), "", send));
        panel.appendChild(chat);
        panel.appendChild(btn(this.t("clan.leave"), "bad clan-leave", () => net.sendClan({ a: "leave" })));
        if (hadChatFocus) ci.focus();
    }

    // The game owner can check any player that wears a clan tag (fake tags and hidden spies), free of charge
    appendClanAdminCheck (panel, el, btn, net) {
        if (!this.isOwnerView()) return;
        const players = (this.core.gameManager?.players || []).filter((p) => p && Player.clanTags.get(p.id));
        panel.appendChild(el("div", "clan-sub", "\uD83D\uDEE1 " + T("clan.adminCheck")));
        if (!players.length) {
            panel.appendChild(el("div", "clan-empty", T("clan.adminNone")));
            return;
        }
        players.forEach((p) => {
            const row = el("div", "clan-row");
            row.appendChild(el("span", "clan-name", `[${Player.clanTags.get(p.id)}] ${p.name || "?"}`));
            const ck = btn(T("clan.checkFree"), "bad", () => net.sendClan({ a: "unmask", p: p.id }));
            ck.title = T("clan.checkTip");
            row.appendChild(ck);
            panel.appendChild(row);
        });
    }

    focusChatInput () {
        const input = this.DOM?.chat?.input;
        if (!input || typeof input.focus !== "function") return false;
        input.focus();
        const textLength = typeof input.value === "string" ? input.value.length : 0;
        if (typeof input.setSelectionRange === "function") {
            input.setSelectionRange(textLength, textLength);
        }
        return true;
    }

    disableChatButtonElementForSeconds (seconds) {
        if (!this.DOM.chat.button) return;

        this.DOM.chat.button.disabled = true;
        let timeRemaining = seconds;
        const originalText = this.DOM.chat.button.textContent;

        const updateTimer = () => {
            if (timeRemaining > 0) {
                this.DOM.chat.button.textContent = `${timeRemaining}s`;
                timeRemaining -= 1;
            } else {
                clearInterval(this.timerInterval);
                this.DOM.chat.button.disabled = false;
                this.DOM.chat.button.textContent = originalText;
            }
        };

        updateTimer(); // Update immediately
        this.timerInterval = setInterval(updateTimer, 1000); // Update every second
    }

    addPlayButtonListener () {
        if (!this.DOM.menu.playButton) return;

        this.DOM.menu.playButton.addEventListener("click", async () => {
            // Skin is picked on the menu card itself, so Play joins right away
            // (the old "Choose Your Skin" step asked for the same choice twice).
            this.core?.musicManager?.handleUserGestureStart?.();
            this.queueTutorialForFirstMatch();
            await this.startGameWithSelectedSkin();
    });
}

    async startGameWithSelectedSkin () {
        // Always start each match with Group Troops OFF in UI.
        // Do not send this packet before join; server can disconnect pre-join gameplay messages.
        this.syncGroupTroopsState(false, false);

        const playerName = this.extractPlayerName();
        localStorage.setItem("playerName", playerName);
        
        // Equipped skin: prefer DB-selected name, else cached numeric id
        let equippedSkinName = this.core.networkManager.loggedIn ? this.core.networkManager.userData?.selected_skin : null;
        const cachedNumeric = Number(localStorage.getItem('equippedSkin')) || 0;
        const cachedName = localStorage.getItem('equippedSkinName') || null;

        if (!equippedSkinName && cachedName) equippedSkinName = cachedName;

        let equippedSkinByte = 0;
        if (equippedSkinName && SkinCache.supabaseNameToId.has(equippedSkinName)) {
            equippedSkinByte = SkinCache.supabaseNameToId.get(equippedSkinName);
        } else if (!isNaN(cachedNumeric) && cachedNumeric > 0) {
            equippedSkinByte = cachedNumeric;
        }

        equippedSkinByte = Math.max(0, Math.min(255, equippedSkinByte));

        let currentSkin = this.availableSkins[this.currentSkinIndex] || null;
        if (equippedSkinName) {
            const byName = this.availableSkins.find((s) => s.name === equippedSkinName);
            if (byName) currentSkin = byName;
        }
        try {
            await this.updateToolbarAccentForSkin(currentSkin);
        } catch (error) {
            console.warn("Failed to update skin accent before join:", error);
        }

        console.log('Joining game with skin (byte):', equippedSkinByte, 'name:', equippedSkinName);
        try {
            this.core.handlePlayButtonPress(playerName, equippedSkinByte);
        } catch (error) {
            console.error("Failed to start match from Play button:", error);
            this.core?.setGameplayActive?.(false);
            this.notifySystemWarning?.(this.t("ui.startFailed"));
        }
    }

    async showPrePlaySkinPrompt () {
        // If only Default is available, retry Supabase fetch before opening prompt.
        if (!Array.isArray(this.availableSkins) || this.availableSkins.length <= 1) {
            try {
                await this.loadSupabaseSkins();
            } catch (error) {
                console.warn("Supabase skin reload before prompt failed:", error);
            }
        }

        if (!Array.isArray(this.availableSkins) || this.availableSkins.length === 0) {
            return true;
        }

        if (this.prePlaySkinPromptElement?.parentNode) {
            this.prePlaySkinPromptElement.parentNode.removeChild(this.prePlaySkinPromptElement);
        }

        return await new Promise((resolve) => {
            let selectedIndex = Math.max(0, Math.min(this.currentSkinIndex || 0, this.availableSkins.length - 1));

            const close = (result) => {
                if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
                this.prePlaySkinPromptElement = null;
                resolve(Boolean(result));
            };

            const renderCards = () => {
                grid.innerHTML = "";
                this.availableSkins.forEach((skin, index) => {
                    const card = document.createElement("button");
                    card.type = "button";
                    card.className = "preplay-skin-card";
                    if (index === selectedIndex) card.classList.add("selected");
                    card.title = skin.name || "Skin";
                    card.setAttribute("aria-label", skin.name || "Skin");

                    if (skin.url) {
                        const img = document.createElement("img");
                        img.src = skin.url;
                        img.alt = skin.name || "Skin";
                        card.appendChild(img);
                    } else {
                        const ph = document.createElement("div");
                        ph.className = "preplay-skin-placeholder";
                        ph.textContent = this.t("ui.default");
                        card.appendChild(ph);
                    }

                    card.addEventListener("click", async () => {
                        selectedIndex = index;
                        this.currentSkinIndex = index;
                        // Highlight right away; saving the choice remotely can take a while
                        grid.querySelectorAll(".preplay-skin-card.selected").forEach((el) => el.classList.remove("selected"));
                        card.classList.add("selected");
                        await this.selectCurrentSkin({ persistRemote: true, refreshLibrary: false });
                    });

                    grid.appendChild(card);
                });
            };

            const overlay = document.createElement("div");
            overlay.className = "preplay-skin-overlay";

            const modal = document.createElement("div");
            modal.className = "preplay-skin-modal";

            const title = document.createElement("h3");
            title.textContent = this.t("ui.chooseSkin");

            const subtitle = document.createElement("div");
            subtitle.className = "preplay-skin-subtitle";
            subtitle.textContent = this.t("ui.chooseSkinSub");

            const grid = document.createElement("div");
            grid.className = "preplay-skin-grid";

            const actions = document.createElement("div");
            actions.className = "preplay-skin-actions";

            const cancelBtn = document.createElement("button");
            cancelBtn.type = "button";
            cancelBtn.className = "preplay-skin-btn secondary";
            cancelBtn.textContent = this.t("ui.cancel");
            cancelBtn.addEventListener("click", () => close(false));

            const randomBtn = document.createElement("button");
            randomBtn.type = "button";
            randomBtn.className = "preplay-skin-btn";
            randomBtn.textContent = this.t("ui.random");
            randomBtn.addEventListener("click", async () => {
                const minIndex = this.availableSkins.length > 1 ? 1 : 0;
                const randomIndex = Math.floor(Math.random() * (this.availableSkins.length - minIndex)) + minIndex;
                selectedIndex = randomIndex;
                this.currentSkinIndex = randomIndex;
                await this.selectCurrentSkin({ persistRemote: true, refreshLibrary: false });
                close(true);
            });

            const playBtn = document.createElement("button");
            playBtn.type = "button";
            playBtn.className = "preplay-skin-btn primary";
            playBtn.textContent = this.t("ui.start");
            playBtn.addEventListener("click", async () => {
                this.currentSkinIndex = selectedIndex;
                await this.selectCurrentSkin({ persistRemote: true, refreshLibrary: false });
                close(true);
            });

            actions.appendChild(cancelBtn);
            actions.appendChild(randomBtn);
            actions.appendChild(playBtn);

            modal.appendChild(title);
            modal.appendChild(subtitle);
            modal.appendChild(actions);
            modal.appendChild(grid);

            overlay.appendChild(modal);
            overlay.addEventListener("click", (event) => {
                if (event.target === overlay) close(false);
            });

            document.body.appendChild(overlay);
            this.prePlaySkinPromptElement = overlay;
            renderCards();
        });
    }

    addContinueButtonListener () {
        if (!this.DOM.game.over.continueButton) return;
        this.DOM.game.over.continueButton.addEventListener("click", () => {
            this.showGameOverContainer(false);
            this.showMenuUIElements(true);
        });
    }

    isGameOverVisible () {
        return this.DOM?.game?.over?.container?.style?.display === "flex";
    }

    // Death -> new match in one click: same name + equipped skin, no menu in between.
    async playAgain () {
        if (this._replaying || !this.isGameOverVisible()) return;
        this._replaying = true;
        try {
            this.core?.musicManager?.handleUserGestureStart?.();
            this.showGameOverContainer(false);
            await this.startGameWithSelectedSkin();
            // Safety net: never leave the player on an empty screen if the join stalls.
            setTimeout(() => {
                if (!this.core?._gameplayActive && !this.isGameOverVisible() && !this.menuOpen) {
                    this.showMenuUIElements(true);
                }
            }, 12000);
        } catch (error) {
            this.showMenuUIElements(true);
        } finally {
            setTimeout(() => { this._replaying = false; }, 1200);
        }
    }

    addPlayAgainListener () {
        document.getElementById("play-again-button")?.addEventListener("click", () => this.playAgain());
        document.addEventListener("keydown", (event) => {
            if (event.key !== "Enter" || event.repeat || !this.isGameOverVisible()) return;
            event.preventDefault();
            event.stopPropagation();
            this.playAgain();
        }, true);
    }

    // ----- Daily missions (menu card button + popover) -----
    missionLabel (mission) {
        const key = `missions.${mission.type}`;
        const n = mission.type === "score" ? Number(mission.target).toLocaleString(this.languageManager.getLanguage()) : mission.target;
        return this.t(key, { n });
    }

    initMissionsUI () {
        const btn = document.getElementById("daily-missions-btn");
        const panel = document.getElementById("daily-missions-panel");
        if (!btn || !panel) return;
        btn.addEventListener("click", (event) => {
            event.stopPropagation();
            const open = panel.hidden;
            if (open) this.renderMissions();
            panel.hidden = !open;
            btn.setAttribute("aria-expanded", String(open));
        });
        document.addEventListener("click", (event) => {
            if (panel.hidden || panel.contains(event.target)) return;
            panel.hidden = true;
            btn.setAttribute("aria-expanded", "false");
        });
        this.renderMissions();
    }

    renderMissions () {
        try {
            const panel = document.getElementById("daily-missions-panel");
            const badge = document.getElementById("daily-missions-badge");
            if (!panel) return;
            const state = getMissions();
            if (badge) {
                badge.textContent = `${countCompleted(state)}/${state.list.length}`;
                badge.classList.toggle("is-complete", countCompleted(state) === state.list.length);
            }
            panel.textContent = "";
            state.list.forEach((mission) => {
                const row = document.createElement("div");
                row.className = `daily-mission${mission.done ? " is-done" : ""}`;
                const check = document.createElement("span");
                check.className = "daily-mission-check";
                check.textContent = mission.done ? "\u2713" : "";
                const text = document.createElement("span");
                text.className = "daily-mission-text";
                text.textContent = this.missionLabel(mission);
                const prog = document.createElement("span");
                prog.className = "daily-mission-progress";
                prog.textContent = `${Math.floor(mission.progress)}/${mission.target}`;
                const bar = document.createElement("span");
                bar.className = "daily-mission-bar";
                bar.style.setProperty("--p", `${Math.min(100, (mission.progress / mission.target) * 100)}%`);
                row.append(check, text, prog, bar);
                panel.appendChild(row);
            });
            const foot = document.createElement("div");
            foot.className = "daily-missions-foot";
            foot.textContent = `${this.t("missions.resets")} \u00b7 ${this.t("missions.bonus", { n: MISSION_BONUS_XP })}`;
            panel.appendChild(foot);
            this.renderAchievements(panel);
        } catch (error) {}
    }

    // Returns the XP bonus granted for newly completed missions (and fires toast + sound).
    handleCompletedMissions (completed) {
        if (!Array.isArray(completed) || completed.length === 0) return 0;
        completed.forEach((mission) => {
            this.feedback.toast(this.t("missions.done"), `${this.missionLabel(mission)} \u00b7 ${this.t("missions.bonus", { n: MISSION_BONUS_XP })}`);
        });
        this.feedback.play("mission");
        this.renderMissions();
        return completed.length * MISSION_BONUS_XP;
    }

    // In-match bonus XP (mission completed while playing).
    grantBonusXp (amount) {
        if (!(amount > 0)) return null;
        try {
            if (this.core?.networkManager?.loggedIn) {
                this.core.networkManager._updateUserDataLocally?.(0, amount, 0, 0);
                return null;
            }
            const result = addXp(amount);
            if (result.leveledUp) {
                this.feedback.toast(this.t("toast.levelUp", { n: result.level }));
                setTimeout(() => this.feedback.play("levelup"), 350);
            }
            this.updateAccount?.();
            return result;
        } catch (error) {
            return null;
        }
    }

    onMissionProgress (type, value) {
        try {
            const bonus = this.handleCompletedMissions(reportMission(type, value));
            if (bonus > 0) {
                this.feedback.floatText(this.t("go.xp", { n: bonus }));
                this.grantBonusXp(bonus);
            }
            this.renderMissions();
        } catch (error) {}
    }

    // Level, rank title and XP fill of the local player (drawn under the name on the core).
    getMyLevelInfo () {
        try {
            const MAX_LEVEL = 40;
            const nm = this.core?.networkManager;
            const local = nm?.loggedIn ? null : getProgress();
            let level = local ? local.level : (nm?.userData?.progression?.level || 1);
            const xp = local ? local.xp : (nm?.userData?.progression?.xp || 0);
            level = Math.max(1, Math.min(level, MAX_LEVEL));
            const needed = local ? local.needed : (level < MAX_LEVEL ? calculateRequiredXP(level) : 0);
            return {
                level,
                title: this.t(`title.${titleKeyForLevel(level)}`),
                pct: needed ? Math.max(0, Math.min(1, xp / needed)) : 1
            };
        } catch (error) {
            return null;
        }
    }

    // Achievements: panel section, unlock toasts and the hooks fed by gameplay.
    achievementLabel (ach) {
        return this.t(`ach.${ach.id}`);
    }

    renderAchievements (panel) {
        try {
            const list = getAchievements();
            const head = document.createElement("div");
            head.className = "daily-missions-foot ach-head";
            head.textContent = `${this.t("ach.title")} \u00b7 ${countAchievementsDone()}/${list.length}`;
            panel.appendChild(head);
            // Pending ones first (closest to done on top), finished ones at the end.
            const sorted = list.slice().sort((a, b) => (a.done - b.done) || ((b.progress / b.target) - (a.progress / a.target)));
            sorted.forEach((ach) => {
                const row = document.createElement("div");
                row.className = `daily-mission${ach.done ? " is-done" : ""}`;
                const check = document.createElement("span");
                check.className = "daily-mission-check";
                check.textContent = ach.done ? "\u2713" : "";
                const text = document.createElement("span");
                text.className = "daily-mission-text";
                text.textContent = this.achievementLabel(ach);
                const prog = document.createElement("span");
                prog.className = "daily-mission-progress";
                prog.textContent = ach.done ? this.t("ach.xp", { n: ach.xp }) : `${Math.floor(ach.progress)}/${ach.target}`;
                const bar = document.createElement("span");
                bar.className = "daily-mission-bar";
                bar.style.setProperty("--p", `${Math.min(100, (ach.progress / ach.target) * 100)}%`);
                row.append(check, text, prog, bar);
                panel.appendChild(row);
            });
        } catch (error) {}
    }

    handleCompletedAchievements (completed) {
        if (!Array.isArray(completed) || completed.length === 0) return 0;
        let bonus = 0;
        completed.forEach((ach) => {
            bonus += ach.xp;
            this.feedback.toast(this.t("ach.unlocked"), `${this.achievementLabel(ach)} \u00b7 ${this.t("ach.xp", { n: ach.xp })}`);
        });
        this.feedback.play("mission");
        this.renderMissions();
        this.core?.networkManager?.sendAchievements?.();
        return bonus;
    }

    onAchievementProgress (metric, value) {
        try {
            const bonus = this.handleCompletedAchievements(reportAchievement(metric, value));
            if (bonus > 0) this.grantBonusXp(bonus);
        } catch (error) {}
    }

    // Called with every chat line: finds the boss kill / assist lines that name the local player.
    onBossChatLine (message) {
        try {
            const me = String(this.core?.gameManager?.player?.name || "");
            const text = String(message || "");
            if (!me || !text.startsWith(me)) return;
            const kind = BOSS_KINDS.find((k) => text.includes(k));
            if (text.startsWith(`${me} slayed `) && text.includes("BOSS SLAYER!")) {
                const bonus = this.handleCompletedAchievements(reportBossKill(kind));
                if (bonus > 0) this.grantBonusXp(bonus);
            } else if (text.startsWith(`${me} helped bring down `)) {
                this.onAchievementProgress("bossAssists", 1);
            }
        } catch (error) {}
    }

    onMatchAchievements (kills, score, timeMs) {
        let bonus = 0;
        bonus += this.handleCompletedAchievements(reportAchievement("matches", 1));
        bonus += this.handleCompletedAchievements(reportAchievement("kills", kills));
        bonus += this.handleCompletedAchievements(reportAchievement("score", score));
        bonus += this.handleCompletedAchievements(reportAchievement("timeMin", Math.floor(timeMs / 60000)));
        return bonus;
    }

    // First-steps card: three small building goals for new players, with an XP reward.
    initStarterCard () {
        try {
            if (!isStarterVisible()) return;
            let card = document.getElementById("starter-goals");
            if (!card) {
                card = document.createElement("div");
                card.id = "starter-goals";
                document.body.appendChild(card);
                // Only visible during a match, never on the main menu
                setInterval(() => {
                    const el = document.getElementById("starter-goals");
                    if (el) el.style.display = this.core?.gameManager?.player ? "" : "none";
                }, 500);
            }
            card.style.display = "none";
            this.renderStarterCard();
        } catch (error) {}
    }

    renderStarterCard () {
        try {
            const card = document.getElementById("starter-goals");
            if (!card) return;
            if (!isStarterVisible()) {
                card.remove();
                return;
            }
            const state = getStarter();
            card.textContent = "";
            const head = document.createElement("div");
            head.className = "starter-head";
            const title = document.createElement("span");
            title.textContent = this.t("starter.title");
            const close = document.createElement("button");
            close.type = "button";
            close.className = "starter-close";
            close.textContent = "\u00d7";
            close.addEventListener("click", () => {
                dismissStarter();
                card.remove();
            });
            head.append(title, close);
            card.appendChild(head);
            STARTER_GOALS.forEach((goal) => {
                const done = Boolean(state.done[goal.id]);
                const row = document.createElement("div");
                row.className = `starter-row${done ? " is-done" : ""}`;
                const check = document.createElement("span");
                check.className = "starter-check";
                check.textContent = done ? "\u2713" : "";
                const text = document.createElement("span");
                text.className = "starter-text";
                text.textContent = this.t(`starter.${goal.id}`);
                const prog = document.createElement("span");
                prog.className = "starter-progress";
                prog.textContent = `${Math.min(goal.target, Number(state.progress[goal.id]) || 0)}/${goal.target}`;
                row.append(check, text, prog);
                card.appendChild(row);
            });
            const hint = document.createElement("div");
            hint.className = "starter-hint";
            hint.textContent = this.t("starter.hint", { n: STARTER_FINISH_XP });
            card.appendChild(hint);
        } catch (error) {}
    }

    onStarterProgress (id, amount = 1) {
        try {
            if (!isStarterVisible()) return;
            const { completed, finished } = reportStarter(id, amount);
            let bonus = 0;
            completed.forEach(() => {
                bonus += STARTER_GOAL_XP;
                this.feedback.toast(this.t("starter.done"), this.t("starter.reward", { n: STARTER_GOAL_XP }));
            });
            if (finished) {
                bonus += STARTER_FINISH_XP;
                this.feedback.toast(this.t("starter.allDone"), this.t("starter.reward", { n: STARTER_FINISH_XP }));
                try { window.dispatchEvent(new Event("warhex:starter-finished")); } catch (error) {}
            }
            if (completed.length) this.feedback.play("mission");
            if (bonus > 0) {
                this.feedback.floatText(this.t("go.xp", { n: bonus }));
                this.grantBonusXp(bonus);
            }
            this.renderStarterCard();
            if (finished) setTimeout(() => this.renderStarterCard(), 7000);
        } catch (error) {}
    }

    onBuildingPlaced (buildingType) {
        try {
            this.feedback.play("build");
            this.onMissionProgress("build", 1);
            this.onAchievementProgress("builds", 1);
            if (buildingType === BuildingTypes.SIMPLE_TURRET || buildingType === BuildingTypes.SNIPER_TURRET) {
                this.onMissionProgress("turret", 1);
                this.onAchievementProgress("turrets", 1);
                this.onStarterProgress("turrets", 1);
            } else if (buildingType === BuildingTypes.GENERATOR) {
                this.onStarterProgress("generator", 1);
            } else if (buildingType === BuildingTypes.BARRACKS) {
                this.onStarterProgress("barracks", 1);
            }
        } catch (error) {}
    }

    showProtectedChip (show) {
        try {
            let chip = document.getElementById("wh-protect-chip");
            if (!show) {
                if (chip) chip.remove();
                return;
            }
            if (!chip) {
                chip = document.createElement("div");
                chip.id = "wh-protect-chip";
                chip.setAttribute("role", "status");
                document.body.appendChild(chip);
            }
            chip.textContent = this.t("hud.protected");
        } catch (error) {}
    }

    // Fills the three numbers, personal-best line and XP summary on the game-over screen.
    showMatchSummary (score, extra = {}) {
        try {
            const safeScore = Math.max(0, Math.floor(Number(score) || 0));
            const kills = Math.max(0, Math.floor(Number(extra.kills) || 0));
            const startedAt = this.core?.gameManager?.stats?.time;
            const timeMs = startedAt ? Math.max(0, Date.now() - startedAt) : 0;
            const killsEl = document.getElementById("game-over-kills");
            if (killsEl) killsEl.textContent = String(kills);

            const result = recordMatch({ score: safeScore, kills, timeMs });
            const recordEl = document.getElementById("game-over-record");
            if (recordEl) {
                recordEl.hidden = false;
                recordEl.classList.toggle("is-new", result.newScoreRecord);
                recordEl.textContent = result.newScoreRecord
                    ? this.t("go.newRecord")
                    : this.t("go.toRecord", { n: result.pointsToRecord.toLocaleString(this.languageManager.getLanguage()) });
                if (!result.newScoreRecord && result.pointsToRecord <= 0) recordEl.hidden = true;
            }

            if (kills > 0) this.feedback.play("kill");

            const missionXp = this.handleCompletedMissionsForMatch(kills, safeScore, timeMs) + this.onMatchAchievements(kills, safeScore, timeMs);
            const xpEl = document.getElementById("game-over-xp");
            let line = "";
            if (this.core?.networkManager?.loggedIn) {
                const serverXp = Math.max(0, Math.floor(Number(extra.xp) || 0));
                if (missionXp > 0) this.grantBonusXp(missionXp);
                if (serverXp + missionXp > 0) line = this.t("go.xp", { n: serverXp + missionXp });
            } else {
                const gained = xpForMatch({ score: safeScore, kills, timeMs }) + missionXp;
                const progress = addXp(gained);
                line = this.t("go.xp", { n: gained });
                if (progress.leveledUp) {
                    line += ` \u00b7 ${this.t("go.levelUp", { n: progress.level })}`;
                    setTimeout(() => this.feedback.play("levelup"), 500);
                }
                this.updateAccount?.();
            }
            if (xpEl) {
                xpEl.hidden = !line;
                xpEl.textContent = line;
            }
            showMatchExtras({ score: safeScore, kills, timeMs });
        } catch (error) {}
    }

    handleCompletedMissionsForMatch (kills, score, timeMs) {
        let bonus = 0;
        bonus += this.handleCompletedMissions(reportMission("kills", kills));
        bonus += this.handleCompletedMissions(reportMission("score", score));
        bonus += this.handleCompletedMissions(reportMission("time", Math.floor(timeMs / 60000)));
        return bonus;
    }

    addMenuDialogButtonListener () {
        const dialogButton = document.getElementById("menu-dialog-button");
        if (dialogButton) {
            dialogButton.addEventListener("click", () => {
                this.hideMenuDialog();
            });
        }
    }

    addTutorialButtonListener () {
        const tutorialButton = document.getElementById("tutorial-button");
        if (!tutorialButton) return;

        tutorialButton.addEventListener("click", async () => {
            this.core?.musicManager?.handleUserGestureStart?.();
            this.tutorialPendingStart = true;
            this.tutorialQuickPending = false; // Tutorial link = full 36-step tutorial
            this.notifySystemInfo(this.tutorialText(
                "Iniciando tutorial. Aguarde a entrada na partida...",
                "Starting tutorial. Waiting to enter the match...",
                "Iniciando tutorial. Espera para entrar en la partida..."
            ));
            await this.startGameWithSelectedSkin();
        });
    }

    // Brand-new players get the guided tutorial once, on their first match.
    // A saved player name means this browser has played before.
    queueTutorialForFirstMatch () {
        try {
            const seenKey = "warhex_first_match_seen";
            if (localStorage.getItem(seenKey) === "1") return;
            localStorage.setItem(seenKey, "1");
            if (localStorage.getItem("playerName")) return;
            this.tutorialPendingStart = true;
            this.tutorialQuickPending = true; // brand-new players get the short tour
        } catch (error) {}
    }

    openTutorial () {
        if (this.tutorialModeActive && this.tutorialOverlay) {
            this.tutorialOverlay.style.display = "flex";
            this.showTutorialStep();
            return;
        }

        const player = this.core?.gameManager?.player;
        const camera = this.core?.camera;
        if (!player || !camera) return;

        const countByTypes = (types) => {
            const list = Array.isArray(types) ? types : [types];
            const wanted = new Set(list.map((type) => Number(type)));
            return (player.buildings || []).reduce((count, building) => {
                if (!building || building.removeFlag) return count;
                return wanted.has(Number(building.type)) ? count + 1 : count;
            }, 0);
        };

        this.tutorialModeActive = true;
        this.tutorialStartedAt = Date.now();
        this.tutorialInitialCameraState = {
            x: Number(camera.targetPosition?.x) || Number(camera.x) || 0,
            y: Number(camera.targetPosition?.y) || Number(camera.y) || 0,
            zoom: Number(camera.targetZoom) || Number(camera.zoom) || 1
        };
        this.tutorialBaselineCounts = {
            generator: countByTypes(BuildingTypes.GENERATOR),
            wall: countByTypes(BuildingTypes.WALL),
            turret: countByTypes([BuildingTypes.SIMPLE_TURRET, BuildingTypes.SNIPER_TURRET]),
            barracks: countByTypes(BuildingTypes.BARRACKS),
            house: countByTypes(BuildingTypes.HOUSE),
            armory: countByTypes(BuildingTypes.ARMORY),
            sniperTurret: countByTypes(BuildingTypes.SNIPER_TURRET)
        };

        const tt = (pt, en, es) => this.tutorialText(pt, en, es);
        this.tutorialSteps = [
            {
                key: "intro",
                title: tt("Bem-vindo ao Tutorial Completo", "Welcome to the Full Tutorial", "Bienvenido al Tutorial Completo"),
                content: tt(
                    "Voce vai aprender base, economia, defesa, tropas e comandos principais em uma partida real.",
                    "You will learn base building, economy, defense, troops, and core commands in a real match.",
                    "Vas a aprender base, economia, defensa, tropas y comandos clave en una partida real."
                ),
                action: tt("Objetivo: leia e clique em Proxima para iniciar.", "Goal: read and click Next to start.", "Objetivo: lee y haz clic en Siguiente para empezar."),
                pointerText: tt("Tutorial passo a passo", "Step-by-step tutorial", "Tutorial paso a paso")
            },
            {
                key: "enemy",
                title: tt("Treino Contra Oponente", "Practice Against an Opponent", "Practica Contra un Oponente"),
                content: tt(
                    "O tutorial foi montado para praticar contra adversario ativo (normalmente bots no servidor).",
                    "This tutorial is designed to practice against an active opponent (usually server bots).",
                    "Este tutorial esta hecho para practicar contra un oponente activo (normalmente bots del servidor)."
                ),
                action: tt(
                    "Objetivo: aguarde aparecer pelo menos 1 oponente no leaderboard.",
                    "Goal: wait until at least 1 opponent appears on the leaderboard.",
                    "Objetivo: espera hasta que aparezca al menos 1 oponente en el leaderboard."
                ),
                targetSelector: "#leaderboard-container",
                pointerText: tt("Aqui aparecem os oponentes", "Opponents appear here", "Aqui aparecen los oponentes")
            },
            {
                key: "nick_focus",
                title: tt("Focar Base Pelo Nick", "Focus Base by Nickname", "Enfocar Base por Nick"),
                content: tt(
                    "Clique no nick de um jogador no leaderboard para centralizar camera na base dele.",
                    "Click a player's nickname in the leaderboard to center the camera on their base.",
                    "Haz clic en el nick de un jugador en el leaderboard para centrar la camara en su base."
                ),
                action: tt("Objetivo: clique em um nome no leaderboard.", "Goal: click a name in the leaderboard.", "Objetivo: haz clic en un nombre del leaderboard."),
                targetSelector: "#leaderboard-container",
                pointerText: tt("Clique no nick aqui", "Click a nickname here", "Haz clic en un nick aqui")
            },
            {
                key: "camera",
                title: tt("Movimento da Camera", "Camera Movement", "Movimiento de Camara"),
                content: tt(
                    "Use WASD ou setas para mover camera. Tambem pode arrastar com o mouse.",
                    "Use WASD or arrow keys to move the camera. You can also drag with the mouse.",
                    "Usa WASD o flechas para mover la camara. Tambien puedes arrastrar con el mouse."
                ),
                action: tt("Objetivo: mova a camera um pouco para continuar.", "Goal: move the camera a bit to continue.", "Objetivo: mueve un poco la camara para continuar."),
                pointerText: tt("Mova com WASD", "Move with WASD", "Mueve con WASD")
            },
            {
                key: "power_info",
                title: tt("Aura (Recurso Principal)", "Aura (Main Resource)", "Aura (Recurso Principal)"),
                content: tt(
                    "Tudo no jogo consome Aura: construir, expandir e fortalecer a base.",
                    "Everything in the game consumes Aura: building, expanding, and strengthening your base.",
                    "Todo en el juego consume Aura: construir, expandir y fortalecer tu base."
                ),
                action: tt("Objetivo: observe sua Aura e clique em Proxima.", "Goal: check your Aura and click Next.", "Objetivo: mira tu Aura y haz clic en Siguiente."),
                targetSelector: "#power",
                pointerText: tt("Sua Aura fica aqui", "Your Aura is here", "Tu Aura esta aqui")
            },
            {
                key: "select_generator",
                title: tt("Selecionar Generator", "Select Generator", "Seleccionar Generator"),
                content: tt(
                    "Generator acelera sua economia para o mid/late game.",
                    "Generator boosts your economy for mid/late game.",
                    "Generator acelera tu economia para mid/late game."
                ),
                action: tt("Objetivo: clique no icone de Generator na barra inferior.", "Goal: click the Generator icon in the bottom bar.", "Objetivo: haz clic en el icono de Generator en la barra inferior."),
                targetBuildingType: BuildingTypes.GENERATOR,
                pointerText: tt("Clique no Generator", "Click Generator", "Haz clic en Generator")
            },
            {
                key: "generator",
                title: tt("Construir Generator", "Build Generator", "Construir Generator"),
                content: tt(
                    "Com o Generator selecionado, posicione no mapa para aumentar geracao de Aura.",
                    "With Generator selected, place it on the map to increase Aura generation.",
                    "Con Generator seleccionado, colocarlo en el mapa para aumentar la generacion de Aura."
                ),
                action: tt("Objetivo: coloque 1 Generator.", "Goal: place 1 Generator.", "Objetivo: coloca 1 Generator."),
                targetBuildingType: BuildingTypes.GENERATOR,
                pointerText: tt("Posicione um Generator", "Place a Generator", "Coloca un Generator")
            },
            {
                key: "select_house",
                title: tt("Selecionar House", "Select House", "Seleccionar House"),
                content: tt(
                    "House aumenta populacao maxima para voce produzir mais unidades.",
                    "House increases max population so you can produce more units.",
                    "House aumenta la poblacion maxima para producir mas unidades."
                ),
                action: tt("Objetivo: clique no icone de House.", "Goal: click the House icon.", "Objetivo: haz clic en el icono de House."),
                targetBuildingType: BuildingTypes.HOUSE,
                pointerText: tt("Clique na House", "Click House", "Haz clic en House")
            },
            {
                key: "house",
                title: tt("Construir House", "Build House", "Construir House"),
                content: tt(
                    "Sem populacao livre suas barracks param de gerar tropas.",
                    "Without free population, your barracks stop producing troops.",
                    "Sin poblacion libre, tus barracks dejan de generar tropas."
                ),
                action: tt("Objetivo: coloque 1 House.", "Goal: place 1 House.", "Objetivo: coloca 1 House."),
                targetBuildingType: BuildingTypes.HOUSE,
                pointerText: tt("Posicione uma House", "Place a House", "Coloca una House")
            },
            {
                key: "select_wall",
                title: tt("Selecionar Wall", "Select Wall", "Seleccionar Wall"),
                content: tt(
                    "Wall segura investidas e da tempo para suas torres reagirem.",
                    "Wall holds enemy pushes and buys time for your turrets to react.",
                    "Wall frena ataques y da tiempo para que tus torres reaccionen."
                ),
                action: tt("Objetivo: clique no icone de Wall.", "Goal: click the Wall icon.", "Objetivo: haz clic en el icono de Wall."),
                targetBuildingType: BuildingTypes.WALL,
                pointerText: tt("Clique na Wall", "Click Wall", "Haz clic en Wall")
            },
            {
                key: "wall",
                title: tt("Construir Wall", "Build Wall", "Construir Wall"),
                content: tt("Feche pontos de entrada proximos da sua base.", "Close entry points near your base.", "Cierra puntos de entrada cerca de tu base."),
                action: tt("Objetivo: coloque 1 Wall.", "Goal: place 1 Wall.", "Objetivo: coloca 1 Wall."),
                targetBuildingType: BuildingTypes.WALL,
                pointerText: tt("Coloque uma Wall", "Place a Wall", "Coloca una Wall")
            },
            {
                key: "select_turret",
                title: tt("Selecionar Turret", "Select Turret", "Seleccionar Turret"),
                content: tt(
                    "Turret dispara automaticamente e ajuda no controle defensivo.",
                    "Turret fires automatically and helps defensive control.",
                    "Turret dispara automaticamente y ayuda en el control defensivo."
                ),
                action: tt(
                    "Objetivo: clique no icone de Turret (Simple ou Sniper).",
                    "Goal: click a Turret icon (Simple or Sniper).",
                    "Objetivo: haz clic en un icono de Turret (Simple o Sniper)."
                ),
                targetBuildingType: BuildingTypes.SIMPLE_TURRET,
                pointerText: tt("Selecione uma Turret", "Select a Turret", "Selecciona una Turret")
            },
            {
                key: "turret",
                title: tt("Construir Turret", "Build Turret", "Construir Turret"),
                content: tt(
                    "Posicione Turret para cobrir suas paredes e proteger area vulneravel.",
                    "Place a Turret to cover your walls and protect weak areas.",
                    "Coloca Turret para cubrir tus walls y proteger zonas vulnerables."
                ),
                action: tt("Objetivo: coloque 1 Turret.", "Goal: place 1 Turret.", "Objetivo: coloca 1 Turret."),
                targetBuildingType: BuildingTypes.SIMPLE_TURRET,
                pointerText: tt("Coloque uma Turret", "Place a Turret", "Coloca una Turret")
            },
            {
                key: "select_sniper",
                title: tt("Selecionar Sniper Turret", "Select Sniper Turret", "Seleccionar Sniper Turret"),
                content: tt(
                    "Sniper Turret tem alcance alto e ajuda a segurar pressao de longe.",
                    "Sniper Turret has long range and helps hold pressure from far away.",
                    "Sniper Turret tiene largo alcance y ayuda a aguantar presion desde lejos."
                ),
                action: tt("Objetivo: clique no icone de Sniper Turret.", "Goal: click the Sniper Turret icon.", "Objetivo: haz clic en el icono de Sniper Turret."),
                targetBuildingType: BuildingTypes.SNIPER_TURRET,
                pointerText: tt("Clique na Sniper", "Click Sniper Turret", "Haz clic en Sniper Turret")
            },
            {
                key: "sniper",
                title: tt("Construir Sniper Turret", "Build Sniper Turret", "Construir Sniper Turret"),
                content: tt(
                    "Use sniper para cobertura de longo alcance e controle de aproximacoes.",
                    "Use sniper for long-range coverage and approach control.",
                    "Usa sniper para cobertura de largo alcance y control de aproximaciones."
                ),
                action: tt("Objetivo: coloque 1 Sniper Turret.", "Goal: place 1 Sniper Turret.", "Objetivo: coloca 1 Sniper Turret."),
                targetBuildingType: BuildingTypes.SNIPER_TURRET,
                pointerText: tt("Posicione a Sniper", "Place Sniper Turret", "Coloca Sniper Turret")
            },
            {
                key: "top_menu",
                title: tt("Menu Superior", "Top Menu", "Menu Superior"),
                content: tt(
                    "No topo voce acessa atalhos rapidos de macro como Defend, Save/Load e mais.",
                    "At the top you can access macro shortcuts like Defend, Save/Load and more.",
                    "En la parte superior accedes a atajos macro como Defend, Save/Load y mas."
                ),
                action: tt("Objetivo: abra o menu superior clicando em MENU.", "Goal: open the top menu by clicking MENU.", "Objetivo: abre el menu superior haciendo clic en MENU."),
                targetSelector: "#top-menu-pulltab",
                pointerText: tt("Abra o menu aqui", "Open menu here", "Abre el menu aqui"),
                closeTopMenu: true
            },
            {
                key: "defend",
                title: "Defend",
                content: tt(
                    "Defend salva seu layout e permite teclas de defesa/remount para reconstruir mais rapido.",
                    "Defend saves your layout and enables defense/remount hotkeys for faster rebuilding.",
                    "Defend guarda tu layout y habilita teclas de defensa/remount para reconstruir mas rapido."
                ),
                action: tt("Objetivo: clique em Defend e conclua o salvamento.", "Goal: click Defend and complete the save flow.", "Objetivo: haz clic en Defend y completa el guardado."),
                targetSelector: "#top-defend-btn",
                pointerText: tt("Clique em Defend", "Click Defend", "Haz clic en Defend"),
                openTopMenu: true
            },
            {
                key: "save_base",
                title: "Save Base",
                content: tt(
                    "Save Base salva seu layout atual para carregar depois com um clique/atalho.",
                    "Save Base stores your current layout so you can load it later with one click/hotkey.",
                    "Save Base guarda tu layout actual para cargarlo despues con un clic/atajo."
                ),
                action: tt("Objetivo: clique em Save Base e abra a tela de salvar.", "Goal: click Save Base and open the save screen.", "Objetivo: haz clic en Save Base y abre la pantalla de guardado."),
                targetSelector: "#top-save-base-btn",
                pointerText: tt("Clique em Save Base", "Click Save Base", "Haz clic en Save Base"),
                openTopMenu: true
            },
            {
                key: "load_base",
                title: "Load Base",
                content: tt("Load Base permite carregar layouts salvos (locais/publicos).", "Load Base lets you load saved layouts (local/public).", "Load Base permite cargar layouts guardados (local/publico)."),
                action: tt("Objetivo: clique em Load Base para abrir o menu.", "Goal: click Load Base to open the menu.", "Objetivo: haz clic en Load Base para abrir el menu."),
                targetSelector: "#top-load-base-btn",
                pointerText: tt("Clique em Load Base", "Click Load Base", "Haz clic en Load Base"),
                openTopMenu: true
            },
            {
                key: "theme_menu",
                title: "Theme",
                content: tt("No Theme voce ajusta aparencia e configuracoes visuais da partida.", "In Theme you adjust appearance and visual settings for the match.", "En Theme ajustas apariencia y configuraciones visuales de la partida."),
                action: tt("Objetivo: clique em Theme para abrir configuracoes.", "Goal: click Theme to open settings.", "Objetivo: haz clic en Theme para abrir configuraciones."),
                targetSelector: "#top-theme-btn",
                pointerText: tt("Clique em Theme", "Click Theme", "Haz clic en Theme"),
                openTopMenu: true
            },
            {
                key: "autogens",
                title: "Autogens",
                content: tt("Autogens tenta colocar geradores automaticamente para acelerar economia.", "Autogens tries to place generators automatically to speed up your economy.", "Autogens intenta colocar generators automaticamente para acelerar la economia."),
                action: tt("Objetivo: clique em Autogens.", "Goal: click Autogens.", "Objetivo: haz clic en Autogens."),
                targetSelector: "#top-autogens-btn",
                pointerText: tt("Clique em Autogens", "Click Autogens", "Haz clic en Autogens"),
                openTopMenu: true
            },
            {
                key: "externatk",
                title: "ExternaTK",
                content: tt("ExternaTK monta um padrao externo focado em pressao e controle de mapa.", "ExternaTK builds an outer pattern focused on pressure and map control.", "ExternaTK arma un patron externo enfocado en presion y control de mapa."),
                action: tt("Objetivo: clique em ExternaTK.", "Goal: click ExternaTK.", "Objetivo: haz clic en ExternaTK."),
                targetSelector: "#top-externatk-btn",
                pointerText: tt("Clique em ExternaTK", "Click ExternaTK", "Haz clic en ExternaTK"),
                openTopMenu: true
            },
            {
                key: "select_barracks",
                title: tt("Selecionar Barracks", "Select Barracks", "Seleccionar Barracks"),
                content: tt(
                    "Barracks produz tropas. Sem ela, voce nao consegue pressionar o inimigo.",
                    "Barracks produces troops. Without it, you cannot pressure the enemy.",
                    "Barracks produce tropas. Sin ella no puedes presionar al enemigo."
                ),
                action: tt("Objetivo: clique no icone de Barracks.", "Goal: click the Barracks icon.", "Objetivo: haz clic en el icono de Barracks."),
                targetBuildingType: BuildingTypes.BARRACKS,
                pointerText: tt("Clique na Barracks", "Click Barracks", "Haz clic en Barracks")
            },
            {
                key: "barracks",
                title: tt("Construir Barracks", "Build Barracks", "Construir Barracks"),
                content: tt("Posicione a Barracks para iniciar producao de unidades.", "Place Barracks to start unit production.", "Coloca Barracks para iniciar la produccion de unidades."),
                action: tt("Objetivo: coloque 1 Barracks.", "Goal: place 1 Barracks.", "Objetivo: coloca 1 Barracks."),
                targetBuildingType: BuildingTypes.BARRACKS,
                pointerText: tt("Coloque a Barracks", "Place Barracks", "Coloca Barracks")
            },
            {
                key: "select_armory",
                title: tt("Selecionar Armory", "Select Armory", "Seleccionar Armory"),
                content: tt("Armory libera upgrades de unidades para melhorar seu exercito.", "Armory unlocks unit upgrades to improve your army.", "Armory desbloquea upgrades de unidades para mejorar tu ejercito."),
                action: tt("Objetivo: clique no icone de Armory.", "Goal: click the Armory icon.", "Objetivo: haz clic en el icono de Armory."),
                targetBuildingType: BuildingTypes.ARMORY,
                pointerText: tt("Clique na Armory", "Click Armory", "Haz clic en Armory")
            },
            {
                key: "armory",
                title: tt("Construir Armory", "Build Armory", "Construir Armory"),
                content: tt("Com Armory voce evolui tropas (dano, mobilidade, resistencia etc.).", "With Armory, you upgrade troops (damage, mobility, durability, etc.).", "Con Armory mejoras tropas (dano, movilidad, resistencia, etc.)."),
                action: tt("Objetivo: coloque 1 Armory.", "Goal: place 1 Armory.", "Objetivo: coloca 1 Armory."),
                targetBuildingType: BuildingTypes.ARMORY,
                pointerText: tt("Posicione a Armory", "Place Armory", "Coloca Armory")
            },
            {
                key: "open_core_upgrades",
                title: tt("Painel do Core", "Core Panel", "Panel del Core"),
                content: tt("Clique no nucleo da sua base para abrir upgrades globais.", "Click your base core to open global upgrades.", "Haz clic en el nucleo de tu base para abrir mejoras globales."),
                action: tt("Objetivo: abra o painel do Core clicando no centro da sua base.", "Goal: open the Core panel by clicking your base center.", "Objetivo: abre el panel del Core haciendo clic en el centro de tu base."),
                targetSelector: "#upgrade-container",
                pointerText: tt("Abra upgrades do Core", "Open Core upgrades", "Abre mejoras del Core")
            },
            {
                key: "commander_buy",
                title: tt("Comprar Commander", "Buy Commander", "Comprar Commander"),
                content: tt("Commander e unidade forte para liderar ataques e suporte de linha de frente.", "Commander is a strong unit for leading attacks and frontline support.", "Commander es una unidad fuerte para liderar ataques y soporte de primera linea."),
                action: tt("Objetivo: compre Commander no painel do Core.", "Goal: buy Commander in the Core panel.", "Objetivo: compra Commander en el panel del Core."),
                targetSelector: "#upgrade-container",
                pointerText: tt("Compre o Commander", "Buy Commander", "Compra Commander")
            },
            {
                key: "upgrade_any",
                title: tt("Como Fazer Upgrade", "How to Upgrade", "Como Mejorar"),
                content: tt("Selecione uma construcao e clique em um upgrade no painel lateral.", "Select a building and click an upgrade in the side panel.", "Selecciona una construccion y haz clic en una mejora del panel lateral."),
                action: tt("Objetivo: aplique 1 upgrade em qualquer construcao.", "Goal: apply 1 upgrade to any building.", "Objetivo: aplica 1 mejora en cualquier construccion."),
                targetSelector: "#upgrade-container",
                pointerText: tt("Clique em um upgrade", "Click an upgrade", "Haz clic en una mejora")
            },
            {
                key: "sell_any",
                title: tt("Como Vender", "How to Sell", "Como Vender"),
                content: tt("Selecione construcoes e use Destroy/Sell All para recuperar parte da Aura.", "Select buildings and use Destroy/Sell All to recover part of your Aura.", "Selecciona construcciones y usa Destroy/Sell All para recuperar parte del Aura."),
                action: tt("Objetivo: venda 1 construcao com Destroy ou Sell All.", "Goal: sell 1 building with Destroy or Sell All.", "Objetivo: vende 1 construccion con Destroy o Sell All."),
                targetSelector: "#destroy-button",
                pointerText: tt("Use Destroy/Sell All", "Use Destroy/Sell All", "Usa Destroy/Sell All")
            },
            {
                key: "unit_select",
                title: tt("Selecionar Tropas", "Select Troops", "Seleccionar Tropas"),
                content: tt("Quando tropas nascerem, selecione com Q ou caixa de selecao com o mouse.", "When troops spawn, select them with Q or with mouse drag selection.", "Cuando aparezcan tropas, seleccionalas con Q o con caja de seleccion del mouse."),
                action: tt("Objetivo: selecione pelo menos 1 unidade.", "Goal: select at least 1 unit.", "Objetivo: selecciona al menos 1 unidad."),
                targetSelector: "#group-units-button",
                pointerText: tt("Selecione suas tropas", "Select your troops", "Selecciona tus tropas")
            },
            {
                key: "unit_move",
                title: tt("Mover Tropas da Base", "Move Troops from Base", "Mover Tropas de la Base"),
                content: tt("Com tropas selecionadas, use botao direito no mapa para enviar soldados.", "With troops selected, right-click the map to send soldiers.", "Con tropas seleccionadas, usa clic derecho en el mapa para enviar soldados."),
                action: tt("Objetivo: envie suas tropas com clique direito.", "Goal: move your troops with right-click.", "Objetivo: mueve tus tropas con clic derecho."),
                targetSelector: "#group-units-button",
                pointerText: tt("Clique direito para mover", "Right-click to move", "Clic derecho para mover")
            },
            {
                key: "group",
                title: "Group Troops",
                content: tt("Group Troops organiza melhor o movimento em bloco.", "Group Troops improves grouped movement control.", "Group Troops mejora el control de movimiento en bloque."),
                action: tt("Objetivo: ative o botao Group Troops.", "Goal: enable the Group Troops button.", "Objetivo: activa el boton Group Troops."),
                targetSelector: "#group-units-button",
                pointerText: tt("Ative Group Troops", "Enable Group Troops", "Activa Group Troops")
            },
            {
                key: "minimap_info",
                title: tt("Leitura de Mapa", "Map Awareness", "Lectura del Mapa"),
                content: tt("Use minimap, chat e leaderboard para tomar decisoes de defesa/ataque.", "Use minimap, chat and leaderboard for defense/attack decisions.", "Usa minimapa, chat y leaderboard para tomar decisiones de defensa/ataque."),
                action: tt("Objetivo: observe os paineis e clique em Proxima.", "Goal: check the panels and click Next.", "Objetivo: observa los paneles y haz clic en Siguiente."),
                targetSelector: "#minimap-container",
                pointerText: tt("Minimap para visao geral", "Minimap for overview", "Minimapa para vision general")
            },
            {
                key: "chat_send",
                title: "Chat",
                content: tt("Use chat para comunicar foco de ataque, defesa e pedidos de ajuda.", "Use chat to coordinate attack focus, defense and help requests.", "Usa el chat para coordinar foco de ataque, defensa y pedidos de ayuda."),
                action: tt("Objetivo: envie 1 mensagem no chat (ex.: 'oi').", "Goal: send 1 chat message (e.g. 'hi').", "Objetivo: envia 1 mensaje en el chat (ej.: 'hola')."),
                targetSelector: "#chat",
                pointerText: tt("Envie uma mensagem", "Send a message", "Envia un mensaje")
            },
            {
                key: "boss_info",
                title: this.t("tut.bossTitle"),
                content: this.t("tut.bossText"),
                action: this.t("tut.bossAction"),
                pointerText: this.t("tut.bossTitle")
            },
            {
                key: "finish",
                title: tt("Tutorial Concluido", "Tutorial Completed", "Tutorial Completado"),
                content: tt("Boa. Voce concluiu os fundamentos: economia, defesa, menu, tropas e controle.", "Nice. You completed the fundamentals: economy, defense, menus, troops and control.", "Bien. Completaste los fundamentos: economia, defensa, menus, tropas y control."),
                action: tt("Objetivo: clique em Encerrar para fechar o painel.", "Goal: click Close to close the panel.", "Objetivo: haz clic en Cerrar para cerrar el panel."),
                pointerText: tt("Pronto para jogar", "Ready to play", "Listo para jugar")
            }
        ];
        if (this.shouldUseCompactFfaTopMenu()) {
            const compactTopMenuBlockedSteps = new Set(["defend", "save_base", "load_base", "autogens", "externatk"]);
            this.tutorialSteps = this.tutorialSteps.filter((step) => !compactTopMenuBlockedSteps.has(step?.key));
            const topMenuStep = this.tutorialSteps.find((step) => step?.key === "top_menu");
            if (topMenuStep) {
                topMenuStep.content = tt(
                    "No topo do FFA voce acessa apenas atalhos rapidos de Tema e Discord.",
                    "At the top of FFA you only get quick shortcuts for Theme and Discord.",
                    "En la parte superior de FFA solo tienes accesos rapidos a Tema y Discord."
                );
            }
        }
        this.tutorialQuickMode = Boolean(this.tutorialQuickPending);
        this.tutorialQuickPending = false;
        if (this.tutorialQuickMode) {
            // Quick tour: build, Power, defend, units, group, upgrades.
            const quickKeys = ["generator", "power_info", "turret", "unit_select", "group", "upgrade_any", "boss_info", "finish"];
            const filtered = this.tutorialSteps.filter((step) => quickKeys.includes(step?.key));
            if (filtered.length >= 5) {
                this.tutorialSteps = quickKeys.map((key) => filtered.find((step) => step.key === key)).filter(Boolean);
            }
        }
        this.tutorialIndex = 0;
        this.tutorialLastStepKey = "";
        this.tutorialStepCompletion = {};
        this.tutorialActionMarks = {};
        this.syncGroupTroopsState(false, true);
        this.createTutorialOverlay();
        this.ensureTutorialGuideElements();
        this.showTutorialStep();
        if (this.tutorialPollTimer) clearInterval(this.tutorialPollTimer);
        this.tutorialPollTimer = setInterval(() => this.showTutorialStep(), 250);
        this.notifySystemInfo(this.tutorialText(
            "Tutorial iniciado. Siga os objetivos no painel.",
            "Tutorial started. Follow the objectives on the panel.",
            "Tutorial iniciado. Sigue los objetivos del panel."
        ));
    }

    createTutorialOverlay () {
        if (this.tutorialOverlay && this.tutorialOverlay.isConnected) {
            this.tutorialOverlay.style.display = "flex";
            return;
        }

        const overlay = document.createElement("div");
        overlay.id = "tutorial-overlay";
        overlay.className = "tutorial-overlay";

        const card = document.createElement("div");
        card.className = "tutorial-card";

        const title = document.createElement("h2");
        title.id = "tutorial-title";

        const progress = document.createElement("div");
        progress.id = "tutorial-progress";

        const content = document.createElement("p");
        content.id = "tutorial-content";

        const action = document.createElement("p");
        action.id = "tutorial-action";

        const status = document.createElement("p");
        status.id = "tutorial-status";

        const buttonsRow = document.createElement("div");
        buttonsRow.className = "tutorial-buttons-row";

        const skipBtn = document.createElement("button");
        skipBtn.textContent = this.tutorialText("Pular", "Skip", "Saltar");
        skipBtn.id = "tutorial-skip";
        skipBtn.className = "tutorial-button secondary";

        const nextBtn = document.createElement("button");
        nextBtn.textContent = this.tutorialText("Proxima", "Next", "Siguiente");
        nextBtn.id = "tutorial-next";
        nextBtn.className = "tutorial-button primary";

        const closeBtn = document.createElement("button");
        closeBtn.textContent = this.tutorialText("Encerrar", "Close", "Cerrar");
        closeBtn.id = "tutorial-close";
        closeBtn.className = "tutorial-button ghost";

        buttonsRow.appendChild(skipBtn);
        buttonsRow.appendChild(nextBtn);
        buttonsRow.appendChild(closeBtn);

        card.appendChild(title);
        card.appendChild(progress);
        card.appendChild(content);
        card.appendChild(action);
        card.appendChild(status);
        card.appendChild(buttonsRow);
        overlay.appendChild(card);
        document.body.appendChild(overlay);

        this.tutorialOverlay = overlay;

        skipBtn.addEventListener("click", () => {
            if (!this.tutorialModeActive) return;
            if (this.tutorialIndex < this.tutorialSteps.length - 1) {
                this.tutorialIndex += 1;
                this.showTutorialStep();
            }
        });

        nextBtn.addEventListener("click", () => {
            if (!this.tutorialModeActive) return;
            const progressData = this.getTutorialStepProgress(this.tutorialSteps[this.tutorialIndex]);
            if (!progressData.complete) return;
            if (this.tutorialIndex < this.tutorialSteps.length - 1) {
                this.tutorialIndex += 1;
                this.showTutorialStep();
            } else {
                this.closeTutorial();
            }
        });

        closeBtn.addEventListener("click", () => this.closeTutorial());
    }

    ensureTutorialGuideElements () {
        if (!this.tutorialFocusRing || !this.tutorialFocusRing.isConnected) {
            const focusRing = document.createElement("div");
            focusRing.id = "tutorial-focus-ring";
            focusRing.style.display = "none";
            document.body.appendChild(focusRing);
            this.tutorialFocusRing = focusRing;
        }

        if (!this.tutorialStepPointer || !this.tutorialStepPointer.isConnected) {
            const pointer = document.createElement("div");
            pointer.id = "tutorial-step-pointer";
            pointer.style.display = "none";

            const label = document.createElement("span");
            label.className = "tutorial-step-pointer-label";
            pointer.appendChild(label);

            document.body.appendChild(pointer);
            this.tutorialStepPointer = pointer;
        }
    }

    resolveTutorialStepTarget (step) {
        if (!step) return null;

        const candidates = [];
        if (Number.isFinite(Number(step.targetBuildingType))) {
            candidates.push(`#toolbar-container [data-building-type="${Number(step.targetBuildingType)}"]`);
        }
        if (typeof step.targetSelector === "string" && step.targetSelector.trim()) {
            candidates.push(step.targetSelector.trim());
        }

        for (const selector of candidates) {
            try {
                const found = document.querySelector(selector);
                if (found) return found;
            } catch (error) {}
        }

        return null;
    }

    clearTutorialGuides () {
        if (this.tutorialCurrentTarget?.classList) {
            this.tutorialCurrentTarget.classList.remove("tutorial-target-highlight");
        }
        this.tutorialCurrentTarget = null;

        if (this.tutorialFocusRing) {
            this.tutorialFocusRing.style.display = "none";
        }
        if (this.tutorialStepPointer) {
            this.tutorialStepPointer.style.display = "none";
        }
    }

    positionTutorialGuides (step, target) {
        this.ensureTutorialGuideElements();
        if (!this.tutorialFocusRing || !this.tutorialStepPointer || !target) {
            this.clearTutorialGuides();
            return;
        }

        if (this.tutorialCurrentTarget && this.tutorialCurrentTarget !== target) {
            this.tutorialCurrentTarget.classList.remove("tutorial-target-highlight");
        }

        this.tutorialCurrentTarget = target;
        target.classList.add("tutorial-target-highlight");

        const rect = target.getBoundingClientRect();
        if (!rect || rect.width < 2 || rect.height < 2) {
            this.clearTutorialGuides();
            return;
        }

        const padding = 8;
        const ringLeft = Math.max(4, rect.left - padding);
        const ringTop = Math.max(4, rect.top - padding);
        const ringWidth = Math.min(window.innerWidth - ringLeft - 4, rect.width + padding * 2);
        const ringHeight = Math.min(window.innerHeight - ringTop - 4, rect.height + padding * 2);

        this.tutorialFocusRing.style.display = "block";
        this.tutorialFocusRing.style.left = `${ringLeft}px`;
        this.tutorialFocusRing.style.top = `${ringTop}px`;
        this.tutorialFocusRing.style.width = `${Math.max(12, ringWidth)}px`;
        this.tutorialFocusRing.style.height = `${Math.max(12, ringHeight)}px`;

        const pointerLabel = this.tutorialStepPointer.querySelector(".tutorial-step-pointer-label");
        if (pointerLabel) {
            pointerLabel.textContent = step?.pointerText
                || step?.action
                || this.tutorialText("Siga esta etapa", "Follow this step", "Sigue este paso");
        }

        this.tutorialStepPointer.style.display = "flex";
        this.tutorialStepPointer.style.left = "-9999px";
        this.tutorialStepPointer.style.top = "-9999px";
        this.tutorialStepPointer.style.maxWidth = `${Math.max(170, Math.min(300, window.innerWidth - 20))}px`;
        this.tutorialStepPointer.dataset.placement = "top";

        const pointerRect = this.tutorialStepPointer.getBoundingClientRect();
        const pointerWidth = Math.max(170, pointerRect.width);
        const pointerHeight = Math.max(36, pointerRect.height);

        let placement = String(step?.pointerPlacement || "top").toLowerCase();
        if (!["top", "bottom"].includes(placement)) placement = "top";

        let pointerLeft = rect.left + (rect.width / 2) - (pointerWidth / 2);
        pointerLeft = Math.min(
            Math.max(8, pointerLeft),
            Math.max(8, window.innerWidth - pointerWidth - 8)
        );

        let pointerTop = placement === "bottom"
            ? rect.bottom + 14
            : rect.top - pointerHeight - 14;

        if (placement === "top" && pointerTop < 8) {
            placement = "bottom";
            pointerTop = rect.bottom + 14;
        } else if (placement === "bottom" && (pointerTop + pointerHeight) > (window.innerHeight - 8)) {
            placement = "top";
            pointerTop = rect.top - pointerHeight - 14;
        }

        pointerTop = Math.min(
            Math.max(8, pointerTop),
            Math.max(8, window.innerHeight - pointerHeight - 8)
        );

        this.tutorialStepPointer.dataset.placement = placement;
        this.tutorialStepPointer.style.left = `${pointerLeft}px`;
        this.tutorialStepPointer.style.top = `${pointerTop}px`;
    }

    showTutorialStep () {
        if (!this.tutorialOverlay || !this.tutorialModeActive) return;

        const step = this.tutorialSteps && this.tutorialSteps[this.tutorialIndex];
        if (!step) return;

        const title = document.getElementById("tutorial-title");
        const progress = document.getElementById("tutorial-progress");
        const content = document.getElementById("tutorial-content");
        const action = document.getElementById("tutorial-action");
        const status = document.getElementById("tutorial-status");
        const skipBtn = document.getElementById("tutorial-skip");
        const nextBtn = document.getElementById("tutorial-next");
        const closeBtn = document.getElementById("tutorial-close");
        let progressData = this.getTutorialStepProgress(step);
        const stepChanged = this.tutorialLastStepKey !== step.key;

        if (progressData.complete && step?.key && step.key !== "finish") {
            this.tutorialStepCompletion[step.key] = true;
        } else if (!progressData.complete && this.tutorialStepCompletion?.[step?.key]) {
            progressData = {
                complete: true,
                status: this.tutorialText(
                    "Concluido: etapa ja registrada.",
                    "Completed: step already recorded.",
                    "Completado: etapa ya registrada."
                )
            };
        }

        if (stepChanged) {
            if (step.closeTopMenu && typeof this._autoBuildShowMenu === "function") {
                this._autoBuildShowMenu();
            }
            if (step.openTopMenu && typeof this._autoBuildShowActions === "function") {
                this._autoBuildShowActions();
            }
            this.tutorialLastStepKey = step.key || "";
        }

        if (title) title.textContent = `${this.tutorialText("Tutorial", "Tutorial", "Tutorial")}: ${step.title}`;
        if (progress) {
            progress.textContent = this.tutorialText(
                `Etapa ${this.tutorialIndex + 1} de ${this.tutorialSteps.length}`,
                `Step ${this.tutorialIndex + 1} of ${this.tutorialSteps.length}`,
                `Paso ${this.tutorialIndex + 1} de ${this.tutorialSteps.length}`
            );
        }
        if (content) content.textContent = step.content;
        if (action) action.textContent = step.action;
        if (status) status.textContent = progressData.status;

        const target = this.resolveTutorialStepTarget(step);
        if (target) {
            this.positionTutorialGuides(step, target);
        } else {
            this.clearTutorialGuides();
        }

        if (skipBtn) {
            skipBtn.textContent = this.tutorialText("Pular", "Skip", "Saltar");
            skipBtn.style.display = this.tutorialIndex < this.tutorialSteps.length - 1 ? "inline-flex" : "none";
        }
        if (nextBtn) {
            if (this.tutorialIndex < this.tutorialSteps.length - 1) {
                nextBtn.textContent = this.tutorialText("Proxima", "Next", "Siguiente");
                nextBtn.disabled = !progressData.complete;
                nextBtn.style.opacity = progressData.complete ? "1" : "0.6";
            } else {
                nextBtn.textContent = this.tutorialText("Concluido", "Completed", "Completado");
                nextBtn.disabled = true;
                nextBtn.style.opacity = "0.7";
            }
        }
        if (closeBtn) {
            closeBtn.textContent = this.tutorialText("Encerrar", "Close", "Cerrar");
        }
    }

    getTutorialStepProgress (step) {
        if (!step) {
            return { complete: false, status: "" };
        }

        const player = this.core?.gameManager?.player;
        const opponents = Array.isArray(this.core?.gameManager?.players)
            ? this.core.gameManager.players.filter((enemy) => enemy && !enemy.removeFlag)
            : [];
        const camera = this.core?.camera;
        const baseline = this.tutorialBaselineCounts || {
            generator: 0,
            wall: 0,
            turret: 0,
            barracks: 0,
            house: 0,
            armory: 0,
            sniperTurret: 0
        };
        const selectedPlacementType = Number(this.core?.buildingManager?.selectedPlacementType);
        const selectedUnits = this.core?.unitManager?.selectedUnits || [];
        const totalUnits = Array.isArray(player?.units) ? player.units.length : 0;
        const movedUnitsAfterTutorialStart = Number(this.core?.unitManager?.lastMoveCommandAt || 0) > this.tutorialStartedAt;
        const actionsPanel = document.getElementById("top-menu-actions-panel");
        const actionsDisplay = actionsPanel
            ? (actionsPanel.style.display || window.getComputedStyle(actionsPanel).display)
            : "none";
        const settingsPanel = this.DOM?.settings?.panel;
        const settingsDisplay = settingsPanel
            ? (settingsPanel.style.display || window.getComputedStyle(settingsPanel).display)
            : "none";
        const actionMarks = this.tutorialActionMarks || {};
        const tt = (pt, en, es) => this.tutorialText(pt, en, es);

        const countByTypes = (types) => {
            if (!player) return 0;
            const list = Array.isArray(types) ? types : [types];
            const wanted = new Set(list.map((type) => Number(type)));
            return (player.buildings || []).reduce((count, building) => {
                if (!building || building.removeFlag) return count;
                return wanted.has(Number(building.type)) ? count + 1 : count;
            }, 0);
        };

        switch (step.key) {
        case "intro":
            return { complete: true, status: tt("Leia o resumo e avance quando quiser.", "Read the summary and continue when ready.", "Lee el resumen y avanza cuando quieras.") };
        case "enemy": {
            const count = opponents.length;
            const complete = count > 0;
            const status = complete
                ? tt(
                    `Concluido: ${count} oponente(s) detectado(s) na partida.`,
                    `Completed: ${count} opponent(s) detected in the match.`,
                    `Completado: ${count} oponente(s) detectado(s) en la partida.`
                )
                : tt(
                    "Aguardando oponente aparecer (normalmente bot do servidor).",
                    "Waiting for an opponent to appear (usually a server bot).",
                    "Esperando que aparezca un oponente (normalmente un bot del servidor)."
                );
            return { complete, status };
        }
        case "nick_focus": {
            const complete = Number(actionMarks.leaderboardNickAt || 0) > this.tutorialStartedAt;
            const status = complete
                ? tt("Concluido: camera focada pelo nick.", "Completed: camera focused by nickname.", "Completado: camara enfocada por nick.")
                : tt("Clique no nick de algum jogador no leaderboard.", "Click a player's nickname in the leaderboard.", "Haz clic en el nick de algun jugador en el leaderboard.");
            return { complete, status };
        }
        case "camera": {
            const start = this.tutorialInitialCameraState || { x: 0, y: 0, zoom: 1 };
            const currentX = Number(camera?.targetPosition?.x) || Number(camera?.x) || 0;
            const currentY = Number(camera?.targetPosition?.y) || Number(camera?.y) || 0;
            const distance = Math.hypot(currentX - start.x, currentY - start.y);
            const complete = distance >= 70;
            const status = complete
                ? tt("Concluido: camera movimentada.", "Completed: camera moved.", "Completado: camara movida.")
                : tt("Use WASD/setas ou arraste com mouse para mover camera.", "Use WASD/arrows or drag with mouse to move the camera.", "Usa WASD/flechas o arrastra con el mouse para mover la camara.");
            return { complete, status };
        }
        case "power_info":
            return { complete: true, status: tt("Aura observada. Avance para construir.", "Aura checked. Continue to building.", "Aura revisada. Continua para construir.") };
        case "select_generator": {
            const complete = selectedPlacementType === Number(BuildingTypes.GENERATOR);
            const status = complete
                ? tt("Concluido: Generator selecionado.", "Completed: Generator selected.", "Completado: Generator seleccionado.")
                : tt("Clique no icone de Generator no toolbar.", "Click the Generator icon on the toolbar.", "Haz clic en el icono de Generator en la barra.");
            return { complete, status };
        }
        case "generator": {
            const current = countByTypes(BuildingTypes.GENERATOR);
            const complete = current > baseline.generator;
            const status = complete
                ? tt("Concluido: Generator construido.", "Completed: Generator built.", "Completado: Generator construido.")
                : tt(
                    `Faltando: construa 1 Generator (${Math.max(0, baseline.generator + 1 - current)} restante).`,
                    `Remaining: build 1 Generator (${Math.max(0, baseline.generator + 1 - current)} left).`,
                    `Falta: construye 1 Generator (${Math.max(0, baseline.generator + 1 - current)} restante).`
                );
            return { complete, status };
        }
        case "select_house": {
            const complete = selectedPlacementType === Number(BuildingTypes.HOUSE);
            const status = complete
                ? tt("Concluido: House selecionada.", "Completed: House selected.", "Completado: House seleccionada.")
                : tt("Clique no icone de House no toolbar.", "Click the House icon on the toolbar.", "Haz clic en el icono de House en la barra.");
            return { complete, status };
        }
        case "house": {
            const current = countByTypes(BuildingTypes.HOUSE);
            const complete = current > baseline.house;
            const status = complete
                ? tt("Concluido: House construida.", "Completed: House built.", "Completado: House construida.")
                : tt(
                    `Faltando: construa 1 House (${Math.max(0, baseline.house + 1 - current)} restante).`,
                    `Remaining: build 1 House (${Math.max(0, baseline.house + 1 - current)} left).`,
                    `Falta: construye 1 House (${Math.max(0, baseline.house + 1 - current)} restante).`
                );
            return { complete, status };
        }
        case "select_wall": {
            const complete = selectedPlacementType === Number(BuildingTypes.WALL);
            const status = complete
                ? tt("Concluido: Wall selecionada.", "Completed: Wall selected.", "Completado: Wall seleccionada.")
                : tt("Clique no icone de Wall no toolbar.", "Click the Wall icon on the toolbar.", "Haz clic en el icono de Wall en la barra.");
            return { complete, status };
        }
        case "wall": {
            const current = countByTypes(BuildingTypes.WALL);
            const complete = current > baseline.wall;
            const status = complete
                ? tt("Concluido: Wall construida.", "Completed: Wall built.", "Completado: Wall construida.")
                : tt(
                    `Faltando: construa 1 Wall (${Math.max(0, baseline.wall + 1 - current)} restante).`,
                    `Remaining: build 1 Wall (${Math.max(0, baseline.wall + 1 - current)} left).`,
                    `Falta: construye 1 Wall (${Math.max(0, baseline.wall + 1 - current)} restante).`
                );
            return { complete, status };
        }
        case "select_turret": {
            const complete = selectedPlacementType === Number(BuildingTypes.SIMPLE_TURRET)
                || selectedPlacementType === Number(BuildingTypes.SNIPER_TURRET);
            const status = complete
                ? tt("Concluido: Turret selecionada.", "Completed: Turret selected.", "Completado: Turret seleccionada.")
                : tt("Clique no icone de Turret (Simple ou Sniper).", "Click a Turret icon (Simple or Sniper).", "Haz clic en un icono de Turret (Simple o Sniper).");
            return { complete, status };
        }
        case "turret": {
            const current = countByTypes([BuildingTypes.SIMPLE_TURRET, BuildingTypes.SNIPER_TURRET]);
            const complete = current > baseline.turret;
            const status = complete
                ? tt("Concluido: Turret construida.", "Completed: Turret built.", "Completado: Turret construida.")
                : tt(
                    `Faltando: construa 1 Turret (${Math.max(0, baseline.turret + 1 - current)} restante).`,
                    `Remaining: build 1 Turret (${Math.max(0, baseline.turret + 1 - current)} left).`,
                    `Falta: construye 1 Turret (${Math.max(0, baseline.turret + 1 - current)} restante).`
                );
            return { complete, status };
        }
        case "select_sniper": {
            const complete = selectedPlacementType === Number(BuildingTypes.SNIPER_TURRET);
            const status = complete
                ? tt("Concluido: Sniper Turret selecionada.", "Completed: Sniper Turret selected.", "Completado: Sniper Turret seleccionada.")
                : tt("Clique no icone de Sniper Turret no toolbar.", "Click the Sniper Turret icon on the toolbar.", "Haz clic en el icono de Sniper Turret en la barra.");
            return { complete, status };
        }
        case "sniper": {
            const current = countByTypes(BuildingTypes.SNIPER_TURRET);
            const complete = current > baseline.sniperTurret;
            const status = complete
                ? tt("Concluido: Sniper Turret construida.", "Completed: Sniper Turret built.", "Completado: Sniper Turret construida.")
                : tt(
                    `Faltando: construa 1 Sniper Turret (${Math.max(0, baseline.sniperTurret + 1 - current)} restante).`,
                    `Remaining: build 1 Sniper Turret (${Math.max(0, baseline.sniperTurret + 1 - current)} left).`,
                    `Falta: construye 1 Sniper Turret (${Math.max(0, baseline.sniperTurret + 1 - current)} restante).`
                );
            return { complete, status };
        }
        case "top_menu": {
            const complete = actionsDisplay === "grid"
                || actionsDisplay === "flex"
                || Number(actionMarks.topMenuAt || 0) > this.tutorialStartedAt;
            const status = complete
                ? tt("Concluido: menu superior aberto.", "Completed: top menu opened.", "Completado: menu superior abierto.")
                : tt("Clique no botao MENU no topo para abrir as acoes.", "Click the top MENU button to open actions.", "Haz clic en el boton MENU arriba para abrir acciones.");
            return { complete, status };
        }
        case "defend": {
            const profileCreatedAt = Number(this.core?.buildingManager?.defenseProfile?.createdAt || 0);
            const complete = profileCreatedAt > this.tutorialStartedAt;
            const status = complete
                ? tt("Concluido: Defend salvo com sucesso.", "Completed: Defend saved successfully.", "Completado: Defend guardado correctamente.")
                : tt("Clique em Defend para salvar; personalize teclas no Keybind Manager.", "Click Defend to save; customize keys in Keybind Manager.", "Haz clic en Defend para guardar; personaliza teclas en Keybind Manager.");
            return { complete, status };
        }
        case "save_base": {
            const dialogOpen = Boolean(this.baseLayoutDialogElement && this.baseLayoutDialogElement.parentNode);
            const clicked = Number(actionMarks.saveBaseAt || 0) > this.tutorialStartedAt;
            const complete = dialogOpen || clicked;
            const status = complete
                ? tt("Concluido: Save Base aberto.", "Completed: Save Base opened.", "Completado: Save Base abierto.")
                : tt("Clique em Save Base para abrir a tela.", "Click Save Base to open the screen.", "Haz clic en Save Base para abrir la pantalla.");
            return { complete, status };
        }
        case "load_base": {
            const dialogOpen = Boolean(this.baseLayoutDialogElement && this.baseLayoutDialogElement.parentNode);
            const clicked = Number(actionMarks.loadBaseAt || 0) > this.tutorialStartedAt;
            const complete = dialogOpen || clicked;
            const status = complete
                ? tt("Concluido: Load Base aberto.", "Completed: Load Base opened.", "Completado: Load Base abierto.")
                : tt("Clique em Load Base para abrir a tela.", "Click Load Base to open the screen.", "Haz clic en Load Base para abrir la pantalla.");
            return { complete, status };
        }
        case "theme_menu": {
            const clicked = Number(actionMarks.themeAt || 0) > this.tutorialStartedAt;
            const panelOpen = settingsDisplay === "flex" || settingsDisplay === "block" || settingsDisplay === "grid";
            const complete = clicked || panelOpen;
            const status = complete
                ? tt("Concluido: Theme aberto.", "Completed: Theme opened.", "Completado: Theme abierto.")
                : tt("Clique em Theme para abrir configuracoes.", "Click Theme to open settings.", "Haz clic en Theme para abrir configuraciones.");
            return { complete, status };
        }
        case "autogens": {
            const clicked = Number(actionMarks.autogensAt || 0) > this.tutorialStartedAt;
            const running = String(this.core?.buildingManager?.autoBuildMode || "") === "autogens";
            const complete = clicked || running;
            const status = complete
                ? tt("Concluido: Autogens acionado.", "Completed: Autogens activated.", "Completado: Autogens activado.")
                : tt("Clique em Autogens no menu superior.", "Click Autogens in the top menu.", "Haz clic en Autogens en el menu superior.");
            return { complete, status };
        }
        case "externatk": {
            const clicked = Number(actionMarks.externatkAt || 0) > this.tutorialStartedAt;
            const running = String(this.core?.buildingManager?.autoBuildMode || "") === "externatk";
            const complete = clicked || running;
            const status = complete
                ? tt("Concluido: ExternaTK acionado.", "Completed: ExternaTK activated.", "Completado: ExternaTK activado.")
                : tt("Clique em ExternaTK no menu superior.", "Click ExternaTK in the top menu.", "Haz clic en ExternaTK en el menu superior.");
            return { complete, status };
        }
        case "select_barracks": {
            const complete = selectedPlacementType === Number(BuildingTypes.BARRACKS);
            const status = complete
                ? tt("Concluido: Barracks selecionada.", "Completed: Barracks selected.", "Completado: Barracks seleccionada.")
                : tt("Clique no icone de Barracks no toolbar.", "Click the Barracks icon on the toolbar.", "Haz clic en el icono de Barracks en la barra.");
            return { complete, status };
        }
        case "barracks": {
            const current = countByTypes(BuildingTypes.BARRACKS);
            const complete = current > baseline.barracks;
            const status = complete
                ? tt("Concluido: Barracks construida.", "Completed: Barracks built.", "Completado: Barracks construida.")
                : tt(
                    `Faltando: construa 1 Barracks (${Math.max(0, baseline.barracks + 1 - current)} restante).`,
                    `Remaining: build 1 Barracks (${Math.max(0, baseline.barracks + 1 - current)} left).`,
                    `Falta: construye 1 Barracks (${Math.max(0, baseline.barracks + 1 - current)} restante).`
                );
            return { complete, status };
        }
        case "select_armory": {
            const complete = selectedPlacementType === Number(BuildingTypes.ARMORY);
            const status = complete
                ? tt("Concluido: Armory selecionada.", "Completed: Armory selected.", "Completado: Armory seleccionada.")
                : tt("Clique no icone de Armory no toolbar.", "Click the Armory icon on the toolbar.", "Haz clic en el icono de Armory en la barra.");
            return { complete, status };
        }
        case "armory": {
            const current = countByTypes(BuildingTypes.ARMORY);
            const complete = current > baseline.armory;
            const status = complete
                ? tt("Concluido: Armory construida.", "Completed: Armory built.", "Completado: Armory construida.")
                : tt(
                    `Faltando: construa 1 Armory (${Math.max(0, baseline.armory + 1 - current)} restante).`,
                    `Remaining: build 1 Armory (${Math.max(0, baseline.armory + 1 - current)} left).`,
                    `Falta: construye 1 Armory (${Math.max(0, baseline.armory + 1 - current)} restante).`
                );
            return { complete, status };
        }
        case "open_core_upgrades": {
            const panel = this.DOM?.game?.upgrades?.container;
            const visible = panel && panel.style.display !== "none";
            const mode = String(panel?.dataset?.mode || "");
            const complete = Boolean(visible && mode === "core");
            const status = complete
                ? tt("Concluido: painel do Core aberto.", "Completed: Core panel opened.", "Completado: panel del Core abierto.")
                : tt("Clique no nucleo da sua base para abrir os upgrades do Core.", "Click your base core to open Core upgrades.", "Haz clic en el nucleo de tu base para abrir mejoras del Core.");
            return { complete, status };
        }
        case "commander_buy": {
            const complete = Boolean(this.core?.gameManager?.hasCommander)
                || Number(actionMarks.commanderBuyAt || 0) > this.tutorialStartedAt;
            const status = complete
                ? tt("Concluido: compra do Commander registrada.", "Completed: Commander purchase registered.", "Completado: compra de Commander registrada.")
                : tt("Compre Commander no painel do Core.", "Buy Commander in the Core panel.", "Compra Commander en el panel del Core.");
            return { complete, status };
        }
        case "upgrade_any": {
            const complete = Number(actionMarks.buildingUpgradeAt || 0) > this.tutorialStartedAt
                || Number(actionMarks.coreUpgradeAt || 0) > this.tutorialStartedAt;
            const status = complete
                ? tt("Concluido: upgrade aplicado.", "Completed: upgrade applied.", "Completado: mejora aplicada.")
                : tt("Selecione algo e aplique 1 upgrade no painel lateral.", "Select something and apply 1 upgrade in the side panel.", "Selecciona algo y aplica 1 mejora en el panel lateral.");
            return { complete, status };
        }
        case "sell_any": {
            const complete = Number(actionMarks.sellAt || 0) > this.tutorialStartedAt;
            const status = complete
                ? tt("Concluido: venda registrada.", "Completed: sale registered.", "Completado: venta registrada.")
                : tt("Use Destroy ou Sell All para vender.", "Use Destroy or Sell All to sell.", "Usa Destroy o Sell All para vender.");
            return { complete, status };
        }
        case "unit_select": {
            const selectedCount = Array.isArray(selectedUnits) ? selectedUnits.length : 0;
            const complete = selectedCount > 0;
            let status = "";
            if (complete) {
                status = tt(
                    `Concluido: ${selectedCount} unidade(s) selecionada(s).`,
                    `Completed: ${selectedCount} unit(s) selected.`,
                    `Completado: ${selectedCount} unidad(es) seleccionada(s).`
                );
            } else if (totalUnits <= 0) {
                status = tt("Aguardando tropas nascerem na Barracks...", "Waiting for troops to spawn in Barracks...", "Esperando que nazcan tropas en Barracks...");
            } else {
                status = tt("Selecione tropas (Q ou caixa de selecao).", "Select troops (Q or drag-select box).", "Selecciona tropas (Q o caja de seleccion).");
            }
            return { complete, status };
        }
        case "unit_move": {
            const complete = movedUnitsAfterTutorialStart;
            const status = complete
                ? tt("Concluido: comando de movimento enviado.", "Completed: move command sent.", "Completado: comando de movimiento enviado.")
                : tt("Com tropas selecionadas, use clique direito no mapa para mover.", "With troops selected, use right-click on the map to move.", "Con tropas seleccionadas, usa clic derecho en el mapa para mover.");
            return { complete, status };
        }
        case "group": {
            const complete = Boolean(this.groupUnitsActive);
            const status = complete
                ? tt("Concluido: Group Troops ativado.", "Completed: Group Troops enabled.", "Completado: Group Troops activado.")
                : tt("Ative o botao Group Troops para continuar.", "Enable the Group Troops button to continue.", "Activa el boton Group Troops para continuar.");
            return { complete, status };
        }
        case "minimap_info":
            return { complete: true, status: tt("Minimap e paineis observados. Avance para concluir.", "Minimap and panels checked. Continue to finish.", "Minimapa y paneles revisados. Continua para finalizar.") };
        case "chat_send": {
            const complete = Number(actionMarks.chatAt || 0) > this.tutorialStartedAt;
            const status = complete
                ? tt("Concluido: mensagem enviada no chat.", "Completed: chat message sent.", "Completado: mensaje enviado en el chat.")
                : tt("Envie 1 mensagem no chat para concluir.", "Send 1 chat message to complete.", "Envia 1 mensaje en el chat para completar.");
            return { complete, status };
        }
        case "finish":
            return { complete: false, status: tt("Tutorial finalizado. Continue treinando em partidas reais.", "Tutorial finished. Keep practicing in real matches.", "Tutorial finalizado. Sigue practicando en partidas reales.") };
        default:
            return { complete: false, status: "" };
        }
    }

    closeTutorial (options = {}) {
        const { silent = false } = options || {};
        this.tutorialModeActive = false;
        if (this.tutorialPollTimer) {
            clearInterval(this.tutorialPollTimer);
            this.tutorialPollTimer = null;
        }
        this.tutorialLastStepKey = "";
        this.tutorialStepCompletion = {};
        this.tutorialActionMarks = {};
        this.clearTutorialGuides();
        if (this.tutorialOverlay) {
            this.tutorialOverlay.style.display = "none";
        }
        if (!silent) {
            this.notifySystemInfo(this.tutorialText(
                "Tutorial encerrado. Voce pode continuar jogando normalmente.",
                "Tutorial closed. You can keep playing normally.",
                "Tutorial cerrado. Puedes seguir jugando normalmente."
            ));
        }
    }

    addSkinLibraryButtonListener () {
        if (this.DOM.skins.libraryExit) {
            this.DOM.skins.libraryExit.addEventListener("click", () => {
                this.showSkinLibraryDialog(false);
            });
        }
    }

    addMenuShortcutLinks () {
        const bindDiscordLink = (id) => {
            const button = document.getElementById(id);
            if (!button || button.dataset.boundDiscordLink) return;
            button.dataset.boundDiscordLink = "1";
            button.addEventListener("click", () => {
                window.open("https://discord.gg/CsVHA7R7Vx", "_blank", "noopener,noreferrer");
            });
        };

        bindDiscordLink("discord-button");
        bindDiscordLink("discord-open-button");
    }

    addLegalLinksToggleListener () {
        const legalLinksCorner = document.getElementById("legal-links-corner");
        const legalToggleButton = document.getElementById("legal-toggle-button");
        if (!legalLinksCorner || !legalToggleButton) return;

        if (!legalToggleButton.dataset.boundLegalToggleButton) {
            legalToggleButton.dataset.boundLegalToggleButton = "1";
            legalToggleButton.addEventListener("click", (event) => {
                event.stopPropagation();
                legalLinksCorner.classList.toggle("is-open");
            });
        }

        if (!document.body.dataset.boundLegalLinksOutsideClick) {
            document.body.dataset.boundLegalLinksOutsideClick = "1";
            document.addEventListener("click", (event) => {
                const target = event.target;
                if (!(target instanceof HTMLElement)) return;
                if (legalLinksCorner.contains(target)) return;
                legalLinksCorner.classList.remove("is-open");
            });
        }
    }

    getFeedbackTexts () {
        const lang = this.languageManager?.getLanguage?.() || "en";
        return {
            en: { btn: "Feedback", intro: "Tell us what to improve. Your message goes straight to our Discord team.", types: { sugestao: "💡 Suggestion", bug: "🐞 Bug report", elogio: "💛 Praise" }, ph: "Write your message (min. 5 characters)…", send: "Send", ok: "Sent! Thank you.", short: "Write a bit more.", wait: "Wait a minute before sending another one.", fail: "Could not send. Try again later." },
            pt: { btn: "Feedback", intro: "Conte o que melhorar. Sua mensagem vai direto para a equipe no Discord.", types: { sugestao: "💡 Sugestão", bug: "🐞 Reportar bug", elogio: "💛 Elogio" }, ph: "Escreva sua mensagem (mín. 5 caracteres)…", send: "Enviar", ok: "Enviado! Obrigado.", short: "Escreva um pouco mais.", wait: "Espere 1 minuto para enviar outro.", fail: "Não deu para enviar. Tente mais tarde." },
            es: { btn: "Feedback", intro: "Cuéntanos qué mejorar. Tu mensaje va directo al equipo en Discord.", types: { sugestao: "💡 Sugerencia", bug: "🐞 Reportar bug", elogio: "💛 Elogio" }, ph: "Escribe tu mensaje (mín. 5 caracteres)…", send: "Enviar", ok: "¡Enviado! Gracias.", short: "Escribe un poco más.", wait: "Espera 1 minuto para enviar otro.", fail: "No se pudo enviar. Inténtalo más tarde." }
        }[lang] || null;
    }

    renderFeedbackTexts () {
        const x = this.getFeedbackTexts() || this.getFeedbackTexts.call({ languageManager: { getLanguage: () => "en" } });
        if (!x) return;
        const set = (sel, fn) => { const el = document.querySelector(sel); if (el) fn(el); };
        set("#feedback-open-button", (el) => { el.textContent = x.btn; });
        set("#feedback-dialog h2", (el) => { el.textContent = x.btn; });
        set("#feedback-intro", (el) => { el.textContent = x.intro; });
        set("#feedback-text", (el) => { el.placeholder = x.ph; });
        set("#feedback-send", (el) => { el.textContent = x.send; });
        set("#feedback-type", (el) => {
            const current = el.value;
            el.innerHTML = Object.entries(x.types).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
            if (current) el.value = current;
        });
    }

    bindFeedbackForm () {
        const send = document.querySelector("#feedback-send");
        if (!send || send.dataset.bound) return;
        send.dataset.bound = "1";
        const area = document.querySelector("#feedback-text");
        const count = document.querySelector("#feedback-count");
        const status = document.querySelector("#feedback-status");
        area.addEventListener("input", () => { count.textContent = `${area.value.length}/1000`; });
        send.addEventListener("click", async () => {
            const x = this.getFeedbackTexts();
            const text = area.value.trim();
            if (text.length < 5) { status.textContent = x.short; return; }
            const base = String(this.core?.networkManager?.network?.loadBalancerAddress || "").replace(/\/$/, "");
            if (!base) { status.textContent = x.fail; return; }
            send.disabled = true;
            try {
                const response = await fetch(`${base}/feedback`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        type: document.querySelector("#feedback-type").value,
                        text,
                        nick: document.querySelector("#player-name")?.value || "",
                        lang: this.languageManager?.getLanguage?.() || "en"
                    })
                });
                if (response.ok) { status.textContent = x.ok; area.value = ""; count.textContent = ""; }
                else status.textContent = response.status === 429 ? x.wait : (response.status === 400 ? x.short : x.fail);
            } catch (error) {
                status.textContent = x.fail;
            }
            send.disabled = false;
        });
    }

    // "Warhex" answers common questions in the chat, only for the player who asked (nobody else sees it).
    // Practical questions (attack, select troops, build, how to play) start a short lesson: one tip at a time,
    // with a Next button, ending on a button that opens the full guided tutorial. Unknown questions are ignored.
    getWarhexLessons (langOverride) {
        const lang = langOverride || this.languageManager?.getLanguage?.() || "en";
        const L = (pt, en, es) => (lang === "pt" ? pt : (lang === "es" ? es : en));
        return {
            attack: [
                L("⚔️ Para atacar você precisa de tropas. Passo 1: construa um Barracks (ícone na barra de baixo) e ele começa a produzir soldados.",
                  "⚔️ To attack you need troops. Step 1: build a Barracks (icon on the bottom bar) and it starts producing soldiers.",
                  "⚔️ Para atacar necesitas tropas. Paso 1: construye un Barracks (icono en la barra inferior) y empezará a producir soldados."),
                L("Passo 2: selecione as tropas. Aperte Q ou arraste o mouse em volta delas para marcar.",
                  "Step 2: select your troops. Press Q or drag the mouse around them to select.",
                  "Paso 2: selecciona las tropas. Pulsa Q o arrastra el ratón alrededor de ellas."),
                L("Passo 3: com as tropas marcadas, clique com o botão direito no mapa ou sobre a base inimiga e elas vão até lá e atacam.",
                  "Step 3: with the troops selected, right-click the map or an enemy base and they go there and attack.",
                  "Paso 3: con las tropas seleccionadas, clic derecho en el mapa o en una base enemiga y irán a atacar."),
                L("Dica: ative Group Troops para elas andarem juntas e use o minimapa para achar alvos. Comandantes (compre no painel do núcleo) lideram o ataque.",
                  "Tip: enable Group Troops so they move together and use the minimap to find targets. Commanders (buy them in the Core panel) lead the attack.",
                  "Consejo: activa Group Troops para que se muevan juntas y usa el minimapa para buscar objetivos. Los comandantes (cómpralos en el panel del núcleo) lideran el ataque.")
            ],
            select: [
                L("🖱️ Selecionar tropas: aperte Q para marcar as tropas ou arraste o mouse em volta delas.",
                  "🖱️ Selecting troops: press Q to select them or drag the mouse around them.",
                  "🖱️ Seleccionar tropas: pulsa Q o arrastra el ratón alrededor de ellas."),
                L("Depois clique com o botão direito no mapa para mandá-las para lá. Em cima de um inimigo, elas atacam.",
                  "Then right-click the map to send them there. On an enemy, they attack.",
                  "Luego clic derecho en el mapa para enviarlas. Sobre un enemigo, atacan.")
            ],
            build: [
                L("🏗️ Construir: clique no ícone na barra de baixo (Generator, House, Wall, Turret...) e depois clique no mapa perto da sua base para colocar.",
                  "🏗️ Building: click an icon on the bottom bar (Generator, House, Wall, Turret...) then click the map near your base to place it.",
                  "🏗️ Construir: haz clic en un icono de la barra inferior (Generator, House, Wall, Turret...) y luego en el mapa cerca de tu base."),
                L("Tudo custa Aura. Comece por Generators (produzem Aura), depois Walls e Turrets para defender e um Barracks para ter tropas.",
                  "Everything costs Aura. Start with Generators (they produce Aura), then Walls and Turrets to defend and a Barracks for troops.",
                  "Todo cuesta Aura. Empieza con Generators (producen Aura), luego Walls y Turrets para defender y un Barracks para tener tropas."),
                L("Para melhorar, clique na construção e escolha a melhoria no painel ao lado. Para vender, use Destroy.",
                  "To upgrade, click the building and pick the upgrade in the side panel. To sell, use Destroy.",
                  "Para mejorar, haz clic en la construcción y elige la mejora en el panel lateral. Para vender, usa Destroy.")
            ],
            play: [
                L("🎮 Objetivo: sobreviver e destruir as bases rivais. Você começa com um núcleo e Aura para gastar.",
                  "🎮 Goal: survive and destroy the rival bases. You start with a core and some Aura to spend.",
                  "🎮 Objetivo: sobrevivir y destruir las bases rivales. Empiezas con un núcleo y algo de Aura."),
                L("1) Generators produzem Aura. 2) Walls e Turrets protegem o núcleo. 3) Barracks fazem tropas. 4) Mova a câmera com WASD.",
                  "1) Generators produce Aura. 2) Walls and Turrets protect the core. 3) Barracks make troops. 4) Move the camera with WASD.",
                  "1) Los Generators producen Aura. 2) Walls y Turrets protegen el núcleo. 3) Los Barracks hacen tropas. 4) Mueve la cámara con WASD."),
                L("Quer aprender fazendo? O tutorial guiado mostra cada passo, na prática.",
                  "Want to learn by doing? The guided tutorial shows every step, hands on.",
                  "¿Quieres aprender haciendo? El tutorial guiado muestra cada paso en la práctica.")
            ],
            move: [
                L("🧭 Mova a câmera com WASD. Use o minimapa para ver o mapa todo.",
                  "🧭 Move the camera with WASD. Use the minimap to see the whole map.",
                  "🧭 Mueve la cámara con WASD. Usa el minimapa para ver todo el mapa.")
            ],
            aura: [
                L("✨ Aura é o seu recurso principal: você gasta para construir e melhorar. Generators produzem mais Aura com o tempo.",
                  "✨ Aura is your main resource: you spend it to build and upgrade. Generators produce more Aura over time.",
                  "✨ Aura es tu recurso principal: la gastas para construir y mejorar. Los Generators producen más Aura con el tiempo.")
            ],
            leave: [
                L("Não existe botão de sair no meio da partida. Para sair, feche ou atualize a aba (F5). Se sua base cair, a tela final leva você ao menu.",
                  "There is no leave button during a match. To leave, close or refresh the tab (F5). If your base falls, the end screen takes you to the menu.",
                  "No hay botón de salir en plena partida. Para salir, cierra o recarga la pestaña (F5). Si cae tu base, la pantalla final te lleva al menú.")
            ]
        };
    }

    warhexAssistant (message) {
        const now = Date.now();
        if (now - (this._warhexAskedAt || 0) < 3000) return;
        const q = String(message || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[?!.,]/g, " ").replace(/\s+/g, " ").trim();
        if (q.length < 4) return;
        const has = (re) => re.test(q);
        let key = null;
        if (has(/\b(como|how|donde|onde)\b.*\b(ataca|atacar|ataco|atacam|attack|atacas|atacan)\b|\b(ataque|attack)\b.*\b(como|how|inimig|enemy|enemigo)/)) key = "attack";
        else if (has(/\b(como|how)\b.*\b(sai|saem|sair|sale|salen)\b.*\b(da|de la|do|from|of)\b.*\b(base|nucleo|core)\b|\b(tropas?|soldados?|troops?|units?|unidades?)\b.*\b(sai|sair|saem|mover|move|mando|mandar|send|enviar|andar)\b|\b(como|how)\b.*\b(mando|mandar|envio|enviar|send|move)\b.*\b(tropas?|soldados?|troops?|units?)\b/)) key = "attack";
        else if (has(/\b(como|how|que)\b.*\b(seleciono|selecionar|selecionam|select|selecciono|seleccionar)\b/)) key = "select";
        else if (has(/\b(como|how)\b.*\b(construo|construir|constroi|build|construyo|construye)\b/)) key = "build";
        else if (has(/\b(como (eu )?(saio|sai|sair)|how (do i |to |can i )?(leave|exit|quit)|como salir|como (me )?(voy|salgo))\b/)) key = "leave";
        else if (has(/\b(como (se )?(joga|jogar|funciona)|nao sei jogar|me ajuda|ajuda|how (do i |to |does it )?(play|work)|help|i dont know how|como (se )?(juega|jugar)|ayuda|no se jugar|tutorial)\b/)) key = "play";
        else if (has(/\b(como (eu )?(me )?(movo|mover|mexo|mexer|anda|andar)|how (do i |to |can i )?move|controls?|controles|teclas|como (me )?(muevo|mover))\b/)) key = "move";
        else if (has(/\b(o que (e|significa) (a )?aura|what is (the )?aura|que es (el |la )?aura)\b/)) key = "aura";
        if (!key) return;
        this._warhexAskedAt = now;
        // Answer in the language the player wrote in; if it is unclear, use the game language
        const count = (re) => (q.match(re) || []).length;
        const score = {
            pt: count(/\b(nao|voce|joga|jogar|sai|saio|sair|seleciono|ajuda|mexo|mexer|movo|constroi|construo|eu|da|do|tropas)\b/g),
            es: count(/\b(donde|juega|jugar|salir|ayuda|selecciono|muevo|cual|se juega|el|la|las|los|enviar)\b/g),
            en: count(/\b(how|do|i|to|the|attack|play|leave|exit|build|help|what|is|my|troops|select|move)\b/g)
        };
        const best = Object.keys(score).sort((x, y) => score[y] - score[x])[0];
        const second = Object.keys(score).filter((k) => k !== best).sort((x, y) => score[y] - score[x])[0];
        const gameLang = this.languageManager?.getLanguage?.() || "en";
        let lang = score[best] > score[second] ? best : gameLang;
        // Words shared by Portuguese and Spanish ("como", "ataca"...): follow the game language if it is one of them, else Portuguese
        if (score[best] === 0 && /\b(como|cual|ataca|atacar|construir|tropas)\b/.test(q)) lang = gameLang === "es" ? "es" : "pt";
        this.runWarhexLesson(key, 0, lang);
    }

    runWarhexLesson (key, index, langOverride) {
        const lang = langOverride || this.languageManager?.getLanguage?.() || "en";
        const steps = this.getWarhexLessons(lang)[key] || [];
        const text = steps[index];
        if (!text) return;
        const next = lang === "pt" ? "Próximo ▶" : (lang === "es" ? "Siguiente ▶" : "Next ▶");
        const tutorial = lang === "en" ? "▶ Open guided tutorial" : "▶ Abrir tutorial guiado";
        const isLast = index >= steps.length - 1;
        setTimeout(() => {
            this.addChatMessage("Warhex", text, "#f5a623");
            const last = this.DOM.chat.messages?.lastElementChild;
            if (!last) return;
            const addButton = (label, handler) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "warhex-chat-button";
                btn.textContent = label;
                btn.addEventListener("click", () => { last.querySelectorAll(".warhex-chat-button").forEach((x) => { x.disabled = true; }); handler(); });
                last.appendChild(btn);
            };
            if (!isLast) addButton(next, () => this.runWarhexLesson(key, index + 1, lang));
            else if (key !== "leave" && key !== "move" && key !== "aura") addButton(tutorial, () => this.openTutorial());
            this.DOM.chat.messages.scrollTop = this.DOM.chat.messages.scrollHeight;
        }, index === 0 ? 600 : 150);
    }

    renderSupportDialog () {
        const box = document.querySelector("#support-content");
        if (!box) return;
        const lang = this.languageManager?.getLanguage?.() || "en";
        const T = {
            en: { btn: "Support", title: "Support Warhex.io", intro: "Warhex.io is an independent .io strategy game. Support it and unlock exclusive glowing skins. Cosmetic only: no gameplay advantage.", donate: "Donate", donateText: "Pix (Brazil) or PayPal (worldwide). Then run /doei on our Discord with your transaction ID.", donateBtn: "Donate on Discord", pix: "Pix (Brazil)", pixText: "Scan the QR or copy the key. You choose the amount.", copyKey: "Copy key", copyCode: "Copy Pix code", copied: "Copied!", boost: "Boost the Discord", boostText: "Boost our Discord server and the Server Booster role unlocks the same skins while you boost.", boostBtn: "Join the Discord", gets: "You get the Supporter role and 10 exclusive skins:" },
            pt: { btn: "Apoiar", title: "Apoie o Warhex.io", intro: "Warhex.io é um jogo .io de estratégia independente. Apoie e libere skins exclusivas com aura brilhante. Só visual: sem vantagem no jogo.", donate: "Doar", donateText: "Pix (Brasil) ou PayPal (internacional). Depois use /doei no nosso Discord com o ID da transação.", donateBtn: "Doar pelo Discord", pix: "Pix (Brasil, sem taxa)", pixText: "Escaneie o QR ou copie a chave. Você escolhe o valor.", copyKey: "Copiar chave", copyCode: "Copiar Pix copia e cola", copied: "Copiado!", boost: "Impulsionar o Discord", boostText: "Impulsione nosso servidor do Discord e o cargo Server Booster libera as mesmas skins enquanto você impulsiona.", boostBtn: "Entrar no Discord", gets: "Você recebe o cargo Apoiador e 10 skins exclusivas:" },
            es: { btn: "Apoyar", title: "Apoya Warhex.io", intro: "Warhex.io es un juego .io de estrategia independiente. Apóyalo y desbloquea skins exclusivas con aura brillante. Solo estético: sin ventaja en el juego.", donate: "Donar", donateText: "Pix (Brasil) o PayPal (internacional). Luego usa /doei en nuestro Discord con el ID de la transacción.", donateBtn: "Donar en Discord", pix: "Pix (Brasil)", pixText: "Escanea el QR o copia la clave. Tú eliges el monto.", copyKey: "Copiar clave", copyCode: "Copiar código Pix", copied: "¡Copiado!", boost: "Impulsar el Discord", boostText: "Impulsa nuestro servidor de Discord y el rol Server Booster desbloquea las mismas skins mientras impulsas.", boostBtn: "Entrar al Discord", gets: "Recibes el rol Apoyador y 10 skins exclusivas:" }
        };
        const x = T[lang] || T.en;
        const names = ["Sakura", "Abyss", "Synthwave", "Emerald", "Halo", "Aurora", "Obsidian", "Prism", "Tempest", "Royal"];
        const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
        const btn = document.querySelector("#support-open-button");
        if (btn) btn.textContent = x.btn;
        const menuBtn = document.querySelector("#support-menu-button");
        if (menuBtn) menuBtn.textContent = "💝 " + ({ pt: "Doar e ganhar skins", es: "Donar y ganar skins" }[lang] || "Donate & get skins");
        const title = document.querySelector("#support-dialog h2");
        if (title) title.textContent = x.title;
        const pixKey = "60dcf55e-790c-40c2-8110-6149ad595fe5";
        const pixCode = "00020101021126580014br.gov.bcb.pix013660dcf55e-790c-40c2-8110-6149ad595fe55204000053039865802BR5921WILKER J J DOS SANTOS6008BRASILIA62070503***63046AE9";
        const paypal = "https://www.paypal.com/donate/?business=V3L2FBNMMZHE8&no_recurring=0&currency_code=USD";
        const discord = "https://discord.gg/CsVHA7R7Vx";
        box.innerHTML = `<p>${esc(x.intro)}</p>
            <p><strong>${esc(x.gets)}</strong></p>
            <div class="support-skins">${names.map((n) => `<figure><img src="assets/skins/legendary/${n}.webp" alt="${n}" width="64" height="64" loading="lazy"><figcaption>${n}</figcaption></figure>`).join("")}</div>
            <div class="support-tier"><h3>💝 ${esc(x.donate)}</h3><p>${esc(x.donateText)}</p>
                <a class="support-link" href="${paypal}" target="_blank" rel="noopener noreferrer">PayPal</a>
                <a class="support-link" href="${discord}" target="_blank" rel="noopener noreferrer">${esc(x.donateBtn)}</a></div>
            <div class="support-tier support-pix"><h3>⚡ ${esc(x.pix)}</h3><p>${esc(x.pixText)}</p>
                <img class="support-qr" src="assets/donate/pix-qr.png" alt="Pix QR code" width="180" height="180" loading="lazy">
                <p class="support-key"><code>${pixKey}</code></p>
                <button type="button" class="support-link" data-copy="${pixKey}">${esc(x.copyKey)}</button>
                <button type="button" class="support-link" data-copy="${pixCode}">${esc(x.copyCode)}</button></div>
            <div class="support-tier"><h3>🚀 ${esc(x.boost)}</h3><p>${esc(x.boostText)}</p>
                <a class="support-link" href="${discord}" target="_blank" rel="noopener noreferrer">${esc(x.boostBtn)}</a></div>`;
        box.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
            const label = b.textContent;
            try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = x.copied; } catch (e) { window.prompt("Copy:", b.dataset.copy); }
            setTimeout(() => { b.textContent = label; }, 1500);
        }));
    }

    addLegalDialogListeners () {
        const legal = this.DOM?.legal;
        if (!legal) return;

        const bindDialog = (openBtn, dialog, closeBtn) => {
            if (!openBtn || !dialog) return;
            const closeDialog = () => {
                dialog.style.display = "none";
            };
            openBtn.addEventListener("click", () => {
                dialog.style.display = "flex";
            });
            if (closeBtn) {
                closeBtn.addEventListener("click", closeDialog);
            }
            dialog.addEventListener("click", (event) => {
                if (event.target === dialog) {
                    closeDialog();
                }
            });
        };

        bindDialog(legal.supportOpenButton, legal.supportDialog, legal.supportCloseButton);
        bindDialog(document.querySelector("#feedback-open-button"), document.querySelector("#feedback-dialog"), document.querySelector("#feedback-dialog-close"));
        this.bindFeedbackForm();
        if (legal.supportOpenButton) legal.supportOpenButton.addEventListener("click", () => this.renderSupportDialog());
        document.querySelector("#support-menu-button")?.addEventListener("click", () => legal.supportOpenButton?.click());
        bindDialog(legal.changelogOpenButton, legal.changelogDialog, legal.changelogCloseButton);
        bindDialog(legal.privacyOpenButton, legal.privacyDialog, legal.privacyCloseButton);
        bindDialog(legal.termsOpenButton, legal.termsDialog, legal.termsCloseButton);
        bindDialog(legal.aboutOpenButton, legal.aboutDialog, legal.aboutCloseButton);
    }

    getChangelogByLanguage () {
        return {
            pt: [
                {
                    date: "16/03/2026",
                    title: "Sistema de Upgrade e Sell All",
                    notes: [
                        "Novo modo Auto Upgrade para evoluir estruturas de forma automatica.",
                        "Sell All expandido para facilitar a limpeza da base em massa.",
                        "Fluxo de upgrade ajustado para todos os itens com melhor consistencia visual."
                    ]
                },
                {
                    date: "16/03/2026",
                    title: "Pontuacao e progresso em partida",
                    notes: [
                        "Corrigido bug de pontuacao ao sair da area de protecao.",
                        "Ganho de pontos voltou ao comportamento esperado durante a partida."
                    ]
                },
                {
                    date: "16/03/2026",
                    title: "Autogens e Full ATK",
                    notes: [
                        "Novo formato de Auto Gens para layout mais padrao.",
                        "Modelo de base Full ATK refinado com ajustes de nucleo e objetos."
                    ]
                },
                {
                    date: "15/03/2026",
                    title: "Defesa e construcao",
                    notes: [
                        "Sistema de defesa melhorado com logica inspirada em layouts veteranos.",
                        "Tecla R agora rotaciona Generator e House para novos formatos de base."
                    ]
                },
                {
                    date: "15/03/2026",
                    title: "Combate e qualidade de vida",
                    notes: [
                        "Adicionada arma com 3 disparos para aumentar dificuldade e variedade.",
                        "Corrigido bug visual de linhas e tela rapida ao entrar no jogo."
                    ]
                }
            ],
            en: [
                {
                    date: "2026-03-16",
                    title: "Upgrade and Sell All System",
                    notes: [
                        "Added Auto Upgrade mode for automated structure upgrades.",
                        "Expanded Sell All behavior for faster base cleanup.",
                        "Upgrade flow polished across all item categories."
                    ]
                },
                {
                    date: "2026-03-16",
                    title: "Scoring and match progression",
                    notes: [
                        "Fixed score gain issue after leaving protection range.",
                        "Point progression now behaves as expected during gameplay."
                    ]
                },
                {
                    date: "2026-03-16",
                    title: "Autogens and Full ATK layout",
                    notes: [
                        "Introduced a new Auto Gens format for a cleaner standard pattern.",
                        "Refined Full ATK base model with core and object size adjustments."
                    ]
                },
                {
                    date: "2026-03-15",
                    title: "Defense and building flow",
                    notes: [
                        "Defense logic improved to match veteran-style base patterns.",
                        "R key now rotates Generator and House for better fitting layouts."
                    ]
                },
                {
                    date: "2026-03-15",
                    title: "Combat and stability updates",
                    notes: [
                        "Added a 3-shot weapon to increase pressure and combat variety.",
                        "Fixed line-visibility and fast-entry screen issues."
                    ]
                }
            ],
            es: [
                {
                    date: "16/03/2026",
                    title: "Sistema de Upgrade y Sell All",
                    notes: [
                        "Se agrego Auto Upgrade para mejorar estructuras automaticamente.",
                        "Sell All fue ampliado para limpiar la base mas rapido.",
                        "Se ajusto el flujo de mejoras para todos los tipos de items."
                    ]
                },
                {
                    date: "16/03/2026",
                    title: "Puntuacion y progreso de partida",
                    notes: [
                        "Corregido el bug de puntuacion al salir del area de proteccion.",
                        "La ganancia de puntos vuelve a funcionar como se esperaba."
                    ]
                },
                {
                    date: "16/03/2026",
                    title: "Autogens y layout Full ATK",
                    notes: [
                        "Nuevo formato de Auto Gens para un patron mas estandar.",
                        "Mejoras en el modelo Full ATK con ajustes de nucleo y objetos."
                    ]
                },
                {
                    date: "15/03/2026",
                    title: "Defensa y construccion",
                    notes: [
                        "Mejorada la logica de defensa con enfoque de bases veteranas.",
                        "La tecla R ahora rota Generator y House para mejores encajes."
                    ]
                },
                {
                    date: "15/03/2026",
                    title: "Combate y estabilidad",
                    notes: [
                        "Nueva arma de 3 disparos para mas dificultad y variacion tactica.",
                        "Corregidos bugs visuales de lineas y pantalla rapida al entrar."
                    ]
                }
            ]
        };
    }

    renderLocalizedChangelog () {
        const container = document.getElementById("changelog-content");
        if (!container) return;

        const language = this.languageManager.getLanguage();
        const changelogByLanguage = this.getChangelogByLanguage();
        const entries = changelogByLanguage[language] || changelogByLanguage.en;

        container.innerHTML = "";

        const creatorsLabel = language === "pt"
            ? "Desenvolvedores"
            : (language === "es" ? "Desarrolladores" : "Developers");
        const creatorsEntry = document.createElement("article");
        creatorsEntry.className = "changelog-entry changelog-creators";
        creatorsEntry.innerHTML = `
            <div class="changelog-date">${creatorsLabel}</div>
            <h3 class="changelog-title">Wilker Junio, Emerson Rodrigues</h3>
        `;
        container.appendChild(creatorsEntry);

        entries.forEach((entry) => {
            const card = document.createElement("article");
            card.className = "changelog-entry";

            const date = document.createElement("div");
            date.className = "changelog-date";
            date.textContent = entry.date;

            const title = document.createElement("h3");
            title.className = "changelog-title";
            title.textContent = entry.title;

            const notes = document.createElement("ul");
            notes.className = "changelog-notes";
            (entry.notes || []).forEach((note) => {
                const item = document.createElement("li");
                item.textContent = note;
                notes.appendChild(item);
            });

            card.appendChild(date);
            card.appendChild(title);
            card.appendChild(notes);
            container.appendChild(card);
        });
    }

    addSettingsPanelListener () {
        // menu settings button should open the same settings panel
        if (this.DOM.menu.menuSettingsButton) {
            this.DOM.menu.menuSettingsButton.addEventListener('click', () => {
                this.showGameSettingsButton(false);
                this.showGameSettingsPanel(true);
            });
        }
        if (this.DOM.settings.button) {
            this.DOM.settings.button.addEventListener("click", () => {
                this.showGameSettingsButton(false)
                this.showGameSettingsPanel(true)
            });
        }

        if (this.DOM.settings.exitButton) {
            this.DOM.settings.exitButton.addEventListener("click", () => {
                this.showGameSettingsButton(false)
                this.closeSettingsAfterChoice()
            });
        }

        ["mousedown", "pointerdown", "touchstart", "click"].forEach((eventName) => {
            this.DOM.settings.themeSelect.addEventListener(eventName, (event) => {
                event.stopPropagation();
            });
        });

        this.DOM.settings.themeSelect.addEventListener("focus", () => {
            this.positionSettingsPanelForTopMenu(this.DOM.settings.themeSelect);
        });

        this.DOM.settings.themeSelect.addEventListener("change", (event) => {
            this.core.themeManager.applyTheme(event.target.value);
            this.closeSettingsAfterChoice();
        });
    }

    extractPlayerName () {
        const isLoggedIn = this.core.networkManager.loggedIn;
        const userData = this.core.networkManager.userData;
        let baseName = "";

        if (isLoggedIn && userData && userData.nickname) {
            baseName = userData.nickname;
        }

        if (!baseName && isLoggedIn) {
            try {
                const cachedUser = localStorage.getItem('blobl_user_data');
                if (cachedUser) {
                    const parsedUser = JSON.parse(cachedUser);
                    if (parsedUser && parsedUser.nickname) {
                        baseName = parsedUser.nickname;
                    }
                }
            } catch (e) {}
        }

        if (!baseName) {
            baseName = this.normalizePlayerName(this.DOM.menu.playerNameInput.value);
        }

        if (!baseName) {
            baseName = this.generateGuestNickname();
            if (this.DOM?.menu?.playerNameInput) {
                this.DOM.menu.playerNameInput.value = baseName;
                this.DOM.menu.playerNameInput.placeholder = baseName;
            }
        }

        const playerName = this.core?.networkManager?.applyOwnerTagToName?.(baseName) || this.normalizePlayerName(baseName);
        return playerName;
    }

    normalizePlayerName (rawName) {
        const input = String(rawName || "")
            .replace(/[\u0000-\u001F\u007F]/g, "")
            .trim();
        if (!input) return "";

        // Keep compatibility with the join protocol byte limit without stripping
        // spaces/special characters.
        const encoder = new TextEncoder();
        const chars = Array.from(input);
        while (chars.length > 0 && encoder.encode(chars.join("")).length > PLAYER_NAME_MAX_BYTES) {
            chars.pop();
        }
        return chars.join("");
    }

    generateGuestNickname () {
        const themedNames = [
            "Unknown", "UnknownX", "WarGhost", "HexShade", "VoidHex", "CipherX",
            "ShadowX", "DarkNode", "NullEcho", "RogueHex", "NightOps", "LostCore",
            "WardenX", "IronHex", "GhostNet", "PhantomX", "HexDrift", "WarpCore"
        ];
        const base = themedNames[Math.floor(Math.random() * themedNames.length)] || "Unknown";
        const suffix = Math.floor(Math.random() * 90) + 10; // 10-99
        return this.normalizePlayerName(`${base}${suffix}`);
    }

    showMenuContainer (show) {
        this.core.camera.enableControls(!show)
        this.DOM.menu.screen.style.display = show ? "flex" : "none";
    }

    showMenuSecondaryPanels (show) {
        const globalRank = document.getElementById("global-leaderboard");
        if (globalRank) {
            globalRank.style.display = show ? "flex" : "none";
        }
        if (show) {
            this._populateGlobalLeaderboard();
        }

        const legalLinks = document.getElementById("legal-links-corner");
        if (legalLinks) {
            legalLinks.style.display = show ? "flex" : "none";
            if (!show) {
                legalLinks.classList.remove("is-open");
            }
        }
    }

    showGameOverContainer (show) {
        this.core.camera.enableControls(!show)
        this.DOM.game.over.container.style.display = show ? "flex" : "none";
        if (show) this.maybeShowGameOverSupport();
    }

    // Every third death a small, closable card asks if they are enjoying the game (donate or feedback)
    maybeShowGameOverSupport () {
        const card = document.getElementById("game-over-support");
        if (!card) return;
        card.hidden = true;
        let deaths = 0;
        try {
            deaths = (Number(localStorage.getItem("warhex_deaths")) || 0) + 1;
            localStorage.setItem("warhex_deaths", String(deaths));
        } catch (e) { deaths = 1; }
        if (deaths % 3 !== 0) return;
        const lang = this.languageManager?.getLanguage?.() || "en";
        const T = {
            en: ["Enjoying Warhex.io? Support the game and unlock glowing skins, or tell us what to improve.", "💝 Donate & get skins", "💬 Feedback"],
            pt: ["Gostando do Warhex.io? Apoie o jogo e libere skins com aura, ou conte o que melhorar.", "💝 Doar e ganhar skins", "💬 Feedback"],
            es: ["¿Te gusta Warhex.io? Apoya el juego y desbloquea skins con aura, o cuéntanos qué mejorar.", "💝 Donar y ganar skins", "💬 Feedback"]
        }[lang] || null;
        const x = T || ["Enjoying Warhex.io? Support the game and unlock glowing skins, or tell us what to improve.", "💝 Donate & get skins", "💬 Feedback"];
        document.getElementById("go-support-text").textContent = x[0];
        document.getElementById("go-support-donate").textContent = x[1];
        document.getElementById("go-support-feedback").textContent = x[2];
        if (!card.dataset.bound) {
            card.dataset.bound = "1";
            document.getElementById("go-support-donate").addEventListener("click", () => document.getElementById("support-open-button")?.click());
            document.getElementById("go-support-feedback").addEventListener("click", () => document.getElementById("feedback-open-button")?.click());
            document.getElementById("go-support-close").addEventListener("click", () => { card.hidden = true; });
        }
        card.hidden = false;
    }

    showChat (show) {
        this.DOM.chat.container.style.display = show ? "flex" : "none";
        this.updateMusicControlsPosition();
    }

    showUnitControls (show) {
        if (this.DOM.game.unitControls.container) {
            this.DOM.game.unitControls.container.style.display = show ? "flex" : "none";
        }
    }

    showToolbar (show) {
        this.DOM.game.toolbar.style.display = show ? "flex" : "none";
    }

    showResource (show) {
        this.DOM.game.resources.container.style.display = show ? "flex" : "none";
        this.showSpawnProtectionTimer(false);
    }

    showLeaderboard (show) {
        this.DOM.game.leaderboard.style.display = show ? "flex" : "none";
    }

    showSkinLibraryDialog (show) {
        // Rebuild the list on open: the account (and its reward skins) may have loaded after the first draw
        if (show && this.addPackSkins()) this.populateSkinLibrary();
        this.DOM.skins.libraryDialog.style.display = show ? "flex" : "none";
    }

    showConnectingOverlay (show) {
        if (show) {
            // Show overlay
            if (!this.loadingOverlay) {
                this.createConnectingOverlay();
            }
        } else {
            // Hide overlay
            this.removeConnectingOverlay();
        }
    }

    createConnectingOverlay () {
        if (this.loadingOverlay) return;

        this.loadingOverlay = document.createElement("div");
        this.loadingOverlay.classList.add("loading-overlay");

        const text = "Connecting...";
        for (let i = 0; i < text.length; i++) {
            const letterSpan = document.createElement("span");
            letterSpan.textContent = text[i];
            this.loadingOverlay.appendChild(letterSpan);
        }

        document.body.insertBefore(this.loadingOverlay, document.body.firstChild);

        const letters = this.loadingOverlay.querySelectorAll("span");
        letters.forEach((letter, index) => {
            letter.style.animationDelay = `${index * 0.1}s`;
            letter.classList.add("wave-animation");
        });
    }

    removeConnectingOverlay () {
        if (this.loadingOverlay && this.loadingOverlay.parentNode) {
            this.loadingOverlay.parentNode.removeChild(this.loadingOverlay);
            this.loadingOverlay = null;
        }
    }

    showMenuUIElements (show) {
        this.menuOpen = show;
        this.showMenuContainer(show);
        if (!show) {
            this.showMenuSecondaryPanels(false);
            return;
        }
        this.showMenuSecondaryPanels(true);
    }

    showGameUIElements (show) {
        this.menuOpen = !show;
        if (show) {
            this.hideMenuSecondaryPanels = false;
            this.showMenuSecondaryPanels(false);
        } else {
            this.updateSoldierSelectionCounter(0, 0);
            this.hideDiscordJoinPrompt();
        }
        this.showLeaderboard(show);
        this.showToolbar(show && this.getHudPanelVisible("toolbar", true));
        this.showUnitControls(show && this.getHudPanelVisible("groupTroops", true));
        this.showResource(show);
        this.showChat(show);
        this.showMetrics(show);
        this.showMiniMap(show && this.getHudPanelVisible("miniMap", true));
        const autoBuildMenu = document.getElementById("autobuild-menu-container");
        if (autoBuildMenu) {
            autoBuildMenu.style.display = show ? "flex" : "none";
        }
        const musicControls = document.getElementById("music-controls-container");
        if (musicControls) {
            musicControls.style.display = show ? "flex" : "none";
        }
        if (show) {
            this.ensureHudCollapseControls();
            this.applyHudCollapsedStates();
            this.updateMusicControlsPosition();
            this.refreshMusicControls();
        }
        if (typeof this.core?.setGameplayActive === "function") {
            this.core.setGameplayActive(show);
        }
        if (show) {
            this.showProtectedChip(Boolean(this.core?.gameManager?.player?.hasSpawnProtection));
            if (this.tutorialPendingStart) {
                this.tutorialPendingStart = false;
                this.openTutorial();
            }
        } else {
            this.showProtectedChip(false);
            this.closeTutorial({ silent: true });
            this.tutorialPendingStart = false;
            this.tutorialQuickPending = false;
        }
    }

    maybeShowOAuthError () {
        try {
            const rawError = String(localStorage.getItem("warhex_oauth_last_error") || "").trim();
            if (!rawError) return;
            localStorage.removeItem("warhex_oauth_last_error");
            alert(this.t("error.discordLoginFailed", { message: rawError }));
        } catch (e) {}
    }

    showDiscordJoinPrompt (inviteUrl = "https://discord.gg/CsVHA7R7Vx") {
        this.hideDiscordJoinPrompt();

        const panel = document.createElement("div");
        panel.className = "discord-join-prompt";
        panel.style.position = "fixed";
        panel.style.top = "12px";
        panel.style.left = "12px";
        panel.style.width = "min(340px, calc(100vw - 24px))";
        panel.style.zIndex = "22000";
        panel.style.pointerEvents = "all";
        panel.style.background = "linear-gradient(145deg, rgba(12,18,40,0.96), rgba(20,32,66,0.96))";
        panel.style.border = "1px solid rgba(110, 200, 255, 0.72)";
        panel.style.borderRadius = "12px";
        panel.style.padding = "13px 14px";
        panel.style.boxShadow = "0 10px 28px rgba(0,0,0,0.42), 0 0 18px rgba(90,180,255,0.24)";
        panel.style.color = "#eaf6ff";
        panel.style.fontFamily = "'Ubuntu', 'Trebuchet MS', sans-serif";

        const title = document.createElement("div");
        title.textContent = this.t("ui.welcome");
        title.style.fontSize = "16px";
        title.style.fontWeight = "900";
        title.style.letterSpacing = "0.3px";
        title.style.color = "#9fe8ff";

        const subtitle = document.createElement("div");
        subtitle.textContent = this.t("ui.joinDiscordSub");
        subtitle.style.marginTop = "5px";
        subtitle.style.fontSize = "13px";
        subtitle.style.fontWeight = "600";
        subtitle.style.color = "#ffffff";

        const link = document.createElement("div");
        link.textContent = inviteUrl;
        link.style.marginTop = "6px";
        link.style.fontSize = "12px";
        link.style.color = "#7be0ff";
        link.style.wordBreak = "break-all";

        const actions = document.createElement("div");
        actions.style.marginTop = "10px";
        actions.style.display = "flex";
        actions.style.gap = "8px";
        actions.style.justifyContent = "flex-end";

        const laterButton = document.createElement("button");
        laterButton.type = "button";
        laterButton.textContent = this.t("ui.later");
        laterButton.style.border = "1px solid rgba(190, 200, 230, 0.45)";
        laterButton.style.background = "rgba(24, 28, 50, 0.65)";
        laterButton.style.color = "#dbe9ff";
        laterButton.style.fontSize = "12px";
        laterButton.style.fontWeight = "700";
        laterButton.style.padding = "8px 12px";
        laterButton.style.borderRadius = "8px";
        laterButton.style.cursor = "pointer";

        const joinButton = document.createElement("button");
        joinButton.type = "button";
        joinButton.textContent = this.t("ui.joinDiscord");
        joinButton.style.border = "1px solid rgba(120, 255, 165, 0.75)";
        joinButton.style.background = "linear-gradient(135deg, rgba(33, 180, 118, 0.55), rgba(41, 225, 132, 0.35))";
        joinButton.style.color = "#e8ffef";
        joinButton.style.fontSize = "12px";
        joinButton.style.fontWeight = "800";
        joinButton.style.padding = "8px 14px";
        joinButton.style.borderRadius = "8px";
        joinButton.style.cursor = "pointer";

        laterButton.addEventListener("click", () => this.hideDiscordJoinPrompt());
        joinButton.addEventListener("click", () => {
            if (typeof window !== "undefined" && typeof window.open === "function") {
                window.open(inviteUrl, "_blank", "noopener,noreferrer");
            }
            this.hideDiscordJoinPrompt();
        });

        actions.appendChild(laterButton);
        actions.appendChild(joinButton);
        panel.appendChild(title);
        panel.appendChild(subtitle);
        panel.appendChild(link);
        panel.appendChild(actions);

        document.body.appendChild(panel);
        this.discordJoinPromptElement = panel;
        clearTimeout(this._discordPromptAutoHide);
        this._discordPromptAutoHide = setTimeout(() => this.hideDiscordJoinPrompt(), 15000);
    }

    hideDiscordJoinPrompt () {
        if (this.discordJoinPromptElement && this.discordJoinPromptElement.parentNode) {
            this.discordJoinPromptElement.parentNode.removeChild(this.discordJoinPromptElement);
        }
        this.discordJoinPromptElement = null;
    }

    showGameOverUIElements (show) {
        this.hideUpgrades();
        this.showGameOverContainer(show);
    }

    showMenuDialog (title, message1, message2 = "", message3 = "", buttonText = "Okay", message4 = "") {
        const dialog = document.getElementById("menu-dialog");
        const dialogTitle = dialog.querySelector("h2");
        const dialogMessages = dialog.querySelectorAll("p");
        const dialogButton = document.getElementById("menu-dialog-button");

        if (dialog) {
            if (dialogTitle && typeof title === "string") {
                dialogTitle.textContent = title;
            }
            if (dialogMessages[0] && typeof message1 === "string") {
                dialogMessages[0].textContent = message1;
            }
            if (dialogMessages[1] && typeof message2 === "string") {
                dialogMessages[1].innerHTML = message2;
            }
            if (dialogMessages[2] && typeof message3 === "string") {
                dialogMessages[2].innerHTML = message3;
            }
            if (dialogMessages[3]) {
                const fallbackFourthLine = typeof this.t === "function"
                    ? this.t("menu.connectionTryAgain")
                    : "Try again in a bit!";
                dialogMessages[3].textContent = (typeof message4 === "string" && message4.trim() !== "")
                    ? message4
                    : fallbackFourthLine;
            }
            if (dialogButton && typeof buttonText === "string" && buttonText.trim() !== "") {
                dialogButton.textContent = buttonText;
            }
            dialog.style.display = "flex";
        }
        this.hideMenuSecondaryPanels = true;
        if (this.menuOpen) this.showMenuSecondaryPanels(false);
    }

    hideMenuDialog () {
        const dialog = document.getElementById("menu-dialog");
        if (dialog) {
            dialog.style.display = "none";
        }
        if (this.menuOpen) {
            this.showMenuSecondaryPanels(!this.hideMenuSecondaryPanels);
        }
    }

    // Big banner for boss spawns and defeats.
    showBossBanner (text) {
        let banner = document.getElementById("boss-banner");
        if (!banner) {
            banner = document.createElement("div");
            banner.id = "boss-banner";
            document.body.appendChild(banner);
        }
        banner.textContent = String(text).replace(/\s*Break the shield generators first\./, "");
        banner.classList.remove("boss-banner-show");
        void banner.offsetWidth;
        banner.classList.add("boss-banner-show");
        // Sound for the boss event: a rising cue when a boss falls, a softer one when it wakes
        try { this.feedback.play(String(text).includes("BOSS SLAYER!") ? "levelup" : "mission"); } catch (error) {}
        // A boss event also brings the boss panel back for a moment
        this._bossPanelShowUntil = Date.now() + 12000;
        this._bossPanelLastShow = Date.now();
        clearTimeout(this._bossBannerTimer);
        this._bossBannerTimer = setTimeout(() => banner.classList.remove("boss-banner-show"), 5000);
    }

    // Smoke troll: {ok, n} for everyone, or {ok:false, wait} only to the player who tried too soon
    handleSmoke (payload) {
        if (payload?.ok) {
            showSmokeCloud();
            this.addChatMessage("System", this.t("egg.smoke", { name: String(payload.n || "?") }), "#c9ccd6");
            return;
        }
        const total = Math.max(0, Number(payload?.wait) || 0);
        const time = `${Math.floor(total / 3600)}h ${Math.floor((total % 3600) / 60)}m`;
        this.addChatMessage("System", this.t("egg.smokeWait", { time }), "#ffcc66");
    }

    // Damage ranking of one world boss, sent by the server every couple of seconds
    setBossDamage (payload) {
        const boss = String(payload?.boss || "").replace(/[^A-Z]/g, "");
        if (!boss || !Array.isArray(payload?.top)) return;
        this._bossDamage = this._bossDamage || {};
        this._bossDamage[boss] = { top: payload.top.slice(0, 5), at: Date.now() };
        this.renderBossDamage();
    }

    // Boss damage now lives inside the leaderboard: redraw it and let it fade out after a few seconds
    renderBossDamage () {
        if (this.core?.leaderboard?.tab === "boss") this.core.leaderboard.renderEntries();
    }

    appendBossDamageSection (host) {
        const entries = Object.entries(this._bossDamage || {});
        const old = document.getElementById("boss-damage");
        if (old) old.remove();
        if (!host) return;
        const box = document.createElement("div");
        box.id = "boss-damage";
        host.appendChild(box);
        if (!entries.length) {
            box.innerHTML = `<div class="boss-damage-boss">${T("lb.bossNone")}</div>`;
            return;
        }
        const fmt = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n));
        const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
        const me = String(this.core.gameManager?.player?.name || "");
        box.innerHTML = `<div class="boss-damage-title">${this.t("boss.dmgTitle")}</div>` + entries.map(([boss, v]) =>
            `<div class="boss-damage-boss">${boss}</div>` + v.top.map((e, i) =>
                `<div class="boss-damage-row${e.n === me ? " me" : ""}"><span>${i + 1}. ${esc(e.n)}</span><b>${fmt(e.d)}</b></div>`).join("")).join("");
    }

    // Small panel listing the three world bosses: on the map or respawning.
    updateBossPanel () {
        const now = Date.now();
        if (now - (this._bossPanelAt || 0) < 1000) return;
        this._bossPanelAt = now;
        const bosses = [
            { key: "GLACIUS", label: "\u2744 GLACIUS", lv: 3, color: "#46beff" },
            { key: "SOLARIS", label: "\u2600 SOLARIS", lv: 2, color: "#ffaa32" },
            { key: "PYROS", label: "\uD83D\uDD25 PYROS", lv: 1, color: "#ff463c" }
        ];
        const players = this.core.gameManager?.players || [];
        const isAlive = (b) => players.some((p) => String(p?.name || "").endsWith(b.key));
        // Every few minutes, while a boss is alive, remind everyone that bosses are a team effort
        if (bosses.some(isAlive) && this.core.gameManager?.player) {
            if (!this._bossTeamUpAt) this._bossTeamUpAt = now - 240000; // first reminder about a minute in
            if (now - this._bossTeamUpAt >= 300000) {
                this._bossTeamUpAt = now;
                this.addChatMessage("System", this.t("boss.teamUp"), "#60eaff");
            }
        }
        let panel = document.getElementById("boss-panel");
        if (!bosses.some(isAlive) && !panel) return;
        if (!panel) {
            panel = document.createElement("div");
            panel.id = "boss-panel";
            document.body.appendChild(panel);
            try {
                if (!localStorage.getItem("warhex_boss_tip")) {
                    localStorage.setItem("warhex_boss_tip", "1");
                    this.addChatMessage("System", this.t("boss.tip"), "#60eaff");
                }
            } catch (e) { /* storage blocked: skip the one-time tip */ }
        }
        const rows = bosses.map((b) => {
            const alive = isAlive(b);
            const boss = players.find((p) => String(p?.name || "").endsWith(b.key));
            const bossMax = { GLACIUS: 30000, SOLARIS: 24000, PYROS: 18000 }[b.key] || 0;
            const pct = alive && boss && bossMax ? Math.max(0, Math.min(100, Math.round((boss.targetHealth / bossMax) * 100))) : 0;
            const state = alive ? `${pct}%` : this.t("boss.respawning");
            return `<div class="boss-panel-row${alive ? "" : " boss-panel-down"}"><span style="color:${b.color}">${b.label}</span>`
                + `<em>LV ${b.lv}</em><b>${state}</b>`
                + (alive ? `<i class="boss-panel-hp"><u style="width:${pct}%;background:${b.color}"></u></i>` : "")
                + `</div>`;
        }).join("");
        panel.innerHTML = `<div class="boss-panel-title">${this.t("boss.panelTitle")}</div>${rows}`;

        // The panel only shows from time to time: when a boss appears or falls, and for a few
        // seconds every two minutes, so it does not sit over the screen all match.
        const signature = bosses.map(isAlive).join();
        if (signature !== this._bossPanelSig) {
            this._bossPanelSig = signature;
            this._bossPanelShowUntil = now + 12000;
            this._bossPanelLastShow = now;
        }
        if (now - (this._bossPanelLastShow || 0) > 120000) {
            this._bossPanelShowUntil = now + 8000;
            this._bossPanelLastShow = now;
        }
        panel.classList.toggle("boss-panel-off", now > (this._bossPanelShowUntil || 0));
    }

    updateResources () {
        this.updateBossPanel();
        const { power } = this.core.gameManager.resources;
        const effectiveRate = Number(power.generationRate || 0);
        const gainLabel = `+${effectiveRate}/s`;
        const current = Number(power.current) || 0;
        const max = Number(power.max) || 0;
        const fillPct = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 0;
        // Highlight the slice of the bar a hovered toolbar building would consume
        const previewCost = Number(this._powerCostPreview) || 0;
        const previewPct = max > 0 && previewCost > 0 ? Math.min(fillPct, (previewCost / max) * 100) : 0;
        const previewBlocked = previewCost > current;
        let powerText = `<div class="power-readout">`
            + `<span class="power-label">Aura</span>`
            + `<span class="power-value">${current}<small>/${max}</small></span>`
            + `<span class="power-rate">${gainLabel}</span>`
            + `</div>`
            + `<div class="power-bar${previewBlocked ? " power-bar-blocked" : ""}">`
            + `<div class="power-bar-fill" style="width:${fillPct}%"></div>`
            + (previewPct > 0 ? `<div class="power-bar-cost" style="left:${fillPct - previewPct}%;width:${previewPct}%"></div>` : "")
            + `</div>`;

        // Repair points: thin bar toward the repair cost, lights up once a repair is affordable
        const repairPts = Number(this.core.gameManager.resources.repairPoints) || 0;
        const repairCost = 5;
        const repairPct = Math.max(0, Math.min(100, (repairPts / repairCost) * 100));
        const repairReady = repairPts >= repairCost;
        const pips = Array.from({ length: repairCost }, (_, i) => `<i class="repair-pip${i < repairPts ? " on" : ""}"></i>`).join("");
        powerText += `<div class="repair-readout${repairReady ? " repair-ready" : ""}">`
            + `<span class="repair-label">Repair · ${repairCost} kills</span>`
            + `<div class="repair-pips">${pips}</div>`
            + `<span class="repair-value">${repairReady ? "READY" : `${Math.min(repairPts, repairCost)}/${repairCost}`}</span>`
            + `</div>`;

        const bossPts = Number(this.core.gameManager.resources.bossPoints) || 0;
        powerText += `<div class="boss-readout${bossPts < 1 ? " boss-empty" : ""}">`
            + `<span class="boss-label">Boss points</span>`
            + `<span class="boss-note">${this.t("hud.bossNote")}</span>`
            + `<span class="boss-value">${bossPts}</span>`
            + `</div>`;

        const slayerLeft = Math.max(0, Math.floor(((Number(this.core.gameManager.resources.bossSlayerUntil) || 0) - Date.now()) / 1000));
        if (slayerLeft > 0) {
            const mm = Math.floor(slayerLeft / 60);
            const ss = String(slayerLeft % 60).padStart(2, "0");
            powerText += `<div class="slayer-badge"><span class="slayer-tag">BOSS SLAYER</span><span class="slayer-note">+20% aura</span><span class="slayer-time">${mm}:${ss}</span></div>`;
        }

        const x1PowerInfo = this.core?.gameManager?.x1PowerInfo;
        const x1Status = Number(x1PowerInfo?.status || 0);
        const commanderDefensePowerViewEnabled = Boolean(
            this.core?.unitManager?.isCommanderDefenseMouseGroupControlActive?.()
        );
        if (commanderDefensePowerViewEnabled && x1Status === 1) {
            const enemyPower = Number(x1PowerInfo?.opponentPower || 0);
            const enemyRate = Number(x1PowerInfo?.opponentGeneratingPower || 0);
            const enemyRateLabel = `+${enemyRate}/s`;
            powerText += `<br><span style="color:#ff8f8f;">X1 Enemy Aura: ${enemyPower} (${enemyRateLabel})</span>`;
        }

        this.DOM.game.resources.power.innerHTML = powerText;
        this.core?.toolbar?.updateAffordability?.(current);


        this._updateCost(); // Update the upgrade panel
    }

    setPowerCostPreview (cost) {
        this._powerCostPreview = cost;
        this.updateResources();
    }

    showSpawnProtectionTimer () {
        if (!this.DOM.game.resources.shield) return;
        this.DOM.game.resources.shield.style.display = "none";
    }

    showMetrics (show) {
        // Metrics (FPS/Bps) hidden by request.
        this.DOM.game.metrics.style.display = "none";
    }

    showGameSettingsButton (show) {
        // Settings are accessed from the top action menu; keep the legacy side slider hidden.
        this.DOM.settings.button.style.display = "none";
    }

    isGameplayInputBlocked () {
        const settingsPanel = this.DOM?.settings?.panel;
        const baseLayoutDialogOpen = Boolean(this.baseLayoutDialogElement && this.baseLayoutDialogElement.parentNode);
        if (!settingsPanel) {
            return Boolean(this.menuOpen || baseLayoutDialogOpen);
        }

        const inlineDisplay = settingsPanel.style?.display;
        const computedDisplay = typeof window !== "undefined" && window.getComputedStyle
            ? window.getComputedStyle(settingsPanel).display
            : "none";
        const settingsOpen = inlineDisplay === "flex" || computedDisplay !== "none";

        return Boolean(this.menuOpen || settingsOpen || baseLayoutDialogOpen);
    }

    showGameSettingsPanel (show) {
        this.DOM.settings.panel.style.display = show ? "flex" : "none";
    }

    getUtf8ByteLengthForRune (runeChar) {
        const codePoint = String(runeChar || "").codePointAt(0);
        if (!Number.isFinite(codePoint)) return 0;
        if (codePoint <= 0x7F) return 1;
        if (codePoint <= 0x7FF) return 2;
        if (codePoint <= 0xFFFF) return 3;
        return 4;
    }

    normalizeChatInputValue (rawValue) {
        const maxRunes = Math.max(1, Math.floor(Number(this.chatMessageMaxRunes) || 120));
        const maxBytes = Math.max(1, Math.floor(Number(this.chatMessageMaxBytes) || 180));
        const normalized = String(rawValue ?? "").replace(/[\r\n]+/g, " ");
        const runes = Array.from(normalized);
        const acceptedRunes = [];
        let currentBytes = 0;
        let trimmed = false;

        for (let i = 0; i < runes.length; i += 1) {
            if (acceptedRunes.length >= maxRunes) {
                trimmed = true;
                break;
            }
            const rune = runes[i];
            const runeBytes = this.getUtf8ByteLengthForRune(rune);
            if ((currentBytes + runeBytes) > maxBytes) {
                trimmed = true;
                break;
            }
            acceptedRunes.push(rune);
            currentBytes += runeBytes;
        }

        const value = acceptedRunes.join("");
        if (value !== normalized) trimmed = true;
        return {
            value,
            trimmed,
            runeCount: acceptedRunes.length,
            byteCount: currentBytes,
            maxRunes,
            maxBytes
        };
    }

    applyChatInputLengthLimit (inputElement = this.DOM?.chat?.input) {
        const input = inputElement;
        if (!input) return false;
        const { value, trimmed } = this.normalizeChatInputValue(input.value);
        if (input.value !== value) {
            input.value = value;
        }
        return trimmed;
    }

    showMiniMap (show) {
        this.DOM.game.miniMap.style.display = show ? "flex" : "none";
    }

    showLoginDialog (show) {
        const dialog = this.DOM.account.loginDialog || document.getElementById("login-dialog");
        if (dialog) {
            dialog.style.display = show ? "flex" : "none";
        }
    }

    formatTime (timestamp) {
        if (!timestamp) return "0s";
        const seconds = Math.floor((Date.now() - timestamp) / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);

        if (hours > 0) {
            return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
        } else if (minutes > 0) {
            return `${minutes}m ${seconds % 60}s`;
        } else {
            return `${seconds}s`;
        }
    }

    updateGameOverStats (killerName, score) {
        const { time } = this.core.gameManager.stats;
        document.getElementById("game-over-killed-by").textContent = killerName;
        document.getElementById("game-over-time-survived").textContent = this.formatTime(time);
        document.getElementById("game-over-score").textContent = score || 0;
    }

    gameOver (killer, score, extra = {}) {
        this.core.camera.setPosition(killer.position, true);
        this.core.camera.setZoom(0.75);

        this.updateGameOverStats(killer.name, score);
        this.showMatchSummary(score, extra);

        this.showGameUIElements(false);
        this.showGameOverUIElements(true);
    }

    kicked (reason, score, extra = {}) {
        this.core.camera.setZoom(0.75);

        let killedBy = reason;
        if (reason === "Scripting") {
            killedBy = "your pathetic code.";
        }

        this.updateGameOverStats(killedBy, score);
        this.showMatchSummary(score, extra);

        this.showGameUIElements(false);
        this.showGameOverUIElements(true);
    }

    makeChatBoxDraggable () {
        const chatElement = document.getElementById("chat");
        const moveButton = document.getElementById("chat-move-button");

        if (!chatElement || !moveButton) return;

        let startX, startY, initialX, initialY;

        const handleMouseDown = (e) => {
            if (!this.isDraggingChat) return;

            startX = e.clientX;
            startY = e.clientY;
            initialX = chatElement.offsetLeft;
            initialY = chatElement.offsetTop;

            chatElement.classList.add("dragging");

            document.addEventListener("mousemove", handleMouseMove);
            document.addEventListener("mouseup", handleMouseUp);
        };

        const handleMouseMove = (e) => {
            if (!this.isDraggingChat) return;

            const currentX = e.clientX;
            const currentY = e.clientY;

            const deltaX = currentX - startX;
            const deltaY = currentY - startY;

            chatElement.style.left = `${initialX + deltaX}px`;
            chatElement.style.top = `${initialY + deltaY}px`;
        };

        const handleMouseUp = () => {
            if (this.isDraggingChat) {
                this.isDraggingChat = false;
                chatElement.classList.remove("dragging");

                document.removeEventListener("mousemove", handleMouseMove);
                document.removeEventListener("mouseup", handleMouseUp);
            }
        };

        const handleMouseDownOnMoveButton = (e) => {
            this.isDraggingChat = true; // Enable dragging
            moveButton.classList.add("active");
            handleMouseDown(e); // Start dragging
        };

        const handleMouseUpOnMoveButton = () => {
            if (this.isDraggingChat) {
                this.isDraggingChat = false;
                moveButton.classList.remove("active");
            }
        };

        moveButton.addEventListener("mousedown", handleMouseDownOnMoveButton);
        document.addEventListener("mouseup", handleMouseUpOnMoveButton);

        // Prevent dragging when clicking outside the move button
        chatElement.addEventListener("mousedown", (e) => {
            if (!this.isDraggingChat) return;
            e.preventDefault();
            handleMouseDown(e);
        });
    }

    setServerRebootAlert (minutes) {
        // Calculate the end time based on the current time and the specified minutes
        const endTime = Date.now() + minutes * 60 * 1000;

        // Function to update the alert text content
        const updateAlertText = (alertElement) => {
            const updateText = () => {
                const timeLeftMs = Math.max(0, endTime - Date.now()); // Time in milliseconds
                const timeLeftSec = Math.ceil(timeLeftMs / 1000); // Time in seconds

                const minutesLeft = Math.floor(timeLeftSec / 60); // Minutes left
                const secondsLeft = timeLeftSec % 60; // Seconds left

                // Create the message based on the time left
                let message;
                if (minutesLeft > 0) {
                    message = `Grab a snack, server's rebooting in ${minutesLeft}m ${secondsLeft}s!`;
                } else {
                    message = `Server's about to reboot in ${secondsLeft}s!`;
                }

                alertElement.textContent = message;

                if (timeLeftMs <= 0) {
                    clearInterval(alertElement.intervalId);
                    if (alertElement.parentNode) {
                        alertElement.parentNode.removeChild(alertElement);
                    }
                }
            };

            // Update the alert text immediately
            updateText();

            // Set an interval to update the text every second
            alertElement.intervalId = setInterval(updateText, 1000); // Every second
        };

        // Check if there""s already an alert
        let existingAlert = document.querySelector(".info-alert");

        if (existingAlert) {
            // Clear existing interval if any
            if (existingAlert.intervalId) {
                clearInterval(existingAlert.intervalId);
            }

            // Update the existing alert text content
            updateAlertText(existingAlert);
        } else {
            // Create the new alert element
            existingAlert = document.createElement("div");
            existingAlert.className = "info-alert";

            // Insert the alert element as the first child of the gameContainer
            const gameContainer = this.DOM.game.container;
            if (gameContainer) {
                if (gameContainer.firstChild) {
                    gameContainer.insertBefore(existingAlert, gameContainer.firstChild);
                } else {
                    gameContainer.appendChild(existingAlert);
                }

                // Set the initial text content
                updateAlertText(existingAlert);
            } else {
                console.error("Game container element is not found.");
            }
        }
    }

    updateMetrics () {
        if (!this.DOM.game.metrics) return;
        const { fps, bandwidthReceived } = this.core.gameManager.metrics;
        this.DOM.game.metrics.innerText = `${fps} FPS | ${bandwidthReceived}`
    }

    showPlayerSuggestions(query) {
        if (!this.DOM.chat.suggestions) return;

        const players = this.core.gameManager.players;
        const filteredPlayers = players.filter(p => p && p.name.toLowerCase().includes(query.toLowerCase()));

        this.DOM.chat.suggestions.innerHTML = "";
        this.DOM.chat.suggestions.style.display = "block";
        this._suggestPlayers = filteredPlayers;
        this._suggestIndex = 0;

        filteredPlayers.forEach((player, index) => {
            const suggestionElement = document.createElement("div");
            suggestionElement.classList.add("chat-suggestion-item");
            if (index === 0) suggestionElement.classList.add("selected");
            suggestionElement.textContent = player.name;
            suggestionElement.addEventListener("mousedown", (e) => {
                e.preventDefault(); // Prevent input from losing focus
                this.acceptSuggestion(index);
            });
            suggestionElement.addEventListener("mousemove", () => this.setSuggestionIndex(index));
            this.DOM.chat.suggestions.appendChild(suggestionElement);
        });

        if (filteredPlayers.length === 0) {
            this.hidePlayerSuggestions();
        }
    }

    setSuggestionIndex(index) {
        const items = this.DOM.chat.suggestions?.querySelectorAll(".chat-suggestion-item");
        if (!items || !items.length) return;
        this._suggestIndex = (index + items.length) % items.length;
        items.forEach((el, i) => el.classList.toggle("selected", i === this._suggestIndex));
        items[this._suggestIndex].scrollIntoView({ block: "nearest" });
    }

    moveSuggestion(delta) {
        this.setSuggestionIndex((this._suggestIndex || 0) + delta);
    }

    acceptSuggestion(index) {
        const player = this._suggestPlayers?.[index];
        if (!player) return;
        const input = this.DOM.chat.input;
        const atIndex = input.value.lastIndexOf('@');
        input.value = input.value.substring(0, atIndex + 1) + player.name + " ";
        this.hidePlayerSuggestions();
        input.focus();
    }

    hidePlayerSuggestions() {
        if (!this.DOM.chat.suggestions) return;
        this.DOM.chat.suggestions.style.display = "none";
        this.DOM.chat.suggestions.innerHTML = "";
        this._suggestPlayers = [];
    }

    normalizeX1DuelMode(mode) {
        return Number(mode) === X1DuelModes.TRADITIONAL_BASE
            ? X1DuelModes.TRADITIONAL_BASE
            : X1DuelModes.CURRENT_BASE;
    }

    createX1ModeSelector(defaultMode = X1DuelModes.CURRENT_BASE, options = {}) {
        let selectedMode = this.normalizeX1DuelMode(defaultMode);

        const wrap = document.createElement("div");
        wrap.className = "x1-mode" + (options?.compact ? " is-compact" : "");

        const label = document.createElement("div");
        label.className = "x1-mode-label";
        label.textContent = String(options?.label || "Base mode");
        wrap.appendChild(label);

        const group = document.createElement("div");
        group.className = "x1-mode-group";
        group.setAttribute("role", "radiogroup");

        const makeOptionButton = (mode, text) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "x1-mode-option";
            button.setAttribute("role", "radio");
            button.textContent = text;
            button.addEventListener("click", () => {
                selectedMode = mode;
                refresh();
            });
            return button;
        };

        const currentButton = makeOptionButton(X1DuelModes.CURRENT_BASE, "Current base");
        const traditionalButton = makeOptionButton(X1DuelModes.TRADITIONAL_BASE, "Traditional base");
        group.appendChild(currentButton);
        group.appendChild(traditionalButton);
        wrap.appendChild(group);

        if (typeof options?.hint === "string" && options.hint.trim().length > 0) {
            const hint = document.createElement("div");
            hint.className = "x1-mode-hint";
            hint.textContent = options.hint;
            wrap.appendChild(hint);
        }

        const refresh = () => {
            const currentActive = selectedMode === X1DuelModes.CURRENT_BASE;
            currentButton.classList.toggle("is-active", currentActive);
            currentButton.setAttribute("aria-checked", String(currentActive));
            traditionalButton.classList.toggle("is-active", !currentActive);
            traditionalButton.setAttribute("aria-checked", String(!currentActive));
        };

        refresh();

        return {
            container: wrap,
            getSelectedMode: () => selectedMode
        };
    }

    showX1ChallengePrompt(challengerName, challengerMode = X1DuelModes.CURRENT_BASE, onAccept, onDecline) {
        this.hideX1SendPrompt();
        this.hideX1ChallengePrompt();

        const panel = document.createElement("div");
        panel.className = "x1-panel is-centered";

        const title = document.createElement("div");
        title.className = "x1-panel-title";
        title.textContent = this.t("x1.received");

        const subtitle = document.createElement("div");
        subtitle.className = "x1-panel-text";
        subtitle.textContent = this.t("x1.challengedYou", { name: challengerName });

        const challengerModeLabel = this.normalizeX1DuelMode(challengerMode) === X1DuelModes.TRADITIONAL_BASE
            ? "Traditional base"
            : "Current base";
        const modeSelector = this.createX1ModeSelector(challengerMode, {
            label: "Choose base mode for this X1",
            hint: `${challengerName} selected: ${challengerModeLabel}.`
        });

        const actions = document.createElement("div");
        actions.className = "x1-panel-actions";

        const declineButton = document.createElement("button");
        declineButton.type = "button";
        declineButton.className = "x1-btn x1-btn-secondary";
        declineButton.textContent = this.t("ui.decline");

        const acceptButton = document.createElement("button");
        acceptButton.type = "button";
        acceptButton.className = "x1-btn x1-btn-primary";
        acceptButton.textContent = this.t("ui.accept");

        declineButton.addEventListener("click", () => {
            this.hideX1ChallengePrompt();
            if (typeof onDecline === "function") onDecline();
        });

        acceptButton.addEventListener("click", () => {
            this.hideX1ChallengePrompt();
            if (typeof onAccept === "function") onAccept(modeSelector.getSelectedMode());
        });

        actions.appendChild(declineButton);
        actions.appendChild(acceptButton);
        panel.appendChild(title);
        panel.appendChild(subtitle);
        panel.appendChild(modeSelector.container);
        panel.appendChild(actions);

        document.body.appendChild(panel);
        this.x1PromptElement = panel;
        if (this.x1PromptTimeout) clearTimeout(this.x1PromptTimeout);
        this.x1PromptTimeout = setTimeout(() => {
            if (this.x1PromptElement) {
                this.hideX1ChallengePrompt();
                if (typeof onDecline === "function") onDecline();
            }
        }, 10000);
    }

    hideX1ChallengePrompt() {
        if (this.x1PromptTimeout) {
            clearTimeout(this.x1PromptTimeout);
            this.x1PromptTimeout = null;
        }
        if (this.x1PromptElement && this.x1PromptElement.parentNode) {
            this.x1PromptElement.parentNode.removeChild(this.x1PromptElement);
        }
        this.x1PromptElement = null;
    }

    showX1SendPrompt(targetName, onConfirm, onCancel) {
        this.hideX1ChallengePrompt();
        this.hideX1SendPrompt();
        this.hideEnemyCoreActions();

        const panel = document.createElement("div");
        panel.className = "x1-panel";

        const title = document.createElement("div");
        title.className = "x1-panel-title";
        title.textContent = this.t("x1.challenge");

        const subtitle = document.createElement("div");
        subtitle.className = "x1-panel-text";
        subtitle.textContent = this.t("x1.sendTo", { name: targetName });

        const modeSelector = this.createX1ModeSelector(X1DuelModes.CURRENT_BASE, {
            label: "Choose base mode for this X1",
            hint: "Traditional mode applies the classic ExternAtk setup and upgrades for both players."
        });

        const actions = document.createElement("div");
        actions.className = "x1-panel-actions";

        const cancelButton = document.createElement("button");
        cancelButton.type = "button";
        cancelButton.className = "x1-btn x1-btn-secondary";
        cancelButton.textContent = this.t("ui.cancel");

        const confirmButton = document.createElement("button");
        confirmButton.type = "button";
        confirmButton.className = "x1-btn x1-btn-primary";
        confirmButton.textContent = this.t("ui.send");

        cancelButton.addEventListener("click", () => {
            this.hideX1SendPrompt();
            if (typeof onCancel === "function") onCancel();
        });

        confirmButton.addEventListener("click", () => {
            this.hideX1SendPrompt();
            if (typeof onConfirm === "function") onConfirm(modeSelector.getSelectedMode());
        });

        actions.appendChild(cancelButton);
        actions.appendChild(confirmButton);
        panel.appendChild(title);
        panel.appendChild(subtitle);
        panel.appendChild(modeSelector.container);
        panel.appendChild(actions);

        document.body.appendChild(panel);
        this.x1SendPromptElement = panel;
        if (this.x1SendPromptTimeout) clearTimeout(this.x1SendPromptTimeout);
        this.x1SendPromptTimeout = setTimeout(() => {
            if (this.x1SendPromptElement) {
                this.hideX1SendPrompt();
                if (typeof onCancel === "function") onCancel();
            }
        }, 7000);
    }

    hideX1SendPrompt() {
        if (this.x1SendPromptTimeout) {
            clearTimeout(this.x1SendPromptTimeout);
            this.x1SendPromptTimeout = null;
        }
        if (this.x1SendPromptElement && this.x1SendPromptElement.parentNode) {
            this.x1SendPromptElement.parentNode.removeChild(this.x1SendPromptElement);
        }
        this.x1SendPromptElement = null;
    }

    showX1RoundWinPrompt(requesterName, onAccept, onDecline) {
        this.hideX1RoundWinPrompt();
        this.hideEnemyCoreActions();

        const panel = document.createElement("div");
        panel.className = "x1-panel";

        const title = document.createElement("div");
        title.className = "x1-panel-title";
        title.textContent = this.t("x1.rwTitle");

        const subtitle = document.createElement("div");
        subtitle.className = "x1-panel-text";
        subtitle.textContent = this.t("x1.rwRequested", { name: requesterName || this.t("ui.player") });

        const actions = document.createElement("div");
        actions.className = "x1-panel-actions";

        const declineButton = document.createElement("button");
        declineButton.type = "button";
        declineButton.className = "x1-btn x1-btn-secondary";
        declineButton.textContent = this.t("ui.decline");

        const acceptButton = document.createElement("button");
        acceptButton.type = "button";
        acceptButton.className = "x1-btn x1-btn-primary";
        acceptButton.textContent = this.t("ui.accept");

        declineButton.addEventListener("click", () => {
            this.hideX1RoundWinPrompt();
            if (typeof onDecline === "function") onDecline();
        });
        acceptButton.addEventListener("click", () => {
            this.hideX1RoundWinPrompt();
            if (typeof onAccept === "function") onAccept();
        });

        actions.appendChild(declineButton);
        actions.appendChild(acceptButton);
        panel.appendChild(title);
        panel.appendChild(subtitle);
        panel.appendChild(actions);
        document.body.appendChild(panel);
        this.x1RoundWinPromptElement = panel;

        if (this.x1RoundWinPromptTimeout) clearTimeout(this.x1RoundWinPromptTimeout);
        this.x1RoundWinPromptTimeout = setTimeout(() => {
            if (this.x1RoundWinPromptElement) {
                this.hideX1RoundWinPrompt();
                if (typeof onDecline === "function") onDecline();
            }
        }, 12000);
    }

    hideX1RoundWinPrompt() {
        if (this.x1RoundWinPromptTimeout) {
            clearTimeout(this.x1RoundWinPromptTimeout);
            this.x1RoundWinPromptTimeout = null;
        }
        if (this.x1RoundWinPromptElement && this.x1RoundWinPromptElement.parentNode) {
            this.x1RoundWinPromptElement.parentNode.removeChild(this.x1RoundWinPromptElement);
        }
        this.x1RoundWinPromptElement = null;
    }

    showEnemyCoreActions(targetName, onChallengeX1, onGiveX1RoundWin, onNotifyLeaveBase, onCancel) {
        this.hideX1ChallengePrompt();
        this.hideX1SendPrompt();
        this.hideEnemyCoreActions();

        const close = () => {
            this.hideEnemyCoreActions();
            if (typeof onCancel === "function") onCancel();
        };

        const panel = document.createElement("div");
        panel.className = "enemy-panel";
        panel.setAttribute("role", "dialog");
        panel.setAttribute("aria-label", this.t("ui.enemyBase"));

        const header = document.createElement("div");
        header.className = "enemy-panel-header";

        const heading = document.createElement("div");
        const title = document.createElement("div");
        title.className = "enemy-panel-title";
        title.textContent = this.t("ui.enemyBase");
        const player = document.createElement("div");
        player.className = "enemy-panel-player";
        player.textContent = targetName || "Player";
        heading.appendChild(title);
        heading.appendChild(player);

        const closeButton = document.createElement("button");
        closeButton.type = "button";
        closeButton.className = "enemy-panel-close";
        closeButton.innerHTML = "&times;";
        closeButton.setAttribute("aria-label", this.t("ui.close"));
        closeButton.title = this.t("ui.close") + " (Esc)";
        closeButton.addEventListener("click", close);
        header.appendChild(heading);
        header.appendChild(closeButton);

        const actions = document.createElement("div");
        actions.className = "enemy-panel-actions";

        const createActionButton = (icon, label, description, clickHandler, primary = false) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "enemy-action" + (primary ? " is-primary" : "");

            const iconEl = document.createElement("span");
            iconEl.className = "enemy-action-icon";
            iconEl.textContent = icon;
            iconEl.setAttribute("aria-hidden", "true");

            const text = document.createElement("span");
            text.className = "enemy-action-text";
            const t = document.createElement("span");
            t.className = "enemy-action-title";
            t.textContent = label;
            const d = document.createElement("span");
            d.className = "enemy-action-desc";
            d.textContent = description;
            text.appendChild(t);
            text.appendChild(d);

            btn.appendChild(iconEl);
            btn.appendChild(text);
            btn.addEventListener("click", () => {
                this.hideEnemyCoreActions();
                if (typeof clickHandler === "function") clickHandler();
            });
            return btn;
        };

        if (typeof onChallengeX1 === "function") {
            actions.appendChild(createActionButton(
                "\u2694", this.t("x1.challengeTo"), this.t("x1.challengeDesc"), onChallengeX1, true
            ));
        }
        if (typeof onGiveX1RoundWin === "function") {
            actions.appendChild(createActionButton(
                "\u2691", this.t("x1.requestWin"), this.t("x1.requestWinDesc"), onGiveX1RoundWin
            ));
        }
        if (typeof onNotifyLeaveBase === "function") {
            actions.appendChild(createActionButton(
                "\u{1F514}", this.t("x1.notifyLeave"), this.t("x1.notifyLeaveDesc"), onNotifyLeaveBase
            ));
        }

        if (actions.children.length === 0) {
            const empty = document.createElement("div");
            empty.className = "enemy-panel-empty";
            empty.textContent = this.t("ui.noActions");
            actions.appendChild(empty);
        }

        panel.appendChild(header);
        panel.appendChild(actions);

        // Esc closes it, like the other dialogs
        this._enemyPanelKeyHandler = (event) => {
            if (event.key === "Escape") close();
        };
        document.addEventListener("keydown", this._enemyPanelKeyHandler);

        document.body.appendChild(panel);
        this.enemyCoreActionsElement = panel;
    }

    hideEnemyCoreActions() {
        if (this._enemyPanelKeyHandler) {
            document.removeEventListener("keydown", this._enemyPanelKeyHandler);
            this._enemyPanelKeyHandler = null;
        }
        if (this.enemyCoreActionsElement && this.enemyCoreActionsElement.parentNode) {
            this.enemyCoreActionsElement.parentNode.removeChild(this.enemyCoreActionsElement);
        }
        this.enemyCoreActionsElement = null;
    }

    getBaseLayoutStorageKey () {
        return "saved_base_layouts_v1";
    }

    getSavedBaseLayouts () {
        try {
            const raw = localStorage.getItem(this.getBaseLayoutStorageKey());
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
            console.error("Could not parse saved base layouts:", error);
            return [];
        }
    }

    setSavedBaseLayouts (layouts) {
        try {
            localStorage.setItem(this.getBaseLayoutStorageKey(), JSON.stringify(layouts));
        } catch (error) {
            console.error("Could not store saved base layouts:", error);
        }
    }

    getPublicBaseHotkeyStorageKey () {
        return "saved_public_base_layout_hotkeys_v1";
    }

    getPublicBaseHotkeyMetaStorageKey () {
        return "saved_public_base_layout_hotkeys_meta_v1";
    }

    getSavedPublicBaseHotkeys () {
        try {
            const raw = localStorage.getItem(this.getPublicBaseHotkeyStorageKey());
            const parsed = raw ? JSON.parse(raw) : {};
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
            const out = {};
            Object.keys(parsed).forEach((layoutKey) => {
                const normalized = this.normalizeKeybindValue(parsed[layoutKey]);
                if (normalized) out[String(layoutKey)] = normalized;
            });
            return out;
        } catch (error) {
            console.error("Could not parse public base layout hotkeys:", error);
            return {};
        }
    }

    setSavedPublicBaseHotkeys (map) {
        try {
            localStorage.setItem(this.getPublicBaseHotkeyStorageKey(), JSON.stringify(map || {}));
        } catch (error) {
            console.error("Could not store public base layout hotkeys:", error);
        }
    }

    getSavedPublicBaseHotkeyMeta () {
        try {
            const raw = localStorage.getItem(this.getPublicBaseHotkeyMetaStorageKey());
            const parsed = raw ? JSON.parse(raw) : {};
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
            return parsed;
        } catch (error) {
            console.error("Could not parse public base layout hotkey metadata:", error);
            return {};
        }
    }

    setSavedPublicBaseHotkeyMeta (map) {
        try {
            localStorage.setItem(this.getPublicBaseHotkeyMetaStorageKey(), JSON.stringify(map || {}));
        } catch (error) {
            console.error("Could not store public base layout hotkey metadata:", error);
        }
    }

    getBaseLayoutEntryKey (layout) {
        const rawId = layout?.id;
        if (rawId !== null && rawId !== undefined && String(rawId).trim() !== "") {
            return `id:${String(rawId)}`;
        }
        return `meta:${String(layout?.name || "")}:${String(layout?.createdAt || layout?.created_at || "")}`;
    }

    normalizeBaseLayoutBuildings (value) {
        if (Array.isArray(value)) {
            return value.filter((entry) => entry && typeof entry === "object");
        }
        if (value && typeof value === "object") {
            return Object.values(value).filter((entry) => entry && typeof entry === "object");
        }
        return [];
    }

    normalizeBaseLayoutForLoading (layout) {
        const normalizedLayout = (layout && typeof layout === "object") ? layout : {};
        const buildings = this.normalizeBaseLayoutBuildings(normalizedLayout.buildings).length > 0
            ? this.normalizeBaseLayoutBuildings(normalizedLayout.buildings)
            : this.normalizeBaseLayoutBuildings(normalizedLayout?.layout_json?.buildings);

        return {
            ...normalizedLayout,
            name: normalizedLayout.name || "Unnamed Base",
            createdAt: normalizedLayout.createdAt || normalizedLayout.created_at || null,
            authorName: normalizedLayout.authorName || normalizedLayout.author_name || "",
            hotkey: this.normalizeKeybindValue(normalizedLayout.hotkey || ""),
            snapshot: this.normalizeBaseLayoutSnapshot(normalizedLayout.snapshot),
            buildings
        };
    }

    getConfiguredKeyUsageEntries () {
        const entries = [];
        const push = (scope, id, keyValue, label) => {
            const key = this.normalizeKeybindValue(keyValue);
            if (!key) return;
            entries.push({ scope, id, key, label: String(label || id || scope) });
        };

        const hudKeybinds = this.hudConfig?.keybinds || {};
        Object.keys(hudKeybinds).forEach((actionKey) => {
            push("hud", actionKey, hudKeybinds[actionKey], this.getHudKeybindLabel(actionKey));
        });

        const upgradeHotkeys = (this.hudConfig?.upgradeHotkeys && typeof this.hudConfig.upgradeHotkeys === "object")
            ? this.hudConfig.upgradeHotkeys
            : {};
        const validUpgradeIds = new Set(this.getUpgradeHotkeyDefinitions().map((entry) => String(entry?.id || "")));
        Object.keys(upgradeHotkeys).forEach((upgradeId) => {
            if (!validUpgradeIds.has(String(upgradeId || ""))) return;
            push("upgrade-item", upgradeId, upgradeHotkeys[upgradeId], this.getUpgradeHotkeyLabel(upgradeId));
        });

        this.getSavedBaseLayouts().forEach((layout) => {
            const normalizedLayout = this.normalizeBaseLayoutForLoading(layout);
            const id = this.getBaseLayoutEntryKey(normalizedLayout);
            const name = normalizedLayout?.name || "Unnamed Base";
            push("base-local", id, normalizedLayout.hotkey, `Local Base: ${name}`);
        });

        const publicMap = this.getSavedPublicBaseHotkeys();
        const publicMeta = this.getSavedPublicBaseHotkeyMeta();
        Object.keys(publicMap).forEach((layoutKey) => {
            const idText = String(layoutKey || "");
            const fallbackLabel = idText.startsWith("id:")
                ? `Public Base #${idText.slice(3)}`
                : "Public Base";
            const metaName = String(publicMeta?.[layoutKey]?.name || "").trim();
            push("base-public", layoutKey, publicMap[layoutKey], metaName ? `Public Base: ${metaName}` : fallbackLabel);
        });

        return entries;
    }

    findConfiguredKeyConflict (keyValue, options = {}) {
        const normalized = this.normalizeKeybindValue(keyValue);
        if (!normalized) return null;
        const excluded = new Set();
        const excludeScope = options?.excludeScope ? String(options.excludeScope) : "";
        const excludeId = options?.excludeId ? String(options.excludeId) : "";
        if (excludeScope && excludeId) excluded.add(`${excludeScope}:${excludeId}`);
        (Array.isArray(options?.excludeEntries) ? options.excludeEntries : []).forEach((entry) => {
            if (!entry || typeof entry !== "object") return;
            const scope = String(entry.scope || "");
            const id = String(entry.id || "");
            if (scope && id) excluded.add(`${scope}:${id}`);
        });

        const entries = this.getConfiguredKeyUsageEntries();
        for (let i = 0; i < entries.length; i += 1) {
            const entry = entries[i];
            if (entry.key !== normalized) continue;
            const token = `${entry.scope}:${entry.id}`;
            if (excluded.has(token)) continue;
            return entry;
        }
        return null;
    }

    showKeyConflictNotice (keyValue, conflictEntry = null, options = {}) {
        const keyLabel = this.formatKeybindLabel(keyValue || "");
        const targetLabel = String(conflictEntry?.label || "another action").trim();
        if (options?.assigned) {
            this.notifySystemWarning(this.t("ui.keyUsedAssigned", { key: keyLabel, target: targetLabel }));
            return;
        }
        this.notifySystemWarning(this.t("ui.keyUsedChoose", { key: keyLabel, target: targetLabel }));
    }

    triggerBaseLayoutHotkeyLoad (keyValue) {
        const key = this.normalizeKeybindValue(keyValue);
        if (!key) return false;
        if (this.isReservedGameplayKeybind(key)) return false;
        if (!this.core?.gameManager?.player) return false;
        if (this.isChatInputFocused) return false;
        if (this.baseLayoutDialogElement && this.baseLayoutDialogElement.parentNode) return false;
        if (this._baseLayoutHotkeyLoadInFlight) return true;

        const localLayouts = this.getSavedBaseLayouts()
            .map((layout) => this.normalizeBaseLayoutForLoading(layout))
            .filter((layout) => this.normalizeKeybindValue(layout.hotkey || "") === key);

        const publicMap = this.getSavedPublicBaseHotkeys();
        const publicMeta = this.getSavedPublicBaseHotkeyMeta();
        const publicMatches = Object.keys(publicMap)
            .filter((layoutKey) => this.normalizeKeybindValue(publicMap[layoutKey]) === key);

        if (localLayouts.length === 0 && publicMatches.length === 0) return false;

        if (localLayouts.length > 0 && publicMatches.length > 0) {
            this.notifySystemWarning(this.t("ui.keyLocalPublic", { key: this.formatKeybindLabel(key) }));
            return true;
        }

        if (localLayouts.length > 0) {
            const targetLayout = localLayouts[0];
            if (!Array.isArray(targetLayout.buildings) || targetLayout.buildings.length === 0) {
                this.notifySystemWarning(this.t("ui.localEmpty"));
                return true;
            }
            this.showScreenNotice(this.t("ui.loadingBase", { name: targetLayout.name || "Base" }), {
                textColor: "#e8ffef",
                borderColor: "rgba(120, 255, 165, 0.74)"
            });
            this.core.buildingManager.loadBaseLayout(targetLayout);
            return true;
        }

        const targetPublicKey = publicMatches[0];
        const match = /^id:(.+)$/.exec(String(targetPublicKey || ""));
        const publicId = match && match[1] ? match[1] : "";
        if (!publicId) {
            this.notifySystemWarning(this.t("ui.publicOutdated"));
            return true;
        }

        this._baseLayoutHotkeyLoadInFlight = true;
        this.showScreenNotice(this.t("ui.loadingPublic"), {
            textColor: "#e8ffef",
            borderColor: "rgba(120, 205, 255, 0.74)"
        });

        fetchPublicBaseLayoutByIdSafe(publicId).then((result) => {
            if (!result?.success || !result?.data) {
                this.notifySystemWarning(this.t("ui.publicFail"));
                return;
            }
            const details = result.data;
            const normalized = this.normalizeBaseLayoutForLoading({
                ...details,
                id: details?.id ?? publicId,
                name: details?.name || publicMeta?.[targetPublicKey]?.name || `Public Base #${publicId}`
            });
            if (!Array.isArray(normalized.buildings) || normalized.buildings.length === 0) {
                this.notifySystemWarning(this.t("ui.publicEmpty"));
                return;
            }
            this.core.buildingManager.loadBaseLayout(normalized);
        }).catch(() => {
            this.notifySystemWarning(this.t("ui.publicFail"));
        }).finally(() => {
            this._baseLayoutHotkeyLoadInFlight = false;
        });

        return true;
    }

    getCurrentBaseCaptureBounds (player) {
        const buildings = (player?.buildings || []).filter(b => b && !b.removeFlag);

        let minX = player?.position?.x || 0;
        let maxX = player?.position?.x || 0;
        let minY = player?.position?.y || 0;
        let maxY = player?.position?.y || 0;

        // Estimate a safe capture bounds around all current base buildings.
        for (const building of buildings) {
            const details = getBuildingDetails(building.type, building.variant ?? 0);
            const half = (details?.size || 30) + 10;
            minX = Math.min(minX, building.position.x - half);
            maxX = Math.max(maxX, building.position.x + half);
            minY = Math.min(minY, building.position.y - half);
            maxY = Math.max(maxY, building.position.y + half);
        }

        // Include base rings (defense/protection circles) so snapshots don't cut them off.
        const baseRingRadius = Math.max(
            player?.buildingRadius?.max || 0,
            player?.spawnProtectionRadius || 0
        );
        if (baseRingRadius > 0) {
            minX = Math.min(minX, player.position.x - baseRingRadius);
            maxX = Math.max(maxX, player.position.x + baseRingRadius);
            minY = Math.min(minY, player.position.y - baseRingRadius);
            maxY = Math.max(maxY, player.position.y + baseRingRadius);
        }

        // Include the core and some visual breathing room.
        const extraMarginWorld = 90;
        minX -= extraMarginWorld;
        maxX += extraMarginWorld;
        minY -= extraMarginWorld;
        maxY += extraMarginWorld;

        return { minX, maxX, minY, maxY };
    }

    normalizeBaseLayoutSnapshot (snapshot) {
        if (typeof snapshot !== "string") return null;
        const value = snapshot.trim();
        if (!value) return null;
        if (
            value.startsWith("data:image/")
            || value.startsWith("http://")
            || value.startsWith("https://")
            || value.startsWith("blob:")
        ) {
            return value;
        }

        const compact = value.replace(/\s+/g, "");
        const looksLikeBase64 = compact.length > 120 && /^[A-Za-z0-9+/=]+$/.test(compact);
        if (looksLikeBase64) {
            return `data:image/jpeg;base64,${compact}`;
        }
        return null;
    }

    downscaleCanvasToThumb (canvas, maxSide = 220) {
        const scale = Math.min(1, maxSide / Math.max(canvas.width, canvas.height, 1));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(canvas.width * scale));
        c.height = Math.max(1, Math.round(canvas.height * scale));
        const ctx = c.getContext("2d");
        if (!ctx) return null;
        ctx.drawImage(canvas, 0, 0, c.width, c.height);
        return c.toDataURL("image/jpeg", 0.7);
    }

    captureCurrentBaseSnapshot (options = {}) {
        const forceCenter = Boolean(options?.forceCenter);
        const restoreViewAfterCapture = Boolean(options?.restoreViewAfterCapture);
        const canvas = this.core?.canvas;
        const player = this.core?.gameManager?.player;
        const camera = this.core?.camera;
        if (!canvas) return null;

        let previousCameraState = null;
        try {
            if (!player || !camera) {
                return this.downscaleCanvasToThumb(canvas);
            }

            const bounds = this.getCurrentBaseCaptureBounds(player);

            if (forceCenter) {
                previousCameraState = {
                    x: camera.x,
                    y: camera.y,
                    zoom: camera.zoom,
                    targetZoom: camera.targetZoom,
                    targetPosition: {
                        x: camera?.targetPosition?.x,
                        y: camera?.targetPosition?.y
                    }
                };

                const worldWidth = Math.max(220, bounds.maxX - bounds.minX);
                const worldHeight = Math.max(220, bounds.maxY - bounds.minY);
                const desiredZoomUnclamped = Math.min(
                    (canvas.width * 0.8) / worldWidth,
                    (canvas.height * 0.8) / worldHeight
                );
                const minZoom = Number.isFinite(camera.minZoom) ? camera.minZoom : 0.02;
                const maxZoom = Number.isFinite(camera.maxZoom) ? camera.maxZoom : 50;
                const desiredZoom = Math.max(
                    minZoom,
                    Math.min(
                        maxZoom,
                        Number.isFinite(desiredZoomUnclamped) && desiredZoomUnclamped > 0
                            ? desiredZoomUnclamped
                            : (Number.isFinite(camera.zoom) ? camera.zoom : 0.75)
                    )
                );

                const currentX = Number.isFinite(camera.x) ? camera.x : 0;
                const currentY = Number.isFinite(camera.y) ? camera.y : 0;
                const playerX = Number.isFinite(player?.position?.x) ? player.position.x : currentX;
                const playerY = Number.isFinite(player?.position?.y) ? player.position.y : currentY;

                const beforeSetPosX = currentX;
                const beforeSetPosY = currentY;
                if (typeof camera.setPosition === "function") {
                    camera.setPosition(player.position, false);
                }

                let targetCamX = Number.isFinite(camera?.targetPosition?.x) ? camera.targetPosition.x : camera.x;
                let targetCamY = Number.isFinite(camera?.targetPosition?.y) ? camera.targetPosition.y : camera.y;
                const nativeCenteringWorked =
                    Number.isFinite(targetCamX) && Number.isFinite(targetCamY)
                    && (Math.abs(targetCamX - beforeSetPosX) > 0.0001 || Math.abs(targetCamY - beforeSetPosY) > 0.0001);

                if (!nativeCenteringWorked) {
                    targetCamX = Math.abs(playerX - currentX) <= Math.abs((playerX / 2) - currentX) ? playerX : (playerX / 2);
                    targetCamY = Math.abs(playerY - currentY) <= Math.abs((playerY / 2) - currentY) ? playerY : (playerY / 2);
                }

                camera.zoom = desiredZoom;
                camera.targetZoom = desiredZoom;
                camera.x = targetCamX;
                camera.y = targetCamY;
                if (camera.targetPosition) {
                    camera.targetPosition.x = targetCamX;
                    camera.targetPosition.y = targetCamY;
                }

                // Force one immediate render so the snapshot always matches the centered camera.
                if (typeof this.core?.renderer?.render === "function") {
                    this.core.renderer.render(16.67);
                }
            }

            const zoom = camera.zoom || 1;
            const { minX, maxX, minY, maxY } = bounds;

            const cameraWorldX = (Number.isFinite(camera.x) ? camera.x : 0) * 2;
            const cameraWorldY = (Number.isFinite(camera.y) ? camera.y : 0) * 2;
            const screenLeft = (minX - cameraWorldX) * zoom + canvas.width / 2;
            const screenRight = (maxX - cameraWorldX) * zoom + canvas.width / 2;
            const screenTop = (minY - cameraWorldY) * zoom + canvas.height / 2;
            const screenBottom = (maxY - cameraWorldY) * zoom + canvas.height / 2;

            const neededWidth = Math.max(180, Math.round(screenRight - screenLeft));
            const neededHeight = Math.max(180, Math.round(screenBottom - screenTop));
            const sourceSize = Math.max(neededWidth, neededHeight);

            const centerX = Math.round((screenLeft + screenRight) / 2);
            const centerY = Math.round((screenTop + screenBottom) / 2);
            const sx = Math.max(0, Math.min(canvas.width - sourceSize, Math.round(centerX - sourceSize / 2)));
            const sy = Math.max(0, Math.min(canvas.height - sourceSize, Math.round(centerY - sourceSize / 2)));
            const sw = Math.max(1, Math.min(canvas.width - sx, sourceSize));
            const sh = Math.max(1, Math.min(canvas.height - sy, sourceSize));

            // Small thumbnail (a few KB) keeps the base list fast to download.
            const outputSize = 220;

            const offscreen = document.createElement("canvas");
            offscreen.width = outputSize;
            offscreen.height = outputSize;
            const context = offscreen.getContext("2d");
            if (!context) {
                return this.downscaleCanvasToThumb(canvas);
            }
            context.fillStyle = "#03060f";
            context.fillRect(0, 0, outputSize, outputSize);
            context.drawImage(canvas, sx, sy, sw, sh, 0, 0, outputSize, outputSize);
            return offscreen.toDataURL("image/jpeg", 0.7);
        } catch (error) {
            console.error("Could not capture base snapshot:", error);
            return null;
        } finally {
            if (forceCenter && restoreViewAfterCapture && previousCameraState && camera) {
                camera.x = previousCameraState.x;
                camera.y = previousCameraState.y;
                camera.zoom = previousCameraState.zoom;
                camera.targetZoom = previousCameraState.targetZoom;
                if (camera.targetPosition && previousCameraState.targetPosition) {
                    camera.targetPosition.x = previousCameraState.targetPosition.x;
                    camera.targetPosition.y = previousCameraState.targetPosition.y;
                }
                if (typeof this.core?.renderer?.render === "function") {
                    this.core.renderer.render(16.67);
                }
            }
        }
    }

    hideBaseLayoutDialog () {
        if (typeof this.baseLayoutDialogCleanup === "function") {
            try {
                this.baseLayoutDialogCleanup();
            } catch (error) {
                console.error("Could not cleanup base layout dialog listeners:", error);
            }
        }
        this.baseLayoutDialogCleanup = null;
        if (this.baseLayoutDialogElement && this.baseLayoutDialogElement.parentNode) {
            this.baseLayoutDialogElement.parentNode.removeChild(this.baseLayoutDialogElement);
        }
        this.baseLayoutDialogElement = null;
    }

    showSaveBaseLayoutDialog () {
        this.tutorialActionMarks.saveBaseAt = Date.now();
        this.hideBaseLayoutDialog();

        const overlay = document.createElement("div");
        overlay.style.position = "fixed";
        overlay.style.inset = "0";
        overlay.style.background = "rgba(0, 0, 0, 0.5)";
        overlay.style.zIndex = "20020";
        overlay.style.display = "flex";
        overlay.style.alignItems = "center";
        overlay.style.justifyContent = "center";
        overlay.style.pointerEvents = "all";

        overlay.className = "wh-modal-overlay";

        const card = document.createElement("div");
        card.className = "wh-modal";
        card.setAttribute("role", "dialog");
        card.setAttribute("aria-modal", "true");

        const title = document.createElement("h2");
        title.className = "wh-modal-title";
        title.textContent = this.t("ui.saveBaseTitle");

        const subtitle = document.createElement("p");
        subtitle.className = "wh-modal-sub";
        subtitle.textContent = this.t("ui.saveBaseSub");

        const input = document.createElement("input");
        input.type = "text";
        input.className = "wh-input";
        input.placeholder = this.t("ui.layoutName");
        input.setAttribute("aria-label", this.t("ui.layoutName"));
        input.maxLength = 30;
        input.value = `Base ${new Date().toLocaleTimeString()}`;

        const publishRow = document.createElement("label");
        publishRow.className = "wh-check";

        const publishCheckbox = document.createElement("input");
        publishCheckbox.type = "checkbox";
        publishCheckbox.checked = false;

        const publishText = document.createElement("span");
        publishText.textContent = this.t("ui.makePublic");
        publishRow.appendChild(publishCheckbox);
        publishRow.appendChild(publishText);

        const actions = document.createElement("div");
        actions.className = "wh-modal-actions";

        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "wh-btn wh-btn-ghost";
        cancel.textContent = this.t("ui.cancel");
        cancel.addEventListener("click", () => this.hideBaseLayoutDialog());

        const save = document.createElement("button");
        save.type = "button";
        save.className = "wh-btn wh-btn-primary";
        save.textContent = this.t("ui.save");
        save.addEventListener("click", async () => {
            if (save.disabled) return;
            const wasPublishing = publishCheckbox.checked;
            const originalButtonText = save.textContent;
            save.disabled = true;
            save.textContent = wasPublishing ? this.t("ui.savingPublishing") : this.t("ui.saving");
            const watchdogId = setTimeout(() => {
                save.disabled = false;
                save.textContent = originalButtonText;
            }, 12000);
            try {
                // Always center + capture on Save, as requested.
                const snapshot = this.captureCurrentBaseSnapshot({ forceCenter: true })
                    || this.captureCurrentBaseSnapshot({ forceCenter: false });

                const layout = this.core.buildingManager.exportCurrentBaseLayout(input.value, snapshot);
                if (!layout) {
                    this.addChatMessage("System", this.t("ui.saveFail"), "#ffcc66");
                    save.disabled = false;
                    save.textContent = originalButtonText;
                    return;
                }
                const existing = this.getSavedBaseLayouts().slice(0, 29);
                this.setSavedBaseLayouts([layout, ...existing]);
                this.addChatMessage("System", this.t("ui.baseSaved", { name: layout.name }), "#60c1ff");

                const nm = this.core.networkManager;
                const isLoggedIn = Boolean(nm?.loggedIn && (nm?.userId || nm?.userData?.id));
                if (wasPublishing || isLoggedIn) {
                    const userId = nm?.userId || nm?.userData?.id || null;
                    const authorName = nm?.userData?.nickname || this.core.gameManager?.player?.name || "Guest";
                    if (wasPublishing) {
                        this.addChatMessage("System", this.t("ui.publishing", { name: layout.name }), "#60c1ff");
                    }
                    this.hideBaseLayoutDialog();
                    save.disabled = false;
                    save.textContent = originalButtonText;

                    (async () => {
                        let result = null;
                        try {
                            result = await publishBaseLayout({
                                userId,
                                authorName,
                                name: layout.name,
                                snapshot: layout.snapshot,
                                buildings: layout.buildings,
                                isPublic: wasPublishing
                            });
                        } catch (error) {
                            if (wasPublishing) {
                                this.addChatMessage("System", "Could not publish base (network error).", "#ffcc66");
                            }
                            return;
                        }

                        if (result?.success) {
                            if (wasPublishing) {
                                this.addChatMessage("System", this.t("ui.basePublished", { name: layout.name }), "#7CFC00");
                            }
                        } else if (wasPublishing) {
                            const reason = String(result?.error?.message || result?.error?.details || result?.error || "").trim();
                            this.addChatMessage(
                                "System",
                                reason ? `Could not publish base: ${reason}` : "Could not publish base (check DB table/config).",
                                "#ffcc66"
                            );
                        }
                    })();
                    return;
                }

                this.hideBaseLayoutDialog();
                save.disabled = false;
                save.textContent = originalButtonText;
            } finally {
                clearTimeout(watchdogId);
            }
        });

        actions.appendChild(cancel);
        actions.appendChild(save);
        card.appendChild(title);
        card.appendChild(subtitle);
        card.appendChild(input);
        card.appendChild(publishRow);
        card.appendChild(actions);
        overlay.appendChild(card);
        document.body.appendChild(overlay);
        this.baseLayoutDialogElement = overlay;
        this.baseLayoutDialogCleanup = null;

        // Enter saves, Esc closes: keyboard players never need the mouse here
        input.addEventListener("keydown", (event) => {
            if (event.key === "Enter") { event.preventDefault(); save.click(); }
            if (event.key === "Escape") { event.preventDefault(); this.hideBaseLayoutDialog(); }
            event.stopPropagation();
        });
        overlay.addEventListener("click", (event) => {
            if (event.target === overlay) this.hideBaseLayoutDialog();
        });
        input.focus();
        input.select();
    }

    showLoadBaseLayoutDialog () {
        this.tutorialActionMarks.loadBaseAt = Date.now();
        this.hideBaseLayoutDialog();

        let localLayouts = this.getSavedBaseLayouts();
        let publicLayouts = [];
        let publicLayoutCache = {};
        let mineRemoteRows = null; // null = not loaded yet
        let activeSource = "mine";
        let visibleLayouts = [];
        let layoutLoadInFlight = false;
        let draggedLocalLayoutKey = null;
        let isCapturingLayoutKey = false;
        let pendingLayoutKeyCapture = null;
        const loadPublicHotkeyMap = () => this.getSavedPublicBaseHotkeys();
        const savePublicHotkeyMap = (map) => this.setSavedPublicBaseHotkeys(map);
        let publicLayoutHotkeys = loadPublicHotkeyMap();
        let publicLayoutHotkeyMeta = this.getSavedPublicBaseHotkeyMeta();
        const nm = this.core.networkManager;
        const isLoggedIn = () => Boolean(nm?.loggedIn && (nm?.userId || nm?.userData?.id));
        // Hotkey/load storage kind of a row: DB-only rows behave like public rows.
        const srcOf = (layout) => (activeSource === "public" || layout?._remote) ? "public" : "local";

        const overlay = document.createElement("div");
        overlay.className = "wh-modal-overlay wh-lb-overlay";

        const card = document.createElement("div");
        card.className = "wh-modal wh-lb-card";
        card.setAttribute("role", "dialog");
        card.setAttribute("aria-modal", "true");

        const title = document.createElement("h2");
        title.className = "wh-modal-title";
        title.textContent = this.t("ui.loadBaseTitle");

        const subtitle = document.createElement("p");
        subtitle.className = "wh-modal-sub";
        subtitle.textContent = this.t("ui.loadBaseSub");

        const tabsRow = document.createElement("div");
        tabsRow.className = "wh-lb-tabs";
        const createTabButton = (label, source) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "wh-lb-tab";
            btn.textContent = label;
            btn.dataset.source = source;
            btn.addEventListener("click", async () => {
                activeSource = source;
                updateTabStyles();
                await renderLayouts(searchInput.value);
            });
            return btn;
        };
        const mineTab = createTabButton(this.t("ui.myBases"), "mine");
        const publicTab = createTabButton(this.t("ui.tabPublic"), "public");
        tabsRow.appendChild(mineTab);
        tabsRow.appendChild(publicTab);
        const updateTabStyles = () => {
            mineTab.classList.toggle("is-active", activeSource === "mine");
            publicTab.classList.toggle("is-active", activeSource === "public");
        };
        updateTabStyles();

        const searchInput = document.createElement("input");
        searchInput.type = "text";
        searchInput.className = "wh-input";
        searchInput.placeholder = this.t("ui.searchLayout");
        searchInput.setAttribute("aria-label", this.t("ui.searchLayout"));
        searchInput.addEventListener("keydown", (event) => {
            if (event.key === "Escape") { event.preventDefault(); this.hideBaseLayoutDialog(); }
            event.stopPropagation();
        });

        const hotkeyHint = document.createElement("div");
        hotkeyHint.className = "wh-lb-hint";

        const list = document.createElement("div");
        list.className = "wh-lb-list";
        let renderRequestId = 0;

        const renderLoadingRows = (message) => {
            list.innerHTML = "";
            const header = document.createElement("div");
            header.className = "wh-lb-loading";
            header.textContent = message || this.t("ui.loadingList");
            list.appendChild(header);
        };

        const withUiTimeout = (promise, ms = 9000, timeoutMessage = "public_layouts_timeout") => {
            let timeoutId = null;
            return Promise.race([
                promise,
                new Promise((_, reject) => {
                    timeoutId = setTimeout(() => reject(new Error(timeoutMessage)), ms);
                })
            ]).finally(() => {
                if (timeoutId) clearTimeout(timeoutId);
            });
        };

        // ---- Lazy thumbnails: only rows scrolled into view, chunks of 6 ----
        const snapshotWaiters = new Map(); // id -> [fn]
        const snapshotQueue = [];
        let snapshotWorkerRunning = false;
        const pumpSnapshots = async () => {
            if (snapshotWorkerRunning) return;
            snapshotWorkerRunning = true;
            try {
                while (snapshotQueue.length > 0 && this.baseLayoutDialogElement === overlay) {
                    const chunk = snapshotQueue.splice(0, 6);
                    let result = new Map();
                    try { result = await baseSnapshotLoader(chunk); } catch {}
                    chunk.forEach((id) => {
                        const snap = result.get(Number(id)) || null;
                        (snapshotWaiters.get(id) || []).forEach((fn) => { try { fn(snap); } catch {} });
                        snapshotWaiters.delete(id);
                    });
                }
            } finally {
                snapshotWorkerRunning = false;
            }
        };
        const requestSnapshot = (id, apply) => {
            const key = Number(id);
            if (!Number.isFinite(key) || key <= 0) { apply(null); return; }
            if (!snapshotWaiters.has(key)) {
                snapshotWaiters.set(key, []);
                snapshotQueue.push(key);
            }
            snapshotWaiters.get(key).push(apply);
            pumpSnapshots();
        };
        let thumbObserver = null;
        const observeThumb = (element, id, apply) => {
            if (typeof IntersectionObserver !== "function") { requestSnapshot(id, apply); return; }
            if (!thumbObserver) {
                thumbObserver = new IntersectionObserver((entries) => {
                    entries.forEach((entry) => {
                        if (!entry.isIntersecting) return;
                        thumbObserver.unobserve(entry.target);
                        const job = entry.target.__thumbJob;
                        if (job) { entry.target.__thumbJob = null; requestSnapshot(job.id, job.apply); }
                    });
                }, { root: list, rootMargin: "120px" });
            }
            element.__thumbJob = { id, apply };
            thumbObserver.observe(element);
        };

        const normalizeLayout = (layout) => this.normalizeBaseLayoutForLoading(layout);

        const getLayoutKey = (layout) => {
            return this.getBaseLayoutEntryKey(layout);
        };

        const clearPendingLayoutKeyCapture = () => {
            if (typeof pendingLayoutKeyCapture === "function") {
                pendingLayoutKeyCapture();
            }
            pendingLayoutKeyCapture = null;
            isCapturingLayoutKey = false;
        };

        const setLocalLayoutHotkey = (layout, keyValue) => {
            const targetKey = getLayoutKey(layout);
            const normalizedHotkey = this.normalizeKeybindValue(keyValue);
            const next = this.getSavedBaseLayouts().map(item => ({ ...item }));
            const targetIndex = next.findIndex(item => getLayoutKey(item) === targetKey);
            if (targetIndex < 0) return false;

            next[targetIndex].hotkey = normalizedHotkey;
            this.setSavedBaseLayouts(next);
            localLayouts = next;
            return true;
        };

        const setPublicLayoutHotkey = (layout, keyValue) => {
            const targetKey = getLayoutKey(layout);
            if (!targetKey) return false;
            const normalizedHotkey = this.normalizeKeybindValue(keyValue);
            const next = { ...publicLayoutHotkeys };
            if (normalizedHotkey) {
                next[targetKey] = normalizedHotkey;
                publicLayoutHotkeyMeta[targetKey] = {
                    id: layout?.id ?? null,
                    name: layout?.name || "Public Base",
                    createdAt: layout?.createdAt || layout?.created_at || null
                };
            } else {
                delete next[targetKey];
                delete publicLayoutHotkeyMeta[targetKey];
            }
            publicLayoutHotkeys = next;
            this.setSavedPublicBaseHotkeyMeta(publicLayoutHotkeyMeta);
            savePublicHotkeyMap(next);
            return true;
        };

        const getLayoutHotkey = (layout, source) => {
            if (source === "local") {
                return this.normalizeKeybindValue(layout?.hotkey || "");
            }
            return this.normalizeKeybindValue(publicLayoutHotkeys[getLayoutKey(layout)] || "");
        };

        const setLayoutHotkey = (layout, source, keyValue) => {
            if (source === "local") return setLocalLayoutHotkey(layout, keyValue);
            if (source === "public") return setPublicLayoutHotkey(layout, keyValue);
            return false;
        };

        const normalizeMouseButtonHotkey = (button) => {
            const buttonIndex = Number(button);
            if (!Number.isInteger(buttonIndex) || buttonIndex < 0) return "";
            return `mouse${buttonIndex + 1}`;
        };

        const findLayoutHotkeyConflict = (layout, source, keyValue) => {
            const normalizedHotkey = this.normalizeKeybindValue(keyValue);
            if (!normalizedHotkey) return null;

            const targetKey = getLayoutKey(layout);
            return this.findConfiguredKeyConflict(normalizedHotkey, {
                excludeScope: source === "public" ? "base-public" : "base-local",
                excludeId: targetKey
            });
        };

        const applyLayoutHotkey = (layout, source, keyValue) => {
            const normalizedHotkey = this.normalizeKeybindValue(keyValue);
            if (!normalizedHotkey) {
                return { ok: setLayoutHotkey(layout, source, "") };
            }

            if (this.isReservedGameplayKeybind(normalizedHotkey)) {
                this.notifySystemWarning(this.getReservedGameplayKeybindNotice(normalizedHotkey));
                return { ok: false, reserved: true };
            }

            const conflict = findLayoutHotkeyConflict(layout, source, normalizedHotkey);
            if (conflict) {
                this.showKeyConflictNotice(normalizedHotkey, conflict, { assigned: true });
            }

            return { ok: setLayoutHotkey(layout, source, normalizedHotkey), conflict: Boolean(conflict) };
        };

        const beginLayoutHotkeyCapture = (layout, source, keyBtn) => {
            clearPendingLayoutKeyCapture();
            isCapturingLayoutKey = true;
            keyBtn.textContent = this.t("ui.pressKey");

            const finalizeCapture = async () => {
                clearPendingLayoutKeyCapture();
                await renderLayouts(searchInput.value);
            };

            const onKeyCapture = async (event) => {
                event.preventDefault();
                event.stopPropagation();
                event.stopImmediatePropagation?.();
                const pressed = this.normalizeKeybindValue(event.key);
                if (!pressed) return;

                if (pressed === "escape") {
                    await finalizeCapture();
                    return;
                }
                if (pressed === "backspace" || pressed === "delete") {
                    setLayoutHotkey(layout, source, "");
                    await finalizeCapture();
                    return;
                }
                applyLayoutHotkey(layout, source, pressed);
                await finalizeCapture();
            };

            const onMouseCapture = async (event) => {
                const pressed = normalizeMouseButtonHotkey(event.button);
                if (!pressed || event.button < 3) return;
                event.preventDefault();
                event.stopPropagation();
                event.stopImmediatePropagation?.();
                applyLayoutHotkey(layout, source, pressed);
                await finalizeCapture();
            };

            document.addEventListener("keydown", onKeyCapture, true);
            document.addEventListener("mousedown", onMouseCapture, true);
            pendingLayoutKeyCapture = () => {
                document.removeEventListener("keydown", onKeyCapture, true);
                document.removeEventListener("mousedown", onMouseCapture, true);
            };
        };

        const reorderLocalLayouts = (dragKey, targetKey) => {
            if (!dragKey || !targetKey || dragKey === targetKey) return false;
            const next = this.getSavedBaseLayouts().map(item => ({ ...item }));
            const fromIndex = next.findIndex(item => getLayoutKey(item) === dragKey);
            const toIndex = next.findIndex(item => getLayoutKey(item) === targetKey);
            if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return false;
            const [moved] = next.splice(fromIndex, 1);
            next.splice(toIndex, 0, moved);
            this.setSavedBaseLayouts(next);
            localLayouts = next;
            return true;
        };

        const loadLayoutFromDialog = async (layout, source, triggerButton = null) => {
            if (!layout || layoutLoadInFlight) return false;
            const button = triggerButton || null;
            const oldText = button ? button.textContent : "";
            layoutLoadInFlight = true;
            if (button) {
                button.disabled = true;
                button.textContent = this.t("ui.loadingDots");
            }
            try {
                let layoutToLoad = this.normalizeBaseLayoutForLoading(layout);
                const hasBuildings = Array.isArray(layoutToLoad?.buildings) && layoutToLoad.buildings.length > 0;
                if (source === "public" && !hasBuildings) {
                    const detailResult = await fetchPublicBaseLayoutByIdSafe(layout.id);
                    if (!detailResult?.success || !detailResult?.data) {
                        this.notifySystemWarning(this.t("ui.publicFail"));
                        return false;
                    }
                    const details = detailResult.data;
                    layoutToLoad = this.normalizeBaseLayoutForLoading({
                        ...layout,
                        ...details
                    });
                }
                if (!Array.isArray(layoutToLoad?.buildings) || layoutToLoad.buildings.length === 0) {
                    this.notifySystemWarning(this.t("bm.layoutEmpty"));
                    return false;
                }
                this.hideBaseLayoutDialog();
                this.core.buildingManager.loadBaseLayout(layoutToLoad);
                return true;
            } finally {
                layoutLoadInFlight = false;
                if (button) {
                    button.disabled = false;
                    button.textContent = oldText;
                }
            }
        };

        const filterByQuery = (rows, q) => {
            const needle = (q || "").trim().toLowerCase();
            if (!needle) return rows;
            return rows.filter((l) => String(l.name || "").toLowerCase().includes(needle)
                || String(l.authorName || "").toLowerCase().includes(needle));
        };

        const buildMineList = () => {
            const local = localLayouts.map(normalizeLayout);
            const remote = (mineRemoteRows || []).map(normalizeLayout);
            const merged = [...local];
            remote.forEach((row) => {
                const rowTime = row.createdAt ? new Date(row.createdAt).getTime() : 0;
                const dup = local.some((l) => {
                    if (String(l.name) !== String(row.name)) return false;
                    const t = Number(l.createdAt) || new Date(l.createdAt || 0).getTime() || 0;
                    return Math.abs(t - rowTime) < 5 * 60 * 1000;
                });
                if (!dup) merged.push({ ...row, _remote: true });
            });
            return merged;
        };

        const makeBtn = (label, cls, onClick) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = cls;
            btn.textContent = label;
            btn.addEventListener("click", onClick);
            return btn;
        };

        const buildItem = (layout) => {
            const layoutSource = srcOf(layout);
            const isLocalRow = layoutSource === "local";
            const localLayoutKey = isLocalRow ? getLayoutKey(layout) : "";
            const item = document.createElement("div");
            item.className = "wh-lb-item";

            if (isLocalRow) {
                item.draggable = true;
                item.addEventListener("dragstart", (event) => {
                    draggedLocalLayoutKey = localLayoutKey;
                    item.classList.add("is-dragging");
                    if (event.dataTransfer) {
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", localLayoutKey);
                    }
                });
                item.addEventListener("dragend", () => {
                    draggedLocalLayoutKey = null;
                    item.classList.remove("is-dragging", "is-dragover");
                });
                item.addEventListener("dragover", (event) => {
                    if (!draggedLocalLayoutKey || draggedLocalLayoutKey === localLayoutKey) return;
                    event.preventDefault();
                    item.classList.add("is-dragover");
                });
                item.addEventListener("dragleave", () => item.classList.remove("is-dragover"));
                item.addEventListener("drop", async (event) => {
                    if (!draggedLocalLayoutKey || draggedLocalLayoutKey === localLayoutKey) return;
                    event.preventDefault();
                    event.stopPropagation();
                    item.classList.remove("is-dragover");
                    const changed = reorderLocalLayouts(draggedLocalLayoutKey, localLayoutKey);
                    draggedLocalLayoutKey = null;
                    if (changed) await renderLayouts(searchInput.value);
                });
            }

            // Thumbnail (64px)
            const preview = document.createElement("div");
            preview.className = "wh-lb-thumb";
            const img = document.createElement("img");
            img.alt = layout.name || "Base";
            img.style.display = "none";
            preview.appendChild(img);
            const setThumbState = (state) => {
                preview.classList.toggle("is-loading", state === "loading");
                preview.classList.toggle("is-empty", state === "empty");
                preview.title = state === "empty" ? this.t("ui.noPreview") : "";
            };
            const applySnapshot = (value) => {
                const snap = this.normalizeBaseLayoutSnapshot(value);
                if (!snap) { setThumbState("empty"); return false; }
                img.onerror = () => { img.style.display = "none"; setThumbState("empty"); };
                img.src = snap;
                img.style.display = "block";
                setThumbState("ready");
                layout.snapshot = snap;
                return true;
            };
            if (!applySnapshot(layout.snapshot)) {
                if (layout.id && Number.isFinite(Number(layout.id))) {
                    setThumbState("loading");
                    observeThumb(preview, layout.id, (snap) => applySnapshot(snap));
                } else {
                    setThumbState("empty");
                }
            }

            // Info
            const info = document.createElement("div");
            info.className = "wh-lb-info";
            const nameRow = document.createElement("div");
            nameRow.className = "wh-lb-name";
            if (isLocalRow) {
                const dragHandle = document.createElement("span");
                dragHandle.className = "wh-lb-grip";
                dragHandle.textContent = "↕";
                dragHandle.title = this.t("ui.dragReorder");
                nameRow.appendChild(dragHandle);
            }
            const nameText = document.createElement("span");
            nameText.textContent = layout.name || "Unnamed Base";
            nameRow.appendChild(nameText);
            const meta = document.createElement("div");
            meta.className = "wh-lb-meta";
            const parts = [];
            const count = Array.isArray(layout.buildings) ? layout.buildings.length : 0;
            if (count > 0) parts.push(`${count} buildings`);
            if (layout.createdAt) parts.push(new Date(layout.createdAt).toLocaleDateString());
            if (layout.authorName) parts.push(layout.authorName);
            const hk = this.formatKeybindLabel(getLayoutHotkey(layout, layoutSource) || "");
            if (hk && hk !== this.t("hud.none")) parts.push(`key: ${hk}`);
            meta.textContent = parts.join(" · ");
            info.appendChild(nameRow);
            info.appendChild(meta);

            // Actions
            const actions = document.createElement("div");
            actions.className = "wh-lb-actions";
            const hkLabel = this.formatKeybindLabel(getLayoutHotkey(layout, layoutSource) || "");
            const keyBtn = makeBtn(hkLabel === this.t("hud.none") ? "Key" : `Key: ${hkLabel}`, "wh-btn wh-btn-ghost wh-lb-mini", () => {
                beginLayoutHotkeyCapture(layout, layoutSource, keyBtn);
            });
            const loadBtn = makeBtn(this.t("ui.load"), "wh-btn wh-btn-primary wh-lb-mini", async () => {
                await loadLayoutFromDialog(layout, layoutSource, loadBtn);
            });
            actions.appendChild(loadBtn);
            actions.appendChild(keyBtn);

            if (isLocalRow) {
                const publishBtn = makeBtn(this.t("ui.publish"), "wh-btn wh-btn-ghost wh-lb-mini", async () => {
                    if (publishBtn.dataset.publishBusy === "1") return;
                    publishBtn.dataset.publishBusy = "1";
                    publishBtn.disabled = true;
                    const oldText = publishBtn.textContent;
                    publishBtn.textContent = this.t("ui.publishingDots");
                    const watchdogId = setTimeout(() => {
                        publishBtn.disabled = false;
                        publishBtn.textContent = oldText;
                        publishBtn.dataset.publishBusy = "0";
                    }, 35000);
                    try {
                        const userId = nm?.userId || nm?.userData?.id || null;
                        const authorName = nm?.userData?.nickname || this.core.gameManager?.player?.name || "Guest";
                        const snapshotForPublish = this.normalizeBaseLayoutSnapshot(layout.snapshot)
                            || this.normalizeBaseLayoutSnapshot(this.captureCurrentBaseSnapshot({ forceCenter: true }))
                            || this.normalizeBaseLayoutSnapshot(this.captureCurrentBaseSnapshot({ forceCenter: false }))
                            || null;
                        if (snapshotForPublish && !layout.snapshot) layout.snapshot = snapshotForPublish;
                        const result = await publishBaseLayout({
                            userId,
                            authorName,
                            name: layout.name,
                            snapshot: snapshotForPublish,
                            buildings: layout.buildings,
                            isPublic: true
                        });
                        if (result?.success) {
                            this.addChatMessage("System", this.t("ui.basePublished", { name: layout.name }), "#7CFC00");
                            mineRemoteRows = null;
                            await renderLayouts(searchInput.value);
                        } else {
                            const reason = String(result?.error?.message || result?.error?.details || result?.error || "").trim();
                            this.addChatMessage("System", reason ? `Could not publish base: ${reason}` : "Could not publish base (check DB table/config).", "#ffcc66");
                        }
                    } catch (error) {
                        this.addChatMessage("System", "Could not publish base (network error).", "#ffcc66");
                    } finally {
                        clearTimeout(watchdogId);
                        publishBtn.disabled = false;
                        publishBtn.textContent = oldText;
                        publishBtn.dataset.publishBusy = "0";
                    }
                });
                const deleteBtn = makeBtn(this.t("ui.delete"), "wh-btn wh-btn-ghost wh-lb-mini", () => {
                    const targetKey = getLayoutKey(layout);
                    const remaining = this.getSavedBaseLayouts().filter(entry => getLayoutKey(entry) !== targetKey);
                    this.setSavedBaseLayouts(remaining);
                    this.showLoadBaseLayoutDialog();
                });
                actions.appendChild(publishBtn);
                actions.appendChild(deleteBtn);
            }

            item.appendChild(preview);
            item.appendChild(info);
            item.appendChild(actions);
            return item;
        };

        const drawList = (filtered, emptyKey) => {
            list.innerHTML = "";
            visibleLayouts = filtered;
            if (activeSource === "mine" && !isLoggedIn()) {
                const guest = document.createElement("div");
                guest.className = "wh-lb-guest";
                guest.textContent = this.t("ui.guestHint");
                list.appendChild(guest);
            }
            if (filtered.length === 0) {
                const empty = document.createElement("div");
                empty.className = "wh-lb-empty";
                empty.textContent = emptyKey === "none" ? "No saved layouts yet." : "No layouts match your search.";
                list.appendChild(empty);
                return;
            }
            filtered.forEach((layout) => list.appendChild(buildItem(layout)));
        };

        const renderLayouts = async (queryText = "") => {
            const requestId = ++renderRequestId;
            try {
                const query = (queryText || "").trim();
                if (activeSource === "public") {
                    hotkeyHint.textContent = "Public: click Key to set a shortcut (keyboard or mouse side button), then press it to load.";
                    renderLoadingRows(this.t("ui.loadingList"));
                    const response = await withUiTimeout(fetchPublicBaseLayouts(query, 40), 9000);
                    if (requestId !== renderRequestId) return;
                    const responseRows = Array.isArray(response?.data)
                        ? response.data.filter((row) => row && typeof row === "object")
                        : [];
                    if (!response?.success && responseRows.length === 0) {
                        throw new Error(String(response?.error?.message || response?.error || "public_layouts_failed"));
                    }
                    publicLayouts = responseRows.map(normalizeLayout);
                    const nextMeta = { ...publicLayoutHotkeyMeta };
                    publicLayouts.forEach((layout) => {
                        const layoutKey = getLayoutKey(layout);
                        publicLayoutCache[layoutKey] = layout;
                        nextMeta[layoutKey] = {
                            id: layout?.id ?? null,
                            name: layout?.name || "Public Base",
                            createdAt: layout?.createdAt || layout?.created_at || null
                        };
                    });
                    publicLayoutHotkeyMeta = nextMeta;
                    this.setSavedPublicBaseHotkeyMeta(nextMeta);
                    const filtered = publicLayouts.map((layout) => ({
                        ...layout,
                        hotkey: getLayoutHotkey(layout, "public")
                    }));
                    drawList(filtered, publicLayouts.length === 0 ? "none" : "search");
                    return;
                }

                hotkeyHint.textContent = "Drag the grip icon to reorder, click Key to set a shortcut (keyboard or mouse side button), then press it to load.";
                localLayouts = this.getSavedBaseLayouts();
                const draw = () => {
                    const all = buildMineList().map((layout) => ({
                        ...layout,
                        hotkey: getLayoutHotkey(layout, layout._remote ? "public" : "local")
                    }));
                    drawList(filterByQuery(all, query), all.length === 0 ? "none" : "search");
                };
                draw();
                if (isLoggedIn() && mineRemoteRows === null) {
                    const userId = nm?.userId || nm?.userData?.id;
                    const res = await withUiTimeout(
                        supabaseClientApi.fetchMyBaseLayouts(userId, 60),
                        12000
                    ).catch(() => ({ success: false, data: [] }));
                    mineRemoteRows = res?.success ? (res.data || []) : [];
                    const nextMeta = { ...publicLayoutHotkeyMeta };
                    mineRemoteRows.forEach((row) => {
                        const k = getLayoutKey(row);
                        nextMeta[k] = { id: row.id ?? null, name: row.name || "Base", createdAt: row.created_at || null };
                    });
                    publicLayoutHotkeyMeta = nextMeta;
                    if (requestId !== renderRequestId || activeSource !== "mine") return;
                    if (mineRemoteRows.length > 0) draw();
                }
            } catch (error) {
                if (requestId !== renderRequestId) return;
                list.innerHTML = "";
                visibleLayouts = [];
                const isTimeout = String(error?.message || "").toLowerCase().includes("timeout");
                const errorInfo = document.createElement("div");
                errorInfo.className = "wh-lb-empty";
                errorInfo.textContent = isTimeout
                    ? "Public base loading timed out. Please try again."
                    : "Could not load public bases.";
                list.appendChild(errorInfo);
            }
        };

        searchInput.addEventListener("input", async () => {
            await renderLayouts(searchInput.value);
        });
        renderLayouts();

        const findHotkeyLayout = (key) => {
            const sourceLayouts = activeSource === "public"
                ? Object.values(publicLayoutCache).map(normalizeLayout)
                : buildMineList();
            return visibleLayouts.find((layout) => {
                const layoutKey = this.normalizeKeybindValue(layout?.hotkey || "");
                return layoutKey && layoutKey === key;
            }) || sourceLayouts.find((layout) => {
                const layoutKey = getLayoutHotkey(layout, srcOf(layout));
                return layoutKey && layoutKey === key;
            });
        };

        const onDialogKeyDown = async (event) => {
            if (!this.baseLayoutDialogElement || !this.baseLayoutDialogElement.parentNode) return;
            if (event.repeat) return;
            if (isCapturingLayoutKey) return;
            if (event.key === "Escape") {
                event.preventDefault();
                this.hideBaseLayoutDialog();
                return;
            }
            if (event.target === searchInput) return; // typing in search never fires hotkeys
            const key = this.normalizeKeybindValue(event.key);
            if (!key) return;
            const selectedLayout = findHotkeyLayout(key);
            if (selectedLayout) {
                event.preventDefault();
                event.stopPropagation();
                event.stopImmediatePropagation?.();
                await loadLayoutFromDialog(selectedLayout, srcOf(selectedLayout), null);
            }
        };

        const onDialogMouseDown = async (event) => {
            if (!this.baseLayoutDialogElement || !this.baseLayoutDialogElement.parentNode) return;
            if (isCapturingLayoutKey) return;
            const key = normalizeMouseButtonHotkey(event.button);
            if (!key || event.button < 3) return;
            const selectedLayout = findHotkeyLayout(key);
            if (selectedLayout) {
                event.preventDefault();
                event.stopPropagation();
                event.stopImmediatePropagation?.();
                await loadLayoutFromDialog(selectedLayout, srcOf(selectedLayout), null);
            }
        };

        document.addEventListener("keydown", onDialogKeyDown, true);
        document.addEventListener("mousedown", onDialogMouseDown, true);

        const closeRow = document.createElement("div");
        closeRow.className = "wh-modal-actions";
        const closeButton = document.createElement("button");
        closeButton.type = "button";
        closeButton.className = "wh-btn wh-btn-ghost";
        closeButton.textContent = this.t("ui.close");
        closeButton.addEventListener("click", () => this.hideBaseLayoutDialog());
        closeRow.appendChild(closeButton);

        card.appendChild(title);
        card.appendChild(subtitle);
        card.appendChild(tabsRow);
        card.appendChild(searchInput);
        card.appendChild(hotkeyHint);
        card.appendChild(list);
        card.appendChild(closeRow);
        overlay.appendChild(card);
        overlay.addEventListener("click", (event) => {
            if (event.target === overlay) this.hideBaseLayoutDialog();
        });
        document.body.appendChild(overlay);
        this.baseLayoutDialogElement = overlay;
        this.baseLayoutDialogCleanup = () => {
            document.removeEventListener("keydown", onDialogKeyDown, true);
            document.removeEventListener("mousedown", onDialogMouseDown, true);
            if (thumbObserver) { try { thumbObserver.disconnect(); } catch {} }
            clearPendingLayoutKeyCapture();
        };
    }

    showRelocateBasePrompt(cost, onConfirm, onCancel) {
        this.hideRelocateBasePrompt();

        const panel = document.createElement("div");
        panel.style.position = "fixed";
        panel.style.top = "8px";
        panel.style.left = "8px";
        panel.style.zIndex = "20997";
        panel.style.width = "min(300px, calc(100vw - 18px))";
        panel.style.pointerEvents = "all";
        panel.style.background = "linear-gradient(180deg, rgba(22,8,46,0.96), rgba(12,6,28,0.96))";
        panel.style.border = "1px solid rgba(183, 123, 255, 0.48)";
        panel.style.borderRadius = "10px";
        panel.style.padding = "8px";
        panel.style.boxShadow = "0 8px 20px rgba(0,0,0,0.36), 0 0 14px rgba(174, 96, 255, 0.2)";
        panel.style.color = "#efe6ff";
        panel.style.fontFamily = "'Ubuntu', 'Trebuchet MS', sans-serif";

        const title = document.createElement("div");
        title.textContent = this.t("ui.relocateTitle");
        title.style.fontSize = "15px";
        title.style.fontWeight = "900";
        title.style.letterSpacing = "0.2px";
        title.style.color = "#efe6ff";

        const subtitle = document.createElement("div");
        subtitle.textContent = this.t("ui.relocateConfirm", { cost });
        subtitle.style.marginTop = "4px";
        subtitle.style.fontSize = "12px";
        subtitle.style.fontWeight = "700";
        subtitle.style.color = "#d9c6ff";

        const description = document.createElement("div");
        description.textContent = this.t("ui.relocateDesc");
        description.style.marginTop = "2px";
        description.style.fontSize = "11px";
        description.style.opacity = "0.92";

        const actions = document.createElement("div");
        actions.style.marginTop = "8px";
        actions.style.display = "flex";
        actions.style.gap = "8px";
        actions.style.justifyContent = "flex-end";

        const cancelButton = document.createElement("button");
        cancelButton.type = "button";
        cancelButton.textContent = this.t("ui.cancel");
        cancelButton.style.border = "1px solid rgba(206, 141, 255, 0.48)";
        cancelButton.style.background = "rgba(57, 24, 86, 0.8)";
        cancelButton.style.color = "#f3e9ff";
        cancelButton.style.fontSize = "12px";
        cancelButton.style.fontWeight = "700";
        cancelButton.style.padding = "6px 10px";
        cancelButton.style.borderRadius = "7px";
        cancelButton.style.cursor = "pointer";

        const confirmButton = document.createElement("button");
        confirmButton.type = "button";
        confirmButton.textContent = this.t("ui.relocate");
        confirmButton.style.border = "1px solid rgba(120, 255, 165, 0.75)";
        confirmButton.style.background = "linear-gradient(135deg, rgba(33, 180, 118, 0.55), rgba(41, 225, 132, 0.35))";
        confirmButton.style.color = "#e8ffef";
        confirmButton.style.fontSize = "12px";
        confirmButton.style.fontWeight = "800";
        confirmButton.style.padding = "6px 10px";
        confirmButton.style.borderRadius = "7px";
        confirmButton.style.cursor = "pointer";

        cancelButton.addEventListener("click", () => {
            this.hideRelocateBasePrompt();
            if (typeof onCancel === "function") onCancel();
        });

        confirmButton.addEventListener("click", () => {
            this.hideRelocateBasePrompt();
            if (typeof onConfirm === "function") onConfirm();
        });

        actions.appendChild(cancelButton);
        actions.appendChild(confirmButton);
        panel.appendChild(title);
        panel.appendChild(subtitle);
        panel.appendChild(description);
        panel.appendChild(actions);

        document.body.appendChild(panel);
        this.relocatePromptElement = panel;
    }

    hideRelocateBasePrompt() {
        if (this.relocatePromptElement && this.relocatePromptElement.parentNode) {
            this.relocatePromptElement.parentNode.removeChild(this.relocatePromptElement);
        }
        this.relocatePromptElement = null;
    }

    showX1DuelStatus(opponentName, prepSeconds = 0) {
        this.hideX1DuelStatus();

        const badge = document.createElement("div");
        badge.style.position = "fixed";
        badge.style.left = "50%";
        badge.style.top = "22px";
        badge.style.transform = "translateX(-50%)";
        badge.style.zIndex = "20010";
        badge.style.padding = "12px 16px";
        badge.style.borderRadius = "12px";
        badge.style.border = "2px solid rgba(102, 255, 189, 0.75)";
        badge.style.background = "linear-gradient(135deg, rgba(16, 35, 27, 0.92), rgba(12, 54, 39, 0.92))";
        badge.style.color = "#e8ffef";
        badge.style.fontFamily = "'Ubuntu', 'Trebuchet MS', sans-serif";
        badge.style.boxShadow = "0 8px 25px rgba(0,0,0,0.45), 0 0 18px rgba(80,255,167,0.2)";
        badge.style.pointerEvents = "none";
        badge.style.textAlign = "center";

        const title = document.createElement("div");
        title.style.fontWeight = "900";
        title.style.fontSize = "16px";
        title.style.letterSpacing = "0.4px";
        title.textContent = this.t("x1.acceptedYours", { name: opponentName });

        const subtitle = document.createElement("div");
        subtitle.style.marginTop = "4px";
        subtitle.style.fontSize = "13px";
        subtitle.style.color = "#c7ffe0";

        const updateText = () => {
            subtitle.textContent = this.t("x1.duelStarted");
        };

        updateText();
        badge.appendChild(title);
        badge.appendChild(subtitle);
        document.body.appendChild(badge);
        this.x1StatusElement = badge;

        setTimeout(() => this.hideX1DuelStatus(), 3500);
    }

    hideX1DuelStatus() {
        if (this.x1StatusInterval) {
            clearInterval(this.x1StatusInterval);
            this.x1StatusInterval = null;
        }
        if (this.x1StatusElement && this.x1StatusElement.parentNode) {
            this.x1StatusElement.parentNode.removeChild(this.x1StatusElement);
        }
        this.x1StatusElement = null;
    }

    ensureX1CountdownStyles() {
        if (document.getElementById("warhex-x1-countdown-style")) return;
        const style = document.createElement("style");
        style.id = "warhex-x1-countdown-style";
        style.textContent = `
            @keyframes warhexX1Pulse {
                0% { transform: scale(1); box-shadow: 0 0 0 rgba(255, 90, 90, 0.0); }
                50% { transform: scale(1.06); box-shadow: 0 0 18px rgba(255, 110, 110, 0.45); }
                100% { transform: scale(1); box-shadow: 0 0 0 rgba(255, 90, 90, 0.0); }
            }
            @keyframes warhexX1CountdownPop {
                0% { transform: translate(-50%, -50%) scale(0.55); opacity: 0; }
                25% { transform: translate(-50%, -50%) scale(1.08); opacity: 1; }
                75% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
                100% { transform: translate(-50%, -50%) scale(0.92); opacity: 0.95; }
            }
        `;
        document.head.appendChild(style);
    }

    showX1CountdownControl(opponentName, onRequestCountdown) {
        this.ensureX1CountdownStyles();
        this.hideX1CountdownControl();

        const panel = document.createElement("div");
        panel.style.position = "fixed";
        panel.style.left = "50%";
        panel.style.top = "70px";
        panel.style.transform = "translateX(-50%)";
        panel.style.zIndex = "20012";
        panel.style.padding = "10px 12px";
        panel.style.borderRadius = "10px";
        panel.style.border = "1px solid rgba(150, 220, 255, 0.62)";
        panel.style.background = "linear-gradient(135deg, rgba(8, 20, 38, 0.92), rgba(8, 36, 58, 0.92))";
        panel.style.boxShadow = "0 8px 20px rgba(0,0,0,0.42), 0 0 14px rgba(90,180,255,0.2)";
        panel.style.pointerEvents = "all";
        panel.style.fontFamily = "'Ubuntu', 'Trebuchet MS', sans-serif";
        panel.style.textAlign = "center";

        const title = document.createElement("div");
        title.style.fontSize = "11px";
        title.style.fontWeight = "700";
        title.style.color = "#bfeeff";
        title.style.marginBottom = "6px";
        title.textContent = this.t("x1.vs", { name: opponentName || this.t("ui.opponent") });

        const button = document.createElement("button");
        button.type = "button";
        button.textContent = this.t("x1.startCountdown");
        button.style.border = "1px solid rgba(128, 255, 186, 0.76)";
        button.style.background = "linear-gradient(135deg, rgba(33, 180, 118, 0.58), rgba(41, 225, 132, 0.4))";
        button.style.color = "#e8ffef";
        button.style.fontSize = "12px";
        button.style.fontWeight = "900";
        button.style.padding = "8px 13px";
        button.style.borderRadius = "8px";
        button.style.cursor = "pointer";
        button.style.letterSpacing = "0.2px";
        button.addEventListener("click", () => {
            if (typeof onRequestCountdown === "function") onRequestCountdown();
        });

        panel.appendChild(title);
        panel.appendChild(button);
        panel._x1CountdownOpponentName = opponentName || "Opponent";
        panel._x1CountdownButton = button;
        panel._x1CountdownTitle = title;
        document.body.appendChild(panel);
        this.x1CountdownControlElement = panel;
    }

    setX1CountdownControlWaiting(waiting, requesterName = "") {
        const panel = this.x1CountdownControlElement;
        const button = panel?._x1CountdownButton;
        const title = panel?._x1CountdownTitle;
        if (!panel || !button || !title) return;

        if (waiting) {
            title.textContent = requesterName
                ? this.t("x1.askedCountdown", { name: requesterName })
                : this.t("x1.waitingConfirm");
            button.textContent = this.t("x1.waitingAccept");
            button.disabled = true;
            button.style.cursor = "default";
            button.style.border = "1px solid rgba(255, 128, 128, 0.74)";
            button.style.background = "linear-gradient(135deg, rgba(172, 52, 52, 0.62), rgba(236, 86, 86, 0.42))";
            button.style.animation = "warhexX1Pulse 0.95s ease-in-out infinite";
            return;
        }

        title.textContent = this.t("x1.vs", { name: panel._x1CountdownOpponentName || this.t("ui.opponent") });
        button.textContent = this.t("x1.startCountdown");
        button.disabled = false;
        button.style.cursor = "pointer";
        button.style.border = "1px solid rgba(128, 255, 186, 0.76)";
        button.style.background = "linear-gradient(135deg, rgba(33, 180, 118, 0.58), rgba(41, 225, 132, 0.4))";
        button.style.animation = "none";
    }

    hideX1CountdownControl() {
        if (this.x1CountdownControlElement && this.x1CountdownControlElement.parentNode) {
            this.x1CountdownControlElement.parentNode.removeChild(this.x1CountdownControlElement);
        }
        this.x1CountdownControlElement = null;
    }

    showX1CountdownRequestPrompt(requesterName, onAccept, onDecline) {
        this.ensureX1CountdownStyles();
        this.hideX1CountdownRequestPrompt();

        const panel = document.createElement("div");
        panel.style.position = "fixed";
        panel.style.top = "18px";
        panel.style.left = "50%";
        panel.style.transform = "translateX(-50%)";
        panel.style.width = "min(440px, calc(100vw - 20px))";
        panel.style.zIndex = "21001";
        panel.style.pointerEvents = "all";
        panel.style.background = "linear-gradient(145deg, rgba(46, 12, 12, 0.96), rgba(86, 24, 24, 0.96))";
        panel.style.border = "2px solid rgba(255, 132, 132, 0.8)";
        panel.style.borderRadius = "12px";
        panel.style.padding = "12px 14px";
        panel.style.color = "#ffecec";
        panel.style.fontFamily = "'Ubuntu', 'Trebuchet MS', sans-serif";
        panel.style.boxShadow = "0 12px 28px rgba(0,0,0,0.5), 0 0 18px rgba(255,110,110,0.25)";
        panel.style.animation = "warhexX1Pulse 0.85s ease-in-out infinite";

        const title = document.createElement("div");
        title.style.fontSize = "15px";
        title.style.fontWeight = "900";
        title.textContent = this.t("x1.requestedCountdown", { name: requesterName || this.t("ui.yourOpponent") });

        const subtitle = document.createElement("div");
        subtitle.style.marginTop = "4px";
        subtitle.style.fontSize = "13px";
        subtitle.style.color = "#ffd3d3";
        subtitle.textContent = this.t("x1.acceptNow");

        const actions = document.createElement("div");
        actions.style.marginTop = "10px";
        actions.style.display = "flex";
        actions.style.gap = "8px";
        actions.style.justifyContent = "flex-end";

        const declineButton = document.createElement("button");
        declineButton.type = "button";
        declineButton.textContent = this.t("ui.decline");
        declineButton.style.border = "1px solid rgba(255, 130, 130, 0.65)";
        declineButton.style.background = "rgba(120, 36, 36, 0.25)";
        declineButton.style.color = "#ffd6d6";
        declineButton.style.fontSize = "12px";
        declineButton.style.fontWeight = "700";
        declineButton.style.padding = "8px 12px";
        declineButton.style.borderRadius = "8px";
        declineButton.style.cursor = "pointer";

        const acceptButton = document.createElement("button");
        acceptButton.type = "button";
        acceptButton.textContent = this.t("ui.accept");
        acceptButton.style.border = "1px solid rgba(120, 255, 165, 0.75)";
        acceptButton.style.background = "linear-gradient(135deg, rgba(33, 180, 118, 0.55), rgba(41, 225, 132, 0.35))";
        acceptButton.style.color = "#e8ffef";
        acceptButton.style.fontSize = "12px";
        acceptButton.style.fontWeight = "800";
        acceptButton.style.padding = "8px 14px";
        acceptButton.style.borderRadius = "8px";
        acceptButton.style.cursor = "pointer";

        declineButton.addEventListener("click", () => {
            this.hideX1CountdownRequestPrompt();
            if (typeof onDecline === "function") onDecline();
        });
        acceptButton.addEventListener("click", () => {
            this.hideX1CountdownRequestPrompt();
            if (typeof onAccept === "function") onAccept();
        });

        actions.appendChild(declineButton);
        actions.appendChild(acceptButton);
        panel.appendChild(title);
        panel.appendChild(subtitle);
        panel.appendChild(actions);
        document.body.appendChild(panel);
        this.x1CountdownPromptElement = panel;

        if (this.x1CountdownPromptTimeout) clearTimeout(this.x1CountdownPromptTimeout);
        this.x1CountdownPromptTimeout = setTimeout(() => {
            if (!this.x1CountdownPromptElement) return;
            this.hideX1CountdownRequestPrompt();
            if (typeof onDecline === "function") onDecline();
        }, 10000);
    }

    hideX1CountdownRequestPrompt() {
        if (this.x1CountdownPromptTimeout) {
            clearTimeout(this.x1CountdownPromptTimeout);
            this.x1CountdownPromptTimeout = null;
        }
        if (this.x1CountdownPromptElement && this.x1CountdownPromptElement.parentNode) {
            this.x1CountdownPromptElement.parentNode.removeChild(this.x1CountdownPromptElement);
        }
        this.x1CountdownPromptElement = null;
    }

    showX1CountdownOverlay(seconds = 5) {
        this.ensureX1CountdownStyles();
        this.hideX1CountdownOverlay();

        const safeSeconds = Math.max(1, Math.min(10, Math.floor(Number(seconds) || 5)));

        const overlay = document.createElement("div");
        overlay.style.position = "fixed";
        overlay.style.left = "0";
        overlay.style.top = "0";
        overlay.style.width = "100vw";
        overlay.style.height = "100vh";
        overlay.style.zIndex = "22000";
        overlay.style.pointerEvents = "none";
        overlay.style.background = "radial-gradient(circle at center, rgba(18,22,42,0.18), rgba(0,0,0,0.58))";
        overlay.style.display = "flex";
        overlay.style.alignItems = "center";
        overlay.style.justifyContent = "center";

        const text = document.createElement("div");
        text.style.fontFamily = "'Ubuntu', 'Trebuchet MS', sans-serif";
        text.style.fontWeight = "900";
        text.style.fontSize = "min(28vw, 220px)";
        text.style.letterSpacing = "2px";
        text.style.color = "#ffffff";
        text.style.textShadow = "0 0 22px rgba(255,255,255,0.35), 0 0 38px rgba(120,200,255,0.35)";
        text.style.animation = "warhexX1CountdownPop 1s ease-out infinite";
        text.textContent = `${safeSeconds}`;

        overlay.appendChild(text);
        document.body.appendChild(overlay);
        this.x1CountdownOverlayElement = overlay;

        let current = safeSeconds;
        this.x1CountdownOverlayInterval = setInterval(() => {
            current -= 1;
            if (current > 0) {
                text.textContent = `${current}`;
                return;
            }
            if (current === 0) {
                text.textContent = this.t("x1.go");
                text.style.color = "#7CFC00";
                text.style.textShadow = "0 0 22px rgba(124,252,0,0.5), 0 0 38px rgba(124,252,0,0.45)";
                return;
            }
            this.hideX1CountdownOverlay();
        }, 1000);
    }

    hideX1CountdownOverlay() {
        if (this.x1CountdownOverlayInterval) {
            clearInterval(this.x1CountdownOverlayInterval);
            this.x1CountdownOverlayInterval = null;
        }
        if (this.x1CountdownOverlayElement && this.x1CountdownOverlayElement.parentNode) {
            this.x1CountdownOverlayElement.parentNode.removeChild(this.x1CountdownOverlayElement);
        }
        this.x1CountdownOverlayElement = null;
    }

    getX1RoundScorePairKey(playerAID, playerBID) {
        const a = Number(playerAID || 0);
        const b = Number(playerBID || 0);
        if (!a || !b) return "";
        return a < b ? `${a}:${b}` : `${b}:${a}`;
    }

    createX1RoundScorePanel(pairKey) {
        const panel = document.createElement("div");
        panel.style.position = "fixed";
        panel.style.left = "50%";
        panel.style.top = "50%";
        panel.style.transform = "translate(-50%, -50%)";
        panel.style.zIndex = "20011";
        panel.style.padding = "8px 12px";
        panel.style.borderRadius = "10px";
        panel.style.border = "1px solid rgba(120, 240, 190, 0.62)";
        panel.style.background = "linear-gradient(135deg, rgba(10, 25, 20, 0.9), rgba(10, 43, 34, 0.9))";
        panel.style.color = "#e8ffef";
        panel.style.fontFamily = "'Ubuntu', 'Trebuchet MS', sans-serif";
        panel.style.boxShadow = "0 6px 20px rgba(0,0,0,0.4), 0 0 14px rgba(80,255,167,0.15)";
        panel.style.pointerEvents = "none";
        panel.style.textAlign = "center";
        panel.dataset.x1RoundScorePair = pairKey;

        const title = document.createElement("div");
        title.style.fontSize = "11px";
        title.style.fontWeight = "800";
        title.style.opacity = "0.9";
        title.textContent = this.t("x1.score");

        const score = document.createElement("div");
        score.className = "x1-round-score-value";
        score.style.marginTop = "2px";
        score.style.fontSize = "15px";
        score.style.fontWeight = "900";
        score.style.letterSpacing = "0.2px";

        panel.appendChild(title);
        panel.appendChild(score);
        document.body.appendChild(panel);
        this.x1RoundScoreElementsByPair.set(pairKey, panel);
        this.x1RoundScoreElement = panel;
        return panel;
    }

    resolveX1RoundScoreArena(scoreData) {
        const gameManager = this.core?.gameManager;
        if (!scoreData || !gameManager) return null;
        const arenas = Array.isArray(gameManager.globalDuelArenas) ? gameManager.globalDuelArenas : [];
        const aID = Number(scoreData.playerAID || 0);
        const bID = Number(scoreData.playerBID || 0);
        if (!aID || !bID) return null;

        const fromGlobal = arenas.find((arena) => {
            if (!arena) return false;
            return (
                (arena.playerAID === aID && arena.playerBID === bID) ||
                (arena.playerAID === bID && arena.playerBID === aID)
            );
        }) || null;
        if (fromGlobal) return fromGlobal;

        const localID = Number(gameManager.getCurrentPlayerId?.() || 0);
        const localOpponentID = Number(gameManager.duelOpponentID || 0);
        const localArena = gameManager.duelArena || null;
        const isLocalPair = localArena && localID && (
            (localID === aID && localOpponentID === bID) ||
            (localID === bID && localOpponentID === aID)
        );
        return isLocalPair ? localArena : null;
    }

    updateX1RoundScorePanelPosition(pairKey) {
        if (!pairKey) return;
        const panel = this.x1RoundScoreElementsByPair.get(pairKey);
        const scoreData = this.x1RoundScoreDataByPair.get(pairKey);
        if (!panel || !scoreData) return;

        const arena = this.resolveX1RoundScoreArena(scoreData);
        const camera = this.core?.camera;
        const canvas = this.core?.canvas;
        if (!arena || !camera || !canvas) {
            panel.style.display = "none";
            return;
        }

        const anchorX = ((Number(arena.minX) || 0) + (Number(arena.maxX) || 0)) / 2;
        const anchorY = (Number(arena.maxY) || 0) + 64;
        const zoom = Number(camera.zoom) || 1;
        const cameraWorldX = (Number(camera.x) || 0) * 2;
        const cameraWorldY = (Number(camera.y) || 0) * 2;
        const screenX = (anchorX - cameraWorldX) * zoom + canvas.width / 2;
        const screenY = (anchorY - cameraWorldY) * zoom + canvas.height / 2;

        const margin = 120;
        const outOfView = (
            screenX < -margin ||
            screenX > canvas.width + margin ||
            screenY < -margin ||
            screenY > canvas.height + margin
        );
        if (outOfView) {
            panel.style.display = "none";
            return;
        }

        panel.style.display = "block";
        panel.style.left = `${screenX}px`;
        panel.style.top = `${screenY}px`;
        panel.style.transform = "translate(-50%, -50%)";
    }

    updateAllX1RoundScorePanelPositions() {
        this.x1RoundScoreDataByPair.forEach((_, pairKey) => {
            this.updateX1RoundScorePanelPosition(pairKey);
        });
    }

    startX1RoundScorePanelLoop() {
        if (this.x1RoundScoreAnimationFrame) return;
        const tick = () => {
            this.x1RoundScoreAnimationFrame = null;
            this.updateAllX1RoundScorePanelPositions();
            if (this.x1RoundScoreDataByPair.size > 0) {
                this.x1RoundScoreAnimationFrame = window.requestAnimationFrame(tick);
            }
        };
        this.x1RoundScoreAnimationFrame = window.requestAnimationFrame(tick);
    }

    showX1RoundScore(payload = null) {
        if (!payload || typeof payload !== "object") return;
        const pairKey = this.getX1RoundScorePairKey(payload.playerAID, payload.playerBID);
        if (!pairKey) return;

        const aWins = Math.max(0, Number(payload.playerAWins || 0));
        const bWins = Math.max(0, Number(payload.playerBWins || 0));
        const aName = String(payload.playerAName || "Player A").trim() || "Player A";
        const bName = String(payload.playerBName || "Player B").trim() || "Player B";
        const scoreData = {
            playerAID: Number(payload.playerAID || 0),
            playerBID: Number(payload.playerBID || 0),
            playerAWins: aWins,
            playerBWins: bWins,
            playerAName: aName,
            playerBName: bName
        };
        this.x1RoundScoreDataByPair.set(pairKey, scoreData);

        const panel = this.x1RoundScoreElementsByPair.get(pairKey) || this.createX1RoundScorePanel(pairKey);
        const scoreElement = panel.querySelector(".x1-round-score-value");
        if (scoreElement) {
            scoreElement.textContent = `${aName} ${aWins} - ${bWins} ${bName}`;
        }

        this.updateX1RoundScorePanelPosition(pairKey);
        this.startX1RoundScorePanelLoop();
    }

    hideX1RoundScore() {
        this.x1RoundScoreDataByPair.clear();
        this.x1RoundScoreElementsByPair.forEach((panel) => {
            if (panel && panel.parentNode) {
                panel.parentNode.removeChild(panel);
            }
        });
        this.x1RoundScoreElementsByPair.clear();
        if (this.x1RoundScoreAnimationFrame) {
            window.cancelAnimationFrame(this.x1RoundScoreAnimationFrame);
            this.x1RoundScoreAnimationFrame = null;
        }
        if (this.x1RoundScoreElement && this.x1RoundScoreElement.parentNode) {
            this.x1RoundScoreElement.parentNode.removeChild(this.x1RoundScoreElement);
        }
        this.x1RoundScoreElement = null;
    }

    showInactivityWarning() {
        // AFK warning was removed from the client UI.
    }

    hideInactivityWarning() {
        // AFK warning was removed from the client UI.
    }
}




