import Renderable from "./Renderable.js";
import { playerStyle } from "../EasterEggs.js";
import Player from "../entities/Player.js";
import Effect from "../entities/effects/Effect.js";
import ThemeManager from "./managers/ThemeManager.js";
import Bush from "../entities/Bush.js";
import Rock from "../entities/Rock.js";

export const QueueType = {
    STATIC: 0,
    PLAYER: 1,
    EFFECT: 2,
    OVERLAY: 3,
}

export class Renderer {
    constructor (canvas, context, camera, core) {
        this.canvas = canvas;
        this.context = context;
        this.camera = camera;
        this.core = core;
        this.grid = {
            spacing: 40,
            lineWidth: 1
        };
        this.mapSize = Renderer.calculateMapSizeByPlayers(1);

        this.queues = {
            static: [],
            player: [],
            effect: [],
            overlay: []
        };

        this.connectionLines = []; // Store players connection lines

        this.frameCount = 0;
        this.lastFPSUpdateTime = performance.now();

        // Flags and variables to track camera state
        this.cameraMoved = true;
        this.cameraZoomChanged = true;
        this.lastCameraPosition = this.camera.getPosition();
        this.lastCameraZoom = this.camera.getZoom();
    }

    static calculateMapSizeByPlayers (playerCount) {
        const safePlayerCount = Math.max(1, Math.floor(playerCount || 0));
        const minRadius = 1200;
        const borderDistance = 500;
        const extraBorderPadding = 300; // keep bases visibly away from the red border
        const spawnStep = 1500;
        const { x, y } = Renderer.getSpawnGridCell(safePlayerCount - 1);
        const maxGrid = Math.max(Math.abs(x), Math.abs(y));
        const radius = Math.max(minRadius, maxGrid * spawnStep + spawnStep / 2 + borderDistance + extraBorderPadding);
        return radius * 2;
    }

    static calculateMapSizeByPlayerPositions (positions) {
        const minRadius = 1200;
        const borderDistance = 500;
        const extraBorderPadding = 300;

        let maxAxis = 0;
        for (const pos of positions || []) {
            if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) continue;
            maxAxis = Math.max(maxAxis, Math.abs(pos.x), Math.abs(pos.y));
        }

        const radius = Math.max(minRadius, maxAxis + borderDistance + extraBorderPadding);
        return radius * 2;
    }

    static getSpawnGridCell (index) {
        if (index <= 0) {
            return { x: 0, y: 0 };
        }

        const getRingPositions = (r) => {
            const positions = [];
            const seen = new Set();
            const add = (x, y) => {
                const key = `${x},${y}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    positions.push({ x, y });
                }
            };

            // Prioridade: esquerda, cima, canto superior esquerdo.
            add(-r, 0);
            add(0, r);
            add(-r, r);

            // Completa o anel quadrado no sentido horario.
            for (let x = -r + 1; x <= r; x++) add(x, r);
            for (let y = r - 1; y >= -r; y--) add(r, y);
            for (let x = r - 1; x >= -r; x--) add(x, -r);
            for (let y = -r + 1; y <= r - 1; y++) add(-r, y);

            return positions;
        };

        let remaining = index - 1;
        for (let r = 1; ; r++) {
            const ringCount = 8 * r;
            if (remaining < ringCount) {
                return getRingPositions(r)[remaining];
            }
            remaining -= ringCount;
        }
    }

    setMapPlayerCount (playerCount) {
        this.mapSize = Renderer.calculateMapSizeByPlayers(playerCount);
    }

    setMapPlayerPositions (positions) {
        this.mapSize = Renderer.calculateMapSizeByPlayerPositions(positions);
    }

    getMapSize () {
        return this.mapSize;
    }

    clearQueues () {
        this.queues.static = [];
        this.queues.player = [];
        this.queues.effect = [];
        this.queues.overlay = [];
    }

    clearCanvas () {
        this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }


    addToQueue (renderable, queueType = QueueType.STATIC) {
        if (!(renderable instanceof Renderable)) {
            console.warn("Object must implement the Renderable interface");
        }

        switch (queueType) {
            case QueueType.PLAYER:
                if (renderable instanceof Player) {
                    this.queues.player.push(renderable);
                    this.updatePlayerConnections();
                    this._updateVisiblePlayers();
                }
                break;
            case QueueType.EFFECT:
                if (renderable instanceof Effect) {
                    this.queues.effect.push(renderable);
                }
                break;
            case QueueType.OVERLAY:
                this.queues.overlay.push(renderable);
                break;
            default:
                this.queues.static.push(renderable);
                break;
        }
    }

    removeFromQueue (renderable, queueType = QueueType.STATIC) {
        if (!(renderable instanceof Renderable)) {
            console.warn("Object must implement the Renderable interface");
        }

        switch (queueType) {
            case QueueType.PLAYER:
                if (renderable instanceof Player) {
                    const index = this.queues.player.indexOf(renderable);
                    if (index > -1) {
                        this.queues.player.splice(index, 1);
                    }
                    this.updatePlayerConnections();
                    this._updateVisiblePlayers();
                }
                break;
            case QueueType.EFFECT:
                if (renderable instanceof Effect) {
                    const index = this.queues.effect.indexOf(renderable);
                    if (index > -1) {
                        this.queues.effect.splice(index, 1);
                    }
                }
                break;
            case QueueType.OVERLAY:
                const index = this.queues.overlay.indexOf(renderable);
                if (index > -1) {
                    this.queues.overlay.splice(index, 1);
                }
                break;
            default:
                console.error(`Invalid queue type: ${queueType}`);
                break;
        }
    }

    static calculateGridBounds (mapSize, spacing) {
        const mapWidth = mapSize * 2;
        const mapHeight = mapSize * 2;
        const startX = Math.floor(-mapWidth / 2 / spacing) * spacing;
        const startY = Math.floor(-mapHeight / 2 / spacing) * spacing;
        const endX = Math.ceil(mapWidth / 2 / spacing) * spacing;
        const endY = Math.ceil(mapHeight / 2 / spacing) * spacing;
        return { startX, startY, endX, endY };
    }

    // Helper method to check if a point is within the viewable area
    isInView (renderable, offset = 0, cameraBounds) {
        const { camera } = this;  // Accessing the camera from the renderer
        const { x, y } = renderable.getWorldPosition(camera);  // Get the world position of the renderable

        // Update the bounds coordinates based on the camera's bounds with the offset applied
        const cameraLeft = cameraBounds.left - offset;
        const cameraRight = cameraBounds.right + offset;
        const cameraTop = cameraBounds.top - offset;
        const cameraBottom = cameraBounds.bottom + offset;

        // Check if the renderable's position is within the camera's bounds
        return x >= cameraLeft && x <= cameraRight && y >= cameraTop && y <= cameraBottom;
    }

    // Pointy-top hexagon outlines on a tile that repeats seamlessly, built once
    static getHexGridPattern (context, color) {
        if (Renderer._hexPattern && Renderer._hexPatternColor === color) return Renderer._hexPattern;
        const r = 34; // hexagon radius in world units
        const w = Math.sqrt(3) * r;
        const tile = document.createElement("canvas");
        tile.width = Math.round(w);
        tile.height = Math.round(3 * r);
        const g = tile.getContext("2d");
        g.strokeStyle = color;
        g.lineWidth = 1;
        const hex = (cx, cy) => {
            g.beginPath();
            for (let i = 0; i < 6; i++) {
                const angle = Math.PI / 6 + i * Math.PI / 3;
                const px = cx + r * Math.cos(angle);
                const py = cy + r * Math.sin(angle);
                if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
            }
            g.closePath();
            g.stroke();
        };
        // Centres covering the tile so edges line up when repeated
        [[0, 0], [w, 0], [w / 2, 1.5 * r], [0, 3 * r], [w, 3 * r]].forEach(([cx, cy]) => hex(cx, cy));
        Renderer._hexPattern = context.createPattern(tile, "repeat");
        Renderer._hexPatternColor = color;
        return Renderer._hexPattern;
    }

    renderBackground () {
        const showGrid = localStorage.getItem('showGrid') !== 'false'; // Default true
        if (!showGrid) return;

        // Default theme uses a hexagon floor (matches the Warhex brand); others keep squares
        if (true) { // single theme: hexagon floor
            const { context, mapSize } = this;
            const half = mapSize / 2;
            context.save();
            context.fillStyle = Renderer.getHexGridPattern(context, "rgba(180, 160, 255, 0.11)");
            context.fillRect(-half, -half, mapSize, mapSize);
            context.restore();
            return;
        }

        const { context, grid, camera, mapSize } = this;
        const { spacing, lineWidth } = grid;

        context.save();
        context.strokeStyle = ThemeManager.currentThemeProperties.lineColor;;
        context.lineWidth = lineWidth;

        // Translate context to the camera's position
        context.translate(-camera.x, -camera.y);

        // Calculate the visible area based on the camera's position and zoom
        const cameraWidth = context.canvas.width / camera.zoom;
        const cameraHeight = context.canvas.height / camera.zoom;

        // Calculate the camera bounds
        const cameraBounds = {
            left: camera.x * 2 - cameraWidth / 2,
            right: camera.x * 2 + cameraWidth / 2,
            top: camera.y * 2 - cameraHeight / 2,
            bottom: camera.y * 2 + cameraHeight / 2,
        };

        // Calculate the visible grid lines based on camera bounds
        const startX = Math.max(Math.floor(cameraBounds.left / spacing) * spacing, -mapSize);
        const endX = Math.min(Math.ceil(cameraBounds.right / spacing) * spacing, mapSize);
        const startY = Math.max(Math.floor(cameraBounds.top / spacing) * spacing, -mapSize);
        const endY = Math.min(Math.ceil(cameraBounds.bottom / spacing) * spacing, mapSize);

        context.beginPath();

        // Draw vertical grid lines within the camera's view
        for (let x = startX; x <= endX; x += spacing) {
            context.moveTo(x, startY);
            context.lineTo(x, endY);
        }

        // Draw horizontal grid lines within the camera's view
        for (let y = startY; y <= endY; y += spacing) {
            context.moveTo(startX, y);
            context.lineTo(endX, y);
        }

        context.stroke();
        context.restore();
    }

    renderBorder () {
        const { context, camera } = this;
        const halfSize = this.mapSize / 2;
        const theme = ThemeManager.currentThemeProperties || {};
        const outlineWidth = theme.outlineWidth || 8;
        const outerColor = theme.outerColor || 'rgba(0, 0, 0, 0.8)';
        const redColor = theme.redColor || 'rgba(255, 0, 0, 0.6)';

        // Save the current transformation matrix
        context.save();

        // Apply camera transformations
        context.translate(-camera.x, -camera.y);

        const isUniverse = true; // single theme

        // Draw dark overlay outside the map boundaries (stronger on the default theme
        // so "the map ends here" reads without needing a loud border line)
        context.globalAlpha = isUniverse ? 0.75 : 0.5;
        context.fillStyle = outerColor;

        // Draw four rectangles around the square map
        const largeSize = this.mapSize * 4;
        
        // Top
        context.fillRect(-largeSize, -largeSize, largeSize * 2, largeSize - halfSize);
        // Bottom
        context.fillRect(-largeSize, halfSize, largeSize * 2, largeSize - halfSize);
        // Left
        context.fillRect(-largeSize, -halfSize, largeSize - halfSize, this.mapSize);
        // Right
        context.fillRect(halfSize, -halfSize, largeSize - halfSize, this.mapSize);

        // Draw border line around the map
        context.globalAlpha = 1.0;
        if (isUniverse) {
            context.strokeStyle = "rgba(255, 80, 110, 0.55)";
            context.lineWidth = 3;
            context.shadowColor = "rgba(255, 60, 100, 0.6)";
            context.shadowBlur = 14;
        } else {
            context.strokeStyle = redColor;
            context.lineWidth = outlineWidth;
        }
        context.strokeRect(-halfSize, -halfSize, this.mapSize, this.mapSize);

        // Restore the previous transformation matrix
        context.restore();
    }

    renderDuelArena () {
        const { context } = this;
        const gameManager = this.core?.gameManager;
        if (!gameManager) return;

        const arenas = this._getActiveDuelArenas();
        if (arenas.length === 0) return;

        for (const arena of arenas) {
            // Keep the arena fixed in world space using the same camera conversion as entities.
            const x = arena.minX - this.camera.x;
            const y = arena.minY - this.camera.y;
            const width = arena.maxX - arena.minX;
            const height = arena.maxY - arena.minY;

            context.save();
            context.fillStyle = "rgba(180, 185, 210, 0.22)";
            context.fillRect(x, y, width, height);

            context.setLineDash([24, 16]);
            context.lineWidth = 4;
            context.strokeStyle = "rgba(210, 215, 240, 0.85)";
            context.strokeRect(x, y, width, height);

            context.beginPath();
            context.setLineDash([8, 8]);
            context.lineWidth = 2;
            context.strokeStyle = "rgba(235, 240, 255, 0.7)";
            if (width >= height) {
                const midY = y + height / 2;
                context.moveTo(x, midY);
                context.lineTo(x + width, midY);
            } else {
                const midX = x + width / 2;
                context.moveTo(midX, y);
                context.lineTo(midX, y + height);
            }
            context.stroke();
            context.restore();
        }
    }

    _getActiveDuelArenas () {
        const gameManager = this.core?.gameManager;
        if (!gameManager) return [];

        const arenas = Array.isArray(gameManager.globalDuelArenas) ? [...gameManager.globalDuelArenas] : [];
        if (arenas.length === 0 && gameManager.duelArena) {
            arenas.push(gameManager.duelArena);
        }
        return arenas;
    }

    _isPointInsideArena (point, arena, padding = 0) {
        if (!point || !arena) return false;
        return point.x >= (arena.minX - padding) &&
            point.x <= (arena.maxX + padding) &&
            point.y >= (arena.minY - padding) &&
            point.y <= (arena.maxY + padding);
    }

    _shouldSkipObstacleInDuelArena (renderable, arenas) {
        if (!Array.isArray(arenas) || arenas.length === 0 || !renderable) {
            return false;
        }
        if (!(renderable instanceof Bush) && !(renderable instanceof Rock)) {
            return false;
        }

        const point = renderable.position;
        const padding = renderable instanceof Rock
            ? Math.max(0, Number(renderable.size || 0))
            : Math.max(20, Number(renderable.size || 0) * 0.35);

        for (const arena of arenas) {
            if (this._isPointInsideArena(point, arena, padding)) {
                return true;
            }
        }
        return false;
    }

    renderRelocationSlots () {
        const gameManager = this.core?.gameManager;
        if (!gameManager) return;
        // Empty-base markers are only useful (and only drawn) while relocating
        if (!this.core?.buildingManager?.relocateBaseMode) return;

        const occupied = [];
        if (gameManager.player) occupied.push(gameManager.player.position);
        for (const p of gameManager.players) occupied.push(p.position);
        for (const n of gameManager.neutrals) occupied.push(n.position);

        const step = 1500;
        const halfMap = this.mapSize / 2;
        const borderDistance = 500;
        const minBound = -halfMap + borderDistance;
        const maxBound = halfMap - borderDistance;
        const maxAxis = Math.max(Math.abs(minBound), Math.abs(maxBound));
        const maxRing = Math.max(1, Math.ceil(maxAxis / step));
        const candidateCount = 1 + 4 * maxRing * (maxRing + 1);
        const occupancyRadiusSq = 180 * 180;

        const context = this.context;
        context.save();
        context.lineWidth = 2;
        context.setLineDash([14, 12]);
        context.strokeStyle = "rgba(96, 234, 255, 0.55)";
        context.fillStyle = "rgba(96, 234, 255, 0.07)";

        for (let i = 0; i < candidateCount; i++) {
            const cell = Renderer.getSpawnGridCell(i);
            const x = cell.x * step;
            const y = cell.y * step;

            if (x < minBound || x > maxBound || y < minBound || y > maxBound) {
                continue;
            }

            let isOccupied = false;
            for (const pos of occupied) {
                const dx = pos.x - x;
                const dy = pos.y - y;
                if (dx * dx + dy * dy <= occupancyRadiusSq) {
                    isOccupied = true;
                    break;
                }
            }
            if (isOccupied) continue;

            const slotX = x - this.camera.x;
            const slotY = y - this.camera.y;

            context.beginPath();
            context.arc(slotX, slotY, 130, 0, Math.PI * 2);
            context.fill();
            context.stroke();

            context.setLineDash([]);
            context.beginPath();
            context.arc(slotX, slotY, 18, 0, Math.PI * 2);
            context.strokeStyle = "rgba(96, 234, 255, 0.85)";
            context.stroke();

            const isMenuOpen = Boolean(this.core?.uiManager?.menuOpen);
            if (!isMenuOpen) {
                context.font = "700 28px 'Ubuntu', sans-serif";
                context.textAlign = "center";
                context.textBaseline = "bottom";
                context.lineWidth = 3;
                context.strokeStyle = "rgba(13, 6, 32, 0.95)";
                context.fillStyle = "#60EAFF";
                const slotLabel = this.core?.uiManager?.t?.("ui.relocateSlot") || "Click to relocate here";
                context.strokeText(slotLabel, slotX, slotY - 150);
                context.fillText(slotLabel, slotX, slotY - 150);
            }

            context.setLineDash([14, 12]);
            context.strokeStyle = "rgba(96, 234, 255, 0.55)";
        }

        context.restore();
    }

    updatePlayerConnections () {
        this.connectionLines = [];
        if (!this.queues.player || this.queues.player.length <= 1) return;

        // Connect each base to its nearest cardinal neighbors so players can see
        // who is linked to whom (not only links from the local player).
        const axisTolerance = 250;
        const seenPairs = new Set();

        for (const sourcePlayer of this.queues.player) {
            const nearestByDirection = {
                up: null,
                down: null,
                left: null,
                right: null
            };

            for (const otherPlayer of this.queues.player) {
                if (otherPlayer.id === sourcePlayer.id) continue;

                const dx = otherPlayer.position.x - sourcePlayer.position.x;
                const dy = otherPlayer.position.y - sourcePlayer.position.y;
                const absDx = Math.abs(dx);
                const absDy = Math.abs(dy);

                // Vertical neighbors (roughly same X line)
                if (absDx <= axisTolerance && absDy > 0) {
                    const direction = dy >= 0 ? "up" : "down";
                    const current = nearestByDirection[direction];
                    if (!current || absDy < current.distance) {
                        nearestByDirection[direction] = { player: otherPlayer, distance: absDy };
                    }
                }

                // Horizontal neighbors (roughly same Y line)
                if (absDy <= axisTolerance && absDx > 0) {
                    const direction = dx >= 0 ? "right" : "left";
                    const current = nearestByDirection[direction];
                    if (!current || absDx < current.distance) {
                        nearestByDirection[direction] = { player: otherPlayer, distance: absDx };
                    }
                }
            }

            for (const direction of ["up", "down", "left", "right"]) {
                const entry = nearestByDirection[direction];
                if (!entry) continue;

                const targetPlayer = entry.player;
                const lowID = Math.min(sourcePlayer.id, targetPlayer.id);
                const highID = Math.max(sourcePlayer.id, targetPlayer.id);
                const pairKey = `${lowID}:${highID}`;
                if (seenPairs.has(pairKey)) continue;
                seenPairs.add(pairKey);

                this.connectionLines.push({
                    from: sourcePlayer,
                    to: targetPlayer,
                    color: (sourcePlayer.hasSpawnProtection || targetPlayer.hasSpawnProtection)
                        ? "rgba(255,255,255,0.65)"
                        : "rgba(255,64,64,0.9)"
                });
            }
        }
    }

    _renderPlayerConnections (camera) {
        const { context } = this;
        // Recalculate every frame so newly connected/positioned players update immediately.
        this.updatePlayerConnections();

        // Save the current state
        context.save();

        context.lineWidth = 8; // Make links easier to see
        context.setLineDash([18, 12]); // Keep short links visible even when bases are near.

        // Draw each stored connection line
        for (const x of this.connectionLines) {
            context.beginPath();
            const playerA = x.from;
            const playerB = x.to;
            const posA = playerA.getWorldPosition(this.camera);
            const posB = playerB.getWorldPosition(this.camera);
            context.strokeStyle = x.color || ThemeManager.currentThemeProperties.lineColor;
            context.shadowColor = x.color || ThemeManager.currentThemeProperties.lineColor;
            context.shadowBlur = 14;
            context.moveTo(posA.x, posA.y);
            context.lineTo(posB.x, posB.y);
            context.stroke();
            context.shadowBlur = 0;
        }

        context.setLineDash([]); // Reset the line dash pattern
        context.save(); // Save the current context state
        context.globalCompositeOperation = "destination-out"; // Set composite operation to erase

        for (let i = 0; i < this.visiblePlayers.length; i++) {
            const player = this.visiblePlayers[i];
            const pos = player.getWorldPosition(this.camera); // Get the world position of the player
            // Keep center clean, but preserve enough of nearby links (especially around local base).
            const coreRadius = Number(player?.coreRadius?.max) || Number(player?.buildingRadius?.min) || 110;
            const radius = player?.isClient
                ? Math.max(22, coreRadius * 0.34)
                : Math.max(30, coreRadius * 0.48);

            // Draw a circular area to clear
            context.beginPath(); // Start a new path
            context.arc(pos.x, pos.y, radius, 0, Math.PI * 2); // Create a circular path
            context.closePath(); // Close the path
            context.fill(); // Fill the circular area, effectively erasing it
        }

        context.globalCompositeOperation = "source-over"; // Reset composite operation to default
        context.restore();
        // Restore the previous state
        context.restore();
    }

    _updateVisiblePlayers () {
        const cameraBounds = this.camera.getBounds(this.canvas); // Precompute bounds
        // Filter visible players and update their visibility status
        this.visiblePlayers = this.queues.player.filter(player => {
            const isVisible = this.isInView(player, player.spawnProtectionRadius, cameraBounds);
            player.isVisible = isVisible;
            return isVisible;
        });
    }

    _renderQueues(context, camera, deltaTime) {
        // Visibility is refreshed every frame: players spawn, leave and move while the camera is
        // idle, and a stale list hid their bases and bullets until the camera moved again.
        this._updateVisiblePlayers();
        if (this.cameraMoved || this.cameraZoomChanged) {
            this.cameraMoved = false; // Reset the flag after checking visibility
            this.cameraZoomChanged = false; // Reset zoom change flag

            const position = {
                x: camera.x * 2,
                y: camera.y * 2
            }

            //! needs to be async...
            // this.core.networkManager.sendCameraUpdate(position, camera.getZoom());
        }
        const duelArenas = this._getActiveDuelArenas();

        this.queues.static.forEach(renderable => {
            if (this._shouldSkipObstacleInDuelArena(renderable, duelArenas)) {
                return;
            }
            renderable.render(context, camera, deltaTime);
        });

        const spawningUnitsUnder = [];
        const spawningUnitsOver = [];
        const unitsUnder = [];
        const unitsOver = [];

        for (const player of this.queues.player) {
            const ownerStyle = playerStyle(player);
            for (const unit of player.units) unit.secretStyle = ownerStyle;
            for (const unit of player.spawningUnits) unit.secretStyle = ownerStyle;
            for (const unit of player.spawningUnits) {
                let isUnder = false;
                for (const p of this.visiblePlayers) {
                    if (p.isUnitInsideCore(unit)) {
                        isUnder = true;
                        break;
                    }
                }
                if (isUnder) {
                    spawningUnitsUnder.push(unit);
                } else {
                    spawningUnitsOver.push(unit);
                }
            }

            for (const unit of player.units) {
                let isUnder = false;
                for (const p of this.visiblePlayers) {
                    if (p.isUnitInsideCore(unit)) {
                        isUnder = true;
                        break;
                    }
                }
                if (isUnder) {
                    unitsUnder.push(unit);
                } else {
                    unitsOver.push(unit);
                }
            }
        }

        for (const player of this.visiblePlayers) {
            player.render(this.context, this.camera, deltaTime);
        }

        // Draw active units above player/base structures so new buildings do not hide them.
        spawningUnitsOver.forEach(unit => unit.render(context, camera, deltaTime));
        unitsOver.forEach(unit => unit.render(context, camera, deltaTime));

        context.save();
        context.globalCompositeOperation = 'destination-over';

        spawningUnitsUnder.forEach(unit => unit.render(context, camera, deltaTime));
        unitsUnder.forEach(unit => unit.render(context, camera, deltaTime));

        context.restore();


        for (const player of this.visiblePlayers) {
            player.renderBullets(this.context, this.camera, deltaTime);
        }

        for (const player of this.queues.player) {
            player.renderUnitBullets(this.context, this.camera, deltaTime)
        }

        this.updateEffects(deltaTime); // Update effects and remove expired ones
        for (const effect of this.queues.effect) {
            effect.render(this.context, this.camera, deltaTime);
        }

        for (const renderable of this.queues.overlay) {
            if (this._shouldSkipObstacleInDuelArena(renderable, duelArenas)) {
                continue;
            }
            renderable.render(this.context, this.camera, deltaTime);
        }
    }


    render (deltaTime) {
        // Background layer (ThemeManager) reads this for its parallax
        ThemeManager.cameraParallax = { x: this.camera.x, y: this.camera.y };
        this.clearCanvas();
        this.context.save();

        // Apply camera transformations
        this.context.translate(this.canvas.width / 2, this.canvas.height / 2);
        this.context.scale(this.camera.zoom, this.camera.zoom);
        this.context.translate(-this.camera.x, -this.camera.y);

        this.renderBorder();
        this._renderPlayerConnections();
        this.renderBackground();
        this.renderRelocationSlots();
        this.context.lineJoin = "round";
        this.context.lineCap = "round";
        this._renderQueues(this.context, this.camera, deltaTime);
        this.renderDuelArena();

        this.context.restore();

        // Render camera, and own units on miniMap
        this.core.miniMap.renderDynamic();

        this.updateFPS();

        // Update camera movement and zoom flags
        const currentCameraPosition = this.camera.getPosition();
        const currentCameraZoom = this.camera.getTargetZoom();

        const tolerance = 10;

        if (Math.abs(currentCameraPosition.x - this.lastCameraPosition.x) > tolerance ||
            Math.abs(currentCameraPosition.y - this.lastCameraPosition.y) > tolerance) {
            this.cameraMoved = true;
            this.lastCameraPosition = currentCameraPosition;
        }
        if (currentCameraZoom !== this.lastCameraZoom) {
            this.cameraZoomChanged = true;
            this.lastCameraZoom = currentCameraZoom;
        }
    }

    updateEffects (deltaTime) {
        this.queues.effect = this.queues.effect.filter(effect => !effect.update(deltaTime));
    }

    updateFPS () {
        this.frameCount++;
        const now = performance.now();
        const elapsed = now - this.lastFPSUpdateTime;

        if (elapsed >= 3000) { // 3 seconds
            this.core.gameManager.metrics.fps = ((this.frameCount / elapsed) * 1000).toFixed(0);
            this.frameCount = 0;
            this.lastFPSUpdateTime = now;
            this.core.uiManager.updateMetrics();
        }
    }
}
