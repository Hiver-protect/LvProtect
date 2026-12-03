/**
 * @file antiraid.js
 * @description Panel rapide de gestion Anti-Raid & Anti-Nuke (statut, activation 100%, seuil).
 */

const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } = require('discord.js');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const { getLanguage } = require('../modules/i18n');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('antiraid')
        .setDescription('Contrôler rapidement la protection Anti-Raid et Anti-Nuke du serveur.')
        .setDescriptionLocalizations({
            'en-US': 'Quickly control server Anti-Raid and Anti-Nuke protection.',
            'en-GB': 'Quickly control server Anti-Raid and Anti-Nuke protection.'
        })
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addSubcommand(sub =>
            sub.setName('status')
                .setDescription('Afficher l\'état actuel des boucliers Anti-Raid et Anti-Nuke.')
                .setDescriptionLocalizations({
                    'en-US': 'Show current Anti-Raid and Anti-Nuke shield status.',
                    'en-GB': 'Show current Anti-Raid and Anti-Nuke shield status.'
                })
        )
        .addSubcommand(sub =>
            sub.setName('max')
                .setDescription('Activer tous les boucliers Anti-Raid / Anti-Nuke à 100% en 1 clic.')
                .setDescriptionLocalizations({
                    'en-US': 'Enable all Anti-Raid / Anti-Nuke shields at 100% in 1 click.',
                    'en-GB': 'Enable all Anti-Raid / Anti-Nuke shields at 100% in 1 click.'
                })
        )
        .addSubcommand(sub =>
            sub.setName('off')
                .setDescription('Désactiver temporairement les boucliers Anti-Raid / Anti-Nuke (maintenance).')
                .setDescriptionLocalizations({
                    'en-US': 'Temporarily disable Anti-Raid / Anti-Nuke shields (maintenance).',
                    'en-GB': 'Temporarily disable Anti-Raid / Anti-Nuke shields (maintenance).'
                })
        )
        .addSubcommand(sub =>
            sub.setName('threshold')
                .setDescription('Régler le nombre d\'arrivées simultanées déclenchant l\'Anti-Raid.')
                .setDescriptionLocalizations({
                    'en-US': 'Set the simultaneous joins threshold that triggers Anti-Raid.',
                    'en-GB': 'Set the simultaneous joins threshold that triggers Anti-Raid.'
                })
                .addIntegerOption(opt =>
                    opt.setName('joins')
                        .setDescription('Nombre d\'arrivées en 10s (entre 2 et 25)')
                        .setDescriptionLocalizations({
                            'en-US': 'Number of joins in 10s (between 2 and 25)',
                            'en-GB': 'Number of joins in 10s (between 2 and 25)'
                        })
                        .setMinValue(2)
                        .setMaxValue(25)
                        .setRequired(true)
                )
        ),

    async execute(interaction) {
        const guild = interaction.guild;
        if (!guild) return;
        const isEn = getLanguage(guild.id) === 'en';
        const sub = interaction.options.getSubcommand();

        if (sub === 'max') {
            for (const [k, v] of Object.entries({
                antiRaid: true, raidThreshold: 4, antiNuke: true, antiBot: true,
                antiLink: true, antiSpam: true, antiMention: true, protectServer: true
            })) {
                updateConfig(guild.id, k, v);
            }
            const embed = new EmbedBuilder()
                .setColor(0x2ECC71)
                .setTitle(isEn ? '🛡️ Anti-Raid & Anti-Nuke MAX Enabled' : '🛡️ Bouclier Anti-Raid & Anti-Nuke MAX Activé')
                .setDescription(isEn
                    ? 'All 8 proactive shields are now **ACTIVE** (`Anti-Raid`, `Anti-Nuke`, `Anti-Bot`, `Anti-Link`, `Anti-Spam`, `Anti-Mention`, `ServerGuard`).'
                    : 'Les 8 boucliers proactifs sont maintenant **ACTIFS** (`Anti-Raid`, `Anti-Nuke`, `Anti-Bot`, `Anti-Link`, `Anti-Spam`, `Anti-Mention`, `ServerGuard`).')
                .setTimestamp();
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'off') {
            for (const k of ['antiRaid', 'antiNuke', 'antiBot', 'antiLink', 'antiSpam', 'antiMention']) {
                updateConfig(guild.id, k, false);
            }
            return interaction.reply({
                content: isEn
                    ? '🟡 Anti-Raid & Anti-Nuke shields paused (maintenance mode). Run `/antiraid max` to re-enable.'
                    : '🟡 Boucliers Anti-Raid & Anti-Nuke mis en pause (maintenance). Lancez `/antiraid max` pour réactiver.',
                ephemeral: true
            });
        }

        if (sub === 'threshold') {
            const joins = interaction.options.getInteger('joins', true);
            updateConfig(guild.id, 'antiRaid', true);
            updateConfig(guild.id, 'raidThreshold', joins);
            return interaction.reply({
                content: isEn
                    ? `✅ Anti-Raid enabled with a threshold of **${joins} joins / 10s**.`
                    : `✅ Anti-Raid activé avec un seuil de **${joins} arrivées / 10s**.`,
                ephemeral: true
            });
        }

        const c = getConfig(guild.id) || {};
        const flag = (v) => v ? '🟢 ON' : '🔴 OFF';
        const embed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle(isEn ? `🛡️ Anti-Raid Status — ${guild.name}` : `🛡️ Statut Anti-Raid — ${guild.name}`)
            .addFields(
                { name: 'Anti-Raid', value: `${flag(c.antiRaid)} (${c.raidThreshold || 5}/10s)`, inline: true },
                { name: 'Anti-Nuke', value: flag(c.antiNuke), inline: true },
                { name: 'Anti-Bot', value: flag(c.antiBot), inline: true },
                { name: 'ServerGuard', value: flag(c.protectServer), inline: true },
                { name: 'Anti-Link / Spam', value: `${flag(c.antiLink)} / ${flag(c.antiSpam)}`, inline: true },
                { name: 'Anti-Mention', value: flag(c.antiMention), inline: true }
            )
            .setFooter({ text: 'ShieldGuard v7.0 • /antiraid max' })
            .setTimestamp();
const { getWebBaseUrl } = require('../modules/webApi');
const WEB_BASE = getWebBaseUrl();
const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setLabel(isEn ? 'Open Web Dashboard' : 'Configurer sur le Panel Web')
                .setEmoji('🌐')
                .setStyle(ButtonStyle.Link)
                .setURL(`${WEB_BASE}/#dashboard/${guild.id}`)
        );
        return interaction.reply({ embeds: [embed], components: [row] });
    }
};
