// The page's own modules against the real wasm: scripted runs, replay, saves, pacing.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as R from '../docs/rules.js';
import { fmt, HELPERS } from '../docs/text.js';
import { letters, lettersSvg } from '../docs/art.js';

await R.load(readFileSync(new URL('../docs/gale.wasm', import.meta.url)));
const OFF = 255, LIKED = [4, 11, 31, 27, 24, 23, 9, 30, 14, 12, 10, 1, 3, 13, 17, 0, 18, 28, 15];

/** Pairwise climb on the forecast, as a careful person would do it by hand. */
function hang(S) {
  const all = S.hand.map((_, i) => i); while (all.length < S.pegs) all.push(OFF);
  const v = () => R.forecast(all.slice(0, S.pegs)).total;
  let now = v();
  for (let again = true; again;) { again = false; for (let a = 0; a < S.pegs; a++) for (let b = a + 1; b < all.length; b++) { [all[a], all[b]] = [all[b], all[a]]; const n = v(); if (n > now) { now = n; again = true; } else [all[a], all[b]] = [all[b], all[a]]; } }
  return [now, all.slice(0, S.pegs)];
}
const seconds = steps => .25 + 1.4 + steps.reduce((t, s, i) => { const p = Math.max(.085, .42 * .93 ** i); return t + (s[0] === 0 ? .3 : s[0] === 3 ? p : p * .75); }, 0);

function play(seed, stop, wind = 'gale') {
  R.start(seed, wind);
  const log = [], pace = []; let S;
  const go = m => { const g = R.move(m); assert.notEqual(g, null, JSON.stringify(m)); log.push(m); return g; };
  while ((S = R.state()).phase < 2) {
    if (stop && stop(S)) break;
    assert.ok(log.length < 200);
    if (S.phase === 0) {
      let [v, line] = hang(S);
      while (S.left && S.score + v < S.targets[S.day] && line.length < S.hand.length) { go(['swap', line]); S = R.state(); [v, line] = hang(S); }
      const f = R.forecast(line).total, got = go(['blow', line]);
      if (!S.helpers.includes(31)) assert.equal(got.total, f, 'the forecast is exact');
      assert.equal(got.steps.at(-1)[4], got.total);
      pace.push(seconds(got.steps));
    } else {
      // Helpers by a rough order of worth, then what is left on offer.
      const rank = h => { const k = LIKED.indexOf(h); return k < 0 ? 99 : k; };
      const order = S.offers.map((o, i) => [o[0] ? 20 + o[0] % 4 : rank(o[1]), i, o]).sort((a, b) => a[0] - b[0]);
      for (const [r, i, o] of order) {
        const now = R.state(); if (!now.picks) break;
        const worst = now.helpers.reduce((w, h, k) => rank(h) > rank(now.helpers[w]) ? k : w, 0);
        if (o[0] || now.helpers.length < 5 || rank(now.helpers[worst]) > r) go(['pick', i, worst]);
      }
      go(['leave']);
    }
  }
  return { log, pace, S };
}

let lines = 0, time = 0, most = 0;
for (let seed = 1; seed <= 60; seed++) {
  const a = play(seed);
  lines += a.pace.length; time += a.pace.reduce((x, y) => x + y, 0); most = Math.max(most, ...a.pace);
  assert.deepEqual(R.replay(seed, a.log, 'gale'), a.log);
  assert.deepEqual(R.state(), a.S, 'a replayed run ends the same');
  for (const wind of ['fair', 'gale']) {
    const text = R.resultText(a.S, fmt, 'https://example.test/', wind);
    assert.ok(text.includes(R.WINDS[wind]));
    assert.deepEqual(R.washFrom(text.slice(text.indexOf('#'))), { seed, wind });
  }
}
console.log(`gust length: mean ${(time / lines).toFixed(1)} s, longest ${most.toFixed(1)} s, ${(lines / 60).toFixed(1)} lines a run`);

// Damaged moves keep the part that was legal.
const good = play(5).log;
for (const bad of [null, 7, ['blow', [0, 0]], ['blow', 'x'], ['pick', -1, 0], ['pick', 0, 1e9], ['nope'], ['swap', Array(99).fill(0)], [['blow']]]) assert.deepEqual(R.replay(5, [...good.slice(0, 1), bad, ...good], 'gale'), good.slice(0, 1));
for (const junk of [undefined, 'x', {}, 4]) assert.deepEqual(R.replay(5, junk), []);

// The winds share the washing and the first four days.
const goals = wind => { R.start(9, wind); return R.state(); };
const fair = goals('fair'), gale = goals('gale');
assert.deepEqual(fair.hand, gale.hand); assert.deepEqual(fair.targets.slice(0, 4), gale.targets.slice(0, 4));
assert.ok(fair.targets.slice(4).every((t, i) => t < gale.targets[i + 4]));
assert.deepEqual(R.washFrom('#wash=5'), { seed: 5, wind: 'fair' }); assert.equal(R.washFrom('#wash=5-storm'), null);
// Only the newest tab may write.
const shelf = new Map(), shop = () => ({ getItem: k => shelf.get(k) ?? null, setItem: (k, v) => shelf.set(k, v) });
assert.ok(R.isMine(shop, 'a')); R.signIn(shop, 'a'); R.signIn(shop, 'b'); assert.ok(!R.isMine(shop, 'a') && R.isMine(shop, 'b'));
assert.ok(R.isMine(() => { throw new Error('blocked'); }, 'a'));

// Damaged or blocked storage.
for (const raw of [null, '', '{', '[]', '7', 'null', '{"daily":5}', '{"daily":{"seed":-1,"log":[]}}', '{"free":{"seed":1.5,"log":{}}}', '{"best":"9","wins":-1,"now":3,"calm":2}']) {
  const s = R.readSave(() => ({ getItem: () => raw }));
  assert.deepEqual(s, { daily: null, free: null, link: null, late: null, wind: 'fair', now: 'daily', best: 0, wins: 0, mute: false, calm: null, dragged: false });
}
const blocked = () => { throw new Error('blocked'); };
assert.equal(R.readSave(blocked).now, 'daily'); assert.equal(R.writeSave(blocked, {}), false);
assert.equal(R.washFrom('#wash=99999999999'), null); assert.equal(R.washFrom('#wash=4294967296'), null); assert.equal(R.washFrom('#x'), null);
assert.equal(R.dateOf(20261224), '24 Dec 2026');
assert.equal(HELPERS.length, 34);
for (const [n, t] of [[0, '0'], [1234567, '1,234,567'], [1.5e9, '1.50B'], [2e12, '2.00T'], [9e15, '9.00Q']]) { assert.equal(fmt(n), t); lettersSvg('+\u00d7' + t); }
for (const t of ['TAKE TWO', 'TAKE THREE', 'ALL DRY', '97% DRY', 'GALE FORCE LAUNDRY']) lettersSvg(t);

// `node tests/page.test.mjs out.json` also writes late runs for looking at.
if (process.argv[2]) {
  const find = test => { for (let s = 1; s < 150; s++) { const r = play(s, test); if (test(r.S)) return { seed: s, log: r.log }; } };
  writeFileSync(process.argv[2], JSON.stringify({ late: find(S => S.day === 6 && S.phase === 0 && S.helpers.length === 5), shop: find(S => S.day === 5 && S.phase === 1 && S.helpers.length === 5), won: find(S => S.phase === 2), lost: find(S => S.phase === 3 && S.day > 3) }));
}
console.log('ok');
