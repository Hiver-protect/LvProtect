/**
 * @file uiTheme.js
 * @description Système de design unifié ShieldGuard v6.0 (palette, séparateurs, barres de progression, badges et embeds stylisés).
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
const VERSION = 'ShieldGuard v6.0';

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

function styledEmbed(client, { title, description, color = COLORS.ACCENT, footer = null } = {}) {
    const embed = new EmbedBuilder()
        .setColor(color)
        .setFooter({
            text: footer || `${VERSION} • Core Security & Community`,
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
    styledEmbed
};
