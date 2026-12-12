const { 
    SlashCommandBuilder, 
    PermissionFlagsBits, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle 
} = require('discord.js');

const { calculateSecurityScore, sendSecurityLog } = require('../modules/antiraid');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');

const SUPPORT_URL = "https://discord.gg/xzFhXQU9WR";

function createProgressBar(percent) {
    const size = 10;
    const progress = Math.min(size, Math.max(0, Math.round((size * percent) / 100)));
    const empty = size - progress;
    return `[${"▰".repeat(progress)}${"▱".repeat(empty)}] ${percent}%`;
}

function buildAuditEmbed(guild, client) {
    const isEn = (getLanguage(guild.id) === 'en');
    const { score, grade, color, checks } = calculateSecurityScore(guild);

    const gradeTitles = {
        'S': isEn ? '🛡️ GRADE S • MAXIMUM DEFENSE' : '🛡️ GRADE S • PROTECTION MAXIMALE',
        'A': isEn ? '🟢 GRADE A • HIGH DEFENSE' : '🟢 GRADE A • TRÈS HAUTE SÉCURITÉ',
        'B': isEn ? '🟡 GRADE B • MODERATE DEFENSE' : '🟡 GRADE B • SÉCURITÉ MODÉRÉE',
        'C': isEn ? '🟠 GRADE C • WEAK DEFENSE' : '🟠 GRADE C • SÉCURITÉ FAIBLE',
        'F': isEn ? '🔴 GRADE F • VULNERABLE' : '🔴 GRADE F • VULNÉRABILITÉ CRITIQUE'
    };

    const gradeComment = {
        'S': isEn 
            ? 'Server is heavily guarded with proactive 24/7 shields, honeypot traps and strict verification.' 
            : 'Serveur fortifié avec boucliers 24/7, piège pot de miel et vérification obligatoire.',
        'A': isEn 
            ? 'Great defensive posture. Only minor optional enhancements remain.' 
            : 'Très bonne posture défensive. Seuls quelques modules optionnels ne sont pas activés.',
        'B': isEn 
            ? 'Moderate security. Some vital components (e.g. Honeypot or Captcha) should be set up.' 
            : 'Sécurité intermédiaire. Des composants vitaux (ex: Pot de Miel ou Captcha) manquent.',
        'C': isEn 
            ? 'Several security holes detected! Server is vulnerable to raids and spam attacks.' 
            : 'Plusieurs failles critiques détectées ! Le serveur est exposé aux raids et raids mass-join.',
        'F': isEn 
            ? 'CRITICAL: Server has almost no active protections. Raiders can harm the guild!' 
            : 'CRITIQUE : Le serveur ne dispose d\'aucune protection active. Risque d\'attaque imminent !'
    };

    const checklistText = checks.map(c => {
        const icon = c.active ? '🟢' : '🔴';
        const title = isEn ? c.titleEn : c.titleFr;
        const detail = isEn ? c.detailEn : c.detailFr;
        return `${icon} **${title}** (\`${c.points}/${c.max} pts\`)\n   └ *${detail}*`;
    }).join('\n\n');

    const embed = new EmbedBuilder()
        .setColor(color)
        .setTitle(isEn ? `🛡️ ShieldGuard • Server Security Audit` : `🛡️ ShieldGuard • Audit de Sécurité du Serveur`)
        .setDescription(
            `### ${gradeTitles[grade] || '🛡️ AUDIT REPORT'}\n` +
            `**${isEn ? 'Security Score' : 'Score de Sécurité'} :** \`${score}/100\`\n` +
            `\`${createProgressBar(score)}\`\n\n` +
            `*${gradeComment[grade]}*\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `### 📋 ${isEn ? 'Defense Matrix Checklist' : 'Matrice des Contrôles de Sécurité'}\n\n` +
            `${checklistText}\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
        )
        .addFields(
            {
                name: isEn ? "💡 Recommendations" : "💡 Recommandations de Sécurité",
                value: checks.filter(c => !c.active).length > 0
                    ? checks.filter(c => !c.active).map(c => `• **${isEn ? c.titleEn : c.titleFr}** : ${isEn ? 'Enable in `/setting` or `/honeypot`' : 'Activer via `/setting` ou `/honeypot`'}`).join('\n')
                    : (isEn ? "✅ Excellent! All primary defense layers are active and operational." : "✅ Félicitations ! Toutes les couches de sécurité sont opérationnelles."),
                inline: false
            }
        )
        .setThumbnail(guild.iconURL({ dynamic: true }) || client.user.displayAvatarURL())
        .setFooter({ 
            text: isEn ? "ShieldGuard Security Engine • Real-time Threat Assessment" : "ShieldGuard Security Engine • Évaluation des Menaces en Temps Réel", 
            iconURL: client.user.displayAvatarURL() 
        })
        .setTimestamp();

    return embed;
}

function buildAuditButtons(guild) {
    const isEn = (getLanguage(guild.id) === 'en');
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('btn_audit_refresh')
            .setLabel(isEn ? 'Re-scan / Refresh' : 'Ré-analyser en Direct')
            .setEmoji('🔄')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId('btn_audit_fullshield')
            .setLabel(isEn ? 'Activate Full Shield' : 'Activer Full Shield 100%')
            .setEmoji('🛡️')
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setLabel(isEn ? 'Support Server' : 'Serveur Support')
            .setEmoji('💬')
            .setStyle(ButtonStyle.Link)
            .setURL(SUPPORT_URL)
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('security')
        .setDescription('🛡️ Audit complet de sécurité et score de défense du serveur (0-100)')
        .setDescriptionLocalizations({
            'en-US': '🛡️ Complete server security audit & defense score (0-100)',
            'en-GB': '🛡️ Complete server security audit & defense score (0-100)'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        
        // 1. AUDIT
        .addSubcommand(sub =>
            sub.setName('audit')
                .setDescription('Effectuer un audit complet des défenses du serveur (Score sur 100)')
                .setDescriptionLocalizations({
                    'en-US': 'Run a full security audit and calculate defense score (out of 100)',
                    'en-GB': 'Run a full security audit and calculate defense score (out of 100)'
                }))

        // 2. SHIELD
        .addSubcommand(sub =>
            sub.setName('shield')
                .setDescription('Activer instantanément le bouclier maximal ShieldGuard (Full Shield 100%)')
                .setDescriptionLocalizations({
                    'en-US': 'Instantly activate maximum server defense (Full Shield 100%)',
                    'en-GB': 'Instantly activate maximum server defense (Full Shield 100%)'
                }))

        // 3. STATUS
        .addSubcommand(sub =>
            sub.setName('status')
                .setDescription('Afficher un aperçu rapide du score et de l\'état des boucliers')
                .setDescriptionLocalizations({
                    'en-US': 'Display a quick overview of server security posture',
                    'en-GB': 'Display a quick overview of server security posture'
                })),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;
        const isEn = (getLanguage(guild.id) === 'en');

        // ==========================================
        // 1. AUDIT OU STATUS
        // ==========================================
        if (sub === 'audit' || sub === 'status') {
            const embed = buildAuditEmbed(guild, client);
            const row = buildAuditButtons(guild);

            return await interaction.reply({
                embeds: [embed],
                components: [row]
            });
        }

        // ==========================================
        // 2. SHIELD (FULL SHIELD ACTIVATION)
        // ==========================================
        if (sub === 'shield') {
            updateConfig(guild.id, 'antiRaid', true);
            updateConfig(guild.id, 'raidThreshold', 4); // Strict threshold
            updateConfig(guild.id, 'antiBot', true);
            updateConfig(guild.id, 'antiNuke', true);
            updateConfig(guild.id, 'antiLink', true);
            updateConfig(guild.id, 'antiSpam', true);
            updateConfig(guild.id, 'antiMention', true);
            updateConfig(guild.id, 'protectServer', true);
            updateConfig(guild.id, 'warnTiers', 'strict');
            updateConfig(guild.id, 'nightMode', 'auto');

            const embed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle(isEn ? "🛡️ Full Shield 100% Activated!" : "🛡️ Bouclier Maximal Full Shield 100% Activé !")
                .setDescription(
                    isEn
                        ? `All defense pillars have been locked to maximum security:\n` +
                          `• **Anti-Raid :** Strict threshold (\`4 joins / 15s\`)\n` +
                          `• **Anti-Bot Rogue :** Instant auto-kick locked\n` +
                          `• **Anti-Phishing & Anti-Scam :** 100% active\n` +
                          `• **Night Watchdog :** Automatic mode (11 PM - 7 AM)\n` +
                          `• **Auto-Mod :** Strict disciplinary escalation`
                        : `Tous les piliers de défense ont été verrouillés en mode haute protection :\n` +
                          `• **Anti-Raid :** Seuil strict (\`4 arrivées / 15s\`)\n` +
                          `• **Anti-Bot Rogue :** Expulsion immédiate des bots non certifiés\n` +
                          `• **Anti-Phishing & Anti-Scam :** 100% actif\n` +
                          `• **Mode Nuit :** Surveillance nocturne automatique (23h - 07h)\n` +
                          `• **Auto-Modération :** Paliers stricts avec sanctions automatiques`
                )
                .setFooter({ text: "ShieldGuard v10.0 • Core Security", iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('btn_audit_refresh')
                    .setLabel(isEn ? 'View New Audit Score' : 'Voir le Nouveau Score d\'Audit')
                    .setEmoji('📊')
                    .setStyle(ButtonStyle.Primary)
            );

            return await interaction.reply({
                embeds: [embed],
                components: [row]
            });
        }
    },

    buildAuditEmbed,
    buildAuditButtons
};
