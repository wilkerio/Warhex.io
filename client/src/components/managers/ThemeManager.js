export default class ThemeManager {
    static currentTheme = 'universe'; // Static property to hold the current theme
    static currentThemeProperties = {}; // Static property to hold the current theme properties

    constructor() {
        this.themeProperties = {
            universe: {
                background: "#050010",
                lineColor: "#ffffff18",
                protectionColor: "#ff000040",
                selectionColor: "rgba(255, 255, 255, 0.15)",
                selectionStroke:  "rgba(255, 255, 255, 0.3)",
                darkColor: "#666666",
                outlineWidth: 8,
                lanePad: 20,
                backgroundColor: "#050010",
                outerColor: "rgba(0, 0, 0, 0.8)",
                indicatorColor: "rgba(176,150,255,0.55)",
                turretColor: "#a8a8a8",
                bulletColor: "#a8a8a8",
                redColor: "rgba(255, 0, 0, 0.6)",
                targetColor: "#b4b4b4",
            },
        };

        const savedTheme = localStorage.getItem('theme');
        const initialTheme = this.themeProperties[savedTheme] ? savedTheme : 'universe';
        this.applyTheme(initialTheme);
    }

    applyTheme(savedTheme) {
        ThemeManager.currentTheme = this.themeProperties[savedTheme] ? savedTheme : 'universe';
        localStorage.setItem('theme', ThemeManager.currentTheme);

        // Save the current theme properties
        ThemeManager.currentThemeProperties = this.themeProperties[ThemeManager.currentTheme];

        // Apply background style to root; body transparent when using canvas background
        document.documentElement.style.background = ThemeManager.currentThemeProperties.background;
        document.body.style.background = 'transparent';

        // Warhex ships a single theme: animated universe background
        this._createUniverseBackground();

        this._updateTextColors();
    }

    _updateTextColors() {
        const changelogElement = document.getElementById('changelog');
        const metricsElement = document.getElementById('game-metrics');

        if (!changelogElement || !metricsElement) return;
        const themeTextColor = ThemeManager.currentThemeProperties?.textColor;
        if (themeTextColor) {
            changelogElement.style.color = themeTextColor;
            metricsElement.style.color = themeTextColor;
            return;
        }
        changelogElement.style.color = 'white';
        metricsElement.style.color = 'white';
    }

    _createUniverseBackground() {
        // avoid duplicate
        this._removeUniverseBackground();

        // Clean up any old tiled star element that may cause grid artifacts
        const oldStars = document.getElementById('universe-stars');
        if (oldStars) oldStars.remove();

        const c = document.createElement('canvas');
        c.id = 'bg';
        c.style.position = 'fixed';
        c.style.inset = '0';
        c.style.zIndex = '-1';
        c.style.pointerEvents = 'none';
        document.body.appendChild(c);
        const x = c.getContext('2d');

        // Ajusta o tamanho do canvas
        const resize = () => {
            c.width = innerWidth;
            c.height = innerHeight;
        };
        resize();
        this._universeResize = resize;
        addEventListener('resize', resize);

        // Everything below is pre-rendered once (and on resize); each frame only
        // blits a few images, so the backdrop stays cheap on weak PCs.
        const makeCanvas = (w, h) => {
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            return canvas;
        };

        // Two star layers that tile seamlessly; the far one moves less with the camera
        const makeStarTile = (size, count, minR, maxR, alpha) => {
            const tile = makeCanvas(size, size);
            const g = tile.getContext('2d');
            for (let i = 0; i < count; i++) {
                const r = minR + Math.random() * (maxR - minR);
                g.globalAlpha = alpha * (0.45 + Math.random() * 0.55);
                g.fillStyle = Math.random() < 0.25 ? '#9fe9ff' : '#d6ccff';
                g.beginPath();
                g.arc(Math.random() * size, Math.random() * size, r, 0, Math.PI * 2);
                g.fill();
            }
            return tile;
        };
        const farStars = makeStarTile(512, 140, 0.4, 0.9, 0.55);
        const nearStars = makeStarTile(768, 60, 0.8, 1.5, 0.8);

        // Soft violet/cyan nebulae on a large tile, very low opacity
        const nebula = makeCanvas(1600, 1600);
        {
            const g = nebula.getContext('2d');
            const blobs = [
                [380, 420, 520, '143, 107, 255', 0.10],
                [1180, 360, 460, '96, 234, 255', 0.06],
                [900, 1150, 600, '143, 107, 255', 0.07],
                [250, 1250, 380, '96, 234, 255', 0.05],
                [1400, 1350, 420, '190, 90, 255', 0.05]
            ];
            blobs.forEach(([cx, cy, r, rgb, a]) => {
                const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
                grad.addColorStop(0, `rgba(${rgb}, ${a})`);
                grad.addColorStop(1, `rgba(${rgb}, 0)`);
                g.fillStyle = grad;
                g.fillRect(cx - r, cy - r, r * 2, r * 2);
            });
        }

        // Vignette pulls the eye to the centre of the screen
        let vignette = null;
        const buildVignette = () => {
            vignette = makeCanvas(c.width, c.height);
            const g = vignette.getContext('2d');
            const cx = c.width / 2;
            const cy = c.height / 2;
            const grad = g.createRadialGradient(cx, cy, Math.min(cx, cy) * 0.55, cx, cy, Math.hypot(cx, cy));
            grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
            grad.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
            g.fillStyle = grad;
            g.fillRect(0, 0, c.width, c.height);
        };
        buildVignette();
        const baseResize = this._universeResize;
        this._universeResize = () => {
            baseResize();
            buildVignette();
        };
        removeEventListener('resize', baseResize);
        addEventListener('resize', this._universeResize);

        const drawTiled = (tile, offsetX, offsetY) => {
            const w = tile.width;
            const h = tile.height;
            const ox = ((offsetX % w) + w) % w;
            const oy = ((offsetY % h) + h) % h;
            for (let tx = -ox; tx < c.width; tx += w) {
                for (let ty = -oy; ty < c.height; ty += h) {
                    x.drawImage(tile, tx, ty);
                }
            }
        };

        const loop = () => {
            // Renderer publishes the camera each frame; parallax follows it
            const cam = ThemeManager.cameraParallax || { x: 0, y: 0 };
            x.fillStyle = '#050010';
            x.fillRect(0, 0, c.width, c.height);
            drawTiled(nebula, cam.x * 0.03, cam.y * 0.03);
            drawTiled(farStars, cam.x * 0.06, cam.y * 0.06);
            drawTiled(nearStars, cam.x * 0.14, cam.y * 0.14);
            x.drawImage(vignette, 0, 0);
            this._universeRAF = requestAnimationFrame(loop);
        };
        loop();
    }

    _removeUniverseBackground() {
        if (this._universeRAF) {
            cancelAnimationFrame(this._universeRAF);
            this._universeRAF = null;
        }
        if (this._universeResize) {
            removeEventListener('resize', this._universeResize);
            this._universeResize = null;
        }
        const existing = document.getElementById('bg');
        if (existing) existing.remove();
        const oldStars = document.getElementById('universe-stars');
        if (oldStars) oldStars.remove();
    }
}
