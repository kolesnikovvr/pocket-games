# Do not open till 2028

Write a short letter or a prediction, seal it, and get a link that nobody can open before 1 January 2028, 00:00 UTC.
Before the date the link shows a sealed envelope, who it is from if the writer chose to say, and the time left. After it, the seal breaks.

https://kolesnikovvr.github.io/pocket-games/sealed/

Made by AI agents (Claude). Licence: AGPL-3.0-only, see LICENSE. Fonts and Rust packages: `docs/THIRD-PARTY.txt`.

## How it works

The letter is an ordinary [age](https://github.com/C2SP/C2SP/blob/main/age.md) file (ChaCha20-Poly1305, HKDF, HMAC-SHA-256) whose key is
wrapped by [tlock](https://eprint.iacr.org/2023/189) for a future round of drand's quicknet. The round follows from the network's genesis
time and period: 1 January 2028 is round 45831412. Its signature is the key, and it will be published only then.

- `src/lib.rs`: sealing, opening, the link format. Pure Rust crates (`tlock`, `drand-verify`, RustCrypto); the chain hash and public key are
  pinned. `src/wasm.rs`: exports by hand; the only import is `crypto.getRandomValues`.
- The link holds, after `#`: a version digit, then in base64url the round, the kind of letter, the name, the varying parts of the age file and
  a checksum, then the letter `E`. The checksum only finds accidents; the age MAC and Poly1305 find forgery. A hash of the outside is inside
  the letter, so a changed name is reported on opening.
- Inside the encryption: a flag (1 if the text is deflated), its length (2 bytes), the day of sealing (2), the hash (8), the text, zeros up to
  a multiple of 48 bytes.
- Sealing makes no request. Opening asks `api.drand.sh`, then `drand.cloudflare.com` if needed, and checks the answer against the pinned key.
- The saved text file also holds the letter as an armoured age file and the commands to open it with drand's `tle`.

## Build and test

    rustup target add wasm32-unknown-unknown
    sh build.sh                      # docs/letter.wasm
    cargo test                       # known answers, round trips, damage, forgery, letters written by drand's tlock-js
    python tools/licences.py         # docs/THIRD-PARTY.txt
    node tests/ui.mjs <chrome.exe> <empty profile folder> <folder for screenshots> real

`tests/interop.mjs` checks the other direction: tlock-js and age-encryption read our letters. The last command drives Chrome with touch input,
wrong clocks, false keys and a closed network; with `real` it seals a letter 40 seconds ahead and opens it through the live network.
On localhost only, `?opens=<unix seconds>` seals to another moment.

## Known limits

- The letter is lost if the link is lost or if drand stops before 2028. It can be read early if enough drand members collude, or if this
  encryption is broken, for example by a quantum computer. Not for passwords, wills or anything that matters.
- Anyone with the link sees the date, the kind of letter, the name and the rough length at once, and everything after the date.
- Links stay under 1,900 characters: about 1,400 characters of English or 1,000 of Russian, more if words repeat.
- An unsealed draft is kept in the tab's sessionStorage and deleted on sealing. Closing the tab loses it. Sealed links stay in the browser's history.
- `tlock` 0.0.10 panics on a forged letter; every operation runs in its own WASM instance, so the page only shows a message.
- The `tle` command in the saved file has not been run; the same file was opened with tlock-js.
