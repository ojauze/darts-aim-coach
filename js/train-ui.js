// Train tab. For now: the checkout reference table (spec 003, T006, FR-020).
{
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
let coDone = false;
const showTrain = () => { if (!coDone) { coDone = true; renderCheckouts(); } };
Router.on('train', showTrain);
if (Router.current() === 'train') showTrain();
}
