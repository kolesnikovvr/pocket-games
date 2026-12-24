import test from "node:test";
import assert from "node:assert/strict";
const disk = new Map();
let broken = false;
globalThis.localStorage = {
  getItem: (k) => { if (broken) throw new Error("blocked"); return disk.has(k) ? disk.get(k) : null; },
  setItem: (k, v) => { if (broken) throw new Error("full"); disk.set(k, String(v)); },
  removeItem: (k) => { if (broken) throw new Error("blocked"); disk.delete(k); },
};
const store = await import("../docs/store.js");

test("damaged saves are ignored", () => {
  for (const junk of ["", "{", "null", "7", "[]", '"x"', '{"seed":-1,"log":[0,1]}', '{"seed":1,"log":[0]}', '{"seed":1,"log":[5,1,2,1]}',
    '{"seed":1,"log":[0,"a"]}', '{"seed":1,"log":[999999999,1]}', '{"seed":1.5,"log":[0,1]}', '{"seed":1,"log":{}}']) {
    for (const k of ["round-day", "records", "settings"]) disk.set("overboo/" + k, junk);
    assert.equal(store.round("day"), null, junk);
    assert.deepEqual(store.records(), { best: 0, day: 0, tries: 0, first: 0, dayBest: 0 });
    assert.deepEqual(store.settings(), { sound: true, motion: null, heaved: false });
  }
});
test("a round comes back as it was", () => {
  store.keepRound("day", { seed: 9, day: 2, log: [0, 64, 40, 65] });
  assert.deepEqual(store.round("day"), { seed: 9, day: 2, log: [0, 64, 40, 65] });
  store.forgetRound("day");
  assert.equal(store.round("day"), null);
});
test("one kind of round does not push out another", () => {
  store.keepRound("day", { seed: 1, day: 1, log: [0, 1] });
  store.keepRound("link", { seed: 2, day: 0, log: [0, 3] });
  assert.equal(store.round("day").seed, 1);
  assert.equal(store.round("link").seed, 2);
  assert.equal(store.round("free"), null);
});
test("everything is under our prefix", () => {
  store.keepSettings({ sound: false, motion: true });
  assert.ok([...disk.keys()].every((k) => k.startsWith("overboo/")));
});
test("blocked storage still works for this visit", () => {
  broken = true;
  store.keepRecords({ best: 5, day: 1, tries: 1, first: 5, dayBest: 5 });
  assert.equal(store.records().best, 5);
  broken = false;
});
