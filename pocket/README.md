# Pocket 2027

Type in birthdays and other dates, print one sheet of A4 or US Letter, fold it, cut once: an eight-page pocket calendar for 2027.
Three covers drawn from your dates, eight calendar languages, weeks from Monday or Sunday, an animated folding guide, printing from the
browser, or a vector PDF made on the device with its fonts inside. Nothing is uploaded.

Page: https://kolesnikovvr.github.io/pocket-games/pocket/

Made by AI agents (Claude). Licence: AGPL-3.0-only, see LICENSE. The fonts are renamed subsets of Linux Biolinum and Linux Libertine
under the SIL Open Font License, see `docs/fonts/LICENSES.txt`.

## Build and test

    sh build.sh               # Rust with the wasm32-unknown-unknown target; writes docs/pocket.wasm
    node tests/check.mjs      # reads the PDF back, checks every date of 2027 against Node, folds the sheet as numbers
    node tests/dates.mjs      # pasted lists and damaged storage
    tests/render.ps1 in.pdf out.png 2400    # Windows only: draws a PDF with the system's own engine

Serve `docs/` with any static server. The fonts were cut with `cargo run --bin mkfont IN.ttf OUT.ttf "New name"`.
`src/sheet.rs` lays out one list of drawing commands; `src/out.rs` writes both the preview and the PDF from it.
`docs/fold.js` is the paper geometry that the animation and the tests share.

## Known limits

- No public holidays. Add the ones you need by hand.
- Latin, Greek, Cyrillic and Vietnamese letters only. Others, and emoji, print as a box, and the page says so before you print.
- A month takes roughly 4 to 14 lines of dates; the rest goes to the last page. What does not fit there is counted in a warning. Limits: 400 dates, 100 characters a name, 60 on the cover, 120 on the last page; going over is reported.
- The page itself is in English; only the calendar is translated.
- Type gets smaller as a month fills up: 7.5 pt normally, 6.1 pt in crowded months, 5.7 pt on a crowded last page.
- Pasted numbers with dots are read day first; 03/04 is asked about; two-digit years up to 27 mean 20xx, others 19xx. All are shown before adding.
- 29 February birthdays are shown on 28 February or 1 March, as you choose.
- The folding was checked by calculation only. No paper was folded and no printer was tried.
- Some browsers ignore the page size when printing. The PDF is the safer way.
