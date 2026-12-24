import { clean, merge } from '../docs/store.js';
import assert from 'node:assert';
for (const bad of [null, '', '{', '[]', '7', '"x"', '{"best":7,"pics":[1],"reach":1e99,"day":"q"}', '{"reach":-4,"best":{"0":"9","1":1e400},"pics":{"0":"javascript:alert(1)"},"day":{"grid":7}}']) {
  const s = clean(bad); assert.equal(s.reach, 0); assert.deepEqual(s.best, {}); assert.deepEqual(s.pics, {});
}
const s = clean('{"reach":5,"best":{"0":0.9},"pics":{"0":"data:image/jpeg;base64,AAAA"},"mute":true,"day":{"n":3,"best":0.5,"tries":2,"grid":"🟩🟥<b>"}}');
assert.equal(s.reach, 5); assert.equal(s.best[0], 0.9); assert.equal(s.day.grid, '🟩🟥'); assert.ok(s.pics[0]);
const m = merge(clean('{"reach":3,"best":{"0":0.9}}'), clean('{"reach":9,"best":{"0":0.7,"5":0.8},"flowers":{"5":2}}'));
assert.equal(m.reach, 9); assert.equal(m.best[0], 0.9); assert.equal(m.best[5], 0.8); assert.equal(m.flowers[5], 2);
console.log('store ok');
