// Captura quadros-chave de um reel para revisão. Uso: node quadros.mjs <reel.html> <pasta-saida> <t1> <t2> ...
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
const [, , html, out, ...ts] = process.argv;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto(pathToFileURL(html).href + '?render', { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready);
for (const t of ts) { await p.evaluate((t) => window.renderAt(t), Number(t)); await p.screenshot({ path: `${out}/q-${t}.jpg`, type: 'jpeg', quality: 70 }); }
await b.close();
