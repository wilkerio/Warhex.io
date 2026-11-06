// Renderiza reel.html quadro a quadro (window.renderAt(t)) e junta com audio/mix.wav em MP4 1080x1920.
// Uso: node ferramentas/video/renderizar.mjs <pasta-do-reel> [fps]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { resolve, join } from 'node:path';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Opcional: --16x9 renderiza em 1920x1080 (vídeo horizontal).
const horizontal = process.argv.includes('--16x9');
const [, , pastaArg, fpsArg] = process.argv.filter(a => a !== '--16x9');
const [W, H] = [1920, 1080];
if (!pastaArg) {
  console.error('Uso: node renderizar.mjs <pasta-do-reel> [fps]');
  process.exit(1);
}
const pasta = resolve(pastaArg);
const fps = Number(fpsArg ?? 30);
const audio = join(pasta, 'audio', 'mix.wav');
const saida = join(pasta, 'youtube', 'lancamento-16x9.mp4');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(join(pasta, 'youtube', 'reel-16x9.html')).href + '?render', { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForFunction(() => typeof window.renderAt === 'function' && window.TIMING);
const total = await page.evaluate(() => window.TIMING.total);
const quadros = Math.ceil(total * fps);

const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-'];
if (existsSync(audio)) args.push('-i', audio);
args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(fps));
if (existsSync(audio)) args.push('-c:a', 'aac', '-b:a', '192k', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-shortest');
args.push('-movflags', '+faststart', saida);
const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });

const inicio = Date.now();
for (let i = 0; i < quadros; i++) {
  await page.evaluate((t) => window.renderAt(t), i / fps);
  const img = await page.screenshot({ type: 'jpeg', quality: 92 });
  if (!ff.stdin.write(img)) await new Promise((r) => ff.stdin.once('drain', r));
  if (i % fps === 0) process.stdout.write(`\r${(i / fps).toFixed(0)}s / ${total.toFixed(0)}s`);
}
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
await browser.close();
console.log(`\n${quadros} quadros em ${((Date.now() - inicio) / 1000).toFixed(0)}s → ${saida}`);
