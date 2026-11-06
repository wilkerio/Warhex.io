---
name: conteudo
description: Ponto de entrada do sistema de conteúdo. Lista as empresas cadastradas, pergunta o que fazer e chama a skill certa (planejar, carrossel/post, reel, clone, calendário) já com o contexto da empresa. Use quando o usuário digitar /conteudo, "o que dá pra fazer", "cria algo pra empresa X", ou pedir qualquer peça sem dizer qual ferramenta.
argument-hint: "[empresa] [plano|carrossel|post|reel|clone <link>|calendario|analise] [tema]"
---

# Conteúdo (hub)

Entrada: `$ARGUMENTS`.

## 1. Escolher empresa
- Liste `marcas/*/briefing.md`. Nenhuma → oriente `/cadastrar-empresa` e pare.
- Empresa não informada → `AskUserQuestion` com as empresas (+ "cadastrar nova").
- Carregue sempre: `briefing.md`, `identidade-visual.md`, `voz.md` (se houver), últimas 10 linhas de `historico.md` (para não repetir tema/visual) e `resultados.md` (se houver).

## 2. Escolher ação
Se não veio no argumento, pergunte (`AskUserQuestion`):

| Ação | Faz | Skill |
|---|---|---|
| plano | pesquisa + estratégia + pacote de peças | `planejar-conteudo` |
| carrossel / post | arte pronta PNG 1080×1350 | `criar-visual` |
| reel / vídeo | MP4 1080×1920 com narração, sons, animação | `criar-reels` |
| clone `<link>` | recria a mecânica de um conteúdo viral com a marca | `clone` |
| calendário | 30 dias em tabela a partir do último plano | `planejar-conteudo` ("plano do mês") |
| análise | diagnóstico do perfil + o que está bombando | `planejar-conteudo` ("analisa @x") |
| legenda / hashtags | pacote de publicação de peça já pronta | `pacote-publicacao` |
| resultado | registrar métrica de um post publicado | escreve em `resultados.md` |

Antes de qualquer peça visual: se a empresa não tem `assets/logo/` + tokens de cor em `identidade-visual.md`, rode `/cadastrar-empresa <slug>` para completar primeiro.

Tema não dado → sugira 3 temas tirados do último plano ou do mapa de dor, que ainda não estejam no histórico.

## 3. Executar
Invoque a skill com `Skill` passando `<slug> <tema>`. Siga as instruções dela integralmente. Saídas sempre dentro de `marcas/<slug>/` (`planos/`, `visuais/`, `reels/`).

## 4. Registrar
Acrescente em `marcas/<slug>/historico.md`: `| AAAA-MM-DD | tipo | tema | pasta | pronto |`. Atualize "assinaturas já usadas" em `identidade-visual.md` quando houver peça visual.

## 5. Encerrar
Mostre o que foi entregue (caminhos clicáveis) e ofereça o próximo passo lógico (ex.: plano → "faço o carrossel 1?"; carrossel → "viro em reel?").
