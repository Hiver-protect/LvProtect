const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelType,
    PermissionsBitField,
    AttachmentBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');
const { getConfig } = require('./guildConfig');
const { getLanguage } = require('./i18n');

function canManageTicket(interaction, config) {
    if (!interaction.member) return false;
    if (interaction.member.permissions.has(PermissionsBitField.Flags.ManageChannels)) return true;
    if (config.supportRole && interaction.member.roles.cache.has(config.supportRole)) return true;
    const creatorMatch = interaction.channel?.topic?.match(/\((\d{17,20})\)/);
    if (creatorMatch && creatorMatch[1] === interaction.user.id) return true;
    return false;
}

module.exports = {
    /**
     * Ouvre un formulaire Modal pour demander le sujet avant de créer le ticket
     */
    async openTicketModal(interaction) {
        const guild = interaction.guild;
        const config = getConfig(guild.id) || {};
        const isEn = getLanguage(guild.id) === 'en';

        const categoryId = config.ticketCategory;
        const category = categoryId ? guild.channels.cache.get(categoryId) : null;

        if (!category || category.type !== ChannelType.GuildCategory) {
            return interaction.reply({
                content: isEn
                    ? "❌ **Configuration Error:** No ticket category is configured on this server.\nAn administrator must set it via `/setting` (Utilities tab)."
                    : "❌ **Erreur de configuration :** Aucune catégorie de ticket n'est configurée sur ce serveur.\nUn administrateur doit définir la catégorie des tickets via `/setting` (Onglet Utilitaires).",
                ephemeral: true
            });
        }

        const safeUsername = interaction.user.username.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 20) || 'user';
        const existingChannel = guild.channels.cache.find(c =>
            c.type === ChannelType.GuildText &&
            c.parentId === category.id &&
            (c.topic?.includes(`(${interaction.user.id})`) || c.name === `ticket-${safeUsername}`)
        );

        if (existingChannel) {
            return interaction.reply({
                content: isEn
                    ? `⚠️ You already have an open ticket here: <#${existingChannel.id}>`
                    : `⚠️ Tu as déjà un ticket ouvert dans ce salon : <#${existingChannel.id}>`,
                ephemeral: true
            });
        }

        const modal = new ModalBuilder()
            .setCustomId('modal_create_ticket')
            .setTitle(isEn ? '🎫 Open a Support Ticket' : '🎫 Ouvrir un Ticket de Support');

        const subjectInput = new TextInputBuilder()
            .setCustomId('ticket_subject')
            .setLabel(isEn ? 'Subject / Category' : 'Sujet de votre demande')
            .setPlaceholder(isEn ? 'e.g. Report a user, Partnership, Question...' : 'ex: Signalement, Partenariat, Question...')
            .setStyle(TextInputStyle.Short)
            .setMaxLength(100)
            .setRequired(true);

        const detailsInput = new TextInputBuilder()
            .setCustomId('ticket_details')
            .setLabel(isEn ? 'Explain your inquiry in detail' : 'Expliquez votre demande en détail')
            .setPlaceholder(isEn ? 'Provide any helpful info so staff can assist you faster...' : 'Donnez un maximum de détails pour que le staff puisse vous aider...')
            .setStyle(TextInputStyle.Paragraph)
            .setMaxLength(1000)
            .setRequired(false);

        modal.addComponents(
            new ActionRowBuilder().addComponents(subjectInput),
            new ActionRowBuilder().addComponents(detailsInput)
        );

        return await interaction.showModal(modal);
    },

    /**
     * Traite la soumission du formulaire Modal et crée le salon de ticket
     */
    async handleCreateModal(interaction, client) {
        const subject = interaction.fields.getTextInputValue('ticket_subject')?.trim() || null;
        const details = interaction.fields.getTextInputValue('ticket_details')?.trim() || null;
        return await this.createTicket(interaction, client, subject, details);
    },

    /**
     * Crée un nouveau salon de ticket pour l'utilisateur
     */
    async createTicket(interaction, client, subject = null, details = null) {
        const guild = interaction.guild;
        const config = getConfig(guild.id) || {};
        const isEn = getLanguage(guild.id) === 'en';

        // 1. Vérification de la catégorie configurée
        const categoryId = config.ticketCategory;
        const category = categoryId ? guild.channels.cache.get(categoryId) : null;

        if (!category || category.type !== ChannelType.GuildCategory) {
            return interaction.reply({
                content: isEn
                    ? "❌ **Configuration Error:** No ticket category is configured on this server.\nAn administrator must set it via `/setting` (Utilities tab)."
                    : "❌ **Erreur de configuration :** Aucune catégorie de ticket n'est configurée sur ce serveur.\nUn administrateur doit définir la catégorie des tickets via `/setting` (Onglet Utilitaires).",
                ephemeral: true
            });
        }

        // Vérification anti-spam : l'utilisateur a-t-il déjà un ticket ouvert ?
        const safeUsername = interaction.user.username.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 20) || 'user';
        const existingChannel = guild.channels.cache.find(c =>
            c.type === ChannelType.GuildText &&
            c.parentId === category.id &&
            (c.topic?.includes(`(${interaction.user.id})`) || c.name === `ticket-${safeUsername}`)
        );

        if (existingChannel) {
            return interaction.reply({
                content: isEn
                    ? `⚠️ You already have an open ticket here: <#${existingChannel.id}>`
                    : `⚠️ Tu as déjà un ticket ouvert dans ce salon : <#${existingChannel.id}>`,
                ephemeral: true
            });
        }

        await interaction.reply({
            content: isEn ? "⏳ Creating your private ticket..." : "⏳ Création de ton ticket...",
            ephemeral: true
        });

        try {
            const permissionOverwrites = [
                {
                    id: guild.roles.everyone.id,
                    deny: [PermissionsBitField.Flags.ViewChannel]
                },
                {
                    id: interaction.user.id,
                    allow: [
                        PermissionsBitField.Flags.ViewChannel,
                        PermissionsBitField.Flags.SendMessages,
                        PermissionsBitField.Flags.ReadMessageHistory,
                        PermissionsBitField.Flags.AttachFiles,
                        PermissionsBitField.Flags.EmbedLinks
                    ]
                },
                {
                    id: client.user.id,
                    allow: [
                        PermissionsBitField.Flags.ViewChannel,
                        PermissionsBitField.Flags.SendMessages,
                        PermissionsBitField.Flags.ReadMessageHistory,
                        PermissionsBitField.Flags.ManageChannels,
                        PermissionsBitField.Flags.EmbedLinks
                    ]
                }
            ];

            // Accès automatique au rôle Support si configuré
            const supportRole = config.supportRole ? guild.roles.cache.get(config.supportRole) : null;
            if (supportRole) {
                permissionOverwrites.push({
                    id: supportRole.id,
                    allow: [
                        PermissionsBitField.Flags.ViewChannel,
                        PermissionsBitField.Flags.SendMessages,
                        PermissionsBitField.Flags.ReadMessageHistory,
                        PermissionsBitField.Flags.AttachFiles,
                        PermissionsBitField.Flags.EmbedLinks
                    ]
                });
            }

            // 2. Création du salon avec permissions restrictives
            const channel = await guild.channels.create({
                name: `ticket-${safeUsername}`,
                type: ChannelType.GuildText,
                parent: category.id,
                topic: `Ticket ouvert par ${interaction.user.tag} (${interaction.user.id})`,
                permissionOverwrites
            });

            // 3. Embed de bienvenue adapté à la langue du serveur
            const subjectBlock = subject
                ? `\n📌 **${isEn ? 'Subject' : 'Sujet'} :** \`${subject}\`\n` +
                  (details ? `📝 **${isEn ? 'Details' : 'Détails'} :**\n> ${details.slice(0, 800)}\n` : '')
                : '';

            const welcomeEmbed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(`🎫 Ticket • ${interaction.user.username}`)
                .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
                .setDescription(
                    (isEn
                        ? `👋 Hello ${interaction.user},\n\n` +
                          `**Welcome to your private support ticket!**\n` +
                          `A staff member will assist you shortly.\n` +
                          `${subjectBlock}\n` +
                          `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                          `🔧 **Quick Actions:**\n` +
                          `• 🙋‍♂️ **Claim** : Assign this ticket to a staff member\n` +
                          `• 🔒 **Close** : Close and archive this ticket\n` +
                          `• 📂 **Transcript** : Export full message history`
                        : `👋 Bonjour ${interaction.user},\n\n` +
                          `**Bienvenue dans ton ticket de support privé !**\n` +
                          `Un membre du staff va te répondre rapidement.\n` +
                          `${subjectBlock}\n` +
                          `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
                          `🔧 **Actions rapides :**\n` +
                          `• 🙋‍♂️ **Prendre en charge** : S'assigner le ticket\n` +
                          `• 🔒 **Fermer** : Clôturer et archiver le salon\n` +
                          `• 📂 **Transcription** : Télécharger l'historique complet`)
                )
                .setFooter({ text: "ShieldGuard Support Core • Secure Ticketing", iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('claim_ticket')
                    .setLabel(isEn ? 'Claim Ticket' : 'Prendre en charge')
                    .setStyle(ButtonStyle.Success)
                    .setEmoji('🙋‍♂️'),
                new ButtonBuilder()
                    .setCustomId('close_ticket')
                    .setLabel(isEn ? 'Close Ticket' : 'Fermer le ticket')
                    .setStyle(ButtonStyle.Danger)
                    .setEmoji('🔒'),
                new ButtonBuilder()
                    .setCustomId('save_logs')
                    .setLabel(isEn ? 'Transcript / Logs' : 'Transcription / Logs')
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji('📂')
            );

            const mentionContent = supportRole ? `${interaction.user} | ${supportRole}` : `${interaction.user}`;
            const initialMsg = await channel.send({
                content: mentionContent,
                embeds: [welcomeEmbed],
                components: [row],
                allowedMentions: {
                    users: [interaction.user.id],
                    roles: supportRole ? [supportRole.id] : []
                }
            });

            await initialMsg.pin().catch(() => null);

            await interaction.editReply({
                content: isEn
                    ? `✅ Your ticket has been created: <#${channel.id}>`
                    : `✅ Ton ticket a été créé avec succès : <#${channel.id}>`
            });

            // 4. Logs système
            this.sendLog(guild, client, new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "🎫 Ticket Opened" : "🎫 Ticket Ouvert")
                .setDescription(isEn ? "A new support ticket has been created." : "Un nouveau ticket de support a été créé.")
                .addFields(
                    { name: isEn ? "👤 Creator" : "👤 Créateur", value: `${interaction.user} (${interaction.user.tag})`, inline: true },
                    { name: isEn ? "📁 Channel" : "📁 Salon", value: `<#${channel.id}>`, inline: true }
                )
                .setTimestamp()
            );

        } catch (error) {
            console.error("Erreur lors de la création du ticket:", error);
            await interaction.editReply({
                content: isEn
                    ? "❌ A critical error occurred while creating your ticket. Please try again later."
                    : "❌ Une erreur critique est survenue lors de la création de ton ticket. Merci de réessayer plus tard."
            }).catch(() => {});
        }
    },

    /**
     * Permet à un membre du staff de prendre en charge le ticket
     */
    async claimTicket(interaction, client) {
        const config = getConfig(interaction.guild.id) || {};
        const isEn = getLanguage(interaction.guild.id) === 'en';
        const isSupport = config.supportRole && interaction.member.roles.cache.has(config.supportRole);

        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageChannels) && !isSupport) {
            return interaction.reply({
                content: isEn
                    ? "❌ Only staff members can claim a ticket."
                    : "❌ Seuls les membres du staff peuvent prendre en charge un ticket.",
                ephemeral: true
            });
        }

        const channel = interaction.channel;

        if (channel.topic && (channel.topic.includes("Pris en charge par") || channel.topic.includes("Claimed by"))) {
            return interaction.reply({
                content: isEn
                    ? "⚠️ This ticket has already been claimed by another staff member."
                    : "⚠️ Ce ticket a déjà été pris en charge par un autre membre du staff.",
                ephemeral: true
            });
        }

        const updatedTopic = `${channel.topic || ''} | ${isEn ? 'Claimed by' : 'Pris en charge par'} ${interaction.user.tag}`;
        await channel.setTopic(updatedTopic.slice(0, 1024)).catch(() => null);

        const claimEmbed = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setDescription(
                isEn
                    ? `🙋‍♂️ **This ticket is now claimed by ${interaction.user}.**`
                    : `🙋‍♂️ **Ce ticket est désormais pris en charge par ${interaction.user}.**`
            );

        await interaction.reply({ embeds: [claimEmbed] });

        try {
            const messages = await channel.messages.fetchPinned().catch(() => null);
            const initialMsg = messages?.first();

            if (initialMsg && initialMsg.components.length > 0) {
                const oldRow = initialMsg.components[0];
                const newRow = ActionRowBuilder.from(oldRow);
                newRow.components[0].setDisabled(true).setLabel(isEn ? 'Claimed' : 'Pris en charge');
                await initialMsg.edit({ components: [newRow] }).catch(() => null);
            }
        } catch (err) {
            console.error("Impossible de désactiver le bouton claim:", err.message);
        }

        this.sendLog(interaction.guild, client, new EmbedBuilder()
            .setColor(0xf1c40f)
            .setTitle(isEn ? "🙋‍♂️ Ticket Claimed" : "🙋‍♂️ Ticket Pris en Charge")
            .addFields(
                { name: isEn ? "📁 Channel" : "📁 Salon", value: `${channel} (${channel.name})`, inline: true },
                { name: "👮 Staff", value: `${interaction.user} (${interaction.user.tag})`, inline: true }
            )
            .setTimestamp()
        );
    },

    /**
     * Affiche un message de confirmation pour fermer le ticket
     */
    async closeTicket(interaction) {
        const config = getConfig(interaction.guild.id) || {};
        const isEn = getLanguage(interaction.guild.id) === 'en';

        if (!canManageTicket(interaction, config)) {
            return interaction.reply({
                content: isEn
                    ? "❌ Only the ticket creator or staff members can close this ticket."
                    : "❌ Seul le créateur du ticket ou un membre du staff peut fermer ce ticket.",
                ephemeral: true
            });
        }

        const confirmEmbed = new EmbedBuilder()
            .setColor(0xff5555)
            .setTitle(isEn ? "🔒 Close Confirmation" : "🔒 Confirmation de Fermeture")
            .setDescription(
                isEn
                    ? "Are you sure you want to permanently close this ticket? A full transcript will be archived automatically."
                    : "Es-tu sûr de vouloir fermer ce ticket définitivement ? Une transcription complète sera archivée automatiquement."
            );

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('confirm_close_ticket')
                .setLabel(isEn ? 'Confirm Closure' : 'Confirmer la fermeture')
                .setStyle(ButtonStyle.Danger)
                .setEmoji('🔴'),
            new ButtonBuilder()
                .setCustomId('cancel_close_ticket')
                .setLabel(isEn ? 'Cancel' : 'Annuler')
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🟢')
        );

        await interaction.reply({ embeds: [confirmEmbed], components: [row] });
    },

    /**
     * Annule la fermeture du ticket
     */
    async cancelClose(interaction) {
        const isEn = getLanguage(interaction.guild?.id) === 'en';
        await interaction.message.delete().catch(() => null);
        await interaction.reply({
            content: isEn ? "✅ Ticket closure cancelled." : "✅ Fermeture annulée.",
            ephemeral: true
        });
    },

    /**
     * Ferme et supprime le ticket de manière sécurisée
     */
    async confirmClose(interaction, client) {
        const channel = interaction.channel;
        const guild = interaction.guild;
        const config = getConfig(guild.id) || {};
        const isEn = getLanguage(guild.id) === 'en';

        if (!canManageTicket(interaction, config)) {
            return interaction.reply({
                content: isEn
                    ? "❌ Only the ticket creator or staff can confirm closure."
                    : "❌ Seul le créateur du ticket ou un membre du staff peut confirmer la fermeture.",
                ephemeral: true
            });
        }

        await interaction.reply({
            content: isEn
                ? "🔒 **Closing ticket...** Saving transcript and deleting channel in 5 seconds."
                : "🔒 **Fermeture du ticket en cours...** Les logs vont être envoyés et le salon sera supprimé dans 5 secondes."
        });

        let transcriptAttachment = null;
        try {
            const transcript = await this.generateTranscriptString(channel, isEn);
            const buffer = Buffer.from(transcript, 'utf-8');
            transcriptAttachment = new AttachmentBuilder(buffer, { name: `transcript-${channel.name}.txt` });
        } catch (e) {
            console.error("Échec génération transcript automatique lors de la fermeture :", e.message);
        }

        const logEmbed = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle(isEn ? "🔒 Ticket Closed & Deleted" : "🔒 Ticket Fermé & Supprimé")
            .setDescription(
                isEn
                    ? `Ticket **${channel.name}** has been permanently closed.`
                    : `Le ticket **${channel.name}** a été fermé définitivement.`
            )
            .addFields(
                { name: isEn ? "📁 Channel" : "📁 Salon", value: `${channel.name} (\`${channel.id}\`)`, inline: true },
                { name: isEn ? "👮 Closed by" : "👮 Fermé par", value: `${interaction.user} (${interaction.user.tag})`, inline: true }
            )
            .setTimestamp();

        await this.sendLog(guild, client, logEmbed, transcriptAttachment);

        // Envoi automatique de la transcription en DM au créateur du ticket
        const creatorMatch = channel.topic?.match(/\((\d{17,20})\)/);
        if (creatorMatch && creatorMatch[1] && transcriptAttachment) {
            try {
                const creator = await client.users.fetch(creatorMatch[1]).catch(() => null);
                if (creator) {
                    await creator.send({
                        content: isEn
                            ? `📂 **Here is the transcript of your closed ticket on ${guild.name}:**`
                            : `📂 **Voici la transcription de ton ticket fermé sur ${guild.name} :**`,
                        files: [transcriptAttachment]
                    }).catch(() => null);
                }
            } catch {}
        }

        setTimeout(async () => {
            await channel.delete().catch(() => null);
        }, 5000);
    },

    /**
     * Sauvegarde manuellement les logs de discussion sous format TXT
     */
    async saveLogs(interaction) {
        const isEn = getLanguage(interaction.guild?.id) === 'en';
        await interaction.reply({
            content: isEn ? "⏳ Generating full transcript..." : "⏳ Génération des logs...",
            ephemeral: true
        });

        try {
            const transcript = await this.generateTranscriptString(interaction.channel, isEn);
            const buffer = Buffer.from(transcript, 'utf-8');
            const attachment = new AttachmentBuilder(buffer, { name: `transcript-${interaction.channel.name}.txt` });

            await interaction.followUp({
                content: isEn
                    ? "📂 Here is the complete transcript of this ticket:"
                    : "📂 Voici la transcription complète de ce ticket :",
                files: [attachment],
                ephemeral: true
            });

        } catch (error) {
            console.error("Erreur lors de l'export des logs:", error);
            await interaction.followUp({
                content: isEn
                    ? "❌ Unable to export ticket logs."
                    : "❌ Impossible d'exporter les logs du ticket.",
                ephemeral: true
            });
        }
    },

    /**
     * Génère la chaîne de transcription formatée avec pagination (jusqu'à 500 messages)
     */
    async generateTranscriptString(channel, isEn = false) {
        const maxMessages = 500;
        const collected = [];
        let lastId = undefined;

        while (collected.length < maxMessages) {
            const options = { limit: 100 };
            if (lastId) options.before = lastId;
            const batch = await channel.messages.fetch(options).catch(() => null);
            if (!batch || batch.size === 0) break;

            for (const msg of batch.values()) {
                collected.push(msg);
            }
            lastId = batch.last().id;
            if (batch.size < 100) break;
        }

        const locale = isEn ? 'en-US' : 'fr-FR';
        let transcript = `========================================================\n`;
        transcript += `📝 TICKET TRANSCRIPT - ${channel.name}\n`;
        transcript += `🆔 Channel ID : ${channel.id}\n`;
        transcript += `📅 Exported   : ${new Date().toLocaleString(locale)}\n`;
        transcript += `💬 Messages   : ${collected.length}\n`;
        transcript += `========================================================\n\n`;

        const sorted = collected.reverse();

        for (const msg of sorted) {
            const time = msg.createdAt.toLocaleString(locale);
            const author = msg.author?.tag || 'Unknown';
            const content = msg.cleanContent || (msg.embeds.length > 0 ? "[Embed]" : "[Attachment]");

            transcript += `[${time}] ${author} : ${content}\n`;

            if (msg.attachments.size > 0) {
                msg.attachments.forEach(attachment => {
                    transcript += ` -> Attachment : ${attachment.url}\n`;
                });
            }
        }

        transcript += `\n========================================================\n`;
        transcript += `End of transcript (${collected.length} messages archived).\n`;
        transcript += `ShieldGuard Support & Security System\n`;
        transcript += `========================================================\n`;

        return transcript;
    },

    /**
     * Envoie un embed dans le salon de logs de sécurité
     */
    async sendLog(guild, client, embed, file = null) {
        const config = getConfig(guild.id) || {};
        const logChannelId = config.logChannel;

        if (!logChannelId) return;

        const logChannel = guild.channels.cache.get(logChannelId);
        if (!logChannel || !logChannel.isTextBased()) return;

        const payload = { embeds: [embed] };
        if (file) {
            payload.files = [file];
        }

        await logChannel.send(payload).catch(() => null);
    }
};
