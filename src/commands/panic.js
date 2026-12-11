/**
 * @file panic.js
 * @description Bouton rouge d'urgence Anti-Raid : active le Shield 100% + verrouille les salons textuels en 1 commande.
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { updateConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('panic')
        .setDescription('Urgence Anti-Raid : active toutes les protections à 100% et verrouille le serveur.')
        .setDescriptionLocalizations({
            'en-US': 'Anti-Raid Emergency: enable 100% shields and lock down server text channels.',
            'en-GB': 'Anti-Raid Emergency: enable 100% shields and lock down server text channels.'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addBooleanOption(opt =>
            opt.setName('lock_channels')
                .setDescription('Verrouiller tous les salons textuels pour @everyone ? (défaut: oui)')
                .setDescriptionLocalizations({
                    'en-US': 'Lock all text channels for @everyone? (default: true)',
                    'en-GB': 'Lock all text channels for @everyone? (default: true)'
                })
                .setRequired(false)
        ),

    async execute(interaction) {
        const guild = interaction.guild;
        if (!guild) return;
        const isEn = getLanguage(guild.id) === 'en';
        const lockChannels = interaction.options.getBoolean('lock_channels') ?? true;

        await interaction.deferReply({ ephemeral: false });

        // 1. Active toutes les protections au maximum
        const shieldSettings = {
            antiRaid: true,
            raidThreshold: 3,
            antiNuke: true,
            antiBot: true,
            antiLink: true,
            antiSpam: true,
            antiMention: true,
            protectServer: true,
            warnTiers: 'strict',
            nightMode: 'auto'
        };
        for (const [k, v] of Object.entries(shieldSettings)) {
            updateConfig(guild.id, k, v);
        }

        // 2. Verrouille les salons textuels si demandé
        let lockedCount = 0;
        if (lockChannels) {
            const everyone = guild.roles.everyone;
            const textChannels = guild.channels.cache.filter(c => c.type === ChannelType.GuildText);
            for (const ch of textChannels.values()) {
                try {
                    await ch.permissionOverwrites.edit(everyone, { SendMessages: false }, { reason: `ShieldGuard /panic (${interaction.user.tag})` });
                    lockedCount++;
                } catch {}
            }
        }

        const embed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle(isEn ? '🚨 PANIC MODE ACTIVATED — MAXIMUM SHIELD' : '🚨 MODE PANIQUE ACTIVÉ — BOUCLIER MAXIMUM')
            .setDescription(isEn
                ? `All 8 ShieldGuard protections are now locked at **100%**.\n${lockChannels ? `🔒 **${lockedCount}** text channel(s) locked for \`@everyone\`.` : '🔓 Channels left unlocked as requested.'}\n\nUse \`/moderation unlock\` when the threat is over.`
                : `Les 8 piliers de protection ShieldGuard sont activés à **100 %**.\n${lockChannels ? `🔒 **${lockedCount}** salon(s) textuel(s) verrouillé(s) pour \`@everyone\`.` : '🔓 Salons laissés ouverts selon votre choix.'}\n\nUtilisez \`/moderation unlock\` une fois la menace écartée.`)
            .addFields(
                { name: '🛡️ Shields', value: '`Anti-Raid (3)` • `Anti-Nuke` • `Anti-Bot` • `ServerGuard`', inline: false },
                { name: isEn ? '👮 Triggered by' : '👮 Déclenché par', value: `<@${interaction.user.id}>`, inline: true }
            )
            .setFooter({ text: 'ShieldGuard v10.0 • Emergency Defense' })
            .setTimestamp();

        await interaction.editReply({ embeds: [embed] });
    }
};
