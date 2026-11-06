// Renderiza um vídeo horizontal 1920x1080: <pasta>/video.html (window.renderAt async) + audio/mix.wav -> <pasta>/video.mp4
// Uso: node ferramentas/video/renderizar-yt.mjs <pasta> [fps]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { resolve, join } from 'node:path';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const pasta = resolve(process.argv[2]); const fps = Number(process.argv[3] ?? 30);
const audio = join(pasta, 'audio', 'mix.wav'); const saida = join(pasta, 'video.mp4');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(join(pasta, 'video.html')).href + '?render', { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForFunction(() => typeof window.renderAt === 'function' && window.TIMING);
const total = await page.evaluate(() => window.TIMING.total); const quadros = Math.ceil(total * fps);
const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-'];
if (existsSync(audio)) args.push('-i', audio);
args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(fps));
if (existsSync(audio)) args.push('-c:a', 'aac', '-b:a', '192k', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-shortest');
args.push('-movflags', '+faststart', saida);
const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
const ini = Date.now();
for (let i = 0; i < quadros; i++) {
  await page.evaluate((t) => window.renderAt(t), i / fps);
  const img = await page.screenshot({ type: 'jpeg', quality: 92 });
  if (!ff.stdin.write(img)) await new Promise((r) => ff.stdin.once('drain', r));
  if (i % fps === 0) process.stdout.write(`\r${(i / fps).toFixed(0)}s / ${total.toFixed(0)}s`);
}
ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await browser.close();
console.log(`\n${quadros} quadros em ${((Date.now() - ini) / 1000).toFixed(0)}s -> ${saida}`);
