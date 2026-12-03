/**
 * @file premium.js
 * @description Commande /premium : consulter l'abonnement du serveur, activer une clé de licence, ou gérer les plans (Owner).
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { getLanguage } = require('../modules/i18n');
const subManager = require('../modules/subscriptionManager');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('premium')
        .setDescription('Gérer l\'abonnement ShieldGuard Premium / VIP Elite du serveur.')
        .setDescriptionLocalizations({
            'en-US': 'Manage ShieldGuard Premium / VIP Elite subscription for this server.',
            'en-GB': 'Manage ShieldGuard Premium / VIP Elite subscription for this server.'
        })
        .addSubcommand(sub =>
            sub.setName('status')
                .setDescription('Voir le plan actif du serveur et les fonctionnalités débloquées.')
                .setDescriptionLocalizations({ 'en-US': 'View active server plan and unlocked features.', 'en-GB': 'View active server plan and unlocked features.' })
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
            sub.setName('generate')
                .setDescription('[Owner] Générer une nouvelle clé de licence Premium ou VIP Elite.')
                .addStringOption(opt =>
                    opt.setName('tier')
                        .setDescription('Type d\'abonnement')
                        .setRequired(true)
                        .addChoices(
                            { name: '⚡ Premium ($4.99/mois)', value: 'premium' },
                            { name: '👑 VIP Elite ($9.99/mois)', value: 'vip' }
                        )
                )
                .addIntegerOption(opt =>
                    opt.setName('days')
                        .setDescription('Durée en jours (30 = 1 mois, 365 = 1 an, 0 = À vie)')
                        .setMinValue(0)
                        .setMaxValue(3650)
                        .setRequired(false)
                )
        )
        .addSubcommand(sub =>
            sub.setName('grant')
                .setDescription('[Owner] Attribuer directement un abonnement à ce serveur.')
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
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const sub = interaction.options.getSubcommand();

        if (sub === 'status') {
            const s = subManager.getGuildSubscription(interaction.guildId);
            const color = s.tier === 'vip' ? 0xF5C443 : (s.tier === 'premium' ? 0xED4245 : 0x5865F2);
            const expText = s.tier === 'starter'
                ? (isEn ? 'Forever (Free)' : 'Illimité (Gratuit)')
                : (s.expiresAt ? `<t:${Math.floor(s.expiresAt / 1000)}:R> (<t:${Math.floor(s.expiresAt / 1000)}:D>)` : (isEn ? '♾️ Lifetime' : '♾️ À vie'));

            const feats = s.plan.features.length
                ? s.plan.features.map(f => `✅ \`${f}\``).join(' • ')
                : (isEn ? 'Standard Starter features (52 commands, 15 Master Playlists, Tickets, Logs)' : 'Fonctions Starter incluses (52 commandes, 15 Playlists Master, Tickets, Logs)');

            const embed = new EmbedBuilder()
                .setColor(color)
                .setTitle(`${s.plan.badge} • ${interaction.guild.name}`)
                .addFields(
                    { name: isEn ? '💎 Active Plan' : '💎 Plan Actif', value: `**${s.plan.name}**`, inline: true },
                    { name: isEn ? '⏳ Expiration' : '⏳ Expiration', value: expText, inline: true },
                    { name: isEn ? '🔓 Unlocked Features' : '🔓 Fonctions Débloquées', value: feats, inline: false }
                )
                .setFooter({ text: 'ShieldGuard Subscriptions • /premium activate' })
                .setTimestamp();
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'activate') {
            if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) && interaction.user.id !== interaction.guild.ownerId) {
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

        // Commandes réservées au propriétaire du bot (OWNER_IDS dans .env)
        if (!subManager.isBotOwner(interaction.user.id)) {
            return interaction.reply({
                content: '❌ Commande réservée au propriétaire du bot (`OWNER_IDS` dans `.env`).',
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
    }
};
