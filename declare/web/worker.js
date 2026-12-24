// Runs in a worker made from text, so it inherits the page's rule against any connection.
// One worker checks one set of files and is then thrown away.
onmessage = async ({ data: { wasm, files } }) => {
  try {
    const x = (await WebAssembly.instantiate(wasm, {})).instance.exports;
    const enc = new TextEncoder();
    const list = files.map((f) => ({ name: enc.encode(f.name), state: f.state, times: f.times, data: new Uint8Array(f.data || 0) }));
    const size = list.reduce((n, f) => n + 16 + f.name.length + f.data.length, 0);
    const at = x.alloc(size);
    const mem = new Uint8Array(x.memory.buffer, at, size);
    const view = new DataView(x.memory.buffer, at, size);
    let p = 0;
    const num = (n) => { view.setUint32(p, n, true); p += 4; };
    const put = (b) => { mem.set(b, p); p += b.length; };
    for (const f of list) { num(f.name.length); put(f.name); num(f.times || 1); num(f.state); num(f.data.length); put(f.data); }
    const out = x.run(at, size) >>> 0;
    const len = new DataView(x.memory.buffer).getUint32(out, true);
    postMessage({ report: JSON.parse(new TextDecoder().decode(new Uint8Array(x.memory.buffer, out + 4, len))) });
  } catch (e) {
    postMessage({ error: String(e && e.message || e) });
  }
};
