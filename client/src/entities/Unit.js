import ThemeManager from "../components/managers/ThemeManager.js";
import { secretUnitColor } from "../EasterEggs.js";
import Renderable from "../components/Renderable.js";
import DailyRewards from "../components/DailyRewards.js";
import Building from "./Building.js";
import { BuildingSizes, UnitTypes, getUnitDetails } from "../network/constants.js";

export default class Unit extends Renderable {
    constructor (id, type, color, details, position, variant = 0, health, maxHealth) {
        super();
        this.id = id;
        this.type = type;
        this.details = details;
        this.color = color;
        this.size = details.size;
        this.position = { ...position };
        this.targetPosition = { ...position };
        this.barrackPosition = { ...position };
        this.rotation = 0;
        this.variant = variant; // Store the current upgrade
        this.isSelected = false;
        this.health = health;
        this.maxHealth = maxHealth;

        // Fading properties
        this.isFadingOut = false;
        this.fadeDuration = 250; // Duration of fade-out in milliseconds
        this.fadeStartTime = 0;
        this.sizeIncrement = 20; // Size increment
        this.alpha = 1; // Full opacity
    }

    // Units share the building look: dark glassy body, bright neon rim in the owner's
    // colour and a core in the owner's colour (the core also shows which way it faces).
    _tone (towardHex, amount) {
        if (this._toneFor !== this.color) {
            this._toneFor = this.color;
            this._toneCache = {};
        }
        const key = `${towardHex}|${amount}`;
        if (this._toneCache[key]) return this._toneCache[key];
        const c = Building._parseColor(this.color);
        const to = Building._parseColor(towardHex);
        let out = this.color;
        if (c && to) {
            const mix = (a, b) => Math.round(a + (b - a) * amount);
            out = `rgb(${mix(c.r, to.r)}, ${mix(c.g, to.g)}, ${mix(c.b, to.b)})`;
        }
        this._toneCache[key] = out;
        return out;
    }

    get bodyColor () { return DailyRewards.patternFor(this.color, this.size) || this._tone("#0D0620", 0.4); }
    get rimColor () { return this._tone("#ffffff", 0.42); }
    get edgeColor () { return this._tone("#0D0620", 0.5); }

    // Armory upgrade: glowing cyan plating hugging the body, with small plates at the corners
    renderArmorShell (context, shape) {
        const grow = 1.3;
        context.save();
        context.lineJoin = "round";
        context.shadowColor = "rgba(96,234,255,0.7)";
        context.shadowBlur = 8;
        context.strokeStyle = "#60EAFF";
        context.fillStyle = "#60EAFF";
        context.lineWidth = 2.5;
        context.beginPath();
        if (shape === "round") {
            context.arc(0, 0, this.size * 0.9 * grow, 0, Math.PI * 2);
            context.stroke();
        } else {
            const pts = this.calculateOuterPoints().map((p) => ({ x: p.x * grow, y: p.y * grow }));
            context.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) context.lineTo(pts[i].x, pts[i].y);
            context.closePath();
            context.stroke();
            context.shadowBlur = 0;
            pts.forEach((p) => {
                context.beginPath();
                context.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
                context.fill();
            });
        }
        context.restore();
    }

    // Core drawn on top of the body; triangle cores point where the unit faces (+x)
    renderUnitCore (context, shape) {
        // With a pack equipped the owner-coloured core shrinks and turns see-through so the pack shows
        const packed = Boolean(DailyRewards.patternFor(this.color, this.size));
        const k = packed ? 0.72 : 1;
        context.save();
        if (packed) context.globalAlpha = 0.6;
        context.fillStyle = this.color;
        context.beginPath();
        if (shape === "round") {
            context.arc(0, 0, this.size * 0.42 * k, 0, Math.PI * 2);
        } else {
            for (let i = 0; i < 3; i++) {
                const angle = (Math.PI * 2 / 3) * i;
                const x = this.size * 0.5 * k * Math.cos(angle);
                const y = this.size * 0.5 * k * Math.sin(angle);
                if (i === 0) context.moveTo(x, y);
                else context.lineTo(x, y);
            }
            context.closePath();
        }
        context.fill();
        context.restore();
    }

    // Getters and Setters
    setColor (color) {
        this.color = color;
    }
    setHealth (health) {
        this.health = health;
    }

    setTargetPosition (targetPosition) {
        this.targetPosition = { ...targetPosition };
    }

    setTargetPoint (targetPoint) {
        const dx = targetPoint.x - this.position.x;
        const dy = targetPoint.y - this.position.y;
        this.rotation = Math.atan2(dy, dx);
    }

    setRotation (rotation) {
        this.rotation = rotation;
    }

    setUpgrade (unitVariant) {
        this.variant = unitVariant;
        this.details = getUnitDetails(this.type, unitVariant);
    }

    hasReachedTarget (tolerance = 1) {
        const dx = this.position.x - this.targetPosition.x;
        const dy = this.position.y - this.targetPosition.y;
        return Math.sqrt(dx * dx + dy * dy) <= tolerance;
    }

    hasLeftBarracks () {
        // Calculate the distance between the unit's position and the barrack's position
        const dx = this.position.x - this.barrackPosition.x;
        const dy = this.position.y - this.barrackPosition.y;
        const distanceFromBarrack = Math.sqrt(dx * dx + dy * dy);
        // Check if the distance is greater than the barrack's size (radius)
        return distanceFromBarrack > BuildingSizes.BARRACKS.size;
    }

    update (deltaTime) {
        if (this.isFadingOut) {
            const elapsed = Date.now() - this.fadeStartTime;
            this.alpha = 1 - (elapsed / this.fadeDuration);

            if (elapsed >= this.fadeDuration) {
                this.alpha = 0;
                return true; // Mark for removal
            } else {
                this.size += (deltaTime / 1000) * this.sizeIncrement;
            }
        } else {
            const dx = this.targetPosition.x - this.position.x;
            const dy = this.targetPosition.y - this.position.y;
            const distance = Math.hypot(dx, dy);

            if (distance > 0) {
                const unitSpeed = Number(this.details?.speed || 180);
                const maxStep = unitSpeed * (deltaTime / 1000);

                if (distance <= maxStep) {
                    this.position.x = this.targetPosition.x;
                    this.position.y = this.targetPosition.y;
                } else {
                    const invDistance = 1 / distance;
                    this.position.x += dx * invDistance * maxStep;
                    this.position.y += dy * invDistance * maxStep;
                }
            }

            return false; // Unit not marked for removal
        }

        return false; // Unit not marked for removal
    }

    markForRemoval () {
        if (!this.isFadingOut) {
            this.isFadingOut = true;
            this.fadeStartTime = Date.now();
        }
    }

    // Rendering
    render (context, camera, worldPosition) {
        if (this.isSelected) {
            this.renderRangeIndicator(context, worldPosition);
            this.renderShadow(context, worldPosition);
        }
        context.globalAlpha = this.alpha;

        // Secret-nick owners: their soldiers glow in the owner's style colour
        if (this.secretStyle) {
            const glowColor = secretUnitColor(this.secretStyle);
            if (glowColor) {
                context.save();
                context.strokeStyle = glowColor;
                context.globalAlpha = 0.5 + 0.3 * Math.sin(Date.now() / 220 + this.size);
                context.lineWidth = 3;
                if (this.secretStyle.aura) {
                    const ug = context.createRadialGradient(worldPosition.x, worldPosition.y, this.size * 0.5, worldPosition.x, worldPosition.y, this.size * 2.4);
                    ug.addColorStop(0, this.secretStyle.aura + "55");
                    ug.addColorStop(1, this.secretStyle.aura + "00");
                    context.save();
                    context.globalAlpha = 1;
                    context.fillStyle = ug;
                    context.beginPath();
                    context.arc(worldPosition.x, worldPosition.y, this.size * 2.4, 0, Math.PI * 2);
                    context.fill();
                    context.restore();
                }
                context.beginPath();
                context.arc(worldPosition.x, worldPosition.y, this.size + 5, 0, Math.PI * 2);
                context.stroke();
                if (this.secretStyle.orbit && this.secretStyle.orbit.length) {
                    const a = Date.now() / 500 + this.size;
                    context.globalAlpha = 0.9;
                    context.font = "11px sans-serif";
                    context.textAlign = "center";
                    context.textBaseline = "middle";
                    context.fillText(this.secretStyle.orbit[0], worldPosition.x + Math.cos(a) * (this.size + 9), worldPosition.y + Math.sin(a) * (this.size + 9));
                }
                context.restore();
            }
        }

        // Add health bar rendering here (Commander/Tri Commander don't show health bars)
        if (this.type !== UnitTypes.COMMANDER && this.type !== UnitTypes.TRI_COMMANDER && this.health < this.maxHealth) { // Only show if not full health
            const healthBarWidth = this.size * 1.5;
            const healthBarHeight = 5;
            const x = worldPosition.x - healthBarWidth / 2;
            const y = worldPosition.y - this.size - 10;

            // Background of the health bar
            context.fillStyle = '#333';
            context.fillRect(x, y, healthBarWidth, healthBarHeight);

            // Foreground of the health bar
            const healthPercentage = this.health / this.maxHealth;
            let healthBarColor = 'green';
            if (healthPercentage < 0.6) {
                healthBarColor = 'yellow';
            }
            if (healthPercentage < 0.3) {
                healthBarColor = 'red';
            }
            context.fillStyle = healthBarColor;
            context.fillRect(x, y, healthBarWidth * healthPercentage, healthBarHeight);
        }
    }

    // When selected
    renderShadow (context, worldPosition) {
        // Adjust shadow size as needed
        const shadowSize = this.size * 1.5;

        // Save the current drawing state
        context.save();


        context.fillStyle = ThemeManager.currentThemeProperties.selectionColor;

        // Draw circular shadow
        context.beginPath();
        context.arc(worldPosition.x, worldPosition.y, shadowSize, 0, Math.PI * 2);
        context.fill();

        // Restore the previous drawing state
        context.restore();
    }

    renderRangeIndicator (context, worldPosition) {
        const range = Number(this?.bulletDetails?.range || 0);
        if (!Number.isFinite(range) || range <= 0) return;

        const lineWidth = 5;

        context.save();
        context.beginPath();
        context.arc(worldPosition.x, worldPosition.y, Math.max(0, range - lineWidth / 2), 0, Math.PI * 2);
        context.strokeStyle = ThemeManager.currentThemeProperties.selectionColor;
        context.globalAlpha = 0.45;
        context.lineWidth = lineWidth;
        context.stroke();
        context.restore();
    }


    // Utility Methods
    getWorldPosition (camera) {
        return {
            x: this.position.x - camera.x,
            y: this.position.y - camera.y
        };
    }

}
