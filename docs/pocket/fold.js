// Paper geometry of the folding guide. Pure functions: the page animates them, the tests check them.
// Space: x right, y down, z towards the reader. The sheet starts flat, printed side up, its middle at 0,0.
// A panel is { o, x, y }: the place of the page's own top left corner and its unit directions right and down.
const { sin, cos, PI } = Math;
/** Column and row of pages 1 to 8 on the sheet; row 0 is printed upside down. The same table as spot() in sheet.rs. */
export const SPOT = [[3, 1], [3, 0], [2, 0], [1, 0], [0, 0], [0, 1], [1, 1], [2, 1]];
const deg = a => a * PI / 180;

/** L: top half folded back, 0..180. C: left half folded back. Q: outer quarter folded back after C. */
export function flat(w, h, { L = 0, C = 0, Q = 0 }) {
  return SPOT.map(([c, r]) => {
    const up = r === 1 ? 1 : -1;
    const p = { o: r === 1 ? [(c - 2) * w, 0, 0] : [(c - 1) * w, 0, 0], x: [up, 0, 0], y: [0, up, 0] };
    const about = (axis, at, a) => {
      const s = sin(a), k = cos(a);
      const turn = axis === 'x' ? ([x, y, z]) => [x, y * k - z * s, y * s + z * k] : ([x, y, z]) => [x * k + z * s, y, -x * s + z * k];
      const o = [p.o[0] - at, p.o[1], p.o[2]];
      const t = turn(o); p.o = [t[0] + at, t[1], t[2]];
      p.x = turn(p.x); p.y = turn(p.y);
    };
    if (r === 0) about('x', 0, deg(L));       // up and back over the long middle line
    if (c < 2) about('y', 0, deg(C));        // the left half goes behind the right one
    if (c === 0 || c === 3) about('y', w, deg(-Q));
    return p;
  });
}
/** After the long fold: `open` 0..90 pushes the ends together, `shut` 0..1 lays all four leaves behind the cover. */
export function ring(w, h, { open = 0, shut = 0 }) {
  const a = deg(open), hx = w * cos(a), hz = w * sin(a);
  // Direction of each leaf from the spine, seen from above, once the ends have met.
  const to = [0, 90, 180, 270].map((d, i) => deg(d + (i * 0.35 - d) * shut));
  const page = (from, toPt) => { // left and right end of a page, seen from its printed side
    const d = [toPt[0] - from[0], toPt[1] - from[1]], l = Math.hypot(...d) || 1;
    return { o: [from[0], 0, from[1]], x: [d[0] / l, 0, d[1] / l], y: [0, 1, 0] };
  };
  if (shut > 0) {
    const tip = i => [w * cos(to[i]), -w * sin(to[i])];
    const s = [0, 0];
    return [page(s, tip(0)), page(tip(0), s), page(s, tip(1)), page(tip(1), s), page(s, tip(2)), page(tip(2), s), page(s, tip(3)), page(tip(3), s)]
      .map(p => (p.o[0] -= w / 2 * shut, p));
  }
  const R = [hx, 0], Lf = [-hx, 0], F = [0, hz], B = [0, -hz], end = hx + w;
  return [page(R, [end, 0]), page([end, 0], R), page(R, B), page(B, Lf), page(Lf, [-end, 0]), page([-end, 0], Lf), page(Lf, F), page(F, R)];
}
export const at = (p, u, v) => [0, 1, 2].map(i => p.o[i] + p.x[i] * u + p.y[i] * v);
/** Pairs of page edges that are the same line of paper. The cut runs along the tops of 3, 4, 7 and 8. */
export const JOINS = [['top', 1, 2], ['top', 5, 6], ['side', 2, 3], ['side', 3, 4], ['side', 4, 5], ['side', 6, 7], ['side', 7, 8], ['side', 8, 1]];
