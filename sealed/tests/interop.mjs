// Checks this crate against drand's own tlock-js, in both directions.
//   npm install --no-save tlock-js@0.9.0 age-encryption@0.4.0
//   node tests/interop.mjs write  > tests/from-tlock-js.txt     letters sealed by tlock-js, read by tests/letter.rs
//   cargo run --example past | node tests/interop.mjs read      letters sealed by this crate, read by tlock-js
//                                                             and by age-encryption, the JavaScript library of age's author
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const require = createRequire(path.resolve('package.json'));
const { timelockEncrypt, timelockDecrypt, Buffer, defaultChainInfo } = require('tlock-js');
// Published beacons of rounds that are already in the past, so no network is needed.
const beacons = { 1000: 'b44679b9a59af2ec876b1a6b1ad52ea9b1615fc3982b19576350f93447cb1125e342b73a8dd2bacbe47e4b6b63ed5e39', 123: 'b75c69d0b72a5d906e854e808ba7e2accb1542ac355ae486d591aa9d43765482e26cd02df835d3546d23c4b13e0dfc92' };
const client = { options: { disableBeaconVerification: true, noCache: true }, chain: () => ({ baseUrl: 'offline', info: async () => defaultChainInfo }), latest: async () => ({ round: 2000 }), get: async round => ({ round, signature: beacons[round], randomness: '' }) };
if (process.argv[2] === 'write') {
  for (const [round, text] of [[1000, 'What will you know by 2028?'], [123, 'До встречи в 2028 году'], [1000, '2028']]) console.log(round + '\n' + JSON.stringify(text) + '\n' + await timelockEncrypt(round, Buffer.from(text), client));
} else {
  let all = ''; for await (const c of process.stdin) all += c;
  const files = all.match(/-----BEGIN[^]*?-----END AGE ENCRYPTED FILE-----\n/g);
  const age = await import(pathToFileURL(path.resolve('node_modules/age-encryption/dist/index.js')));
  const { createTimelockDecrypter } = require(path.resolve('node_modules/tlock-js/drand/timelock-decrypter.js'));
  console.log = (log => (...a) => String(a[0]).startsWith('beacon received') || log(...a))(console.log);
  for (const f of files) {
    const p = await timelockDecrypt(f, client), n = p.readUInt16BE(1);
    const d = new age.Decrypter();
    d.addIdentity({ unwrapFileKey: async s => new Uint8Array(await createTimelockDecrypter(client)(s.map(x => ({ type: x.args[0], args: x.args.slice(1), body: x.body })))) });
    if (!Buffer.from(await d.decrypt(age.armor.decode(f))).equals(p)) throw Error('age-encryption reads something else');
    if (p[0]) console.log((await import('node:zlib')).inflateRawSync(p.subarray(13, 13 + n)).toString()); else console.log(p.subarray(13, 13 + n).toString());
  }
  console.log(files.length + ' letters opened by tlock-js and age-encryption');
}
