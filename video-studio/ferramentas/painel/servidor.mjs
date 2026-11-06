// Painel local do Sistema de Conteúdo.
// Uso: npm run painel  →  http://localhost:4321
// Só escuta em 127.0.0.1. Executa o Claude Code em modo -p dentro da raiz do repositório.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const MARCAS = path.join(RAIZ, 'marcas');
const ENTRADA = path.join(MARCAS, '_entrada');
const PORTA = Number(process.env.PAINEL_PORTA || 4321);

// ---------- claude ----------
function acharClaude() {
  const casa = os.homedir();
  const candidatos = [
    process.env.CLAUDE_BIN,
    path.join(casa, '.local', 'bin', 'claude.exe'),
    path.join(casa, '.local', 'bin', 'claude'),
  ];
  const ext = path.join(casa, '.vscode', 'extensions');
  if (fs.existsSync(ext)) {
    for (const d of fs.readdirSync(ext).filter(n => n.startsWith('anthropic.claude-code')).sort().reverse()) {
      candidatos.push(path.join(ext, d, 'resources', 'native-binary', 'claude.exe'));
    }
  }
  return candidatos.find(c => c && fs.existsSync(c)) || 'claude';
}
const CLAUDE = acharClaude();

const PERMITIDAS = [
  'Read', 'Write', 'Edit', 'Glob', 'Grep', 'Skill', 'WebSearch', 'WebFetch', 'TodoWrite',
  'Bash(python:*)', 'Bash(py:*)', 'Bash(node:*)', 'Bash(npm run:*)',
  'Bash(ffmpeg:*)', 'Bash(ffprobe:*)', 'Bash(ls:*)', 'Bash(cat:*)', 'Bash(mkdir:*)', 'Bash(cp:*)',
];
const BLOQUEADAS = ['Bash(git commit:*)', 'Bash(git push:*)', 'Bash(winget:*)', 'Bash(rm:*)', 'Bash(npm install:*)', 'Bash(pip install:*)'];

const REGRAS_PAINEL = `
[Pedido feito pelo painel local — modo sem perguntas]
- Não use AskUserQuestion: decida pelo padrão mais sensato do sistema e diga o que decidiu.
- Se faltar algo essencial (ex.: logo da empresa), pare e diga exatamente o que falta.
- Não faça git commit/push nem instale programas.
- Ao terminar, liste as pastas/arquivos entregues (caminho relativo à raiz).`;

// ---------- marcas e peças ----------
const lerTexto = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const ehDir = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const rel = p => path.relative(RAIZ, p).split(path.sep).join('/');

function nomeDaMarca(slug) {
  const t = lerTexto(path.join(MARCAS, slug, 'briefing.md'));
  const m = t.match(/^#\s*Briefing\s*[—-]\s*(.+)$/m);
  return m ? m[1].trim() : slug;
}

function logoDaMarca(slug) {
  const pasta = path.join(MARCAS, slug, 'assets', 'logo');
  if (!ehDir(pasta)) return null;
  const arqs = fs.readdirSync(pasta);
  const pref = ['simbolo-claro.png', 'simbolo.svg', 'simbolo-claro.svg', 'logo-claro.png', 'logo-claro.svg', 'logo-escuro.png'];
  const achado = pref.find(p => arqs.includes(p)) || arqs.find(a => /\.(png|svg|jpe?g)$/i.test(a));
  return achado ? rel(path.join(pasta, achado)) : null;
}

function listarArquivos(dir, filtro) {
  if (!ehDir(dir)) return [];
  return fs.readdirSync(dir).filter(filtro).sort().map(a => rel(path.join(dir, a)));
}

function descreverPasta(dir, tipo) {
  const nome = path.basename(dir);
  const mp4s = listarArquivos(dir, a => /\.mp4$/i.test(a));
  const capaArq = ['capa.png', 'capa-previa.png'].find(c => fs.existsSync(path.join(dir, c)));
  let imagens = listarArquivos(path.join(dir, 'png'), a => /\.png$/i.test(a));
  if (!imagens.length && tipo !== 'reel') imagens = listarArquivos(dir, a => /\.png$/i.test(a));
  const pub = path.join(dir, 'publicacao.md');
  const data = (nome.match(/^\d{4}-\d{2}-\d{2}/) || [''])[0];
  const titulo = nome.replace(/^\d{4}-\d{2}-\d{2}-?/, '').replace(/-/g, ' ') || nome;
  let mtime = 0;
  try { mtime = fs.statSync(dir).mtimeMs; } catch {}
  return {
    tipo, pasta: rel(dir), titulo, data, mtime,
    videos: tipo === 'reel' || tipo === 'entrega' ? mp4s : [],
    capa: capaArq ? rel(path.join(dir, capaArq)) : (tipo === 'reel' ? null : imagens[0] || null),
    imagens: tipo === 'reel' ? [] : imagens,
    publicacao: fs.existsSync(pub) ? rel(pub) : null,
  };
}

function pecasDaMarca(slug) {
  const base = path.join(MARCAS, slug);
  const pecas = [];
  for (const [sub, tipo] of [['reels', 'reel'], ['visuais', 'visual'], ['entregas', 'entrega']]) {
    const d = path.join(base, sub);
    if (!ehDir(d)) continue;
    for (const n of fs.readdirSync(d)) {
      if (ehDir(path.join(d, n))) pecas.push(descreverPasta(path.join(d, n), tipo));
    }
  }
  const dPlanos = path.join(base, 'planos');
  if (ehDir(dPlanos)) {
    for (const n of fs.readdirSync(dPlanos).filter(a => a.endsWith('.md'))) {
      const f = path.join(dPlanos, n);
      pecas.push({
        tipo: 'plano', pasta: rel(f), arquivo: rel(f),
        titulo: n.replace(/^\d{4}-\d{2}-\d{2}-?/, '').replace(/\.md$/, '').replace(/-/g, ' '),
        data: (n.match(/^\d{4}-\d{2}-\d{2}/) || [''])[0], mtime: fs.statSync(f).mtimeMs,
      });
    }
  }
  return pecas.sort((a, b) => (b.data + b.mtime).localeCompare(a.data + a.mtime) || b.mtime - a.mtime);
}

function listarMarcas() {
  if (!ehDir(MARCAS)) return [];
  return fs.readdirSync(MARCAS)
    .filter(s => !s.startsWith('_') && fs.existsSync(path.join(MARCAS, s, 'briefing.md')))
    .map(slug => {
      const pecas = pecasDaMarca(slug);
      const ident = lerTexto(path.join(MARCAS, slug, 'identidade-visual.md'));
      const cor = (ident.match(/--(?:primaria|destaque)[^:]*:\s*(#[0-9a-f]{3,8})/i) || [])[1] || null;
      return {
        slug, nome: nomeDaMarca(slug), logo: logoDaMarca(slug), cor,
        completa: !!logoDaMarca(slug) && !!cor,
        contagem: {
          reels: pecas.filter(p => p.tipo === 'reel' || p.tipo === 'entrega').length,
          visuais: pecas.filter(p => p.tipo === 'visual').length,
          planos: pecas.filter(p => p.tipo === 'plano').length,
        },
        skillPropria: fs.existsSync(path.join(RAIZ, '.claude', 'skills', slug, 'SKILL.md')),
      };
    });
}

// Dados atuais da empresa para o formulário de edição (lidos do briefing e da identidade).
function dadosDaMarca(slug) {
  const b = lerTexto(path.join(MARCAS, slug, 'briefing.md'));
  const ident = lerTexto(path.join(MARCAS, slug, 'identidade-visual.md'));
  const achar = re => (b.match(re) || [])[1] || '';
  const linhaSite = b.split('\n').find(l => /\bsite\b/i.test(l) && /[a-z0-9-]+\.(com|app|io|net|org)(\.br)?\b/i.test(l)) || '';
  const site = (linhaSite.match(/((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|app|io|net|org)(?:\.br)?(?:\/[^\s,)]*)?)/i) || [])[1] || '';
  const cores = [...ident.matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,8})/gi)]
    .filter((m, i, todos) => todos.findIndex(x => x[2].toLowerCase() === m[2].toLowerCase()) === i)
    .slice(0, 6).map(m => `${m[1]} ${m[2]}`).join(', ');
  return {
    nome: nomeDaMarca(slug), site,
    instagram: achar(/Instagram[^@\n]*?(@[\w.]+)/i),
    tiktok: achar(/TikTok[^@\n]*?(@[\w.]+)/i),
    linkedin: achar(/(linkedin\.com\/[^\s)|,]+)/i),
    whatsapp: achar(/WhatsApp[^\d\n]{0,20}(\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4})/i),
    cores, logo: logoDaMarca(slug),
  };
}

// ---------- montagem do pedido ----------
const limpar = s => String(s ?? '').replace(/\r/g, '').trim();

function montarPrompt(p) {
  const empresa = limpar(p.empresa).replace(/[^a-z0-9_-]/gi, '');
  const acao = limpar(p.acao);
  const texto = limpar(p.texto);
  const o = p.opcoes || {};
  const linhas = [];

  if (acao === 'cadastrar') {
    linhas.push(`/cadastrar-empresa ${limpar(o.nome)} ${limpar(o.site)} ${limpar(o.arroba)}`.trim());
    if (o.cores) linhas.push(`Cores informadas: ${limpar(o.cores)}`);
    if (o.pastaArquivos) linhas.push(`Arquivos enviados pelo painel (logo, fotos, manual) em: ${o.pastaArquivos} — mover para marcas/<slug>/assets/.`);
    if (texto) linhas.push(`Observações: ${texto}`);
  } else if (acao === 'editar') {
    const antes = dadosDaMarca(empresa);
    const rotulos = { nome: 'Nome', site: 'Site', instagram: 'Instagram', tiktok: 'TikTok', linkedin: 'LinkedIn', whatsapp: 'WhatsApp', cores: 'Cores' };
    const mudancas = Object.entries(rotulos)
      .filter(([k]) => limpar(o[k]) !== limpar(antes[k]))
      .map(([k, r]) => `- ${r}: ${limpar(antes[k]) || '(vazio)'} → ${limpar(o[k]) || '(remover)'}`);
    linhas.push(`/cadastrar-empresa ${empresa}`);
    linhas.push('Modo ATUALIZAR, pedido pelo painel. Não refaça o cadastro: mude só o necessário e preserve o resto.');
    linhas.push(mudancas.length ? `Mudanças nos dados:\n${mudancas.join('\n')}` : 'Dados de contato sem mudança.');
    if (o.pastaArquivos) linhas.push(`Arquivos novos (logo, fotos, manual) em: ${o.pastaArquivos} — mover para marcas/${empresa}/assets/ (logo → assets/logo/ nas versões clara/escura).`);
    if (texto) linhas.push(`O que mais mudou: ${texto}`);
    linhas.push('Se o site mudou (ou se for pedido), releia o site e atualize briefing.md (produto, planos/preço, oferta, dores, promessas). Cores ou logo novos → atualize identidade-visual.md. Registre a data da atualização no topo do briefing. No fim, liste o que mudou em cada arquivo.');
  } else if (acao === 'atualizar-site') {
    const site = limpar(o.site) || dadosDaMarca(empresa).site;
    linhas.push(`/cadastrar-empresa ${empresa}`);
    linhas.push(`Modo ATUALIZAR PELO SITE, pedido pelo painel. Site: ${site}`);
    linhas.push(`1. Releia o site inteiro: home e páginas internas principais (produto, planos/preços, sobre, contato). Se o WebFetch vier vazio (site em JavaScript), renderize com Playwright via node.
2. Extraia o DNA atual da marca no site: produto e módulos, planos e preços, oferta e CTA, promessas, dores, público, tom dos textos; e o visual — cores do CSS (variáveis, botões, fundos), fontes (font-family / Google Fonts) e logo (URL).
3. Compare com marcas/${empresa}/briefing.md, identidade-visual.md e voz.md.
4. ETAPA DE APROVAÇÃO: NÃO altere nenhum arquivo ainda. Mostre um relatório curto: tabela Item | No cadastro | No site agora | Ação proposta, cobrindo os itens acima ("sem mudança" quando igual; marque o que for incerto). Termine perguntando se pode aplicar.
5. Só depois que eu aprovar: aplique as mudanças, escreva "Atualizado pelo site em AAAA-MM-DD" no topo do briefing, salve logo novo em assets/logo/originais/ (não troque o logo oficial sem eu pedir) e registre em historico.md.`);
    if (texto) linhas.push(`Observação: ${texto}`);
  } else if (acao === 'reel') {
    const origem = o.origem || 'pesquisar';
    linhas.push(`/conteudo ${empresa} reel`);
    if (origem === 'colar') {
      linhas.push('Roteiro(s) do cliente abaixo — já aprovados, pode produzir. Se vierem vários, faça um reel por vez, na ordem, como na série Gervia.');
      linhas.push('---', texto, '---');
    } else if (origem === 'plano') {
      linhas.push(`Usar a peça do plano ${limpar(o.plano)}${texto ? `: ${texto}` : ' (a próxima ainda não produzida, conforme historico.md)'}.`);
    } else {
      linhas.push(`Pesquise o que está bombando no nicho agora e escreva o roteiro${texto ? ` sobre: ${texto}` : ''}.`);
      linhas.push('ETAPA DE APROVAÇÃO: pare depois de escrever o roteiro. Mostre o roteiro completo (cenas, falas, texto na tela, duração) e NÃO gere áudio nem renderize até eu aprovar.');
    }
    const extras = [];
    if (o.voz) extras.push(`voz ${o.voz}`);
    if (o.duracao) extras.push(`duração alvo ~${Number(o.duracao)}s`);
    if (o.pessoa) extras.push(`narração em ${o.pessoa} pessoa`);
    if (extras.length) linhas.push(`Opções: ${extras.join(', ')}.`);
  } else if (acao === 'clone') {
    linhas.push(`/conteudo ${empresa} clone ${limpar(o.link)}`);
    if (texto) linhas.push(`O que mudar: ${texto}`);
  } else if (acao === 'video1120') {
    linhas.push(`/1120`, texto);
  } else {
    linhas.push(`/conteudo ${empresa} ${acao} ${texto}`.trim());
  }
  linhas.push(REGRAS_PAINEL);
  return linhas.join('\n');
}

// ---------- execuções ----------
const execucoes = new Map(); // id -> {proc, eventos[], ouvintes:Set, fim, sessao}
let ativa = null;

function emitir(ex, ev) {
  ex.eventos.push(ev);
  const linha = `data: ${JSON.stringify(ev)}\n\n`;
  for (const res of ex.ouvintes) res.write(linha);
}

function resumirFerramenta(nome, ent = {}) {
  const r = v => (v ? String(v).replace(RAIZ, '').replace(/\\/g, '/').replace(/^\//, '') : '');
  switch (nome) {
    case 'Bash': return r(ent.command).slice(0, 140);
    case 'Read': case 'Write': case 'Edit': return r(ent.file_path);
    case 'Glob': case 'Grep': return r(ent.pattern);
    case 'Skill': return `/${ent.skill || ent.command || ''} ${ent.args || ''}`.trim();
    case 'WebSearch': return r(ent.query);
    case 'WebFetch': return r(ent.url);
    case 'TodoWrite': return `${(ent.todos || []).length} tarefas`;
    default: return r(JSON.stringify(ent)).slice(0, 120);
  }
}

function tratarLinha(ex, linha) {
  let m;
  try { m = JSON.parse(linha); } catch { return; }
  if (m.session_id && !ex.sessao) { ex.sessao = m.session_id; emitir(ex, { t: 'sessao', id: m.session_id }); }
  if (m.type === 'assistant' && m.message?.content) {
    for (const c of m.message.content) {
      if (c.type === 'text' && c.text?.trim()) emitir(ex, { t: 'texto', texto: c.text });
      if (c.type === 'tool_use') emitir(ex, { t: 'ferramenta', nome: c.name, resumo: resumirFerramenta(c.name, c.input) });
    }
  } else if (m.type === 'user' && Array.isArray(m.message?.content)) {
    for (const c of m.message.content) {
      if (c.type === 'tool_result' && c.is_error) {
        const txt = Array.isArray(c.content) ? c.content.map(x => x.text || '').join(' ') : String(c.content || '');
        emitir(ex, { t: 'aviso', texto: txt.slice(0, 300) });
      }
    }
  } else if (m.type === 'result') {
    ex.resultado = { texto: m.result || '', custo: m.total_cost_usd, duracao: m.duration_ms, erro: !!m.is_error };
  }
}

function iniciar(prompt, sessao) {
  const id = randomUUID();
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'default',
    '--allowedTools', ...PERMITIDAS, '--disallowedTools', ...BLOQUEADAS];
  if (sessao) args.push('--resume', sessao);
  const proc = spawn(CLAUDE, args, { cwd: RAIZ, windowsHide: true, env: process.env });
  const ex = { id, proc, eventos: [], ouvintes: new Set(), fim: false, sessao: sessao || null, inicio: Date.now() };
  execucoes.set(id, ex);
  ativa = id;

  emitir(ex, { t: 'inicio', prompt, em: ex.inicio });
  let buf = '';
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', d => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { tratarLinha(ex, buf.slice(0, i)); buf = buf.slice(i + 1); }
  });
  let errBuf = '';
  proc.stderr.setEncoding('utf8');
  proc.stderr.on('data', d => { errBuf += d; });
  proc.on('error', e => emitir(ex, { t: 'aviso', texto: `Não consegui abrir o Claude Code (${CLAUDE}): ${e.message}` }));
  proc.on('close', codigo => {
    if (buf.trim()) tratarLinha(ex, buf);
    ex.fim = true;
    if (ativa === id) ativa = null;
    const r = ex.resultado || {};
    emitir(ex, {
      t: 'fim', codigo, parado: !!ex.parado, sessao: ex.sessao,
      texto: r.texto || '', custo: r.custo, duracao: r.duracao || Date.now() - ex.inicio,
      erro: ex.parado ? false : (r.erro || codigo !== 0), stderr: errBuf.slice(-600),
    });
    for (const res of ex.ouvintes) res.end();
    ex.ouvintes.clear();
  });
  proc.stdin.end(prompt);
  return ex;
}

function parar(ex) {
  if (!ex || ex.fim) return;
  ex.parado = true;
  if (process.platform === 'win32') execFile('taskkill', ['/pid', String(ex.proc.pid), '/T', '/F'], () => {});
  else ex.proc.kill('SIGTERM');
}

// ---------- http ----------
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.pdf': 'application/pdf',
};

function json(res, codigo, dado) {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(dado));
}

function servirArquivo(req, res, arquivo) {
  let st;
  try { st = fs.statSync(arquivo); } catch { return json(res, 404, { erro: 'Arquivo não encontrado.' }); }
  if (!st.isFile()) return json(res, 404, { erro: 'Arquivo não encontrado.' });
  const tipo = TIPOS[path.extname(arquivo).toLowerCase()] || 'application/octet-stream';
  const faixa = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
  if (faixa) {
    const ini = faixa[1] ? Number(faixa[1]) : 0;
    const fim = faixa[2] ? Math.min(Number(faixa[2]), st.size - 1) : st.size - 1;
    res.writeHead(206, { 'Content-Type': tipo, 'Content-Range': `bytes ${ini}-${fim}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': fim - ini + 1 });
    return fs.createReadStream(arquivo, { start: ini, end: fim }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': tipo, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': tipo.startsWith('text/html') ? 'no-store' : 'no-cache' });
  fs.createReadStream(arquivo).pipe(res);
}

function lerCorpo(req, limite = 1e6) {
  return new Promise((ok, falha) => {
    const partes = []; let total = 0;
    req.on('data', c => { total += c.length; if (total > limite) { falha(new Error('Corpo grande demais.')); req.destroy(); } else partes.push(c); });
    req.on('end', () => ok(Buffer.concat(partes)));
    req.on('error', falha);
  });
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const rota = decodeURIComponent(url.pathname);
  try {
    if (req.method === 'GET' && (rota === '/' || rota === '/index.html')) return servirArquivo(req, res, path.join(AQUI, 'index.html'));

    if (req.method === 'GET' && rota === '/api/marcas') return json(res, 200, { marcas: listarMarcas(), ativa });

    let m;
    if (req.method === 'GET' && (m = rota.match(/^\/api\/marcas\/([\w-]+)\/dados$/))) return json(res, 200, dadosDaMarca(m[1]));

    if (req.method === 'GET' && (m = rota.match(/^\/api\/marcas\/([\w-]+)\/pecas$/))) return json(res, 200, { pecas: pecasDaMarca(m[1]) });

    if (req.method === 'GET' && rota.startsWith('/arq/')) {
      const alvo = path.resolve(RAIZ, rota.slice(5));
      if (!alvo.startsWith(MARCAS + path.sep)) return json(res, 403, { erro: 'Só arquivos dentro de marcas/.' });
      return servirArquivo(req, res, alvo);
    }

    if (req.method === 'GET' && rota === '/api/baixar') {
      const pasta = path.resolve(RAIZ, url.searchParams.get('pasta') || '');
      const formato = url.searchParams.get('formato') === 'png' ? 'png' : 'jpg';
      if (!pasta.startsWith(MARCAS + path.sep) || !ehDir(pasta)) return json(res, 400, { erro: 'Pasta inválida.' });
      const partes = rel(pasta).split('/');
      const nomeZip = `${partes[1]}-${path.basename(pasta)}-${formato}.zip`;
      const tmp = path.join(os.tmpdir(), `painel-${randomUUID()}.zip`);
      return execFile(process.platform === 'win32' ? 'python' : 'python3', [path.join(AQUI, 'baixar.py'), pasta, formato, tmp], { windowsHide: true }, erro => {
        if (erro) return json(res, 500, { erro: 'Não consegui montar o ZIP: ' + (erro.message || '').slice(0, 300) });
        const st = fs.statSync(tmp);
        res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': st.size, 'Content-Disposition': `attachment; filename="${nomeZip}"` });
        const s = fs.createReadStream(tmp);
        s.pipe(res);
        s.on('close', () => fs.rm(tmp, () => {}));
      });
    }

    if (req.method === 'POST' && rota === '/api/enviar') {
      const nome = path.basename(url.searchParams.get('nome') || 'arquivo').replace(/[^\w.\- ]/g, '_');
      const lote = (url.searchParams.get('lote') || '').replace(/[^\w-]/g, '') || new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const corpo = await lerCorpo(req, 60e6);
      const dir = path.join(ENTRADA, lote);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, nome), corpo);
      return json(res, 200, { pasta: rel(dir), arquivo: nome });
    }

    if (req.method === 'POST' && rota === '/api/executar') {
      if (ativa) return json(res, 409, { erro: 'Já tem um pedido rodando. Pare ou espere terminar.', id: ativa });
      const p = JSON.parse((await lerCorpo(req)).toString('utf8') || '{}');
      const prompt = p.continuar ? `${limpar(p.texto)}\n${REGRAS_PAINEL}` : montarPrompt(p);
      if (!limpar(p.texto) && (p.continuar || ['carrossel', 'post', 'resultado'].includes(p.acao)))
        return json(res, 400, { erro: 'Escreva o pedido antes de enviar.' });
      const ex = iniciar(prompt, p.continuar ? p.sessao : null);
      return json(res, 200, { id: ex.id });
    }

    if (req.method === 'GET' && (m = rota.match(/^\/api\/execucoes\/([\w-]+)\/eventos$/))) {
      const ex = execucoes.get(m[1]);
      if (!ex) return json(res, 404, { erro: 'Execução não encontrada.' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      for (const ev of ex.eventos) res.write(`data: ${JSON.stringify(ev)}\n\n`);
      if (ex.fim) return res.end();
      ex.ouvintes.add(res);
      req.on('close', () => ex.ouvintes.delete(res));
      return;
    }

    if (req.method === 'POST' && (m = rota.match(/^\/api\/execucoes\/([\w-]+)\/parar$/))) {
      parar(execucoes.get(m[1]));
      return json(res, 200, { ok: true });
    }

    json(res, 404, { erro: 'Rota não encontrada.' });
  } catch (e) {
    json(res, 500, { erro: e.message });
  }
});

servidor.listen(PORTA, '127.0.0.1', () => {
  console.log(`Painel: http://localhost:${PORTA}`);
  console.log(`Claude Code: ${CLAUDE}`);
});
