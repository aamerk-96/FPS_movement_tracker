// ── State ──────────────────────────────────────────────
const canvas  = document.getElementById('timeline');
const ctx     = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const pauseBtn = document.getElementById('pauseBtn');

let isPaused   = false;
let startTime  = Date.now();
let elapsedAtPause = 0;

const VISIBLE_DURATION = 5000; // 5 s window

// Colors matching the reference overlay
const C = {
    aBar:   '#e8713a',
    dBar:   '#4a90d9',
    click:  '#e74c3c',
    grid:   'rgba(255,255,255,0.10)',
    text:   '#888',
    label:  '#ccc',
    labelBg:'rgba(40,40,48,0.85)',
};

// Input state
const held = { A: false, D: false };

// Completed key-hold bars  { start, end }
const bars = { A: [], D: [] };

// Bar currently being held (null when key is up)
const liveBar = { A: null, D: null };

// Click events  { time, heldA, heldD, msIntoHold }
const clicks = [];

// Gap / overlap labels  { time (midpoint), ms, row ('A'|'D'|'mid') }
const gapLabels = [];

// ── Helpers ────────────────────────────────────────────
function elapsed() {
    return isPaused ? elapsedAtPause : Date.now() - startTime;
}

function togglePause() {
    isPaused = !isPaused;
    if (isPaused) {
        elapsedAtPause = Date.now() - startTime;
        pauseBtn.textContent = '▶';
    } else {
        startTime = Date.now() - elapsedAtPause;
        pauseBtn.textContent = '⏸';
    }
}

function resetAll() {
    startTime = Date.now();
    elapsedAtPause = 0;
    isPaused = false;
    pauseBtn.textContent = '⏸';
    held.A = held.D = false;
    bars.A.length = bars.D.length = 0;
    liveBar.A = liveBar.D = null;
    clicks.length = 0;
    gapLabels.length = 0;
}

// ── Input handling (global hooks via main process) ─────
window.api.onInputEvent((ev) => {
    if (isPaused) return;
    const t = elapsed();

    if (ev.type === 'keydown') {
        const key = ev.key;                     // 'A' or 'D'
        if (held[key]) return;                   // ignore repeat
        held[key] = true;
        liveBar[key] = { start: t, end: null };

        // Compute gap / overlap from opposite key
        const opp = key === 'A' ? 'D' : 'A';
        const oppBars = bars[opp];
        if (oppBars.length > 0) {
            const last = oppBars[oppBars.length - 1];
            if (last.end !== null) {
                const gap = t - last.end;
                if (gap > 0 && gap < 800) {
                    gapLabels.push({ time: last.end + gap / 2, ms: gap });
                }
            }
        }
        // Overlap: opposite key still held
        if (held[opp] && liveBar[opp]) {
            // We'll measure overlap when one key releases
        }
    }

    if (ev.type === 'keyup') {
        const key = ev.key;
        if (!held[key]) return;
        held[key] = false;
        if (liveBar[key]) {
            liveBar[key].end = t;
            bars[key].push(liveBar[key]);
            liveBar[key] = null;
        }
    }

    if (ev.type === 'click') {
        const heldA = held.A;
        const heldD = held.D;
        let msIntoHold = null;

        // If a key is held, compute how many ms into that hold the click happened
        if (heldA && liveBar.A) {
            msIntoHold = Math.round(t - liveBar.A.start);
        } else if (heldD && liveBar.D) {
            msIntoHold = Math.round(t - liveBar.D.start);
        }

        clicks.push({ time: t, heldA, heldD, msIntoHold });
    }
});

// ── Controls ───────────────────────────────────────────
pauseBtn.addEventListener('click', togglePause);
document.getElementById('resetBtn').addEventListener('click', resetAll);
document.getElementById('minimizeBtn').addEventListener('click', () => window.api.minimizeWindow());
document.getElementById('closeBtn').addEventListener('click', () => window.api.closeWindow());

document.addEventListener('keydown', (e) => {
    if (e.key === 'p' || e.key === 'P') togglePause();
    if (e.key === 'r' || e.key === 'R') resetAll();
});

// ── Drawing ────────────────────────────────────────────
function draw() {
    const now = elapsed();
    const dpr = window.devicePixelRatio || 1;

    canvas.width  = canvas.clientWidth  * dpr;
    canvas.height = canvas.clientHeight * dpr;
    ctx.scale(dpr, dpr);

    const W = canvas.clientWidth;
    const H = canvas.clientHeight;

    // Layout constants
    const padL    = 28;          // left padding for row labels
    const padR    = 10;
    const padBot  = 20;          // space for time axis
    const graphW  = W - padL - padR;
    const rowGap  = 6;
    const rowH    = (H - padBot - rowGap) / 2;
    const aY      = 0;
    const dY      = rowH + rowGap;
    const barPad  = 6;
    const barH    = rowH - barPad * 2;

    // Visible time window
    let viewEnd   = now;
    let viewStart = viewEnd - VISIBLE_DURATION;
    if (viewStart < 0) { viewStart = 0; viewEnd = VISIBLE_DURATION; }

    const timeToX = (t) => padL + ((t - viewStart) / (viewEnd - viewStart)) * graphW;

    // Clear
    ctx.clearRect(0, 0, W, H);

    // ── Grid lines (every second) ──
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    const secStart = Math.ceil(viewStart / 1000);
    const secEnd   = Math.floor(viewEnd / 1000);
    for (let s = secStart; s <= secEnd; s++) {
        const x = timeToX(s * 1000);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H - padBot);
        ctx.stroke();
    }

    // ── Time axis labels ──
    ctx.fillStyle = C.text;
    ctx.font = '11px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    for (let s = secStart; s <= secEnd; s++) {
        ctx.fillText(`${s}s`, timeToX(s * 1000), H - 5);
    }
    ctx.textAlign = 'left';

    // ── Row labels ──
    ctx.fillStyle = '#999';
    ctx.font = 'bold 13px Segoe UI, sans-serif';
    ctx.fillText('A', 8, aY + rowH / 2 + 5);
    ctx.fillText('D', 8, dY + rowH / 2 + 5);

    // ── Draw bars ──
    function drawKeyBars(allBars, live, y, color) {
        const combined = [...allBars];
        if (live) combined.push({ start: live.start, end: now });

        for (const bar of combined) {
            let x1 = timeToX(bar.start);
            let x2 = timeToX(bar.end ?? now);
            if (x2 < padL || x1 > padL + graphW) continue;
            x1 = Math.max(x1, padL);
            x2 = Math.min(x2, padL + graphW);

            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.roundRect(x1, y + barPad, x2 - x1, barH, 4);
            ctx.fill();
        }
    }

    drawKeyBars(bars.A, liveBar.A, aY, C.aBar);
    drawKeyBars(bars.D, liveBar.D, dY, C.dBar);

    // ── Draw clicks ──
    for (const click of clicks) {
        const x = timeToX(click.time);
        if (x < padL || x > padL + graphW) continue;

        const inA = click.heldA;
        const inD = click.heldD;
        const insideBar = inA || inD;

        // Position: inside the active bar row, or centered between rows if no key held
        let dotY;
        if (inA && !inD)      dotY = aY + rowH / 2;
        else if (inD && !inA) dotY = dY + rowH / 2;
        else if (inA && inD)  dotY = aY + rowH / 2;
        else                  dotY = rowH + rowGap / 2;  // between A and D rows

        // Red inside bars, white in counter-strafe deadzone
        const dotColor  = insideBar ? C.click   : '#ffffff';
        const ringColor = insideBar ? 'rgba(231,76,60,0.25)' : 'rgba(255,255,255,0.18)';

        // Outer ring
        ctx.beginPath();
        ctx.arc(x, dotY, 8, 0, Math.PI * 2);
        ctx.fillStyle = ringColor;
        ctx.fill();

        // Inner dot
        ctx.beginPath();
        ctx.arc(x, dotY, 5, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.fill();
        ctx.strokeStyle = insideBar ? '#fff' : 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // ms-into-hold label for red dots (shot while key held)
        if (insideBar && click.msIntoHold !== null) {
            const msLabel = `${click.msIntoHold}ms`;
            ctx.font = '9px Segoe UI, sans-serif';
            ctx.textAlign = 'center';
            const tw = ctx.measureText(msLabel).width;

            ctx.fillStyle = C.labelBg;
            ctx.beginPath();
            ctx.roundRect(x - tw / 2 - 4, dotY - 20, tw + 8, 14, 3);
            ctx.fill();

            ctx.fillStyle = '#fff';
            ctx.fillText(msLabel, x, dotY - 10);
            ctx.textAlign = 'left';
        }
    }

    // ── Gap labels ──
    ctx.font = '10px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    for (const g of gapLabels) {
        const x = timeToX(g.time);
        if (x < padL || x > padL + graphW) continue;

        const label = `${Math.round(g.ms)}ms`;
        const tw = ctx.measureText(label).width;
        const lx = x - tw / 2 - 5;
        const ly = rowH - 2;  // between A and D rows

        ctx.fillStyle = C.labelBg;
        ctx.beginPath();
        ctx.roundRect(lx, ly - 10, tw + 10, 15, 3);
        ctx.fill();

        ctx.fillStyle = C.label;
        ctx.fillText(label, x, ly + 1);
    }
    ctx.textAlign = 'left';

    // ── Status text ──
    const sec = (now / 1000).toFixed(2);
    statusEl.textContent = isPaused
        ? `Paused – ${sec}s`
        : `Recording – ${sec}s`;

    requestAnimationFrame(draw);
}

requestAnimationFrame(draw);