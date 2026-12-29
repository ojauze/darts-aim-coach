// Stats tab: overview, trends, records, history, doubles and export (spec 005, Phase 3).
// The maths lives in js/stats.js; this file loads, draws and saves.
{
const PAGE = 50, MAX_POINTS = 200;
const S = {
  ready: false, players: [], matches: [], sessions: [], pid: null,
  screen: 'overview', win: 5, bots: true, shown: PAGE, open: null, game: 'x01', // game: spec 002, the overview's game
  tDrill: null, tVar: null, dblSrc: 'all', // spec 008: Training drill and variant; Doubles source
  lastBackup: null, snoozeUntil: null, kept: null, // spec 005 FR-042, FR-043
};
const nameOf = id => { const p = S.players.find(p => p.id === id); return p ? p.name : 'Deleted player'; };
const isBotMatch = m => m.playerIds.some(id => { const p = S.players.find(p => p.id === id); return p && p.isBot; });
const f1 = v => v === null || v === undefined ? '–' : v.toFixed(1);
const pct = v => v === null || v === undefined ? '–' : Math.round(100 * v) + '%';
const plural = (n, w) => `${n} ${n === 1 ? w : /(ch|sh|s|x)$/.test(w) ? w + 'es' : w + 's'}`;
const thisYear = new Date().getFullYear();
function when(t, withTime) {
  const d = new Date(t), o = { day: 'numeric', month: 'short' };
  if (d.getFullYear() !== thisYear) o.year = 'numeric';
  return d.toLocaleDateString(undefined, o) + (withTime ? ', ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '');
}
const onStats = () => Router.current() === 'stats';

// ---------- Loading (T009, T010) ----------
async function load() {
  await Store.opened;
  const [players, matches, sessions, cur, win, lastBackup, snooze, kept] = await Promise.all([
    Store.players.list(), Store.all('matches'), Store.all('sessions'), Store.currentPlayer(), Store.meta.get('statsWindow'),
    Store.meta.get('lastBackup'), Store.meta.get('backupSnooze'), Store.keeping,
  ]);
  S.lastBackup = lastBackup || null; S.snoozeUntil = snooze || null; S.kept = kept;
  S.players = players; S.matches = matches; S.sessions = sessions;
  if ([5, 10, 20].includes(win)) S.win = win;
  // T009: summaries from an older version (or from before 005) are recomputed once and saved back
  const ops = [];
  matches.forEach(m => {
    if (!Stats.isStale(m)) return;
    try { m.summary = Stats.summarize(m); ops.push({ store: 'matches', put: m }); } catch (e) { console.warn('Match', m.id, 'cannot be replayed', e); }
  });
  if (ops.length) Store.write(ops).catch(e => console.warn('Saving summaries failed', e));
  const known = id => players.some(p => p.id === id && !p.isBot);
  if (!known(S.pid)) S.pid = known(cur) ? cur : (players.find(p => !p.isBot) || {}).id || null;
  S.ready = true;
}
// T010: aim-coach σ per session, { date, sigma, playerId }; sessions under 10 darts are too noisy to plot
const sigmaCache = new Map();
function sigmaSeries(pid) {
  const out = [];
  S.sessions.forEach(s => {
    if (s.playerId !== pid || s.sample || !Array.isArray(s.throws) || s.throws.length < 10) return;
    const key = s.id + ':' + s.throws.length;
    let sigma = sigmaCache.get(key);
    if (sigma === undefined) {
      sigma = s.fit && s.fit.sigma ? s.fit.sigma : (() => { try { return Darts.fitSimple(s.throws).sigma; } catch (e) { return null; } })();
      sigmaCache.set(key, sigma);
    }
    if (sigma) out.push({ t: s.created, v: sigma, n: s.throws.length });
  });
  return out.sort((a, b) => a.t - b.t);
}
function myEntries() {
  const ms = S.bots ? S.matches : S.matches.filter(m => !isBotMatch(m));
  return Stats.entriesFor(ms, S.pid);
}
const myCricket = () => Stats.cricketEntriesFor(S.matches, S.pid);
const myTraining = () => window.TrainStats ? TrainStats.entries(S.matches, S.pid) : [];

// ---------- Render ----------
function render() {
  $('sLoading').hidden = S.ready;
  if (!S.ready) return;
  renderBackup();
  const humans = S.players.filter(p => !p.isBot);
  $('sPlayers').hidden = humans.length < 2;
  $('sPlayers').innerHTML = humans.map(p => `<button class="chip" data-p="${p.id}" aria-pressed="${p.id === S.pid}">${esc(p.name)}</button>`).join('');
  document.querySelectorAll('#sTabs [data-s]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.s === S.screen)));
  $('sBots').hidden = S.screen === 'doubles' || S.screen === 'coach' || !S.matches.some(m => m.status === 'finished' && isBotMatch(m));
  $('sBots').setAttribute('aria-pressed', String(S.bots));
  const entries = myEntries(), cricket = myCricket(), training = myTraining();
  // Spec 002 / 008: the overview shows X01, Cricket or Training; each choice appears once the player has one
  $('sGame').hidden = S.screen !== 'overview' || (!cricket.length && !training.length);
  document.querySelector('#sGame [data-g=cricket]').hidden = !cricket.length;
  document.querySelector('#sGame [data-g=train]').hidden = !training.length;
  if ((S.game === 'cricket' && !cricket.length) || (S.game === 'train' && !training.length)) S.game = 'x01';
  if (!entries.length && S.game === 'x01' && !S.gamePicked) S.game = cricket.length ? 'cricket' : training.length ? 'train' : 'x01';
  document.querySelectorAll('#sGame [data-g]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.g === S.game)));
  const cr = S.game === 'cricket', tr = S.game === 'train', none = cr ? !cricket.length : tr ? !training.length : !entries.length;
  if ((cr || tr) && S.screen === 'overview') $('sBots').hidden = true;
  $('sCricket').hidden = !cr || S.screen !== 'overview' || none;
  if (cr && S.screen === 'overview' && !none) renderCricket(cricket);
  $('sTrain').hidden = !tr || S.screen !== 'overview' || none;
  if (tr && S.screen === 'overview' && !none) renderTrain(training);
  $('sEmpty').hidden = !none || S.screen !== 'overview';
  $('sEmptySub').textContent = S.pid ? `Averages, checkout percentage, trends and records for ${nameOf(S.pid)} appear here after a finished match.` : 'Add a player in Play to start.';
  $('sOverview').hidden = S.screen !== 'overview' || none || cr || tr;
  $('sHistory').hidden = S.screen !== 'history';
  $('sDoubles').hidden = S.screen !== 'doubles';
  $('sCoach').hidden = S.screen !== 'coach';
  if (S.screen === 'coach') renderCoach();
  if (S.screen === 'overview' && !none && !cr) renderOverview(entries);
  if (S.screen === 'history') renderHistory(entries.concat(cricket));
  if (S.screen === 'doubles') renderDoubles();
}

// T011: overview figures (last 10 matches), records and big visits
function renderOverview(entries) {
  const last10 = Stats.aggregate(entries.slice(-10).map(e => e.s)), all = Stats.aggregate(entries.map(e => e.s));
  const multi = entries.filter(e => e.match.playerIds.length > 1), won = multi.filter(e => e.s.won).length;
  const tile = (v, label) => `<div><b>${v}</b><span>${label}</span></div>`;
  const span = entries.length > 10 ? 'last 10 matches' : entries.length === 1 ? 'one match' : `${entries.length} matches`;
  $('sFigures').innerHTML = tile(f1(last10.avg3), `average, ${span}`) + tile(f1(last10.first9), 'first 9') +
    tile(pct(last10.checkoutPct), last10.dartsAtDouble ? `checkout, ${last10.finishes} of ${last10.dartsAtDouble}` : 'checkout') +
    tile(entries.length, multi.length ? `matches, won ${won} of ${multi.length}` : plural(entries.length, 'match').replace(/^\d+ /, ''));
  $('sBands').innerHTML = ['180', '140+', '100+', '60+'].map(k => tile(all.bands[k], k === '180' ? '180s' : k)).join('');
  // Records (FR-022)
  const r = Stats.computeRecords(entries), row = (label, rec, text) => rec ? `<tr><td>${label}</td><td><b>${text}</b></td><td>${when(rec.date)}</td></tr>` : '';
  const legs = Object.keys(r.bestLeg).sort((a, b) => b - a).map(k => row(`Best ${k} leg`, r.bestLeg[k], plural(r.bestLeg[k].value, 'dart'))).join('');
  const rows = row('Highest finish', r.highestFinish, r.highestFinish && r.highestFinish.value) + legs +
    row('Best match average', r.bestAvg, r.bestAvg && r.bestAvg.value.toFixed(1)) + row('Most 180s in a match', r.most180s, r.most180s && r.most180s.value);
  $('sRecords').innerHTML = rows || '<tr><td>Records appear once you check out a leg.</td></tr>';
  drawTrends(entries);
}

// Spec 002 T010: Cricket overview: MPR over the last 10 matches, its trend, and records
function renderCricket(entries) {
  const tile = (v, label) => `<div><b>${v}</b><span>${label}</span></div>`;
  const last = entries.slice(-10), sum = k => last.reduce((a, e) => a + e.s[k], 0);
  const span = entries.length > 10 ? 'last 10 matches' : entries.length === 1 ? 'one match' : `${entries.length} matches`;
  const multi = entries.filter(e => e.match.playerIds.length > 1), won = multi.filter(e => e.s.won).length;
  const visits = sum('visits');
  $('scFigures').innerHTML = tile(visits ? (sum('marks') / visits).toFixed(2) : '–', `MPR, ${span}`) +
    tile(sum('marks'), `marks in ${plural(visits, 'visit')}`) +
    tile(entries.length, multi.length ? `matches, won ${won} of ${multi.length}` : plural(entries.length, 'match').replace(/^\d+ /, ''));
  const r = Stats.cricketRecords(entries), row = (label, rec, text) => rec ? `<tr><td>${label}</td><td><b>${text}</b></td><td>${when(rec.date)}</td></tr>` : '';
  $('scRecords').innerHTML = row('Best MPR (match)', r.bestMpr, r.bestMpr && r.bestMpr.value.toFixed(2)) + row('Most marks in a visit', r.mostMarks, r.mostMarks && r.mostMarks.value) || '<tr><td>Records appear after a finished match.</td></tr>';
  drawCricket(entries);
}
function drawCricket(entries) {
  if ($('sCricket').hidden) return;
  $('scWin').innerHTML = [5, 10, 20].map(w => `<button data-w="${w}" aria-pressed="${w === S.win}" aria-label="Rolling average over ${w} matches">${w}</button>`).join('');
  const pts = entries.filter(e => e.s.mpr !== null).slice(-MAX_POINTS).map(e => ({ t: e.date, v: e.s.mpr }));
  if (!pts.length) return;
  const roll = Stats.rolling(pts.map(p => p.v), S.win).map((v, i) => ({ t: pts[i].t, v })), lastR = roll[roll.length - 1].v;
  chart($('scChart'), 160, [
    { points: pts, kind: 'dots', color: getComputedStyle(document.body).color },
    { points: roll, kind: 'line', color: '#ff5a4d', label: `Last ${S.win}: ${lastR.toFixed(2)}` },
  ], pts[0].t, pts[pts.length - 1].t, 4);
  $('scChart').setAttribute('aria-label', `Marks per round over ${plural(pts.length, 'match')}. Rolling ${S.win}-match MPR now ${lastR.toFixed(2)}.`);
  $('scNote').textContent = `Dots are single matches; the red line averages the last ${S.win}. Every mark counts, on closed numbers too.`;
}

// ---------- Training (spec 008) ----------
function trainValue(drillId, o, v) {
  if (v === null || v === undefined) return '–';
  if (drillId === 'atc') return o.style === 'three' ? `${v.toFixed(1)} hits` : `${v.toFixed(1)} darts`;
  if (drillId === 'bobs27') return `${Math.round(v)} pts`;
  if (drillId === 'c121') return `${Math.round(v)}`;
  if (drillId === 'doubles' || drillId === 'target') return `${v.toFixed(1)}%`;
  if (['catch40', 'jdc', 'shanghai', 'halveit', 'highscore', 'rtw', 'numscore'].includes(drillId)) return `${Math.round(v)} pts`;
  if (drillId === 'd420') { const r = Math.round(v); return `${r < 0 ? '\u2212' + -r : r} left`; }
  if (drillId === 'a1') return `${v.toFixed(1)} rounds`;
  return v.toFixed(2);
}
const pctOf = (h, n) => n ? Math.round(100 * h / n) + '%' : '–';
function renderTrain(all) {
  const groups = TrainStats.groups(all);
  // FR-002: open on the latest attempt's drill and variant; keep the choice while it exists
  let g = groups.find(x => x.drillId === S.tDrill);
  if (!g) { const l = TrainStats.latest(all); g = groups.find(x => x.drillId === l.drillId); S.tDrill = g.drillId; S.tVar = l.variant; }
  if (!g.variants.some(v => v.key === S.tVar)) {
    const l = all.filter(e => e.drillId === g.drillId).pop(); S.tVar = l.variant;
  }
  $('stDrills').innerHTML = groups.map(x => `<button class="chip" data-td="${x.drillId}" aria-pressed="${x.drillId === S.tDrill}">${esc(x.name)}</button>`).join('');
  $('stVars').hidden = g.variants.length < 2 && !g.variants[0].label;
  $('stVars').innerHTML = g.variants.map(v => `<button class="chip" data-tv="${esc(v.key)}" aria-pressed="${v.key === S.tVar}">${esc(v.label || 'Standard')} (${v.count})</button>`).join('');
  const list = all.filter(e => e.drillId === S.tDrill && e.variant === S.tVar), s = TrainStats.summary(list), o = Drills.options(list[0].match);
  const tile = (v, label) => `<div><b>${v}</b><span>${label}</span></div>`;
  $('stFigures').innerHTML = tile(s.count, s.count === 1 ? 'attempt' : 'attempts') + tile(esc(s.best.match.summary.text), `best, ${when(s.best.date)}`) +
    tile(trainValue(S.tDrill, o, s.recent), s.count > 10 ? 'average, last 10' : 'average') + tile(esc(s.last.match.summary.text), `last, ${when(s.last.date)}`);
  drawTrain(list, s, o);
  $('stMore').innerHTML = trainMore(list, o);
}
function drawTrain(list, s, o) {
  if ($('sTrain').hidden) return;
  $('stWin').innerHTML = [5, 10, 20].map(w => `<button data-w="${w}" aria-pressed="${w === S.win}" aria-label="Rolling average over ${w} attempts">${w}</button>`).join('');
  const pts = list.slice(-MAX_POINTS).map(e => ({ t: e.date, v: e.value }));
  const roll = Stats.rolling(pts.map(p => p.v), S.win).map((v, i) => ({ t: pts[i].t, v })), lastR = roll[roll.length - 1].v;
  const lower = s.better === 'lower';
  chart($('stChart'), 160, [
    { points: pts, kind: 'dots', color: getComputedStyle(document.body).color },
    { points: roll, kind: 'line', color: '#ff5a4d', label: `Last ${S.win}: ${+lastR.toFixed(S.tDrill === 's99' ? 2 : 1)}` },
  ], pts[0].t, pts[pts.length - 1].t + (pts.length === 1 ? 1 : 0), 4);
  $('stChart').setAttribute('aria-label', `Score over ${plural(pts.length, 'attempt')}. Rolling ${S.win}-attempt average now ${trainValue(S.tDrill, o, lastR)}; ${lower ? 'lower' : 'higher'} is better.`);
  $('stNote').textContent = `Dots are single attempts; the red line averages the last ${S.win}. ${lower ? 'Lower is better.' : 'Higher is better.'}`;
}
// FR-004: figures specific to each drill
function trainMore(list, o) {
  const x = TrainStats.extras(list), tile = (v, label) => `<div><b>${v}</b><span>${label}</span></div>`;
  const tiles = t => `<div class="stats">${t}</div>`;
  const rateTable = (rows, head) => `<table class="sumt"><tr><th>${head}</th><th>Darts</th><th>Hits</th><th>Hit rate</th></tr>${
    rows.map(r => `<tr><td>${esc(r.label)}</td><td>${r.darts}</td><td>${r.hits}</td><td><b>${pctOf(r.hits, r.darts)}</b></td></tr>`).join('')}</table>`;
  switch (S.tDrill) {
    case 'atc':
      if (x.perNumber) {
        const weak = x.perNumber.slice().sort((a, b) => a.pct - b.pct || a.darts - b.darts).slice(0, 3).map(r => r.label);
        const cells = x.perNumber.map(r => `<li class="${r.pct >= 2 / 3 ? 'h2' : r.pct === 0 ? 'h0' : ''}${weak.includes(r.label) ? ' w' : ''}"><b>${r.label}</b><span>${pctOf(r.hits, r.darts)}</span></li>`).join('');
        return `<span class="lab">Hit rate on each number</span>` + tiles(tile(pctOf(x.hits, x.darts), `of ${plural(x.darts, 'dart')} hit`)) +
          `<ul class="pern pct" aria-label="Hit rate on each number">${cells}</ul><p class="sub">Weakest: ${weak.join(', ')} (outlined).</p>`;
      }
      return tiles(tile(x.dartsPerNumber.toFixed(2), list.length > 10 ? 'darts per number, last 10' : 'darts per number'));
    case 'bobs27':
      return tiles(tile(`${x.completed} of ${x.of}`, `completed without a bust (${pctOf(x.completed, x.of)})`) +
        (x.bustRound ? tile(x.bustRound.toFixed(1), 'average bust round') : ''));
    case 'c121':
      return tiles(tile(pctOf(x.finished, x.of), `finished, ${x.finished} of ${plural(x.of, 'attempt')}`) + tile(x.highest, 'highest target reached'));
    case 'doubles':
      return tiles(tile(pctOf(x.hits, x.darts), `hit, ${x.hits} of ${plural(x.darts, 'dart')}`)) +
        (x.perDouble.length > 1 ? rateTable(x.perDouble, 'Double') : '');
    case 'target': {
      let t = tiles(tile(pctOf(x.hits, x.darts), `hit, ${x.hits} of ${plural(x.darts, 'dart')}`));
      if (x.taps) t += `<p class="sub">${x.miss < 2 ? 'Your tapped darts centre on the target.' : `On average you miss ${x.miss.toFixed(0)} mm towards ${x.clock} o'clock.`} Typical distance from the target: ${x.spread.toFixed(0)} mm, from ${plural(x.taps, 'tapped dart')}.</p>`;
      else t += '<p class="sub">Use Board entry during the drill to see which way you miss.</p>';
      return t;
    }
    case 's99': {
      const m10 = Stats.aggregate(myEntries().slice(-10).map(e => e.s)).avg3;
      return tiles(tile(f1(x.avg3), 'average, all attempts') + (m10 !== null && m10 !== undefined ? tile(f1(m10), 'match average, last 10') : ''));
    }
    // 013 FR-004
    case 'catch40':
      return tiles(tile(pctOf(x.finished, x.of), `finished, ${x.finished} of ${plural(x.of, 'checkout')}`));
    case 'jdc':
      return tiles(tile(esc(x.grade), 'best grade') + tile(Math.round(x.parts[0]), 'part 1, average') + tile(Math.round(x.parts[1]), 'doubles, average') +
        tile(Math.round(x.parts[2]), 'part 3, average') + tile(pctOf(x.doubles, x.of), `doubles hit, ${x.doubles} of ${x.of}`));
    case 'shanghai':
      return tiles(tile(x.shanghais, x.shanghais === 1 ? 'Shanghai' : 'Shanghais') + tile(x.of, x.of === 1 ? 'attempt' : 'attempts'));
    case 'halveit':
      return tiles(tile(x.halvings.toFixed(1), 'halvings per attempt') + tile(`${x.never} of ${x.of}`, 'never halved'));
    case 'd420': case 'rtw':
      return tiles(tile(pctOf(x.hits, x.darts), `hit, ${x.hits} of ${plural(x.darts, 'dart')}`));
    case 'numscore':
      return tiles(tile(pctOf(x.hits, x.darts), `hit, ${x.hits} of ${plural(x.darts, 'dart')}`) +
        (x.per100 !== null ? tile(f1(x.per100), 'first 50, average') + tile(f1(x.second), 'second 50, average') : ''));
    case 'highscore':
      return tiles(tile(f1(x.avg3), '3-dart average, all attempts'));
    case 'a1':
      return tiles(tile(Math.round(x.darts), 'darts per attempt, average'));
  }
  return '';
}

// ---------- Trend charts (T012, FR-020, FR-023) ----------
function niceTicks(lo, hi, count) {
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / count, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= raw);
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, out = [];
  for (let v = a; v <= b + step / 2; v += step) out.push(+v.toFixed(6));
  return out;
}
// series: [{ points: [{t, v}], kind: 'dots' | 'line', color, label }]
function chart(svg, height, series, x0, x1, nTicks = 3) {
  const W = svg.clientWidth || 320, H = height, L = 34, R = 86, T = 10, B = 24;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const vals = series.flatMap(s => s.points.map(p => p.v));
  const ticks = niceTicks(Math.min(...vals), Math.max(...vals), nTicks), y0 = ticks[0], y1 = ticks[ticks.length - 1];
  if (x1 - x0 < 1) { x0 -= 43200000; x1 += 43200000; }
  const X = t => L + (t - x0) / (x1 - x0) * (W - L - R), Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  let g = '';
  ticks.forEach(v => { g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" opacity=".12"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${+v.toFixed(1)}</text>`; });
  const mid = (x0 + x1) / 2, dates = W - L - R > 240 ? [x0, mid, x1] : [x0, x1];
  dates.forEach((t, i) => { g += `<text x="${X(t)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === dates.length - 1 ? 'end' : 'middle'}">${when(t)}</text>`; });
  series.forEach(s => {
    if (!s.points.length) return;
    if (s.kind === 'dots') s.points.forEach(p => { g += `<circle cx="${X(p.t).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="3" fill="${s.color}" opacity=".55"/>`; });
    else {
      if (s.points.length > 1) g += `<path d="${s.points.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`).join('')}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round"/>`;
      s.points.forEach(p => { g += `<circle cx="${X(p.t).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="${s.points.length > 40 ? 0 : 2.5}" fill="${s.color}"/>`; });
    }
    if (s.label) { const p = s.points[s.points.length - 1]; g += `<text class="lab" x="${X(p.t) + 7}" y="${Y(p.v) + 4}" style="fill:${s.color}">${s.label}</text>`; }
  });
  svg.innerHTML = g;
}
function drawTrends(entries) {
  if ($('sOverview').hidden) return;
  $('sWin').innerHTML = [5, 10, 20].map(w => `<button data-w="${w}" aria-pressed="${w === S.win}" aria-label="Rolling average over ${w} matches">${w}</button>`).join('');
  const pts = entries.filter(e => e.s.avg3 !== null).slice(-MAX_POINTS).map(e => ({ t: e.date, v: e.s.avg3 }));
  const roll = Stats.rolling(pts.map(p => p.v), S.win).map((v, i) => ({ t: pts[i].t, v }));
  const sig = sigmaSeries(S.pid);
  const ink = getComputedStyle(document.body).color;
  // Both charts share the time axis, so a change in σ lines up with a change in average
  const ts = pts.map(p => p.t).concat(sig.map(p => p.t)), x0 = Math.min(...ts), x1 = Math.max(...ts);
  if (pts.length) {
    const lastR = roll[roll.length - 1].v;
    chart($('sAvgChart'), 180, [
      { points: pts, kind: 'dots', color: ink },
      { points: roll, kind: 'line', color: '#ff5a4d', label: `Last ${S.win}: ${lastR.toFixed(1)}` },
    ], x0, x1, 4);
    const first = roll[0].v, trend = pts.length < 3 ? '' : lastR > first + 1 ? ' and rising' : lastR < first - 1 ? ' and falling' : ' and steady';
    $('sAvgChart').setAttribute('aria-label', `3-dart average over ${plural(pts.length, 'match')}. Rolling ${S.win}-match average now ${lastR.toFixed(1)}${trend}.`);
    $('sAvgNote').textContent = `Dots are single matches; the red line averages the last ${S.win}.` + (entries.length > MAX_POINTS ? ` Showing the last ${MAX_POINTS} matches.` : '');
  }
  $('sSigBox').hidden = !sig.length && !S.sessions.some(s => s.playerId === S.pid && !s.sample);
  if (sig.length) {
    const lastS = sig[sig.length - 1].v;
    chart($('sSigChart'), 120, [{ points: sig, kind: 'line', color: '#0da1fd', label: `σ ${lastS.toFixed(1)}` }], x0, x1);
    $('sSigChart').setAttribute('aria-label', `Aim-coach spread over ${plural(sig.length, 'session')}, latest ${lastS.toFixed(1)} mm. Lower is more accurate.`);
    $('sSigChart').hidden = false;
    $('sSigNote').textContent = 'In millimetres, from aim-coach sessions of 10 darts or more. Lower means more accurate.';
  } else {
    $('sSigChart').hidden = true;
    $('sSigNote').textContent = 'Throw a session of at least 10 darts in the aim coach to chart your spread here.';
  }
}

// ---------- History (T013) and match detail (T014) ----------
function resultText(m, sum, pid) {
  const n = m.playerIds.length, me = Stats.playerSummary(sum, pid), f = m.settings.format;
  if (n === 1) return f.type === 'leg' ? `${plural(me.darts, 'dart')}` : plural(sum.legs, 'leg');
  if (!sum.winnerId) return 'Not finished';
  const won = sum.winnerId === pid;
  if (f.type === 'leg') return won ? 'Won' : 'Lost';
  const k = f.type === 'sets' ? 'setsWon' : 'legsWon';
  const others = sum.players.filter(p => p.playerId !== pid).map(p => p[k]);
  return `${won ? 'Won' : 'Lost'} ${me[k]}–${others.join('–')}${f.type === 'sets' ? ' sets' : ''}`;
}
function opponents(m, pid) {
  const o = m.playerIds.filter(id => id !== pid).map(nameOf);
  return o.length ? 'vs ' + o.join(', ') : 'solo';
}
// Drill attempts (spec 004, T008) sit in the same list, with the drill's own score, never an average
function drillEntries() {
  if (!window.Drills) return [];
  return S.matches.filter(m => m.game === 'drill' && m.status === 'finished' && m.summary && m.playerIds.includes(S.pid))
    .map(m => ({ drill: true, matchId: m.id, date: m.finishedAt || m.createdAt, match: m }));
}
function drillRow(e) {
  const m = e.match, d = Drills.get(m.drillId), v = Drills.variantLabel(m.drillId, m.summary.variant);
  return `<li><div class="drow0"><span class="grow"><b>${esc(d ? d.name : 'Drill')}</b><small>${when(e.date, true)}${v ? ' · ' + esc(v) : ''}${m.imported === 'mdt' ? ' · from My Dart Training' : ''}</small></span>
      <span class="hv dv">${esc(m.summary.text)}</span></div></li>`;
}
function renderHistory(entries) {
  const list = entries.concat(drillEntries()).sort((a, b) => b.date - a.date), page = list.slice(0, S.shown);
  const cricketRow = e => `<li><button data-m="${e.matchId}">
      <span class="grow"><b>Cricket ${esc(opponents(e.match, S.pid))}</b><small>${when(e.date, true)} · ${e.match.playerIds.length > 1 ? resultText(e.match, e.summary, S.pid) : plural(e.s.visits, 'visit')}</small></span>
      <span class="hv">${e.s.mpr === null ? '–' : e.s.mpr.toFixed(2)}<small>MPR</small></span></button></li>`;
  $('sList').innerHTML = page.length ? page.map(e => e.drill ? drillRow(e) : e.game === 'cricket' ? cricketRow(e) : `<li><button data-m="${e.matchId}">
      <span class="grow"><b>${e.startScore} ${esc(opponents(e.match, S.pid))}</b><small>${when(e.date, true)} · ${resultText(e.match, e.summary, S.pid)}${e.match.imported === 'mdt' ? ' · from My Dart Training' : ''}</small></span>
      <span class="hv">${f1(e.s.avg3)}<small>avg</small></span></button></li>`).join('')
    : `<li class="sub">No finished matches or drills for ${esc(nameOf(S.pid))} yet.</li>`;
  $('sMore').hidden = list.length <= S.shown;
  $('sMore').textContent = `Show more (${list.length - S.shown} older)`;
}
const mdDlg = $('matchDlg');
function openMatch(id, confirming) {
  const m = S.matches.find(x => x.id === id); if (!m) return;
  S.open = id;
  if (m.game === 'cricket') { openCricket(m, confirming); return; }
  const sum = Stats.summaryOf(m); let st;
  try { st = X01.replay(m); } catch (e) { st = null; }
  const s = m.settings, OUT = { double: 'double-out', master: 'master-out', straight: 'straight-out' };
  $('mdTitle').textContent = `${s.startScore} ${opponents(m, S.pid)}`;
  const fmtTxt = s.format.type === 'leg' ? 'single leg' : s.format.type === 'legs' ? `first to ${s.format.legs} legs` : `first to ${s.format.sets} sets of ${s.format.legs} legs`;
  $('mdSub').textContent = `${when(m.createdAt, true)} · ${OUT[s.checkOut]}${s.checkIn === 'double' ? ', double-in' : ''}, ${fmtTxt}` + (sum && sum.winnerId && m.playerIds.length > 1 ? ` · ${nameOf(sum.winnerId)} won` : '') + (m.imported === 'mdt' ? ' · Imported from My Dart Training' : '');
  $('mdTable').innerHTML = sum ? '<tr><th>Player</th><th>Avg</th><th>First 9</th><th>Checkout</th><th>Top</th><th>180s</th></tr>' +
    sum.players.map(p => `<tr><td>${esc(nameOf(p.playerId))}</td><td><b>${f1(p.avg3)}</b></td><td>${f1(p.first9.avg)}</td><td>${pct(p.checkoutPct)}</td><td>${p.highestVisit}</td><td>${p.bands['180']}</td></tr>`).join('') : '';
  // FR-011: visit-by-visit log of each leg
  $('mdLegs').innerHTML = !st ? '<p class="sub">This match\'s saved entries are damaged, so its legs cannot be shown.</p>' : st.legs.filter(l => l.visits.length).map((l, k, all) => {
    const head = l.winner !== null ? `Leg ${l.index + 1} · ${m.playerIds.length > 1 ? esc(nameOf(m.playerIds[l.winner])) + ' in ' : ''}${plural(l.dartsBy[l.winner], 'dart')}` : `Leg ${l.index + 1} · not finished`;
    const rows = l.visits.map(v => `<tr><td>${esc(nameOf(m.playerIds[v.playerIdx]))}</td><td>${v.darts ? v.darts.map(Stats.dartText).join(' ') : ''}</td><td>${v.bust ? '<span class="bust">bust</span>' : `<b>${v.total}</b>`}</td><td>${v.startScore - v.total}</td></tr>`).join('');
    return `<details${k === all.length - 1 ? ' open' : ''}><summary>${head}</summary><table class="sumt"><tr><th>Player</th><th>Darts</th><th>Scored</th><th>Left</th></tr>${rows}</table></details>`;
  }).join('');
  mdButtons(confirming);
}
// Spec 002: a Cricket match: MPR, marks and points per player, then each leg's visits
function openCricket(m, confirming) {
  const sum = Stats.summaryOf(m), s = m.settings, f = s.format, nopts = s.variant === 'nopoints'; let st;
  try { st = Cricket.replay(m); } catch (e) { st = null; }
  $('mdTitle').textContent = `Cricket ${opponents(m, S.pid)}`;
  const fmtTxt = f.type === 'leg' ? 'single leg' : f.type === 'legs' ? `first to ${f.legs} legs` : `first to ${f.sets} sets of ${f.legs} legs`;
  $('mdSub').textContent = `${when(m.createdAt, true)} · ${nopts ? 'no points' : 'points'}${s.roundLimit ? `, ${s.roundLimit}-round limit` : ''}, ${fmtTxt}` + (sum && sum.winnerId && m.playerIds.length > 1 ? ` · ${nameOf(sum.winnerId)} won` : '');
  $('mdTable').innerHTML = sum ? `<tr><th>Player</th><th>MPR</th><th>Marks</th>${nopts ? '' : '<th>Points</th>'}<th>Best visit</th></tr>` +
    sum.players.map(p => `<tr><td>${esc(nameOf(p.playerId))}</td><td><b>${p.mpr === null ? '–' : p.mpr.toFixed(2)}</b></td><td>${p.marks}</td>${nopts ? '' : `<td>${p.points}</td>`}<td>${p.mostMarks}</td></tr>`).join('') : '';
  $('mdLegs').innerHTML = !st ? '<p class="sub">This match\'s saved entries are damaged, so its legs cannot be shown.</p>' : st.legs.filter(l => l.visits.length).map((l, k, all) => {
    const head = l.winner !== null ? `Leg ${l.index + 1} · ${m.playerIds.length > 1 ? esc(nameOf(m.playerIds[l.winner])) + ' in ' : ''}${plural(Math.ceil(l.visits.length / m.playerIds.length), 'round')}` : l.draw ? `Leg ${l.index + 1} · drawn` : `Leg ${l.index + 1} · not finished`;
    const rows = l.visits.map(v => `<tr><td>${esc(nameOf(m.playerIds[v.playerIdx]))}</td><td>${v.darts.map(Stats.dartText).join(' ')}</td><td><b>${v.marks}</b></td>${nopts ? '' : `<td>${v.points || ''}</td>`}</tr>`).join('');
    return `<details${k === all.length - 1 ? ' open' : ''}><summary>${head}</summary><table class="sumt"><tr><th>Player</th><th>Darts</th><th>Marks</th>${nopts ? '' : '<th>Points</th>'}</tr>${rows}</table></details>`;
  }).join('');
  mdButtons(confirming);
}
function mdButtons(confirming) {
  $('mdBtns').innerHTML = confirming
    ? '<p class="confirm">Delete this match? It can\'t be recovered.</p><button class="ghost" data-md="back">Keep it</button><button class="ghost danger" data-md="del" style="margin-left:auto">Delete match</button>'
    : '<button class="ghost" data-md="ask">Delete…</button><button class="primary" data-md="close" style="margin-left:auto">Close</button>';
  if (!mdDlg.open) { mdDlg.showModal(); mdDlg.scrollTop = 0; }
  mdDlg.querySelector(confirming ? '[data-md=back]' : '[data-md=close]').focus({ preventScroll: true });
}
$('mdBtns').addEventListener('click', async e => {
  const b = e.target.closest('[data-md]'); if (!b) return;
  const k = b.dataset.md;
  if (k === 'ask') openMatch(S.open, true);
  else if (k === 'back') openMatch(S.open, false);
  else if (k === 'del') {
    await Store.delete('matches', S.open);
    S.matches = S.matches.filter(m => m.id !== S.open);
    mdDlg.close(); render(); $('sMsg').textContent = 'Match deleted.';
  } else mdDlg.close();
});

// ---------- Doubles (T016, FR-030) ----------
function renderDoubles() {
  const ms = S.matches.filter(m => m.status === 'finished');
  document.querySelectorAll('#sDblSrc [data-src]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.src === S.dblSrc)));
  const b = Stats.doublesBreakdown(ms, S.pid, { source: S.dblSrc }), used = b.rows.filter(r => r.attempts);
  const from = { all: 'from matches entered dart by dart and from drills', matches: 'from matches entered dart by dart', training: 'from drills' }[S.dblSrc];
  const total = used.reduce((a, r) => a + r.attempts, 0), hits = used.reduce((a, r) => a + r.hits, 0);
  if (!used.length) {
    $('sDbl').innerHTML = '';
    $('sDblNote').textContent = S.dblSrc === 'training'
      ? 'No darts at a double in drills yet. Bob\'s 27, Doubles practice, Around the clock (doubles only), target practice at a double and 121 checkout all count.'
      : b.perDartVisits || b.trainingDarts ? 'No darts at a double yet in matches entered dart by dart.'
      : 'This breakdown needs darts entered one by one. In a match, choose Per dart or Board to enter each dart; visit totals don\'t say which double was aimed at.';
    return;
  }
  $('sDblNote').textContent = `${nameOf(S.pid)} hit ${pct(hits / total)} of ${plural(total, 'dart')} at a double, ${from}. ` +
    (b.weakest.length ? 'The weakest doubles with at least 10 attempts are marked.' : 'Doubles with at least 10 attempts are ranked, weakest first.');
  const ranked = used.filter(r => r.attempts >= 10).sort((a, c) => a.pct - c.pct || c.attempts - a.attempts);
  const few = used.filter(r => r.attempts < 10).sort((a, c) => c.attempts - a.attempts);
  const row = r => { const wk = b.weakest.includes(r.target); return `<tr${wk ? ' class="wk"' : ''}><td>${r.target}${wk ? '<span class="tag">Weak</span>' : ''}</td><td>${r.attempts}</td><td>${r.hits}</td><td><b>${pct(r.pct)}</b></td></tr>`; };
  $('sDbl').innerHTML = '<tr><th>Double</th><th>Darts</th><th>Hits</th><th>Hit rate</th></tr>' + ranked.map(row).join('') +
    (few.length ? `<tr class="gap"><td colspan="4">Fewer than 10 darts${ranked.length ? '' : ' each'}: too few to judge</td></tr>` + few.map(row).join('') : '');
}

// ---------- Protecting the data (FR-042, FR-043) ----------
function finishedInfo() {
  const done = S.matches.filter(m => m.status === 'finished');
  return { finished: done.length, newest: done.reduce((a, m) => Math.max(a, m.finishedAt || m.createdAt || 0), 0) };
}
function renderBackup() {
  const f = finishedInfo(), due = Store.persistent && Stats.backupDue(Object.assign({ lastBackup: S.lastBackup, snoozeUntil: S.snoozeUntil, now: Date.now() }, f));
  $('sBackup').hidden = !due;
  if (due) $('sBackupText').textContent = S.lastBackup
    ? `Your history is only on this device, and your last backup was ${when(S.lastBackup)}. Copy a fresh one to keep it safe.`
    : `Your history (${f.finished} finished matches and drills) is only on this device. Copy a backup to keep it safe.`;
  const keep = S.kept === true ? 'The browser keeps this storage: it won\'t be cleared on its own.'
    : S.kept === false ? 'The browser may clear this storage if space runs low or the app goes unused, so keep a backup.'
    : '';
  $('sKeep').textContent = [keep, `Last full backup: ${S.lastBackup ? when(S.lastBackup, true) : 'never'}.`].filter(Boolean).join(' ');
}
function backedUp() {
  S.lastBackup = Date.now(); S.snoozeUntil = null;
  Store.meta.set('lastBackup', S.lastBackup).catch(() => {});
  Store.meta.set('backupSnooze', null).catch(() => {});
  renderBackup();
}
// FR-044: the full backup as a file, through the share sheet (Save to Files › iCloud Drive on iPhone)
const backupName = () => `darts-backup-${new Date().toISOString().slice(0, 10)}.json`;
function backupData() {
  return { app: 'aim-coach', kind: 'backup', v: 2, exportedAt: Date.now(), players: S.players, sessions: S.sessions.filter(s => !s.sample), matches: S.matches.map(m => { const c = Object.assign({}, m); delete c.summary; return c; }) };
}
const canShareFiles = (() => {
  try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [new File(['{}'], 'test.json', { type: 'application/json' })] })); } catch (e) { return false; }
})();
$('sSave').hidden = !canShareFiles;
function shareBackup() { // must run straight from a tap: the share sheet needs it
  const data = backupData(), file = new File([JSON.stringify(data)], backupName(), { type: 'application/json' });
  $('sOut').hidden = true;
  navigator.share({ files: [file] }) /* no title: iOS would save it as a second file */.then(() => {
    backedUp();
    $('sMsg').textContent = `Saved a backup of ${plural(data.players.length, 'player')}, ${plural(data.matches.length, 'match')} and ${plural(data.sessions.length, 'aim session')}.`;
  }, e => {
    $('sMsg').textContent = e && e.name === 'AbortError' ? 'The backup was not saved.' : 'Sharing the file did not work here. Use Copy full backup instead.';
  });
}
$('sSave').onclick = shareBackup;
$('sBackupNow').onclick = () => {
  S.screen = 'history'; render();
  if (canShareFiles) shareBackup(); else $('sJson').click();
  $('sJson').scrollIntoView({ block: 'center' });
};
$('sBackupLater').onclick = () => {
  S.snoozeUntil = Date.now() + 7 * 864e5;
  Store.meta.set('backupSnooze', S.snoozeUntil).catch(() => {});
  renderBackup();
};

// ---------- Export, import, delete all (T017, FR-040, FR-041, AS-6) ----------
const canDownload = !/(^|\.)claude(usercontent)?\.(ai|com)$/.test(location.hostname);
let dlUrl = null;
async function exportText(text, name, type, what) {
  const out = $('sOut'), ta = $('sText'), dl = $('sDl');
  $('sDoImport').hidden = true; $('sPick').hidden = true; $('sDelForm').hidden = true;
  if (dlUrl) URL.revokeObjectURL(dlUrl);
  dl.hidden = !canDownload;
  if (canDownload) { dlUrl = URL.createObjectURL(new Blob([text], { type })); dl.href = dlUrl; dl.download = name; }
  try {
    await navigator.clipboard.writeText(text);
    out.hidden = !canDownload; ta.hidden = true;
    $('sMsg').textContent = `Copied ${what} to the clipboard.` + (canDownload ? ' You can also download it as a file.' : '');
  } catch (e) {
    out.hidden = false; ta.hidden = false; ta.value = text; ta.focus(); ta.select();
    $('sMsg').textContent = `Copying is blocked here. ${what[0].toUpperCase() + what.slice(1)} is selected below: copy it by hand.`;
  }
}
$('sCsv').onclick = () => {
  const ms = S.matches.filter(m => m.status === 'finished').sort((a, b) => a.createdAt - b.createdAt);
  if (!ms.length) { $('sMsg').textContent = 'There are no finished matches to export yet.'; return; }
  const names = Object.fromEntries(S.players.map(p => [p.id, p.name]));
  const csv = Stats.toCSV(ms, names), rows = csv.split('\r\n').length - 2;
  exportText(csv, `darts-history-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv', `${plural(rows, 'visit')} from ${plural(ms.length, 'match')} as CSV`);
};
$('sJson').onclick = () => {
  const data = backupData();
  exportText(JSON.stringify(data), backupName(), 'application/json',
    `a backup of ${plural(data.players.length, 'player')}, ${plural(data.matches.length, 'match')} and ${plural(data.sessions.length, 'aim session')}`).then(backedUp);
};
$('sImport').onclick = () => {
  $('sOut').hidden = false; $('sText').hidden = false; $('sDl').hidden = true; $('sDelForm').hidden = true;
  $('sDoImport').hidden = false; $('sPick').hidden = false; $('sText').value = ''; $('sText').placeholder = 'Paste a full backup copied from this app, or choose a backup file';
  $('sMsg').textContent = ''; if (!canShareFiles) $('sText').focus(); // on iPhone, no keyboard until they tap the box
};
// AS-8: read a backup file (saved to Files or iCloud Drive) into the import box, then import it
$('sPick').onclick = () => { $('sFile').value = ''; $('sFile').click(); };
$('sFile').onchange = async () => {
  const f = $('sFile').files[0]; if (!f) return;
  try { $('sText').value = await f.text(); } catch (e) { $('sMsg').textContent = 'That file could not be read.'; return; }
  $('sDoImport').click();
};
$('sDoImport').onclick = async () => {
  let d;
  try { d = JSON.parse($('sText').value); } catch (e) { $('sMsg').textContent = 'That is not a backup from this app: it could not be read.'; return; }
  if (!d || d.app !== 'aim-coach' || d.kind !== 'backup') { $('sMsg').textContent = 'That is not a full backup. For aim sessions only, use Sessions › Import in the aim coach.'; return; }
  if (d.source === 'mdt') { askMdtPlayers(d); return; }
  await importBackup(d);
};
// Spec 014 FR-004: a converted My Dart Training file says whose history it is before it is imported
let mdtData = null;
function askMdtPlayers(d) {
  const have = new Set(S.matches.map(m => m.id));
  d.matches = (d.matches || []).filter(m => m && Array.isArray(m.playerIds) && !have.has(m.id)); // FR-003: only what is new
  if (!d.matches.length) { $('sMsg').textContent = 'Nothing new to import: everything in that file is already here.'; return; }
  const humans = S.players.filter(p => !p.isBot), people = (d.players || []).filter(p => p && p.mdt && !p.isBot);
  const used = new Set(); (d.matches || []).forEach(m => (m.playerIds || []).forEach(id => used.add(id)));
  const rows = people.filter(p => used.has(p.id));
  const guess = p => { const same = humans.find(h => h.name.trim().toLowerCase() === p.name.trim().toLowerCase()); return same ? same.id : p.mdt.kind === 'profile' && humans[0] ? humans[0].id : 'new'; };
  const count = id => (d.matches || []).filter(m => (m.playerIds || []).includes(id)).length;
  mdtData = d;
  $('sMapSub').textContent = `This file comes from My Dart Training. Choose whose history each of its players is.`;
  $('sMapRows').innerHTML = rows.map(p => `<div class="opt"><label class="lab" for="map-${esc(p.id)}">${p.mdt.kind === 'profile' ? 'Solo games' : esc(p.name)} <small>(${plural(count(p.id), 'game')})</small></label>
    <select class="field" id="map-${esc(p.id)}" data-mdt="${esc(p.id)}">${humans.map(h => `<option value="${esc(h.id)}"${guess(p) === h.id ? ' selected' : ''}>${esc(h.name)}</option>`).join('')}
    <option value="new"${guess(p) === 'new' ? ' selected' : ''}>New player: ${esc(p.mdt.kind === 'profile' ? 'Me' : p.name)}</option></select></div>`).join('');
  $('sOut').hidden = true; $('sMap').hidden = false; $('sMsg').textContent = '';
}
$('sMapNo').onclick = () => { $('sMap').hidden = true; mdtData = null; };
$('sMap').onsubmit = async e => {
  e.preventDefault();
  const d = mdtData; if (!d) return;
  const map = {}; $('sMapRows').querySelectorAll('select[data-mdt]').forEach(s => { map[s.dataset.mdt] = s.value; });
  const to = id => map[id] === undefined || map[id] === 'new' ? id : map[id];
  const clash = (d.matches || []).find(m => new Set(m.playerIds.map(to)).size < m.playerIds.length);
  const mdtName = id => (d.players.find(p => p.id === id) || {}).name || 'Player';
  if (clash) { $('sMsg').textContent = `${clash.playerIds.map(mdtName).join(' and ')} played each other: choose a different player for each.`; return; }
  const inUse = new Set(); d.matches.forEach(m => m.playerIds.forEach(id => inUse.add(id)));
  d.players = d.players.filter(p => inUse.has(p.id) && (p.isBot || map[p.id] === 'new')).map(p => {
    const c = Object.assign({}, p); if (c.mdt && c.mdt.kind === 'profile') c.name = 'Me'; delete c.mdt; return c;
  });
  d.matches.forEach(m => { m.playerIds = m.playerIds.map(to); if (m.winnerId) m.winnerId = to(m.winnerId); });
  $('sMap').hidden = true; mdtData = null;
  await importBackup(d);
};
async function importBackup(d) {
  const have = { players: new Set(S.players.map(p => p.id)), matches: new Set(S.matches.map(m => m.id)), sessions: new Set(S.sessions.map(s => s.id)) };
  const ops = [], n = { players: 0, matches: 0, sessions: 0 }, skipped = { bad: 0 };
  (d.players || []).forEach(p => { if (p && typeof p.id === 'string' && typeof p.name === 'string' && !have.players.has(p.id)) { ops.push({ store: 'players', put: p }); n.players++; } });
  (d.matches || []).forEach(m => {
    if (!m || typeof m.id !== 'string' || have.matches.has(m.id) || !Array.isArray(m.events) || !Array.isArray(m.playerIds)) return;
    if (m.status === 'in-progress') m.status = 'abandoned'; // never replace the match being played here
    if (m.game === 'drill') {
      if (!window.Drills || !Drills.get(m.drillId)) { skipped.bad++; return; }
      try { m.summary = m.status === 'finished' ? Drills.summarize(m) : undefined; } catch (e) { skipped.bad++; return; }
      if (m.status === 'abandoned') { skipped.bad++; return; }
      ops.push({ store: 'matches', put: m }); n.matches++; return;
    }
    try { (m.game === 'cricket' ? Cricket : X01).replay(m); } catch (e) { skipped.bad++; return; }
    delete m.summary; ops.push({ store: 'matches', put: m }); n.matches++;
  });
  (d.sessions || []).forEach(s => { if (s && typeof s.id === 'string' && Array.isArray(s.throws) && !have.sessions.has(s.id)) { ops.push({ store: 'sessions', put: s }); n.sessions++; } });
  if (!ops.length) { $('sMsg').textContent = 'Nothing new to import: everything in that backup is already here.'; return; }
  await Store.write(ops);
  $('sOut').hidden = true;
  $('sMsg').textContent = `Imported ${plural(n.players, 'player')}, ${plural(n.matches, 'match')} and ${plural(n.sessions, 'aim session')}.` + (skipped.bad ? ` ${plural(skipped.bad, 'damaged match')} skipped.` : '');
  bus.emit('players'); await load(); render();
}
const deletable = () => S.matches.filter(m => m.status !== 'in-progress');
$('sDelAll').onclick = () => {
  const n = deletable().length;
  if (!n) { $('sMsg').textContent = 'There is no match history to delete.'; return; }
  $('sOut').hidden = true; $('sDelForm').hidden = false; $('sMsg').textContent = '';
  $('sDelSub').textContent = `This removes ${plural(n, 'match')} for every player, and can't be undone. Players, aim sessions and a match in progress are kept. Type DELETE to confirm.`;
  $('sDelText').value = ''; $('sDelGo').disabled = true; $('sDelText').focus();
};
$('sDelText').oninput = () => { $('sDelGo').disabled = $('sDelText').value.trim().toUpperCase() !== 'DELETE'; };
$('sDelNo').onclick = () => { $('sDelForm').hidden = true; };
$('sDelForm').onsubmit = async e => {
  e.preventDefault();
  if ($('sDelGo').disabled) return;
  const gone = deletable();
  await Store.write(gone.map(m => ({ store: 'matches', del: m.id })));
  S.matches = S.matches.filter(m => m.status === 'in-progress');
  $('sDelForm').hidden = true; render();
  $('sMsg').textContent = `Deleted ${plural(gone.length, 'match')}.`;
};

// ---------- Events ----------
// ---------- Coach (spec 011) ----------
let coachCache = { key: null, res: null };
function coachResult() {
  const last = S.matches.reduce((a, m) => Math.max(a, m.events && m.events.length ? m.events[m.events.length - 1].ts || 0 : 0), 0);
  const key = [S.pid, S.matches.length, last].join('|');
  if (coachCache.key !== key) coachCache = { key, res: Coach.analyze(S.matches, S.pid) };
  return coachCache.res;
}
function renderCoach() {
  if (!S.pid) { $('sCoachIntro').textContent = 'Add a player in Play to start.'; $('sTips').innerHTML = ''; $('sRules').innerHTML = ''; return; }
  const r = coachResult();
  $('sCoachIntro').textContent = r.cards.length
    ? `${r.cards.length === 1 ? 'One tip' : r.cards.length + ' tips'} for ${nameOf(S.pid)}, the strongest first.`
    : `No clear pattern for ${nameOf(S.pid)} yet. Keep playing: the list below shows what each tip still needs.`;
  $('sTips').innerHTML = r.cards.map((c, i) => `<article class="tip"><h3>${esc(c.title)}</h3><p>${esc(c.finding)}</p><p class="sub">${esc(c.why)}</p><p class="basis">${esc(c.basis)}</p>${
    c.action ? `<button class="primary" data-coach="${i}">${esc(c.action.label)}</button>` : ''}</article>`).join('');
  const label = { tip: ['tip-on', 'Tip shown'], clear: ['clear', 'No clear pattern'], need: ['need', 'Needs more data'] };
  $('sRules').innerHTML = r.rules.map(x => `<li><span><b>${esc(x.name)}</b><i class="st ${label[x.state][0]}">${label[x.state][1]}</i></span>${
    x.state !== 'tip' && x.need ? `<small>${esc(x.need)}</small>` : ''}</li>`).join('');
}
$('sTips').onclick = e => {
  const b = e.target.closest('[data-coach]'); if (!b) return;
  const c = coachResult().cards[+b.dataset.coach]; if (!c || !c.action) return;
  bus.emit('train:open', { drillId: c.action.drillId, opts: c.action.opts, playerId: S.pid });
};

$('sTabs').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; S.screen = b.dataset.s; $('sMsg').textContent = ''; render(); };
$('sPlayers').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; S.pid = b.dataset.p; S.shown = PAGE; render(); };
$('sBots').onclick = () => { S.bots = !S.bots; render(); };
$('sGame').onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; S.game = b.dataset.g; S.gamePicked = true; render(); };
$('sDblSrc').onclick = e => { const b = e.target.closest('[data-src]'); if (!b) return; S.dblSrc = b.dataset.src; render(); };
$('stDrills').onclick = e => { const b = e.target.closest('[data-td]'); if (!b) return; S.tDrill = b.dataset.td; S.tVar = null; render(); };
$('stVars').onclick = e => { const b = e.target.closest('[data-tv]'); if (!b) return; S.tVar = b.dataset.tv; render(); };
$('stWin').onclick = e => {
  const b = e.target.closest('[data-w]'); if (!b) return;
  S.win = +b.dataset.w; Store.meta.set('statsWindow', S.win).catch(() => {});
  render();
};
$('scWin').onclick = e => {
  const b = e.target.closest('[data-w]'); if (!b) return;
  S.win = +b.dataset.w; Store.meta.set('statsWindow', S.win).catch(() => {});
  drawCricket(myCricket());
};
$('sWin').onclick = e => {
  const b = e.target.closest('[data-w]'); if (!b) return;
  S.win = +b.dataset.w; Store.meta.set('statsWindow', S.win).catch(() => {});
  drawTrends(myEntries());
};
$('sList').onclick = e => { const b = e.target.closest('[data-m]'); if (b) openMatch(b.dataset.m, false); };
$('sMore').onclick = () => { S.shown += PAGE; render(); };
Router.on('stats', async () => { render(); await load(); if (onStats()) render(); });
bus.on('players', () => { if (onStats()) load().then(render); });
let rz = 0;
// The app may open straight on #stats, before this file registered its route
if (onStats()) load().then(render);
new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { if (onStats() && S.screen === 'overview' && S.ready) drawTrends(myEntries()); }); }).observe($('main'));
}
