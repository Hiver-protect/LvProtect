const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ChannelType,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    MessageFlags
} = require('discord.js');
const { getLanguage } = require('../modules/i18n');
const { sendSecurityLog } = require('../modules/antiraid');
const { EmbedBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('nuke')
        .setDescription('Réinitialise complètement ce salon (clone + supprime l\'ancien) pour nettoyer un raid')
        .setDescriptionLocalizations({
            'en-US': 'Completely reset this channel (clone + delete old) to wipe spam/raids',
            'en-GB': 'Completely reset this channel (clone + delete old) to wipe spam/raids'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction, client) {
        const isEn = getLanguage(interaction.guild.id) === 'en';
        const ch = interaction.channel;

        if (!ch || ch.type !== ChannelType.GuildText) {
            return interaction.reply({
                content: isEn ? '❌ This command can only be used in a standard text channel.' : '❌ Cette commande ne peut être utilisée que dans un salon textuel standard.',
                flags: 64
            });
        }

        await interaction.reply({
            content: isEn ? '☢️ Resetting channel...' : '☢️ Réinitialisation du salon en cours...',
            flags: 64
        });

        try {
            const pos = ch.position;
            const cloned = await ch.clone({
                reason: `Channel nuke by ${interaction.user.tag}`
            });
            await cloned.setPosition(pos).catch(() => {});
            await ch.delete(`Channel nuke by ${interaction.user.tag}`);

            const container = new ContainerBuilder()
                .setAccentColor(0x38BDF8)
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        isEn
                            ? `### ☢️ Channel Reset Complete\n-# ShieldGuard v10.0 • Executed by ${interaction.user.tag}`
                            : `### ☢️ Salon Réinitialisé avec Succès\n-# ShieldGuard v10.0 • Exécuté par ${interaction.user.tag}`
                    )
                )
                .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        isEn
                            ? 'All previous messages have been wiped while preserving channel permissions, category, and settings.'
                            : 'Tous les anciens messages ont été purgés en conservant les permissions, la catégorie et la position du salon.'
                    )
                );

            await cloned.send({ components: [container], flags: MessageFlags.IsComponentsV2 });

            const logEmbed = new EmbedBuilder()
                .setColor(0x38BDF8)
                .setTitle(isEn ? '☢️ Channel Nuked / Reset' : '☢️ Salon Réinitialisé (/nuke)')
                .setDescription(isEn
                    ? `Channel **#${cloned.name}** was reset by ${interaction.user} (\`${interaction.user.id}\`).`
                    : `Le salon **#${cloned.name}** a été réinitialisé par ${interaction.user} (\`${interaction.user.id}\`).`)
                .setTimestamp();
            await sendSecurityLog(interaction.guild, logEmbed, client);
        } catch (err) {
            await interaction.followUp({
                content: isEn ? `❌ Failed to reset channel: ${err.message}` : `❌ Impossible de réinitialiser le salon : ${err.message}`,
                flags: 64
            }).catch(() => {});
        }
    }
};
