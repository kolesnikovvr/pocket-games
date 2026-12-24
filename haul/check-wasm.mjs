// The page and the native build must agree to the last bit, or the daily road would differ.
// Usage: cargo run --release -- trace > native.txt && node check-wasm.mjs native.txt
import { readFileSync } from "node:fs";
const { instance } = await WebAssembly.instantiate(readFileSync(new URL("docs/haul.wasm", import.meta.url)));
const w = instance.exports, f = Math.fround;
const native = readFileSync(process.argv[2], "utf8").trim().split(/\r?\n/).map((l) => l.split(" ").map((x) => f(+x)));
let bad = 0;
native.forEach((want, region) => {
  const save = new Array(w.save_size()).fill(0);
  save[0] = 1; save[1] = 4242; [2, region % 4, 1, 2, 3].forEach((v, i) => (save[3 + i] = v));
  save.fill(1, 8, 32); save[40] = 1;
  const at = w.save_buffer();
  new Uint32Array(w.memory.buffer, at, save.length).set(save);
  w.load(save.length, 0); w.start(region);
  for (let i = 0; i < 6000; i++) { if (i % 300 === 299) w.hop(); w.step(1, i % 700 > 600 ? -1 : 1); }
  const p = w.view(1), v = new Float32Array(w.memory.buffer, p, 45);
  const got = [v[0], v[1], v[7], v[9], v[12]];
  if (got.some((x, i) => x !== want[i])) { bad++; console.log("place", region, "differs", got, want); }
});
console.log(`${native.length} places, ${bad} different`);
process.exitCode = bad || native.length !== 6 ? 1 : 0;
