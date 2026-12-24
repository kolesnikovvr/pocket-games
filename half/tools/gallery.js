// Every creature of the game's own hand, as drawn on some day. ?a=0|1 fold, ?h=0|1 half
import { engine } from '../docs/engine.js';
import { place, strokes, TINT } from '../docs/draw.js';
const q = new URLSearchParams(location.search), a = +q.get('a'), h = +q.get('h'), z = 0.25, seen = {}, c = document.createElement('canvas');
const W = (a ? 1024 : 768) * z, H = (a ? 768 : 1024) * z, cols = 6;
c.width = (W + 8) * cols; c.height = (H + 24) * 2; document.body.style.margin = 0; document.body.append(c);
const g = c.getContext('2d'), E = await engine(0); let n = 0; const props = new Set();
for (let s = 0; s < 40000 && n < 12; s++) {
  E.house(s); if (E.tall !== !!a || E.first !== h || seen[E.subject()]) continue;
  if (props.has(E.doing(h)) && props.size < 6) continue;
  props.add(E.doing(h)); seen[E.subject()] = 1;
  const x = (n % cols) * (W + 8), y = Math.floor(n / cols) * (H + 24); n++;
  g.save(); g.translate(x, y); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.strokeRect(0, 0, W, H);
  strokes(g, E.lines(h), place(h, !!a, h ? 0 : 768), z, TINT[h]);
  g.fillStyle = '#000'; g.font = '11px sans-serif'; g.fillText(E.subject() + ' ' + E.doing(h), 0, H + 13); g.restore();
}
document.body.dataset.phase = 'done';
