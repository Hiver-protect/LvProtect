/**
 * @file aiModeration.js
 * @description Moteur d'Auto-Modération IA Temps Réel v7.0 (Premium / VIP) :
 * - Détection contextuelle FR/EN (toxicité, harcèlement, doxxing, haine, arnaques crypto/Nitro, phishing lookalike)
 * - Normalisation anti-évasion (caractères invisibles, homoglyphes cyrilliques, leetspeak, lettres espacées)
 * - Escalade automatique des récidivistes (fenêtre glissante 10 min) + télémétrie par serveur
 * - Support optionnel OpenAI Moderation API (AI_MOD_API_KEY)
 */

const TOXIC_PATTERNS = [
    { re: /\b(kys|kill\s*yourself|suicide\s*toi|va\s*crever|cr[eè]ve|meurs|pend[s]?\s*toi|fous\s*toi\s*en\s*l'air)\b/i, weight: 0.96, category: 'self-harm / threat' },
    { re: /\b(n[i1!]gg[e3a@4]r|f[a@4]gg?[o0]t|n[eé]gro|bougnoule|sale\s*(arabe|noir|juif|pd|pute|salope|chinois|blanc))\b/i, weight: 0.96, category: 'hate-speech' },
    { re: /\b(fdp|fils\s*de\s*pute|nique\s*ta\s*m[eè]re|ntm|ta\s*gueule|tg|encul[eé]|connard|salope|pute|batard|b[aâ]tard|motherfucker|bitch|asshole|cunt|retard|pd|tapette)\b/i, weight: 0.68, category: 'toxicity' },
    { re: /\b(doxx?ing|je\s*vais\s*te\s*dox|ton\s*adresse\s*ip|swat\s*you|ddos\s*ton|je\s*connais\s*ton\s*adresse|leak\s*ton\s*ip)\b/i, weight: 0.92, category: 'harassment / doxxing' }
];

const SCAM_PATTERNS = [
    { re: /\b(free\s*nitro|nitro\s*gratuit|claim\s*your\s*gift|steam\s*gift\s*50\$|airdrop\s*crypto|elon\s*musk\s*giveaway|double\s*your\s*btc|free\s*robux|robux\s*gratuit)\b/i, weight: 0.92, category: 'scam / phishing' },
    { re: /\b(dm\s*me\s*for\s*free|envoie\s*ton\s*mot\s*de\s*passe|partage\s*ton\s*token|qr\s*code\s*verify|scan\s*to\s*claim|verify\s*your\s*wallet|seed\s*phrase|recovery\s*phrase|connect\s*wallet\s*to\s*claim)\b/i, weight: 0.90, category: 'social-engineering / drainer' },
    { re: /\b(invest\s*\$?\d+.*profit|guaranteed\s*returns|whatsapp\s*\+\d{8,}|telegram\s*@\w+.*cash|make\s*\$?\d+\s*(a\s*day|daily)\s*from\s*home)\b/i, weight: 0.84, category: 'financial-scam' },
    { re: /\b(try\s*my\s*new\s*game.*password|test\s*mon\s*jeu.*mot\s*de\s*passe|password\s*is\s*\d{3,6}.*\.zip|decrypt\s*archive.*pass)\b/i, weight: 0.93, category: 'malware-distribution' }
];

const PHISHING_DOMAIN_RE = /\b(?:discrod|dlscord|disc0rd|discorcl|discord-?nitro|discord-?gift|discord-?app|steancommunity|stearncommunity|steamcornmunity|free-?nitro|nitro-?drop|airdrop-?claim|robux-?free|wallet-?connect-?claim|metamask-?verify|grabify\.link|iplogger\.org)\.[a-z]{2,12}\b/i;

const SENSITIVITY_THRESHOLDS = {
    low: 0.88,
    medium: 0.65,
    strict: 0.50
};

const CYRILLIC_MAP = {
    'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x', 'і': 'i', 'ј': 'j', 'ѕ': 's', 'к': 'k', 'м': 'm', 'т': 't', 'в': 'b', 'н': 'h'
};

// Mémoire en temps réel : récidives (fenêtre 10 min) & statistiques par serveur
const violationHistory = new Map(); // `${guildId}:${userId}` -> [{ ts, category }]
const guildAiStats = new Map(); // guildId -> { blocked, categories: {}, recent: [] }

function normalizeText(text) {
    let s = String(text || '')
        // Supprime les caractères invisibles / zero-width utilisés pour contourner l'auto-mod
        .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
        .toLowerCase()
        .replace(/[аеорсухіјѕкмтвн]/g, ch => CYRILLIC_MAP[ch] || ch)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/0/g, 'o')
        .replace(/1/g, 'i')
        .replace(/3/g, 'e')
        .replace(/4/g, 'a')
        .replace(/5/g, 's')
        .replace(/\$/g, 's')
        .replace(/@/g, 'a')
        .replace(/\s+/g, ' ')
        .trim();
    return s;
}

function collapseSpacedObfuscation(norm) {
    // Ex: "f . d . p" ou "k y s" -> "fdp", "kys"
    return norm.replace(/(?:^|\s)([a-z])(?:[\s._-]{1,2}([a-z])){2,}(?=\s|$)/g, (m) => {
        const leading = m.startsWith(' ') ? ' ' : '';
        return leading + m.replace(/[\s._-]+/g, '');
    });
}

function recordViolation(guildId, userId, category = 'toxicity', score = 0.8) {
    const now = Date.now();
    const key = `${guildId}:${userId}`;
    const windowMs = 10 * 60 * 1000;
    const prev = (violationHistory.get(key) || []).filter(e => now - e.ts < windowMs);
    prev.push({ ts: now, category, score });
    violationHistory.set(key, prev);

    // Mise à jour télémétrie serveur
    if (!guildAiStats.has(guildId)) {
        guildAiStats.set(guildId, { blocked: 0, categories: {}, recent: [] });
    }
    const st = guildAiStats.get(guildId);
    st.blocked += 1;
    st.categories[category] = (st.categories[category] || 0) + 1;
    st.recent.unshift({ userId, category, score, ts: now });
    if (st.recent.length > 25) st.recent.length = 25;

    const count = prev.length;
    let recommendedAction = 'delete_warn';
    if (count >= 4 || score >= 0.95) recommendedAction = 'quarantine';
    else if (count === 3) recommendedAction = 'timeout_1h';
    else if (count === 2) recommendedAction = 'timeout_10m';

    return { count, recommendedAction, windowMinutes: 10 };
}

function getAiStats(guildId) {
    const st = guildAiStats.get(guildId);
    if (!st) return { blocked: 0, categories: {}, recent: [] };
    return {
        blocked: st.blocked,
        categories: { ...st.categories },
        recent: st.recent.slice(0, 10)
    };
}

/**
 * Analyse un message en temps réel et retourne { flagged, score, category, engine }
 */
async function analyzeMessage(content, sensitivity = 'medium') {
    const raw = String(content || '').trim();
    if (!raw || raw.length < 2) return { flagged: false, score: 0, category: null, engine: 'shieldguard-ai' };

    const threshold = SENSITIVITY_THRESHOLDS[sensitivity] ?? SENSITIVITY_THRESHOLDS.medium;
    const norm = normalizeText(raw);
    const collapsed = collapseSpacedObfuscation(norm);

    let maxScore = 0;
    let matchedCategory = null;

    // 1. Détection immédiate des domaines de phishing / typosquatting Discord & Steam
    if (PHISHING_DOMAIN_RE.test(raw) || PHISHING_DOMAIN_RE.test(norm)) {
        maxScore = 0.98;
        matchedCategory = 'phishing-domain';
    }

    // 2. Analyse sémantique locale + anti-évasion (brut, normalisé, lettres espacées)
    if (maxScore < 0.98) {
        for (const p of [...TOXIC_PATTERNS, ...SCAM_PATTERNS]) {
            if (p.re.test(raw) || p.re.test(norm) || p.re.test(collapsed)) {
                if (p.weight > maxScore) {
                    maxScore = p.weight;
                    matchedCategory = p.category;
                }
            }
        }
    }

    // 3. Bonus contextuel : combinaison d'agressivité (MAJUSCULES + répétitions excessives)
    if (maxScore > 0 && raw.length >= 12) {
        const capsRatio = (raw.replace(/[^A-Z]/g, '').length) / Math.max(1, raw.replace(/[^a-zA-Z]/g, '').length);
        if (capsRatio > 0.7) maxScore = Math.min(1, maxScore + 0.1);
    }

    // 4. Optionnel : si une clé OpenAI Moderation est configurée dans .env (AI_MOD_API_KEY)
    const apiKey = (process.env.AI_MOD_API_KEY || '').trim();
    if (apiKey && maxScore < threshold && raw.length >= 8) {
        try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 2500);
            const res = await fetch('https://api.openai.com/v1/moderations', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({ model: 'omni-moderation-latest', input: raw.slice(0, 1000) }),
                signal: ctrl.signal
            });
            clearTimeout(timer);
            if (res.ok) {
                const data = await res.json();
                const r = data?.results?.[0];
                if (r?.flagged) {
                    const scores = r.category_scores || {};
                    const topEntry = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
                    const aiScore = topEntry ? Number(topEntry[1]) : 0.9;
                    if (aiScore >= threshold) {
                        return {
                            flagged: true,
                            score: Number(aiScore.toFixed(2)),
                            category: topEntry?.[0] || 'ai-policy',
                            engine: 'openai-moderation'
                        };
                    }
                }
            }
        } catch {
            // Fallback local silencieux
        }
    }

    return {
        flagged: maxScore >= threshold,
        score: Number(maxScore.toFixed(2)),
        category: matchedCategory,
        engine: 'shieldguard-ai-v7'
    };
}

module.exports = {
    analyzeMessage,
    recordViolation,
    getAiStats,
    SENSITIVITY_THRESHOLDS
};
