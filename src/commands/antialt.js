/**
 * @file antialt.js
 * @description Commande /antialt — Détection Double Compte & Ban Evasion (Anti-Alt Pro v10.0) en Components V2.
 */

const {
    SlashCommandBuilder,
    PermissionsBitField,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    SectionBuilder,
    ThumbnailBuilder,
    MessageFlags
} = require('discord.js');
const antiAlt = require('../modules/antiAlt');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('antialt')
        .setDescription('🕵️ Anti-Alt Pro : détection double compte & Ban Evasion (score 0-100)')
        .setDescriptionLocalizations({
            'en-US': '🕵️ Anti-Alt Pro: alt account & Ban Evasion detection (0-100 score)',
            'en-GB': '🕵️ Anti-Alt Pro: alt account & Ban Evasion detection (0-100 score)'
        })
        .setDefaultMemberPermissions(PermissionsBitField.Flags.ModerateMembers)
        .addSubcommand(sub =>
            sub.setName('config')
                .setDescription('Configurer le système de détection de doubles comptes')
                .addBooleanOption(o => o.setName('activer').setDescription('Activer ou désactiver Anti-Alt'))
                .addStringOption(o => o.setName('action').setDescription('Action automatique sur un double compte')
                    .addChoices(
                        { name: '📋 Alerte Staff uniquement (Log)', value: 'log' },
                        { name: '🔒 Quarantaine (Rôle ou Timeout 24h)', value: 'quarantine' },
                        { name: '👢 Expulser automatiquement (Kick)', value: 'kick' },
                        { name: '🔨 Bannir automatiquement (Ban)', value: 'ban' }
                    ))
                .addIntegerOption(o => o.setName('age_min_jours').setDescription('Âge minimum du compte en jours (0-365)').setMinValue(0).setMaxValue(365))
                .addIntegerOption(o => o.setName('seuil_risque').setDescription('Score de risque minimum pour déclencher (20-95, défaut 55)').setMinValue(20).setMaxValue(95))
                .addRoleOption(o => o.setName('role_quarantaine').setDescription('Rôle de quarantaine à attribuer automatiquement'))
        )
        .addSubcommand(sub =>
            sub.setName('check')
                .setDescription('Analyser un membre pour détecter un double compte ou un ban evasion')
                .addUserOption(o => o.setName('membre').setDescription('Membre à analyser').setRequired(true))
        )
        .addSubcommand(sub =>
            sub.setName('scan')
                .setDescription('Scanner tout le serveur pour repérer les doubles comptes actifs')
        )
        .addSubcommand(sub =>
            sub.setName('whitelist')
                .setDescription('Ajouter ou retirer un membre de la liste blanche Anti-Alt')
                .addUserOption(o => o.setName('membre').setDescription('Membre à autoriser / retirer').setRequired(true))
        ),

    cooldown: 3,

    async execute(interaction) {
        const sub = interaction.options.getSubcommand();
        const guild = interaction.guild;

        if (sub === 'config') {
            if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
                return interaction.reply({ content: '❌ Permission **Gérer le serveur** requise pour modifier la configuration.', flags: 64 });
            }
            const patch = {};
            const activer = interaction.options.getBoolean('activer');
            const action = interaction.options.getString('action');
            const ageMin = interaction.options.getInteger('age_min_jours');
            const seuil = interaction.options.getInteger('seuil_risque');
            const qRole = interaction.options.getRole('role_quarantaine');

            if (activer !== null) patch.enabled = activer;
            if (action !== null) patch.action = action;
            if (ageMin !== null) patch.minAccountAgeDays = ageMin;
            if (seuil !== null) patch.alertThreshold = seuil;
            if (qRole !== null) patch.quarantineRoleId = qRole.id;

            const cfg = Object.keys(patch).length
                ? antiAlt.updateAntiAltConfig(guild.id, patch)
                : antiAlt.getAntiAltConfig(guild.id);
            const stats = antiAlt.getGuildAltStats(guild.id);

            const actionLabels = {
                log: '📋 Alerte Staff (Surveillance)',
                quarantine: '🔒 Quarantaine auto',
                kick: '👢 Expulsion auto (Kick)',
                ban: '🔨 Bannissement auto (Ban)'
            };

            const container = new ContainerBuilder()
                .setAccentColor(cfg.enabled ? 0x38BDF8 : 0x64748B)
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `### 🕵️ Configuration Anti-Alt Pro — ${cfg.enabled ? '🟢 ACTIF' : '🔴 DÉSACTIVÉ'}\n` +
                        `> ⚡ **Action auto :** ${actionLabels[cfg.action] || cfg.action}\n` +
                        `> 🕒 **Âge minimum requis :** \`${cfg.minAccountAgeDays} jour(s)\`\n` +
                        `> 🎯 **Seuil de déclenchement :** \`${cfg.alertThreshold}/100\`\n` +
                        `> 🔒 **Rôle Quarantaine :** ${cfg.quarantineRoleId ? `<@&${cfg.quarantineRoleId}>` : '`Timeout 24h par défaut`'}\n` +
                        `> 🧠 **Empreintes de bannis en mémoire :** \`${stats.bannedFingerprints}\` • **Whitelist :** \`${cfg.whitelist.length}\``
                    )
                )
                .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `**Modules d'analyse actifs :**\n` +
                        `• ${cfg.checkBannedMatch ? '✅' : '❌'} Détection **Ban Evasion** (avatar & pseudo des bannis)\n` +
                        `• ${cfg.checkSimilarName ? '✅' : '❌'} Détection **Double Compte** sur le serveur (Levenshtein + racine)\n` +
                        `• ${cfg.checkAvatar ? '✅' : '❌'} Vérification **Avatar par défaut Discord**\n` +
                        `• ${cfg.checkJoinCluster ? '✅' : '❌'} Détection **Clusters de création & rafales d'invitations**\n` +
                        `-# 🛡️ ShieldGuard v10.0 • Aussi configurable en direct depuis le Dashboard Web`
                    )
                );

            return interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 | 64 });
        }

        if (sub === 'check') {
            const targetUser = interaction.options.getUser('membre', true);
            const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
            if (!targetMember) {
                return interaction.reply({ content: '❌ Ce membre n\'est pas présent sur le serveur.', flags: 64 });
            }
            const res = antiAlt.analyzeMember(targetMember, null, { isManualScan: true });
            const accent = res.score >= 80 ? 0xED4245 : (res.score >= 55 ? 0xF59E0B : (res.score >= 30 ? 0x38BDF8 : 0x22C55E));
            const createdTs = Math.floor(targetUser.createdTimestamp / 1000);

            const container = new ContainerBuilder()
                .setAccentColor(accent)
                .addSectionComponents(
                    new SectionBuilder()
                        .addTextDisplayComponents(
                            new TextDisplayBuilder().setContent(
                                `### 🔎 Analyse Anti-Alt — \`${targetUser.username}\`\n` +
                                `**Score de risque :** ${antiAlt.buildRiskBar(res.score)} (${res.whitelisted ? '✅ Whitelisté' : res.level})\n` +
                                `**Compte créé :** <t:${createdTs}:F> (<t:${createdTs}:R>)`
                            )
                        )
                        .setThumbnailAccessory(
                            new ThumbnailBuilder({ media: { url: targetUser.displayAvatarURL({ extension: 'png', size: 256 }) } })
                        )
                )
                .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        res.whitelisted
                            ? '✅ Ce membre est dans la **liste blanche Anti-Alt** (vérifié légitime).'
                            : (res.reasons.length
                                ? `**Signaux détectés (${res.reasons.length}) :**\n${res.reasons.map(r => `• ${r}`).join('\n')}`
                                : '✅ **Aucun signal suspect détecté.** Ce compte semble parfaitement légitime.')
                    )
                )
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# 🛡️ ShieldGuard Anti-Alt Pro v10.0 • ${guild.name}`));

            return interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 | 64 });
        }

        if (sub === 'scan') {
            await interaction.deferReply({ flags: 64 });
            const suspects = await antiAlt.scanGuild(guild);
            const top = suspects.slice(0, 12);

            const body = top.length
                ? top.map((s, i) => `**${i + 1}.** <@${s.member.id}> (\`${s.member.user.username}\`) — **${s.score}/100** (${s.level})\n> ${s.reasons[0] || 'Signal suspect'}`).join('\n\n')
                : '✅ **Aucun double compte ou compte suspect détecté sur le serveur !**';

            const container = new ContainerBuilder()
                .setAccentColor(top.length ? 0xF59E0B : 0x22C55E)
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `### 🛰️ Scan Anti-Alt du Serveur — ${guild.name}\n` +
                        `**Membres analysés :** \`${guild.members.cache.filter(m => !m.user.bot).size}\` • **Suspects détectés :** \`${suspects.length}\``
                    )
                )
                .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(body.slice(0, 3600)))
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# 🛡️ Utilisez /antialt check @membre pour le rapport complet ou /antialt whitelist @membre`));

            return interaction.editReply({ components: [container], flags: MessageFlags.IsComponentsV2 });
        }

        if (sub === 'whitelist') {
            const targetUser = interaction.options.getUser('membre', true);
            const cfg = antiAlt.getAntiAltConfig(guild.id);
            const exists = cfg.whitelist.includes(targetUser.id);
            const nextList = exists
                ? cfg.whitelist.filter(id => id !== targetUser.id)
                : [...cfg.whitelist, targetUser.id];
            antiAlt.updateAntiAltConfig(guild.id, { whitelist: nextList });

            return interaction.reply({
                content: exists
                    ? `🔓 <@${targetUser.id}> a été **retiré** de la liste blanche Anti-Alt.`
                    : `✅ <@${targetUser.id}> a été **ajouté** à la liste blanche Anti-Alt (ne sera plus signalé).`,
                flags: 64
            });
        }
    }
};
