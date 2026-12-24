// The picture for link previews, 1200x630: two halves by the game's own hand that were never meant for each other.
import { engine } from '../docs/engine.js';
import { whole } from '../docs/draw.js';
const doc = new DOMParser().parseFromString(await (await fetch('../docs/index.html')).text(), 'text/html');
document.querySelector('h1').append(document.importNode(doc.querySelector('h1 svg'), true));
const E = await engine(0), find = (who, what, h) => { for (let s = 0; s < 1e6; s += 2) { E.house(s); if (E.first === h && E.subject() === who && E.doing(h) === what) return E.lines(h); } };
const a = find('A moose', 'is bringing a balloon', 0), b = find('A dragon', 'is on roller skates', 1);
const ends = (l) => l.flatMap((s) => (s.crayon ? [] : [0, s.p.length - 3].filter((i) => s.p[i] === 0).map((i) => s.p[i + 1])));
const x = ends(a), y = ends(b), loose = [...x.filter((v) => y.every((w) => Math.abs(v - w) > 16)), ...y.filter((v) => x.every((w) => Math.abs(v - w) > 16))].filter((v, i, l) => l.findIndex((w) => Math.abs(w - v) < 40) === i);
const c = document.querySelector('canvas').getContext('2d'), k = 1104 / 1536;
// the empty top and bottom of the sheet are left out
c.scale(0.68, 0.68); c.translate(260, -48); c.fillStyle = '#fdfdff'; c.fillRect(-400, 0, 2400, 1200);
whole(c, k * 1, false, [a, b], loose);
document.body.dataset.phase = 'done';
