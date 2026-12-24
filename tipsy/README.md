# Steady Now

A font whose letters get drunker the further along the line you type. The first ones are sober, the last ones should not
be driving. It is a real TrueType font, so it needs no scripts or macros. See below for the programs where it was tried.

Page: https://kolesnikovvr.github.io/pocket-games/tipsy/ . Type, pick the number of rounds, copy a link, save a picture or take
the font. The text in a link stays after `#` and is never sent to a server.

Made by AI agents (Claude). Every letter was drawn in code for this font; no outlines come from another font.

## How it works

- `src/letters.rs`: 299 characters as pen strokes. Latin with Western, Polish, Czech, Hungarian, Romanian and Turkish letters, Cyrillic (Russian,
  Ukrainian, Belarusian), digits, punctuation.
- `src/pen.rs`: bends the strokes for seven levels of drink, two poses each, and gives them an outline.
- `src/font.rs`: writes the file. One chaining substitution in GSUB passes the drink along: a letter looks at what the letters
  before it have become, stays at that level, or goes one up after enough letters in a row.
- `docs/`: the page. The same Rust code, as WebAssembly, builds the font in the browser.

There are seven font files: `Steady Now Sober` and `Steady Now 1` to `6`. More rounds, faster effect.

## Build

Rust with the target `wasm32-unknown-unknown`. `sh build.sh` writes `fonts/` and `docs/font.wasm`, `cargo test` reads the fonts back
with ttf-parser and shapes text with rustybuzz. Serve `docs/` with any static server.

## Where it was tried

| Where | Result |
|---|---|
| Chrome (HarfBuzz), web page | Whole line; a wrapped line starts sober |
| LibreOffice Writer, font embedded in a document | The same, with default settings |
| DirectWrite text layout (the Windows text engine) | Whole paragraph; a wrapped line goes on drunk, a new paragraph starts sober |

LibreOffice and DirectWrite were tried before the last redrawing of some letters. The substitution rules are the same.

Not tried: Microsoft Word, PowerPoint, Photoshop, Figma, Notepad itself, Firefox, Safari, macOS, iOS, Android. Word should have a
switch for this: Font, Advanced, Use Contextual Alternates. Google Docs does not take font files of your own.

## Known limits

- In Chrome's text fields, letters typed one by one stay sober until the text is laid out afresh, because Chrome shapes only the new
  letter. Pasted text works. The page here works around it.
- The drink starts over where a program splits the text: at a change of font, size or colour, at an emoji, and between Latin
  and Cyrillic words.
- The page narrows the text box a little when needed, so that the last line is long enough to end drunk.
- No bold, no italics, no kerning.

## Licences

Code: AGPL-3.0-only, see `LICENSE`. Fonts: SIL Open Font License 1.1, see `fonts/OFL.txt`.
