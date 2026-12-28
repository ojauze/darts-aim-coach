// Voice caller screen parts (spec 007, T005–T010): settings dialog, the on-screen call line, and speaking
// the calls the X01 game screen sends on the bus as 'call' events. Off by default.
{
const synth = window.speechSynthesis, supported = !!(synth && window.SpeechSynthesisUtterance);
const sp = supported ? Voice.speaker(synth, SpeechSynthesisUtterance) : null;
const debug = /[?&]debug\b/.test(location.search);
let cfg = Voice.normalize(null), unlocked = false;
const LEVEL_TEXT = { off: 'Off', scores: 'Scores', remaining: 'Scores and remaining' };

// FR-006: every call also shows on screen for 2 s (in the top layer, so it shows over the leg dialog)
const line = $('callLine');
let lineTimer = 0;
function show(text) {
  line.textContent = text;
  try { if (line.showPopover && !line.matches(':popover-open')) line.showPopover(); } catch (e) { /* no popover support */ }
  line.classList.add('show');
  clearTimeout(lineTimer);
  lineTimer = setTimeout(() => { line.classList.remove('show'); try { if (line.hidePopover) line.hidePopover(); } catch (e) { /* ignore */ } }, 2000);
}
function say(list) {
  if (!list.length) return;
  show(list.join(' · '));
  if (!sp) return;
  const t0 = performance.now();
  sp.speak(list, cfg, debug ? () => console.log(`[voice] "${list[0]}" started after ${Math.round(performance.now() - t0)} ms`) : null);
  unlocked = true;
}
bus.on('call', ev => say(Voice.phrasesFor(ev, cfg.level)));

// FR-007: iOS starts speech only from a tap. Switching calls on speaks from that tap; after a reload, the
// first tap of the session speaks a silent phrase, so later calls (bot visits included) can play.
document.addEventListener('pointerdown', () => {
  if (unlocked || !sp || cfg.level === 'off') return;
  const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); unlocked = true;
}, true);

// ---------- Settings (T008) ----------
const dlg = $('voiceDlg');
function voices() { return sp ? sp.frenchVoices() : []; }
function render() {
  $('voUnsupported').hidden = supported;
  $('voBody').hidden = !supported;
  if (!supported) return;
  document.querySelectorAll('#voLevel [data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === cfg.level)));
  const vs = voices(), sel = $('voVoice');
  sel.innerHTML = vs.map(v => `<option value="${esc(v.voiceURI)}"${v.voiceURI === cfg.voiceURI ? ' selected' : ''}>${esc(v.name)}${v.localService ? '' : ' (online)'}</option>`).join('');
  $('voVoiceBox').hidden = !vs.length;
  $('voNoFrench').hidden = !!vs.length;
  $('voRate').value = cfg.rate; $('voRateOut').textContent = rateText();
  $('voOff').hidden = cfg.level !== 'off';
}
const rateText = () => String(+cfg.rate.toFixed(2)) + '×';
function label() { return supported ? LEVEL_TEXT[cfg.level] : 'Not available'; }
function refreshButtons() {
  const b = $('voiceBtn'); if (b) b.textContent = `Voice calls: ${label()}`;
  const m = $('menuVoiceBtn'); if (m) m.textContent = `Voice calls: ${label()}`;
}
function save() { refreshButtons(); if (Store.mode) Store.meta.set('voice', cfg).catch(() => {}); }
function open() { render(); dlg.showModal(); }
$('voLevel').addEventListener('click', e => {
  const b = e.target.closest('[data-v]'); if (!b) return;
  const was = cfg.level;
  cfg.level = b.dataset.v; save(); render();
  if (was === 'off' && cfg.level !== 'off') say([Voice.PHRASES.fr.on]); // AS-5: from this tap
});
$('voVoice').addEventListener('change', e => { cfg.voiceURI = e.target.value; save(); say([Voice.PHRASES.fr.test]); });
$('voRate').addEventListener('input', e => { cfg.rate = Voice.normalize({ rate: +e.target.value }).rate; $('voRateOut').textContent = rateText(); });
$('voRate').addEventListener('change', () => save());
$('voTest').onclick = () => say([Voice.PHRASES.fr.test, Voice.PHRASES.fr.remaining('Anna', 32)]);
$('voClose').onclick = () => dlg.close();
if (supported && 'onvoiceschanged' in synth) synth.addEventListener('voiceschanged', () => { if (dlg.open) render(); });
document.addEventListener('click', e => { if (e.target.closest('#voiceBtn, #menuVoiceBtn')) open(); });

window.VoiceUI = { refresh: refreshButtons, level: () => cfg.level };
Store.opened.then(async () => {
  try { cfg = Voice.normalize(await Store.meta.get('voice')); } catch (e) { /* keep off */ }
  refreshButtons();
});
}
