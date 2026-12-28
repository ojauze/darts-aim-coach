// Aim coach screens (spec 000): Throw, Heatmap and Explore. Moved from index.html.
{
const { short, place, setup, toMM, drawPhysical, drawHeat, marker, ellipse, crosshair } = Board;
const D = window.Darts, VIEW = D.VIEW, TARGET = 50;
const hot = window.claude && window.claude.hot;

// ---------- State ----------

function sampleSession() {
  const th = D.simulate(60, 27, 27, 0, 42).map((p, i) => { const g = D.region(p.x, p.y); return { ring: g.ring, n: g.n, j: 1000 + i }; });
  return { id: 'sample', created: Date.now(), sample: true, throws: th };
}
function fresh() { const s = sampleSession(); return { v: 1, sessions: [s], cur: s.id, mode: 'keys', model: 'simple', sigma: 26.9 }; }
// raw: an aim state { v: 1, playerId, sessions, cur, mode, model, sigma } from Store.loadAim or the host snapshot
function load(raw) {
  if (!raw || raw.v !== 1 || !Array.isArray(raw.sessions)) return null;
  const st = Object.assign({}, raw);
  if (!st.sessions.length) st.sessions = [sampleSession()];
  if (!st.sessions.some(s => s.id === st.cur)) st.cur = st.sessions[0].id;
  return st;
}
let state = fresh();
function save() {
  if (!Store.mode) return; // storage still opening; start() will load and save
  Store.saveAim(state);
}
const cur = () => state.sessions.find(s => s.id === state.cur) || state.sessions[0];

// ---------- Engine client (worker, with in-page fallback) ----------
let worker = null, seq = 0;
const pending = new Map();
function local(msg) {
  setTimeout(() => {
    try {
      if (msg.type === 'heat') done(msg.id, { result: D.heat(msg.S) });
      else if (msg.type === 'fit') done(msg.id, { result: msg.model === 'general' ? D.fitGeneral(msg.throws) : D.fitSimple(msg.throws) });
      else if (msg.type === 'path') {
        let s = 0;
        const tick = () => { const pts = []; for (let k = 0; k < 3 && s <= 100.0001; k++, s += 0.5) pts.push(D.pathPoint(Math.round(s * 10) / 10)); const fin = s > 100.0001; done(msg.id, { progress: pts, done: fin }); if (!fin) setTimeout(tick, 0); };
        tick();
      }
    } catch (e) { done(msg.id, { error: String(e) }); }
  }, 0);
}
function done(id, data) {
  const p = pending.get(id); if (!p) return;
  if (data.error) { pending.delete(id); p.reject(new Error(data.error)); return; }
  if (data.progress) { p.onProgress && p.onProgress(data.progress); if (data.done) { pending.delete(id); p.resolve(); } return; }
  pending.delete(id); p.resolve(data.result);
}
function send(msg) { if (worker) worker.postMessage(msg); else local(msg); }
try {
  worker = new Worker('engine.js');
  worker.onmessage = e => done(e.data.id, e.data);
  worker.onerror = () => { worker = null; for (const [id, p] of pending) send(Object.assign({ id }, p.msg)); };
} catch (e) { worker = null; }
function call(type, payload, onProgress) {
  return new Promise((resolve, reject) => {
    const id = ++seq, msg = Object.assign({ type }, payload);
    pending.set(id, { resolve, reject, onProgress, msg });
    send(Object.assign({ id }, msg));
  });
}
// Coalesce: only the newest request per channel runs after the current one
const lanes = {};
function latest(lane, type, payload) {
  const L = lanes[lane] || (lanes[lane] = { busy: false, next: null });
  return new Promise(res => {
    if (L.next) L.next.res(null);
    L.next = { payload, res };
    if (L.busy) return;
    const run = () => {
      const job = L.next; if (!job) { L.busy = false; return; }
      L.next = null; L.busy = true;
      call(type, job.payload).then(r => { job.res(r); run(); }, () => { job.res(null); run(); });
    };
    run();
  });
}

// ---------- Names ----------

function throwRegion(t) { return t.x !== undefined ? D.region(t.x, t.y) : t; }




// ---------- Throw view ----------
const keypad = Entry.keypad($('keys'), { onDart: addThrow, onUndo: undo });
function ensureOwn() {
  const s = cur();
  if (!s.sample) return s;
  const ns = { id: uid(), created: Date.now(), throws: [] };
  state.sessions.unshift(ns); state.cur = ns.id; return ns;
}
function addThrow(t) {
  const s = ensureOwn();
  t.j = t.j || Math.floor(Math.random() * 1e9);
  s.throws.push(t); s.fit = null; s.gfit = null; changed();
}
function undo() { const s = cur(); if (s.sample || !s.throws.length) return; s.throws.pop(); s.fit = null; s.gfit = null; changed(); }
$('tUndo').onclick = undo;
$('tMiss').onclick = () => addThrow({ ring: 'M', n: 0 });
$('tMiss').onclick = () => addThrow({ ring: 'M', n: 0 });
function setMode(m) {
  state.mode = m;
  $('mKeys').setAttribute('aria-pressed', String(m === 'keys')); $('mTap').setAttribute('aria-pressed', String(m === 'tap'));
  $('keys').hidden = m !== 'keys'; $('tapKeys').hidden = m !== 'tap';
  $('tboard').style.touchAction = m === 'tap' ? 'none' : 'auto';
  $('v-throw').classList.toggle('tap', m === 'tap');
  save(); drawThrow();
}
$('mKeys').onclick = () => setMode('keys'); $('mTap').onclick = () => setMode('tap');

// display position of a keypad throw: a fixed random spot inside its region
function shownAt(t) {
  if (t.x !== undefined) return [t.x, t.y];
  if (t._p) return t._p;
  const rand = D.rng(t.j || 1);
  let p;
  if (t.ring === 'M') { const a = rand() * 2 * Math.PI, r = 176 + rand() * 18; p = [r * Math.cos(a), r * Math.sin(a)]; }
  else { const smp = D.regionSamples(t, 1, rand); p = [smp.xs[0], smp.ys[0]]; }
  Object.defineProperty(t, '_p', { value: p, enumerable: false, writable: true });
  return p;
}
let tapPt = null;
function drawThrow() {
  const cv = $('tboard'); if (!cv.offsetParent) return;
  const { ctx, s } = setup(cv); drawPhysical(ctx);
  const th = cur().throws, last = th.length - 1;
  th.forEach((t, i) => {
    const [x, y] = shownAt(t), recent = i > last - 3, r = recent ? 3.6 : 2.6;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fillStyle = recent ? '#4fc3ff' : 'rgba(79,195,255,.75)'; ctx.fill();
    ctx.lineWidth = 1.1; ctx.strokeStyle = '#06131b'; ctx.stroke();
  });
  if (tapPt) {
    ctx.beginPath(); ctx.arc(tapPt.x, tapPt.y, 4, 0, 2 * Math.PI); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.2; ctx.stroke();
    crosshair(ctx, tapPt.x, tapPt.y);
  }
}
Entry.tap($('tboard'), {
  enabled: () => state.mode === 'tap',
  onMove: p => { tapPt = p; $('tread').textContent = p ? place(p.x, p.y).name : ''; drawThrow(); },
  onDart: addThrow,
});
function renderThrowPanel() {
  const s = cur(), n = s.throws.length;
  $('nDarts').textContent = n;
  $('nLabel').textContent = (n === 1 ? 'dart' : 'darts') + ' aimed at the bullseye' + (n < TARGET ? `, ${TARGET - n} to go` : '');
  $('nBar').style.width = Math.min(100, n / TARGET * 100) + '%';
  $('nHint').textContent = n >= TARGET ? 'Enough for a reliable estimate. More darts sharpen it further.' : n >= 10 ? `${TARGET - n} more for a reliable estimate. You can check your aim any time.` : 'Aim every dart at the bullseye. 50 darts give a reliable estimate.';
  $('recent').innerHTML = s.throws.slice(-12).reverse().map(t => { const g = throwRegion(t); return `<span class="${g.ring}">${short(g)}</span>`; }).join('');
  $('goAim').disabled = n < 10;
  $('sampleNoteT').hidden = !s.sample;
}
$('goAim').onclick = () => { location.hash = 'aim'; };

// ---------- Aim view ----------
let aimHM = null, aimFit = null, aimToken = 0;
function modelBtns() {
  $('mdSimple').setAttribute('aria-pressed', String(state.model === 'simple'));
  $('mdGeneral').setAttribute('aria-pressed', String(state.model === 'general'));
}
$('mdSimple').onclick = () => { state.model = 'simple'; save(); modelBtns(); refreshAim(); };
$('mdGeneral').onclick = () => { state.model = 'general'; save(); modelBtns(); refreshAim(); };
$('startOwn').onclick = () => { newSession(); location.hash = 'throw'; };
async function refreshAim() {
  const s = cur(), n = s.throws.length, tok = ++aimToken;
  $('aimEmpty').hidden = n >= 10; $('aimFull').hidden = n < 10; $('sampleNoteA').hidden = !s.sample;
  if (n < 10) { aimHM = null; drawAim(); return; }
  const general = state.model === 'general';
  let fit = general ? s.gfit : s.fit;
  if (!fit) {
    $('aimWhere').textContent = 'Working it out…';
    fit = await call('fit', { model: state.model, throws: s.throws.map(t => t.x !== undefined ? { x: t.x, y: t.y } : { ring: t.ring, n: t.n }) });
    if (general) s.gfit = fit; else s.fit = fit;
    save(); bus.emit('fit', { playerId: state.playerId }); // spec 003: checkout advice follows the new spread
  }
  if (tok !== aimToken) return;
  const S = general ? fit.S : [fit.s, 0, fit.s];
  const hm = await latest('aim', 'heat', { S });
  if (!hm || tok !== aimToken) return;
  aimHM = hm; aimFit = { S, fit, general, n };
  renderAimPanel(); drawAim();
}
function renderAimPanel() {
  const hm = aimHM, f = aimFit, b = hm.best, p = place(b.x, b.y);
  $('aimWhere').textContent = p.name;
  $('aimPts').textContent = (p.near ? p.near[0].toUpperCase() + p.near.slice(1) + '. ' : '') + `About ${fmt(b.v)} points per dart, ${fmt(3 * b.v)} per visit.`;
  const stats = f.general
    ? [[fmt(f.fit.sx) + ' mm', 'sideways spread σx'], [fmt(f.fit.sy) + ' mm', 'up-down spread σy'], [f.fit.rho.toFixed(2), 'tilt ρ']]
    : [[fmt(f.fit.sigma) + ' mm', 'spread σ']];
  stats.push([String(f.n), 'darts used']);
  $('aimStats').innerHTML = stats.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
  const rows = [['Your best spot', b.v], ['Treble 20', D.lookup(hm, ...D.SPOTS.T20)], ['Treble 19', D.lookup(hm, ...D.SPOTS.T19)], ['Bullseye', D.lookup(hm, 0, 0)]];
  const mx = Math.max(...rows.map(r => r[1]));
  $('aimBars').innerHTML = rows.map(([l, v]) => `<li><span>${l}</span><span class="t"><i style="width:${(v / mx * 100).toFixed(1)}%"></i></span><b>${fmt(v)}</b></li>`).join('');
  const loss = b.v - rows[1][1];
  $('aimCost').textContent = loss > 0.05
    ? `Aiming at treble 20 costs you ${fmt(loss)} points per dart, about ${Math.round(loss * 30)} points every 10 visits.`
    : 'Treble 20 is your best target. Keep aiming there.';
  $('aimFoot').textContent = (f.n < 30 ? 'Under 30 darts the estimate is rough. ' : '') +
    (f.general ? 'The dashed oval around the target holds half your darts. ' : 'The dashed circle around the target holds half your darts. ') +
    'Touch the heatmap to read any spot. Brighter means more points.';
}
function drawAim(pt) {
  const cv = $('aboard'); if (!cv.offsetParent) return;
  const { ctx, s } = setup(cv); drawHeat(ctx, aimHM);
  if (!aimHM) return;
  ellipse(ctx, aimHM.best.x, aimHM.best.y, aimFit.S, 1.1774);
  marker(ctx, aimHM.best.x, aimHM.best.y, s);
  if (pt) crosshair(ctx, pt.x, pt.y);
}
function readout(cv, readEl, getHM, redraw) {
  let on = false;
  const show = e => {
    const hm = getHM(); if (!hm) return;
    const p = toMM(cv, e); if (Math.hypot(p.x, p.y) > VIEW) { readEl.textContent = ''; redraw(); return; }
    readEl.textContent = `${short(D.region(p.x, p.y))} · ${fmt(D.lookup(hm, p.x, p.y))} pts`; redraw(p);
  };
  cv.addEventListener('pointerdown', e => { on = true; show(e); });
  cv.addEventListener('pointermove', e => { if (on || e.pointerType === 'mouse') show(e); });
  const off = () => { on = false; readEl.textContent = ''; redraw(); };
  cv.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') off(); });
  cv.addEventListener('pointerleave', off); cv.addEventListener('pointercancel', off);
}
readout($('aboard'), $('aread'), () => aimHM, p => drawAim(p));

// ---------- Explore view ----------
let expHM = null, path = [], pathState = 'idle', jump = null;
const sig = $('sig');
function presets() {
  const me = cur().fit && !cur().sample ? cur().fit.sigma : null;
  const list = [[5, 'σ 5'], [jump ? jump.sigma : 16.9, jump ? `Switch at ${fmt(jump.sigma)}` : 'Switch point'], [26.9, '26.9 (paper author 2)'], [64.6, '64.6 (paper author 1)']];
  if (me) list.push([Math.round(me * 10) / 10, `You: ${fmt(me)}`]);
  const v = +sig.value;
  $('presets').innerHTML = list.map(([s, l]) => `<button class="chip" data-s="${s}" aria-pressed="${Math.abs(v - s) < 0.05}">${l}</button>`).join('');
}
$('presets').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { sig.value = b.dataset.s; onSig(); } });
async function onSig() {
  const v = +sig.value; state.sigma = v; $('eSig').textContent = fmt(v); presets(); drawChart();
  const hm = await latest('explore', 'heat', { S: [v * v, 0, v * v] });
  if (!hm || Math.abs(+sig.value - v) > 1e-9 && lanes.explore.next) return;
  expHM = hm; expHM.sigma = v;
  const p = place(hm.best.x, hm.best.y);
  $('eBest').textContent = `Best aim: ${p.name}${p.near ? ', ' + p.near : ''}. ${fmt(hm.best.v)} points per dart; treble 20 gives ${fmt(D.lookup(hm, ...D.SPOTS.T20))}.`;
  drawExplore(); save();
}
sig.addEventListener('input', onSig);
function drawExplore(pt) {
  const cv = $('eboard'); if (!cv.offsetParent) return;
  const { ctx, s } = setup(cv); drawHeat(ctx, expHM);
  if (path.length > 1) {
    ctx.lineJoin = 'round'; ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(10,20,16,.85)';
    const seg = (a, b) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
    for (const pass of [['rgba(10,20,16,.85)', 3.4], ['#4fc3ff', 1.6]]) {
      ctx.strokeStyle = pass[0]; ctx.lineWidth = pass[1];
      for (let i = 1; i < path.length; i++) if (Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y) < 30) seg(path[i - 1], path[i]);
    }
    if (jump) { ctx.setLineDash([3, 3]); ctx.strokeStyle = '#4fc3ff'; ctx.lineWidth = 1.2; seg(jump.from, jump.to); ctx.setLineDash([]); }
  }
  if (expHM) marker(ctx, expHM.best.x, expHM.best.y, s);
  if (pt) crosshair(ctx, pt.x, pt.y);
}
readout($('eboard'), $('eread'), () => expHM, p => drawExplore(p));
function startPath() {
  if (pathState !== 'idle') return;
  pathState = 'running'; path = [];
  $('pathNote').textContent = 'Tracing the best aim for every σ from 0 to 100 mm…';
  call('path', {}, pts => {
    for (const p of pts) {
      const prev = path[path.length - 1];
      if (prev && !jump && Math.hypot(p.x - prev.x, p.y - prev.y) > 30) jump = { sigma: p.sigma, from: prev, to: p };
      path.push(p);
    }
    $('pathNote').textContent = `Tracing the best aim… ${Math.round(path[path.length - 1].sigma)}%`;
    drawExplore(); drawChart();
  }).then(() => {
    pathState = 'done';
    $('pathNote').textContent = jump
      ? `The blue line traces the best aim as σ grows from 0 to 100 mm. It sits on treble 20 until σ = ${fmt(jump.sigma)} mm, jumps to treble 19, then curls in toward the centre. The paper reports this switch at 16.4 mm on a coarser grid; the two targets are within 0.1 points of each other there.`
      : 'The blue line traces the best aim as σ grows from 0 to 100 mm.';
    presets(); drawExplore(); drawChart();
  }, () => { pathState = 'idle'; $('pathNote').textContent = 'The path could not be computed on this device.'; });
}
function drawChart() {
  const svg = $('chart'), W = svg.clientWidth || 320, H = 190, L = 30, Rr = 74, T = 10, B = 26;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const X = s => L + s / 100 * (W - L - Rr), Y = v => T + (1 - v / 60) * (H - T - B);
  const ink = getComputedStyle(document.body).color;
  let g = '';
  for (const v of [0, 20, 40, 60]) g += `<line x1="${L}" x2="${W - Rr}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" opacity=".12"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
  for (const s of [0, 25, 50, 75, 100]) g += `<text x="${X(s)}" y="${H - 6}" text-anchor="middle">${s}</text>`;
  if (path.length > 1) {
    const line = k => path.map((p, i) => `${i ? 'L' : 'M'}${X(p.sigma).toFixed(1)},${Y(p[k]).toFixed(1)}`).join('');
    g += `<path d="${line('t20')}" fill="none" stroke="#ff5a4d" stroke-width="2" stroke-dasharray="5 4"/>`;
    g += `<path d="${line('v')}" fill="none" stroke="${ink}" stroke-width="2.4"/>`;
    const last = path[path.length - 1];
    g += `<text class="lab" x="${X(last.sigma) + 6}" y="${Y(last.v) - 4}" style="fill:${ink}">Best spot</text>`;
    g += `<text class="lab" x="${X(last.sigma) + 6}" y="${Y(last.t20) + 13}" style="fill:#ff5a4d">Treble 20</text>`;
  }
  const v = +sig.value;
  g += `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - B}" stroke="#0da1fd" stroke-width="2"/>`;
  svg.innerHTML = g;
}

// ---------- Sessions ----------
const dlg = $('sessDlg');
function newSession() { const ns = { id: uid(), created: Date.now(), throws: [] }; state.sessions.unshift(ns); state.cur = ns.id; changed(); }
function renderSessions() {
  $('slist').innerHTML = state.sessions.map(s => {
    const d = new Date(s.created), when = s.sample ? 'Sample throws' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) + ', ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    const sg = s.fit ? ` · σ ${fmt(s.fit.sigma)} mm` : '';
    return `<li class="${s.id === state.cur ? 'cur' : ''}"><span class="grow"><b>${when}</b><small>${s.throws.length} darts${sg}</small></span>` +
      (s.id === state.cur ? '<small>Open</small>' : `<button class="ghost" data-open="${s.id}">Open</button>`) +
      `<button class="ghost" data-del="${s.id}">Delete</button></li>`;
  }).join('');
}
$('sessBtn').onclick = () => { renderSessions(); $('dlgMsg').textContent = ''; $('importBox').hidden = true; dlg.showModal(); };
$('closeDlg').onclick = () => dlg.close();
$('newSess').onclick = () => { newSession(); dlg.close(); location.hash = 'throw'; };
$('slist').addEventListener('click', e => {
  const o = e.target.closest('[data-open]'), d = e.target.closest('[data-del]');
  if (o) { state.cur = o.dataset.open; changed(); dlg.close(); }
  if (d) {
    if (d.dataset.armed !== '1') { d.dataset.armed = '1'; d.textContent = 'Tap to delete'; d.style.color = 'var(--red)'; return; }
    state.sessions = state.sessions.filter(s => s.id !== d.dataset.del);
    if (!state.sessions.length) state.sessions.push(sampleSession());
    if (!state.sessions.some(s => s.id === state.cur)) state.cur = state.sessions[0].id;
    changed(); renderSessions();
  }
});
$('copyData').onclick = async () => {
  const data = JSON.stringify({ app: 'aim-coach', v: 1, sessions: state.sessions.filter(s => !s.sample).map(s => ({ id: s.id, created: s.created, throws: s.throws.map(t => t.x !== undefined ? { x: t.x, y: t.y } : { ring: t.ring, n: t.n }) })) });
  try { await navigator.clipboard.writeText(data); $('dlgMsg').textContent = 'Copied. Paste it somewhere safe to keep a backup.'; }
  catch (e) { $('importBox').hidden = false; $('importText').value = data; $('importText').select(); $('dlgMsg').textContent = 'Copying is blocked here. The data is selected below: copy it by hand.'; }
};
$('showImport').onclick = () => { $('importBox').hidden = false; $('importText').value = ''; $('importText').focus(); };
$('doImport').onclick = () => {
  try {
    const d = JSON.parse($('importText').value), ok = t => t && ((typeof t.x === 'number' && typeof t.y === 'number') || (/^(DB|SB|S|D|T|M)$/.test(t.ring) && typeof t.n === 'number'));
    const add = (d.sessions || []).filter(s => Array.isArray(s.throws)).map(s => ({ id: state.sessions.some(x => x.id === s.id) ? uid() : String(s.id || uid()), created: +s.created || Date.now(), throws: s.throws.filter(ok).map(t => t.x !== undefined ? { x: +t.x, y: +t.y } : { ring: t.ring, n: +t.n, j: Math.floor(Math.random() * 1e9) }) }));
    if (!add.length) throw 0;
    state.sessions = add.concat(state.sessions); state.cur = add[0].id; changed(); renderSessions();
    $('importMsg').textContent = `Imported ${add.length} session${add.length > 1 ? 's' : ''}.`;
  } catch (e) { $('importMsg').textContent = 'That text is not data copied from this app.'; }
};

// ---------- Players (shared list; each player has their own sessions) ----------
let players = [];
const pdlg = $('playerDlg');
async function loadPlayers() { players = (await Store.players.list()).filter(p => !p.isBot); renderPlayerChip(); }
function renderPlayerChip() {
  const p = players.find(p => p.id === state.playerId);
  $('playerName').textContent = p ? p.name : 'Player';
  $('playerBtn').setAttribute('aria-label', `Player: ${p ? p.name : 'none'}. Change player`);
}
async function renderPlayers(editId) {
  const counts = {};
  (await Store.all('sessions')).forEach(s => { counts[s.playerId] = (counts[s.playerId] || 0) + 1; });
  $('plist').innerHTML = players.map(p => {
    const isCur = p.id === state.playerId, n = counts[p.id] || 0;
    const body = editId === p.id
      ? `<input class="field" id="renameInput" value="${esc(p.name)}" maxlength="24" aria-label="New name for ${esc(p.name)}"><button class="ghost" data-save="${p.id}">Save</button>`
      : `<span class="grow"><b>${esc(p.name)}</b><small>${n} session${n === 1 ? '' : 's'}</small></span>` +
        (isCur ? '<small>Current</small>' : `<button class="ghost" data-use="${p.id}">Switch</button>`) +
        `<button class="ghost" data-rename="${p.id}">Rename</button>`;
    return `<li class="${isCur ? 'cur' : ''}">${body}</li>`;
  }).join('');
  if (editId) { const i = $('renameInput'); i.focus(); i.select(); }
}
// Returns the existing player with this name (ignoring case), if any
const nameTaken = (name, exceptId) => players.find(p => p.id !== exceptId && p.name.toLowerCase() === name.toLowerCase());
async function switchPlayer(id) {
  if (id === state.playerId) return;
  await Store.saveAim(state);
  await Store.setCurrentPlayer(id);
  const st = await Store.loadAim();
  state = load(st); state.playerId = st.playerId;
  aimHM = null; aimFit = null; aimToken++;
  keypad.reset(); renderPlayerChip(); renderThrowPanel(); presets();
  hot && hot.snapshot && hot.snapshot(() => state);
  Router.route();
}
$('playerBtn').onclick = async () => { $('playerMsg').textContent = ''; $('newPlayer').value = ''; await renderPlayers(); pdlg.showModal(); };
$('closePlayer').onclick = () => pdlg.close();
$('plist').addEventListener('click', async e => {
  const use = e.target.closest('[data-use]'), ren = e.target.closest('[data-rename]'), sv = e.target.closest('[data-save]');
  if (use) { await switchPlayer(use.dataset.use); pdlg.close(); }
  else if (ren) { $('playerMsg').textContent = ''; renderPlayers(ren.dataset.rename); }
  else if (sv) {
    const v = $('renameInput').value.trim();
    const clash = v && nameTaken(v, sv.dataset.save);
    if (clash) { $('playerMsg').textContent = `There is already a player called ${clash.name}.`; return; }
    if (v) { await Store.players.rename(sv.dataset.save, v); await loadPlayers(); bus.emit('players'); }
    renderPlayers();
  }
});
$('plist').addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'renameInput') { e.preventDefault(); e.target.nextElementSibling.click(); }
});
$('addPlayer').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('newPlayer').value.trim();
  if (!v) { $('playerMsg').textContent = 'Type a name first.'; $('newPlayer').focus(); return; }
  const clash = nameTaken(v);
  if (clash) { $('playerMsg').textContent = `There is already a player called ${clash.name}.`; return; }
  const p = await Store.players.add(v);
  await loadPlayers(); bus.emit('players'); await switchPlayer(p.id); pdlg.close();
});

// Players added or renamed elsewhere (match setup) show up here too
bus.on('players', () => { if (Store.mode) loadPlayers(); });

// ---------- Routing and lifecycle ----------
Router.setDefault(() => cur().throws.length >= 10 ? 'aim' : 'throw');
Router.on('throw', () => drawThrow());
Router.on('aim', () => refreshAim());
Router.on('explore', () => { startPath(); if (!expHM) onSig(); else drawExplore(); drawChart(); });
function changed() {
  save(); hot && hot.snapshot && hot.snapshot(() => state);
  renderThrowPanel(); drawThrow();
  if (Router.current() === 'aim') refreshAim(); else aimToken++;
}
let rz;
const ro = new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { drawThrow(); drawAim(); drawExplore(); drawChart(); }); });
ro.observe($('main'));

async function start(saved) {
  let st = null;
  try { await Store.open(); st = await Store.loadAim(); } catch (e) { console.error('Storage failed to open', e); }
  // When nothing persists here (some sandboxed hosts), the host's snapshot is the only copy
  if (!Store.persistent && saved && saved.v === 1) st = Object.assign({}, saved, { playerId: st ? st.playerId : saved.playerId });
  state = load(st) || state;
  if (st && st.playerId) state.playerId = st.playerId;
  $('storeNote').hidden = Store.persistent;
  try { await loadPlayers(); } catch (e) { console.error('Players failed to load', e); }
  sig.value = state.sigma != null ? state.sigma : 26.9; $('eSig').textContent = fmt(+sig.value);
  keypad.reset(); modelBtns(); setMode(state.mode || 'keys'); renderThrowPanel(); Router.route();
  hot && hot.snapshot && hot.snapshot(() => state);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { drawThrow(); drawAim(); drawExplore(); });
}
if (hot && hot.ready) hot.ready(d => start(d)); else start(null);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
}
}
