const fs = require("fs");
const path = require("path");
const { PermissionFlagsBits, MessageFlags } = require("discord.js");
const { buildCard, BRAND } = require("../templates");

// Occasional news by DM, built to stay inside Discord's rules:
//  - opt-in only: nobody gets a DM unless they ran /avisos-dm entrar (unsolicited mass DMs get bots banned)
//  - every DM has a "how to stop" line, and /avisos-dm sair removes the person at once
//  - slow queue (5-8 s between DMs), one batch per 12 h, one DM per person per 3 days, 100 per batch
//  - people who closed their DMs are marked and skipped for good
// /enviar-aviso (needs "Manage Server") sends the batch; with teste:true only the author gets it.

const STATE_FILE = path.join(__dirname, "..", "..", "dm_state.json");
const BANNER = path.join(__dirname, "..", "..", "..", "warhex-brand-kit", "social", "warhex-discord-banner-960x540.png");
const BATCH_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const USER_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_PER_BATCH = 100;
const GAME = "https://warhex.io";
const INVITE = "https://discord.gg/CsVHA7R7Vx";

const LANGS = { pt: "Português", en: "English", es: "Español" };
let running = false;

function load() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return { users: {}, lastBatchAt: 0 };
  }
}
function save(state) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch (error) {
    console.error("[DM] could not save state:", error.message);
  }
}

const data = {
  name: "avisos-dm",
  description: "Receber novidades do Warhex.io no privado (ou parar de receber)",
  description_localizations: {
    "en-US": "Get Warhex.io news by DM (or stop getting them)",
    "es-ES": "Recibir novedades de Warhex.io por privado (o dejar de recibirlas)"
  },
  options: [
    {
      type: 1,
      name: "entrar",
      name_localizations: { "en-US": "join", "es-ES": "unirme" },
      description: "Quero receber novidades de vez em quando",
      description_localizations: { "en-US": "I want to get news now and then", "es-ES": "Quiero recibir novedades de vez en cuando" },
      options: [
        {
          type: 3,
          name: "idioma",
          name_localizations: { "en-US": "language", "es-ES": "idioma" },
          description: "Idioma das mensagens",
          description_localizations: { "en-US": "Language of the messages", "es-ES": "Idioma de los mensajes" },
          required: true,
          choices: Object.entries(LANGS).map(([value, name]) => ({ name, value }))
        }
      ]
    },
    {
      type: 1,
      name: "sair",
      name_localizations: { "en-US": "leave", "es-ES": "salir" },
      description: "Parar de receber novidades no privado",
      description_localizations: { "en-US": "Stop getting news by DM", "es-ES": "Dejar de recibir novedades por privado" }
    }
  ]
};

const adminData = {
  name: "enviar-aviso",
  description: "Envia um aviso por DM a quem entrou em /avisos-dm (só administração)",
  default_member_permissions: String(PermissionFlagsBits.ManageGuild),
  dm_permission: false,
  options: [
    { type: 3, name: "pt", description: "Texto em português (obrigatório)", required: true, max_length: 1500 },
    { type: 3, name: "en", description: "Texto em inglês", required: true, max_length: 1500 },
    { type: 3, name: "es", description: "Texto em espanhol", required: true, max_length: 1500 },
    { type: 3, name: "titulo", description: "Título curto (opcional)", required: false, max_length: 80 },
    { type: 5, name: "teste", description: "true = enviar só para você (padrão)", required: false }
  ]
};

const FOOT = {
  pt: "Você recebe isto porque ativou /avisos-dm. Para parar: /avisos-dm sair",
  en: "You get this because you turned on /avisos-dm. To stop: /avisos-dm leave",
  es: "Recibes esto porque activaste /avisos-dm. Para parar: /avisos-dm salir"
};
const BTN = { pt: "Jogar", en: "Play", es: "Jugar" };

function buildDm(lang, title, text) {
  const bannerExists = fs.existsSync(BANNER);
  return buildCard({
    accent: BRAND.purple,
    files: bannerExists ? [{ path: BANNER, name: "banner.png" }] : [],
    parts: [
      ...(bannerExists ? [{ image: "banner.png" }] : []),
      { text: `${title ? `# ${title}\n` : ""}${text}` },
      { sep: "small" },
      { text: `*${FOOT[lang] || FOOT.pt}*` },
      { buttons: [{ label: BTN[lang] || BTN.pt, emoji: "🎮", url: GAME }, { label: "Discord", emoji: "💬", url: INVITE }] }
    ]
  });
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  const state = load();
  const id = interaction.user.id;
  if (sub === "entrar") {
    const lang = interaction.options.getString("idioma");
    state.users[id] = { lang, on: true, last: state.users[id]?.last || 0, closed: false, since: Date.now() };
    save(state);
    const msg = {
      pt: "✅ Pronto! Você vai receber novidades do Warhex.io no privado de vez em quando (poucas por mês). Para parar: `/avisos-dm sair`. Deixe suas DMs abertas para este servidor.",
      en: "✅ Done! You will get Warhex.io news by DM now and then (a few a month). To stop: `/avisos-dm leave`. Keep your DMs open for this server.",
      es: "✅ ¡Listo! Recibirás novedades de Warhex.io por privado de vez en cuando (pocas al mes). Para parar: `/avisos-dm salir`. Mantén tus DMs abiertos para este servidor."
    }[lang];
    await interaction.reply({ content: msg, flags: MessageFlags.Ephemeral });
    return;
  }
  if (state.users[id]) state.users[id].on = false;
  save(state);
  await interaction.reply({ content: "👋 Ok, você não vai mais receber avisos no privado. · You will no longer get DMs. · Ya no recibirás avisos por privado.", flags: MessageFlags.Ephemeral });
}

async function executeAdmin(interaction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    await interaction.reply({ content: "Sem permissão.", flags: MessageFlags.Ephemeral });
    return;
  }
  const texts = { pt: interaction.options.getString("pt"), en: interaction.options.getString("en"), es: interaction.options.getString("es") };
  const title = interaction.options.getString("titulo") || "";
  const test = interaction.options.getBoolean("teste") !== false; // default: test
  const state = load();

  if (test) {
    try {
      await interaction.user.send(buildDm("pt", title, texts.pt));
      await interaction.reply({ content: "📨 Teste enviado para o seu privado (em português). Para enviar de verdade use `teste:false`.", flags: MessageFlags.Ephemeral });
    } catch (error) {
      await interaction.reply({ content: `Não consegui enviar o teste: ${error.message}`, flags: MessageFlags.Ephemeral });
    }
    return;
  }

  if (running) {
    await interaction.reply({ content: "Já existe um envio em andamento.", flags: MessageFlags.Ephemeral });
    return;
  }
  const sinceLast = Date.now() - (state.lastBatchAt || 0);
  if (sinceLast < BATCH_COOLDOWN_MS) {
    const hours = Math.ceil((BATCH_COOLDOWN_MS - sinceLast) / 3600000);
    await interaction.reply({ content: `⏳ Para o bot não ser banido, só dá para fazer um envio a cada 12 h. Tente de novo em ~${hours} h.`, flags: MessageFlags.Ephemeral });
    return;
  }
  const now = Date.now();
  const queue = Object.entries(state.users)
    .filter(([, u]) => u.on && !u.closed && now - (u.last || 0) >= USER_COOLDOWN_MS)
    .slice(0, MAX_PER_BATCH);
  if (!queue.length) {
    await interaction.reply({ content: "Ninguém na fila: ninguém entrou em /avisos-dm ainda, ou todos já receberam nos últimos 3 dias.", flags: MessageFlags.Ephemeral });
    return;
  }
  running = true;
  state.lastBatchAt = now;
  save(state);
  await interaction.reply({ content: `📨 Enviando para ${queue.length} pessoa(s), uma a cada 5 a 8 segundos (~${Math.ceil((queue.length * 6.5) / 60)} min). Vou registrar o resultado no console do bot.`, flags: MessageFlags.Ephemeral });

  let ok = 0, closed = 0, failed = 0;
  for (const [userId, u] of queue) {
    try {
      const user = await interaction.client.users.fetch(userId);
      await user.send(buildDm(u.lang in texts ? u.lang : "pt", title, texts[u.lang] || texts.pt));
      state.users[userId].last = Date.now();
      ok += 1;
    } catch (error) {
      if (error.code === 50007) { state.users[userId].closed = true; closed += 1; } // DMs closed
      else failed += 1;
      if (error.status === 429) break; // rate limited: stop at once
    }
    save(state);
    await new Promise((r) => setTimeout(r, 5000 + Math.random() * 3000));
  }
  running = false;
  console.log(`[DM] batch finished: ${ok} sent, ${closed} with DMs closed, ${failed} failed`);
  interaction.followUp({ content: `✅ Fim: ${ok} enviados, ${closed} com DM fechada, ${failed} falhas.`, flags: MessageFlags.Ephemeral }).catch(() => {});
}

module.exports = { dm: { data, execute }, admin: { data: adminData, execute: executeAdmin } };
