// Everything we remember, under one prefix. Works when storage is blocked, full or damaged.
const PREFIX = "overboo/";
const memory = new Map();

function read(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? memory.get(key) : JSON.parse(raw);
  } catch {
    return memory.get(key);
  }
}

function write(key, value) {
  memory.set(key, value);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* private window or no room: memory will do */ }
}

function forget(key) {
  memory.delete(key);
  try { localStorage.removeItem(PREFIX + key); } catch { /* as above */ }
}

const count = (v, max = 1e7) => (Number.isInteger(v) && v >= 0 && v <= max ? v : 0);
const object = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

export function settings() {
  const s = object(read("settings"));
  return { sound: s.sound !== false, motion: typeof s.motion === "boolean" ? s.motion : null, heaved: s.heaved === true };
}
export const keepSettings = (s) => write("settings", { sound: s.sound, motion: s.motion, heaved: s.heaved });

export function records() {
  const r = object(read("records"));
  return { best: count(r.best), day: count(r.day, 1e6), tries: count(r.tries, 1e5), first: count(r.first), dayBest: count(r.dayBest) };
}
export const keepRecords = (r) => write("records", r);

// Each tab signs in when it opens, and only the last one may go on saving.
const me = Math.random().toString(36).slice(2);
export const signIn = () => write("tab", me);
export const isTabKey = (key) => key === PREFIX + "tab";
export const isMine = () => [undefined, me].includes(read("tab"));

// Rounds in progress, one slot each for "day", "free" and "link", so none pushes out another.
// Each is the seed and every hand movement as [frame, move, frame, move...].
export function round(slot) {
  const r = object(read("round-" + slot));
  const log = r.log;
  const fine = Array.isArray(log) && log.length > 0 && log.length % 2 === 0 && log.length < 300000 &&
    log.every(Number.isInteger) && log.every((v, i) => i % 2 || (v >= 0 && v <= 200000 && (i === 0 || v >= log[i - 2])));
  if (!fine || !Number.isInteger(r.seed) || r.seed < 0 || r.seed > 0xffffffff) return null;
  return { seed: r.seed, day: count(r.day, 1e6), log };
}
export const keepRound = (slot, r) => write("round-" + slot, r);
export const forgetRound = (slot) => forget("round-" + slot);
