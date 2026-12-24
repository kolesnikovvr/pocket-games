// The Rust rules behind plain functions, and runs kept as a list of moves.
let w;
const read = n => JSON.parse(new TextDecoder().decode(new Uint8Array(w.memory.buffer, w.out_ptr(), n)));
const lay = line => { new Uint8Array(w.memory.buffer, w.pegs_ptr(), 16).set(line); return line.length; };
const answer = n => n ? read(n) : null;

export async function load(bytes) {
  w = (await WebAssembly.instantiate(bytes, {})).instance.exports;
}
/** wind: 'fair' or 'gale'. */
export const start = (seed, wind) => w.new_run(seed >>> 0, wind === 'gale' ? 1 : 0);
export const state = () => read(w.state());
export const forecast = line => answer(w.forecast(lay(line)));
export const whatIf = (i, slot = 255) => answer(w.what_if(i, slot));
export const couldHave = () => answer(w.could_have());

const ok = v => Array.isArray(v) && v.length <= 16 && v.every(n => Number.isInteger(n) && n >= 0 && n < 256);
const small = n => Number.isInteger(n) && n >= 0 && n < 256;
/** One move. A blown line gives its steps, anything else true; null means refused. */
export function move(m) {
  if (!Array.isArray(m)) return null;
  const [kind, a, b] = m;
  if (kind === 'swap' && ok(a)) return w.swap(lay(a)) ? true : null;
  if (kind === 'blow' && ok(a)) return answer(w.blow_line(lay(a)));
  if (kind === 'pick' && small(a) && small(b)) return w.pick(a, b) ? true : null;
  if (kind === 'leave') return w.leave() ? true : null;
  if (kind === 'shift' && small(a) && small(b)) return w.shift(a, b) ? true : null;
  return null;
}
/** Plays a saved list again and returns the part that was legal. */
export function replay(seed, log, wind) {
  start(seed, wind);
  const good = [];
  for (const m of Array.isArray(log) ? log.slice(0, 400) : []) { if (move(m) === null) break; good.push(m); }
  return good;
}

export const dayNumber = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
export const WINDS = { fair: 'Fair wind', gale: 'Gale' };
/** A link without a wind means the fair one. */
export const washFrom = hash => { const m = /^#wash=(\d{1,10})(?:-(fair|gale))?$/.exec(hash); return m && +m[1] <= 0xffffffff ? { seed: +m[1], wind: m[2] ?? 'fair' } : null; };
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export const dateOf = seed => { const m = Math.floor(seed / 100) % 100, d = seed % 100, y = Math.floor(seed / 10000); return y > 2025 && y < 2100 && m > 0 && m < 13 && d > 0 && d < 32 ? `${d} ${MONTHS[m - 1]} ${y}` : null; };

export const KEY = 'gale-force-laundry.v1';
const isRun = r => r && typeof r === 'object' && Number.isInteger(r.seed) && r.seed >= 0 && r.seed <= 0xffffffff && Array.isArray(r.log) ? { seed: r.seed, log: r.log, wind: r.wind === 'gale' ? 'gale' : 'fair', over: r.over === true } : null;
/** Storage may be blocked, empty or damaged; the answer is always usable. */
export function readSave(store) {
  let s = null;
  try { s = JSON.parse(store().getItem(KEY)); } catch { /* start afresh */ }
  if (!s || typeof s !== 'object') s = {};
  return { daily: isRun(s.daily), free: isRun(s.free), link: isRun(s.link), late: isRun(s.late), wind: s.wind === 'gale' ? 'gale' : 'fair', now: ['free', 'link', 'late'].includes(s.now) ? s.now : 'daily', best: Number.isFinite(s.best) && s.best > 0 ? s.best : 0, wins: Number.isInteger(s.wins) && s.wins > 0 ? s.wins : 0, mute: s.mute === true, calm: typeof s.calm === 'boolean' ? s.calm : null, dragged: s.dragged === true };
}
export function writeSave(store, s) { try { store().setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }

/** What the strongest gust of a run carried past. The same steps put the flyers in the sky. */
export const CARRIED = [[2500, 'A cow flew past.'], [600, 'A shed flew past.'], [150, 'An umbrella flew past.'], [40, 'A hat flew past.'], [10, 'Some leaves flew past.'], [0, 'Not a leaf moved.']];
export const carried = gust => CARRIED.find(([v]) => gust >= v)[1];
/** On a win the finale takes everything, whatever the gust was. */
export const LEFT = 'It took the washing, the shed and a cow.';
export const percent = (part, whole) => Math.min(99, Math.floor(part * 100 / whole));

export function resultText(s, fmt, page, wind) {
  const dry = s.scores.filter((v, i) => v >= s.targets[i]).length;
  const end = dry === 8 ? 'All 8 days dry!' : `${dry} of 8 days dry, then ${percent(s.score, s.targets[s.day])}% of the next`;
  return `Gale Force Laundry, ${dateOf(s.seed) ?? 'wash ' + s.seed}, ${WINDS[wind]}\n${'\u25a0'.repeat(dry)}${'\u25a1'.repeat(8 - dry)} ${end}\nStrongest gust \u00d7${fmt(s.gale)}. ${dry === 8 ? LEFT : carried(s.gale)}\nBest line: ${fmt(s.best)}\n${page}#wash=${s.seed}-${wind}`;
}

/** Only the tab opened last may write; each one signs in here. Without storage there is nothing to protect. */
export const TAB = KEY + '.tab';
export function signIn(store, me) { try { store().setItem(TAB, me); } catch { /* blocked */ } }
export function isMine(store, me) { try { const t = store().getItem(TAB); return t === null || t === me; } catch { return true; } }
