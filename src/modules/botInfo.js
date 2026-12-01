/**
 * @file botInfo.js
 * @description Présentation officielle du bot ShieldGuard, caractéristiques et liens d'invitation (Salon : 1577049234497216536)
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
const DOCS_URL = "https://discord.gg/xzFhXQU9WR";
const RED_ACCENT = 0xED4245;

const log = (m) => console.log(`\x1b[36m[BOT-INFO]\x1b[0m ${m}`);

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
    const totalCommands = client.commands.size || 28;
    const ping = client.ws.ping;
    const botTag = client.user?.tag || "ShieldGuard#0000";
    const avatar = client.user?.displayAvatarURL({ dynamic: true, size: 512 });

    const embed = new EmbedBuilder()
        .setColor(RED_ACCENT)
        .setTitle("🛡️ ShieldGuard • La Solution de Sécurité Proactive pour Discord")
        .setDescription(
            `### ⚡ Protégez votre serveur contre les raids, scams et bots malveillants\n\n` +
            `**ShieldGuard** est un bot de cyber-sécurité nouvelle génération conçu pour offrir une défense impénétrable, autonome et réactive 24/7 sur Discord. Inspiré des standards les plus stricts de RaidProtect, il garantit la tranquillité d'esprit de vos membres et administrateurs.\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `### 🛡️ Piliers de Sécurité & Fonctionnalités Clés\n\n` +
            `• **🚨 Anti-Raid 24/7, Anti-Nuke & Auto-Mod (/automod)**\n` +
            `  └ Anti-raid adaptatif, mots interdits, exceptions salons/rôles, âge minimum de compte et anti-phishing.\n\n` +
            `• **🔒 Protection Salons, Catégories, Rôles & Serveur (/protect)**\n` +
            `  └ Rollback instantané des modifications/permissions et auto-restauration des salons & rôles supprimés.\n\n` +
            `• **💾 Sauvegardes & Restauration Complètes (/backup)**\n` +
            `  └ Snapshots complets avec autocomplétion native et restauration sécurisée.\n\n` +
            `• **🔊 Vocaux Privés Auto (/voice), Logs 6 Catégories (/logs) & Compteurs (/stats)**\n` +
            `  └ Join-to-Create (10 boutons), logs dédiés (Messages, Membres, Vocal, Mod, Serveur, Sécurité) et compteurs en direct.\n\n` +
            `• **🎉 Communauté, Niveaux & Animation (/level, /starboard, /suggest, /giveaway, /poll, /rolepanel)**\n` +
            `  └ Cartes de rang XP + rôles récompenses, Hall of Fame ⭐, suggestions votables, concours auto, sondages live et panneaux de rôles.\n\n` +
            `• **🧰 Utilitaires, Rappels & AFK (/remind, /afk, /announce, /serverinfo, /utility)**\n` +
            `  └ Rappels persistants, AFK intelligent, annonces Embed, snipe, avatar HD, bannière et diagnostics en direct.\n\n` +
            `• **🍯 Pot de Miel (/honeypot), Captcha Visuel PNG, Audit (/security), Modération (/moderation), Tickets (/ticket) & Bilingue FR/EN**\n` +
            `  └ Score /100 (Grade S–F), 14 outils de modération, billetterie 500 messages et interface 100% FR/EN.\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
        )
        .addFields(
            {
                name: "📊 Télémétrie & Présence Réseau",
                value: 
                    `• **Serveurs protégés :** \`${totalServers.toLocaleString()}\`\n` +
                    `• **Membres surveillés :** \`${totalMembers.toLocaleString()}\`\n` +
                    `• **Commandes Slash :** \`${totalCommands} actives\`\n` +
                    `• **Latence WebSocket :** \`${ping}ms\` (Optimal)\n` +
                    `• **Disponibilité :** \`🟢 99.9% (24/7 En Ligne)\``,
                inline: true
            },
            {
                name: "🚀 Comment Ajouter ShieldGuard ?",
                value: 
                    `1. Cliquez sur le bouton vert **[➕ Inviter ShieldGuard]** ci-dessous.\n` +
                    `2. Sélectionnez votre serveur Discord et validez les permissions.\n` +
                    `3. **Important :** Placez le rôle **ShieldGuard** tout en haut de vos rôles dans les Paramètres du Serveur.\n` +
                    `4. Tapez </setting:0> pour configurer votre serveur en 1 clic !`,
                inline: true
            }
        )
        .setThumbnail(avatar)
        .setFooter({ 
            text: `${botTag} • Système de Protection & Surveillance 24/7`, 
            iconURL: avatar 
        })
        .setTimestamp();

    return embed;
}

function buildBotInfoComponents(client) {
    const inviteUrl = getInviteUrl(client);

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel("Inviter ShieldGuard sur votre Serveur")
            .setEmoji("➕")
            .setStyle(ButtonStyle.Link)
            .setURL(inviteUrl),
        new ButtonBuilder()
            .setLabel("Serveur Support Discord")
            .setEmoji("💬")
            .setStyle(ButtonStyle.Link)
            .setURL(SUPPORT_URL),
        new ButtonBuilder()
            .setLabel("Documentation")
            .setEmoji("📖")
            .setStyle(ButtonStyle.Link)
            .setURL(DOCS_URL),
        new ButtonBuilder()
            .setCustomId("btn_botinfo_refresh")
            .setLabel("Actualiser les Statistiques")
            .setEmoji("🔄")
            .setStyle(ButtonStyle.Primary)
    );

    return [row];
}

/**
 * Publie ou met à jour le message d'informations officiel dans le salon dédié
 */
async function publishBotInfo(client, force = false) {
    try {
        const channel = await client.channels.fetch(INFO_CHANNEL_ID).catch(() => null);
        if (!channel || !channel.isTextBased()) {
            log(`Salon info ${INFO_CHANNEL_ID} introuvable ou non textuel.`);
            return;
        }

        const embed = buildBotInfoEmbed(client);
        const components = buildBotInfoComponents(client);

        const storedId = getStoredMessageId();
        let existingMessage = null;

        if (storedId) {
            existingMessage = await channel.messages.fetch(storedId).catch(() => null);
        }

        if (existingMessage) {
            await existingMessage.edit({ embeds: [embed], components });
            log(`✅ Message d'informations officiel mis à jour (ID: ${existingMessage.id})`);
        } else {
            const newMsg = await channel.send({ embeds: [embed], components });
            saveMessageId(newMsg.id);
            log(`✨ Nouveau message d'informations créé dans ${INFO_CHANNEL_ID} (ID: ${newMsg.id})`);
        }

    } catch (err) {
        log(`Erreur lors de la publication des infos du bot: ${err.message}`);
    }
}

/**
 * Gère le clic sur le bouton Actualiser les Statistiques
 */
async function handleRefreshButton(interaction, client) {
    await interaction.deferUpdate().catch(() => {});
    await publishBotInfo(client, true);
}

/**
 * Démarre l'actualisation automatique périodique des infos (toutes les 10 minutes)
 */
function startBotInfoAutoRefresh(client) {
    const timer = setInterval(() => {
        publishBotInfo(client, false).catch(() => {});
    }, 10 * 60 * 1000);
    if (client?._intervals) client._intervals.add(timer);
    if (typeof timer.unref === 'function') timer.unref();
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
