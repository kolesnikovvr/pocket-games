// node tests/wasm.mjs : the page's WebAssembly plays the same game as the native build.
import { readFileSync } from 'node:fs';
const here = new URL('.', import.meta.url), wasm = readFileSync(new URL('../docs/game.wasm', here));
const { instance: { exports: x } } = await WebAssembly.instantiate(wasm, {});
x.fg_new(20261224);
for (let t = 0; t < 40000; t++) { const k = Math.imul(Math.floor(t / 45), 2654435761) >>> 0 >>> 7; x.fg_input(k % 201 - 100, Math.floor(k / 201) % 201 - 120); x.fg_step(1); }
const got = x.fg_digest() >>> 0, want = +readFileSync(new URL('digest.txt', here), 'utf8');
console.log(got === want ? 'same game' : `different: ${got}, wanted ${want}`); process.exit(got === want ? 0 : 1);
