import Building from "../Building.js";
import { BuildingDetails, BuildingVariantTypes, BuildingTypes, getBuildingDetails } from '../../network/constants.js';
import Polygon from "../Polygon.js";
import Shapes from "../../components/Shapes.js";
import ThemeManager from "../../components/managers/ThemeManager.js";

export default class Barracks extends Building {
    constructor (color, position = { x: 0, y: 0 }, variant = 0, id = -1) {
        const details = BuildingDetails.BARRACKS.BASIC;
        super(id, BuildingTypes.BARRACKS, color, details, position, variant);
        this.rotationOffset = Math.PI;
        this.setUpgrade(variant);
        this._updateAngleToTarget();

        this.points = [];
        this.points[0] = Shapes.getRectanglePoints(this.size, this.size);

        this.activated = true; // Tracks if the barracks are active for troop production
    }

    activateProduction (isActive) {
        this.activated = isActive; // Set activated state based on the input boolean
    }

    initPolygon () {
        this.polygon = new Polygon(this.points[0], this.position);
        this.updatePolygonRotation();
    }

    setUpgrade (buildingVariant) {
        this.variant = buildingVariant;
        this.details = getBuildingDetails(this.type, buildingVariant);
        const variantMap = {
            [BuildingVariantTypes.BARRACKS.BASIC]: this.renderBarracks,
            [BuildingVariantTypes.BARRACKS.GREATER_BARRACKS]: this.renderGreaterBarracks,
            [BuildingVariantTypes.BARRACKS.TANK_FACTORY]: this.renderTankFactory,
            [BuildingVariantTypes.BARRACKS.SIEGE_TANK_FACTORY]: this.renderSiegeFactory,
        };

        this.renderUpgrade = variantMap[buildingVariant] || this.renderBarracks;

        if (!this.renderUpgrade) {
            console.error("UpgradeType not defined!");
        }
    }

    setRallypoint (point) {
        this.rallypoint = point;
    }

    render (context, camera, deltaTime) {
        const worldPosition = this.getWorldPosition(camera);
        context.save();
        context.translate(worldPosition.x, worldPosition.y);
        super.render(context)
        context.rotate(this.angleToTarget);

        if (this.isSelected()) {
            this.renderSelection(context, this.details.range, ThemeManager.currentThemeProperties.selectionColor);
        }

        this.renderUpgrade(context, worldPosition);
        context.restore();
    }

    // Shared box helper: dark glass body + neon rim (inactive barracks dim down)
    _drawBox (context, x, y, w, h, fill, edge, lineWidth) {
        context.fillStyle = fill;
        context.fillRect(x, y, w, h);
        context.strokeStyle = edge;
        context.lineWidth = lineWidth;
        context.lineJoin = "round";
        context.strokeRect(x, y, w, h);
    }

    // Cyan chevrons on the exit edge: where the troops come out
    _drawExitMarks (context) {
        const half = this.size / 2;
        const s = this.size * 0.09;
        context.save();
        context.strokeStyle = this.activated ? "#60EAFF" : this._tone("#60EAFF", 0.7);
        context.globalAlpha = this.activated ? 0.95 : 0.35;
        context.lineWidth = 2.5;
        context.lineCap = "round";
        context.lineJoin = "round";
        for (let i = 0; i < 2; i++) {
            const x = half - s * (1.2 + i * 1.3);
            context.beginPath();
            context.moveTo(x - s * 0.6, -s);
            context.lineTo(x + s * 0.4, 0);
            context.lineTo(x - s * 0.6, s);
            context.stroke();
        }
        context.restore();
    }

    _bodyFill () {
        return this.activated ? this._body(0.42) : this._body(0.7);
    }

    renderBasic (context) {
        const size = this.size;
        const half = size / 2;
        this._drawBox(context, -half, -half, size, size, this._bodyFill(), this._rim(), 3);

        // Owner-coloured inset square (production core)
        const inner = size * 0.5;
        this._drawBox(context, -inner / 2, -inner / 2, inner, inner,
            this.activated ? this.color : this.metalMid, this._tone("#ffffff", 0.3), 2);
        this._drawExitMarks(context);
    }

    renderBarracks (context) {
        // Basic barracks should use only the clean framed-square design.
        this.renderBasic(context);
    }
    renderGreaterBarracks(context) {
        const size = this.size;
        const half = size / 2;
        this._drawBox(context, -half, -half, size, size, this._bodyFill(), this._rim(), 3);

        // Two production bars in the owner's colour
        const barWidth = size * 0.6;
        const barHeight = size * 0.2;
        const barX = -barWidth / 2;
        const gap = size * 0.1;
        const fill = this.activated ? this.color : this.metalMid;
        const edge = this._tone("#ffffff", 0.3);
        this._drawBox(context, barX, -(barHeight + gap / 2), barWidth, barHeight, fill, edge, 2);
        this._drawBox(context, barX, gap / 2, barWidth, barHeight, fill, edge, 2);
        this._drawExitMarks(context);
    }

    renderTankFactory (context) {
        const size = this.size;
        const half = size / 2;
        this._drawBox(context, -half, -half, size, size, this._bodyFill(), this._rim(), 3);

        // 2x2 bays in the owner's colour
        const pad = size * 0.14;
        const gap = size * 0.08;
        const cell = (size - pad * 2 - gap) / 2;
        const edge = this._tone("#ffffff", 0.3);
        for (let row = 0; row < 2; row++) {
            for (let col = 0; col < 2; col++) {
                this._drawBox(context, -half + pad + col * (cell + gap), -half + pad + row * (cell + gap),
                    cell, cell, this.color, edge, 2);
            }
        }
        this._drawExitMarks(context);
    }

    renderHeavyTankFactory (context) {
        this.renderBasic(context);

        context.rotate(this.rotationOffset); // Align with the barracks' rotation
        context.translate(-3, 0);

        context.beginPath();
        const unitSize = 20;
        const outerPoints = [];
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = unitSize * Math.cos(angle);
            const y = unitSize * Math.sin(angle);
            outerPoints.push({ x, y });
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fillStyle = this.metalMid; // Gray color
        context.fill();
        context.strokeStyle = this.metalEdge; // Darker outline
        context.lineWidth = 4;
        context.stroke();
    }

    renderBoosterTankFactory (context) {
        this.renderBasic(context);
        context.rotate(this.rotationOffset); // Align with the barracks' rotation

        const unitSize = 20;

        context.save();
        // Translate to the position where the booster should be, behind the tank
        context.translate(-unitSize / 3.5, 0); // Move booster to the back of the tank

        // Draw the booster
        context.fillStyle = this.metalLight;
        context.beginPath();
        context.moveTo(-unitSize / 2, -unitSize / 1.6);  // Top left corner
        context.lineTo(unitSize / 10, -unitSize / 2.5);  // Top right corner
        context.lineTo(unitSize / 10, unitSize / 2.5);   // Bottom right corner
        context.lineTo(-unitSize / 2, unitSize / 1.6);   // Bottom left corner
        context.closePath();
        context.fill();

        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.stroke();
        context.restore();

        context.beginPath();
        const outerPoints = [];
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = unitSize * Math.cos(angle);
            const y = unitSize * Math.sin(angle);
            outerPoints.push({ x, y });
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fillStyle = this.metalLight; // Gray color
        context.fill();
        context.strokeStyle = this.metalEdge; // Darker outline
        context.lineWidth = 4;
        context.stroke();
    }

    renderBoosterCannonTankFactory (context) {
        this.renderBasic(context);
        context.rotate(this.rotationOffset); // Align with the barracks' rotation

        const unitSize = 20;

        context.save();
        // Translate to the position where the booster should be, behind the tank
        context.translate(-unitSize / 3.5, 0); // Move booster to the back of the tank

        // Draw the booster
        context.fillStyle = this.metalLight;
        context.beginPath();
        context.moveTo(-unitSize / 2, -unitSize / 1.6);  // Top left corner
        context.lineTo(unitSize / 10, -unitSize / 2.5);  // Top right corner
        context.lineTo(unitSize / 10, unitSize / 2.5);   // Bottom right corner
        context.lineTo(-unitSize / 2, unitSize / 1.6);   // Bottom left corner
        context.closePath();
        context.fill();

        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.stroke();
        context.restore();

        context.beginPath();
        const outerPoints = [];
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = unitSize * Math.cos(angle);
            const y = unitSize * Math.sin(angle);
            outerPoints.push({ x, y });
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fillStyle = this.metalLight; // Gray color
        context.fill();
        context.strokeStyle = this.metalEdge; // Darker outline
        context.lineWidth = 4;
        context.stroke();

        context.rotate(-Math.PI / 2);

        // Apply recoil effect
        const cannonWidth = 11;
        const cannonLength = 10;

        // Draw the rectangle (cannon) with recoil effect
        context.fillStyle = this.metalLight; // Color of the cannon
        context.fillRect(-cannonWidth / 2, cannonLength - unitSize * 0.25, cannonWidth, cannonLength);

        // Draw a border around the cannon
        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.strokeRect(-cannonWidth / 2, cannonLength - unitSize * 0.25, cannonWidth, cannonLength);


        // Draw the smaller circle in the middle
        context.beginPath();
        context.arc(0, 0, unitSize * 0.35, 0, Math.PI * 2);
        context.closePath();
        context.fillStyle = this.metalLight; // Color of the smaller circle
        context.fill();
        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.stroke();
    }

    renderCannonTankFactory (context) {
        this.renderBasic(context);

        const offset = -3;

        context.rotate(this.rotationOffset); // Align with the barracks' rotation
        context.translate(offset, 0);

        context.beginPath();
        const unitSize = 20;
        const outerPoints = [];
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = unitSize * Math.cos(angle);
            const y = unitSize * Math.sin(angle);
            outerPoints.push({ x, y });
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fillStyle = this.metalMid; // Gray color
        context.fill();
        context.strokeStyle = this.metalEdge; // Darker outline
        context.lineWidth = 4;
        context.stroke();


        context.rotate(-Math.PI / 2);

        // Apply recoil effect
        const cannonWidth = 11;
        const cannonLength = 10;

        // Draw the rectangle (cannon) with recoil effect
        context.fillStyle = this.metalLight; // Color of the cannon
        context.fillRect(-cannonWidth / 2, cannonLength - unitSize * 0.25, cannonWidth, cannonLength);

        // Draw a border around the cannon
        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.strokeRect(-cannonWidth / 2, cannonLength - unitSize * 0.25, cannonWidth, cannonLength);


        // Draw the smaller circle in the middle
        context.beginPath();
        context.arc(0, 0, unitSize * 0.35, 0, Math.PI * 2);
        context.closePath();
        context.fillStyle = this.metalLight; // Color of the smaller circle
        context.fill();
        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.stroke();
    }


    renderHeavyBoosterTankFactory (context) {
        this.renderBasic(context);
        context.rotate(this.rotationOffset); // Align with the barracks' rotation

        const unitSize = 20;

        context.save();
        // Translate to the position where the booster should be, behind the tank
        context.translate(-unitSize / 3.5, 0); // Move booster to the back of the tank

        // Draw the booster
        context.fillStyle = this.metalLight;
        context.beginPath();
        context.moveTo(-unitSize / 2, -unitSize / 1.6);  // Top left corner
        context.lineTo(unitSize / 10, -unitSize / 2.5);  // Top right corner
        context.lineTo(unitSize / 10, unitSize / 2.5);   // Bottom right corner
        context.lineTo(-unitSize / 2, unitSize / 1.6);   // Bottom left corner
        context.closePath();
        context.fill();

        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.stroke();
        context.restore();

        context.beginPath();
        const outerPoints = [];
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = unitSize * Math.cos(angle);
            const y = unitSize * Math.sin(angle);
            outerPoints.push({ x, y });
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fillStyle = this.metalMid; // Gray color
        context.fill();
        context.strokeStyle = this.metalEdge; // Darker outline
        context.lineWidth = 4;
        context.stroke();
    }


    renderSiegeFactory (context) {
        const size = this.size;
        const half = size / 2;
        this._drawBox(context, -half, -half, size, size, this._bodyFill(), this._rim(), 3);

        // Cross of light arms around an owner-coloured core
        const arm = size * 0.28;
        const lightFill = this._tone("#ffffff", 0.25);
        const edge = this._body(0.5);
        this._drawBox(context, -arm / 2, -half + size * 0.08, arm, arm, lightFill, edge, 2);
        this._drawBox(context, -arm / 2, half - size * 0.08 - arm, arm, arm, lightFill, edge, 2);
        this._drawBox(context, -half + size * 0.08, -arm / 2, arm, arm, lightFill, edge, 2);
        this._drawBox(context, half - size * 0.08 - arm, -arm / 2, arm, arm, lightFill, edge, 2);
        const core = size * 0.38;
        this._drawBox(context, -core / 2, -core / 2, core, core, this.color, this._tone("#ffffff", 0.3), 2);
        this._drawExitMarks(context);
    }


    renderHeavySiegeFactory (context) {
        this.renderBasic(context);

        context.rotate(this.rotationOffset); // Align with the barracks' rotation
        // Move to the center of the square
        context.translate(-4, 0);

        context.beginPath();
        const unitSize = 25;
        const outerPoints = [];
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = unitSize * Math.cos(angle);
            const y = unitSize * Math.sin(angle);
            outerPoints.push({ x, y });
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fillStyle = this.metalMid; // Gray color
        context.fill();
        context.strokeStyle = this.metalEdge; // Darker outline
        context.lineWidth = 4;
        context.stroke();

        // Draw the smaller triangle
        context.beginPath();
        const smallerUnitSize = unitSize * 0.45;
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = smallerUnitSize * Math.cos(angle);
            const y = smallerUnitSize * Math.sin(angle);
            outerPoints[i] = { x, y };
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fill();
        context.stroke();
    }


    renderBoosterCannonSiegeTank (context) {
        this.renderBasic(context);

        context.rotate(this.rotationOffset); // Align with the barracks' rotation
        // Move to the center of the square
        context.translate(-4, 0);

        context.beginPath();
        const unitSize = 25;
        const outerPoints = [];
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = unitSize * Math.cos(angle);
            const y = unitSize * Math.sin(angle);
            outerPoints.push({ x, y });
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fillStyle = this.metalLight; // Gray color
        context.fill();
        context.strokeStyle = this.metalEdge; // Darker outline
        context.lineWidth = 4;
        context.stroke();

        // Draw the smaller triangle
        context.beginPath();
        const smallerUnitSize = unitSize * 0.45;
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = smallerUnitSize * Math.cos(angle);
            const y = smallerUnitSize * Math.sin(angle);
            outerPoints[i] = { x, y };
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fill();
        context.stroke();


        context.rotate(-Math.PI / 2);

        const cannonWidth = 15;
        const cannonLength = 12.5;

        // Draw the rectangle (cannon) with recoil effect
        context.fillStyle = this.metalLight; // Color of the cannon
        context.fillRect(-cannonWidth / 2, cannonLength - unitSize * 0.25, cannonWidth, cannonLength);

        // Draw a border around the cannon
        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.strokeRect(-cannonWidth / 2, cannonLength - unitSize * 0.25, cannonWidth, cannonLength);


        // Draw the smaller circle in the middle
        context.beginPath();
        context.arc(0, 0, unitSize * 0.35, 0, Math.PI * 2);
        context.closePath();
        context.fillStyle = this.metalLight; // Color of the smaller circle
        context.fill();
        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.stroke();
    }

    renderCannonSiegeTankFactory (context) {
        this.renderBasic(context);

        context.rotate(this.rotationOffset); // Align with the barracks' rotation
        // Move to the center of the square
        context.translate(-4, 0);

        context.beginPath();
        const unitSize = 25;
        const outerPoints = [];
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = unitSize * Math.cos(angle);
            const y = unitSize * Math.sin(angle);
            outerPoints.push({ x, y });
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fillStyle = this.metalMid; // Gray color
        context.fill();
        context.strokeStyle = this.metalEdge; // Darker outline
        context.lineWidth = 4;
        context.stroke();

        // Draw the smaller triangle
        context.beginPath();
        const smallerUnitSize = unitSize * 0.45;
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = smallerUnitSize * Math.cos(angle);
            const y = smallerUnitSize * Math.sin(angle);
            outerPoints[i] = { x, y };
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fill();
        context.stroke();


        context.rotate(-Math.PI / 2);

        const cannonWidth = 15;
        const cannonLength = 12.5;

        // Draw the rectangle (cannon) with recoil effect
        context.fillStyle = this.metalLight; // Color of the cannon
        context.fillRect(-cannonWidth / 2, cannonLength - unitSize * 0.25, cannonWidth, cannonLength);

        // Draw a border around the cannon
        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.strokeRect(-cannonWidth / 2, cannonLength - unitSize * 0.25, cannonWidth, cannonLength);


        // Draw the smaller circle in the middle
        context.beginPath();
        context.arc(0, 0, unitSize * 0.35, 0, Math.PI * 2);
        context.closePath();
        context.fillStyle = this.metalLight; // Color of the smaller circle
        context.fill();
        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.stroke();

    }

    renderBoosterSiegeFactory (context) {
        this.renderBasic(context);
        context.rotate(this.rotationOffset); // Align with the barracks' rotation
        context.translate(-2, 0);

        const unitSize = 25;

        context.save();
        // Translate to the position where the booster should be, behind the tank
        context.translate(-unitSize / 4, 0); // Move booster to the back of the tank

        // Draw the booster
        context.fillStyle = this.metalLight;
        context.beginPath();
        context.moveTo(-unitSize / 2, -unitSize / 1.6);  // Top left corner
        context.lineTo(unitSize / 10, -unitSize / 2.5);  // Top right corner
        context.lineTo(unitSize / 10, unitSize / 2.5);   // Bottom right corner
        context.lineTo(-unitSize / 2, unitSize / 1.6);   // Bottom left corner
        context.closePath();
        context.fill();

        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.stroke();
        context.restore();

        context.beginPath();
        const outerPoints = [];
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = unitSize * Math.cos(angle);
            const y = unitSize * Math.sin(angle);
            outerPoints.push({ x, y });
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fillStyle = this.metalLight; // Gray color
        context.fill();
        context.strokeStyle = this.metalEdge; // Darker outline
        context.lineWidth = 4;
        context.stroke();


        // Draw the smaller triangle
        context.beginPath();
        const smallerUnitSize = unitSize * 0.45;
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = smallerUnitSize * Math.cos(angle);
            const y = smallerUnitSize * Math.sin(angle);
            outerPoints[i] = { x, y };
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fill();
        context.stroke();
    }

    renderHeavyBoosterSiegeFactory (context) {
        this.renderBasic(context);
        context.rotate(this.rotationOffset); // Align with the barracks' rotation
        context.translate(-2, 0);

        const unitSize = 25;

        context.save();
        // Translate to the position where the booster should be, behind the tank
        context.translate(-unitSize / 4, 0); // Move booster to the back of the tank

        // Draw the booster
        context.fillStyle = this.metalLight;
        context.beginPath();
        context.moveTo(-unitSize / 2, -unitSize / 1.6);  // Top left corner
        context.lineTo(unitSize / 10, -unitSize / 2.5);  // Top right corner
        context.lineTo(unitSize / 10, unitSize / 2.5);   // Bottom right corner
        context.lineTo(-unitSize / 2, unitSize / 1.6);   // Bottom left corner
        context.closePath();
        context.fill();

        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.stroke();
        context.restore();

        context.beginPath();
        const outerPoints = [];
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = unitSize * Math.cos(angle);
            const y = unitSize * Math.sin(angle);
            outerPoints.push({ x, y });
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fillStyle = this.metalMid; // Gray color
        context.fill();
        context.strokeStyle = this.metalEdge; // Darker outline
        context.lineWidth = 4;
        context.stroke();


        // Draw the smaller triangle
        context.beginPath();
        const smallerUnitSize = unitSize * 0.45;
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = smallerUnitSize * Math.cos(angle);
            const y = smallerUnitSize * Math.sin(angle);
            outerPoints[i] = { x, y };
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fill();
        context.stroke();
    }

    renderBoosterCannonSiegeFactory (context) {
        this.renderBasic(context);
        context.rotate(this.rotationOffset); // Align with the barracks' rotation
        context.translate(-2, 0);

        const unitSize = 25;

        context.save();
        // Translate to the position where the booster should be, behind the tank
        context.translate(-unitSize / 4, 0); // Move booster to the back of the tank

        // Draw the booster
        context.fillStyle = this.metalLight;
        context.beginPath();
        context.moveTo(-unitSize / 2, -unitSize / 1.6);  // Top left corner
        context.lineTo(unitSize / 10, -unitSize / 2.5);  // Top right corner
        context.lineTo(unitSize / 10, unitSize / 2.5);   // Bottom right corner
        context.lineTo(-unitSize / 2, unitSize / 1.6);   // Bottom left corner
        context.closePath();
        context.fill();

        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.stroke();
        context.restore();

        context.beginPath();
        const outerPoints = [];
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = unitSize * Math.cos(angle);
            const y = unitSize * Math.sin(angle);
            outerPoints.push({ x, y });
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fillStyle = this.metalLight; // Gray color
        context.fill();
        context.strokeStyle = this.metalEdge; // Darker outline
        context.lineWidth = 4;
        context.stroke();


        // Draw the smaller triangle
        context.beginPath();
        const smallerUnitSize = unitSize * 0.45;
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const x = smallerUnitSize * Math.cos(angle);
            const y = smallerUnitSize * Math.sin(angle);
            outerPoints[i] = { x, y };
        }

        context.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let i = 1; i < outerPoints.length; i++) {
            context.lineTo(outerPoints[i].x, outerPoints[i].y);
        }
        context.closePath();

        context.fill();
        context.stroke();


        context.rotate(-Math.PI / 2);

        const cannonWidth = 15;
        const cannonLength = 12.5;

        // Draw the rectangle (cannon) with recoil effect
        context.fillStyle = this.metalLight; // Color of the cannon
        context.fillRect(-cannonWidth / 2, cannonLength - unitSize * 0.25, cannonWidth, cannonLength);

        // Draw a border around the cannon
        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.strokeRect(-cannonWidth / 2, cannonLength - unitSize * 0.25, cannonWidth, cannonLength);


        // Draw the smaller circle in the middle
        context.beginPath();
        context.arc(0, 0, unitSize * 0.35, 0, Math.PI * 2);
        context.closePath();
        context.fillStyle = this.metalLight; // Color of the smaller circle
        context.fill();
        context.strokeStyle = this.metalEdge;
        context.lineWidth = 4;
        context.stroke();

    }
}
