---
name: pacote-publicacao
description: Gera o pacote de publicação de uma peça pronta (reel, carrossel, post) — legenda por rede (Instagram, TikTok, LinkedIn, X), palavras-chave, hashtags com o que/como/por quê de cada uma baseado em pesquisa, alt text, primeiro comentário, horário e checklist de postagem. Chamado no fim de /criar-visual, /criar-reels e /clone; também quando o usuário pedir "legenda", "hashtags", "como posto isso".
argument-hint: "<pasta-da-peça>"
---

# Pacote de publicação

Entrada: pasta da peça (`marcas/<slug>/visuais/...` ou `marcas/<slug>/reels/...`). Leia: `briefing.md`, `voz.md`, roteiro/texto da peça, `notas.md`, e o plano de origem se houver. Regras por rede: [references/regras-por-rede.md](references/regras-por-rede.md).

## 1. Pesquisa específica da peça (rápida: 2–4 buscas em paralelo + navegador se disponível)
Siga "Pesquisa por peça" das regras. Saída interna: lista de termos e hashtags candidatos, cada um com **fonte + sinal observado**. Sem sinal → marcar "teste". Nunca inventar volume ou número de posts.

## 2. Escolhas
- **Palavra-chave principal** (1) e **secundárias** (2–4): como o público buscaria o problema da peça, não jargão da empresa.
- **Hashtags por rede** dentro dos limites das regras. Para cada uma: tipo (nicho / público / tendência / marca), **por que serve a ESTA peça**, sinal da pesquisa.
- Onde cada palavra aparece: 1ª linha da legenda, texto na tela, fala, alt text, capa.

## 3. Escrever `publicacao.md` na pasta da peça

```
# Publicação — <título>
Objetivo da peça: … | Sinal que mira: envio / salvamento / comentário / retenção | Etapa do funil: …

## Palavras-chave
| Termo | Onde usar | Por quê | Fonte/sinal |

## Instagram
Legenda (pronta para colar):
…
Hashtags (n): #a #b #c
| Hashtag | Tipo | Por que nesta peça | Sinal |
Alt text: … (carrossel/post)
1º comentário: … (pergunta que puxa conversa ou complemento; nunca hashtags)
Capa: capa.png (reel) | Áudio: …
Melhor horário: … (do plano/resultados, ou "testar X vs Y")

## TikTok
Legenda: … | Hashtags: … (+ tabela curta) | Texto na tela inicial: …

## LinkedIn
Texto: … (gancho em 2 linhas, parágrafos curtos, pergunta no fim) | Hashtags: …

## X (se fizer sentido)
…

## Checklist de postagem
- [ ] capa enviada (IG: Editar capa → Galeria)
- [ ] legenda + hashtags coladas, palavras-chave na 1ª linha
- [ ] alt text preenchido (IG: Configurações avançadas)
- [ ] 1º comentário fixado
- [ ] responder comentários na 1ª hora
- [ ] registrar métricas em 48h: `/conteudo <slug> resultado`
```

## Regras
- Tom de `voz.md`. CTA único e igual à peça. Respeitar palavras proibidas do briefing.
- Não repetir o mesmo bloco de hashtags da peça anterior (ver `historico.md`); rodar o conjunto.
- Se `resultados.md` mostrar termo/horário que funcionou, priorizar e citar.
- No chat: mostrar só a legenda do Instagram + hashtags e o caminho do arquivo.
