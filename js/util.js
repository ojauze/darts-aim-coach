// Small helpers shared by every screen. Classic script: these names are page-wide.
const $ = id => document.getElementById(id);
const uid = () => Math.random().toString(36).slice(2, 10);
const fmt = v => v.toFixed(1);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Tiny event bus: bus.on('visit', fn), bus.emit('visit', data). Used by later features (007).
const bus = (() => {
  const handlers = new Map();
  return {
    on(type, fn) { (handlers.get(type) || handlers.set(type, new Set()).get(type)).add(fn); return () => handlers.get(type).delete(fn); },
    emit(type, data) { (handlers.get(type) || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); },
  };
})();
