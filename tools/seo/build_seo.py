# Builds the 8 PT-BR guide pages of Warhex.io into client/<slug>/index.html and refreshes the sitemap.
import html
import json
import math
import os
import re

ROOT = r"C:\Users\User\Documents\GitHub\Warhex.io\client"
SITE = "https://warhex.io"
DATE = "2026-11-03"
GAME = SITE + "/"
DISCORD = "https://discord.gg/CsVHA7R7Vx"
YOUTUBE = "https://www.youtube.com/@Warhexio"
OG = SITE + "/assets/og-image.png"

PAGES = []


def page(slug, title, desc, h1, lead, accent, glyph, eyebrow, body, faq=None, cta="Quero jogar agora, é grátis"):
    PAGES.append(dict(slug=slug, title=title, desc=desc, h1=h1, lead=lead, accent=accent, glyph=glyph, eyebrow=eyebrow, body=body, faq=faq or [], cta=cta))


# ---------------------------------------------------------------- 1
page(
    "o-que-e-warhex",
    "O que é Warhex.io: jogo .io de estratégia grátis",
    "Warhex.io é um jogo .io de estratégia grátis no navegador: construa sua base, defenda, derrube chefes e junte um clã. Sem download. Projeto independente.",
    "O que é Warhex.io",
    "Um jogo .io de estratégia que roda no navegador: você constrói uma base, produz Aura, defende o que é seu e ataca quem vacila. Grátis, sem download, em português, inglês e espanhol.",
    "#8f6bff", "HEX", "Guia · Comece aqui",
    """
<h2>Em uma frase</h2>
<p><strong>Warhex.io é um jogo .io multijogador de base e defesa:</strong> cada partida começa com você e uma base protegida num mapa compartilhado com outros jogadores, três chefes e bots. Você cresce construindo, e perde construindo errado.</p>

<h2>Como é uma partida</h2>
<ol>
  <li><strong>Você nasce protegido.</strong> Um anel verde mostra a área segura do início. Dentro dele ninguém te ataca.</li>
  <li><strong>Você produz Aura.</strong> Geradores criam Aura, o recurso que paga tudo: torres, muros, quartéis e tropas.</li>
  <li><strong>Você monta a defesa e as tropas.</strong> Soldados, tanques e tanques de cerco saem do quartel. O comandante é a sua peça mais forte.</li>
  <li><strong>Você sai do anel e disputa o mapa.</strong> Outros jogadores, bots e três chefes dividem o espaço com você.</li>
</ol>

<div class="callout"><p><strong>Em 30 segundos:</strong> construa um gerador, coloque três torres e um quartel. O jogo mostra esses "Primeiros passos" na tela e dá XP por cada um.</p></div>

<h2>O que tem de diferente</h2>
<div class="grid">
  <div class="card"><h3>Chefes que juntam todo mundo</h3><p>GLACIUS, SOLARIS e PYROS andam pelo mapa. Derrubar um exige cooperação. <a href="/chefes-do-mundo/">Veja os chefes</a>.</p></div>
  <div class="card"><h3>Clãs com traição</h3><p>Aliança, chat privado, espião, tag falsa e golpe. <a href="/clas-e-traicao/">Veja os clãs</a>.</p></div>
  <div class="card"><h3>Motivo para voltar</h3><p>Sequência diária, desafios, temporadas e skins. <a href="/sequencia-diaria/">Veja a sequência</a>.</p></div>
</div>

<h2>Para quem é</h2>
<p>Para quem gosta de jogos .io de estratégia, de montar defesa e de partidas curtas que ainda assim têm profundidade. Se você já jogou <strong>bloble.io</strong> ou parecidos, vai se sentir em casa. Veja a <a href="/alternativa-ao-bloble-io/">comparação com o bloble.io</a>.</p>

<h2>Onde jogar</h2>
<p>No navegador, no computador ou no celular, sem instalar nada. O jogo tem <strong>controles de toque</strong> no celular: joystick para mover a câmera, botão para mandar as tropas e atalhos de seleção. Para guardar progresso (nível, sequência, temporada) você entra com uma conta.</p>

<h2>Projeto independente</h2>
<p>Warhex.io é um jogo <strong>independente</strong> e <strong>sem afiliação com o bloble.io</strong> ou com qualquer outro jogo citado nestas páginas. Nomes de outros jogos aparecem só para ajudar quem procura algo parecido.</p>
""",
    faq=[
        ("Warhex.io é grátis?", "Sim. Você joga de graça no navegador, sem baixar nada."),
        ("Precisa de conta para jogar?", "Não para a primeira partida. A conta guarda nível, sequência diária e temporada."),
    ],
)

# ---------------------------------------------------------------- 2
page(
    "como-jogar",
    "Como jogar Warhex.io: guia para começar bem",
    "Aprenda a jogar Warhex.io: Aura, geradores, torres, quartel, tropas, comandante, controles no PC e no celular e dicas para as primeiras partidas.",
    "Como jogar Warhex.io",
    "Cinco minutos de leitura e você entra na primeira partida sabendo o que construir, o que atacar e o que evitar.",
    "#60eaff", "WASD", "Guia · Para iniciantes",
    """
<h2>Passo 1: entre e escolha o modo</h2>
<p>Abra <a href="/">warhex.io</a>, escolha seu nome e uma skin e clique em <strong>Play</strong>. Hoje o jogo roda no modo <strong>Overdrive</strong>, com vantagens especiais para quem constrói bem.</p>

<h2>Passo 2: entenda a Aura</h2>
<p>A <strong>Aura</strong> é o recurso do jogo. Ela aparece no painel de baixo, com quanto você tem e quanto ganha por segundo. <strong>Geradores</strong> aumentam esse ganho. Quase tudo custa Aura: construções, tropas e melhorias.</p>

<h2>Passo 3: construa nesta ordem</h2>
<ol>
  <li><strong>Gerador.</strong> Primeiro a economia. Quanto antes, melhor.</li>
  <li><strong>Torres.</strong> Três torres cobrem as primeiras ameaças.</li>
  <li><strong>Quartel.</strong> Sem ele não há soldados nem tanques.</li>
  <li><strong>Muros e casas.</strong> Protegem o que importa e aumentam a população.</li>
  <li><strong>Armaria.</strong> Compra melhorias para as tropas.</li>
</ol>
<div class="callout"><p>O painel "Primeiros passos" mostra gerador, três torres e quartel e dá <strong>+60 XP</strong> ao concluir os três.</p></div>

<h2>Passo 4: tropas e comandante</h2>
<ul>
  <li><strong>Soldado:</strong> barato e rápido, bom em grupo.</li>
  <li><strong>Tanque:</strong> aguenta mais dano.</li>
  <li><strong>Tanque de cerco:</strong> derruba construções de longe.</li>
  <li><strong>Comandante:</strong> a peça mais forte. Atira e lidera o ataque.</li>
</ul>

<h2>Controles no computador</h2>
<table>
  <thead><tr><th>Ação</th><th>Como fazer</th></tr></thead>
  <tbody>
    <tr><td>Mover a câmera</td><td>W, A, S, D</td></tr>
    <tr><td>Escolher uma construção</td><td>Teclas 1 a 7 ou clique na barra de baixo</td></tr>
    <tr><td>Selecionar tropas</td><td>Clique e arraste, ou use o atalho de selecionar todos</td></tr>
    <tr><td>Mandar as tropas</td><td>Clique com o botão direito no destino</td></tr>
    <tr><td>Voltar para a base</td><td>Atalho de recuar</td></tr>
  </tbody>
</table>
<p>As teclas podem ser mudadas em Settings. Os atalhos acima são os padrões.</p>

<h2>Controles no celular</h2>
<p>No celular aparecem os controles de toque durante a partida: um <strong>joystick</strong> à esquerda para mover a câmera e uma fileira de botões com <strong>Mandar tropas</strong>, <strong>Todos</strong>, <strong>Comandante</strong>, <strong>Base</strong> e <strong>Recuar</strong>. Dois dedos fazem zoom.</p>

<h2>Dicas para as primeiras partidas</h2>
<ul>
  <li>Gerador antes de qualquer coisa. Aura parada é partida perdida.</li>
  <li>Defenda antes de atacar. Perder prédio cedo atrasa tudo.</li>
  <li>Não saia do anel verde sem tropas. Fora dele você pode ser atacado.</li>
  <li>Ajude a derrubar chefes. Quem causa dano ganha pontos. <a href="/chefes-do-mundo/">Guia dos chefes</a>.</li>
  <li>Entre num clã: aliados não se ferem e têm chat privado. <a href="/clas-e-traicao/">Guia dos clãs</a>.</li>
</ul>
""",
    faq=[
        ("Qual a primeira coisa a construir?", "Um gerador. Ele aumenta a Aura que paga todo o resto."),
        ("Como mando as tropas no computador?", "Selecione as tropas e clique com o botão direito no destino."),
    ],
)

# ---------------------------------------------------------------- 3
page(
    "chefes-do-mundo",
    "Chefes do Warhex.io: GLACIUS, SOLARIS e PYROS",
    "Guia dos chefes do mundo do Warhex.io: GLACIUS, SOLARIS e PYROS. Escudos, ranking de dano, prêmios, Boss Slayer e o Domingo do Chefe com pontos em dobro.",
    "Chefes do mundo: GLACIUS, SOLARIS e PYROS",
    "Três chefes andam pelo mapa e não perdoam jogador sozinho. Quem coopera ganha prêmio. Quem ignora vira alvo.",
    "#ff7a3c", "BOSS", "Guia · Chefes",
    """
<h2>Quem são</h2>
<div class="grid">
  <div class="card"><h3>GLACIUS</h3><p>O chefe de gelo. O mais difícil dos três, e o que mais paga.</p></div>
  <div class="card"><h3>SOLARIS</h3><p>O chefe do sol. Nível intermediário, prêmio intermediário.</p></div>
  <div class="card"><h3>PYROS</h3><p>O chefe de fogo. O mais fácil para começar a aprender.</p></div>
</div>
<p>Cada chefe aparece como um jogador especial, com base própria, e reaparece depois de derrotado. O painel do jogo mostra quais estão no mapa e quais estão renascendo.</p>

<h2>Como derrubar um chefe</h2>
<ol>
  <li><strong>Quebre os geradores de escudo ciano.</strong> Enquanto o escudo existe, o núcleo recebe pouco dano.</li>
  <li><strong>Depois ataque o núcleo.</strong> Tiros de tanque e do comandante também ferem o núcleo.</li>
  <li><strong>O núcleo não regenera.</strong> Dano causado fica causado. Vale juntar a galera.</li>
</ol>
<div class="callout"><p>O jogo lembra pelo chat, de tempos em tempos, que chefe é trabalho em equipe. Se tiver chefe vivo, chame o seu clã.</p></div>

<h2>Ranking de dano</h2>
<p>Quem machuca o chefe aparece no <strong>ranking de dano</strong>. No placar, a aba <strong>Boss damage</strong> mostra os jogadores que mais bateram em cada chefe.</p>

<h2>O que você ganha</h2>
<ul>
  <li><strong>Pontos de chefe</strong> para quem dá o golpe final. Servem para recursos de base como o carregamento da base e o ataque total.</li>
  <li><strong>1 ponto de chefe</strong> para cada jogador que ajudou de verdade.</li>
  <li><strong>Bônus de Aura e de reparo</strong>, que muda de chefe para chefe.</li>
  <li><strong>Boss Slayer:</strong> um selo ao lado do seu nome e <strong>+20% de geração de Aura por 10 minutos</strong>.</li>
</ul>

<h2>Domingo do Chefe</h2>
<p>Todo <strong>domingo</strong> os pontos de chefe valem <strong>em dobro</strong>, para quem derruba e para quem ajuda. O Discord avisa no sábado à noite e no domingo de manhã. <a href="__DISCORD__" rel="noopener">Entre no Discord</a> para não perder.</p>
""",
    faq=[
        ("Quantos chefes existem?", "Três: GLACIUS, SOLARIS e PYROS."),
        ("O que é o Domingo do Chefe?", "Todo domingo os pontos de chefe valem em dobro."),
    ],
)

# ---------------------------------------------------------------- 4
page(
    "clas-e-traicao",
    "Clãs no Warhex.io: aliança, espião e traição",
    "Como funcionam os clãs do Warhex.io: criar clã, chat privado, ranking semanal, disfarce de tag, espião, golpe de traição e como desmascarar.",
    "Clãs no Warhex.io: aliança, espião e traição",
    "Clã é onde você confia. E onde alguém pode traí-lo. Tudo custa Aura, e o servidor decide.",
    "#ff5c6c", "CLAN", "Guia · Clãs",
    """
<h2>Criar e entrar</h2>
<ul>
  <li>Qualquer jogador cria um clã com um nome de <strong>2 a 6 letras ou números</strong>.</li>
  <li>O clã tem <strong>até 10 membros</strong>. Quem quer entrar manda um pedido e o <strong>dono aceita</strong>.</li>
  <li><strong>Aliados não se ferem.</strong> Tropas e tiros de membros do mesmo clã não se machucam.</li>
  <li>O clã tem um <strong>chat privado</strong>.</li>
</ul>
<p>O botão <strong>Clan</strong> fica no canto de baixo, junto do painel de Aura.</p>

<h2>Ranking de clãs da semana</h2>
<p>Os pontos que cada membro ganha nas partidas contam para o clã. A aba <strong>Clãs</strong> do placar mostra o <strong>top 5 da semana</strong>. O ranking zera toda segunda.</p>

<h2>Traição: o lado sombrio</h2>
<p>Quatro ações mexem com confiança. Todas custam Aura e todas são checadas pelo servidor.</p>
<div class="grid">
  <div class="card"><h3>Disfarce</h3><p>Mostra a tag de outro clã sobre o seu nome por alguns minutos, sem entrar nele. É só visual: não dá acesso ao chat.</p></div>
  <div class="card"><h3>Espião</h3><p>Entra no clã sem ninguém saber. Vê o chat do clã e não é atacado pelos aliados.</p></div>
  <div class="card"><h3>Golpe</h3><p>O espião sai do clã e destrói o comandante de um membro. Todos veem o aviso e ele ganha a tag "TRAIDOR".</p></div>
  <div class="card"><h3>Desmascarar</h3><p>Membros pagam para verificar alguém. Se for espião ou tag falsa, cai, e quem descobriu ganha Aura.</p></div>
</div>

<h2>Como se proteger</h2>
<ul>
  <li>Olhe a lista de membros e desconfie de quem você não conhece.</li>
  <li>Use <strong>Verificar</strong> em quem parecer suspeito. Se acertar, você ganha Aura.</li>
  <li>Cuidado com jogadores usando a tag do seu clã sem estarem na lista: o painel do clã mostra os suspeitos.</li>
</ul>
<div class="callout"><p>Os custos em Aura podem mudar conforme o jogo é ajustado. O painel do clã sempre mostra o valor atual no botão.</p></div>
""",
    faq=[
        ("Quantos membros cabem num clã?", "Até 10 membros."),
        ("Posso trair meu clã?", "Só quem entrou como espião pode dar o golpe, e isso custa Aura."),
    ],
)

# ---------------------------------------------------------------- 5
page(
    "skins-e-temporadas",
    "Skins, pacotes e temporadas do Warhex.io",
    "Todas as skins do Warhex.io: 40 skins por nível, pacotes de textura, efeitos de tiro, cores de moita, bandeiras e as temporadas de Natal, Carnaval, Páscoa, Junina e Halloween.",
    "Skins, pacotes e temporadas",
    "Você muda a cara do seu jogador, das tropas, das construções e até dos tiros. E o que você ganha fica com você.",
    "#ffc857", "SKIN", "Guia · Personalização",
    """
<h2>Skins de jogador</h2>
<ul>
  <li><strong>40 skins por nível:</strong> uma nova a cada nível da conta, do Recruta ao Mestre Hex, com animação ao desbloquear.</li>
  <li><strong>Bandeiras de países</strong> para mostrar de onde você joga.</li>
  <li><strong>Skins de apoiadores:</strong> 10 skins exclusivas para quem apoia o projeto e para quem impulsiona o servidor do Discord.</li>
</ul>

<h2>Pacotes: textura para tropas e construções</h2>
<p>Um <strong>pacote</strong> troca o fundo das suas unidades, construções e comandante. Todos os jogadores veem o pacote que você equipou. São <strong>20 pacotes</strong>, como Natureza, Camuflagem, Deserto, Oceano, Neon, Gelo, Lava, Galáxia e Holográfico, liberados pela <a href="/sequencia-diaria/">sequência diária</a>.</p>

<h2>Efeitos de tiro e cores de moita</h2>
<ul>
  <li><strong>8 efeitos de tiro:</strong> rastro e brilho nas suas balas, como Faísca, Gelo, Fogo, Neon e Arco-íris. Todos veem.</li>
  <li><strong>8 cores de moita:</strong> Outono, Neve, Neon, Cristal, Sakura, Lava, Aurora e Noite. A cor muda as moitas só na sua tela.</li>
</ul>
<p>Tudo isso fica numa tela só: <strong>Settings → Personalização</strong>.</p>

<h2>Temporadas</h2>
<p>A cada temporada você ganha <strong>pontos jogando</strong> e desbloqueia <strong>4 skins temáticas</strong>. A última é <strong>exclusiva</strong>. As skins ganhas ficam com você <strong>para sempre</strong>, mesmo depois que a temporada acaba.</p>
<table>
  <thead><tr><th>Temporada</th><th>Período</th></tr></thead>
  <tbody>
    <tr><td>Natal</td><td>1 de dezembro de 2026 a 7 de janeiro de 2027</td></tr>
    <tr><td>Carnaval</td><td>29 de janeiro a 15 de fevereiro de 2027</td></tr>
    <tr><td>Páscoa</td><td>14 de março a 5 de abril de 2027</td></tr>
    <tr><td>Junina</td><td>5 de junho a 6 de julho de 2027</td></tr>
    <tr><td>Halloween</td><td>10 de outubro a 2 de novembro de 2027</td></tr>
  </tbody>
</table>

<h3>Como ganhar pontos de temporada</h3>
<ul>
  <li><strong>5 pontos por abate</strong> e <strong>1 por minuto</strong> jogado, mais pontos pela sua pontuação na partida.</li>
  <li><strong>Desafios do dia</strong> dão pontos extras.</li>
  <li><strong>Sábado e domingo</strong> os pontos valem em dobro.</li>
  <li>Cada partida soma no máximo 400 pontos, para ninguém virar a temporada numa partida só.</li>
</ul>
""",
    faq=[
        ("As skins de temporada ficam para sempre?", "Sim. Quem ganhou uma skin de temporada a mantém depois que ela acaba."),
        ("Os outros veem meu pacote?", "Sim. Pacotes e efeitos de tiro aparecem para todos os jogadores."),
    ],
)

# ---------------------------------------------------------------- 6
page(
    "sequencia-diaria",
    "Sequência diária no Warhex.io: prêmios por dia",
    "Como funciona a sequência diária do Warhex.io: 30 minutos por dia, prêmios por dia seguido, pacotes, efeitos de tiro, cores de moita, desafios e lembrete no Discord.",
    "Sequência diária: jogue 30 minutos, ganhe algo todo dia",
    "Cada dia seguido libera uma recompensa diferente. O servidor conta o tempo, então não tem como trapacear.",
    "#57f287", "30'", "Guia · Recompensas",
    """
<h2>Como funciona</h2>
<ol>
  <li>Entre com a sua <strong>conta</strong>.</li>
  <li>Jogue <strong>30 minutos</strong> no dia. O tempo só conta enquanto você joga de verdade: parado não conta.</li>
  <li>Ao cumprir a meta, o dia vira <strong>mais um na sequência</strong> e você ganha o prêmio daquele dia.</li>
  <li>Se pular um dia inteiro, a sequência volta a zero. O dia termina à <strong>meia-noite, horário de Brasília</strong>.</li>
</ol>
<div class="callout"><p><strong>Sem trapaça:</strong> quem conta o tempo é o servidor do jogo, não o seu navegador.</p></div>

<h2>O que você ganha</h2>
<table>
  <thead><tr><th>Dia</th><th>Prêmio</th></tr></thead>
  <tbody>
    <tr><td>1</td><td>Pacote Natureza e efeito de tiro Faísca</td></tr>
    <tr><td>2</td><td>Pacote Camuflagem e moitas Outono</td></tr>
    <tr><td>3</td><td>Pacote Deserto e moitas Neve</td></tr>
    <tr><td>4</td><td>Efeito de tiro Gelo</td></tr>
    <tr><td>5</td><td>Pacote Oceano e moitas Neon</td></tr>
    <tr><td>6</td><td>Efeito de tiro Fogo</td></tr>
    <tr><td>7</td><td>Pacote Neon</td></tr>
    <tr><td>14</td><td>Pacote Gelo</td></tr>
    <tr><td>30</td><td>Pacote Dourado e efeito de tiro Dourado</td></tr>
    <tr><td>100</td><td>Pacote Holográfico</td></tr>
  </tbody>
</table>
<p>Entre esses dias há mais prêmios: ao todo são <strong>20 pacotes</strong>, <strong>8 efeitos de tiro</strong> e <strong>8 cores de moita</strong>. O que você ganhou <strong>não se perde</strong> se a sequência quebrar. O jogo guarda a sua melhor sequência.</p>

<h2>Desafios do dia</h2>
<p>Todo dia há <strong>três desafios</strong>: fazer abates, jogar minutos e chegar a uma pontuação numa partida. Cada um dá <strong>pontos de temporada</strong> e do ranking semanal.</p>

<h2>Ranking semanal e fim de semana</h2>
<ul>
  <li>O <strong>ranking semanal</strong> mostra o top 10 e zera toda segunda.</li>
  <li>No <strong>sábado e no domingo</strong> os pontos valem em dobro.</li>
</ul>

<h2>Lembrete no Discord</h2>
<p>Quer um aviso antes de a sequência vencer? No nosso <a href="__DISCORD__" rel="noopener">Discord</a>, use o comando <strong>/avisos-dm</strong>. À noite, se a sua sequência estiver para acabar, o bot manda uma mensagem. Você sai quando quiser.</p>
""",
    faq=[
        ("Quanto tempo preciso jogar por dia?", "30 minutos de jogo ativo."),
        ("Perco os prêmios se a sequência quebrar?", "Não. O que você já ganhou fica com você."),
    ],
    cta="Quero começar minha sequência",
)

# ---------------------------------------------------------------- 7
page(
    "alternativa-ao-bloble-io",
    "Alternativa ao bloble.io: jogue Warhex.io grátis",
    "Procurando uma alternativa ao bloble.io? Warhex.io é um jogo .io de estratégia independente, de base e defesa, com chefes, clãs e temporadas. Grátis no navegador.",
    "Alternativa ao bloble.io",
    "Se você curte bloble.io e quer algo na mesma linha, com chefes, clãs e progressão, o Warhex.io é uma boa opção. Sem download, grátis, no navegador.",
    "#60eaff", "VS", "Guia · Comparação",
    """
<div class="callout"><p><strong>Aviso:</strong> Warhex.io é um projeto <strong>independente</strong>, <strong>sem afiliação com o bloble.io</strong>. Esta página existe para quem procura jogos parecidos.</p></div>

<h2>O que o bloble.io e o Warhex.io têm em comum</h2>
<ul>
  <li>São jogos <strong>.io de estratégia</strong> que rodam no navegador, sem instalar.</li>
  <li>Você <strong>constrói e defende uma base</strong> e comanda tropas.</li>
  <li>Partidas rápidas, com decisões táticas o tempo todo.</li>
</ul>

<h2>O que o Warhex.io acrescenta</h2>
<table>
  <thead><tr><th>Recurso</th><th>No Warhex.io</th></tr></thead>
  <tbody>
    <tr><td>Chefes do mundo</td><td>GLACIUS, SOLARIS e PYROS, que pedem cooperação</td></tr>
    <tr><td>Clãs</td><td>Chat privado, ranking semanal, espião e traição</td></tr>
    <tr><td>Progressão</td><td>40 níveis com skin por nível, sequência diária e desafios</td></tr>
    <tr><td>Temporadas</td><td>Skins temáticas que ficam para sempre</td></tr>
    <tr><td>Personalização</td><td>Pacotes, efeitos de tiro e cores de moita</td></tr>
    <tr><td>Celular</td><td>Controles de toque próprios</td></tr>
    <tr><td>Idiomas</td><td>Português, inglês e espanhol</td></tr>
    <tr><td>Comunidade</td><td>Servidor no Discord com cargos por nível</td></tr>
  </tbody>
</table>

<h2>Para quem o Warhex.io faz mais sentido</h2>
<ul>
  <li>Quem gosta de <strong>defender</strong> e não só de atacar.</li>
  <li>Quem quer <strong>jogar em grupo</strong>, em clã, contra chefes.</li>
  <li>Quem gosta de ter <strong>um motivo para voltar amanhã</strong>.</li>
</ul>

<h2>Quer ver mais comparações?</h2>
<p>Temos também guias em inglês: <a href="/warhex-vs-bloble-io/">Warhex.io vs bloble.io</a>, <a href="/games-like-bloble-io/">games like bloble.io</a> e <a href="/best-io-strategy-games/">best .io strategy games</a>.</p>
""",
    faq=[
        ("Warhex.io tem relação com o bloble.io?", "Não. É um projeto independente, sem afiliação."),
        ("Warhex.io é parecido com o bloble.io?", "Sim na ideia, base e defesa no navegador, mas tem chefes, clãs e temporadas próprios."),
    ],
    cta="Quero testar o Warhex.io agora",
)

# ---------------------------------------------------------------- 8
FAQ = [
    ("Warhex.io é grátis?", "Sim. Você joga de graça no navegador. Quem quiser apoiar o projeto pode usar o botão Support e ganha skins exclusivas."),
    ("Preciso baixar alguma coisa?", "Não. O jogo roda direto no navegador, no computador ou no celular."),
    ("Funciona no celular?", "Sim. Durante a partida aparecem controles de toque: joystick, botão de mandar tropas e atalhos. Alguns recursos, como gravar a tela, dependem do navegador."),
    ("Warhex.io tem relação com o bloble.io?", "Não. Warhex.io é um jogo independente, sem afiliação com o bloble.io ou com outros jogos."),
    ("Preciso de conta?", "Para a primeira partida não. A conta guarda seu nível, sua sequência diária, sua temporada e suas skins."),
    ("Como entro num clã?", "Abra o botão Clan, escolha um clã e mande o pedido. O dono do clã aceita. Você também pode criar o seu."),
    ("Como ganho skins?", "Por nível (40 skins), pelas temporadas, pela sequência diária (pacotes, efeitos de tiro e cores de moita) e pelo apoio ao projeto."),
    ("Por que minha sequência diária não contou?", "O tempo só conta com você logado e jogando de verdade. Ficar parado não conta, e o dia vira à meia-noite no horário de Brasília."),
    ("Existem chefes no jogo?", "Sim: GLACIUS, SOLARIS e PYROS. Aos domingos os pontos de chefe valem em dobro."),
    ("Como reporto um bug ou dou uma sugestão?", "Pelo botão Feedback dentro do jogo ou pelo nosso Discord."),
    ("Onde encontro a comunidade?", "No Discord oficial, com avisos de atualização, eventos e suporte."),
]
page(
    "perguntas-frequentes",
    "Perguntas frequentes sobre o Warhex.io",
    "Respostas rápidas sobre o Warhex.io: é grátis, funciona no celular, como entrar num clã, como ganhar skins, sequência diária, chefes e relação com o bloble.io.",
    "Perguntas frequentes",
    "As dúvidas mais comuns de quem está chegando, com resposta direta. Não achou a sua? Pergunte no Discord.",
    "#8f6bff", "?", "FAQ",
    "<h2>Respostas rápidas</h2>\n" + "\n".join(
        f"<details><summary>{html.escape(q)}</summary><p>{html.escape(a)}</p></details>" for q, a in FAQ
    ) + """
<h2>Quer saber mais?</h2>
<p>Leia o guia <a href="/como-jogar/">Como jogar</a> ou entre no <a href="__DISCORD__" rel="noopener">Discord</a> e fale com a gente.</p>
""",
    faq=FAQ,
    cta="Quero jogar agora",
)

NAV = [
    ("como-jogar", "Como jogar"),
    ("chefes-do-mundo", "Chefes"),
    ("clas-e-traicao", "Clãs"),
    ("skins-e-temporadas", "Skins"),
    ("sequencia-diaria", "Sequência"),
    ("perguntas-frequentes", "FAQ"),
]
LABEL = {p["slug"]: p["h1"] for p in PAGES}
SHORT = {
    "o-que-e-warhex": "O que é Warhex.io",
    "como-jogar": "Como jogar",
    "chefes-do-mundo": "Chefes do mundo",
    "clas-e-traicao": "Clãs e traição",
    "skins-e-temporadas": "Skins e temporadas",
    "sequencia-diaria": "Sequência diária",
    "alternativa-ao-bloble-io": "Alternativa ao bloble.io",
    "perguntas-frequentes": "Perguntas frequentes",
}
E = html.escape


def hex_svg(glyph, accent):
    r = 46
    cx, cy = 165, 165
    spots = [(0, 0), (1, 0), (-1, 0), (0.5, 1), (-0.5, 1), (0.5, -1), (-0.5, -1)]
    out = [f'<svg class="hexes" viewBox="0 0 330 330" role="img" aria-hidden="true" style="--accent:{accent}">']
    for i, (a, b) in enumerate(spots):
        x = cx + a * (r * math.sqrt(3))
        y = cy + b * (r * 1.5)
        pts = " ".join(
            f"{x + r * math.cos(math.radians(60 * k + 30)):.1f},{y + r * math.sin(math.radians(60 * k + 30)):.1f}" for k in range(6)
        )
        out.append(f'<polygon points="{pts}" class="{"on" if i == 0 else ""}"/>')
        if i == 0:
            out.append(f'<text x="{x:.1f}" y="{y:.1f}">{E(glyph)}</text>')
    out.append("</svg>")
    return "".join(out)


def render(p):
    url = f"{SITE}/{p['slug']}/"
    body = p["body"].replace("__DISCORD__", DISCORD)
    others = [s for s in SHORT if s != p["slug"]]
    related = "".join(f'<li><a href="/{s}/">{E(SHORT[s])}</a></li>' for s in others)
    nav = "".join(f'<a href="/{s}/">{E(t)}</a>' for s, t in NAV)
    crumbs_ld = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Warhex.io", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": p["h1"], "item": url},
        ],
    }
    article_ld = {
        "@context": "https://schema.org",
        "@type": "Article",
        "headline": p["title"],
        "description": p["desc"],
        "inLanguage": "pt-BR",
        "datePublished": DATE,
        "dateModified": DATE,
        "mainEntityOfPage": url,
        "image": OG,
        "author": {"@type": "Organization", "name": "Warhex.io"},
        "publisher": {"@type": "Organization", "name": "Warhex.io", "logo": {"@type": "ImageObject", "url": SITE + "/assets/android-chrome-512x512.png"}},
        "about": {"@type": "VideoGame", "name": "Warhex.io", "url": GAME, "genre": ["Strategy", ".io Game"], "gamePlatform": "Web Browser", "inLanguage": ["pt-BR", "en", "es"]},
    }
    lds = [crumbs_ld, article_ld]
    if p["slug"] == "perguntas-frequentes":
        lds.append({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in p["faq"]],
        })
    ld_html = "\n".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>' for x in lds)
    footer_links = "".join(f'<li><a href="/{s}/">{E(SHORT[s])}</a></li>' for s in SHORT)
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{E(p['title'])}</title>
<meta name="description" content="{E(p['desc'])}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{url}">
<link rel="alternate" hreflang="pt-BR" href="{url}">
<link rel="alternate" hreflang="x-default" href="{GAME}">
<meta name="theme-color" content="#0b0820">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<meta property="og:type" content="article">
<meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="Warhex.io">
<meta property="og:title" content="{E(p['title'])}">
<meta property="og:description" content="{E(p['desc'])}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{OG}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{E(p['title'])}">
<meta name="twitter:description" content="{E(p['desc'])}">
<meta name="twitter:image" content="{OG}">
<link rel="stylesheet" href="/seo.css">
{ld_html}
</head>
<body style="--accent:{p['accent']}">
<header class="bar">
  <div class="wrap">
    <a class="brand" href="/" aria-label="Warhex.io, página inicial do jogo"><img src="/assets/favicon.svg" alt="" width="30" height="30"><span>Warhex<b>.io</b></span></a>
    <nav aria-label="Guias">{nav}</nav>
    <a class="btn" href="/">Jogar</a>
  </div>
</header>
<main>
  <section class="hero">
    <div class="wrap">
      <div>
        <p class="crumbs"><a href="/">Warhex.io</a> › {E(p['h1'])}</p>
        <span class="eyebrow">{E(p['eyebrow'])}</span>
        <h1>{E(p['h1'])}</h1>
        <p class="lead">{E(p['lead'])}</p>
        <div class="cta">
          <a class="btn" href="/">{E(p['cta'])}</a>
          <a class="btn ghost" href="{DISCORD}" rel="noopener">Entrar no Discord</a>
        </div>
      </div>
      {hex_svg(p['glyph'], p['accent'])}
    </div>
  </section>
  <div class="wrap">
    <article class="content">
      <div class="wx-ad" data-ad="guideTop"></div>
{body}
      <div class="wx-ad" data-ad="guideEnd"></div>
      <aside class="next">
        <h2>Pronto para jogar?</h2>
        <p>Abra o jogo no navegador, sem baixar nada. A primeira partida leva menos de um minuto para começar.</p>
        <a class="btn" href="/">{E(p['cta'])}</a>
        <ul class="related" aria-label="Outros guias">{related}</ul>
      </aside>
    </article>
  </div>
</main>
<footer>
  <div class="wrap">
    <div class="cols">
      <div><h2>Guias</h2><ul>{footer_links}</ul></div>
      <div><h2>Comunidade</h2><ul>
        <li><a href="{DISCORD}" rel="noopener">Discord oficial</a></li>
        <li><a href="{YOUTUBE}" rel="noopener">YouTube</a></li>
        <li><a href="/changelog/">Novidades do jogo</a></li></ul></div>
      <div><h2>Em inglês</h2><ul>
        <li><a href="/warhex-vs-bloble-io/">Warhex.io vs bloble.io</a></li>
        <li><a href="/games-like-bloble-io/">Games like bloble.io</a></li>
        <li><a href="/best-io-strategy-games/">Best .io strategy games</a></li></ul></div>
      <div><h2>Legal</h2><ul>
        <li><a href="/privacy/">Privacidade</a></li>
        <li><a href="/terms/">Termos de uso</a></li></ul></div>
    </div>
    <p class="fine">Warhex.io é um jogo independente, sem afiliação com o bloble.io ou com qualquer outro jogo citado. Contato: contact@warhex.io</p>
  </div>
</footer>
<script src="/ads.js" defer></script>
</body>
</html>
"""


def main():
    for p in PAGES:
        d = os.path.join(ROOT, p["slug"])
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "index.html"), "w", encoding="utf8", newline="\n") as f:
            f.write(render(p))
        assert len(p["title"]) <= 62, (p["slug"], len(p["title"]))
        assert 100 <= len(p["desc"]) <= 175, (p["slug"], len(p["desc"]))
    # sitemap: add the new URLs once
    sm = os.path.join(ROOT, "sitemap.xml")
    s = open(sm, encoding="utf8", newline="").read()
    nl = "\r\n" if "\r\n" in s else "\n"
    add = ""
    for p in PAGES:
        loc = f"{SITE}/{p['slug']}/"
        if loc in s:
            s = re.sub(r"(<loc>" + re.escape(loc) + r"</loc>\s*<lastmod>)[^<]*(</lastmod>)", r"\g<1>" + DATE + r"\g<2>", s)
        else:
            add += f"  <url>{nl}    <loc>{loc}</loc>{nl}    <lastmod>{DATE}</lastmod>{nl}    <changefreq>weekly</changefreq>{nl}    <priority>0.8</priority>{nl}  </url>{nl}"
    if add:
        s = s.replace("</urlset>", add + "</urlset>")
    open(sm, "w", encoding="utf8", newline="").write(s)
    print("pages:", len(PAGES), [p["slug"] for p in PAGES])


main()
