const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  PermissionFlagsBits
} = require("discord.js");
const { config } = require("../config");
const { notifyMention } = require("../notifyRoles");

const MODAL_ID = "novidade_modal";
const PING_MODES = ["cargo", "everyone", "nenhum"];
const BRAND_COLOR = 0x8f6bff;
const GAME_URL = "https://warhex.io";

const LANGS = [
  { field: "pt", flag: "🇧🇷", label: "Atualização", cta: "Jogar agora" },
  { field: "en", flag: "🇺🇸", label: "Update", cta: "Play now" },
  { field: "es", flag: "🇪🇸", label: "Actualización", cta: "Jugar ahora" }
];

const data = {
  name: "novidade",
  description: "Publica uma atualização em português, inglês e espanhol (só admins)",
  default_member_permissions: String(PermissionFlagsBits.Administrator),
  dm_permission: false,
  options: [
    {
      name: "ping",
      description: "Quem marcar: cargo Avisos (padrão), @everyone (lançamentos) ou ninguém",
      type: 3,
      required: false,
      choices: [
        { name: "Cargo Avisos (padrão)", value: "cargo" },
        { name: "@everyone (só lançamento)", value: "everyone" },
        { name: "Ninguém", value: "nenhum" }
      ]
    }
  ]
};

function normalize(value) {
  return String(value || "")
    .normalize("NFKD") // also folds the bold/fancy unicode letters used in channel names
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

async function findUpdatesChannel(guild) {
  const configured = String(process.env.UPDATES_CHANNEL_ID || "").trim();
  if (configured) {
    const byId = await guild.channels.fetch(configured).catch(() => null);
    if (byId?.isTextBased?.()) return byId;
  }
  const channels = await guild.channels.fetch();
  return channels.find((c) => {
    if (!c || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(c.type)) return false;
    const name = normalize(c.name);
    return name.includes("atualiza") || name.includes("updates");
  }) || null;
}

// First line = title, the rest = body. "-" and "*" lines become bullets.
function formatBody(raw) {
  const lines = String(raw || "").replace(/\r/g, "").trim().split("\n");
  const title = (lines.shift() || "").trim().replace(/^#+\s*/, "");
  const body = lines
    .map((line) => line.replace(/^\s*[-*]\s+/, "• ").trimEnd())
    .join("\n")
    .trim();
  return { title, body };
}

function buildEmbeds({ version, texts, imageUrl, guildName }) {
  const embeds = [];
  LANGS.forEach((lang, index) => {
    const raw = texts[lang.field];
    if (!raw || !raw.trim()) return;
    const { title, body } = formatBody(raw);
    const embed = new EmbedBuilder()
      .setColor(BRAND_COLOR)
      .setAuthor({ name: `${lang.flag} ${lang.label}${version ? ` · ${version}` : ""}` })
      .setTitle(title || lang.label)
      .setDescription((body || "​").slice(0, 4000));
    if (config.brandLogoUrl && index === 0) embed.setThumbnail(config.brandLogoUrl);
    embeds.push(embed);
  });

  if (embeds.length) {
    const last = embeds[embeds.length - 1];
    if (imageUrl) last.setImage(imageUrl);
    last.setFooter({ text: `${config.brandName || guildName} · warhex.io` }).setTimestamp(new Date());
  }
  return embeds;
}

async function execute(interaction) {
  const input = (id, label, style, placeholder, required, max) =>
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId(id)
        .setLabel(label)
        .setStyle(style)
        .setPlaceholder(placeholder)
        .setRequired(required)
        .setMaxLength(max)
    );

  const hint = "1ª linha = título. Depois, uma mudança por linha com '-'";
  const modal = new ModalBuilder()
    .setCustomId(`${MODAL_ID}:${PING_MODES.includes(interaction.options?.getString?.("ping")) ? interaction.options.getString("ping") : "cargo"}`)
    .setTitle("Nova atualização (PT / EN / ES)")
    .addComponents(
      input("version", "Versão (opcional)", TextInputStyle.Short, "v1.4", false, 20),
      input("pt", "🇧🇷 Português", TextInputStyle.Paragraph, hint, true, 3800),
      input("en", "🇺🇸 English", TextInputStyle.Paragraph, "1st line = title. Then one change per line with '-'", true, 3800),
      input("es", "🇪🇸 Español", TextInputStyle.Paragraph, "1ª línea = título. Luego un cambio por línea con '-'", true, 3800),
      input("image", "Imagem (URL, opcional)", TextInputStyle.Short, "https://...", false, 400)
    );
  await interaction.showModal(modal);
}

async function handleModal(interaction) {
  if (!String(interaction.customId).startsWith(MODAL_ID)) return false;
  const pingMode = String(interaction.customId).split(":")[1] || "cargo";
  await interaction.deferReply({ ephemeral: true });

  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.editReply("Só administradores podem publicar atualizações.");
    return true;
  }

  const channel = await findUpdatesChannel(interaction.guild);
  if (!channel) {
    await interaction.editReply(
      "Não achei o canal de atualizações. Defina `UPDATES_CHANNEL_ID` no `.env` do bot ou chame o canal de *atualizações* / *updates*."
    );
    return true;
  }

  const get = (id) => (interaction.fields.getTextInputValue(id) || "").trim();
  const imageUrl = /^https?:\/\//i.test(get("image")) ? get("image") : "";
  const embeds = buildEmbeds({
    version: get("version"),
    texts: { pt: get("pt"), en: get("en"), es: get("es") },
    imageUrl,
    guildName: interaction.guild?.name || "Warhex.io"
  });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Jogar · Play · Jugar").setURL(GAME_URL)
  );

  let mention = { content: "", allowedMentions: { parse: [] } };
  if (pingMode === "everyone") mention = { content: "@everyone", allowedMentions: { parse: ["everyone"] } };
  else if (pingMode === "cargo") mention = await notifyMention(interaction.guild, "updates");
  const message = await channel.send({ ...mention, embeds, components: [row] });
  if (message.crosspostable) await message.crosspost().catch(() => {});
  await interaction.editReply(`Publicado em ${channel}: ${message.url}`);
  return true;
}

module.exports = { data, execute, handleModal, buildEmbeds, findUpdatesChannel, GAME_URL };
