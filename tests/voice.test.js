// Voice caller (spec 007, T001–T002). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../js/voice.js');

test('T001: French number words, standard spelling (FR-003)', () => {
  const cases = {
    0: 'zéro', 1: 'un', 7: 'sept', 10: 'dix', 11: 'onze', 16: 'seize', 17: 'dix-sept', 19: 'dix-neuf',
    20: 'vingt', 21: 'vingt et un', 22: 'vingt-deux', 29: 'vingt-neuf', 30: 'trente', 31: 'trente et un', 40: 'quarante',
    50: 'cinquante', 60: 'soixante', 61: 'soixante et un', 69: 'soixante-neuf', 70: 'soixante-dix', 71: 'soixante et onze',
    72: 'soixante-douze', 77: 'soixante-dix-sept', 79: 'soixante-dix-neuf', 80: 'quatre-vingts', 81: 'quatre-vingt-un',
    85: 'quatre-vingt-cinq', 90: 'quatre-vingt-dix', 91: 'quatre-vingt-onze', 99: 'quatre-vingt-dix-neuf',
    100: 'cent', 101: 'cent un', 121: 'cent vingt et un', 140: 'cent quarante', 171: 'cent soixante et onze',
    180: 'cent quatre-vingts', 200: 'deux cents', 201: 'deux cent un', 280: 'deux cent quatre-vingts', 301: 'trois cent un', 501: 'cinq cent un',
  };
  for (const [n, w] of Object.entries(cases)) assert.equal(V.frWords(+n), w, n);
  for (let n = 0; n <= 501; n++) assert.match(V.frWords(n), /^[a-zéè -]+$/, String(n));
});

test('T002: calls for each event and level (AS-1 to AS-4, FR-002)', () => {
  const ev = (o) => Object.assign({ total: 60, bust: false, next: { name: 'Anna', remaining: 301, finishable: false } }, o);
  // AS-1
  assert.deepEqual(V.phrasesFor(ev({ total: 180 }), 'scores'), ['Cent quatre-vingts !']);
  assert.deepEqual(V.phrasesFor(ev({ total: 140 }), 'remaining'), ['Cent quarante !']);
  // AS-3, and a zero visit
  assert.deepEqual(V.phrasesFor(ev({ total: 0, bust: true }), 'scores'), ['Pas de score']);
  assert.deepEqual(V.phrasesFor(ev({ total: 0 }), 'scores'), ['Pas de score']);
  // AS-2: remaining only at its level, and only when finishable
  const fin = ev({ total: 45, next: { name: 'Anna', remaining: 32, finishable: true } });
  assert.deepEqual(V.phrasesFor(fin, 'remaining'), ['Quarante-cinq !', 'Anna, il vous reste trente-deux']);
  assert.deepEqual(V.phrasesFor(fin, 'scores'), ['Quarante-cinq !']);
  assert.deepEqual(V.phrasesFor(ev({ next: { name: null, remaining: 40, finishable: true } }), 'remaining'), ['Soixante !', 'Il vous reste quarante']);
  assert.deepEqual(V.phrasesFor(ev({ next: { name: 'Anna', remaining: 169, finishable: false } }), 'remaining'), ['Soixante !']);
  // US-3
  assert.deepEqual(V.phrasesFor({ won: 'leg' }, 'scores'), ['Jeu, et la manche !']);
  assert.deepEqual(V.phrasesFor({ won: 'set' }, 'remaining'), ['Jeu, et le set !']);
  assert.deepEqual(V.phrasesFor({ won: 'match' }, 'scores'), ['Jeu, et le match !']);
  // AS-4: off by default, and nothing when off
  assert.equal(V.normalize(undefined).level, 'off');
  assert.deepEqual(V.phrasesFor(ev({ total: 180 }), 'off'), []);
  assert.deepEqual(V.phrasesFor(null, 'scores'), []);
});

test('settings are normalised: level, rate 0.8–1.3, voice', () => {
  assert.deepEqual(V.normalize({ level: 'remaining', rate: 2, voiceURI: 'x' }), { level: 'remaining', rate: 1.3, voiceURI: 'x' });
  assert.deepEqual(V.normalize({ level: 'loud', rate: 0.5 }), { level: 'off', rate: 0.8, voiceURI: null });
});

test('speak cancels what is still speaking, then queues the phrases (FR-005)', () => {
  const log = [];
  const synth = { cancel: () => log.push('cancel'), speak: u => log.push(u.text), getVoices: () => [] };
  class U { constructor(t) { this.text = t; } }
  const s = V.speaker(synth, U);
  s.speak(['Cent !', 'Anna, il vous reste quarante'], { rate: 1, voiceURI: null });
  assert.deepEqual(log, ['cancel', 'Cent !', 'Anna, il vous reste quarante']);
});
