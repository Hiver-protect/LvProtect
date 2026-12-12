const { Events, PermissionsBitField } = require('discord.js');
const { getLanguage } = require('../modules/i18n');

const cooldowns = new Map();

// Nettoyage périodique des cooldowns expirés (anti-fuite mémoire)
const cooldownPruner = setInterval(() => {
    const now = Date.now();
    for (const [key, ts] of cooldowns.entries()) {
        if (now - ts > 60000) {
            cooldowns.delete(key);
        }
    }
}, 5 * 60 * 1000);
if (typeof cooldownPruner.unref === 'function') cooldownPruner.unref();

module.exports = {
    name: Events.InteractionCreate,

    async execute(interaction, client) {
        try {
            if (interaction.isAutocomplete()) {
                await handleAutocomplete(interaction, client);
            } else if (interaction.isChatInputCommand()) {
                await handleSlash(interaction, client);
            } else if (interaction.isButton()) {
                if (interaction.customId.startsWith('alt_action:')) {
                    const antiAlt = require('../modules/antiAlt');
                    await antiAlt.handleAltButton(interaction);
                    return;
                }
                if (interaction.customId.startsWith('music_btn:')) {
                    const musicManager = require('../modules/musicManager');
                    const act = interaction.customId.split(':')[1];
                    const gid = interaction.guildId;
                    const cur = musicManager.getState(gid);
                    if (act === 'toggle') cur.paused ? musicManager.resume(gid) : musicManager.pause(gid);
                    else if (act === 'skip') musicManager.skip(gid);
                    else if (act === 'stop') musicManager.stop(gid);
                    else if (act === 'voldown') musicManager.setVolume(gid, Math.max(0, (cur.volume ?? 80) - 15));
                    else if (act === 'volup') musicManager.setVolume(gid, Math.min(150, (cur.volume ?? 80) + 15));
                    else if (act === 'shuffle') musicManager.shuffleQueue(gid);
                    else if (act === 'loop') musicManager.cycleLoopMode(gid);
                    else if (act === '247') musicManager.toggle247(gid);
                    else if (act === 'leave') musicManager.leave(gid);
                    const payload = musicManager.buildMusicPanelPayload(interaction.guild);
                    await interaction.update(payload).catch(() => {});
                    return;
                }
                await handleButton(interaction, client);
            } else if (interaction.isStringSelectMenu()) {
                await handleSelect(interaction, client);
            } else if (interaction.isUserSelectMenu()) {
                await handleUserSelect(interaction, client);
            } else if (interaction.isModalSubmit()) {
                await handleModal(interaction, client);
            }
        } catch (error) {
            console.error("❌ Interaction globale error:", error.message);
            const isEn = getLanguage(interaction.guildId) === 'en';
            safeReply(interaction, isEn ? "❌ A critical error occurred." : "❌ Une erreur critique est survenue.");
        }
    },
};

// =========================
// 🔍 AUTOCOMPLETE HANDLER
// =========================
async function handleAutocomplete(interaction, client) {
    const command = client.commands.get(interaction.commandName);
    if (!command || typeof command.autocomplete !== 'function') return;
    try {
        await command.autocomplete(interaction, client);
    } catch (err) {
        console.error(`❌ Autocomplete error [${interaction.commandName}]:`, err.message);
        await interaction.respond([]).catch(() => {});
    }
}

// =========================
// ⚡ SLASH COMMAND HANDLER
// =========================
async function handleSlash(interaction, client) {
    const isEn = getLanguage(interaction.guildId) === 'en';
    const command = client.commands.get(interaction.commandName);

    if (!command || typeof command.execute !== "function") {
        return safeReply(interaction, isEn ? "❌ Command not found." : "❌ Commande introuvable.");
    }

    // Protection contre l'exécution en DM pour les commandes de serveur
    const dmAllowedCommands = new Set(['help']);
    if (!interaction.inGuild() && !dmAllowedCommands.has(interaction.commandName)) {
        return safeReply(
            interaction,
            isEn
                ? "❌ This command can only be used inside a Discord server."
                : "❌ Cette commande doit être utilisée à l'intérieur d'un serveur Discord."
        );
    }

    // Système de Cooldown
    const cooldownTime = command.cooldown || 2;
    const key = `${interaction.user.id}-${interaction.commandName}`;
    const now = Date.now();

    if (cooldowns.has(key)) {
        const expire = cooldowns.get(key) + cooldownTime * 1000;
        if (now < expire) {
            const timeLeft = ((expire - now) / 1000).toFixed(1);
            return safeReply(
                interaction,
                isEn
                    ? `⏳ Please wait **${timeLeft}s** before using this command again.`
                    : `⏳ Attends **${timeLeft}s** avant de réutiliser cette commande.`
            );
        }
    }
    cooldowns.set(key, now);

    // Vérification permissions explicites
    if (command.permissions && interaction.member && !interaction.member.permissions.has(command.permissions)) {
        return safeReply(interaction, isEn ? "❌ Insufficient permissions." : "❌ Permissions insuffisantes.");
    }

    try {
        await command.execute(interaction, client);
    } catch (err) {
        console.error(`❌ Command error [${interaction.commandName}]:`, err);
        sendErrorLog(client, interaction, err);
        safeReply(interaction, isEn ? "❌ An error occurred while executing this command." : "❌ Erreur lors de l'exécution de la commande.");
    }
}

// =========================
// 🔘 BUTTON HANDLER
// =========================
async function handleButton(interaction, client) {
    const id = interaction.customId;
    const isEn = getLanguage(interaction.guildId) === 'en';
    const ticketManager = require('../modules/ticketManager');
    const vEngine = require('../modules/verificationEngine');

    try {
        // --- GESTIONNAIRE DE TICKETS ---
        if (id === "create_ticket") return await ticketManager.openTicketModal(interaction);
        if (id.startsWith("ticket_open_")) return await ticketManager.openTicketModal(interaction, id.replace("ticket_open_", ""));
        if (id.startsWith("ticket_custom_")) return await ticketManager.handleCustomButton(interaction, client);
        if (id === "claim_ticket") return await ticketManager.claimTicket(interaction, client);
        if (id === "unclaim_ticket") return await ticketManager.unclaimTicket(interaction);
        if (id === "lock_ticket") return await ticketManager.toggleLockTicket(interaction, true);
        if (id === "unlock_ticket") return await ticketManager.toggleLockTicket(interaction, false);
        if (id === "rename_ticket_btn") return await ticketManager.openRenameModal(interaction);
        if (id === "close_ticket") return await ticketManager.closeTicket(interaction, client);
        if (id === "confirm_close_ticket") return await ticketManager.confirmClose(interaction, client);
        if (id === "cancel_close_ticket") return await ticketManager.cancelClose(interaction, client);
        if (id === "save_logs") return await ticketManager.saveLogs(interaction, client);

        // --- GESTIONNAIRE DE VÉRIFICATION PRO (Captcha HD, Calcul Rapide, Regen, Aide & Statut) ---
        if (id === 'verify_start_panel') {
            if (!interaction.member) return;
            return await vEngine.startVerification(interaction.member, interaction, 'image');
        }
        if (id === 'verify_start_math') {
            if (!interaction.member) return;
            return await vEngine.startVerification(interaction.member, interaction, 'math');
        }
        if (id === 'verify_info_panel') {
            return await vEngine.handleInfoButton(interaction);
        }
        if (id.startsWith('verify_regen_')) {
            return await vEngine.handleRegenButton(interaction);
        }
        if (id.startsWith('verify_btn_')) {
            return await vEngine.handleButton(interaction, client);
        }

        // --- GESTIONNAIRE SUGGESTIONS (/suggest) ---
        if (id.startsWith('sug_up_') || id.startsWith('sug_down_')) {
            const suggestManager = require('../modules/suggestManager');
            return await suggestManager.handleVoteButton(interaction, client);
        }

        // --- GESTIONNAIRE GIVEAWAYS (/giveaway) ---
        if (id.startsWith('gw_join_')) {
            const giveawayManager = require('../modules/giveawayManager');
            return await giveawayManager.handleJoinButton(interaction);
        }

        // --- GESTIONNAIRE SONDAGES EN DIRECT (/poll) ---
        if (id.startsWith('poll_vote_')) {
            const pollManager = require('../modules/pollManager');
            return await pollManager.handleVoteButton(interaction);
        }

        // --- GESTIONNAIRE RÔLES INTERACTIFS (/rolepanel) ---
        if (id.startsWith('selfrole_')) {
            if (!interaction.guild || !interaction.member) return;
            const roleId = id.replace('selfrole_', '');
            const role = interaction.guild.roles.cache.get(roleId);
            const me = interaction.guild.members.me;

            if (!role) {
                return safeReply(interaction, isEn ? '❌ This role no longer exists.' : '❌ Ce rôle n\'existe plus.');
            }
            if (role.managed || role.position >= me.roles.highest.position ||
                role.permissions.has(PermissionsBitField.Flags.Administrator) ||
                role.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
                return safeReply(interaction, isEn ? '❌ This role cannot be self-assigned.' : '❌ Ce rôle ne peut pas être auto-attribué.');
            }

            const hasRole = interaction.member.roles.cache.has(role.id);
            if (hasRole) {
                await interaction.member.roles.remove(role, '[ShieldGuard Self-Role]');
                return safeReply(interaction, isEn ? `➖ Role **${role.name}** removed!` : `➖ Rôle **${role.name}** retiré !`);
            } else {
                await interaction.member.roles.add(role, '[ShieldGuard Self-Role]');
                return safeReply(interaction, isEn ? `➕ Role **${role.name}** added!` : `➕ Rôle **${role.name}** attribué !`);
            }
        }

        // --- GESTIONNAIRE SALONS VOCAUX PRIVÉS (TempVoice) ---
        if (id.startsWith('vc_')) {
            const tempVoice = require('../modules/tempVoice');
            return await tempVoice.handleButton(interaction, client);
        }

        // --- GESTIONNAIRE RESTAURATION BACKUP (/backup load) ---
        if (id === 'btn_backup_cancel') {
            return await interaction.update({
                content: isEn ? '❌ Backup restoration cancelled.' : '❌ Restauration de sauvegarde annulée.',
                embeds: [],
                components: []
            }).catch(() => {});
        }
        if (id.startsWith('btn_backup_confirm_')) {
            if (!interaction.guild || !interaction.member?.permissions?.has(PermissionsBitField.Flags.Administrator)) {
                return safeReply(interaction, isEn ? '❌ Only server Administrators can restore backups.' : '❌ Seuls les administrateurs peuvent restaurer une sauvegarde.');
            }
            const parts = id.replace('btn_backup_confirm_', '').split('_');
            const backupId = parts[0];
            const clearBefore = parts[1] === '1';

            if (clearBefore && interaction.user.id !== interaction.guild.ownerId) {
                return safeReply(interaction, isEn ? '❌ Only the Server Owner can perform a destructive wipe & restore.' : '❌ Seul le Propriétaire du serveur peut exécuter une restauration avec suppression.');
            }

            await interaction.update({
                content: isEn ? `⏳ Restoring backup \`${backupId}\`... Please wait.` : `⏳ Restauration de la sauvegarde \`${backupId}\` en cours... Veuillez patienter.`,
                embeds: [],
                components: []
            }).catch(() => {});

            const backupManager = require('../modules/backupManager');
            try {
                const { stats } = await backupManager.restoreBackup(interaction.guild, backupId, clearBefore);
                const reportText = isEn
                    ? `✅ **Backup \`${backupId}\` restored on ${interaction.guild.name}!**\n• Roles created: \`${stats.rolesCreated}\`\n• Categories created: \`${stats.categoriesCreated}\`\n• Channels created: \`${stats.channelsCreated}\``
                    : `✅ **Sauvegarde \`${backupId}\` restaurée avec succès sur ${interaction.guild.name} !**\n• Rôles créés : \`${stats.rolesCreated}\`\n• Catégories créées : \`${stats.categoriesCreated}\`\n• Salons créés : \`${stats.channelsCreated}\``;

                if (clearBefore) {
                    await interaction.user.send({ content: reportText }).catch(() => {});
                }
                return await interaction.followUp({ content: reportText, flags: 64 }).catch(() => {});
            } catch (bErr) {
                return await interaction.followUp({
                    content: isEn ? `❌ Restore failed: ${bErr.message}` : `❌ Échec de la restauration : ${bErr.message}`,
                    flags: 64
                }).catch(() => {});
            }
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

        // --- GESTIONNAIRE DE LANGUE RAPIDE (ADMIN UNIQUEMENT) ---
        if (id === 'btn_lang_fr' || id === 'btn_lang_en') {
            if (!interaction.guild || !interaction.member?.permissions?.has(PermissionsBitField.Flags.Administrator)) {
                return safeReply(
                    interaction,
                    isEn
                        ? "❌ Only server Administrators can change the bot language."
                        : "❌ Seuls les administrateurs du serveur peuvent modifier la langue du bot."
                );
            }
            const { setLanguage } = require('../modules/i18n');
            const langCmd = require('../commands/language');
            setLanguage(interaction.guild.id, id === 'btn_lang_fr' ? 'fr' : 'en');
            const embed = langCmd.buildLanguageEmbed(interaction.guild);
            const row = langCmd.buildLanguageButtons(interaction.guild);
            return await interaction.update({ embeds: [embed], components: [row] }).catch(() => {});
        }

        // --- GESTIONNAIRE AUDIT DE SÉCURITÉ (ADMIN UNIQUEMENT) ---
        if (id === 'btn_audit_refresh' || id === 'btn_audit_fullshield') {
            if (!interaction.guild || !interaction.member?.permissions?.has(PermissionsBitField.Flags.Administrator)) {
                return safeReply(
                    interaction,
                    isEn
                        ? "❌ Only server Administrators can use the Security Audit controls."
                        : "❌ Seuls les administrateurs du serveur peuvent utiliser les contrôles d'audit de sécurité."
                );
            }

            const securityCmd = require('../commands/security');

            if (id === 'btn_audit_refresh') {
                const embed = securityCmd.buildAuditEmbed(interaction.guild, client);
                const row = securityCmd.buildAuditButtons(interaction.guild);
                return await interaction.update({ embeds: [embed], components: [row] }).catch(() => {});
            }

            if (id === 'btn_audit_fullshield') {
                const { updateConfig } = require('../modules/guildConfig');
                updateConfig(interaction.guild.id, 'antiRaid', true);
                updateConfig(interaction.guild.id, 'raidThreshold', 4);
                updateConfig(interaction.guild.id, 'antiBot', true);
                updateConfig(interaction.guild.id, 'antiNuke', true);
                updateConfig(interaction.guild.id, 'antiLink', true);
                updateConfig(interaction.guild.id, 'antiSpam', true);
                updateConfig(interaction.guild.id, 'antiMention', true);
                updateConfig(interaction.guild.id, 'protectServer', true);
                updateConfig(interaction.guild.id, 'warnTiers', 'strict');
                updateConfig(interaction.guild.id, 'nightMode', 'auto');

                const embed = securityCmd.buildAuditEmbed(interaction.guild, client);
                const row = securityCmd.buildAuditButtons(interaction.guild);
                await interaction.update({ embeds: [embed], components: [row] }).catch(() => {});
                return await interaction.followUp({
                    content: isEn
                        ? "🛡️ **Full Shield 100%** successfully activated across all defense pillars!"
                        : "🛡️ **Bouclier Full Shield 100%** activé avec succès sur l'ensemble des piliers de défense !",
                    flags: 64
                }).catch(() => {});
            }
        }

    } catch (error) {
        console.error("❌ Erreur lors du clic sur le bouton :", error);
        return safeReply(
            interaction,
            isEn ? "❌ Unable to process this action right now." : "❌ Impossible de traiter cette action pour le moment."
        );
    }
}

// =========================
// 📋 SELECT MENU HANDLER
// =========================
async function handleSelect(interaction, client) {
    const id = interaction.customId;
    const isEn = getLanguage(interaction.guildId) === 'en';
    try {
        if (id === 'menu_help_category' && interaction.values?.length) {
            const helpCmd = require('../commands/help');
            const category = interaction.values[0];
            const embed = helpCmd.buildHelpEmbed(category, interaction.guild, client);
            const components = helpCmd.buildHelpComponents(category, interaction.guild);
            return await interaction.update({ embeds: [embed], components }).catch(() => {});
        }
        if (id === 'ticket_select_category' && interaction.values?.length) {
            const ticketManager = require('../modules/ticketManager');
            return await ticketManager.openTicketModal(interaction, interaction.values[0]);
        }
    } catch (error) {
        console.error("❌ Erreur lors de la sélection du menu :", error);
        return safeReply(
            interaction,
            isEn ? "❌ Unable to process this selection." : "❌ Impossible de traiter cette sélection."
        );
    }
}

// =========================
// 👤 USER SELECT MENU HANDLER
// =========================
async function handleUserSelect(interaction, client) {
    const id = interaction.customId;
    const isEn = getLanguage(interaction.guildId) === 'en';
    try {
        if (id.startsWith('vc_select_')) {
            const tempVoice = require('../modules/tempVoice');
            return await tempVoice.handleUserSelect(interaction, client);
        }
    } catch (error) {
        console.error("❌ Erreur lors de la sélection d'utilisateur :", error);
        return safeReply(
            interaction,
            isEn ? "❌ Unable to process this user selection." : "❌ Impossible de traiter cette sélection."
        );
    }
}

// =========================
// 📝 MODAL HANDLER
// =========================
async function handleModal(interaction, client) {
    const id = interaction.customId;
    const isEn = getLanguage(interaction.guildId) === 'en';
    const vEngine = require('../modules/verificationEngine');

    try {
        if (id.startsWith('verify_modal_')) {
            return await vEngine.handleModal(interaction, client);
        }
        if (id === 'modal_create_ticket' || id.startsWith('modal_create_ticket:')) {
            const ticketManager = require('../modules/ticketManager');
            return await ticketManager.handleCreateModal(interaction, client);
        }
        if (id === 'modal_rename_ticket') {
            const ticketManager = require('../modules/ticketManager');
            return await ticketManager.handleRenameModal(interaction);
        }
        if (id.startsWith('ticket_custom_modal_')) {
            const ticketManager = require('../modules/ticketManager');
            return await ticketManager.handleCustomModal(interaction, client);
        }
        if (id.startsWith('vc_modal_')) {
            const tempVoice = require('../modules/tempVoice');
            return await tempVoice.handleModal(interaction, client);
        }
    } catch (error) {
        console.error("❌ Erreur lors de la soumission du modal :", error);
        return safeReply(
            interaction,
            isEn ? "❌ Form validation error." : "❌ Erreur de validation de formulaire."
        );
    }
}

// =========================
// 🧠 SAFE REPLY (anti crash)
// =========================
function safeReply(interaction, content) {
    if (interaction.replied || interaction.deferred) {
        return interaction.followUp({ content, flags: 64 }).catch(() => {});
    }
    return interaction.reply({ content, flags: 64 }).catch(() => {});
}

// =========================
// 📊 ERROR LOG SYSTEM
// =========================
function sendErrorLog(client, interaction, error) {
    try {
        const { sendErrorLog: logToChannel } = require('../modules/errorLogger');
        logToChannel(client, {
            title: `Erreur Commande /${interaction?.commandName || 'inconnue'}`,
            error,
            context: `SlashCommand /${interaction?.commandName}`,
            interaction
        });
    } catch {}
}
