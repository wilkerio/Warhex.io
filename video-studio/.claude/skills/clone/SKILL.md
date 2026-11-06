---
name: clone
description: Recebe link de um reel/TikTok/post que está performando, analisa a estrutura (gancho, ritmo, cenas, estilo visual, som, CTA) e recria a MESMA mecânica com a marca e o produto do usuário — nunca copia o conteúdo. Use quando o usuário colar um link e pedir "clona", "faz igual pra minha marca", "quero um desse".
argument-hint: "<link> [marca]"
---

# Clone (mecânica, não cópia)

1. **Ver o original** (navegador claude-in-chrome; sem login, sem baixar vídeo):
   - Abra o link, capture quadros a cada ~2s (screenshot) até o fim, leia legenda, @, curtidas/comentários visíveis.
   - Se não abrir, peça prints ou descrição ao usuário. Nunca invente o que não viu.
2. **Desmontar** (salvar em `marcas/<slug>/reels/<data>-clone-<tema>/analise.md`):
   - Gancho (texto/visual/fala no 1º segundo) · duração · nº de cenas e ritmo de corte · estilo visual (motion UI, 3D, flat, kinetic type, live action) · paleta/tipo · som (voz, trilha, efeitos) · legenda na tela · CTA e mecânica de comentário/envio.
   - **Por que funciona** (o driver real) + o que é replicável vs. depende do criador.
3. **Traduzir para a marca:** mesmo driver e estrutura de cenas, com dor/produto/linguagem da marca (`briefing.md`) e identidade (`identidade-visual.md`). Trocar todo texto, personagem, marca e assinatura por elementos próprios. Proibido: mesmo roteiro, mesma frase-assinatura, logo/personagem do outro criador, trecho do vídeo/áudio original.
4. **Produzir:** siga `/criar-reels` (roteiro.json → áudio → reel.html → MP4). Para estilo 3D/personagem, use os personagens fixos da marca (`marcas/<slug>/personagens.md`); sem personagem → gere prompts e peça ao usuário para gerar no Manus/Meshy.
5. **Publicação:** `/pacote-publicacao <pasta>` (inclua as palavras-chave/hashtags que o original usou só se servirem ao nosso público — dizer por quê).
6. **Entregar:** tabela original × nossa versão (cena a cena), MP4 + capa, `publicacao.md`.
