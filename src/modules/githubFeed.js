/**
 * @file githubFeed.js
 * @description Flux d'activité GitHub en temps réel (Salon : 1577049234497216540)
 */

const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    SectionBuilder,
    ThumbnailBuilder,
    MessageFlags
} = require('discord.js');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const { atomicWriteJson } = require('./guildConfig');

const FEED_CHANNEL_ID = process.env.GITHUB_FEED_CHANNEL_ID || "1577049234497216540";
const STORAGE_FILE = path.join(process.cwd(), 'data', 'last_github_feed.json');
const REPO_OWNER = "Hiver-protect";
const REPO_NAME = "LvProtect";
const REPO_FULL = `${REPO_OWNER}/${REPO_NAME}`;
const GITHUB_REPO_URL = `https://github.com/${REPO_FULL}`;
const BRANCH = process.env.GITHUB_BRANCH || "main";

let isChecking = false;

const log = (m) => console.log(`\x1b[34m[GITHUB FEED]\x1b[0m ${m}`);

function loadLastFeedData() {
    try {
        if (!fs.existsSync(STORAGE_FILE)) {
            const dir = path.dirname(STORAGE_FILE);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            return {};
        }
        return JSON.parse(fs.readFileSync(STORAGE_FILE, 'utf8') || '{}');
    } catch {
        return {};
    }
}

function saveLastFeedData(data) {
    try {
        atomicWriteJson(STORAGE_FILE, data);
    } catch (e) {
        log(`Erreur sauvegarde: ${e.message}`);
    }
}

/**
 * Récupère les métadonnées du dernier commit via GitHub API avec fallback Git local
 */
async function getLatestCommit() {
    // 1. Essai via l'API GitHub publique (pour avoir avatars et statistiques complètes)
    try {
        const res = await fetch(`https://api.github.com/repos/${REPO_FULL}/commits?sha=${BRANCH}&per_page=1`, {
            headers: {
                'User-Agent': 'ShieldGuard-GitHub-Feed-Bot',
                'Accept': 'application/vnd.github.v3+json'
            }
        });

        if (res.ok) {
            const commits = await res.json();
            if (commits && commits.length > 0) {
                const c = commits[0];
                const fullSha = c.sha;
                const shortSha = fullSha.substring(0, 7);
                const authorName = c.commit?.author?.name || c.author?.login || "Développeur";
                const authorLogin = c.author?.login || authorName;
                const authorAvatar = c.author?.avatar_url || `https://github.com/${authorLogin}.png`;
                const authorUrl = c.author?.html_url || `https://github.com/${authorLogin}`;
                const rawMessage = c.commit?.message || "Mise à jour";
                const messageParts = rawMessage.split('\n');
                const title = messageParts[0];
                const body = messageParts.slice(1).join('\n').trim();
                const commitUrl = c.html_url || `${GITHUB_REPO_URL}/commit/${fullSha}`;
                const commitDate = c.commit?.author?.date || new Date().toISOString();

                // Récupération des fichiers modifiés
                let files = [];
                try {
                    const detailRes = await fetch(`https://api.github.com/repos/${REPO_FULL}/commits/${fullSha}`, {
                        headers: { 'User-Agent': 'ShieldGuard-GitHub-Feed-Bot' }
                    });
                    if (detailRes.ok) {
                        const detail = await detailRes.json();
                        files = (detail.files || []).map(f => `${f.status === 'added' ? '+' : (f.status === 'removed' ? '-' : '!')} ${f.filename}`);
                    }
                } catch {}

                return {
                    source: "api",
                    fullSha,
                    shortSha,
                    authorName,
                    authorLogin,
                    authorAvatar,
                    authorUrl,
                    title,
                    body,
                    commitUrl,
                    commitDate: Math.floor(new Date(commitDate).getTime() / 1000),
                    files
                };
            }
        }
    } catch {}

    // 2. Fallback Git local si l'API est inaccessible
    try {
        const { stdout: fullSha } = await execAsync('git rev-parse HEAD');
        const { stdout: shortSha } = await execAsync('git rev-parse --short HEAD');
        const { stdout: authorName } = await execAsync('git log -1 --pretty=format:%an');
        const { stdout: rawMessage } = await execAsync('git log -1 --pretty=format:%B');
        const { stdout: dateRaw } = await execAsync('git log -1 --pretty=format:%ct');
        const { stdout: filesRaw } = await execAsync('git diff-tree --no-commit-id --name-only -r HEAD');

        const messageParts = rawMessage.trim().split('\n');
        const title = messageParts[0];
        const body = messageParts.slice(1).join('\n').trim();
        const files = filesRaw.trim().split('\n').filter(Boolean).map(f => `+ ${f}`);

        return {
            source: "local",
            fullSha: fullSha.trim(),
            shortSha: shortSha.trim(),
            authorName: authorName.trim(),
            authorLogin: authorName.trim(),
            authorAvatar: `https://github.com/${authorName.trim()}.png`,
            authorUrl: `https://github.com/${authorName.trim()}`,
            title,
            body,
            commitUrl: `${GITHUB_REPO_URL}/commit/${fullSha.trim()}`,
            commitDate: parseInt(dateRaw.trim(), 10) || Math.floor(Date.now() / 1000),
            files
        };
    } catch (e) {
        return null;
    }
}

function humanizeCommitForUsers(commit) {
    const raw = String(commit.title || 'Mise à jour ShieldGuard').trim();
    const m = raw.match(/^(feat|fix|perf|style|refactor|chore|docs)(?:\(([^)]+)\))?\s*:\s*(.+)$/i);
    const type = (m?.[1] || 'feat').toLowerCase();
    const scope = (m?.[2] || '').toLowerCase();
    const desc = (m?.[3] || raw).trim();
    const cleanDesc = desc.charAt(0).toUpperCase() + desc.slice(1);

    const TYPE_META = {
        feat:     { color: 0x38BDF8, badge: '✨ NOUVEAUTÉ' },
        fix:      { color: 0x22C55E, badge: '🔧 CORRECTIF' },
        perf:     { color: 0xF59E0B, badge: '⚡ PERFORMANCE' },
        style:    { color: 0x8B5CF6, badge: '🎨 DESIGN' },
        refactor: { color: 0x6366F1, badge: '🧩 AMÉLIORATION' },
        chore:    { color: 0x64748B, badge: '⚙️ MAINTENANCE' },
        docs:     { color: 0x06B6D4, badge: '📘 DOCUMENTATION' }
    };
    const SCOPE_LABELS = {
        security: '🛡️ Sécurité & Anti-Raid',
        antiraid: '🛡️ Anti-Raid',
        tickets: '🎫 Tickets Pro',
        music: '🎵 Studio Musique HD',
        status: '📡 Statut Temps Réel',
        changelog: '📢 Journal des Mises à Jour',
        profile: '🤖 Profil du Bot',
        sync: '⚡ Synchronisation Live',
        dashboard: '🌐 Dashboard Web',
        premium: '👑 Premium & VIP',
        welcome: '👋 Bienvenue & Départ',
        logs: '📜 Logs Avancés'
    };
    const FILE_LABELS = [
        [/music/i, '🎵 Moteur Musique'],
        [/ticket/i, '🎫 Système Tickets'],
        [/antiAlt/i, '🕵️ Anti-Alt Pro'],
        [/antiraid/i, '🛡️ Anti-Raid'],
        [/status/i, '📡 Statut Live'],
        [/changelog/i, '📢 Changelog'],
        [/webApi|liveStats/i, '🌐 Synchro Dashboard'],
        [/welcome/i, '👋 Bienvenue'],
        [/invite/i, '📨 InviteLogger'],
        [/social/i, '🔔 Alertes Sociales'],
        [/clientReady/i, '🤖 Profil & Statut Bot'],
        [/githubFeed/i, '🚀 Flux Mises à Jour']
    ];

    const modulesSet = new Set();
    for (const f of (commit.files || [])) {
        let matched = false;
        for (const [re, lbl] of FILE_LABELS) {
            if (re.test(f)) { modulesSet.add(lbl); matched = true; break; }
        }
        if (!matched) modulesSet.add('⚙️ Cœur ShieldGuard');
    }

    const meta = TYPE_META[type] || TYPE_META.feat;
    const scopeLabel = SCOPE_LABELS[scope] || '🛡️ ShieldGuard v10.0';
    return {
        color: meta.color,
        badge: meta.badge,
        scopeLabel,
        summary: cleanDesc,
        modules: [...modulesSet].slice(0, 6)
    };
}

function buildFeedPayload(commit, client) {
    const info = humanizeCommitForUsers(commit);
    const thumb = client?.user?.displayAvatarURL?.({ extension: 'png', size: 256 }) || commit.authorAvatar;
    const modulesLine = info.modules.length
        ? info.modules.map(m => `\`${m}\``).join('  •  ')
        : '`⚙️ Cœur ShieldGuard`';

    const container = new ContainerBuilder()
        .setAccentColor(info.color)
        .addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `### ${info.badge} — ${info.scopeLabel}\n` +
                        `**${info.summary}**\n` +
                        `🟢 Déployé en direct <t:${commit.commitDate}:R>  •  Build [\`${commit.shortSha}\`](${commit.commitUrl})`
                    )
                )
                .setThumbnailAccessory(new ThumbnailBuilder({ media: { url: thumb } }))
        )
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                (commit.body ? `> ${commit.body.slice(0, 260)}\n\n` : '') +
                `📦 **Modules améliorés :** ${modulesLine}`
            )
        )
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(`-# 🛡️ ShieldGuard Live Updates • Synchronisation automatique 24/7`)
        );

    return {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] }
    };
}

/**
 * Nettoie rétroactivement tous les anciens boutons GitHub présents sur les messages du salon
 */
async function cleanOldButtons(client) {
    try {
        const channel = await client.channels.fetch(FEED_CHANNEL_ID).catch(() => null);
        if (!channel || !channel.isTextBased()) return;
        const messages = await channel.messages.fetch({ limit: 50 }).catch(() => null);
        if (!messages) return;

        for (const msg of messages.values()) {
            // Ne jamais toucher aux nouveaux messages Components V2
            const isLegacyEmbed = Boolean(msg.embeds && msg.embeds.length > 0);
            if (msg.author.id === client.user?.id && isLegacyEmbed && msg.components && msg.components.length > 0) {
                await msg.edit({ components: [] }).catch(() => {});
                log(`[Nettoyage] Boutons GitHub supprimés du message ${msg.id}`);
            }
        }
    } catch (err) {
        log(`Erreur nettoyage anciens boutons: ${err.message}`);
    }
}

/**
 * Vérifie et publie le commit s'il est nouveau
 */
async function checkAndSendFeed(client, force = false) {
    if (isChecking) return;
    isChecking = true;

    try {
        // Nettoyage proactif de tout ancien bouton résiduel dans le salon
        await cleanOldButtons(client).catch(() => {});

        const commit = await getLatestCommit();
        if (!commit || !commit.fullSha) {
            isChecking = false;
            return;
        }

        const lastData = loadLastFeedData();
        if (!force && lastData.lastSha === commit.fullSha) {
            isChecking = false;
            return;
        }

        const channel = await client.channels.fetch(FEED_CHANNEL_ID).catch(() => null);
        if (!channel || !channel.isTextBased()) {
            isChecking = false;
            return;
        }

        const payload = buildFeedPayload(commit, client);
        await channel.send(payload);

        saveLastFeedData({
            lastSha: commit.fullSha,
            shortSha: commit.shortSha,
            title: commit.title,
            publishedAt: new Date().toISOString()
        });

        log(`✨ Nouveau commit publié dans ${FEED_CHANNEL_ID} : [${commit.shortSha}] ${commit.title}`);

    } catch (err) {
        log(`Erreur checkAndSendFeed: ${err.message}`);
    } finally {
        isChecking = false;
    }
}

/**
 * Démarre le flux automatique en arrière-plan (Cycle 30s)
 */
function startGitHubFeed(client) {
    log(`Initialisation du flux GitHub sur le salon ${FEED_CHANNEL_ID}...`);

    // Nettoyage immédiat au démarrage des anciens messages contenant des boutons
    cleanOldButtons(client).catch(() => {});

    checkAndSendFeed(client).catch(() => {});

    const timer = setInterval(() => {
        checkAndSendFeed(client).catch(() => {});
    }, 90000); // Vérifie toutes les 90 secondes (40 req/h -> sous la limite 60 req/h de GitHub)
    if (client?._intervals) client._intervals.add(timer);

    log(`✅ Veille active GitHub Feed (30s) sur le salon ${FEED_CHANNEL_ID}`);
}

module.exports = {
    FEED_CHANNEL_ID,
    startGitHubFeed,
    checkAndSendFeed
};
