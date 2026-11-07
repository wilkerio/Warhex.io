//? Game Leaderboard 
import { T } from "./Tr.js";
import { Engage } from "./Engage.js";
import Player from "../entities/Player.js";
import { checkScoreMilestone } from "../EasterEggs.js";
// Menu Leaderboard is handled in UIManager
export default class Leaderboard {
    constructor(core) {
        this.core = core;
        this.players = [];
        this.knownNames = new Map(); // id -> name sent by the server for leaderboard players (message 93)
        this.currentPlayerScore = 0;
        this.container = document.getElementById("leaderboard-container");
        if (!this.container) {
            console.error("Leaderboard container not found!");
            return;
        }

        // Create leaderboard HTML
        this.leaderboardElement = document.createElement('div');
        this.leaderboardElement.classList.add('leaderboard');
        this.container.appendChild(this.leaderboardElement);

        // Store event listeners
        this.eventListeners = new Map();
    }

    removePlayer(playerId) {
        const playerIndex = this.players.findIndex(player => player.id === playerId);
        if (playerIndex !== -1) {
            this.players.splice(playerIndex, 1);

            if (this.eventListeners.has(playerId)) {
                const {
                    element,
                    listener
                } = this.eventListeners.get(playerId);
                element.removeEventListener('click', listener);
                this.eventListeners.delete(playerId);
            }

            this.renderEntries();
        }
    }

    clear() {
        this.players = [];
        this.currentPlayerScore = 0;

        this.eventListeners.forEach(({
            element,
            listener
        }) => {
            element.removeEventListener('click', listener);
        });
        this.eventListeners.clear();

        this.renderEntries();
    }

    parseScore(score) {
        if (score.fullValue !== null) {
            // If fullValue is provided, use it directly
            return score.fullValue;
        }

        let value = score.integerPart || 0; // Default to 0 if integerPart is missing

        if (score.unit === 'M') {
            // Million-scale: integerPart is in millions, fractionalPart is in ten-thousands
            value = value * 1000000 + (score.fractionalPart || 0) * 10000;
        } else if (score.unit === 'k') {
            // Thousand-scale: integerPart is in thousands, fractionalPart is in hundreds
            value = value * 1000 + (score.fractionalPart || 0) * 100;
        }

        return value;
    }

    formatScoreString(score) {
        if (score.fullValue !== null) {
            return score.fullValue.toString();
        }

        // Handle fractional part formatting
        let fractionalStr;
        if (score.fractionalPart !== null) {
            if (score.unit === 'M' && score.fractionalPart < 10) {
                // For million/thousand-scale, pad fractionalPart with a leading zero if < 10
                fractionalStr = `0${score.fractionalPart}`;
            } else {
                fractionalStr = score.fractionalPart.toString();
            }
        } else {
            fractionalStr = '0'; // Default to '0' if fractionalPart is missing
        }

        return `${score.integerPart}.${fractionalStr}${score.unit}`;
    }

    setKnownNames(names) {
        if (!names) return;
        Object.keys(names).forEach(id => this.knownNames.set(Number(id), names[id]));
        this.renderEntries?.();
    }

    updateEntries(changes) {
        let needsUpdate = false;
        const currentPlayerId = this.core.gameManager.getCurrentPlayerId();

        // Update or add players based on changes
        changes.forEach(change => {
            const existingPlayer = this.players.find(player => player.id === change.playerId);
            const newScoreValue = this.parseScore(change.score);
            const formattedScore = this.formatScoreString(change.score);

            if (change.playerId === currentPlayerId) {
                this.currentPlayerScore = newScoreValue;
                checkScoreMilestone(newScoreValue, this.core.uiManager);
            }

            if (!existingPlayer || existingPlayer.parsedScore !== newScoreValue) {
                needsUpdate = true;

                if (existingPlayer) {
                    // Update existing player
                    existingPlayer.score = formattedScore;
                    existingPlayer.parsedScore = newScoreValue;
                } else {
                    // Add new player
                    this.players.push({
                        id: change.playerId,
                        name: this.core.gameManager.getPlayerById(change.playerId)?.name || "",
                        score: formattedScore,
                        parsedScore: newScoreValue
                    });
                }
            }
        });

        // If updates were made, sort all players and limit to top 10
        if (needsUpdate) {
            this.players.sort((a, b) => b.parsedScore - a.parsedScore); // Sort in descending order
            this.players = this.players.slice(0, 10); // Keep only the top 10 players
            this.renderEntries();
        }
    }

    getCurrentPlayerScore() {
        return this.currentPlayerScore || 0;
    }

    renderEntries() {
        // Preserve HUD collapse toggle injected by UIManager (renderEntries clears innerHTML).
        const collapseToggle = this.leaderboardElement.querySelector('.hud-collapse-toggle[data-hud-collapse="leaderboard"]');
        if (collapseToggle) collapseToggle.remove();

        this.leaderboardElement.innerHTML = '';
        this.leaderboardElement.style.setProperty('width', 'var(--lbw)', 'important');

        this.eventListeners.forEach(({
            element,
            listener
        }) => {
            element.removeEventListener('click', listener);
        });
        this.eventListeners.clear();

        const title = document.createElement('h2');
        title.textContent = this.core?.uiManager?.t?.("game.leaderboard") || "Leaderboard";
        this.leaderboardElement.appendChild(title);

        // Two views of the same box: the score ranking and the damage dealt to the world bosses
        if (!this.tab) this.tab = 'score';
        // The tab bar is built once and reused: the list is redrawn all the time, and a new button under the
        // pointer on every redraw would swallow the click
        if (!this._tabsEl) {
            this._tabsEl = document.createElement('div');
            this._tabsEl.className = 'lb-tabs';
            [['score', 'lb.score'], ['boss', 'lb.boss'], ['clans', 'lb.clans']].forEach(([key, label]) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.dataset.tab = key;
                b.dataset.label = label;
                b.addEventListener('click', () => {
                    this.tab = key;
                    if (key === 'clans' && typeof Engage.requestFresh === 'function') Engage.requestFresh();
                    this.renderEntries();
                });
                this._tabsEl.appendChild(b);
            });
        }
        this._tabsEl.querySelectorAll('button').forEach((b) => {
            b.className = `lb-tab${this.tab === b.dataset.tab ? ' on' : ''}`;
            b.textContent = T(b.dataset.label);
        });
        this.leaderboardElement.appendChild(this._tabsEl);

        const currentPlayerId = this.core.gameManager.getCurrentPlayerId();

        this.players.forEach((player, index) => {
            if (index === 9) return;
            if (this.tab !== 'score') return;

            const playerContainer = document.createElement('p');
            if (player.id === currentPlayerId) {
                playerContainer.classList.add('highlight');
            }

            const rankSpan = document.createElement('span');
            rankSpan.classList.add('rank');
            rankSpan.textContent = `${index + 1}.`;

            const nameSpan = document.createElement('span');
            nameSpan.classList.add('name');
            const clanTag = Player.clanTags.get(player.id);
            // The score update can arrive before the player itself: look the name up again when drawing
            if (!player.name) player.name = this.core.gameManager.getPlayerById(player.id)?.name || this.knownNames.get(player.id) || "";
            const shownName = player.name || "...";
            nameSpan.textContent = clanTag ? `[${clanTag}] ${shownName}` : shownName;
            if (this.core?.networkManager?.isOwnerDisplayName?.(player.name)) {
                playerContainer.classList.add("owner-entry");
                nameSpan.classList.add("owner-name");
            }

            const onNameClick = () => {
                if (this.core?.uiManager?.tutorialActionMarks) {
                    this.core.uiManager.tutorialActionMarks.leaderboardNickAt = Date.now();
                }
                const target = this.core.gameManager.getPlayerById(player.id);
                if (target) this.core.camera.setPosition(target.position, true);
            };

            nameSpan.addEventListener('click', onNameClick);
            this.eventListeners.set(player.id, {
                element: nameSpan,
                listener: onNameClick
            });

            const scoreSpan = document.createElement('span');
            scoreSpan.classList.add('score');
            scoreSpan.textContent = player.score;

            playerContainer.appendChild(rankSpan);
            playerContainer.appendChild(nameSpan);
            playerContainer.appendChild(scoreSpan);

            this.leaderboardElement.appendChild(playerContainer);
        });

        // Damage dealt to the world bosses is part of the leaderboard (no separate box)
        if (this.tab === 'boss') this.core?.uiManager?.appendBossDamageSection?.(this.leaderboardElement);
        if (this.tab === 'clans') this.appendClanRanking(this.leaderboardElement);
        if (!this._engSub) {
            this._engSub = true;
            Engage.onChange(() => { if (this.tab === 'clans') this.renderEntries(); });
        }

        if (collapseToggle) {
            this.leaderboardElement.appendChild(collapseToggle);
        }

        this.core?.uiManager?.ensureHudCollapseControls?.();
        this.core?.uiManager?.applyHudCollapsedStates?.();
        this.placeClanButton();
    }

    // Weekly ranking of clans: the points their members earned in matches played while in the clan
    appendClanRanking (host) {
        const box = document.createElement('div');
        box.id = 'clan-rank';
        const clans = Engage.state.clans || [];
        const head = document.createElement('div');
        head.className = 'boss-damage-boss';
        head.textContent = T('lb.clansHead');
        box.appendChild(head);
        if (!clans.length) {
            const none = document.createElement('div');
            none.className = 'boss-damage-boss';
            none.textContent = T('lb.clansNone');
            box.appendChild(none);
        }
        clans.forEach((c, i) => {
            const row = document.createElement('div');
            row.className = 'boss-damage-row';
            const name = document.createElement('span');
            name.textContent = `${i + 1}. [${c.n}]`;
            const pts = document.createElement('b');
            pts.textContent = Number(c.p).toLocaleString();
            row.appendChild(name);
            row.appendChild(pts);
            box.appendChild(row);
        });
        host.appendChild(box);
    }

    // The Clan button sits beside the leaderboard (to its left) at a fixed height. Only the leaderboard WIDTH is read,
    // never its height, so nothing can make the button move up and down.
    placeClanButton () {
        const w = Math.round(this.leaderboardElement.offsetWidth || 0);
        if (!w || w === this._clanBtnW) return;
        this._clanBtnW = w;
        document.documentElement.style.setProperty('--lb-width', `${w}px`);
    }
}
