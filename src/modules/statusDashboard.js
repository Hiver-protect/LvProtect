/**
 * @file statusDashboard.js
 * @description Tableau de bord de statut haute fidélité en temps réel (Salon : 1577049234497216539)
 */

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ActivityType } = require('discord.js');
const fs = require('fs');
const path = require('path');
const os = require('os');

const STATUS_CHANNEL_ID = process.env.STATUS_CHANNEL_ID || "1577049234497216539";
const STORAGE_FILE = path.join(process.cwd(), 'data', 'status_storage.json');
const SUPPORT_URL = "https://discord.gg/xzFhXQU9WR";
const DOCS_URL = "https://discord.gg/xzFhXQU9WR";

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
    const cpuModel = os.cpus()[0]?.model?.split(' ')[0] || "Pterodactyl vCPU";
    const botHeapMB = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);

    return {
        memPercent,
        memUsedMB: Math.round(usedMem / 1024 / 1024),
        memTotalGB: (totalMem / 1024 / 1024 / 1024).toFixed(1),
        load,
        cpuModel,
        botHeapMB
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
            .setLabel('Actualiser Direct')
            .setEmoji('🔄')
            .setStyle(ButtonStyle.Primary)
    );
}

function buildStatusEmbed(client) {
    const hw = getHardwareInfo();
    const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
    const totalServers = client.guilds.cache.size;
    const totalChannels = client.channels.cache.size;
    const totalCommands = client.commands.size || 28;
    const ping = client.ws.ping;
    const uptimeStamp = Math.floor((Date.now() - (client.uptime || 0)) / 1000);
    const nowStamp = Math.floor(Date.now() / 1000);

    const pingStatus = ping < 120 
        ? `🟢 \`${ping}ms\` (Optimal)` 
        : (ping < 250 ? `🟡 \`${ping}ms\` (Modéré)` : `🔴 \`${ping}ms\` (Élevé)`);

    const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle("🛡️ ShieldGuard • Centre de Contrôle & Statut en Direct")
        .setDescription(
            `⚡ **Infrastructure Haute Sécurité & Surveillance Proactive 24/7**\n` +
            `*Tous les systèmes de défense sont en ligne, synchronisés et opérationnels.*\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `🟢 **État global :** \`100% OPÉRATIONNEL\` • **Dernier scan :** <t:${nowStamp}:R>\n` +
            `🕒 **Uptime continu :** <t:${uptimeStamp}:R> • **Surveillance :** \`Temps Réel (15s)\`\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
        )
        .addFields(
            {
                name: "🛡️ Matrice de Défense ShieldGuard (Piliers Actifs)",
                value: 
                    `\`\`\`yaml\n` +
                    `Anti-Raid & Auto-Mod  : [🟢 Actif - Mots interdits / Âge min]\n` +
                    `Protection Serveur    : [🛡️ Salons/Catégories/Rôles - /protect]\n` +
                    `Sauvegardes (Backup)  : [💾 Snapshots + Autocomplete - /backup]\n` +
                    `Vocaux Privés Auto    : [🔊 Join-to-Create + 10 boutons - /voice]\n` +
                    `Logs Avancés (6 Cat.) : [📜 Messages/Vocal/Serveur - /logs]\n` +
                    `Communauté & Engagement: [🎉 Giveaways/Polls/Suggest/Starboard]\n` +
                    `Niveaux XP & Utilitaires: [🏆 /level, /remind, /afk, /stats]\n` +
                    `Captcha Visuel PNG    : [🔐 Sessions serveur sécurisées]\n` +
                    `Audit & Score Sécu    : [📊 8 Piliers Grade S–F - /security]\n` +
                    `Multilangue (FR / EN) : [🌐 Actif serveur-large - /language]\n` +
                    `\`\`\``,
                inline: false
            },
            {
                name: "📊 Portée & Statistiques Réseau",
                value: 
                    `• **Serveurs protégés :** \`${totalServers.toLocaleString()}\`\n` +
                    `• **Membres surveillés :** \`${totalMembers.toLocaleString()}\`\n` +
                    `• **Salons sécurisés :** \`${totalChannels.toLocaleString()}\`\n` +
                    `• **Commandes Slash :** \`${totalCommands} commandes actives\``,
                inline: true
            },
            {
                name: "⚡ Infrastructure & Latence",
                value: 
                    `• **Latence WebSocket :** ${pingStatus}\n` +
                    `• **Environnement :** \`Node.js ${process.version} (Pterodactyl)\`\n` +
                    `• **Auto-Update :** \`🟢 Synchronisé GitHub (30s)\`\n` +
                    `• **Registre d'Audit :** \`🟢 Logs en Direct\``,
                inline: true
            },
            {
                name: "⚙️ Charge Machine & Processus (RAM & CPU)",
                value: 
                    `\`\`\`prolog\n` +
                    `Bot Process : ${hw.botHeapMB} MB (Heap RAM) • Node.js ${process.version}\n` +
                    `Host System : ${hw.memUsedMB} MB / ${hw.memTotalGB} GB (${hw.cpuModel})\n` +
                    `CPU Load    : [${hw.load}] • System RAM: ${createProgressBar(hw.memPercent)}\n` +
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

    } catch (err) {
        log(`Erreur refreshDashboard: ${err.message}`);
    } finally {
        isProcessing = false;
    }
}

/**
 * Démarre le cycle de mise à jour automatique en temps réel
 */
function startDashboard(client) {
    log(`Initialisation du dashboard temps réel sur le salon ${STATUS_CHANNEL_ID}...`);

    refreshDashboard(client, true).catch(() => {});

    if (updateInterval) clearInterval(updateInterval);
    updateInterval = setInterval(() => {
        refreshDashboard(client).catch(() => {});
    }, 15000); // 15 secondes d'intervalle
    if (client._intervals) client._intervals.add(updateInterval);

    log(`✅ Dashboard opérationnel (Cycle 15s) sur ${STATUS_CHANNEL_ID}`);
}

/**
 * Gestion du bouton "Actualiser Direct"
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
    buildStatusEmbed
};
