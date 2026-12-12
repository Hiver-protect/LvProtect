/**
 * @file cyberSecurity.js
 * @description Moteur Cybersécurité & Threat Intelligence ShieldGuard v10.0 :
 * - DLP (Data Loss Prevention) : blocage instantané des tokens Discord, clés API (GitHub, OpenAI, Stripe, AWS), clés privées PEM & URLs Webhooks
 * - Anti-Malware / Anti-Stealer : blocage des pièces jointes exécutables (.exe, .scr, .ps1, .bat, .vbs, .msi, .hta, .lnk, .iso, .jar, .apk),
 *   doubles extensions piégées (facture.pdf.exe) et usurpation RLO Unicode (\u202E)
 * - Anti-IP-Logger / Grabber / Punycode Phishing (xn--) / Crypto Drainers / OAuth2 malveillants
 * - Sanitisation anti-Prototype Pollution & WAF applicatif HTTP (SQLi / XSS / Path Traversal / Scanners)
 */

const DANGEROUS_EXTENSIONS = new Set([
    'exe', 'scr', 'bat', 'cmd', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh',
    'ps1', 'psm1', 'msi', 'msp', 'hta', 'lnk', 'pif', 'com', 'cpl',
    'jar', 'apk', 'dll', 'sys', 'reg', 'iso', 'img', 'vhd', 'vhdx', 'cab',
    'chm', 'inf', 'scf', 'gadget', 'application', 'appref-ms'
]);

const DOUBLE_EXT_BAIT_RE = /\.(pdf|png|jpe?g|gif|webp|mp4|mp3|docx?|xlsx?|pptx?|txt|zip|rar)\.(exe|scr|bat|cmd|vbs|ps1|msi|hta|lnk|com|pif|jar|js|apk)$/i;
const RLO_SPOOF_RE = /[\u202A-\u202E\u2066-\u2069]/;

// Domaines IP-Loggers / Grabbers connus
const IP_LOGGER_DOMAINS = [
    'grabify.link', 'iplogger.org', 'iplogger.com', 'iplogger.ru', '2no.co', 'yip.su',
    'blasze.tk', 'blasze.com', 'ps3cfw.com', 'bmwforum.co', 'lovebird.guru', 'trulove.guru',
    'dateing.club', 'otherhalf.life', 'shrekis.life', 'headshot.monster', 'gaming-at-my.best',
    'progaming.monster', 'yourmy.monster', 'imageshare.best', 'screenshot.best', 'gamingfun.me',
    'catsnthing.com', 'catsnthings.fun', 'curiouscat.club', 'joinmy.site', 'fortnitechat.site',
    'fortnight.space', 'freegiftcards.co', 'stopify.co', 'leancoding.co', 'spottyfly.com',
    'maper.info', 'ezstat.ru', 'iplis.ru', '02ip.ru', 'iplogger.co', 'bc.vc', 'gyazo.nl'
];
const IP_LOGGER_RE = new RegExp(
    `(?:https?:\\/\\/|\\b)(?:[a-z0-9-]+\\.)*(?:${IP_LOGGER_DOMAINS.map(d => d.replace(/\./g, '\\.')).join('|')})(?:\\/|\\b)`,
    'i'
);

// Détecteurs DLP (Data Loss Prevention) — ne JAMAIS logger la valeur du secret !
const SECRET_PATTERNS = [
    { id: 'discord_token', label: 'Token Discord', re: /\b(?:mfa\.[a-z0-9_-]{84}|[MN][A-Za-z\d]{23,27}\.[\w-]{6}\.[\w-]{27,40})\b/ },
    { id: 'discord_webhook', label: 'URL Webhook Discord', re: /https?:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d{17,20}\/[A-Za-z0-9_-]{40,}/i },
    { id: 'github_pat', label: 'Clé GitHub PAT', re: /\b(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,}|gho_[A-Za-z0-9]{36})\b/ },
    { id: 'openai_key', label: 'Clé API OpenAI', re: /\bsk-(?:proj-|live-)?[A-Za-z0-9_-]{32,}\b/ },
    { id: 'stripe_live', label: 'Clé Secrète Stripe', re: /\b(?:sk_live|rk_live)_[A-Za-z0-9]{20,}\b/ },
    { id: 'aws_key', label: 'Clé AWS Access Key', re: /\bAKIA[0-9A-Z]{16}\b/ },
    { id: 'private_key', label: 'Clé Privée PEM', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ }
];

// Punycode (IDN Homograph attack) & liens dangereux
const PUNYCODE_URL_RE = /https?:\/\/[^\s]*xn--[a-z0-9-]+/i;
const DANGEROUS_SCHEME_RE = /\b(?:javascript|vbscript|file):\/\//i;
const SUSPICIOUS_OAUTH_ADMIN_RE = /https?:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/(?:api\/)?oauth2\/authorize\?[^\s]*permissions=(?:8|2147483647)\b/i;

// Sondes d'attaques Web / WAF
const WAF_BAD_PATHS_RE = /(?:\.\.|%2e%2e|%252e|\/\.env|\/\.git|\/wp-admin|\/wp-login|\/phpmyadmin|\/pma\b|\/xmlrpc\.php|\/etc\/passwd|\/proc\/self|\/cgi-bin|\/actuator\/env|\/server-status)/i;
const WAF_SQLI_XSS_RE = /(?:union\s+select|select\s+.*\s+from\s+|drop\s+table|insert\s+into|sleep\(\d+\)|benchmark\(|<script\b|javascript:|onerror\s*=|onload\s*=|\$\{jndi:)/i;
const WAF_SCANNER_UA_RE = /\b(?:sqlmap|nikto|acunetix|masscan|zgrab|dirbuster|gobuster|wpscan|nessus|nuclei|hydra|burpsuite|havij|netsparker)\b/i;

// Télémétrie cybersécurité par serveur (bornée en mémoire)
const guildCyberStats = new Map(); // guildId -> { totalBlocked, byType: {}, recent: [] }

function recordCyberEvent(guildId, type, severity, userId, detail) {
    if (!guildId) return;
    if (!guildCyberStats.has(guildId)) {
        guildCyberStats.set(guildId, { totalBlocked: 0, byType: {}, recent: [] });
    }
    const st = guildCyberStats.get(guildId);
    st.totalBlocked += 1;
    st.byType[type] = (st.byType[type] || 0) + 1;
    st.recent.unshift({
        type,
        severity,
        userId: userId || null,
        detail: String(detail || '').slice(0, 140),
        ts: Date.now()
    });
    if (st.recent.length > 30) st.recent.length = 30;
}

function getCyberStats(guildId) {
    const st = guildCyberStats.get(guildId);
    if (!st) return { totalBlocked: 0, byType: {}, recent: [] };
    return {
        totalBlocked: st.totalBlocked,
        byType: { ...st.byType },
        recent: st.recent.slice(0, 12)
    };
}

/**
 * Analyse les pièces jointes Discord pour détecter malwares, stealers, doubles extensions & RLO spoofing
 */
function scanAttachments(attachments) {
    if (!attachments || typeof attachments.values !== 'function') return null;
    for (const att of attachments.values()) {
        const rawName = String(att?.name || '');
        if (!rawName) continue;

        if (RLO_SPOOF_RE.test(rawName)) {
            return {
                threat: true,
                type: 'malware_rlo_spoof',
                severity: 'critical',
                labelFr: 'Fichier piégé (caractère Unicode RLO masquant une extension)',
                labelEn: 'Spoofed malicious filename (Unicode RLO extension disguise)',
                action: 'delete_quarantine',
                detail: rawName.replace(RLO_SPOOF_RE, '[RLO]')
            };
        }

        if (DOUBLE_EXT_BAIT_RE.test(rawName)) {
            return {
                threat: true,
                type: 'malware_double_ext',
                severity: 'critical',
                labelFr: `Malware / Stealer à double extension (${rawName})`,
                labelEn: `Double-extension malware/stealer file (${rawName})`,
                action: 'delete_quarantine',
                detail: rawName
            };
        }

        const ext = rawName.includes('.') ? rawName.split('.').pop().toLowerCase().trim() : '';
        if (ext && DANGEROUS_EXTENSIONS.has(ext)) {
            return {
                threat: true,
                type: 'malware_executable',
                severity: 'high',
                labelFr: `Fichier exécutable/script dangereux bloqué (.${ext})`,
                labelEn: `Dangerous executable/script attachment blocked (.${ext})`,
                action: 'delete_warn',
                detail: rawName
            };
        }
    }
    return null;
}

/**
 * Scan cybersécurité complet d'un message Discord (DLP, Malware, IP-Logger, Punycode, OAuth2)
 */
function scanMessage(message, { isStaff = false } = {}) {
    const content = String(message?.content || '');

    // 1. DLP : détection de fuite de secrets / tokens / webhooks (même pour staff afin de protéger le serveur !)
    if (content.length >= 16) {
        for (const sp of SECRET_PATTERNS) {
            if (sp.re.test(content)) {
                return {
                    threat: true,
                    type: `dlp_${sp.id}`,
                    severity: 'critical',
                    isDlp: true,
                    labelFr: `Fuite de secret bloquée (DLP) : ${sp.label}`,
                    labelEn: `Secret/Credential leak blocked (DLP): ${sp.label}`,
                    action: 'delete_only',
                    detail: sp.label
                };
            }
        }
    }

    // Les staffs/admins peuvent envoyer des outils légitimes, on ne bloque que le DLP critique pour eux
    if (isStaff) return { threat: false };

    // 2. Scanner de pièces jointes malveillantes (Anti-Malware / Anti-Stealer)
    const attThreat = scanAttachments(message?.attachments);
    if (attThreat) return attThreat;

    if (!content) return { threat: false };

    // 3. IP-Loggers & Grabbers
    if (IP_LOGGER_RE.test(content)) {
        return {
            threat: true,
            type: 'ip_logger',
            severity: 'critical',
            labelFr: 'Lien IP-Logger / Grabber détecté et bloqué',
            labelEn: 'IP-Logger / Grabber link detected and blocked',
            action: 'delete_timeout',
            detail: 'IP-Logger domain'
        };
    }

    // 4. Attaques Punycode / IDN Homograph (ex: xn--discrd-...)
    if (PUNYCODE_URL_RE.test(content)) {
        return {
            threat: true,
            type: 'punycode_phishing',
            severity: 'high',
            labelFr: 'Domaine Punycode (xn--) suspect / Phishing homographe',
            labelEn: 'Suspicious Punycode (xn--) homograph phishing domain',
            action: 'delete_timeout',
            detail: 'Punycode URL'
        };
    }

    // 5. Schémas dangereux (javascript://, file://)
    if (DANGEROUS_SCHEME_RE.test(content)) {
        return {
            threat: true,
            type: 'dangerous_scheme',
            severity: 'high',
            labelFr: 'Lien avec schéma d\'exécution dangereux bloqué',
            labelEn: 'Dangerous execution URI scheme blocked',
            action: 'delete_warn',
            detail: 'Dangerous URI scheme'
        };
    }

    // 6. Lien d'invitation de bot avec permissions Administrateur envoyé par un non-staff
    if (SUSPICIOUS_OAUTH_ADMIN_RE.test(content)) {
        return {
            threat: true,
            type: 'rogue_bot_invite',
            severity: 'high',
            labelFr: 'Lien OAuth2 Bot Administrateur non autorisé',
            labelEn: 'Unauthorized Administrator Bot OAuth2 link',
            action: 'delete_warn',
            detail: 'OAuth2 permissions=8'
        };
    }

    return { threat: false };
}

/**
 * Supprime récursivement les clés de Prototype Pollution (__proto__, constructor, prototype) d'un objet JSON
 */
function sanitizeJsonObject(value, depth = 0) {
    if (depth > 12 || value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) {
        return value.map((item) => sanitizeJsonObject(item, depth + 1));
    }
    const clean = {};
    for (const key of Object.keys(value)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
        clean[key] = sanitizeJsonObject(value[key], depth + 1);
    }
    return clean;
}

/**
 * Inspecte une requête HTTP (WAF applicatif : sondes, path traversal, SQLi/XSS, scanners)
 */
function inspectHttpRequest(req, pathname) {
    const rawUrl = String(req?.url || pathname || '');
    const ua = String(req?.headers?.['user-agent'] || '');

    if (WAF_SCANNER_UA_RE.test(ua)) {
        return { blocked: true, status: 403, reason: 'WAF_SCANNER_BLOCKED' };
    }
    if (WAF_BAD_PATHS_RE.test(rawUrl) || WAF_BAD_PATHS_RE.test(pathname || '')) {
        return { blocked: true, status: 403, reason: 'WAF_PROBE_BLOCKED' };
    }
    if (WAF_SQLI_XSS_RE.test(decodeURIComponentSafe(rawUrl))) {
        return { blocked: true, status: 400, reason: 'WAF_INJECTION_BLOCKED' };
    }
    return { blocked: false };
}

function decodeURIComponentSafe(str) {
    try {
        return decodeURIComponent(str);
    } catch {
        return String(str || '');
    }
}

/**
 * Applique les en-têtes HTTP de cybersécurité (OWASP Best Practices)
 */
function applySecurityHeaders(req, res, isApi = true) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    if (isApi) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    const proto = req?.headers?.['x-forwarded-proto'] || (req?.socket?.encrypted ? 'https' : 'http');
    if (String(proto).toLowerCase() === 'https') {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
}

module.exports = {
    DANGEROUS_EXTENSIONS,
    scanAttachments,
    scanMessage,
    recordCyberEvent,
    getCyberStats,
    sanitizeJsonObject,
    inspectHttpRequest,
    applySecurityHeaders
};
