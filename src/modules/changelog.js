/**
 * @file changelog.js
 * @description Diffuseur de Changelog éditorial ultra-clean (style DraftBot, texte Markdown pur sans embed) dans le salon 1577049234497216538.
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

const SCOPE_LABELS = {
    music: ['🎵', 'Système Musique'],
    'music-cookies': ['🎵', 'Moteur Audio YouTube HD'],
    'web-api': ['🌐', 'Dashboard Web & Synchro'],
    dashboard: ['🌐', 'Dashboard Web'],
    security: ['🛡️', 'Sécurité & Protection'],
    tickets: ['🎫', 'Tickets Pro Studio'],
    economy: ['💰', 'Économie & Boutique'],
    cards: ['🎨', 'Cartes PNG HD'],
    logs: ['📜', 'Système de Logs'],
    commands: ['📦', 'Commandes Slash'],
    changelog: ['📢', 'Journal des Mises à Jour'],
    bot: ['🤖', 'Cœur du Bot']
};

function parseCommit(hash, rawSubject) {
    const subj = String(rawSubject || '').trim();
    const m = subj.match(/^(feat|fix|perf|chore|refactor|style|docs)(?:\(([^)]+)\))?:\s*(.+)$/i);
    const type = (m?.[1] || 'feat').toLowerCase();
    const scope = (m?.[2] || '').toLowerCase();
    const rawText = (m?.[3] || subj).trim();
    const text = rawText ? rawText.charAt(0).toUpperCase() + rawText.slice(1) : subj;
    const scopeInfo = SCOPE_LABELS[scope] || null;
    return { hash, type, scope, scopeInfo, text };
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
        const { stdout: date } = await execAsync('git log -1 --pretty=format:"%cd" --date=format:"%d/%m/%Y"');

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
                    return parseCommit((h || '').trim(), rest.join('|||').trim());
                });
        } catch { }

        if (!newCommits.length) {
            newCommits = [parseCommit(hash.trim(), subject.trim())];
        }

        return {
            hash: hash.trim(),
            fullHash: fullHash.trim(),
            subject: subject.trim(),
            author: author.trim(),
            date: date.trim(),
            newCommits,
            history: newCommits.map(c => `• **${c.text}**`)
        };
    } catch {
        return {
            hash: 'v6.0',
            fullHash: 'v6.0-' + Date.now(),
            subject: 'Mise à jour ShieldGuard v6.0',
            author: 'ShieldGuard',
            date: new Date().toLocaleDateString('fr-FR'),
            newCommits: [parseCommit('v6.0', 'Mise à jour ShieldGuard v6.0')],
            history: ['• **Mise à jour ShieldGuard v6.0**']
        };
    }
}

/**
 * Construit un changelog éditorial propre en Markdown pur (style DraftBot, sans embed)
 */
function buildChangelogText(commitInfo, client) {
    const botMention = client?.user?.id ? `<@${client.user.id}>` : '**ShieldGuard**';
    const pkgVer = (() => {
        try { return require(path.join(process.cwd(), 'package.json')).version || '6.0.0'; }
        catch { return '6.0.0'; }
    })();

    const commits = commitInfo.newCommits || [];
    const feats = commits.filter(c => c.type === 'feat' || c.type === 'perf');
    const fixes = commits.filter(c => c.type === 'fix');
    const others = commits.filter(c => c.type !== 'feat' && c.type !== 'perf' && c.type !== 'fix');

    const sections = [
        `Bonjour à tous ! 👋`,
        '',
        `Une mise à jour de ${botMention} a été déployée afin de publier la version **${pkgVer}** (\`${commitInfo.hash}\`) !`,
        '',
        `## Nouveautés de cette mise à jour`,
        `Voici ce qui vient d'être ajouté et amélioré en temps réel sur votre serveur et le Dashboard Web :`
    ];

    if (feats.length) {
        for (const f of feats) {
            const [ico, title] = f.scopeInfo || ['✨', 'Nouveauté'];
            sections.push('');
            sections.push(`### ${ico} ${title}`);
            sections.push(`${f.text}.`);
        }
    }

    if (fixes.length) {
        sections.push('');
        sections.push(`### 🔧 Corrections & Stabilité`);
        for (const fx of fixes) {
            const label = fx.scopeInfo ? `**${fx.scopeInfo[1]}** : ` : '';
            sections.push(`- ${label}${fx.text}.`);
        }
    }

    if (others.length) {
        sections.push('');
        sections.push(`### ⚙️ Et aussi`);
        for (const o of others) {
            const label = o.scopeInfo ? `**${o.scopeInfo[1]}** : ` : '';
            sections.push(`- ${label}${o.text}.`);
        }
    }

    sections.push('');
    sections.push(`-# 🌐 Dashboard temps réel : <https://shieldguard-wbsite.onrender.com> • 📅 ${commitInfo.date}`);

    return sections.join('\n').slice(0, 1950);
}

// Gardés pour rétrocompatibilité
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
        .setTitle(`Mise à jour ShieldGuard • ${commitInfo.hash}`)
        .setDescription((commitInfo.history || []).join('\n') || commitInfo.subject)
        .setFooter({ text: 'ShieldGuard v6.0', iconURL: client?.user?.displayAvatarURL() || undefined })
        .setTimestamp();
}

/**
 * Envoie le changelog éditorial en texte Markdown pur (sans embed) dans le salon 1577049234497216538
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

        const content = buildChangelogText(commitInfo, client);
        await channel.send({ content, embeds: [], components: [] });

        saveLastChangelogData({
            lastCommit: commitInfo.fullHash,
            hash: commitInfo.hash,
            subject: commitInfo.subject,
            sentAt: new Date().toISOString()
        });

        console.log(`\x1b[32m[Changelog]\x1b[0m Changelog éditorial envoyé dans ${CHANGELOG_CHANNEL_ID} (Commit: ${commitInfo.hash})`);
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
