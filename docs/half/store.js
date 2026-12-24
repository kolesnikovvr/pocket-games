// Sheets on this device. Everything read back is checked; a blocked or full storage only means nothing is kept.
const KEY = 'yhp.sheets', SET = 'yhp.settings';
export const KEEP = 24;
const me = Math.random().toString(36).slice(2);
let memory = [], blocked = false;
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fine = (e) => e && typeof e === 'object' && /^[a-z0-9]{4,30}$/.test(e.i) && /^[A-Za-z0-9]{6,30000}$/.test(e.c)
  && ['house', 'start', 'answer', 'pair', 'seen'].includes(e.k) && ['draw', 'folded', 'closed', 'show'].includes(e.p)
  && (e.m === 0 || e.m === 1) && Number.isFinite(e.l) && Number.isFinite(e.t) && typeof e.f === 'string' && e.f.length <= 3000;

export function sheets() {
  if (blocked) return memory.slice();
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(fine).slice(0, KEEP) : []; } catch { return memory.slice(); }
}
function write(a) {
  memory = a = a.sort((x, y) => y.t - x.t).slice(0, KEEP);
  for (let n = a.length; n >= 0; n--) {
    try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, n))); return n === a.length; } catch (e) { if (!n || !/quota/i.test(e.name)) break; }
  }
  blocked = true;
  return false;
}
/** Saves a sheet. If another tab changed the same sheet meanwhile, both versions are kept. */
export function save(s) {
  const a = sheets(), old = a.find((e) => e.i === s.i);
  if (old && old.o !== me && old.t > (s.t || 0)) s.i = id();
  s.t = Date.now(); s.o = me;
  const ok = write([{ ...s }, ...a.filter((e) => e.i !== s.i)]);
  try { sessionStorage.setItem('yhp.tab', s.i); } catch { /* private mode */ }
  return ok;
}
export const remove = (i) => write(sheets().filter((e) => e.i !== i));
export const restore = (s) => write([s, ...sheets().filter((e) => e.i !== s.i)]);
export const fresh = id;
export const forget = () => { try { sessionStorage.removeItem('yhp.tab'); } catch { /* nothing kept */ } };
export const current = () => { try { const t = sessionStorage.getItem('yhp.tab'); return sheets().find((e) => e.i === t); } catch { return undefined; } };

const base = { recent: '', sound: true, noClock: false, calm: false, seed: 0, n: 0 };
export function settings() {
  let v = {};
  try { v = JSON.parse(localStorage.getItem(SET) || '{}') || {}; } catch { /* damaged: start afresh */ }
  const out = { ...base };
  for (const k in base) if (typeof v[k] === typeof base[k] && (typeof v[k] !== 'number' || Number.isSafeInteger(v[k]))) out[k] = v[k];
  if (!out.seed) { out.seed = 1 + Math.floor(Math.random() * 4e9); keep(out); }
  return out;
}
export function keep(s) { try { localStorage.setItem(SET, JSON.stringify(s)); } catch { /* not kept */ } }
