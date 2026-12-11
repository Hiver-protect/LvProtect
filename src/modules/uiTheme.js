/**
 * @file uiTheme.js
 * @description Système de design unifié ShieldGuard v10.0 (palette, séparateurs, barres de progression, badges et embeds stylisés).
 */

const { EmbedBuilder } = require('discord.js');

const COLORS = {
    ACCENT: 0xED4245,
    SUCCESS: 0x2ecc71,
    WARNING: 0xf1c40f,
    DANGER: 0xe74c3c,
    CRITICAL: 0x990000,
    INFO: 0x5865F2,
    GOLD: 0xf39c12,
    PURPLE: 0x9b59b6
};

const DIVIDER = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';
const VERSION = 'ShieldGuard v10.0';

function progressBar(current, max, size = 12) {
    const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((current / max) * 100))) : 0;
    const filled = Math.min(size, Math.max(0, Math.round((size * pct) / 100)));
    return {
        bar: `[${'▰'.repeat(filled)}${'▱'.repeat(size - filled)}]`,
        percent: pct
    };
}

function statusBadge(active, isEn = false) {
    return active
        ? (isEn ? '🟢 `ACTIVE`' : '🟢 `ACTIF`')
        : (isEn ? '🔴 `DISABLED`' : '🔴 `INACTIF`');
}

function tierBadge(tier) {
    if (tier === 'vip') return '👑 `VIP ELITE`';
    if (tier === 'premium') return '⚡ `PREMIUM`';
    return '🛡️ `STARTER`';
}

function styledEmbed(client, { title, description, color = COLORS.ACCENT, footer = null, guildId = null } = {}) {
    let resolvedColor = color;
    let resolvedFooter = footer || `${VERSION} • Core Security & Community`;
    if (guildId) {
        try {
            const { getConfig } = require('./guildConfig');
            const cfg = getConfig(guildId) || {};
            if (color === COLORS.ACCENT && cfg.customBotColor && /^#[0-9a-fA-F]{6}$/.test(cfg.customBotColor)) {
                resolvedColor = parseInt(cfg.customBotColor.slice(1), 16);
            }
            if (!footer && cfg.customBotFooter) resolvedFooter = cfg.customBotFooter;
        } catch {}
    }
    const embed = new EmbedBuilder()
        .setColor(resolvedColor)
        .setFooter({
            text: resolvedFooter,
            iconURL: client?.user?.displayAvatarURL?.() || undefined
        })
        .setTimestamp();
    if (title) embed.setTitle(title);
    if (description) embed.setDescription(description);
    return embed;
}

module.exports = {
    COLORS,
    DIVIDER,
    VERSION,
    progressBar,
    statusBadge,
    tierBadge,
    styledEmbed
};
