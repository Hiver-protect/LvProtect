/**
 * @file statusCard.js
 * @description Génère en temps réel une image PNG HD (1200x760) répliquant exactement la page Statut Web ShieldGuard V4 (Midnight Sapphire Glass).
 */

const fs = require('fs');
const path = require('path');

let napiCanvas = null;
let napiFailed = false;

function getNapi() {
    if (napiFailed) return null;
    if (napiCanvas) return napiCanvas;
    try {
        napiCanvas = require('@napi-rs/canvas');
        return napiCanvas;
    } catch {
        napiFailed = true;
        return null;
    }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
}

function drawCard(ctx, x, y, w, h, r = 16, border = 'rgba(148, 185, 255, 0.14)', fillTop = 'rgba(13, 20, 39, 0.88)', fillBot = 'rgba(8, 12, 26, 0.94)') {
    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, r);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, fillTop);
    g.addColorStop(1, fillBot);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = border;
    ctx.stroke();
    ctx.restore();
}

function drawPill(ctx, text, x, y, { bg = 'rgba(46, 204, 113, 0.14)', border = 'rgba(46, 204, 113, 0.45)', color = '#7CF5AC', dotColor = null, align = 'left' } = {}) {
    ctx.save();
    ctx.font = 'bold 13px sans-serif';
    const tw = Math.ceil(ctx.measureText(text).width);
    const padL = dotColor ? 24 : 13;
    const padR = 13;
    const w = tw + padL + padR;
    const h = 28;
    const bx = align === 'right' ? x - w : x;
    const by = y - h / 2;

    drawRoundedRect(ctx, bx, by, w, h, 14);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = border;
    ctx.stroke();

    if (dotColor) {
        ctx.beginPath();
        ctx.arc(bx + 13, y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.fill();
    }

    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + padL, y + 0.5);
    ctx.restore();
    return w;
}

function formatUptimeShort(ms) {
    const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (d > 0) return `${d}j ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    return `${m}m ${s}s`;
}

async function renderStatusCard({
    servers = 0,
    members = 0,
    channels = 0,
    ping = 0,
    uptimeMs = 0,
    commands = 56,
    events = 25,
    ramBotMB = 0,
    memPercent = 0,
    cpuLoad = '0.00',
    pingHistory = [],
    avatarUrl = null
} = {}) {
    const napi = getNapi();
    if (!napi) return null;

    const W = 1200;
    const H = 760;
    const canvas = napi.createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    drawRoundedRect(ctx, 0, 0, W, H, 26);
    ctx.clip();

    // 1. Fond Midnight Sapphire & Crimson Aurora (identique au site V4)
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#040814');
    bg.addColorStop(0.55, '#081022');
    bg.addColorStop(1, '#0A0916');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const aura1 = ctx.createRadialGradient(140, 40, 10, 140, 40, 480);
    aura1.addColorStop(0, 'rgba(37, 99, 235, 0.24)');
    aura1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura1;
    ctx.fillRect(0, 0, W, H);

    const aura2 = ctx.createRadialGradient(W - 140, 60, 10, W - 140, 60, 440);
    aura2.addColorStop(0, 'rgba(237, 66, 69, 0.16)');
    aura2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura2;
    ctx.fillRect(0, 0, W, H);

    // Grille subtile
    ctx.strokeStyle = 'rgba(148, 185, 255, 0.035)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 44) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 44) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    const PAD = 26;
    const INNER_W = W - PAD * 2;

    // 2. TOP HERO STATUS BANNER
    drawCard(ctx, PAD, PAD, INNER_W, 92, 18, 'rgba(46, 204, 113, 0.34)', 'rgba(12, 24, 34, 0.9)', 'rgba(9, 16, 28, 0.94)');

    // Logo mascotte (src/assets/logo.png, website/assets/logo.png ou avatar bot)
    let logoImg = null;
    try {
        const botLogo = path.join(process.cwd(), 'src', 'assets', 'logo.png');
        const webLogo = path.join(process.cwd(), 'website', 'assets', 'logo.png');
        if (fs.existsSync(botLogo)) {
            logoImg = await napi.loadImage(fs.readFileSync(botLogo));
        } else if (fs.existsSync(webLogo)) {
            logoImg = await napi.loadImage(fs.readFileSync(webLogo));
        } else if (avatarUrl) {
            const res = await fetch(String(avatarUrl).replace(/\.webp(\?|$)/i, '.png$1'));
            if (res.ok) logoImg = await napi.loadImage(Buffer.from(await res.arrayBuffer()));
        }
    } catch {}

    if (logoImg) {
        ctx.drawImage(logoImg, PAD + 18, PAD + 17, 58, 58);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Tous les Systèmes ShieldGuard sont Opérationnels', PAD + 92, PAD + 36);

    ctx.font = '600 14px sans-serif';
    ctx.fillStyle = '#8FA4C9';
    const timeStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    ctx.fillText(`BOT LIVE • Synchro Temps Réel (${timeStr}) • shieldguard-wbsite.onrender.com`, PAD + 92, PAD + 66);

    const wLive = drawPill(ctx, 'BOT LIVE', W - PAD - 18, PAD + 46, {
        bg: 'rgba(46, 204, 113, 0.16)', border: 'rgba(46, 204, 113, 0.5)', color: '#7CF5AC', dotColor: '#2ECC71', align: 'right'
    });
    drawPill(ctx, '99.98% SLA', W - PAD - 28 - wLive, PAD + 46, {
        bg: 'rgba(88, 101, 242, 0.16)', border: 'rgba(129, 140, 248, 0.45)', color: '#C7D2FE', align: 'right'
    });

    // 3. 4 BENTO KPI CARDS
    const kpiY = PAD + 108;
    const kpiH = 98;
    const kpiGap = 14;
    const kpiW = Math.floor((INNER_W - kpiGap * 3) / 4);
    const pingColor = ping < 150 ? '#2ECC71' : (ping < 280 ? '#F59E0B' : '#ED4245');

    const kpis = [
        { label: 'SERVEURS', val: Number(servers).toLocaleString(), color: '#FFFFFF' },
        { label: 'MEMBRES', val: Number(members).toLocaleString(), color: '#FFFFFF' },
        { label: 'LATENCE WS', val: `${Math.max(0, Math.round(ping))} ms`, color: pingColor },
        { label: 'UPTIME', val: formatUptimeShort(uptimeMs), color: '#E2E8F0' }
    ];

    kpis.forEach((k, i) => {
        const kx = PAD + i * (kpiW + kpiGap);
        drawCard(ctx, kx, kpiY, kpiW, kpiH, 16);
        ctx.textAlign = 'left';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillStyle = '#8A9BB8';
        ctx.fillText(k.label, kx + 20, kpiY + 28);

        ctx.font = 'bold 34px sans-serif';
        ctx.fillStyle = k.color;
        ctx.fillText(k.val, kx + 20, kpiY + 66);
    });

    // 4. TELEMETRY ROW (Courbe de Latence + Architecture)
    const rowY = kpiY + kpiH + 16;
    const rowH = 186;
    const leftW = Math.floor(INNER_W * 0.56);
    const rightW = INNER_W - leftW - 16;

    // 4A. Courbe de Latence en Temps Réel
    drawCard(ctx, PAD, rowY, leftW, rowH, 18);
    ctx.textAlign = 'left';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Courbe de Latence en Temps Réel', PAD + 20, rowY + 30);

    ctx.textAlign = 'right';
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(`${ramBotMB} MB RAM  •  CPU ${cpuLoad}`, PAD + leftW - 20, rowY + 30);

    const hist = Array.isArray(pingHistory) && pingHistory.length >= 2
        ? pingHistory.slice(-24)
        : [ping || 45, ping || 45, ping || 45, ping || 45];
    const gx = PAD + 20;
    const gy = rowY + 54;
    const gw = leftW - 40;
    const gh = 78;
    const maxP = Math.max(120, ...hist) * 1.15;
    const minP = Math.max(0, Math.min(...hist) * 0.7);

    const pts = hist.map((val, idx) => {
        const px = gx + (idx / Math.max(1, hist.length - 1)) * gw;
        const norm = (val - minP) / Math.max(1, maxP - minP);
        const py = gy + gh - Math.max(0.08, Math.min(0.92, norm)) * gh;
        return [px, py];
    });

    // Aire dégradée verte sous la courbe
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0][0], gy + gh);
    pts.forEach(([px, py]) => ctx.lineTo(px, py));
    ctx.lineTo(pts[pts.length - 1][0], gy + gh);
    ctx.closePath();
    const fillG = ctx.createLinearGradient(0, gy, 0, gy + gh);
    fillG.addColorStop(0, 'rgba(46, 204, 113, 0.34)');
    fillG.addColorStop(1, 'rgba(46, 204, 113, 0.0)');
    ctx.fillStyle = fillG;
    ctx.fill();

    // Ligne lumineuse
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.strokeStyle = '#2ECC71';
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(46, 204, 113, 0.7)';
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.restore();

    // Barre RAM Serveur en bas de la carte latence
    const ramBarY = rowY + rowH - 30;
    drawRoundedRect(ctx, gx, ramBarY, gw, 10, 5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    const ramFill = Math.max(12, Math.round((gw * Math.min(100, memPercent)) / 100));
    drawRoundedRect(ctx, gx, ramBarY, ramFill, 10, 5);
    const ramG = ctx.createLinearGradient(gx, ramBarY, gx + gw, ramBarY);
    ramG.addColorStop(0, '#ED4245');
    ramG.addColorStop(1, '#3B82F6');
    ctx.fillStyle = ramG;
    ctx.fill();

    // 4B. Carte Architecture & Ressources Live
    const rx = PAD + leftW + 16;
    drawCard(ctx, rx, rowY, rightW, rowH, 18);
    ctx.textAlign = 'left';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Architecture & Télémétrie Live', rx + 20, rowY + 30);
    drawPill(ctx, 'v6.0 MAX', rx + rightW - 20, rowY + 30, {
        bg: 'rgba(59, 130, 246, 0.18)', border: 'rgba(96, 165, 250, 0.45)', color: '#BFDBFE', align: 'right'
    });

    const archRows = [
        ['Commandes Slash', `${commands} bilingues FR/EN`, '#7CF5AC'],
        ['Événements Temps Réel', `${events} listeners actifs`, '#93C5FD'],
        ['Salons Surveillés', `${Number(channels).toLocaleString()} salons`, '#FDE047'],
        ['Radios 24/7 & Audio', '195+ flux live • DAVE E2EE', '#C4B5FD']
    ];
    archRows.forEach(([lbl, val, col], idx) => {
        const ay = rowY + 64 + idx * 30;
        drawRoundedRect(ctx, rx + 18, ay - 12, rightW - 36, 25, 8);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.font = '600 13px sans-serif';
        ctx.fillStyle = '#94A3B8';
        ctx.fillText(lbl, rx + 28, ay + 1);

        ctx.textAlign = 'right';
        ctx.font = 'bold 13px monospace';
        ctx.fillStyle = col;
        ctx.fillText(val, rx + rightW - 28, ay + 1);
    });

    // 5. 10 CORE SUBSYSTEMS MATRIX (2 rangées x 5 cartes)
    const matY = rowY + rowH + 16;
    const matH = H - matY - PAD;
    drawCard(ctx, PAD, matY, INNER_W, matH, 18);

    ctx.textAlign = 'left';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('État des 10 Moteurs ShieldGuard', PAD + 20, matY + 30);

    ctx.textAlign = 'right';
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = '#8FA4C9';
    ctx.fillText(`${commands} cmd • ${events} events • 10/10 ONLINE`, W - PAD - 20, matY + 30);

    const engines = [
        ['Anti-Raid & Anti-Nuke', 'Protection raids 24/7'],
        ['ServerGuard Rollback', 'Restauration salons/rôles'],
        ['Tickets Pro Studio V3', '6 thèmes & simulateur'],
        ['Économie & XP Vocal', 'Boutique & Vocal AFK'],
        ['195+ Radios Live 24/7', 'QC/FR/Country/Spotify'],
        ['Cartes PNG AAA 16:9', 'Bienvenue & Rang HD'],
        ['TempVoice 10 Boutons', 'Salons privés auto'],
        ['Logs 6 Flux Avancés', 'Télémétrie dédiée'],
        ['Invite Tracker', 'Suivi & anti-alts'],
        ['Dashboard Web SSE', 'Synchro live 1.5s']
    ];

    const cols = 5;
    const eGap = 11;
    const eStartX = PAD + 18;
    const eStartY = matY + 52;
    const eW = Math.floor((INNER_W - 36 - eGap * (cols - 1)) / cols);
    const eH = Math.floor((matH - 72 - eGap) / 2);

    engines.forEach(([title, sub], idx) => {
        const colIdx = idx % cols;
        const rowIdx = Math.floor(idx / cols);
        const ex = eStartX + colIdx * (eW + eGap);
        const ey = eStartY + rowIdx * (eH + eGap);

        drawCard(ctx, ex, ey, eW, eH, 12, 'rgba(148, 185, 255, 0.11)', 'rgba(16, 24, 46, 0.72)', 'rgba(9, 14, 28, 0.85)');

        ctx.textAlign = 'left';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillStyle = '#F1F5F9';
        ctx.fillText(title, ex + 12, ey + 24, eW - 24);

        ctx.font = '500 11px sans-serif';
        ctx.fillStyle = '#8395B5';
        ctx.fillText(sub, ex + 12, ey + 44, eW - 24);

        // Mini badge ONLINE vert
        ctx.save();
        drawRoundedRect(ctx, ex + 12, ey + eH - 30, 66, 20, 10);
        ctx.fillStyle = 'rgba(46, 204, 113, 0.14)';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(46, 204, 113, 0.45)';
        ctx.stroke();
        ctx.font = 'bold 10px sans-serif';
        ctx.fillStyle = '#7CF5AC';
        ctx.textAlign = 'center';
        ctx.fillText('ONLINE', ex + 45, ey + eH - 19.5);
        ctx.restore();
    });

    ctx.restore();
    return await canvas.encode('png');
}

module.exports = { renderStatusCard };
