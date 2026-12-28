// Play tab, Cricket game screen (spec 002, T007–T009). The rules live in js/cricket.js; match setup is in
// js/play-ui.js, which starts and resumes Cricket matches through window.CricketUI.
{
const C = { match: null, st: null, hooks: { players: () => [], onLeave: () => {} } };
const ORDER = [5, 4, 3, 2, 1, 0, 6]; // 20 down to 15, then the bull, as on a chalk board
const nameOf = id => { const p = C.hooks.players().find(p => p.id === id); return p ? p.name : 'Player'; };
const pname = i => nameOf(C.match.playerIds[i]);
const leg = () => Cricket.current(C.st);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const mpr = (marks, visits) => visits ? (marks / visits).toFixed(2) : '–';
function live(text) { const el = $('cLive'); el.textContent = ''; requestAnimationFrame(() => { el.textContent = text; }); }

let saving = Promise.resolve();
function save() {
  if (!Store.mode || !C.match) return saving;
  const m = JSON.parse(JSON.stringify(C.match));
  delete m.summary;
  if (m.status === 'finished' && window.Stats) { try { m.summary = Stats.summarize(m); } catch (e) { console.warn(e); } }
  saving = saving.then(() => Store.write([
    { store: 'matches', put: m },
    { store: 'meta', put: { key: 'currentMatchId', value: m.status === 'abandoned' ? null : m.id } },
  ])).catch(e => console.warn('Saving the match failed', e));
  return saving;
}

// ---------- Board (T008, FR-008) ----------
function title() {
  const f = C.match.settings.format, l = leg();
  return f.type === 'leg' ? 'Cricket' : f.type === 'legs' ? `Cricket · Leg ${l.legInSet + 1} of first to ${f.legs}` : `Set ${l.set + 1} · Leg ${l.legInSet + 1}`;
}
function render() {
  if (!C.match) return;
  const st = C.st, l = leg(), n = C.match.playerIds.length, s = C.match.settings, nopts = s.variant === 'nopoints';
  $('title').textContent = title();
  const on = i => !st.finished && l.turn === i;
  const closedN = i => l.marks[i].filter(m => m >= 3).length;
  const legs = s.format.type === 'leg' ? '' : ` · legs ${st.legsWon.join('–')}`;
  const head = i => `<div class="ch${on(i) ? ' on' : ''}" role="columnheader" aria-current="${on(i)}">
      <span class="cn">${esc(pname(i))}</span>${on(i) ? '<em class="tt">to throw</em>' : ''}
      <b>${nopts ? closedN(i) + '/7' : l.points[i]}</b><small>${nopts ? 'closed' : 'points'}</small></div>`;
  const cell = (i, t) => {
    const k = l.marks[i][t];
    return `<div class="cm${on(i) ? ' on' : ''}" role="cell" aria-label="${esc(pname(i))}: ${Cricket.marksText(k)}">${Cricket.glyph(k)}</div>`;
  };
  const tgt = t => `<button type="button" class="ct" role="rowheader" data-t="${t}" aria-label="${Cricket.label(t)}${l.closedByAll[t] ? ', closed by everyone' : ''}. Tap to enter a single ${Cricket.label(t)}.">${Cricket.label(t)}${l.closedByAll[t] ? '<small>closed</small>' : ''}</button>`;
  const rnd = `<div class="rnd" role="columnheader">Round<br><b>${l.round}${s.roundLimit ? '/' + s.roundLimit : ''}</b></div>`;
  let html;
  const cb = $('cBoard');
  if (n === 2) {
    cb.style.gridTemplateColumns = 'minmax(0,1fr) 64px minmax(0,1fr)';
    html = `<div class="cr" role="row">${head(0)}${rnd}${head(1)}</div>` +
      ORDER.map(t => `<div class="cr${l.closedByAll[t] ? ' dead' : ''}" role="row">${cell(0, t)}${tgt(t)}${cell(1, t)}</div>`).join('');
  } else {
    cb.style.gridTemplateColumns = `52px repeat(${n},minmax(0,1fr))`;
    html = `<div class="cr" role="row">${rnd}${C.match.playerIds.map((_, i) => head(i)).join('')}</div>` +
      ORDER.map(t => `<div class="cr${l.closedByAll[t] && n > 1 ? ' dead' : ''}" role="row">${tgt(t)}${C.match.playerIds.map((_, i) => cell(i, t)).join('')}</div>`).join('');
  }
  cb.innerHTML = html;
  const v = l.visit, darts = v ? v.darts : [];
  $('cInfo').innerHTML = `<span class="vd" aria-label="This visit">${[0, 1, 2].map(k => darts[k] ? `<i>${Board.short(darts[k])}</i>` : '<i class="e">–</i>').join('')}</span>` +
    `<small>${v && v.marks ? plural(v.marks, 'mark') + (v.points ? `, ${v.points} points` : '') : ''}${legs}</small>`;
}

// ---------- Entry (T007) ----------
const pad = Entry.keypad($('cpad'), { numbers: [15, 16, 17, 18, 19, 20], onDart: d => commit(d), onUndo: undo });
$('cBoard').addEventListener('click', e => {
  const b = e.target.closest('[data-t]'); if (!b) return;
  const t = +b.dataset.t;
  commit(t === 6 ? { ring: 'SB', n: 25 } : { ring: 'S', n: Cricket.TARGETS[t] });
});
function commit(dart) {
  if (!C.match || C.st.finished) return;
  const before = leg(), p = before.turn, t = Cricket.targetOf(dart);
  const r = Cricket.add(C.match, Cricket.dartEvent(dart));
  if (r.error) { live(r.error.message); return; }
  C.st = r.state; pad.reset();
  save(); render();
  if (C.st.last) { showEnd(); return; }
  const l = leg(), name = pname(p), dt = Board.short(dart);
  const what = t < 0 ? 'no mark' : l.marks[p][t] >= 3 && l.marks[p][t] - Cricket.marksOf(dart) < 3 ? `${Cricket.label(t)} closed` : Cricket.marksText(Math.min(3, l.marks[p][t])) + ` on ${Cricket.label(t)}`;
  const last = l.visits[l.visits.length - 1];
  if (!l.visit && last && last.playerIdx === p) live(`${name}: ${dt}, ${what}. ${plural(last.marks, 'mark')} this visit. ${pname(l.turn)} to throw.`);
  else live(`${dt}, ${what}.`);
}
function undo() {
  if (!C.match) return;
  if (!C.match.events.length) { live('Nothing to undo.'); return; }
  C.st = Cricket.undo(C.match); pad.reset();
  save(); render(); live('Undone.');
}

// ---------- Leg and match overlays (T009) ----------
const endDlg = $('cEndDlg');
function showEnd() {
  const st = C.st, L = st.last, l = st.legs[L.leg], n = C.match.playerIds.length, f = C.match.settings.format, w = L.legWinner;
  const nopts = C.match.settings.variant === 'nopoints', score = a => a.join('–');
  const rounds = Math.ceil(l.visits.length / n);
  let ttl, sub, head, rows, btns;
  const why = L.limit ? `Round limit reached: ${L.draw ? 'level on points and marks' : nopts ? 'most marks' : l.points.filter(x => x === l.points[w]).length > 1 ? 'level on points, most marks' : 'most points'}. ` : '';
  if (L.matchWinner !== undefined) {
    ttl = n === 1 ? `All closed in ${plural(l.visitsBy[0], 'visit')}` : `${pname(w)} wins${f.type === 'leg' ? '' : ' the match'}`;
    sub = why + (n === 1 ? `MPR ${mpr(st.players[0].marks, st.players[0].visits)}.` : f.type === 'leg' ? `In ${plural(rounds, 'round')}.` : f.type === 'sets' ? `Sets ${score(st.setsWon)}.` : `Legs ${score(st.legsWonTotal)}.`);
    head = `<tr><th>Player</th><th>MPR</th><th>Marks</th>${nopts ? '' : '<th>Points</th>'}${f.type === 'leg' ? '' : '<th>Legs</th>'}</tr>`;
    rows = st.players.map((p, i) => `<tr><td>${esc(pname(i))}</td><td><b>${mpr(p.marks, p.visits)}</b></td><td>${p.marks}</td>${nopts ? '' : `<td>${p.points}</td>`}${f.type === 'leg' ? '' : `<td>${st.legsWonTotal[i]}</td>`}</tr>`).join('');
    btns = '<button class="ghost" data-ce="undo">Undo</button><button class="ghost" data-ce="new">New match</button><button class="primary" data-ce="rematch">Rematch</button>';
  } else {
    const setWon = L.setWinner !== undefined;
    ttl = L.draw ? `Leg ${l.index + 1} drawn` : n === 1 ? `Leg ${l.index + 1} closed in ${plural(l.visitsBy[0], 'visit')}` : setWon ? `${pname(w)} wins set ${l.set + 1}` : `${pname(w)} wins leg ${l.legInSet + 1}`;
    const tally = f.type === 'sets' ? `Sets ${score(st.setsWon)}` + (setWon ? '' : ` · legs ${score(st.legsWon)}`) : `Legs ${score(st.legsWon)}`;
    sub = why + (L.draw ? 'It counts for nobody. ' : '') + `${tally}.` + (n > 1 ? ` ${pname(leg().starter)} throws first next.` : '');
    head = `<tr><th>Player</th><th>Leg MPR</th><th>Marks</th>${nopts ? '' : '<th>Points</th>'}</tr>`;
    rows = C.match.playerIds.map((_, i) => `<tr><td>${esc(pname(i))}</td><td><b>${mpr(l.marksBy[i], l.visitsBy[i])}</b></td><td>${l.marksBy[i]}</td>${nopts ? '' : `<td>${l.points[i]}</td>`}</tr>`).join('');
    btns = `<button class="ghost" data-ce="undo">Undo</button><button class="primary" data-ce="next">Next ${setWon ? 'set' : 'leg'}</button>`;
  }
  $('ceTitle').textContent = ttl; $('ceSub').textContent = sub;
  $('ceTable').innerHTML = head + rows; $('ceBtns').innerHTML = btns;
  endDlg.showModal(); endDlg.querySelector('.primary').focus();
}
$('ceBtns').addEventListener('click', e => {
  const b = e.target.closest('[data-ce]'); if (!b) return;
  const k = b.dataset.ce, m = C.match;
  endDlg.close();
  if (k === 'undo') undo();
  else if (k === 'new') leave();
  else if (k === 'rematch') start(Cricket.newMatch({ playerIds: m.playerIds.slice(1).concat(m.playerIds[0]), settings: m.settings }));
  else render();
});
endDlg.addEventListener('close', () => { if (C.match && C.match.status === 'finished') C.hooks.onLeave(); });
async function leave() {
  C.match = null; C.st = null;
  if (Store.mode) await Store.meta.set('currentMatchId', null).catch(() => {});
  C.hooks.onLeave();
}

// ---------- Match menu: rules and abandon ----------
const menuDlg = $('cMenuDlg');
function rulesText() {
  const s = C.match.settings, f = s.format;
  return `Cricket, ${s.variant === 'nopoints' ? 'no points: first to close everything wins' : 'with points'}` +
    (s.roundLimit ? `, ${s.roundLimit}-round limit` : '') +
    (f.type === 'leg' ? '' : f.type === 'legs' ? `, first to ${f.legs} legs` : `, first to ${f.sets} sets of ${f.legs} legs`) + '.';
}
function renderMenu(confirming) {
  $('cmTitle').textContent = confirming ? 'Abandon this match?' : 'Match';
  $('cmSub').textContent = confirming ? 'The match ends here and is kept as abandoned, so it does not count in stats. Undo cannot bring it back.' : rulesText();
  $('cmBtns').innerHTML = confirming
    ? '<button class="ghost" data-cm="back">Keep playing</button><button class="ghost danger" data-cm="abandon" style="margin-left:auto">Abandon match</button>'
    : '<button class="ghost" data-cm="ask">Abandon match…</button><button class="primary" data-cm="close" style="margin-left:auto">Keep playing</button>';
}
$('cmBtns').addEventListener('click', async e => {
  const b = e.target.closest('[data-cm]'); if (!b) return;
  const k = b.dataset.cm;
  if (k === 'ask') { renderMenu(true); menuDlg.querySelector('[data-cm=back]').focus(); }
  else if (k === 'back') renderMenu(false);
  else if (k === 'abandon') {
    C.match.status = 'abandoned'; C.match.abandonedAt = Date.now();
    await save(); menuDlg.close(); C.match = null; C.st = null; C.hooks.onLeave('Match abandoned.');
  } else menuDlg.close();
});

// ---------- Interface for play-ui.js ----------
function start(match) {
  C.match = match; C.st = Cricket.replay(match);
  save(); C.hooks.onLeave(); // play-ui re-renders and shows this screen
  live(`Cricket. ${pname(leg().turn)} to throw first.`);
}
window.CricketUI = {
  init(hooks) { Object.assign(C.hooks, hooks); },
  active: () => !!C.match && (C.match.status === 'in-progress' || endDlg.open),
  start,
  resume(match) { C.st = Cricket.replay(match); C.match = match; },
  render,
  menu() { renderMenu(false); menuDlg.showModal(); },
};
}
