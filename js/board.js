// Board drawing and naming, shared by every view. Moved unchanged from index.html.
// Canvas units are millimetres with y up and the origin at the bullseye.
var Board = (function () {
const D = window.Darts, VIEW = D.VIEW;

// ---------- Names ----------
function short(g) { return g.ring === 'M' ? 'Miss' : g.ring === 'DB' ? 'Bull' : g.ring === 'SB' ? '25' : g.ring === 'S' ? String(g.n) : g.ring + g.n; }
function place(x, y) {
  const g = D.region(x, y), r = Math.hypot(x, y);
  if (g.ring === 'M') return { name: 'Off the board', g };
  if (g.ring === 'DB') return { name: 'Bullseye', g };
  if (g.ring === 'SB') return { name: 'Outer bull', g };
  const phi = (((Math.PI / 2 + Math.PI / 20 - Math.atan2(y, x)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const idx = Math.floor(phi / (Math.PI / 10)) % 20, f = phi / (Math.PI / 10) - idx;
  const nb = f < 0.22 ? D.ORDER[(idx + 19) % 20] : f > 0.78 ? D.ORDER[(idx + 1) % 20] : 0;
  let name = g.ring === 'T' ? 'Treble ' + g.n : g.ring === 'D' ? 'Double ' + g.n : (r < D.R3 ? 'Inner single ' : 'Outer single ') + g.n;
  let near = nb ? 'toward the ' + nb : '';
  if (g.ring === 'S' && r < 40) near = 'close to the bull';
  return { name, near, g };
}

// ---------- Drawing ----------
const LUT = (() => {
  const stops = [[0, [22, 12, 16]], [0.28, [96, 14, 28]], [0.52, [200, 40, 30]], [0.72, [240, 135, 28]], [0.88, [255, 214, 74]], [1, [255, 251, 234]]];
  const out = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255; let k = 0; while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, c0] = stops[k], [t1, c1] = stops[k + 1], u = (t - t0) / (t1 - t0);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = c0[c] + (c1[c] - c0[c]) * u;
  }
  return out;
})();
function setup(cv) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width * dpr));
  if (cv.width !== w) { cv.width = w; cv.height = w; }
  const ctx = cv.getContext('2d'), s = w / (2 * VIEW);
  ctx.setTransform(s, 0, 0, -s, w / 2, w / 2); // mm units, y up, origin at centre
  return { ctx, s, w, dpr };
}
function toMM(cv, e) {
  const r = cv.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width - 0.5) * 2 * VIEW, y: -((e.clientY - r.top) / r.height - 0.5) * 2 * VIEW };
}
function wedge(ctx, r0, r1, a0, a1, fill) {
  ctx.beginPath(); ctx.arc(0, 0, r1, a0, a1); ctx.arc(0, 0, r0, a1, a0, true); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function numbers(ctx, s, color) {
  ctx.save(); ctx.scale(1, -1); ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '800 22px ' + getComputedStyle(document.body).getPropertyValue('--disp');
  for (let i = 0; i < 20; i++) { const a = D.sectorAngle(D.ORDER[i]); ctx.fillText(D.ORDER[i], 186 * Math.cos(a), -186 * Math.sin(a)); }
  ctx.restore();
}
function boardFrame(ctx) {
  ctx.clearRect(-VIEW, -VIEW, 2 * VIEW, 2 * VIEW);
  ctx.beginPath(); ctx.arc(0, 0, VIEW, 0, 2 * Math.PI); ctx.fillStyle = '#141414'; ctx.fill();
}
function drawPhysical(ctx) {
  boardFrame(ctx);
  const SEC = Math.PI / 10;
  for (let i = 0; i < 20; i++) {
    const a = D.sectorAngle(D.ORDER[i]), a0 = a - SEC / 2, a1 = a + SEC / 2, even = i % 2 === 0;
    const seg = even ? '#1d1d1d' : '#ece0bf', ring = even ? '#d8322b' : '#1f8a4c';
    wedge(ctx, D.R2, D.R3, a0, a1, seg); wedge(ctx, D.R3, D.R4, a0, a1, ring);
    wedge(ctx, D.R4, D.R5, a0, a1, seg); wedge(ctx, D.R5, D.R, a0, a1, ring);
  }
  wedge(ctx, D.R1, D.R2, 0, 2 * Math.PI, '#1f8a4c'); wedge(ctx, 0, D.R1, 0, 2 * Math.PI, '#d8322b');
  wire(ctx, 'rgba(200,200,200,.55)', 0.6);
  numbers(ctx, 1, '#f3f1e8');
}
function wire(ctx, color, lw) {
  ctx.strokeStyle = color; ctx.lineWidth = lw;
  for (const r of [D.R1, D.R2, D.R3, D.R4, D.R5, D.R]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, 2 * Math.PI); ctx.stroke(); }
  ctx.beginPath();
  for (let i = 0; i < 20; i++) { const a = D.sectorAngle(D.ORDER[i]) + Math.PI / 20; ctx.moveTo(D.R2 * Math.cos(a), D.R2 * Math.sin(a)); ctx.lineTo(D.R * Math.cos(a), D.R * Math.sin(a)); }
  ctx.stroke();
}
const heatCanvas = document.createElement('canvas');
function drawHeat(ctx, hm) {
  boardFrame(ctx);
  if (!hm) { wire(ctx, 'rgba(255,255,255,.35)', 0.7); numbers(ctx, 1, '#f3f1e8'); return; }
  const W = hm.W; heatCanvas.width = W; heatCanvas.height = W;
  const hc = heatCanvas.getContext('2d'), img = hc.createImageData(W, W), d = img.data, span = (hm.max - hm.min) || 1;
  for (let i = 0; i < W * W; i++) {
    const t = Math.max(0, Math.min(255, Math.round((hm.data[i] - hm.min) / span * 255))) * 3;
    d[i * 4] = LUT[t]; d[i * 4 + 1] = LUT[t + 1]; d[i * 4 + 2] = LUT[t + 2]; d[i * 4 + 3] = 255;
  }
  hc.putImageData(img, 0, 0);
  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, VIEW, 0, 2 * Math.PI); ctx.clip();
  ctx.scale(1, -1); ctx.imageSmoothingEnabled = true;
  ctx.drawImage(heatCanvas, -VIEW - hm.h / 2, -VIEW - hm.h / 2, W * hm.h, W * hm.h);
  ctx.restore();
  wire(ctx, 'rgba(255,255,255,.42)', 0.7);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 4; numbers(ctx, 1, '#ffffff'); ctx.restore();
}
function marker(ctx, x, y, scale) {
  ctx.lineWidth = 3.2 / scale * 2; ctx.strokeStyle = '#0d1411';
  ctx.beginPath(); ctx.arc(x, y, 7, 0, 2 * Math.PI); ctx.stroke();
  ctx.lineWidth = 1.8 / scale * 2; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 2 * Math.PI); ctx.fillStyle = '#1f8a4c'; ctx.fill();
}
function ellipse(ctx, x, y, S, k) { // contour holding half the darts (k = 1.177)
  const a = S[0], b = S[1], c = S[2], tr = (a + c) / 2, dt = Math.sqrt(((a - c) / 2) ** 2 + b * b);
  const l1 = tr + dt, l2 = Math.max(0, tr - dt), th = Math.atan2(l1 - a, b || 1e-9);
  ctx.save(); ctx.translate(x, y); ctx.rotate(b === 0 ? (a >= c ? 0 : Math.PI / 2) : th);
  ctx.beginPath(); ctx.ellipse(0, 0, k * Math.sqrt(l1), k * Math.sqrt(l2), 0, 0, 2 * Math.PI);
  ctx.setLineDash([4, 3]); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.stroke(); ctx.restore();
}
function crosshair(ctx, x, y) {
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath();
  ctx.moveTo(x - 10, y); ctx.lineTo(x - 3, y); ctx.moveTo(x + 3, y); ctx.lineTo(x + 10, y);
  ctx.moveTo(x, y - 10); ctx.lineTo(x, y - 3); ctx.moveTo(x, y + 3); ctx.lineTo(x, y + 10); ctx.stroke();
}

// Training drills (spec 004, FR-002): dim the board, then fill and outline the target regions, so the
// target shows by contrast and shape, not by colour alone. scale: px per mm, from setup().
function highlight(ctx, regions, scale) {
  if (!regions || !regions.length) return;
  const SEC = Math.PI / 10, shapes = [];
  regions.forEach(r => {
    if (r.ring === 'DB') shapes.push([0, D.R1, 0, 2 * Math.PI]);
    else if (r.ring === 'SB') shapes.push([D.R1, D.R2, 0, 2 * Math.PI]);
    else {
      const a = D.sectorAngle(r.n), a0 = a - SEC / 2, a1 = a + SEC / 2;
      if (r.ring === 'S') shapes.push([D.R2, D.R3, a0, a1], [D.R4, D.R5, a0, a1]);
      if (r.ring === 'D') shapes.push([D.R5, D.R, a0, a1]);
      if (r.ring === 'T') shapes.push([D.R3, D.R4, a0, a1]);
    }
  });
  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, D.R, 0, 2 * Math.PI); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fill();
  const path = ([r0, r1, a0, a1]) => { ctx.beginPath(); if (r0 === 0) { ctx.arc(0, 0, r1, 0, 2 * Math.PI); } else { ctx.arc(0, 0, r1, a0, a1); ctx.arc(0, 0, r0, a1, a0, true); ctx.closePath(); } };
  shapes.forEach(sh => { path(sh); ctx.fillStyle = 'rgba(255,214,10,.78)'; ctx.fill(); });
  shapes.forEach(sh => { path(sh); ctx.lineJoin = 'round'; ctx.strokeStyle = '#0d1411'; ctx.lineWidth = 5 / scale; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4 / scale; ctx.stroke(); });
  ctx.restore();
}

return { short, place, LUT, setup, toMM, wedge, numbers, boardFrame, drawPhysical, wire, drawHeat, marker, ellipse, crosshair, highlight };
})();
