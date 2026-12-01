const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');
const { getLanguage } = require('../modules/i18n');
const { getInviteUrl } = require('../modules/botInfo');

const SUPPORT_URL = "https://discord.gg/xzFhXQU9WR";

// Stockage mémoire léger du dernier message supprimé par salon (TTL 5 minutes)
const snipeCache = new Map(); // channelId -> { content, authorTag, authorAvatar, attachments, deletedAt }

const snipePruner = setInterval(() => {
    const now = Date.now();
    for (const [chId, entry] of snipeCache.entries()) {
        if (now - entry.deletedAt > 5 * 60 * 1000) {
            snipeCache.delete(chId);
        }
    }
}, 5 * 60 * 1000);
if (typeof snipePruner.unref === 'function') snipePruner.unref();

function recordDeletedMessage(message) {
    if (!message?.guild || !message.channel || message.author?.bot) return;
    if (!message.content && !message.attachments?.size) return;

    snipeCache.set(message.channel.id, {
        content: message.content || '',
        authorTag: message.author?.tag || 'Unknown',
        authorId: message.author?.id || '',
        authorAvatar: message.author?.displayAvatarURL({ dynamic: true }) || null,
        image: message.attachments?.first()?.url || null,
        deletedAt: Date.now()
    });
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('utility')
        .setDescription('Outils pratiques : ping, avatar, bannière, snipe et lien d\'invitation du bot')
        .setDescriptionLocalizations({
            'en-US': 'Handy community utilities: ping, avatar, banner, snipe and bot invite',
            'en-GB': 'Handy community utilities: ping, avatar, banner, snipe and bot invite'
        })

        // 1. PING
        .addSubcommand(sub =>
            sub.setName('ping')
                .setDescription('Afficher la latence en temps réel, l\'uptime et la RAM de ShieldGuard')
                .setDescriptionLocalizations({
                    'en-US': 'Display real-time latency, uptime and RAM metrics of ShieldGuard',
                    'en-GB': 'Display real-time latency, uptime and RAM metrics of ShieldGuard'
                }))

        // 2. AVATAR
        .addSubcommand(sub =>
            sub.setName('avatar')
                .setDescription('Afficher l\'avatar haute définition d\'un membre')
                .setDescriptionLocalizations({
                    'en-US': 'Display a member\'s high-resolution avatar',
                    'en-GB': 'Display a member\'s high-resolution avatar'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre ciblé (vous par défaut)')
                        .setDescriptionLocalizations({ 'en-US': 'Target user (default: yourself)', 'en-GB': 'Target user (default: yourself)' })
                        .setRequired(false)))

        // 3. BANNER
        .addSubcommand(sub =>
            sub.setName('banner')
                .setDescription('Afficher la bannière de profil d\'un membre')
                .setDescriptionLocalizations({
                    'en-US': 'Display a member\'s high-resolution profile banner',
                    'en-GB': 'Display a member\'s high-resolution profile banner'
                })
                .addUserOption(opt =>
                    opt.setName('membre')
                        .setDescription('Membre ciblé (vous par défaut)')
                        .setDescriptionLocalizations({ 'en-US': 'Target user (default: yourself)', 'en-GB': 'Target user (default: yourself)' })
                        .setRequired(false)))

        // 4. SNIPE
        .addSubcommand(sub =>
            sub.setName('snipe')
                .setDescription('Afficher le dernier message récemment supprimé dans ce salon')
                .setDescriptionLocalizations({
                    'en-US': 'Reveal the most recently deleted message in this channel',
                    'en-GB': 'Reveal the most recently deleted message in this channel'
                }))

        // 5. INVITE
        .addSubcommand(sub =>
            sub.setName('invite')
                .setDescription('Obtenir le lien officiel pour inviter ShieldGuard sur un serveur')
                .setDescriptionLocalizations({
                    'en-US': 'Get the official link to invite ShieldGuard to your server',
                    'en-GB': 'Get the official link to invite ShieldGuard to your server'
                })),

    async execute(interaction, client) {
        const sub = interaction.options.getSubcommand();
        const isEn = getLanguage(interaction.guildId) === 'en';

        if (sub === 'ping') {
            const sent = await interaction.reply({ content: '🏓 Pong...', fetchReply: true });
            const roundtrip = sent.createdTimestamp - interaction.createdTimestamp;
            const wsPing = client.ws.ping;
            const heapMB = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
            const uptimeStamp = Math.floor((Date.now() - (client.uptime || 0)) / 1000);

            const embed = new EmbedBuilder()
                .setColor(wsPing < 150 ? 0x2ecc71 : 0xf1c40f)
                .setTitle('🏓 ShieldGuard • Diagnostics & Latence')
                .addFields(
                    { name: '📡 WebSocket', value: `\`${wsPing}ms\``, inline: true },
                    { name: '⚡ API Roundtrip', value: `\`${roundtrip}ms\``, inline: true },
                    { name: '🧠 Heap RAM', value: `\`${heapMB} MB\``, inline: true },
                    { name: '🕒 Uptime', value: `<t:${uptimeStamp}:R>`, inline: true },
                    { name: isEn ? '🌐 Servers' : '🌐 Serveurs', value: `\`${client.guilds.cache.size}\``, inline: true },
                    { name: isEn ? '📦 Commands' : '📦 Commandes', value: `\`${client.commands.size}\``, inline: true }
                )
                .setFooter({ text: 'ShieldGuard v4.0 Core', iconURL: client.user.displayAvatarURL() })
                .setTimestamp();

            return interaction.editReply({ content: '', embeds: [embed] });
        }

        if (sub === 'avatar') {
            const user = interaction.options.getUser('membre') || interaction.user;
            const urlPng = user.displayAvatarURL({ extension: 'png', size: 1024 });
            const urlWebp = user.displayAvatarURL({ extension: 'webp', size: 1024 });
            const urlDyn = user.displayAvatarURL({ dynamic: true, size: 1024 });

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(`🖼️ Avatar • ${user.tag}`)
                .setImage(urlDyn)
                .setTimestamp();

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setLabel('PNG 1024px').setStyle(ButtonStyle.Link).setURL(urlPng),
                new ButtonBuilder().setLabel('WEBP 1024px').setStyle(ButtonStyle.Link).setURL(urlWebp)
            );

            return interaction.reply({ embeds: [embed], components: [row] });
        }

        if (sub === 'banner') {
            const user = interaction.options.getUser('membre') || interaction.user;
            const fetched = await client.users.fetch(user.id, { force: true }).catch(() => user);
            const bannerUrl = fetched.bannerURL({ dynamic: true, size: 1024 });

            if (!bannerUrl) {
                return interaction.reply({
                    content: isEn ? `⚠️ **${user.tag}** does not have a profile banner.` : `⚠️ **${user.tag}** ne possède pas de bannière de profil.`,
                    ephemeral: true
                });
            }

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(`🎨 Banner • ${user.tag}`)
                .setImage(bannerUrl)
                .setTimestamp();

            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'snipe') {
            const entry = snipeCache.get(interaction.channelId);
            if (!entry || (Date.now() - entry.deletedAt > 5 * 60 * 1000)) {
                return interaction.reply({
                    content: isEn ? '📭 No recently deleted message found in this channel.' : '📭 Aucun message récemment supprimé dans ce salon.',
                    ephemeral: true
                });
            }

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setAuthor({ name: `${entry.authorTag}`, iconURL: entry.authorAvatar || undefined })
                .setDescription(entry.content || (isEn ? '*[Image / Attachment]*' : '*[Image / Pièce jointe]*'))
                .setFooter({ text: isEn ? 'ShieldGuard Snipe • Deleted' : 'ShieldGuard Snipe • Supprimé' })
                .setTimestamp(entry.deletedAt);

            if (entry.image) embed.setImage(entry.image);
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'invite') {
            const inviteUrl = getInviteUrl(client);
            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(isEn ? '🛡️ Invite ShieldGuard v4.0' : '🛡️ Inviter ShieldGuard v4.0')
                .setDescription(
                    isEn
                        ? 'Protect and power up your Discord community with **Anti-Raid 24/7, ServerGuard, Backups, Auto Private Voice, Visual Captcha, Giveaways, Polls, Tickets & Advanced Logs**!'
                        : 'Protégez et animez votre serveur Discord avec **Anti-Raid 24/7, ServerGuard, Backups, Vocaux Privés Auto, Captcha Visuel, Giveaways, Sondages, Tickets & Logs Avancés** !'
                )
                .setThumbnail(client.user.displayAvatarURL({ dynamic: true, size: 256 }))
                .setFooter({ text: 'ShieldGuard Core Security' })
                .setTimestamp();

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setLabel(isEn ? 'Invite ShieldGuard' : 'Inviter ShieldGuard').setEmoji('➕').setStyle(ButtonStyle.Link).setURL(inviteUrl),
                new ButtonBuilder().setLabel(isEn ? 'Support Server' : 'Serveur Support').setEmoji('💬').setStyle(ButtonStyle.Link).setURL(SUPPORT_URL)
            );

            return interaction.reply({ embeds: [embed], components: [row] });
        }
    },

    recordDeletedMessage
};
