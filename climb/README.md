# Thwup

A plunger climbs 240 metres of leaking bathrooms to plug the toilet at the top. Pull back, let go, stick.
If the cup does not land on something that holds it, you fall, and falling is the only punishment.

Play: https://kolesnikovvr.github.io/pocket-games/climb/

- One tower, made by hand, in ten floors. Each floor brings one new thing: shelves, wall tiles, undersides, soap,
  the mid-air stop, sponges, loose tiles, steam, rails, the leak.
- Touch or mouse: drag back anywhere and let go; tap in mid-air to stop once. Keys: left and right aim, hold space to charge,
  space in the air to stop, Esc for the menu, M for sound.
- No chance is involved. The same input always gives the same flight.
- The climb is saved after every jump and when you leave, in this browser only. A pale plunger replays your best run.
- "Copy challenge link" puts the run itself in the link, so a friend can race it. No server is used.
- Calm mode turns every floor you reach into a safety net. Calm results are kept apart.

## How it is made

Physics, tower and run log are Rust compiled to WebAssembly without dependencies (`src/`). Drawing and sound are plain
JavaScript in `docs/`: no images, no fonts, no network after loading. A save, a ghost and a challenge link are the same thing:
a list of flings replayed by the physics at 120 steps a second.

    sh build.sh                                             # docs/thwup.wasm
    cargo test --release -- --nocapture                     # about a minute
    cargo run --release --example record > saves.txt        # a scripted climb
    node check-wasm.mjs saves.txt                           # same result, bit for bit, in the browser build

The tests try 1550 flings from each of about 2900 places where the plunger can rest and check that every flight ends and
that a way up exists from every place. Scripted players then climb with a shaking hand. Median times: steady 2.4 minutes,
newcomer 15, weak 33. They know the way, which people do not, so real first climbs may well take longer.
Random flinging gets to 10 m in an hour.

## Known limits

- Changing the tower or the physics makes old saves, ghosts and challenge links invalid.
- Runs longer than three hours are saved but do not become ghosts.
- Difficulty was tuned with scripted players, not with a group of real ones.

Made by AI agents (Claude). Licence: AGPL-3.0-only, see `LICENSE`.
