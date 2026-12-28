// Play tab: X01 match setup and game screens (spec 001, Phase 2).
// The rules live in js/x01.js; this file only draws, collects input and saves.
{
const MAX_SEATS = 4;
const OUT_LABEL = { double: 'double-out', master: 'master-out', straight: 'straight-out' };
const P = {
  ready: false, players: [], seats: [], settings: X01.normalizeSettings({}),
  game: 'x01', cricket: Cricket.normalizeSettings({}), // spec 002: the game picked in setup, and Cricket's options
  match: null, st: null, mode: 'total',
  skill: {}, showStd: false, // spec 003: each player's spread for checkout advice; standard route revealed
};

// ---------- Helpers ----------
const nameOf = id => { const p = P.players.find(p => p.id === id); return p ? p.name : 'Player'; };
const pname = i => nameOf(P.match.playerIds[i]);
const leg = () => X01.current(P.st);
const avg = (pts, darts) => darts ? (3 * pts / darts).toFixed(1) : '–';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const onPlay = () => Router.current() === 'play';
function live(text) { const el = $('gLive'); el.textContent = ''; requestAnimationFrame(() => { el.textContent = text; }); }
const isBot = id => { const p = P.players.find(x => x.id === id); return !!(p && p.isBot); };
let botRun = null; // spec 006: the bot visit on screen: { p, darts, shown, timer }
const botTurn = () => !!(P.match && P.st && !P.st.finished && P.match.status === 'in-progress' && isBot(P.match.playerIds[leg().turn]));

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
  const s = P.settings, f = s.format, cr = P.game === 'cricket';
  $('pLoading').hidden = P.ready;
  seg($('oGame'), [['x01', 'X01'], ['cricket', 'Cricket']], P.game, v => { P.game = v; $('pMsg').textContent = ''; renderSetup(); });
  $('optStart').hidden = cr; $('optInOut').hidden = cr; $('optCricket').hidden = !cr; $('optVoice').hidden = cr; // 007: X01 calls only
  seg($('oVar'), [['points', 'Points'], ['nopoints', 'No points']], P.cricket.variant, v => { P.cricket.variant = v; renderSetup(); });
  seg($('oLimit'), Cricket.LIMITS.map(v => [v, v ? v : 'None']), P.cricket.roundLimit, v => { P.cricket.roundLimit = +v; renderSetup(); });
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
  $('seats').innerHTML = P.seats.map((id, i) => `<li><span>${esc(nameOf(id))}${isBot(id) ? '<em class="bt">computer</em>' : ''}</span>
    <button type="button" data-up="${i}" aria-label="Move ${esc(nameOf(id))} up" ${i === 0 ? 'disabled' : ''}>↑</button>
    <button type="button" data-out="${i}" aria-label="Remove ${esc(nameOf(id))}">✕</button></li>`).join('');
  const full = P.seats.length >= MAX_SEATS ? 'disabled' : '', noBot = full || (cr ? 'disabled' : '');
  const bench = P.players.filter(p => !p.isBot && !P.seats.includes(p.id));
  const bots = P.players.filter(p => p.isBot && !P.seats.includes(p.id));
  $('bench').innerHTML = bench.map(p => `<button type="button" class="chip add" data-in="${p.id}" ${full}>${esc(p.name)}</button>`).join('') +
    bots.map(p => `<button type="button" class="chip add bot" data-in="${p.id}" ${noBot}>${esc(p.name)}</button>`).join('') +
    `<button type="button" class="chip addbot" id="addBot" ${noBot}>Add Dartbot…</button>` +
    (P.seats.length > 1 ? '<button type="button" class="chip" id="shuffle">Random order</button>' : '');
  $('pAdd').hidden = P.seats.length >= MAX_SEATS;
  const botSeated = cr && P.seats.some(isBot); // 002 plan: Dartbots play X01 only
  $('startMatch').disabled = !P.ready || !P.seats.length || botSeated;
  $('startMatch').textContent = !P.seats.length ? 'Pick at least one player' : botSeated ? 'Dartbots play X01 only' : cr ? 'Start Cricket' : `Start ${s.startScore}`;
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
  if (b.id === 'addBot') { openBot(); return; }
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
function saveSetup() {
  if (Store.mode) Store.meta.set('x01Setup', { settings: P.settings, seats: P.seats, game: P.game, cricket: P.cricket }).catch(() => {});
}
function startMatch(seats) {
  stopBot();
  if (P.game === 'cricket') {
    saveSetup();
    CricketUI.start(Cricket.newMatch({ playerIds: seats, settings: Object.assign({}, P.cricket, { format: P.settings.format }) }));
    return;
  }
  P.match = X01.newMatch({ playerIds: seats, settings: P.settings });
  P.match.seed = Math.floor(Math.random() * 4294967296); // 006 FR-006: each match has its own seed for the bots
  P.settings = JSON.parse(JSON.stringify(P.match.settings));
  P.st = X01.replay(P.match);
  saveSetup();
  saveMatch(); render(); loadSkills();
  live(`${pname(0)} to throw first.`);
}

// ---------- Game (T020, T024) ----------
const vpad = Entry.visitPad($('vpad'), { onEnter: onTotal, onUndo: undo });
const keypad = Entry.keypad($('dpad'), { onDart: d => commit(X01.dartEvent(d)), onUndo: undo });
let tapPt = null;
Entry.tap($('gboard'), {
  enabled: () => P.mode === 'board' && P.st && !P.st.finished && !botTurn(),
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
  const cr = CricketUI.active(), game = !cr && !!P.match && (P.match.status === 'in-progress' || $('endDlg').open);
  $('pSetup').hidden = game || cr; $('pGame').hidden = !game; $('cGame').hidden = !cr; $('gMenu').hidden = !game && !cr;
  if (!game && !cr && onPlay()) $('title').textContent = 'Play';
  if (cr) CricketUI.render(); else if (game) renderGame(); else renderSetup();
}
CricketUI.init({ players: () => P.players, onLeave: msg => { render(); if (msg) $('pMsg').textContent = msg; } });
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
    const bd = botRun && botRun.p === i ? botRun.darts.slice(0, botRun.shown) : null;
    const darts = bd ? `<div class="vd" aria-label="This visit">${[0, 1, 2].map(k => bd[k] ? `<i>${Board.short(bd[k])}</i>` : '<i class="e">–</i>').join('')}</div>`
      : on && P.mode !== 'total' && !isBot(id) ? `<div class="vd" aria-label="This visit">${[0, 1, 2].map(k => v && v.darts[k] ? `<i>${Board.short(v.darts[k])}</i>` : '<i class="e">–</i>').join('')}</div>` : '';
    return `<div class="pcard${on ? ' on' : ''}" aria-current="${on ? 'true' : 'false'}">
      <div class="nm"><span>${esc(nameOf(id))}</span>${on ? '<em class="tt">to throw</em>' : ''}</div>
      <div class="rem" aria-label="${rem} left">${rem}</div>
      <div class="meta">${won}<span>Avg <b>${ps.darts ? ps.avg.toFixed(1) : '–'}</b></span><span class="xd">Darts <b>${l.dartsBy[i]}</b></span>${last ? `<span>Last ${last.bust ? '<span class="bust">bust</span>' : `<b>${last.total}</b>`}</span>` : ''}${notIn}</div>
      ${darts}</div>`;
  }).join('');
  renderCheckout(st, l, s);
  document.querySelectorAll('#gMode [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === P.mode)));
  const bt = botTurn();
  $('vpad').hidden = bt || P.mode !== 'total'; $('dpad').hidden = bt || P.mode !== 'darts'; $('bpad').hidden = !bt && P.mode !== 'board';
  $('bpad').classList.toggle('botturn', bt); $('gMode').hidden = bt;
  if (bt) $('gread').textContent = botRun && botRun.shown ? botRun.darts.slice(0, botRun.shown).map(d => Board.short(d)).join(' · ') : `${pname(leg().turn)} is throwing…`;
  else if (P.mode === 'board' && !tapPt) $('gread').textContent = '';
  if (bt || P.mode === 'board') drawBoard();
  setTimeout(maybeBot, 0);
}
// Spec 003: the checkout line for the player to throw, updated after every dart.
// Standard mode (T005): the standard route. Skill-aware mode (T016, T018): the first aim for this player's
// spread, the chance of finishing this visit and the follow-up; set-up advice above 170 and on bogeys.
// Nothing before a double-in is hit. While the player's model is being built, the standard route shows
// with "working…".
const skillFor = id => { const p = P.players.find(x => x.id === id); const k = P.skill[id]; return p && p.checkout && p.checkout.on && k ? k : null; };
const aimName = a => a.label;
function renderCheckout(st, l, s) {
  const el = $('checkout');
  let html = '', say = '';
  if (!st.finished && window.Checkout) {
    const i = l.turn, v = l.visit && l.visit.playerIdx === i ? l.visit : null;
    const rem = l.remaining[i] - (v ? v.scored : 0), left = 3 - (v ? v.darts.length : 0);
    const open = s.checkIn !== 'double' || l.checkedIn[i];
    const a = open && rem <= 170 ? Checkout.advice(s.checkOut, rem, left) : null;
    const k = open && window.Advice ? skillFor(P.match.playerIds[i]) : null;
    const m = k ? Advice.get(k.S, s.checkOut) : null;
    const sk = m ? SkillCheckout.advise(m, rem, left) : null;
    const std = () => {
      if (a && a.route) {
        html = `<span>Out</span>${a.route.map(d => `<b>${Checkout.name(d)}</b>`).join('<i>·</i>')}`;
        say = `Checkout ${Checkout.label(a.route).replace(/ · /g, ', ')}`;
      } else if (a && a.setup) {
        const why = left === 3 ? 'No 3-dart finish' : `No finish with ${left} dart${left > 1 ? 's' : ''}`;
        html = `<span>${why} · aim</span><b>${Checkout.name(a.setup)}</b>`;
        say = `${why}. Aim ${Checkout.name(a.setup)}`;
      }
    };
    if (k && !m) {
      std();
      if (html) html += '<small class="cowork">working…</small>';
      else { html = '<small class="cowork">Working out advice for your accuracy…</small>'; say = 'Working out advice for your accuracy'; }
    } else if (sk && P.showStd && a) {
      std();
      html += '<button class="cosw" data-co="skill">Your route</button>';
    } else if (sk && sk.aim) {
      const pct = sk.p > 0 && sk.pct < 1 ? 'under 1%' : `${sk.pct}%`;
      html = `<span>Aim</span><b>${aimName(sk.aim)}</b><span>${pct} this visit</span>` +
        (sk.next ? `<small>then ${aimName(sk.next)}</small>` : '') +
        (a ? '<button class="cosw" data-co="std">Standard</button>' : '');
      say = `Aim ${aimName(sk.aim)}, ${pct} chance to finish this visit` + (sk.next ? `, then ${aimName(sk.next)}` : '');
    } else if (sk && sk.setup) {
      html = `<span>Setup · aim</span><b>${aimName(sk.setup)}</b><small>leaves you best placed</small>` +
        (a ? '<button class="cosw" data-co="std">Standard</button>' : '');
      say = `Setup: aim ${aimName(sk.setup)}, it leaves you best placed`;
    } else std();
  }
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; el.setAttribute('aria-label', say); }
  el.classList.toggle('empty', !html);
}
// T018: "Standard" shows the standard route next to a skill-aware one, "Your route" goes back
$('checkout').addEventListener('click', e => {
  const b = e.target.closest('[data-co]'); if (!b) return;
  P.showStd = b.dataset.co === 'std'; renderGame();
});
// The spread each player in the match uses (T015); their models are built in the background
async function loadSkills() {
  if (!P.match || !window.Advice || !Store.mode) return;
  try {
    const sessions = await Store.all('sessions');
    P.match.playerIds.forEach(id => {
      const p = P.players.find(x => x.id === id);
      P.skill[id] = p && !p.isBot ? Advice.skillOf(p, sessions) : null;
      const k = skillFor(id);
      if (k) Advice.ensure(k.S, P.match.settings.checkOut);
    });
  } catch (e) { console.warn('Checkout advice unavailable', e); }
  if (P.st && !$('pGame').hidden) renderGame();
}
if (window.Advice) {
  bus.on('advice', () => { if (P.st && !$('pGame').hidden) renderGame(); });
  bus.on('fit', () => { if (P.match) loadSkills(); });
}
function drawBoard() {
  const cv = $('gboard'); if (!cv.offsetParent || !P.st) return;
  const { ctx, s } = Board.setup(cv); Board.drawPhysical(ctx);
  if (botTurn()) {
    const r = botRun, shown = r ? r.darts.slice(0, r.shown) : [], next = r && r.darts[r.shown];
    if (next) { const a = Bot.centre(next.aim); Board.crosshair(ctx, a.x, a.y); }
    shown.forEach(d => Board.marker(ctx, d.x, d.y, s));
    return;
  }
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
  P.st = r.state; vpad.clear(); keypad.reset(); P.showStd = false;
  saveMatch(); renderGame(); announce();
  if (P.st.last) showEnd();
  call();
  return true;
}
// Spec 007 T004: after a visit (human or bot) or a won leg, tell the voice caller what happened. Nothing
// mid-visit, and nothing for a leg abandoned at the visit cap.
function call() {
  const st = P.st, L = st.last;
  if (L) { if (!L.abandoned) bus.emit('call', { won: L.matchWinner !== undefined ? 'match' : L.setWinner !== undefined ? 'set' : 'leg' }); return; }
  const l = leg(), last = l.visits[l.visits.length - 1];
  if (l.visit || !last) return;
  const p = l.turn, rem = l.remaining[p];
  bus.emit('call', {
    total: last.total, bust: last.bust,
    next: { name: P.match.playerIds.length > 1 ? pname(p) : null, remaining: rem, finishable: l.checkedIn[p] && rem <= 170 && X01.minDartsToFinish(st.rule, rem) <= 3 },
  });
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
// 006 T011: Undo takes back the player's last entry. Bot darts after it go too, and a bot visit on screen
// stops; the bot then throws again from the same seed and dart number, so it lands the same darts.
function undo() {
  if (!P.match) return;
  stopBot();
  const ev = P.match.events;
  if (!ev.some(e => !e.bot)) { live('Nothing to undo.'); if (P.mode === 'total') vpad.message('Nothing to undo yet.'); renderGame(); return; }
  while (ev[ev.length - 1].bot) X01.undo(P.match);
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
  if (L.abandoned) { // 006 FR-009
    title = `Leg abandoned after ${X01.VISIT_CAP} visits`;
    sub = `No one wins it, and it is left out of stats.${n > 1 ? ` ${pname(leg().starter)} throws first next.` : ''}`;
    head = '<tr><th>Player</th><th>Darts</th><th>Left</th></tr>';
    rows = P.match.playerIds.map((id, i) => `<tr><td>${esc(pname(i))}</td><td>${l.dartsBy[i]}</td><td>${l.remaining[i]}</td></tr>`).join('');
    buttons = '<button class="ghost" data-end="undo">Undo</button><button class="primary" data-end="next">Next leg</button>';
  } else if (L.matchWinner !== undefined) {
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
endDlg.addEventListener('close', () => {
  if (P.st && P.st.finished && P.match.status === 'finished' && !$('pGame').hidden) render();
  setTimeout(maybeBot, 0);
});
async function leaveMatch() {
  stopBot();
  P.match = null; P.st = null;
  if (Store.mode) await Store.meta.set('currentMatchId', null).catch(() => {});
  render();
}

// ---------- Match menu: abandon (FR-041) ----------
const menuDlg = $('menuDlg');
function renderMenu(confirming) {
  $('menuTitle').textContent = confirming ? 'Abandon this match?' : 'Match';
  $('menuSub').textContent = confirming ? 'The match ends here and is kept as abandoned, so it does not count in stats. Undo cannot bring it back.' : formatInfo(P.st);
  renderAdviceSettings(confirming);
  renderBotSettings(confirming);
  $('menuBtns').innerHTML = confirming
    ? '<button class="ghost" data-menu="back">Keep playing</button><button class="ghost danger" data-menu="abandon" style="margin-left:auto">Abandon match</button>'
    : '<button class="ghost" data-menu="ask">Abandon match…</button><button class="primary" data-menu="close" style="margin-left:auto">Keep playing</button>';
}
$('gMenu').onclick = () => { if (CricketUI.active()) { CricketUI.menu(); return; } renderMenu(false); menuDlg.showModal(); };

// T017: per-player skill-aware checkouts (FR-010). The switch shows once the player has a spread, from
// 10+ darts in the aim coach or set by hand here.
const fmt1 = v => (Math.round(v * 10) / 10).toFixed(1);
function renderAdviceSettings(hide) {
  const box = $('menuAdvice');
  box.hidden = hide || !window.Advice;
  if (box.hidden) return;
  const ids = P.match.playerIds.filter((id, i, a) => a.indexOf(id) === i);
  box.innerHTML = '<h3>Checkout advice</h3>' + ids.map(id => {
    const p = P.players.find(x => x.id === id); if (!p || p.isBot) return '';
    const cfg = p.checkout || {}, k = P.skill[id], hand = cfg.sigma != null;
    const from = k ? (hand ? `Spread set by hand: ${fmt1(k.sigma)} mm.` : `Spread from the aim coach: ${fmt1(k.sigma)} mm, from your last session.`)
      : 'Throw 10 darts in the aim coach, or set your spread by hand, to get advice for your accuracy.';
    const sw = k ? `<label class="tog"><input type="checkbox" data-adv="on" data-id="${id}"${cfg.on ? ' checked' : ''}> Skill-aware checkouts</label>` : '';
    const slider = hand
      ? `<div class="advsl"><input type="range" min="3" max="80" step="1" value="${Math.round(cfg.sigma)}" data-adv="sigma" data-id="${id}" aria-label="${esc(p.name)}'s spread in mm"><output>${Math.round(cfg.sigma)} mm</output></div>`
      : '';
    const link = hand ? `<button class="link" data-adv="aim" data-id="${id}">Use the aim coach instead</button>` : `<button class="link" data-adv="hand" data-id="${id}">Set spread by hand</button>`;
    return `<div class="advp"><b>${esc(p.name)}</b>${sw}<p class="sub">${from}</p>${slider}${link}</div>`;
  }).join('');
}
async function setAdvice(id, cfg) {
  const p = P.players.find(x => x.id === id);
  const next = Object.assign({ on: false, sigma: null }, p.checkout, cfg);
  Object.assign(p, await Store.players.setCheckout(id, next));
  await loadSkills();
  renderAdviceSettings(false);
}
$('menuAdvice').addEventListener('change', e => {
  const t = e.target, id = t.dataset.id; if (!id) return;
  if (t.dataset.adv === 'on') setAdvice(id, { on: t.checked });
  else if (t.dataset.adv === 'sigma') setAdvice(id, { sigma: +t.value, on: true });
});
$('menuAdvice').addEventListener('input', e => {
  const t = e.target; if (t.dataset.adv === 'sigma') t.nextElementSibling.textContent = `${t.value} mm`;
});
$('menuAdvice').addEventListener('click', e => {
  const b = e.target.closest('button[data-adv]'); if (!b) return;
  const id = b.dataset.id, k = P.skill[id];
  if (b.dataset.adv === 'hand') setAdvice(id, { sigma: k ? Math.round(k.sigma) : 25, on: true });
  else setAdvice(id, { sigma: null });
});
$('menuBtns').addEventListener('click', async e => {
  const b = e.target.closest('[data-menu]'); if (!b) return;
  const k = b.dataset.menu;
  if (k === 'ask') { renderMenu(true); menuDlg.querySelector('[data-menu=back]').focus(); }
  else if (k === 'back') renderMenu(false);
  else if (k === 'abandon') {
    stopBot(); P.match.status = 'abandoned'; P.match.abandonedAt = Date.now();
    await saveMatch(); menuDlg.close(); P.match = null; P.st = null; render();
    $('pMsg').textContent = 'Match abandoned.';
  } else menuDlg.close();
});

// ---------- Dartbot (spec 006) ----------
// On a bot's turn its visit is worked out at once (Bot.dartsFor, seeded by the match and the dart number),
// then shown one dart at a time on the board, and committed as ordinary dart events tagged bot when the
// last dart has been seen (T010). The animation is view-only: nothing is saved until the commit.
const PACE = 800, HOLD = 1300;
const botSkill = p => p.botSkill || Bot.skill(p.botShape || 'oval', Bot.sigmaForLevel(p.botShape || 'oval', p.botLevel || 50));
const reducedMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function matchSeed(m) {
  if (m.seed != null) return m.seed;
  let h = 2166136261; for (const c of m.id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
function stopBot() { if (botRun) { clearTimeout(botRun.timer); botRun = null; } }
function maybeBot() {
  if (botRun || !botTurn() || !onPlay() || $('pGame').hidden || endDlg.open || askDlg.open) return;
  const p = leg().turn, bot = P.players.find(x => x.id === P.match.playerIds[p]);
  const darts = Bot.dartsFor(P.st, p, botSkill(bot), matchSeed(P.match), P.match.events.length);
  const fast = P.botFast || reducedMotion();
  const run = botRun = { p, darts, shown: fast ? darts.length : 0, timer: 0 };
  const next = () => {
    if (botRun !== run) return;
    if (run.shown < run.darts.length) {
      run.shown++; renderGame();
      const d = run.darts[run.shown - 1];
      live(`${pname(p)}: ${Board.short(d)}${d.aim && Board.short(d.aim) !== Board.short(d) ? `, aiming ${Board.short(d.aim)}` : ''}.`);
      run.timer = setTimeout(next, run.shown < run.darts.length ? PACE : HOLD);
    } else finishBot(run);
  };
  renderGame();
  if (fast) { live(`${pname(p)}: ${darts.map(d => Board.short(d)).join(', ')}.`); run.timer = setTimeout(() => finishBot(run), HOLD); }
  else run.timer = setTimeout(next, PACE);
}
function finishBot(run) {
  if (botRun !== run) return;
  botRun = null;
  let st = null;
  for (const d of run.darts) {
    const e = X01.dartEvent(d); e.bot = 1;
    const r = X01.add(P.match, e);
    if (r.error) { console.error('Bot dart refused', r.error); break; }
    st = r.state;
  }
  if (!st) return;
  P.st = st; P.showStd = false;
  saveMatch(); renderGame(); announce();
  if (P.st.last) showEnd();
  call();
}
// Match menu: the bot's pace (FR-005)
function renderBotSettings(hide) {
  const box = $('menuBot');
  box.hidden = hide || !P.match.playerIds.some(isBot);
  if (box.hidden) return;
  box.innerHTML = `<h3>Dartbot</h3><label class="tog"><input type="checkbox" id="botFast"${P.botFast ? ' checked' : ''}> Fast: show the whole visit at once</label>` +
    (reducedMotion() ? '<p class="sub">Your device asks for reduced motion, so bot visits always show at once.</p>' : '');
}
$('menuBot').addEventListener('change', e => {
  if (e.target.id !== 'botFast') return;
  P.botFast = e.target.checked;
  if (Store.mode) Store.meta.set('botFast', P.botFast).catch(() => {});
});

// "Add Dartbot" (T012): a level from 20 to 110 and a spread shape, or a player's own level (FR-007)
const botDlg = $('botDlg');
const BD = { level: 50, shape: 'oval', mine: null, people: [] };
async function mineOf(p, sessions, matches) {
  const s = sessions.filter(x => x.playerId === p.id && !x.sample && x.throws && x.throws.length >= 10).sort((a, b) => b.created - a.created)[0];
  const o = {};
  if (s) { o.gfit = s.gfit; o.fit = s.fit || Darts.fitSimple(s.throws); }
  else if (window.Stats) {
    const es = Stats.entriesFor(matches, p.id).slice(-10), d = es.reduce((a, e) => a + e.s.darts, 0);
    if (d) o.recentAvg = 3 * es.reduce((a, e) => a + e.s.points, 0) / d;
    o.matches = es.length;
  }
  const k = Bot.skillForPlayer(o);
  if (!k) return null;
  const sx = Math.sqrt(k.S[0]), sy = Math.sqrt(k.S[2]);
  k.text = k.source === 'general fit' ? `${esc(p.name)}'s spread from the aim coach: ${Math.round(sx)} mm across, ${Math.round(sy)} mm up and down.`
    : k.source === 'simple fit' ? `${esc(p.name)}'s spread from the aim coach: ${Math.round(sx)} mm, the same in every direction.`
    : `${esc(p.name)}'s average over the last ${plural(o.matches, 'match')} is ${o.recentAvg.toFixed(1)}, so the bot plays at level ${k.level}.`;
  return k;
}
async function openBot() {
  BD.mine = null; BD.people = [];
  try {
    const [sessions, matches] = await Promise.all([Store.all('sessions'), Store.all('matches')]);
    for (const p of P.players.filter(x => !x.isBot)) { const k = await mineOf(p, sessions, matches); if (k) BD.people.push({ p, k }); }
  } catch (e) { console.warn(e); }
  renderBot(); botDlg.showModal();
}
function renderBot() {
  const mine = BD.mine && BD.people.find(x => x.p.id === BD.mine);
  $('botLevel').value = BD.level; $('botLvOut').textContent = mine ? '–' : BD.level;
  seg($('botShape'), [['oval', 'Oval'], ['round', 'Round']], mine ? '' : BD.shape, v => { BD.shape = v; BD.mine = null; renderBot(); });
  $('botMine').innerHTML = BD.people.map(x => `<button type="button" class="chip mine" data-mine="${x.p.id}" aria-pressed="${x.p.id === BD.mine}">${esc(x.p.name)}</button>`).join('');
  $('botMineBox').hidden = !BD.people.length;
  $('botNote').innerHTML = mine ? mine.k.text
    : (BD.shape === 'oval' ? 'Oval: darts scatter one and a half times more up and down than sideways, like most players. '
      : 'Round: darts scatter the same in every direction. ') + (BD.people.length ? '' : 'To play your own level, throw 10 darts in the aim coach or finish an X01 match.');
}
$('botLevel').addEventListener('input', e => { BD.level = +e.target.value; BD.mine = null; renderBot(); });
$('botMine').addEventListener('click', e => { const b = e.target.closest('[data-mine]'); if (!b) return; BD.mine = BD.mine === b.dataset.mine ? null : b.dataset.mine; renderBot(); });
$('botCancel').onclick = () => botDlg.close();
$('botAdd').onclick = async () => {
  const mine = BD.mine && BD.people.find(x => x.p.id === BD.mine);
  let spec, old;
  if (mine) {
    old = P.players.find(x => x.isBot && x.botFor === mine.p.id);
    spec = { name: `Dartbot · ${mine.p.name}`, botFor: mine.p.id, botSkill: mine.k.S, botSource: mine.k.source, botLevel: mine.k.level || null, botShape: null };
  } else {
    old = P.players.find(x => x.isBot && !x.botFor && x.botLevel === BD.level && (x.botShape || 'oval') === BD.shape);
    spec = { name: `Dartbot ${BD.level}${BD.shape === 'round' ? ' round' : ''}`, botLevel: BD.level, botShape: BD.shape, botSkill: null };
  }
  const p = await Store.players.saveBot(Object.assign({}, old, spec));
  P.players = P.players.filter(x => x.id !== p.id).concat(p);
  if (!P.seats.includes(p.id) && P.seats.length < MAX_SEATS) P.seats.push(p.id);
  botDlg.close(); $('pMsg').textContent = ''; renderSetup(); bus.emit('players');
};

// ---------- Loading and resume (T023, AS-10) ----------
async function loadPlayers() { P.players = await Store.players.list(); }
async function init() {
  await Store.opened;
  try {
    await loadPlayers();
    const setup = await Store.meta.get('x01Setup');
    if (setup) {
      P.settings = X01.normalizeSettings(setup.settings); P.seats = (setup.seats || []).slice(0, MAX_SEATS);
      P.game = setup.game === 'cricket' ? 'cricket' : 'x01'; P.cricket = Cricket.normalizeSettings(setup.cricket);
    }
    if (!P.seats.length) { const me = await Store.currentPlayer(); if (me) P.seats = [me]; }
    P.botFast = !!(await Store.meta.get('botFast'));
    const mode = await Store.meta.get('x01Entry');
    P.mode = ['total', 'darts', 'board'].includes(mode) ? mode : 'total';
    const id = await Store.meta.get('currentMatchId');
    const m = id && await Store.get('matches', id);
    if (m && m.status === 'in-progress') {
      try { if (m.game === 'cricket') CricketUI.resume(m); else { P.st = X01.replay(m); P.match = m; loadSkills(); } }
      catch (e) { console.error(e); $('pResumeErr').hidden = false; $('pResumeErr').textContent = 'The last match could not be reopened: its saved entries are damaged.'; }
    }
  } catch (e) { console.error('Play failed to load', e); }
  P.ready = true;
  // A match in progress opens on launch, when no other screen was asked for
  if ((P.match || CricketUI.active()) && !location.hash) { history.replaceState(null, '', '#play'); Router.route(); }
  else if (onPlay()) render();
}
Router.on('play', () => render());
bus.on('players', async () => { await loadPlayers(); if (P.ready && !$('pSetup').hidden) renderSetup(); });
const ro = new ResizeObserver(() => { if (P.mode === 'board' && onPlay()) requestAnimationFrame(drawBoard); });
ro.observe($('main'));
renderSetup();
init();
}
