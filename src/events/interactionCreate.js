const { Events, EmbedBuilder, PermissionsBitField } = require('discord.js');

const cooldowns = new Map();

module.exports = {
  name: Events.InteractionCreate,

  async execute(interaction, client) {

    try {

      // =========================
      // 🧠 TYPES D’INTERACTIONS
      // =========================
      if (interaction.isChatInputCommand()) {
        await handleSlash(interaction, client);
      }

      else if (interaction.isButton()) {
        await handleButton(interaction, client);
      }

      else if (interaction.isStringSelectMenu()) {
        await handleSelect(interaction, client);
      }

      else if (interaction.isModalSubmit()) {
        await handleModal(interaction, client);
      }

    } catch (error) {
      console.log("❌ Interaction globale error:", error.message);

      safeReply(interaction, "❌ Une erreur critique est survenue.");
    }
  },
};

// =========================
// ⚡ SLASH COMMAND HANDLER
// =========================
async function handleSlash(interaction, client) {

  const command = client.commands.get(interaction.commandName);

  if (!command) {
    return safeReply(interaction, "❌ Commande introuvable.");
  }

  // =========================
  // 🛡️ VALIDATION
  // =========================
  if (typeof command.execute !== "function") {
    return safeReply(interaction, "❌ Commande invalide.");
  }

  // =========================
  // ⏱️ COOLDOWN SYSTEM
  // =========================
  const cooldownTime = command.cooldown || 3;
  const key = `${interaction.user.id}-${interaction.commandName}`;

  if (!cooldowns.has(key)) {
    cooldowns.set(key, Date.now());
  } else {
    const expire = cooldowns.get(key) + cooldownTime * 1000;

    if (Date.now() < expire) {
      const timeLeft = ((expire - Date.now()) / 1000).toFixed(1);

      return safeReply(interaction, `⏳ Attends ${timeLeft}s avant de réutiliser.`);
    }

    cooldowns.set(key, Date.now());
  }

  // =========================
  // 🔐 PERMISSIONS CHECK
  // =========================
  if (command.permissions) {

    if (!interaction.member.permissions.has(command.permissions)) {
      return safeReply(interaction, "❌ Permissions insuffisantes.");
    }
  }

  // =========================
  // 🚀 EXECUTION
  // =========================
  try {
    await command.execute(interaction, client);

  } catch (err) {

    console.log(`❌ Command error [${interaction.commandName}]`, err);

    // 📊 LOG ADMIN (optionnel)
    sendErrorLog(client, interaction, err);

    safeReply(interaction, "❌ Erreur lors de l’exécution.");
  }
}

// =========================
// 🔘 BUTTON HANDLER
// =========================
async function handleButton(interaction, client) {
  const id = interaction.customId;
  const ticketManager = require('../modules/ticketManager');
  const vEngine = require('../modules/verificationEngine');

  try {
    // --- GESTIONNAIRE DE TICKETS ---
    if (id === "create_ticket") {
      return await ticketManager.createTicket(interaction, client);
    }
    if (id === "claim_ticket") {
      return await ticketManager.claimTicket(interaction, client);
    }
    if (id === "close_ticket") {
      return await ticketManager.closeTicket(interaction, client);
    }
    if (id === "confirm_close_ticket") {
      return await ticketManager.confirmClose(interaction, client);
    }
    if (id === "cancel_close_ticket") {
      return await ticketManager.cancelClose(interaction, client);
    }
    if (id === "save_logs") {
      return await ticketManager.saveLogs(interaction, client);
    }

    // --- GESTIONNAIRE DE VÉRIFICATION ---
    if (id === 'verify_start_panel') {
      return await vEngine.startVerification(interaction.member, interaction);
    }
    if (id.startsWith('verify_btn_')) {
      return await vEngine.handleButton(interaction, client);
    }

    // --- GESTIONNAIRE DASHBOARD STATUT ---
    if (id === 'btn_status_refresh') {
      const statusDashboard = require('../modules/statusDashboard');
      return await statusDashboard.handleRefreshButton(interaction, client);
    }

    // --- GESTIONNAIRE BOT INFO (1577049234497216536) ---
    if (id === 'btn_botinfo_refresh') {
      const botInfo = require('../modules/botInfo');
      return await botInfo.handleRefreshButton(interaction, client);
    }

    // --- GESTIONNAIRE DE LANGUE RAPIDE ---
    if (id === 'btn_lang_fr' || id === 'btn_lang_en') {
      const { setLanguage } = require('../modules/i18n');
      const langCmd = require('../commands/language');
      setLanguage(interaction.guild.id, id === 'btn_lang_fr' ? 'fr' : 'en');
      const embed = langCmd.buildLanguageEmbed(interaction.guild);
      const row = langCmd.buildLanguageButtons(interaction.guild);
      return await interaction.update({ embeds: [embed], components: [row] }).catch(() => {});
    }

    // --- GESTIONNAIRE AUDIT DE SÉCURITÉ ---
    if (id === 'btn_audit_refresh') {
      const securityCmd = require('../commands/security');
      const embed = securityCmd.buildAuditEmbed(interaction.guild, client);
      const row = securityCmd.buildAuditButtons(interaction.guild);
      return await interaction.update({ embeds: [embed], components: [row] }).catch(() => {});
    }

    if (id === 'btn_audit_fullshield') {
      const { updateConfig } = require('../modules/guildConfig');
      const { getLanguage } = require('../modules/i18n');
      const isEn = (getLanguage(interaction.guild.id) === 'en');
      updateConfig(interaction.guild.id, 'antiRaid', true);
      updateConfig(interaction.guild.id, 'raidThreshold', 4);
      updateConfig(interaction.guild.id, 'antiBot', true);
      updateConfig(interaction.guild.id, 'antiLink', true);
      updateConfig(interaction.guild.id, 'antiSpam', true);
      updateConfig(interaction.guild.id, 'warnTiers', 'strict');
      updateConfig(interaction.guild.id, 'nightMode', 'auto');

      const securityCmd = require('../commands/security');
      const embed = securityCmd.buildAuditEmbed(interaction.guild, client);
      const row = securityCmd.buildAuditButtons(interaction.guild);
      await interaction.reply({
        content: isEn ? "🛡️ Full Shield 100% successfully activated!" : "🛡️ Bouclier Full Shield 100% activé avec succès !",
        ephemeral: true
      }).catch(() => {});
      return await interaction.message.edit({ embeds: [embed], components: [row] }).catch(() => {});
    }

  } catch (error) {
    console.error("❌ Erreur lors du clic sur le bouton :", error);
    return safeReply(interaction, "❌ Impossible de traiter cette action pour le moment.");
  }
}

// =========================
// 📋 SELECT MENU HANDLER
// =========================
async function handleSelect(interaction, client) {
  const id = interaction.customId;
  try {
    if (id === 'menu_help_category' && interaction.values?.length) {
      const helpCmd = require('../commands/help');
      const category = interaction.values[0];
      const embed = helpCmd.buildHelpEmbed(category, interaction.guild, client);
      const components = helpCmd.buildHelpComponents(category, interaction.guild);
      return await interaction.update({ embeds: [embed], components }).catch(() => {});
    }
  } catch (error) {
    console.error("❌ Erreur lors de la sélection du menu :", error);
    return safeReply(interaction, "❌ Impossible de traiter cette sélection.");
  }
}

// =========================
// 📝 MODAL HANDLER
// =========================
async function handleModal(interaction, client) {
  const id = interaction.customId;
  const vEngine = require('../modules/verificationEngine');

  try {
    if (id.startsWith('verify_modal_')) {
      return await vEngine.handleModal(interaction, client);
    }
  } catch (error) {
    console.error("❌ Erreur lors de la soumission du modal :", error);
    return safeReply(interaction, "❌ Erreur de validation de formulaire.");
  }
}

// =========================
// 🧠 SAFE REPLY (anti crash)
// =========================
function safeReply(interaction, content) {

  if (interaction.replied || interaction.deferred) {
    return interaction.followUp({ content, ephemeral: true }).catch(() => {});
  }

  return interaction.reply({ content, ephemeral: true }).catch(() => {});
}

// =========================
// 📊 ERROR LOG SYSTEM
// =========================
function sendErrorLog(client, interaction, error) {
  const { sendErrorLog: logToChannel } = require('../modules/errorLogger');
  logToChannel(client, {
    title: `Erreur Commande /${interaction?.commandName || 'inconnue'}`,
    error,
    context: `SlashCommand /${interaction?.commandName}`,
    interaction
  });
}