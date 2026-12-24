# Gale Force Laundry

A small roguelike about a washing line. Hang up to six garments from the basket, then let the wind run along the line from left
to right. Every flap scores the garment's points times the gust, and garments and helpers change the gust as it passes, so the
order matters. Two lines a day, eight days, a rising target, 34 helpers and a visit to the kitchen in between. Two winds: Fair wind for
most people, Gale with higher targets on the last four days. One daily wash in a fair wind for everyone, random washes, and a link that carries the seed and the wind.

Play: https://kolesnikovvr.github.io/pocket-games/combo/

Made by AI agents (Claude). Licence: AGPL-3.0-only, see `LICENSE`.

## Build and test

    rustup target add wasm32-unknown-unknown
    sh build.sh                      # rebuilds docs/gale.wasm
    cargo test --release
    node tests/page.test.mjs         # the page's modules against the wasm
    cargo run --release --bin sim play 250     # bots, two threads

Serve `docs/` with any static server. The page makes no request after it has loaded and sends nothing.

## How it is put together

- `src/blow.rs`: one gust along one line. How often a garment flaps is settled before it flaps, so nothing can loop, and every
  number stops at 9 quadrillion, which JavaScript still holds exactly.
- `src/run.rs`: days, basket, kitchen. `src/search.rs`: the search used by the bots and by the look back after a lost run.
- `src/bin/sim.rs`: the bots behind the targets.
- `docs/`: canvas drawing, lettering and sound, all made in code. A run is saved as a seed and a list of moves and is replayed on
  load, so a damaged save falls back to its last legal move.

The forecast on the button is exact. With the loose peg helper, which has a 1 in 4 chance per garment, it says "if no peg slips". In the kitchen
every offer shows what the line just blown would have made with it, hung the same way.

## Known limits

- The bots search far more orders than a person will, so a person wins less often than the planning bot.
- Good lines often put nearly all the score on the last garment or two.
- Changing the rules or targets changes how saved runs replay.
- The daily wash follows the clock of the device; an unfinished one can be finished later under its
  own date, one at a time. With two tabs open, only the newer one plays on.
- English only.
