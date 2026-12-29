// Train tab: training drills (spec 004) and the checkout reference table (spec 003, FR-020).
// The rules live in js/drills.js; this file only draws, collects darts and saves.
{
const T = {
  ready: false, view: 'pick', players: [], matches: [], playerId: null,
  drillId: null, opts: null, attempt: null, st: null, mode: 'darts', saved: {},
};
const DR = () => Drills.get(T.drillId);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const onTrain = () => Router.current() === 'train';
const humans = () => T.players.filter(p => !p.isBot);
const nameOf = id => { const p = T.players.find(x => x.id === id); return p ? p.name : 'Player'; };
function live(text) { const el = $('tLive'); el.textContent = ''; requestAnimationFrame(() => { el.textContent = text; }); }

// ---------- Checkout reference table (003) ----------
const coRule = () => document.querySelector('#coRule [aria-pressed=true]').dataset.rule;
const NOTE = {
  double: 'The route with the fewest darts for every score you can finish in one visit. The last dart must be a double or the bull.',
  master: 'Master out: the last dart can be a double, a treble or the bull.',
  straight: 'Straight out: any dart can finish.',
};
function renderCheckouts() {
  const rule = coRule(), rows = [];
  for (let s = 170; s >= 2; s--) {
    const r = Checkout.route(rule, s, 3);
    rows.push(r
      ? `<tr><td><b>${s}</b></td><td class="r">${Checkout.label(r)}</td></tr>`
      : `<tr class="no"><td><b>${s}</b></td><td class="r">No 3-dart finish</td></tr>`);
  }
  if (rule === 'straight') rows.push('<tr><td><b>1</b></td><td class="r">S1</td></tr>');
  $('coNote').textContent = NOTE[rule];
  $('coTable').tBodies[0].innerHTML = rows.join('');
}
$('coRule').onclick = e => {
  const b = e.target.closest('[data-rule]'); if (!b) return;
  document.querySelectorAll('#coRule [data-rule]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  renderCheckouts();
};

// ---------- Views ----------
function render() {
  if (!onTrain()) return;
  const v = T.attempt ? 'drill' : T.view;
  $('tPick').hidden = v !== 'pick'; $('tSetup').hidden = v !== 'setup'; $('tDrill').hidden = v !== 'drill';
  $('tStop').hidden = v !== 'drill';
  $('title').textContent = v === 'pick' ? 'Train' : DR().name;
  if (v === 'pick') renderPick();
  else if (v === 'setup') renderSetup();
  else renderDrill();
}

// T009: the drill picker, with each drill's rule in a sentence and the player's best (FR-001)
function optsFor(id) { return Object.assign({}, Drills.get(id).defaults, T.saved[id]); }
function bestText(id) {
  const key = Drills.variantKey({ drillId: id, opts: optsFor(id) });
  const b = Drills.best(Drills.attemptsOf(T.matches, T.playerId, id, key));
  if (!b) return '';
  const v = Drills.variantLabel(id, key);
  return `Best: ${b.summary.text}${v ? ` (${v.toLowerCase()})` : ''}`;
}
// 013 FR-003: drills in four groups
function renderPick() {
  const item = d => {
    const best = T.ready ? bestText(d.id) : '';
    return `<li><button data-drill="${d.id}"><b>${esc(d.name)}</b><small>${esc(d.summary)}</small>${best ? `<small class="best">${esc(best)}</small>` : ''}</button></li>`;
  };
  $('tList').innerHTML = Drills.GROUPS.map((g, i) => `<h2 class="dgh" id="dgh${i}">${esc(g.name)}</h2>
    <ul class="slist drills" aria-labelledby="dgh${i}">${g.ids.map(id => item(Drills.get(id))).join('')}</ul>`).join('');
}
$('tList').onclick = e => {
  const b = e.target.closest('[data-drill]'); if (!b) return;
  T.drillId = b.dataset.drill; T.opts = optsFor(T.drillId);
  if (!T.playerId || !humans().some(p => p.id === T.playerId)) T.playerId = (humans()[0] || {}).id || null;
  T.view = 'setup'; render(); $('main').scrollTop = 0;
};

// T010: options for the chosen drill
const seg = (label, key, options) => `<div class="opt"><span class="lab">${label}</span><div class="seg" role="group" aria-label="${label}">${
  options.map(([v, l]) => `<button data-opt="${key}" data-v="${v}" aria-pressed="${String(T.opts[key]) === String(v)}">${l}</button>`).join('')}</div></div>`;
const chips = (label, key, options) => `<div class="opt"><span class="lab">${label}</span><div class="chips" role="group" aria-label="${label}">${
  options.map(v => `<button class="chip" data-opt="${key}" data-v="${v}" aria-pressed="${T.opts[key] === v}">${v}</button>`).join('')}</div></div>`;
function renderSetup() {
  const d = DR(), o = T.opts;
  $('tRules').textContent = d.summary;
  let h = '';
  if (d.id === 'atc') {
    h += seg('Mode', 'style', [['fewest', 'Fewest darts'], ['three', '3 darts per number']]);
    h += `<p class="sub">${o.style === 'three' ? 'Three darts at each number, then three at the bull, hit or not: 63 darts. Score: hits, more is better.' : 'Stay on a number until you hit it. Score: darts needed, fewer is better.'}</p>`;
    h += seg('Hit', 'variant', [['any', 'Any segment'], ['D', 'Doubles'], ['T', 'Trebles']]);
    if (o.variant === 'any' && o.style !== 'three') h += seg('Skip-ahead: a double moves 2 on, a treble 3', 'skip', [[false, 'Off'], [true, 'On']]);
  } else if (d.id === 'c121') {
    h += seg('Attempts', 'attempts', [[5, '5'], [10, '10'], [20, '20']]);
  } else if (d.id === 'doubles') {
    o.mode = o.target === 'random' ? 'random' : 'one';
    h += seg('Doubles', 'mode', [['one', 'One double'], ['random', 'Random']]);
    if (o.target !== 'random') h += chips('Which double', 'target', Drills.DOUBLES);
    h += seg('Darts', 'n', [[15, '15'], [30, '30'], [60, '60']]);
  } else if (d.id === 'target') {
    h += chips('Target', 'target', ['T20', 'T19', 'T18', 'Bull', '25', 'D20', 'D16', 'S20']);
    h += seg('Darts', 'n', [[15, '15'], [30, '30'], [60, '60']]);
    h += '<p class="sub">Use Board entry during the drill to see which way you miss and how far.</p>';
  } else if (d.id === 'shanghai') {
    h += seg('Numbers', 'to', [[7, '1 to 7'], [10, '1 to 10'], [20, '1 to 20']]);
  } else if (d.id === 'highscore') {
    h += seg('Visits', 'visits', [[3, '3'], [10, '10'], [20, '20']]);
  } else if (d.id === 'numscore') {
    h += chips('Number', 'target', ['20', '19', '18', '17', '16', '15', 'Bull']);
    h += seg('Darts', 'n', [[30, '30'], [50, '50'], [100, '100']]);
  } else if (d.id === 'a1') {
    h += seg('Bull at the end', 'bull', [[false, 'Off'], [true, 'On']]);
    h += '<p class="sub">Any single of the number counts (the original drill asks for the outer single).</p>';
  }
  const hs = humans();
  if (hs.length > 1) h += `<div class="opt"><span class="lab">Player</span><div class="chips" role="group" aria-label="Player">${
    hs.map(p => `<button class="chip" data-player="${p.id}" aria-pressed="${p.id === T.playerId}">${esc(p.name)}</button>`).join('')}</div></div>`;
  $('tOpts').innerHTML = h;
}
$('tOpts').onclick = e => {
  const p = e.target.closest('[data-player]');
  if (p) { T.playerId = p.dataset.player; renderSetup(); return; }
  const b = e.target.closest('[data-opt]'); if (!b) return;
  const k = b.dataset.opt, raw = b.dataset.v;
  const v = raw === 'true' ? true : raw === 'false' ? false : /^\d+$/.test(raw) ? +raw : raw;
  if (k === 'mode') T.opts.target = v === 'random' ? 'random' : (T.saved.doubles && T.saved.doubles.target !== 'random' && T.saved.doubles.target) || 'D16';
  else T.opts[k] = v;
  renderSetup();
};
$('tBack').onclick = () => { T.view = 'pick'; render(); };
$('tStart').onclick = () => start();

function start() {
  const d = DR();
  if (!T.playerId) { live('Add a player in Play first.'); return; }
  const opts = Object.assign({}, T.opts); delete opts.mode;
  T.saved[d.id] = opts;
  if (Store.mode) Store.meta.set('drillOpts', T.saved).catch(() => {});
  T.attempt = Drills.newAttempt({ drillId: d.id, opts, playerId: T.playerId });
  T.st = Drills.replay(T.attempt);
  saveCurrent(); render();
  live(`${d.name}. Aim at ${Drills.target(T.attempt, T.st).label}.`);
}

// ---------- Drill screen (T011, T012) ----------
function renderDrill() {
  const a = T.attempt, st = T.st, t = Drills.target(a, st);
  $('tDrill').classList.toggle('board', T.mode === 'board');
  $('tTarget').textContent = t.label;
  $('tTarget').setAttribute('aria-label', 'Target ' + t.label);
  $('tProg').textContent = Drills.progress(a, st);
  // 121 checkout: the standard route for what is left (003)
  let co = '';
  if ((a.drillId === 'c121' || a.drillId === 'catch40') && window.Checkout) {
    const r = Checkout.route('double', st.rem, 3 - st.dartsInVisit);
    co = r ? `Out <b>${Checkout.label(r)}</b>` : 'No finish this visit';
  }
  $('tCo').innerHTML = co; $('tCo').hidden = !co;
  document.querySelectorAll('#tMode [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === T.mode)));
  $('tpad').hidden = T.mode !== 'darts'; $('tbpad').hidden = T.mode !== 'board';
  requestAnimationFrame(drawBoards);
}
let tapPt = null;
function drawOn(cv, withDarts) {
  if (!cv.offsetParent || !T.attempt) return;
  const { ctx, s } = Board.setup(cv);
  Board.drawPhysical(ctx);
  let regions = Drills.target(T.attempt, T.st).regions;
  if ((T.attempt.drillId === 'c121' || T.attempt.drillId === 'catch40') && window.Checkout) { // 121: light up the route's next dart
    const r = Checkout.route('double', T.st.rem, 3 - T.st.dartsInVisit);
    regions = r ? [r[0]] : [];
  }
  Board.highlight(ctx, regions, s);
  if (withDarts) {
    // this visit's tapped darts (the last 1–3 darts)
    const ev = T.attempt.events, k = ev.length % 3 || (ev.length ? 3 : 0);
    ev.slice(ev.length - k).forEach(d => { if (d.x !== undefined) Board.marker(ctx, d.x, d.y, s); });
    if (tapPt) {
      ctx.beginPath(); ctx.arc(tapPt.x, tapPt.y, 4, 0, 2 * Math.PI); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.2; ctx.stroke();
      Board.crosshair(ctx, tapPt.x, tapPt.y);
    }
  }
}
function drawBoards() { drawOn($('tmini'), false); drawOn($('tboard'), true); }

function commit(dart) {
  if (!T.attempt) return;
  const r = Drills.add(T.attempt, dart);
  if (r.error) { live(r.error.message); return; }
  T.st = r.state; keypad.reset();
  const done = T.attempt.status === 'finished';
  if (done) finish(); else { saveCurrent(); renderDrill(); live(`${Board.short(dart)}. ${Drills.progress(T.attempt, T.st)}. Aim at ${Drills.target(T.attempt, T.st).label}.`); }
}
function undo() {
  if (!T.attempt || !T.attempt.events.length) return;
  T.st = Drills.undo(T.attempt); saveCurrent(); renderDrill();
  live(`Undone. Aim at ${Drills.target(T.attempt, T.st).label}.`);
}
const keypad = Entry.keypad($('tpad'), { onDart: commit, onUndo: undo });
Entry.tap($('tboard'), {
  enabled: () => T.mode === 'board' && !!T.attempt,
  onMove: p => { tapPt = p; $('tread').textContent = p ? Board.place(p.x, p.y).name : ''; drawOn($('tboard'), true); },
  onDart: p => { const g = window.Darts.region(p.x, p.y); commit({ ring: g.ring, n: g.n, x: p.x, y: p.y }); },
});
$('tMiss').onclick = () => commit({ ring: 'M', n: 0 });
$('tUndo').onclick = undo;
$('tMode').onclick = e => {
  const b = e.target.closest('[data-mode]'); if (!b) return;
  T.mode = b.dataset.mode;
  if (Store.mode) Store.meta.set('drillEntry', T.mode).catch(() => {});
  if (T.attempt) renderDrill();
};

// ---------- Saving (T007) ----------
// In progress: meta.currentDrill, so closing the app resumes it. Finished: the matches store (FR-004).
let saving = Promise.resolve();
function saveCurrent() {
  if (!Store.mode) return;
  const a = T.attempt ? JSON.parse(JSON.stringify(T.attempt)) : null;
  saving = saving.then(() => Store.meta.set('currentDrill', a)).catch(e => console.warn('Saving the drill failed', e));
}

// Stop (FR-005): confirm, then drop the attempt unsaved
const stopDlg = $('drillStopDlg');
$('tStop').onclick = () => stopDlg.showModal();
$('dsKeep').onclick = () => stopDlg.close();
$('dsStop').onclick = () => { stopDlg.close(); T.attempt = null; T.st = null; saveCurrent(); T.view = 'pick'; render(); live('Drill stopped. Nothing was saved.'); };

// ---------- Finish screen (T013, AS-5) ----------
const endDlg = $('drillEndDlg');
async function finish() {
  const a = T.attempt, st = T.st, d = DR();
  a.finishedAt = Date.now();
  a.summary = Drills.summarize(a, st);
  const prev = Drills.attemptsOf(T.matches, a.playerIds[0], a.drillId, a.summary.variant);
  const oldBest = Drills.best(prev);
  T.matches.push(a);
  if (Store.mode) {
    const rec = JSON.parse(JSON.stringify(a));
    saving = saving.then(() => Store.write([{ store: 'matches', put: rec }, { store: 'meta', put: { key: 'currentDrill', value: null } }]))
      .catch(e => console.warn('Saving the drill failed', e));
  }
  const sc = Drills.score(a, st), v = Drills.variantLabel(a.drillId, a.summary.variant);
  $('deTitle').textContent = d.name;
  $('deSub').textContent = [humans().length > 1 ? nameOf(a.playerIds[0]) : '', v, plural(a.events.length, 'dart')].filter(Boolean).join(' · ');
  $('deScore').textContent = sc.text;
  const isNew = !oldBest || Drills.isBetter(sc.value, oldBest.summary.value, sc.better);
  $('deBest').textContent = !oldBest ? 'First attempt: this is your best so far.' : isNew ? `New best. The old one was ${oldBest.summary.text}.` : `Best: ${oldBest.summary.text}`;
  $('deBest').classList.toggle('new', isNew && !!oldBest);
  $('deSpark').innerHTML = spark(prev.concat([a]).slice(-20), sc.better);
  $('deMore').innerHTML = more(a, sc);
  T.attempt = null; T.st = null;
  render();
  endDlg.showModal();
}
// The last 20 attempts of this drill and variant, oldest on the left; the latest is the filled dot
function spark(list, better) {
  if (list.length < 2) return '';
  const W = 300, H = 56, pad = 6, vals = list.map(m => m.summary.value);
  let lo = Math.min(...vals), hi = Math.max(...vals); if (lo === hi) { lo -= 1; hi += 1; }
  const X = i => pad + i * (W - 2 * pad) / (list.length - 1), Y = v => H - 16 - (v - lo) / (hi - lo) * (H - 24);
  const pts = vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' '), n = vals.length - 1;
  const desc = `Last ${list.length} attempts, from ${vals[0]} to ${vals[n]}; ${better === 'lower' ? 'lower' : 'higher'} is better.`;
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="${desc}">
    <polyline points="${pts}" fill="none" stroke="var(--mute)" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="${X(n)}" cy="${Y(vals[n])}" r="4.5" fill="var(--green)"/>
    <text x="${pad}" y="${H - 2}">Last ${list.length} attempts</text></svg>`;
}
function more(a, sc) {
  const dt = sc.detail;
  if (a.drillId === 'doubles') {
    const rows = Object.keys(dt.per).sort((x, y) => Drills.DOUBLES.indexOf(x) - Drills.DOUBLES.indexOf(y))
      .map(c => { const p = dt.per[c]; return `<tr><td><b>${c}</b></td><td>${p.hits} of ${p.darts}</td><td>${Math.round(100 * p.hits / p.darts)}%</td></tr>`; });
    return rows.length > 1 ? `<table class="sumt"><tr><th>Double</th><th>Hits</th><th>Rate</th></tr>${rows.join('')}</table>` : '';
  }
  if (a.drillId === 'target' && dt.mean) {
    const dist = Math.hypot(dt.mean.x, dt.mean.y);
    const dir = dist < 2 ? 'Your darts centre on the target.' : `On average you miss ${dist.toFixed(0)} mm towards ${dt.clock} o'clock.`;
    return `<p class="sub">${dir} Typical distance from the target: ${dt.rms.toFixed(0)} mm, from ${plural(dt.taps, 'tapped dart')}.</p>`;
  }
  if (a.drillId === 'atc' && dt.per) return perNumber(dt.per);
  if (a.drillId === 'c121') return `<p class="sub">Finished ${dt.successes} of ${dt.attempts} attempts (${Math.round(dt.rate)}%).</p>`;
  if (a.drillId === 'bobs27' && sc.failed) return '<p class="sub">The score fell to zero or below, so the drill ended early.</p>';
  // 013 FR-004
  if (a.drillId === 'catch40') return `<p class="sub">Finished ${dt.finished} of ${dt.checkouts} checkouts.</p>`;
  if (a.drillId === 'jdc') return `<p class="sub">Part 1: ${dt.parts[0]} · doubles: ${dt.parts[1]} (${dt.doubles} of 21 hit) · part 3: ${dt.parts[2]}.</p>`;
  if (a.drillId === 'shanghai') return `<p class="sub">${dt.shanghais ? plural(dt.shanghais, 'Shanghai') + ': single, double and treble in one visit.' : 'No Shanghai this time: single, double and treble in one visit.'}</p>`;
  if (a.drillId === 'halveit') return `<p class="sub">${dt.halvings ? 'Halved ' + (dt.halvings === 1 ? 'once' : dt.halvings + ' times') + '.' : 'Never halved.'}</p>`;
  if (a.drillId === 'd420') return `<p class="sub">Hit ${dt.hits} of ${dt.darts} darts at the double. Zero or less is the benchmark.</p>`;
  if (a.drillId === 'highscore') return `<p class="sub">3-dart average ${dt.avg3.toFixed(2)}.</p>`;
  if (a.drillId === 'a1') return `<p class="sub">${plural(dt.darts, 'dart')}. The best possible is 5 rounds.</p>`;
  if (a.drillId === 'numscore') return `<p class="sub">Hit ${dt.hits} of ${dt.darts} darts (${Math.round(dt.rate)}%).${dt.first !== null ? ` First 50: ${dt.first} pts, second 50: ${dt.second}.` : ''}</p>`;
  if (a.drillId === 'rtw') return `<p class="sub">Hit ${dt.hits} of ${dt.darts} darts (${Math.round(dt.rate)}%).</p>`;
  return '';
}
// Around the clock, 3 darts per number: hits on each number and the bull, out of 3
function perNumber(per) {
  const cells = per.map((h, i) => `<li class="h${h}"><b>${i === 20 ? 'Bull' : i + 1}</b><span>${h}/3</span></li>`).join('');
  return `<ul class="pern" aria-label="Hits on each number, out of 3">${cells}</ul>`;
}
$('deDone').onclick = () => { endDlg.close(); T.view = 'pick'; render(); };
$('deAgain').onclick = () => { endDlg.close(); start(); };

// ---------- Loading and resume ----------
async function load() {
  await Store.opened;
  try {
    const [players, matches, cur, saved, entry, me] = await Promise.all([
      Store.players.list(), Store.all('matches'), Store.meta.get('currentDrill'), Store.meta.get('drillOpts'), Store.meta.get('drillEntry'), Store.currentPlayer(),
    ]);
    T.players = players; T.matches = matches.filter(m => m.game === 'drill');
    T.saved = saved || {}; T.mode = entry === 'board' ? 'board' : 'darts';
    if (!T.playerId) T.playerId = me || (humans()[0] || {}).id || null;
    if (cur && cur.status === 'in-progress' && Drills.get(cur.drillId)) {
      try { T.st = Drills.replay(cur); T.attempt = cur; T.drillId = cur.drillId; T.opts = Drills.options(cur); }
      catch (e) { console.error('The saved drill could not be reopened', e); }
    }
  } catch (e) { console.error('Train failed to load', e); }
  T.ready = true;
  render();
}
let coDone = false;
function showTrain() {
  if (!coDone) { coDone = true; renderCheckouts(); }
  render();
  // Stats can import or delete history: refresh the bests
  if (T.ready && Store.mode && !T.attempt) Store.all('matches').then(ms => { T.matches = ms.filter(m => m.game === 'drill'); if (onTrain() && T.view === 'pick') renderPick(); }).catch(() => {});
}
Router.on('train', showTrain);
// Spec 011 FR-005: a coach tip opens a drill's setup with its options set (a drill in progress is kept)
bus.on('train:open', ({ drillId, opts, playerId }) => {
  if (!T.attempt && Drills.get(drillId)) {
    T.drillId = drillId; T.opts = Object.assign(optsFor(drillId), opts);
    if (playerId && humans().some(p => p.id === playerId)) T.playerId = playerId;
    else if (!T.playerId || !humans().some(p => p.id === T.playerId)) T.playerId = (humans()[0] || {}).id || null;
    T.view = 'setup';
  }
  location.hash = '#train';
});
bus.on('players', async () => { if (!Store.mode) return; T.players = await Store.players.list(); if (onTrain() && !T.attempt) render(); });
const ro = new ResizeObserver(() => { if (T.attempt && onTrain()) requestAnimationFrame(drawBoards); });
ro.observe($('main'));
load();
if (onTrain()) showTrain();
}
