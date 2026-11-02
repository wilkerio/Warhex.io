const fs = require("fs");
const path = require("path");
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits,
  MessageFlags
} = require("discord.js");
const { syncOnce } = require("../skinRoleSync");

// Donation claims. People donate through PayPal, then run /doei and tell us their PayPal transaction
// id (or the name on the payment). The team gets a card with Approve / Refuse buttons; Approve gives the
// Apoiador role and the skin pack right away (the skin sync reads the role). Nothing is automatic on
// purpose: a person confirms every payment, so nobody gets rewards for a payment that never happened.

const MODAL_ID = "doei_modal";
const REVIEW_CHANNEL_ID = process.env.DONATION_REVIEW_CHANNEL_ID || "1455010934065074238"; // Administração
const LOG_FILE = path.join(__dirname, "..", "..", "donations_log.json");
const COOLDOWN_MS = 10 * 60 * 1000;
const lastClaim = new Map();

const data = {
  name: "doei",
  name_localizations: { "en-US": "donated", "es-ES": "doné" },
  description: "Já doei! Pedir o cargo Apoiador e as skins",
  description_localizations: {
    "en-US": "I donated! Ask for the Supporter role and the skins",
    "es-ES": "¡Doné! Pedir el rol de Apoyador y las skins"
  },
  dm_permission: false
};

function log(entry) {
  try {
    let list = [];
    try { list = JSON.parse(fs.readFileSync(LOG_FILE, "utf8")); } catch { list = []; }
    list.push({ at: new Date().toISOString(), ...entry });
    fs.writeFileSync(LOG_FILE, JSON.stringify(list, null, 2));
  } catch (error) {
    console.warn("[doei] could not write the log:", error.message);
  }
}

async function execute(interaction) {
  const wait = COOLDOWN_MS - (Date.now() - (lastClaim.get(interaction.user.id) || 0));
  if (wait > 0) {
    await interaction.reply({ content: `⏳ Você já enviou um pedido agora há pouco. Tente de novo em ${Math.ceil(wait / 60000)} min.`, flags: MessageFlags.Ephemeral });
    return;
  }
  const modal = new ModalBuilder().setCustomId(MODAL_ID).setTitle("Pedir cargo Apoiador / Supporter role");
  modal.addComponents(
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId("txn")
        .setLabel("ID da transação ou nome no PayPal")
        .setPlaceholder("Ex.: 5AB12345CD678901E  ou  João Silva")
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(80)
    ),
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId("amount")
        .setLabel("Valor doado (opcional)")
        .setPlaceholder("Ex.: R$ 25")
        .setStyle(TextInputStyle.Short)
        .setRequired(false)
        .setMaxLength(30)
    )
  );
  await interaction.showModal(modal);
}

async function handleModal(interaction) {
  if (interaction.customId !== MODAL_ID) return false;
  const txn = interaction.fields.getTextInputValue("txn").trim();
  const amount = (interaction.fields.getTextInputValue("amount") || "").trim();
  lastClaim.set(interaction.user.id, Date.now());

  const embed = new EmbedBuilder()
    .setColor(0xffc857)
    .setTitle("💝 Pedido de cargo Apoiador")
    .setDescription(`**Quem:** <@${interaction.user.id}> (${interaction.user.username})\n**Transação / nome no PayPal:** \`${txn.replace(/`/g, "'")}\`\n**Valor:** ${amount || "não informado"}\n\nConfira no PayPal e clique em **Aprovar** para dar o cargo e as skins.`)
    .setTimestamp(new Date());
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`doei:ok:${interaction.user.id}`).setLabel("Aprovar").setEmoji("✅").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`doei:no:${interaction.user.id}`).setLabel("Recusar").setEmoji("❌").setStyle(ButtonStyle.Danger)
  );
  try {
    const channel = await interaction.client.channels.fetch(REVIEW_CHANNEL_ID);
    await channel.send({ embeds: [embed], components: [row], allowedMentions: { parse: [] } });
    log({ user: interaction.user.id, txn, amount, status: "pending" });
    await interaction.reply({ content: "✅ Recebi o seu pedido! A equipe confere o pagamento e você recebe o cargo **Apoiador** e as skins. Obrigado pelo apoio! 💜\n*Received! The team checks the payment and you get the Supporter role and skins. Thank you!*", flags: MessageFlags.Ephemeral });
  } catch (error) {
    console.error("[doei] could not post to the review channel:", error.message);
    await interaction.reply({ content: "Não consegui enviar o pedido à equipe agora. Chame um administrador. · Could not send the request, please contact an admin.", flags: MessageFlags.Ephemeral });
  }
  return true;
}

function norm(text) {
  return String(text || "").normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
}

async function handleButton(interaction) {
  if (!String(interaction.customId).startsWith("doei:")) return false;
  const [, action, userId] = interaction.customId.split(":");
  const canReview = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) || interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);
  if (!canReview) {
    await interaction.reply({ content: "Só a equipe pode aprovar.", flags: MessageFlags.Ephemeral });
    return true;
  }
  await interaction.deferUpdate();
  const guild = interaction.guild;
  const base = interaction.message.embeds[0] ? EmbedBuilder.from(interaction.message.embeds[0]) : new EmbedBuilder();

  if (action === "ok") {
    let status = "approved";
    try {
      const roles = await guild.roles.fetch();
      const role = roles.find((r) => norm(r.name).includes("apoiador"));
      if (!role) throw new Error("cargo Apoiador não encontrado");
      const member = await guild.members.fetch(userId);
      await member.roles.add(role, `Doação aprovada por ${interaction.user.username}`);
      syncOnce(guild).catch((e) => console.warn("[doei] skin sync:", e.message)); // skins right away
      try {
        const thanksChannel = await guild.channels.fetch(process.env.SUPPORTERS_CHANNEL_ID || "1565900194636374136");
        if (thanksChannel && typeof thanksChannel.send === "function") {
          await thanksChannel.send({
            content: `💝 <@${userId}> acabou de apoiar o Warhex.io! Obrigado! · just supported Warhex.io! Thank you! · ¡acaba de apoyar Warhex.io! ¡Gracias!`,
            allowedMentions: { users: [userId] }
          });
        }
      } catch (error) { console.warn("[doei] thanks post:", error.message); }
      try {
        await member.send("💜 Obrigado pela doação ao Warhex.io! Você recebeu o cargo **Apoiador** e as **10 skins exclusivas** (Sakura, Abyss, Synthwave, Emerald, Halo, Aurora, Obsidian, Prism, Tempest e Royal). Entre no jogo com o Discord e abra **Your Skins**.\n*Thank you for supporting Warhex.io! You got the Supporter role and all 10 skins. Log in with Discord and open **Your Skins**.*");
      } catch { /* DMs closed */ }
    } catch (error) {
      status = "error";
      console.error("[doei] approve failed:", error.message);
      base.setFooter({ text: `Erro ao aprovar: ${error.message}` });
    }
    if (status === "approved") base.setColor(0x57f287).setFooter({ text: `✅ Aprovado por ${interaction.user.username}` });
    log({ user: userId, status, by: interaction.user.id });
    await interaction.editReply({ embeds: [base], components: status === "approved" ? [] : interaction.message.components });
    return true;
  }

  base.setColor(0xff5c6c).setFooter({ text: `❌ Recusado por ${interaction.user.username}` });
  log({ user: userId, status: "refused", by: interaction.user.id });
  try {
    const member = await guild.members.fetch(userId);
    await member.send("Não conseguimos confirmar a sua doação. Se foi um engano, abra um ticket na equipe. · We could not confirm your donation. If this was a mistake, open a ticket.");
  } catch { /* DMs closed */ }
  await interaction.editReply({ embeds: [base], components: [] });
  return true;
}

module.exports = { data, execute, handleModal, handleButton };
