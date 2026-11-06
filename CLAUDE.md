# Warhex.io — guia do projeto (leia antes de mexer)

Jogo .io de estratégia multiplayer no navegador, grátis, sem download e sem cadastro. Projeto independente, sem afiliação ao bloble.io.
Site: https://warhex.io · Discord: https://discord.gg/CsVHA7R7Vx · Estado detalhado: `docs/ESTADO.md` · Bot do Discord: `discord-bot/CLAUDE.md`.

## Regras do dono (valem sempre)
- Responder em PT-BR, curto. Subagentes em Sonnet por padrão, sem retestes automáticos, um projeto por sessão (plano limitado).
- Segredos só em `.env` / `/opt/warhex/game.env` (tokens, Supabase, webhooks, chaves). Nunca no chat, no git nem em memória.
- Todo texto público otimizado para SEO e para quem busca "bloble.io" (sempre "projeto independente").
- Não citar data de lançamento (15/11) em posts novos: usar "em breve".
- Eu nunca crio conta, digito senha ou dado de pagamento pelo dono. Aceitar termos, publicar, enviar mensagem/email em nome do dono: só com "pode" explícito no chat.
- Em testes na produção, nunca usar o nick "Warhex" nem apelidos secretos (disparam o easter egg no Discord). Usar nicks neutros (ex: NovaGuard).
- Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Remote: https://github.com/wilkerio/Warhex.io.git (branch master).

## O jogo (o que é)
- Cada jogador tem uma base: gera Aura (recurso), constrói geradores, torretas, muros, quartéis, armory; treina tropas e ataca outros jogadores para subir no ranking.
- 3 chefes no mapa: GLACIUS, SOLARIS, PYROS. Quebrar os geradores de escudo (ciano) primeiro, depois o núcleo → tag BOSS SLAYER + bônus de poder. Ranking de dano em chefes.
- Modos: OVERDRIVE e FFA. Clãs (e traição), conquistas, nível, rally point, "passos iniciais".
- Contas (Supabase): login Google/Discord; progresso, sequência diária, temporadas e skins ficam por conta. Dá para jogar sem login.
- Sequência diária: 30 min ativos/dia, 20 pacotes de skin por dias seguidos (`dailyPacks` em Go e `PACKS` em `client/src/components/DailyRewards.js`, devem ser idênticos).
- Temporadas: Natal 2026 (1/12/2026 a 7/1/2027) é a primeira; skins 57-60; nova temporada = item em `seasons` (server/network/season.go).
- Skins: níveis 17-56; ocultas 151-170 (Assinante 161-165, Apoiador 166-170). Servidor não valida posse de skin (cosmético).
- 31 easter eggs (nicks secretos, códigos `/konami /aura /bloble /pizza /gelo /fogo /smoke`, marcos de score) com aviso automático no Discord.
- Placar: `k` abaixo de 1M, `M` (milhões) a partir de 1.000.000 (servidor `game/leaderboard.go` + `network/encoder.go`, worker `client/src/network/network.worker.js`, formatadores em `UIManager.js` e `Leaderboard.js`).
- Música: 8 faixas em `/opt/warhex/media/music/` + `playlist.json` (o client lê `/assets/music/playlist.json` primeiro).

## Arquitetura
- `client/` — JS (webpack → `client/dist/index.js`), `index.html`, `style.css`, `consent.js` (idade 13+/cookies, LGPD), `ads.js` (AdSense, ainda desligado), páginas SEO/guias em PT/EN/ES, sitemap. Código em `client/src/` (Core, managers, integrations).
- `server/main/` — servidor de jogo em Go (porta por env `PORT`, `BIND`, `CORS_ALLOWED_ORIGINS`, `DISABLE_MULTIBOX_CHECK=true`, `DEVICE_ID_SIGNING_SECRET`). Salas: 9090 overdrive, 9091 ffa.
- `loadbalancer/` — Node (porta 3002): `/get-server`, `/online`; `.env` com `SERVER_ADDRESS`, CORS, portas.
- `discord-bot/` — bot do servidor Discord (perfil rotativo, `/jogar`, `/novidade`, `/avisos-dm`, `/doei`, cargos por nível/rank, easter eggs).
- `supabase/` — SQL/config do banco. `auth-server/`, `tools/` (SEO, portal, túnel), `docs/`, `video-studio/` (vídeos/capas, local), `warhexbonk/` (salas bonk.io), `warhex-brand-kit/`.
- Progresso de chefes e sessão ficam em memória no Go: falta `SUPABASE_DB_URL` no servidor de produção (precisa do OK do dono).
- Mensagens de rede: 82 estado diário, 83 equipar, 84 pacote do jogador, 85 temporada, 86 pedir temporada.
- Sync de upgrade: `NetworkManager.js` (`UPGRADE_VERIFY_*`: 1,2 s × 3 tentativas; resync automático sem mensagem no chat).

## Produção (VPS Hostinger KVM 2, Ubuntu 22.04, IP 187.41.115.100)
- Acesso só por chave SSH (`~/.ssh/id_ed25519_warhex`, usuário root). ufw 22/80/443, fail2ban. Usuário de serviço `warhex`.
- Código em `/opt/warhex/app/{client,server,loadbalancer,discord-bot}`; envs: `/opt/warhex/game.env`, `loadbalancer/.env`, `discord-bot/.env`.
- nginx `/etc/nginx/sites-available/warhex`: estático de `/opt/warhex/app/client`, WS `/ffa*` → 9091 e `/overdrive*` → 9090, `/get-server|online` e `api.warhex.io` → 3002, `Cache-Control: no-cache` para `index.html` e `/dist/`. Let's Encrypt (certbot). `/opt/warhex` precisa de `chmod 751`.
- Serviços systemd: Go (portas 9090/9091), load balancer, `warhex-bot`, e `warhex-bonk@{main,2v2,deathball,pick1,pick2,qge}` (salas bonk.io, código em `/opt/warhex/bonk`, um `.env.<sala>` por sala).
- DNS na Hostinger (zona via API). Resíduos conhecidos: registro `futuro.warhex.io` e `/root/nginx-backup-*` (podem apagar).

### Deploy do cliente (receita)
Atalho: `bash scripts/deploy-client.sh` (build + envio + atualiza `version.json`). Quem está jogando vê "Atualizando em 5…4…3…2…1" e a página recarrega sozinha (`client/src/components/UpdateWatcher.js` consulta `/version.json` a cada 45 s; só no site oficial). Bots: `BOT_COUNT=5`, `BOT_HUMAN_LIMIT=3` em `/opt/warhex/game.env` (saem com 3 humanos).
Passo a passo manual:
1. `cd client && npx webpack` (gera `dist/index.js`).
2. Trocar a versão em `index.html` (`dist/index.js?v=...`, `style.css?v=...`) quando mudar JS/CSS.
3. `scp` de `dist/index.js`, `index.html`, `style.css` para `/opt/warhex/app/client/` (e `chown warhex:`).
4. Commit + push em master. Conferir com Ctrl+F5 em warhex.io.
- Servidor Go: recompilar o binário, copiar e reiniciar o serviço. Load balancer/bot: copiar e `systemctl restart`.

## Portais e distribuição
Padrão de integração: `client/src/integrations/{CrazyGamesBridge,PokiBridge,GameDistributionBridge}.js` (mesma interface; `window.__WARHEX_PLATFORM__`; `gameplayStart/Stop`, `onMatchStarted/Ended`). Seleção em `client/src/index.js` (GD → Poki → CrazyGames). Modo portal: CSS próprio, SDK com timeout de 8 s (nunca trava fora do iframe). Origens de portal liberadas em `server/main/main.go` (`isPortalOrigin`) e `loadbalancer/server.js` (`PORTAL_DOMAINS`).
- Pacote de portal: `tools/portal/build_portal.py` → `portal-build/warhex-portal.zip` (index.html na raiz, sem música). Para GD o zip é o jogo de verdade (atualização = refazer e subir).
- Zip "moldura" (usado em Newgrounds e Game Jolt): só um `index.html` com iframe para `https://warhex.io/`; atualiza sozinho com o site. Fica no scratchpad da sessão; recriar se preciso.
- Status (06/11/2026):
  - **No ar:** warhex.io, itch.io (usuário wilkerio), Newgrounds (/portal/view/1060945), Game Jolt (jogo 1115933), post de atualização no Discord, 6 salas bonk.io.
  - **GameDistribution:** rascunho (jogo 80292, Game ID faf281da19b6410cbe2e20ba72bd1693). SDK "No": o anúncio de teste (Interstitial) não aparece; pedir suporte. Request Activation só libera depois.
  - **CrazyGames:** rejeitado ("qualidade geral"). Reenviar só após melhorar tela de entrada/tutorial/acabamento.
  - **AdSense:** site conectado, esperando aprovação. Quando aprovar: `client/ads.js` `ENABLED=true`, blocos separados, atualizar texto de cookies.
  - **Poki:** pausado. **Kongregate:** só por email (bd@kongregate.com), não feito.
  - **Search Console/Bing:** enviar `https://warhex.io/sitemap.xml` e pedir indexação (com o dono).
- Contas: GameDistribution `wilkerfreelancertrabalho@gmail.com`; AdSense na conta WarHex (suportewarhex.io@gmail.com); itch/Newgrounds/Game Jolt criadas pelo dono.

## Salas bonk.io (divulgação) — `warhexbonk/sala-exemplo/sala-exemplo`
Lib `bonktools`; `src/index.ts` escolhe a sala por `MODO` (`ia`, `ia2`, `pick`, `deathball`, `qge`). Salas: 1v1 vs IA, 2v2 vs IA, 1v1 Pick, 2v2 Pick, Death Ball, Quem Ganha Escolhe (QGE).
- QGE (`src/ia/sala-qge.ts`): vencedor escolhe modo/mapa (`!modo`, `!iniciar`), limite de mapa 500 peças (`QGE_MAX_PECAS`), todos na sala jogam (máx. 4, blobs só para 1/2/4), `!ponto/!ganhei/!perdi`, expulsa quem fica parado 30 s na partida. O link da sala muda a cada reinício (ver `journalctl -u warhex-bonk@qge`). Evitar reiniciar várias vezes seguidas (bonk.io dá `createRoom timed out`).
- Mensagem de boas-vindas inclui o convite do Discord. Credenciais só nos `.env*` (chmod 600), nunca no git.

## Vídeo / YouTube
- Canal ajustado (bio, banner, capas; 1 vídeo + 1 Short publicados). Pasta local `video-studio/marcas/warhex/` (identidade, voz, assets). Briefing do próximo vídeo: `video-studio/marcas/warhex/videos/2026-11-03-novo-video/CLAUDE.md`. Só mostrar o jogo real.
- Playwright (de `sistema-de-conteudo/node_modules`) para gravar capturas. O Chrome do Claude (MCP) só funciona após carregar as ferramentas via ToolSearch.

## Pendências (prioridade)
1. Ticket de suporte do GameDistribution (SDK/anúncio de teste) e depois Request Activation.
2. Search Console + Bing: sitemap e indexação.
3. Divulgação: Reddit (r/WebGames, r/IndieGaming, r/iogames), diretórios .io, vídeo curto (TikTok/Reels/Shorts) — vídeo e Short novos ainda por montar.
4. Erro de cadastro (Supabase): precisa da mensagem exata; Site URL/Redirect URLs devem incluir `https://warhex.io`.
5. ~~DB no servidor Go~~ feito em 06/11/2026: `BOT_DB_URL` (Session pooler do Supabase) em `/opt/warhex/game.env`; bots e progresso de chefes persistem. Para trocar a senha: `bash scripts/set-bot-db.sh`. Backup do env antigo em `/root/game.env.backup-20261106`.
6. Doações (Pix/PayPal), regras de skin por faixa, persistir clãs em banco, Top.gg.
7. Conferir se o Play do Game Jolt abre o jogo; remover resíduos do VPS (`futuro.warhex.io`, backups do nginx).

## Como me conectar aos serviços (sem segredos aqui)
- **YouTube (API):** `video-studio/client_secret.json` (OAuth tipo Desktop, baixado do Google Cloud) e `video-studio/youtube-token.json` (gerado no login). Os dois estão no `.gitignore`; nunca colar o conteúdo no chat.
  - Autorizar de novo: `node ferramentas/youtube/enviar.mjs --autorizar` (o dono faz o login e escolhe o canal; `--gerenciar` pede escopo para listar/apagar vídeos).
  - Subir vídeo: `node ferramentas/youtube/enviar.mjs <pasta> --sim` (privado por padrão; `--visibilidade=unlisted|public`). A pasta tem `video.mp4` e `youtube.json`. Miniatura: pelo YouTube Studio ou pelo Chrome.
  - Publicar só com OK explícito do dono, mostrando título, descrição, miniatura e visibilidade.
- **Chrome do Claude (MCP `claude-in-chrome`):** carregar as ferramentas com ToolSearch antes (tabs_context_mcp, navigate, computer, find, read_page, get_page_text, file_upload, form_input). Serve para painéis (GameDistribution, Newgrounds, Game Jolt, AdSense, itch.io, Search Console). Eu não faço login, não crio conta e não aceito termos sem o dono mandar; uploads de arquivo funcionam em alguns sites (Game Jolt) e em outros o dono sobe (Newgrounds).
- **VPS:** `ssh -i ~/.ssh/id_ed25519_warhex root@187.41.115.100`. Nunca copiar o token da Hostinger nem as `.env` para o chat.
- **Hostinger DNS/API:** token só em variável de ambiente do PC do dono (`HOSTINGER_API_TOKEN`), nunca em arquivo versionado.
- **Supabase:** painel do dono; leitura de dados de produção exige OK dele (o classificador bloqueia leitura direta). `SUPABASE_DB_URL` fica em `.env`.
- **Discord:** token do bot em `discord-bot/.env` (`DISCORD_BOT_TOKEN`); o bot está em 2 servidores (o do Warhex.io tem id 1453381417902800969; canal 🔄 Atualizações id 1455174346443063419). Comandos registrados por servidor com `node src/registerCommands.js`.
- **bonk.io:** conta e salas nos `.env*` de `warhexbonk/sala-exemplo/sala-exemplo` (VPS: `/opt/warhex/bonk`).
- **Git/GitHub:** `gh` CLI, remote wilkerio/Warhex.io.
