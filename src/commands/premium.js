/**
 * @file premium.js
 * @description Centre de Contrôle /premium v7.0 : statut complet, slots multi-serveurs, Auto-Mod IA, Scanner Global Banlist VIP, Branding VIP, Backups Cloud, activation de clés & outils Fondateur.
 */

const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    PermissionFlagsBits
} = require('discord.js');
const { getLanguage } = require('../modules/i18n');
const { getConfig, updateConfig } = require('../modules/guildConfig');
const subManager = require('../modules/subscriptionManager');
const { getWebBaseUrl } = require('../modules/webApi');
const aiModeration = require('../modules/aiModeration');
const globalBanlist = require('../modules/globalBanlist');
const backupManager = require('../modules/backupManager');

const FEATURE_CATALOG = [
    { key: 'ai_mod', label: '🧠 Auto-Modération IA Temps Réel (Anti-évasion + Phishing + Escalade)', tier: 'Premium' },
    { key: 'audio_dsp', label: '🎧 Studio Audio DSP 48kHz + Auto-DJ IA', tier: 'Premium' },
    { key: 'auto_backup_6h', label: '☁️ Backups Cloud Auto (6h Premium / 1h VIP)', tier: 'Premium' },
    { key: 'html_transcripts', label: '📄 Transcripts Tickets HTML Pro', tier: 'Premium' },
    { key: 'gif_cards', label: '🎞️ Cartes de Bienvenue GIF Animées', tier: 'Premium' },
    { key: 'unlimited_playlists', label: '🎵 Playlists Custom Illimitées', tier: 'Premium' },
    { key: 'custom_branding', label: '🎨 Branding Bot Personnalisé (Nom, Couleur, Footer)', tier: 'VIP' },
    { key: 'global_banlist', label: '🌍 Global Banlist Inter-Serveurs + Scanner Serveur', tier: 'VIP' },
    { key: 'private_api', label: '🔌 API Privée & Webhooks FiveM / Roblox / Tebex', tier: 'VIP' },
    { key: 'priority_support', label: '🎙️ Résumé Réunion Staff & Support Prioritaire', tier: 'VIP' }
];

module.exports = {
    data: new SlashCommandBuilder()
        .setName('premium')
        .setDescription('Centre de contrôle ShieldGuard Premium & VIP Elite.')
        .setDescriptionLocalizations({
            'en-US': 'ShieldGuard Premium & VIP Elite Control Center.',
            'en-GB': 'ShieldGuard Premium & VIP Elite Control Center.'
        })
        .addSubcommand(sub =>
            sub.setName('status')
                .setDescription('Voir le plan actif, les fonctions débloquées, vos slots et statistiques IA.')
                .setDescriptionLocalizations({ 'en-US': 'View active plan, unlocked features, slots and AI stats.', 'en-GB': 'View active plan, unlocked features, slots and AI stats.' })
        )
        .addSubcommand(sub =>
            sub.setName('servers')
                .setDescription('Gérer vos slots multi-serveurs (assigner ou retirer votre abonnement de ce serveur).')
                .addStringOption(opt =>
                    opt.setName('action')
                        .setDescription('Action sur vos slots')
                        .setRequired(false)
                        .addChoices(
                            { name: '📋 Voir mes serveurs assignés', value: 'list' },
                            { name: '✅ Activer mon abonnement sur CE serveur', value: 'assign' },
                            { name: '❌ Retirer mon abonnement de CE serveur', value: 'unassign' }
                        )
                )
        )
        .addSubcommand(sub =>
            sub.setName('aimod')
                .setDescription('[Premium/VIP] Configurer l\'Auto-Modération IA et voir les détections en direct.')
                .addBooleanOption(opt =>
                    opt.setName('active')
                        .setDescription('Activer ou désactiver l\'Auto-Modération IA')
                        .setRequired(false)
                )
                .addStringOption(opt =>
                    opt.setName('sensibilite')
                        .setDescription('Niveau de sensibilité IA')
                        .setRequired(false)
                        .addChoices(
                            { name: '🟢 Faible (menaces graves uniquement)', value: 'low' },
                            { name: '🟡 Moyen (recommandé)', value: 'medium' },
                            { name: '🔴 Strict (tolérance zéro)', value: 'strict' }
                        )
                )
                .addStringOption(opt =>
                    opt.setName('sanction')
                        .setDescription('Sanction par défaut (avec escalade automatique)')
                        .setRequired(false)
                        .addChoices(
                            { name: '🗑️ Suppression + Escalade', value: 'delete' },
                            { name: '🔇 Timeout 15m + Escalade', value: 'timeout' },
                            { name: '🔒 Quarantaine immédiate', value: 'quarantine' }
                        )
                )
        )
        .addSubcommand(sub =>
            sub.setName('scan')
                .setDescription('[VIP Elite] Scanner tous les membres contre la Global Banlist & comptes suspects.')
        )
        .addSubcommand(sub =>
            sub.setName('branding')
                .setDescription('[VIP Elite] Personnaliser la couleur des embeds, le footer et le pseudo du bot.')
                .addStringOption(opt =>
                    opt.setName('couleur')
                        .setDescription('Couleur hexadécimale (ex: #F5C443)')
                        .setRequired(false)
                )
                .addStringOption(opt =>
                    opt.setName('footer')
                        .setDescription('Texte personnalisé en pied d\'embed')
                        .setRequired(false)
                )
                .addStringOption(opt =>
                    opt.setName('pseudo')
                        .setDescription('Pseudo du bot sur ce serveur')
                        .setRequired(false)
                )
        )
        .addSubcommand(sub =>
            sub.setName('backup')
                .setDescription('[Premium/VIP] Créer un Snapshot Cloud immédiat (rôles, salons, permissions).')
        )
        .addSubcommand(sub =>
            sub.setName('activate')
                .setDescription('Activer une clé de licence Premium ou VIP Elite sur ce serveur.')
                .setDescriptionLocalizations({ 'en-US': 'Activate a Premium or VIP Elite license key on this server.', 'en-GB': 'Activate a Premium or VIP Elite license key on this server.' })
                .addStringOption(opt =>
                    opt.setName('key')
                        .setDescription('Clé de licence (ex: SG-PREM-XXXX-XXXX-XXXX ou SG-VIP-XXXX-XXXX-XXXX)')
                        .setRequired(true)
                )
        )
        .addSubcommand(sub =>
            sub.setName('recap')
                .setDescription('[VIP Elite] Générer et publier un résumé structuré de réunion vocale Staff.')
                .addStringOption(opt =>
                    opt.setName('title')
                        .setDescription('Titre de la réunion')
                        .setRequired(true)
                )
                .addStringOption(opt =>
                    opt.setName('notes')
                        .setDescription('Points clés / décisions (séparés par ;)')
                        .setRequired(true)
                )
        )
        .addSubcommand(sub =>
            sub.setName('generate')
                .setDescription('[Fondateur] Générer une nouvelle clé de licence Premium ou VIP Elite.')
                .addStringOption(opt =>
                    opt.setName('tier')
                        .setDescription('Type d\'abonnement')
                        .setRequired(true)
                        .addChoices(
                            { name: '⚡ Premium', value: 'premium' },
                            { name: '👑 VIP Elite', value: 'vip' }
                        )
                )
                .addIntegerOption(opt =>
                    opt.setName('days')
                        .setDescription('Durée en jours (7, 30, 365, ou 0 = À vie)')
                        .setMinValue(0)
                        .setMaxValue(3650)
                        .setRequired(false)
                )
        )
        .addSubcommand(sub =>
            sub.setName('grant')
                .setDescription('[Fondateur] Attribuer directement un abonnement à ce serveur.')
                .addStringOption(opt =>
                    opt.setName('tier')
                        .setDescription('Plan à attribuer')
                        .setRequired(true)
                        .addChoices(
                            { name: '🛡️ Starter (Gratuit)', value: 'starter' },
                            { name: '⚡ Premium', value: 'premium' },
                            { name: '👑 VIP Elite', value: 'vip' }
                        )
                )
                .addIntegerOption(opt =>
                    opt.setName('days')
                        .setDescription('Durée en jours (0 = À vie)')
                        .setMinValue(0)
                        .setMaxValue(3650)
                        .setRequired(false)
                )
        )
        .addSubcommand(sub =>
            sub.setName('revoke')
                .setDescription('[Fondateur] Révoquer une clé de licence existante.')
                .addStringOption(opt =>
                    opt.setName('key')
                        .setDescription('Clé de licence à révoquer')
                        .setRequired(true)
                )
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const sub = interaction.options.getSubcommand();
        const isAdmin = interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) || interaction.user.id === interaction.guild.ownerId;

        if (sub === 'status') {
            const s = subManager.getGuildSubscription(interaction.guildId);
            const uSub = subManager.getUserSubscription(interaction.user.id);
            const aiSt = aiModeration.getAiStats(interaction.guildId);
            const gbSt = globalBanlist.getGlobalStats();
            const color = s.tier === 'vip' ? 0xF5C443 : (s.tier === 'premium' ? 0xED4245 : 0x5865F2);
            const expText = s.tier === 'starter'
                ? (isEn ? 'Forever (Free)' : 'Illimité (Gratuit)')
                : (s.expiresAt ? `<t:${Math.floor(s.expiresAt / 1000)}:R> (<t:${Math.floor(s.expiresAt / 1000)}:D>)` : (isEn ? '♾️ Lifetime' : '♾️ À vie'));

            const checklist = FEATURE_CATALOG.map(f => {
                const unlocked = s.plan.features.includes(f.key);
                return `${unlocked ? '✅' : '🔒'} ${f.label}`;
            }).join('\n');

            const accountSlotText = uSub.tier !== 'starter'
                ? `${uSub.plan.badge} • \`${uSub.assignedGuilds.length}/${uSub.maxServers}\` serveurs assignés`
                : 'Aucun abonnement compte (Starter)';

            const embed = new EmbedBuilder()
                .setColor(color)
                .setTitle(`${s.plan.badge} • ${interaction.guild.name}`)
                .setDescription(checklist)
                .addFields(
                    { name: '💎 Plan du Serveur', value: `**${s.plan.name}**\n⏳ ${expText}`, inline: true },
                    { name: '👤 Votre Compte', value: accountSlotText, inline: true },
                    { name: '📊 Télémétrie Live', value: `🧠 IA bloqués : \`${aiSt.blocked}\`\n🌍 Global Banlist : \`${gbSt.totalEntries}\` entrées (\`${gbSt.totalBlocked}\` bloqués)`, inline: false }
                )
                .setFooter({ text: 'ShieldGuard v7.0 • /premium servers • /premium aimod • /premium scan' })
                .setTimestamp();

            const webUrl = getWebBaseUrl();
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setLabel('👑 Panel Premium & VIP').setStyle(ButtonStyle.Link).setURL(`${webUrl}/#dashboard/${interaction.guildId}`),
                new ButtonBuilder().setLabel('⚡ Offres -25% (3 Mois)').setStyle(ButtonStyle.Link).setURL(`${webUrl}/#premium`)
            );
            return interaction.reply({ embeds: [embed], components: [row] });
        }

        if (sub === 'servers') {
            const action = interaction.options.getString('action') || 'list';
            const uSub = subManager.getUserSubscription(interaction.user.id);
            if (uSub.tier === 'starter') {
                return interaction.reply({
                    content: `🔒 Vous n'avez pas encore d'abonnement **Premium (3 serveurs)** ou **VIP Elite (10 serveurs)** lié à votre compte.\n⚡ Rendez-vous sur ${getWebBaseUrl()}/#premium (-25% pendant 3 mois) !`,
                    ephemeral: true
                });
            }

            if (action === 'assign' || action === 'unassign') {
                if (!isAdmin) {
                    return interaction.reply({ content: '❌ Seul un Administrateur du serveur peut assigner ou retirer un abonnement ici.', ephemeral: true });
                }
                try {
                    const updated = subManager.assignGuildToUser(interaction.user.id, interaction.guildId, action === 'assign');
                    return interaction.reply({
                        content: action === 'assign'
                            ? `✅ **${updated.plan.badge}** activé sur **${interaction.guild.name}** ! Slots utilisés : \`${updated.assignedGuilds.length}/${updated.maxServers}\`.`
                            : `ℹ️ Abonnement retiré de **${interaction.guild.name}**. Slots utilisés : \`${updated.assignedGuilds.length}/${updated.maxServers}\`.`,
                        ephemeral: true
                    });
                } catch (e) {
                    return interaction.reply({ content: `❌ ${e.message}`, ephemeral: true });
                }
            }

            const lines = uSub.assignedGuilds.length
                ? uSub.assignedGuilds.map((gid, i) => {
                    const g = interaction.client.guilds.cache.get(gid);
                    return `\`${i + 1}.\` **${g ? g.name : gid}** (\`${gid}\`)${gid === interaction.guildId ? ' ← *Ce serveur*' : ''}`;
                }).join('\n')
                : '*Aucun serveur assigné pour le moment. Utilisez `/premium servers action:Activer` !*';

            const embed = new EmbedBuilder()
                .setColor(uSub.tier === 'vip' ? 0xF5C443 : 0xED4245)
                .setTitle(`👤 Mes Slots Multi-Serveurs • ${uSub.plan.badge}`)
                .setDescription(lines)
                .addFields(
                    { name: '📦 Slots Utilisés', value: `\`${uSub.assignedGuilds.length} / ${uSub.maxServers}\``, inline: true },
                    { name: '⏳ Expiration', value: uSub.expiresAt ? `<t:${Math.floor(uSub.expiresAt / 1000)}:R>` : '♾️ À vie', inline: true }
                )
                .setFooter({ text: 'ShieldGuard v7.0 • Gestion Multi-Serveurs' })
                .setTimestamp();
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        if (sub === 'aimod') {
            if (!subManager.hasFeature(interaction.guildId, 'ai_mod')) {
                return interaction.reply({ content: '⚡ L\'**Auto-Modération IA Temps Réel** nécessite le plan **Premium** ou **VIP Elite**.', ephemeral: true });
            }
            if (!isAdmin) {
                return interaction.reply({ content: '❌ Permission Administrateur requise.', ephemeral: true });
            }
            const activeOpt = interaction.options.getBoolean('active');
            const sensOpt = interaction.options.getString('sensibilite');
            const actOpt = interaction.options.getString('sanction');

            if (typeof activeOpt === 'boolean') updateConfig(interaction.guildId, 'aiModEnabled', activeOpt);
            if (sensOpt) updateConfig(interaction.guildId, 'aiModSensitivity', sensOpt);
            if (actOpt) updateConfig(interaction.guildId, 'aiModAction', actOpt);

            const cfg = getConfig(interaction.guildId) || {};
            const st = aiModeration.getAiStats(interaction.guildId);
            const catLines = Object.entries(st.categories).length
                ? Object.entries(st.categories).map(([k, v]) => `• \`${k}\` : **${v}**`).join('\n')
                : 'Aucune menace détectée depuis le démarrage.';

            const embed = new EmbedBuilder()
                .setColor(cfg.aiModEnabled ? 0x2ECC71 : 0x95A5A6)
                .setTitle('🧠 Auto-Modération IA Temps Réel v7.0')
                .setDescription('Protection active contre **toxicité, harcèlement, doxxing, arnaques Nitro/crypto, phishing lookalike et contournement anti-évasion** avec escalade automatique des récidivistes.')
                .addFields(
                    { name: '⚡ État', value: cfg.aiModEnabled ? '🟢 ACTIVÉ' : '🔴 DÉSACTIVÉ', inline: true },
                    { name: '🎚️ Sensibilité', value: `\`${cfg.aiModSensitivity || 'medium'}\``, inline: true },
                    { name: '⚖️ Sanction', value: `\`${cfg.aiModAction || 'timeout'}\``, inline: true },
                    { name: `📊 Détections Live (${st.blocked} bloqués)`, value: catLines, inline: false }
                )
                .setTimestamp();
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        if (sub === 'scan') {
            if (!subManager.hasFeature(interaction.guildId, 'global_banlist')) {
                return interaction.reply({ content: '👑 Le **Scanner Global Banlist Inter-Serveurs** nécessite le plan **VIP Elite**.', ephemeral: true });
            }
            if (!isAdmin) {
                return interaction.reply({ content: '❌ Permission Administrateur requise.', ephemeral: true });
            }
            await interaction.deferReply({ ephemeral: true });
            const report = await globalBanlist.scanGuildMembers(interaction.guild);
            const matchTxt = report.bannedMatches.length
                ? report.bannedMatches.slice(0, 10).map(m => `🚨 **${m.tag}** (\`${m.userId}\`) — \`${m.category}\` (${m.severity.toUpperCase()}) : *${m.reason}*`).join('\n')
                : '✅ Aucun raider ou arnaqueur de la Global Banlist détecté sur ce serveur !';
            const suspTxt = report.suspiciousAccounts.length
                ? report.suspiciousAccounts.slice(0, 8).map(u => `⚠️ **${u.tag}** (\`${u.userId}\`) — créé <t:${Math.floor(u.createdAt / 1000)}:R>${u.hasAvatar ? '' : ' • sans avatar'}`).join('\n')
                : '✅ Aucun compte ultra-récent (< 3 jours) détecté.';

            const embed = new EmbedBuilder()
                .setColor(report.bannedMatches.length ? 0xED4245 : 0x2ECC71)
                .setTitle(`🌍 Audit Sécurité VIP — ${interaction.guild.name}`)
                .addFields(
                    { name: '👥 Membres Scannés', value: `\`${report.scannedCount}\``, inline: true },
                    { name: '🚨 Global Banlist', value: `\`${report.bannedMatches.length}\` menace(s)`, inline: true },
                    { name: '⚠️ Comptes < 3 jours', value: `\`${report.suspiciousAccounts.length}\``, inline: true },
                    { name: '🛡️ Résultats Global Banlist', value: matchTxt.slice(0, 1020), inline: false },
                    { name: '🔎 Comptes Récents à Surveiller', value: suspTxt.slice(0, 1020), inline: false }
                )
                .setFooter({ text: 'ShieldGuard VIP Elite • Global Banlist Inter-Serveurs' })
                .setTimestamp();
            return interaction.editReply({ embeds: [embed] });
        }

        if (sub === 'branding') {
            if (!subManager.hasFeature(interaction.guildId, 'custom_branding')) {
                return interaction.reply({ content: '👑 Le **Branding Personnalisé** nécessite le plan **VIP Elite**.', ephemeral: true });
            }
            if (!isAdmin) {
                return interaction.reply({ content: '❌ Permission Administrateur requise.', ephemeral: true });
            }
            const col = interaction.options.getString('couleur');
            const footer = interaction.options.getString('footer');
            const pseudo = interaction.options.getString('pseudo');
            const changes = [];

            if (col) {
                const cleanHex = col.trim().startsWith('#') ? col.trim() : `#${col.trim()}`;
                if (!/^#[0-9a-fA-F]{6}$/.test(cleanHex)) {
                    return interaction.reply({ content: '❌ Couleur invalide. Utilisez un code hexadécimal à 6 caractères (ex: `#F5C443`).', ephemeral: true });
                }
                updateConfig(interaction.guildId, 'customBotColor', cleanHex);
                changes.push(`🎨 Couleur : \`${cleanHex}\``);
            }
            if (footer !== null) {
                updateConfig(interaction.guildId, 'customBotFooter', footer.trim().slice(0, 80));
                changes.push(`📝 Footer : \`${footer.trim().slice(0, 80) || 'Par défaut'}\``);
            }
            if (pseudo !== null) {
                const cleanNick = pseudo.trim().slice(0, 32);
                updateConfig(interaction.guildId, 'customBotName', cleanNick);
                if (interaction.guild.members?.me) {
                    await interaction.guild.members.me.setNickname(cleanNick || null, 'ShieldGuard VIP Branding').catch(() => {});
                }
                changes.push(`🤖 Pseudo : \`${cleanNick || 'Par défaut'}\``);
            }

            const cfg = getConfig(interaction.guildId) || {};
            const embed = new EmbedBuilder()
                .setColor(cfg.customBotColor ? parseInt(cfg.customBotColor.replace('#', ''), 16) : 0xF5C443)
                .setTitle('👑 Branding VIP Elite Mis à Jour')
                .setDescription(changes.length ? changes.join('\n') : 'Aucun paramètre modifié. Utilisez les options `couleur`, `footer` ou `pseudo`.')
                .setFooter({ text: cfg.customBotFooter || 'ShieldGuard VIP Elite' })
                .setTimestamp();
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        if (sub === 'backup') {
            if (!subManager.hasFeature(interaction.guildId, 'auto_backup_6h')) {
                return interaction.reply({ content: '⚡ Les **Backups Cloud Automatiques** nécessitent le plan **Premium** ou **VIP Elite**.', ephemeral: true });
            }
            if (!isAdmin) {
                return interaction.reply({ content: '❌ Permission Administrateur requise.', ephemeral: true });
            }
            await interaction.deferReply({ ephemeral: true });
            const snap = await backupManager.createBackup(interaction.guild, interaction.user.tag);
            const isVip = subManager.hasFeature(interaction.guildId, 'auto_backup_1h');
            const embed = new EmbedBuilder()
                .setColor(0x2ECC71)
                .setTitle('☁️ Snapshot Cloud Créé avec Succès')
                .addFields(
                    { name: '🆔 ID Backup', value: `\`${snap.id}\``, inline: true },
                    { name: '🎭 Rôles / 📺 Salons', value: `\`${snap.roles?.length || 0}\` rôles • \`${snap.channels?.length || 0}\` salons`, inline: true },
                    { name: '⏱️ Auto-Backup Actif', value: isVip ? '👑 Toutes les **1h** (VIP Elite)' : '⚡ Toutes les **6h** (Premium)', inline: false }
                )
                .setFooter({ text: 'Restauration complète ou sélective disponible dans le Dashboard Web' })
                .setTimestamp();
            return interaction.editReply({ embeds: [embed] });
        }

        if (sub === 'activate') {
            if (!isAdmin) {
                return interaction.reply({
                    content: isEn ? '❌ Only a server Administrator can activate a license key.' : '❌ Seul un Administrateur du serveur peut activer une clé de licence.',
                    ephemeral: true
                });
            }
            const key = interaction.options.getString('key', true);
            const res = subManager.redeemLicenseKey(interaction.guildId, key, interaction.user.tag);
            if (!res.ok) {
                return interaction.reply({ content: `❌ ${res.error}`, ephemeral: true });
            }
            const embed = new EmbedBuilder()
                .setColor(res.subscription.tier === 'vip' ? 0xF5C443 : 0x2ECC71)
                .setTitle(`🎉 ${res.subscription.plan.badge} ${isEn ? 'Activated!' : 'Activé avec succès !'}`)
                .setDescription(isEn
                    ? `Server **${interaction.guild.name}** is now upgraded to **${res.subscription.plan.name}**!\nConfigure all exclusive features in the **Web Dashboard → 👑 Premium & VIP**.`
                    : `Le serveur **${interaction.guild.name}** passe désormais au plan **${res.subscription.plan.name}** !\nConfigurez toutes les fonctions exclusives dans le **Dashboard Web → 👑 Premium & VIP**.`)
                .setTimestamp();
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'recap') {
            if (!subManager.hasFeature(interaction.guildId, 'priority_support')) {
                return interaction.reply({ content: '👑 Cette fonction nécessite le plan **VIP Elite**.', ephemeral: true });
            }
            const title = interaction.options.getString('title', true).slice(0, 120);
            const rawNotes = interaction.options.getString('notes', true);
            const bullets = rawNotes.split(';').map(s => s.trim()).filter(Boolean).map((s, i) => `**${i + 1}.** ${s}`).join('\n');
            const vc = interaction.member?.voice?.channel;
            const participants = vc
                ? Array.from(vc.members.values()).filter(m => !m.user.bot).map(m => `${m}`).join(', ')
                : `${interaction.user}`;

            const cfg = getConfig(interaction.guildId) || {};
            const targetCh = (cfg.voiceRecapChannel && interaction.guild.channels.cache.get(cfg.voiceRecapChannel)) || interaction.channel;

            const embed = new EmbedBuilder()
                .setColor(cfg.customBotColor ? parseInt(cfg.customBotColor.replace('#', ''), 16) : 0xF5C443)
                .setTitle(`🎙️ Résumé Réunion Staff — ${title}`)
                .setDescription(bullets || rawNotes)
                .addFields(
                    { name: '👥 Participants', value: (participants || `${interaction.user}`).slice(0, 1000), inline: false },
                    { name: '📍 Salon Vocal', value: vc ? `🔊 ${vc.name}` : 'Texte', inline: true },
                    { name: '📝 Rédigé par', value: `${interaction.user}`, inline: true }
                )
                .setFooter({ text: cfg.customBotFooter || 'ShieldGuard VIP Elite • Staff Meeting Recap' })
                .setTimestamp();

            if (targetCh && targetCh.id !== interaction.channelId && targetCh.isTextBased()) {
                await targetCh.send({ embeds: [embed] }).catch(() => {});
                return interaction.reply({ content: `✅ Résumé de réunion publié dans <#${targetCh.id}> !`, ephemeral: true });
            }
            return interaction.reply({ embeds: [embed] });
        }

        // Commandes strictement réservées au Fondateur (741434579570655332)
        if (!subManager.isBotOwner(interaction.user.id)) {
            return interaction.reply({
                content: '🔒 Commande strictement réservée au Fondateur ShieldGuard.',
                ephemeral: true
            });
        }

        if (sub === 'generate') {
            const tier = interaction.options.getString('tier', true);
            const days = interaction.options.getInteger('days') ?? 30;
            const rec = subManager.generateLicenseKey(tier, days, interaction.user.tag);
            return interaction.reply({
                content: `🔑 **Clé générée (${tier.toUpperCase()})** :\n\`\`\`${rec.key}\`\`\`\n⏳ Durée : **${days === 0 ? 'À vie' : `${days} jours`}**\n💡 Utilisez \`/premium activate key:${rec.key}\` ou le Dashboard Web.`,
                ephemeral: true
            });
        }

        if (sub === 'grant') {
            const tier = interaction.options.getString('tier', true);
            const days = interaction.options.getInteger('days') ?? 30;
            const next = subManager.setGuildPlan(interaction.guildId, tier, days, {
                activatedBy: interaction.user.tag,
                source: 'owner_grant'
            });
            return interaction.reply({
                content: `✅ Plan **${next.plan.badge}** attribué à **${interaction.guild.name}** (${days === 0 ? 'À vie' : `${days} jours`}).`,
                ephemeral: true
            });
        }

        if (sub === 'revoke') {
            const key = interaction.options.getString('key', true);
            const res = subManager.revokeLicenseKey(key);
            if (!res.ok) return interaction.reply({ content: `❌ ${res.error}`, ephemeral: true });
            return interaction.reply({ content: `🗑️ Clé \`${res.key.key}\` révoquée et supprimée définitivement.`, ephemeral: true });
        }
    }
};
