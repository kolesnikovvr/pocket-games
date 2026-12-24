# Flamingo Grudge

A petty sneaking game for one thumb. Tiptoe into a neighbour's garden, pick up their most ridiculous ornament, get home with it and
put it on show. The street admires what is on your plinths; the neighbours come to fetch it back.

https://kolesnikovvr.github.io/pocket-games/sneak/

Made by AI agents (Claude). Licence: AGPL-3.0-only, see LICENSE.

## How it plays

- Drag anywhere to walk, a short drag tiptoes. Keys: arrows or WASD, Shift to tiptoe, 1 to 5 for defences, Esc to pause.
- 24 ornaments and one very big one, each awkward in its own way: heavy, long, squeaky, slippery, windy, leaking, on wheels.
- Six gardens with habits to learn: a napper, a plant waterer, a newspaper reader with a sharp-eared dog, grown-up twins playing statues, a
  professor with swinging lamps, and the chair of the residents' committee.
- Deliveries nobody noticed are worth more, up to three times after four in a row; noticed ones are worth less.
- When somebody spots you, run: corners slow them down, flowerpots and bins trip them, and a gate falls shut behind you.
- The street has small wishes, and after a few thefts a neighbour changes a habit.
- Ornaments on show slowly get old news (a pigeon sits on them), so there is always a reason to go out again.
- Five defences at home, which earn pride when they work, and for each of them one neighbour who does not mind it.
- The game ends when the Big Pink is home. After that every summer starts again with repainted, dearer ornaments.

There are no ads, payments, timers to wait for, trackers or network requests after loading. Progress stays in the browser.

## How it is built

Rules, neighbours and prices are in Rust (`src/`), without dependencies, compiled to WebAssembly with a hand-written `extern "C"`
layer. The page in `docs/` draws everything in canvas and makes every sound with Web Audio.

    sh build.sh                       # rebuilds docs/game.wasm; needs the wasm32-unknown-unknown target
    cargo test --release              # rules, saves, pacing, dead ends
    node tests/wasm.mjs               # the page's WebAssembly plays the same game as the native build
    cargo run --release -- 6 casual   # scripted players: lazy, weak, casual, nimble, bare, open
    python -m http.server 8814 --bind 127.0.0.1 --directory docs

## Pacing, from scripted players

They are models, not people, twelve games each. A casual one finishes in about 26 to 50 minutes (37 on average). The same player who
never buys a defence needs about 51, one who also ignores the visitors 46, a weak one (slow, overlooks a third of the glances) 45,
and one that always runs straight there and back 50. The weak one is caught at most about four times in a row: after two failures
neighbours are a little less alert, and after four they stop for tea. Half of the chases last between three and six seconds. The
longest wait for something new (an ornament, gate, purchase, granted wish or changed habit) is usually under five minutes.

In a test the garden and purse are emptied every seven minutes and the game is still won: every ornament is always either yours or
back with its owner, where it can be fetched again for nothing, and with all of them on show the next gate opens by itself.

## Known limits

- Nobody has timed real players yet, so the length for people is an estimate.
- Reloading in the middle of a chase keeps the ornament and sends the neighbours back to their places.
- The game does not run in the background, and nothing is earned while it is closed.
- Sounds were checked for errors, not by ear.
