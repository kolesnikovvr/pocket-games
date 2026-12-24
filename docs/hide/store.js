// Progress in local storage. Damaged, foreign or blocked data falls back to a fresh start.
const KEY = 'act-like-wallpaper.v1';
const num = (v, lo, hi, d) => (Number.isFinite(v) && v >= lo && v <= hi ? v : d);
export function clean(raw) {
  let o; try { o = JSON.parse(raw); } catch { o = null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) o = {};
  const s = { best: {}, pics: {}, flowers: {}, reach: Math.floor(num(o.reach, 0, 24, 0)), mute: o.mute === true, calm: typeof o.calm === 'boolean' ? o.calm : null, day: null };
  const b = o.best && typeof o.best === 'object' ? o.best : {}, p = o.pics && typeof o.pics === 'object' ? o.pics : {}, fl = o.flowers && typeof o.flowers === 'object' ? o.flowers : {};
  for (let i = 0; i < 24; i++) {
    const v = num(b[i], 0, 1, null); if (v !== null) s.best[i] = v;
    if ([1, 2, 3].includes(fl[i])) s.flowers[i] = fl[i];
    if (typeof p[i] === 'string' && p[i].length < 9000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p[i])) s.pics[i] = p[i];
  }
  const d = o.day;
  if (d && typeof d === 'object') s.day = { n: Math.floor(num(d.n, 0, 1e6, 0)), best: num(d.best, 0, 1, 0), tries: Math.floor(num(d.tries, 0, 9999, 0)), grid: typeof d.grid === 'string' ? d.grid.replace(/[^🟩🟨🟥⬜\n]/gu, '').slice(0, 200) : '' };
  return s;
}
/** keeps the better of two saves; settings stay as they are in `s` */
export function merge(s, o) {
  s.reach = Math.max(s.reach, o.reach);
  for (const i in o.best) if (!(s.best[i] >= o.best[i])) { s.best[i] = o.best[i]; if (o.pics[i]) s.pics[i] = o.pics[i]; }
  for (const i in o.flowers) s.flowers[i] = Math.max(s.flowers[i] || 0, o.flowers[i]);
  if (o.day && (!s.day || o.day.n > s.day.n)) s.day = o.day;
  else if (o.day && o.day.n === s.day.n) { s.day.tries = Math.max(s.day.tries, o.day.tries); if (o.day.best > s.day.best) { s.day.best = o.day.best; s.day.grid = o.day.grid; } }
  return s;
}
export function load() { let r = null; try { r = localStorage.getItem(KEY); } catch {} return clean(r); }
export function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { try { localStorage.setItem(KEY, JSON.stringify({ ...s, pics: {} })); } catch {} } }
