//! The street: a lane with three yards on each side, a green at the top and your garden at the bottom.
//! One character is one unit. Yards are written as if they were on the left of the lane; right ones are mirrored.

pub const W: usize = 29;
pub const H: usize = 60;
pub const HOME_Y: usize = 45;
pub const YARDS: usize = 6;

pub const FREE: u8 = 0;
pub const HEDGE: u8 = 1;
pub const HOUSE: u8 = 2;
pub const WATER: u8 = 3;
pub const BUSH: u8 = 4;
pub const GRAVEL: u8 = 5;
pub const LOW: u8 = 6;
pub const TREE: u8 = 7;
pub const GATE: u8 = 8;
pub const LANE: u8 = 9;
pub const LAWN: u8 = 10;
pub const WOODS: u8 = 11;

pub fn solid(c: u8) -> bool {
    matches!(c, HEDGE | HOUSE | WATER | LOW | TREE | GATE | WOODS)
}
pub fn opaque(c: u8) -> bool {
    matches!(c, HEDGE | HOUSE | TREE | GATE | WOODS)
}

pub const ORIGIN: [(usize, usize); YARDS] = [(0, 32), (17, 32), (0, 19), (17, 19), (0, 6), (17, 6)];

#[rustfmt::skip]
pub const YARD: [[&str; 13]; YARDS] = [
    [ // 1: Mr Snoozle
        "############",
        "#hhhh..1.b.#",
        "#hhhh......#",
        "#..........#",
        "#.2...#....#",
        "#.....#....G",
        "#b.........G",
        "#..........G",
        "#.....#....#",
        "#.3...#....#",
        "#........b.#",
        "#..b...4...#",
        "############",
    ],
    [ // 2: Mrs Waters
        "############",
        "#....2..b1.#",
        "#.~~.......#",
        "#.~~~..##..#",
        "#..~~..##..#",
        "#..........G",
        "#b.........G",
        "#....##....G",
        "#3...##..b.#",
        "#..........#",
        "#hhhh.b....#",
        "#hhhh...4..#",
        "############",
    ],
    [ // 3: Brian and Biscuit
        "############",
        "#hhhhhh..b.#",
        "#hhhhhh....#",
        "#...ss..,,.#",
        "#1.....,,,.#",
        "#......,,,,G",
        "#..b...,...G",
        "#..........G",
        "#.##...2...#",
        "#.##.b.....#",
        "#......##..#",
        "#.3....##.4#",
        "############",
    ],
    [ // 4: the twins
        "############",
        "#2...b.....#",
        "#......##..#",
        "#..##..##..#",
        "#..##......#",
        "#.........bG",
        "#b..ss.....G",
        "#...ss.....G",
        "#..........#",
        "#.t.....##.#",
        "#...b...##.#",
        "#3....4...1#",
        "############",
    ],
    [ // 5: Professor Ohm
        "############",
        "#hhhh..1...#",
        "#hhhh....b.#",
        "#..,,,,,...#",
        "#2.,ss,..#.#",
        "#..,ss,..#.G",
        "#..,,,,....G",
        "#b.........G",
        "#....##....#",
        "#.##.##..b.#",
        "#.##...,,,.#",
        "#....3.,4,.#",
        "############",
    ],
    [ // 6: Madam Chair
        "############",
        "#1...##...3#",
        "#....##....#",
        "#..b....b..#",
        "#.#......#.#",
        "#.#..~~..#.G",
        "#....~~....G",
        "#..b.~~.b..G",
        "#.#......#.#",
        "#.#..hh..#.#",
        "#....hh....#",
        "#2..b..b..4#",
        "############",
    ],
];

/// Turns a point of a yard drawing into a point of the street.
pub fn at(yard: usize, x: f32, y: f32) -> (f32, f32) {
    let (ox, oy) = ORIGIN[yard];
    let gx = if ox > 0 { ox as f32 + 12.0 - x } else { x };
    (gx, oy as f32 + y)
}

pub fn yard_of(x: f32, y: f32) -> Option<usize> {
    (0..YARDS).find(|&i| {
        let (ox, oy) = (ORIGIN[i].0 as f32, ORIGIN[i].1 as f32);
        x >= ox && x < ox + 12.0 && y >= oy && y < oy + 13.0
    })
}

#[derive(Clone)]
pub struct Map {
    pub c: Vec<u8>,
}

impl Map {
    pub fn get(&self, x: i32, y: i32) -> u8 {
        if x < 0 || y < 0 || x >= W as i32 || y >= H as i32 {
            WOODS
        } else {
            self.c[y as usize * W + x as usize]
        }
    }
    pub fn cell(&self, x: f32, y: f32) -> u8 {
        self.get(x.floor() as i32, y.floor() as i32)
    }

    /// `open`: how many yards can be entered. `stage`: how far your own garden has grown (0..=2).
    pub fn build(open: usize, stage: usize) -> Map {
        let mut c = vec![WOODS; W * H];
        for y in 0..6 {
            for x in 9..20 {
                c[y * W + x] = if y == 0 || x == 9 || x == 19 { HEDGE } else { LANE };
            }
        }
        for y in 5..HOME_Y {
            for x in 12..17 {
                c[y * W + x] = LANE;
            }
        }
        for (i, rows) in YARD.iter().enumerate() {
            let (ox, oy) = ORIGIN[i];
            for (y, row) in rows.iter().enumerate() {
                for (x, ch) in row.bytes().enumerate() {
                    let gx = if ox > 0 { ox + 11 - x } else { x };
                    c[(oy + y) * W + gx] = match ch {
                        b'#' => HEDGE,
                        b'h' => HOUSE,
                        b'~' => WATER,
                        b'b' => BUSH,
                        b',' => GRAVEL,
                        b's' => LOW,
                        b't' => TREE,
                        b'G' if i >= open => GATE,
                        _ => FREE,
                    };
                }
            }
        }
        // Your garden grows sideways: 9, 13, then 17 wide with its hedge.
        let half = [4, 6, 8][stage.min(2)];
        for y in 0..15 {
            for x in 14 - half..=14 + half {
                let gate = y == 0 && (13..=15).contains(&x);
                let edge = y == 0 || y == 14 || x == 14 - half || x == 14 + half;
                let house = y >= 12 && (12..=16).contains(&x);
                c[(HOME_Y + y) * W + x] = if gate {
                    LAWN
                } else if edge {
                    HEDGE
                } else if house {
                    HOUSE
                } else {
                    LAWN
                };
            }
        }
        Map { c }
    }

    pub fn plinth(yard: usize, n: usize) -> (f32, f32) {
        let want = b'1' + n as u8;
        for (y, row) in YARD[yard].iter().enumerate() {
            if let Some(x) = row.bytes().position(|b| b == want) {
                return at(yard, x as f32 + 0.5, y as f32 + 0.5);
            }
        }
        (0.0, 0.0)
    }

    /// Straight line check. `sight` asks about seeing, otherwise about walking with a small margin.
    pub fn clear(&self, x0: f32, y0: f32, x1: f32, y1: f32, sight: bool) -> bool {
        let (dx, dy) = (x1 - x0, y1 - y0);
        let d = (dx * dx + dy * dy).sqrt();
        let n = (d / 0.2).ceil().max(1.0) as i32;
        for i in 1..=n {
            let k = i as f32 / n as f32;
            let (x, y) = (x0 + dx * k, y0 + dy * k);
            if sight {
                if opaque(self.cell(x, y)) {
                    return false;
                }
            } else {
                for (ox, oy) in [(-0.38, -0.38), (0.38, -0.38), (-0.38, 0.38), (0.38, 0.38)] {
                    if solid(self.cell(x + ox, y + oy)) {
                        return false;
                    }
                }
            }
        }
        true
    }

    /// Distances from one cell over walkable ground, by steps.
    pub fn flood(&self, x: f32, y: f32) -> Vec<u16> {
        let mut d = vec![u16::MAX; W * H];
        let (sx, sy) = (x.floor().clamp(0.0, W as f32 - 1.0) as usize, y.floor().clamp(0.0, H as f32 - 1.0) as usize);
        let mut q = Vec::with_capacity(600);
        d[sy * W + sx] = 0;
        q.push(sy * W + sx);
        let mut i = 0;
        while i < q.len() {
            let p = q[i];
            i += 1;
            let (px, py) = ((p % W) as i32, (p / W) as i32);
            for (ax, ay) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
                let (nx, ny) = (px + ax, py + ay);
                if solid(self.get(nx, ny)) {
                    continue;
                }
                let n = ny as usize * W + nx as usize;
                if d[n] == u16::MAX {
                    d[n] = d[p] + 1;
                    q.push(n);
                }
            }
        }
        d
    }

    /// Next point to walk to on the way from a to b, with corners cut where the way is clear.
    pub fn next(&self, ax: f32, ay: f32, bx: f32, by: f32) -> Option<(f32, f32)> {
        if self.clear(ax, ay, bx, by, false) {
            return Some((bx, by));
        }
        let d = self.flood(bx, by);
        let (mut cx, mut cy) = (ax.floor() as i32, ay.floor() as i32);
        let mut here = d[(cy.clamp(0, H as i32 - 1) as usize) * W + cx.clamp(0, W as i32 - 1) as usize];
        if here == u16::MAX {
            // Standing on something solid (a trampoline, say): step off it first.
            let mut best = (u16::MAX, 0, 0);
            for r in 1..3 {
                for oy in -r..=r {
                    for ox in -r..=r {
                        let (x, y) = (cx + ox, cy + oy);
                        if x >= 0 && y >= 0 && x < W as i32 && y < H as i32 && d[y as usize * W + x as usize] < best.0 {
                            best = (d[y as usize * W + x as usize], x, y);
                        }
                    }
                }
                if best.0 != u16::MAX {
                    return Some((best.1 as f32 + 0.5, best.2 as f32 + 0.5));
                }
            }
            return None;
        }
        let mut out = (cx as f32 + 0.5, cy as f32 + 0.5);
        for step in 0..14 {
            let mut moved = false;
            for (ox, oy) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
                let (x, y) = (cx + ox, cy + oy);
                if x < 0 || y < 0 || x >= W as i32 || y >= H as i32 {
                    continue;
                }
                let v = d[y as usize * W + x as usize];
                if v < here {
                    here = v;
                    cx = x;
                    cy = y;
                    moved = true;
                    break;
                }
            }
            if !moved {
                break;
            }
            let p = (cx as f32 + 0.5, cy as f32 + 0.5);
            if step == 0 || self.clear(ax, ay, p.0, p.1, false) {
                out = p;
            } else {
                break;
            }
        }
        Some(out)
    }

    /// Pushes a circle out of solid cells.
    pub fn push(&self, x: &mut f32, y: &mut f32, r: f32) -> bool {
        let mut hit = false;
        for _ in 0..2 {
            let (x0, x1) = ((*x - r).floor() as i32, (*x + r).floor() as i32);
            let (y0, y1) = ((*y - r).floor() as i32, (*y + r).floor() as i32);
            for cy in y0..=y1 {
                for cx in x0..=x1 {
                    if !solid(self.get(cx, cy)) {
                        continue;
                    }
                    let nx = x.clamp(cx as f32, cx as f32 + 1.0);
                    let ny = y.clamp(cy as f32, cy as f32 + 1.0);
                    let (dx, dy) = (*x - nx, *y - ny);
                    let d2 = dx * dx + dy * dy;
                    if d2 >= r * r {
                        continue;
                    }
                    hit = true;
                    if d2 > 1e-8 {
                        let d = d2.sqrt();
                        *x = nx + dx / d * r;
                        *y = ny + dy / d * r;
                    } else {
                        // Centre inside the cell: leave by the nearest free side.
                        let sides = [
                            (*x - cx as f32, -1, 0),
                            (cx as f32 + 1.0 - *x, 1, 0),
                            (*y - cy as f32, 0, -1),
                            (cy as f32 + 1.0 - *y, 0, 1),
                        ];
                        let mut best: Option<(f32, i32, i32)> = None;
                        for s in sides {
                            if !solid(self.get(cx + s.1, cy + s.2)) && best.is_none_or(|b| s.0 < b.0) {
                                best = Some(s);
                            }
                        }
                        if let Some(b) = best {
                            *x += b.1 as f32 * (b.0 + 0.01);
                            *y += b.2 as f32 * (b.0 + 0.01);
                        }
                    }
                }
            }
        }
        hit
    }
}
