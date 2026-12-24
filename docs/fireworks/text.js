// Turns a line of text in any script into points for the sparks.
const FONT = 'system-ui, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif';
export const graphemes = (s) => (typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter().segment(s)].map((g) => g.segment) : [...s]);

function wrap(g, text, width) {
  const lines = []; let line = '';
  for (const word of text.split(' ')) {
    const joined = line ? line + ' ' + word : word;
    if (g.measureText(joined).width <= width) { line = joined; continue; }
    if (line) lines.push(line);
    line = '';
    if (g.measureText(word).width <= width) { line = word; continue; }
    for (const c of graphemes(word)) { if (line && g.measureText(line + c).width > width) { lines.push(line); line = ''; } line += c; }
  }
  if (line) lines.push(line);
  return lines;
}

/** Fills `out` with x, y, r, g, b for each point; returns how many. Sizes are in world units. */
export function points(text, aspect, out, { most = 2600, mid = .64, tall = .46, limit = .3 } = {}) {
  if (!text) return 0;
  const room = Math.min(aspect * .92, 1.75), W = 1100, k = W / room, tallPx = tall * k;
  const c = document.createElement('canvas'); let g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return 0;
  const font = (px) => { g.font = `700 ${px}px ${FONT}`; };
  let lo = 8, hi = limit * k, lines = [text];
  const broken = (l) => l.length > text.split(' ').length; // prefer not to split words
  for (let pass = 0; pass < 2; pass++) {
    lo = 8; hi = limit * k;
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; font(m); const l = wrap(g, text, W * .97);
      const split = pass === 0 && text.split(' ').some((w) => g.measureText(w).width > W * .97);
      if (!split && l.length * m * 1.22 <= tallPx) lo = m; else hi = m; }
    font(lo); if (lo * room / W > .05 || pass) break;
  }
  lines = wrap(g, text, W * .97);
  // even lines: the narrowest width that keeps the same number of them
  let a = W * .3, b = W * .97; for (let i = 0; i < 10; i++) { const m = (a + b) / 2; const l = wrap(g, text, m); if (l.length <= lines.length && !broken(l)) b = m; else a = m; }
  const even = wrap(g, text, b); if (even.length === lines.length) lines = even;
  const lh = lo * 1.22, h = Math.ceil(lines.length * lh + lo * .5);
  c.width = W; c.height = h; g = c.getContext('2d', { willReadFrequently: true }); font(lo);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  lines.forEach((l, i) => g.fillText(l, W / 2, lo * .25 + lh * (i + .5)));
  const d = g.getImageData(0, 0, W, h).data; let ink = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 127) ink++;
  if (!ink || ink > W * h * .75) return 0; // some privacy modes hand back a blank picture
  const step = Math.max(lo * .034, Math.sqrt(ink / most) * 1.04); let n = 0; points.gap = step / k;
  for (let y = step / 2, row = 0; y < h; y += step * .92, row++) for (let x = (row & 1 ? .25 : .75) * step; x < W && n < most; x += step) {
    const q = Math.sin(n * 78.233 + row * 12.99) * 43758.5, jx = (q - Math.floor(q) - .5) * step * .4, jy = (q * 7 - Math.floor(q * 7) - .5) * step * .4;
    const at = ((y | 0) * W + (x | 0)) * 4; if (d[at + 3] < 128) continue;
    const r = d[at] / 255, gr = d[at + 1] / 255, bl = d[at + 2] / 255, plain = Math.min(r, gr, bl) > .8, f = y / h;
    out[n * 5] = (x + jx - W / 2) / k; out[n * 5 + 1] = mid + (h / 2 - y - jy) / k;
    out[n * 5 + 2] = plain ? 1 : r; out[n * 5 + 3] = plain ? .78 - .2 * f : gr; out[n * 5 + 4] = plain ? .46 - .26 * f : bl; n++;
  }
  return n;
}
