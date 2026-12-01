/**
 * @file welcomeCard.js
 * @description Générateur de cartes graphiques PNG 16:9 personnalisables (Bienvenue & Départ) style Discord pro.
 * Charge captcha-canvas paresseusement pour éviter tout crash si skia.node (binaire natif) est incompatible sur l'hôte.
 */

let captchaLib = null;
let captchaLoadFailed = false;

function getCaptchaLib() {
    if (captchaLoadFailed) return null;
    if (captchaLib) return captchaLib;
    try {
        captchaLib = require('captcha-canvas');
        return captchaLib;
    } catch (e) {
        captchaLoadFailed = true;
        console.warn('[WELCOME-CARD] captcha-canvas indisponible sur cet OS (fallback Embed HD actif):', e.message);
        return null;
    }
}

const CARD_THEMES = {
    aurora:   ['#0F2027', '#203A43', '#2C5364'],
    crimson:  ['#2A0812', '#7B1E2B', '#181028'],
    cyber:    ['#0F172A', '#312E81', '#1E3A8A'],
    sunset:   ['#2D142C', '#801336', '#C72C41'],
    emerald:  ['#06281E', '#0F5132', '#134E4A'],
    midnight: ['#0B0D14', '#161B2E', '#0F172A']
};

function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

function drawCoverImage(ctx, img, w, h) {
    const imgRatio = img.width / img.height;
    const canvasRatio = w / h;
    let dw = w, dh = h, dx = 0, dy = 0;
    if (imgRatio > canvasRatio) {
        dh = h;
        dw = h * imgRatio;
        dx = (w - dw) / 2;
    } else {
        dw = w;
        dh = w / imgRatio;
        dy = (h - dh) / 2;
    }
    ctx.drawImage(img, dx, dy, dw, dh);
}

const DEFAULT_CLOUD_BG = {
    aurora:   'https://images.unsplash.com/photo-1483347756197-71ef80e95f73?auto=format&fit=crop&w=1024&q=80',
    crimson:  'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1024&q=80',
    cyber:    'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1024&q=80',
    sunset:   'https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?auto=format&fit=crop&w=1024&q=80',
    emerald:  'https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=1024&q=80',
    midnight: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1024&q=80'
};

async function renderCloudWelcomeCard({ username, title, subtitle, avatarUrl, backgroundUrl, backgroundTheme }) {
    try {
        const bg = (backgroundUrl && /^https?:\/\//i.test(String(backgroundUrl).trim()))
            ? String(backgroundUrl).trim()
            : (DEFAULT_CLOUD_BG[backgroundTheme] || DEFAULT_CLOUD_BG.aurora);
        const av = (avatarUrl && /^https?:\/\//i.test(String(avatarUrl).trim()))
            ? String(avatarUrl).trim().replace(/\.webp(\?|$)/i, '.png$1')
            : 'https://cdn.discordapp.com/embed/avatars/0.png';
        const t1 = String(title || 'BIENVENUE').trim().slice(0, 28).toUpperCase();
        const t2 = String(username || 'MEMBRE').trim().slice(0, 28).toUpperCase();
        const t3 = String(subtitle || '').trim().slice(0, 50) || 'ShieldGuard';

        const url = `https://api.popcat.xyz/welcomecard?background=${encodeURIComponent(bg)}&text1=${encodeURIComponent(t1)}&text2=${encodeURIComponent(t2)}&text3=${encodeURIComponent(t3)}&avatar=${encodeURIComponent(av)}`;
        const res = await fetch(url);
        if (!res.ok) return null;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('image')) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        return buf.length > 2000 ? buf : null;
    } catch {
        return null;
    }
}

async function renderWelcomeCard({
    username = 'Membre',
    title = 'BIENVENUE',
    subtitle = '',
    avatarUrl = null,
    backgroundUrl = '',
    backgroundTheme = 'aurora',
    accentColor = '#FFFFFF',
    titleColor = '#FFFFFF',
    cardStyle = 'classic',
    overlayOpacity = 42
} = {}) {
    const lib = getCaptchaLib();
    if (!lib) {
        return await renderCloudWelcomeCard({ username, title, subtitle, avatarUrl, backgroundUrl, backgroundTheme });
    }
    const { Captcha, resolveImage } = lib;

    const W = 1024;
    const H = 450;
    const cap = new Captcha(W, H);
    const ctx = cap._ctx;

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    drawRoundedRect(ctx, 0, 0, W, H, 28);
    ctx.clip();

    // 1. Fond : image personnalisée (URL ou DataURL) ou dégradé thématique
    let bgDrawn = false;
    const rawBg = String(backgroundUrl || '').trim();
    if (rawBg && (/^https?:\/\//i.test(rawBg) || /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(rawBg))) {
        try {
            const bgSource = rawBg.startsWith('data:image/')
                ? Buffer.from(rawBg.split(',')[1], 'base64')
                : rawBg;
            const bgImg = await resolveImage(bgSource);
            drawCoverImage(ctx, bgImg, W, H);
            bgDrawn = true;
        } catch { /* fallback to theme gradient */ }
    }

    if (!bgDrawn) {
        const stops = CARD_THEMES[backgroundTheme] || CARD_THEMES.aurora;
        const grad = ctx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, stops[0]);
        grad.addColorStop(0.55, stops[1]);
        grad.addColorStop(1, stops[2]);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        // Halo lumineux discret
        const rad = ctx.createRadialGradient(W * 0.5, H * 0.36, 20, W * 0.5, H * 0.36, 420);
        rad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
        rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, W, H);
    }

    // 2. Voile d'assombrissement + style de cadre (classic / glass / neon)
    const alpha = Math.max(0, Math.min(85, Number(overlayOpacity ?? 42))) / 100;
    const ov = ctx.createLinearGradient(0, 0, 0, H);
    ov.addColorStop(0, `rgba(8, 10, 16, ${Math.max(0.12, alpha * 0.55)})`);
    ov.addColorStop(1, `rgba(8, 10, 16, ${Math.min(0.88, alpha + 0.22)})`);
    ctx.fillStyle = ov;
    ctx.fillRect(0, 0, W, H);

    const safeAccent = /^#[0-9A-Fa-f]{6}$/.test(accentColor || '') ? accentColor : '#FFFFFF';
    const safeTitleColor = /^#[0-9A-Fa-f]{6}$/.test(titleColor || '') ? titleColor : '#FFFFFF';

    if (cardStyle === 'glass') {
        ctx.save();
        drawRoundedRect(ctx, 28, 24, W - 56, H - 48, 22);
        ctx.fillStyle = 'rgba(12, 15, 24, 0.42)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.stroke();
        ctx.restore();
    } else if (cardStyle === 'neon') {
        ctx.save();
        drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 22);
        ctx.lineWidth = 4;
        ctx.strokeStyle = safeAccent;
        ctx.shadowColor = safeAccent;
        ctx.shadowBlur = 22;
        ctx.stroke();
        ctx.restore();
    }

    // 3. Avatar circulaire centré avec anneau net
    const cx = W / 2;
    const cy = 166;
    const r = 92;

    ctx.save();
    ctx.shadowColor = cardStyle === 'neon' ? safeAccent : 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
    ctx.fillStyle = safeAccent;
    ctx.fill();
    ctx.restore();

    if (avatarUrl) {
        try {
            const avImg = await resolveImage(avatarUrl);
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(avImg, cx - r, cy - r, r * 2, r * 2);
            ctx.restore();
        } catch {
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fillStyle = '#1E2235';
            ctx.fill();
        }
    }

    // 4. Titre principal (ex: BIENVENUE / AU REVOIR)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;

    const cleanTitle = String(title || 'BIENVENUE').trim().slice(0, 28).toUpperCase();
    ctx.fillStyle = safeTitleColor;
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText(cleanTitle, cx, 314);

    // 5. Pseudo du membre
    const cleanUser = String(username || 'MEMBRE').trim().slice(0, 28).toUpperCase();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(cleanUser, cx, 366);

    // 6. Sous-titre optionnel (ex: Membre #125)
    if (subtitle && String(subtitle).trim()) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.font = '600 20px sans-serif';
        ctx.fillText(String(subtitle).trim().slice(0, 60), cx, 408);
    }

    ctx.restore();
    return await cap.png;
}

module.exports = { renderWelcomeCard, CARD_THEMES };
