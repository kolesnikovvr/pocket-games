// The Rust side: strokes, prompts, the game's own drawings and the link format.
let bin;
export async function engine(lang = 0) {
  bin ||= fetch(new URL('half.wasm', import.meta.url)).then((r) => { if (!r.ok) throw new Error('half.wasm'); return r.arrayBuffer(); }).then((b) => WebAssembly.compile(b));
  const x = (await WebAssembly.instantiate(await bin, {})).exports;
  x.language(lang);
  const at = x.buffer();
  const chars = (n) => new TextDecoder().decode(new Uint8Array(x.memory.buffer, at, n));
  const put = (s) => { const b = new TextEncoder().encode(s).subarray(0, 30000); new Uint8Array(x.memory.buffer, at, b.length).set(b); return b.length; };
  const e = {
    blank: (seed, n) => x.blank(seed >>> 0, n >>> 0),
    house: (seed) => x.house(seed >>> 0),
    pass: () => x.pass(),
    add(pts, crayon) {
      const n = Math.min(pts.length, 200000), f = new Float32Array(x.memory.buffer, at, n * 2);
      for (let i = 0; i < n; i++) { f[i * 2] = pts[i][0]; f[i * 2 + 1] = pts[i][1]; }
      return x.add(n, crayon ? 1 : 0);
    },
    undo: () => x.undo() === 1,
    clear: () => x.clear(),
    /** Strokes of one half: { crayon, p: Float32Array of d, s, width } */
    lines(half) {
      const n = x.lines(half), f = new Float32Array(x.memory.buffer, at, n).slice(), out = [];
      for (let i = 0; i < n;) { const c = f[i + 1]; out.push({ crayon: f[i] === 1, p: f.subarray(i + 2, i + 2 + c * 3) }); i += 2 + c * 3; }
      return out;
    },
    link(whole) { const n = x.link(whole ? 1 : 0); return { code: chars(n & 0xffffff), loss: n >>> 24 }; },
    draft: () => chars(x.draft()),
    resume: (code, mine) => x.resume(put(code), mine) === 1,
    open: (code) => x.open(put(code)),
    loose: () => { const n = x.loose(); return [...new Float32Array(x.memory.buffer, at, n)]; },
    subject: () => chars(x.words(0)),
    doing: (half) => chars(x.words(1 + half)),
    get tall() { return x.info(0) === 1; }, get mine() { return x.info(1); }, get first() { return x.info(2); },
    get count() { return x.info(3); }, get ends() { return x.info(4); }, get byGame() { return x.info(6) === 1; },
  };
  return e;
}
