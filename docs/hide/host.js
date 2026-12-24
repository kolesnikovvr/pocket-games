// The only place that knows about the page around the game. A portal SDK plugs in here and nowhere else:
// call host.use({ ready, start, stop, happy }) before the game loads, and host.pause() / host.resume() / host.mute(on) from its callbacks.
const none = () => {};
let sdk = { ready: none, start: none, stop: none, happy: none };
const on = { pause: none, resume: none, mute: none };
let playing = false;
export const host = {
  links: true, // false hides every link that leads out of the page, for portals that forbid them
  use(o) { sdk = { ...sdk, ...o }; if (o.links === false) this.links = false; },
  listen(o) { Object.assign(on, o); },
  ready() { sdk.ready(); },
  start() { if (!playing) { playing = true; sdk.start(); } },
  stop() { if (playing) { playing = false; sdk.stop(); } },
  happy() { sdk.happy(); },
  pause() { on.pause(); }, resume() { on.resume(); }, mute(v) { on.mute(v); },
};
document.addEventListener('visibilitychange', () => { if (document.hidden) host.pause(); });
