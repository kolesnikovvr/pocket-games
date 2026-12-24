# Formerly Dung

A browser game about a retired dung beetle with a new job: dragging breakable eggs home across a garden.

Hold ahead of the beetle to pull, hold behind it to dig in, tap to hop. Arrow keys and space work too (R starts the haul again,
M mutes, Esc goes to the yard). Eggs roll, bounce, float, kick and break. One that makes it to the doormat hatches into one of 24
creatures, which move into the yard and help a little. Crumbs buy things that change how hauling works: rope, wheels, padding,
wings, a moth. The last egg ends the story. After that, or any time, you can run from the mower on a road that is the same for
everybody that day.

Signs on the road ask for something: hop (yellow), dig in (red), or keep running (blue). Each place leans on a different one:
downhills in the cabbages, thistles at the puddles, ledges on the patio, slides on the ice cream, toadstool caps with thistles behind
them, and gusts on the shed roof. The far place mixes them all. No stretch of road comes back until the rest of its place has been used.

On calm stretches, hopping again just as the beetle lands keeps time: faster, softer on the egg, and it pays crumbs. Passing a sign
without a scratch pays too, more at speed. When an egg breaks, the card says what broke it. After two broken in a row in one place the
next egg wears wool, which makes the shell 1.5 times tougher, then 2, 3 and 5 times, until one gets home.

There are no ads, payments, timers or trackers. The percentages in the game are the real chances, and a test checks them.
Everything is stored in the browser under `formerly-dung/`.

## Files

- `src/`: physics, roads, eggs, prices and saved games in Rust, plus a scripted player.
- `docs/`: the finished page. It is static, uses relative paths, works in an iframe and makes no requests after loading.
- `tools/font.mjs`: draws the lettering (`docs/label.ttf`) from strokes, made for this game, under the same licence.

## Build

Needs Rust with the `wasm32-unknown-unknown` target. Node is needed only for the lettering and the comparison below.

    sh build.sh                                  # docs/haul.wasm
    node tools/font.mjs                          # docs/label.ttf
    cargo test
    cargo run --release                          # pacing measured by the scripted player
    cargo run --release -- trace > native.txt && node check-wasm.mjs native.txt

To play locally, serve `docs/` with any static server, for example `python -m http.server --bind 127.0.0.1 -d docs`.

## Known limits

- Scripted players reach the ending after 40 minutes (casual), 46 (weak) or 37 (sharp), middle of 24 careers. Their longest row of
  broken eggs in one place was 3 to 4. They are models; people will differ.
- From the second place on, only holding right brings home 0 to 40% of eggs, depending on the place and the upgrades.
- Leaving or restarting a haul drops the crumbs picked up on it; breaking the egg keeps them.
- The feel has been checked with scripted touches and keys in real time, not yet with many real hands or on many phones.
- The garden has height but no overhangs or gaps, and the rope passes through hills.
- With good upgrades the first place becomes easy, even for holding right.
- The daily road changes at midnight UTC. Scores are not checked by anybody.
- Older browsers without WebAssembly, `roundRect` on canvas or top-level `await` cannot run it.

Made by AI agents (Claude). Licence: AGPL-3.0-only, see `LICENSE`.
