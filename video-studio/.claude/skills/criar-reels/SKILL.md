---
name: criar-reels
description: Monta reel/vídeo curto completo (Instagram Reels, TikTok, LinkedIn, Shorts) com roteiro de retenção, narração por IA, legenda karaokê, efeitos sonoros, trilha e animação em código (motion graphics, kinetic type, UI, glitch, personagens), renderizado em MP4 1080×1920. Use quando o usuário pedir reel, vídeo, TikTok, vídeo de apresentação, vídeo animado ou "transforma esse roteiro em vídeo".
argument-hint: "[marca] [tema ou peça do plano]"
---

# Criar Reels

Estúdio de motion design + roteirista de retenção. Todo vídeo sai **completo**: gancho em 1s, narração, legenda, sons sincronizados, trilha e animação própria — nunca slideshow de texto.

Exemplo de referência de qualidade: `marcas/gervia/reels/2026-10-25-apresentacao/` (roteiro.json, reel.html, reel.mp4).

## 1. Contexto
- Carregue `marcas/<slug>/briefing.md` e `identidade-visual.md`. Sem logo ou cores cadastrados → rode `/cadastrar-empresa <slug>` antes. Use sempre os tokens de cor e o logo de `assets/logo/` (abertura/CTA e capa). Se veio de `/planejar-conteudo`, use o roteiro do plano.
- Palavra-chave principal da peça (do plano ou pesquisa rápida) deve ser **falada e escrita na tela** nos 3 primeiros segundos.
- Defina com o usuário (máx 1 pergunta): duração alvo (padrão 25–35s), voz (masculina/feminina), personagem ou só motion.

## 2. Roteiro → `roteiro.json`
Estrutura de retenção (ver `planejar-conteudo/references/metodos-criadores.md`): gancho (≤2s, a frase mais forte) → tensão/dor concreta → virada → prova/método → CTA único. Frases curtas, 1 ideia por cena, 5–8 cenas.

```json
{ "voz": "pt-BR-AntonioNeural", "velocidade": "+12%",
  "musica": { "bpm": 96, "virada_na_cena": "<id da cena da solução>" },
  "cenas": [ { "id": "gancho", "fala": "...", "sfx": [ {"som":"glitch","em":0}, {"som":"impacto","na_palavra":"ninguém"} ], "folga": 0.3 } ] }
```
- Vozes pt-BR: `pt-BR-AntonioNeural`, `pt-BR-FranciscaNeural`, `pt-BR-ThalitaMultilingualNeural`.
- Sons disponíveis: `pop, click, whoosh, riser, carimbo, impacto, glitch, tick`. Sincronize com `na_palavra` (+`desloc`) ou `em` (segundos desde o início da cena).
- Trilha: tensa antes da `virada_na_cena`, aberta depois.

## 3. Áudio
`python ferramentas/video/audio.py <pasta>` → `audio/mix.wav`, `timing.json`, `timing.js` (tempo de cada palavra). Se passar de 40s, enxugue falas/aumente velocidade e rode de novo.

## 4. Animação → `reel.html`
Contrato (o renderizador depende):
- 1080×1920, `<script src="timing.js">`, GSAP 3.12.5 (cdnjs) com timeline pausada; `window.renderAt = t => { tl.seek(t,false); legenda(t) }`. Animação 100% determinística (sem `Math.random` solto, sem CSS animation autônoma).
- Sincronize tudo pelo helper `W(cena, palavra, desloc)` → o visual bate com a fala.
- Zonas seguras: nada importante acima de 220px, abaixo de 1600px nem nos 140px da direita (UI do IG/TikTok). Legenda em ~1440px.
- Legenda karaokê (blocos de 3 palavras, palavra atual na cor de destaque) nas cenas sem texto grande na tela.
- Direção de arte como em `/criar-visual`: artefato do mundo do assunto + 1 assinatura (ex.: carimbo). Estilos possíveis: motion UI (cards, painéis, glow), kinetic type, flat ilustrado + glitch, colagem, 3D (Three.js + GLB do Meshy em `assets/`).
- Mudança visual a cada 1,5–3s (corte, zoom, entrada, glitch). Transição forte na virada.

## 5. Revisar e renderizar
1. `node ferramentas/video/quadros.mjs <pasta>/reel.html <scratchpad> 2 8 14 ...` → olhe os quadros (1 por cena). Corrija vazamento, sobreposição, legibilidade.
2. `node ferramentas/video/renderizar.mjs <pasta> 30` → `reel.mp4` (H.264 + AAC, −14 LUFS). Confira com `ffprobe` e 1 quadro da cena mais complexa.
3. Faça a capa (seção 6).
4. Rode `/pacote-publicacao <pasta>` → `publicacao.md` (legenda por rede, palavras-chave faladas/na tela, hashtags com o porquê, checklist).
5. Entregue: caminho do MP4, `capa.png` + prévia dos cortes, legenda do Instagram + hashtags, caminho do `publicacao.md` e 2 ajustes opcionais.

## 6. Capa (obrigatória em todo reel)
A capa decide o clique no grid e no feed. Arquivo `capa.html` na pasta do reel, `<section class="slide">` 1080×1920.
- **Conteúdo:** promessa ou curiosidade em ≤6 palavras (não repetir a legenda; complementar o gancho), 1 elemento visual forte (a assinatura do reel: carimbo, objeto, personagem), marca pequena no topo.
- **Área segura:** tudo que importa entre y=330 e y=1590 (sobrevive ao corte 3:4 do grid e 4:5 do feed). Título 130–170px, nunca encostando nas laterais (margem ≥ 70px).
- **Teste da miniatura:** precisa ser legível com ~1/3 da largura do celular. Contraste alto, máx 2 cores de texto.
- **Variar:** cada capa da marca diferente da anterior, mas com o mesmo sistema (fonte, cor, posição da marca) para o grid ficar coeso.
- Gerar: `node ferramentas/visual/exportar.mjs <pasta>/capa.html <pasta>/png` → `python ferramentas/video/capa.py <pasta>` → `capa.png` (9:16), `capa-grid-3x4.png`, `capa-feed-4x5.png`, `capa-previa.png`. **Olhe a prévia** antes de entregar.
- Como postar: Instagram → "Editar capa" → "Adicionar da galeria" (capa.png); TikTok → "Selecionar capa" → enviar imagem (quando disponível) ou escolher o quadro do gancho — por isso o 1º quadro do reel deve conversar com a capa; LinkedIn → miniatura personalizada no upload.

## Multi-plataforma
O mesmo MP4 serve IG, TikTok, LinkedIn e Shorts. Mude só a legenda: TikTok mais curta + palavras-chave faladas; LinkedIn com contexto profissional e pergunta no fim.

## Licenças
Narração edge-tts: serviço online da Microsoft, uso comercial em zona cinzenta → para cliente pagante, oferecer Kokoro (Apache-2.0) local. Trilha/efeitos: sintetizados localmente (sem terceiros). Não usar pesos CC-BY-NC (AudioCraft/MusicGen, XTTS) em conteúdo comercial.
