//! What is kept between hauls: crumbs, upgrades, the yard, and the rules that connect them.

use crate::eggs::{Egg, EGGS, KINDS, LAST, REGIONS};
use crate::rng::Rng;
use crate::sim::{Kit, Run, State};

/// Price of level 1, 2 and 3 for rope, ride, padding, legs and helper.
pub const PRICE: [[u32; 3]; 5] = [[30, 380, 2000], [60, 480, 2400], [45, 430, 2900], [55, 600, 3400], [90, 740, 3900]];
/// Different creatures needed before a region opens. The seventh is the last egg.
pub const OPENS: [u32; 7] = [0, 2, 5, 8, 11, 15, 20];
/// Crumbs for a whole egg from each region.
pub const PAY: [u32; 7] = [22, 36, 56, 82, 112, 150, 500];
/// Worth of one crumb picked up on the way.
pub const PICK: [u32; 7] = [1, 1, 2, 3, 4, 5, 6];

/// Numbers in a saved game.
pub const SAVED: usize = 52;
const VERSION: u32 = 1;

#[derive(Clone, PartialEq, Debug)]
pub struct Profile {
    pub seed: u32,
    pub crumbs: u32,
    pub kit: Kit,
    pub got: [u32; KINDS],
    /// Eggs finished or left behind in each region; decides the next egg and its road.
    pub turn: [u32; 7],
    pub ended: bool,
    pub hauls: u32,
    pub breaks: u32,
    pub best: u32,
    pub daily_day: u32,
    pub daily_best: u32,
    /// Eggs broken in a row in each place. From the second on the next one gets wool.
    pub lost: [u32; 7],
}
/// How much tougher the wool makes a shell, by eggs broken in a row.
pub const WOOL: [f64; 6] = [1.0, 1.0, 1.5, 2.0, 3.0, 5.0];

#[derive(Clone, Copy, Default, Debug)]
pub struct Reward {
    pub kind: u32,
    pub fresh: bool,
    pub egg: u32,
    pub warm: u32,
    pub picked: u32,
    pub clean: u32,
    pub yard: u32,
    pub total: u32,
}

impl Profile {
    pub fn new(seed: u32) -> Self {
        Profile {
            seed,
            crumbs: 0,
            kit: [0; 5],
            got: [0; KINDS],
            turn: [0; 7],
            ended: false,
            hauls: 0,
            breaks: 0,
            best: 0,
            daily_day: 0,
            daily_best: 0,
            lost: [0; 7],
        }
    }

    pub fn save(&self) -> [u32; SAVED] {
        let mut o = [0; SAVED];
        o[0] = VERSION;
        o[1] = self.seed;
        o[2] = self.crumbs;
        for i in 0..5 {
            o[3 + i] = self.kit[i] as u32;
        }
        o[8..32].copy_from_slice(&self.got);
        o[32..39].copy_from_slice(&self.turn);
        o[39] = self.ended as u32;
        o[40] = self.hauls;
        o[41] = self.breaks;
        o[42] = self.best;
        o[43] = self.daily_day;
        o[44] = self.daily_best;
        o[45..52].copy_from_slice(&self.lost);
        o
    }

    /// Takes any numbers at all. Whatever is out of range is pulled back into it.
    pub fn load(d: &[u32], seed: u32) -> Self {
        if d.len() < 45 || d[0] != VERSION {
            return Profile::new(seed);
        }
        let mut p = Profile::new(d[1]);
        p.crumbs = d[2].min(9_999_999);
        for i in 0..5 {
            p.kit[i] = d[3 + i].min(3) as u8;
        }
        for i in 0..KINDS {
            p.got[i] = d[8 + i].min(9999);
        }
        for i in 0..7 {
            p.turn[i] = d[32 + i].min(9_999);
        }
        p.ended = d[39] == 1;
        p.hauls = d[40].min(999_999);
        p.breaks = d[41].min(999_999);
        p.best = d[42].min(9999);
        p.daily_day = d[43];
        p.daily_best = d[44].min(9999);
        for (l, x) in p.lost.iter_mut().zip(d.iter().skip(45)) {
            *l = (*x).min(5);
        }
        p
    }

    pub fn found(&self) -> u32 {
        self.got.iter().filter(|&&n| n > 0).count() as u32
    }
    pub fn is_open(&self, region: usize) -> bool {
        region < 7 && self.found() >= OPENS[region]
    }

    /// Each creature in the yard helps a little: (crumbs %, shell %, pull %).
    pub fn yard(&self) -> (u32, u32, u32) {
        let mut out = (0, 0, 0);
        for (i, &n) in self.got.iter().enumerate() {
            if n > 0 {
                match i % 4 {
                    0 => out.0 += 3,
                    1 => out.1 += 2,
                    2 => out.2 += 2,
                    _ => out.0 += 5,
                }
            }
        }
        out
    }

    /// Real chances in thousandths. A creature that is not in the yard yet counts three times.
    pub fn odds(&self, region: usize) -> [u32; 4] {
        if self.first(region) {
            return [1000, 0, 0, 0];
        }
        let w = self.weights(region);
        let sum: u32 = w.iter().sum();
        w.map(|x| (x * 1000 + sum / 2) / sum)
    }
    fn weights(&self, region: usize) -> [u32; 4] {
        std::array::from_fn(|i| {
            let k = region * 4 + i;
            EGGS[k].weight * if self.got[k] == 0 { 3 } else { 1 }
        })
    }
    /// The very first egg is always the same one.
    fn first(&self, region: usize) -> bool {
        self.hauls == 0 && region == 0 && self.turn[0] == 0
    }
    fn road(&self, region: usize) -> u64 {
        ((self.seed as u64) << 32) ^ ((region as u64) << 24) ^ self.turn[region] as u64
    }
    /// The egg waiting in a region. It stays the same until it is brought home or left behind.
    pub fn waiting(&self, region: usize) -> usize {
        if region >= REGIONS {
            return LAST;
        }
        if self.first(region) {
            return 0;
        }
        let w = self.weights(region);
        let mut roll = Rng::new(self.road(region) ^ 0x0DD5).below(w.iter().sum());
        for (i, x) in w.iter().enumerate() {
            if roll < *x {
                return region * 4 + i;
            }
            roll -= x;
        }
        region * 4
    }

    pub fn egg(&self, region: usize) -> Egg {
        EGGS[self.waiting(region)]
    }
    pub fn start(&self, region: usize) -> Run {
        let (_, shell, pull) = self.yard();
        let more = |p: u32| 1.0 + p as f64 / 100.0;
        // The very first egg forgives nearly everything: it is the instructions.
        let first = if self.hauls == 0 && region == 0 { 5.0 } else { 1.0 };
        let lost = self.lost[region].min(5);
        let tough = more(shell) * first * WOOL[lost as usize];
        let mut run = Run::haul(region, self.egg(region), self.seed as u64, self.turn[region], self.kit, more(pull), tough);
        run.wool = lost.saturating_sub(1) as u8;
        run
    }

    /// Counts a finished haul and says what it was worth.
    pub fn settle(&mut self, region: usize, run: &Run) -> Reward {
        let kind = self.waiting(region);
        let mut w = Reward { kind: kind as u32, picked: run.crumbs * PICK[region], ..Reward::default() };
        let pay = PAY[region] as f64;
        if run.state == State::Home {
            w.egg = (pay * (0.5 + 0.5 * run.hp / 100.0)) as u32;
            // The first one always pays for the first thing in the shed.
            if self.hauls == 0 {
                w.egg = w.egg.max(PRICE[0][0]);
            }
            w.warm = (pay * 0.35 * run.warm()) as u32;
            w.clean = if run.hp >= 99.9 { (pay * 0.25) as u32 } else { 0 };
        } else {
            w.egg = (pay * 0.25 * run.progress()) as u32;
        }
        let sum = w.egg + w.warm + w.clean + w.picked;
        w.yard = sum * self.yard().0 / 100;
        w.total = sum + w.yard;
        self.crumbs = (self.crumbs + w.total).min(9_999_999);
        if run.state == State::Home {
            self.hauls += 1;
            self.lost[region] = 0;
            self.turn[region] = (self.turn[region] + 1) % 10_000;
            if kind == LAST {
                w.fresh = !self.ended;
                self.ended = true;
            } else {
                w.fresh = self.got[kind] == 0;
                self.got[kind] += 1;
            }
        } else {
            self.breaks += 1;
            self.lost[region] = (self.lost[region] + 1).min(5);
        }
        w
    }

    /// Leaves the waiting egg where it is and looks at another.
    pub fn leave(&mut self, region: usize) {
        if region < REGIONS {
            self.turn[region] += 1;
        }
    }

    pub fn settle_endless(&mut self, run: &Run, day: u32) -> u32 {
        let score = run.e.x.max(0.0) as u32;
        if day > 0 {
            if self.daily_day != day {
                self.daily_day = day;
                self.daily_best = 0;
            }
            self.daily_best = self.daily_best.max(score);
        }
        self.best = self.best.max(score);
        score
    }

    pub fn price(&self, line: usize) -> Option<u32> {
        PRICE.get(line)?.get(self.kit[line] as usize).copied()
    }
    pub fn buy(&mut self, line: usize) -> bool {
        match self.price(line) {
            Some(p) if p <= self.crumbs => {
                self.crumbs -= p;
                self.kit[line] += 1;
                true
            }
            _ => false,
        }
    }
}
