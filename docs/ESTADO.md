# Estado do projeto Warhex.io (handoff)

Atualizado em 2026-11-01. Nada desta sessão foi commitado: tudo está só no PC (git status sujo).

## Regras do dono (valem sempre)
- Responder em PT-BR, curto. Subagentes em Sonnet, sem retestes automáticos.
- Segredos só em .env (bot, Supabase service_role, webhook de easter eggs, token do bot). Nunca no chat nem no git.
- Todo texto público otimizado para SEO e para quem busca "bloble.io" (dizer "projeto independente, sem afiliação ao bloble.io").
- Não citar data de lançamento (15/11) em posts novos.
- Nunca digitar senha/dados de pagamento pelo dono. Confirmar antes de ações irreversíveis ou públicas.
- Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Como rodar local (PC do dono)
- Cliente: `npx http-server . -p 3000 -c-1` em `client/` (build: `npm run build` em `client/`).
- Servidor de jogo Go: binário em scratchpad (`srv_new*.exe`) com `PORT=9090` e `9091`, rodando de `server/main`. Envs usados: `CORS_ALLOWED_ORIGINS`, `.env` local com `DISCORD_EGG_WEBHOOK_URL`.
- Balanceador: `loadbalancer/server.js` com `SERVER_ADDRESS=127.0.0.1:9090` (porta 3002). Se cair, o jogo dá "Connection Issue".
- Bot Discord: `node src/index.js` em `discord-bot/` (comandos registrados no servidor com `node src/registerCommands.js`; NUNCA registrar global sem incluir o comando de entrada `launch` da atividade).
- Atividade do Discord: `tools/tunnel-proxy.js` (porta 8088) + `cloudflared tunnel --url http://localhost:8088`; o endereço do túnel vai no Mapeamento de URL do portal (prefixo `/`), mais `/supabase` → `sbwotyhotmthlmtysltl.supabase.co`. O endereço muda a cada reinício.

## Feito nesta sessão
- Jogo: clãs, conquistas, nível, rally point, Aura, boss (barra de vida, ranking de dano, sem regeneração, tanque fere o núcleo, divisores 20/15/12, fala escondida), armory sem repetir, rotação com R, nascimento em colmeia, Micro Generator novo, fix de visibilidade, placar, bases neutras DESLIGADAS (`NEUTRAL_BASES=on` liga), Autogens voltou ao clássico.
- Easter eggs: 31 (nicks secretos, códigos `/konami /aura /bloble /pizza /gelo /fogo /smoke`, marcos de score, segredo dos chefes). Aviso automático no Discord (Avisos) via webhook; achados em `server/main/data/eggs_found.json`.
- Skins escondidas 151-170 (arte procedural em `client/assets/skins/legendary`): pacote Assinante (161-165) e Apoiador (166-170) com aura/soldados brilhando; ligadas ao seletor "Your Skins" pelo `users.skins.unlocked` e `user_skins` (Supabase).
- Bot: perfil rotativo (status/bio/avatar GIF), `/jogar` (atividade), `/avisos-dm` e `/enviar-aviso` (DM opt-in com cooldown), `/doei` (pedido de doação com Aprovar/Recusar no canal Administração), vigia de YouTube (RSS + abas), sync de cargos→skins (`skinRoleSync.js`, a cada 10 min).
- Discord: card de easter eggs em Avisos, post de atualização em Atualizações, aviso da atividade com @everyone em Avisos e Anúncios.
- Vídeos de divulgação PT/EN (com e sem narração robótica) na Área de Trabalho > Warhex-Videos; legendas/títulos PT/EN prontos.

## Pendente (por prioridade)
1. **Commit + push de tudo** (e confirmar o deploy de produção). Vars de produção: `DISCORD_EGG_WEBHOOK_URL`, `SUPABASE_DB_URL`, `BOT_RANK_ROLES=on`. Remote deve ser https://github.com/wilkerio/Warhex.io.git.
2. **Doações**: o dono vai passar chave Pix aleatória + nome do recebedor (RecargaPay) e link PayPal.me; publicar o card em Doações (canal 1565899894655422514) e testar `/doei` ponta a ponta.
3. **Login Discord no Supabase**: o dono configurou; a conta de dono (id ee412817…) já loga. Revogar o token `sbp_` vazado e ativar 2FA na conta Supabase.
4. Entrega das skins por cargo já funciona; falta decidir regras de valor por faixa de doação e checar na produção.
5. Servidor/hospedagem (Google Cloud com crédito) para tirar tudo do PC do dono; depois publicar a atividade e pedir aprovação do Discord.
6. Narração natural do vídeo (Gemini TTS/ElevenLabs): dono gera os áudios, eu mixo. Checar licença da música antes de postar.
7. Rich Presence da atividade ("Jogando Warhex.io · ..."): precisa trocar código OAuth no servidor com o client secret.
8. Preencher placeholders de privacidade/termos (razão social, comarca), persistir clãs em banco, Top.gg, itch/Medium, Pinterest restante.

## Limites conhecidos
- O servidor de jogo NÃO confere se a conta tem direito a uma skin do pacote (só o seletor esconde): é cosmético.
- Atividade do Discord só em Web/computador (Android/iOS desmarcados de propósito).
- O bot só roda enquanto o PC estiver ligado.

## 2026-11-02 — Sequência diária e pacotes de skins
- Servidor conta o tempo (server/network/daily_streak.go): 30 min ativos por dia (dia vira meia-noite de Brasília), só conta logado e com input nos últimos 30 s. Tabela `public.daily_streak` criada sozinha pelo servidor (RLS ligado).
- 20 pacotes por dias seguidos (ordem em `dailyPacks` no Go e `PACKS` em client/src/components/DailyRewards.js; devem ficar iguais). Texturas em client/assets/packs.
- Mensagens novas: 82 estado (JSON), 83 equipar (JSON), 84 pacote do jogador (todos veem). Pacote aplicado em unidades (Unit.bodyColor) e prédios (Building._body) pela cor do dono.
- Painel/chip: client/src/components/DailyPanel.js. Skins por nível (ids 17-56), abas e busca já feitas antes; ainda sem commit.
- Falta: testar no navegador, deploy do servidor Go, commit/push, post em Atualizações (/novidade).

## 2026-11-02 — Temporadas (Natal 2026 é a primeira)
- Servidor: server/network/season.go. Lista `seasons` (datas em Brasília); Natal 1/12/2026 a 7/1/2027. `SEASON_FORCE=natal-2026` no ambiente abre a temporada antes da data (teste).
- Pontos por partida (no fim, só conta logada): 5 por abate + 1 por minuto + pontuação/20000, máx 400. Tabela `public.season_points` criada pelo servidor.
- Prêmios (skins ids 57-60, arte Natal_01..04 em client/assets/skins/legendary): 100 Gorro, 300 Floco de Neve, 700 Presente, 1500 Papai Noel Hex (exclusiva). Ficam para sempre.
- Mensagens 85 (estado, JSON) e 86 (pedir estado). Cliente: client/src/components/SeasonPanel.js (chip 🎄 + painel + top 10).
- Nova temporada = adicionar item em `seasons` (Go), skins/ids livres e arte. Ideias: Carnaval, Páscoa, Festa Junina, Halloween.

## 2026-11-02 — Celular, convite e resumo de partida
- client/src/components/MobileControls.js: joystick da câmera (envia w/a/s/d), botão "Mandar tropas" (próximo toque vira clique direito), Todos/Comandante/Base/Recuar (usam as teclas configuradas), pinça para zoom. Só em telas de toque e só dentro da partida. Antes não havia nenhum controle de toque para jogar.
- client/src/components/MatchExtras.js: link de convite (?convite=nome, usa compartilhar nativo no celular ou copia) nos botões `data-invite` (fim de partida, painéis diário e temporada); saudação ao abrir o link; linhas extras no fim da partida (pontos da temporada, meta diária).
- Chip da sequência pisca quando a sequência está em risco (streak>0 e meta de hoje não cumprida).
- Tudo sem teste em aparelho real.

## 2026-11-03 — Engajamento: desafios, ranking semanal, fim de semana x2, convite, vitória, 4 temporadas
- Servidor `server/network/engage.go`: 3 desafios por dia (abates/minutos/pontuação, alvos por data, +50 pts cada), ranking semanal (semana começa na segunda, BRT), sábado e domingo valem x2 (semanal + temporada), convite com código por conta (amigo joga 1ª partida de 5+ min: convidado +100, quem convidou +200, máx. 5 por semana). Tabelas criadas sozinhas: weekly_points, daily_challenge, invite_codes, invites (RLS ligado). Mensagens 87 (estado + `gain` do fim de partida), 88 (pedir), 89 (código de convite).
- Pontos da partida são calculados no servidor e enviados ao fim da partida (`engageOnMatchEnd` no lugar de `seasonAddMatch`; agora `seasonAddPoints`).
- Temporadas: Natal (1/12/26–7/1/27), Carnaval (29/1–15/2/27), Páscoa (14/3–5/4/27), Junina (5/6–6/7/27), Halloween (10/10–2/11/27). Skins 57–76 (4 por temporada, imagens `Carnaval_0N`, `Pascoa_0N`, `Junina_0N`, `Halloween_0N`). Tier agora leva o nome do arquivo (`f`) e a temporada o ícone.
- Cliente: `Engage.js` (store), painel da temporada com desafios, ranking semanal e convite; tela de fim de partida com título (Recruta..Lenda Hex), confete, contagem de pontos, chips de destaques e botão Compartilhar (cartão PNG); pílula de meta na partida; `?convite=CODIGO` guardado até a 1ª partida.
- NÃO testado em navegador/celular, nem com banco real. "Repetição" = cartão de melhores momentos, não vídeo.

## 2026-11-03 — Check-in: prêmio por dia de sequência (efeito de tiro e cor da moita)
- Cada dia de sequência pode liberar algo diferente: pacotes (já existiam) + efeitos de tiro (dias 1, 4, 6, 8, 12, 16, 20, 30) + cores de moita (dias 2, 3, 5, 9, 11, 13, 15, 25). Liberado = melhor sequência da conta >= dia (nada extra no banco, só o que está equipado: `fx` e `bush` dentro do estado de `daily_streak`).
- Servidor: `server/network/daily_perks.go`. Msgs 90 (equipar {k,id}) e 91 (efeito de cada jogador, todos veem). Aviso de novos prêmios no toast da meta diária (`freshPerks`).
- Cliente: `FX`/`BUSH` em DailyRewards.js (ordem dos efeitos = servidor), rastro e brilho em Bullet.js, paleta em Bush.js (só na tela do dono, recria o sprite ao trocar), painel da sequência com "Próximos prêmios", efeitos e cores. NÃO testado em navegador.

## 2026-11-03 (noite) — Personalização, abas do placar, clãs com traição, menu e celular
- Personalização unificada (substitui "Unit Models"): pacote de skin, efeito de tiro e cor de moita; o dono tem tudo liberado; a escolha vale no menu e é enviada ao servidor dentro da partida. O pacote aparece em unidades, construções, comandante e ícones da barra; a cor do jogador vem do `resolveColor` (ligado em `NetworkManager._wireDaily`, também para visitante).
- Menu em duas abas (Jogar / Conta), só Overdrive, painéis novos nos 3 idiomas (`Tr.js`), celular reorganizado (fileira de botões, itens na base, chat escondido na partida).
- Placar com abas Leaderboard / Boss damage; botão Clan vive no topo da pilha do Aura; 11 skins antigas removidas do seletor.
- Clãs: disfarce (800), infiltrar (2500), trair (1500, destrói o comandante), verificar (150, +400 de recompensa). Dono verifica de graça qualquer jogador. Servidor: `clan_betray.go`, `game/betrayal.go`, msg 92 (aviso).
- Easter eggs do dono e de servidor de teste não contam nem são anunciados.
- Teste local: `WARHEX_DEV_AUTH=on` faz o servidor local aceitar a conta da página em localhost (só com a variável ligada e Origin localhost). NUNCA ligar em servidor público.
- Discord: cartões de atualização 5 e 6 postados, boas-vindas no privado, cargos por nível (ligar `BOT_LEVEL_ROLES=on`).

## 2026-11-03 (fim do dia) — Retenção: ranking de clãs, Domingo do Chefe, lembrete de sequência, clipes, primeiros passos
- Ranking semanal de clãs: pontos dos membros (partidas jogadas dentro do clã) em `clan_weekly`; 3ª aba "Clãs" no placar (top 5).
- Domingo do Chefe: domingo (Brasília) paga pontos de chefe em dobro (`game.IsBossSunday`, `BOSS_EVENT_FORCE=on` força); banner no painel; bot posta card no sábado 20h e domingo 10h.
- Lembrete de sequência por DM (bot, `BOT_RETENTION=on`): só para quem entrou em `/avisos-dm`, 1 por dia, à noite.
- Clipes: opt-in na Personalização ("Gravar clipes"), grava segmentos de 8 s do canvas e oferece "Salvar clipe" na tela final (`Clips.js`). Não existe em Safari/iOS sem MediaRecorder.
- Primeiros passos: ao concluir os 3, confete e convite de amigo.
- ATENÇÃO: o servidor LOCAL com `SUPABASE_DB_URL` grava no banco REAL (daily_streak, season_points...). Dados de teste da conta do dono ficam lá.

## 2026-11-03 (noite) — 8 páginas de guia para SEO (PT-BR)
- Páginas estáticas em `client/<slug>/index.html` + `client/seo.css`: o-que-e-warhex, como-jogar, chefes-do-mundo, clas-e-traicao, skins-e-temporadas, sequencia-diaria, alternativa-ao-bloble-io, perguntas-frequentes. Cada uma tem title/description, canonical, hreflang pt-BR, Open Graph, JSON-LD (Article + BreadcrumbList; FAQPage no FAQ), links internos e rodapé com aviso "independente, sem afiliação com bloble.io".
- Gerador: o script `build_seo.py` ficou no scratchpad da sessão (não está no repo); se for refazer, edite os HTML direto.
- Sitemap atualizado; link "Guias · Guides" no rodapé do jogo (`#guides-link`) para o Google achar as páginas a partir da home.
- Falta: publicar o site, enviar o sitemap no Google Search Console e no Bing Webmaster Tools.
- Páginas agora em 3 idiomas (24 páginas): PT em `/<slug>/`, EN em `/en/<slug>/`, ES em `/es/<slug>/`, com hreflang (pt-BR, en, es, x-default=en), seletor PT/EN/ES no topo e sitemap com alternates. Gerador versionado em `tools/seo/` (rode `python tools/seo/build_seo_all.py`; o conteúdo PT está em `build_seo.py`, EN/ES em `seo_i18n_*.py`).

## 2026-11-03 (noite) — Jogo no ar na VPS, HTTPS, bot, portais, anúncios preparados
- **VPS**: Hostinger KVM 2 (2 vCPU, 8 GB), IP 187.41.115.100, Ubuntu 22.04. Acesso só por chave SSH (root, sem senha); firewall ufw 22/80/443; fail2ban e atualizações automáticas. Usuário de serviço `warhex`, código em `/opt/warhex/app`.
- **DNS** na Hostinger (domínio e VPS na mesma conta): `warhex.io`, `www` e `api` → IP da VPS; TXT do Google Search Console. HTTPS com Let's Encrypt (certbot, renovação automática, vence em 2027-02-01). `www` e IP redirecionam para `https://warhex.io`.
- **Serviços systemd**: `warhex-game@9090` (OVERDRIVE) e `warhex-game@9091` (FFA) — binário Go em `server/bin/game-server`; `warhex-lb` (balanceador, porta 3002, atrás de `api.warhex.io`); `warhex-bot` (bot do Discord, com o estado `*_state.json` copiado do PC); nginx serve `client/` e faz proxy dos WebSockets `/ffa*` e `/overdrive*` (só essas rotas; `/reboot` fica bloqueado).
- **Env na VPS** (nunca no git): `loadbalancer/.env` (SERVER_ADDRESS=warhex.io, CORS), `discord-bot/.env`, `server/main/.env`, `/opt/warhex/game.env` (DEVICE_ID_SIGNING_SECRET). O servidor Go ainda NÃO tem SUPABASE_DB_URL (progresso dos chefes e trava de sessão só em memória).
- `DISABLE_MULTIBOX_CHECK=true` no serviço do jogo: a regra "1 conexão por IP" dava "Connection Issue" a quem divide IP. Se virar abuso, criar limite mais brando (3–4 por IP).
- **Música**: 8 faixas em `/opt/warhex/media/music/` (fora do código, sobrevive a deploy) + `playlist.json`; o client lê `/assets/music/playlist.json` primeiro e só depois o Supabase (`fetchSelfHostedMusicTracks`).
- **Portais (Poki / CrazyGames)**: `PokiBridge.js` ao lado do `CrazyGamesBridge.js`; modo portal (`?platform=poki|crazygames` ou host/referrer do portal) liga `portal-mode`, aponta o balanceador para `https://api.warhex.io`, desliga AdSense e esconde links externos. CSP do `index.html` liberada para os SDKs. Go e balanceador aceitam origens https de poki.com, poki-gdn.com e crazygames.com. Falta: anúncio entre partidas (commercialBreak/midgame), loadingStart/Stop do CrazyGames, filtro de palavrão em NOME (Poki), pacote zip e envio nos painéis.
- **Anúncios (AdSense)**: site `warhex.io` verificado e em análise. `client/ads.js` desligado (`ENABLED=false`, slots vazios); espaços `.wx-ad` nas 24 páginas de guia (gerador em `tools/seo/build_seo_all.py`) e na tela de fim de partida. Só mostra para adulto que aceitou cookies, fora de portal. No dia da aprovação: criar 3 blocos display, colar os `data-ad-slot` no `ads.js` e trocar `ENABLED`.
- `robots.txt` não bloqueia mais `/dist/`. Search Console verificado; falta enviar o `sitemap.xml`.
- Pendências: erro de criar conta (precisa da mensagem exata; causas prováveis no Supabase: limite de e-mail, gatilho do banco, Site URL/Redirect URLs com https://warhex.io); dar ao Go o acesso ao banco; vídeo + Short; pacote para os portais.
