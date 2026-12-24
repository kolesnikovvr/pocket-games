// Thin wrapper around pocket.wasm. Shared by the page and the tests.
export async function open(wasm, fonts) {
  const { instance } = await WebAssembly.instantiate(wasm, {});
  const x = instance.exports;
  const give = b => { const p = x.alloc(b.length); new Uint8Array(x.memory.buffer).set(b, p); return [p, b.length]; };
  for (const f of fonts) if (!x.add_font(...give(new Uint8Array(f)))) throw new Error('font');
  const bytes = k => { const n = x.get(k); return new Uint8Array(x.memory.buffer, x.out_ptr(), n).slice(); };
  const text = k => new TextDecoder().decode(bytes(k));
  const clean = s => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ');
  return {
    set(c) {
      const l = ['paper', 'week', 'leap', 'cover', 'lang', 'title', 'from'].map(k => k + '\t' + clean(c[k]));
      for (const e of c.entries) l.push(['e', e.kind === 'other' ? 'o' : 'b', e.d, e.m, e.y || '', clean(e.name)].join('\t'));
      x.set(...give(new TextEncoder().encode(l.join('\n'))));
      const [bad, moved, dropped, missing] = text(0).split('\n');
      const ids = s => s ? s.split(',').map(Number) : [];
      return { bad: ids(bad), moved: +moved, dropped: ids(dropped), missing };
    },
    page: n => text(n), sheet: () => text(9), pdf: () => bytes(10),
  };
}
