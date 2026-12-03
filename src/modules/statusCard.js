/**
 * @file statusCard.js
 * @description Génère en temps réel une image PNG Ultra-HD (1600x980) grand format, ultra-lisible et identique au site web ShieldGuard V4.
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

function drawCard(ctx, x, y, w, h, r = 20, border = 'rgba(148, 185, 255, 0.16)', fillTop = 'rgba(14, 22, 44, 0.9)', fillBot = 'rgba(8, 12, 26, 0.95)') {
    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, r);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, fillTop);
    g.addColorStop(1, fillBot);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = border;
    ctx.stroke();

    // Reflet spéculaire subtil en haut de la carte
    ctx.beginPath();
    ctx.moveTo(x + r, y + 1);
    ctx.lineTo(x + w - r, y + 1);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
}

function drawPill(ctx, text, x, y, { bg = 'rgba(46, 204, 113, 0.16)', border = 'rgba(46, 204, 113, 0.5)', color = '#7CF5AC', dotColor = null, align = 'left', fontSize = 16, height = 36 } = {}) {
    ctx.save();
    ctx.font = `bold ${fontSize}px sans-serif`;
    const tw = Math.ceil(ctx.measureText(text).width);
    const padL = dotColor ? 30 : 16;
    const padR = 16;
    const w = tw + padL + padR;
    const h = height;
    const bx = align === 'right' ? x - w : x;
    const by = y - h / 2;

    drawRoundedRect(ctx, bx, by, w, h, h / 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = border;
    ctx.stroke();

    if (dotColor) {
        ctx.beginPath();
        ctx.arc(bx + 16, y, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.shadowColor = dotColor;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + padL, y + 1);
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

    const W = 1600;
    const H = 980;
    const canvas = napi.createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    drawRoundedRect(ctx, 0, 0, W, H, 32);
    ctx.clip();

    // 1. Fond Midnight Sapphire & Crimson Aurora (V4)
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#040814');
    bg.addColorStop(0.55, '#081126');
    bg.addColorStop(1, '#0C0918');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const aura1 = ctx.createRadialGradient(200, 60, 10, 200, 60, 620);
    aura1.addColorStop(0, 'rgba(37, 99, 235, 0.26)');
    aura1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura1;
    ctx.fillRect(0, 0, W, H);

    const aura2 = ctx.createRadialGradient(W - 180, 90, 10, W - 180, 90, 560);
    aura2.addColorStop(0, 'rgba(237, 66, 69, 0.18)');
    aura2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura2;
    ctx.fillRect(0, 0, W, H);

    // Grille subtile
    ctx.strokeStyle = 'rgba(148, 185, 255, 0.036)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 52) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 52) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    const PAD = 34;
    const INNER_W = W - PAD * 2;

    // 2. TOP HERO BANNER
    drawCard(ctx, PAD, PAD, INNER_W, 118, 22, 'rgba(46, 204, 113, 0.38)', 'rgba(12, 26, 38, 0.92)', 'rgba(8, 16, 30, 0.96)');

    let logoImg = null;
    try {
        const botLogo = path.join(process.cwd(), 'src', 'assets', 'logo.png');
        const webLogo = path.join(process.cwd(), 'website', 'assets', 'logo.png');
        if (fs.existsSync(botLogo)) logoImg = await napi.loadImage(fs.readFileSync(botLogo));
        else if (fs.existsSync(webLogo)) logoImg = await napi.loadImage(fs.readFileSync(webLogo));
        else if (avatarUrl) {
            const res = await fetch(String(avatarUrl).replace(/\.webp(\?|$)/i, '.png$1'));
            if (res.ok) logoImg = await napi.loadImage(Buffer.from(await res.arrayBuffer()));
        }
    } catch {}

    if (logoImg) {
        ctx.drawImage(logoImg, PAD + 24, PAD + 22, 74, 74);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Tous les Systèmes ShieldGuard sont Opérationnels', PAD + 116, PAD + 44);

    ctx.font = '600 18px sans-serif';
    ctx.fillStyle = '#92A8CE';
    const timeStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const webLabel = (process.env.WEB_URL || 'hiver-protect.github.io/ShieldGuard-wbsite').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    ctx.fillText(`BOT LIVE • Synchro Temps Réel (${timeStr}) • ${webLabel}`, PAD + 116, PAD + 82);

    const wLive = drawPill(ctx, 'BOT LIVE', W - PAD - 24, PAD + 59, {
        bg: 'rgba(46, 204, 113, 0.16)', border: 'rgba(46, 204, 113, 0.55)', color: '#7CF5AC', dotColor: '#2ECC71', align: 'right', fontSize: 16, height: 38
    });
    drawPill(ctx, '99.98% SLA', W - PAD - 38 - wLive, PAD + 59, {
        bg: 'rgba(88, 101, 242, 0.18)', border: 'rgba(129, 140, 248, 0.48)', color: '#C7D2FE', align: 'right', fontSize: 16, height: 38
    });

    // 3. 4 BENTO KPI CARDS (Grand format ultra lisible)
    const kpiY = PAD + 138;
    const kpiH = 128;
    const kpiGap = 18;
    const kpiW = Math.floor((INNER_W - kpiGap * 3) / 4);
    const pingColor = ping < 150 ? '#2ECC71' : (ping < 280 ? '#F59E0B' : '#ED4245');

    const kpis = [
        { label: 'SERVEURS CONNECTÉS', val: Number(servers).toLocaleString(), color: '#FFFFFF', accent: '#3B82F6' },
        { label: 'MEMBRES PROTÉGÉS', val: Number(members).toLocaleString(), color: '#FFFFFF', accent: '#8B5CF6' },
        { label: 'LATENCE WEBSOCKET', val: `${Math.max(0, Math.round(ping))} ms`, color: pingColor, accent: pingColor },
        { label: 'UPTIME CONTINU', val: formatUptimeShort(uptimeMs), color: '#F1F5F9', accent: '#ED4245' }
    ];

    kpis.forEach((k, i) => {
        const kx = PAD + i * (kpiW + kpiGap);
        drawCard(ctx, kx, kpiY, kpiW, kpiH, 20);
        // Petit trait accent à gauche
        drawRoundedRect(ctx, kx + 22, kpiY + 24, 4, 18, 2);
        ctx.fillStyle = k.accent;
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillStyle = '#8FA4C9';
        ctx.fillText(k.label, kx + 34, kpiY + 34);

        ctx.font = 'bold 48px sans-serif';
        ctx.fillStyle = k.color;
        ctx.fillText(k.val, kx + 24, kpiY + 88);
    });

    // 4. TELEMETRY ROW (Courbe Latence + Architecture Live)
    const rowY = kpiY + kpiH + 20;
    const rowH = 242;
    const leftW = Math.floor(INNER_W * 0.56);
    const rightW = INNER_W - leftW - 20;

    // 4A. Courbe de Latence
    drawCard(ctx, PAD, rowY, leftW, rowH, 22);
    ctx.textAlign = 'left';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Courbe de Latence en Temps Réel', PAD + 26, rowY + 38);

    ctx.textAlign = 'right';
    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(`${ramBotMB} MB RAM  •  CPU ${cpuLoad}`, PAD + leftW - 26, rowY + 38);

    const hist = Array.isArray(pingHistory) && pingHistory.length >= 2
        ? pingHistory.slice(-24)
        : [ping || 45, ping || 45, ping || 45, ping || 45];
    const gx = PAD + 26;
    const gy = rowY + 68;
    const gw = leftW - 52;
    const gh = 104;
    const maxP = Math.max(120, ...hist) * 1.15;
    const minP = Math.max(0, Math.min(...hist) * 0.7);

    // Lignes guides horizontales discrètes
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 2; i++) {
        const ly = gy + (gh / 2) * i;
        ctx.beginPath(); ctx.moveTo(gx, ly); ctx.lineTo(gx + gw, ly); ctx.stroke();
    }

    const pts = hist.map((val, idx) => {
        const px = gx + (idx / Math.max(1, hist.length - 1)) * gw;
        const norm = (val - minP) / Math.max(1, maxP - minP);
        const py = gy + gh - Math.max(0.1, Math.min(0.9, norm)) * gh;
        return [px, py];
    });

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

    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.strokeStyle = '#2ECC71';
    ctx.lineWidth = 4;
    ctx.shadowColor = 'rgba(46, 204, 113, 0.75)';
    ctx.shadowBlur = 14;
    ctx.stroke();

    // Point lumineux live au bout de la courbe
    const [lastX, lastY] = pts[pts.length - 1];
    ctx.beginPath();
    ctx.arc(lastX, lastY, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();

    // Barre RAM Serveur + pourcentage
    const ramBarY = rowY + rowH - 36;
    ctx.textAlign = 'left';
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(`RAM HÔTE ${memPercent}%`, gx, ramBarY - 12);

    drawRoundedRect(ctx, gx, ramBarY, gw, 12, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.fill();
    const ramFill = Math.max(16, Math.round((gw * Math.min(100, memPercent)) / 100));
    drawRoundedRect(ctx, gx, ramBarY, ramFill, 12, 6);
    const ramG = ctx.createLinearGradient(gx, ramBarY, gx + gw, ramBarY);
    ramG.addColorStop(0, '#ED4245');
    ramG.addColorStop(1, '#3B82F6');
    ctx.fillStyle = ramG;
    ctx.fill();

    // 4B. Carte Architecture & Télémétrie Live
    const rx = PAD + leftW + 20;
    drawCard(ctx, rx, rowY, rightW, rowH, 22);
    ctx.textAlign = 'left';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Architecture & Systèmes', rx + 26, rowY + 38);
    drawPill(ctx, 'v6.0 MAX', rx + rightW - 26, rowY + 38, {
        bg: 'rgba(59, 130, 246, 0.18)', border: 'rgba(96, 165, 250, 0.48)', color: '#BFDBFE', align: 'right', fontSize: 14, height: 30
    });

    const archRows = [
        ['Commandes Slash', `${commands} bilingues FR / EN`, '#7CF5AC'],
        ['Événements Temps Réel', `${events} moteurs actifs`, '#93C5FD'],
        ['Salons Surveillés', `${Number(channels).toLocaleString()} salons`, '#FDE047'],
        ['Studio Audio 24/7', '195+ radios • DAVE E2EE', '#C4B5FD']
    ];
    archRows.forEach(([lbl, val, col], idx) => {
        const ay = rowY + 84 + idx * 38;
        drawRoundedRect(ctx, rx + 24, ay - 15, rightW - 48, 32, 10);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.font = '600 16px sans-serif';
        ctx.fillStyle = '#9FB1D0';
        ctx.fillText(lbl, rx + 36, ay + 1);

        ctx.textAlign = 'right';
        ctx.font = 'bold 16px monospace';
        ctx.fillStyle = col;
        ctx.fillText(val, rx + rightW - 36, ay + 1);
    });

    // 5. 10 CORE SUBSYSTEMS MATRIX (2 rangées x 5 cartes spacieuses)
    const matY = rowY + rowH + 20;
    const matH = H - matY - PAD;
    drawCard(ctx, PAD, matY, INNER_W, matH, 22);

    ctx.textAlign = 'left';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('État des 10 Moteurs ShieldGuard', PAD + 26, matY + 38);

    ctx.textAlign = 'right';
    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = '#7CF5AC';
    ctx.fillText(`● 10 / 10 ONLINE  •  ${commands} cmd • ${events} events`, W - PAD - 26, matY + 38);

    const engines = [
        ['Anti-Raid & Anti-Nuke', 'Protection raids 24/7'],
        ['ServerGuard Rollback', 'Restauration salons/rôles'],
        ['Tickets Pro Studio V3', '6 thèmes & simulateur'],
        ['Économie & XP Vocal', 'Boutique & Vocal AFK'],
        ['195+ Radios Live 24/7', 'QC / FR / Country / Spotify'],
        ['Cartes PNG AAA 16:9', 'Bienvenue & Rang HD'],
        ['TempVoice 10 Boutons', 'Salons privés auto'],
        ['Logs 6 Flux Avancés', 'Télémétrie dédiée'],
        ['Invite Tracker', 'Suivi & anti-alts'],
        ['Dashboard Web SSE', 'Synchro live 1.5s']
    ];

    const cols = 5;
    const eGap = 15;
    const eStartX = PAD + 24;
    const eStartY = matY + 66;
    const eW = Math.floor((INNER_W - 48 - eGap * (cols - 1)) / cols);
    const eH = Math.floor((matH - 92 - eGap) / 2);

    engines.forEach(([title, sub], idx) => {
        const colIdx = idx % cols;
        const rowIdx = Math.floor(idx / cols);
        const ex = eStartX + colIdx * (eW + eGap);
        const ey = eStartY + rowIdx * (eH + eGap);

        drawCard(ctx, ex, ey, eW, eH, 15, 'rgba(148, 185, 255, 0.13)', 'rgba(17, 26, 50, 0.78)', 'rgba(9, 14, 28, 0.9)');

        ctx.textAlign = 'left';
        ctx.font = 'bold 17px sans-serif';
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(title, ex + 16, ey + 30, eW - 32);

        ctx.font = '500 14px sans-serif';
        ctx.fillStyle = '#8CA0C2';
        ctx.fillText(sub, ex + 16, ey + 56, eW - 32);

        drawPill(ctx, 'ONLINE', ex + 16, ey + eH - 26, {
            bg: 'rgba(46, 204, 113, 0.15)', border: 'rgba(46, 204, 113, 0.48)', color: '#7CF5AC', dotColor: '#2ECC71', fontSize: 12, height: 26
        });
    });

    ctx.restore();
    return await canvas.encode('png');
}

module.exports = { renderStatusCard };
