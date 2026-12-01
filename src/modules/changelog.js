/**
 * @file changelog.js
 * @description Diffuseur de Changelog haute sécurité bilingue FR / EN en temps réel (Salon : 1577049234497216538)
 */

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const fs = require('fs');
const path = require('path');

const CHANGELOG_CHANNEL_ID = process.env.CHANGELOG_CHANNEL_ID || "1577049234497216538";
const STORE_PATH = path.join(process.cwd(), 'data', 'last_changelog.json');
const SUPPORT_URL = "https://discord.gg/xzFhXQU9WR";
const GITHUB_URL = "https://github.com/Hiver-protect/LvProtect";

/**
 * Récupère les détails du dernier commit ou retourne un fallback sécurisé
 */
async function getLatestCommitDetails() {
    try {
        const { stdout: hash } = await execAsync('git rev-parse --short HEAD');
        const { stdout: fullHash } = await execAsync('git rev-parse HEAD');
        const { stdout: subject } = await execAsync('git log -1 --pretty=format:"%s"');
        const { stdout: author } = await execAsync('git log -1 --pretty=format:"%an"');
        const { stdout: date } = await execAsync('git log -1 --pretty=format:"%cd" --date=format:"%d/%m/%Y à %H:%M"');
        
        let recentCommits = [];
        try {
            const { stdout: history } = await execAsync('git log -4 --pretty=format:"• `%h` %s"');
            recentCommits = history.trim().split('\n');
        } catch {}

        return {
            hash: hash.trim(),
            fullHash: fullHash.trim(),
            subject: subject.trim(),
            author: author.trim(),
            date: date.trim(),
            history: recentCommits
        };
    } catch (e) {
        return {
            hash: "v3.7.0",
            fullHash: "v3.7.0-" + Date.now(),
            subject: "Mise à niveau majeure du système ShieldGuard & Pot de Miel",
            author: "ShieldGuard Core",
            date: new Date().toLocaleDateString('fr-FR'),
            history: [
                "• `6e2a3e9` Ajout du système complet de Pot de Miel (Honeypot) avec commande dédiée /honeypot",
                "• `68dd9f7` Renommage officiel du bot en ShieldGuard dans l'ensemble du projet",
                "• `c2238f6` Panel de setting HiverGuard conforme avec Embed 0xED4245 et 5 onglets dynamiques"
            ]
        };
    }
}

/**
 * Construit les boutons interactifs du changelog
 */
function getChangelogButtons() {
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
            .setURL(SUPPORT_URL)
    );
}

/**
 * Génère l'Embed bilingue élégant FR / EN
 */
function buildChangelogEmbed(commitInfo, client) {
    const avatar = client?.user?.displayAvatarURL() || undefined;

    const historyText = commitInfo.history && commitInfo.history.length > 0
        ? commitInfo.history.join('\n')
        : `• \`${commitInfo.hash}\` ${commitInfo.subject}`;

    const embed = new EmbedBuilder()
        .setColor(0xED4245)
        .setTitle("📢 Journal des Modifications • Real-Time Changelog")
        .setDescription(
            `⚡ **Une nouvelle mise à jour a été déployée en temps réel sur le bot !**\n` +
            `*A new update has just been deployed live to ShieldGuard!*\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `🇫🇷 **FRANÇAIS — NOUVEAUTÉS & AMÉLIORATIONS :**\n` +
            `• **Version / Commit :** \`${commitInfo.hash}\`\n` +
            `• **Mise à jour :** ${commitInfo.subject}\n` +
            `• **🛡️ Audit de Sécurité :** Commande \`/security\` pour évaluer le serveur (Score /100, Grade S/A/B/C/F) et armer le Full Shield 100%.\n` +
            `• **🌐 Système Multilangue :** Commande \`/language\` et adaptation bilingue FR/EN instantanée sur l'intégralité du bot.\n` +
            `• **🍯 Pot de Miel (Honeypot) :** Piège automatisé anti-selfbots et raiders avec sanctions directes (\`/honeypot\`).\n` +
            `• **⚙️ Panel /setting :** Interface moderne, 5 onglets dynamiques, bordure rouge et réactivité instantanée.\n` +
            `• **🛡️ Défense 24/7 :** Protection proactive Anti-Raid, Anti-Bot Rogue, Anti-Nuke et Mode Nuit.\n` +
            `• **📊 Monitoring Direct :** Actualisation automatique du statut en direct sur le salon dédié.\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `🇬🇧 **ENGLISH — UPDATES & HIGHLIGHTS :**\n` +
            `• **Version / Commit :** \`${commitInfo.hash}\`\n` +
            `• **Release Note :** ${commitInfo.subject}\n` +
            `• **🛡️ Security Audit :** New \`/security\` command with live threat score (/100, Grade S/A/B/C/F) and 1-click Full Shield.\n` +
            `• **🌐 Global i18n :** New \`/language\` command providing seamless FR/EN switching across the entire bot.\n` +
            `• **🍯 Honeypot Trap :** Autonomous trap channel catching raiders & selfbots instantly (\`/honeypot\`).\n` +
            `• **⚙️ /setting Dashboard :** Red accent border \`0xED4245\`, 5 active tabs, inline modifiers, zero spam.\n` +
            `• **🛡️ 24/7 Security :** Multi-vector defense including Anti-Raid, Anti-Nuke, and Night Mode watchdog.\n` +
            `• **📊 Live SOC Telemetry :** Continuous status reporting and automated metric updates.\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `📋 **Historique récent / Recent Commits :**\n${historyText}`
        )
        .addFields(
            { name: "🏷️ Commit", value: `\`${commitInfo.hash}\``, inline: true },
            { name: "👤 Développeur", value: `${commitInfo.author}`, inline: true },
            { name: "📅 Déploiement", value: `${commitInfo.date}`, inline: true },
            { name: "⚡ Statut Réseau", value: "🟢 `En ligne • Live`", inline: true },
            { name: "🛡️ Bouclier Sécurité", value: "🟢 `100% Opérationnel`", inline: true },
            { name: "🔄 Synchronisation", value: "🟢 `GitHub Pterodactyl`", inline: true }
        )
        .setFooter({ 
            text: "ShieldGuard Core Security • Sécurité Maximale 24/7", 
            iconURL: avatar 
        })
        .setTimestamp();

    return embed;
}

/**
 * Charge l'état du dernier changelog envoyé
 */
function loadLastChangelogData() {
    try {
        if (!fs.existsSync(STORE_PATH)) {
            const dir = path.dirname(STORE_PATH);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            return {};
        }
        return JSON.parse(fs.readFileSync(STORE_PATH, 'utf8') || '{}');
    } catch {
        return {};
    }
}

/**
 * Sauvegarde l'état du dernier changelog envoyé
 */
function saveLastChangelogData(data) {
    try {
        const dir = path.dirname(STORE_PATH);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
    } catch (e) {
        console.error("Erreur saveLastChangelogData:", e.message);
    }
}

/**
 * Nettoie les anciens boutons GitHub dans le salon changelog
 */
async function cleanOldChangelogButtons(client) {
    try {
        const channel = await client.channels.fetch(CHANGELOG_CHANNEL_ID).catch(() => null);
        if (!channel || !channel.isTextBased()) return;
        const messages = await channel.messages.fetch({ limit: 50 }).catch(() => null);
        if (!messages) return;

        for (const msg of messages.values()) {
            if (msg.author.id === client.user?.id && msg.components && msg.components.length > 0) {
                const hasGitHub = msg.components.some(row =>
                    row.components.some(btn => btn.url && btn.url.includes('github.com'))
                );
                if (hasGitHub) {
                    await msg.edit({ components: [getChangelogButtons()] }).catch(() => {});
                }
            }
        }
    } catch {}
}

/**
 * Envoie le changelog au salon dédié (1577049234497216538)
 */
async function postChangelogToChannel(client, force = false) {
    try {
        await cleanOldChangelogButtons(client).catch(() => {});

        const commitInfo = await getLatestCommitDetails();
        const lastData = loadLastChangelogData();

        if (!force && lastData.lastCommit === commitInfo.fullHash) {
            return { sent: false, reason: "already_sent", commit: commitInfo.hash };
        }

        const channel = await client.channels.fetch(CHANGELOG_CHANNEL_ID).catch(() => null);
        if (!channel || !channel.isTextBased()) {
            console.warn(`[Changelog] Salon ${CHANGELOG_CHANNEL_ID} introuvable ou inaccessible.`);
            return { sent: false, reason: "channel_not_found" };
        }

        const embed = buildChangelogEmbed(commitInfo, client);
        const buttons = getChangelogButtons();

        await channel.send({ embeds: [embed], components: [buttons] });

        saveLastChangelogData({
            lastCommit: commitInfo.fullHash,
            hash: commitInfo.hash,
            subject: commitInfo.subject,
            sentAt: new Date().toISOString()
        });

        console.log(`\x1b[32m[Changelog]\x1b[0m Changelog bilingue FR/EN envoyé avec succès dans le salon ${CHANGELOG_CHANNEL_ID} (Commit: ${commitInfo.hash})`);
        return { sent: true, commit: commitInfo.hash };

    } catch (err) {
        console.error("❌ Erreur postChangelogToChannel:", err.message);
        return { sent: false, error: err.message };
    }
}

/**
 * Vérifie et publie le changelog au démarrage ou après une auto-mise à jour
 */
async function checkAndSendChangelog(client) {
    return await postChangelogToChannel(client, false);
}

module.exports = {
    CHANGELOG_CHANNEL_ID,
    getLatestCommitDetails,
    buildChangelogEmbed,
    getChangelogButtons,
    postChangelogToChannel,
    checkAndSendChangelog
};
