const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    ChannelType 
} = require('discord.js');
const ticketManager = require('../modules/ticketManager');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ticket')
        .setDescription('Système complet de billetterie et assistance utilisateurs')
        .setDescriptionLocalizations({
            'en-US': 'Complete support ticketing and customer assistance system',
            'en-GB': 'Complete support ticketing and customer assistance system'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        
        // --- 1. PANEL ---
        .addSubcommand(sub =>
            sub.setName('panel')
                .setDescription('Déployer le panneau interactif d\'ouverture de tickets')
                .setDescriptionLocalizations({
                    'en-US': 'Deploy interactive ticket creation panel',
                    'en-GB': 'Deploy interactive ticket creation panel'
                })
                .addChannelOption(opt => 
                    opt.setName('salon')
                        .setDescription('Salon où afficher le panneau (salon actuel par défaut)')
                        .setDescriptionLocalizations({
                            'en-US': 'Channel where to send the panel (default: current)',
                            'en-GB': 'Channel where to send the panel (default: current)'
                        })
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(false))
                .addStringOption(opt => 
                    opt.setName('titre')
                        .setDescription('Titre personnalisé du panneau de support')
                        .setDescriptionLocalizations({
                            'en-US': 'Custom title for the support panel',
                            'en-GB': 'Custom title for the support panel'
                        })
                        .setRequired(false))
                .addStringOption(opt => 
                    opt.setName('description')
                        .setDescription('Texte explicatif affiché sur le panneau')
                        .setDescriptionLocalizations({
                            'en-US': 'Custom descriptive text shown on the panel',
                            'en-GB': 'Custom descriptive text shown on the panel'
                        })
                        .setRequired(false)))

        // --- 2. CLOSE ---
        .addSubcommand(sub =>
            sub.setName('close')
                .setDescription('Fermer le ticket actuel avec confirmation et transcription')
                .setDescriptionLocalizations({
                    'en-US': 'Close current ticket with confirmation and transcript',
                    'en-GB': 'Close current ticket with confirmation and transcript'
                }))

        // --- 3. ADD ---
        .addSubcommand(sub =>
            sub.setName('add')
                .setDescription('Ajouter un membre dans le salon privé du ticket')
                .setDescriptionLocalizations({
                    'en-US': 'Add a member to the private ticket channel',
                    'en-GB': 'Add a member to the private ticket channel'
                })
                .addUserOption(opt => 
                    opt.setName('membre')
                        .setDescription('Membre à inviter dans le ticket')
                        .setDescriptionLocalizations({
                            'en-US': 'Member to grant access to the ticket',
                            'en-GB': 'Member to grant access to the ticket'
                        })
                        .setRequired(true)))

        // --- 4. REMOVE ---
        .addSubcommand(sub =>
            sub.setName('remove')
                .setDescription('Retirer un membre du salon privé du ticket')
                .setDescriptionLocalizations({
                    'en-US': 'Remove a member from the private ticket channel',
                    'en-GB': 'Remove a member from the private ticket channel'
                })
                .addUserOption(opt => 
                    opt.setName('membre')
                        .setDescription('Membre à retirer du ticket')
                        .setDescriptionLocalizations({
                            'en-US': 'Member to revoke access from',
                            'en-GB': 'Member to revoke access from'
                        })
                        .setRequired(true)))

        // --- 5. RENAME ---
        .addSubcommand(sub =>
            sub.setName('rename')
                .setDescription('Renommer le salon privé du ticket actuel')
                .setDescriptionLocalizations({
                    'en-US': 'Rename the current private ticket channel',
                    'en-GB': 'Rename the current private ticket channel'
                })
                .addStringOption(opt =>
                    opt.setName('nom')
                        .setDescription('Nouveau nom du ticket (ex: partenariat-vip)')
                        .setDescriptionLocalizations({
                            'en-US': 'New ticket name (e.g. partnership-vip)',
                            'en-GB': 'New ticket name (e.g. partnership-vip)'
                        })
                        .setMaxLength(40)
                        .setRequired(true))),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const channel = interaction.channel;
        const isEn = (getLanguage(guild.id) === 'en');

        // ==========================================
        // 1. PANEL
        // ==========================================
        if (sub === 'panel') {
            const targetChannel = interaction.options.getChannel('salon') || channel;
            const defaultTitle = isEn ? "🎫 Support & Help Desk" : "🎫 Centre de Support & Assistance";
            const defaultDesc = isEn
                ? "Need assistance, have a report or question?\nClick the button below to open a private ticket with our team."
                : "Besoin d'aide, d'un renseignement ou d'un signalement ?\nCliquez sur le bouton ci-dessous pour ouvrir un ticket privé avec l'équipe de modération.";

            const customTitle = interaction.options.getString('titre') || defaultTitle;
            const customDesc = interaction.options.getString('description') || defaultDesc;

            const panelEmbed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(customTitle)
                .setDescription(customDesc)
                .setThumbnail(guild.iconURL({ dynamic: true }))
                .setFooter({ text: isEn ? "ShieldGuard Support • Secure Ticketing" : "ShieldGuard Support • Billetterie Sécurisée" })
                .setTimestamp();

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('create_ticket')
                    .setLabel(isEn ? 'Open a Ticket' : 'Ouvrir un ticket')
                    .setEmoji('🎫')
                    .setStyle(ButtonStyle.Primary)
            );

            await targetChannel.send({ embeds: [panelEmbed], components: [row] });
            return interaction.reply({ 
                content: isEn 
                    ? `✅ Support panel successfully dispatched to ${targetChannel}!` 
                    : `✅ Panneau de support envoyé avec succès dans ${targetChannel} !`, 
                ephemeral: true 
            });
        }

        // ==========================================
        // 2. CLOSE
        // ==========================================
        if (sub === 'close') {
            if (!channel.name.startsWith('ticket-')) {
                return interaction.reply({ 
                    content: isEn 
                        ? "❌ This command can only be executed inside a ticket channel." 
                        : "❌ Cette commande peut uniquement être utilisée dans un salon de ticket.", 
                    ephemeral: true 
                });
            }
            return ticketManager.closeTicket(interaction, client);
        }

        // ==========================================
        // 3. ADD
        // ==========================================
        if (sub === 'add') {
            if (!channel.name.startsWith('ticket-')) {
                return interaction.reply({ 
                    content: isEn 
                        ? "❌ This command can only be executed inside a ticket channel." 
                        : "❌ Cette commande peut uniquement être utilisée dans un salon de ticket.", 
                    ephemeral: true 
                });
            }

            const targetUser = interaction.options.getUser('membre');
            await channel.permissionOverwrites.edit(targetUser.id, {
                ViewChannel: true,
                SendMessages: true,
                ReadMessageHistory: true,
                AttachFiles: true
            });

            return interaction.reply({ 
                content: isEn 
                    ? `✅ ${targetUser} has been granted access to this ticket.` 
                    : `✅ ${targetUser} a été ajouté au ticket avec succès.` 
            });
        }

        // ==========================================
        // 4. REMOVE
        // ==========================================
        if (sub === 'remove') {
            if (!channel.name.startsWith('ticket-')) {
                return interaction.reply({ 
                    content: isEn 
                        ? "❌ This command can only be executed inside a ticket channel." 
                        : "❌ Cette commande peut uniquement être utilisée dans un salon de ticket.", 
                    ephemeral: true 
                });
            }

            const targetUser = interaction.options.getUser('membre');
            await channel.permissionOverwrites.delete(targetUser.id).catch(() => {});

            return interaction.reply({ 
                content: isEn 
                    ? `✅ ${targetUser} has been removed from this ticket.` 
                    : `✅ ${targetUser} a été retiré du ticket.` 
            });
        }

        // ==========================================
        // 5. RENAME
        // ==========================================
        if (sub === 'rename') {
            if (!channel.name.startsWith('ticket-')) {
                return interaction.reply({
                    content: isEn
                        ? "❌ This command can only be executed inside a ticket channel."
                        : "❌ Cette commande peut uniquement être utilisée dans un salon de ticket.",
                    ephemeral: true
                });
            }

            const rawName = interaction.options.getString('nom').toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 35);
            const finalName = rawName.startsWith('ticket-') ? rawName : `ticket-${rawName || 'support'}`;
            await channel.setName(finalName).catch(() => {});

            return interaction.reply({
                content: isEn
                    ? `✏️ Ticket channel renamed to **\`${finalName}\`**!`
                    : `✏️ Salon du ticket renommé en **\`${finalName}\`** !`
            });
        }
    }
};
