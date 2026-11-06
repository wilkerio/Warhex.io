// Busca vídeos verticais com licença de uso comercial e baixa com registro de crédito.
// Uso: node ferramentas/video/buscar-video.mjs "<termo>" <pasta-destino> [quantidade]
// Fontes: Pexels Videos (PEXELS_API_KEY), Pixabay Videos (PIXABAY_API_KEY). Sem chave, a fonte é pulada.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

const [, , termo, destinoArg, qtdArg] = process.argv;
if (!termo || !destinoArg) {
  console.error('Uso: node buscar-video.mjs "<termo>" <pasta-destino> [quantidade]');
  process.exit(1);
}
const qtd = Number(qtdArg ?? 4);
const destino = resolve(destinoArg);
mkdirSync(destino, { recursive: true });

// .env simples (CHAVE=valor por linha)
if (existsSync('.env')) {
  for (const linha of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*([^\s#]*)/);
    if (m && m[2] && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

// prefere arquivo vertical mais próximo de 1080 de largura
const melhor = (arquivos) => arquivos
  .filter((a) => a.height >= a.width && a.width >= 540)
  .sort((a, b) => Math.abs(a.width - 1080) - Math.abs(b.width - 1080))[0];

async function pexels() {
  const key = process.env.PEXELS_API_KEY;
  if (!key) return [];
  const r = await fetch(`https://api.pexels.com/videos/search?query=${encodeURIComponent(termo)}&per_page=${qtd * 2}&orientation=portrait`, { headers: { Authorization: key } });
  if (!r.ok) return [];
  const j = await r.json();
  return j.videos.map((v) => {
    const f = melhor(v.video_files.map((x) => ({ url: x.link, width: x.width, height: x.height })));
    return f && { fonte: 'pexels', url: f.url, largura: f.width, altura: f.height, duracao: v.duration, autor: v.user?.name, pagina: v.url, licenca: 'Pexels License (uso comercial, atribuição opcional)' };
  }).filter(Boolean);
}

async function pixabay() {
  const key = process.env.PIXABAY_API_KEY;
  if (!key) return [];
  const r = await fetch(`https://pixabay.com/api/videos/?key=${key}&q=${encodeURIComponent(termo)}&per_page=${Math.max(3, qtd * 2)}&safesearch=true`);
  if (!r.ok) return [];
  const j = await r.json();
  return j.hits.map((v) => {
    const f = melhor(Object.values(v.videos).filter((x) => x.url));
    return f && { fonte: 'pixabay', url: f.url, largura: f.width, altura: f.height, duracao: v.duration, autor: v.user, pagina: v.pageURL, licenca: 'Pixabay Content License (uso comercial, atribuição opcional)' };
  }).filter(Boolean);
}

if (!process.env.PEXELS_API_KEY && !process.env.PIXABAY_API_KEY) {
  console.error('Sem chave de API: preencha PEXELS_API_KEY e/ou PIXABAY_API_KEY no .env (ver .env.example).');
  process.exit(1);
}
const resultados = [...(await pexels()), ...(await pixabay())].slice(0, qtd);
if (!resultados.length) {
  console.error('Nenhum vídeo vertical encontrado. Tente outro termo (em inglês costuma render mais).');
  process.exit(1);
}

const creditosArq = join(destino, 'creditos.json');
const registro = existsSync(creditosArq) ? JSON.parse(readFileSync(creditosArq, 'utf8')) : [];
const base = termo.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30);
for (const [i, v] of resultados.entries()) {
  try {
    const r = await fetch(v.url);
    if (!r.ok) continue;
    const arquivo = `${base}-${v.fonte}-${String(i + 1).padStart(2, '0')}.mp4`;
    writeFileSync(join(destino, arquivo), Buffer.from(await r.arrayBuffer()));
    registro.push({ arquivo, termo, ...v });
    console.log(`${arquivo} — ${v.largura}x${v.altura}, ${v.duracao}s — ${v.autor} (${v.licenca})`);
  } catch {
    // vídeo indisponível: pula
  }
}
writeFileSync(creditosArq, JSON.stringify(registro, null, 2));
console.log(`créditos em ${creditosArq}`);
