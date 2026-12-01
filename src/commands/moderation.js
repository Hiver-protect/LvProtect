const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ChannelType
} = require('discord.js');

const { applyWarnEscalation } = require('../modules/antiraid');
const { sendCategoryLog } = require('../modules/advancedLogger');
const { getLanguage } = require('../modules/i18n');
const store = require('../modules/lockdownStore');
const warnStore = require('../modules/warnStore');

const sendModLog = (guild, embed, client) => sendCategoryLog(guild, 'moderation', embed, client);

module.exports = {
    data: new SlashCommandBuilder()
        .setName('moderation')
        .setDescription('Suite complète d\'outils de modération et sanctions disciplinaires')
        .setDescriptionLocalizations({
            'en-US': 'Complete moderation tools and disciplinary sanctions suite',
            'en-GB': 'Complete moderation tools and disciplinary sanctions suite'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)

        // --- 1. BAN ---
        .addSubcommand(sub =>
            sub.setName('ban')
                .setDescription('Bannir définitivement un membre du serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Permanently ban a member from the server',
                    'en-GB': 'Permanently ban a member from the server'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à bannir')
                        .setDescriptionLocalizations({
                            'en-US': 'Member to ban',
                            'en-GB': 'Member to ban'
                        })
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('raison')
                        .setDescription('Raison de la sanction')
                        .setDescriptionLocalizations({
                            'en-US': 'Reason for the sanction',
                            'en-GB': 'Reason for the sanction'
                        })
                        .setRequired(false)))

        // --- 2. KICK ---
        .addSubcommand(sub =>
            sub.setName('kick')
                .setDescription('Expulser immédiatement un membre du serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Immediately kick a member from the server',
                    'en-GB': 'Immediately kick a member from the server'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à expulser')
                        .setDescriptionLocalizations({
                            'en-US': 'Member to kick',
                            'en-GB': 'Member to kick'
                        })
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('raison')
                        .setDescription('Raison de la sanction')
                        .setDescriptionLocalizations({
                            'en-US': 'Reason for the sanction',
                            'en-GB': 'Reason for the sanction'
                        })
                        .setRequired(false)))

        // --- 3. MUTE ---
        .addSubcommand(sub =>
            sub.setName('mute')
                .setDescription('Mettre temporairement un membre en sourdine (Timeout)')
                .setDescriptionLocalizations({
                    'en-US': 'Temporarily timeout a member',
                    'en-GB': 'Temporarily timeout a member'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à sanctionner')
                        .setDescriptionLocalizations({
                            'en-US': 'Member to timeout',
                            'en-GB': 'Member to timeout'
                        })
                        .setRequired(true))
                .addIntegerOption(opt =>
                    opt.setName('duree')
                        .setDescription('Durée de la mise en sourdine')
                        .setDescriptionLocalizations({
                            'en-US': 'Duration of the timeout',
                            'en-GB': 'Duration of the timeout'
                        })
                        .setRequired(true)
                        .addChoices(
                            { name: '1 minute', value: 1 },
                            { name: '5 minutes', value: 5 },
                            { name: '10 minutes', value: 10 },
                            { name: '1 heure / 1 hour', value: 60 },
                            { name: '1 jour / 1 day', value: 1440 },
                            { name: '1 semaine / 1 week', value: 10080 }
                        ))
                .addStringOption(opt =>
                    opt.setName('raison')
                        .setDescription('Raison de la sanction')
                        .setDescriptionLocalizations({
                            'en-US': 'Reason for the sanction',
                            'en-GB': 'Reason for the sanction'
                        })
                        .setRequired(false)))

        // --- 4. UNMUTE ---
        .addSubcommand(sub =>
            sub.setName('unmute')
                .setDescription('Rétablir la parole d\'un membre sanctionné')
                .setDescriptionLocalizations({
                    'en-US': 'Remove timeout from a sanctioned member',
                    'en-GB': 'Remove timeout from a sanctioned member'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à rétablir')
                        .setDescriptionLocalizations({
                            'en-US': 'Member to unmute',
                            'en-GB': 'Member to unmute'
                        })
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('raison')
                        .setDescription('Raison de la levée')
                        .setDescriptionLocalizations({
                            'en-US': 'Reason for lifting the timeout',
                            'en-GB': 'Reason for lifting the timeout'
                        })
                        .setRequired(false)))

        // --- 5. WARN ---
        .addSubcommand(sub =>
            sub.setName('warn')
                .setDescription('Délivrer un avertissement officiel à un membre')
                .setDescriptionLocalizations({
                    'en-US': 'Issue an official disciplinary warning to a member',
                    'en-GB': 'Issue an official disciplinary warning to a member'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à avertir')
                        .setDescriptionLocalizations({
                            'en-US': 'Member to warn',
                            'en-GB': 'Member to warn'
                        })
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('raison')
                        .setDescription('Raison de l\'avertissement')
                        .setDescriptionLocalizations({
                            'en-US': 'Reason for the warning',
                            'en-GB': 'Reason for the warning'
                        })
                        .setRequired(false)))

        // --- 6. WARNS (LIST) ---
        .addSubcommand(sub =>
            sub.setName('warns')
                .setDescription('Consulter l\'historique des avertissements d\'un membre')
                .setDescriptionLocalizations({
                    'en-US': 'View disciplinary warning history for a member',
                    'en-GB': 'View disciplinary warning history for a member'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre concerné')
                        .setDescriptionLocalizations({
                            'en-US': 'Target member to inspect',
                            'en-GB': 'Target member to inspect'
                        })
                        .setRequired(true)))

        // --- 7. CLEARWARNS ---
        .addSubcommand(sub =>
            sub.setName('clearwarns')
                .setDescription('Réinitialiser tous les avertissements d\'un membre')
                .setDescriptionLocalizations({
                    'en-US': 'Clear all disciplinary warnings for a member',
                    'en-GB': 'Clear all disciplinary warnings for a member'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre concerné')
                        .setDescriptionLocalizations({
                            'en-US': 'Target member to clear warnings from',
                            'en-GB': 'Target member to clear warnings from'
                        })
                        .setRequired(true)))

        // --- 8. PURGE ---
        .addSubcommand(sub =>
            sub.setName('purge')
                .setDescription('Supprimer rapidement des messages récents (1 à 100)')
                .setDescriptionLocalizations({
                    'en-US': 'Bulk delete recent messages (1 to 100)',
                    'en-GB': 'Bulk delete recent messages (1 to 100)'
                })
                .addIntegerOption(opt =>
                    opt.setName('nombre')
                        .setDescription('Nombre de messages à supprimer (1-100)')
                        .setDescriptionLocalizations({
                            'en-US': 'Number of messages to delete (1-100)',
                            'en-GB': 'Number of messages to delete (1-100)'
                        })
                        .setRequired(true)
                        .setMinValue(1)
                        .setMaxValue(100))
                .addUserOption(opt =>
                    opt.setName('utilisateur')
                        .setDescription('Filtrer les messages par utilisateur')
                        .setDescriptionLocalizations({
                            'en-US': 'Filter messages by specific user',
                            'en-GB': 'Filter messages by specific user'
                        })
                        .setRequired(false)))

        // --- 9. LOCKDOWN ---
        .addSubcommand(sub =>
            sub.setName('lockdown')
                .setDescription('Verrouiller tous les salons textuels en urgence')
                .setDescriptionLocalizations({
                    'en-US': 'Emergency lock all text channels',
                    'en-GB': 'Emergency lock all text channels'
                })
                .addStringOption(opt =>
                    opt.setName('raison')
                        .setDescription('Raison du confinement')
                        .setDescriptionLocalizations({
                            'en-US': 'Reason for emergency lockdown',
                            'en-GB': 'Reason for emergency lockdown'
                        })
                        .setRequired(false)))

        // --- 10. UNLOCK ---
        .addSubcommand(sub =>
            sub.setName('unlock')
                .setDescription('Déverrouiller les salons après un confinement')
                .setDescriptionLocalizations({
                    'en-US': 'Unlock all text channels after lockdown',
                    'en-GB': 'Unlock all text channels after lockdown'
                }))

        // --- 11. UNBAN ---
        .addSubcommand(sub =>
            sub.setName('unban')
                .setDescription('Révoquer le bannissement d\'un utilisateur par son ID')
                .setDescriptionLocalizations({
                    'en-US': 'Revoke a user ban using their Discord ID',
                    'en-GB': 'Revoke a user ban using their Discord ID'
                })
                .addStringOption(opt =>
                    opt.setName('utilisateur_id')
                        .setDescription('Identifiant Discord (ID) du membre à débannir')
                        .setDescriptionLocalizations({
                            'en-US': 'Discord ID of the user to unban',
                            'en-GB': 'Discord ID of the user to unban'
                        })
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('raison')
                        .setDescription('Raison de la levée du bannissement')
                        .setDescriptionLocalizations({
                            'en-US': 'Reason for revoking the ban',
                            'en-GB': 'Reason for revoking the ban'
                        })
                        .setRequired(false)))

        // --- 12. SLOWMODE ---
        .addSubcommand(sub =>
            sub.setName('slowmode')
                .setDescription('Configurer le mode lent (délai entre les messages)')
                .setDescriptionLocalizations({
                    'en-US': 'Configure slowmode delay between messages',
                    'en-GB': 'Configure slowmode delay between messages'
                })
                .addIntegerOption(opt =>
                    opt.setName('secondes')
                        .setDescription('Délai entre chaque message en secondes (0 pour désactiver)')
                        .setDescriptionLocalizations({
                            'en-US': 'Cooldown delay in seconds (0 to disable)',
                            'en-GB': 'Cooldown delay in seconds (0 to disable)'
                        })
                        .setRequired(true)
                        .setMinValue(0)
                        .setMaxValue(21600))
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon concerné (salon actuel par défaut)')
                        .setDescriptionLocalizations({
                            'en-US': 'Target channel (default: current channel)',
                            'en-GB': 'Target channel (default: current channel)'
                        })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(false)))

        // --- 13. RENEW ---
        .addSubcommand(sub =>
            sub.setName('renew')
                .setDescription('Recréer proprement un salon textuel à l\'identique')
                .setDescriptionLocalizations({
                    'en-US': 'Cleanly re-create a text channel to reset messages',
                    'en-GB': 'Cleanly re-create a text channel to reset messages'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon à recréer (salon actuel par défaut)')
                        .setDescriptionLocalizations({
                            'en-US': 'Channel to clone and purge (default: current)',
                            'en-GB': 'Channel to clone and purge (default: current)'
                        })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(false)))

        // --- 14. WHOIS ---
        .addSubcommand(sub =>
            sub.setName('whois')
                .setDescription('Inspecter le profil, les permissions et la sécurité d\'un membre')
                .setDescriptionLocalizations({
                    'en-US': 'Inspect profile, permissions and security stats of a member',
                    'en-GB': 'Inspect profile, permissions and security stats of a member'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre à analyser')
                        .setDescriptionLocalizations({
                            'en-US': 'Target member to inspect',
                            'en-GB': 'Target member to inspect'
                        })
                        .setRequired(true)))

        // --- 15. LOCK (SINGLE CHANNEL) ---
        .addSubcommand(sub =>
            sub.setName('lock')
                .setDescription('Verrouiller un salon textuel précis (empêche @everyone d\'écrire)')
                .setDescriptionLocalizations({
                    'en-US': 'Lock a specific text channel (blocks @everyone from sending messages)',
                    'en-GB': 'Lock a specific text channel (blocks @everyone from sending messages)'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon à verrouiller (salon actuel par défaut)')
                        .setDescriptionLocalizations({
                            'en-US': 'Channel to lock (default: current)',
                            'en-GB': 'Channel to lock (default: current)'
                        })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(false))
                .addStringOption(opt =>
                    opt.setName('raison')
                        .setDescription('Raison du verrouillage')
                        .setDescriptionLocalizations({
                            'en-US': 'Reason for locking this channel',
                            'en-GB': 'Reason for locking this channel'
                        })
                        .setRequired(false)))

        // --- 16. UNLOCK-CHANNEL (SINGLE CHANNEL) ---
        .addSubcommand(sub =>
            sub.setName('unlock-channel')
                .setDescription('Déverrouiller un salon textuel précis')
                .setDescriptionLocalizations({
                    'en-US': 'Unlock a specific text channel',
                    'en-GB': 'Unlock a specific text channel'
                })
                .addChannelOption(opt =>
                    opt.setName('salon')
                        .setDescription('Salon à déverrouiller (salon actuel par défaut)')
                        .setDescriptionLocalizations({
                            'en-US': 'Channel to unlock (default: current)',
                            'en-GB': 'Channel to unlock (default: current)'
                        })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(false))),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const executor = interaction.member;
        const isEn = getLanguage(guild.id) === 'en';
        const defaultReason = isEn ? 'No reason specified' : 'Aucune raison spécifiée';

        // ==========================================
        // 🔨 1. BAN
        // ==========================================
        if (sub === 'ban') {
            if (!executor.permissions.has(PermissionFlagsBits.BanMembers)) {
                return interaction.reply({ content: isEn ? "❌ You don't have permission to ban members." : "❌ Tu n'as pas la permission de bannir des membres.", ephemeral: true });
            }

            const targetUser = interaction.options.getUser('membre');
            const reason = interaction.options.getString('raison') || defaultReason;

            if (targetUser.id === interaction.user.id) return interaction.reply({ content: isEn ? "❌ You cannot ban yourself." : "❌ Tu ne peux pas te bannir toi-même.", ephemeral: true });
            if (targetUser.id === client.user.id) return interaction.reply({ content: isEn ? "❌ I cannot ban myself." : "❌ Je ne peux pas me bannir moi-même.", ephemeral: true });
            if (targetUser.id === guild.ownerId) return interaction.reply({ content: isEn ? "❌ Cannot ban the server owner." : "❌ Impossible de bannir le propriétaire du serveur.", ephemeral: true });

            const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
            if (targetMember) {
                if (executor.id !== guild.ownerId && targetMember.roles.highest.position >= executor.roles.highest.position) {
                    return interaction.reply({ content: isEn ? "❌ This member has a role higher than or equal to yours." : "❌ Ce membre a un rôle supérieur ou égal au tien.", ephemeral: true });
                }
                if (!targetMember.bannable) {
                    return interaction.reply({ content: isEn ? "❌ I lack sufficient permissions to ban this member." : "❌ Le bot n'a pas les permissions suffisantes pour bannir ce membre.", ephemeral: true });
                }

                const dmEmbed = new EmbedBuilder()
                    .setColor(0xe74c3c)
                    .setTitle(isEn ? `🔨 You have been banned from ${guild.name}` : `🔨 Tu as été banni de ${guild.name}`)
                    .addFields(
                        { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: interaction.user.tag, inline: true },
                        { name: isEn ? "📝 Reason" : "📝 Raison", value: reason, inline: true }
                    )
                    .setTimestamp();
                await targetMember.send({ embeds: [dmEmbed] }).catch(() => {});
            }

            await guild.members.ban(targetUser.id, { deleteMessageSeconds: 3600, reason: `[By ${interaction.user.tag}] ${reason}` });

            const successEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "🔨 Member Banned" : "🔨 Membre Banni")
                .setDescription(
                    isEn
                        ? `**${targetUser.tag}** (\`${targetUser.id}\`) has been permanently banned.`
                        : `**${targetUser.tag}** (\`${targetUser.id}\`) a été banni définitivement.`
                )
                .addFields({ name: isEn ? "📝 Reason" : "📝 Raison", value: reason })
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed], ephemeral: true });

            const logEmbed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle(isEn ? "🔨 Moderation: Ban" : "🔨 Modération : Bannissement")
                .addFields(
                    { name: isEn ? "👤 Target" : "👤 Cible", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
                    { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                    { name: isEn ? "📝 Reason" : "📝 Raison", value: reason, inline: false }
                )
                .setThumbnail(targetUser.displayAvatarURL())
                .setTimestamp();

            return sendModLog(guild, logEmbed, client);
        }

        // ==========================================
        // 👢 2. KICK
        // ==========================================
        if (sub === 'kick') {
            if (!executor.permissions.has(PermissionFlagsBits.KickMembers)) {
                return interaction.reply({ content: isEn ? "❌ You don't have permission to kick members." : "❌ Tu n'as pas la permission d'expulser des membres.", ephemeral: true });
            }

            const targetUser = interaction.options.getUser('membre');
            const reason = interaction.options.getString('raison') || defaultReason;

            if (targetUser.id === interaction.user.id) return interaction.reply({ content: isEn ? "❌ You cannot kick yourself." : "❌ Tu ne peux pas t'expulser toi-même.", ephemeral: true });
            if (targetUser.id === guild.ownerId) return interaction.reply({ content: isEn ? "❌ Cannot kick the server owner." : "❌ Impossible d'expulser le propriétaire.", ephemeral: true });

            const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
            if (!targetMember) return interaction.reply({ content: isEn ? "❌ This user is not on the server." : "❌ Ce membre n'est pas sur le serveur.", ephemeral: true });

            if (executor.id !== guild.ownerId && targetMember.roles.highest.position >= executor.roles.highest.position) {
                return interaction.reply({ content: isEn ? "❌ This member has a role higher than or equal to yours." : "❌ Ce membre a un rôle supérieur ou égal au tien.", ephemeral: true });
            }
            if (!targetMember.kickable) {
                return interaction.reply({ content: isEn ? "❌ I lack permissions to kick this member." : "❌ Permissions insuffisantes pour expulser ce membre.", ephemeral: true });
            }

            const dmEmbed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle(isEn ? `👢 You have been kicked from ${guild.name}` : `👢 Tu as été expulsé de ${guild.name}`)
                .addFields(
                    { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: interaction.user.tag, inline: true },
                    { name: isEn ? "📝 Reason" : "📝 Raison", value: reason, inline: true }
                )
                .setTimestamp();
            await targetMember.send({ embeds: [dmEmbed] }).catch(() => {});

            await targetMember.kick(`[By ${interaction.user.tag}] ${reason}`);

            const successEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "👢 Member Kicked" : "👢 Membre Expulsé")
                .setDescription(
                    isEn
                        ? `**${targetUser.tag}** has been kicked from the server.`
                        : `**${targetUser.tag}** a été expulsé avec succès.`
                )
                .addFields({ name: isEn ? "📝 Reason" : "📝 Raison", value: reason })
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed], ephemeral: true });

            const logEmbed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle(isEn ? "👢 Moderation: Kick" : "👢 Modération : Expulsion")
                .addFields(
                    { name: isEn ? "👤 Target" : "👤 Cible", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
                    { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                    { name: isEn ? "📝 Reason" : "📝 Raison", value: reason, inline: false }
                )
                .setThumbnail(targetUser.displayAvatarURL())
                .setTimestamp();

            return sendModLog(guild, logEmbed, client);
        }

        // ==========================================
        // 🔇 3. MUTE
        // ==========================================
        if (sub === 'mute') {
            const targetUser = interaction.options.getUser('membre');
            const minutes = interaction.options.getInteger('duree');
            const reason = interaction.options.getString('raison') || defaultReason;

            const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
            if (!targetMember) return interaction.reply({ content: isEn ? "❌ Member not found." : "❌ Membre introuvable.", ephemeral: true });

            if (executor.id !== guild.ownerId && targetMember.roles.highest.position >= executor.roles.highest.position) {
                return interaction.reply({ content: isEn ? "❌ This member has a role higher than or equal to yours." : "❌ Ce membre a un rôle supérieur ou égal au tien.", ephemeral: true });
            }
            if (!targetMember.moderatable) {
                return interaction.reply({ content: isEn ? "❌ Cannot timeout this member." : "❌ Impossible de mettre ce membre en sourdine.", ephemeral: true });
            }

            await targetMember.timeout(minutes * 60 * 1000, `[By ${interaction.user.tag}] ${reason}`);

            const successEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "🔇 Member Timed Out" : "🔇 Membre Mis en Sourdine")
                .setDescription(
                    isEn
                        ? `**${targetUser.tag}** has been timed out for **${minutes} minute(s)**.`
                        : `**${targetUser.tag}** a été mis en sourdine pendant **${minutes} minute(s)**.`
                )
                .addFields({ name: isEn ? "📝 Reason" : "📝 Raison", value: reason })
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed], ephemeral: true });

            const logEmbed = new EmbedBuilder()
                .setColor(0xf1c40f)
                .setTitle(isEn ? "🔇 Moderation: Timeout" : "🔇 Modération : Timeout / Mute")
                .addFields(
                    { name: isEn ? "👤 Target" : "👤 Cible", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
                    { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                    { name: isEn ? "⏱️ Duration" : "⏱️ Durée", value: `${minutes} min`, inline: true },
                    { name: isEn ? "📝 Reason" : "📝 Raison", value: reason, inline: false }
                )
                .setTimestamp();

            return sendModLog(guild, logEmbed, client);
        }

        // ==========================================
        // 🔊 4. UNMUTE
        // ==========================================
        if (sub === 'unmute') {
            const targetUser = interaction.options.getUser('membre');
            const reason = interaction.options.getString('raison') || (isEn ? 'Timeout lifted' : 'Sanction levée');

            const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
            if (!targetMember) return interaction.reply({ content: isEn ? "❌ Member not found." : "❌ Membre introuvable.", ephemeral: true });

            if (!targetMember.communicationDisabledUntilTimestamp || targetMember.communicationDisabledUntilTimestamp < Date.now()) {
                return interaction.reply({ content: isEn ? "⚠️ This member is not currently timed out." : "⚠️ Ce membre n'est actuellement pas mute.", ephemeral: true });
            }

            await targetMember.timeout(null, `[By ${interaction.user.tag}] ${reason}`);

            const successEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "🔊 Timeout Removed" : "🔊 Sourdine Levée")
                .setDescription(
                    isEn
                        ? `**${targetUser.tag}** can now speak again.`
                        : `La parole a été rendue à **${targetUser.tag}**.`
                )
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed], ephemeral: true });

            const logEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "🔊 Moderation: Unmute" : "🔊 Modération : Unmute")
                .addFields(
                    { name: isEn ? "👤 Target" : "👤 Cible", value: `${targetUser.tag}`, inline: true },
                    { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: `${interaction.user.tag}`, inline: true }
                )
                .setTimestamp();

            return sendModLog(guild, logEmbed, client);
        }

        // ==========================================
        // ⚠️ 5. WARN (Synchronisé avec config.warnTiers)
        // ==========================================
        if (sub === 'warn') {
            const targetUser = interaction.options.getUser('membre');
            const reason = interaction.options.getString('raison') || defaultReason;
            const member = await guild.members.fetch(targetUser.id).catch(() => null);

            if (targetUser.id === interaction.user.id) return interaction.reply({ content: isEn ? "❌ You cannot warn yourself." : "❌ Auto-warn interdit.", ephemeral: true });
            if (member && member.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({ content: isEn ? "❌ Cannot warn a server Administrator." : "❌ Impossible d'avertir un administrateur.", ephemeral: true });
            }

            const warns = warnStore.addWarn(guild.id, targetUser.id, reason, interaction.user.tag);
            const count = warns.length;
            const autoAction = member
                ? await applyWarnEscalation(member, count, reason)
                : (isEn ? "Warning recorded" : "Avertissement enregistré");

            const dmEmbed = new EmbedBuilder()
                .setColor(0xf39c12)
                .setTitle(isEn ? `⚠️ Warning received on ${guild.name}` : `⚠️ Avertissement reçu sur ${guild.name}`)
                .addFields(
                    { name: isEn ? "📝 Reason" : "📝 Raison", value: reason },
                    { name: isEn ? "📊 Total warnings" : "📊 Total avertissements", value: `${count}` }
                )
                .setTimestamp();
            await targetUser.send({ embeds: [dmEmbed] }).catch(() => {});

            const successEmbed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle(isEn ? "⚠️ Warning Recorded" : "⚠️ Avertissement Enregistré")
                .setDescription(
                    isEn
                        ? `**${targetUser.tag}** received an official warning.`
                        : `**${targetUser.tag}** a reçu un avertissement officiel.`
                )
                .addFields(
                    { name: isEn ? "📝 Reason" : "📝 Raison", value: reason, inline: true },
                    { name: isEn ? "📊 Total" : "📊 Total", value: `${count} warn(s)`, inline: true },
                    { name: isEn ? "⚙️ Escalation Action" : "⚙️ Sanction automatique", value: autoAction, inline: false }
                )
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed], ephemeral: true });

            const logEmbed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle(isEn ? "⚠️ Moderation: Warn" : "⚠️ Modération : Warn")
                .addFields(
                    { name: isEn ? "👤 Target" : "👤 Cible", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
                    { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                    { name: isEn ? "📝 Reason" : "📝 Raison", value: reason, inline: false },
                    { name: isEn ? "📊 Total" : "📊 Total", value: `${count}`, inline: true },
                    { name: isEn ? "⚙️ Auto Action" : "⚙️ Action auto", value: autoAction, inline: true }
                )
                .setTimestamp();

            return sendModLog(guild, logEmbed, client);
        }

        // ==========================================
        // 📋 6. WARNS (LIST)
        // ==========================================
        if (sub === 'warns') {
            const targetUser = interaction.options.getUser('membre');
            const list = warnStore.getWarns(guild.id, targetUser.id);

            if (list.length === 0) {
                return interaction.reply({
                    content: isEn ? `ℹ️ **${targetUser.tag}** has no warnings.` : `ℹ️ **${targetUser.tag}** n'a aucun avertissement.`,
                    ephemeral: true
                });
            }

            const embed = new EmbedBuilder()
                .setColor(0xf39c12)
                .setTitle(isEn ? `📋 Warnings for ${targetUser.tag}` : `📋 Avertissements de ${targetUser.tag}`)
                .setDescription(isEn ? `Total: **${list.length}** warning(s)` : `Total : **${list.length}** avertissement(s)`)
                .setThumbnail(targetUser.displayAvatarURL())
                .setTimestamp();

            const startIdx = Math.max(0, list.length - 10);
            list.slice(-10).forEach((w, i) => {
                const modTag = w.moderator && typeof w.moderator === 'string' && (w.moderator.startsWith('<@') || isNaN(w.moderator))
                    ? w.moderator
                    : `<@${w.moderator}>`;
                const dateStr = new Date(w.date).toLocaleDateString(isEn ? 'en-US' : 'fr-FR');
                embed.addFields({
                    name: `#${startIdx + i + 1} • ${dateStr}`,
                    value: isEn
                        ? `📝 **Reason:** ${w.reason}\n👮 **Moderator:** ${modTag}`
                        : `📝 **Raison :** ${w.reason}\n👮 **Modérateur :** ${modTag}`
                });
            });

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        // ==========================================
        // 🧹 7. CLEARWARNS
        // ==========================================
        if (sub === 'clearwarns') {
            const targetUser = interaction.options.getUser('membre');
            const count = warnStore.getWarns(guild.id, targetUser.id).length;
            warnStore.clearWarns(guild.id, targetUser.id);

            const embed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "🧹 Warnings Cleared" : "🧹 Avertissements Effacés")
                .setDescription(
                    isEn
                        ? `Cleared **${count}** warning(s) for **${targetUser.tag}**.`
                        : `**${count}** avertissement(s) de **${targetUser.tag}** ont été supprimés.`
                )
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        // ==========================================
        // 🧹 8. PURGE
        // ==========================================
        if (sub === 'purge') {
            if (!executor.permissions.has(PermissionFlagsBits.ManageMessages)) {
                return interaction.reply({ content: isEn ? "❌ You don't have permission to manage messages." : "❌ Tu n'as pas la permission de gérer les messages.", ephemeral: true });
            }

            const amount = interaction.options.getInteger('nombre');
            const filterUser = interaction.options.getUser('utilisateur');
            const channel = interaction.channel;

            await interaction.deferReply({ ephemeral: true });

            const messages = await channel.messages.fetch({ limit: 100 });
            const twoWeeksAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
            let targetMessages = messages.filter(m => m.createdTimestamp > twoWeeksAgo);

            if (filterUser) {
                targetMessages = targetMessages.filter(m => m.author.id === filterUser.id);
            }

            const toDelete = Array.from(targetMessages.values()).slice(0, amount);
            if (toDelete.length === 0) {
                return interaction.editReply({
                    content: isEn ? "⚠️ No recent messages (< 14 days) found to delete." : "⚠️ Aucun message récent (< 14 jours) à supprimer."
                });
            }

            const deleted = await channel.bulkDelete(toDelete, true);

            const embed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "🧹 Purge Completed" : "🧹 Nettoyage Effectué")
                .setDescription(
                    isEn
                        ? `Successfully deleted **${deleted.size} message(s)**.`
                        : `**${deleted.size} message(s)** supprimés avec succès.`
                )
                .setTimestamp();

            await interaction.editReply({ embeds: [embed] });

            const logEmbed = new EmbedBuilder()
                .setColor(0x3498db)
                .setTitle(isEn ? "🧹 Moderation: Purge" : "🧹 Modération : Purge")
                .addFields(
                    { name: isEn ? "📍 Channel" : "📍 Salon", value: `<#${channel.id}>`, inline: true },
                    { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                    { name: isEn ? "🗑️ Deleted" : "🗑️ Messages supprimés", value: `${deleted.size}`, inline: true }
                )
                .setTimestamp();

            return sendModLog(guild, logEmbed, client);
        }

        // ==========================================
        // 🔒 9. LOCKDOWN (Sauvegarde des permissions d'origine)
        // ==========================================
        if (sub === 'lockdown') {
            if (!executor.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({ content: isEn ? "❌ Only Administrators can trigger server lockdown." : "❌ Seuls les administrateurs peuvent déclencher le lockdown.", ephemeral: true });
            }

            await interaction.deferReply({ ephemeral: true });
            const reason = interaction.options.getString('raison') || (isEn ? "Emergency security measure" : "Mesure de sécurité");
            const res = await store.lockGuild(guild);

            if (res.alreadyLocked) {
                return interaction.editReply({ content: isEn ? "⚠️ Server lockdown is already active." : "⚠️ Un confinement est déjà actif." });
            }

            const alertEmbed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle(isEn ? "🚨 SERVER EMERGENCY LOCKDOWN 🚨" : "🚨 CONFINEMENT DU SERVEUR (LOCKDOWN) 🚨")
                .setDescription(
                    isEn
                        ? "Sending messages has been temporarily suspended for server security."
                        : "L'envoi de messages est temporairement suspendu pour la sécurité du serveur."
                )
                .addFields({ name: isEn ? "📝 Reason" : "📝 Raison", value: reason })
                .setTimestamp();

            const sysCh = guild.systemChannel || guild.channels.cache.find(c => c.type === ChannelType.GuildText);
            if (sysCh) await sysCh.send({ embeds: [alertEmbed] }).catch(() => {});

            await interaction.editReply({
                content: isEn ? `🔒 **${res.count} channels** locked (original permissions safely backed up).` : `🔒 **${res.count} salons** verrouillés (permissions d'origine sauvegardées).`
            });

            const logEmbed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle(isEn ? "🚨 Admin Alert: Lockdown Activated" : "🚨 Alerte Admin : Lockdown Déclenché")
                .addFields(
                    { name: "👮 Admin", value: `${interaction.user.tag}`, inline: true },
                    { name: isEn ? "🔒 Channels" : "🔒 Salons", value: `${res.count}`, inline: true },
                    { name: isEn ? "📝 Reason" : "📝 Raison", value: reason, inline: false }
                )
                .setTimestamp();

            return sendModLog(guild, logEmbed, client);
        }

        // ==========================================
        // 🔓 10. UNLOCK (Restauration fidèle des permissions)
        // ==========================================
        if (sub === 'unlock') {
            if (!executor.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({ content: isEn ? "❌ Only Administrators can lift server lockdown." : "❌ Seuls les administrateurs peuvent lever le lockdown.", ephemeral: true });
            }

            await interaction.deferReply({ ephemeral: true });
            const res = await store.unlockGuild(guild);

            if (!res.wasLocked) {
                return interaction.editReply({ content: isEn ? "⚠️ No lockdown is currently active on this server." : "⚠️ Aucun confinement actif sur ce serveur." });
            }

            const liftEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "✅ SERVER LOCKDOWN LIFTED ✅" : "✅ CONFINEMENT TERMINÉ (UNLOCK) ✅")
                .setDescription(
                    isEn
                        ? "The server has been unlocked and original channel permissions have been restored."
                        : "Le serveur a été déverrouillé et les permissions d'origine des salons ont été restaurées."
                )
                .setTimestamp();

            const sysCh = guild.systemChannel || guild.channels.cache.find(c => c.type === ChannelType.GuildText);
            if (sysCh) await sysCh.send({ embeds: [liftEmbed] }).catch(() => {});

            await interaction.editReply({
                content: isEn ? `🔓 **${res.count} channels** unlocked and restored.` : `🔓 **${res.count} salons** déverrouillés et restaurés.`
            });

            const logEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "🔓 Admin Alert: Lockdown Lifted" : "🔓 Alerte Admin : Lockdown Levé")
                .addFields(
                    { name: "👮 Admin", value: `${interaction.user.tag}`, inline: true },
                    { name: isEn ? "🔓 Channels" : "🔓 Salons", value: `${res.count}`, inline: true }
                )
                .setTimestamp();

            return sendModLog(guild, logEmbed, client);
        }

        // ==========================================
        // 🔓 11. UNBAN (Validation ID + Fetch direct ciblé)
        // ==========================================
        if (sub === 'unban') {
            if (!executor.permissions.has(PermissionFlagsBits.BanMembers)) {
                return interaction.reply({ content: isEn ? "❌ You don't have permission to unban members." : "❌ Tu n'as pas la permission de débannir des membres.", ephemeral: true });
            }

            const userId = interaction.options.getString('utilisateur_id').replace(/[<@!>]/g, '').trim();
            const reason = interaction.options.getString('raison') || defaultReason;

            if (!/^\d{17,20}$/.test(userId)) {
                return interaction.reply({
                    content: isEn ? "❌ Invalid Discord user ID format (must be 17–20 digits)." : "❌ Identifiant Discord invalide (doit contenir 17 à 20 chiffres).",
                    ephemeral: true
                });
            }

            try {
                const bannedUser = await guild.bans.fetch(userId).catch(() => null);
                if (!bannedUser) {
                    return interaction.reply({
                        content: isEn ? `⚠️ No banned user found with ID \`${userId}\`.` : `⚠️ Aucun membre banni trouvé avec l'identifiant \`${userId}\`.`,
                        ephemeral: true
                    });
                }

                await guild.bans.remove(userId, `[By ${interaction.user.tag}] ${reason}`);

                const successEmbed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle(isEn ? "✅ User Unbanned" : "✅ Utilisateur Débanni")
                    .setDescription(
                        isEn
                            ? `**${bannedUser.user.tag}** (\`${userId}\`) has been unbanned.`
                            : `**${bannedUser.user.tag}** (\`${userId}\`) a été débanni avec succès.`
                    )
                    .addFields({ name: isEn ? "📝 Reason" : "📝 Raison", value: reason })
                    .setTimestamp();

                await interaction.reply({ embeds: [successEmbed] });

                const logEmbed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle(isEn ? "🔓 Moderation: Unban" : "🔓 Modération : Débannissement")
                    .addFields(
                        { name: isEn ? "👤 Target" : "👤 Cible", value: `${bannedUser.user.tag} (\`${userId}\`)`, inline: true },
                        { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                        { name: isEn ? "📝 Reason" : "📝 Raison", value: reason, inline: false }
                    )
                    .setTimestamp();

                return sendModLog(guild, logEmbed, client);

            } catch (err) {
                console.error("Erreur unban:", err.message);
                return interaction.reply({ content: isEn ? `❌ Error while unbanning: ${err.message}` : `❌ Erreur lors du débannissement : ${err.message}`, ephemeral: true });
            }
        }

        // ==========================================
        // ⏳ 12. SLOWMODE
        // ==========================================
        if (sub === 'slowmode') {
            if (!executor.permissions.has(PermissionFlagsBits.ManageChannels)) {
                return interaction.reply({ content: isEn ? "❌ You don't have permission to manage channels." : "❌ Tu n'as pas la permission de gérer les salons.", ephemeral: true });
            }

            const seconds = interaction.options.getInteger('secondes');
            const targetChannel = interaction.options.getChannel('salon') || interaction.channel;

            try {
                await targetChannel.setRateLimitPerUser(seconds, `[By ${interaction.user.tag}] Slowmode updated`);

                const state = seconds === 0
                    ? (isEn ? "disabled" : "désactivé")
                    : (isEn ? `set to **${seconds} second(s)**` : `défini à **${seconds} seconde(s)**`);

                const embed = new EmbedBuilder()
                    .setColor(seconds === 0 ? 0x2ecc71 : 0x3498db)
                    .setTitle(isEn ? "⏱️ Slowmode Updated" : "⏱️ Mode Lent Modifié")
                    .setDescription(
                        isEn
                            ? `Slowmode in ${targetChannel} has been ${state}.`
                            : `Le mode lent de ${targetChannel} a été ${state}.`
                    )
                    .setFooter({ text: `${isEn ? 'Moderator' : 'Modérateur'} : ${interaction.user.tag}` })
                    .setTimestamp();

                await interaction.reply({ embeds: [embed] });

                const logEmbed = new EmbedBuilder()
                    .setColor(0x3498db)
                    .setTitle(isEn ? "⏱️ Moderation: Slowmode" : "⏱️ Modération : Slowmode")
                    .addFields(
                        { name: isEn ? "📍 Channel" : "📍 Salon", value: `${targetChannel}`, inline: true },
                        { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                        { name: isEn ? "⏳ Delay" : "⏳ Délai", value: `${seconds}s`, inline: true }
                    )
                    .setTimestamp();

                return sendModLog(guild, logEmbed, client);

            } catch (err) {
                return interaction.reply({ content: isEn ? `❌ Failed to update slowmode: ${err.message}` : `❌ Impossible de modifier le slowmode : ${err.message}`, ephemeral: true });
            }
        }

        // ==========================================
        // 🔄 13. RENEW (RECREATE CHANNEL)
        // ==========================================
        if (sub === 'renew') {
            if (!executor.permissions.has(PermissionFlagsBits.ManageChannels)) {
                return interaction.reply({ content: isEn ? "❌ You don't have permission to manage channels." : "❌ Tu n'as pas la permission de gérer les salons.", ephemeral: true });
            }

            const targetChannel = interaction.options.getChannel('salon') || interaction.channel;

            try {
                await interaction.reply({
                    content: isEn ? "⏳ Renewing channel..." : "⏳ Renouvellement du salon en cours...",
                    ephemeral: true
                });

                const pos = targetChannel.position;
                const newChannel = await targetChannel.clone({
                    name: targetChannel.name,
                    reason: `Channel renewed by ${interaction.user.tag}`
                });

                await newChannel.setPosition(pos).catch(() => {});
                await targetChannel.delete(`Renewed by ${interaction.user.tag}`).catch(() => {});

                const renewEmbed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle(isEn ? "✨ Channel Renewed" : "✨ Salon Renouvelé")
                    .setDescription(
                        isEn
                            ? `This channel was cleanly recreated by **${interaction.user.tag}**.\nMessage history was purged while preserving original permissions and layout.`
                            : `Ce salon a été recréé à neuf par **${interaction.user.tag}**.\nL'historique a été purgé tout en conservant les permissions et la structure d'origine.`
                    )
                    .setFooter({ text: "ShieldGuard Moderation Core" })
                    .setTimestamp();

                await newChannel.send({ embeds: [renewEmbed] });

                const logEmbed = new EmbedBuilder()
                    .setColor(0x9b59b6)
                    .setTitle(isEn ? "🔄 Channel: Full Renewal" : "🔄 Salon : Renouvellement complet")
                    .addFields(
                        { name: isEn ? "📍 Channel" : "📍 Salon", value: `${newChannel.name} (\`${newChannel.id}\`)`, inline: true },
                        { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: `${interaction.user.tag}`, inline: true }
                    )
                    .setTimestamp();

                return sendModLog(guild, logEmbed, client);

            } catch (err) {
                return interaction.followUp({ content: isEn ? `❌ Renewal failed: ${err.message}` : `❌ Échec du renouvellement : ${err.message}`, ephemeral: true }).catch(() => {});
            }
        }

        // ==========================================
        // 🔍 14. WHOIS (MEMBER INFO, WARNS & SECURITY)
        // ==========================================
        if (sub === 'whois') {
            const targetUser = interaction.options.getUser('membre');
            const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
            const userWarns = warnStore.getWarns(guild.id, targetUser.id);

            const createdStamp = Math.floor(targetUser.createdTimestamp / 1000);
            const joinedStamp = targetMember ? Math.floor(targetMember.joinedTimestamp / 1000) : null;
            const accountAgeDays = Math.floor((Date.now() - targetUser.createdTimestamp) / (1000 * 60 * 60 * 24));

            let riskStatus = isEn ? "🟢 Normal" : "🟢 Normal";
            if (accountAgeDays < 1) riskStatus = isEn ? "🔴 Account < 24h old (High Risk)" : "🔴 Compte créé il y a moins de 24h (Risque élevé)";
            else if (accountAgeDays < 7) riskStatus = isEn ? "🟡 Recent account (< 7 days)" : "🟡 Compte récent (< 7 jours)";

            const isTimedOut = targetMember?.communicationDisabledUntilTimestamp && targetMember.communicationDisabledUntilTimestamp > Date.now();
            const sanctionStatus = isTimedOut
                ? (isEn ? `🔇 Muted until <t:${Math.floor(targetMember.communicationDisabledUntilTimestamp / 1000)}:R>` : `🔇 Mute jusqu'à <t:${Math.floor(targetMember.communicationDisabledUntilTimestamp / 1000)}:R>`)
                : (isEn ? `⚠️ ${userWarns.length} warning(s)` : `⚠️ ${userWarns.length} avertissement(s)`);

            const roles = targetMember
                ? targetMember.roles.cache
                    .filter(r => r.id !== guild.id)
                    .sort((a, b) => b.position - a.position)
                    .map(r => `${r}`)
                    .slice(0, 15)
                    .join(' ') || (isEn ? "*No special roles*" : "*Aucun rôle spécial*")
                : (isEn ? "*Not on this server*" : "*Non présent sur le serveur*");

            const isStaffMember = targetMember ? (
                targetMember.permissions.has(PermissionFlagsBits.Administrator) ||
                targetMember.permissions.has(PermissionFlagsBits.ManageGuild) ||
                targetMember.permissions.has(PermissionFlagsBits.ModerateMembers)
            ) : false;

            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle(isEn ? `👤 Profile & Security: ${targetUser.tag}` : `👤 Profil & Sécurité : ${targetUser.tag}`)
                .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 256 }))
                .addFields(
                    { name: isEn ? "🆔 User ID" : "🆔 Identifiant (ID)", value: `\`${targetUser.id}\``, inline: true },
                    { name: isEn ? "🤖 Account Type" : "🤖 Type de compte", value: targetUser.bot ? (isEn ? "Bot / Application" : "Bot / Application") : (isEn ? "Human User" : "Utilisateur humain"), inline: true },
                    { name: isEn ? "🛡️ Staff Status" : "🛡️ Statut Staff", value: isStaffMember ? (isEn ? "⭐ Staff Member" : "⭐ Membre de l'équipe") : (isEn ? "Standard Member" : "Membre classique"), inline: true },
                    { name: isEn ? "📅 Account Created" : "📅 Création du compte", value: `<t:${createdStamp}:F> (<t:${createdStamp}:R>)`, inline: false },
                    { name: isEn ? "📥 Joined Server" : "📥 Arrivée sur le serveur", value: joinedStamp ? `<t:${joinedStamp}:F> (<t:${joinedStamp}:R>)` : (isEn ? "Unknown" : "Inconnu"), inline: false },
                    { name: isEn ? "🚨 Risk Analysis" : "🚨 Analyse de sécurité", value: riskStatus, inline: true },
                    { name: isEn ? "⚖️ Record" : "⚖️ Dossier", value: sanctionStatus, inline: true },
                    { name: isEn ? "👑 Highest Role" : "👑 Rôle le plus élevé", value: targetMember?.roles?.highest ? `${targetMember.roles.highest}` : (isEn ? "None" : "Aucun"), inline: true },
                    { name: `🏷️ ${isEn ? 'Roles' : 'Rôles'} (${targetMember ? Math.max(0, targetMember.roles.cache.size - 1) : 0})`, value: roles, inline: false }
                )
                .setFooter({ text: "ShieldGuard Security & Moderation" })
                .setTimestamp();

            return interaction.reply({ embeds: [embed] });
        }

        // ==========================================
        // 🔒 15. LOCK (SINGLE CHANNEL)
        // ==========================================
        if (sub === 'lock') {
            if (!executor.permissions.has(PermissionFlagsBits.ManageChannels)) {
                return interaction.reply({
                    content: isEn ? "❌ You don't have permission to manage channels." : "❌ Tu n'as pas la permission de gérer les salons.",
                    ephemeral: true
                });
            }

            const targetChannel = interaction.options.getChannel('salon') || interaction.channel;
            const reason = interaction.options.getString('raison') || defaultReason;

            await targetChannel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false }).catch(() => {});

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(isEn ? "🔒 Channel Locked" : "🔒 Salon Verrouillé")
                .setDescription(
                    isEn
                        ? `This channel has been temporarily locked by **${interaction.user.tag}**.\n📝 **Reason :** ${reason}`
                        : `Ce salon a été temporairement verrouillé par **${interaction.user.tag}**.\n📝 **Raison :** ${reason}`
                )
                .setTimestamp();

            await targetChannel.send({ embeds: [embed] }).catch(() => {});
            await interaction.reply({
                content: isEn ? `🔒 ${targetChannel} is now locked.` : `🔒 ${targetChannel} est désormais verrouillé.`,
                ephemeral: true
            });

            return sendModLog(guild, new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle(isEn ? "🔒 Moderation: Channel Locked" : "🔒 Modération : Salon Verrouillé")
                .addFields(
                    { name: isEn ? "📍 Channel" : "📍 Salon", value: `${targetChannel}`, inline: true },
                    { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: interaction.user.tag, inline: true },
                    { name: isEn ? "📝 Reason" : "📝 Raison", value: reason, inline: false }
                )
                .setTimestamp(), client);
        }

        // ==========================================
        // 🔓 16. UNLOCK-CHANNEL (SINGLE CHANNEL)
        // ==========================================
        if (sub === 'unlock-channel') {
            if (!executor.permissions.has(PermissionFlagsBits.ManageChannels)) {
                return interaction.reply({
                    content: isEn ? "❌ You don't have permission to manage channels." : "❌ Tu n'as pas la permission de gérer les salons.",
                    ephemeral: true
                });
            }

            const targetChannel = interaction.options.getChannel('salon') || interaction.channel;
            await targetChannel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null }).catch(() => {});

            const embed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "🔓 Channel Unlocked" : "🔓 Salon Déverrouillé")
                .setDescription(
                    isEn
                        ? `This channel has been unlocked by **${interaction.user.tag}**. You can chat normally again.`
                        : `Ce salon a été déverrouillé par **${interaction.user.tag}**. Vous pouvez à nouveau discuter.`
                )
                .setTimestamp();

            await targetChannel.send({ embeds: [embed] }).catch(() => {});
            await interaction.reply({
                content: isEn ? `🔓 ${targetChannel} is now unlocked.` : `🔓 ${targetChannel} est désormais déverrouillé.`,
                ephemeral: true
            });

            return sendModLog(guild, new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "🔓 Moderation: Channel Unlocked" : "🔓 Modération : Salon Déverrouillé")
                .addFields(
                    { name: isEn ? "📍 Channel" : "📍 Salon", value: `${targetChannel}`, inline: true },
                    { name: isEn ? "👮 Moderator" : "👮 Modérateur", value: interaction.user.tag, inline: true }
                )
                .setTimestamp(), client);
        }
    }
};
