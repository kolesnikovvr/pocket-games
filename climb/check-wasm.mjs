// Replays a recorded climb in the shipped WASM and compares the final position with the native build, bit for bit.
// usage: cargo run --release --example record > saves.txt; node check-wasm.mjs saves.txt
import { readFileSync } from "node:fs";
const s = Object.fromEntries(readFileSync(process.argv[2], "utf8").trim().split(/\r?\n/).map((l) => l.split(" ")));
const file = readFileSync(new URL("docs/thwup.wasm", import.meta.url));
const w = (await WebAssembly.instantiate(file, {})).instance.exports;
const b = Buffer.from(s.end, "hex"), p = w.buffer(b.length); new Uint8Array(w.memory.buffer, p, b.length).set(b);
const t = performance.now(); if (w.load() !== 1) throw new Error("refused");
const ms = performance.now() - t, v = new DataView(w.memory.buffer, w.state(0), 60), hex = (o) => v.getUint32(o, true).toString(16).padStart(8, "0");
const got = hex(8) + hex(12); if (got !== s.bits || v.getFloat32(52, true) !== 1) throw new Error(got + " is not " + s.bits);
const local = /Users|home\/|:\\/i.test(file.toString("latin1")); if (local) throw new Error("local path inside");
console.log("same bits as native,", v.getFloat32(0, true) / 120 | 0, "s climb replayed in", ms.toFixed(1), "ms");
