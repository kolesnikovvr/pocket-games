// docs/letter.wasm without a browser.
import fs from 'node:fs';
const module = await WebAssembly.compile(fs.readFileSync(new URL('../docs/letter.wasm', import.meta.url)));
export async function ageFile(code) {
  const { exports: x } = await WebAssembly.instantiate(module, { env: { random: () => 1 } });
  const b = Buffer.from(code), p = x.input(b.length); new Uint8Array(x.memory.buffer).set(b, p);
  const n = x.age_file(); return Buffer.from(x.memory.buffer, x.output(), n).toString();
}
