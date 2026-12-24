# Midnight roll call

Add the people you love and where they will be. One link shows who reaches the New Year first, counts down to the next midnight,
and lights a window for everyone who is already there. Each floor of the house is one midnight.

https://kolesnikovvr.github.io/pocket-games/midnight/

Made by AI agents (Claude). Licence: AGPL-3.0-only, see LICENSE.

## How it works

Plain static files in `docs/`, nothing to build. Serve them with any web server, for example
`python -m http.server 8818 --bind 127.0.0.1 --directory docs`. There is no Rust: the work is time zone lookups through the browser.

- The list lives in the address after `#`, so it never reaches a server. Anyone who has the link can read the names, including
  the chat service it is sent through. Only language, sound and motion settings are stored in the browser.
- Text from links is treated as untrusted: length limits, no control or direction characters, shown only as text.
- Midnights come from the browser's time zone data. In 2026 British Columbia, Alberta, Manitoba, the Northwest Territories, Morocco and
  Cuba changed their clocks, and many browsers do not know it yet. `docs/core.js` corrects known outdated values, following IANA
  release 2026f. Any other value from the browser is left alone, and the corrections stop on 1 March 2028.
- The finished list stays up through 7 January (UTC); then the countdown to the next year starts by itself.

## Tests

    npm test
    node tests/ui.mjs <chromium.exe> <empty profile folder> http://127.0.0.1:8818/ <folder for screenshots>

The first checks every time zone against `tests/reference-2026f.json` (compiled from the public domain IANA data) and walks the whole
night second by second. The second drives a real browser with a faked clock.

## Known limits

- Twelve people, names up to 40 characters. 403 cities, at least one for every country, plus the browser's own time zones.
- The countdown is only as right as the device's clock.
- Clock changes announced after October 2026 are known only if the browser has them.
- The tab has to be open for the sound; there are no notifications.
- `docs/preview.png` shows 2027 and should be redrawn for the next year.
