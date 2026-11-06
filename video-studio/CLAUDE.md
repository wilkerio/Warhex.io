# Estúdio de Vídeo e Conteúdo — Warhex

> Cópia do **Sistema de Conteúdo** (repositório sistema-de-conteudo) trazida para dentro do Warhex, só com a marca **warhex**.
> **Trabalhe a partir desta pasta** (`video-studio/`): as skills em `.claude/skills/` só valem aqui dentro.
> Primeira vez: rode `python ferramentas/instalar.py` e `npm install` (Playwright). Chaves de imagem em `.env` (copie de `.env.example`).

## Regra do briefing por vídeo (valem sempre)
Quando o dono quiser um vídeo, **eu crio `marcas/warhex/videos/AAAA-MM-DD-nome/CLAUDE.md`** (copiando `marcas/warhex/videos/2026-11-03-novo-video/CLAUDE.md`)
para ele explicar o que quer. Só depois: **storyboard → aprovação → construir → renderizar → pacote do YouTube**. Nunca pulo o storyboard.

## Vídeo longo para YouTube (16:9)
`roteiro.json` → `python ferramentas/video/audio.py <pasta>` (narração, efeitos, trilha, `timing.json`) → `video.html` →
`node ferramentas/video/renderizar-yt.mjs <pasta> 30` (ou `renderizar-16x9.mjs`) → `video.mp4` 1920×1080 · `quadros-16x9.mjs` para revisar quadros ·
`python ferramentas/video/capa.py` para a thumbnail · `youtube.md` com 3 títulos, descrição, tags e capítulos (pela skill `/pacote-publicacao`).
Exemplo de referência: o vídeo `2026-11-lancamento-youtube` do repositório sistema-de-conteudo.

## Publicar no YouTube
- **Eu nunca publico sem o OK explícito do dono**, mostrando antes título, descrição, miniatura e visibilidade.
- Padrão: subir como **privado**; o dono confirma e muda pra público. Credenciais OAuth só em `.env`, nunca no chat nem no git.
- Sem data de lançamento nas peças (usar "em breve"); SEO com bloble.io + *"projeto independente, sem afiliação ao bloble.io"*.

---

Agência interna de conteúdo operada pelo Claude Code: cada empresa nossa é cadastrada uma vez e depois recebe plano, carrossel, post e reel prontos para Instagram, TikTok e LinkedIn. Tudo em PT-BR.

## "Como usar o app" (ou "como usa", "ajuda", "primeiros passos")
Quando o usuário perguntar isso:
1. Rode `python ferramentas/instalar.py` (instala o que faltar: npm, Chromium do Playwright, pacotes Python). Se faltar Node ou ffmpeg, mostre o comando `winget` que o script indicar e peça para o usuário rodar (instalação de programa no sistema → confirmar antes).
2. Explique em ≤20 linhas: os comandos abaixo, o fluxo recomendado e as empresas cadastradas (o script lista).
3. Ofereça o próximo passo concreto (ex.: "`/conteudo warhex video` agora?").

## Comandos
| Comando | Para quê |
|---|---|
| `/cadastrar-empresa [nome site @]` | Cadastra/atualiza empresa: lê site e redes, entrevista, recebe logo/cores/fotos |
| `/conteudo [empresa] [ação] [tema]` | **Entrada principal.** Escolhe empresa e ação e chama a skill certa |
| `/planejar-conteudo` | Pesquisa do que está bombando + estratégia + peças (roteiros, legendas, ganchos) |
| `/criar-visual` | Carrossel/post premium → PNG 1080×1350 |
| `/criar-reels` | Reel com narração IA, legenda, efeitos, trilha e animação → MP4 1080×1920 + capa |
| `/clone <link>` | Recria a mecânica de um reel/post viral com a nossa marca (nunca copia) |
| `/pacote-publicacao <pasta>` | Legenda por rede, palavras-chave, hashtags com o porquê, alt text, checklist (roda sozinho no fim de toda peça) |

Toda peça entregue = arquivo final (PNG/MP4) + capa (reel) + `publicacao.md`. Empresa sem logo e cores cadastrados não recebe peça visual: completar com `/cadastrar-empresa` primeiro.

Fluxo recomendado: `/cadastrar-empresa` → `/conteudo <empresa> plano` → peças do plano viram `carrossel`/`reel` → registrar métricas com `/conteudo <empresa> resultado`.

## Estrutura
```
.claude/skills/        skills acima (+ references/ com métodos de criadores, tendências visuais, bancos de imagem)
marcas/<slug>/         uma pasta por empresa
  briefing.md  identidade-visual.md  voz.md  personagens.md  historico.md  resultados.md
  assets/  planos/  visuais/<data-tema>/  reels/<data-tema>/
ferramentas/
  instalar.py                      verifica/instala dependências
  visual/exportar.mjs              HTML → PNG por slide        (npm run exportar -- <html>)
  visual/buscar-imagem.mjs         imagens com licença comercial (npm run imagem -- "<termo>" <pasta> [n])
  video/audio.py                   roteiro.json → narração + efeitos + trilha + timing
  video/renderizar.mjs             reel.html → MP4              (node ferramentas/video/renderizar.mjs <pasta> 30)
  video/quadros.mjs                quadros-chave para revisão
  video/capa.py                    capa do reel → cortes 9:16 / 3:4 / 4:5 + prévia
  video/renderizar-yt.mjs          vídeo 16:9 (YouTube) → MP4 1920×1080
  video/renderizar-16x9.mjs        variante 16:9 · quadros-16x9.mjs = quadros de revisão
docs/ESTADO.md                     onde o projeto parou — ler ao retomar, atualizar ao fim de cada sessão
```

## Regras do sistema
- Sempre trabalhar dentro de `marcas/<slug>/`; carregar briefing + identidade antes de criar qualquer peça.
- Nunca inventar número, depoimento, case ou métrica. Valor desconhecido = tarja ou "ilustrativo".
- Visual: único por peça (artefato do assunto + 1 assinatura); evitar os padrões genéricos listados em `criar-visual/references/tendencias-visuais.md`.
- Revisar o próprio resultado antes de entregar: olhar PNGs/quadros, corrigir vazamento e legibilidade (máx 2 rodadas).
- Imagens só com licença comercial (Pexels, Unsplash, Openverse com filtro). Nada de Google Imagens, datasets de IA ou modelos CC-BY-NC em peça publicada.
- Narração: edge-tts por padrão (rápido). Para peça de cliente externo, usar Kokoro (Apache-2.0) — ainda não instalado.
- Chaves de API só em `.env` (nunca no código ou no chat). Modelo em `.env.example`.

## Publicação no GitHub
- Ao terminar qualquer peça ou mudança no sistema: atualizar `historico.md`/`docs/ESTADO.md`, deixar as mudanças prontas e **só fazer commit e `git push` quando o usuário permitir** (este estúdio vive no repositório Warhex.io; o original é wilkerio/sistema-de-conteudo).
- Peças já entregues não são refeitas quando a identidade muda — só as próximas seguem a nova.

## Economia de tokens
- Subagentes em Sonnet; um agente por pesquisa, relatório curto (≤15 linhas). Não reler o que o agente já leu.
- Ajuste pequeno: fazer direto. Sem rodadas de reteste automáticas.
- Uma empresa/tarefa grande por sessão; atualizar `docs/ESTADO.md` e sugerir sessão nova quando a conversa ficar longa.
