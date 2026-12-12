/**
 * @file ticketManager.js
 * @description Moteur complet de billetterie Pro ShieldGuard (Auto-Setup, Multi-Catégories, Studio Custom, Claim/Unclaim, Lock/Unlock, Rename, Transcriptions).
 */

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
const fs = require('fs');
const path = require('path');
const ticketConfig = require('./ticketConfig');
const subManager = require('./subscriptionManager');
const { getLanguage } = require('./i18n');
const { COLORS, DIVIDER } = require('./uiTheme');
const { sendNotification } = require('./notificationDispatcher');

// Verrou anti-double-clic & cooldown anti-spam ouverture de tickets (20s par utilisateur)
const openingLocks = new Set();
const ticketCreateCooldowns = new Map();

function escHtml(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function generateHtmlTranscript(channel, isEn = false) {
    const fetched = await channel.messages.fetch({ limit: 100 }).catch(() => null);
    const msgs = fetched ? Array.from(fetched.values()).sort((a, b) => a.createdTimestamp - b.createdTimestamp) : [];
    const rows = msgs.map(m => {
        const dt = new Date(m.createdTimestamp).toLocaleString(isEn ? 'en-US' : 'fr-FR');
        const att = m.attachments?.size ? `<div class="att">${Array.from(m.attachments.values()).map(a => `<a href="${escHtml(a.url)}" target="_blank">📎 ${escHtml(a.name || 'file')}</a>`).join(' ')}</div>` : '';
        return `<div class="msg"><div class="meta"><strong>${escHtml(m.author?.tag || 'Unknown')}</strong> <span>${escHtml(dt)}</span></div><div class="body">${escHtml(m.content || (m.embeds?.length ? '[Embed]' : ''))}${att}</div></div>`;
    }).join('');
    return `<!DOCTYPE html><html lang="${isEn ? 'en' : 'fr'}"><head><meta charset="utf-8"><title>Transcript #${escHtml(channel.name)}</title><style>body{background:#0b0e14;color:#e5e7eb;font-family:Inter,Segoe UI,sans-serif;max-width:860px;margin:24px auto;padding:0 16px}h1{font-size:1.3rem;border-bottom:1px solid #1f2937;padding-bottom:10px}.msg{background:#111827;border:1px solid #1f2937;border-radius:10px;padding:10px 14px;margin-bottom:10px}.meta{font-size:.82rem;color:#9ca3af;margin-bottom:4px}.meta strong{color:#f9fafb;margin-right:8px}.body{white-space:pre-wrap;line-height:1.45;font-size:.93rem}.att a{color:#60a5fa;text-decoration:none;font-size:.82rem}</style></head><body><h1>🎫 ShieldGuard Transcript — #${escHtml(channel.name)} (${escHtml(channel.guild?.name || '')})</h1>${rows}</body></html>`;
}

function isTicketChannel(channel) {
    if (!channel || channel.type !== ChannelType.GuildText) return false;
    if (channel.topic && (channel.topic.includes('Owner:') || channel.topic.includes('Ticket ouvert par'))) return true;
    return channel.name.startsWith('ticket-');
}

function extractOwnerId(channel) {
    if (!channel?.topic) return null;
    const newMatch = channel.topic.match(/Owner:(\d{17,20})/);
    if (newMatch) return newMatch[1];
    const legacyMatch = channel.topic.match(/\((\d{17,20})\)/);
    return legacyMatch ? legacyMatch[1] : null;
}

const closingChannels = new Set();

function extractCategoryRoleId(channel, tConf) {
    if (!channel?.topic || !tConf) return null;
    const match = channel.topic.match(/Cat:([^\s|]+)/);
    if (!match) return null;
    const catId = match[1];
    const cats = Array.isArray(tConf.categories) ? tConf.categories : [];
    const cat = cats.find(c => c.id === catId || c.label === catId);
    return cat?.roleId || null;
}

function isStaffMember(member, tConf, categoryRoleId = null, channel = null) {
    if (!member) return false;
    if (member.permissions.has(PermissionsBitField.Flags.Administrator)) return true;
    if (member.permissions.has(PermissionsBitField.Flags.ManageChannels)) return true;
    if (tConf.supportRoleId && member.roles.cache.has(tConf.supportRoleId)) return true;
    const resolvedCatRole = categoryRoleId || extractCategoryRoleId(channel, tConf);
    if (resolvedCatRole && member.roles.cache.has(resolvedCatRole)) return true;
    return false;
}

function canManageTicket(interaction, tConf) {
    if (isStaffMember(interaction.member, tConf, null, interaction.channel)) return true;
    const ownerId = extractOwnerId(interaction.channel);
    return ownerId === interaction.user.id;
}

function buildTicketActionRows(isEn, { claimed = false, locked = false } = {}) {
    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(claimed ? 'unclaim_ticket' : 'claim_ticket')
            .setLabel(claimed
                ? (isEn ? 'Unclaim' : 'Libérer')
                : (isEn ? 'Claim' : 'Prendre en charge'))
            .setStyle(claimed ? ButtonStyle.Secondary : ButtonStyle.Success)
            .setEmoji(claimed ? '🔄' : '🙋‍♂️'),
        new ButtonBuilder()
            .setCustomId(locked ? 'unlock_ticket' : 'lock_ticket')
            .setLabel(locked
                ? (isEn ? 'Unlock' : 'Déverrouiller')
                : (isEn ? 'Lock' : 'Verrouiller'))
            .setStyle(locked ? ButtonStyle.Success : ButtonStyle.Secondary)
            .setEmoji(locked ? '🔓' : '🔒'),
        new ButtonBuilder()
            .setCustomId('rename_ticket_btn')
            .setLabel(isEn ? 'Rename' : 'Renommer')
            .setStyle(ButtonStyle.Primary)
            .setEmoji('✏️'),
        new ButtonBuilder()
            .setCustomId('save_logs')
            .setLabel(isEn ? 'Transcript' : 'Transcription')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('📂'),
        new ButtonBuilder()
            .setCustomId('close_ticket')
            .setLabel(isEn ? 'Close' : 'Fermer')
            .setStyle(ButtonStyle.Danger)
            .setEmoji('🗑️')
    );

    return [row1];
}

module.exports = {
    isTicketChannel,
    extractOwnerId,

    /**
     * Auto-Setup complet en 1 clic : Catégorie, Salon Panel public, Salon Logs staff, Rôle Support + Déploiement du Panel
     */
    async autoSetup(guild, client, providedRole = null) {
        const isEn = getLanguage(guild.id) === 'en';
        const tConf = ticketConfig.getTicketConfig(guild.id);
        const me = guild.members.me;

        // 1. Rôle Support (réutilise celui fourni, celui configuré ou crée un rôle dédié)
        let supportRole = providedRole || (tConf.supportRoleId ? guild.roles.cache.get(tConf.supportRoleId) : null);
        if (!supportRole) {
            supportRole = guild.roles.cache.find(r => r.name.toLowerCase().includes('support') && !r.managed) || null;
        }
        if (!supportRole && me?.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
            supportRole = await guild.roles.create({
                name: '🛡️ Support',
                color: COLORS.INFO,
                reason: '[ShieldGuard] Ticket Auto-Setup'
            }).catch(() => null);
        }

        // 2. Catégorie principale
        let category = tConf.categoryId ? guild.channels.cache.get(tConf.categoryId) : null;
        if (!category || category.type !== ChannelType.GuildCategory) {
            category = guild.channels.cache.find(c =>
                c.type === ChannelType.GuildCategory && /ticket|support/i.test(c.name)
            ) || null;
        }
        if (!category) {
            category = await guild.channels.create({
                name: isEn ? '🎫・SUPPORT & TICKETS' : '🎫・SUPPORT & TICKETS',
                type: ChannelType.GuildCategory,
                reason: '[ShieldGuard] Ticket Auto-Setup'
            });
        }

        // 3. Salon Panel public (lecture seule pour @everyone)
        let panelChannel = tConf.panelChannelId ? guild.channels.cache.get(tConf.panelChannelId) : null;
        if (!panelChannel || panelChannel.type !== ChannelType.GuildText) {
            panelChannel = await guild.channels.create({
                name: isEn ? '📩・open-a-ticket' : '📩・ouvrir-un-ticket',
                type: ChannelType.GuildText,
                parent: category.id,
                topic: isEn
                    ? '🎫 Official Support Desk — Use the panel below to open a private ticket.'
                    : '🎫 Centre de Support Officiel — Utilisez le panneau ci-dessous pour ouvrir un ticket privé.',
                permissionOverwrites: [
                    {
                        id: guild.roles.everyone.id,
                        allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory],
                        deny: [PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.AddReactions]
                    },
                    {
                        id: client.user.id,
                        allow: [
                            PermissionsBitField.Flags.ViewChannel,
                            PermissionsBitField.Flags.SendMessages,
                            PermissionsBitField.Flags.EmbedLinks,
                            PermissionsBitField.Flags.ManageMessages
                        ]
                    }
                ],
                reason: '[ShieldGuard] Ticket Auto-Setup'
            });
        }

        // 4. Salon Logs Tickets privé (Staff uniquement)
        let logChannel = tConf.logChannelId ? guild.channels.cache.get(tConf.logChannelId) : null;
        if (!logChannel || logChannel.type !== ChannelType.GuildText) {
            const logOverwrites = [
                {
                    id: guild.roles.everyone.id,
                    deny: [PermissionsBitField.Flags.ViewChannel]
                },
                {
                    id: client.user.id,
                    allow: [
                        PermissionsBitField.Flags.ViewChannel,
                        PermissionsBitField.Flags.SendMessages,
                        PermissionsBitField.Flags.EmbedLinks,
                        PermissionsBitField.Flags.AttachFiles
                    ]
                }
            ];
            if (supportRole) {
                logOverwrites.push({
                    id: supportRole.id,
                    allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory],
                    deny: [PermissionsBitField.Flags.SendMessages]
                });
            }

            logChannel = await guild.channels.create({
                name: isEn ? '📜・ticket-logs' : '📜・logs-tickets',
                type: ChannelType.GuildText,
                parent: category.id,
                topic: isEn ? '📜 ShieldGuard Ticket Transcripts & Audit Logs' : '📜 Archives & Transcriptions des Tickets ShieldGuard',
                permissionOverwrites: logOverwrites,
                reason: '[ShieldGuard] Ticket Auto-Setup'
            });
        }

        // 5. Sauvegarde configuration
        ticketConfig.updateTicketConfig(guild.id, {
            categoryId: category.id,
            supportRoleId: supportRole?.id || null,
            logChannelId: logChannel.id,
            panelChannelId: panelChannel.id
        });

        // 6. Déploiement immédiat du panneau stylisé
        const panelPayload = ticketConfig.buildTicketPanel(guild, client);
        const panelMsg = await panelChannel.send(panelPayload);
        ticketConfig.updateTicketConfig(guild.id, {
            panelChannelId: panelChannel.id,
            panelMessageId: panelMsg.id
        });

        return { category, panelChannel, logChannel, supportRole, panelMsg };
    },

    /**
     * Ouvre le formulaire Modal personnalisé pour la catégorie sélectionnée
     */
    async openTicketModal(interaction, categoryId = null) {
        const guild = interaction.guild;
        const tConf = ticketConfig.getTicketConfig(guild.id);
        const isEn = getLanguage(guild.id) === 'en';

        const categoryChannel = tConf.categoryId ? guild.channels.cache.get(tConf.categoryId) : null;
        if (!categoryChannel || categoryChannel.type !== ChannelType.GuildCategory) {
            return interaction.reply({
                content: isEn
                    ? '❌ **Configuration Error:** Tickets are not configured yet.\nAn administrator can run `/ticket auto-setup` to set everything up in 1 click.'
                    : '❌ **Erreur de configuration :** Le système de tickets n\'est pas encore configuré.\nUn administrateur peut lancer `/ticket auto-setup` pour tout créer en 1 clic.',
                flags: 64
            });
        }

        // Vérification du nombre maximal de tickets simultanés par utilisateur
        const openTickets = guild.channels.cache.filter(c =>
            c.type === ChannelType.GuildText &&
            c.parentId === categoryChannel.id &&
            extractOwnerId(c) === interaction.user.id
        );

        const maxAllowed = tConf.maxTicketsPerUser || 1;
        if (openTickets.size >= maxAllowed) {
            const list = openTickets.map(c => `<#${c.id}>`).join(', ');
            return interaction.reply({
                content: isEn
                    ? `⚠️ You already reached the limit of **${maxAllowed}** open ticket(s): ${list}`
                    : `⚠️ Tu as déjà atteint la limite de **${maxAllowed}** ticket(s) ouvert(s) : ${list}`,
                flags: 64
            });
        }

        const cat = ticketConfig.getCategoryById(guild.id, categoryId);
        const modal = new ModalBuilder()
            .setCustomId(`modal_create_ticket:${cat.id}`)
            .setTitle(`${ticketConfig.safeEmoji(cat.emoji)} ${cat.label}`.slice(0, 45));

        const subjectInput = new TextInputBuilder()
            .setCustomId('ticket_subject')
            .setLabel(isEn ? 'Subject of your request' : 'Sujet de votre demande')
            .setPlaceholder(isEn ? 'Summarize your request in a few words...' : 'Résumez votre demande en quelques mots...')
            .setStyle(TextInputStyle.Short)
            .setMaxLength(100)
            .setRequired(true);

        const detailsInput = new TextInputBuilder()
            .setCustomId('ticket_details')
            .setLabel(isEn ? 'Detailed explanation' : 'Expliquez votre demande en détail')
            .setPlaceholder(isEn ? 'Provide any helpful info, IDs or screenshots context...' : 'Donnez un maximum de détails pour accélérer la prise en charge...')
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
        const parts = interaction.customId.split(':');
        const categoryId = parts[1] || null;
        const subject = interaction.fields.getTextInputValue('ticket_subject')?.trim() || null;
        const details = interaction.fields.getTextInputValue('ticket_details')?.trim() || null;
        return await this.createTicket(interaction, client, { categoryId, subject, details });
    },

    /**
     * Crée le salon privé du ticket avec numérotation, rôle par catégorie, embed stylisé et 5 contrôles pro
     */
    async createTicket(interaction, client, { categoryId = null, subject = null, details = null } = {}) {
        const guild = interaction.guild;
        const tConf = ticketConfig.getTicketConfig(guild.id);
        const isEn = getLanguage(guild.id) === 'en';

        const categoryChannel = tConf.categoryId ? guild.channels.cache.get(tConf.categoryId) : null;
        if (!categoryChannel || categoryChannel.type !== ChannelType.GuildCategory) {
            return interaction.reply({
                content: isEn
                    ? '❌ Ticket category is missing. Ask an Admin to run `/ticket auto-setup`.'
                    : '❌ La catégorie des tickets est introuvable. Un admin doit exécuter `/ticket auto-setup`.',
                flags: 64
            });
        }

        const openTickets = guild.channels.cache.filter(c =>
            c.type === ChannelType.GuildText &&
            c.parentId === categoryChannel.id &&
            extractOwnerId(c) === interaction.user.id
        );
        const maxAllowed = tConf.maxTicketsPerUser || 1;
        if (openTickets.size >= maxAllowed) {
            return interaction.reply({
                content: isEn
                    ? `⚠️ You already have ${openTickets.size} open ticket(s): ${openTickets.map(c => `<#${c.id}>`).join(', ')}`
                    : `⚠️ Tu as déjà ${openTickets.size} ticket(s) ouvert(s) : ${openTickets.map(c => `<#${c.id}>`).join(', ')}`,
                flags: 64
            });
        }

        const lockKey = `${guild.id}-${interaction.user.id}`;
        if (openingLocks.has(lockKey)) {
            return interaction.reply({
                content: isEn ? '⏳ Your ticket is already being created, please wait...' : '⏳ Ton ticket est déjà en cours de création, patiente un instant...',
                flags: 64
            });
        }
        const lastOpenAt = ticketCreateCooldowns.get(lockKey) || 0;
        const cdLeft = Math.ceil((20000 - (Date.now() - lastOpenAt)) / 1000);
        if (cdLeft > 0) {
            return interaction.reply({
                content: isEn ? `⏳ Please wait **${cdLeft}s** before opening another ticket.` : `⏳ Merci d'attendre **${cdLeft}s** avant d'ouvrir un autre ticket.`,
                flags: 64
            });
        }

        openingLocks.add(lockKey);
        ticketCreateCooldowns.set(lockKey, Date.now());

        await interaction.reply({
            content: isEn ? '⏳ Creating your private support ticket...' : '⏳ Création de votre ticket privé en cours...',
            flags: 64
        });

        try {
            const cat = ticketConfig.getCategoryById(guild.id, categoryId);
            const num = ticketConfig.nextTicketNumber(guild.id);
            const numPad = String(num).padStart(4, '0');
            const safeUser = interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'user';
            const channelName = `${cat.prefix || 'ticket'}-${numPad}-${safeUser}`.slice(0, 45);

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
                        PermissionsBitField.Flags.ManageMessages,
                        PermissionsBitField.Flags.EmbedLinks,
                        PermissionsBitField.Flags.AttachFiles
                    ]
                }
            ];

            const pingRoles = [];
            const supportRole = tConf.supportRoleId ? guild.roles.cache.get(tConf.supportRoleId) : null;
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
                pingRoles.push(supportRole);
            }

            const catRole = cat.roleId && cat.roleId !== supportRole?.id ? guild.roles.cache.get(cat.roleId) : null;
            if (catRole) {
                permissionOverwrites.push({
                    id: catRole.id,
                    allow: [
                        PermissionsBitField.Flags.ViewChannel,
                        PermissionsBitField.Flags.SendMessages,
                        PermissionsBitField.Flags.ReadMessageHistory,
                        PermissionsBitField.Flags.AttachFiles,
                        PermissionsBitField.Flags.EmbedLinks
                    ]
                });
                pingRoles.push(catRole);
            }

            const channel = await guild.channels.create({
                name: channelName,
                type: ChannelType.GuildText,
                parent: categoryChannel.id,
                rateLimitPerUser: 2,
                topic: `Ticket #${numPad} | Cat:${cat.id} | Owner:${interaction.user.id} (${interaction.user.tag}) | Status:open`,
                permissionOverwrites
            });

            const defaultWelcome = isEn
                ? `👋 Hello {user}, welcome to your private ticket **#{number}**!\nOur team has been notified and will assist you shortly.`
                : `👋 Bonjour {user}, bienvenue dans votre ticket privé **#{number}** !\nNotre équipe a été prévenue et va vous répondre rapidement.`;

            const renderedWelcome = (tConf.welcomeMessage || defaultWelcome)
                .replace(/\\n/g, '\n')
                .replace(/{user}/g, `${interaction.user}`)
                .replace(/{username}/g, interaction.user.username)
                .replace(/{category}/g, `${ticketConfig.safeEmoji(cat.emoji)} ${cat.label}`)
                .replace(/{server}/g, guild.name)
                .replace(/{number}/g, numPad);

            const createdTs = Math.floor(interaction.user.createdTimestamp / 1000);
            let altBadge = '';
            try {
                const antiAlt = require('./antiAlt');
                const altCheck = antiAlt.analyzeMember(interaction.member, null, { isManualScan: true });
                if (altCheck && altCheck.score >= 45) {
                    altBadge = `\n⚠️ **Alerte Anti-Alt :** Score \`${altCheck.score}/100\` (${altCheck.level})`;
                }
            } catch {}

            const fields = [
                { name: isEn ? '👤 Creator' : '👤 Créateur', value: `${interaction.user} (\`${interaction.user.id}\`)\n📅 Compte : <t:${createdTs}:R>${altBadge}`, inline: true },
                { name: isEn ? '📂 Category' : '📂 Catégorie', value: `${ticketConfig.safeEmoji(cat.emoji)} **${cat.label}**`, inline: true },
                { name: isEn ? '🏷️ Status' : '🏷️ Statut', value: isEn ? '🟢 `Open`' : '🟢 `Ouvert`', inline: true }
            ];

            if (subject) {
                fields.push({ name: isEn ? '📌 Subject' : '📌 Sujet', value: `\`${subject}\``, inline: false });
            }
            if (details) {
                fields.push({ name: isEn ? '📝 Details' : '📝 Détails', value: `> ${details.slice(0, 950)}`, inline: false });
            }

            const welcomeEmbed = new EmbedBuilder()
                .setColor(ticketConfig.parseHexColor(cat.color || tConf.panelColor, COLORS.ACCENT))
                .setAuthor({
                    name: `${guild.name.toUpperCase()} • TICKET #${numPad}`,
                    iconURL: guild.iconURL({ dynamic: true }) || client.user.displayAvatarURL()
                })
                .setTitle(`${ticketConfig.safeEmoji(cat.emoji)} ${cat.label} — #${numPad}`)
                .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true, size: 256 }))
                .setDescription(`${renderedWelcome}\n\n${DIVIDER}`)
                .addFields(fields)
                .setFooter({
                    text: isEn
                        ? 'ShieldGuard Tickets • Use the controls below to manage this ticket'
                        : 'ShieldGuard Tickets • Utilisez les boutons ci-dessous pour gérer ce ticket',
                    iconURL: client.user.displayAvatarURL()
                })
                .setTimestamp();

            const components = buildTicketActionRows(isEn, { claimed: false, locked: false });
            const roleMentions = pingRoles.map(r => `${r}`).join(' ');
            const mentionContent = roleMentions ? `${interaction.user} • ${roleMentions}` : `${interaction.user}`;

            const initialMsg = await channel.send({
                content: mentionContent,
                embeds: [welcomeEmbed],
                components,
                allowedMentions: {
                    users: [interaction.user.id],
                    roles: pingRoles.map(r => r.id)
                }
            });

            await initialMsg.pin().catch(() => null);

            await interaction.editReply({
                content: isEn
                    ? `✅ Your ticket **#${numPad}** has been created: <#${channel.id}>`
                    : `✅ Votre ticket **#${numPad}** a été créé avec succès : <#${channel.id}>`
            });

            this.sendLog(guild, client, new EmbedBuilder()
                .setColor(COLORS.SUCCESS)
                .setTitle(isEn ? `🎫 Ticket #${numPad} Opened` : `🎫 Ticket #${numPad} Ouvert`)
                .addFields(
                    { name: isEn ? '👤 Creator' : '👤 Créateur', value: `${interaction.user} (\`${interaction.user.tag}\`)`, inline: true },
                    { name: isEn ? '📂 Category' : '📂 Catégorie', value: `${ticketConfig.safeEmoji(cat.emoji)} ${cat.label}`, inline: true },
                    { name: isEn ? '📁 Channel' : '📁 Salon', value: `<#${channel.id}>`, inline: true },
                    ...(subject ? [{ name: isEn ? '📌 Subject' : '📌 Sujet', value: subject, inline: false }] : [])
                )
                .setFooter({ text: 'ShieldGuard Ticket Logs' })
                .setTimestamp()
            );
            sendNotification(guild, 'ticket', {
                title: `Ticket #${numPad} — ${cat.label}`,
                description: `**Créateur :** ${interaction.user} (\`${interaction.user.id}\`)\n**Salon :** <#${channel.id}>${subject ? `\n**Sujet :** \`${subject}\`` : ''}`
            }).catch(() => {});
        } catch (error) {
            console.error('❌ Erreur création ticket:', error);
            await interaction.editReply({
                content: isEn
                    ? '❌ A critical error occurred while creating your ticket. Check bot permissions.'
                    : '❌ Une erreur critique est survenue lors de la création du ticket. Vérifiez les permissions du bot.'
            }).catch(() => {});
        } finally {
            openingLocks.delete(lockKey);
        }
    },

    /**
     * Prendre en charge (Claim) le ticket
     */
    async claimTicket(interaction, client) {
        const tConf = ticketConfig.getTicketConfig(interaction.guild.id);
        const isEn = getLanguage(interaction.guild.id) === 'en';

        if (!isStaffMember(interaction.member, tConf, null, interaction.channel)) {
            return interaction.reply({
                content: isEn ? '❌ Only staff members can claim a ticket.' : '❌ Seuls les membres du staff peuvent prendre en charge un ticket.',
                flags: 64
            });
        }

        const channel = interaction.channel;
        if (channel.topic && (channel.topic.includes('Claimed:') || channel.topic.includes('Pris en charge par'))) {
            return interaction.reply({
                content: isEn ? '⚠️ This ticket is already claimed.' : '⚠️ Ce ticket est déjà pris en charge.',
                flags: 64
            });
        }

        const isLocked = channel.topic?.includes('Locked:true') || false;
        const newTopic = `${channel.topic || ''} | Claimed:${interaction.user.id}`.slice(0, 1024);
        await channel.setTopic(newTopic).catch(() => null);

        await this.updateInitialControlPanel(channel, isEn, { claimed: true, locked: isLocked, claimerTag: `${interaction.user}` });

        await interaction.reply({
            embeds: [new EmbedBuilder()
                .setColor(COLORS.SUCCESS)
                .setDescription(isEn
                    ? `🙋‍♂️ **This ticket is now claimed by ${interaction.user}.**`
                    : `🙋‍♂️ **Ce ticket est désormais pris en charge par ${interaction.user}.**`)
            ]
        });

        this.sendLog(interaction.guild, client, new EmbedBuilder()
            .setColor(COLORS.WARNING)
            .setTitle(isEn ? '🙋‍♂️ Ticket Claimed' : '🙋‍♂️ Ticket Pris en Charge')
            .addFields(
                { name: isEn ? '📁 Channel' : '📁 Salon', value: `${channel} (\`${channel.name}\`)`, inline: true },
                { name: '👮 Staff', value: `${interaction.user} (\`${interaction.user.tag}\`)`, inline: true }
            )
            .setTimestamp()
        );
    },

    /**
     * Libérer (Unclaim) le ticket
     */
    async unclaimTicket(interaction) {
        const tConf = ticketConfig.getTicketConfig(interaction.guild.id);
        const isEn = getLanguage(interaction.guild.id) === 'en';

        if (!isStaffMember(interaction.member, tConf, null, interaction.channel)) {
            return interaction.reply({
                content: isEn ? '❌ Only staff members can unclaim a ticket.' : '❌ Seuls les membres du staff peuvent libérer un ticket.',
                flags: 64
            });
        }

        const channel = interaction.channel;
        const isLocked = channel.topic?.includes('Locked:true') || false;
        const cleanTopic = (channel.topic || '').replace(/\s*\|\s*Claimed:\d{17,20}/g, '').slice(0, 1024);
        await channel.setTopic(cleanTopic).catch(() => null);

        await this.updateInitialControlPanel(channel, isEn, { claimed: false, locked: isLocked });

        return interaction.reply({
            embeds: [new EmbedBuilder()
                .setColor(COLORS.INFO)
                .setDescription(isEn
                    ? `🔄 **${interaction.user} released this ticket.** Another staff member can now claim it.`
                    : `🔄 **${interaction.user} a libéré ce ticket.** Un autre membre du staff peut désormais le prendre en charge.`)
            ]
        });
    },

    /**
     * Verrouiller / Déverrouiller l'écriture du créateur dans le ticket
     */
    async toggleLockTicket(interaction, lock = true) {
        const tConf = ticketConfig.getTicketConfig(interaction.guild.id);
        const isEn = getLanguage(interaction.guild.id) === 'en';

        if (!isStaffMember(interaction.member, tConf, null, interaction.channel)) {
            return interaction.reply({
                content: isEn ? '❌ Only staff members can lock/unlock a ticket.' : '❌ Seuls les membres du staff peuvent verrouiller/déverrouiller un ticket.',
                flags: 64
            });
        }

        const channel = interaction.channel;
        const ownerId = extractOwnerId(channel);
        if (ownerId) {
            await channel.permissionOverwrites.edit(ownerId, {
                SendMessages: !lock
            }).catch(() => {});
        }

        const isClaimed = channel.topic?.includes('Claimed:') || false;
        let nextTopic = (channel.topic || '').replace(/\s*\|\s*Locked:(true|false)/g, '');
        if (lock) nextTopic += ' | Locked:true';
        await channel.setTopic(nextTopic.slice(0, 1024)).catch(() => null);

        await this.updateInitialControlPanel(channel, isEn, { claimed: isClaimed, locked: lock });

        return interaction.reply({
            embeds: [new EmbedBuilder()
                .setColor(lock ? COLORS.WARNING : COLORS.SUCCESS)
                .setDescription(lock
                    ? (isEn ? `🔒 **Ticket locked by ${interaction.user}.** The creator can no longer send messages.` : `🔒 **Ticket verrouillé par ${interaction.user}.** Le créateur ne peut plus écrire pour le moment.`)
                    : (isEn ? `🔓 **Ticket unlocked by ${interaction.user}.** The creator can write again.` : `🔓 **Ticket déverrouillé par ${interaction.user}.** Le créateur peut à nouveau écrire.`))
            ]
        });
    },

    /**
     * Ouvre un Modal rapide pour renommer le salon du ticket
     */
    async openRenameModal(interaction) {
        const tConf = ticketConfig.getTicketConfig(interaction.guild.id);
        const isEn = getLanguage(interaction.guild.id) === 'en';

        if (!isStaffMember(interaction.member, tConf, null, interaction.channel)) {
            return interaction.reply({
                content: isEn ? '❌ Only staff members can rename a ticket.' : '❌ Seuls les membres du staff peuvent renommer un ticket.',
                flags: 64
            });
        }

        const modal = new ModalBuilder()
            .setCustomId('modal_rename_ticket')
            .setTitle(isEn ? '✏️ Rename Ticket' : '✏️ Renommer le Ticket');

        modal.addComponents(
            new ActionRowBuilder().addComponents(
                new TextInputBuilder()
                    .setCustomId('ticket_new_name')
                    .setLabel(isEn ? 'New channel name' : 'Nouveau nom du salon')
                    .setPlaceholder(isEn ? 'e.g. vip-partnership-001' : 'ex: partenariat-vip-001')
                    .setValue(interaction.channel.name.slice(0, 40))
                    .setStyle(TextInputStyle.Short)
                    .setMaxLength(40)
                    .setRequired(true)
            )
        );

        return await interaction.showModal(modal);
    },

    async handleRenameModal(interaction) {
        const isEn = getLanguage(interaction.guild.id) === 'en';
        const raw = interaction.fields.getTextInputValue('ticket_new_name') || '';
        const clean = raw.toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 45) || 'ticket';
        await interaction.channel.setName(clean).catch(() => {});

        return interaction.reply({
            embeds: [new EmbedBuilder()
                .setColor(COLORS.INFO)
                .setDescription(isEn
                    ? `✏️ Ticket renamed to **\`${clean}\`** by ${interaction.user}.`
                    : `✏️ Ticket renommé en **\`${clean}\`** par ${interaction.user}.`)
            ]
        });
    },

    /**
     * Met à jour le message épinglé d'origine (boutons + badge de statut)
     */
    async updateInitialControlPanel(channel, isEn, { claimed = false, locked = false, claimerTag = null } = {}) {
        try {
            const pinned = await channel.messages.fetchPinned().catch(() => null);
            const initialMsg = pinned?.find(m => m.author?.id === channel.client?.user?.id && m.components?.length > 0);
            if (!initialMsg) return;

            const newRows = buildTicketActionRows(isEn, { claimed, locked });
            const edits = { components: newRows };

            if (initialMsg.embeds?.length > 0) {
                const updatedEmbed = EmbedBuilder.from(initialMsg.embeds[0]);
                const fields = updatedEmbed.data.fields || [];
                const statusIdx = fields.findIndex(f => f.name.includes('Status') || f.name.includes('Statut'));
                if (statusIdx !== -1) {
                    let badge;
                    if (locked) {
                        badge = isEn ? '🔒 `Locked`' : '🔒 `Verrouillé`';
                    } else if (claimed) {
                        badge = claimerTag
                            ? (isEn ? `🟡 Claimed (${claimerTag})` : `🟡 Pris en charge (${claimerTag})`)
                            : (isEn ? '🟡 `Claimed`' : '🟡 `Pris en charge`');
                    } else {
                        badge = isEn ? '🟢 `Open`' : '🟢 `Ouvert`';
                    }
                    fields[statusIdx].value = badge;
                    updatedEmbed.setFields(fields);
                    edits.embeds = [updatedEmbed];
                }
            }

            await initialMsg.edit(edits).catch(() => null);
        } catch {}
    },

    /**
     * Demande confirmation avant fermeture définitive
     */
    async closeTicket(interaction) {
        const tConf = ticketConfig.getTicketConfig(interaction.guild.id);
        const isEn = getLanguage(interaction.guild.id) === 'en';

        if (!canManageTicket(interaction, tConf)) {
            return interaction.reply({
                content: isEn
                    ? '❌ Only the ticket creator or staff members can close this ticket.'
                    : '❌ Seul le créateur du ticket ou un membre du staff peut fermer ce ticket.',
                flags: 64
            });
        }

        const confirmEmbed = new EmbedBuilder()
            .setColor(COLORS.DANGER)
            .setTitle(isEn ? '🔒 Close Ticket Confirmation' : '🔒 Confirmation de Fermeture')
            .setDescription(
                isEn
                    ? 'Are you sure you want to permanently close this ticket?\nA complete transcript will be archived to staff logs and sent to the creator.'
                    : 'Es-tu sûr de vouloir fermer ce ticket définitivement ?\nUne transcription complète sera archivée dans les logs et envoyée en MP au créateur.'
            );

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('confirm_close_ticket')
                .setLabel(isEn ? 'Confirm Closure' : 'Confirmer la fermeture')
                .setStyle(ButtonStyle.Danger)
                .setEmoji('🗑️'),
            new ButtonBuilder()
                .setCustomId('cancel_close_ticket')
                .setLabel(isEn ? 'Cancel' : 'Annuler')
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('↩️')
        );

        await interaction.reply({ embeds: [confirmEmbed], components: [row] });
    },

    async cancelClose(interaction) {
        const isEn = getLanguage(interaction.guild?.id) === 'en';
        await interaction.message.delete().catch(() => null);
        await interaction.reply({
            content: isEn ? '✅ Ticket closure cancelled.' : '✅ Fermeture annulée.',
            flags: 64
        });
    },

    async confirmClose(interaction, client) {
        const channel = interaction.channel;
        const guild = interaction.guild;
        const tConf = ticketConfig.getTicketConfig(guild.id);
        const isEn = getLanguage(guild.id) === 'en';

        if (!canManageTicket(interaction, tConf)) {
            return interaction.reply({
                content: isEn
                    ? '❌ Only the ticket creator or staff can confirm closure.'
                    : '❌ Seul le créateur du ticket ou un membre du staff peut confirmer la fermeture.',
                flags: 64
            });
        }

        if (closingChannels.has(channel.id)) {
            return interaction.reply({
                content: isEn ? '⏳ This ticket is already closing.' : '⏳ Ce ticket est déjà en cours de fermeture.',
                flags: 64
            });
        }
        closingChannels.add(channel.id);
        setTimeout(() => closingChannels.delete(channel.id), 15000);

        await interaction.reply({
            content: isEn
                ? '🔒 **Closing ticket...** Archiving transcript and deleting channel in 5 seconds.'
                : '🔒 **Fermeture du ticket en cours...** Archivage de la transcription et suppression dans 5 secondes.'
        });

        let transcriptAttachment = null;
        try {
            const useHtml = subManager.hasFeature(guild.id, 'html_transcripts') && tConf.htmlTranscripts !== false;
            if (useHtml) {
                const html = await generateHtmlTranscript(channel, isEn);
                const dir = path.join(process.cwd(), 'data', 'transcripts', guild.id);
                if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
                const fileName = `${channel.name}-${Date.now()}.html`;
                fs.writeFileSync(path.join(dir, fileName), html, 'utf8');
                transcriptAttachment = new AttachmentBuilder(Buffer.from(html, 'utf-8'), { name: `transcript-${channel.name}.html` });
            } else {
                const transcript = await this.generateTranscriptString(channel, isEn);
                const buffer = Buffer.from(transcript, 'utf-8');
                transcriptAttachment = new AttachmentBuilder(buffer, { name: `transcript-${channel.name}.txt` });
            }
        } catch (e) {
            console.error('Échec génération transcript:', e.message);
        }

        const ownerId = extractOwnerId(channel);
        const logEmbed = new EmbedBuilder()
            .setColor(COLORS.DANGER)
            .setTitle(isEn ? '🔒 Ticket Closed & Archived' : '🔒 Ticket Fermé & Archivé')
            .setDescription(isEn
                ? `Ticket **\`${channel.name}\`** has been closed and archived.`
                : `Le ticket **\`${channel.name}\`** a été fermé et archivé.`)
            .addFields(
                { name: isEn ? '📁 Channel' : '📁 Salon', value: `\`${channel.name}\` (\`${channel.id}\`)`, inline: true },
                { name: isEn ? '👮 Closed by' : '👮 Fermé par', value: `${interaction.user} (\`${interaction.user.tag}\`)`, inline: true },
                ...(ownerId ? [{ name: isEn ? '👤 Creator' : '👤 Créateur', value: `<@${ownerId}>`, inline: true }] : [])
            )
            .setFooter({ text: 'ShieldGuard Ticket Archive' })
            .setTimestamp();

        await this.sendLog(guild, client, logEmbed, transcriptAttachment);

        if (ownerId && transcriptAttachment) {
            try {
                const creator = await client.users.fetch(ownerId).catch(() => null);
                if (creator) {
                    await creator.send({
                        embeds: [new EmbedBuilder()
                            .setColor(COLORS.ACCENT)
                            .setTitle(isEn ? `📂 Ticket Transcript — ${guild.name}` : `📂 Transcription Ticket — ${guild.name}`)
                            .setDescription(isEn
                                ? `Your ticket **\`${channel.name}\`** has been closed by **${interaction.user.tag}**.\nFind your full conversation archive attached below.`
                                : `Votre ticket **\`${channel.name}\`** a été fermé par **${interaction.user.tag}**.\nRetrouvez ci-dessous l'archive complète de la discussion.`)
                            .setTimestamp()
                        ],
                        files: [transcriptAttachment]
                    }).catch(() => null);
                }
            } catch {}
        }

        const deleteTimer = setTimeout(async () => {
            await channel.delete().catch(() => null);
        }, 5000);
        if (typeof deleteTimer.unref === 'function') deleteTimer.unref();
    },

    async saveLogs(interaction) {
        const isEn = getLanguage(interaction.guild?.id) === 'en';
        await interaction.reply({
            content: isEn ? '⏳ Generating full transcript...' : '⏳ Génération de la transcription complète...',
            flags: 64
        });

        try {
            const transcript = await this.generateTranscriptString(interaction.channel, isEn);
            const buffer = Buffer.from(transcript, 'utf-8');
            const attachment = new AttachmentBuilder(buffer, { name: `transcript-${interaction.channel.name}.txt` });

            await interaction.followUp({
                content: isEn
                    ? '📂 Here is the complete transcript of this ticket:'
                    : '📂 Voici la transcription complète de ce ticket :',
                files: [attachment],
                flags: 64
            });
        } catch (error) {
            console.error('Erreur export logs:', error);
            await interaction.followUp({
                content: isEn ? '❌ Unable to export ticket logs.' : '❌ Impossible d\'exporter les logs du ticket.',
                flags: 64
            });
        }
    },

    async generateTranscriptString(channel, isEn = false) {
        const maxMessages = 500;
        const collected = [];
        let lastId = undefined;

        while (collected.length < maxMessages) {
            const options = { limit: 100 };
            if (lastId) options.before = lastId;
            const batch = await channel.messages.fetch(options).catch(() => null);
            if (!batch || batch.size === 0) break;

            for (const msg of batch.values()) collected.push(msg);
            lastId = batch.last().id;
            if (batch.size < 100) break;
        }

        const locale = isEn ? 'en-US' : 'fr-FR';
        let transcript = `========================================================\n`;
        transcript += `📝 TICKET TRANSCRIPT - ${channel.name}\n`;
        transcript += `🆔 Channel ID : ${channel.id}\n`;
        transcript += `🏷️ Topic      : ${channel.topic || 'N/A'}\n`;
        transcript += `📅 Exported   : ${new Date().toLocaleString(locale)}\n`;
        transcript += `💬 Messages   : ${collected.length}\n`;
        transcript += `========================================================\n\n`;

        for (const msg of collected.reverse()) {
            const time = msg.createdAt.toLocaleString(locale);
            const author = msg.author?.tag || 'Unknown';
            const content = msg.cleanContent || (msg.embeds.length > 0 ? '[Embed]' : '[Attachment]');
            transcript += `[${time}] ${author} : ${content}\n`;
            if (msg.attachments.size > 0) {
                msg.attachments.forEach(att => {
                    transcript += ` -> Attachment : ${att.url}\n`;
                });
            }
        }

        transcript += `\n========================================================\n`;
        transcript += `End of transcript (${collected.length} messages archived).\n`;
        transcript += `ShieldGuard Ticket Pro System\n`;
        transcript += `========================================================\n`;
        return transcript;
    },

    async sendLog(guild, client, embed, file = null) {
        const tConf = ticketConfig.getTicketConfig(guild.id);
        const logChannelId = tConf.logChannelId;
        if (!logChannelId) return;

        const logChannel = guild.channels.cache.get(logChannelId)
            || await guild.channels.fetch(logChannelId).catch(() => null);
        if (!logChannel || !logChannel.isTextBased()) return;

        const payload = { embeds: [embed] };
        if (file) payload.files = [file];
        await logChannel.send(payload).catch(() => null);
    },

    // ========================================================
    // 🎨 STUDIO DE PERSONNALISATION INTERACTIF (/ticket custom)
    // ========================================================
    async handleCustomButton(interaction, client) {
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        if (!interaction.member?.permissions?.has(PermissionsBitField.Flags.ManageChannels)) {
            return interaction.reply({
                content: isEn ? '❌ Manage Channels permission required.' : '❌ Permission Gérer les salons requise.',
                flags: 64
            });
        }

        const conf = ticketConfig.getTicketConfig(guild.id);
        const id = interaction.customId;

        if (id === 'ticket_custom_text') {
            const modal = new ModalBuilder()
                .setCustomId('ticket_custom_modal_text')
                .setTitle(isEn ? '✏️ Customize Panel Text' : '✏️ Personnaliser les Textes');

            modal.addComponents(
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder()
                        .setCustomId('panel_title')
                        .setLabel(isEn ? 'Panel Title' : 'Titre du Panneau')
                        .setValue(conf.panelTitle || (isEn ? '🎫 Support & Assistance Center' : '🎫 Centre de Support & Assistance'))
                        .setStyle(TextInputStyle.Short)
                        .setMaxLength(120)
                        .setRequired(true)
                ),
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder()
                        .setCustomId('panel_desc')
                        .setLabel(isEn ? 'Description ({server}, {support}, \\n)' : 'Description ({server}, {support}, \\n)')
                        .setValue(conf.panelDescription || (isEn
                            ? 'Welcome to **{server}** support desk.\nSelect a category below to open a private ticket.'
                            : 'Bienvenue sur le support de **{server}**.\nSélectionnez une catégorie ci-dessous pour ouvrir un ticket privé.'))
                        .setStyle(TextInputStyle.Paragraph)
                        .setMaxLength(1500)
                        .setRequired(true)
                ),
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder()
                        .setCustomId('panel_footer')
                        .setLabel(isEn ? 'Footer Text (optional)' : 'Pied de page / Footer (optionnel)')
                        .setValue(conf.panelFooter || '')
                        .setPlaceholder(isEn ? 'ShieldGuard Tickets • 24/7 Support' : 'ShieldGuard Tickets • Support 24/7')
                        .setStyle(TextInputStyle.Short)
                        .setMaxLength(120)
                        .setRequired(false)
                )
            );
            return await interaction.showModal(modal);
        }

        if (id === 'ticket_custom_visual') {
            const modal = new ModalBuilder()
                .setCustomId('ticket_custom_modal_visual')
                .setTitle(isEn ? '🎨 Customize Colors & Images' : '🎨 Couleurs & Images du Panel');

            modal.addComponents(
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder()
                        .setCustomId('panel_color')
                        .setLabel(isEn ? 'Accent Hex Color (e.g. #ED4245, #5865F2)' : 'Couleur Hex (ex: #ED4245, #5865F2, #2ECC71)')
                        .setValue(ticketConfig.formatHexColor(conf.panelColor))
                        .setStyle(TextInputStyle.Short)
                        .setMaxLength(10)
                        .setRequired(true)
                ),
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder()
                        .setCustomId('panel_banner')
                        .setLabel(isEn ? 'Banner Image URL (leave empty for none)' : 'URL Bannière (laisser vide pour aucune)')
                        .setValue(conf.panelBanner || '')
                        .setPlaceholder('https://...')
                        .setStyle(TextInputStyle.Short)
                        .setMaxLength(300)
                        .setRequired(false)
                ),
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder()
                        .setCustomId('panel_thumbnail')
                        .setLabel(isEn ? 'Thumbnail ("auto", "none", or https:// URL)' : 'Miniature ("auto", "none", ou URL https://)')
                        .setValue(conf.panelThumbnail || 'auto')
                        .setStyle(TextInputStyle.Short)
                        .setMaxLength(300)
                        .setRequired(false)
                )
            );
            return await interaction.showModal(modal);
        }

        if (id === 'ticket_custom_welcome') {
            const modal = new ModalBuilder()
                .setCustomId('ticket_custom_modal_welcome')
                .setTitle(isEn ? '👋 Ticket Welcome & Limit' : '👋 Accueil Ticket & Limite');

            modal.addComponents(
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder()
                        .setCustomId('welcome_msg')
                        .setLabel(isEn ? 'Welcome ({user}, {category}, {number})' : 'Message accueil ({user}, {category}, {number})')
                        .setValue(conf.welcomeMessage || (isEn
                            ? '👋 Hello {user}, welcome to ticket **#{number}** ({category})!\nA staff member will assist you shortly.'
                            : '👋 Bonjour {user}, bienvenue dans le ticket **#{number}** ({category}) !\nUn membre du staff va vous répondre très vite.'))
                        .setStyle(TextInputStyle.Paragraph)
                        .setMaxLength(1000)
                        .setRequired(true)
                ),
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder()
                        .setCustomId('max_tickets')
                        .setLabel(isEn ? 'Max open tickets per user (1 to 5)' : 'Max tickets ouverts par membre (1 à 5)')
                        .setValue(String(conf.maxTicketsPerUser || 1))
                        .setStyle(TextInputStyle.Short)
                        .setMaxLength(2)
                        .setRequired(true)
                )
            );
            return await interaction.showModal(modal);
        }

        if (id === 'ticket_custom_toggle_style') {
            const nextStyle = conf.panelStyle === 'buttons' ? 'menu' : 'buttons';
            ticketConfig.updateTicketConfig(guild.id, { panelStyle: nextStyle });
            await ticketConfig.syncLivePanel(guild, client).catch(() => {});
            const view = ticketConfig.buildCustomizerView(guild, client);
            return await interaction.update(view);
        }

        if (id === 'ticket_custom_reset') {
            ticketConfig.resetPanelAppearance(guild.id);
            await ticketConfig.syncLivePanel(guild, client).catch(() => {});
            const view = ticketConfig.buildCustomizerView(guild, client);
            return await interaction.update(view);
        }

        if (id === 'ticket_custom_sync') {
            const synced = await ticketConfig.syncLivePanel(guild, client).catch(() => false);
            if (synced) {
                return interaction.reply({
                    content: isEn
                        ? `✅ Live ticket panel updated in <#${conf.panelChannelId}>!`
                        : `✅ Panneau de tickets mis à jour en direct dans <#${conf.panelChannelId}> !`,
                    flags: 64
                });
            }
            // Sinon déploie directement dans le salon actuel
            const panelPayload = ticketConfig.buildTicketPanel(guild, client);
            const sent = await interaction.channel.send(panelPayload);
            ticketConfig.updateTicketConfig(guild.id, {
                panelChannelId: interaction.channel.id,
                panelMessageId: sent.id
            });
            const view = ticketConfig.buildCustomizerView(guild, client);
            await interaction.update(view).catch(() => {});
            return interaction.followUp({
                content: isEn
                    ? `🚀 Ticket panel deployed in ${interaction.channel}! Future edits will sync automatically.`
                    : `🚀 Panneau de tickets déployé dans ${interaction.channel} ! Les prochaines modifications se synchroniseront automatiquement.`,
                flags: 64
            }).catch(() => {});
        }
    },

    async handleCustomModal(interaction, client) {
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const id = interaction.customId;

        if (id === 'ticket_custom_modal_text') {
            const title = interaction.fields.getTextInputValue('panel_title')?.trim() || null;
            const desc = interaction.fields.getTextInputValue('panel_desc')?.trim() || null;
            const footer = interaction.fields.getTextInputValue('panel_footer')?.trim() || null;
            ticketConfig.updateTicketConfig(guild.id, {
                panelTitle: title,
                panelDescription: desc,
                panelFooter: footer
            });
        } else if (id === 'ticket_custom_modal_visual') {
            const colorRaw = interaction.fields.getTextInputValue('panel_color')?.trim() || '#ED4245';
            const bannerRaw = interaction.fields.getTextInputValue('panel_banner')?.trim() || '';
            const thumbRaw = interaction.fields.getTextInputValue('panel_thumbnail')?.trim() || 'auto';

            ticketConfig.updateTicketConfig(guild.id, {
                panelColor: ticketConfig.formatHexColor(colorRaw),
                panelBanner: ticketConfig.isValidUrl(bannerRaw) ? bannerRaw : null,
                panelThumbnail: (thumbRaw === 'auto' || thumbRaw === 'none' || ticketConfig.isValidUrl(thumbRaw)) ? thumbRaw : 'auto'
            });
        } else if (id === 'ticket_custom_modal_welcome') {
            const welcomeMsg = interaction.fields.getTextInputValue('welcome_msg')?.trim() || null;
            const parsedMax = parseInt(interaction.fields.getTextInputValue('max_tickets'), 10);
            const maxTickets = Number.isInteger(parsedMax) ? Math.min(5, Math.max(1, parsedMax)) : 1;

            ticketConfig.updateTicketConfig(guild.id, {
                welcomeMessage: welcomeMsg,
                maxTicketsPerUser: maxTickets
            });
        }

        const synced = await ticketConfig.syncLivePanel(guild, client).catch(() => false);
        const view = ticketConfig.buildCustomizerView(guild, client);

        if (interaction.isFromMessage()) {
            await interaction.update(view).catch(() => {});
            return interaction.followUp({
                content: synced
                    ? (isEn ? '✅ Changes saved & live panel synced!' : '✅ Modifications enregistrées et panneau en direct synchronisé !')
                    : (isEn ? '✅ Changes saved! Click **🚀 Publish** when ready.' : '✅ Modifications enregistrées ! Clique sur **🚀 Publier** pour déployer.'),
                flags: 64
            }).catch(() => {});
        }

        return interaction.reply({ ...view, flags: 64 });
    }
};
