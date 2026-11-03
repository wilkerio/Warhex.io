import Renderable from "../components/Renderable.js";
import ThemeManager from "../components/managers/ThemeManager.js";
import DailyRewards from "../components/DailyRewards.js";
import { BuildingTypes, getBuildingDetails } from "../network/constants.js";

export const SelectionState = {
   NOT_SELECTED: 0,
   SELECTED: 1,
   HIGHLIGHT: 3
};

export default class Building extends Renderable {
    constructor (id, type, color, details, position, variant = 0) {
        super();
        this.id = id;
        this.type = type;
        this.color = color;
        this.position = position;
        this.size = details.size;
        this.details = details;
        this.targetPoint = { x: 1, y: 0 }; // Default target point
        this.angleToTarget = 0;
        this.rotationOffset = 0;
        this.variant = variant; // Store the current upgrade
        this.purchasedUpgrades = new Set();
        this.yOffset = 0;
        this.placementRotationStep = 0;

        this.selectionState = SelectionState.NOT_SELECTED;

        // Fading properties
        this.isFadingOut = false;
        this.fadeDuration = 250; // Duration of fade-out in milliseconds
        this.fadeStartTime = 0;
        this.sizeIncrement = 20; // Size increment
        this.alpha = 1; // Full opacity
        this.directionX = 0; // Direction X for movement during fade-out
        this.directionY = 0; // Direction Y for movement during fade-out
    }
    
    // Initialization
    initPolygon () { }

    // Getters and Setters
    setColor (color) {
        this.color = color;
    }

    // "Metal" parts used to be flat greys; tint them with the owner's colour so a
    // base reads as one team at a glance instead of grey blocks with a blue rim.
    get metalLight () { return this._tintedMetal("#a8a8a8", 0.34); }
    get metalMid () { return this._tintedMetal("#8a8a8a", 0.4); }
    get metalEdge () { return this._tintedMetal("#555a66", 0.42); }

    _tintedMetal (baseHex, amount) {
        if (this._metalCacheColor !== this.color) {
            this._metalCacheColor = this.color;
            this._metalCache = {};
        }
        const key = `${baseHex}|${amount}`;
        if (this._metalCache[key]) return this._metalCache[key];
        const base = Building._parseColor(baseHex);
        const tint = Building._parseColor(this.color);
        let result = baseHex;
        if (base && tint) {
            const mix = (a, b) => Math.round(a + (b - a) * amount);
            result = `rgb(${mix(base.r, tint.r)}, ${mix(base.g, tint.g)}, ${mix(base.b, tint.b)})`;
        }
        this._metalCache[key] = result;
        return result;
    }

    // Shared look for buildings: dark glassy body + bright neon rim in the owner's
    // colour; accents only from the palette pair (violet #8F6BFF / cyan #60EAFF).
    _tone (towardHex, amount) {
        if (this._toneColor !== this.color) {
            this._toneColor = this.color;
            this._toneCache = {};
        }
        const key = `${towardHex}|${amount}`;
        if (this._toneCache[key]) return this._toneCache[key];
        const base = Building._parseColor(this.color);
        const to = Building._parseColor(towardHex);
        let out = this.color;
        if (base && to) {
            const mix = (x, y) => Math.round(x + (y - x) * amount);
            out = `rgb(${mix(base.r, to.r)}, ${mix(base.g, to.g)}, ${mix(base.b, to.b)})`;
        }
        this._toneCache[key] = out;
        return out;
    }

    // Bright accent in the owner's own colour (replaces the fixed cyan, so every item of a base matches).
    _accent (dim = 1) { return this._tone("#ffffff", dim >= 1 ? 0.32 : 0.2); }
    // With a pack equipped the big light fill turns see-through, so the pack shows and the owner colour stays on the rim and centre
    _accentLight () {
        const c = this._tone("#ffffff", 0.62);
        if (!DailyRewards.patternFor(this.color, this.size)) return c;
        return String(c).replace(/^rgb\((.*)\)$/, "rgba($1, 0.3)");
    }

    _body (amount = 0.4) {
        // Daily-reward pack texture on the local player's own buildings
        const pack = DailyRewards.patternFor(this.color, this.size);
        if (pack) return pack;
        return this._tone("#0D0620", Math.min(0.88, amount + 0.22));
    }
    _rim () { return this._tone("#ffffff", 0.42); }

    static _parseColor (value) {
        if (typeof value !== "string") return null;
        const hex = value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
        if (hex) {
            const h = hex[1].length === 3 ? hex[1].split("").map((c) => c + c).join("") : hex[1];
            const n = parseInt(h, 16);
            return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
        }
        const rgb = value.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        if (rgb) return { r: +rgb[1], g: +rgb[2], b: +rgb[3] };
        return null;
    }

    setPosition (position) {
        this.position = position;
    }

    setRotation (rotation) {
        this.angleToTarget = rotation + this.rotationOffset;
    }

    setTargetPoint (targetPoint) {
        this.targetPoint = targetPoint;
        this._updateAngleToTarget();
    }

    isSelected(){
        return this.selectionState > 0;
    }

    setSelectionState(state){
        this.selectionState = state;
    }

    _updateAngleToTarget () {
        this.angleToTarget = Math.atan2(this.targetPoint.y - this.position.y, this.targetPoint.x - this.position.x) + this.rotationOffset;
    }

    setUpgrade (buildingVariant) {
        this.variant = buildingVariant;
        this.details = getBuildingDetails(this.type, buildingVariant);
        this.purchasedUpgrades.add(buildingVariant);
    }

    setPlacementRotationStep (step = 0) {
        const numeric = Number.isFinite(Number(step)) ? Number(step) : 0;
        this.placementRotationStep = Math.max(0, Math.floor(numeric));
    }

    getPlacementRotationAngle () {
        switch (this.type) {
        case BuildingTypes.GENERATOR:
            return (this.placementRotationStep % 6) * ((Math.PI * 2) / 6);
        case BuildingTypes.HOUSE:
            return (this.placementRotationStep % 5) * ((Math.PI * 2) / 5);
        default:
            return 0;
        }
    }

    applyPlacementTargetFromBase (basePosition, targetScale = 1.5) {
        if (!basePosition) return;
        const dx = this.position.x - basePosition.x;
        const dy = this.position.y - basePosition.y;
        const baseAngle = Math.atan2(dy, dx);
        const angle = baseAngle + this.getPlacementRotationAngle();
        // Aim from the building's own position (that is what the polygon rotation reads), so the
        // facing is exactly baseAngle + rotation step, like the server computes it.
        const reach = Math.max(1, Math.sqrt(dx * dx + dy * dy) * (targetScale - 1));
        this.setTargetPoint({
            x: this.position.x + Math.cos(angle) * reach,
            y: this.position.y + Math.sin(angle) * reach
        });
    }

    // Utility Methods
    getWorldPosition (camera) {
        return {
            x: this.position.x - camera.x,
            y: this.position.y - camera.y
        };
    }

    markForRemoval () {
        if (!this.isFadingOut) {
            this.isFadingOut = true;
            this.fadeStartTime = Date.now();
        }
    }

    // Update Methods
    updatePolygonTransform () {
        if (!this.polygon) return; // Only client buildings have polygons
        // With "this.position" its not relative to the camera... 
        // so its moving with the camera, but here its not a problem,
        // the positions of each polygon are still correctly relative to each other 
        // -> Use worldPosition when position should be fixed
        this.polygon.setCenter(this.position);
        const angleToTarget = Math.atan2(this.targetPoint.y - this.position.y, this.targetPoint.x - this.position.x) + this.rotationOffset;
        this.polygon.setRotation(angleToTarget);
    }

    updatePolygonRotation () {
        if (!this.polygon) return;
        const angleToTarget = Math.atan2(this.targetPoint.y - this.position.y, this.targetPoint.x - this.position.x) + this.rotationOffset;
        this.polygon.setRotation(angleToTarget);
    }

    update (deltaTime) {
        if (this.isFadingOut) {
            const elapsed = Date.now() - this.fadeStartTime;
            this.alpha = 1 - (elapsed / this.fadeDuration);
            this.scale = 1 - (elapsed / this.fadeDuration); // Gradually decrease scale

            if (elapsed >= this.fadeDuration) {
                this.alpha = 0;
                return true; // Remove
            }
        }

        return false; // Do not remove building yet
    }

    renderSelection (context, range = 0, color, forceHighlight = false) {
        const shadowSize = 50;
        context.fillStyle = color;

        // Draw circular shadow
        context.beginPath();
        context.arc(0, 0, shadowSize, 0, Math.PI * 2);
        context.fill();

        if (range > 0 && (this.selectionState === SelectionState.HIGHLIGHT || forceHighlight)) {
            const lineWidth = 2;
    
            context.strokeStyle = ThemeManager.currentThemeProperties.selectionColor;
            context.beginPath();
            context.arc(0, 0, range - lineWidth / 2, 0, 2 * Math.PI);
            context.lineWidth = lineWidth;
            context.stroke();
            context.closePath();
        }
    }

    render (context) {
        context.globalAlpha = this.alpha;
        context.scale(this.scale, this.scale);
    }
}
