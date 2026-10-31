const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require("discord.js");

// Opt-in notification roles. The server already has them ("Avisos" and "Vídeo Novo"):
// they are found by name, so nothing is created. Members toggle them with buttons;
// the bot pings the role instead of @everyone.

const ROLES = {
  updates: { match: "avisos", button: "role_toggle:updates", label: "Avisos · Notices · Avisos", emoji: "🔔" },
  videos: { match: "video novo", button: "role_toggle:videos", label: "Vídeo novo · New video · Video nuevo", emoji: "🎬" }
};

function normalize(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

async function findNotifyRole(guild, key) {
  const def = ROLES[key];
  if (!guild || !def) return null;
  const roles = await guild.roles.fetch();
  return roles.find((r) => normalize(r.name).includes(def.match)) || null;
}

// "<@&id>" when the role exists, otherwise "" (no ping at all).
async function notifyMention(guild, key) {
  const role = await findNotifyRole(guild, key);
  return role ? { content: `<@&${role.id}>`, allowedMentions: { roles: [role.id] } } : { content: "", allowedMentions: { parse: [] } };
}

function buildPicker() {
  const embed = new EmbedBuilder()
    .setColor(0x8f6bff)
    .setTitle("🔔 Escolha o que quer receber · Choose what you get · Elige qué recibir")
    .setDescription(
      [
        "🇧🇷 Clique para **ligar ou desligar** cada aviso. Sem marcação para todo mundo: só quem escolher é chamado.",
        "🇺🇸 Click to **turn each notice on or off**. No pings for everyone: only people who opt in get mentioned.",
        "🇪🇸 Haz clic para **activar o desactivar** cada aviso. Sin menciones a todos: solo se avisa a quien lo elige.",
        "",
        `${ROLES.updates.emoji} **Avisos** — atualizações, chefes, eventos · updates, bosses, events · actualizaciones, jefes, eventos`,
        `${ROLES.videos.emoji} **Vídeo novo** — vídeos do canal · channel videos · videos del canal`
      ].join("\n")
    );
  const row = new ActionRowBuilder().addComponents(
    ...Object.values(ROLES).map((def) =>
      new ButtonBuilder().setCustomId(def.button).setStyle(ButtonStyle.Secondary).setLabel(def.label).setEmoji(def.emoji)
    )
  );
  return { embeds: [embed], components: [row] };
}

async function postPicker(channel) {
  return channel.send(buildPicker());
}

async function handleButton(interaction) {
  if (!interaction.customId?.startsWith("role_toggle:")) return false;
  const key = interaction.customId.split(":")[1];
  await interaction.deferReply({ ephemeral: true });
  const role = await findNotifyRole(interaction.guild, key);
  if (!role) {
    await interaction.editReply("Cargo não encontrado · Role not found · Cargo no encontrado.");
    return true;
  }
  const member = await interaction.guild.members.fetch(interaction.user.id);
  if (member.roles.cache.has(role.id)) {
    await member.roles.remove(role);
    await interaction.editReply(`❌ ${role.name}: desligado · off · desactivado`);
  } else {
    await member.roles.add(role);
    await interaction.editReply(`✅ ${role.name}: ligado · on · activado`);
  }
  return true;
}

module.exports = { findNotifyRole, notifyMention, postPicker, handleButton, buildPicker };
