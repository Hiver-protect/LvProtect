/**
 * @file botInfo.js
 * @description Présentation officielle ultra-clean et mise à jour en temps réel de ShieldGuard (Salon : 1577049234497216536)
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');
const fs = require('fs');
const path = require('path');
const { atomicWriteJson } = require('./guildConfig');

const INFO_CHANNEL_ID = process.env.INFO_CHANNEL_ID || "1577049234497216536";
const STORAGE_FILE = path.join(process.cwd(), 'data', 'bot_info_storage.json');
const SUPPORT_URL = "https://discord.gg/xzFhXQU9WR";
const RED_ACCENT = 0xED4245;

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
            name: 'SHIELDGUARD v6.0 • PROTECTION & DASHBOARD TEMPS RÉEL',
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
        const hash = `${totalServers}-${totalMembers}-${ping}-${client.commands.size}`;

        if (!force && hash === lastInfoHash && infoMessage) return;
        lastInfoHash = hash;

        const embed = buildBotInfoEmbed(client);
        const components = buildBotInfoComponents(client);

        const existing = await findOrRecoverMessage(channel, client);

        if (existing) {
            await existing.edit({ embeds: [embed], components }).catch(async (err) => {
                if (err.code === 10008) {
                    infoMessage = await channel.send({ embeds: [embed], components });
                    saveMessageId(infoMessage.id);
                    log(`✨ Message d'infos recréé après suppression.`);
                }
            });
        } else {
            infoMessage = await channel.send({ embeds: [embed], components });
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

