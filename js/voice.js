// Voice caller (spec 007): French score calls with the device's own speech voices. The pure part (number
// words, phrases, which calls an event makes) runs under Node for tests; `speaker` wraps speechSynthesis.
var Voice = (function () {
  'use strict';
  var LEVELS = ['off', 'scores', 'remaining'];
  var UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'];
  var TENS = { 20: 'vingt', 30: 'trente', 40: 'quarante', 50: 'cinquante', 60: 'soixante' };

  // French number words for 0–999, standard (pre-1990) spelling: "vingt et un", "quatre-vingts", "deux cent un"
  function below100(n) {
    if (n <= 16) return UNITS[n];
    if (n < 20) return 'dix-' + UNITS[n - 10];
    if (n < 70) { var t = n - n % 10, u = n % 10; return TENS[t] + (u === 0 ? '' : u === 1 ? ' et un' : '-' + UNITS[u]); }
    if (n < 80) return n === 71 ? 'soixante et onze' : 'soixante-' + below100(n - 60);
    if (n === 80) return 'quatre-vingts';
    return 'quatre-vingt-' + below100(n - 80);
  }
  function frWords(n) {
    n = Math.round(n);
    if (n < 100) return below100(n);
    var h = Math.floor(n / 100), r = n % 100;
    var head = h === 1 ? 'cent' : UNITS[h] + ' cent' + (r === 0 ? 's' : '');
    if (r === 0) return head;
    var tail = below100(r);
    return head + ' ' + tail;
  }
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };

  // FR-003: every phrase in one table, so another language is one more table
  var PHRASES = {
    fr: {
      lang: 'fr-FR', words: frWords,
      score: function (n) { return cap(frWords(n)) + ' !'; },
      noScore: function () { return 'Pas de score'; },
      remaining: function (name, n) { return name ? name + ', il vous reste ' + frWords(n) : 'Il vous reste ' + frWords(n); },
      won: { leg: 'Jeu, et la manche !', set: 'Jeu, et le set !', match: 'Jeu, et le match !' },
      on: 'Annonces activées', test: 'Cent quatre-vingts !',
    },
  };

  // An X01 game event: { total, bust, next: { name, remaining, finishable } } after a visit, or { won: 'leg'|'set'|'match' }
  function phrasesFor(ev, level, lang) {
    var P = PHRASES[lang || 'fr'];
    if (!ev || level === 'off' || LEVELS.indexOf(level) < 0) return [];
    if (ev.won) return [P.won[ev.won] || P.won.leg];
    var out = [ev.bust || !ev.total ? P.noScore() : P.score(ev.total)];
    if (level === 'remaining' && ev.next && ev.next.finishable) out.push(P.remaining(ev.next.name, ev.next.remaining));
    return out;
  }
  function normalize(v) {
    v = v || {};
    var rate = +v.rate;
    return {
      level: LEVELS.indexOf(v.level) >= 0 ? v.level : 'off',
      rate: isFinite(rate) && rate > 0 ? Math.min(1.3, Math.max(0.8, Math.round(rate * 20) / 20)) : 1,
      voiceURI: typeof v.voiceURI === 'string' ? v.voiceURI : null,
    };
  }

  // FR-001, FR-005: cancel anything still speaking, then queue this entry's phrases
  function speaker(synth, Utterance) {
    function frenchVoices() {
      return (synth.getVoices() || []).filter(function (v) { return /^fr/i.test(v.lang); })
        .sort(function (a, b) { return (b.localService ? 1 : 0) - (a.localService ? 1 : 0) || (/fr-FR/i.test(b.lang) ? 1 : 0) - (/fr-FR/i.test(a.lang) ? 1 : 0); });
    }
    function speak(list, cfg, onstart) {
      synth.cancel();
      var voices = frenchVoices(), voice = voices.filter(function (v) { return v.voiceURI === cfg.voiceURI; })[0] || voices[0] || null;
      list.forEach(function (text, i) {
        var u = new Utterance(text);
        u.lang = 'fr-FR'; u.rate = cfg.rate || 1;
        if (voice) u.voice = voice;
        if (i === 0 && onstart) u.onstart = onstart;
        synth.speak(u);
      });
    }
    return { speak: speak, frenchVoices: frenchVoices };
  }

  return { LEVELS: LEVELS, PHRASES: PHRASES, frWords: frWords, phrasesFor: phrasesFor, normalize: normalize, speaker: speaker };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Voice;
