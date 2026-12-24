//! The road home: a height field built from smooth pieces, so every join is level.

use crate::rng::Rng;

/// Samples per unit of length. One unit is one centimetre of garden.
pub const PER: f64 = 4.0;

pub const SOIL: u8 = 0;
pub const STONE: u8 = 1;
pub const ICE: u8 = 2;
pub const CAP: u8 = 3;
pub const TIN: u8 = 4;
/// Thistles. The beetle does not mind them, the egg does.
pub const THORN: u8 = 5;

pub const DRY: f32 = -1.0e6;

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Crumb {
    pub x: f64,
    pub y: f64,
    /// 0 crumb, 1 sticking plaster
    pub kind: u8,
    pub taken: bool,
}

/// A sign by the road: something ahead that asks for one particular thing.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Mark {
    /// Where it starts and how far it goes.
    pub x: f64,
    pub len: f64,
    pub kind: u8,
}
pub const HOP: u8 = 2;
pub const DIG: u8 = 3;
pub const RUN: u8 = 4;

pub struct Terrain {
    pub marks: Vec<Mark>,
    pub h: Vec<f32>,
    pub mat: Vec<u8>,
    pub region: Vec<u8>,
    pub water: Vec<f32>,
    pub crumbs: Vec<Crumb>,
    /// Where the doormat is.
    pub home: f64,
    cur: f64,
}

/// Length of the haul from each region; the seventh is the last egg.
pub const LENGTH: [f64; 7] = [105.0, 150.0, 180.0, 210.0, 235.0, 260.0, 330.0];
/// Different pieces in each place.
pub const PIECES: usize = 9;

/// What level ground is made of in each region.
const FLOOR: [u8; 6] = [SOIL, SOIL, STONE, ICE, SOIL, TIN];

fn shuffle(v: &mut [usize], r: &mut Rng) {
    for i in (1..v.len()).rev() {
        v.swap(i, r.below(i as u32 + 1) as usize);
    }
}

impl Terrain {
    fn blank() -> Self {
        Terrain { marks: vec![], h: vec![0.0], mat: vec![SOIL], region: vec![0], water: vec![DRY], crumbs: vec![], home: 0.0, cur: 0.0 }
    }

    fn x(&self) -> f64 {
        (self.h.len() - 1) as f64 / PER
    }

    /// A smooth climb or fall of `dh` over `len`.
    fn seg(&mut self, len: f64, dh: f64, mat: u8, region: u8) {
        let n = ((len * PER) as usize).max(1);
        let from = self.cur;
        for i in 1..=n {
            let t = i as f64 / n as f64;
            self.h.push((from + dh * t * t * (3.0 - 2.0 * t)) as f32);
            self.mat.push(mat);
            self.region.push(region);
            self.water.push(DRY);
        }
        self.cur = from + dh;
    }

    /// A ledge: a fast egg flies off it, a slow one can be walked down its face.
    fn drop(&mut self, dh: f64, mat: u8, region: u8) {
        self.seg(0.5 + 1.3 * dh, -dh, mat, region);
    }

    /// `up` is measured from the ground below each crumb.
    fn row(&mut self, x: f64, n: usize, gap: f64, up: f64) {
        for i in 0..n {
            self.crumbs.push(Crumb { x: x + i as f64 * gap, y: up, kind: 0, taken: false });
        }
    }

    fn mark(&mut self, kind: u8, back: f64, len: f64) {
        self.marks.push(Mark { x: self.x() - back, len, kind });
    }
    fn water_from(&mut self, start: usize, top: f64) {
        for w in &mut self.water[start..] {
            *w = (top - 0.45) as f32;
        }
    }
    fn pond(&mut self, len: f64, depth: f64, reg: u8) {
        let (start, top) = (self.h.len(), self.cur);
        self.seg(3.5 + depth, -depth, SOIL, reg);
        self.seg(len, 0.0, SOIL, reg);
        self.seg(3.0 + 1.9 * depth, depth, SOIL, reg);
        self.water_from(start, top);
        let end = self.x();
        self.row(end - 10.0, 4, 1.0, depth);
    }
    /// Thistles: hop when the egg gets there.
    fn thistles(&mut self, len: f64, reg: u8) {
        self.mark(HOP, 0.0, len);
        let x = self.x();
        self.seg(len, 0.0, THORN, reg);
        self.row(x - 0.8, 4, len / 3.0 + 0.5, 1.9);
    }
    /// A ledge with a sign: dig in, walk it down.
    fn ledge(&mut self, dh: f64, mat: u8, reg: u8) {
        self.mark(DIG, 0.0, 0.8 + 1.3 * dh);
        self.drop(dh, mat, reg);
    }
    /// A long slide, then a wafer standing in the way.
    fn chute(&mut self, dh: f64, wall: f64, reg: u8) {
        self.mark(DIG, 0.0, 3.4 * dh + 2.6);
        self.seg(3.4 * dh, -dh, ICE, reg);
        self.seg(1.2, 0.0, ICE, reg);
        self.seg(0.9, wall, STONE, reg);
        self.seg(0.9, -wall, STONE, reg);
    }
    /// A slide with a ramp at the end: only speed gets an egg across.
    fn leap(&mut self, dh: f64, gap: f64, mat: u8, reg: u8) {
        self.mark(RUN, 0.0, 3.2 * dh + 4.0 + gap);
        self.seg(3.2 * dh, -dh, mat, reg);
        self.seg(3.4, 1.3, mat, reg);
        let x = self.x();
        self.seg(0.6, -0.9, mat, reg);
        self.seg(gap, 0.0, THORN, reg);
        self.seg(4.0, -1.0, mat, reg);
        self.row(x + 0.5, 5, gap / 4.0, 2.0);
    }
    fn cap(&mut self, a: f64, wide: f64, reg: u8) {
        self.seg(1.6 * a + 0.4, a, CAP, reg);
        self.seg(wide, 0.0, CAP, reg);
        self.seg(1.2 * a + 0.3, -a * 1.05, CAP, reg);
    }
    fn ridges(&mut self, n: u32, fall: f64, reg: u8) {
        for _ in 0..n {
            self.seg(0.9, -fall, TIN, reg);
            self.seg(0.9, 0.2, TIN, reg);
        }
    }

    /// Level road with nothing in the way: room to hop in time and pick up speed.
    fn straight(&mut self, reg: u8) {
        let x = self.x();
        self.seg(18.0, 0.0, FLOOR[reg as usize], reg);
        for hop in 0..3 {
            self.row(x + 1.0 + hop as f64 * 6.2, 2, 1.0, 2.0);
        }
    }

    /// One piece of a place. `k` is 1 in the story; endless runs push it up.
    fn piece(&mut self, reg: u8, which: usize, k: f64, r: &mut Rng) {
        let x = self.x();
        let floor = FLOOR[reg as usize];
        match (reg, which) {
            // Cabbage Rows: hills. Going down is the hard part.
            (0, 0) => {
                let a = r.range(1.2, 2.0) * k;
                self.seg(3.2 * a + 1.0, a, SOIL, reg);
                self.seg(3.2 * a + 1.5, -a * r.range(1.0, 1.5), SOIL, reg);
                self.row(x + 2.0, 4, 1.1, 0.6);
            }
            (0, 1) => {
                for _ in 0..4 {
                    self.seg(1.3, 0.35 * k, SOIL, reg);
                    self.seg(1.3, -0.4 * k, SOIL, reg);
                }
            }
            (0, 2) => {
                self.seg(4.5, 1.1 * k, SOIL, reg);
                self.ledge(1.3 * k, SOIL, reg);
                self.row(x + 3.5, 5, 0.8, 1.7);
            }
            (0, 3) => {
                self.mark(DIG, 0.0, 12.0);
                self.seg(13.0, -3.6 * k, SOIL, reg);
                self.seg(3.0, 0.7, SOIL, reg);
                self.row(x + 4.0, 6, 1.4, 0.6);
            }
            (0, 4) => {
                for _ in 0..2 {
                    self.seg(3.5, 0.9 * k, SOIL, reg);
                    self.seg(3.5, -1.0 * k, SOIL, reg);
                }
            }
            (0, 5) => {
                self.seg(5.0, -1.5 * k, SOIL, reg);
                self.seg(5.5, 1.3 * k, SOIL, reg);
                self.row(x + 3.0, 5, 1.0, 0.6);
            }
            (0, 6) => {
                for _ in 0..3 {
                    self.drop(0.55 * k, SOIL, reg);
                    self.seg(2.4, 0.0, SOIL, reg);
                }
            }
            (0, 7) => {
                self.seg(7.0, 1.8 * k, SOIL, reg);
                self.seg(1.5, 0.0, SOIL, reg);
                self.mark(DIG, 0.0, 4.0);
                self.seg(4.0, -2.3 * k, SOIL, reg);
            }
            (0, _) => {
                self.seg(4.0, 0.0, SOIL, reg);
                self.thistles(1.1, reg);
            }
            // Puddle End: thistles grow wherever it is wet. Hop.
            (1, 0) => self.pond(r.range(6.0, 9.0), 2.0, reg),
            (1, 1) => {
                self.pond(3.0, 1.5, reg);
                self.seg(4.0, 0.0, SOIL, reg);
                self.thistles(1.3, reg);
                self.seg(4.0, 0.0, SOIL, reg);
            }
            (1, 2) => {
                self.thistles(1.4, reg);
                self.seg(5.0, 0.0, SOIL, reg);
                self.pond(4.0, 1.7, reg);
            }
            (1, 3) => {
                self.seg(3.0, 0.0, SOIL, reg);
                self.thistles(1.5 * k, reg);
            }
            (1, 4) => {
                self.thistles(1.3 * k, reg);
                self.seg(6.5, 0.0, SOIL, reg);
                self.thistles(1.3 * k, reg);
            }
            (1, 5) => {
                self.seg(5.0, 1.3 * k, SOIL, reg);
                self.thistles(1.3, reg);
                self.seg(5.0, -1.6 * k, SOIL, reg);
            }
            (1, 6) => {
                self.seg(8.0, -2.0 * k, SOIL, reg);
                self.seg(2.5, 0.0, SOIL, reg);
                self.thistles(1.4, reg);
            }
            (1, 7) => {
                self.seg(5.0, 1.3 * k, SOIL, reg);
                self.seg(6.0, -1.9 * k, SOIL, reg);
                self.row(x + 3.0, 5, 1.1, 0.7);
            }
            (1, _) => {
                for i in 0..3 {
                    self.thistles(1.1, reg);
                    if i < 2 {
                        self.seg(6.0, 0.3, SOIL, reg);
                    }
                }
            }
            // Cracked Patio: ledges. Dig in before the edge.
            (2, 0) => {
                self.ledge(1.7 * k, STONE, reg);
                self.seg(6.5, 0.0, STONE, reg);
                self.ledge(1.5 * k, STONE, reg);
            }
            (2, 1) => {
                self.seg(2.0, 0.0, STONE, reg);
                self.ledge(2.5 * k, STONE, reg);
                self.row(x + 1.0, 5, 0.9, 1.6);
            }
            (2, 2) => {
                self.seg(6.0, 1.5 * k, STONE, reg);
                self.ledge(2.4 * k, STONE, reg);
                self.row(x + 4.5, 5, 0.9, 2.0);
            }
            (2, 3) => {
                for _ in 0..3 {
                    self.ledge(1.2 * k, STONE, reg);
                    self.seg(4.0, 0.0, STONE, reg);
                }
            }
            (2, 4) => {
                self.seg(2.0, 0.9 * k, STONE, reg);
                self.seg(4.0, 0.0, STONE, reg);
                self.ledge(2.1 * k, STONE, reg);
            }
            (2, 5) => {
                for _ in 0..3 {
                    self.seg(0.9, -0.42 * k, SOIL, reg);
                    self.seg(0.9, 0.42 * k, SOIL, reg);
                    self.seg(2.2, 0.0, STONE, reg);
                }
                self.row(x + 1.0, 5, 1.9, 1.3);
            }
            (2, 6) => {
                self.ledge(1.9 * k, STONE, reg);
                self.seg(4.0, 0.0, STONE, reg);
                self.seg(1.9, 0.8, STONE, reg);
            }
            (2, 7) => {
                self.ledge(1.6 * k, STONE, reg);
                self.seg(6.5, 0.0, STONE, reg);
                self.thistles(1.3, reg);
            }
            (2, _) => {
                self.seg(9.0, -1.4 * k, STONE, reg);
                self.ledge(1.8 * k, STONE, reg);
            }
            // Dropped Ice Cream: read the slide. Wafer at the bottom: dig in at the top. Ramp: let it run.
            (3, 0) => self.chute(3.2 * k, 0.6, reg),
            (3, 1) => self.leap(3.8 * k, 2.6, ICE, reg),
            (3, 2) => self.chute(4.2 * k, 0.62, reg),
            (3, 3) => {
                let a = 1.2 * k;
                self.seg(4.5 * a, a, ICE, reg);
                self.seg(3.5 * a, -a * 1.2, ICE, reg);
                self.seg(4.5 * a, a, ICE, reg);
                self.seg(3.5 * a, -a * 1.2, ICE, reg);
                self.row(x + 3.0, 6, 1.6, 0.6);
            }
            (3, 4) => {
                self.chute(2.2 * k, 0.52, reg);
                self.seg(6.0, 0.0, SOIL, reg);
                self.chute(2.2 * k, 0.52, reg);
            }
            (3, 5) => self.leap(4.8 * k, 3.3, ICE, reg),
            (3, 6) => {
                self.seg(7.0, 1.7 * k, ICE, reg);
                self.seg(3.5, 0.0, SOIL, reg);
                self.chute(3.4 * k, 0.58, reg);
            }
            (3, 7) => {
                self.seg(5.0, -1.6 * k, ICE, reg);
                self.seg(4.0, 0.0, ICE, reg);
                self.seg(6.0, 1.4 * k, ICE, reg);
                self.row(x + 4.0, 6, 1.2, 0.6);
            }
            (3, _) => {
                self.ledge(1.6 * k, ICE, reg);
                self.seg(6.0, 0.0, SOIL, reg);
                self.thistles(1.3, reg);
            }
            // Toadstool Ring: a cap throws. Hop off it to clear the wide thistles.
            (4, 0) => {
                self.cap(0.8, 1.6, reg);
                self.thistles(1.6 * k, reg);
            }
            (4, 1) => {
                for _ in 0..3 {
                    self.cap(0.7, 1.2, reg);
                    self.seg(3.0, 0.0, SOIL, reg);
                }
                self.seg(3.0, 0.0, SOIL, reg);
                self.thistles(1.2 * k, reg);
                self.row(x + 2.0, 7, 1.7, 2.3);
            }
            (4, 2) => {
                self.cap(0.7, 1.4, reg);
                self.thistles(1.4 * k, reg);
                self.seg(5.5, 0.0, SOIL, reg);
                self.cap(0.7, 1.4, reg);
                self.thistles(1.6 * k, reg);
            }
            (4, 3) => {
                self.seg(6.0, 2.0 * k, SOIL, reg);
                self.ledge(2.2 * k, SOIL, reg);
                self.seg(2.5, 0.0, CAP, reg);
            }
            (4, 4) => {
                self.cap(0.9, 1.4, reg);
                self.seg(5.0, 0.0, SOIL, reg);
                self.ledge(2.0 * k, SOIL, reg);
            }
            (4, 5) => {
                self.thistles(1.5 * k, reg);
                self.seg(6.0, 0.0, SOIL, reg);
                self.cap(0.6, 2.2, reg);
            }
            (4, 6) => {
                self.seg(2.4, 0.9, CAP, reg);
                self.seg(2.5, 0.0, SOIL, reg);
                self.seg(2.4, 0.9, CAP, reg);
                self.seg(4.0, 0.0, SOIL, reg);
                self.ledge(2.2 * k, SOIL, reg);
            }
            (4, 7) => {
                self.seg(6.0, -1.8 * k, SOIL, reg);
                self.seg(3.0, 0.0, CAP, reg);
                self.thistles(1.7, reg);
                self.seg(5.0, 1.0, SOIL, reg);
            }
            (4, _) => {
                self.cap(0.6, 1.0, reg);
                self.cap(0.9, 1.4, reg);
                self.thistles(1.8 * k, reg);
            }
            // Shed Roof: gusts, on tin that punishes speed. Dig in when it whistles.
            (_, 0) => {
                self.mark(DIG, 0.0, 14.0);
                self.ridges(8, 0.62 * k, reg);
                self.row(x + 3.0, 6, 1.8, 0.8);
            }
            (_, 1) => {
                self.seg(3.0, 0.4, TIN, reg);
                self.ledge(2.4 * k, TIN, reg);
                self.row(x + 2.5, 5, 0.9, 1.7);
            }
            (_, 2) => {
                self.seg(6.5, 1.9 * k, TIN, reg);
                self.ledge(2.3 * k, TIN, reg);
            }
            (_, 3) => {
                self.ridges(6, 0.24 * k, reg);
                self.row(x + 2.0, 6, 1.6, 0.8);
            }
            (_, 4) => {
                let a = 2.2 * k;
                self.seg(2.7 * a, a, TIN, reg);
                self.seg(1.5, 0.0, TIN, reg);
                self.mark(DIG, 0.0, 2.6 * a);
                self.seg(2.6 * a, -a * 1.1, TIN, reg);
            }
            (_, 5) => self.leap(3.8 * k, 2.6, TIN, reg),
            (_, 6) => {
                self.ledge(1.7 * k, TIN, reg);
                self.seg(5.5, 0.0, TIN, reg);
                self.ledge(1.7 * k, TIN, reg);
            }
            (_, 7) => {
                self.ridges(4, 0.4 * k, reg);
                self.seg(4.0, 0.0, TIN, reg);
                self.ledge(1.8 * k, TIN, reg);
            }
            _ => {
                self.seg(4.0, -0.8 * k, TIN, reg);
                self.seg(3.0, 0.0, TIN, reg);
                self.thistles(1.4, reg);
            }
        }
        // Room to see the next thing coming.
        self.seg(r.range(4.0, 6.5), 0.0, floor, reg);
    }

    fn finish(mut self) -> Self {
        self.home = self.x() + 6.0;
        self.seg(20.0, 0.0, SOIL, 0);
        self.seg(3.0, 2.4, SOIL, 0);
        self.seg(40.0, 0.0, SOIL, 0);
        let heights: Vec<f64> = self.crumbs.iter().map(|c| self.at(c.x)).collect();
        for (c, h) in self.crumbs.iter_mut().zip(heights) {
            c.y += h;
        }
        let home = self.home;
        self.crumbs.retain(|c| c.x < home - 2.0);
        self
    }

    /// The order of the pieces in one place for one haul. Nothing comes back before everything else
    /// has been used, and the first half of a haul never contains anything from the first half of the
    /// haul before it.
    pub fn deck(region: usize, base: u64, turn: u32) -> [usize; PIECES] {
        let mut deck: [usize; PIECES] = std::array::from_fn(|i| i);
        for t in 0..=turn {
            let mut r = Rng::new(base ^ ((region as u64) << 40) ^ ((t as u64) << 8) ^ 0xDEC);
            let early = PIECES / 2;
            let (old, rest) = deck.split_at_mut(early);
            shuffle(old, &mut r);
            shuffle(rest, &mut r);
            deck.rotate_left(early);
        }
        deck
    }

    /// The road home from `region` (0 to 5, or 6 for the last egg). `turn` counts hauls from there.
    pub fn haul(region: usize, base: u64, turn: u32) -> Self {
        let mut r = Rng::new(base ^ ((region as u64) << 32) ^ turn as u64);
        let mut t = Terrain::blank();
        let total = LENGTH[region];
        let top = region.min(5);
        t.seg(12.0, 0.0, FLOOR[top], top as u8);
        let mut pieces = 0;
        for reg in (0..=top).rev() {
            // The far place is the long part, then a taste of each one on the way back.
            let until = if region == 6 {
                total * (6 - reg) as f64 / 6.0
            } else if reg == 0 {
                total
            } else {
                total * (0.55 + 0.35 * (top - reg) as f64 / top as f64)
            };
            // Every place the road passes counts its own hauls, so the way home changes too.
            let mut deck = Terrain::deck(reg, base, turn + region as u32).into_iter().cycle();
            // The very first road teaches: a dip, a long slope to brake on, then thistles to hop.
            let mut lessons = if region == 0 && turn == 0 { vec![5, 3, 8] } else { vec![] }.into_iter();
            while t.x() < until {
                let which = lessons.next().unwrap_or_else(|| deck.next().unwrap());
                t.piece(reg as u8, which, 1.0, &mut r);
                pieces += 1;
                if pieces % 3 == 0 && t.x() + 24.0 < until {
                    t.straight(reg as u8);
                }
            }
            t.seg(2.0, 0.0, SOIL, reg as u8);
        }
        t.finish()
    }

    pub fn endless(seed: u64) -> Self {
        let mut r = Rng::new(seed);
        let mut t = Terrain::blank();
        t.seg(12.0, 0.0, SOIL, 0);
        let mut last = 0;
        let mut plaster = 140.0;
        let mut used = [0usize; 6];
        while t.x() < 4000.0 {
            let far = t.x();
            let open = 1 + ((far / 70.0) as u32).min(5);
            let mut reg = r.below(open) as usize;
            if reg == last && open > 1 {
                reg = (reg + 1) % open as usize;
            }
            last = reg;
            let until = far + r.range(35.0, 60.0);
            while t.x() < until {
                let rough = 1.0 + (t.x() / 1200.0).min(0.7);
                let deck = Terrain::deck(reg, seed, (used[reg] / PIECES) as u32);
                t.piece(reg as u8, deck[used[reg] % PIECES], rough, &mut r);
                used[reg] += 1;
            }
            if t.x() > plaster {
                let x = t.x();
                t.crumbs.push(Crumb { x, y: 0.9, kind: 1, taken: false });
                plaster = x + 150.0;
            }
        }
        t.finish()
    }

    fn cell(&self, x: f64) -> (usize, f64) {
        let s = (x * PER).max(0.0);
        let i = (s as usize).min(self.h.len() - 2);
        (i, (s - i as f64).min(1.0))
    }
    pub fn at(&self, x: f64) -> f64 {
        let (i, f) = self.cell(x);
        self.h[i] as f64 * (1.0 - f) + self.h[i + 1] as f64 * f
    }
    pub fn slope(&self, x: f64) -> f64 {
        let (i, _) = self.cell(x);
        (self.h[i + 1] - self.h[i]) as f64 * PER
    }
    pub fn mat(&self, x: f64) -> u8 {
        self.mat[self.cell(x).0 + 1]
    }
    pub fn region(&self, x: f64) -> u8 {
        self.region[self.cell(x).0 + 1]
    }
    pub fn water(&self, x: f64) -> f64 {
        self.water[self.cell(x).0 + 1] as f64
    }
}
