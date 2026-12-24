use crate::wall::*;

pub const N: usize = 24;
pub const YEAR: usize = 364;
pub const MARKS: [u8; YEAR] = include!("marks.in");
#[derive(Clone, Copy)]
pub struct Room {
    pub wall: Wall,
    /// 0 tones, 1 patterns, 2 outlines, 3 all three
    pub eyes: usize,
    pub time: f32,
    pub pass: f32,
    pub floor: f32,
    /// 1 = no choice of place, 2 = the lights fail half way
    pub flags: u8,
    pub x: f32,
    pub y: f32,
    pub pose: usize,
}
#[allow(clippy::too_many_arguments)]
const fn r(kind: u8, pal: [u32; 6], s: f32, seed: u32, eyes: usize, time: f32, pass: f32, flags: u8, x: f32, y: f32, pose: usize) -> Room {
    Room { wall: Wall { kind, pal, s, seed, ox: 0., oy: 0., nook: NO_NOOK }, eyes, time, pass, floor: 0., flags, x, y, pose }
}
const PLAIN: [Room; N] = [
    r(0, [0xF2B84B, 0x2F7F79, 0xE4572E, 0x7A2E2A, 0, 0], 1.0, 1, 0, 45., 0.66, 1, 400., 226., 0),
    r(1, [0xE8637A, 0x6C2A4D, 0, 0, 0, 0], 1.0, 1, 0, 40., 0.66, 0, 390., 230., 0),
    r(2, [0x7FB8A4, 0xE9D27A, 0xC2453B, 0, 0, 0], 1.0, 1, 0, 40., 0.70, 0, 400., 240., 3),
    r(3, [0x3E5BA9, 0xF4C6C0, 0, 0, 0, 0], 1.0, 1, 0, 40., 0.72, 0, 410., 230., 0),
    r(4, [0x8CCBD6, 0xF08A5D, 0x2D6E8E, 0xE9E2C8, 0, 0], 1.0, 5, 1, 40., 0.76, 0, 400., 220., 1),
    r(6, [0xC98B52, 0xA05A2C, 0xE8BA80, 0x5A321B, 0, 0], 1.0, 4, 1, 40., 0.74, 0, 400., 240., 1),
    r(5, [0x7A9E4E, 0x2F5D50, 0xF0D9A0, 0, 0, 0], 1.15, 1, 1, 40., 0.68, 0, 400., 230., 0),
    r(8, [0xFFE9A8, 0xF9C46B, 0xEE9150, 0xCB5B4C, 0x8E3A52, 0x55284C], 1.0, 1, 0, 40., 0.76, 0, 470., 200., 2),
    r(7, [0xB23A48, 0x2A6F77, 0xE3A33B, 0x3B2A2F, 0xDCC9A3, 0x7E9F6B], 1.2, 3, 2, 50., 0.68, 0, 400., 250., 0),
    r(10, [0xB9523C, 0xD0745A, 0x8F3B32, 0xE2D0BC, 0, 0], 1.12, 6, 1, 45., 0.72, 0, 400., 250., 1),
    r(9, [0x2C8C99, 0x6CC0B0, 0x1F5F7A, 0xF2D98D, 0, 0], 1.15, 1, 2, 45., 0.70, 0, 400., 230., 0),
    r(11, [0xA8324A, 0x6E2545, 0x33203B, 0xE8B84A, 0, 0], 1.0, 1, 3, 45., 0.72, 0, 400., 230., 0),
    r(12, [0xF2C14E, 0xF78154, 0x4D9078, 0, 0, 0], 1.15, 1, 1, 45., 0.76, 0, 400., 230., 3),
    r(13, [0x5577AC, 0x2B3568, 0xF5D58B, 0xE5B06C, 0, 0], 1.0, 1, 2, 45., 0.80, 0, 400., 230., 0),
    r(20, [0xD96C3B, 0xF6D8A8, 0xF2A0A8, 0x7B3B1E, 0, 0], 1.0, 3, 1, 45., 0.82, 2, 400., 230., 0),
    r(15, [0x7FA3D6, 0xC58FC4, 0x67B09A, 0xD99A6C, 0xB1A84F, 0], 1.0, 2, 0, 40., 0.76, 0, 400., 230., 1),
    r(14, [0xF3E2B3, 0x4F8A5B, 0x2F5A48, 0xDB6B5C, 0, 0], 1.1, 9, 2, 45., 0.78, 0, 400., 230., 0),
    r(16, [0x9C4A6B, 0x3F7D5A, 0x8DB46A, 0x9ED2E6, 0xF7D154, 0xD9A441], 1.0, 1, 1, 50., 0.78, 0, 400., 260., 2),
    r(19, [0xF7E3B5, 0xEFA63C, 0xD9532C, 0x7A2F35, 0x3F7F7A, 0], 1.0, 1, 2, 50., 0.70, 1, 390., 230., 0),
    r(18, [0xBFD9D2, 0xD4574E, 0x3D7C94, 0xE8AE3D, 0xF7ECD0, 0x6A4636], 1.0, 8, 1, 50., 0.76, 0, 400., 240., 0),
    r(17, [0xE8DCD0, 0xC65D4A, 0x3F6B72, 0xDFA04A, 0x7B4B68, 0], 1.2, 3, 1, 38., 0.78, 0, 400., 230., 1),
    r(21, [0xC99A66, 0x5FA8A0, 0xE06A5B, 0x5A5F9E, 0xC2272D, 0xF6EEDA], 1.0, 4, 2, 50., 0.78, 2, 400., 230., 0),
    r(22, [0x2E77B8, 0xD8433F, 0xF1B63A, 0x3C9A66, 0x8A4FA3, 0x231F33], 1.1, 5, 1, 50., 0.72, 0, 400., 230., 0),
    r(23, [0x3E8E86, 0x57A89B, 0xE2563F, 0xF4C95D, 0x2C3E6B, 0xF3E3C3], 1.05, 6, 3, 60., 0.70, 0, 400., 230., 2),
];

const fn n(kind: u8, look: u8, x: f32, y: f32) -> Nook { Nook { kind, look, x, y } }
/// the posters, from room 9 on
const NOOKS: [Nook; 16] = [
    n(1, 2, 520., 300.), n(2, 1, 310., 90.), n(1, 2, 275., 330.), n(2, 0, 490., 380.), n(1, 2, 525., 120.), n(2, 1, 480., 75.), n(1, 0, 275., 120.), n(1, 1, 520., 320.),
    n(2, 0, 310., 380.), n(1, 0, 520., 130.), NO_NOOK, n(1, 2, 275., 320.), n(2, 0, 480., 370.), n(1, 0, 525., 310.), n(2, 2, 310., 80.), n(1, 1, 275., 330.),
];
pub fn room(id: usize) -> Room {
    let mut r = PLAIN[id.min(N - 1)];
    if id >= 8 { r.wall.nook = NOOKS[id - 8]; }
    let m = ROOM_MARKS[id.min(N - 1)];
    r.pass = m.0 as f32 / 100.;
    r.floor = m.1 as f32 / 100.;
    r
}
/// pass mark, and the floor under which it never falls after failures: what one flat colour or random dabs can reach
const ROOM_MARKS: [(u8, u8); N] = include!("rooms.in");

const PALS: [[u32; 6]; 8] = [
    [0x2F6F8F, 0xF2B25C, 0xD9544D, 0xF4E3C1, 0x7DB8A6, 0x3A2A4A],
    [0xF08FA0, 0x7B2D53, 0xF7D070, 0x4C9A8E, 0xF9EBD2, 0x45224A],
    [0x86A64B, 0xF3D9A4, 0x2F5747, 0xD96540, 0xA7CFC0, 0x4A2F1F],
    [0x5B63B0, 0xF6C6B0, 0xE8644A, 0xF5D35E, 0x93C7DA, 0x2A2350],
    [0xE98A3C, 0x2B6777, 0xFBE3B0, 0x9C2F3F, 0x7CC0B0, 0x3F1F2B],
    [0x3B9C8C, 0xF5E1B9, 0xDE5B6D, 0x23486A, 0xF2AE49, 0x1F2D3D],
    [0xC9A2D8, 0x4A3B80, 0xF6D365, 0xE86F68, 0x6FB7B7, 0x33224F],
    [0xD6503F, 0xF3C9A5, 0x3E6FA3, 0xF6E6C8, 0xE9A23B, 0x4B2030],
];

/// The room of the day. Day 1 is the first one; the same number gives everybody the same wall, place and inspector.
pub fn daily(day: i32) -> Room {
    // the marks are worked out ahead for one year of walls, then the year begins again
    let day = (day - 1).rem_euclid(YEAR as i32) + 1;
    let h = |k: i32| hash(day, k, 0xDA11);
    // walk through the kinds in shuffled blocks, so that none comes back soon
    const KINDS: [usize; 16] = [2, 4, 5, 6, 8, 9, 10, 11, 12, 14, 16, 18, 19, 20, 21, 22];
    let block = day.div_euclid(16);
    let mut order = KINDS;
    for i in (1..16).rev() {
        order.swap(i, (hash(block, i as i32, 77) * (i + 1) as f32) as usize);
    }
    let mut r = PLAIN[order[day.rem_euclid(16) as usize]];
    // walls that need their own colours keep them
    if !matches!(r.wall.kind, 16 | 15 | 21 | 8) { r.wall.pal = PALS[(h(1) * 8.) as usize]; }
    r.wall.seed = 1000 + day as u32;
    r.wall.s *= 0.98 + 0.14 * h(2);
    r.wall.ox = (h(3) * 200.).floor();
    r.wall.oy = (h(4) * 200.).floor();
    // Miss Tint only gets walls with large areas of colour
    r.eyes = if matches!(r.wall.kind, 2 | 6 | 8 | 11 | 13 | 22) { (h(5) * 4.) as usize } else { 1 + (h(5) * 3.) as usize };
    r.flags = 1;
    r.time = 50.;
    // of six places take the busiest: nobody should meet an empty patch
    let mut most = -1;
    for k in 0..6 {
        let (x, y) = (320. + (h(20 + k) * 160.).floor(), 130. + (h(30 + k) * 190.).floor());
        let c = |i: i32, j: i32| color(&r.wall, x + i as f32 * 6., y + j as f32 * 6.);
        let n = (-9..9).flat_map(|j| (-6..6).map(move |i| (i, j))).map(|(i, j)| (c(i, j) != c(i + 1, j)) as i32 + (c(i, j) != c(i, j + 1)) as i32).sum::<i32>();
        if n > most { most = n; r.x = x; r.y = y; }
    }
    r.pose = (h(8) * 4.) as usize;
    r.pass = MARKS[day as usize - 1] as f32 / 100.;
    r
}
