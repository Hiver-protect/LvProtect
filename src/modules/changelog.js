/**
 * @file changelog.js
 * @description Diffuseur de Changelog éditorial ultra-clean (Markdown structuré, complet & lisible) dans le salon 1577049234497216538.
 */

const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    MessageFlags
} = require('discord.js');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const fs = require('fs');
const path = require('path');

const CHANGELOG_CHANNEL_ID = process.env.CHANGELOG_CHANNEL_ID || '1577049234497216538';
const STORE_PATH = path.join(process.cwd(), 'data', 'last_changelog.json');
const SUPPORT_URL = 'https://discord.gg/xzFhXQU9WR';
const DASHBOARD_URL = process.env.WEB_URL || 'https://shield-guard-wbsite.vercel.app/';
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
    notifications: ['🔔', 'Notifications Sociales & Temps Réel'],
    'welcome-leave': ['👋', 'Bienvenue & Départs'],
    'eco-xp': ['💰', 'Économie, XP & Cartes de Rang'],
    welcome: ['👋', 'Bienvenue & Départs'],
    setting: ['⚙️', 'Configuration Interactive'],
    sync: ['🔄', 'Synchro Temps Réel'],
    auth: ['🔐', 'Authentification & Sécurité'],
    rolepanel: ['🎭', 'Panneaux de Rôles'],
    info: ['ℹ️', 'Informations & Statut'],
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
            // Récupère TOUS les commits des dernières 24h (jamais juste 1 seul commit isolé !)
            const { stdout: raw24 } = await execAsync('git log --since="24 hours ago" --max-count=14 --pretty=format:"%h|||%s"');
            const lines24 = raw24.trim().split('\n').filter(Boolean);
            const rawLines = lines24.length >= 3
                ? lines24
                : (await execAsync('git log -n 10 --pretty=format:"%h|||%s"')).stdout.trim().split('\n').filter(Boolean);
            newCommits = rawLines.map(line => {
                const [h, ...rest] = line.split('|||');
                return parseCommit((h || '').trim(), rest.join('|||').trim());
            });
        } catch { }

        // Récupère aussi les derniers commits du Dashboard Web (Hiver-protect/ShieldGuard-wbsite) des dernières 24h
        let webCommits = [];
        try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 5000);
            const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
            const res = await fetch(`https://api.github.com/repos/Hiver-protect/ShieldGuard-wbsite/commits?since=${encodeURIComponent(sinceIso)}&per_page=8`, {
                headers: { 'User-Agent': 'ShieldGuard-Bot/10.0', 'Accept': 'application/vnd.github+json' },
                signal: ctrl.signal
            });
            clearTimeout(timer);
            if (res.ok) {
                const list = await res.json();
                if (Array.isArray(list)) {
                    webCommits = list
                        .map(item => {
                            const msg = String(item?.commit?.message || '').split('\n')[0].trim();
                            if (!msg || /^merge /i.test(msg)) return null;
                            const parsed = parseCommit(String(item.sha || '').slice(0, 7), msg);
                            parsed.isWeb = true;
                            return parsed;
                        })
                        .filter(Boolean);
                }
            }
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
            webCommits,
            changedModules,
            history: newCommits.map(c => `• **${c.text}**`)
        };
    } catch {
        return {
            hash: 'v7.0',
            fullHash: 'v7.0-' + Date.now(),
            subject: 'Mise à jour ShieldGuard v10.0',
            author: 'ShieldGuard',
            date: new Date().toLocaleDateString('fr-FR'),
            newCommits: [parseCommit('v7.0', 'Mise à jour ShieldGuard v10.0')],
            changedModules: [],
            history: ['• **Mise à jour ShieldGuard v10.0**']
        };
    }
}

const FEATURED_RELEASE = {
    version: '7.0.0',
    headline: '🚀 ShieldGuard v10.0',
    intro: 'Nouvelle mise à jour majeure déployée sur le Bot & le Dashboard Web :',
    sections: [
        {
            icon: '🎵',
            title: 'Musique HD 48kHz (`1.0x`) & 300 Hits',
            bullets: [
                '**Zéro accélération** (`48kHz` synchrone) + filtre anti *sped-up / nightcore*.',
                '**15 Playlists Master (300 vrais hits)** + import complet playlists **Spotify & YouTube** + **Auto-DJ IA** & **Studio EQ**.'
            ]
        },
        {
            icon: '🛡️',
            title: 'Sécurité 24/7 & Auto-Mod IA',
            bullets: [
                '**Auto-Modération IA FR/EN**, **Anti-Raid IA Prédictif** & **Global Banlist Inter-Serveurs**.',
                'Quarantaine, ServerGuard, Économie, XP Vocal, Tickets & Giveaways renforcés.'
            ]
        },
        {
            icon: '👑',
            title: 'Premium / VIP Elite & Dashboard Web',
            bullets: [
                '**`/premium`** + paiement sécurisé **PayPal / Carte** avec reçu MP & activation instantanée.',
                'Backups Auto (`6h`/`1h`), Transcripts HTML, Cartes GIF, Bot Personnalisé, API FiveM/Roblox & nouveaux panneaux Dashboard.'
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
function humanizeFrenchBullet(c) {
    let s = String(c.text || '').trim();
    const replacements = [
        [/\badd(ed)?\b/gi, 'Ajout :'],
        [/\bfix(ed)?\b/gi, 'Correction :'],
        [/\bupdate(d)?\b/gi, 'Mise à jour :'],
        [/\bimprove(d)?\b/gi, 'Amélioration :'],
        [/\bremove(d)?\b/gi, 'Suppression :'],
        [/\bdisable(d)?\b/gi, 'Désactivation :'],
        [/\bapply\b/gi, 'Application :'],
        [/\bstrictly lock\b/gi, 'Verrouillage strict :'],
        [/\bsync\b/gi, 'Synchronisation'],
        [/\blicense keys?\b/gi, 'clés de licence'],
        [/\bplan grants?\b/gi, 'attribution de plans'],
        [/\bfounder\b/gi, 'Fondateur'],
        [/\blaunch discount\b/gi, 'rabais de lancement'],
        [/\b3-month\b/gi, '3 mois'],
        [/\bpricing\b/gi, 'tarifs'],
        [/\baccount-level subscriptions?\b/gi, 'abonnements liés au compte'],
        [/\bmulti-server slot assignment\b/gi, 'attribution multi-serveurs (3 ou 10 slots)'],
        [/\bofficial Discord DM receipts?\b/gi, 'reçus officiels par MP Discord'],
        [/\bguild billing history API\b/gi, 'historique des paiements dans le Dashboard'],
        [/\bunified clean editorial format\b/gi, 'format éditorial propre et unifié'],
        [/\bwith # title, intro & domain sections \(zero raw URLs\)\b/gi, 'avec sections par thème sans liens bruts']
    ];
    for (const [re, rep] of replacements) s = s.replace(re, rep);
    s = s.replace(/\s+/g, ' ').replace(/:\s*:/g, ':').trim();
    // Met en gras uniquement avant ":" ou " — " (jamais sur un tiret interne comme "yt-dlp", "1-clic" ou "ultra-rapide")
    const splitMatch = s.match(/^([^:—]{3,42})\s*(?::|—)\s*(.+)$/);
    if (splitMatch) {
        const head = splitMatch[1].trim().replace(/^\w/, ch => ch.toUpperCase());
        const tail = splitMatch[2].trim().replace(/\.$/, '');
        return `- **${head}** : ${tail}.`;
    }
    const clean = s.replace(/\.$/, '');
    return `- **${c.scopeInfo[1]}** : ${clean.charAt(0).toUpperCase() + clean.slice(1)}.`;
}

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
            `# ${FEATURED_RELEASE.headline} — Mise à Jour Complète`,
            `Bonjour à tous ! 👋 Une mise à jour majeure de ${botMention} (**v${pkgVer}**) vient d'être déployée.`,
            '',
            FEATURED_RELEASE.intro
        ];
        for (const sec of FEATURED_RELEASE.sections) {
            lines.push('');
            lines.push(`### ${sec.icon} ${sec.title}`);
            for (const b of (sec.bullets || [])) lines.push(`- ${b}`);
        }
        return lines.join('\n').slice(0, 1900);
    }

    const commits = (commitInfo.newCommits || []).slice(0, 8);
    const grouped = new Map();
    for (const c of commits) {
        const [ico, label] = c.type === 'fix' ? ['🔧', 'Corrections & Stabilité'] : c.scopeInfo;
        const key = `${ico} ${label}`;
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(humanizeFrenchBullet(c));
    }

    const lines = [
        `# 🚀 ShieldGuard v${pkgVer} — Mise à Jour`,
        `Bonjour à tous ! 👋 Une mise à jour de ${botMention} (**v${pkgVer}**) vient d'être déployée.`,
        '',
        `Voici le détail des nouveautés et améliorations :`
    ];

    for (const [catTitle, bullets] of grouped.entries()) {
        lines.push('');
        lines.push(`### ${catTitle}`);
        for (const b of bullets) lines.push(b);
    }

    return lines.join('\n').slice(0, 1900);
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

function buildChangelogPayload(commitInfo, client) {
    const botMention = client?.user?.id ? `<@${client.user.id}>` : '**ShieldGuard**';
    const pkgVer = (() => {
        try { return require(path.join(process.cwd(), 'package.json')).version || '10.0.0'; }
        catch { return '10.0.0'; }
    })();

    const allCommits = [
        ...(commitInfo.newCommits || []),
        ...(commitInfo.webCommits || [])
    ];

    const seenTexts = new Set();
    const grouped = new Map();
    for (const c of allCommits) {
        const bullet = humanizeFrenchBullet(c);
        const dedupKey = bullet.toLowerCase().slice(0, 65);
        if (seenTexts.has(dedupKey)) continue;
        seenTexts.add(dedupKey);

        let key;
        if (c.isWeb) {
            key = '🌐 Dashboard Web & Design';
        } else if (c.type === 'fix') {
            key = '🔧 Corrections & Stabilité';
        } else if (c.type === 'perf') {
            key = '⚡ Performance & Temps Réel';
        } else {
            key = `${c.scopeInfo[0]} ${c.scopeInfo[1]}`;
        }
        if (!grouped.has(key)) grouped.set(key, []);
        if (grouped.get(key).length < 6) grouped.get(key).push(bullet);
    }

    const totalShown = [...grouped.values()].reduce((s, arr) => s + arr.length, 0);
    const nowTs = Math.floor(Date.now() / 1000);

    const container = new ContainerBuilder()
        .setAccentColor(0x38BDF8)
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `## 🚀 ShieldGuard v${pkgVer} — Journal des Mises à Jour\n` +
                `Bonjour à tous ! 👋 **${totalShown} améliorations & correctifs** ont été déployés sur ${botMention} et le Dashboard Web (<t:${nowTs}:R>).`
            )
        )
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));

    let charBudget = 3200;
    for (const [catTitle, bullets] of grouped.entries()) {
        const block = `### ${catTitle}\n${bullets.join('\n')}`;
        if (charBudget - block.length < 200) break;
        charBudget -= block.length;
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent(block));
    }

    container
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addActionRowComponents(getChangelogButtons())
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(`-# 🛡️ ShieldGuard v${pkgVer} • Build \`${commitInfo.hash}\` • Bot & Site Web synchronisés en direct`)
        );

    return {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] }
    };
}

/**
 * Vérifie si un nouveau commit a été déployé et publie un changelog complet (Bot + Site Web) en Components V2
 */
async function checkAndSendChangelog(client, forceSend = false) {
    try {
        const lastData = loadLastChangelogData();
        const commitInfo = await getLatestCommitDetails(lastData.lastCommitHash || null);

        const latestWebSha = commitInfo.webCommits?.[0]?.hash || '';
        const combinedSig = `${commitInfo.fullHash}|${latestWebSha}`;
        if (!forceSend && lastData.lastCombinedSig === combinedSig) {
            return false;
        }

        const channel = await client.channels.fetch(CHANGELOG_CHANNEL_ID).catch(() => null);
        if (!channel || !channel.isTextBased()) {
            console.log(`⚠️ [CHANGELOG] Salon introuvable (${CHANGELOG_CHANNEL_ID}).`);
            return false;
        }

        const payload = buildChangelogPayload(commitInfo, client);
        const pkgVer = (() => {
            try { return require(path.join(process.cwd(), 'package.json')).version || '10.0.0'; }
            catch { return '10.0.0'; }
        })();

        // Envoie un NOUVEAU message si la dernière annonce date de > 30 min, sinon met à jour le message récent en direct
        const isRecentMsg = Boolean(lastData?.lastMessageId && lastData?.lastSentAt && (Date.now() - lastData.lastSentAt) < 30 * 60 * 1000);
        let sentMsgId = null;
        if (isRecentMsg) {
            try {
                const existing = await channel.messages.fetch(lastData.lastMessageId).catch(() => null);
                if (existing) {
                    const isLegacy = Boolean(existing.content || existing.embeds?.length);
                    if (isLegacy) {
                        const fresh = await channel.send(payload);
                        sentMsgId = fresh?.id || null;
                        await existing.delete().catch(() => {});
                    } else {
                        await existing.edit(payload);
                        sentMsgId = existing.id;
                    }
                }
            } catch {}
        }

        if (!sentMsgId) {
            const sent = await channel.send(payload);
            sentMsgId = sent?.id || null;
        }

        saveLastChangelogData({
            lastCommitHash: commitInfo.fullHash,
            lastWebHash: latestWebSha,
            lastCombinedSig: combinedSig,
            lastShortHash: commitInfo.hash,
            lastReleaseVersion: pkgVer,
            lastMessageId: sentMsgId,
            lastSentAt: Date.now()
        });

        console.log(`\x1b[32m[CHANGELOG]\x1b[0m ✅ Changelog complet v${pkgVer} (${commitInfo.hash}) publié en Components V2 !`);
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
