//! A run: eight days, two lines a day, a visit to the kitchen in between.
use crate::blow::*;
use crate::Rng;

pub const DAYS: usize = 8;
pub const SLOTS: usize = 5;
/// Fair wind: the same washing and the same first half, a gentler second one.
pub const FAIR_WIND: [u64; DAYS] = [200, 500, 1200, 3000, 4500, 6500, 9500, 14000];
/// Gale.
pub const TARGETS: [u64; DAYS] = [200, 500, 1200, 3000, 7500, 13000, 27000, 50000];
const NONE: u8 = 255;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Phase {
    Hang,
    Kitchen,
    Won,
    Lost,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Offer {
    Helper(u8),
    /// Two more garments like this.
    Add(u8, u8),
    /// Every garment of this kind leaves the basket.
    Give(u8),
    /// Every garment of this kind takes this colour.
    Dye(u8, u8),
    Mend(u8),
    Swap,
    Gust,
}

pub const MEND: u32 = 8;

/// The line blown last, for the kitchen's comparison and the look back.
#[derive(Clone)]
pub struct Last {
    pub hand: Vec<Garment>,
    pub line: Vec<Option<Garment>>,
    pub loose: Vec<Garment>,
    pub yard: Yard,
    pub got: u64,
    /// Swaps that were left when it blew.
    pub left: u32,
}

/// Counts per helper. The copying neighbour stands for the one on its left.
pub fn count(helpers: &[u8]) -> [u8; HELPERS] {
    let mut n = [0u8; HELPERS];
    let mut left = NONE;
    for &x in helpers {
        let is = if x as usize == h::TWIN { left } else { x };
        if is != NONE {
            n[is as usize] += 1;
        }
        left = is;
    }
    n
}

/// The same line with garments put in or taken out until it fits `pegs`, as well as possible.
fn fitted(line: &[Option<Garment>], loose: &[Garment], pegs: usize, y: &Yard) -> u64 {
    let mut line = line.to_vec();
    let mut loose = loose.to_vec();
    let value = |l: &[Option<Garment>]| blow(l, y, None, None);
    while line.len() > pegs {
        let at = (0..line.len()).max_by_key(|&i| { let mut l = line.clone(); l.remove(i); value(&l) }).unwrap();
        line.remove(at);
    }
    while line.len() < pegs {
        let mut top = (0, line.len(), None);
        for (k, &g) in loose.iter().enumerate() {
            for i in 0..=line.len() {
                let mut l = line.clone();
                l.insert(i, Some(g));
                let v = value(&l);
                if v > top.0 { top = (v, i, Some(k)); }
            }
        }
        line.insert(top.1, top.2.map(|k| loose[k]));
        if let Some(k) = top.2 { loose.remove(k); }
    }
    value(&line)
}

#[derive(Clone)]
pub struct Run {
    pub seed: u32,
    pub day: usize,
    pub phase: Phase,
    pub second: bool,
    pub basket: Vec<Garment>,
    pub draw: Vec<Garment>,
    pub spent: Vec<Garment>,
    pub hand: Vec<Garment>,
    pub helpers: Vec<u8>,
    pub gust: u64,
    pub level: [u32; 5],
    pub swaps: u32,
    pub swaps_left: u32,
    pub score: u64,
    pub best: u64,
    pub scores: Vec<u64>,
    pub offers: Vec<(Offer, bool)>,
    pub picks: u32,
    pub weather: [u8; DAYS],
    pub targets: [u64; DAYS],
    pub last: Option<Last>,
    pub best_gust: u64,
    mixes: u32,
}

impl Run {
    pub fn new(seed: u32) -> Run {
        let mut basket = vec![];
        for c in 0..4 {
            for t in [SOCK, SOCK, SHIRT, TROUSERS, SHEET, TOWEL] {
                basket.push(Garment { t, c });
            }
        }
        let mut kinds = [weather::DRIZZLE, weather::FOG, weather::SHORT, weather::HEAVY, weather::HURRY];
        Rng::new(seed, 1, 0, 0).shuffle(&mut kinds);
        let mut w = [weather::FAIR; DAYS];
        w[3] = kinds[0];
        w[5] = kinds[1];
        w[7] = kinds[2];
        let mut r = Run {
            seed, day: 0, phase: Phase::Hang, second: false, basket, draw: vec![], spent: vec![], hand: vec![],
            helpers: vec![], gust: 0, level: [0; 5], swaps: 2, swaps_left: 2, score: 0, best: 0, scores: vec![],
            offers: vec![], picks: 0, weather: w, targets: TARGETS, last: None, best_gust: 1, mixes: 0,
        };
        r.start_day();
        r
    }

    pub fn target(&self) -> u64 {
        self.targets[self.day]
    }
    pub fn today(&self) -> u8 {
        self.weather[self.day]
    }

    pub fn counts(&self) -> [u8; HELPERS] {
        count(&self.helpers)
    }
    /// What the line blown last would have made with this offer, luck aside: (then, with it).
    /// None when the offer cannot show on a line that is already hung. On a full sill `slot`
    /// makes room; without one the best exchange counts.
    pub fn what_if(&self, i: usize, slot: usize) -> Option<(u64, u64)> {
        let l = self.last.as_ref()?;
        let was = blow(&l.line, &l.yard, None, None);
        let mut y = l.yard.clone();
        let mut line = l.line.clone();
        let base = line.len() as i32 - l.yard.n[h::LONG_LINE] as i32;
        let with = |helpers: &[u8]| {
            let mut y = l.yard.clone();
            y.n = count(helpers);
            fitted(&l.line, &l.loose, (base + y.n[h::LONG_LINE] as i32) as usize, &y)
        };
        match self.offers.get(i)?.0 {
            Offer::Helper(x) if x as usize == h::BIG_BASKET => None,
            Offer::Helper(x) => {
                let mut hs = self.helpers.clone();
                if hs.len() < SLOTS {
                    hs.push(x);
                    return Some((was, with(&hs)));
                }
                let slots = if slot < SLOTS { slot..slot + 1 } else { 0..SLOTS };
                slots.map(|s| { let mut hs = hs.clone(); hs[s] = x; with(&hs) }).max().map(|v| (was, v))
            }
            Offer::Dye(t, c) => {
                line.iter_mut().flatten().filter(|g| g.t == t).for_each(|g| g.c = c);
                Some((was, blow(&line, &y, None, None)))
            }
            Offer::Mend(t) => {
                y.level[t as usize] += MEND;
                Some((was, blow(&line, &y, None, None)))
            }
            Offer::Gust => {
                y.gust += 2;
                Some((was, blow(&line, &y, None, None)))
            }
            _ => None,
        }
    }
    pub fn pegs(&self) -> usize {
        let p = 6 + self.counts()[h::LONG_LINE] as usize;
        if self.today() == weather::SHORT { p - 1 } else { p }
    }
    pub fn hand_size(&self) -> usize {
        8 + 2 * self.counts()[h::BIG_BASKET] as usize
    }
    pub fn yard(&self) -> Yard {
        Yard { n: self.counts(), gust: self.gust, level: self.level, second_line: self.second, weather: self.today() }
    }

    fn start_day(&mut self) {
        self.phase = Phase::Hang;
        self.second = false;
        self.score = 0;
        self.mixes = 0;
        self.hand.clear();
        self.spent.clear();
        self.draw = self.basket.clone();
        Rng::new(self.seed, 2, self.day as u32, 0).shuffle(&mut self.draw);
        self.start_line();
    }
    fn start_line(&mut self) {
        self.swaps_left = if self.today() == weather::HURRY { 0 } else { self.swaps };
        while self.hand.len() < self.hand_size() {
            match self.take() {
                Some(g) => self.hand.push(g),
                None => break,
            }
        }
    }
    fn take(&mut self) -> Option<Garment> {
        if self.draw.is_empty() {
            self.mixes += 1;
            self.draw = std::mem::take(&mut self.spent);
            Rng::new(self.seed, 3, self.day as u32, self.mixes).shuffle(&mut self.draw);
        }
        self.draw.pop()
    }

    /// Turns pegs holding basket positions into garments, or refuses.
    pub fn hang(&self, pegs: &[u8]) -> Option<Vec<Option<Garment>>> {
        if pegs.len() > self.pegs() {
            return None;
        }
        let mut used = 0u32;
        let mut line = vec![None; self.pegs()];
        for (i, &p) in pegs.iter().enumerate() {
            if p == NONE {
                continue;
            }
            if p as usize >= self.hand.len() || used & (1 << p) != 0 {
                return None;
            }
            used |= 1 << p;
            line[i] = Some(self.hand[p as usize]);
        }
        Some(line)
    }

    /// Everything not on the line goes back and the same number comes out.
    pub fn swap(&mut self, pegs: &[u8]) -> bool {
        if self.phase != Phase::Hang || self.swaps_left == 0 || self.hang(pegs).is_none() {
            return false;
        }
        let loose: Vec<usize> = (0..self.hand.len()).filter(|&i| !pegs.contains(&(i as u8))).collect();
        if loose.is_empty() {
            return false;
        }
        self.swaps_left -= 1;
        let old: Vec<Garment> = loose.iter().map(|&i| self.hand[i]).collect();
        let mut kept = old.into_iter();
        for &i in &loose {
            // With an empty basket the garment simply stays.
            let g = self.take();
            self.hand[i] = g.unwrap_or_else(|| kept.next().unwrap());
        }
        self.spent.extend(kept);
        true
    }

    pub fn blow(&mut self, pegs: &[u8], log: &mut Vec<Step>) -> Option<u64> {
        if self.phase != Phase::Hang {
            return None;
        }
        let line = self.hang(pegs)?;
        line.iter().flatten().next()?;
        let yard = self.yard();
        let mut luck = Rng::new(self.seed, 4, self.day as u32, self.second as u32);
        let got = blow(&line, &yard, Some(&mut luck), Some(log));
        let loose = (0..self.hand.len()).filter(|&i| !pegs.contains(&(i as u8))).map(|i| self.hand[i]).collect();
        self.last = Some(Last { hand: self.hand.clone(), line: line.clone(), loose, yard: yard.clone(), got, left: self.swaps_left });
        self.best_gust = log.iter().map(|s| s.gust).fold(self.best_gust, u64::max);
        self.score = self.score.saturating_add(got).min(CAP);
        self.best = self.best.max(got);

        self.gust += self.swaps_left as u64 * yard.n[h::BARREL] as u64;
        if yard.n[h::MOTH] > 0 {
            self.gust += yard.n[h::MOTH] as u64;
            let eaten = line.iter().flatten().next().unwrap();
            if self.basket.len() > 12 {
                let at = self.basket.iter().position(|g| g == eaten).unwrap();
                self.basket.remove(at);
            }
        }
        let mut i = 0;
        self.hand.retain(|_| { i += 1; !pegs.contains(&(i - 1)) });

        if self.score >= self.target() {
            self.scores.push(self.score);
            if self.day + 1 == DAYS {
                self.phase = Phase::Won;
            } else {
                self.picks = if self.second { 2 } else { 3 };
                self.open_kitchen();
            }
        } else if self.second {
            self.scores.push(self.score);
            self.phase = Phase::Lost;
        } else {
            self.second = true;
            self.start_line();
        }
        Some(got)
    }

    fn open_kitchen(&mut self) {
        self.phase = Phase::Kitchen;
        let mut r = Rng::new(self.seed, 5, self.day as u32, 0);
        let mut ids: Vec<u8> = (0..HELPERS as u8).collect();
        r.shuffle(&mut ids);
        ids.retain(|i| !self.helpers.contains(i) && (*i as usize != h::TWIN || !self.helpers.is_empty()));
        self.offers = ids[..3].iter().map(|&i| (Offer::Helper(i), false)).collect();
        let mut kinds: Vec<Offer> = vec![];
        while kinds.len() < 2 {
            let t = r.below(5) as u8;
            let c = r.below(4) as u8;
            let o = match r.below(7) {
                0 | 1 => Offer::Add(t, c),
                2 => Offer::Give(t),
                3 => Offer::Dye(t, c),
                4 => Offer::Mend(t),
                5 => Offer::Swap,
                _ => Offer::Gust,
            };
            let of_kind = self.basket.iter().filter(|g| g.t == t).count();
            let fine = match o {
                Offer::Give(_) => of_kind > 0 && self.basket.len() - of_kind >= 14,
                Offer::Dye(_, c) => self.basket.iter().any(|g| g.t == t && g.c != c),
                Offer::Mend(_) => of_kind > 0,
                _ => true,
            };
            let twice = kinds.iter().any(|k| std::mem::discriminant(k) == std::mem::discriminant(&o));
            if fine && !twice {
                kinds.push(o);
            }
        }
        self.offers.extend(kinds.into_iter().map(|k| (k, false)));
    }

    /// `slot` says which helper makes room when the sill is full.
    pub fn pick(&mut self, i: usize, slot: usize) -> bool {
        if self.phase != Phase::Kitchen || self.picks == 0 || i >= self.offers.len() || self.offers[i].1 {
            return false;
        }
        match self.offers[i].0 {
            Offer::Helper(x) => {
                if self.helpers.len() < SLOTS {
                    self.helpers.push(x);
                } else if slot < SLOTS {
                    self.helpers[slot] = x;
                } else {
                    return false;
                }
            }
            Offer::Add(t, c) => self.basket.extend([Garment { t, c }; 2]),
            Offer::Give(t) => self.basket.retain(|g| g.t != t),
            Offer::Dye(t, c) => self.basket.iter_mut().filter(|g| g.t == t).for_each(|g| g.c = c),
            Offer::Mend(t) => self.level[t as usize] += MEND,
            Offer::Swap => self.swaps += 1,
            Offer::Gust => self.gust += 2,
        }
        self.offers[i].1 = true;
        self.picks -= 1;
        true
    }

    pub fn leave(&mut self) -> bool {
        if self.phase != Phase::Kitchen {
            return false;
        }
        self.day += 1;
        self.start_day();
        true
    }

    pub fn shift(&mut self, a: usize, b: usize) -> bool {
        if a >= self.helpers.len() || b >= self.helpers.len() || !matches!(self.phase, Phase::Hang | Phase::Kitchen) {
            return false;
        }
        self.helpers.swap(a, b);
        true
    }
}
