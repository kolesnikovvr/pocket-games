// The Rust part. Each call gets a new WASM instance: nothing of a letter stays behind, and a crash on a forged letter harms nothing.
export const CHAIN = '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971';
export const HOSTS = ['https://api.drand.sh', 'https://drand.cloudflare.com'];
export const FAULT = ['', 'cut', 'version', 'long', 'key', 'damaged', 'random'];
let module;
const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { ignoreBOM: true });
export async function load() {
  const r = await fetch('letter.wasm');
  if (!r.ok) throw Error('letter.wasm ' + r.status);
  module = await WebAssembly.compile(await r.arrayBuffer());
}
async function fresh() {
  const { exports: x } = await WebAssembly.instantiate(module, { env: { random(p, n) {
    try { crypto.getRandomValues(new Uint8Array(x.memory.buffer, p, n)); return 0; } catch { return 1; }
  } } });
  return x;
}
function put(x, ...parts) {
  const all = parts.map(p => typeof p === 'string' ? enc.encode(p) : p), n = all.reduce((t, p) => t + p.length, 0);
  let at = x.input(n);
  for (const p of all) { new Uint8Array(x.memory.buffer).set(p, at); at += p.length; }
  return all[0].length;
}
function take(x, n) {
  if (n < 0) throw Object.assign(Error(FAULT[-n]), { fault: FAULT[-n] });
  return new Uint8Array(x.memory.buffer, x.output(), n).slice();
}
let x0, meter;
export async function ready() { await load(); x0 = await fresh(); meter = await fresh(); }
export const roundFor = unix => x0.round_for(unix);
export const timeOf = round => x0.time_for(round) * 1000;

/** Characters in the link's code, or Infinity. */
export function measure({ round, kind, from, text }) {
  const n = put(meter, from, text), len = meter.measure(round, kind, n);
  return len < 0 ? Infinity : len;
}
export async function seal({ round, kind, from, text }) {
  const x = await fresh(), n = put(x, from, text);
  const code = dec.decode(take(x, x.seal(round, kind, Math.floor(Date.now() / 864e5), n)));
  meter = await fresh();
  return code;
}
export async function look(code) {
  const x = await fresh();
  put(x, code);
  const b = take(x, x.look());
  return { round: x.round(), kind: b[0], from: dec.decode(b.subarray(1)) };
}
export async function open(code, signature) {
  const x = await fresh();
  put(x, signature, code);
  let n;
  try { n = x.open(); } catch { n = -5; }
  const b = take(x, n);
  return { intact: !!b[0], day: b[1] << 8 | b[2], text: dec.decode(b.subarray(3)) };
}
export async function ageFile(code) {
  const x = await fresh();
  put(x, code);
  return dec.decode(take(x, x.age_file()));
}

/** Asks for the published key of a round and opens the letter with it. Throws { fault: 'early' | 'offline' | 'refused' | 'badkey' | 'damaged' }. */
export async function fetchAndOpen(code, round) {
  let fault = 'offline';
  const worse = f => { const order = ['offline', 'refused', 'badkey', 'early']; if (order.indexOf(f) > order.indexOf(fault)) fault = f; };
  for (const host of HOSTS) {
    let key;
    try {
      const r = await fetch(`${host}/${CHAIN}/public/${round}`, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) });
      // Before the moment comes, drand.sh answers 425 and Cloudflare 404.
      if (r.status === 425 || r.status === 404) { worse('early'); continue; }
      worse('refused');
      if (!r.ok) continue;
      const j = await r.json();
      if (!/^[0-9a-f]{96}$/i.test(j.signature)) throw 0;
      key = Uint8Array.from(j.signature.match(/../g), h => parseInt(h, 16));
    } catch { continue; }
    try { return await open(code, key); } catch (e) {
      if (e.fault !== 'key') throw e; // a genuine key that does not fit: the letter is at fault
      worse('badkey');
    }
  }
  throw Object.assign(Error(fault), { fault });
}
