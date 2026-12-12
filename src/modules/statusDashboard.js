/**
 * @file statusDashboard.js
 * @description Tableau de bord de statut ultra-clean en temps réel (Salon : 1577049234497216539)
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    AttachmentBuilder,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    MediaGalleryBuilder,
    MediaGalleryItemBuilder,
    MessageFlags
} = require('discord.js');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { atomicWriteJson } = require('./guildConfig');
const { renderStatusCard } = require('./statusCard');

const STATUS_CHANNEL_ID = process.env.STATUS_CHANNEL_ID || "1577049234497216539";
const STORAGE_FILE = path.join(process.cwd(), 'data', 'status_storage.json');
const SUPPORT_URL = "https://discord.gg/xzFhXQU9WR";

let statusMessage = null;
let updateInterval = null;
let isProcessing = false;
let lastUpdateHash = "";
let latestStatusImage = null;
const pingHistory = [];

function getLatestStatusImage() {
    return latestStatusImage;
}

const log = (m) => console.log(`\x1b[35m[STATUS DASHBOARD]\x1b[0m ${m}`);

function getInviteUrl(client) {
    const clientId = client?.user?.id || process.env.CLIENT_ID || "123456789012345678";
    return `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=8&scope=bot%20applications.commands`;
}

function getHardwareInfo() {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const memPercent = Math.min(100, Math.round((usedMem / totalMem) * 100));
    const load = os.loadavg()[0].toFixed(2);
    const botHeapMB = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);

    return {
        memPercent,
        memUsedGB: (usedMem / 1024 / 1024 / 1024).toFixed(1),
        memTotalGB: (totalMem / 1024 / 1024 / 1024).toFixed(1),
        load,
        botHeapMB
    };
}

function createProgressBar(percent, size = 10) {
    const filled = Math.min(size, Math.max(0, Math.round((size * percent) / 100)));
    return `${"▰".repeat(filled)}${"▱".repeat(size - filled)}`;
}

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
            channelId: STATUS_CHANNEL_ID,
            updatedAt: new Date().toISOString()
        });
    } catch (e) {
        log(`Erreur sauvegarde status storage: ${e.message}`);
    }
}

function buildStatusComponents(client) {
    const { getWebBaseUrl } = require('./webApi');
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel('Panel Web')
            .setEmoji('🌐')
            .setStyle(ButtonStyle.Link)
            .setURL(getWebBaseUrl()),
        new ButtonBuilder()
            .setLabel('Inviter ShieldGuard')
            .setEmoji('➕')
            .setStyle(ButtonStyle.Link)
            .setURL(getInviteUrl(client)),
        new ButtonBuilder()
            .setLabel('Serveur Support')
            .setEmoji('💬')
            .setStyle(ButtonStyle.Link)
            .setURL(SUPPORT_URL),
        new ButtonBuilder()
            .setCustomId('btn_status_refresh')
            .setLabel('Actualiser')
            .setEmoji('🔄')
            .setStyle(ButtonStyle.Primary)
    );
}

function buildStatusEmbed(client) {
    const hw = getHardwareInfo();
    const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
    const totalServers = client.guilds.cache.size;
    const totalChannels = client.channels.cache.size;
    const totalCommands = client.commands.size || 35;
    const totalEvents = client._loadedEvents ? client._loadedEvents.size : 25;
    const ping = Math.max(0, Math.round(client.ws.ping));
    const uptimeStamp = Math.floor((Date.now() - (client.uptime || 0)) / 1000);
    const nowStamp = Math.floor(Date.now() / 1000);

    const statusColor = ping < 150 ? 0x2ecc71 : (ping < 280 ? 0xf1c40f : 0xED4245);
    const pingBadge = ping < 150
        ? `🟢 \`${ping} ms\``
        : (ping < 280 ? `🟡 \`${ping} ms\`` : `🔴 \`${ping} ms\``);

    const avatar = client.user?.displayAvatarURL({ dynamic: true, size: 256 });

    return new EmbedBuilder()
        .setColor(statusColor)
        .setAuthor({
            name: 'SHIELDGUARD v6.0 • STATUT EN TEMPS RÉEL',
            iconURL: avatar
        })
        .setDescription(
            `### 🟢 Tous les systèmes sont opérationnels\n` +
            `> 🕒 **En ligne depuis** <t:${uptimeStamp}:R>  •  🔄 **Actualisé** <t:${nowStamp}:R>\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
        )
        .addFields(
            {
                name: '🌐 Réseau',
                value:
                    `• Serveurs : **\`${totalServers.toLocaleString()}\`**\n` +
                    `• Membres : **\`${totalMembers.toLocaleString()}\`**\n` +
                    `• Salons : **\`${totalChannels.toLocaleString()}\`**`,
                inline: true
            },
            {
                name: '⚡ Performances',
                value:
                    `• Latence : ${pingBadge}\n` +
                    `• RAM Bot : **\`${hw.botHeapMB} MB\`**\n` +
                    `• Runtime : **\`Node ${process.version}\`**`,
                inline: true
            },
            {
                name: '📦 Architecture',
                value:
                    `• Commandes : **\`${totalCommands}\`**\n` +
                    `• Événements : **\`${totalEvents}\`**\n` +
                    `• Sync : **\`🟢 Auto 30s\`**`,
                inline: true
            },
            {
                name: '🛡️ Sécurité & Protection',
                value:
                    `🟢 Anti-Raid, Anti-Nuke & Quarantaine\n` +
                    `🟢 ServerGuard Salons / Rôles\n` +
                    `🟢 Auto-Mod, Honeypot & Captcha\n` +
                    `🟢 Backups & Restauration`,
                inline: true
            },
            {
                name: '⚙️ Systèmes & Communauté',
                value:
                    `🟢 Vocaux Privés Auto (10 boutons)\n` +
                    `🟢 Logs 6 Catégories & Invite Tracker\n` +
                    `🟢 Tickets Pro Studio & Auto-Responder\n` +
                    `🟢 Niveaux, Giveaways, Sondages & Fun`,
                inline: true
            },
            {
                name: '🖥️ Ressources Serveur',
                value:
                    `\`RAM\` \`[${createProgressBar(hw.memPercent, 12)}]\` **${hw.memPercent}%** *(${hw.memUsedGB}/${hw.memTotalGB} GB)*  •  \`CPU\` **${hw.load}**`,
                inline: false
            }
        )
        .setThumbnail(avatar)
        .setFooter({
            text: 'ShieldGuard Core • Mise à jour automatique toutes les 15s',
            iconURL: avatar
        })
        .setTimestamp();
}

/**
 * Retrouve le message dashboard existant (évite tout doublon après redémarrage)
 */
async function findOrRecoverMessage(channel, client) {
    if (statusMessage) return statusMessage;

    const storedId = getStoredMessageId();
    if (storedId) {
        const fetched = await channel.messages.fetch(storedId).catch(() => null);
        if (fetched) {
            statusMessage = fetched;
            return statusMessage;
        }
    }

    // Recherche un message précédent envoyé par le bot dans ce salon et nettoie les doublons
    const recent = await channel.messages.fetch({ limit: 15 }).catch(() => null);
    if (recent) {
        const botMsgs = Array.from(recent.values()).filter(m => m.author.id === client.user?.id);
        if (botMsgs.length > 0) {
            statusMessage = botMsgs[0];
            saveMessageId(statusMessage.id);
            for (const extra of botMsgs.slice(1)) {
                await extra.delete().catch(() => {});
            }
            return statusMessage;
        }
    }

    return null;
}

/**
 * Actualise le message du dashboard en temps réel
 */
async function refreshDashboard(client, force = false) {
    if (isProcessing || !client?.isReady?.()) return;
    isProcessing = true;

    try {
        const channel = await client.channels.fetch(STATUS_CHANNEL_ID).catch(() => null);
        if (!channel || !channel.isTextBased()) return;

        const ping = Math.max(0, Math.round(client.ws.ping));
        pingHistory.push(ping);
        if (pingHistory.length > 24) pingHistory.shift();

        const hw = getHardwareInfo();
        const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
        const totalServers = client.guilds.cache.size;
        const totalChannels = client.channels.cache.size;
        const totalCommands = client.commands.size || 56;
        const totalEvents = client._loadedEvents ? client._loadedEvents.size : 25;

        const currentHash = `${ping}-${hw.botHeapMB}-${hw.memPercent}-${totalMembers}-${totalServers}`;
        if (!force && currentHash === lastUpdateHash && statusMessage) return;
        lastUpdateHash = currentHash;

        const components = [buildStatusComponents(client)];
        let payload = null;

        let pngBuf = null;
        try {
            pngBuf = await renderStatusCard({
                servers: totalServers,
                members: totalMembers,
                channels: totalChannels,
                ping,
                uptimeMs: client.uptime || 0,
                commands: totalCommands,
                events: totalEvents,
                ramBotMB: hw.botHeapMB,
                memPercent: hw.memPercent,
                cpuLoad: hw.load,
                pingHistory,
                avatarUrl: client.user?.displayAvatarURL({ extension: 'png', size: 256 })
            });
        } catch {}

        const uptimeStamp = Math.floor((Date.now() - (client.uptime || 0)) / 1000);
        const nowStamp = Math.floor(Date.now() / 1000);
        const accentColor = ping < 150 ? 0x22C55E : (ping < 300 ? 0xF59E0B : 0xEF4444);

        const container = new ContainerBuilder()
            .setAccentColor(accentColor)
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `## 📡 ShieldGuard v10.0 • Statut en Temps Réel\n` +
                    `-# 🟢 En ligne <t:${uptimeStamp}:R>  •  🔄 Actualisé <t:${nowStamp}:R>  •  Node ${process.version}`
                )
            )
            .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true));

        const files = [];
        if (pngBuf) {
            latestStatusImage = {
                b64: pngBuf.toString('base64'),
                hash: currentHash,
                updatedAt: Date.now()
            };
            files.push(new AttachmentBuilder(pngBuf, { name: 'shieldguard-status.png' }));
            container.addMediaGalleryComponents(
                new MediaGalleryBuilder().addItems(
                    new MediaGalleryItemBuilder().setURL('attachment://shieldguard-status.png')
                )
            );
        }

        container
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `🏰 **Serveurs :** \`${totalServers.toLocaleString()}\`  •  👥 **Membres :** \`${totalMembers.toLocaleString()}\`  •  ⚡ **Ping :** \`${ping} ms\`  •  🧠 **RAM :** \`${hw.botHeapMB} MB\`  •  📦 **Cmd :** \`${totalCommands}\``
                )
            )
            .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
            .addActionRowComponents(buildStatusComponents(client));

        payload = {
            components: [container],
            files,
            attachments: [],
            flags: MessageFlags.IsComponentsV2
        };

        const existing = await findOrRecoverMessage(channel, client);

        if (!existing) {
            statusMessage = await channel.send(payload);
            saveMessageId(statusMessage.id);
            log(`✨ Dashboard Status Components V2 créé dans ${STATUS_CHANNEL_ID} (ID: ${statusMessage.id})`);
        } else {
            const isLegacyMsg = Boolean(existing.content || existing.embeds?.length);
            if (isLegacyMsg) {
                await existing.delete().catch(() => {});
                statusMessage = await channel.send(payload);
                saveMessageId(statusMessage.id);
                log(`✨ Ancien message statut migré vers Components V2 (ID: ${statusMessage.id})`);
            } else {
                await existing.edit(payload).catch(async (err) => {
                    if (err.code === 10008 || err.code === 50006) {
                        await existing.delete().catch(() => {});
                        statusMessage = await channel.send(payload);
                        saveMessageId(statusMessage.id);
                        log(`✨ Dashboard Status Components V2 recréé après suppression.`);
                    }
                });
            }
        }
    } catch (err) {
        log(`Erreur refreshDashboard: ${err.message}`);
    } finally {
        isProcessing = false;
    }
}

/**
 * Démarre le cycle de mise à jour automatique en temps réel (30s)
 */
function startDashboard(client) {
    log(`Initialisation du dashboard PNG temps réel sur le salon ${STATUS_CHANNEL_ID}...`);

    refreshDashboard(client, true).catch(() => {});

    if (updateInterval) clearInterval(updateInterval);
    updateInterval = setInterval(() => {
        refreshDashboard(client, false).catch(() => {});
    }, 30000);
    if (client?._intervals) client._intervals.add(updateInterval);
    if (typeof updateInterval.unref === 'function') updateInterval.unref();

    log(`✅ Dashboard PNG opérationnel (Temps Réel 30s) sur ${STATUS_CHANNEL_ID}`);
}

/**
 * Gestion du bouton "Actualiser"
 */
async function handleRefreshButton(interaction, client) {
    await interaction.deferUpdate().catch(() => {});
    await refreshDashboard(client, true);
}

module.exports = {
    STATUS_CHANNEL_ID,
    startDashboard,
    refreshDashboard,
    handleRefreshButton,
    buildStatusEmbed,
    getLatestStatusImage
};

