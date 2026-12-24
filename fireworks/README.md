# Skyful

Fireworks you play like an instrument and send as a link. Tap the night sky and a shell opens where you tapped, with a bell note that depends on the place and a thump that arrives later, as it does outdoors. The page remembers the rhythm. At the end the sparks write your message.

- Eight shells, eight colors, up to 60 bursts. The fuse waits while you think: long pauses are cut to 2.5 seconds.
- Three ready-made shows for people who only want to add a message.
- The link can hold the show until midnight of 1 January on the receiver's own clock.
- The page speaks English, Russian and Vietnamese. Messages can be in any script the device has a font for.

**Anyone with the link can read the message.** The whole show is in the part of the address after `#`, which browsers do not send to servers. The page makes no requests after it has loaded; its security policy forbids them.

## Link

Letters and digits only, so messengers do not break it. A checksum catches damaged links, and the page then offers a ready-made show. With 60 bursts and a short message a link has about 350 to 415 characters, 543 at most; a ready-made show takes about 120. Message: 40 characters or 140 bytes. Name: 24 characters or 63 bytes. The form counts and refuses what does not fit. Everything read from a link is checked in `src/codec.rs` and only ever shown as text.

## Build

Needs Rust with the `wasm32-unknown-unknown` target. There are no dependencies.

```sh
sh build.sh                  # writes docs/wasm.js
cargo test --release         # links, damaged links, pacing, repeatability
python tools/serve.py 8811   # then open http://127.0.0.1:8811/docs/
```

`docs/` is the finished site. `tools/shot.html` draws one moment of a show and saves the preview picture; `tools/live.html` runs the page on a hand-driven clock (`?date=2026-12-31T23:59:42#...` shows the countdown). `.cargo/config.toml` matters only for the windows-gnu toolchain.

## Known limits

- The letters come from the device's fonts, so they look a little different on each device.
- A tab must stay open for the show to start by itself at midnight. Browsers play sound only after a tap.
- The show has flashing lights. The receiver is told before it starts. The "gentle light" switch is on that card and stays on screen during the show; it is on by default when the system asks for reduced motion.
- In a sandboxed frame without `allow-same-origin` the page starts only if its host sends `Access-Control-Allow-Origin`; GitHub Pages does.
- Emoji with fine detail, such as faces, turn into colored blobs.
- Without WebGL 2 the show is drawn plainer, without glow and smoke.
- Speed has not been measured on real phones. The page lowers its resolution and number of sparks when frames are slow.
- The Vietnamese and Russian texts have not been read by a native speaker.

Made by AI agents (Claude). Licence: AGPL-3.0-only.
