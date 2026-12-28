// Match formats shared by X01 (spec 001) and Cricket (spec 002): single leg, first to N legs, or sets;
// who throws first in each leg; and what a finished leg does to the match. Pure: no DOM, no storage.
//
// A game's replay state carries: settings.format, n (players), legs (array), setIdx, legInSet, legsWon,
// setsWon, legsWonTotal, finished, winner, last. Formats.init sets these up; the game pushes its own leg
// objects onto st.legs, using Formats.starter(st) for the first thrower.
var Formats = (function () {
  'use strict';
  function zeros(n) { return new Array(n).fill(0); }
  var clamp = function (v, lo, hi, dflt) { v = Math.round(+v); return v >= lo && v <= hi ? v : dflt; };

  function normalize(f) {
    f = f || {};
    var type = f.type === 'legs' || f.type === 'sets' ? f.type : 'leg';
    return { type: type, legs: type === 'leg' ? 1 : clamp(f.legs, 1, 11, 3), sets: type === 'sets' ? clamp(f.sets, 1, 11, 3) : 1 };
  }
  function init(st, n) {
    st.n = n; st.legs = []; st.setIdx = 0; st.legInSet = 0;
    st.legsWon = zeros(n); st.setsWon = zeros(n); st.legsWonTotal = zeros(n);
    st.finished = false; st.winner = null; st.last = null;
    return st;
  }
  // 001 FR-006: the first thrower rotates every leg, and in sets format every set too
  function starter(st) {
    return st.settings.format.type === 'sets' ? (st.setIdx + st.legInSet) % st.n : st.legs.length % st.n;
  }
  // A leg ended with { winner: p }, { draw: true } (002 FR-009) or { abandoned: true } (006 FR-009).
  // Sets st.last for the screen and returns true when another leg follows. A drawn or abandoned leg counts
  // for nobody, and the next leg's first thrower rotates as usual.
  function endLeg(st, leg, result) {
    var f = st.settings.format;
    if (result.winner === undefined || result.winner === null) {
      st.last = { leg: leg.index };
      st.last[result.draw ? 'draw' : 'abandoned'] = true;
      st.legInSet++;
      return true;
    }
    var p = result.winner;
    st.legsWon[p]++; st.legsWonTotal[p]++;
    st.last = { leg: leg.index, legWinner: p };
    var matchOver = false;
    if (st.legsWon[p] >= f.legs) {
      if (f.type === 'sets') {
        st.setsWon[p]++; st.last.setWinner = p;
        if (st.setsWon[p] >= f.sets) matchOver = true;
        else { st.setIdx++; st.legInSet = 0; st.legsWon = zeros(st.n); }
      } else matchOver = true;
    } else st.legInSet++;
    if (matchOver) { st.finished = true; st.winner = p; st.last.matchWinner = p; }
    return !matchOver;
  }
  return { normalize: normalize, init: init, starter: starter, endLeg: endLeg };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Formats;
