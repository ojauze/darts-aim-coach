// Hash routes and the bottom tab bar (spec 001 plan, Phase 0).
// Tabs: Play · Train · Stats · Aim. The Aim tab keeps the first version's hashes (#throw, #aim, #explore),
// so saved links and home-screen bookmarks still work.
var Router = (function () {
  const TABS = {
    play: { title: 'Play', views: ['play'] },
    train: { title: 'Train', views: ['train'] },
    stats: { title: 'Stats', views: ['stats'] },
    aim: { title: 'Aim coach', views: ['throw', 'aim', 'explore'] },
  };
  const handlers = {};
  let fallback = () => 'aim', lastAim = null;

  const tabOf = v => Object.keys(TABS).find(t => TABS[t].views.includes(v)) || null;
  const current = () => { const h = location.hash.slice(1); return tabOf(h) ? h : fallback(); };

  function route() {
    const v = current(), tab = tabOf(v);
    document.body.dataset.tab = tab;
    $('title').textContent = TABS[tab].title;
    document.querySelectorAll('main > .view').forEach(el => el.classList.toggle('on', el.id === 'v-' + v));
    document.querySelectorAll('[data-tab-link]').forEach(a => {
      if (a.dataset.tabLink === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.querySelectorAll('[data-view-link]').forEach(a => {
      if (a.dataset.viewLink === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (tab === 'aim') lastAim = v;
    const aimTab = document.querySelector('[data-tab-link="aim"]');
    if (aimTab) aimTab.setAttribute('href', '#' + (lastAim || fallback()));
    $('main').scrollTop = 0;
    if (handlers[v]) handlers[v](v);
  }
  window.addEventListener('hashchange', route);

  return {
    on(view, fn) { handlers[view] = fn; },
    setDefault(fn) { fallback = fn; },
    current, tabOf, route,
  };
})();
