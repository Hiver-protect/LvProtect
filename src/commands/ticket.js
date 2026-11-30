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

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ticket')
        .setDescription('Système de support et gestion des tickets')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        
        // --- 1. PANEL ---
        .addSubcommand(sub =>
            sub.setName('panel')
                .setDescription('Envoyer le panneau interactif d\'ouverture de tickets')
                .addChannelOption(opt => 
                    opt.setName('salon')
                        .setDescription('Salon où afficher le panneau (salon actuel par défaut)')
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(false))
                .addStringOption(opt => 
                    opt.setName('titre')
                        .setDescription('Titre personnalisé du panneau de support')
                        .setRequired(false))
                .addStringOption(opt => 
                    opt.setName('description')
                        .setDescription('Texte explicatif du panneau')
                        .setRequired(false)))

        // --- 2. CLOSE ---
        .addSubcommand(sub =>
            sub.setName('close')
                .setDescription('Fermer le ticket actuel avec confirmation'))

        // --- 3. ADD ---
        .addSubcommand(sub =>
            sub.setName('add')
                .setDescription('Ajouter un membre dans le ticket actuel')
                .addUserOption(opt => 
                    opt.setName('membre')
                        .setDescription('Membre à inviter dans le ticket')
                        .setRequired(true)))

        // --- 4. REMOVE ---
        .addSubcommand(sub =>
            sub.setName('remove')
                .setDescription('Retirer un membre du ticket actuel')
                .addUserOption(opt => 
                    opt.setName('membre')
                        .setDescription('Membre à retirer du ticket')
                        .setRequired(true))),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const channel = interaction.channel;

        // ==========================================
        // 1. PANEL
        // ==========================================
        if (sub === 'panel') {
            const targetChannel = interaction.options.getChannel('salon') || channel;
            const customTitle = interaction.options.getString('titre') || "🎫 Centre de Support & Assistance";
            const customDesc = interaction.options.getString('description') || 
                "Besoin d'aide, d'un renseignement ou d'un signalement ?\n" +
                "Cliquez sur le bouton ci-dessous pour ouvrir un ticket privé avec l'équipe de modération.";

            const panelEmbed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(customTitle)
                .setDescription(customDesc)
                .setThumbnail(guild.iconURL({ dynamic: true }))
                .setFooter({ text: "ShieldGuard Support • Billetterie Sécurisée" })
                .setTimestamp();

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('create_ticket')
                    .setLabel('Ouvrir un ticket')
                    .setEmoji('🎫')
                    .setStyle(ButtonStyle.Primary)
            );

            await targetChannel.send({ embeds: [panelEmbed], components: [row] });
            return interaction.reply({ 
                content: `✅ Panneau de support envoyé avec succès dans ${targetChannel} !`, 
                ephemeral: true 
            });
        }

        // ==========================================
        // 2. CLOSE
        // ==========================================
        if (sub === 'close') {
            if (!channel.name.startsWith('ticket-')) {
                return interaction.reply({ 
                    content: "❌ Cette commande peut uniquement être utilisée dans un salon de ticket.", 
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
                    content: "❌ Cette commande peut uniquement être utilisée dans un salon de ticket.", 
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
                content: `✅ ${targetUser} a été ajouté au ticket avec succès.` 
            });
        }

        // ==========================================
        // 4. REMOVE
        // ==========================================
        if (sub === 'remove') {
            if (!channel.name.startsWith('ticket-')) {
                return interaction.reply({ 
                    content: "❌ Cette commande peut uniquement être utilisée dans un salon de ticket.", 
                    ephemeral: true 
                });
            }

            const targetUser = interaction.options.getUser('membre');
            await channel.permissionOverwrites.delete(targetUser.id).catch(() => {});

            return interaction.reply({ 
                content: `✅ ${targetUser} a été retiré du ticket.` 
            });
        }
    }
};
