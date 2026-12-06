const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');
const backupManager = require('../modules/backupManager');
const { getLanguage } = require('../modules/i18n');
const { sendCategoryLog } = require('../modules/advancedLogger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('backup')
        .setDescription('Sauvegarde complète et restauration du serveur (rôles, catégories, salons)')
        .setDescriptionLocalizations({
            'en-US': 'Full server snapshot backup and restore (roles, categories, channels)',
            'en-GB': 'Full server snapshot backup and restore (roles, categories, channels)'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

        // 1. CREATE
        .addSubcommand(sub =>
            sub.setName('create')
                .setDescription('Créer une nouvelle sauvegarde instantanée de la structure du serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Create a new snapshot backup of the server structure',
                    'en-GB': 'Create a new snapshot backup of the server structure'
                })
                .addStringOption(opt =>
                    opt.setName('nom')
                        .setDescription('Nom personnalisé pour identifier cette sauvegarde')
                        .setDescriptionLocalizations({
                            'en-US': 'Custom label for this backup snapshot',
                            'en-GB': 'Custom label for this backup snapshot'
                        })
                        .setRequired(false)))

        // 2. LIST
        .addSubcommand(sub =>
            sub.setName('list')
                .setDescription('Afficher toutes les sauvegardes disponibles pour ce serveur')
                .setDescriptionLocalizations({
                    'en-US': 'List all saved server backups',
                    'en-GB': 'List all saved server backups'
                }))

        // 3. INFO
        .addSubcommand(sub =>
            sub.setName('info')
                .setDescription('Consulter les détails complets d\'une sauvegarde précise')
                .setDescriptionLocalizations({
                    'en-US': 'Inspect detailed contents of a specific backup',
                    'en-GB': 'Inspect detailed contents of a specific backup'
                })
                .addStringOption(opt =>
                    opt.setName('id')
                        .setDescription('Identifiant de la sauvegarde (ex: BK-A1B2C3)')
                        .setDescriptionLocalizations({
                            'en-US': 'Backup ID (e.g., BK-A1B2C3)',
                            'en-GB': 'Backup ID (e.g., BK-A1B2C3)'
                        })
                        .setAutocomplete(true)
                        .setRequired(true)))

        // 4. LOAD
        .addSubcommand(sub =>
            sub.setName('load')
                .setDescription('Restaurer une sauvegarde sur ce serveur (avec confirmation sécurisée)')
                .setDescriptionLocalizations({
                    'en-US': 'Restore a backup snapshot onto this server (with safety confirmation)',
                    'en-GB': 'Restore a backup snapshot onto this server (with safety confirmation)'
                })
                .addStringOption(opt =>
                    opt.setName('id')
                        .setDescription('Identifiant de la sauvegarde à charger (ex: BK-A1B2C3)')
                        .setDescriptionLocalizations({
                            'en-US': 'Backup ID to restore (e.g., BK-A1B2C3)',
                            'en-GB': 'Backup ID to restore (e.g., BK-A1B2C3)'
                        })
                        .setAutocomplete(true)
                        .setRequired(true))
                .addBooleanOption(opt =>
                    opt.setName('vider_avant')
                        .setDescription('Supprimer salons & rôles existants avant restauration (Owner uniquement)')
                        .setDescriptionLocalizations({
                            'en-US': 'Wipe existing channels & roles before restoring (Server Owner only)',
                            'en-GB': 'Wipe existing channels & roles before restoring (Server Owner only)'
                        })
                        .setRequired(false)))

        // 5. DELETE
        .addSubcommand(sub =>
            sub.setName('delete')
                .setDescription('Supprimer définitivement une sauvegarde enregistrée')
                .setDescriptionLocalizations({
                    'en-US': 'Permanently delete a saved backup snapshot',
                    'en-GB': 'Permanently delete a saved backup snapshot'
                })
                .addStringOption(opt =>
                    opt.setName('id')
                        .setDescription('Identifiant de la sauvegarde à supprimer')
                        .setDescriptionLocalizations({
                            'en-US': 'Backup ID to delete',
                            'en-GB': 'Backup ID to delete'
                        })
                        .setAutocomplete(true)
                        .setRequired(true))),

    async autocomplete(interaction) {
        if (!interaction.guildId) return interaction.respond([]).catch(() => {});
        const focused = (interaction.options.getFocused() || '').toLowerCase();
        const backups = backupManager.listBackups(interaction.guildId);
        const filtered = backups
            .filter(b => b.id.toLowerCase().includes(focused) || (b.name || '').toLowerCase().includes(focused))
            .slice(0, 25)
            .map(b => ({
                name: `${b.id} — ${b.name} (${b.roles.length} rôles, ${b.channels.length} salons)`.slice(0, 100),
                value: b.id
            }));
        return interaction.respond(filtered).catch(() => {});
    },

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';

        // 1. CREATE
        if (sub === 'create') {
            await interaction.deferReply({ ephemeral: true });
            const customName = interaction.options.getString('nom');

            try {
                const snap = await backupManager.createBackup(guild, interaction.user.tag, customName);

                const embed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle(isEn ? '💾 Server Backup Created!' : '💾 Sauvegarde Serveur Créée avec Succès !')
                    .setDescription(
                        isEn
                            ? `A full snapshot of **${guild.name}** has been safely stored.\nUse \`/backup load id:${snap.id}\` anytime to restore it.`
                            : `Une sauvegarde complète de **${guild.name}** a été enregistrée en sécurité.\nUtilisez \`/backup load id:${snap.id}\` à tout moment pour restaurer le serveur.`
                    )
                    .addFields(
                        { name: '🆔 ID', value: `\`${snap.id}\``, inline: true },
                        { name: isEn ? '🏷️ Label' : '🏷️ Nom', value: `\`${snap.name}\``, inline: true },
                        { name: isEn ? '👑 Roles' : '👑 Rôles', value: `\`${snap.roles.length}\``, inline: true },
                        { name: isEn ? '📁 Categories' : '📁 Catégories', value: `\`${snap.categories.length}\``, inline: true },
                        { name: isEn ? '💬 Channels' : '💬 Salons', value: `\`${snap.channels.length}\``, inline: true }
                    )
                    .setFooter({ text: 'ShieldGuard v7.0 • Backup Engine', iconURL: client.user.displayAvatarURL() })
                    .setTimestamp();

                await interaction.editReply({ embeds: [embed] });

                return sendCategoryLog(guild, 'server', new EmbedBuilder()
                    .setColor(0x3498db)
                    .setTitle(isEn ? '💾 Backup Created' : '💾 Sauvegarde Créée')
                    .addFields(
                        { name: '🆔 ID', value: `\`${snap.id}\``, inline: true },
                        { name: isEn ? '👮 Created By' : '👮 Créée par', value: interaction.user.tag, inline: true },
                        { name: isEn ? '📦 Elements' : '📦 Contenu', value: `${snap.roles.length} roles • ${snap.categories.length} cat • ${snap.channels.length} salons`, inline: false }
                    )
                    .setTimestamp(), client);
            } catch (err) {
                return interaction.editReply({
                    content: isEn ? `❌ Backup failed: ${err.message}` : `❌ Échec de la sauvegarde : ${err.message}`
                });
            }
        }

        // 2. LIST
        if (sub === 'list') {
            const list = backupManager.listBackups(guild.id);
            if (!list.length) {
                return interaction.reply({
                    content: isEn
                        ? '📭 No backups saved yet for this server. Use `/backup create` to create one!'
                        : '📭 Aucune sauvegarde enregistrée pour ce serveur. Utilisez `/backup create` pour en créer une !',
                    ephemeral: true
                });
            }

            const lines = list.map(b => {
                const ts = Math.floor(new Date(b.createdAt).getTime() / 1000);
                return `• **\`${b.id}\`** — **${b.name}**\n  └ ${b.roles.length} ${isEn ? 'roles' : 'rôles'} • ${b.categories.length} cat • ${b.channels.length} ${isEn ? 'channels' : 'salons'} • <t:${ts}:R>`;
            });

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(isEn ? `💾 Saved Backups (${list.length}/${backupManager.MAX_BACKUPS_PER_GUILD})` : `💾 Sauvegardes du Serveur (${list.length}/${backupManager.MAX_BACKUPS_PER_GUILD})`)
                .setDescription(lines.join('\n\n').slice(0, 4000))
                .setFooter({ text: isEn ? 'Use /backup info or /backup load' : 'Utilisez /backup info ou /backup load' })
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        // 3. INFO
        if (sub === 'info') {
            const id = interaction.options.getString('id').trim().toUpperCase();
            const snap = backupManager.getBackup(guild.id, id);
            if (!snap) {
                return interaction.reply({
                    content: isEn ? `❌ Backup \`${id}\` not found.` : `❌ Sauvegarde \`${id}\` introuvable.`,
                    ephemeral: true
                });
            }

            const ts = Math.floor(new Date(snap.createdAt).getTime() / 1000);
            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(`💾 Backup Details • ${snap.id}`)
                .addFields(
                    { name: isEn ? '🏷️ Name' : '🏷️ Nom', value: snap.name, inline: true },
                    { name: isEn ? '👤 Author' : '👤 Auteur', value: snap.createdBy || 'N/A', inline: true },
                    { name: isEn ? '📅 Date' : '📅 Date', value: `<t:${ts}:F>`, inline: false },
                    { name: isEn ? '👑 Roles' : '👑 Rôles', value: `\`${snap.roles.length}\``, inline: true },
                    { name: isEn ? '📁 Categories' : '📁 Catégories', value: `\`${snap.categories.length}\``, inline: true },
                    { name: isEn ? '💬 Channels' : '💬 Salons', value: `\`${snap.channels.length}\``, inline: true }
                )
                .setFooter({ text: 'ShieldGuard v7.0 • Backup Engine' })
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        // 4. LOAD (Avec confirmation bouton)
        if (sub === 'load') {
            const id = interaction.options.getString('id').trim().toUpperCase();
            const clearBefore = interaction.options.getBoolean('vider_avant') || false;
            const snap = backupManager.getBackup(guild.id, id);

            if (!snap) {
                return interaction.reply({
                    content: isEn ? `❌ Backup \`${id}\` not found.` : `❌ Sauvegarde \`${id}\` introuvable.`,
                    ephemeral: true
                });
            }

            if (clearBefore && interaction.user.id !== guild.ownerId) {
                return interaction.reply({
                    content: isEn
                        ? '❌ Only the **Server Owner** can run a destructive backup restore (`vider_avant: true`).'
                        : '❌ Seul le **Propriétaire du serveur** peut lancer une restauration avec suppression préalable (`vider_avant: true`).',
                    ephemeral: true
                });
            }

            const warnEmbed = new EmbedBuilder()
                .setColor(clearBefore ? 0xe74c3c : 0xf39c12)
                .setTitle(isEn ? '⚠️ Confirm Backup Restoration' : '⚠️ Confirmation de Restauration')
                .setDescription(
                    isEn
                        ? `You are about to restore backup **\`${snap.id}\`** (**${snap.name}**).\n\n` +
                          `• **Mode :** ${clearBefore ? '🔴 **DESTRUCTIVE** (Wipe existing channels/roles first)' : '🟢 **SAFE ADDITIVE** (Recreates missing roles, categories & channels)'}\n` +
                          `• **Contents :** ${snap.roles.length} roles, ${snap.categories.length} categories, ${snap.channels.length} channels.`
                        : `Vous êtes sur le point de restaurer la sauvegarde **\`${snap.id}\`** (**${snap.name}**).\n\n` +
                          `• **Mode :** ${clearBefore ? '🔴 **COMPLET** (Supprime salons et rôles existants avant reconstruction)' : '🟢 **SÉCURISÉ (ADDITIF)** (Recrée uniquement les rôles, catégories et salons manquants)'}\n` +
                          `• **Contenu :** ${snap.roles.length} rôles, ${snap.categories.length} catégories, ${snap.channels.length} salons.`
                )
                .setTimestamp();

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(`btn_backup_confirm_${snap.id}_${clearBefore ? '1' : '0'}`)
                    .setLabel(isEn ? 'Confirm Restore' : 'Confirmer la Restauration')
                    .setEmoji('✅')
                    .setStyle(clearBefore ? ButtonStyle.Danger : ButtonStyle.Success),
                new ButtonBuilder()
                    .setCustomId('btn_backup_cancel')
                    .setLabel(isEn ? 'Cancel' : 'Annuler')
                    .setEmoji('❌')
                    .setStyle(ButtonStyle.Secondary)
            );

            return interaction.reply({ embeds: [warnEmbed], components: [row], ephemeral: true });
        }

        // 5. DELETE
        if (sub === 'delete') {
            const id = interaction.options.getString('id').trim().toUpperCase();
            const ok = backupManager.deleteBackup(guild.id, id);
            if (!ok) {
                return interaction.reply({
                    content: isEn ? `❌ Backup \`${id}\` not found.` : `❌ Sauvegarde \`${id}\` introuvable.`,
                    ephemeral: true
                });
            }
            return interaction.reply({
                content: isEn ? `🗑️ Backup \`${id}\` permanently deleted.` : `🗑️ Sauvegarde \`${id}\` supprimée définitivement.`,
                ephemeral: true
            });
        }
    }
};
