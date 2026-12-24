// Stops the build when a finished file holds a path or the account name of this machine.
import { readFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
const file = process.argv[2];
let bytes = readFileSync(file);
// The page's module is packed as Base64, so it is unpacked before looking.
const packed = /CHECK_WASM = "([^"]+)"/.exec(bytes.toString("latin1"));
if (packed) bytes = Buffer.concat([bytes, Buffer.from(packed[1], "base64")]);
const name = userInfo().username.toLowerCase();
for (const text of [bytes.toString("latin1"), bytes.toString("utf16le")]) {
  const low = text.toLowerCase().replaceAll("\\", "/");
  const bad = [homedir().toLowerCase().replaceAll("\\", "/"), "/users/", ...(name.length > 3 ? [name] : [])].filter((x) => low.includes(x));
  if (bad.length) throw new Error(`${file} holds a local path or name (${bad.length} kinds)`);
}
console.log(`${file}: no local path or account name`);
