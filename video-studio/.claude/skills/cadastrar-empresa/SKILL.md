---
name: cadastrar-empresa
description: Cadastra (ou atualiza) uma empresa no sistema de conteúdo — lê site e redes, entrevista o usuário, recebe logo/cores/fontes/fotos e cria a pasta da empresa com briefing, identidade visual, tom de voz e regras. Use quando o usuário digitar /cadastrar-empresa, "nova empresa", "cadastra a empresa X", "atualiza o cadastro da X" ou mandar materiais de marca.
argument-hint: "[nome] [site] [@instagram]"
---

# Cadastrar empresa

Objetivo: deixar a empresa pronta para `/conteudo` funcionar sem perguntar de novo o básico.

## 1. Identificar
- `slug` = nome em minúsculas sem acento/espaço (ex.: "Gervia Hub" → `gervia`).
- Se `marcas/<slug>/` já existe → modo **atualizar**: mostre o resumo atual e pergunte o que mudou. Não sobrescreva sem mostrar.

## 2. Ler sozinho antes de perguntar
- Site: navegador (claude-in-chrome) ou WebFetch → oferta, público, dores, provas, tom, CTA, cores e fontes (via `getComputedStyle` quando possível).
- @ das redes: bio, nº de seguidores, últimos posts visíveis. Sem login; não invente métrica.

## 3. Entrevistar só o que faltou (máx 2 rodadas, `AskUserQuestion` para opções fechadas)
Campos do [template-briefing](../planejar-conteudo/references/template-briefing.md): produto, preço, público, dor, desejo, prova, redes, objetivo, capacidade (grava com rosto?), tom, palavras proibidas, concorrentes.

## 4. Logo e cores — OBRIGATÓRIO (cadastro não fecha sem isso)
Todas as peças (carrossel, post, reel, capa) usam esses arquivos, então:
1. **Logo:** peça o arquivo (SVG ideal; senão PNG fundo transparente ≥ 1000px). Precisa de versão para fundo escuro e para fundo claro — se só vier uma, gere a outra (SVG: trocar `fill`; PNG: Python/PIL recolorindo pixels opacos) e mostre as duas para aprovar.
   - Usuário sem o arquivo → ofereça pegar do site (localizar `<img>`/`<svg>` do logo no navegador). **Pergunte antes de baixar**; salve e mostre para confirmar.
   - Salvar em `marcas/<slug>/assets/logo/` como `logo-claro.(svg|png)` (para fundo escuro) e `logo-escuro.(svg|png)` (para fundo claro), + `simbolo.*` se houver ícone separado.
2. **Cores:** hex oficiais (manual da marca, ou extraídos do site via `getComputedStyle` dos botões/títulos/fundo, ou conta-gotas no logo). Confirme com o usuário. Mínimo: primária, secundária, fundo escuro, fundo claro, texto.
3. **Fontes:** oficiais se houver; senão escolha equivalentes no Google Fonts (display + texto) e registre a troca.
4. Teste rápido: gere `marcas/<slug>/assets/teste-marca.png` (1080×1350: logo claro sobre fundo escuro, logo escuro sobre claro, swatches com hex, amostra das fontes) com `ferramentas/visual/exportar.mjs`, olhe e mostre ao usuário. Só seguir após "ok".

Opcional: fotos/prints do produto em `assets/fotos/` e `assets/prints/`, personagens em `assets/personagens/`.

## 5. Gerar arquivos
```
marcas/<slug>/
  briefing.md            (template-briefing preenchido)
  identidade-visual.md   (bloco de tokens abaixo + tom visual + "assinaturas já usadas")
  voz.md                 (como fala: 5 frases exemplo, palavras que usa, palavras proibidas, nível de formalidade, emoji sim/não)
  personagens.md         (opcional — prompts Manus/Meshy se a marca quiser mascote/persona; modelo: marcas/gervia/personagens.md)
  historico.md           (tabela: data · tipo · tema · pasta · status)
  assets/
```

Bloco obrigatório no topo de `identidade-visual.md` (as skills copiam direto para o `:root` do HTML):
```css
:root {
  --primaria: #……;   --secundaria: #……;  --destaque: #……;
  --fundo-escuro: #……; --fundo-claro: #……; --texto: #……; --texto-suave: #……;
  --fonte-display: '…', sans-serif; --fonte-texto: '…', sans-serif; --fonte-mono: '…', monospace;
}
/* logo: assets/logo/logo-claro.* (fundo escuro) · assets/logo/logo-escuro.* (fundo claro) */
```

## 6. Fechar
- Confira: logo (2 versões) + cores + fontes presentes e aprovados. Se faltar, o cadastro fica **incompleto** — diga o que falta e não marque como pronto.
- Mostre resumo (≤10 linhas), `teste-marca.png` e as pendências não-visuais (ex.: preço).
- Sugira o primeiro passo: `/conteudo <slug> plano`.
