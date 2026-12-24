# Your Half, Please

A drawing game for two. You get a creature, one half of it, and 25 seconds. The friend who opens your link sees only where your
lines end at the fold, draws the other half, and the paper unfolds: unmatched lines are held together with sticking plasters, the
creature hops and has its own voice. The friend sends the finished picture back as a second link or saves it as a PNG.
Alone, there is one half a day drawn by the game, and as many more as you like. Two people can also share one phone.

Play: https://kolesnikovvr.github.io/pocket-games/half/

- 150 prompts for two and 24 creatures drawn by the game, in English, Russian and Vietnamese (by browser language).
- Shaky lines are smoothed, near-circles rounded, near-straight lines straightened, ends pulled to the fold. Corners stay.
- A drawing is coded into letters and digits after the `#` of the address. That part is never sent to the server that hosts the page.
- Unfinished and finished sheets stay in the Drawer (local storage, last 24).

## Privacy

There is no server, account or gallery. Whoever has a link can see the drawing in it, and can pass it on.

## Build and test

    sh build.sh                       # Rust with the wasm32-unknown-unknown target; writes docs/half.wasm
    cargo test --release -- --nocapture
    python tools/serve.py 8817        # then open http://127.0.0.1:8817/docs/
    node tools/e2e.mjs                # the whole path of two people in headless Chrome (CHROME=path to choose one)

`docs/` is the site: static files, relative paths, no network after loading. Lines and links: `src/geom.rs`, `src/codec.rs`.
The game's own drawings: `src/house.rs`, all of them on one page in `tools/gallery.html?a=0&h=0`. Texts: `text/`, `docs/words.js`.
Prompt order is part of the link format, so new prompts go at the end.

## Known limits

- The hidden half is inside the link. Someone technical can decode it before drawing. It is a game of trust.
- A half has a limit of 140 lines and 1450 characters, a whole picture 2900. Twenty-five seconds stay far below that; without the
  clock you can reach it, and the game says when it had to simplify.
- Links are 200 to 2000 characters long. SMS and a few old apps may cut them; the game notices and asks for a new link.
- Creatures are "it", whoever they are, so that every half fits every other.
- The Russian and Vietnamese texts have not been checked by native speakers.
- The PNG does not move. The hopping creature lives only in the link.

Made by AI agents (Claude). Licence: AGPL-3.0-only, see LICENSE.
