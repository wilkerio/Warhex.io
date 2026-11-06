// Envia um vídeo para o YouTube (API Data v3, upload resumable) SEM dependências (só Node 18+).
//
//   1ª vez:   node ferramentas/youtube/enviar.mjs --autorizar
//             (abre o navegador: VOCÊ faz o login do Google e escolhe o canal; o token fica em youtube-token.json)
//   Resumo:   node ferramentas/youtube/enviar.mjs <pasta-do-video>            (não envia nada)
//   Enviar:   node ferramentas/youtube/enviar.mjs <pasta-do-video> --sim      (sobe como PRIVADO)
//   Outra visibilidade (exige --sim): --visibilidade=unlisted | public
//
// A pasta do vídeo precisa de:  video.mp4  e  youtube.json  {"titulo","descricao","tags":[],"categoria":"20"}
// Segurança: client_secret.json e youtube-token.json ficam só neste PC (estão no .gitignore). Nunca cole o conteúdo no chat.
// Escopo pedido: youtube.upload (o mínimo). Miniatura: defina no YouTube Studio (a API exige canal verificado e outro escopo).

import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync, readdirSync } from 'node:fs';
import { exec } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ESCOPO_ENVIAR = 'https://www.googleapis.com/auth/youtube.upload';
const ESCOPO_GERENCIAR = 'https://www.googleapis.com/auth/youtube'; // listar/apagar vídeos do canal (inclui enviar)
const ESCOPO = process.argv.includes('--gerenciar') ? ESCOPO_GERENCIAR : ESCOPO_ENVIAR;
const TOKEN_ARQ = path.join(RAIZ, 'youtube-token.json');

function acharSegredo() {
  const nome = readdirSync(RAIZ).find((f) => /^client_secret.*\.json$/i.test(f));
  if (!nome) throw new Error('client_secret.json não encontrado em video-studio/.');
  const j = JSON.parse(readFileSync(path.join(RAIZ, nome), 'utf8'));
  const c = j.installed;
  if (!c) throw new Error('A credencial precisa ser do tipo "App para computador" (installed).');
  return c;
}

const b64url = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function autorizar() {
  const c = acharSegredo();
  const verificador = b64url(randomBytes(48));
  const desafio = b64url(createHash('sha256').update(verificador).digest());
  const estado = b64url(randomBytes(16));

  const codigo = await new Promise((resolve, reject) => {
    const srv = createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname !== '/') { res.writeHead(404).end(); return; }
      const erro = u.searchParams.get('error');
      const ok = !erro && u.searchParams.get('state') === estado && u.searchParams.get('code');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(ok ? '<h2>Pronto! Pode fechar esta aba e voltar ao terminal.</h2>' : '<h2>Autorização não concluída.</h2>');
      srv.close();
      ok ? resolve(u.searchParams.get('code')) : reject(new Error(erro || 'resposta inválida (state)'));
    });
    srv.listen(0, '127.0.0.1', () => {
      const redirect = `http://127.0.0.1:${srv.address().port}`;
      srv.redirect = redirect;
      const url = `${c.auth_uri}?` + new URLSearchParams({
        client_id: c.client_id, redirect_uri: redirect, response_type: 'code', scope: ESCOPO,
        code_challenge: desafio, code_challenge_method: 'S256', state: estado, access_type: 'offline', prompt: 'consent',
      });
      console.log('Abrindo o navegador. Faça o login, escolha o canal Warhexio e permita.');
      console.log('Se não abrir, copie este endereço no navegador:\n' + url + '\n');
      exec(`start "" "${url}"`); // entre aspas o & é seguro; escapar com ^ quebraria a URL
      srv.unref = undefined;
      globalThis.__redirect = redirect;
    });
    setTimeout(() => { srv.close(); reject(new Error('tempo esgotado (5 min)')); }, 300_000);
  });

  const r = await fetch(c.token_uri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: codigo, client_id: c.client_id, client_secret: c.client_secret,
      redirect_uri: globalThis.__redirect, grant_type: 'authorization_code', code_verifier: verificador,
    }),
  });
  const t = await r.json();
  if (!r.ok || !t.refresh_token) throw new Error('Falha ao trocar o código: ' + JSON.stringify({ erro: t.error, desc: t.error_description }));
  writeFileSync(TOKEN_ARQ, JSON.stringify({ refresh_token: t.refresh_token, escopo: ESCOPO, criado: new Date().toISOString() }));
  console.log('Autorizado. Token guardado em youtube-token.json (só neste PC).');
}

async function tokenDeAcesso() {
  if (!existsSync(TOKEN_ARQ)) throw new Error('Ainda não autorizado. Rode: node ferramentas/youtube/enviar.mjs --autorizar');
  const c = acharSegredo();
  const { refresh_token } = JSON.parse(readFileSync(TOKEN_ARQ, 'utf8'));
  const r = await fetch(c.token_uri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.client_id, client_secret: c.client_secret, refresh_token, grant_type: 'refresh_token' }),
  });
  const t = await r.json();
  if (!r.ok) throw new Error('Token recusado (' + (t.error || r.status) + '). Em modo Teste o token expira em ~7 dias: rode --autorizar de novo.');
  return t.access_token;
}

function lerMeta(pasta) {
  const arq = path.join(pasta, 'youtube.json');
  if (!existsSync(arq)) throw new Error(`Falta ${arq} com titulo, descricao, tags e categoria.`);
  const m = JSON.parse(readFileSync(arq, 'utf8'));
  if (!m.titulo || m.titulo.length > 100) throw new Error('titulo é obrigatório e tem no máximo 100 caracteres.');
  if (/[<>]/.test(m.titulo + (m.descricao ?? ''))) throw new Error('O YouTube não aceita < ou > no título/descrição.');
  if ((m.descricao ?? '').length > 5000) throw new Error('descricao passa de 5000 caracteres.');
  return { titulo: m.titulo, descricao: m.descricao ?? '', tags: m.tags ?? [], categoria: String(m.categoria ?? '20') };
}

async function enviar(pasta, visibilidade, confirmado) {
  const video = path.join(pasta, 'video.mp4');
  if (!existsSync(video)) throw new Error(`Falta ${video}`);
  const m = lerMeta(pasta);
  const tam = statSync(video).size;

  console.log('──── RESUMO (confira) ────');
  console.log('Título    :', m.titulo);
  console.log('Visibilid.:', visibilidade);
  console.log('Tags      :', m.tags.join(', ') || '(nenhuma)');
  console.log('Categoria :', m.categoria, '(20 = Games)');
  console.log('Arquivo   :', video, `(${(tam / 1048576).toFixed(1)} MB)`);
  console.log('Descrição :\n' + m.descricao.split('\n').map((l) => '   ' + l).join('\n'));
  if (!confirmado) { console.log('\nNada foi enviado. Para enviar, rode de novo com --sim.'); return; }

  const acesso = await tokenDeAcesso();
  const ini = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${acesso}`, 'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(tam), 'X-Upload-Content-Type': 'video/mp4',
    },
    body: JSON.stringify({
      snippet: { title: m.titulo, description: m.descricao, tags: m.tags, categoryId: m.categoria },
      status: { privacyStatus: visibilidade, selfDeclaredMadeForKids: false },
    }),
  });
  if (!ini.ok) throw new Error('Não consegui iniciar o upload: ' + ini.status + ' ' + (await ini.text()).slice(0, 300));
  const destino = ini.headers.get('location');

  console.log('\nEnviando... (pode demorar; não feche o terminal)');
  const up = await fetch(destino, {
    method: 'PUT', duplex: 'half',
    headers: { 'Content-Length': String(tam), 'Content-Type': 'video/mp4' },
    body: createReadStream(video),
  });
  const r = await up.json().catch(() => ({}));
  if (!up.ok || !r.id) throw new Error('Falha no upload: ' + up.status + ' ' + JSON.stringify(r).slice(0, 300));
  console.log(`\nEnviado! Visibilidade: ${visibilidade}.`);
  console.log(`Abra no YouTube Studio: https://studio.youtube.com/video/${r.id}/edit`);
  console.log('Obs.: projetos de API não verificados costumam deixar o vídeo PRIVADO até o Google auditar; publique pelo Studio.');
}

async function exigirGerenciar() {
  const { escopo } = JSON.parse(readFileSync(TOKEN_ARQ, 'utf8'));
  if (escopo !== ESCOPO_GERENCIAR) throw new Error('Este token só envia. Rode: node ferramentas/youtube/enviar.mjs --autorizar --gerenciar');
}

async function yt(acesso, caminho, init = {}) {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${caminho}`, { ...init, headers: { Authorization: `Bearer ${acesso}` } });
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`YouTube ${r.status}: ${j.error?.message ?? 'erro'}`);
  return j;
}

async function listar() {
  await exigirGerenciar();
  const acesso = await tokenDeAcesso();
  const canal = await yt(acesso, 'channels?part=contentDetails&mine=true');
  const up = canal.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!up) throw new Error('Canal não encontrado nesta conta.');
  const itens = await yt(acesso, `playlistItems?part=contentDetails&maxResults=50&playlistId=${up}`);
  const ids = itens.items.map((i) => i.contentDetails.videoId).join(',');
  if (!ids) return console.log('Nenhum vídeo no canal.');
  const v = await yt(acesso, `videos?part=snippet,statistics,status&id=${ids}`);
  for (const x of v.items) {
    console.log(`${x.id}  ${x.status.privacyStatus.padEnd(8)} ${String(x.statistics.viewCount ?? 0).padStart(6)} views  ${x.snippet.publishedAt.slice(0, 10)}  ${x.snippet.title}`);
  }
  console.log('\nPara apagar (IRREVERSÍVEL): --apagar=<id>   (mostra o vídeo)  |  --apagar=<id> --sim  (apaga)');
}

/** Guarda título/descrição/tags/categoria de todos os vídeos do canal (cópia para desfazer edições). */
async function exportar(destino) {
  await exigirGerenciar();
  const acesso = await tokenDeAcesso();
  const canal = await yt(acesso, 'channels?part=contentDetails&mine=true');
  const up = canal.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  const itens = await yt(acesso, `playlistItems?part=contentDetails&maxResults=50&playlistId=${up}`);
  const ids = itens.items.map((i) => i.contentDetails.videoId).join(',');
  const v = await yt(acesso, `videos?part=snippet,status&id=${ids}`);
  const saida = Object.fromEntries(v.items.map((x) => [x.id, { privacidade: x.status.privacyStatus, snippet: x.snippet }]));
  writeFileSync(destino, JSON.stringify(saida, null, 2));
  console.log(`${v.items.length} vídeos salvos em ${destino}`);
}

/** `descricao` troca tudo; senão aplica `trocar` [[de, para]], e põe `antes`/`depois` em volta do texto atual. */
function descricaoNova(atual, m) {
  if (m.descricao !== undefined) return m.descricao;
  let d = atual;
  for (const [de, para] of m.trocar ?? []) {
    if (!d.includes(de)) throw new Error(`trecho não encontrado: ${de.slice(0, 50)}`);
    d = d.replace(de, para);
  }
  return [m.antes, d, m.depois].filter(Boolean).join('\n\n').trim();
}

/** Aplica {id: {titulo, descricao | antes/depois/trocar, tags, categoria}} sobre o snippet atual. Sem --sim só mostra o que mudaria. */
async function aplicar(arquivo, confirmado) {
  await exigirGerenciar();
  const acesso = await tokenDeAcesso();
  const novo = JSON.parse(readFileSync(arquivo, 'utf8'));
  for (const [id, m] of Object.entries(novo)) {
    if (!m.titulo || m.titulo.length > 100) throw new Error(`${id}: titulo obrigatório e até 100 caracteres.`);
    const atual = (await yt(acesso, `videos?part=snippet&id=${id}`)).items?.[0];
    if (!atual) throw new Error(`${id}: vídeo não encontrado.`);
    const s = atual.snippet;
    const desc = descricaoNova(s.description, m);
    if (/[<>]/.test(m.titulo + desc)) throw new Error(`${id}: sem < ou > no título/descrição.`);
    if (desc.length > 5000) throw new Error(`${id}: descrição passa de 5000 caracteres.`);
    console.log(`\n${id}\n  de  : ${s.title}\n  para: ${m.titulo}\n  descrição: ${s.description.length} → ${desc.length} caracteres`);
    if (!confirmado) continue;
    await yt(acesso, 'videos?part=snippet', {
      method: 'PUT', headers: { Authorization: `Bearer ${acesso}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, snippet: { ...s, title: m.titulo, description: descricaoNova(s.description, m), tags: m.tags ?? s.tags ?? [], categoryId: m.categoria ?? s.categoryId } }),
    });
    console.log('  ok');
  }
  if (!confirmado) console.log('\nNada foi alterado. Para aplicar, rode de novo com --sim.');
}

async function canalAtual(acesso) {
  const c = (await yt(acesso, 'channels?part=snippet,brandingSettings&mine=true')).items?.[0];
  if (!c) throw new Error('Canal não encontrado nesta conta.');
  return c;
}

/** Guarda a bio/palavras-chave atuais (cópia para desfazer). */
async function canalLer(destino) {
  await exigirGerenciar();
  const c = await canalAtual(await tokenDeAcesso());
  const b = c.brandingSettings?.channel ?? {};
  console.log(`Canal: ${c.snippet.title}\nBio (${(b.description ?? '').length} caracteres):\n${b.description ?? '(vazia)'}\n\nPalavras-chave: ${b.keywords ?? '(nenhuma)'}\nBanner: ${c.brandingSettings?.image?.bannerExternalUrl ? 'tem' : 'não tem'}`);
  if (destino) writeFileSync(destino, JSON.stringify(c.brandingSettings ?? {}, null, 2));
}

/** Troca bio e palavras-chave do canal ({descricao, palavrasChave}), mantendo o resto do branding. */
async function canalAplicar(arquivo, confirmado) {
  await exigirGerenciar();
  const acesso = await tokenDeAcesso();
  const n = JSON.parse(readFileSync(arquivo, 'utf8'));
  if ((n.descricao ?? '').length > 1000) throw new Error('A bio do canal aceita até 1000 caracteres.');
  if ((n.palavrasChave ?? '').length > 500) throw new Error('As palavras-chave do canal aceitam até 500 caracteres.');
  const c = await canalAtual(acesso);
  const branding = c.brandingSettings ?? {};
  branding.channel = { ...branding.channel, description: n.descricao ?? branding.channel?.description, keywords: n.palavrasChave ?? branding.channel?.keywords };
  console.log(`Bio: ${(c.brandingSettings?.channel?.description ?? '').length} → ${branding.channel.description.length} caracteres\nPalavras-chave: ${branding.channel.keywords}`);
  if (!confirmado) return console.log('Nada foi alterado. Para aplicar, rode de novo com --sim.');
  await yt(acesso, 'channels?part=brandingSettings', {
    method: 'PUT', headers: { Authorization: `Bearer ${acesso}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: c.id, brandingSettings: branding }),
  });
  console.log('Bio do canal atualizada.');
}

/** Envia a imagem (PNG/JPG, mín. 2048x1152, até 6 MB) e a define como banner do canal. */
async function banner(arquivo, confirmado) {
  await exigirGerenciar();
  if (!existsSync(arquivo)) throw new Error(`Arquivo não encontrado: ${arquivo}`);
  const tam = statSync(arquivo).size;
  if (tam > 6 * 1048576) throw new Error('O banner passa de 6 MB.');
  console.log(`Banner: ${arquivo} (${(tam / 1024).toFixed(0)} KB)`);
  if (!confirmado) return console.log('Nada foi alterado. Para aplicar, rode de novo com --sim.');
  const acesso = await tokenDeAcesso();
  const tipo = /\.jpe?g$/i.test(arquivo) ? 'image/jpeg' : 'image/png';
  const up = await fetch('https://www.googleapis.com/upload/youtube/v3/channelBanners/insert', {
    method: 'POST', headers: { Authorization: `Bearer ${acesso}`, 'Content-Type': tipo }, body: readFileSync(arquivo),
  });
  const r = await up.json().catch(() => ({}));
  if (!up.ok || !r.url) throw new Error('Falha ao enviar o banner: ' + up.status + ' ' + JSON.stringify(r).slice(0, 300));
  const c = await canalAtual(acesso);
  const branding = c.brandingSettings ?? {};
  branding.image = { ...branding.image, bannerExternalUrl: r.url };
  await yt(acesso, 'channels?part=brandingSettings', {
    method: 'PUT', headers: { Authorization: `Bearer ${acesso}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: c.id, brandingSettings: branding }),
  });
  console.log('Banner atualizado.');
}

/** Define a miniatura (JPG/PNG, 1280x720, até 2 MB) de um vídeo. O canal precisa estar verificado por telefone. */
async function capa(id, arquivo, confirmado) {
  await exigirGerenciar();
  if (!existsSync(arquivo)) throw new Error(`Arquivo não encontrado: ${arquivo}`);
  const tam = statSync(arquivo).size;
  if (tam > 2 * 1048576) throw new Error('A miniatura passa de 2 MB.');
  console.log(`Capa de ${id}: ${arquivo} (${(tam / 1024).toFixed(0)} KB)`);
  if (!confirmado) return console.log('Nada foi alterado. Para aplicar, rode de novo com --sim.');
  const acesso = await tokenDeAcesso();
  const r = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(id)}`, {
    method: 'POST', headers: { Authorization: `Bearer ${acesso}`, 'Content-Type': /\.png$/i.test(arquivo) ? 'image/png' : 'image/jpeg' }, body: readFileSync(arquivo),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Falha na capa (${r.status}): ${j.error?.message ?? 'erro'}`);
  console.log('Capa atualizada.');
}

async function apagar(id, confirmado) {
  await exigirGerenciar();
  const acesso = await tokenDeAcesso();
  const v = await yt(acesso, `videos?part=snippet,statistics&id=${encodeURIComponent(id)}`);
  const x = v.items?.[0];
  if (!x) throw new Error('Vídeo não encontrado neste canal.');
  console.log(`Vídeo: "${x.snippet.title}"  (${x.statistics.viewCount ?? 0} views, publicado em ${x.snippet.publishedAt.slice(0, 10)})`);
  if (!confirmado) return console.log('Nada foi apagado. Apagar é irreversível; para confirmar, rode de novo com --sim.');
  await yt(acesso, `videos?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
  console.log('Apagado.');
}

const args = process.argv.slice(2);
try {
  if (args.includes('--autorizar')) await autorizar();
  else if (args.includes('--listar')) await listar();
  else if (args.some((a) => a.startsWith('--capa='))) { const [id, arq] = args.find((a) => a.startsWith('--capa=')).slice(7).split(','); await capa(id, arq, args.includes('--sim')); }
  else if (args.some((a) => a.startsWith('--canal-ler'))) await canalLer(args.find((a) => a.startsWith('--canal-ler='))?.split('=')[1]);
  else if (args.some((a) => a.startsWith('--canal-aplicar='))) await canalAplicar(args.find((a) => a.startsWith('--canal-aplicar=')).split('=')[1], args.includes('--sim'));
  else if (args.some((a) => a.startsWith('--banner='))) await banner(args.find((a) => a.startsWith('--banner=')).split('=')[1], args.includes('--sim'));
  else if (args.some((a) => a.startsWith('--exportar='))) await exportar(args.find((a) => a.startsWith('--exportar=')).split('=')[1]);
  else if (args.some((a) => a.startsWith('--aplicar='))) await aplicar(args.find((a) => a.startsWith('--aplicar=')).split('=')[1], args.includes('--sim'));
  else if (args.some((a) => a.startsWith('--apagar='))) await apagar(args.find((a) => a.startsWith('--apagar=')).split('=')[1], args.includes('--sim'));
  else if (args[0] && !args[0].startsWith('--')) {
    const vis = (args.find((a) => a.startsWith('--visibilidade=')) ?? '--visibilidade=private').split('=')[1];
    if (!['private', 'unlisted', 'public'].includes(vis)) throw new Error('visibilidade: private | unlisted | public');
    await enviar(path.resolve(args[0]), vis, args.includes('--sim'));
  } else console.log('Uso: --autorizar  |  <pasta-do-video> [--sim] [--visibilidade=private|unlisted|public]');
} catch (e) {
  console.error('Erro:', e.message);
  process.exit(1);
}
