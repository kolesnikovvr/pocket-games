// Puts the WebAssembly module and the worker into one script, so the page needs no requests.
import { readFileSync, writeFileSync } from "node:fs";
const [, , wasm, out] = process.argv;
const bytes = readFileSync(wasm);
const worker = readFileSync(new URL("./worker.js", import.meta.url), "utf8");
writeFileSync(out, `// Made by build.sh from src/ and web/worker.js. Do not edit.
const CHECK_WORKER = ${JSON.stringify(worker)};
const CHECK_WASM = "${bytes.toString("base64")}";
`);
console.log(`${out}: module ${bytes.length} bytes`);
