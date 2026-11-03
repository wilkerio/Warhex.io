import Renderable from "../components/Renderable.js";
import { playerStyle, secretRingColor } from "../EasterEggs.js";
import Building from "./Building.js";
import Unit from "./Unit.js";
import ThemeManager from "../components/managers/ThemeManager.js";
import SkinCache from "../components/SkinCache.js";
import { BuildingSizes, makeVividColor } from "../network/constants.js";

export default class Player extends Renderable {
    constructor (id, name = "Warhex.io", color, skinID = null, position = { x: 0, y: 0 }, health = 2000, hasSpawnProtection = true) {
        super();
        this.isVisible = true;
        this.isClient = false; // Indicates whether this player instance is the client player
        this.id = id;
        this.capturedNeutralIds = []; // Holds id's of captured neutrals
        this.name = name;
        this.nameWidth = null;
        this.color = makeVividColor(color) || color;
        this.skin = null; // Initially no skin
        this.skinID = skinID; // The skin ID/name to fetch
        this.skinLoaded = false;
        this.skinLoadAttempts = 0; // Track load attempts to prevent infinite retries
        this.position = position;
        this.health = { current: health, max: 2000 };
        this.targetHealth = health; // Target health value for animation
        this.springVelocity = 0;
        this.springDamping = 0.1;
        this.springStiffness = 0.005;
        this.buildingRadius = {
            max: 306,
            min: 99
        }
        this.coreRadius = { max: this.buildingRadius.min };
        this.buildingCache = null;
        this.buildingCacheTimestamp = 0;
        this.buildings = [];
        this.rallies = new Map(); // barracksId -> {x, y} (the server does not echo it back)
        this.bullets = [];
        this.unitBullets = [];
        this.units = [];
        this.spawningUnits = [];
        this.borderRotation = 0;
        this.hasSpawnProtection = hasSpawnProtection;
        this.spawnProtectionRadius = this.buildingRadius.max + 145;

        this._loadSkin(skinID);
    }
    // Method to load the skin asynchronously
    async _loadSkin (skinID) {
        // Support both string (name) and numeric IDs
        if (skinID && skinID !== 0 && skinID !== '0' && skinID !== 'null') {
            try {
                this.skinLoadAttempts++;
                let result;
                if (typeof skinID === 'string') {
                    const trimmed = skinID.trim();
                    // localStorage/network may provide numeric IDs as strings.
                    // In this case, load by numeric ID instead of skin name.
                    if (/^\d+$/.test(trimmed)) {
                        result = await SkinCache.getSkinById(Number(trimmed));
                    } else {
                        result = await SkinCache.getSkinByName(trimmed);
                    }
                } else {
                    result = await SkinCache.getSkinById(skinID);
                }
                
                if (result && result.image) {
                    this.skin = result.image;
                    this.skinLoaded = true;
                    console.log('Skin loaded successfully:', skinID);
                }
            } catch (error) {
                console.error(`Error loading skin for skinID ${skinID}:`, error);
                this.skinLoaded = false;
            }
        }
    }
    
    // Method to ensure skin is loaded, can be called before rendering
    ensureSkinLoaded() {
        // If we have a skinID but no skin loaded, and haven't tried too many times, try again
        if (this.skinID && !this.skin && this.skinLoadAttempts < 3) {
            this._loadSkin(this.skinID);
        }
    }

    async getSkin () {
        if (!this.skinLoaded) {
            return this._loadSkin(this.skinID).then(() => {
                return this.skin; // Resolve with the skin once loaded
            }).catch(error => {
                console.error("Failed to load skin:", error);
                throw new Error("Skin loading failed");
            });
        } else {
            return Promise.resolve(this.skin); // Return a resolved promise if already loaded
        }
    }

    setBuildingCache (building) {
        this.buildingCache = building;
        this.buildingCacheTimestamp = Date.now();
    }

    clearBuildingCache () {
        this.buildingCache = null;
        this.buildingCacheTimestamp = 0; // Clear the timestamp
    }

    getBuildingCache () {
        return this.buildingCache;
    }

    addCapturedNeutral (neutral) {
        this.capturedNeutralIds.push(neutral.id);
    }

    removeSpawnProtection () {
        this.hasSpawnProtection = false;
    }

    hasUnitOutsideSpawnProtection () {
        if (!this.hasSpawnProtection) return false;

        const protectionRadiusSquared = this.spawnProtectionRadius * this.spawnProtectionRadius;
        const isOutsideProtection = (unit) => {
            if (!unit || !unit.position || unit.isFadingOut) return false;

            const dx = unit.position.x - this.position.x;
            const dy = unit.position.y - this.position.y;
            return (dx * dx + dy * dy) > protectionRadiusSquared;
        };

        return this.units.some(isOutsideProtection) || this.spawningUnits.some(isOutsideProtection);
    }

    // World bosses have far more core health than a player's 2000, so the bar needs their real max
    static bossMaxHealth (name) {
        const n = String(name || "");
        if (n.endsWith("GLACIUS")) return 30000;
        if (n.endsWith("SOLARIS")) return 24000;
        if (n.endsWith("PYROS")) return 18000;
        return 0;
    }

    setHealth (health) {
        const bossMax = Player.bossMaxHealth(this.name);
        if (bossMax && this.health.max !== bossMax) this.health.max = bossMax;
        const safeHealth = Number.isFinite(health) ? health : this.targetHealth;
        this.targetHealth = Math.max(0, Math.min(safeHealth, this.health.max));
    }

    setColor (color) {
        this.color = makeVividColor(color) || color;
    }

    addBullet (bullet) { //! Just used for trapper bullets currently
        this.bullets.push(bullet);
    }

    spawnBullet (bullet, targetPosition, object) {
        if (object instanceof Building) {
            //! Normal turrets get rotation updates from the server
            //! To handle turrets with multiple guns
            this.bullets.push(bullet);
        } else if (object instanceof Unit) {
            const unit = object;
            unit.setCannonTargetPoint(targetPosition);
            this.unitBullets.push(bullet);
        }
        bullet.setTargetPosition(targetPosition);
        object.triggerRecoil();
    }

    markUnitForRemoval (unitID) {
        let index = this.units.findIndex(unit => unit.id === unitID);
        if (index !== -1) {
            this.units[index].markForRemoval();
            return
        }
        index = this.spawningUnits.findIndex(unit => unit.id === unit.id);
        this.spawningUnits[index].markForRemoval();
    }

    markBuildingForRemoval (buildingID, callback = () => { }) {
        const index = this.buildings.findIndex(building => building.id === buildingID);
        if (index !== -1) {
            callback(this.buildings[index]);
            this.buildings[index].markForRemoval(); // Mark the building for removal
            return;
        }
    }

    markBulletForRemoval (bulletID) {
        const bullet = this.getBullet(bulletID);
        if (bullet) {
            bullet.markForRemoval();
        }
    }

    spawnUnit (unit, targetPosition) {
        unit.setTargetPoint(targetPosition);
        this.spawningUnits.push(unit);
    }

    addUnit (unit) {
        this.units.push(unit);
    }

    getUnit (unitID) {
        // First, check if the unit is in the regular units array
        let unit = this.units.find(unit => unit.id === unitID);
        if (unit != null) {
            return unit;
        }
        // If not found, check the spawning units array
        unit = this.spawningUnits.find(unit => unit.id === unitID);
        return unit || null;
    }

    getBullet (bulletID) {
        // Try to find the bullet in the normal bullets array first
        let bullet = this.bullets.find(bullet => bullet.id === bulletID);

        // If not found in normal bullets, try the unitBullets array
        if (!bullet) {
            bullet = this.unitBullets.find(bullet => bullet.id === bulletID);
        }

        // Return the found bullet, or null if not found in either array
        return bullet || null;
    }
    removeUnit (unitID) {
        // First, try to remove the unit from the regular units array
        let index = this.units.findIndex(unit => unit.id === unitID);
        if (index !== -1) {
            this.units.splice(index, 1);
            return;
        }

        // If not found, try to remove the unit from the spawning units array
        index = this.spawningUnits.findIndex(unit => unit.id === unitID);
        if (index !== -1) {
            this.spawningUnits.splice(index, 1);
        }
    }

    addBuilding (building) {
        if (typeof building.applyPlacementTargetFromBase === "function") {
            building.applyPlacementTargetFromBase(this.position, 1.5);
        } else {
            // Calculate the direction vector from the player to the building
            const directionX = building.position.x - this.position.x;
            const directionY = building.position.y - this.position.y;

            // Calculate the inverted position by reversing the direction and scaling it
            const invertedPosition = {
                x: this.position.x + directionX * 1.5,
                y: this.position.y + directionY * 1.5
            };
            building.setTargetPoint(invertedPosition);
        }

        if (this.isClient) { //? Needs to be set before the building is added
            //? Needs to be initialized after targetPoint set!
            building.initPolygon();
        }

        this.buildings.push(building);
        // Sort buildings by distance to the HQ
        this.buildings.sort((a, b) => {
            const distanceA = Math.hypot(a.position.x - this.position.x, a.position.y - this.position.y);
            const distanceB = Math.hypot(b.position.x - this.position.x, b.position.y - this.position.y);
            return distanceB - distanceA; // Sort in descending order (farthest first)
        });
    }

    upgradeBuildings (buildingIDs, buildingVariant) {
        const upgradedBuildingIDs = [];
        buildingIDs.forEach(buildingID => {
            const index = this.buildings.findIndex(building => building.id === buildingID);
            if (index !== -1) {
                this.buildings[index].setUpgrade(buildingVariant);
                upgradedBuildingIDs.push(buildingID);
            }
        });
        return upgradedBuildingIDs;
    }

    removeBuilding (buildingID, callback = () => { }) {
        const index = this.buildings.findIndex(building => building.id === buildingID);
        if (index !== -1) {
            callback(this.buildings[index].type);
            this.buildings.splice(index, 1);
            this.rallies.delete(buildingID);
        }
    }

    updateHealth (deltaTime) {
        const bossMax = Player.bossMaxHealth(this.name);
        if (bossMax && this.health.max !== bossMax) this.health.max = bossMax;
        // Stable smoothing in seconds to avoid core radius spikes when health updates arrive.
        const dtSeconds = Math.max(0, Number(deltaTime) / 1000);
        const smoothingSpeed = 12;
        const t = Math.min(1, dtSeconds * smoothingSpeed);

        this.health.current += (this.targetHealth - this.health.current) * t;
        if (Math.abs(this.targetHealth - this.health.current) < 0.05) {
            this.health.current = this.targetHealth;
        }

        this.health.current = Math.max(0, Math.min(this.health.current, this.health.max));
    }

    updateBullets (deltaTime) {
        // Update bullets
        this.bullets = this.bullets.reduce((remainingBullets, bullet) => {
            const canRemove = bullet.update(deltaTime);

            if (!canRemove) {
                remainingBullets.push(bullet); // Keep the bullet if it can’t be removed
            }
            return remainingBullets;
        }, []);
    }

    updateBuildings (deltaTime) {
        this.buildings = this.buildings.reduce((remainingBuildings, building) => {
            const canRemove = building.update(deltaTime);

            if (!canRemove) {
                remainingBuildings.push(building); // Keep the building if it can’t be removed
            } else {
                this.rallies.delete(building.id);
            }
            return remainingBuildings;
        }, []);
    }

    update (deltaTime) {
        this.updateHealth(deltaTime);
        this.updateBullets(deltaTime);
        this.updateBuildings(deltaTime);

        // Update spawning units
        this.spawningUnits = this.spawningUnits.reduce((remainingUnits, unit) => {
            const canRemove = unit.update(deltaTime);

            if (canRemove) {
                return remainingUnits; // Do not add this unit back, it will be removed
            }

            if (unit.hasLeftBarracks()) {
                this.units.unshift(unit); // Move the unit to the units array
                return remainingUnits; // Do not add to spawningUnits
            }

            remainingUnits.push(unit); // Keep the unit in spawning units
            return remainingUnits;
        }, []);

        // Update units
        this.units = this.units.reduce((remainingUnits, unit) => {
            const canRemove = unit.update(deltaTime);

            if (!canRemove) {
                remainingUnits.push(unit); // Keep the unit if it can’t be removed
            }
            return remainingUnits;
        }, []);

        this.unitBullets = this.unitBullets.reduce((remainingBullets, bullet) => {
            const canRemove = bullet.update(deltaTime);

            if (!canRemove) {
                remainingBullets.push(bullet); // Keep the bullet if it can’t be removed
            }
            return remainingBullets;
        }, []);

        // Instant visual feedback on client: hide the green protection ring
        // in the same frame a unit crosses the protection radius.
        if (this.isClient && this.hasSpawnProtection && this.hasUnitOutsideSpawnProtection()) {
            this.removeSpawnProtection();
        }

        if (this.isClient && this.buildingCache) {
            // Check if the building cache is older than 500 milliseconds and clear it if so
            if (Date.now() - this.buildingCacheTimestamp > 500) {
                this.clearBuildingCache();
            }
        }
    }


    get edgeColor () {
        if (this._edgeFor !== this.color) {
            this._edgeFor = this.color;
            const c = Building._parseColor(this.color);
            const mix = (a, b) => Math.round(a + (b - a) * 0.5);
            this._edge = c ? `rgb(${mix(c.r, 13)}, ${mix(c.g, 6)}, ${mix(c.b, 32)})` : "#3a2d63";
        }
        return this._edge;
    }

    render(context, camera, deltaTime) {
        // Ensure skin is loaded before rendering
        this.ensureSkinLoaded();
        
        // Translate the player's position according to the camera
        const screenX = this.position.x - camera.x;
        const screenY = this.position.y - camera.y;

        const circleBorder = (radius, color, rotation, lineWidth = 6, dash = null) => {
            const circumference = 2 * Math.PI * (radius - lineWidth / 2);
            const dashCount = circumference / 60; // Number of dashes in the circle
            const dashSize = circumference / (dashCount * 2); // Each dash and gap are equal
            context.save();
            context.setLineDash(dash || [dashSize, dashSize]);
            context.lineCap = "round";
            context.translate(screenX, screenY); // Translate to the center of the circle
            context.rotate(rotation); // Rotate around the center
            context.beginPath();
            context.arc(0, 0, radius - lineWidth / 2, 0, 2 * Math.PI);
            context.lineWidth = lineWidth;
            context.strokeStyle = color;
            context.stroke();
            context.closePath();
            context.restore();
        }

        const baseCore = () => {
            // Calculate the radius based on the player's health
            const maxHealth = this.health.max;
            const maxRadius = this.coreRadius.max;

            const healthRadius = (this.health.current / maxHealth) * maxRadius;

            // Draw the filled circle with the scaled radius
            context.beginPath();
            context.arc(screenX, screenY, healthRadius, 0, 2 * Math.PI, false);
            context.fillStyle = this.color;
            context.fill();
            context.closePath();

            // Set the stroke style and draw the border
            context.strokeStyle = this.edgeColor;
            context.lineWidth = 4; // Set the width of the border
            context.stroke();

            if (this.skin) {
                // Draw skin
                let imageSize = healthRadius * 2 - 3; // -3 to account for border width
                imageSize = Math.max(0, imageSize); // Ensure imageSize is non-negative

                // Create a circular clipping path
                context.save(); // Save the current state
                context.beginPath();
                context.arc(screenX, screenY, imageSize / 2, 0, Math.PI * 2); // Circle centered at (screenX, screenY)
                context.clip(); // Apply clipping

                // Draw the image within the circular path
                context.drawImage(this.skin, screenX - imageSize / 2, screenY - imageSize / 2, imageSize, imageSize);

                // Restore the context to remove clipping
                context.restore();
            }

            // Inner white helper ring removed for cleaner core visuals.

            // Secret nicknames: a glowing ring and an emoji (cosmetic, every client draws it from the name)
            const secret = playerStyle(this);
            if (secret) {
                // Reward skins also glow: a soft aura behind the core, pulsing
                if (secret.aura) {
                    const pulse2 = 0.5 + 0.5 * Math.sin(Date.now() / 420);
                    const auraR = healthRadius * (1.9 + 0.15 * pulse2);
                    const g = context.createRadialGradient(screenX, screenY, healthRadius * 0.8, screenX, screenY, auraR);
                    g.addColorStop(0, secret.aura + "66");
                    g.addColorStop(1, secret.aura + "00");
                    context.save();
                    context.fillStyle = g;
                    context.beginPath();
                    context.arc(screenX, screenY, auraR, 0, Math.PI * 2);
                    context.fill();
                    context.restore();
                }
                const ringColor = secretRingColor(secret);
                const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 260);
                context.save();
                context.strokeStyle = ringColor;
                context.globalAlpha = 0.55 + 0.35 * pulse;
                context.lineWidth = 4;
                context.beginPath();
                context.arc(screenX, screenY, healthRadius + 10 + pulse * 3, 0, Math.PI * 2);
                context.stroke();
                context.globalAlpha = 1;
                context.font = "26px 'Ubuntu', sans-serif";
                context.textAlign = "center";
                context.textBaseline = "middle";
                context.fillText(secret.emoji, screenX, screenY - healthRadius - 20);
                // Legendary nicks: emojis orbit the core
                if (secret.orbit) {
                    context.font = "20px 'Ubuntu', sans-serif";
                    const t = Date.now() / 900;
                    secret.orbit.forEach((icon, i) => {
                        const a = t + (Math.PI * 2 * i) / secret.orbit.length;
                        context.fillText(icon, screenX + Math.cos(a) * (healthRadius + 34), screenY + Math.sin(a) * (healthRadius + 34));
                    });
                }
                context.restore();
            }

            // Boss health bar under the core: the shrinking core alone is hard to read at that size
            const bossBarMax = Player.bossMaxHealth(this.name);
            if (bossBarMax) {
                const pct = Math.max(0, Math.min(1, this.health.current / bossBarMax));
                const barW = 170;
                const barH = 12;
                const barX = screenX - barW / 2;
                const barY = screenY + Math.max(healthRadius, this.buildingRadius.min) + 22;
                context.save();
                context.fillStyle = "rgba(13, 6, 32, 0.85)";
                context.beginPath();
                context.roundRect(barX - 2, barY - 2, barW + 4, barH + 4, 8);
                context.fill();
                context.fillStyle = pct > 0.5 ? "#57f287" : pct > 0.25 ? "#ffc857" : "#ff5c6c";
                context.beginPath();
                context.roundRect(barX, barY, Math.max(2, barW * pct), barH, 6);
                context.fill();
                context.font = "800 11px 'Ubuntu', sans-serif";
                context.textAlign = "center";
                context.textBaseline = "middle";
                context.fillStyle = "#ffffff";
                context.fillText(`${Math.round(pct * 100)}%`, screenX, barY + barH / 2 + 0.5);
                context.restore();
            }

            // Draw the player's name smaller and outside the core to reduce visual competition.
            const bossLevels = { GLACIUS: "3", SOLARIS: "2", PYROS: "1" };
            const bossPrizes = { GLACIUS: "+4 PTS", SOLARIS: "+3 PTS · REPAIRS", PYROS: "+2 PTS · POWER" };
            const bossKey = Object.keys(bossLevels).find((k) => (this.name || "").endsWith(k));
            const shownName = this.name;
            const bossLevel = bossKey ? bossLevels[bossKey] : null;
            let maxWidth = this.buildingRadius.min * 1.15;
            let fontSize = Math.min(healthRadius * 0.40, 31);
            fontSize = Math.max(fontSize, 18);

            context.font = `900 ${fontSize}px 'Ubuntu', sans-serif`;

            const textWidth = context.measureText(shownName).width;
            if (textWidth > maxWidth) {
                fontSize *= maxWidth / textWidth;
                context.font = `900 ${fontSize}px 'Ubuntu', sans-serif`;
            }

            context.textAlign = "center";
            context.textBaseline = "middle";
            const nameY = screenY;

            const clanTag = Player.clanTags.get(this.id);
            if (clanTag) {
                const ctSize = Math.max(fontSize * 0.5, 10);
                const label = `[${clanTag}]`;
                context.save();
                context.font = `900 ${ctSize}px 'Ubuntu', sans-serif`;
                context.textAlign = "center";
                context.textBaseline = "middle";
                const cW = context.measureText(label).width + ctSize * 1.2;
                const cH = ctSize * 1.55;
                const cY = nameY - fontSize * 0.95;
                context.fillStyle = "rgba(13, 6, 32, 0.85)";
                context.strokeStyle = this.color || "#60EAFF";
                context.lineWidth = 1.5;
                context.beginPath();
                context.roundRect(screenX - cW / 2, cY - cH / 2, cW, cH, cH / 2);
                context.fill();
                context.stroke();
                context.fillStyle = "#ffffff";
                context.fillText(label, screenX, cY + 0.5);
                context.restore();
            }

            context.save();
            // Outer strong stroke for readability on any background.
            context.strokeStyle = "rgba(20, 24, 34, 0.95)";
            context.lineWidth = Math.max(fontSize * 0.24, 3);
            context.strokeText(shownName, screenX, nameY);

            // Inner soft stroke to keep the font edge crisp.
            context.strokeStyle = "rgba(90, 100, 120, 0.9)";
            context.lineWidth = Math.max(fontSize * 0.10, 1.6);
            context.strokeText(shownName, screenX, nameY);

            // Subtle glow matching current player color.
            context.shadowColor = this.color || "rgba(255,255,255,0.6)";
            context.shadowBlur = Math.max(fontSize * 0.45, 6);
            context.fillStyle = "#ffffff";
            context.fillText(shownName, screenX, nameY);
            context.restore();

            // Boss level pill below the name, tinted with the boss colour
            if (bossLevel) {
                const lvSize = Math.max(fontSize * 0.55, 12);
                const lvLabel = `LV ${bossLevel}`;
                context.save();
                context.font = `900 ${lvSize}px 'Ubuntu', sans-serif`;
                context.textAlign = "center";
                context.textBaseline = "middle";
                const lvW = context.measureText(lvLabel).width + lvSize * 1.4;
                const lvH = lvSize * 1.6;
                const lvY = nameY + fontSize * 0.5 + lvH / 2 + 3; // sits right under the name, whatever the zoom
                context.fillStyle = "rgba(13, 6, 32, 0.85)";
                context.strokeStyle = this.color || "#ffffff";
                context.lineWidth = 2;
                context.shadowColor = this.color || "#ffffff";
                context.shadowBlur = 10;
                context.beginPath();
                context.roundRect(screenX - lvW / 2, lvY - lvH / 2, lvW, lvH, lvH / 2);
                context.fill();
                context.stroke();
                context.shadowBlur = 0;
                context.fillStyle = "#ffffff";
                context.fillText(lvLabel, screenX, lvY + 0.5);

                // Prize line: what this boss pays out when slain
                const prizeSize = Math.max(fontSize * 0.42, 10);
                context.font = `800 ${prizeSize}px 'Ubuntu', sans-serif`;
                context.lineWidth = 3;
                context.strokeStyle = "rgba(13, 6, 32, 0.9)";
                context.fillStyle = "#ffffff";
                const prizeY = lvY + lvH * 0.5 + prizeSize * 0.95;
                context.strokeText(bossPrizes[bossKey], screenX, prizeY);
                context.fillText(bossPrizes[bossKey], screenX, prizeY);
                context.restore();
            }

            // Other players: small level pill under the name (level comes from the server)
            let pillBottom = 0; // bottom edge of the level pill, other tags stack under it
            const otherLevel = !this.isClient && !bossLevel ? Player.levelTags.get(this.id) : 0;
            if (otherLevel) {
                const lvSize = Math.max(fontSize * 0.5, 11);
                const lvLabel = `${Player.supporterTags.has(this.id) ? "💝 " : ""}LV ${otherLevel}`;
                context.save();
                context.font = `900 ${lvSize}px 'Ubuntu', sans-serif`;
                context.textAlign = "center";
                context.textBaseline = "middle";
                const lvW = context.measureText(lvLabel).width + lvSize * 1.4;
                const lvH = lvSize * 1.6;
                const lvY = nameY + fontSize * 0.5 + lvH / 2 + 3; // sits right under the name, whatever the zoom
                context.fillStyle = "rgba(13, 6, 32, 0.85)";
                context.strokeStyle = "rgba(143, 107, 255, 0.9)";
                context.lineWidth = 1.5;
                context.beginPath();
                context.roundRect(screenX - lvW / 2, lvY - lvH / 2, lvW, lvH, lvH / 2);
                context.fill();
                context.stroke();
                context.fillStyle = "#ffffff";
                context.fillText(lvLabel, screenX, lvY + 0.5);
                pillBottom = lvY + lvH / 2;
                context.restore();
            }

            // Local player: level, rank title and XP fill under the name
            const myLevel = this.isClient && !bossLevel ? window.__warhexCore?.uiManager?.getMyLevelInfo?.() : null;
            if (myLevel) {
                const lvSize = Math.max(fontSize * 0.55, 12);
                const lvLabel = `${Player.supporterTags.has(this.id) ? "💝 " : ""}LV ${myLevel.level} · ${myLevel.title}`;
                context.save();
                context.font = `900 ${lvSize}px 'Ubuntu', sans-serif`;
                context.textAlign = "center";
                context.textBaseline = "middle";
                const lvW = context.measureText(lvLabel).width + lvSize * 1.6;
                const lvH = lvSize * 1.7;
                const lvY = nameY + fontSize * 0.5 + lvH / 2 + 3; // sits right under the name, whatever the zoom
                context.fillStyle = "rgba(13, 6, 32, 0.85)";
                context.strokeStyle = this.color || "#60EAFF";
                context.lineWidth = 1.5;
                context.shadowColor = this.color || "#60EAFF";
                context.shadowBlur = 8;
                context.beginPath();
                context.roundRect(screenX - lvW / 2, lvY - lvH / 2, lvW, lvH, lvH / 2);
                context.fill();
                context.stroke();
                context.shadowBlur = 0;
                // XP fill along the bottom edge of the pill
                context.save();
                context.beginPath();
                context.roundRect(screenX - lvW / 2, lvY - lvH / 2, lvW, lvH, lvH / 2);
                context.clip();
                context.globalAlpha = 0.4;
                context.fillStyle = this.color || "#60EAFF";
                context.fillRect(screenX - lvW / 2, lvY - lvH / 2, lvW * myLevel.pct, lvH);
                context.restore();
                context.fillStyle = "#ffffff";
                context.fillText(lvLabel, screenX, lvY + 0.5);
                pillBottom = lvY + lvH / 2;
                context.restore();
            }

            // Boss Slayer tag under the name: skull + kill count, glowing while the buff is active
            const bossTag = Player.bossTags.get(this.id);
            if (bossTag && bossTag.kills > 0) {
                const active = bossTag.slayerUntil > Date.now();
                const tagSize = Math.max(fontSize * 0.5, 11);
                const label = `☠ BOSS SLAYER${bossTag.kills > 1 ? " x" + bossTag.kills : ""}`;
                context.save();
                context.font = `700 ${tagSize}px 'Ubuntu', sans-serif`;
                context.textAlign = "center";
                context.textBaseline = "middle";
                const tagY = (bossLevel ? nameY + fontSize * 3.0 : (pillBottom ? pillBottom + tagSize * 0.95 : nameY + fontSize * 0.85));
                const tagW = context.measureText(label).width + tagSize * 1.2;
                const tagH = tagSize * 1.5;
                context.fillStyle = "rgba(13, 6, 32, 0.82)";
                context.strokeStyle = active ? "#60EAFF" : "#8F6BFF";
                context.lineWidth = 1.5;
                if (active) {
                    context.shadowColor = "rgba(96, 234, 255, 0.9)";
                    context.shadowBlur = 10;
                }
                context.beginPath();
                context.roundRect(screenX - tagW / 2, tagY - tagH / 2, tagW, tagH, tagH / 2);
                context.fill();
                context.stroke();
                context.shadowBlur = 0;
                context.fillStyle = active ? "#bff6ff" : "#d9ccff";
                context.fillText(label, screenX, tagY + 0.5);
                context.restore();
            }
        };

        // Update rotation angle
        this.borderRotation += deltaTime * 1 / 20000;

        if (this.hasSpawnProtection) {
            const protectionColor = "rgba(57,255,20,0.45)";
            circleBorder(this.spawnProtectionRadius, protectionColor, this.borderRotation);
        }

        const outerLimitColor = ThemeManager.currentThemeProperties.indicatorColor || "#d6d6d6";
        // Fixed helper ring: keep it static and aligned with the inner edge of the ExternaTK wall ring.
        const wallOuterRingOffset = 3;
        const wallSize = Number(BuildingSizes?.WALL?.size) || 27;
        const helperRadius = Math.max(this.coreRadius.max + 16, this.buildingRadius.max + wallOuterRingOffset - wallSize);
        // Build limit: thin, soft violet dashes (round caps) instead of heavy grey bars
        // Brighter and thicker than the theme colour so it stays readable on dark backgrounds
        circleBorder(helperRadius, "rgba(205, 188, 255, 0.95)", 0, 4.5, [5, 12]); // fixed
        baseCore();


        // Render the player's buildings
        this.buildings.forEach(building => {
            building.render(context, camera, deltaTime);
        });

        if (this.buildingCache) {
            this.buildingCache.render(context, camera, deltaTime);
        }

        // Rally point marker for the selected barracks
        if (this.rallies.size > 0) {
            const t = Date.now() / 1000;
            this.buildings.forEach(building => {
                const rally = this.rallies.get(building.id);
                if (!rally || !building.selectionState) return;
                const rx = rally.x - camera.x;
                const ry = rally.y - camera.y;
                context.save();
                context.strokeStyle = "#35e6ff";
                context.fillStyle = "#35e6ff";
                context.lineWidth = 3;
                context.globalAlpha = 0.85;
                context.beginPath();
                context.arc(rx, ry, 16 + Math.sin(t * 4) * 2, 0, Math.PI * 2);
                context.stroke();
                context.beginPath();
                context.arc(rx, ry, 4, 0, Math.PI * 2);
                context.fill();
                context.beginPath();
                context.moveTo(rx, ry);
                context.lineTo(rx, ry - 34);
                context.lineTo(rx + 20, ry - 28);
                context.lineTo(rx, ry - 22);
                context.stroke();
                context.restore();
            });
        }

        context.closePath();
    }

    renderSpawningUnits (context, camera, deltaTime) {
        this.spawningUnits.forEach(unit => {
            unit.render(context, camera, deltaTime);
        });
    }

    renderUnits (context, camera, deltaTime) {
        this.units.forEach(unit => {
            unit.render(context, camera, deltaTime);
        });
    }

    renderUnitBullets (context, camera, deltaTime) {
        this.unitBullets.forEach(bullet => {
            bullet.render(context, camera, deltaTime);
        });
    }

    renderBullets (context, camera, deltaTime) {
        this.bullets.forEach(bullet => {
            bullet.render(context, camera, deltaTime);
        });
    }

    getBuilding (buildingID) {
        return this.buildings.find(building => building.id === buildingID) || null;
    }

    isUnitInsideCore(unit) {
        const distance = Math.hypot(unit.position.x - this.position.x, unit.position.y - this.position.y);
        return distance < 30;
    }

    getWorldPosition (camera) {
        return {
            x: this.position.x - camera.x,
            y: this.position.y - camera.y
        };
    }

    setAsClientPlayer () {
        this.isClient = true;
    }
}

// Boss Slayer tags by player id (filled by the server's tag messages)
Player.bossTags = new Map();
Player.clanTags = new Map(); // player id -> clan tag
Player.levelTags = new Map(); // player id -> account level (sent by the server)
Player.supporterTags = new Set(); // player ids that carry the supporter heart (sent by the server)
