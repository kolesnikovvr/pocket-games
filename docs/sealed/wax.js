// Draws a wax seal. Every letter gets its own: the edge and the stamp follow from its link.
export function wax(seed, plain) {
  let s = 2166136261;
  for (const c of seed) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  const r = () => { s = Math.imul(s ^ s >>> 15, s | 1); s ^= s + Math.imul(s ^ s >>> 7, s | 61); return ((s ^ s >>> 14) >>> 0) / 4294967296; };
  const f = n => n.toFixed(1), waves = [2, 3, 5, 8].map(k => [k, r() * 6.28, (2.6 + r() * 1.6) / Math.sqrt(k)]);
  const p = [...Array(40)].map((_, i) => { const a = i / 40 * 6.2832, d = 45 + waves.reduce((t, [k, o, h]) => t + h * Math.sin(k * a + o), 0); return [50 + d * Math.cos(a), 50 + d * Math.sin(a)]; });
  const mid = (a, b) => f((a[0] + b[0]) / 2) + ' ' + f((a[1] + b[1]) / 2);
  const edge = 'M' + mid(p[39], p[0]) + p.map((q, i) => `Q${f(q[0])} ${f(q[1])} ${mid(q, p[(i + 1) % 40])}`).join('') + 'z';
  let stamp = '';
  if (!plain) {
    const n = 5 + Math.floor(r() * 5), long = 20 + r() * 4, wide = 40 / n + r() * 3, turn = r() * 360, dots = r() < .5, half = r() < .5;
    for (let i = 0; i < n; i++) {
      const t = f(turn + i * 360 / n);
      stamp += `<g transform="rotate(${t} 50 50)"><path d="M50 44Q${f(50 - wide)} ${f(50 - long * .6)} 50 ${f(50 - long)}Q${f(50 + wide)} ${f(50 - long * .6)} 50 44z" ${half ? 'fill="none" stroke="#000" stroke-width="2.4"' : ''}/>` +
        `<g transform="rotate(${f(180 / n)} 50 50)">${dots ? '<circle cx="50" cy="30" r="1.9"/>' : '<path d="M50 40V27" stroke="#000" stroke-width="1.8" stroke-linecap="round"/>'}</g></g>`;
    }
    stamp += '<circle cx="50" cy="50" r="3.6"/>';
  }
  return `<svg viewBox="0 0 100 100"><g filter="url(#wax)"><path d="${edge}" fill-opacity=".5"/><circle cx="50" cy="50" r="33" fill="none" stroke="#000" stroke-width="5" stroke-opacity=".6"/><g fill-opacity=".8" stroke-opacity=".8">${stamp}</g></g></svg>`;
}
