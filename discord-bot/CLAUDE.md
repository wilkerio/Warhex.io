# Discord bot — como publicar atualizações

## Padrão do canal de atualizações (obrigatório)

Toda atualização é **uma única mensagem** no formato **Components V2** (cartão com barra roxa).
**Nunca** usar embeds nem várias mensagens soltas: já foi feito e o dono mandou refazer.

Estrutura, em ordem:
1. Imagem(ns) no topo (galeria, `attachment://`). Print do jogo ou arte da novidade.
2. Texto 🇧🇷: título `# <emoji> Atualização: tema` e **uma linha por novidade**, começando com emoji e rótulo em **negrito**, depois o resumo.
3. Divisória.
4. Texto 🇺🇸: `### 🇺🇸 Update: theme` e um parágrafo corrido.
5. Texto 🇪🇸: `### 🇪🇸 Actualización: tema` e um parágrafo corrido.
6. Rodapé em itálico: `*Imagem de exemplo · Jogo .io de estratégia grátis, para quem gosta de base e defesa. Projeto independente, sem afiliação com bloble.io.*`
7. Divisória.
8. Botões de link: `🎮 Jogar · Play · Jugar` (https://warhex.io). Opcional: outro botão para um canal ou página citada na atualização (ex.: Easter eggs).

Regras:
- Sem ping por padrão (`allowedMentions: { parse: [] }`). Só marcar cargo/@everyone se o dono pedir.
- Cor do cartão: `BRAND.purple` (0x8f6bff).
- Texto total do cartão: máx. 4000 caracteres (o `buildCard` já valida).
- Não citar a data de lançamento (15/11) em post novo; usar "em breve".
- Todo texto público deve ajudar o SEO de "bloble.io" e deixar claro que o Warhex é independente, sem afiliação.
- Escrever em português do Brasil (e traduzir para EN/ES na mesma mensagem).
- Publicar só quando o dono pedir. Nunca colocar token no código, no chat ou em commit.

## Como postar

Use `src/templates.js` (`buildCard`) e `findUpdatesChannel` de `src/commands/novidade.js`. Exemplo:

```js
const { buildCard, BRAND } = require("./src/templates.js");
const { findUpdatesChannel, GAME_URL } = require("./src/commands/novidade.js");
const payload = buildCard({
  accent: BRAND.purple,
  files: [{ path: "banner.png", name: "banner.png" }],
  parts: [
    { image: "banner.png" },
    { text: PT }, { sep: true },
    { text: EN }, { text: ES },
    { text: FOOT }, { sep: true },
    { buttons: [{ label: "Jogar · Play · Jugar", emoji: "🎮", url: GAME_URL }] },
  ],
});
await channel.send(payload);
```

- O token vem do `.env` (`DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`); o script usa `dotenv` e nunca imprime o valor.
- Mensagem V2 não aceita `content` nem `embeds` junto.
- Para corrigir um post: apagar a mensagem do próprio bot (`message.delete()`) e postar de novo. Só apagar mensagens do bot, e só o que o dono pediu.

## Lendo o canal

Mensagens V2 aparecem com `content` vazio e sem embeds ao ler pela API (`message.embeds`). Isso é normal: o texto fica em `message.components`. Para ver o padrão, olhe no próprio Discord ou leia os componentes.

## Histórico

- Atualizações 1 e 2 (antigas) e a de chefes/segredos são o modelo.
- Atualização de Natal, celular e convites: refeita neste formato.

## Boas-vindas no privado

- `src/welcomeDm.js` manda o cartão de boas-vindas (banner `assets/welcome_banner.png`, texto PT/EN/ES, botões) no DM de quem entra no servidor, **uma vez por pessoa** (`data/welcome_dm_sent.json`, fora do git). DM fechado é ignorado sem erro.
- Ligado ao evento `GuildMemberAdd` em `src/index.js`.
- Precisa de `BOT_ENABLE_GUILD_MEMBERS_INTENT=true` no `.env` **e** do toggle "Server Members Intent" no Developer Portal do bot, depois reiniciar o bot.

## Cargos por nível (`src/levelRoles.js`)

- Cargos Recruta (nível 1), Soldado (10), Comandante (20), General (30) e Lenda Hex (40+) para quem vinculou o Discord. O bot cria os cargos se não existirem e mantém cada membro no certo (checa a cada 5 min; nível vem de `users.progression.level`).
- Avisa no chat geral (ou `LEVEL_ANNOUNCE_CHANNEL_ID`) quando alguém vira Comandante ou mais ("Uma Lenda Hex nasceu!") e quando falta 1 nível ("General a caminho..."). Sem ping. A primeira passada só registra, não anuncia.
- Liga com `BOT_LEVEL_ROLES=on` no `.env` (`dry` só mostra no log). O bot precisa da permissão Gerenciar Cargos. Estado em `level_roles_state.json` (fora do git).

## Retenção (`src/retention.js`)

- `BOT_RETENTION=on` (ou `dry` só loga). Roda a cada 30 min.
- **Lembrete de sequência:** à noite (20h–23h30 de Brasília) manda 1 DM por pessoa por dia para quem entrou em `/avisos-dm`, tem sequência viva (>= 2 dias) e ainda não cumpriu a meta do dia (lê `daily_streak` no Supabase). Fila lenta, DM fechado é ignorado.
- **Domingo do Chefe:** card no canal de avisos no sábado às 20h ("amanhã") e no domingo às 10h ("hoje"), sem ping. Canal: `EVENTS_CHANNEL_ID` (padrão Avisos). No servidor do jogo, domingo (Brasília) paga pontos de chefe em dobro (`BOSS_EVENT_FORCE=on` força para teste).
- Estado em `streak_reminder_state.json` e `event_posts_state.json` (fora do git).
