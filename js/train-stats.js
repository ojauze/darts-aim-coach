// Training stats (spec 008): per-drill figures from finished drill attempts. Pure: runs in the page (after
// drills.js) and under Node for tests. Everything is computed from the stored darts (FR-006).
var TrainStats = (function () {
  var DR = typeof Drills !== 'undefined' ? Drills : require('./drills.js');
  var cache = new Map();
  function replayed(m) { // drill replays are tiny, but the Stats tab redraws often
    var key = m.id + ':' + m.events.length, st = cache.get(key);
    if (!st) { st = DR.replay(m); cache.set(key, st); }
    return st;
  }
  var mean = function (xs) { return xs.length ? xs.reduce(function (a, b) { return a + b; }, 0) / xs.length : null; };

  // A player's finished attempts, oldest first: { match, date, drillId, variant, value, better, failed }
  function entries(matches, playerId) {
    return matches.filter(function (m) {
      return m.game === 'drill' && m.status === 'finished' && m.playerIds.indexOf(playerId) >= 0 && DR.get(m.drillId) && m.summary;
    }).map(function (m) {
      return { match: m, date: m.finishedAt || m.createdAt, drillId: m.drillId, variant: DR.variantKey(m), value: m.summary.value, better: m.summary.better, failed: !!m.summary.failed };
    }).sort(function (a, b) { return a.date - b.date; });
  }
  // FR-002: drills in the Train tab's order, each with its variants (most used first)
  function groups(list) {
    return DR.DRILLS.map(function (d) {
      var mine = list.filter(function (e) { return e.drillId === d.id; });
      if (!mine.length) return null;
      var by = {};
      mine.forEach(function (e) { var v = by[e.variant] || (by[e.variant] = { key: e.variant, label: DR.variantLabel(d.id, e.variant), count: 0, last: 0 }); v.count++; v.last = Math.max(v.last, e.date); });
      var variants = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.count - a.count || b.last - a.last; });
      return { drillId: d.id, name: d.name, count: mine.length, last: mine[mine.length - 1].date, variants: variants };
    }).filter(Boolean);
  }
  function latest(list) { return list.length ? list[list.length - 1] : null; }
  // FR-003: one drill and variant
  function summary(list) {
    if (!list.length) return { count: 0, best: null, recent: null, last: null, better: null };
    var better = list[0].better, best = null;
    list.forEach(function (e) { if (!best || DR.isBetter(e.value, best.value, better)) best = e; });
    var recent = mean(list.slice(-10).map(function (e) { return e.value; }));
    return { count: list.length, best: best, recent: Math.round(recent * 100) / 100, last: list[list.length - 1], better: better };
  }
  // FR-004: figures for one drill and variant (all entries share drillId and variant)
  function extras(list) {
    if (!list.length) return {};
    var id = list[0].drillId, o = DR.options(list[0].match), sts = list.map(function (e) { return replayed(e.match); });
    var sum = function (f) { return sts.reduce(function (a, st, i) { return a + f(st, i); }, 0); };
    if (id === 'atc' && o.style === 'three') {
      var per = [];
      for (var k = 0; k < 21; k++) per.push({ label: k === 20 ? 'Bull' : String(k + 1), hits: 0, darts: 0, pct: null });
      sts.forEach(function (st) { st.per.forEach(function (h, k) { per[k].hits += h; per[k].darts += 3; }); });
      per.forEach(function (r) { r.pct = r.darts ? r.hits / r.darts : null; });
      return { perNumber: per, hits: sum(function (st) { return st.hits; }), darts: sum(function (st) { return st.darts; }) };
    }
    if (id === 'atc') return { dartsPerNumber: mean(list.slice(-10).map(function (e) { return e.value; })) / 21 };
    if (id === 'bobs27') {
      var busts = list.filter(function (e) { return e.failed; });
      return { completed: list.length - busts.length, of: list.length,
        bustRound: busts.length ? mean(busts.map(function (e) { return replayed(e.match).round; })) : null };
    }
    if (id === 'c121') {
      return { finished: sum(function (st) { return st.successes; }), of: sum(function (st) { return st.results.length; }),
        highest: Math.max.apply(null, list.map(function (e) { return e.value; })) };
    }
    if (id === 'doubles') {
      var pd = {};
      sts.forEach(function (st) { Object.keys(st.per).forEach(function (c) { var p = pd[c] || (pd[c] = { label: c, hits: 0, darts: 0, pct: null }); p.hits += st.per[c].hits; p.darts += st.per[c].darts; }); });
      var rows = Object.keys(pd).map(function (c) { pd[c].pct = pd[c].hits / pd[c].darts; return pd[c]; })
        .sort(function (a, b) { return DR.DOUBLES.indexOf(a.label) - DR.DOUBLES.indexOf(b.label); });
      return { hits: sum(function (st) { return st.hits; }), darts: sum(function (st) { return st.darts; }), perDouble: rows };
    }
    if (id === 'target') {
      var c = DR.aimPoint(o.target), pts = [];
      sts.forEach(function (st) { st.pts.forEach(function (p) { pts.push(p); }); });
      var out = { hits: sum(function (st) { return st.hits; }), darts: sum(function (st) { return st.darts; }), taps: pts.length, clock: null, miss: null, spread: null };
      if (pts.length) {
        var mx = mean(pts.map(function (p) { return p[0] - c.x; })), my = mean(pts.map(function (p) { return p[1] - c.y; }));
        out.miss = Math.hypot(mx, my);
        out.spread = Math.sqrt(mean(pts.map(function (p) { var dx = p[0] - c.x, dy = p[1] - c.y; return dx * dx + dy * dy; })));
        out.clock = ((Math.round(Math.atan2(mx, my) / (Math.PI / 6)) + 11) % 12) + 1;
      }
      return out;
    }
    if (id === 's99') { var darts = sum(function (st) { return st.darts; }); return { avg3: darts ? 3 * sum(function (st) { return st.pts; }) / darts : null }; }
    // 013 FR-004
    var hd = function () { return { hits: sum(function (st) { return st.hits; }), darts: sum(function (st) { return st.darts; }) }; };
    if (id === 'catch40') return { finished: sum(function (st) { return st.finished; }), of: sum(function (st) { return st.results.length; }) };
    if (id === 'jdc') {
      var last = sts.slice(-10);
      return { parts: [0, 1, 2].map(function (k) { return mean(last.map(function (st) { return st.parts[k]; })); }),
        doubles: sum(function (st) { return st.doubles; }), of: 21 * sts.length, grade: DR.get('jdc').grade(Math.max.apply(null, list.map(function (e) { return e.value; }))) };
    }
    if (id === 'shanghai') return { shanghais: sum(function (st) { return st.shanghais; }), of: sts.length };
    if (id === 'halveit') return { halvings: mean(sts.map(function (st) { return st.halvings; })), never: sts.filter(function (st) { return !st.halvings; }).length, of: sts.length };
    if (id === 'd420' || id === 'rtw') return hd();
    if (id === 'numscore') {
      var big = o.n >= 100;
      return { hits: sum(function (st) { return st.hits; }), darts: sum(function (st) { return st.darts; }),
        per100: big ? mean(sts.map(function (st) { return st.first; })) : null, second: big ? mean(sts.map(function (st) { return st.pts - st.first; })) : null };
    }
    if (id === 'highscore') { var hdarts = sum(function (st) { return st.darts; }); return { avg3: hdarts ? 3 * sum(function (st) { return st.pts; }) / hdarts : null }; }
    if (id === 'a1') return { darts: mean(sts.map(function (st) { return st.darts; })) };
    return {};
  }

  return { entries: entries, groups: groups, latest: latest, summary: summary, extras: extras };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = TrainStats;
