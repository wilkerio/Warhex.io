// Exporta cada .slide de um HTML como PNG no tamanho nativo (ex.: 1080x1350).
// Uso: node ferramentas/visual/exportar.mjs <arquivo.html> [pasta-saida]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [, , htmlArg, outArg] = process.argv;
if (!htmlArg) {
  console.error('Uso: node exportar.mjs <arquivo.html> [pasta-saida]');
  process.exit(1);
}

const html = resolve(htmlArg);
const out = resolve(outArg ?? join(dirname(html), 'png'));
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 1500 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(html).href + '?export', { waitUntil: 'networkidle' });
await page.evaluate(() => document.documentElement.classList.add('export'));
await page.evaluate(() => document.fonts.ready);

const slides = await page.$$('.slide');
for (const [i, slide] of slides.entries()) {
  const file = join(out, `slide-${String(i + 1).padStart(2, '0')}.png`);
  // .slide.transparente → PNG com fundo transparente (ex.: logos)
  const transparente = await slide.evaluate((e) => e.classList.contains('transparente'));
  await slide.screenshot({ path: file, omitBackground: transparente });
  console.log(file);
}
await browser.close();
console.log(`${slides.length} slide(s) exportado(s) em ${out}`);
