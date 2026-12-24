// Words and small pictures. The order of HELPERS follows blow.rs.
export const KINDS = ['sock', 'shirt', 'trousers', 'sheet', 'towel'];
export const PLURAL = ['socks', 'shirts', 'trousers', 'sheets', 'towels'];
export const COLOURS = ['white', 'red', 'blue', 'yellow'];
export const POINTS = [4, 6, 9, 5, 16];
export const DOES = [
  '', 'then pushes the gust up by 1.', 'plain and heavy.',
  'then pushes the gust up by 2.', 'then slows the gust by 1.'];
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Monday again'];
export const WEATHER = [
  ['Clear sky', ''], ['Drizzle', 'every garment is worth 3 less'], ['Fog', 'matching colours do nothing'],
  ['Borrowed peg', 'one peg fewer'], ['Heavy air', 'the gust starts at 1, whatever you own'], ['In a hurry', 'no swaps']];

// Icons live on a 32 grid. i: ink line, w r b y g: filled white, red, blue, yellow, green with an ink edge.
const p = (c, d) => `<path class="${c}" d="${d}"/>`;
export const HELPERS = [
  ['Spare pegs', 'The first garment flaps two more times.', p('y', 'M8 4h5l1 24h-3l-1-10-1 10H6z') + p('y', 'M19 4h5l2 24h-3l-1-10-1 10h-3z') + p('i', 'M6 13h8M18 13h8')],
  ['Line prop', 'The last garment flaps two more times.', p('i', 'M2 9q14 6 28-1') + p('y', 'M14 29l1-17-5-7 3-1 4 5 3-6 3 1-4 8-1 17z')],
  ['Desk fan', 'The gust starts 3 stronger.', p('w', 'M16 2a11 11 0 100 22 11 11 0 000-22z') + p('b', 'M16 13q-8-2-6-7t6 7q8-5 8 0t-8 0q3 9-2 8t2-8z') + p('r', 'M9 30l2-4h10l2 4z')],
  ['Odd sock', 'If exactly one sock hangs, each of its flaps doubles the gust.', p('r', 'M11 3h10v14l6 5q3 7-4 7-3 0-12-9z') + p('i', 'M11 8h10') + p('w', 'M22 23l3 3')],
  ['Sock drawer', 'Socks flap two more times.', p('b', 'M9 13V5h6v8zM17 13V3h6v10z') + p('y', 'M3 13h26v14H3z') + p('i', 'M13 20h6')],
  ['Starch', 'Shirts push the gust 3 more.', p('w', 'M10 10h12v18H10z') + p('r', 'M10 15h12v7H10z') + p('b', 'M12 10V5h8v5z') + p('i', 'M8 3L5 2M8 6H4')],
  ["Grandma's quilt", 'The first sheet on the line doubles the gust.', p('w', 'M4 5h24v22H4z') + p('r', 'M4 5h8v7H4zM20 5h8v7h-8zM12 12h8v8h-8z') + p('b', 'M4 20h8v7H4zM20 20h8v7h-8z')],
  ['Hot iron', 'Trousers are worth three times as much.', p('b', 'M3 24q2-11 14-11h9l3 11z') + p('i', 'M12 13q0-6 6-6h7l1 6') + p('i', 'M3 28h26')],
  ['Runny red', 'Everything hung after a red counts as red too.', p('i', 'M1 5q15 5 30 0') + p('r', 'M4 6h8v11l4 3q1 5-3 5l-9-6z') + p('w', 'M18 7h11v18H18z') + p('r', 'M18 7h11v6q-3 6-5 1t-6 2z')],
  ['Line cat', 'Sleeps on the third peg. That garment earns nothing, but doubles the gust.', p('y', 'M4 25q0-13 13-13l-1-8 5 3h3l5-3v9q0 5-5 6l2 6z') + p('i', 'M4 25q-3-6 2-9M21 12v1M26 12v1')],
  ['Sparrows', 'Every third flap pushes the gust 4 more.', p('w', 'M3 15q9-9 15-3 2-6 8-4l3 3-4 1q-1 12-13 10z') + p('i', 'M13 22l-1 6M18 21l1 6M23 11v1M9 15q4 4 8 1')],
  ['Church bell', 'Every sixth flap doubles the gust.', p('y', 'M5 24q4-3 4-11 0-8 7-8t7 8q0 8 4 11z') + p('r', 'M13 25a3 3 0 006 0z') + p('i', 'M16 5V2')],
  ['Weathervane', 'The wind turns and flaps the last three garments once more.', p('i', 'M16 30V6M7 23h18') + p('r', 'M3 10h17V6l9 6-9 6v-4H3z')],
  ['Kite', 'Every repeat flap pushes the gust 2 more.', p('r', 'M18 2l9 10-11 10L8 9z') + p('i', 'M18 2l-2 20M8 9l19 3M16 22q-8 1-6 4t-6 3')],
  ['Bunting', 'All four colours on the line: the last garment triples the gust.', p('i', 'M1 7q15 7 30 0') + p('r', 'M3 9l7 1-3 9z') + p('y', 'M12 11h7l-3 10z') + p('b', 'M21 10l7-2-2 10z')],
  ['Washing powder', 'Whites are worth 12 more.', p('g', 'M6 9l4-5h15l-1 5v20H6z') + p('i', 'M6 9h18') + p('y', 'M15 12l2 4 4 0-3 3 1 5-4-2-4 2 1-5-3-3h4z')],
  ['Blue bag', 'Blues push the gust 2 more.', p('b', 'M10 11q-8 17 6 17t6-17z') + p('w', 'M9 5l7 3 7-3-1 6H10z') + p('i', 'M9 11h14')],
  ['Sunflower', 'Yellows are worth three times as much.', p('i', 'M16 18v12M16 26q6 0 7-4') + p('y', 'M16 1l3 4 5-1v5l4 3-4 3v5l-5-1-3 4-3-4-5 1v-5l-4-3 4-3V4l5 1z') + p('r', 'M16 8a4 4 0 100 8 4 4 0 000-8z')],
  ['Ketchup', 'A red right after a red flaps two more times.', p('r', 'M9 13h14l1 16H8z') + p('w', 'M13 13l2-10h2l2 10z') + p('w', 'M9 18h14v6H9z')],
  ['Radiator', 'Towels push the gust 3 instead of slowing it.', p('w', 'M4 11h5v16H4zM11 11h5v16h-5zM18 11h5v16h-5zM25 11h4v16h-4z') + p('i', 'M8 7q-3-2 0-5M16 7q-3-2 0-5M24 7q-3-2 0-5')],
  ['Pulley line', 'One more peg, and the line is a loop: after the last garment, the first flaps two more times.', p('i', 'M8 9h16M8 23h16') + p('r', 'M8 8a8 8 0 100 16 8 8 0 000-16z') + p('y', 'M24 8a8 8 0 100 16 8 8 0 000-16z') + p('w', 'M8 14a2 2 0 100 4 2 2 0 000-4zM24 14a2 2 0 100 4 2 2 0 000-4z')],
  ['Bigger basket', 'Two more garments to choose from.', p('y', 'M3 12h26l-4 16H7z') + p('i', 'M5 18h22M7 23h18M9 12q7-14 14 0')],
  ['Tin whistle', 'The gust doubles at every empty peg that has washing after it.', p('g', 'M3 11h26v5h-9a7 7 0 11-13 0H3z') + p('w', 'M13 14a4 4 0 100 8 4 4 0 000-8z') + p('i', 'M24 7l3-4M18 7V3')],
  ['Kettle', 'Once the gust reaches 12, every flap is worth 20 more.', p('r', 'M7 27q-3-15 9-15t9 15z') + p('r', 'M24 18l6-5-2 9-4 2z') + p('i', 'M8 14q-1-10 8-10t8 10M16 12V9')],
  ['Nosy neighbour', 'Copies the helper to its left.', p('g', 'M2 18h28v11H2z') + p('w', 'M16 4a8 8 0 00-8 8v6h16v-6a8 8 0 00-8-8z') + p('i', 'M12 12v2M18 12v2M9 24v5M16 24v5M23 24v5') + p('r', 'M8 10q0-8 8-8t8 8q-8-4-16 0z')],
  ['Rain barrel', 'Every swap you leave unused starts the gust 1 stronger, for good.', p('y', 'M7 9h18q3 9 0 20H7q-3-11 0-20z') + p('i', 'M6 14h20M6 24h20') + p('b', 'M9 5h14v4H9z')],
  ['Moth', 'Eats the first garment after each line. The gust starts 1 stronger, for good.', p('w', 'M15 14Q4 1 3 12t12 6zM17 14Q28 1 29 12t-12 6z') + p('y', 'M15 18q-9 0-7 7t7-5zM17 18q9 0 7 7t-7-5z') + p('i', 'M16 10v14M16 10l-3-5M16 10l3-5')],
  ['Duvet cover', 'The last garment is also worth all the points hung before it.', p('b', 'M3 12q13-9 26 0v16q-13-5-26 0z') + p('w', 'M3 12q13-9 26 0v5q-13-7-26 0z') + p('i', 'M9 22v1M16 20v1M23 22v1')],
  ['Colour catcher', 'Matching colours push the gust 3 more.', p('i', 'M16 17v13') + p('w', 'M6 3h20v16H6z') + p('r', 'M9 6h6v5H9z') + p('b', 'M17 6h6v5h-6z') + p('y', 'M9 12h14v4H9z')],
  ['Jumble', 'A garment unlike the one before, in kind and in colour, pushes the gust 2.', p('b', 'M3 28q2-12 9-9z') + p('r', 'M10 28q-1-17 9-14t3 14z') + p('y', 'M20 28q-1-12 9 0z') + p('i', 'M2 28h28M9 8l3-4M20 8l-1-4')],
  ['Neat row', 'The third of a kind in a row doubles the gust. So does each one after.', p('g', 'M3 8h7v19H3zM12 8h7v19h-7zM21 8h7v19h-7z') + p('i', 'M3 13h7M12 13h7M21 13h7')],
  ['Loose peg', 'Each garment has a 1 in 4 chance to flap two more times.', p('i', 'M2 7q14 5 28 0') + p('r', 'M14 6l5-2 9 22-3 1-5-9 0 11h-3z')],
  ['Evening breeze', 'On the second line the gust starts 7 stronger.', p('y', 'M21 3a10 10 0 107 17A12 12 0 0121 3z') + p('i', 'M2 12h8q4-1 2-5M2 17h6M2 22h9q5 1 2 5')],
  ['Half load', 'With four garments or fewer, each flaps two more times.', p('w', 'M5 3h22v26H5z') + p('b', 'M16 10a8 8 0 100 16 8 8 0 000-16z') + p('w', 'M8.500 17q4-3 7.500 0t7.500 0a7.500 7.500 0 00-15 0z') + p('i', 'M8 6h3M22 6h1')],
];
export const icon = i => `<svg viewBox="0 0 32 32" aria-hidden="true">${HELPERS[i][2]}</svg>`;

export const fmt = n => {
  if (n < 1e9) return n.toLocaleString('en-US');
  for (const [size, mark] of [[1e15, 'Q'], [1e12, 'T'], [1e9, 'B']]) if (n >= size) return (Math.floor(n / size * 100) / 100).toFixed(2) + mark;
};
export const cap = s => s[0].toUpperCase() + s.slice(1);

// For the hint after a lost run: helpers that multiply the gust, and helpers that bring more flaps.
export const DOUBLERS = [3, 6, 9, 11, 14, 22, 30], FLAPPERS = [0, 1, 4, 12, 18, 20, 31, 33];
