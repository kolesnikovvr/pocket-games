// Everything here is drawn in code. Ornaments live in a box from x -50..50 and y -100..0, feet at 0,0.
export const INK = '#3b1d45', PINK = '#ff5f96', BUTTER = '#ffe48a', CHALK = '#fff8ef';

const cache = new Map();
const path = d => { let p = cache.get(d); if (!p) cache.set(d, p = new Path2D(d)); return p; };
let W = 5;
const F = (c, d, fill, line = INK, w = W) => { const p = path(d); if (fill) { c.fillStyle = fill; c.fill(p); } if (line) { c.strokeStyle = line; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.stroke(p); } };
const L = (c, d, col = INK, w = W) => F(c, d, null, col, w);
const E = (c, x, y, a, b, fill, line = INK, w = W) => { c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (line) { c.strokeStyle = line; c.lineWidth = w; c.stroke(); } };
const eye = (c, x, y, r = 3.5) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = INK; c.fill(); };

export const NAMES = [
  'Gone Fishing Gnome', 'Plastic Flamingo', 'Concrete Hedgehog', 'Surprised Toad',
  'Wind Chime Cow', 'Watering-Can Elephant', 'Tin Sunflower', 'Moss Dolphin',
  'Iron Snail', 'Very Squeaky Duck', 'Mirror Ball', 'Extremely Long Dachshund',
  'Skating Tortoise', 'Balloon Rhino', 'Disco Pineapple', 'Totem of Tired Owls',
  'Knee-High Lighthouse', 'Robot Mole', 'Nosy Weathercock', 'Thirsty Heron',
  'Lion in Slippers', 'Marble Foot', 'Restless Topiary Bear', 'Champagne Swan',
  'The Big Pink',
];
export const HOW = [
  'light', 'light', 'heavy', 'light', 'jingles', 'leaks', 'catches the wind', 'leaks', 'heavy', 'squeaks', 'slides', 'very wide',
  'on wheels', 'catches the wind', 'shines', 'wide', 'shines', 'pulls back', 'catches the wind', 'leaks', 'heavy', 'wide', 'wriggles', 'slides', 'on wheels, downhill',
];

const flamingo = (c, body = PINK, dark = '#e23b78') => {
  L(c, 'M-4 -38 L-4 0 M10 -38 L10 -20 L2 -14', '#e8902f', 5);
  F(c, 'M-34 -52 C-30 -72 2 -72 14 -60 C24 -72 6 -86 14 -96 C24 -106 40 -96 36 -86 L46 -80 L34 -80 C30 -80 26 -86 24 -84 C20 -76 38 -60 26 -46 C14 -32 -18 -32 -34 -52Z', body);
  F(c, 'M-24 -54 C-14 -62 2 -60 6 -52 C0 -44 -14 -42 -24 -54Z', dark, null);
  F(c, 'M37 -88 L48 -79 L36 -80Z', INK, null); eye(c, 25, -91);
};
const O = [
  c => { // gnome
    L(c, 'M24 -46 L46 -92 L46 -30', '#8a5a34', 4); F(c, 'M41 -30 C46 -38 51 -30 46 -22Z', '#7fd0e8');
    F(c, 'M-26 0 C-32 -40 -20 -50 0 -50 C22 -50 30 -36 26 0Z', '#3f7fd1'); L(c, 'M-26 -20 L26 -20', INK, 6);
    F(c, 'M-22 -52 C-24 -14 0 -16 0 -14 C2 -16 24 -14 22 -52Z', '#fff'); F(c, 'M-24 -52 C-10 -60 10 -60 24 -52 L6 -100Z', '#ef4f45');
    E(c, 0, -47, 7, 6, '#ffb59a'); eye(c, -11, -50, 3); eye(c, 11, -50, 3); },
  c => flamingo(c),
  c => { // hedgehog
    F(c, 'M-44 0 L-48 -18 L-36 -22 L-40 -42 L-24 -40 L-20 -60 L-6 -50 L6 -62 L14 -46 L28 -46 L28 -30 C38 -28 46 -16 48 -8 L44 0Z', '#a9a4ab');
    F(c, 'M20 0 C18 -26 34 -28 48 -8 L44 0Z', '#d3ced2'); eye(c, 32, -14); eye(c, 48, -8, 4.5); L(c, 'M-26 -14 l4 -8 M-8 -18 l4 -8 M-14 -34 l4 -8 M6 -30 l4 -8', '#6f6874', 4); },
  c => { // toad
    F(c, 'M-40 0 C-48 -30 -28 -48 0 -48 C28 -48 48 -30 40 0Z', '#7cc24a'); F(c, 'M-22 0 C-24 -22 24 -22 22 0Z', '#e8f0a0', null);
    E(c, -20, -52, 13, 13, '#fff'); E(c, 20, -52, 13, 13, '#fff'); eye(c, -20, -52, 5); eye(c, 20, -52, 5); E(c, 0, -28, 9, 11, '#c93b5c'); },
  c => { // wind chime cow
    L(c, 'M-34 -92 L34 -92 M0 -92 L0 -78', INK, 6); L(c, 'M-26 -92 L-26 -20 M-13 -92 L-13 -8 M13 -92 L13 -8 M26 -92 L26 -20', '#b9cbd8', 6);
    F(c, 'M-30 -72 C-30 -82 30 -82 30 -72 L22 -42 C16 -30 -16 -30 -22 -42Z', '#fff'); F(c, 'M4 -79 C18 -80 30 -78 29 -68 C20 -54 6 -62 4 -79Z', INK, null);
    F(c, 'M-20 -44 C-14 -56 14 -56 20 -44 C14 -30 -14 -30 -20 -44Z', '#ffb3c1'); eye(c, -7, -43, 3); eye(c, 7, -43, 3); eye(c, -14, -62); E(c, 14, -62, 4, 4, '#fff', null); L(c, 'M-30 -72 L-42 -66 M30 -72 L42 -66', INK, 6); },
  c => { // elephant can
    F(c, 'M-36 0 L-30 -52 C-20 -66 14 -66 22 -52 L28 0Z', '#6db3d6'); L(c, 'M-32 -44 C-58 -52 -56 -12 -34 -14', INK, 6);
    F(c, 'M16 -48 C38 -46 34 -76 46 -84 L52 -76 C46 -62 46 -26 20 -26Z', '#6db3d6'); F(c, 'M-6 -58 C10 -64 14 -34 2 -28 C-14 -26 -18 -50 -6 -58Z', '#9fd3ea'); eye(c, 15, -50); L(c, 'M54 -88 l6 -6 M58 -80 l8 0 M50 -94 l0 -8', '#3b8fc0', 4); },
  c => { // tin sunflower
    L(c, 'M0 0 L0 -50', '#3f9a5a', 8); F(c, 'M0 -14 C-22 -30 -32 -16 -30 -10 C-20 -4 -8 -6 0 -14Z', '#5cc27a');
    for (let i = 0; i < 9; i++) { c.save(); c.translate(0, -66); c.rotate(i * .698); F(c, 'M-7 -12 C-14 -30 0 -38 0 -38 C0 -38 14 -30 7 -12Z', i % 2 ? '#ffd23f' : '#ffb52e', INK, 4); c.restore(); }
    E(c, 0, -66, 15, 15, '#8b4a2b'); eye(c, -5, -69, 2.5); eye(c, 5, -69, 2.5); L(c, 'M-6 -61 Q0 -56 6 -61', INK, 3); },
  c => { // moss dolphin
    F(c, 'M-30 0 L-22 -12 L22 -12 L30 0Z', '#b7b0b9'); F(c, 'M-8 -12 C-46 -30 -34 -88 8 -86 C22 -92 30 -88 26 -80 C36 -74 46 -72 48 -66 C40 -62 30 -62 24 -62 C2 -58 6 -30 22 -22 L10 -12 L8 -4Z', '#7f9fae');
    F(c, 'M-26 -62 C-20 -84 2 -88 8 -86 C0 -72 -14 -70 -26 -62Z', '#6aa84a', null); F(c, 'M-26 -34 C-16 -38 -8 -26 -12 -16 C-20 -20 -24 -26 -26 -34Z', '#6aa84a', null); eye(c, 22, -74); },
  c => { // iron snail
    F(c, 'M-44 0 C-50 -10 -30 -14 -10 -12 L26 -12 C24 -26 26 -40 36 -42 C48 -40 46 -8 44 0Z', '#8d6b5b'); E(c, -8, -38, 30, 30, '#5d5470'); L(c, 'M-8 -38 C2 -46 8 -30 -6 -26 C-26 -24 -26 -54 -4 -56 C18 -56 20 -28 8 -18', '#a99fc0', 5);
    L(c, 'M34 -42 L30 -56 M42 -42 L46 -56'); eye(c, 30, -57, 4); eye(c, 46, -57, 4); },
  c => { // duck
    F(c, 'M-44 -30 C-44 -48 -36 -44 -28 -34 C-14 -40 0 -38 8 -40 C-4 -72 40 -76 38 -46 C40 -30 34 -26 32 -22 C32 -6 20 0 0 0 C-28 0 -44 -10 -44 -30Z', '#ffd94a'); F(c, 'M-20 -22 C-8 -30 8 -28 12 -18 C2 -8 -14 -8 -20 -22Z', '#f3b52a', null);
    F(c, 'M36 -52 L52 -48 L37 -42Z', '#f07f2e'); eye(c, 24, -53, 4); L(c, 'M-36 -58 l-6 -8 M-24 -60 l0 -10', '#b48300', 4); },
  c => { // mirror ball
    F(c, 'M-20 0 L-12 -30 L12 -30 L20 0Z', '#c7bfcf'); E(c, 0, -58, 34, 34, '#74a7f0'); F(c, 'M-33 -52 C-10 -40 14 -66 33 -62 C30 -40 14 -26 0 -25 C-14 -25 -30 -36 -33 -52Z', '#4fc08f', null); F(c, 'M-22 -72 C-18 -82 -6 -84 0 -82 C-8 -78 -14 -74 -18 -66Z', '#fff', null); E(c, 0, -58, 34, 34, null); },
  c => { // dachshund
    c.save(); c.scale(1.55, 1); L(c, 'M-40 -10 L-40 0 M-32 -10 L-32 0 M22 -10 L22 0 M30 -10 L30 0', '#8c4a24', 7); F(c, 'M-46 -20 C-46 -30 -20 -28 22 -28 C22 -46 44 -48 44 -36 L52 -32 C54 -26 44 -24 38 -24 C38 -8 30 -8 22 -8 L-38 -8 C-46 -8 -46 -14 -46 -20Z', '#b8652f'); F(c, 'M24 -42 C16 -40 16 -24 24 -22 C30 -26 30 -40 24 -42Z', '#7d3d1c', null); eye(c, 36, -36, 3); eye(c, 52, -30, 3.5); L(c, 'M-46 -20 L-54 -32'); L(c, 'M-26 -28 L-26 -8 M-12 -28 L-12 -8', '#7fd3c4', 7); c.restore(); },
  c => { // skating tortoise
    F(c, 'M-42 -14 L42 -14 L36 -8 L-36 -8Z', '#ff7d5c'); E(c, -26, -4, 6, 6, '#fff'); E(c, 26, -4, 6, 6, '#fff');
    F(c, 'M24 -30 C36 -54 52 -48 48 -36 C46 -28 36 -20 26 -18Z', '#a6d36b'); F(c, 'M-36 -16 C-38 -60 28 -62 30 -16Z', '#3f8f63'); L(c, 'M-18 -18 L-12 -46 M12 -18 L8 -48 M-32 -30 L28 -32', '#bfe39a', 4); eye(c, 41, -40); F(c, 'M26 -48 C34 -58 50 -56 52 -44Z', '#ffd23f'); },
  c => { // balloon rhino
    L(c, 'M0 0 C-6 -8 6 -14 0 -22', INK, 3); F(c, 'M-44 -52 C-46 -84 6 -88 16 -72 C30 -80 46 -66 42 -54 L52 -72 L46 -44 C40 -34 24 -34 18 -38 L18 -24 L6 -24 L4 -32 L-20 -32 L-22 -24 L-34 -24 L-36 -36 C-42 -40 -44 -46 -44 -52Z', '#b58cf0'); F(c, 'M-30 -64 C-24 -76 -8 -78 -2 -76 C-10 -70 -20 -68 -30 -64Z', '#e2ccff', null); eye(c, 28, -60); F(c, 'M12 -76 L14 -90 L22 -78Z', '#9068cf'); },
  c => { // disco pineapple
    F(c, 'M0 -62 L-20 -90 L-6 -80 L0 -102 L6 -80 L20 -90Z', '#3fb57a'); F(c, 'M-28 -32 C-28 -76 28 -76 28 -32 C28 8 -28 8 -28 -32Z', '#ffc93c');
    L(c, 'M-24 -48 L18 -4 M-26 -26 L4 0 M-14 -60 L27 -20 M24 -48 L-18 -4 M26 -26 L-4 0 M14 -60 L-27 -20', '#e58f1b', 3); L(c, 'M-22 -38 L-4 -38 L-6 -28 L-18 -28 Z M22 -38 L4 -38 L6 -28 L18 -28Z', INK, 4); F(c, 'M-24 -39 L24 -39 L18 -27 L6 -27 L2 -36 L-2 -36 L-6 -27 L-18 -27Z', PINK); },
  c => { // owls
    for (const [y, s, a] of [[0, 1, '#a56b43'], [-34, .9, '#d08b4a'], [-65, .8, '#8f7bb5']]) { c.save(); c.translate(0, y); c.scale(s * 1.15, s); F(c, 'M-28 0 C-34 -30 -28 -38 -26 -42 L-14 -36 L14 -36 L26 -42 C28 -38 34 -30 28 0Z', a); E(c, -11, -22, 9, 9, '#fff', INK, 4); E(c, 11, -22, 9, 9, '#fff', INK, 4); L(c, 'M-19 -23 L-3 -23 M3 -23 L19 -23', INK, 4); F(c, 'M-4 -15 L4 -15 L0 -8Z', '#ffb52e', null); c.restore(); } },
  c => { // lighthouse
    F(c, 'M-24 0 L-15 -64 L15 -64 L24 0Z', '#fff'); F(c, 'M-22 -14 L-19 -32 L19 -32 L22 -14Z', '#ef4f45', null); F(c, 'M-17 -48 L-15 -62 L15 -62 L17 -48Z', '#ef4f45', null); L(c, 'M-24 0 L-15 -64 L15 -64 L24 0Z'); F(c, 'M-14 -64 L-14 -82 L14 -82 L14 -64Z', '#fff2a0'); F(c, 'M-19 -82 L0 -98 L19 -82Z', '#3f7fd1'); F(c, 'M16 -80 L52 -90 L52 -58 L16 -68Z', 'rgba(255,240,150,.75)', null); },
  c => { // robot mole
    F(c, 'M-40 0 C-30 -14 30 -14 40 0Z', '#8a5a34'); F(c, 'M-26 -6 C-28 -56 -18 -66 0 -66 C18 -66 28 -56 26 -6Z', '#9aa6b8'); F(c, 'M-20 -50 L20 -50 L20 -34 L-20 -34Z', '#29344d'); E(c, -9, -42, 4, 4, '#6cf0c2', null); E(c, 9, -42, 4, 4, '#6cf0c2', null); E(c, 0, -28, 7, 6, PINK); L(c, 'M0 -66 L0 -84'); E(c, 0, -88, 6, 6, '#ef4f45'); L(c, 'M-26 -20 L-42 -30 L-46 -22 M26 -20 L42 -30 L46 -22'); },
  c => { // weathercock
    L(c, 'M0 0 L0 -40 M-26 -28 L26 -28', INK, 6); F(c, 'M26 -36 L42 -28 L26 -20Z', '#ef4f45'); F(c, 'M-40 -84 C-30 -66 -22 -62 -8 -66 C0 -70 0 -84 10 -92 L16 -100 L20 -92 L28 -96 L28 -86 L40 -80 L28 -76 C28 -52 14 -40 -4 -40 C-32 -40 -44 -60 -40 -84Z', '#e8a93a'); F(c, 'M28 -76 C36 -70 30 -62 26 -66Z', '#ef4f45', null); eye(c, 21, -84); L(c, 'M-28 -66 C-22 -54 -10 -50 2 -56', '#b06f12', 4); },
  c => { // heron
    L(c, 'M-6 -40 L-6 0 M4 -40 L4 0', '#6d7f92', 4); F(c, 'M-36 -38 C-26 -62 6 -60 14 -50 C20 -62 8 -80 16 -90 C24 -100 36 -92 32 -82 C26 -74 34 -52 20 -40 C6 -30 -22 -32 -36 -38Z', '#b9cbe0'); F(c, 'M31 -88 L54 -72 L30 -80Z', '#ffb52e'); L(c, 'M16 -92 L0 -98', INK, 4); eye(c, 25, -87); F(c, 'M34 -14 L56 -14 L52 0 L38 0Z', '#7fd0e8'); },
  c => { // lion
    F(c, 'M-34 -10 C-40 -46 -8 -48 0 -46 L26 -30 L28 -10Z', '#cfc8c0'); E(c, 12, -58, 27, 27, '#a89e94'); E(c, 12, -56, 17, 17, '#e6dfd6'); eye(c, 6, -59, 3); eye(c, 18, -59, 3); F(c, 'M7 -52 L17 -52 L12 -46Z', INK, null); L(c, 'M-34 -20 C-52 -30 -40 -50 -48 -56', INK, 5); for (const x of [-26, 8, 26]) F(c, `M${x - 13} 0 C${x - 14} -16 ${x + 10} -16 ${x + 14} 0Z`, PINK); E(c, 31, -8, 5, 5, '#fff', null); E(c, 13, -8, 5, 5, '#fff', null); },
  c => { // marble foot
    c.save(); c.scale(1.3, 1); F(c, 'M-34 0 C-42 -16 -30 -30 -28 -46 L-28 -84 L2 -84 L2 -50 C6 -34 34 -28 40 -14 C42 -6 40 0 34 0Z', '#f3eef2'); L(c, 'M22 0 C20 -8 24 -12 28 -12 M10 0 C8 -10 14 -14 18 -14 M-22 -70 C-14 -60 -20 -52 -12 -44 M-12 -78 C-6 -72 -10 -66 -4 -60', '#b9adc4', 3); E(c, -13, -84, 15, 6, '#dcd2e2'); E(c, 34, -11, 4, 3, PINK, INK, 3); c.restore(); },
  c => { // topiary bear
    F(c, 'M-22 0 L-17 -14 L17 -14 L22 0Z', '#d97b4a'); const g = '#4a9b4f'; E(c, 0, -34, 26, 24, g); E(c, -16, -82, 9, 9, g); E(c, 16, -82, 9, 9, g); E(c, 0, -68, 22, 19, g); E(c, -28, -44, 9, 12, g); E(c, 30, -52, 9, 12, g); L(c, 'M-12 -34 l4 4 M6 -44 l4 4 M8 -24 l4 4 M-10 -50 l4 4 M-2 -80 l4 3', '#2d6b3b', 4); E(c, 0, -62, 8, 6, '#bfe39a', INK, 3); eye(c, -8, -71); eye(c, 8, -71); eye(c, 0, -64, 3); },
  c => { // champagne swan
    F(c, 'M-42 -30 C-36 -50 -22 -40 -6 -34 C6 -32 12 -40 8 -52 C0 -72 10 -92 24 -90 C36 -88 36 -76 30 -74 C20 -78 18 -68 22 -56 C30 -30 24 -8 -4 -8 C-28 -8 -42 -16 -42 -30Z', '#fff'); F(c, 'M32 -84 L46 -76 L31 -76Z', '#f07f2e'); eye(c, 25, -83, 3); F(c, 'M-26 -36 L-22 -58 L-6 -58 L-2 -36 C-8 -26 -20 -26 -26 -36Z', '#ffe9a0'); L(c, 'M-18 -44 l0 -1 M-11 -50 l0 -1 M-14 -36 l0 -1', '#f0b23a', 5); L(c, 'M-20 -66 l-3 -8 M-12 -68 l2 -9', '#f0b23a', 4); F(c, 'M-30 0 L-22 -8 L10 -8 L18 0Z', '#c7bfcf'); },
  c => { // The Big Pink
    c.save(); W = 3; F(c, 'M-40 -6 L40 -6 L34 -16 L-34 -16Z', '#ffd23f', INK, 3); E(c, -26, -4, 6, 6, '#7a6688', INK, 3); E(c, 26, -4, 6, 6, '#7a6688', INK, 3); F(c, 'M-30 -16 C-34 -28 34 -28 30 -16Z', '#7fd0e8', INK, 3); c.translate(0, -18); c.scale(.95, .82); flamingo(c); W = 5; F(c, 'M12 -96 L10 -108 L18 -102 L24 -112 L29 -102 L37 -106 L35 -95Z', '#ffd23f', INK, 3); c.restore(); },
];
export const drawOrnament = (c, i, x, y, h, tint) => { c.save(); c.translate(x, y); c.scale(h / 100, h / 100); O[i](c); c.restore(); };

const sprites = new Map();
export function clearSprites() { sprites.clear(); }
/** Cached picture of an ornament, h pixels high. Season glazes shift the colours. */
export function ornament(i, h, season = 0) {
  const key = i + '|' + Math.round(h) + '|' + season; let s = sprites.get(key);
  if (!s) {
    s = document.createElement('canvas'); s.width = Math.ceil(h * 1.9); s.height = Math.ceil(h * 1.25);
    const c = s.getContext('2d'); c.translate(s.width / 2, h * 1.18); c.scale(h / 100, h / 100); O[i](c);
    if (season) { c.globalCompositeOperation = 'source-atop'; c.globalAlpha = .38; c.fillStyle = ['#ffcf3a', '#58d3ff', '#ff7ad9', '#7dff9b', '#ff9a4a', '#c7b7ff'][(season - 1) % 6]; c.fillRect(-100, -120, 200, 130); c.globalAlpha = .5; c.fillStyle = '#fff'; for (let k = -2; k < 5; k++) for (let j = 0; j < 6; j++) { c.beginPath(); c.arc(k * 24 - 24 + (j % 2) * 12, -j * 18 - 8, 3.4, 0, 7); c.fill(); } }
    if (sprites.size > 120) sprites.clear(); sprites.set(key, s);
  }
  return s;
}

// People. Units: 100 = about 1.55 yards of street. dir is where they look, t the walking clock.
const legs = (c, t, move, col, shoe) => { const a = move ? Math.sin(t) * 9 : 0; for (const s of [-1, 1]) { L(c, `M${s * 9} -22 L${s * 9} ${-5 - Math.max(0, s * a)}`, col, 9); E(c, s * 9 + 3, -3 - Math.max(0, s * a), 9, 5.5, shoe, INK, 4); } };
const face = (c, dx, dy, y, shut, o = {}) => {
  const x = dx * 8, yy = y + dy * 4; if (dy < -.75) return;
  if (shut) L(c, `M${x - 10} ${yy} q4 4 8 0 M${x + 3} ${yy} q4 4 8 0`, INK, 3); else for (const s of [-7, 7]) { if (o.wide) { E(c, x + s, yy, 6, 7, '#fff', INK, 3); eye(c, x + s + dx * 2, yy + dy * 2, 3); } else eye(c, x + s, yy, 3.2); }
  if (o.nose !== 0) E(c, x + dx * 4, yy + 6, 4, 3.4, o.nose || '#f09a86', null);
};
const SK = ['#f6c4a3', '#8d5a3f', '#f2b48c', '', '#e7ad85', '#e7ad85', '#c98d63', '', '', '#f3cbb0', '#6f4632'];

export function player(c, o) { // dressing gown, curlers, very pink slippers
  const { dx, dy, t, move, carry, scared } = o;
  legs(c, t, move, '#f6c4a3', PINK);
  F(c, 'M-22 -14 C-24 -44 -18 -60 0 -60 C18 -60 24 -44 22 -14 C10 -8 -10 -8 -22 -14Z', '#6f4bb8'); L(c, 'M0 -58 L2 -11', '#4a2d86', 3); L(c, 'M-20 -30 L20 -30', BUTTER, 6);
  if (dy > -.75) F(c, 'M-8 -60 L0 -46 L8 -60Z', '#fff', null);
  if (carry) L(c, 'M-20 -48 L-26 -84 M20 -48 L26 -84', '#6f4bb8', 10); else { const a = move ? Math.sin(t) * 8 : 0; L(c, `M-20 -48 L-27 ${-30 + a} M20 -48 L27 ${-30 - a}`, '#6f4bb8', 10); }
  E(c, 0, -74, 20, 18, '#f6c4a3'); face(c, dx, dy, -73, false, { wide: scared });
  F(c, 'M-21 -76 C-22 -98 22 -98 21 -76 C12 -86 -12 -86 -21 -76Z', '#c25a2b'); for (const x of [-15, 0, 15]) E(c, x, -91 + Math.abs(x) / 4, 7.5, 6, BUTTER, INK, 3.5);
}

export function neighbour(c, i, o) {
  const { dx, dy, t, move, shut, mad, dazed, clock } = o, s = SK[i];
  const arms = (col, y = -46) => { const a = mad ? -26 : move ? Math.sin(t) * 7 : 0; L(c, mad ? `M-19 ${y} L-30 ${y + a} M19 ${y} L30 ${y + a}` : `M-19 ${y} L-25 ${y + 18 + a} M19 ${y} L25 ${y + 18 - a}`, col, 9); };
  const f = { wide: mad || dazed };
  if (i === 0) { // Snoozle
    if (!move && !mad && !dazed) { F(c, 'M-34 0 L-26 -40 L26 -40 L34 0Z', '#fff'); for (const x of [-18, 0, 18]) F(c, `M${x - 5} -38 L${x + 5} -38 L${x + 6} -2 L${x - 6} -2Z`, '#ef4f45', null); L(c, 'M-34 0 L-26 -40 L26 -40 L34 0'); }
    else legs(c, t, move, '#5f8fd0', '#8a5a34');
    F(c, 'M-22 -16 C-26 -46 -16 -56 0 -56 C16 -56 26 -46 22 -16Z', '#7fb2e8'); L(c, 'M-8 -52 L-8 -16 M8 -52 L8 -16', '#fff', 4); arms('#7fb2e8');
    E(c, 0, -66, 19, 17, s); face(c, dx, dy, -66, shut, f); F(c, 'M-12 -58 Q0 -64 12 -58 Q0 -50 -12 -58Z', '#eee', INK, 3); F(c, 'M-20 -72 C-14 -90 16 -92 20 -74 C30 -80 34 -66 36 -58 C22 -76 -10 -78 -20 -72Z', '#3f7fd1'); E(c, 36, -56, 6, 6, '#fff');
  } else if (i === 1) { // Mrs Waters
    legs(c, t, move, '#3f9a5a', '#3f9a5a'); F(c, 'M-26 -12 C-20 -50 -14 -56 0 -56 C14 -56 20 -50 26 -12Z', '#ffb52e'); E(c, -8, -30, 4, 4, '#fff', null); E(c, 10, -22, 4, 4, '#fff', null); E(c, 6, -42, 4, 4, '#fff', null); arms('#ffb52e');
    F(c, 'M20 -30 L38 -30 L36 -14 L22 -14Z M38 -26 L50 -36', '#6db3d6'); E(c, 0, -68, 19, 17, s); face(c, dx, dy, -66, shut, f); E(c, 0, -80, 34, 9, '#ffe9a0'); F(c, 'M-17 -82 C-14 -100 14 -100 17 -82Z', '#ffe9a0'); L(c, 'M-17 -84 L17 -84', PINK, 5);
  } else if (i === 2) { // Brian
    legs(c, t, move, '#6b5a48', '#3b1d45'); F(c, 'M-27 -14 C-30 -50 -18 -58 0 -58 C18 -58 30 -50 27 -14Z', '#5fa06a'); L(c, 'M-14 -56 L-14 -14 M14 -56 L14 -14', '#3f7a4c', 4); arms('#5fa06a');
    E(c, 0, -70, 20, 18, s); face(c, dx, dy, -72, false, f); F(c, 'M-17 -64 C-10 -70 -2 -66 0 -64 C2 -66 10 -70 17 -64 C12 -52 4 -58 0 -60 C-4 -58 -12 -52 -17 -64Z', '#8c4a24', INK, 3); F(c, 'M-20 -78 C-18 -92 18 -92 20 -78Z', '#8c8fa3');
    if (!move && !mad && !dazed) { const y = shut ? -76 : -44; F(c, `M-28 ${y} L0 ${y + 5} L28 ${y} L28 ${y + 36} L0 ${y + 41} L-28 ${y + 36}Z`, '#fffaf0'); L(c, `M-22 ${y + 10} l16 3 M-22 ${y + 18} l16 3 M6 ${y + 13} l16 -3 M6 ${y + 21} l16 -3 M0 ${y + 5} l0 36`, '#8f8799', 3); }
  } else if (i === 3) { // Biscuit
    const r = dx < 0 ? -1 : 1; c.save(); c.scale(r, 1); const a = move ? Math.sin(t * 1.4) * 7 : 0;
    if (!move && !mad) { F(c, 'M-34 0 C-40 -26 14 -30 26 -14 L34 0Z', '#d99a52'); E(c, 22, -14, 17, 13, '#d99a52'); F(c, 'M8 -22 C2 -18 4 -4 10 -4 C16 -8 16 -20 8 -22Z', '#8c4a24', INK, 4); L(c, 'M20 -16 q4 4 8 0', INK, 3); eye(c, 38, -11, 4.5); L(c, 'M-34 -4 C-46 -8 -40 -20 -34 -16', INK, 5); }
    else { L(c, `M-22 -16 L${-22 + a} 0 M-12 -16 L${-12 - a} 0 M12 -16 L${12 + a} 0 M20 -16 L${20 - a} 0`, '#b87a35', 7); F(c, 'M-30 -30 C-20 -38 14 -36 20 -34 C24 -56 46 -54 46 -40 C54 -40 54 -30 44 -28 C36 -26 34 -12 24 -12 L-24 -12 C-34 -14 -34 -26 -30 -30Z', '#d99a52'); F(c, 'M22 -50 C12 -48 12 -30 20 -28 C28 -32 28 -48 22 -50Z', '#8c4a24', INK, 4); eye(c, 36, -44); eye(c, 51, -37, 4.5); L(c, `M-30 -28 C-44 -36 -42 -48 ${-38 + a} -52`, INK, 5); F(c, 'M42 -28 C44 -18 36 -18 36 -27Z', PINK, INK, 3); }
    c.restore();
  } else if (i === 4 || i === 5) { // Pim and Pom, grown-up twins in matching jumpers
    const col = i === 4 ? '#ff7d5c' : '#35bfae', hair = '#b9b3c4'; legs(c, t, move, '#4b3a66', '#ef4f45'); F(c, 'M-24 -14 C-28 -48 -16 -58 0 -58 C16 -58 28 -48 24 -14Z', col); L(c, 'M-24 -40 L24 -40 M-25 -28 L25 -28', '#fff', 5);
    if (i === 5 && shut) L(c, 'M-20 -50 L-11 -72 M20 -50 L11 -72', col, 8); else arms(col);
    E(c, 0, -72, 18, 17, s); face(c, dx, dy, -72, false, f);
    if (i === 4) { F(c, 'M-19 -76 C-18 -92 18 -92 19 -76Z', '#ffd23f'); L(c, 'M0 -89 L0 -97'); const k = Math.cos(clock / 4) * 16; L(c, `M${-k} -98 L${k} -98`, '#ef4f45', 6); if (dy > -.75) F(c, `M${dx * 8 - 13} -63 Q${dx * 8} -72 ${dx * 8 + 13} -63 Q${dx * 8} -58 ${dx * 8 - 13} -63Z`, hair, INK, 3); }
    else { E(c, 0, -96, 9, 8, hair, INK, 4); F(c, 'M-20 -72 C-22 -96 22 -96 20 -72 C10 -84 -10 -84 -20 -72Z', hair); if (dy > -.75) { E(c, dx * 8 - 8, -72, 7, 7, null, INK, 3); E(c, dx * 8 + 8, -72, 7, 7, null, INK, 3); } }
  } else if (i === 6) { // Professor Ohm
    legs(c, t, move, '#29344d', '#3b1d45'); F(c, 'M-24 -10 C-24 -50 -16 -58 0 -58 C16 -58 24 -50 24 -10Z', '#fff'); L(c, 'M0 -56 L0 -10', '#c9c0d2', 3); E(c, 10, -30, 5, 6, '#6cf0c2', INK, 3); arms('#fff'); E(c, 0, -70, 19, 17, s); for (const [x, y] of [[-20, -76], [-13, -88], [0, -93], [13, -88], [20, -76]]) E(c, x, y, 9, 9, '#dfe6f2', INK, 4); E(c, 0, -76, 17, 9, s, null); face(c, dx, dy, -69, false, f); L(c, 'M-18 -80 L18 -80', '#8a5a34', 6); E(c, -7, -81, 6, 5, '#7fd0e8', INK, 3); E(c, 7, -81, 6, 5, '#7fd0e8', INK, 3);
  } else if (i === 7 || i === 8) { // lamp
    L(c, 'M0 0 L0 -70', INK, 9); L(c, 'M-12 0 L12 0', INK, 7); c.save(); c.translate(0, -74); c.rotate(Math.atan2(dy, dx)); F(c, 'M-12 -9 L8 -14 L8 14 L-12 9Z', '#8fa0bd'); E(c, 9, 0, 5, 13, mad ? PINK : '#fff2a0'); c.restore();
  } else if (i === 9) { // Madam Chair
    legs(c, t, move, '#4b3a66', '#3b1d45'); F(c, 'M-24 -10 C-26 -56 -16 -66 0 -66 C16 -66 26 -56 24 -10Z', '#c2387a'); L(c, 'M-16 -60 L16 -16', '#ffd23f', 9); arms('#c2387a', -54); E(c, 0, -78, 18, 17, s); face(c, dx, dy, -77, false, f); F(c, 'M-22 -78 C-30 -112 30 -112 22 -78 C14 -92 -14 -92 -22 -78Z', '#b7b4d6'); E(c, 0, -106, 13, 9, '#b7b4d6'); if (dy > -.75) L(c, `M${dx * 8 - 14} -80 l10 3 M${dx * 8 + 14} -80 l-10 3`, INK, 4);
  } else { // secretary
    legs(c, t, move, '#29344d', '#3b1d45'); F(c, 'M-20 -12 C-22 -42 -14 -50 0 -50 C14 -50 22 -42 20 -12Z', '#7a8bb0'); arms('#7a8bb0', -42); F(c, 'M-14 -34 L10 -34 L10 -12 L-14 -12Z', '#fffaf0'); L(c, 'M-9 -27 l13 0 M-9 -20 l13 0', '#8f8799', 3); E(c, 0, -60, 17, 15, s); F(c, 'M-18 -62 C-16 -80 16 -80 18 -62 C8 -70 -8 -70 -18 -62Z', INK, null); if (dy > -.75) { E(c, dx * 8 - 8, -59, 8, 7, '#d5f0f7', INK, 4); E(c, dx * 8 + 8, -59, 8, 7, '#d5f0f7', INK, 4); eye(c, dx * 8 - 8, -59, 2.4); eye(c, dx * 8 + 8, -59, 2.4); }
  }
}

// Defences: jelly, sprinkler, rake, cardboard decoy, goose.
export const DEF = ['Jelly', 'Sprinkler', 'Rake', 'Decoy', 'Goose'];
export function defence(c, k, ready, t, x = 1) {
  if (k === 0) { c.save(); c.scale(1 + Math.sin(t / 9) * .03, 1 - Math.sin(t / 9) * .05); F(c, 'M-60 2 C-66 -10 -40 -14 -38 -18 C-34 -40 34 -40 38 -18 C40 -14 66 -10 60 2 C40 10 -40 10 -60 2Z', '#ff8fb8dd'); F(c, 'M-24 -24 C-16 -32 0 -32 4 -30 C-6 -26 -14 -24 -24 -24Z', '#fff', null); E(c, 0, -36, 7, 7, '#ef4f45', INK, 4); c.restore(); }
  else if (k === 1) { L(c, 'M-20 0 L20 0 M0 0 L0 -20', INK, 7); c.save(); c.translate(0, -24); c.scale(Math.cos(t / 6), 1); L(c, 'M-22 0 L22 0', '#3f7fd1', 9); c.restore(); if (ready) E(c, 0, -26, 6, 6, '#7fd0e8', INK, 3); }
  else if (k === 2) { if (ready) { L(c, 'M-46 -4 L20 -2', '#b87a35', 6); L(c, 'M22 -14 L22 8 M22 -14 L30 -14 M22 -7 L30 -7 M22 0 L30 0 M22 8 L30 8', '#7a6688', 4); } else { L(c, 'M0 2 L6 -78', '#b87a35', 6); L(c, 'M-8 -80 L22 -78 M-8 -80 l-1 9 M2 -79 l-1 9 M12 -79 l-1 9 M22 -78 l-1 9', '#7a6688', 4); } }
  else if (k === 3) { if (!ready) { L(c, 'M-10 0 L-6 -14 M10 0 L6 -14', '#b98a55', 5); return; } c.save(); c.scale(.92, .92); F(c, 'M-6 -8 L-24 6 M6 -8 L24 6', null); flamingo(c, '#d8b07c', '#b98a55'); c.restore(); L(c, 'M-22 -52 l8 6 M-6 -60 l6 8', '#8c6a3c', 3); }
  else { c.save(); c.scale(x, 1); const b = Math.sin(t / 7) * 2; L(c, 'M-8 -20 L-8 0 L0 0 M6 -20 L6 0 L14 0', '#f07f2e', 5); F(c, `M-44 -44 C-34 -34 -20 -48 -4 -44 C10 -44 6 -70 10 -82 C16 -94 32 -90 30 -${78 + b} C28 -66 34 -40 22 -26 C8 -12 -30 -14 -44 -44Z`, '#fff'); F(c, 'M29 -84 L46 -78 L29 -74Z', '#f07f2e'); eye(c, 22, -82, 3.5); L(c, 'M-24 -36 C-14 -26 0 -28 6 -36', '#c9c0d2', 4); if (!ready) L(c, 'M18 -88 L28 -82', INK, 4); c.restore(); }
}

// Flowerpots and a dustbin, waiting to go over.
export function prop(c, i, down) {
  if (i % 3 === 2) { if (down) { c.save(); c.rotate(1.45); c.translate(14, 34); } F(c, 'M-17 0 L-20 -44 L20 -44 L17 0Z', '#9aa8bd'); L(c, 'M-7 -8 L-9 -36 M7 -8 L9 -36', '#6d7a92', 4); if (!down) { F(c, 'M-24 -44 C-20 -56 20 -56 24 -44Z', '#b7c3d4'); L(c, 'M-6 -55 L6 -55', INK, 6); } else c.restore(); if (down) E(c, -34, -6, 20, 8, '#b7c3d4'); }
  else if (down) { for (const [x, y, r] of [[-26, 0, 1.4], [6, 5, -1.7], [28, -3, 1.2]]) { c.save(); c.translate(x, y); c.rotate(r); F(c, 'M-9 0 L-12 -20 L12 -20 L9 0Z', '#e07a4a'); c.restore(); } E(c, 0, 2, 18, 5, '#7a4b34', null); }
  else { F(c, 'M-13 0 L-17 -26 L17 -26 L13 0Z', '#e07a4a'); F(c, 'M-13 -22 L-17 -46 L17 -46 L13 -22Z', '#ef8e5b'); L(c, 'M-19 -46 L19 -46', INK, 8); L(c, 'M-17 -46 L17 -46', '#ef8e5b', 3); L(c, 'M0 -48 L0 -66', '#2f8a63', 5); for (const [x, y] of [[-9, -70], [9, -70], [0, -80], [0, -62]]) E(c, x, y, 7, 7, i % 2 ? '#fff' : PINK, INK, 3); E(c, 0, -70, 5, 5, BUTTER, null); }
}
// What the street gives you for granting a wish.
export const DECOR = ['sunflower', 'lantern', 'toadstool', 'windmill'];
export function decor(c, i, t) {
  const k = i % 4;
  if (k === 0) { L(c, 'M0 0 L0 -62', '#2f8a63', 7); F(c, 'M0 -24 Q18 -40 24 -24 Q12 -14 0 -24Z', '#49b07c', INK, 3); for (let a = 0; a < 9; a++) E(c, Math.cos(a * .7) * 17, -74 + Math.sin(a * .7) * 17, 8, 8, '#ffd23f', INK, 3); E(c, 0, -74, 13, 13, '#8a5a34', INK, 3); }
  else if (k === 1) { L(c, 'M0 0 L0 -66', '#8a5a34', 7); E(c, 0, -76, 20, 22, ['#ff9a5c', '#7fd0e8', '#b58cf0'][(i >> 2) % 3]); L(c, 'M-18 -84 L18 -84 M-20 -74 L20 -74 M-17 -64 L17 -64', '#fff8', 3); L(c, 'M-8 -98 L8 -98', INK, 7); }
  else if (k === 2) { F(c, 'M-11 0 L-9 -34 L9 -34 L11 0Z', CHALK); F(c, 'M-34 -30 C-32 -72 32 -72 34 -30Z', '#ef4f45'); for (const [x, y] of [[-15, -42], [2, -54], [18, -40]]) E(c, x, y, 5, 5, '#fff', null); }
  else { L(c, 'M0 0 L0 -66', '#8a5a34', 6); for (let a = 0; a < 4; a++) { c.save(); c.translate(0, -68); c.rotate(t + a * 1.571); F(c, 'M0 0 L0 -30 L16 -18Z', a % 2 ? PINK : '#7fd0e8', INK, 3); c.restore(); } E(c, 0, -68, 5, 5, BUTTER, INK, 3); }
}

// Pavement chalk: a small stroke alphabet on a 4 x 6 grid.
const G = {
  A: '06 20 46|14 34', B: '00 06 36 45 44 33 03|33 42 41 30 00', C: '41 30 10 01 05 16 36 45', D: '00 06 26 44 42 20 00', E: '40 00 06 46|03 33', F: '40 00 06|03 33', G: '41 30 10 01 05 16 36 45 43 23', H: '00 06|40 46|03 43', I: '20 26', J: '40 45 36 16 05', K: '00 06|40 03 46', L: '00 06 46', M: '06 00 23 40 46', N: '06 00 46 40', O: '10 01 05 16 36 45 41 30 10', P: '06 00 30 41 42 33 03', Q: '10 01 05 16 36 45 41 30 10|34 47', R: '06 00 30 41 42 33 03|23 46', S: '41 30 10 01 02 13 33 44 45 36 16 05', T: '00 40|20 26', U: '00 05 16 36 45 40', V: '00 26 40', W: '00 16 22 36 40', X: '00 46|40 06', Y: '00 23 40|23 26', Z: '00 40 06 46',
  0: '10 01 05 16 36 45 41 30 10', 1: '11 20 26', 2: '01 10 30 41 42 06 46', 3: '00 40 23 33 44 45 36 16 05', 4: '36 30 04 44', 5: '40 00 03 33 44 45 36 06', 6: '40 10 01 05 16 36 45 44 33 03', 7: '00 40 16', 8: '13 02 01 10 30 41 42 33 13 04 05 16 36 45 44 33', 9: '43 13 02 01 10 30 41 45 36 06',
  '.': '26 26', ',': '26 17', '!': '20 24|26 26', '?': '01 10 30 41 42 24|26 26', '+': '22 26|04 44', '-': '03 43', "'": '20 21', x: '02 46|42 06', '/': '40 06', '%': '40 06|01 01|45 45', K_: '',
};
const letters = {}; for (const k in G) letters[k] = G[k] ? G[k].split('|').map(s => s.split(' ').map(p => [+p[0], +p[1]])) : [];
const adv = ch => ch === ' ' ? 3 : ch === 'I' || ch === '1' ? 3.6 : '.,!\''.includes(ch) ? 2.8 : ch === 'M' || ch === 'W' ? 6 : 5.6;
export const textWidth = (s, h) => { let w = 0; for (const ch of s) w += adv(ch); return (w - 1.5) * h / 6; };
/** Chalk lettering: x,y is the top middle (or left) of the line, h its height. */
export function chalk(c, s, x, y, h, col = CHALK, weight = .17, align = 'center', back) {
  const u = h / 6; let px = align === 'left' ? x : align === 'right' ? x - textWidth(s, h) : x - textWidth(s, h) / 2;
  c.beginPath(); c.lineCap = c.lineJoin = 'round';
  for (const ch of s) {
    const o = ch === 'I' || ch === '1' || '.,!\''.includes(ch) ? -1 : 0, sx = ch === 'M' || ch === 'W' ? 1.12 : 1;
    for (const st of letters[ch] || letters[ch.toUpperCase()] || []) st.forEach((p, i) => { const X = px + (p[0] * sx + o) * u, Y = y + p[1] * u; if (i) c.lineTo(X + (st.length === 2 && st[0] === p ? 0 : .01), Y); else c.moveTo(X, Y); });
    px += adv(ch) * u;
  }
  if (back) { c.strokeStyle = back; c.lineWidth = h * (weight + .16); c.stroke(); }
  c.strokeStyle = col; c.lineWidth = h * weight; c.stroke();
}
