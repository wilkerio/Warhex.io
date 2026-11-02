// /jogar: opens the Warhex.io Activity in the voice channel you are in (same as the 🚀 button).
// Works from any text or voice chat; you need to be in a voice channel for the activity to start.

const data = {
  name: "jogar",
  name_localizations: { "en-US": "play", "es-ES": "jugar" },
  description: "Abre o Warhex.io como atividade no seu canal de voz",
  description_localizations: {
    "en-US": "Opens Warhex.io as an activity in your voice channel",
    "es-ES": "Abre Warhex.io como actividad en tu canal de voz"
  }
};

async function execute(interaction) {
  try {
    await interaction.launchActivity();
  } catch (error) {
    console.error("[jogar] could not launch the activity:", error.message);
    const msg = "Entre em um canal de voz e tente de novo · Join a voice channel and try again · Entra a un canal de voz e inténtalo de nuevo.";
    if (interaction.deferred || interaction.replied) await interaction.editReply(msg).catch(() => {});
    else await interaction.reply({ content: msg, ephemeral: true }).catch(() => {});
  }
}

module.exports = { data, execute };
