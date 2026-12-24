// Steady Now. The font itself comes from font.wasm (Rust, see ../src); this file is the bar around it.
// SPDX-License-Identifier: AGPL-3.0-only
const $ = id => document.getElementById(id);
const text = $('text'), rounds = $('rounds'), note = $('note');
const MOODS = ['Just water', 'One sip', 'Two beers, tops', 'Happy hour', 'Karaoke time', 'Texting my ex', 'Who moved the floor?'];
// letters per level of drink, as in font.rs
const PACE = [Infinity, 12, 8, 5, 3, 2, 2];
// the excuses get worse with every round
const EXCUSES = [
  ['Just water for me, thank you.', 'I have an early start tomorrow.', 'I am the responsible one tonight.'],
  ['I only came to say hello.', 'Just the one, then I really must go.', 'Grape juice is good for the heart.'],
  ['Same again, and then straight home.', 'Dear boss, I will be in at nine.', 'I feel exactly the same as before.'],
  ['Everybody quiet, this is my song.', 'Let me tell you about my cat again.', 'I speak much better French now.'],
  ['I am perfectly fine to walk home.', 'I love you guys. No, really, I love you.', 'Who gave the microphone to me?'],
  ['Officer, this is how I always walk.', 'I miss you. Also, I lost a shoe.', 'Dear boss, you have beautiful ears.'],
  ['I am not lost. The house has moved.', 'Good evening, kebab. Are you single?', 'The floor started it, your honour.'],
];
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---- small memory, which may be blocked or damaged
const KEY = 'steady-now:muted';
let muted = false;
try { muted = localStorage.getItem(KEY) === '1'; } catch {}

// ---- fonts
let wasm, started;
const loaded = new Promise(r => { started = r; }); // a button may be pressed before the file is here
const files = [], ready = [];
function font(n) {
  return ready[n] ??= (async () => {
    await loaded;
    const len = wasm.font_build(n);
    const at = wasm.font_ptr();
    files[n] = new Uint8Array(wasm.memory.buffer, at, len).slice();
    const face = new FontFace(n ? 'Steady ' + n : 'Steady Sober', files[n]);
    document.fonts.add(await face.load());
  })();
}
const css = n => (n ? `"Steady ${n}"` : '"Steady Sober"');

// ---- sound, silent until the first tap
let audio;
function tone(from, to, at, len, gain, type = 'sine') {
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}
function sound(kind, n = 0) {
  if (muted || !navigator.userActivation?.hasBeenActive) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    if (kind === 'clink') {
      for (const f of [2093, 3322, 5274]) tone(f * (1 - n * 0.02), f * 0.995, 0, 0.35, 0.05);
    } else if (kind === 'gulp') {
      for (let i = 0; i < 3; i++) tone(190 + i * 25, 420 + i * 30, i * 0.13, 0.1, 0.16);
    } else {
      tone(330, 760, 0, 0.07, 0.14, 'triangle'); // hic
    }
  } catch {}
}

// ---- glasses
const cups = [];
for (let i = 0; i < 7; i++) {
  // the first is a glass of water, the rest are beer
  const box = document.createElement('div');
  const shape = i ? 'M12 12H48L44 74H16Z' : 'M16 26H44L41 74H19Z';
  box.innerHTML = `<svg viewBox="0 0 60 76"><clipPath id="c${i}"><path d="${shape}"/></clipPath>
    <path class="inside" d="${shape}"/><g clip-path="url(#c${i})"><g class="drink">${i
      ? '<rect x="8" y="22" width="44" height="60" fill="#ffc53a"/><rect x="8" y="12" width="44" height="13" fill="#fffaf0"/>'
      : '<rect x="8" y="36" width="44" height="50" fill="#8fd3df"/>'}</g></g>
    <path class="cup" d="${shape}"/>${i ? '<path class="cup" d="M47 26h8v26h-10"/>' : ''}</svg>`;
  $('row').append(box);
  cups.push(box.firstChild);
}

let shown = -1;
async function pour(n, loud) {
  rounds.value = n;
  rounds.setAttribute('aria-valuetext', MOODS[n]);
  cups.forEach((c, i) => {
    c.classList.toggle('gone', i ? i <= n : n === 0);
    const lean = i && i <= n ? (i % 2 ? 1 : -1) * (2 + i * 2.2) : 0;
    c.style.transform = `rotate(${lean}deg)`;
  });
  if (n === shown) return;
  if (loud) { sound(n > shown ? 'gulp' : 'clink', n); }
  shown = n;
  await font(n);
  if (shown !== n) return; // the slider has moved on
  text.style.fontFamily = `${css(n)}, "Steady Sober", system-ui, sans-serif`;
  $('mood').style.fontFamily = css(n);
  $('mood').textContent = MOODS[n];
  if (!$('how').hidden) offer();
  if (!typing) fit();
}

function grow() {
  text.style.height = 'auto';
  text.style.height = text.scrollHeight + 'px';
}

// ---- lines
// A hidden copy of the text box, broken by the browser itself.
const mirror = document.createElement('div');
mirror.className = 'mirror';
mirror.setAttribute('aria-hidden', 'true');
text.after(mirror);
const side = 16; // left and right padding of the text box

function copy(s, width) {
  mirror.style.fontFamily = text.style.fontFamily;
  mirror.style.width = width + 'px';
  if (mirror.textContent !== s) mirror.textContent = s;
}
/** The line box, counted from the top, that a rectangle belongs to. */
function lineOf(rect, top, step) { return Math.floor(((rect.top + rect.bottom) / 2 - top) / step); }

/** The lines exactly as the page shows them. */
function lines() {
  const s = text.value;
  copy(s, text.clientWidth - side - extra);
  const node = mirror.firstChild, out = [''];
  if (!node) return out;
  const top = mirror.getBoundingClientRect().top, step = parseFloat(getComputedStyle(mirror).lineHeight);
  const range = document.createRange();
  let line = 0, at = 0;
  for (const { segment } of pieces(s)) {
    if (segment === '\n') { out.push(''); line = -1; at += 1; continue; }
    range.setStart(node, at);
    at += segment.length;
    range.setEnd(node, at);
    const box = range.getClientRects()[0];
    if (box && box.width) {
      const n = lineOf(box, top, step);
      if (line >= 0 && n > line) out.push('');
      line = n;
    }
    out[out.length - 1] += segment;
  }
  return out.map(l => l.trimEnd());
}
const cutter = window.Intl?.Segmenter ? new Intl.Segmenter() : null;
function pieces(s) { return cutter ? cutter.segment(s) : Array.from(s, segment => ({ segment })); }

// Every line starts sober, so a short last line would spoil the ending. A slightly narrower
// text box moves words down until the last line is the long, drunk one.
let extra = 0;
function bestWidth(s) {
  const full = text.clientWidth - side;
  if (!s.trim() || s.length > 600) return 0;
  const parts = [];
  let at = 0;
  for (const p of s.split('\n')) {
    if (p.trim()) parts.push([at, at + p.trimEnd().length]);
    at += p.length + 1;
  }
  let best = -Infinity, choice = 0, natural = 0;
  const range = document.createRange();
  copy(s, full);
  mirror.style.width = 'min-content';
  const word = mirror.getBoundingClientRect().width + 1; // never narrower than the longest word
  for (let cut = 0; cut <= 0.6; cut += 0.03) {
    const w = Math.floor(full * (1 - cut)); // whole pixels, as they will be set
    if (cut && w < word) break;
    copy(s, w);
    const top = mirror.getBoundingClientRect().top, step = parseFloat(getComputedStyle(mirror).lineHeight);
    let score = 0, count = 0;
    parts.forEach(([a, b], i) => {
      range.setStart(mirror.firstChild, a);
      range.setEnd(mirror.firstChild, b);
      const rows = new Map();
      for (const q of range.getClientRects()) {
        const n = lineOf(q, top, step);
        rows.set(n, (rows.get(n) ?? 0) + q.width);
      }
      const all = [...rows.values()], last = all[all.length - 1], longest = Math.max(...all);
      count += all.length;
      // the ending of the whole text matters most
      score += (last - 0.6 * (longest - last)) / full * (i === parts.length - 1 ? 1 : 0.4);
    });
    if (!cut) natural = count;
    score -= (count - natural) * 0.25 + cut * 0.05;
    if (score > best + 1e-6) { best = score; choice = full - w; }
    if (count === parts.length && !cut) return 0; // nothing wraps
  }
  return choice;
}
function fit(s = text.value) {
  extra = bestWidth(s);
  text.style.paddingRight = side / 2 + extra + 'px';
  grow();
}
// A canvas shapes word by word and every word would start sober; no-break spaces keep the line whole.
const whole = s => s.replace(/ /g, '\u00a0');

// ---- the text types itself until somebody touches it
let typing = 0;
function stopTyping(finish) {
  if (!typing) return;
  clearTimeout(typing);
  typing = 0;
  if (finish) { text.value = pending; fit(); }
}
let pending = '';
function type(s) {
  stopTyping();
  pending = s;
  fit(s); // room for the whole text, so that no word jumps on the way
  if (calm.matches) { text.value = s; grow(); return; }
  const all = [...s];
  let i = 0;
  const step = () => {
    text.value = all.slice(0, ++i).join('');
    grow();
    typing = i < all.length ? setTimeout(step, all.length > 120 ? 12 : 48 + (i % 7 === 0 ? 70 : 0)) : 0;
  };
  typing = setTimeout(step, 150);
}

// ---- a reload keeps the text, in this tab only
const SAVE = 'steady-now:text';
let own = false; // somebody's own words, not one of ours
function keep() {
  try { sessionStorage.setItem(SAVE, JSON.stringify({ hash: location.hash, n: +rounds.value, s: typing ? pending : text.value, own })); } catch {}
}
function kept() {
  try {
    const k = JSON.parse(sessionStorage.getItem(SAVE));
    if (k && k.hash === location.hash && typeof k.s === 'string' && [0, 1, 2, 3, 4, 5, 6].includes(k.n)) {
      return { n: k.n, s: k.s.slice(0, 2000), own: k.own === true };
    }
  } catch {}
  return null;
}

// ---- links: #<rounds>-<text in base64url>-z ; the z tells a whole link from a cut one
function address() {
  stopTyping(true);
  const bytes = new TextEncoder().encode(text.value);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return `${location.href.split('#')[0]}#${rounds.value}-${btoa(s).replace(/\+/g, '.').replace(/\//g, '_').replace(/=/g, '')}-z`;
}
function fromLink() {
  const m = /^#([0-6])-([\w.]*)(-z)?/.exec(location.hash);
  if (!m) return location.hash.length > 1 ? { bad: true } : null;
  try {
    const b = m[2].replace(/\./g, '+').replace(/_/g, '/');
    const raw = atob(b.slice(0, b.length - (b.length % 4 === 1 ? 1 : 0)));
    const s = new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0)));
    const clean = s.slice(0, 2000).replace(/\r/g, '');
    // an empty text or nothing but broken characters is no message
    if (!clean.replace(/[\s\ufffd]/g, '')) return { bad: true };
    return { n: +m[1], s: clean, cut: !m[3], own: true };
  } catch { return { bad: true }; }
}

let noteTimer;
function say(s, keep) {
  note.textContent = s;
  clearTimeout(noteTimer);
  if (!keep) noteTimer = setTimeout(() => { note.textContent = ''; }, 5000);
}

// ---- buttons
$('link').onclick = async () => {
  const url = address();
  sound('clink');
  const long = url.length > 2000 ? ' It is long: some messengers may cut it.' : '';
  try {
    await navigator.clipboard.writeText(url);
    $('manual').hidden = true;
    say('Link copied. The text is inside it.' + long);
  } catch {
    $('manual').hidden = false;
    $('manual').value = url;
    $('manual').select();
    say('Copy the link from the box.' + long, true);
  }
};

async function picture() {
  stopTyping(true);
  const n = +rounds.value;
  await font(n);
  const size = parseFloat(getComputedStyle(text).fontSize);
  const canvas = document.createElement('canvas');
  let ctx = canvas.getContext('2d');
  const face = `${size}px ${css(n)}, "Steady Sober", system-ui, sans-serif`;
  ctx.font = face;
  const all = lines();
  while (all.length > 1 && !all[all.length - 1]) all.pop();
  const step = size * 1.36, pad = size * 0.9, foot = Math.max(15, size * 0.36);
  const textWide = Math.max(...all.map(l => ctx.measureText(whole(l)).width), 0);
  ctx.font = `${foot}px "Steady Sober"`;
  const sign = `Steady Now, ${n === 1 ? '1 round' : n + ' rounds'}`, where = 'kolesnikovvr.github.io/pocket-games/tipsy';
  // the address stands beside the name, or under it when the picture is narrow
  const gap = foot * 1.4, one = ctx.measureText(sign).width + gap + ctx.measureText(where).width;
  const stack = one > Math.max(textWide, size * 9);
  const wide = Math.max(textWide, size * 9, stack ? ctx.measureText(where).width : one);
  const w = wide + pad * 2, h = all.length * step + pad * 2 + foot * (stack ? 2.9 : 1.6);
  // sharp, but within what phones can draw
  const k = Math.min(3, 1600 / w, Math.sqrt(12e6 / (w * h)), 12000 / h);
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  ctx = canvas.getContext('2d');
  ctx.scale(k, k);
  ctx.fillStyle = '#ff7f32';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#2b0f3a';
  ctx.font = face;
  all.forEach((l, i) => ctx.fillText(whole(l), pad, pad + step * i + size * 0.98));
  ctx.font = `${foot}px "Steady Sober"`;
  ctx.fillText(sign, pad, h - pad * 0.7 - (stack ? foot * 1.3 : 0));
  ctx.textAlign = stack ? 'left' : 'right';
  ctx.fillText(where, stack ? pad : w - pad, h - pad * 0.7);
  return new Promise(r => canvas.toBlob(r, 'image/png'));
}
$('picture').onclick = async () => {
  const blob = await picture();
  if (!blob) return say('This text is too long for one picture.');
  sound('clink');
  const file = new File([blob], 'steady-now.png', { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  say('Picture saved.');
};

let excuse = 0;
$('excuse').onclick = () => {
  const list = EXCUSES[rounds.value];
  excuse = (excuse + 1) % list.length;
  own = false;
  type(list[excuse]);
  keep();
  sound('hic');
};

let fileUrl;
async function offer() {
  if (phone.matches) return;
  const n = +rounds.value;
  await font(n);
  URL.revokeObjectURL(fileUrl);
  fileUrl = URL.createObjectURL(new Blob([files[n]], { type: 'font/ttf' }));
  const name = n ? `Steady Now ${n}` : 'Steady Now Sober';
  $('file').href = fileUrl;
  $('file').download = name.replaceAll(' ', '') + '.ttf';
  $('family').textContent = name;
  $('size').textContent = `${name}.ttf, ${Math.round(files[n].length / 1000)} KB`;
}
const phone = matchMedia('(hover: none) and (pointer: coarse)');
$('font').onclick = async () => {
  if (phone.matches) { $('computer').hidden = true; $('phone').hidden = false; }
  else await offer();
  $('how').hidden = false;
  $('how').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'nearest' });
};

const paintMute = () => $('mute').setAttribute('aria-pressed', muted);
$('mute').onclick = () => {
  muted = !muted;
  try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch {}
  paintMute();
  sound('hic');
};
paintMute();

rounds.oninput = () => pour(+rounds.value, true).then(keep);
// Sliding shows the same words getting worse; letting go orders a worse excuse.
rounds.onchange = async () => {
  if (own) return;
  await pour(+rounds.value, false);
  excuse = 0;
  type(EXCUSES[rounds.value][0]);
  keep();
};
let pause;
text.addEventListener('pointerdown', () => stopTyping(true));
text.addEventListener('focus', () => stopTyping(true));
text.addEventListener('input', e => {
  // Chrome shapes only the new letter and keeps the old ones, so nobody would ever get drunk
  // while typing. A changed font setting makes it look at the whole line again.
  text.style.fontFeatureSettings = text.style.fontFeatureSettings === 'normal' ? '"calt" 1' : 'normal';
  grow();
  own = text.value.trim() !== '';
  keep();
  clearTimeout(pause);
  pause = setTimeout(fit, 900); // lines settle when the typing stops
  const line = text.value.slice(0, text.selectionStart).split('\n').pop().length;
  if (e.data && line > PACE[rounds.value] * 7 && Math.random() < 0.15) sound('hic');
});
text.addEventListener('paste', e => {
  const more = e.clipboardData?.getData('text') ?? '';
  const room = 2000 - text.value.length + (text.selectionEnd - text.selectionStart);
  if (more.length > room) say('Only the first 2000 characters fit.');
});
addEventListener('resize', () => { clearTimeout(pause); pause = setTimeout(() => fit(typing ? pending : text.value), 120); });

// ---- open the bar
async function open() {
  const got = kept() ?? fromLink();
  const n = got?.n ?? (innerWidth < 760 ? 6 : 4);
  own = got?.own ?? false;
  excuse = 0;
  await pour(n, false);
  type(got && !got.bad ? got.s : EXCUSES[n][0]);
  if (got?.bad) say('This link is damaged, so here is ours.', true);
  else if (got?.cut) say('The link was cut on the way: the end of the text is missing.', true);
}
try {
  const res = await fetch('font.wasm');
  wasm = (await WebAssembly.instantiate(await res.arrayBuffer(), {})).instance.exports;
  started();
  await font(0);
  await open();
  addEventListener('hashchange', open);
} catch (e) {
  say('The font could not start here. Try a newer browser.', true);
  console.error(e);
}
