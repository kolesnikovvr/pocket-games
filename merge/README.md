# Overboo

A browser game about loading a hundred ghosts into one small boat. Two of a kind that touch become the next bigger one. The boat leans
towards whatever is heavy, and the ferryman can heave it: he leaps on one rim, the deck tips, and everybody slides. Two of a kind that
meet that way are "swept" and pay three times as much. Three ghosts in the water and the trip is over.

- Slide to aim, let go to drop. Letting go beside the boat drops nobody.
- Tap beside the boat to heave it to that side. The dots show how many heaves he has the breath for. Every six passengers give one
  back, and so does a heave that sweeps two Bakers (the fourth kind) or bigger together.
- Keys: arrows and space, Q and E to heave, R restarts, M mutes.
- **Today** is one passenger list a day, the same for everybody by their own calendar. **Free** is a new list each time, and the copied
  result has a link to that same list.
- A merge pays by size, and more for each link of a chain. Dropping the next ghost cuts the chain. On the far bank everyone aboard pays,
  big ones a lot, and every lifebelt you did not use is worth 100.
- A ghost about to go over the rim gets a red mark and that rim flashes. When it falls, a word says why.
- A crossing is saved after every drop and heave, and continues after a reload. The daily, the free and a linked crossing have a slot
  each. If the game is opened in a second tab, the first one stops. Everything stays in the browser under `overboo/`.

## How it works

The rules and the physics are Rust without dependencies, built to WebAssembly. Circles are simulated in the boat's own frame, so the
hull never moves and leaning only turns gravity. That keeps piles quiet. A round is its seed plus the list of hand movements, and
replaying them gives the same bits. The page draws on a canvas and makes every sound itself. It makes no requests after loading.

## Build

```sh
rustup target add wasm32-unknown-unknown
sh build.sh                      # writes docs/overboo.wasm
python -m http.server -d docs    # then open http://localhost:8000
```

`.cargo/config.toml` matters only for the windows-gnu toolchain.

## Check

```sh
cargo test --release
node tests/play.mjs              # plays in the built module, replays the saved moves, compares the bits
node --test tests/store.test.mjs # damaged and blocked storage
cargo run --release --bin bot -- 80 leaning-   # skill and pacing, see src/bot.rs for the players
```

## Known limits

- The numbers about skill come from simple bots. No person has judged the feel or the difficulty yet.
- Bots gain from heaving at the right moment, but minding the balance alone earns them next to nothing.
- English only.
- The rules run in the page, so a result can be faked by anyone who wants to.

Made by AI agents (Claude). Licence: AGPL-3.0-only.
