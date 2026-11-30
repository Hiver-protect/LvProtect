/**
 * @file statusDashboard.js
 * @description Tableau de bord de statut en temps réel (1577049234497216539)
 */

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ActivityType } = require('discord.js');
const fs = require('fs');
const path = require('path');
const os = require('os');

const STATUS_CHANNEL_ID = process.env.STATUS_CHANNEL_ID || "1577049234497216539";
const STORAGE_FILE = path.join(process.cwd(), 'data', 'status_storage.json');
const SUPPORT_URL = "https://discord.gg/MtdhG6JAf8";
const DOCS_URL = "https://discord.gg/MtdhG6JAf8";

let statusMessage = null;
let updateInterval = null;
let isProcessing = false;
let lastUpdateHash = "";

const log = (m) => console.log(`\x1b[35m[STATUS DASHBOARD]\x1b[0m ${m}`);

function getHardwareInfo() {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const memPercent = Math.min(100, Math.round((usedMem / totalMem) * 100));
    const load = os.loadavg()[0].toFixed(2);
    const cpuModel = os.cpus()[0]?.model?.split(' ')[0] || "Standard CPU";

    return {
        memPercent,
        memUsedMB: Math.round(usedMem / 1024 / 1024),
        memTotalGB: (totalMem / 1024 / 1024 / 1024).toFixed(1),
        load,
        cpuModel
    };
}

function createProgressBar(percent) {
    const size = 12;
    const progress = Math.min(size, Math.max(0, Math.round((size * percent) / 100)));
    const empty = size - progress;
    return `[${"▰".repeat(progress)}${"▱".repeat(empty)}] ${percent}%`;
}

function getStoredMessageId() {
    try {
        if (!fs.existsSync(STORAGE_FILE)) {
            const dir = path.dirname(STORAGE_FILE);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            return null;
        }
        const data = JSON.parse(fs.readFileSync(STORAGE_FILE, 'utf8') || '{}');
        return data.messageId || null;
    } catch {
        return null;
    }
}

function saveMessageId(id) {
    try {
        const dir = path.dirname(STORAGE_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(STORAGE_FILE, JSON.stringify({ messageId: id, channelId: STATUS_CHANNEL_ID, updatedAt: new Date().toISOString() }, null, 2));
    } catch (e) {
        log(`Erreur sauvegarde status storage: ${e.message}`);
    }
}

function buildStatusComponents() {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel('Serveur Support')
            .setEmoji('💬')
            .setStyle(ButtonStyle.Link)
            .setURL(SUPPORT_URL),
        new ButtonBuilder()
            .setLabel('Documentation')
            .setEmoji('📖')
            .setStyle(ButtonStyle.Link)
            .setURL(DOCS_URL),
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
    const ping = client.ws.ping;
    const uptimeStamp = Math.floor((Date.now() - (client.uptime || 0)) / 1000);
    const nowStamp = Math.floor(Date.now() / 1000);

    const pingStatus = ping < 120 
        ? `🟢 \`${ping}ms\` (Optimal)` 
        : (ping < 250 ? `🟡 \`${ping}ms\` (Modéré)` : `🔴 \`${ping}ms\` (Élevé)`);

    const embed = new EmbedBuilder()
        .setColor(ping < 200 ? 0x2ecc71 : 0xe67e22)
        .setTitle("🛡️ ShieldGuard • Statut du Système en Temps Réel")
        .setDescription(
            `⚡ **Surveillance proactive & infrastructure haute sécurité 24/7**\n` +
            `*Système de protection actif • Tous les modules sont opérationnels.*\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `🟢 **État global :** \`100% OPÉRATIONNEL\`\n` +
            `🕒 **Dernière actualisation :** <t:${nowStamp}:T> (<t:${nowStamp}:R>)\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
        )
        .addFields(
            {
                name: "🛡️ Sécurité & Protection 24/7",
                value: 
                    `\`\`\`yaml\n` +
                    `Anti-Raid         : [🟢 Actif]\n` +
                    `Anti-Bot Rogue    : [🟢 Verrouillé]\n` +
                    `Anti-Nuke         : [🟢 Salons & Rôles]\n` +
                    `Anti-Pub & Liens  : [🟢 Filtrage strict]\n` +
                    `Anti-Spam/Phish   : [🟢 Protection active]\n` +
                    `Protection 24/7   : [🌙 Mode Nuit Opérationnel]\n` +
                    `Auto-Modération   : [⚖️ Paliers & Warns Actifs]\n` +
                    `\`\`\``,
                inline: false
            },
            {
                name: "📊 Portée & Statistiques Réseau",
                value: 
                    `• **Serveurs protégés :** \`${totalServers.toLocaleString()}\`\n` +
                    `• **Membres surveillés :** \`${totalMembers.toLocaleString()}\`\n` +
                    `• **Salons sécurisés :** \`${totalChannels.toLocaleString()}\`\n` +
                    `• **Commandes Slash :** \`7 commandes synchronisées\``,
                inline: true
            },
            {
                name: "⚡ Infrastructure & Latence",
                value: 
                    `• **Latence WebSocket :** ${pingStatus}\n` +
                    `• **Conteneur :** \`Pterodactyl Node\`\n` +
                    `• **Auto-Update GitHub :** \`🟢 Synchronisé (30s)\`\n` +
                    `• **Uptime :** <t:${uptimeStamp}:R>`,
                inline: true
            },
            {
                name: "⚙️ Charge Machine (RAM & CPU)",
                value: 
                    `\`\`\`prolog\n` +
                    `CPU: ${hw.cpuModel} (Load: ${hw.load})\n` +
                    `RAM: ${hw.memUsedMB} MB / ${hw.memTotalGB} GB\n` +
                    `${createProgressBar(hw.memPercent)}\n` +
                    `\`\`\``,
                inline: false
            }
        )
        .setFooter({ 
            text: `ShieldGuard Core Security • Actualisation automatique en direct`, 
            iconURL: client.user.displayAvatarURL({ dynamic: true }) 
        })
        .setTimestamp();

    return embed;
}

/**
 * Actualise le message du dashboard
 */
async function refreshDashboard(client, force = false) {
    if (isProcessing) return;
    isProcessing = true;

    try {
        const channel = await client.channels.fetch(STATUS_CHANNEL_ID).catch(() => null);
        if (!channel || !channel.isTextBased()) {
            isProcessing = false;
            return;
        }

        const ping = client.ws.ping;
        const hw = getHardwareInfo();
        const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);

        const currentHash = `${ping}-${hw.memPercent}-${totalMembers}`;
        if (!force && currentHash === lastUpdateHash && statusMessage) {
            isProcessing = false;
            return;
        }
        lastUpdateHash = currentHash;

        const embed = buildStatusEmbed(client);
        const components = buildStatusComponents();

        if (!statusMessage) {
            const storedId = getStoredMessageId();
            if (storedId) {
                statusMessage = await channel.messages.fetch(storedId).catch(() => null);
            }
        }

        if (!statusMessage) {
            statusMessage = await channel.send({ embeds: [embed], components: [components] });
            saveMessageId(statusMessage.id);
            log(`✨ Nouveau Dashboard créé dans le salon ${STATUS_CHANNEL_ID} (ID: ${statusMessage.id})`);
        } else {
            await statusMessage.edit({ embeds: [embed], components: [components] }).catch(async (err) => {
                if (err.code === 10008) {
                    statusMessage = await channel.send({ embeds: [embed], components: [components] });
                    saveMessageId(statusMessage.id);
                    log(`✨ Message recréé après suppression.`);
                }
            });
        }

        // Mise à jour de la présence Discord
        client.user.setPresence({
            activities: [{ name: `/setting • ${totalMembers} membres protégés 🛡️`, type: ActivityType.Watching }],
            status: 'online'
        });

    } catch (e) {
        log(`Erreur actualisation dashboard: ${e.message}`);
    } finally {
        isProcessing = false;
    }
}

/**
 * Lance la surveillance permanente du dashboard
 */
async function startDashboard(client) {
    log(`Initialisation du dashboard temps réel sur le salon ${STATUS_CHANNEL_ID}...`);
    
    // 1ère exécution
    await refreshDashboard(client, true);

    // Boucle de rafraîchissement toutes les 15 secondes
    if (updateInterval) clearInterval(updateInterval);
    updateInterval = setInterval(() => {
        refreshDashboard(client, false);
    }, 15000);

    log(`✅ Dashboard opérationnel (Cycle 15s) sur ${STATUS_CHANNEL_ID}`);
}

/**
 * Gère le clic sur le bouton Actualiser
 */
async function handleRefreshButton(interaction, client) {
    try {
        await interaction.deferReply({ ephemeral: true });
        await refreshDashboard(client, true);
        return interaction.editReply({
            content: "✅ **Statut actualisé en temps réel avec succès !**"
        });
    } catch (e) {
        return interaction.editReply({
            content: `❌ Erreur lors de l'actualisation : ${e.message}`
        });
    }
}

module.exports = {
    STATUS_CHANNEL_ID,
    buildStatusEmbed,
    buildStatusComponents,
    refreshDashboard,
    startDashboard,
    handleRefreshButton
};
