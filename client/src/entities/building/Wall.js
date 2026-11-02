import Building from "../Building.js";
import { BuildingDetails, BuildingVariantTypes, BuildingTypes, getBuildingDetails } from '../../network/constants.js';
import Polygon from "../Polygon.js";
import Shapes from "../../components/Shapes.js";
import ThemeManager from "../../components/managers/ThemeManager.js";

export default class Wall extends Building {
    constructor (color, position = { x: 0, y: 0 }, variant = 0, id = -1) {
        const details = BuildingDetails.WALL.BASIC;
        super(id, BuildingTypes.WALL, color, details, position, variant);
        this.rotationOffset = Math.PI / 2;

        // For Micro Generator
        this.animationPhase = 0;
        this.animationSpeed = 0.003;
        this.animationOffset = Math.random() * Math.PI * 2; // Random value between 0 and 2π

        this.points = []; // Initialize points array

        this.initPolygon(); // Initialize the polygon points
        this._updateAngleToTarget();
        this.setUpgrade(variant);
    }

    initPolygon () {
        // Keep collision footprint aligned with configured wall size and server-side checks.
        this.polygon = new Polygon(Shapes.getCirclePoints(this.size, 16), this.position);
        this.updatePolygonRotation();
    }

    setUpgrade (buildingVariant) {
        this.variant = buildingVariant;
        this.details = getBuildingDetails(this.type, buildingVariant);
        const variantMap = {
            [BuildingVariantTypes.WALL.BASIC]: this._renderWall,
            [BuildingVariantTypes.WALL.MICRO_GENERATOR]: this._renderMicroGenerator,
            [BuildingVariantTypes.WALL.BOULDER]: this._renderBoulder,
            [BuildingVariantTypes.WALL.SPIKE]: this._renderSpike,
        };

        // Update points based on variant
        switch (buildingVariant) {
            case BuildingVariantTypes.WALL.BOULDER:
                this.points[0] = Shapes.getPolygonPoints(this.size, 6);
                break;
            case BuildingVariantTypes.WALL.SPIKE:
                this.points[0] = Shapes.generateSpikePoints(this.size);
                break;
            case BuildingVariantTypes.WALL.MICRO_GENERATOR:
                this.points[0] = Shapes.getPolygonPoints(this.size * 0.5, 6);
                break;
        }

        this.renderUpgrade = variantMap[buildingVariant] || this.defaultRender;

        if (!this.renderUpgrade) {
            console.error("UpgradeType not defined!", buildingVariant);
        }
    }

    render (context, camera, deltaTime) {
        const worldPosition = this.getWorldPosition(camera);
        context.save(); // Save the current context state
        // Translate and rotate context for drawing
        context.translate(worldPosition.x, worldPosition.y);
        super.render(context, camera, deltaTime)
        context.rotate(this.angleToTarget); // Rotate based on angleToTarget and rotationOffset

        if(this.isSelected()) {
            this.renderSelection(context, this.details.range, ThemeManager.currentThemeProperties.selectionColor);
        }

        this.renderUpgrade(context); // Render without passing worldPosition as it's now handled in context transformations
     
        context.restore(); // Restore the previous context state
    }

    // Look (dark body + neon rim, violet/cyan accents) comes from Building._body/_rim/_tone

    _renderWall (context) {
        this._drawCircle(context, 0, 0, this.size, this._body(0.38), this._rim(), 3);

        // Four armour plates: arcs with gaps, so it reads as a bolted slab and not a flat disc
        context.save();
        context.strokeStyle = this._tone("#ffffff", 0.34);
        context.globalAlpha = 0.6;
        context.lineWidth = 3;
        context.lineCap = "round";
        for (let i = 0; i < 4; i++) {
            const start = (Math.PI / 2) * i + 0.28;
            context.beginPath();
            context.arc(0, 0, this.size * 0.72, start, start + Math.PI / 2 - 0.56);
            context.stroke();
        }
        context.restore();

        // Owner-coloured core so the team still reads from far away
        context.beginPath();
        context.arc(0, 0, this.size * 0.4, 0, Math.PI * 2);
        context.fillStyle = this.color;
        context.fill();
        context.lineWidth = 2;
        context.strokeStyle = this._body(0.5);
        context.stroke();

        // Light spot: the core reads as a lit gem, not a flat dot
        context.beginPath();
        context.arc(-this.size * 0.12, -this.size * 0.14, this.size * 0.11, 0, Math.PI * 2);
        context.fillStyle = "rgba(255, 255, 255, 0.55)";
        context.fill();
    }

    _renderMicroGenerator (context) {
        // Not a wall: a hexagonal power cell. Dark hex shell with accent rim, four energy pips
        // on the corners, a pulsing glow and a lightning bolt in the middle.
        const pulse = 0.5 + 0.5 * Math.sin(Date.now() * this.animationSpeed * 2 + this.animationOffset);
        if (!this.points[1]) this.points[1] = Shapes.getPolygonPoints(this.size * 1.02, 6);
        this._drawPolygon(context, this.points[1], this._body(0.45), this._accent(), 3);

        context.save();
        context.globalAlpha = 0.2 + 0.25 * pulse;
        context.fillStyle = this._accent();
        context.beginPath();
        context.arc(0, 0, this.size * 0.5, 0, Math.PI * 2);
        context.fill();
        context.restore();

        // Corner pips
        context.save();
        context.fillStyle = this._accentLight();
        for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i;
            context.beginPath();
            context.arc(Math.cos(angle) * this.size * 0.78, Math.sin(angle) * this.size * 0.78, this.size * 0.07, 0, Math.PI * 2);
            context.fill();
        }
        context.restore();

        // Lightning bolt
        const s = this.size;
        context.save();
        context.beginPath();
        context.moveTo(s * 0.1, -s * 0.42);
        context.lineTo(-s * 0.24, s * 0.06);
        context.lineTo(-s * 0.02, s * 0.06);
        context.lineTo(-s * 0.1, s * 0.42);
        context.lineTo(s * 0.24, -s * 0.08);
        context.lineTo(s * 0.02, -s * 0.08);
        context.closePath();
        context.fillStyle = this._accentLight();
        context.fill();
        context.lineWidth = 1.5;
        context.strokeStyle = this._accent();
        context.stroke();
        context.restore();
    }

    _renderSpike (context) {
        // Dark star, violet neon tips: reads as "sharp" without leaving the palette
        this._drawPolygon(context, this.points[0], this._body(0.55), this._tone("#8F6BFF", 0.6), 3);
        context.beginPath();
        context.arc(0, 0, this.size * 0.2, 0, Math.PI * 2);
        context.fillStyle = this.color;
        context.fill();
    }

    _renderBoulder (context) {
        // Faceted: dark outer hex + owner-coloured inset hex = heavy armour
        this._drawPolygon(context, this.points[0], this._body(0.5), this._rim(), 3);
        if (!this.points[1]) this.points[1] = Shapes.getPolygonPoints(this.size * 0.62, 6);
        this._drawPolygon(context, this.points[1], this.color, this._tone("#ffffff", 0.25), 2);
    }

    _drawCircle (context, positionX, positionY, radius, fillColor, edgeColor = null, lineWidth = 4) {
        context.beginPath();
        context.arc(positionX, positionY, radius, 0, Math.PI * 2);
        context.closePath();
        context.fillStyle = fillColor;
        context.fill();
        this._strokeShape(context, fillColor, edgeColor, lineWidth);
    }

    _drawPolygon (context, points, fillColor, edgeColor = null, lineWidth = 4) {
        context.beginPath();
        context.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
            context.lineTo(points[i].x, points[i].y);
        }
        context.closePath();
        context.fillStyle = fillColor;
        context.fill();
        this._strokeShape(context, fillColor, edgeColor, lineWidth);
    }

    _strokeShape (context, color, edgeColor = null, lineWidth = 4) {
        context.strokeStyle = edgeColor || this.metalEdge;
        context.lineJoin = "round";
        context.lineWidth = lineWidth;
        context.stroke();
    }
}
