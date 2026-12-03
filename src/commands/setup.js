const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ChannelType,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');
const { updateConfig } = require('../modules/guildConfig');
const economyManager = require('../modules/economyManager');
const welcomeConfig = require('../modules/welcomeConfig');
const { getLanguage } = require('../modules/i18n');
const { COLORS, DIVIDER, styledEmbed } = require('../modules/uiTheme');

const { getWebBaseUrl } = require('../modules/webApi');
const WEB_URL = getWebBaseUrl();

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup')
        .setDescription('Configuration rapide tout-en-un du serveur (Sécurité, Logs, Bienvenue, Économie & Vocal AFK)')
        .setDescriptionLocalizations({
            'en-US': 'All-in-one quick server setup (Security, Logs, Welcome, Economy & AFK Voice)',
            'en-GB': 'All-in-one quick server setup (Security, Logs, Welcome, Economy & AFK Voice)'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(opt =>
            opt.setName('salon-logs')
                .setDescription('Salon principal des logs sécurité & modération')
                .setDescriptionLocalizations({ 'en-US': 'Main security & moderation log channel', 'en-GB': 'Main security & moderation log channel' })
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(false))
        .addChannelOption(opt =>
            opt.setName('salon-bienvenue')
                .setDescription('Salon des cartes Bienvenue HD 16:9')
                .setDescriptionLocalizations({ 'en-US': 'HD 16:9 Welcome cards channel', 'en-GB': 'HD 16:9 Welcome cards channel' })
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(false))
        .addChannelOption(opt =>
            opt.setName('salon-afk')
                .setDescription('Salon vocal AFK (exclu de l\'XP & Coins vocaux)')
                .setDescriptionLocalizations({ 'en-US': 'AFK voice channel (excluded from voice XP & coins)', 'en-GB': 'AFK voice channel (excluded from voice XP & coins)' })
                .addChannelTypes(ChannelType.GuildVoice)
                .setRequired(false))
        .addBooleanOption(opt =>
            opt.setName('bouclier-max')
                .setDescription('Activer tous les boucliers Anti-Raid / Anti-Nuke / Anti-Spam (Défaut: Oui)')
                .setDescriptionLocalizations({ 'en-US': 'Enable all Anti-Raid / Anti-Nuke / Anti-Spam shields (Default: True)', 'en-GB': 'Enable all Anti-Raid / Anti-Nuke / Anti-Spam shields (Default: True)' })
                .setRequired(false))
        .addBooleanOption(opt =>
            opt.setName('economie-xp')
                .setDescription('Activer Économie, Boutique & XP Texte/Vocal (Défaut: Oui)')
                .setDescriptionLocalizations({ 'en-US': 'Enable Economy, Shop & Text/Voice XP (Default: True)', 'en-GB': 'Enable Economy, Shop & Text/Voice XP (Default: True)' })
                .setRequired(false)),

    async execute(interaction, client) {
        const guild = interaction.guild;
        const isEn = getLanguage(guild.id) === 'en';
        const logCh = interaction.options.getChannel('salon-logs');
        const welCh = interaction.options.getChannel('salon-bienvenue');
        const afkCh = interaction.options.getChannel('salon-afk');
        const fullShield = interaction.options.getBoolean('bouclier-max') ?? true;
        const ecoXp = interaction.options.getBoolean('economie-xp') ?? true;

        const applied = [];

        if (fullShield) {
            for (const [k, v] of Object.entries({
                antiRaid: true,
                raidThreshold: 4,
                antiNuke: true,
                antiBot: true,
                antiLink: true,
                antiSpam: true,
                antiMention: true,
                protectServer: true,
                nightMode: 'auto',
                warnTiers: 'normal'
            })) {
                updateConfig(guild.id, k, v);
            }
            applied.push(isEn ? '🛡️ **Full Shield 100%** (Anti-Raid, Anti-Nuke, Anti-Bot, Anti-Spam, ServerGuard)' : '🛡️ **Bouclier 100%** (Anti-Raid, Anti-Nuke, Anti-Bot, Anti-Spam, ServerGuard)');
        }

        if (ecoXp) {
            updateConfig(guild.id, 'levelsEnabled', true);
            updateConfig(guild.id, 'voiceXpEnabled', true);
            economyManager.updateEcoConfig(guild.id, { enabled: true });
            applied.push(isEn ? '💰 **Economy, Shop & Text/Voice XP** enabled' : '💰 **Économie, Boutique & XP Texte/Vocal** activés');
        }

        if (logCh) {
            updateConfig(guild.id, 'logChannel', logCh.id);
            updateConfig(guild.id, 'advancedLogs', {
                messages: logCh.id,
                members: logCh.id,
                voice: logCh.id,
                moderation: logCh.id,
                server: logCh.id,
                security: logCh.id
            });
            applied.push(isEn ? `📜 **6-Stream Logs** routed to ${logCh}` : `📜 **Logs 6 Flux** routés vers ${logCh}`);
        }

        if (welCh) {
            welcomeConfig.set(guild.id, { enabled: true, cardEnabled: true, channelId: welCh.id });
            applied.push(isEn ? `👋 **HD Welcome Cards** set to ${welCh}` : `👋 **Cartes Bienvenue HD** définies dans ${welCh}`);
        }

        if (afkCh) {
            updateConfig(guild.id, 'afkVoiceChannelId', afkCh.id);
            await guild.setAFKChannel(afkCh.id, '[ShieldGuard /setup] Salon Vocal AFK').catch(() => {});
            applied.push(isEn ? `💤 **AFK Voice Channel** set to ${afkCh}` : `💤 **Salon Vocal AFK** défini sur ${afkCh}`);
        }

        const embed = styledEmbed(client, {
            color: COLORS.SUCCESS,
            title: isEn ? `⚡ ${guild.name} • Quick Setup Complete!` : `⚡ ${guild.name} • Configuration Rapide Terminée !`,
            description:
                `${DIVIDER}\n\n` +
                applied.map(line => `✅ ${line}`).join('\n') +
                `\n\n${DIVIDER}\n` +
                (isEn
                    ? '🎨 *Fine-tune every style, shop item, radio & ticket panel in real time from the Web Dashboard!*'
                    : '🎨 *Personnalisez chaque style de carte, boutique, radio 24/7 et panneau tickets en temps réel sur le Dashboard Web !*')
        }).setThumbnail(guild.iconURL({ dynamic: true }));

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setLabel(isEn ? 'Open Web Dashboard' : 'Ouvrir le Dashboard Web')
                .setEmoji('🌐')
                .setStyle(ButtonStyle.Link)
                .setURL(`${WEB_URL}/#dashboard/${guild.id}`)
        );

        return interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
    }
};
