<div align="center">

# WARHEX.IO

### Jogo .io de estratégia multiplayer em tempo real, direto no navegador

Grátis, sem download e sem cadastro. Construa uma base, produza Aura, defenda o que é seu e ataque quem vacilar.

<p>
  <img src="https://img.shields.io/badge/Go-1.22-111827?style=for-the-badge&logo=go&logoColor=00ADD8" />
  <img src="https://img.shields.io/badge/WebSocket-tempo%20real-111827?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Node.js-servi%C3%A7os-111827?style=for-the-badge&logo=node.js&logoColor=5FA04E" />
  <img src="https://img.shields.io/badge/Supabase-contas%20e%20dados-111827?style=for-the-badge&logo=supabase&logoColor=3ECF8E" />
  <img src="https://img.shields.io/badge/licen%C3%A7a-AGPL--3.0-111827?style=for-the-badge" />
</p>

**[Jogar agora](https://warhex.io)** · **[Discord](https://discord.gg/CsVHA7R7Vx)**

<img src="preview.png" alt="Prévia do Warhex.io" width="720" />

</div>

---

## O jogo

Cada partida começa com você e uma base protegida num mapa compartilhado com outros jogadores, bots e três chefes. A base gera **Aura**, o recurso que paga tudo: geradores, torretas, muros, quartéis e a armory. Você treina tropas, defende o território e ataca outros jogadores para subir no ranking.

- **Chefes do mundo:** GLACIUS, SOLARIS e PYROS. Quebre os geradores de escudo primeiro e depois o núcleo para ganhar a tag *Boss Slayer* e bônus de poder.
- **Clãs:** até 10 membros, chat privado, ranking semanal e também traição e espiões.
- **Modos:** Overdrive e FFA.
- **Progressão:** nível, conquistas, sequência diária (30 minutos por dia), temporadas e mais de 20 pacotes de skins.
- **Contas:** login com Google ou Discord, com progresso salvo. Também dá para jogar sem login.
- **Idiomas:** português, inglês e espanhol.

> Projeto independente, sem afiliação ao bloble.io.

## O que este projeto demonstra

| Área | Implementação |
|---|---|
| **Tempo real** | Cliente e servidor por WebSocket, com o servidor como autoridade do estado |
| **Servidor de jogo** | Go: entidades, construções, tropas, chefes, clãs, temporadas e bots |
| **Cliente** | JavaScript, Webpack, SWC e Web Workers para a rede |
| **Autenticação** | Node.js, Express, Discord e Firebase Admin |
| **Contas e dados** | Supabase (PostgreSQL), com políticas de acesso por linha |
| **Distribuição** | Balanceador que descobre e distribui jogadores entre servidores |
| **Bot do Discord** | Ranking, atividade do jogo, avisos e sincronização de cargos com skins |
| **Infra** | Nginx, GitHub Actions e deploy em VPS |

## Arquitetura

~~~text
                         ┌──────────────────┐
                         │ Cliente (browser)│
                         └────────┬─────────┘
                                  │ WebSocket / API
                                  ▼
                    ┌───────────────────────────┐
                    │ Descoberta / balanceador  │
                    └────────────┬──────────────┘
                 ┌───────────────┼───────────────┐
                 ▼               ▼               ▼
            Servidor Go     Servidor Go     Servidor Go
                 └───────────────┼───────────────┘
                                 │
                    Supabase (contas, ranking, skins)

        ┌───────────────────────┐        ┌──────────────────┐
        │ Serviço de autenticação│        │ Bot do Discord   │
        │ Discord + Firebase     │        │ ranking e avisos │
        └───────────────────────┘        └──────────────────┘
~~~

## Estrutura do repositório

~~~text
Warhex.io/
├── server/          # Servidor de jogo em Go
├── client/          # Cliente web (jogo, páginas de guia e SEO em PT/EN/ES)
├── auth-server/     # Serviço de autenticação (Node.js)
├── loadbalancer/    # Descoberta e distribuição de servidores
├── discord-bot/     # Bot do Discord
├── docs/            # Estado do projeto, deploy e scripts SQL do Supabase
├── scripts/         # Scripts de deploy
└── nginx_default    # Configuração do proxy reverso
~~~

## Como rodar localmente

Você precisa de Go 1.22+, Node.js 20+ e um projeto no Supabase.

~~~bash
# Servidor de jogo
cd server/main
PORT=9090 go run .

# Cliente
cd client
npm install
npm run build
npx http-server . -p 3000 -c-1

# Autenticação
cd auth-server
npm install
npm start
~~~

Abra `http://localhost:3000`. Cada serviço tem as próprias instruções de ambiente.

### Configuração e segurança

- Copie `auth-server/.env.example` para `auth-server/.env` e preencha com as suas credenciais do Discord. **Nunca** versione o `.env` real.
- Para o Firebase Admin, copie `auth-server/firebaseServiceAccountKey.example.json` para `firebaseServiceAccountKey.json` e use a sua chave. O arquivo real fica no `.gitignore`.
- A chave `service_role` do Supabase só pode existir no servidor ou no bot, nunca no cliente.
- As políticas e o endurecimento do banco estão em `docs/supabase_*.sql`.
- O deploy por GitHub Actions está em `docs/digitalocean-github-actions.md`. Host, usuário e chaves SSH vêm de secrets e variáveis do repositório, nunca do código.
- As dependências são instaladas com `npm install` em cada serviço. A pasta `node_modules/` não é versionada.

## Contribuindo

Sugestões e correções são bem-vindas por issue ou pull request. Para mudanças maiores, abra uma issue antes, para alinharmos a ideia.

## Licença

Distribuído sob a licença **GNU AGPL-3.0**. Veja o arquivo [LICENSE](LICENSE). Quem rodar uma versão modificada como serviço de rede precisa disponibilizar o código-fonte dela.

## Autor

**Wilker Júnio**, desenvolvedor Full Stack em Brasília/DF.
[wilkerdigital.com.br](https://wilkerdigital.com.br) · [GitHub](https://github.com/wilkerio) · [LinkedIn](https://www.linkedin.com/in/wilkerjunio)
