/**
 * @file botInfo.js
 * @description Présentation officielle ultra-clean et mise à jour en temps réel de ShieldGuard (Salon : 1577049234497216536)
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ContainerBuilder,
    SectionBuilder,
    ThumbnailBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    MessageFlags
} = require('discord.js');
const fs = require('fs');
const path = require('path');
const { atomicWriteJson } = require('./guildConfig');

const INFO_CHANNEL_ID = process.env.INFO_CHANNEL_ID || "1577049234497216536";
const STORAGE_FILE = path.join(process.cwd(), 'data', 'bot_info_storage.json');
const SUPPORT_URL = "https://discord.gg/xzFhXQU9WR";
const RED_ACCENT = 0x38BDF8;

let infoMessage = null;
let infoInterval = null;
let isUpdatingInfo = false;
let lastInfoHash = "";

const log = (m) => console.log(`\x1b[36m[BOT-INFO]\x1b[0m ${m}`);

function getStoredMessageId() {
    try {
        if (!fs.existsSync(STORAGE_FILE)) return null;
        const data = JSON.parse(fs.readFileSync(STORAGE_FILE, 'utf8') || '{}');
        return data.messageId || null;
    } catch {
        return null;
    }
}

function saveMessageId(id) {
    try {
        atomicWriteJson(STORAGE_FILE, {
            messageId: id,
            channelId: INFO_CHANNEL_ID,
            updatedAt: new Date().toISOString()
        });
    } catch (e) {
        log(`Erreur sauvegarde bot_info_storage: ${e.message}`);
    }
}

function getInviteUrl(client) {
    const clientId = client?.user?.id || process.env.CLIENT_ID || "123456789012345678";
    return `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=8&scope=bot%20applications.commands`;
}

function buildBotInfoEmbed(client) {
    const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
    const totalServers = client.guilds.cache.size;
    const totalCommands = client.commands.size || 56;
    const ping = Math.max(0, Math.round(client.ws.ping));
    const uptimeStamp = Math.floor((Date.now() - (client.uptime || 0)) / 1000);
    const avatar = client.user?.displayAvatarURL({ dynamic: true, size: 256 });

    return new EmbedBuilder()
        .setColor(RED_ACCENT)
        .setAuthor({
            name: 'SHIELDGUARD v10.0 • PROTECTION & DASHBOARD TEMPS RÉEL',
            iconURL: avatar
        })
        .setDescription(
            `Sécurité **Anti-Raid / Anti-Nuke**, **Tickets Pro**, **Économie & Boutique**, **195+ Radios 24/7**, **Cartes PNG HD** & **Dashboard Web Temps Réel** — 100 % gratuit et bilingue **FR / EN**.\n\n` +
            `🟢 <t:${uptimeStamp}:R>  •  📡 \`${ping} ms\`  •  🏰 \`${totalServers.toLocaleString()}\` serv.  •  👥 \`${totalMembers.toLocaleString()}\` membres  •  📦 \`${totalCommands}\` cmd`
        )
        .addFields(
            {
                name: '🛡️ Protection & Gestion',
                value:
                    `• Anti-Raid, Anti-Nuke, Honeypot & Quarantaine\n` +
                    `• ServerGuard Rollback, Backups & Logs 6 Flux\n` +
                    `• Vocaux Privés Auto (10 boutons) & Modération`,
                inline: true
            },
            {
                name: '✨ Studios & Communauté',
                value:
                    `• Tickets Pro Studio V3 (6 thèmes + simulateur)\n` +
                    `• Économie, Boutique Rôles, XP Vocal & AFK\n` +
                    `• 195+ Radios 24/7, Cartes HD Bienvenue & Rang`,
                inline: true
            },
            {
                name: '⚡ Démarrage Rapide',
                value: `Invitez le bot, placez son rôle en haut, puis lancez \`/setup\`, \`/help\` ou gérez tout en direct sur le **Panel Web**.`,
                inline: false
            }
        )
        .setThumbnail(avatar)
        .setFooter({
            text: 'ShieldGuard v10.0 • Synchro Temps Réel',
            iconURL: avatar
        })
        .setTimestamp();
}

function buildBotInfoComponents(client) {
    const inviteUrl = getInviteUrl(client);
    const { getWebBaseUrl } = require('./webApi');

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel('Panel Web')
            .setEmoji('🌐')
            .setStyle(ButtonStyle.Link)
            .setURL(getWebBaseUrl()),
        new ButtonBuilder()
            .setLabel('Inviter ShieldGuard')
            .setEmoji('➕')
            .setStyle(ButtonStyle.Link)
            .setURL(inviteUrl),
        new ButtonBuilder()
            .setLabel('Serveur Support')
            .setEmoji('💬')
            .setStyle(ButtonStyle.Link)
            .setURL(SUPPORT_URL),
        new ButtonBuilder()
            .setCustomId('btn_botinfo_refresh')
            .setLabel('Actualiser')
            .setEmoji('🔄')
            .setStyle(ButtonStyle.Primary)
    );

    return [row];
}

/**
 * Retrouve le message d'info existant et supprime tout éventuel doublon
 */
async function findOrRecoverMessage(channel, client) {
    if (infoMessage) return infoMessage;

    const storedId = getStoredMessageId();
    if (storedId) {
        const fetched = await channel.messages.fetch(storedId).catch(() => null);
        if (fetched) {
            infoMessage = fetched;
            return infoMessage;
        }
    }

    const recent = await channel.messages.fetch({ limit: 15 }).catch(() => null);
    if (recent) {
        const botMsgs = Array.from(recent.values()).filter(m => m.author.id === client.user?.id);
        if (botMsgs.length > 0) {
            infoMessage = botMsgs[0];
            saveMessageId(infoMessage.id);
            for (const extra of botMsgs.slice(1)) {
                await extra.delete().catch(() => {});
            }
            return infoMessage;
        }
    }

    return null;
}

function buildBotInfoPayload(client) {
    const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
    const totalServers = client.guilds.cache.size;
    const totalCommands = client.commands.size || 53;
    const ping = Math.max(0, Math.round(client.ws.ping));
    const uptimeStamp = Math.floor((Date.now() - (client.uptime || 0)) / 1000);
    const avatar = client.user?.displayAvatarURL({ extension: 'png', size: 256 });
    const [row] = buildBotInfoComponents(client);

    const headerText =
        `## 🛡️ ShieldGuard v10.0\n` +
        `-# Suite Tout-en-Un • Sécurité 24/7, Musique HD & Dashboard Temps Réel\n\n` +
        `Protégez, automatisez et pilotez votre serveur Discord en direct depuis une interface moderne, rapide et 100 % bilingue **FR / EN**.`;

    const container = new ContainerBuilder().setAccentColor(0x38BDF8);

    if (avatar && /^https?:\/\//i.test(avatar)) {
        container.addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(headerText))
                .setThumbnailAccessory(new ThumbnailBuilder().setURL(avatar))
        );
    } else {
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent(headerText));
    }

    container
        .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `### 📡 Statut en Temps Réel\n` +
                `🟢 **En ligne** <t:${uptimeStamp}:R>  •  ⚡ \`${ping} ms\`  •  🏰 \`${totalServers.toLocaleString()}\` serveurs  •  👥 \`${totalMembers.toLocaleString()}\` membres  •  📦 \`${totalCommands}\` commandes`
            )
        )
        .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `### 🧩 Systèmes Intégrés\n` +
                `🛡️ **Protection 24/7** — Anti-Raid rétroactif, Pause Invitations, Anti-Nuke, Anti-Webhook, Honeypot & Quarantaine\n` +
                `🎫 **Studios & Communauté** — Tickets Pro V3, Économie & Boutique, Niveaux XP, Cartes HD & Reaction Roles\n` +
                `🎵 **Audio & Utilitaires** — Musique HD 48kHz, Radios 24/7, Vocaux Privés Auto, Logs 6 Flux & \`/nuke\`\n\n` +
                `-# 🚀 Démarrage rapide : placez le rôle **ShieldGuard** en haut de votre serveur puis lancez \`/setup\` ou ouvrez le **Panel Web**.`
            )
        )
        .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
        .addActionRowComponents(row);

    return { components: [container], flags: MessageFlags.IsComponentsV2 };
}

/**
 * Publie ou met à jour en temps réel le panneau officiel (1577049234497216536)
 */
async function publishBotInfo(client, force = false) {
    if (isUpdatingInfo || !client?.isReady?.()) return;
    isUpdatingInfo = true;

    try {
        const channel = await client.channels.fetch(INFO_CHANNEL_ID).catch(() => null);
        if (!channel || !channel.isTextBased()) {
            log(`Salon info ${INFO_CHANNEL_ID} introuvable ou non textuel.`);
            return;
        }

        const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
        const totalServers = client.guilds.cache.size;
        const ping = Math.round(client.ws.ping);
        const hash = `v10-${totalServers}-${totalMembers}-${ping}-${client.commands.size}`;

        if (!force && hash === lastInfoHash && infoMessage) return;
        lastInfoHash = hash;

        const payload = buildBotInfoPayload(client);
        const existing = await findOrRecoverMessage(channel, client);

        if (existing) {
            const isLegacyEmbed = Boolean(existing.embeds?.length);
            if (isLegacyEmbed) {
                await existing.delete().catch(() => {});
                infoMessage = await channel.send(payload);
                saveMessageId(infoMessage.id);
                log(`✨ Ancien message d'infos migré vers Components V2 (ID: ${infoMessage.id}).`);
            } else {
                await existing.edit(payload).catch(async (err) => {
                    if (err.code === 10008 || err.code === 50006) {
                        await existing.delete().catch(() => {});
                        infoMessage = await channel.send(payload);
                        saveMessageId(infoMessage.id);
                        log(`✨ Message d'infos recréé proprement.`);
                    }
                });
            }
        } else {
            infoMessage = await channel.send(payload);
            saveMessageId(infoMessage.id);
            log(`✨ Message d'informations officiel créé dans ${INFO_CHANNEL_ID} (ID: ${infoMessage.id})`);
        }
    } catch (err) {
        log(`Erreur publication bot-info: ${err.message}`);
    } finally {
        isUpdatingInfo = false;
    }
}

/**
 * Gère le clic sur le bouton Actualiser
 */
async function handleRefreshButton(interaction, client) {
    await interaction.deferUpdate().catch(() => {});
    await publishBotInfo(client, true);
}

/**
 * Démarre l'actualisation automatique en temps réel (toutes les 30s)
 */
function startBotInfoAutoRefresh(client) {
    if (infoInterval) clearInterval(infoInterval);
    infoInterval = setInterval(() => {
        publishBotInfo(client, false).catch(() => {});
    }, 30000);
    if (client?._intervals) client._intervals.add(infoInterval);
    if (typeof infoInterval.unref === 'function') infoInterval.unref();
    log(`✅ Présentation temps réel active (Cycle 30s) sur ${INFO_CHANNEL_ID}`);
}

module.exports = {
    INFO_CHANNEL_ID,
    publishBotInfo,
    startBotInfoAutoRefresh,
    handleRefreshButton,
    buildBotInfoEmbed,
    buildBotInfoComponents,
    getInviteUrl
};

