// Busca música de fundo com licença de uso comercial (Openverse, sem chave) e baixa com registro de crédito.
// Uso: node ferramentas/video/buscar-musica.mjs "<termo>" <pasta-destino> [quantidade]
// Prefere CC0 (sem atribuição); CC BY entra com crédito obrigatório anotado em creditos.json.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

const [, , termo, destinoArg, qtdArg] = process.argv;
if (!termo || !destinoArg) {
  console.error('Uso: node buscar-musica.mjs "<termo>" <pasta-destino> [quantidade]');
  process.exit(1);
}
const qtd = Number(qtdArg ?? 3);
const destino = resolve(destinoArg);
mkdirSync(destino, { recursive: true });

const url = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(termo)}&license_type=commercial&page_size=${qtd * 4}`;
const r = await fetch(url);
if (!r.ok) {
  console.error(`Openverse respondeu ${r.status}.`);
  process.exit(1);
}
const j = await r.json();
const faixas = j.results
  .filter((a) => a.url && (a.duration ?? 0) >= 30000)                 // pelo menos 30 s
  .sort((a, b) => (a.license === 'cc0' ? -1 : 0) - (b.license === 'cc0' ? -1 : 0))
  .slice(0, qtd);
if (!faixas.length) {
  console.error('Nenhuma faixa com licença comercial encontrada. Tente outro termo (em inglês).');
  process.exit(1);
}

const creditosArq = join(destino, 'creditos.json');
const registro = existsSync(creditosArq) ? JSON.parse(readFileSync(creditosArq, 'utf8')) : [];
for (const [i, a] of faixas.entries()) {
  try {
    const d = await fetch(a.url);
    if (!d.ok) continue;
    const ext = (a.filetype || 'mp3').replace(/[^a-z0-9]/gi, '');
    const arquivo = `${termo.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}-${String(i + 1).padStart(2, '0')}.${ext}`;
    writeFileSync(join(destino, arquivo), Buffer.from(await d.arrayBuffer()));
    const licenca = `${a.license.toUpperCase()} ${a.license_version ?? ''}`.trim() + (['cc0', 'pdm'].includes(a.license) ? ' (sem atribuição)' : ' (EXIGE crédito na legenda)');
    registro.push({ arquivo, termo, titulo: a.title, autor: a.creator, fonte: a.source, pagina: a.foreign_landing_url, duracao_s: Math.round(a.duration / 1000), licenca });
    console.log(`${arquivo} — "${a.title}" de ${a.creator} (${a.source}, ${Math.round(a.duration / 1000)}s) — ${licenca}`);
  } catch {
    // faixa indisponível: pula
  }
}
writeFileSync(creditosArq, JSON.stringify(registro, null, 2));
console.log(`créditos em ${creditosArq}`);
