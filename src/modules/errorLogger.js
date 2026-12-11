/**
 * @file errorLogger.js
 * @description Gestionnaire centralisé des erreurs et logs d'anomalies (Salon : 1577049234983620630)
 */

const { EmbedBuilder } = require('discord.js');

const ERROR_LOG_CHANNEL_ID = process.env.ERROR_LOG_CHANNEL || "1577049234983620630";
const recentErrors = new Map(); // hash -> timestamp (Anti-Spam de logs)

// Nettoyage mémoire périodique
const errPruner = setInterval(() => {
    const now = Date.now();
    for (const [hash, ts] of recentErrors.entries()) {
        if (now - ts > 120000) recentErrors.delete(hash);
    }
}, 10 * 60 * 1000);
if (typeof errPruner.unref === 'function') errPruner.unref();

/**
 * Envoie un log d'erreur formaté dans le salon dédié aux erreurs
 */
async function sendErrorLog(client, options = {}) {
    try {
        if (!client || (typeof client.isReady === 'function' && !client.isReady())) return;

        const {
            title = "❌ Erreur Détectée",
            error = null,
            context = "Système",
            interaction = null,
            guild = null,
            user = null
        } = options;

        const errorMsg = error?.message || (typeof error === 'string' ? error : "Erreur non spécifiée");
        if (/Unexpected server response: (502|503|504|520|521|522|524)|ECONNRESET|ETIMEDOUT/i.test(errorMsg)) return;
        const stackTrace = error?.stack || "Aucune trace de pile disponible";

        // Anti-spam pour les erreurs répétitives identiques (30 secondes cooldown)
        const errorHash = `${context}-${errorMsg}`;
        const now = Date.now();
        if (recentErrors.has(errorHash) && (now - recentErrors.get(errorHash) < 30000)) {
            return;
        }
        recentErrors.set(errorHash, now);

        const channel = await client.channels.fetch(ERROR_LOG_CHANNEL_ID).catch(() => null);
        if (!channel || !channel.isTextBased()) return;

        const targetGuild = guild || interaction?.guild;
        const targetUser = user || interaction?.user;

        const embed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle(`🛡️ ShieldGuard • ${title}`)
            .setDescription(
                `⚡ **Une anomalie a été interceptée par le système anti-crash.**\n` +
                `*L'erreur a été isolée pour garantir la continuité du service 24/7.*`
            )
            .addFields(
                { name: "📍 Contexte / Module", value: `\`${context}\``, inline: true },
                { name: "👤 Utilisateur", value: targetUser ? `${targetUser.tag} (\`${targetUser.id}\`)` : "N/A", inline: true },
                { name: "🏰 Serveur", value: targetGuild ? `${targetGuild.name} (\`${targetGuild.id}\`)` : "DM / N/A", inline: true },
                { name: "💬 Message d'erreur", value: `\`\`\`${errorMsg.slice(0, 500)}\`\`\``, inline: false },
                { name: "📜 Stack Trace (Extrait)", value: `\`\`\`js\n${stackTrace.slice(0, 800)}\n\`\`\``, inline: false }
            )
            .setFooter({ text: "ShieldGuard Sentinel • Crash Watchdog", iconURL: client.user?.displayAvatarURL() || undefined })
            .setTimestamp();

        await channel.send({ embeds: [embed] }).catch(() => {});

    } catch (err) {
        console.error("Échec critique sendErrorLog:", err.message);
    }
}

module.exports = {
    ERROR_LOG_CHANNEL_ID,
    sendErrorLog
};
