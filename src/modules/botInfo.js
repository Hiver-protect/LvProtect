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
    const totalCommands = client.commands.size || 35;
    const ping = Math.max(0, Math.round(client.ws.ping));
    const uptimeStamp = Math.floor((Date.now() - (client.uptime || 0)) / 1000);
    const nowStamp = Math.floor(Date.now() / 1000);
    const avatar = client.user?.displayAvatarURL({ dynamic: true, size: 512 });

    return new EmbedBuilder()
        .setColor(RED_ACCENT)
        .setAuthor({
            name: 'SHIELDGUARD v6.0 • SÉCURITÉ & COMMUNAUTÉ DISCORD',
            iconURL: avatar
        })
        .setTitle('🛡️ Protégez, automatisez et animez votre serveur 24/7')
        .setDescription(
            `**ShieldGuard** réunit une défense anti-raid, anti-nuke & quarantaine nouvelle génération, des sauvegardes complètes, des vocaux privés automatiques, des logs multi-catégories, le suivi d'invitations et tous vos outils communautaires dans un seul bot **100 % bilingue FR/EN**.\n\n` +
            `> 🟢 **En ligne** <t:${uptimeStamp}:R>  •  📡 **\`${ping} ms\`**  •  🔄 <t:${nowStamp}:R>\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
        )
        .addFields(
            {
                name: '🛡️ Sécurité & Protection',
                value:
                    `• **Anti-Raid, Anti-Nuke & Quarantaine** (\`/quarantine\`)\n` +
                    `• **ServerGuard** (\`/protect\`) : rollback salons, catégories & rôles\n` +
                    `• **Auto-Mod** (\`/automod\`) : mots interdits, anti-scam & âge min\n` +
                    `• **Honeypot** (\`/honeypot\`), **Captcha PNG** & **Audit /100** (\`/security\`)`,
                inline: true
            },
            {
                name: '💾 Backups, Logs & Modération',
                value:
                    `• **Backups complets** (\`/backup\`) avec autocomplétion\n` +
                    `• **6 salons de Logs** (\`/logs\`) + **Invite Tracker** (\`/invites\`)\n` +
                    `• **16 outils Modération** (\`/moderation\`) & Lockdown safe\n` +
                    `• **Panneau interactif** (\`/setting\`) & **FR/EN** (\`/language\`)`,
                inline: true
            },
            {
                name: '🔊 Vocaux Privés, Tickets & Auto',
                value:
                    `• **Vocaux Privés Auto** (\`/voice\`) : *Join-to-Create* + 10 boutons\n` +
                    `• **Tickets Pro** (\`/ticket auto-setup\`, \`/ticket custom\`) : Studio live, catégories & logs\n` +
                    `• **Auto-Responder** (\`/autoresponder\`), **Auto-Rôles** & **RolePanel**`,
                inline: true
            },
            {
                name: '🎉 Communauté, Fun & Utilitaires',
                value:
                    `• **Niveaux XP & Rôles** (\`/level\`) & **Starboard ⭐** (\`/starboard\`)\n` +
                    `• **Giveaways**, **Sondages**, **Suggestions** & **Anniversaires** (\`/birthday\`)\n` +
                    `• **Mini-Jeux** (\`/fun\`), **Stats**, **Annonces**, **Rappels**, **AFK** & **Snipe**`,
                inline: true
            },
            {
                name: '📊 Statistiques en Direct',
                value:
                    `🏰 **\`${totalServers.toLocaleString()}\`** serveur(s)  •  ` +
                    `👥 **\`${totalMembers.toLocaleString()}\`** membres protégés  •  ` +
                    `📦 **\`${totalCommands}\`** commandes slash`,
                inline: false
            },
            {
                name: '🚀 Démarrage en 3 étapes',
                value:
                    `**1.** Cliquez sur **➕ Inviter ShieldGuard** ci-dessous et sélectionnez votre serveur.\n` +
                    `**2.** Placez le rôle **ShieldGuard** tout en haut de la hiérarchie des rôles.\n` +
                    `**3.** Lancez \`/setting\`, \`/logs auto-setup\` ou \`/help\` pour tout configurer en 1 clic !`,
                inline: false
            }
        )
        .setThumbnail(avatar)
        .setFooter({
            text: 'ShieldGuard v6.0 • Statistiques synchronisées en temps réel',
            iconURL: avatar
        })
        .setTimestamp();
}

function buildBotInfoComponents(client) {
    const inviteUrl = getInviteUrl(client);

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel('Panel Web')
            .setEmoji('🌐')
            .setStyle(ButtonStyle.Link)
            .setURL('https://shieldguard-wbsite.onrender.com'),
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

