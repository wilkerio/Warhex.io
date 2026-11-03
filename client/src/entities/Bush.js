import Renderable from "../components/Renderable.js";
import DailyRewards from "../components/DailyRewards.js";

// Bushes are drawn once into an offscreen canvas; each frame only blits it.
const CACHE_SCALE = 2; // crisp when the camera zooms in

export default class Bush extends Renderable {
    constructor(position) {
        super();
        this.position = position;

        // Calculate a random size based on position
        this.size = this.calculateSize();

        // Calculate a random rotation based on position
        this.rotation = this.calculateRotation();

        this.sprite = null;
        this.spriteExtent = 0;
    }

    // Method to calculate size based on position (introduce randomness)
    calculateSize() {
        const seed = this.position.x + this.position.y;
        return 60 + (Math.abs(seed) % 40); // Size range from 60 to 100
    }

    // Method to calculate random rotation based on position
    calculateRotation() {
        const seed = this.position.x * this.position.y;
        return (seed % 360) * (Math.PI / 180); // Convert degrees to radians
    }

    // Small deterministic random so the same bush always looks the same
    createRandom() {
        let s = (Math.floor(Math.abs(this.position.x * 73856093) ^ Math.abs(this.position.y * 19349663)) % 2147483647) || 1;
        return () => {
            s = (s * 48271) % 2147483647;
            return s / 2147483647;
        };
    }

    // Lumpy outline made of overlapping leaf clusters
    buildLobes(size, rand, count) {
        const lobes = [];
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 / count) * i + (rand() - 0.5) * 0.35;
            const dist = size * (0.62 + rand() * 0.14);
            lobes.push({
                x: Math.cos(angle) * dist,
                y: Math.sin(angle) * dist,
                r: size * (0.34 + rand() * 0.14)
            });
        }
        return lobes;
    }

    drawLobes(g, lobes, core, fill) {
        g.beginPath();
        lobes.forEach((l) => {
            g.moveTo(l.x + l.r, l.y);
            g.arc(l.x, l.y, l.r, 0, Math.PI * 2);
        });
        g.moveTo(core, 0);
        g.arc(0, 0, core, 0, Math.PI * 2);
        g.fillStyle = fill;
        g.fill();
    }

    buildSprite() {
        const size = this.size;
        const rand = this.createRandom();
        const extent = Math.ceil(size * 1.45);
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = extent * 2 * CACHE_SCALE;
        const g = canvas.getContext("2d");
        g.scale(CACHE_SCALE, CACHE_SCALE);
        g.translate(extent, extent);

        const lobes = this.buildLobes(size, rand, 9);
        const innerLobes = this.buildLobes(size * 0.62, rand, 7);
        const crownLobes = this.buildLobes(size * 0.3, rand, 5);

        // Soft shadow so the bush sits on the floor
        g.save();
        g.translate(size * 0.06, size * 0.1);
        g.filter = "blur(6px)";
        this.drawLobes(g, lobes, size * 0.7, "rgba(2, 0, 12, 0.55)");
        g.restore();

        // Dark outer layer with a teal rim: sits well on the violet background
        const pal = DailyRewards.bushPalette() || ["#145a3e", "#1b7249", "#2a8f5c", "#7ff0a8", "#3fbf7f"];
        this.drawLobes(g, lobes, size * 0.7, pal[0]);
        // Lighter band just inside the edge gives volume without outlines
        this.drawLobes(g, this.buildLobes(size * 0.86, this.createRandom(), 9), size * 0.6, pal[1]);

        // Mid layer
        this.drawLobes(g, innerLobes, size * 0.42, pal[2]);

        // Light crown
        const crown = g.createRadialGradient(-size * 0.12, -size * 0.14, 0, 0, 0, size * 0.5);
        crown.addColorStop(0, pal[3]);
        crown.addColorStop(1, pal[4]);
        this.drawLobes(g, crownLobes, size * 0.22, crown);

        // A few leaf highlights
        g.fillStyle = "rgba(220, 255, 235, 0.35)";
        for (let i = 0; i < 6; i++) {
            const a = rand() * Math.PI * 2;
            const d = size * (0.15 + rand() * 0.5);
            g.beginPath();
            g.ellipse(Math.cos(a) * d, Math.sin(a) * d, size * 0.07, size * 0.035, a, 0, Math.PI * 2);
            g.fill();
        }

        this.sprite = canvas;
        this.spriteExtent = extent;
        this.spriteKey = DailyRewards.bushKey();
    }

    // Rendering
    render(context, camera) {
        if (!this.sprite || this.spriteKey !== DailyRewards.bushKey()) this.buildSprite();

        // Adjust position based on camera offset
        const x = this.position.x - camera.x;
        const y = this.position.y - camera.y;

        context.save();
        context.translate(x, y);
        context.rotate(this.rotation);
        context.drawImage(this.sprite, -this.spriteExtent, -this.spriteExtent, this.spriteExtent * 2, this.spriteExtent * 2);
        context.restore();
    }
}
