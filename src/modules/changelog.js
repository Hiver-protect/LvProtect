/**
 * @file changelog.js
 * @description Diffuseur de Changelog éditorial ultra-clean (Markdown structuré, complet & lisible) dans le salon 1577049234497216538.
 */

const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const fs = require('fs');
const path = require('path');

const CHANGELOG_CHANNEL_ID = process.env.CHANGELOG_CHANNEL_ID || '1577049234497216538';
const STORE_PATH = path.join(process.cwd(), 'data', 'last_changelog.json');
const SUPPORT_URL = 'https://discord.gg/xzFhXQU9WR';
const DASHBOARD_URL = 'https://hiver-protect.github.io/ShieldGuard-wbsite/';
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
    music: ['🎵', 'Musique & Audio HD'],
    'music-cookies': ['🎵', 'Moteur Audio YouTube HD'],
    'web-api': ['🌐', 'API & Dashboard Web'],
    dashboard: ['🌐', 'Dashboard Web'],
    website: ['🌐', 'Site Web & UX'],
    billing: ['💳', 'Paiements & Abonnements'],
    premium: ['👑', 'Premium & VIP Elite'],
    vip: ['👑', 'VIP Elite'],
    security: ['🛡️', 'Sécurité & Anti-Raid'],
    antiraid: ['🛡️', 'Anti-Raid & Auto-Mod'],
    ai: ['🧠', 'Auto-Modération IA'],
    tickets: ['🎫', 'Tickets Pro Studio'],
    economy: ['💰', 'Économie & Boutique'],
    levels: ['🏆', 'Niveaux & XP'],
    cards: ['🎨', 'Cartes HD & GIF'],
    logs: ['📜', 'Logs & Audit'],
    commands: ['📦', 'Commandes Slash'],
    changelog: ['📢', 'Journal des Mises à Jour'],
    bot: ['🤖', 'Cœur du Bot']
};

function inferScopeInfo(scope, text) {
    const cleanScope = String(scope || '').toLowerCase().trim();
    if (SCOPE_LABELS[cleanScope]) return SCOPE_LABELS[cleanScope];
    const hay = `${cleanScope} ${text}`.toLowerCase();
    if (/paypal|stripe|billing|paiement|abonnement|license|premium|vip/.test(hay)) return ['👑', 'Premium, VIP & Paiements'];
    if (/music|playlist|spotify|youtube|audio|48khz|dj|dsp|eq/.test(hay)) return ['🎵', 'Musique & Audio HD'];
    if (/raid|nuke|guard|quarantine|captcha|banlist|security|automod|ai mod/.test(hay)) return ['🛡️', 'Sécurité & Protection'];
    if (/ticket|transcript/.test(hay)) return ['🎫', 'Tickets Pro Studio'];
    if (/backup|restore/.test(hay)) return ['💾', 'Backups Cloud'];
    if (/web|dashboard|site|render|cors|oauth|seo|footer/.test(hay)) return ['🌐', 'Site Web & Dashboard'];
    if (/economy|shop|coin|level|xp/.test(hay)) return ['💰', 'Économie & Niveaux'];
    if (/giveaway|poll|suggest|birthday|starboard/.test(hay)) return ['🎉', 'Communauté'];
    return ['✨', 'Général'];
}

function parseCommit(hash, rawSubject) {
    const subj = String(rawSubject || '').trim();
    const m = subj.match(/^(feat|fix|perf|chore|refactor|style|docs)(?:\(([^)]+)\))?:\s*(.+)$/i);
    const type = (m?.[1] || 'feat').toLowerCase();
    const scope = (m?.[2] || '').toLowerCase();
    const rawText = (m?.[3] || subj).trim();
    const text = rawText ? rawText.charAt(0).toUpperCase() + rawText.slice(1) : subj;
    const scopeInfo = inferScopeInfo(scope, text);
    return { hash, type, scope, scopeInfo, text };
}

/**
 * Récupère tous les NOUVEAUX commits et les modules impactés depuis le dernier changelog envoyé
 */
async function getLatestCommitDetails(sinceFullHash = null) {
    try {
        const { stdout: hash } = await execAsync('git rev-parse --short HEAD');
        const { stdout: fullHash } = await execAsync('git rev-parse HEAD');
        const { stdout: subject } = await execAsync('git log -1 --pretty=format:"%s"');
        const { stdout: author } = await execAsync('git log -1 --pretty=format:"%an"');
        const { stdout: date } = await execAsync('git log -1 --pretty=format:"%cd" --date=format:"%d/%m/%Y à %H:%M"');

        let newCommits = [];
        let changedModules = [];
        const hasSince = Boolean(sinceFullHash && /^[a-f0-9]{7,40}$/i.test(sinceFullHash));
        const range = hasSince ? `${sinceFullHash}..HEAD` : '-n 5';

        try {
            const cmd = range.startsWith('-n')
                ? 'git log -n 5 --pretty=format:"%h|||%s"'
                : `git log ${range} --max-count=15 --pretty=format:"%h|||%s"`;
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

        try {
            const diffCmd = hasSince
                ? `git diff --name-only ${sinceFullHash}..HEAD`
                : 'git diff-tree --no-commit-id --name-only -r HEAD';
            const { stdout: filesRaw } = await execAsync(diffCmd);
            changedModules = Array.from(new Set(
                filesRaw
                    .trim()
                    .split('\n')
                    .filter(f => f && !f.startsWith('node_modules'))
                    .map(f => path.basename(f, path.extname(f)))
            )).slice(0, 12);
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
            changedModules,
            history: newCommits.map(c => `• **${c.text}**`)
        };
    } catch {
        return {
            hash: 'v7.0',
            fullHash: 'v7.0-' + Date.now(),
            subject: 'Mise à jour ShieldGuard v7.0',
            author: 'ShieldGuard',
            date: new Date().toLocaleDateString('fr-FR'),
            newCommits: [parseCommit('v7.0', 'Mise à jour ShieldGuard v7.0')],
            changedModules: [],
            history: ['• **Mise à jour ShieldGuard v7.0**']
        };
    }
}

const FEATURED_RELEASE = {
    version: '7.0.0',
    headline: '🚀 ShieldGuard v7.0 — Mise à Jour Majeure Complète',
    intro: 'Voici le détail complet de toutes les nouveautés déployées sur le Bot Discord, le Moteur Musique HD, le Dashboard Web et la suite Premium / VIP Elite :',
    sections: [
        {
            icon: '🎵',
            title: 'Studio Musique HD 48kHz (`1.0x` sans accélération) & 300 Vrais Hits',
            bullets: [
                '**Zéro accélération** : resampling synchrone `48kHz` + filtre automatique anti *sped-up / nightcore / shorts*.',
                '**15 Playlists Master (300 vrais hits YouTube/Spotify)** + Top 10 Radios Live 24/7 + commande `/music playlist` corrigée.',
                '**Import complet Spotify & YouTube** : collez un lien de playlist/album Spotify ou YouTube (jusqu\'à 50 titres en temps réel).',
                '**Nouveaux filtres DSP** : `Studio EQ`, `Warm`, `BassBoost`, `8D` et **Auto-DJ IA**.'
            ]
        },
        {
            icon: '🛡️',
            title: 'Sécurité 24/7, IA & Fiabilité du Bot',
            bullets: [
                '**Auto-Modération IA Temps Réel** (FR/EN : toxicité, harcèlement, arnaques Nitro/crypto) + **Anti-Raid IA Prédictif** (score de risque 0–100) + **Global Banlist Inter-Serveurs**.',
                '**Quarantaine & ServerGuard renforcés** : protection anti-double quarantaine, respect de la Whitelist en Anti-Nuke, zéro XP/coins sur messages sanctionnés.',
                '**Économie, Niveaux, Tickets & Giveaways** : boutique anti double-achat, XP vocal anti-farm solo, rôles staff par catégorie de ticket et tirages/rerolls vérifiés.'
            ]
        },
        {
            icon: '👑',
            title: 'Suite Abonnements Premium & VIP Elite + PayPal Live',
            bullets: [
                '**Commande `/premium`** (`status`, `activate`, `recap`, `generate`, `grant`) + **Paiements PayPal Smart Buttons / Carte Bancaire** avec activation instantanée.',
                '**Backups Cloud Auto** (`6h` Premium / `1h` VIP) + **Restauration Sélective** (rôles ou salons uniquement).',
                '**Transcripts Tickets HTML Pro** consultables en 1 clic, **Cartes Bienvenue GIF animées**, **Bot Personnalisé**, **Résumé Réunion Staff** et **API Privée FiveM / Roblox / Tebex**.'
            ]
        },
        {
            icon: '🌐',
            title: 'Site Web & Dashboard Temps Réel v7.0',
            bullets: [
                '**Nouveaux panneaux live** : Vérification Captcha, Whitelist ServerGuard, Tickets ouverts à distance, File de Suggestions Staff, Prochains Anniversaires, onglet `👑 Premium & VIP` & **Owner Studio**.',
                '**Sécurité & UX** : CORS restreint, protection OAuth2 anti Open-Redirect, rate limiting, 52 commandes synchronisées, SEO OpenGraph & navigation mobile fluide.'
            ]
        }
    ]
};

/**
 * Découpe proprement un texte Markdown en blocs <= 1950 caractères sans jamais couper au milieu d'une ligne
 */
function splitDiscordMessages(text, maxLen = 1950) {
    if (text.length <= maxLen) return [text];
    const chunks = [];
    let current = '';
    for (const line of text.split('\n')) {
        if ((current + '\n' + line).length > maxLen) {
            if (current.trim()) chunks.push(current.trim());
            current = line;
        } else {
            current = current ? `${current}\n${line}` : line;
        }
    }
    if (current.trim()) chunks.push(current.trim());
    return chunks;
}

/**
 * Construit un changelog éditorial ultra-clean et complet en Markdown pur
 */
function buildChangelogText(commitInfo, client) {
    const botMention = client?.user?.id ? `<@${client.user.id}>` : '**ShieldGuard**';
    const pkgVer = (() => {
        try { return require(path.join(process.cwd(), 'package.json')).version || '7.0.0'; }
        catch { return '7.0.0'; }
    })();

    const lastData = loadLastChangelogData();
    const useFeatured = FEATURED_RELEASE && FEATURED_RELEASE.version === pkgVer && lastData.lastReleaseVersion !== pkgVer;

    if (useFeatured) {
        const lines = [
            `# ${FEATURED_RELEASE.headline}`,
            `Bonjour à tous ! 👋 Une mise à jour majeure de ${botMention} (**v${pkgVer}**) vient d'être déployée.`,
            '',
            FEATURED_RELEASE.intro
        ];
        for (const sec of FEATURED_RELEASE.sections) {
            lines.push('');
            lines.push(`### ${sec.icon} ${sec.title}`);
            for (const b of (sec.bullets || [])) lines.push(`- ${b}`);
        }
        lines.push('');
        lines.push(`> 🌐 **Dashboard Temps Réel :** <${DASHBOARD_URL}>`);
        lines.push(`> 💬 **Support & Nouveautés :** <${SUPPORT_URL}>`);
        lines.push(`-# 📦 Version v${pkgVer} (\`${commitInfo.hash}\`) • 📅 ${commitInfo.date}`);
        return lines.join('\n');
    }

    const commits = commitInfo.newCommits || [];
    const feats = commits.filter(c => c.type === 'feat');
    const perfs = commits.filter(c => c.type === 'perf' || c.type === 'refactor' || c.type === 'style');
    const fixes = commits.filter(c => c.type === 'fix');
    const others = commits.filter(c => !['feat', 'perf', 'refactor', 'style', 'fix'].includes(c.type));

    const lines = [
        `## 🚀 Mise à jour ${botMention} — v${pkgVer} (\`${commitInfo.hash}\`)`,
        `Bonjour à tous ! 👋 **${commits.length} amélioration${commits.length > 1 ? 's' : ''}** ${commits.length > 1 ? 'viennent' : 'vient'} d'être déployée${commits.length > 1 ? 's' : ''} en temps réel :`
    ];

    if (feats.length) {
        lines.push('');
        lines.push(`### ✨ Nouvelles Fonctionnalités`);
        for (const f of feats) {
            const [ico, label] = f.scopeInfo;
            lines.push(`- ${ico} **${label}** — ${f.text} (\`${f.hash}\`)`);
        }
    }

    if (perfs.length) {
        lines.push('');
        lines.push(`### ⚡ Améliorations & Optimisations`);
        for (const p of perfs) {
            const [ico, label] = p.scopeInfo;
            lines.push(`- ${ico} **${label}** — ${p.text} (\`${p.hash}\`)`);
        }
    }

    if (fixes.length) {
        lines.push('');
        lines.push(`### 🔧 Corrections & Stabilité`);
        for (const fx of fixes) {
            const [ico, label] = fx.scopeInfo;
            lines.push(`- ${ico} **${label}** — ${fx.text} (\`${fx.hash}\`)`);
        }
    }

    if (others.length) {
        lines.push('');
        lines.push(`### ⚙️ Maintenance & Divers`);
        for (const o of others) {
            lines.push(`- ${o.text} (\`${o.hash}\`)`);
        }
    }

    if (Array.isArray(commitInfo.changedModules) && commitInfo.changedModules.length > 0) {
        lines.push('');
        lines.push(`### 📦 Modules mis à jour`);
        lines.push(commitInfo.changedModules.map(m => `\`${m}\``).join(' • '));
    }

    lines.push('');
    lines.push(`-# 🌐 Dashboard : <${DASHBOARD_URL}> • 💬 Support : <${SUPPORT_URL}> • 📅 ${commitInfo.date}`);
    return lines.join('\n');
}

function getChangelogButtons() {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel('Dashboard Web')
            .setEmoji('🌐')
            .setStyle(ButtonStyle.Link)
            .setURL(DASHBOARD_URL),
        new ButtonBuilder()
            .setLabel('Serveur Support')
            .setEmoji('💬')
            .setStyle(ButtonStyle.Link)
            .setURL(SUPPORT_URL)
    );
}

/**
 * Vérifie si un nouveau commit a été déployé et publie un changelog propre et complet
 */
async function checkAndSendChangelog(client, forceSend = false) {
    try {
        const lastData = loadLastChangelogData();
        const commitInfo = await getLatestCommitDetails(lastData.lastCommitHash || null);

        if (!forceSend && lastData.lastCommitHash === commitInfo.fullHash) {
            return false;
        }

        const channel = await client.channels.fetch(CHANGELOG_CHANNEL_ID).catch(() => null);
        if (!channel || !channel.isTextBased()) {
            console.log(`⚠️ [CHANGELOG] Salon introuvable (${CHANGELOG_CHANNEL_ID}).`);
            return false;
        }

        const fullText = buildChangelogText(commitInfo, client);
        const chunks = splitDiscordMessages(fullText, 1950);
        for (let i = 0; i < chunks.length; i++) {
            const payload = { content: chunks[i], allowedMentions: { parse: [] } };
            if (i === chunks.length - 1) payload.components = [getChangelogButtons()];
            await channel.send(payload);
        }

        const pkgVer = (() => {
            try { return require(path.join(process.cwd(), 'package.json')).version || '7.0.0'; }
            catch { return '7.0.0'; }
        })();

        saveLastChangelogData({
            lastCommitHash: commitInfo.fullHash,
            lastShortHash: commitInfo.hash,
            lastReleaseVersion: pkgVer,
            lastSentAt: Date.now()
        });

        console.log(`\x1b[32m[CHANGELOG]\x1b[0m ✅ Changelog v${pkgVer} (${commitInfo.hash}) publié proprement en ${chunks.length} message(s) !`);
        return true;
    } catch (err) {
        console.error(`❌ [CHANGELOG] Erreur envoi : ${err.message}`);
        return false;
    }
}

module.exports = {
    checkAndSendChangelog,
    buildChangelogText,
    getLatestCommitDetails,
    getChangelogButtons,
    splitDiscordMessages
};
