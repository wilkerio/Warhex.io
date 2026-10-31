import Building from "../Building.js";
import { BuildingDetails, BuildingVariantTypes, BuildingTypes, getBuildingDetails } from '../../network/constants.js';
import Polygon from "../Polygon.js";
import Shapes from "../../components/Shapes.js";
import ThemeManager from "../../components/managers/ThemeManager.js";

export default class Generator extends Building {
    constructor (color, position = { x: 0, y: 0 }, variant = 0, id = -1) {
        const details = BuildingDetails.GENERATOR.BASIC;
        super(id, BuildingTypes.GENERATOR, color, details, position, variant);
        this.rotationOffset = Math.PI / 2;

        this.points = [];

        this.setUpgrade(variant);
        this.initPolygon(); // Initialize the polygon points
    }

    initPolygon () {
        this.polygon = new Polygon(Shapes.getHexagonPoints(this.size), this.position);
        this.updatePolygonRotation();
    }

    setUpgrade (buildingVariant) {
        this.variant = buildingVariant;
        this.details = getBuildingDetails(this.type, buildingVariant);
        const variantMap = {
            [BuildingVariantTypes.GENERATOR.BASIC]: this._renderGenerator.bind(this),
            [BuildingVariantTypes.GENERATOR.POWER_PLANT]: this._renderPowerPlant.bind(this)
        };

        if (buildingVariant === BuildingVariantTypes.GENERATOR.POWER_PLANT) {
            this.points[0] = Shapes.getOctagonPoints(this.size * 0.95);
            this.points[1] = Shapes.getOctagonPoints(this.size * 0.95 * 0.65);
        } else {
            this.points[0] = Shapes.getHexagonPoints(this.size);
            this.points[1] = Shapes.getHexagonPoints(this.size * 0.65);
        }

        this.renderUpgrade = variantMap[buildingVariant] || this._renderGenerator.bind(this);

        if (!this.renderUpgrade) {
            console.error("UpgradeType not defined!");
        }
    }

    render (context, camera, deltaTime) {
        const worldPosition = this.getWorldPosition(camera);

        context.save();
        context.translate(worldPosition.x, worldPosition.y);
        super.render(context);
        
        const rotationOffset = this.variant === BuildingVariantTypes.GENERATOR.POWER_PLANT ? Math.PI / 8 : 0;
        context.rotate(this.angleToTarget + rotationOffset);

        if (this.isSelected()) {
            this.renderSelection(context, this.details.range, ThemeManager.currentThemeProperties.selectionColor);
        }

        this.renderUpgrade(context);
        context.restore();
    }

    // Generators make Power, so the core glows cyan (the Power colour in the HUD);
    // the body is the shared dark glass + neon rim in the owner's colour.
    _renderGenerator (context) {
        this._drawPolygon(context, this.points[0], this._body(0.42), this._rim(), 3);
        this._drawEnergyCore(context, 0.5, false);
    }

    _renderPowerPlant (context) {
        this._drawPolygon(context, this.points[0], this._body(0.5), this._rim(), 3);
        // Second, thinner ring marks the upgraded plant
        context.save();
        context.globalAlpha = 0.5;
        this._drawPolygon(context, Shapes.getOctagonPoints(this.size * 0.8), "rgba(0,0,0,0)", this._accent(0.7), 1.5);
        context.restore();
        this._drawEnergyCore(context, 0.62, true);
    }

    _drawEnergyCore (context, glowScale, strong) {
        context.save();
        context.globalAlpha = strong ? 0.42 : 0.3;
        context.fillStyle = this._accent();
        context.beginPath();
        context.arc(0, 0, this.size * (glowScale + 0.2), 0, Math.PI * 2);
        context.fill();
        context.restore();
        this._drawPolygon(context, this.points[1], this._accentLight(), this._accent(), 2);
        // Owner-coloured centre keeps the team readable
        context.beginPath();
        context.arc(0, 0, this.size * 0.17, 0, Math.PI * 2);
        context.fillStyle = this.color;
        context.fill();
    }

    _drawPolygon (context, points, fillColor, strokeColor, lineWidth) {
        context.beginPath();
        context.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
            context.lineTo(points[i].x, points[i].y);
        }
        context.closePath();

        context.fillStyle = fillColor;
        context.fill();

        context.strokeStyle = strokeColor;
        context.lineWidth = lineWidth;
        context.stroke();
    }
}
