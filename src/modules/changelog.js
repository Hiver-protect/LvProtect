/**
 * @file changelog.js
 * @description Diffuseur de Changelog ultra-clean en texte Markdown pur (sans embed, sans doublon) dans le salon 1577049234497216538.
 */

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const fs = require('fs');
const path = require('path');

const CHANGELOG_CHANNEL_ID = process.env.CHANGELOG_CHANNEL_ID || '1577049234497216538';
const STORE_PATH = path.join(process.cwd(), 'data', 'last_changelog.json');
const SUPPORT_URL = 'https://discord.gg/xzFhXQU9WR';
const { atomicWriteJson } = require('./guildConfig');

function loadLastChangelogData() {
    try {
        if (!fs.existsSync(STORE_PATH)) {
            const dir = path.dirname(STORE_PATH);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            return {};
        }
        return JSON.parse(fs.readFileSync(STORE_PATH, 'utf8') || '{}');
    } catch {
        return {};
    }
}

function saveLastChangelogData(data) {
    try {
        atomicWriteJson(STORE_PATH, data);
    } catch (e) {
        console.error('Erreur saveLastChangelogData:', e.message);
    }
}

/**
 * Formate un message de commit en ligne propre et lisible
 */
function formatCommitLine(hash, rawSubject) {
    const subj = String(rawSubject || '').trim();
    let icon = '⚡';
    if (/^feat(\([^)]+\))?:/i.test(subj)) icon = '✨';
    else if (/^fix(\([^)]+\))?:/i.test(subj)) icon = '🔧';
    else if (/^perf(\([^)]+\))?:/i.test(subj)) icon = '🚀';
    else if (/^style|ui|design/i.test(subj)) icon = '🎨';

    const clean = subj.replace(/^(feat|fix|perf|chore|refactor|style|docs)(\([^)]+\))?:\s*/i, '').trim();
    const pretty = clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : subj;
    return `${icon} **${pretty}** \`(${hash})\``;
}

/**
 * Récupère uniquement les NOUVEAUX commits depuis le dernier changelog envoyé
 */
async function getLatestCommitDetails(sinceFullHash = null) {
    try {
        const { stdout: hash } = await execAsync('git rev-parse --short HEAD');
        const { stdout: fullHash } = await execAsync('git rev-parse HEAD');
        const { stdout: subject } = await execAsync('git log -1 --pretty=format:"%s"');
        const { stdout: author } = await execAsync('git log -1 --pretty=format:"%an"');
        const { stdout: date } = await execAsync('git log -1 --pretty=format:"%cd" --date=format:"%d/%m/%Y • %H:%M"');

        let newCommits = [];
        const range = sinceFullHash && /^[a-f0-9]{7,40}$/i.test(sinceFullHash)
            ? `${sinceFullHash}..HEAD`
            : '-n 1';
        try {
            const cmd = range.startsWith('-n')
                ? 'git log -n 1 --pretty=format:"%h|||%s"'
                : `git log ${range} --max-count=8 --pretty=format:"%h|||%s"`;
            const { stdout: raw } = await execAsync(cmd);
            newCommits = raw
                .trim()
                .split('\n')
                .filter(Boolean)
                .map(line => {
                    const [h, ...rest] = line.split('|||');
                    return { hash: (h || '').trim(), subject: rest.join('|||').trim() };
                });
        } catch { }

        if (!newCommits.length) {
            newCommits = [{ hash: hash.trim(), subject: subject.trim() }];
        }

        return {
            hash: hash.trim(),
            fullHash: fullHash.trim(),
            subject: subject.trim(),
            author: author.trim(),
            date: date.trim(),
            newCommits,
            history: newCommits.map(c => formatCommitLine(c.hash, c.subject))
        };
    } catch {
        return {
            hash: 'v6.0',
            fullHash: 'v6.0-' + Date.now(),
            subject: 'Mise à jour ShieldGuard v6.0',
            author: 'ShieldGuard',
            date: new Date().toLocaleDateString('fr-FR'),
            newCommits: [{ hash: 'v6.0', subject: 'Mise à jour ShieldGuard v6.0' }],
            history: ['⚡ **Mise à jour ShieldGuard v6.0** `(v6.0)`']
        };
    }
}

/**
 * Construit un texte Markdown ultra-clean (SANS EMBED, SANS BLABLA RÉPÉTITIF)
 */
function buildChangelogText(commitInfo) {
    const lines = (commitInfo.newCommits || []).map(c => formatCommitLine(c.hash, c.subject));
    const body = lines.length ? lines.join('\n') : formatCommitLine(commitInfo.hash, commitInfo.subject);

    return [
        `## 🚀 Mise à jour ShieldGuard — \`${commitInfo.hash}\``,
        `-# 📅 ${commitInfo.date} • Déploiement temps réel`,
        '',
        body,
        '',
        `-# 🌐 Dashboard : <https://shieldguard-wbsite.onrender.com>`
    ].join('\n').slice(0, 1950);
}

// Gardés pour rétrocompatibilité si une commande les importe
function getChangelogButtons() {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel('Serveur Support')
            .setEmoji('💬')
            .setStyle(ButtonStyle.Link)
            .setURL(SUPPORT_URL)
    );
}

function buildChangelogEmbed(commitInfo, client) {
    return new EmbedBuilder()
        .setColor(0xED4245)
        .setTitle(`🚀 Mise à jour ShieldGuard • ${commitInfo.hash}`)
        .setDescription((commitInfo.history || []).join('\n') || commitInfo.subject)
        .setFooter({ text: 'ShieldGuard v6.0', iconURL: client?.user?.displayAvatarURL() || undefined })
        .setTimestamp();
}

/**
 * Envoie un message texte Markdown propre (sans embed) dans le salon 1577049234497216538
 * uniquement lorsqu'il y a un vrai nouveau commit.
 */
async function postChangelogToChannel(client, force = false) {
    try {
        const lastData = loadLastChangelogData();
        const commitInfo = await getLatestCommitDetails(lastData.lastCommit || null);

        if (!force && lastData.lastCommit === commitInfo.fullHash) {
            return { sent: false, reason: 'already_sent', commit: commitInfo.hash };
        }

        const channel = await client.channels.fetch(CHANGELOG_CHANNEL_ID).catch(() => null);
        if (!channel || !channel.isTextBased()) {
            console.warn(`[Changelog] Salon ${CHANGELOG_CHANNEL_ID} introuvable ou inaccessible.`);
            return { sent: false, reason: 'channel_not_found' };
        }

        const content = buildChangelogText(commitInfo);
        await channel.send({ content, embeds: [], components: [] });

        saveLastChangelogData({
            lastCommit: commitInfo.fullHash,
            hash: commitInfo.hash,
            subject: commitInfo.subject,
            sentAt: new Date().toISOString()
        });

        console.log(`\x1b[32m[Changelog]\x1b[0m Changelog texte propre envoyé dans ${CHANGELOG_CHANNEL_ID} (Commit: ${commitInfo.hash})`);
        return { sent: true, commit: commitInfo.hash };
    } catch (err) {
        console.error('❌ Erreur postChangelogToChannel:', err.message);
        return { sent: false, error: err.message };
    }
}

async function checkAndSendChangelog(client) {
    return await postChangelogToChannel(client, false);
}

module.exports = {
    CHANGELOG_CHANNEL_ID,
    getLatestCommitDetails,
    buildChangelogText,
    buildChangelogEmbed,
    getChangelogButtons,
    postChangelogToChannel,
    checkAndSendChangelog
};
