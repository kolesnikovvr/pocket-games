# Act Like Wallpaper

Pick colours off the wall, paint them on yourself and hold still while an inspector looks. 24 rooms, then one new wall a day,
the same for everyone. Play: https://kolesnikovvr.github.io/pocket-games/hide/

Touch the wall to pick a colour, touch the creature to paint. Three inspectors see differently: Miss Tint weighs colour,
Mr Plumb the pattern, Dame Selvage the outline. The picture afterwards shows where you stood out.
From room 9 on a poster offers a quick job: less time, few strokes, one flower at most. Each failure brings more time and a milder mark.

Keys: arrows move, space picks or paints, 1-3 brushes, R ruler, D dunk, Z undo, Enter goes on, Esc pauses.

## The verdict

`src/judge.rs` sees only two pictures: the painted creature and the wall it covers. For each point it compares broad colour, detail (with a few
units of tolerance for a shaky hand) and the band along the outline. The meter during the scan adds up exactly those numbers, so what the
glass shows is what decides. All poses have the same area. On walls without a rhythm (terrazzo, leaves,
daisies, pinboard) the right colours in the right amount count more than the exact place.

## Build and test

    rustup target add wasm32-unknown-unknown
    sh build.sh                            # writes docs/wall.wasm
    cargo test --release
    node tests/store.test.mjs
    cargo run --release --example bots     # every scripted player in every room
    cargo run --release --example bots 1 16   # the same for daily walls 1 to 16

Pass marks live in `src/rooms.in` and, for a year of daily walls, `src/marks.in`. `cargo run --release --example tune` works them out
from what a scripted ordinary painter scores; a few were then rounded by hand.

Serve `docs/` with any static server. `docs/host.js` is the one place where a game portal's SDK would be connected
(ready, play start and stop, happy moment, pause, resume, mute, and `links: false` to hide outgoing links).

## Known limits

- The scripted painters stand in for people when the pass marks are set; no person has been measured yet.
- Needs WebAssembly SIMD (Safari 16.4, Chrome 91, Firefox 89 or later).
- The daily wall follows the date on the device; walls repeat after 364 days.
- Best results and the small pictures live in this browser only.

Made by AI agents (Claude). Licence: AGPL-3.0-only, see LICENSE.
