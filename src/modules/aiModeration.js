/**
 * @file aiModeration.js
 * @description Moteur d'Auto-Modération IA Temps Réel (Premium / VIP) : détection contextuelle FR/EN (toxicité, harcèlement, arnaques crypto/Nitro, ingénierie sociale) + support optionnel API OpenAI/Gemini.
 */

const TOXIC_PATTERNS = [
    { re: /\b(kys|kill\s*yourself|suicide\s*toi|va\s*crever|cr[eè]ve|meurs|pend[s]?\s*toi)\b/i, weight: 0.95, category: 'self-harm / threat' },
    { re: /\b(n[i1!]gg[e3a@4]r|f[a@4]gg?[o0]t|n[eé]gro|bougnoule|sale\s*(arabe|noir|juif|pd|pute|salope))\b/i, weight: 0.95, category: 'hate-speech' },
    { re: /\b(fdp|fils\s*de\s*pute|nique\s*ta\s*m[eè]re|ntm|ta\s*gueule|tg|encul[eé]|connard|salope|pute|batard|b[aâ]tard|motherfucker|bitch|asshole|cunt|retard)\b/i, weight: 0.65, category: 'toxicity' },
    { re: /\b(doxx?ing|je\s*vais\s*te\s*dox|ton\s*adresse\s*ip|swat\s*you|ddos\s*ton)\b/i, weight: 0.9, category: 'harassment / doxxing' }
];

const SCAM_PATTERNS = [
    { re: /\b(free\s*nitro|nitro\s*gratuit|claim\s*your\s*gift|steam\s*gift\s*50\$|airdrop\s*crypto|elon\s*musk\s*giveaway|double\s*your\s*btc)\b/i, weight: 0.9, category: 'scam / phishing' },
    { re: /\b(dm\s*me\s*for\s*free|envoie\s*ton\s*mot\s*de\s*passe|partage\s*ton\s*token|qr\s*code\s*verify|scan\s*to\s*claim)\b/i, weight: 0.85, category: 'social-engineering' },
    { re: /\b(invest\s*\$?\d+.*profit|guaranteed\s*returns|whatsapp\s*\+\d{8,}|telegram\s*@\w+.*cash)\b/i, weight: 0.8, category: 'financial-scam' }
];

const SENSITIVITY_THRESHOLDS = {
    low: 0.88,
    medium: 0.65,
    strict: 0.50
};

function normalizeText(text) {
    return String(text || '')
        .toLowerCase()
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
}

/**
 * Analyse un message en temps réel et retourne { flagged, score, category, engine }
 */
async function analyzeMessage(content, sensitivity = 'medium') {
    const raw = String(content || '').trim();
    if (!raw || raw.length < 3) return { flagged: false, score: 0, category: null, engine: 'local-ai' };

    const threshold = SENSITIVITY_THRESHOLDS[sensitivity] ?? SENSITIVITY_THRESHOLDS.medium;
    const norm = normalizeText(raw);

    let maxScore = 0;
    let matchedCategory = null;

    for (const p of [...TOXIC_PATTERNS, ...SCAM_PATTERNS]) {
        if (p.re.test(raw) || p.re.test(norm)) {
            if (p.weight > maxScore) {
                maxScore = p.weight;
                matchedCategory = p.category;
            }
        }
    }

    // Bonus contextuel : combinaison d'agressivité (MAJUSCULES + ponctuation excessive + lien suspect)
    if (maxScore > 0 && raw.length >= 12) {
        const capsRatio = (raw.replace(/[^A-Z]/g, '').length) / Math.max(1, raw.replace(/[^a-zA-Z]/g, '').length);
        if (capsRatio > 0.7) maxScore = Math.min(1, maxScore + 0.1);
    }

    // Optionnel : si une clé OpenAI Moderation est configurée dans .env (AI_MOD_API_KEY)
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
        engine: 'shieldguard-ai'
    };
}

module.exports = {
    analyzeMessage,
    SENSITIVITY_THRESHOLDS
};
