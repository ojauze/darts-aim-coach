// Play tab: X01 match setup and game screens (spec 001, Phase 2).
// The rules live in js/x01.js; this file only draws, collects input and saves.
{
const MAX_SEATS = 4;
const OUT_LABEL = { double: 'double-out', master: 'master-out', straight: 'straight-out' };
const P = {
  ready: false, players: [], seats: [], settings: X01.normalizeSettings({}),
  match: null, st: null, mode: 'total',
};

// ---------- Helpers ----------
const nameOf = id => { const p = P.players.find(p => p.id === id); return p ? p.name : 'Player'; };
const pname = i => nameOf(P.match.playerIds[i]);
const leg = () => X01.current(P.st);
const avg = (pts, darts) => darts ? (3 * pts / darts).toFixed(1) : '–';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const onPlay = () => Router.current() === 'play';
function live(text) { const el = $('gLive'); el.textContent = ''; requestAnimationFrame(() => { el.textContent = text; }); }

let saving = Promise.resolve();
function saveMatch() {
  if (!Store.mode || !P.match) return saving;
  const m = JSON.parse(JSON.stringify(P.match));
  // 005 T008: a finished match carries its stats summary, so history and trends never replay it.
  // Undo reopens the match, and the summary goes with it.
  delete m.summary;
  if (m.status === 'finished' && window.Stats) { try { m.summary = Stats.summarize(m); } catch (e) { console.warn(e); } }
  saving = saving.then(() => Store.write([
    { store: 'matches', put: m },
    { store: 'meta', put: { key: 'currentMatchId', value: m.status === 'abandoned' ? null : m.id } },
  ])).catch(e => console.warn('Saving the match failed', e));
  return saving;
}

// ---------- Setup (T018) ----------
function seg(el, options, value, onPick) {
  el.innerHTML = options.map(([v, label]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(value)}">${label}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) onPick(b.dataset.v); };
}
function stepper(label, value, lo, hi, key) {
  return `<span class="step" role="group" aria-label="${label}">
    <button type="button" data-step="${key}" data-d="-1" aria-label="Fewer ${label}" ${value <= lo ? 'disabled' : ''}>−</button>
    <b aria-live="polite">${value}</b>
    <button type="button" data-step="${key}" data-d="1" aria-label="More ${label}" ${value >= hi ? 'disabled' : ''}>+</button></span>`;
}
function renderSetup() {
  const s = P.settings, f = s.format;
  $('pLoading').hidden = P.ready;
  seg($('oStart'), X01.START_SCORES.map(v => [v, v]), s.startScore, v => { s.startScore = +v; renderSetup(); });
  seg($('oIn'), [['straight', 'Straight'], ['double', 'Double']], s.checkIn, v => { s.checkIn = v; renderSetup(); });
  seg($('oOut'), [['double', 'Double'], ['master', 'Master'], ['straight', 'Straight']], s.checkOut, v => { s.checkOut = v; renderSetup(); });
  seg($('oFmt'), [['leg', 'Single leg'], ['legs', 'Legs'], ['sets', 'Sets']], f.type, v => {
    f.type = v; if (v !== 'leg' && f.legs < 2) f.legs = 3; if (v === 'sets' && f.sets < 2) f.sets = 3; renderSetup();
  });
  $('oCount').innerHTML = f.type === 'legs' ? `First to ${stepper('legs', f.legs, 1, 11, 'legs')} legs`
    : f.type === 'sets' ? `First to ${stepper('sets', f.sets, 1, 11, 'sets')} sets of ${stepper('legs per set', f.legs, 1, 11, 'legs')} legs` : '';
  // Seats and bench
  P.seats = P.seats.filter(id => P.players.some(p => p.id === id));
  $('seats').innerHTML = P.seats.map((id, i) => `<li><span>${esc(nameOf(id))}</span>
    <button type="button" data-up="${i}" aria-label="Move ${esc(nameOf(id))} up" ${i === 0 ? 'disabled' : ''}>↑</button>
    <button type="button" data-out="${i}" aria-label="Remove ${esc(nameOf(id))}">✕</button></li>`).join('');
  const bench = P.players.filter(p => !p.isBot && !P.seats.includes(p.id));
  $('bench').innerHTML = bench.map(p => `<button type="button" class="chip add" data-in="${p.id}" ${P.seats.length >= MAX_SEATS ? 'disabled' : ''}>${esc(p.name)}</button>`).join('') +
    (P.seats.length > 1 ? '<button type="button" class="chip" id="shuffle">Random order</button>' : '');
  $('bench').hidden = !$('bench').innerHTML;
  $('pAdd').hidden = P.seats.length >= MAX_SEATS;
  $('startMatch').disabled = !P.ready || !P.seats.length;
  $('startMatch').textContent = P.seats.length ? `Start ${s.startScore}` : 'Pick at least one player';
}
$('oCount').addEventListener('click', e => {
  const b = e.target.closest('[data-step]'); if (!b || b.disabled) return;
  const f = P.settings.format, k = b.dataset.step;
  f[k] = Math.max(1, Math.min(11, f[k] + +b.dataset.d)); renderSetup();
});
$('seats').addEventListener('click', e => {
  const up = e.target.closest('[data-up]'), out = e.target.closest('[data-out]');
  if (up && !up.disabled) { const i = +up.dataset.up; [P.seats[i - 1], P.seats[i]] = [P.seats[i], P.seats[i - 1]]; }
  else if (out) P.seats.splice(+out.dataset.out, 1);
  else return;
  $('pMsg').textContent = ''; renderSetup();
});
$('bench').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.id === 'shuffle') {
    for (let i = P.seats.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [P.seats[i], P.seats[j]] = [P.seats[j], P.seats[i]]; }
    $('pMsg').textContent = `${nameOf(P.seats[0])} throws first.`;
  } else if (b.dataset.in) { P.seats.push(b.dataset.in); $('pMsg').textContent = ''; }
  renderSetup();
});
$('pAdd').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('pNew').value.trim(), msg = $('pMsg');
  if (!v) { msg.textContent = 'Type a name first.'; $('pNew').focus(); return; }
  const clash = P.players.find(p => p.name.toLowerCase() === v.toLowerCase());
  if (clash) {
    if (!P.seats.includes(clash.id) && P.seats.length < MAX_SEATS) { P.seats.push(clash.id); msg.textContent = `${clash.name} is already a player, so they were added.`; }
    else msg.textContent = `There is already a player called ${clash.name}.`;
    $('pNew').value = ''; renderSetup(); return;
  }
  const p = await Store.players.add(v);
  P.players.push(p); P.seats.push(p.id);
  $('pNew').value = ''; msg.textContent = '';
  renderSetup(); bus.emit('players');
});
$('startMatch').onclick = () => {
  if (!P.seats.length) return;
  startMatch(P.seats.slice());
};
function startMatch(seats) {
  P.match = X01.newMatch({ playerIds: seats, settings: P.settings });
  P.settings = JSON.parse(JSON.stringify(P.match.settings));
  P.st = X01.replay(P.match);
  if (Store.mode) Store.meta.set('x01Setup', { settings: P.settings, seats: P.seats }).catch(() => {});
  saveMatch(); render();
  live(`${pname(0)} to throw first.`);
}

// ---------- Game (T020, T024) ----------
const vpad = Entry.visitPad($('vpad'), { onEnter: onTotal, onUndo: undo });
const keypad = Entry.keypad($('dpad'), { onDart: d => commit(X01.dartEvent(d)), onUndo: undo });
let tapPt = null;
Entry.tap($('gboard'), {
  enabled: () => P.mode === 'board' && P.st && !P.st.finished,
  onMove: p => { tapPt = p; $('gread').textContent = p ? Board.place(p.x, p.y).name : ''; drawBoard(); },
  onDart: p => { const g = window.Darts.region(p.x, p.y); commit(X01.dartEvent({ ring: g.ring, n: g.n, x: p.x, y: p.y })); },
});
$('gMiss').onclick = () => commit(X01.dartEvent({ ring: 'M', n: 0 }));
$('gUndo').onclick = () => undo();
$('gMode').onclick = e => {
  const b = e.target.closest('[data-mode]'); if (!b) return;
  P.mode = b.dataset.mode;
  if (Store.mode) Store.meta.set('x01Entry', P.mode).catch(() => {});
  renderGame();
};

function formatInfo(st) {
  const s = P.match.settings, f = s.format, l = X01.current(st);
  const rules = `${s.startScore} ${OUT_LABEL[s.checkOut]}${s.checkIn === 'double' ? ', double-in' : ''}`;
  if (f.type === 'leg') return rules;
  if (f.type === 'legs') return `${rules} · Leg ${l.legInSet + 1}, first to ${f.legs}`;
  return `${rules} · Set ${l.set + 1}, leg ${l.legInSet + 1} · first to ${f.sets} sets of ${f.legs}`;
}
// Header title during a game: where the match stands, in a few words (the full rules are in the Match menu)
function shortInfo(st) {
  const f = P.match.settings.format, l = X01.current(st);
  if (f.type === 'leg') return String(P.match.settings.startScore);
  if (f.type === 'legs') return `Leg ${l.legInSet + 1} · first to ${f.legs}`;
  return `Set ${l.set + 1} · Leg ${l.legInSet + 1}`;
}
function render() {
  const game = !!P.match && (P.match.status === 'in-progress' || $('endDlg').open);
  $('pSetup').hidden = !!game; $('pGame').hidden = !game; $('gMenu').hidden = !game;
  if (!game && onPlay()) $('title').textContent = 'Play';
  if (game) renderGame(); else renderSetup();
}
function renderGame() {
  const st = P.st, l = leg(), s = P.match.settings, n = P.match.playerIds.length, sets = s.format.type === 'sets';
  $('title').textContent = shortInfo(st);
  $('pGame').classList.toggle('many', n > 2);
  const cards = $('cards');
  cards.className = 'cards' + (n === 1 ? ' solo' : '') + (n > 2 ? ' many' : '');
  cards.innerHTML = P.match.playerIds.map((id, i) => {
    const on = !st.finished && l.turn === i, v = l.visit && l.visit.playerIdx === i ? l.visit : null;
    const rem = l.remaining[i] - (v ? v.scored : 0), ps = st.players[i];
    const last = l.visits.slice().reverse().find(x => x.playerIdx === i);
    const won = s.format.type === 'leg' ? '' : `<span>Legs <b>${st.legsWon[i]}</b></span>` + (sets ? `<span>Sets <b>${st.setsWon[i]}</b></span>` : '');
    const notIn = s.checkIn === 'double' && !l.checkedIn[i] ? '<span>Needs a double to start</span>' : '';
    const darts = on && P.mode !== 'total' ? `<div class="vd" aria-label="This visit">${[0, 1, 2].map(k => v && v.darts[k] ? `<i>${Board.short(v.darts[k])}</i>` : '<i class="e">–</i>').join('')}</div>` : '';
    return `<div class="pcard${on ? ' on' : ''}" aria-current="${on ? 'true' : 'false'}">
      <div class="nm"><span>${esc(nameOf(id))}</span>${on ? '<em class="tt">to throw</em>' : ''}</div>
      <div class="rem" aria-label="${rem} left">${rem}</div>
      <div class="meta">${won}<span>Avg <b>${ps.darts ? ps.avg.toFixed(1) : '–'}</b></span><span class="xd">Darts <b>${l.dartsBy[i]}</b></span>${last ? `<span>Last ${last.bust ? '<span class="bust">bust</span>' : `<b>${last.total}</b>`}</span>` : ''}${notIn}</div>
      ${darts}</div>`;
  }).join('');
  renderCheckout(st, l, s);
  document.querySelectorAll('#gMode [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === P.mode)));
  $('vpad').hidden = P.mode !== 'total'; $('dpad').hidden = P.mode !== 'darts'; $('bpad').hidden = P.mode !== 'board';
  if (P.mode === 'board') drawBoard();
}
// Spec 003 (T005): the standard route for the player to throw, updated after every dart.
// Nothing before a double-in is hit; above 170 there is no finish to suggest.
function renderCheckout(st, l, s) {
  const el = $('checkout');
  let html = '', say = '';
  if (!st.finished && window.Checkout) {
    const i = l.turn, v = l.visit && l.visit.playerIdx === i ? l.visit : null;
    const rem = l.remaining[i] - (v ? v.scored : 0), left = 3 - (v ? v.darts.length : 0);
    const a = (s.checkIn !== 'double' || l.checkedIn[i]) && rem <= 170 ? Checkout.advice(s.checkOut, rem, left) : null;
    if (a && a.route) {
      html = `<span>Out</span>${a.route.map(d => `<b>${Checkout.name(d)}</b>`).join('<i>·</i>')}`;
      say = `Checkout ${Checkout.label(a.route).replace(/ · /g, ', ')}`;
    } else if (a && a.setup) {
      const why = left === 3 ? 'No 3-dart finish' : `No finish with ${left} dart${left > 1 ? 's' : ''}`;
      html = `<span>${why} · aim</span><b>${Checkout.name(a.setup)}</b>`;
      say = `${why}. Aim ${Checkout.name(a.setup)}`;
    }
  }
  if (el.dataset.say !== say) { el.innerHTML = html; el.dataset.say = say; el.setAttribute('aria-label', say); }
  el.classList.toggle('empty', !html);
}
function drawBoard() {
  const cv = $('gboard'); if (!cv.offsetParent || !P.st) return;
  const { ctx, s } = Board.setup(cv); Board.drawPhysical(ctx);
  const v = leg().visit;
  (v ? v.darts : []).forEach(d => { if (d.x !== undefined) Board.marker(ctx, d.x, d.y, s); });
  if (tapPt) {
    ctx.beginPath(); ctx.arc(tapPt.x, tapPt.y, 4, 0, 2 * Math.PI); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.2; ctx.stroke();
    Board.crosshair(ctx, tapPt.x, tapPt.y);
  }
}

// ---------- Entry ----------
function commit(event) {
  if (!P.match || P.st.finished) return false;
  const r = X01.add(P.match, event);
  if (r.error) {
    if (P.mode === 'total') vpad.message(r.error.message); else live(r.error.message);
    return false;
  }
  P.st = r.state; vpad.clear(); keypad.reset();
  saveMatch(); renderGame(); announce();
  if (P.st.last) showEnd();
  return true;
}
function announce() {
  const l = leg(), done = P.st.last;
  if (done) return; // the leg or match dialog says it
  const v = l.visit;
  if (v) { live(`${Board.short(v.darts[v.darts.length - 1])}. ${l.remaining[v.playerIdx] - v.scored} left.`); return; }
  const last = l.visits[l.visits.length - 1];
  if (!last) return;
  const who = pname(last.playerIdx), next = P.match.playerIds.length > 1 ? ` ${pname(l.turn)} to throw.` : '';
  live(last.bust ? `Bust. ${who} stays on ${last.startScore}.${next}` : `${who} scored ${last.total}, ${l.remaining[last.playerIdx]} left.${next}`);
}
// T021: visit-total questions, in in-page dialogs with one tap per answer
const askDlg = $('askDlg');
function ask(title, sub, options, pre) {
  return new Promise(res => {
    $('askTitle').textContent = title; $('askSub').textContent = sub;
    const box = $('askBtns');
    box.innerHTML = options.map(o => `<button type="button" class="k ans${o.value === pre ? ' pre' : ''}" data-v="${o.value}" ${o.disabled ? 'disabled' : ''}>${o.value}</button>`).join('');
    let done = false;
    const finish = v => { if (done) return; done = true; askDlg.onclose = null; if (askDlg.open) askDlg.close(); res(v); };
    box.onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) finish(+b.dataset.v); };
    $('askCancel').onclick = () => finish(null);
    // The close event of a previous question arrives after this one has opened: ignore it while open
    askDlg.onclose = () => { if (!askDlg.open) finish(null); };
    askDlg.showModal();
    (box.querySelector('.pre') || box.querySelector('button:not(:disabled)')).focus();
  });
}
async function onTotal(total) {
  const c = X01.checkTotal(P.st, total);
  if (c.error) { vpad.message(c.error.message); return; }
  const answers = {}, rule = P.match.settings.checkOut;
  if (c.finishing) {
    const v = await ask('How many darts?', `${total} checks out. How many darts did the visit take?`,
      [1, 2, 3].map(n => ({ value: n, disabled: n < c.minDarts })), c.minDarts === 3 ? 3 : null);
    if (v === null) return;
    answers.dartsUsed = v;
  }
  if (c.askDartsAtDouble) {
    const max = answers.dartsUsed || 3, min = c.needsDouble ? 1 : 0;
    const what = rule === 'master' ? 'a double or treble that would have finished' : rule === 'straight' ? 'a dart that would have finished' : 'a double that would have finished';
    const v = await ask('Darts at a double?', `How many darts were thrown at ${what}?`,
      [0, 1, 2, 3].map(n => ({ value: n, disabled: n < min || n > max })), c.finishing ? 1 : 0);
    if (v === null) return;
    answers.dartsAtDouble = v;
  }
  commit(X01.visitEvent(total, answers));
}
function undo() {
  if (!P.match) return;
  if (!P.match.events.length) { live('Nothing to undo.'); if (P.mode === 'total') vpad.message('Nothing to undo yet.'); return; }
  P.st = X01.undo(P.match); vpad.clear(); keypad.reset();
  saveMatch(); render(); live('Undone.');
}
document.addEventListener('keydown', e => {
  if (!onPlay() || $('pGame').hidden || P.mode !== 'total' || document.querySelector('dialog[open]')) return;
  if (e.target.closest && e.target.closest('input,textarea')) return;
  if (/^[0-9]$/.test(e.key) || e.key === 'Backspace' || e.key === 'Enter') { e.preventDefault(); vpad.key(e.key); }
});

// ---------- Leg and match overlays (T022) ----------
const endDlg = $('endDlg');
function showEnd() {
  const st = P.st, L = st.last, l = st.legs[L.leg], n = P.match.playerIds.length, w = L.legWinner, f = P.match.settings.format;
  const score = arr => arr.join('–');
  let title, sub, rows, head, buttons;
  if (L.matchWinner !== undefined) {
    title = n === 1 ? `Checked out in ${l.dartsBy[w]} darts` : `${pname(w)} wins${f.type === 'leg' ? '' : ' the match'}`;
    sub = n === 1 ? `Finished on ${l.visits[l.visits.length - 1].startScore}.`
      : f.type === 'leg' ? `Won the leg in ${l.dartsBy[w]} darts.` : f.type === 'sets' ? `Sets ${score(st.setsWon)}.` : `Legs ${score(st.legsWonTotal)}.`;
    head = '<tr><th>Player</th><th>Avg</th><th>First 9</th><th>Checkout</th><th>Top visit</th></tr>';
    rows = st.players.map((p, i) => `<tr><td>${esc(pname(i))}</td><td><b>${p.darts ? p.avg.toFixed(1) : '–'}</b></td><td>${p.first9Darts ? p.first9.toFixed(1) : '–'}</td>
      <td>${p.dartsAtDouble ? Math.round(100 * p.checkouts / p.dartsAtDouble) + '%' : '–'}</td><td>${p.highest}</td></tr>`).join('');
    buttons = '<button class="ghost" data-end="undo">Undo</button><button class="ghost" data-end="new">New match</button><button class="primary" data-end="rematch">Rematch</button>';
  } else {
    const setWon = L.setWinner !== undefined;
    title = n === 1 ? `Leg ${L.leg + 1} in ${l.dartsBy[w]} darts` : setWon ? `${pname(w)} wins set ${l.set + 1}` : `${pname(w)} wins leg ${l.legInSet + 1}`;
    const tally = f.type === 'sets' ? `Sets ${score(st.setsWon)}` + (setWon ? '' : ` · legs ${score(st.legsWon)}`) : `Legs ${score(st.legsWon)}`;
    sub = n === 1 ? tally + '.' : `${tally}. ${pname(leg().starter)} throws first next.`;
    head = '<tr><th>Player</th><th>Darts</th><th>Leg avg</th><th>Left</th></tr>';
    rows = P.match.playerIds.map((id, i) => `<tr><td>${esc(pname(i))}</td><td>${l.dartsBy[i]}</td><td><b>${avg(l.pointsBy[i], l.dartsBy[i])}</b></td><td>${l.remaining[i]}</td></tr>`).join('');
    buttons = `<button class="ghost" data-end="undo">Undo</button><button class="primary" data-end="next">Next ${setWon ? 'set' : 'leg'}</button>`;
  }
  $('endTitle').textContent = title; $('endSub').textContent = sub;
  $('endTable').innerHTML = head + rows; $('endBtns').innerHTML = buttons;
  $('endRec').hidden = true;
  endDlg.showModal();
  endDlg.querySelector('.primary').focus();
  if (L.matchWinner !== undefined) flagRecords(P.match);
}
// 005 FR-022: say which personal records this match beat (only an existing record can be beaten)
const REC_TEXT = {
  highestFinish: r => `highest finish ${r.value} (was ${r.was})`,
  bestAvg: r => `best match average ${r.value.toFixed(1)} (was ${r.was.toFixed(1)})`,
  most180s: r => `most 180s in a match, ${r.value} (was ${r.was})`,
  bestLeg: r => `best ${r.startScore} leg, ${r.value} darts (was ${r.was})`,
};
async function flagRecords(match) {
  if (!window.Stats || !Store.mode) return;
  try {
    const before = (await Store.all('matches')).filter(m => m.id !== match.id);
    const sum = Stats.summarize(match), lines = [];
    sum.players.forEach(ps => {
      const p = P.players.find(x => x.id === ps.playerId);
      if (p && p.isBot) return;
      const prev = Stats.computeRecords(Stats.entriesFor(before, ps.playerId));
      const beat = Stats.isNewRecord(prev, ps, sum.startScore);
      if (beat.length) lines.push(`${match.playerIds.length > 1 ? esc(nameOf(ps.playerId)) + ': ' : ''}${beat.map(r => REC_TEXT[r.key](r)).join(', ')}`);
    });
    if (!lines.length || P.match !== match || !endDlg.open) return;
    $('endRec').innerHTML = `<b class="badge">New record</b> ${lines.join('. ')}.`;
    $('endRec').hidden = false;
    live('New record. ' + $('endRec').textContent.replace(/^New record /, ''));
  } catch (e) { console.warn('Checking records failed', e); }
}
$('endBtns').addEventListener('click', e => {
  const b = e.target.closest('[data-end]'); if (!b) return;
  const k = b.dataset.end, seats = P.match.playerIds;
  endDlg.close();
  if (k === 'undo') undo();
  else if (k === 'new') leaveMatch();
  else if (k === 'rematch') startMatch(seats.slice(1).concat(seats[0])); // the next player throws first
  else render();
});
endDlg.addEventListener('close', () => { if (P.st && P.st.finished && P.match.status === 'finished' && !$('pGame').hidden) render(); });
async function leaveMatch() {
  P.match = null; P.st = null;
  if (Store.mode) await Store.meta.set('currentMatchId', null).catch(() => {});
  render();
}

// ---------- Match menu: abandon (FR-041) ----------
const menuDlg = $('menuDlg');
function renderMenu(confirming) {
  $('menuTitle').textContent = confirming ? 'Abandon this match?' : 'Match';
  $('menuSub').textContent = confirming ? 'The match ends here and is kept as abandoned, so it does not count in stats. Undo cannot bring it back.' : formatInfo(P.st);
  $('menuBtns').innerHTML = confirming
    ? '<button class="ghost" data-menu="back">Keep playing</button><button class="ghost danger" data-menu="abandon" style="margin-left:auto">Abandon match</button>'
    : '<button class="ghost" data-menu="ask">Abandon match…</button><button class="primary" data-menu="close" style="margin-left:auto">Keep playing</button>';
}
$('gMenu').onclick = () => { renderMenu(false); menuDlg.showModal(); };
$('menuBtns').addEventListener('click', async e => {
  const b = e.target.closest('[data-menu]'); if (!b) return;
  const k = b.dataset.menu;
  if (k === 'ask') { renderMenu(true); menuDlg.querySelector('[data-menu=back]').focus(); }
  else if (k === 'back') renderMenu(false);
  else if (k === 'abandon') {
    P.match.status = 'abandoned'; P.match.abandonedAt = Date.now();
    await saveMatch(); menuDlg.close(); P.match = null; P.st = null; render();
    $('pMsg').textContent = 'Match abandoned.';
  } else menuDlg.close();
});

// ---------- Loading and resume (T023, AS-10) ----------
async function loadPlayers() { P.players = await Store.players.list(); }
async function init() {
  await Store.opened;
  try {
    await loadPlayers();
    const setup = await Store.meta.get('x01Setup');
    if (setup) { P.settings = X01.normalizeSettings(setup.settings); P.seats = (setup.seats || []).slice(0, MAX_SEATS); }
    if (!P.seats.length) { const me = await Store.currentPlayer(); if (me) P.seats = [me]; }
    const mode = await Store.meta.get('x01Entry');
    P.mode = ['total', 'darts', 'board'].includes(mode) ? mode : 'total';
    const id = await Store.meta.get('currentMatchId');
    const m = id && await Store.get('matches', id);
    if (m && m.status === 'in-progress') {
      try { P.st = X01.replay(m); P.match = m; }
      catch (e) { console.error(e); $('pResumeErr').hidden = false; $('pResumeErr').textContent = 'The last match could not be reopened: its saved entries are damaged.'; }
    }
  } catch (e) { console.error('Play failed to load', e); }
  P.ready = true;
  // A match in progress opens on launch, when no other screen was asked for
  if (P.match && !location.hash) { history.replaceState(null, '', '#play'); Router.route(); }
  else if (onPlay()) render();
}
Router.on('play', () => render());
bus.on('players', async () => { await loadPlayers(); if (P.ready && !$('pSetup').hidden) renderSetup(); });
const ro = new ResizeObserver(() => { if (P.mode === 'board' && onPlay()) requestAnimationFrame(drawBoard); });
ro.observe($('main'));
renderSetup();
init();
}
