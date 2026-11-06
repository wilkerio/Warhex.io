// Busca imagens com licença de uso comercial e baixa com registro de atribuição.
// Uso: node ferramentas/visual/buscar-imagem.mjs "<termo>" <pasta-destino> [quantidade]
// Fontes: Pexels (PEXELS_API_KEY), Unsplash (UNSPLASH_ACCESS_KEY), Openverse (sem chave, só licenças comerciais).
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

const [, , termo, destinoArg, qtdArg] = process.argv;
if (!termo || !destinoArg) {
  console.error('Uso: node buscar-imagem.mjs "<termo>" <pasta-destino> [quantidade]');
  process.exit(1);
}
const qtd = Number(qtdArg ?? 6);
const destino = resolve(destinoArg);
mkdirSync(destino, { recursive: true });

// .env simples (CHAVE=valor por linha)
if (existsSync('.env')) {
  for (const linha of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

async function pexels() {
  const key = process.env.PEXELS_API_KEY;
  if (!key) return [];
  const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(termo)}&per_page=${qtd}&orientation=portrait`, { headers: { Authorization: key } });
  if (!r.ok) return [];
  const j = await r.json();
  return j.photos.map((p) => ({ fonte: 'pexels', url: p.src.large2x, autor: p.photographer, pagina: p.url, licenca: 'Pexels License (uso comercial, atribuição opcional)' }));
}

async function unsplash() {
  const key = process.env.UNSPLASH_ACCESS_KEY;
  if (!key) return [];
  const r = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(termo)}&per_page=${qtd}&orientation=portrait`, { headers: { Authorization: `Client-ID ${key}` } });
  if (!r.ok) return [];
  const j = await r.json();
  return j.results.map((p) => ({ fonte: 'unsplash', url: `${p.urls.raw}&w=1600&q=85`, autor: p.user.name, pagina: p.links.html, licenca: 'Unsplash License (uso comercial, atribuição recomendada)', download_location: p.links.download_location }));
}

async function openverse() {
  const r = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(termo)}&license_type=commercial&page_size=${qtd}`);
  if (!r.ok) return [];
  const j = await r.json();
  return j.results.map((p) => ({ fonte: 'openverse', url: p.url, autor: p.creator ?? 'desconhecido', pagina: p.foreign_landing_url, licenca: `${p.license.toUpperCase()} ${p.license_version ?? ''}`.trim() + (p.license === 'cc0' || p.license === 'pdm' ? ' (sem atribuição)' : ' (EXIGE atribuição)') }));
}

const resultados = [...(await pexels()), ...(await unsplash()), ...(await openverse())].slice(0, qtd);
if (!resultados.length) {
  console.error('Nenhuma imagem encontrada. Tente outro termo (em inglês costuma render mais).');
  process.exit(1);
}

const registro = [];
for (const [i, img] of resultados.entries()) {
  try {
    const r = await fetch(img.url);
    if (!r.ok) continue;
    const ext = (r.headers.get('content-type') ?? '').includes('png') ? 'png' : 'jpg';
    const arquivo = `${img.fonte}-${String(i + 1).padStart(2, '0')}.${ext}`;
    writeFileSync(join(destino, arquivo), Buffer.from(await r.arrayBuffer()));
    // Unsplash exige registrar o download pela API
    if (img.download_location) fetch(`${img.download_location}&client_id=${process.env.UNSPLASH_ACCESS_KEY}`).catch(() => {});
    registro.push({ arquivo, ...img });
    console.log(`${arquivo} — ${img.autor} (${img.licenca})`);
  } catch {
    // imagem indisponível: pula
  }
}
writeFileSync(join(destino, 'creditos.json'), JSON.stringify(registro, null, 2));
console.log(`${registro.length} imagem(ns) em ${destino} — créditos em creditos.json`);
