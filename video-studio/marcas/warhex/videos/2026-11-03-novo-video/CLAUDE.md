# Briefing — novo vídeo da Warhex (YouTube)

> **Como usar:** preencha **"O vídeo que eu quero"** do seu jeito, solto mesmo, e me chame.
> Eu leio este arquivo + `../../briefing.md`, `../../voz.md` e `../../identidade-visual.md`, monto o **storyboard**,
> te mostro, e **só depois de você aprovar** eu construo e renderizo.
> Todo vídeo novo ganha uma pasta própria com uma cópia deste arquivo: `marcas/warhex/videos/AAAA-MM-DD-nome/`.

---

## O vídeo que eu quero (preencha)

- **Objetivo** (o que a pessoa deve fazer/sentir ao ver?): **atrair o máximo de jogadores possível.** Quem assiste deve sentir "quero testar agora" e fazer, nesta ordem: 1) abrir warhex.io e jogar (grátis, no navegador, sem baixar); 2) entrar no Discord; 3) seguir o canal.
- **Público** (quem vai assistir?): jogadores de .io/RTS no navegador (quem busca bloble.io e jogos parecidos), gamers casuais e competitivos, PT-BR.
- **Duração** (30s / 60s / 2 min / …): **60 a 90 s** (vídeo principal 16:9). Depois, um corte de ~30 s vertical (Shorts) com o mesmo gancho.
- **Mensagem principal** (1 frase): "Warhex.io: jogo de estratégia grátis no navegador, em que você constrói a base, enfrenta chefes e sobe no ranking. É só abrir e jogar."
- **O que aparece** (partidas, base, chefes, clãs, skins, Discord, salas de bonk.io…): **o jogo inteiro é a atração**, só coisas reais do Warhex, nada de vídeo de terceiros nem enfeite. Gancho nos 3 primeiros segundos com a cena mais forte; depois o loop completo: construir a base (geradores, torres, muros), treinar tropas, atacar outras bases, os modos FFA e OVERDRIVE, os 3 chefes (GLACIUS, SOLARIS, PYROS) com escudo e BOSS SLAYER, clãs, skins, ranking e cargos do Discord, missões diárias. O que eu não conseguir capturar de verdade, peço a gravação. Fecha com warhex.io + Discord.
- **Tom** (épico, direto, engraçado…): direto e gamer, ritmo rápido, frases curtas, um toque épico nos chefes. Sem exagero.
- **Narração, texto na tela ou só música?** Narração em PT-BR (voz da marca) + texto grande na tela + legenda. Música com licença clara, em volume baixo.
- **Tenho gravações de tela?** (caminhos dos arquivos ou "não"): **não.** Claude captura a gameplay real do jogo (Playwright) e usa só o que existe; o que não der pra capturar eu peço.
- **Call to action final** (jogar, entrar no Discord, seguir o canal…): "Jogue grátis em warhex.io. Em breve novidades: entre no Discord (link na descrição)." Sem data de lançamento.
- **Idioma** (PT-BR, legendas em EN/ES…): PT-BR; título/descrição também com termos em inglês (free browser RTS .io game) para alcançar mais gente.
- **Referências** (links de vídeos que eu gosto): nenhuma; usar o estilo de trailers curtos de jogos .io.
- **Observações livres:** o canal já tem um vídeo de 31 s ("Jogo de estratégia grátis no navegador..."); este deve ser **diferente**: mais completo, mostrando o jogo todo. Sempre subir como **privado** primeiro; só publico com o OK do dono.

---

## Regras que eu sigo (valem sempre)

1. **Não invento nada do jogo.** Só mostro o que existe. Faltou cena → peço a gravação.
2. **Sem data de lançamento nas peças novas** (usar "em breve"). *Atenção:* o `briefing.md` e a `voz.md` desta marca ainda trazem o CTA "Dia 15 de novembro"; **nesta peça eu ignoro isso**, a não ser que você escreva aqui que quer a data.
3. **Nada de número, ranking, quantidade de jogadores ou depoimento inventado.**
4. **SEO do YouTube:** título, descrição e tags atraindo também quem busca **bloble.io**, com *"projeto independente, sem afiliação ao bloble.io"*.
5. **Voz da marca:** direta, gamer, frases curtas, sem exagero (ver `voz.md`).
6. **Música e imagens de terceiros** só com licença clara.
7. **Segredos nunca entram** no vídeo nem nos arquivos.

## O que eu entrego (nesta ordem)

1. **Storyboard** em texto, cena por cena, com tempo. **Você aprova antes.**
2. Vídeo **MP4 1920×1080** (16:9) pelo fluxo do sistema: `roteiro.json` → `timing.json` → `video.html` → `video.mp4`
   (ferramentas em `ferramentas/video/`: `renderizar-yt.mjs`, `renderizar-16x9.mjs`, `quadros-16x9.mjs`).
3. **`youtube.md`**: 3 opções de título, descrição com links, tags, capítulos e ideia de **thumbnail** (capa pelo `capa.py`).
4. **Resumo curto** do que ficou de fora ou precisa de gravação nova.
5. Registro no `historico.md` da marca quando você disser que publicou.

## Links oficiais (já conferidos)

- Jogo: https://warhex.io · Discord: https://discord.gg/CsVHA7R7Vx · YouTube: https://www.youtube.com/@Warhexio
