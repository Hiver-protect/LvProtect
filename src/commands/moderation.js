const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder, 
    ChannelType 
} = require('discord.js');

const fs = require('fs');
const path = require('path');
const { sendSecurityLog } = require('../modules/antiraid');
const store = require('../modules/lockdownStore');
const warnStore = require('../modules/warnStore');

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
                            { name: '1 heure', value: 60 },
                            { name: '1 jour', value: 1440 },
                            { name: '1 semaine', value: 10080 }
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
                        .setRequired(true))),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const executor = interaction.member;

        // ==========================================
        // 🔨 1. BAN
        // ==========================================
        if (sub === 'ban') {
            if (!executor.permissions.has(PermissionFlagsBits.BanMembers)) {
                return interaction.reply({ content: "❌ Tu n'as pas la permission de bannir des membres.", ephemeral: true });
            }

            const targetUser = interaction.options.getUser('membre');
            const reason = interaction.options.getString('raison') || 'Aucune raison spécifiée';

            if (targetUser.id === interaction.user.id) return interaction.reply({ content: "❌ Tu ne peux pas te bannir toi-même.", ephemeral: true });
            if (targetUser.id === client.user.id) return interaction.reply({ content: "❌ Je ne peux pas me bannir moi-même.", ephemeral: true });
            if (targetUser.id === guild.ownerId) return interaction.reply({ content: "❌ Impossible de bannir le propriétaire du serveur.", ephemeral: true });

            const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
            if (targetMember) {
                if (executor.id !== guild.ownerId && targetMember.roles.highest.position >= executor.roles.highest.position) {
                    return interaction.reply({ content: "❌ Ce membre a un rôle supérieur ou égal au tien.", ephemeral: true });
                }
                if (!targetMember.bannable) {
                    return interaction.reply({ content: "❌ Le bot n'a pas les permissions suffisantes pour bannir ce membre.", ephemeral: true });
                }

                // DM
                const dmEmbed = new EmbedBuilder()
                    .setColor(0xe74c3c)
                    .setTitle(`🔨 Tu as été banni de ${guild.name}`)
                    .addFields(
                        { name: "👮 Modérateur", value: interaction.user.tag, inline: true },
                        { name: "📝 Raison", value: reason, inline: true }
                    )
                    .setTimestamp();
                await targetMember.send({ embeds: [dmEmbed] }).catch(() => {});
            }

            await guild.members.ban(targetUser.id, { reason: `[Par ${interaction.user.tag}] ${reason}` });

            const successEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("🔨 Membre Banni / Member Banned")
                .setDescription(`**${targetUser.tag}** (\`${targetUser.id}\`) a été banni avec succès / has been successfully banned.`)
                .addFields({ name: "📝 Raison / Reason", value: reason })
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed], ephemeral: true });

            const logEmbed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle("🔨 Modération : Bannissement")
                .addFields(
                    { name: "👤 Cible", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
                    { name: "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                    { name: "📝 Raison", value: reason, inline: false }
                )
                .setThumbnail(targetUser.displayAvatarURL())
                .setTimestamp();

            return sendSecurityLog(guild, logEmbed, client);
        }

        // ==========================================
        // 👢 2. KICK
        // ==========================================
        if (sub === 'kick') {
            if (!executor.permissions.has(PermissionFlagsBits.KickMembers)) {
                return interaction.reply({ content: "❌ Tu n'as pas la permission d'expulser des membres.", ephemeral: true });
            }

            const targetUser = interaction.options.getUser('membre');
            const reason = interaction.options.getString('raison') || 'Aucune raison spécifiée';

            if (targetUser.id === interaction.user.id) return interaction.reply({ content: "❌ Tu ne peux pas t'expulser toi-même.", ephemeral: true });
            if (targetUser.id === guild.ownerId) return interaction.reply({ content: "❌ Impossible d'expulser le propriétaire.", ephemeral: true });

            const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
            if (!targetMember) return interaction.reply({ content: "❌ Ce membre n'est pas sur le serveur.", ephemeral: true });

            if (executor.id !== guild.ownerId && targetMember.roles.highest.position >= executor.roles.highest.position) {
                return interaction.reply({ content: "❌ Ce membre a un rôle supérieur ou égal au tien.", ephemeral: true });
            }
            if (!targetMember.kickable) {
                return interaction.reply({ content: "❌ Permissions insuffisantes pour expulser ce membre.", ephemeral: true });
            }

            const dmEmbed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle(`👢 Tu as été expulsé de ${guild.name}`)
                .addFields(
                    { name: "👮 Modérateur", value: interaction.user.tag, inline: true },
                    { name: "📝 Raison", value: reason, inline: true }
                )
                .setTimestamp();
            await targetMember.send({ embeds: [dmEmbed] }).catch(() => {});

            await targetMember.kick(`[Par ${interaction.user.tag}] ${reason}`);

            const successEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("👢 Membre Expulsé / Member Kicked")
                .setDescription(`**${targetUser.tag}** a été expulsé avec succès / has been successfully kicked.`)
                .addFields({ name: "📝 Raison / Reason", value: reason })
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed], ephemeral: true });

            const logEmbed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle("👢 Modération : Expulsion")
                .addFields(
                    { name: "👤 Cible", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
                    { name: "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                    { name: "📝 Raison", value: reason, inline: false }
                )
                .setThumbnail(targetUser.displayAvatarURL())
                .setTimestamp();

            return sendSecurityLog(guild, logEmbed, client);
        }

        // ==========================================
        // 🔇 3. MUTE
        // ==========================================
        if (sub === 'mute') {
            const targetUser = interaction.options.getUser('membre');
            const minutes = interaction.options.getInteger('duree');
            const reason = interaction.options.getString('raison') || 'Aucune raison spécifiée';

            const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
            if (!targetMember) return interaction.reply({ content: "❌ Membre introuvable.", ephemeral: true });

            if (executor.id !== guild.ownerId && targetMember.roles.highest.position >= executor.roles.highest.position) {
                return interaction.reply({ content: "❌ Ce membre a un rôle supérieur ou égal au tien.", ephemeral: true });
            }
            if (!targetMember.moderatable) {
                return interaction.reply({ content: "❌ Impossible de mettre ce membre en sourdine.", ephemeral: true });
            }

            await targetMember.timeout(minutes * 60 * 1000, `[Par ${interaction.user.tag}] ${reason}`);

            const successEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("🔇 Membre Mis en Sourdine / Member Timed Out")
                .setDescription(`**${targetUser.tag}** a été mute pendant **${minutes} minute(s)** / timed out for **${minutes}m**.`)
                .addFields({ name: "📝 Raison / Reason", value: reason })
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed], ephemeral: true });

            const logEmbed = new EmbedBuilder()
                .setColor(0xf1c40f)
                .setTitle("🔇 Modération : Timeout / Mute")
                .addFields(
                    { name: "👤 Cible", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
                    { name: "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                    { name: "⏱️ Durée", value: `${minutes} min`, inline: true },
                    { name: "📝 Raison", value: reason, inline: false }
                )
                .setTimestamp();

            return sendSecurityLog(guild, logEmbed, client);
        }

        // ==========================================
        // 🔊 4. UNMUTE
        // ==========================================
        if (sub === 'unmute') {
            const targetUser = interaction.options.getUser('membre');
            const reason = interaction.options.getString('raison') || 'Sanction levée';

            const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
            if (!targetMember) return interaction.reply({ content: "❌ Membre introuvable.", ephemeral: true });

            if (!targetMember.communicationDisabledUntilTimestamp || targetMember.communicationDisabledUntilTimestamp < Date.now()) {
                return interaction.reply({ content: "⚠️ Ce membre n'est actuellement pas mute.", ephemeral: true });
            }

            await targetMember.timeout(null, `[Par ${interaction.user.tag}] ${reason}`);

            const successEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("🔊 Sourdine Levée / Timeout Removed")
                .setDescription(`La parole a été rendue à **${targetUser.tag}** / **${targetUser.tag}** can speak again.`)
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed], ephemeral: true });

            const logEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("🔊 Modération : Unmute")
                .addFields(
                    { name: "👤 Cible", value: `${targetUser.tag}`, inline: true },
                    { name: "👮 Modérateur", value: `${interaction.user.tag}`, inline: true }
                )
                .setTimestamp();

            return sendSecurityLog(guild, logEmbed, client);
        }

        // ==========================================
        // ⚠️ 5. WARN
        // ==========================================
        if (sub === 'warn') {
            const targetUser = interaction.options.getUser('membre');
            const reason = interaction.options.getString('raison') || 'Aucune raison fournie';
            const member = await guild.members.fetch(targetUser.id).catch(() => null);

            if (targetUser.id === interaction.user.id) return interaction.reply({ content: "❌ Auto-warn interdit.", ephemeral: true });
            if (member && member.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({ content: "❌ Impossible d'avertir un administrateur.", ephemeral: true });
            }

            const warns = warnStore.addWarn(guild.id, targetUser.id, reason, interaction.user.tag);
            const count = warns.length;
            let autoAction = "Aucune";

            if (member && member.moderatable) {
                if (count === 3) {
                    await member.timeout(10 * 60 * 1000, "3 warns auto-sanction").catch(() => {});
                    autoAction = "Timeout 10m (Palier 3)";
                } else if (count === 5) {
                    await member.timeout(60 * 60 * 1000, "5 warns auto-sanction").catch(() => {});
                    autoAction = "Timeout 1h (Palier 5)";
                } else if (count >= 7) {
                    await member.kick("7 warns auto-expulsion").catch(() => {});
                    autoAction = "Expulsion (Palier 7+)";
                }
            }

            const dmEmbed = new EmbedBuilder()
                .setColor(0xf39c12)
                .setTitle(`⚠️ Avertissement reçu sur ${guild.name}`)
                .addFields(
                    { name: "📝 Raison", value: reason },
                    { name: "📊 Total avertissements", value: `${count}` }
                )
                .setTimestamp();
            await targetUser.send({ embeds: [dmEmbed] }).catch(() => {});

            const successEmbed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle("⚠️ Avertissement Enregistré")
                .setDescription(`**${targetUser.tag}** a reçu un warn.`)
                .addFields(
                    { name: "📝 Raison", value: reason, inline: true },
                    { name: "📊 Total", value: `${count} warn(s)`, inline: true },
                    { name: "⚙️ Sanction automatique", value: autoAction, inline: false }
                )
                .setTimestamp();

            await interaction.reply({ embeds: [successEmbed], ephemeral: true });

            const logEmbed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle("⚠️ Modération : Warn")
                .addFields(
                    { name: "👤 Cible", value: `${targetUser.tag} (\`${targetUser.id}\`)`, inline: true },
                    { name: "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                    { name: "📝 Raison", value: reason, inline: false },
                    { name: "📊 Total", value: `${count}`, inline: true },
                    { name: "⚙️ Action auto", value: autoAction, inline: true }
                )
                .setTimestamp();

            return sendSecurityLog(guild, logEmbed, client);
        }

        // ==========================================
        // 📋 6. WARNS (LIST)
        // ==========================================
        if (sub === 'warns') {
            const targetUser = interaction.options.getUser('membre');
            const list = warnStore.getWarns(guild.id, targetUser.id);

            if (list.length === 0) {
                return interaction.reply({ content: `ℹ️ **${targetUser.tag}** n'a aucun avertissement.`, ephemeral: true });
            }

            const embed = new EmbedBuilder()
                .setColor(0xf39c12)
                .setTitle(`📋 Avertissements de ${targetUser.tag}`)
                .setDescription(`Total : **${list.length}** avertissement(s)`)
                .setThumbnail(targetUser.displayAvatarURL())
                .setTimestamp();

            list.slice(-10).forEach((w, i) => {
                const modTag = w.moderator && w.moderator.startsWith && (w.moderator.startsWith('<@') || isNaN(w.moderator))
                    ? w.moderator
                    : `<@${w.moderator}>`;
                embed.addFields({
                    name: `#${i + 1} • Le ${new Date(w.date).toLocaleDateString('fr-FR')}`,
                    value: `📝 **Raison :** ${w.reason}\n👮 **Modérateur :** ${modTag}`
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
                .setTitle("🧹 Avertissements Effacés")
                .setDescription(`**${count}** avertissement(s) de **${targetUser.tag}** ont été supprimés.`)
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        // ==========================================
        // 🧹 8. PURGE
        // ==========================================
        if (sub === 'purge') {
            if (!executor.permissions.has(PermissionFlagsBits.ManageMessages)) {
                return interaction.reply({ content: "❌ Tu n'as pas la permission de gérer les messages.", ephemeral: true });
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
                return interaction.editReply({ content: "⚠️ Aucun message récent (< 14 jours) à supprimer." });
            }

            const deleted = await channel.bulkDelete(toDelete, true);

            const embed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("🧹 Nettoyage Effectué")
                .setDescription(`**${deleted.size} message(s)** supprimés avec succès.`)
                .setTimestamp();

            await interaction.editReply({ embeds: [embed] });

            const logEmbed = new EmbedBuilder()
                .setColor(0x3498db)
                .setTitle("🧹 Modération : Purge")
                .addFields(
                    { name: "📍 Salon", value: `<#${channel.id}>`, inline: true },
                    { name: "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                    { name: "🗑️ Messages supprimés", value: `${deleted.size}`, inline: true }
                )
                .setTimestamp();

            return sendSecurityLog(guild, logEmbed, client);
        }

        // ==========================================
        // 🔒 9. LOCKDOWN
        // ==========================================
        if (sub === 'lockdown') {
            if (!executor.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({ content: "❌ Seuls les administrateurs peuvent déclencher le lockdown.", ephemeral: true });
            }

            await interaction.deferReply({ ephemeral: true });
            const reason = interaction.options.getString('raison') || "Mesure de sécurité";
            const data = store.load();

            if (data[guild.id]) {
                return interaction.editReply({ content: "⚠️ Un confinement est déjà actif." });
            }

            data[guild.id] = {};
            let count = 0;

            for (const ch of guild.channels.cache.values()) {
                if (ch.type !== ChannelType.GuildText) continue;
                await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false, AddReactions: false }).catch(() => {});
                count++;
            }

            store.save(data);

            const alertEmbed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle("🚨 CONFINEMENT DU SERVEUR (LOCKDOWN) 🚨")
                .setDescription("L'envoi de messages est temporairement suspendu pour la sécurité du serveur.")
                .addFields({ name: "📝 Raison", value: reason })
                .setTimestamp();

            const sysCh = guild.systemChannel || guild.channels.cache.find(c => c.type === ChannelType.GuildText);
            if (sysCh) await sysCh.send({ embeds: [alertEmbed] }).catch(() => {});

            await interaction.editReply({ content: `🔒 **${count} salons** verrouillés.` });

            const logEmbed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle("🚨 Alerte Admin : Lockdown Déclenché")
                .addFields(
                    { name: "👮 Admin", value: `${interaction.user.tag}`, inline: true },
                    { name: "🔒 Salons", value: `${count}`, inline: true },
                    { name: "📝 Raison", value: reason, inline: false }
                )
                .setTimestamp();

            return sendSecurityLog(guild, logEmbed, client);
        }

        // ==========================================
        // 🔓 10. UNLOCK
        // ==========================================
        if (sub === 'unlock') {
            if (!executor.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({ content: "❌ Seuls les administrateurs peuvent lever le lockdown.", ephemeral: true });
            }

            await interaction.deferReply({ ephemeral: true });
            const data = store.load();

            if (!data[guild.id]) {
                return interaction.editReply({ content: "⚠️ Aucun confinement actif sur ce serveur." });
            }

            let count = 0;
            for (const ch of guild.channels.cache.values()) {
                if (ch.type !== ChannelType.GuildText) continue;
                await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null, AddReactions: null }).catch(() => {});
                count++;
            }

            delete data[guild.id];
            store.save(data);

            const liftEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("✅ CONFINEMENT TERMINÉ (UNLOCK) ✅")
                .setDescription("Le serveur a été déverrouillé. Vous pouvez à nouveau discuter normalement.")
                .setTimestamp();

            const sysCh = guild.systemChannel || guild.channels.cache.find(c => c.type === ChannelType.GuildText);
            if (sysCh) await sysCh.send({ embeds: [liftEmbed] }).catch(() => {});

            await interaction.editReply({ content: `🔓 **${count} salons** déverrouillés.` });

            const logEmbed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle("🔓 Alerte Admin : Lockdown Levé")
                .addFields(
                    { name: "👮 Admin", value: `${interaction.user.tag}`, inline: true },
                    { name: "🔓 Salons", value: `${count}`, inline: true }
                )
                .setTimestamp();

            await sendSecurityLog(guild, logEmbed, client);
            return;
        }

        // ==========================================
        // 🔓 11. UNBAN
        // ==========================================
        if (sub === 'unban') {
            if (!executor.permissions.has(PermissionFlagsBits.BanMembers)) {
                return interaction.reply({ content: "❌ Tu n'as pas la permission de débannir des membres.", ephemeral: true });
            }

            const userId = interaction.options.getString('utilisateur_id').trim();
            const reason = interaction.options.getString('raison') || 'Aucune raison spécifiée';

            try {
                const bans = await guild.bans.fetch();
                const bannedUser = bans.get(userId);

                if (!bannedUser) {
                    return interaction.reply({ 
                        content: `⚠️ Aucun membre banni trouvé avec l'identifiant \`${userId}\`.`, 
                        ephemeral: true 
                    });
                }

                await guild.bans.remove(userId, `[Par ${interaction.user.tag}] ${reason}`);

                const successEmbed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle("✅ Utilisateur Débanni / Unbanned")
                    .setDescription(`**${bannedUser.user.tag}** (\`${userId}\`) a été débanni avec succès.`)
                    .addFields({ name: "📝 Raison", value: reason })
                    .setTimestamp();

                await interaction.reply({ embeds: [successEmbed] });

                const logEmbed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle("🔓 Modération : Débannissement")
                    .addFields(
                        { name: "👤 Cible", value: `${bannedUser.user.tag} (\`${userId}\`)`, inline: true },
                        { name: "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                        { name: "📝 Raison", value: reason, inline: false }
                    )
                    .setTimestamp();

                return sendSecurityLog(guild, logEmbed, client);

            } catch (err) {
                console.error("Erreur unban:", err.message);
                return interaction.reply({ content: `❌ Erreur lors du débannissement : ${err.message}`, ephemeral: true });
            }
        }

        // ==========================================
        // ⏳ 12. SLOWMODE
        // ==========================================
        if (sub === 'slowmode') {
            if (!executor.permissions.has(PermissionFlagsBits.ManageChannels)) {
                return interaction.reply({ content: "❌ Tu n'as pas la permission de gérer les salons.", ephemeral: true });
            }

            const seconds = interaction.options.getInteger('secondes');
            const targetChannel = interaction.options.getChannel('salon') || interaction.channel;

            try {
                await targetChannel.setRateLimitPerUser(seconds, `[Par ${interaction.user.tag}] Slowmode modifié`);

                const state = seconds === 0 
                    ? "désactivé" 
                    : `défini à **${seconds} seconde(s)**`;

                const embed = new EmbedBuilder()
                    .setColor(seconds === 0 ? 0x2ecc71 : 0x3498db)
                    .setTitle("⏱️ Mode Lent / Slowmode")
                    .setDescription(`Le mode lent de ${targetChannel} a été ${state}.`)
                    .setFooter({ text: `Modérateur : ${interaction.user.tag}` })
                    .setTimestamp();

                await interaction.reply({ embeds: [embed] });

                const logEmbed = new EmbedBuilder()
                    .setColor(0x3498db)
                    .setTitle("⏱️ Modération : Slowmode")
                    .addFields(
                        { name: "📍 Salon", value: `${targetChannel}`, inline: true },
                        { name: "👮 Modérateur", value: `${interaction.user.tag}`, inline: true },
                        { name: "⏳ Délai", value: `${seconds}s`, inline: true }
                    )
                    .setTimestamp();

                return sendSecurityLog(guild, logEmbed, client);

            } catch (err) {
                return interaction.reply({ content: `❌ Impossible de modifier le slowmode : ${err.message}`, ephemeral: true });
            }
        }

        // ==========================================
        // 🔄 13. RENEW (RECREATE CHANNEL)
        // ==========================================
        if (sub === 'renew') {
            if (!executor.permissions.has(PermissionFlagsBits.ManageChannels)) {
                return interaction.reply({ content: "❌ Tu n'as pas la permission de gérer les salons.", ephemeral: true });
            }

            const targetChannel = interaction.options.getChannel('salon') || interaction.channel;

            try {
                await interaction.reply({ content: "⏳ Renouvellement du salon en cours...", ephemeral: true });

                const pos = targetChannel.position;
                const newChannel = await targetChannel.clone({
                    name: targetChannel.name,
                    reason: `Renouvellement de salon par ${interaction.user.tag}`
                });

                await newChannel.setPosition(pos).catch(() => {});
                await targetChannel.delete(`Renouvelé par ${interaction.user.tag}`).catch(() => {});

                const renewEmbed = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle("✨ Salon Renouvelé / Channel Renewed")
                    .setDescription(`Ce salon a été recréé à neuf par **${interaction.user.tag}**.\nL'historique a été purgé tout en conservant les permissions et la structure d'origine.`)
                    .setFooter({ text: "Système de Modération & Sécurité" })
                    .setTimestamp();

                await newChannel.send({ embeds: [renewEmbed] });

                const logEmbed = new EmbedBuilder()
                    .setColor(0x9b59b6)
                    .setTitle("🔄 Salon : Renouvellement complet")
                    .addFields(
                        { name: "📍 Salon", value: `${newChannel.name} (\`${newChannel.id}\`)`, inline: true },
                        { name: "👮 Modérateur", value: `${interaction.user.tag}`, inline: true }
                    )
                    .setTimestamp();

                return sendSecurityLog(guild, logEmbed, client);

            } catch (err) {
                return interaction.followUp({ content: `❌ Échec du renouvellement : ${err.message}`, ephemeral: true });
            }
        }

        // ==========================================
        // 🔍 14. WHOIS (MEMBER INFO & SECURITY)
        // ==========================================
        if (sub === 'whois') {
            const targetUser = interaction.options.getUser('membre');
            const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);

            const createdStamp = Math.floor(targetUser.createdTimestamp / 1000);
            const joinedStamp = targetMember ? Math.floor(targetMember.joinedTimestamp / 1000) : null;
            const accountAgeDays = Math.floor((Date.now() - targetUser.createdTimestamp) / (1000 * 60 * 60 * 24));

            let riskStatus = "🟢 Normal";
            if (accountAgeDays < 1) riskStatus = "🔴 Compte créé il y a moins de 24h (Risque élevé)";
            else if (accountAgeDays < 7) riskStatus = "🟡 Compte récent (< 7 jours)";

            const roles = targetMember 
                ? targetMember.roles.cache
                    .filter(r => r.id !== guild.id)
                    .sort((a, b) => b.position - a.position)
                    .map(r => `${r}`)
                    .slice(0, 15)
                    .join(' ') || "*Aucun rôle spécial*"
                : "*Non présent sur le serveur*";

            const isStaffMember = targetMember ? (
                targetMember.permissions.has(PermissionFlagsBits.Administrator) ||
                targetMember.permissions.has(PermissionFlagsBits.ManageGuild) ||
                targetMember.permissions.has(PermissionFlagsBits.ModerateMembers)
            ) : false;

            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle(`👤 Profil & Sécurité : ${targetUser.tag}`)
                .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 256 }))
                .addFields(
                    { name: "🆔 Identifiant (ID)", value: `\`${targetUser.id}\``, inline: true },
                    { name: "🤖 Type de compte", value: targetUser.bot ? "Bot certifié / application" : "Utilisateur humain", inline: true },
                    { name: "🛡️ Statut Staff", value: isStaffMember ? "⭐ Membre de l'équipe" : "Membre classique", inline: true },
                    { name: "📅 Création du compte", value: `<t:${createdStamp}:F> (<t:${createdStamp}:R>)`, inline: false },
                    { name: "📥 Arrivée sur le serveur", value: joinedStamp ? `<t:${joinedStamp}:F> (<t:${joinedStamp}:R>)` : "Inconnu", inline: false },
                    { name: "🚨 Analyse de sécurité", value: riskStatus, inline: true },
                    { name: "👑 Rôle le plus élevé", value: targetMember?.roles?.highest ? `${targetMember.roles.highest}` : "Aucun", inline: true },
                    { name: `🏷️ Rôles (${targetMember ? targetMember.roles.cache.size - 1 : 0})`, value: roles, inline: false }
                )
                .setFooter({ text: "Analyse de Sécurité & Modération" })
                .setTimestamp();

            return interaction.reply({ embeds: [embed] });
        }
    }
};
