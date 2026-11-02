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
