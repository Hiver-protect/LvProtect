/**
 * @file notificationDispatcher.js
 * @description Moteur central des Notifications Avancées Temps Réel (Anti-Raid, Anti-Nuke, Bans, Boosts, Tickets, Level-Up) en Discord Components V2.
 */

const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    MessageFlags
} = require('discord.js');
const { getConfig } = require('./guildConfig');

const TYPE_META = {
    raid:    { keys: ['raidAlerts', 'alertRaid'],      color: 0xEF4444, badge: '🚨 ALERTE ANTI-RAID' },
    nuke:    { keys: ['nukeAlerts', 'alertNuke'],      color: 0xDC2626, badge: '☢️ ALERTE ANTI-NUKE' },
    ban:     { keys: ['banKickAlerts', 'alertBans'],   color: 0xF97316, badge: '🔨 BAN / SANCTION' },
    boost:   { keys: ['boostAlerts', 'alertBoosts'],   color: 0xF472B6, badge: '💎 NOUVEAU BOOST SERVEUR' },
    ticket:  { keys: ['ticketAlerts', 'alertTickets'], color: 0x38BDF8, badge: '🎫 NOUVEAU TICKET OUVERT' },
    levelup: { keys: ['levelUpAlerts', 'alertLevelUp'],color: 0x22C55E, badge: '🏆 PASSAGE DE NIVEAU' }
};

/**
 * Envoie une notification temps réel si le système est activé et le déclencheur coché.
 */
async function sendNotification(guild, type, { title, description, extra = '' } = {}) {
    try {
        if (!guild?.id) return false;
        const gConf = getConfig(guild.id) || {};
        const nConf = gConf.notifications || {};
        if (nConf.enabled === false) return false;

        const meta = TYPE_META[type];
        if (!meta) return false;
        const isDisabled = meta.keys.some(k => nConf[k] === false);
        if (isDisabled) return false;

        const chId = nConf.channelId || gConf.advancedLogs?.security || gConf.logChannel;
        if (!chId) return false;
        const ch = guild.channels.cache.get(chId) || await guild.channels.fetch(chId).catch(() => null);
        if (!ch || !ch.isTextBased?.()) return false;

        const mentionLine = nConf.mentionRoleId ? `<@&${nConf.mentionRoleId}>\n` : '';
        const nowTs = Math.floor(Date.now() / 1000);

        const container = new ContainerBuilder()
            .setAccentColor(meta.color)
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `${mentionLine}### ${meta.badge}${title ? ` — ${title}` : ''}\n` +
                    `${description || ''}` +
                    (extra ? `\n${extra}` : '')
                )
            )
            .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(`-# 🔔 ShieldGuard Notifications Temps Réel • ${guild.name} • <t:${nowTs}:R>`)
            );

        await ch.send({
            components: [container],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: nConf.mentionRoleId ? { roles: [nConf.mentionRoleId] } : { parse: [] }
        }).catch(() => {});
        return true;
    } catch {
        return false;
    }
}

module.exports = { sendNotification, TYPE_META };
