//! Flamingo Grudge: rules, neighbours and pacing. Fixed steps of 1/60 s, no platform maths functions
//! except the square root, so the same seed and the same thumb give the same street everywhere.

pub mod bot;
pub mod data;
pub mod ffi;
pub mod map;

use data::*;
use map::*;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Loc {
    Owner,
    Plinth(u8),
    Player,
    Guard(u8),
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Mode {
    Routine,
    Alert(u16), // "!" before running
    Chase,
    Return,
    ToGarden,
    Grab(u16),
    Fetch, // walking home with it
    Dazed(u16),
}

#[derive(Clone, Debug)]
pub struct Guard {
    pub x: f32,
    pub y: f32,
    pub dx: f32,
    pub dy: f32,
    pub mode: Mode,
    pub step: usize,
    pub t: u16,
    pub sus: f32,
    pub eye: u8,
    pub tx: f32,
    pub ty: f32,
    way: (f32, f32),
    way_t: u8,
    pub lost: i32,
    pub out: i32,
    pub age: i32,
    pub run: i32,
    pub target: i8, // ornament, or -1; 100 + spot for a cardboard decoy
    pub moving: bool,
    pub cool: u16,
    pub goosed: u16,
    /// How it noticed you: 1 saw, 2 heard, 3 a lamp told.
    pub why: u8,
    /// Has already grabbed and missed in this chase.
    pub slipped: bool,
}

/// What just happened, for sounds and particles.
#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u8)]
pub enum Ev {
    Take = 1,     // a = ornament
    Place = 2,    // a = ornament, b = 1 if first time
    Caught = 3,   // a = guard, b = ornament or -1
    Alert = 4,    // a = guard, b = why
    Escaped = 5,  // a = guard
    RaidOut = 6,  // a = guard
    RaidGrab = 7, // a = guard, b = ornament
    RaidLost = 8, // a = guard, b = ornament: it got home with it
    Tag = 9,      // a = guard, b = ornament or -1
    Buy = 10,     // a = pad
    Defence = 11, // a = spot, b = kind: it did its thing
    Posted = 12,  // a = ornament sent back because the plinth was needed
    Bump = 13,
    Gust = 14,
    Tug = 15,
    RollStart = 16,
    RollLost = 17,
    Win = 18,
    Built = 19, // a = spot, b = kind
    Hmm = 20,   // a = guard became suspicious
    Decoyed = 21,
    Tea = 22, // a = guard: a quarter of a minute off
    Latch = 23,  // a = yard: the gate fell shut behind you
    Topple = 24, // a = prop
    Trip = 25,   // a = guard
    Wish = 26,   // a = kind, b = detail: the street wants something
    Granted = 27, // a = decorations so far
    Missed = 29, // a = guard: grabbed at you and fell over
    Habit = 28,  // a = yard, b = 0 or 1
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Phase {
    Play,
    Roll,
    Won,
}

/// Small wishes from the street, one at a time.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Wish {
    /// 0 none, 1 an ornament with quirk `a`, 2 two in a row from yard `a`, 3 one without a sound,
    /// 4 shoo a visitor, 5 win a chase with an ornament, 6 the ornament `a`
    pub kind: u8,
    pub a: u8,
    pub done: u8,
}

#[derive(Clone, Default, Debug)]
pub struct Stats {
    pub ticks: u32,
    pub runs: u32,
    pub caught: u32,
    pub raids: u32,
    pub lost: u32,
    pub tagged: u32,
    pub rolls: u32,
    pub by: [u16; YARDS], // who caught you
}

pub const PADS: usize = 4 + YARDS; // plinth, shoes, gloves, soles, gates 1..5, bolts

#[derive(Clone)]
pub struct Game {
    pub map: Map,
    pub rng: u32,
    pub tick: u32,
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub fx: f32,
    pub fy: f32,
    pub ix: f32,
    pub iy: f32,
    pub carry: Option<u8>,
    pub stun: u16,
    /// Deliveries in a row that nobody noticed; each adds a third to the next, up to 2.4 times.
    pub quiet: u8,
    pub spotted: bool,
    /// Catches since the last delivery. After two, neighbours go a little easier on you.
    pub unlucky: u8,
    /// Steps of tiptoeing near somebody's ears; the first trip cannot fail until this is learned.
    pub tiptoe: u8,
    /// A burst of speed after being noticed.
    pub burst: u16,
    /// Made a sound since picking up.
    pub loud: bool,
    /// Garden gates that fell shut: steps left, and until they can do it again.
    pub latch: [u16; YARDS],
    pub latch_wait: [u16; YARDS],
    pub props: [u16; PROPS],
    pub visits: [u16; YARDS],
    pub habit: [bool; YARDS],
    pub wish: Wish,
    pub wish_t: u16,
    pub decor: u8,
    pub noise: f32,
    pub hidden: bool,
    pub dwell: u16,
    pub loc: [Loc; OBJECTS],
    /// Steps each ornament has stood on your plinth: the street slowly gets used to it.
    pub stood: [u32; OBJECTS],
    pub seen: u32,
    pub money: f64,
    pub plinths: usize,
    pub shoes: usize,
    pub gloves: usize,
    pub soles: usize,
    pub open: usize,
    pub paid: [f64; PADS],
    pub def: [Option<u8>; SPOTS],
    pub def_t: [u16; SPOTS],
    pub guards: Vec<Guard>,
    pub raid_t: i32,
    pub season: u32,
    pub phase: Phase,
    pub roll_t: u32,
    pub stats: Stats,
    pub ev: Vec<(Ev, i8, i8)>,
}

fn norm(x: f32, y: f32) -> (f32, f32) {
    let d = (x * x + y * y).sqrt();
    if d < 1e-5 {
        (0.0, 0.0)
    } else {
        (x / d, y / d)
    }
}
pub fn dist(ax: f32, ay: f32, bx: f32, by: f32) -> f32 {
    ((ax - bx) * (ax - bx) + (ay - by) * (ay - by)).sqrt()
}
/// A triangle wave from -1 to 1 with a period of 1.
fn tri(t: f32) -> f32 {
    let f = t - t.floor();
    if f < 0.5 {
        4.0 * f - 1.0
    } else {
        3.0 - 4.0 * f
    }
}

pub fn stage_for(plinths: usize) -> usize {
    match plinths {
        0..=5 => 0,
        6..=9 => 1,
        _ => 2,
    }
}
pub fn spots_for(stage: usize) -> usize {
    [3, 5, 6][stage]
}

impl Game {
    pub fn new(seed: u32) -> Game {
        let mut g = Game {
            map: Map::build(1, 0),
            rng: seed | 1,
            tick: 0,
            x: SPAWN.0,
            y: SPAWN.1,
            vx: 0.0,
            vy: 0.0,
            fx: 0.0,
            fy: -1.0,
            ix: 0.0,
            iy: 0.0,
            carry: None,
            stun: 0,
            quiet: 0,
            spotted: false,
            unlucky: 0,
            tiptoe: 0,
            burst: 0,
            loud: false,
            latch: [0; YARDS],
            latch_wait: [0; YARDS],
            props: [0; PROPS],
            visits: [0; YARDS],
            habit: [false; YARDS],
            wish: Wish { kind: 0, a: 0, done: 0 },
            wish_t: 60 * 30,
            decor: 0,
            noise: 0.0,
            hidden: false,
            dwell: 0,
            loc: [Loc::Owner; OBJECTS],
            stood: [0; OBJECTS],
            seen: 0,
            money: 0.0,
            plinths: PLINTHS_START,
            shoes: 0,
            gloves: 0,
            soles: 0,
            open: 1,
            paid: [0.0; PADS],
            def: [None; SPOTS],
            def_t: [0; SPOTS],
            guards: vec![],
            raid_t: 60 * 100,
            season: 0,
            phase: Phase::Play,
            roll_t: 0,
            stats: Stats::default(),
            ev: vec![],
        };
        g.reset_guards();
        g
    }

    pub fn steps(&self, g: usize) -> &'static [Step] {
        if self.habit[SPEC[g].yard] {
            SPEC[g].alt
        } else {
            SPEC[g].steps
        }
    }
    pub fn prop_at(i: usize) -> (f32, f32) {
        if i < 6 {
            at(PROP_YARD[i].0, PROP_YARD[i].1, PROP_YARD[i].2)
        } else {
            PROP_LANE[i - 6]
        }
    }
    /// Each decoration makes deliveries worth a little more.
    pub fn charm(&self) -> f64 {
        1.0 + 0.04 * self.decor.min(DECOR as u8) as f64
    }

    fn reset_guards(&mut self) {
        self.guards = (0..GUARDS)
            .map(|g| {
                let (s, st) = (&SPEC[g], &self.steps(g)[0]);
                let p = at(s.yard, st.x, st.y);
                let d = facing(s.yard, norm2(st.dir));
                Guard {
                    x: p.0, y: p.1, dx: d.0, dy: d.1, mode: Mode::Routine, step: 0, t: 0, sus: 0.0, eye: 0, tx: p.0, ty: p.1,
                    way: p, way_t: 0, lost: 0, out: 0, age: 0, run: 0, target: -1, moving: false, cool: 0, goosed: 0, why: 0,
                    slipped: false,
                }
            })
            .collect();
    }

    /// 1 normally, less after a run of bad luck.
    pub fn mercy(&self) -> f32 {
        1.0 - 0.15 * self.unlucky.saturating_sub(1).min(5) as f32
    }

    fn rand(&mut self) -> u32 {
        self.rng ^= self.rng << 13;
        self.rng ^= self.rng >> 17;
        self.rng ^= self.rng << 5;
        self.rng
    }

    /// Neighbours get a little better every season, but never past a quarter.
    pub fn sharp(&self) -> f32 {
        let mut k = 1.0;
        for _ in 0..self.season.min(40) {
            k *= 0.84;
        }
        1.0 + 0.25 * (1.0 - k)
    }
    pub fn glaze(&self) -> f64 {
        let mut k = 1.0;
        for _ in 0..self.season.min(60) {
            k *= 3.0;
        }
        k
    }

    pub fn owned(&self) -> usize {
        self.loc.iter().filter(|l| matches!(l, Loc::Plinth(_))).count()
    }
    pub fn on_plinth(&self, p: usize) -> Option<usize> {
        self.loc.iter().position(|l| *l == Loc::Plinth(p as u8))
    }
    pub fn full_set(&self, yard: usize) -> bool {
        self.loc[yard * 4..yard * 4 + 4].iter().all(|l| matches!(l, Loc::Plinth(_)))
    }
    /// Pride per second.
    pub fn income(&self) -> f64 {
        let mut s = 0.0;
        for (i, o) in OBJ.iter().enumerate() {
            if matches!(self.loc[i], Loc::Plinth(_)) {
                s += o.0 * self.fresh(i) * if self.full_set(i / 4) { 1.5 } else { 1.0 };
            }
        }
        s * self.glaze() * SHOW
    }
    /// 1 when new, down to 0.3 once everybody has seen it.
    pub fn fresh(&self, o: usize) -> f64 {
        let k = (self.stood[o] as f64 - NEW_FOR) / (DULL_AT - NEW_FOR);
        1.0 - 0.7 * k.clamp(0.0, 1.0)
    }
    /// The plinth whose ornament earns least.
    pub fn dullest(&self) -> usize {
        let v = |p: usize| self.on_plinth(p).map_or(0.0, |o| OBJ[o].0 * self.fresh(o));
        (0..self.plinths).min_by(|&a, &b| v(a).total_cmp(&v(b))).unwrap_or(0)
    }

    pub fn price(&self, pad: usize) -> Option<f64> {
        match pad {
            0 => PLINTH_COST.get(self.plinths - PLINTHS_START).copied(),
            1 => SHOE_COST.get(self.shoes).copied(),
            2 => GLOVE_COST.get(self.gloves).copied(),
            3 => SOLE_COST.get(self.soles).copied(),
            4..=8 => {
                let y = pad - 3;
                (y == self.open).then(|| GATE_COST[y])
            }
            9 => (self.open == YARDS && self.phase == Phase::Play).then(|| BOLT_COST * self.glaze()),
            _ => None,
        }
        .map(|p| (p - self.paid[pad]).max(0.0))
    }
    pub fn pad_at(pad: usize) -> (f32, f32) {
        match pad {
            0 => (11.8, 55.5),
            1 => (13.6, 55.5),
            2 => (15.4, 55.5),
            3 => (17.2, 55.5),
            9 => (PINK.0, PINK.1 + 1.5),
            _ => {
                let (ox, oy) = ORIGIN[pad - 3];
                (if ox == 0 { 13.1 } else { 15.9 }, oy as f32 + 6.5)
            }
        }
    }

    pub fn quirk(&self) -> Option<Quirk> {
        self.carry.map(|c| OBJ[c as usize].1)
    }
    pub fn radius(&self) -> f32 {
        if self.quirk() == Some(Quirk::Wide) {
            0.72
        } else {
            0.4
        }
    }
    pub fn top_speed(&self) -> f32 {
        let base = 4.1 + 0.26 * self.shoes as f32;
        match self.quirk() {
            None => base,
            Some(q) => {
                let f = load_factor(q);
                base * if f < 1.0 { 1.0 - (1.0 - f) * (1.0 - 0.13 * self.gloves as f32) } else { f }
            }
        }
    }
    pub fn at_home(&self) -> bool {
        self.y >= HOME_Y as f32
    }

    pub fn input(&mut self, ix: i32, iy: i32) {
        let (x, y) = (ix.clamp(-100, 100) as f32 / 100.0, iy.clamp(-100, 100) as f32 / 100.0);
        let d = (x * x + y * y).sqrt();
        let k = if d > 1.0 { 1.0 / d } else { 1.0 };
        self.ix = x * k;
        self.iy = y * k;
    }

    pub fn build(&mut self, spot: usize, kind: usize) -> bool {
        if spot >= spots_for(stage_for(self.plinths)) || kind >= DEFENCES || self.def[spot] == Some(kind as u8) {
            return false;
        }
        if self.money < DEFENCE_COST[kind] || dist(self.x, self.y, SPOT_AT[spot].0, SPOT_AT[spot].1) > 1.6 {
            return false;
        }
        self.money -= DEFENCE_COST[kind];
        self.def[spot] = Some(kind as u8);
        self.def_t[spot] = 0;
        self.ev.push((Ev::Built, spot as i8, kind as i8));
        true
    }

    pub fn next_season(&mut self) {
        if self.phase != Phase::Won {
            return;
        }
        self.season += 1;
        self.loc = [Loc::Owner; OBJECTS];
        self.money = 0.0;
        self.paid = [0.0; PADS];
        self.phase = Phase::Play;
        self.raid_t = 60 * 60;
        self.def_t = [0; SPOTS];
        self.habit = [false; YARDS];
        self.visits = [0; YARDS];
        self.reset_guards();
        self.go_home();
    }
    fn go_home(&mut self) {
        (self.x, self.y) = SPAWN;
        self.vx = 0.0;
        self.vy = 0.0;
        self.carry = None;
    }

    pub fn step(&mut self) {
        if self.phase == Phase::Won {
            return;
        }
        self.tick = self.tick.wrapping_add(1);
        self.stats.ticks += 1;
        self.money += self.income() / 60.0;
        for i in 0..OBJECTS {
            if matches!(self.loc[i], Loc::Plinth(_)) {
                self.stood[i] = self.stood[i].saturating_add(1);
            }
        }
        if self.phase == Phase::Roll {
            self.roll();
            return;
        }
        self.walk();
        self.home_and_pads();
        self.pick_up();
        self.word_gets_round();
        self.raids();
        for g in 0..GUARDS {
            if SPEC[g].yard < self.open {
                self.guard(g);
            }
        }
        for t in self.latch.iter_mut().chain(&mut self.latch_wait).chain(&mut self.props) {
            *t = t.saturating_sub(1);
        }
        self.wishes();
        self.habits();
        for t in self.def_t.iter_mut() {
            *t = t.saturating_sub(1);
        }
    }

    /// After a few thefts the owner does things differently, once you have left them alone.
    fn habits(&mut self) {
        let here = yard_of(self.x, self.y);
        for y in 0..self.open {
            if self.visits[y] < HABIT_EVERY || here == Some(y) || self.carry.is_some_and(|c| c as usize / 4 == y) {
                continue;
            }
            if (0..GUARDS).any(|g| SPEC[g].yard == y && self.guards[g].mode != Mode::Routine) {
                continue;
            }
            self.visits[y] = 0;
            self.habit[y] = !self.habit[y];
            for g in 0..GUARDS {
                if SPEC[g].yard == y {
                    self.guards[g].step = 0;
                    self.guards[g].t = 0;
                    self.guards[g].way_t = 0;
                }
            }
            self.ev.push((Ev::Habit, y as i8, self.habit[y] as i8));
            return;
        }
    }

    fn wishes(&mut self) {
        if self.stats.runs < 5 {
            return;
        }
        self.wish_t = self.wish_t.saturating_sub(1);
        // One that does not suit you gives way to another after a while, but not one half done or in your hands.
        if self.wish.kind != 0 && (self.carry.is_some() || self.wish.done > 0) {
            return;
        }
        if self.wish_t > 0 {
            return;
        }
        let n = self.open * 4;
        let r = self.rand() as usize;
        let away: Vec<usize> = (0..n).filter(|&i| self.loc[i] == Loc::Owner).collect();
        if away.len() < 2 {
            self.wish_t = 60;
            return;
        }
        let o = away[r / 8 % away.len()];
        let y = o / 4;
        let old = self.wish;
        self.wish = match r % 6 {
            0 => Wish { kind: 1, a: OBJ[o].1 as u8, done: 0 },
            1 if away.iter().filter(|&&i| i / 4 == y).count() >= 2 => Wish { kind: 2, a: y as u8, done: 0 },
            2 => Wish { kind: 3, a: 0, done: 0 },
            3 if self.owned() > 3 => Wish { kind: 4, a: 0, done: 0 },
            4 if self.open > 1 => Wish { kind: 5, a: 0, done: 0 },
            _ => Wish { kind: 6, a: o as u8, done: 0 },
        };
        if self.wish.kind == 1 && OBJ[o].1 == Quirk::Light {
            self.wish = Wish { kind: 6, a: o as u8, done: 0 };
        }
        self.wish_t = 60 * 110;
        if self.wish == old {
            return;
        }
        self.ev.push((Ev::Wish, self.wish.kind as i8, self.wish.a as i8));
    }
    fn grant(&mut self) {
        let top = OBJ[self.open * 4 - 2].0;
        // An admiring street likes it done quietly.
        let k = if self.spotted && self.carry.is_none() && self.wish.kind < 4 { 1.5 } else { 3.8 };
        self.money += top * self.glaze() * k;
        self.decor = (self.decor + 1).min(200);
        self.wish = Wish { kind: 0, a: 0, done: 0 };
        self.wish_t = 60 * 40;
        self.ev.push((Ev::Granted, self.decor.min(100) as i8, 0));
    }

    fn walk(&mut self) {
        if self.stun > 0 {
            self.stun -= 1;
            self.vx = 0.0;
            self.vy = 0.0;
            self.noise = 0.0;
            return;
        }
        let q = self.quirk();
        // Fright gives you wings for a moment.
        self.burst = self.burst.saturating_sub(1);
        let top = self.top_speed() * if self.burst > 0 { 1.18 } else { 1.0 };
        let mag = (self.ix * self.ix + self.iy * self.iy).sqrt();
        let (mut tx, mut ty) = (self.ix * top, self.iy * top);
        let mut acc = 0.55;
        match q {
            Some(Quirk::Slippy) => acc = if self.at_home() { 0.3 } else { 0.085 },
            Some(Quirk::Heavy) => acc = 0.2,
            Some(Quirk::Speedy) => {
                // Rolls on in the last direction; steering turns it.
                let (dx, dy) = if mag > 0.1 { norm(self.ix, self.iy) } else { (self.fx, self.fy) };
                let v = top * if mag > 0.1 { 0.6 + 0.4 * mag } else { 0.5 };
                tx = dx * v;
                ty = dy * v;
                acc = 0.16;
            }
            Some(Quirk::Windy) => {
                let t = self.tick % 210;
                if t == 120 {
                    self.ev.push((Ev::Gust, 0, 0));
                }
                if t >= 140 {
                    // Gusts take turns blowing left and right.
                    let s = if (self.tick / 210) % 2 == 0 { 1.0 } else { -1.0 };
                    tx += s * 1.9;
                }
            }
            Some(Quirk::Tuggy) => {
                let t = self.tick % 200;
                if t == 145 {
                    self.ev.push((Ev::Tug, 0, 0));
                }
                if t >= 155 {
                    let c = self.carry.unwrap() as usize;
                    let p = Map::plinth(c / 4, c % 4);
                    let d = norm(p.0 - self.x, p.1 - self.y);
                    tx = tx * 0.7 + d.0 * 1.7;
                    ty = ty * 0.7 + d.1 * 1.7;
                }
            }
            _ => {}
        }
        let (ax, ay) = (tx - self.vx, ty - self.vy);
        let a = (ax * ax + ay * ay).sqrt();
        let k = if a > acc { acc / a } else { 1.0 };
        self.vx += ax * k;
        self.vy += ay * k;
        self.x += self.vx / 60.0;
        self.y += self.vy / 60.0;
        let r = self.radius();
        let (px, py) = (self.x, self.y);
        if self.map.push(&mut self.x, &mut self.y, r) {
            let (nx, ny) = norm(self.x - px, self.y - py);
            let into = self.vx * nx + self.vy * ny;
            if into < 0.0 {
                let bounce = if matches!(q, Some(Quirk::Speedy) | Some(Quirk::Slippy)) { 1.5 } else { 1.0 };
                if into < -2.6 && bounce > 1.0 {
                    self.ev.push((Ev::Bump, 0, 0));
                    if q == Some(Quirk::Speedy) {
                        let (fx, fy) = (self.fx - 2.0 * (self.fx * nx + self.fy * ny) * nx, self.fy - 2.0 * (self.fx * nx + self.fy * ny) * ny);
                        self.fx = fx;
                        self.fy = fy;
                    }
                }
                self.vx -= bounce * into * nx;
                self.vy -= bounce * into * ny;
            }
        }
        let sp = (self.vx * self.vx + self.vy * self.vy).sqrt();
        if mag > 0.1 {
            (self.fx, self.fy) = norm(self.ix, self.iy);
        }
        // Tiptoe is anything up to a little over half of the thumb's reach.
        let quiet = mag <= 0.58;
        let soft = 1.0 - 0.2 * self.soles as f32;
        let mut n = if sp < 0.4 || quiet { 0.0 } else { 3.0 * soft };
        match q {
            Some(Quirk::Heavy) if n > 0.0 => n = 4.2 * soft,
            Some(Quirk::Noisy) if sp > 0.4 => n = if quiet { 1.3 } else { 5.0 * (1.0 - 0.1 * self.soles as f32) },
            Some(Quirk::Speedy) => n = 2.4 * soft,
            _ => {}
        }
        let c = self.map.cell(self.x, self.y);
        if c == GRAVEL && sp > 0.4 {
            n = if quiet { n.max(1.2) } else { n * 1.8 };
        }
        self.noise = n;
        self.loud |= n > 0.0 && !self.at_home();
        self.topple(sp);
        self.shut_gate();
        self.hidden = c == BUSH && q != Some(Quirk::Bright);
    }

    pub fn chased(&self) -> bool {
        self.guards.iter().any(|g| matches!(g.mode, Mode::Alert(_) | Mode::Chase))
    }
    fn topple(&mut self, speed: f32) {
        if speed < 1.5 || !self.chased() {
            return;
        }
        for i in 0..PROPS {
            let p = Game::prop_at(i);
            if self.props[i] == 0 && dist(self.x, self.y, p.0, p.1) < 0.4 + self.radius() + 0.15 {
                self.props[i] = 60 * 20;
                self.ev.push((Ev::Topple, i as i8, 0));
            }
        }
    }
    /// Run out of a garden with its owner behind you, and the gate falls shut in their face.
    fn shut_gate(&mut self) {
        for y in 0..self.open {
            let left = ORIGIN[y].0 == 0;
            let out = if left { self.x > 12.3 && self.x < 13.4 } else { self.x < 16.7 && self.x > 15.6 };
            let row = (self.y - ORIGIN[y].1 as f32 - 6.5).abs() < 1.9;
            if out && row && self.latch_wait[y] == 0 && self.vx.abs() > 0.8 && (self.vx > 0.0) == left {
                let behind = (0..GUARDS).any(|g| {
                    SPEC[g].yard == y && self.guards[g].mode == Mode::Chase && yard_of(self.guards[g].x, self.guards[g].y) == Some(y)
                        && dist(self.guards[g].x, self.guards[g].y, self.x, self.y) > 1.1
                });
                if behind {
                    self.latch[y] = 80;
                    self.latch_wait[y] = 60 * 7;
                    self.ev.push((Ev::Latch, y as i8, 0));
                }
            }
        }
    }

    fn home_and_pads(&mut self) {
        let slow = self.ix * self.ix + self.iy * self.iy < 0.12;
        for pad in 0..PADS {
            let Some(left) = self.price(pad) else { continue };
            let p = Game::pad_at(pad);
            if !slow || self.stun > 0 || dist(self.x, self.y, p.0, p.1) > 0.8 {
                continue;
            }
            let full = left + self.paid[pad];
            let pay = (full / 40.0).min(self.money).min(left);
            self.money -= pay;
            self.paid[pad] += pay;
            if left - pay <= 1e-6 * full {
                self.paid[pad] = 0.0;
                self.ev.push((Ev::Buy, pad as i8, 0));
                match pad {
                    0 => self.plinths += 1,
                    1 => self.shoes += 1,
                    2 => self.gloves += 1,
                    3 => self.soles += 1,
                    9 => {
                        self.start_roll();
                        return;
                    }
                    _ => self.open += 1,
                }
                self.map = Map::build(self.open, stage_for(self.plinths));
            }
            break;
        }
        // Putting it down.
        let Some(c) = self.carry else {
            self.dwell = 0;
            return;
        };
        if !self.at_home() {
            return;
        }
        let near = (0..self.plinths).filter(|&p| dist(self.x, self.y, PLINTH_AT[p].0, PLINTH_AT[p].1) < 1.15);
        let near = near.min_by(|&a, &b| {
            let d = |p: usize| dist(self.x, self.y, PLINTH_AT[p].0, PLINTH_AT[p].1);
            d(a).total_cmp(&d(b))
        });
        let Some(p) = near else {
            self.dwell = 0;
            return;
        };
        if let Some(old) = self.on_plinth(p) {
            // Swap only if every plinth is taken, and only if you mean it.
            if (0..self.plinths).any(|p| self.on_plinth(p).is_none()) {
                return;
            }
            self.dwell += 1;
            if self.dwell < 25 {
                return;
            }
            self.loc[old] = Loc::Owner;
            self.ev.push((Ev::Posted, old as i8, 0));
        }
        self.unlucky = 0;
        let yard = c as usize / 4;
        self.visits[yard] += 1;
        let ok = match self.wish.kind {
            1 => OBJ[c as usize].1 as u8 == self.wish.a,
            2 => {
                self.wish.done = if self.wish.a == yard as u8 { self.wish.done + 1 } else { 0 };
                self.wish.done >= 2
            }
            3 => !self.loud,
            5 => self.spotted,
            6 => self.wish.a == c,
            _ => false,
        };
        if ok {
            self.grant();
        }
        self.dwell = 0;
        self.stood[c as usize] = 0;
        self.carry = None;
        self.loc[c as usize] = Loc::Plinth(p as u8);
        let first = self.seen & (1 << c) == 0;
        self.seen |= 1 << c;
        self.stats.runs += 1;
        if self.spotted {
            self.quiet = 0;
        }
        self.money += OBJ[c as usize].0 * self.glaze() * self.charm() * if first { 6.0 } else { 2.3 } * if self.spotted { 0.6 } else { 1.0 + 0.5 * self.quiet as f64 };
        self.quiet = if self.spotted { 0 } else { (self.quiet + 1).min(4) };
        self.spotted = false;
        self.ev.push((Ev::Place, c as i8, first as i8));
        for g in 0..GUARDS {
            if matches!(self.guards[g].mode, Mode::Chase | Mode::Alert(_)) {
                self.guards[g].mode = Mode::Return;
                self.guards[g].sus = 0.0;
            }
        }
    }

    /// With every ornament of the open yards on show there is nothing left to do, so the next
    /// neighbour opens their gate for nothing, out of curiosity.
    fn word_gets_round(&mut self) {
        if self.open < YARDS && self.loc[..self.open * 4].iter().all(|l| matches!(l, Loc::Plinth(_))) {
            self.paid[3 + self.open] = 0.0;
            self.ev.push((Ev::Buy, 3 + self.open as i8, 1));
            self.open += 1;
            self.map = Map::build(self.open, stage_for(self.plinths));
        }
    }

    fn pick_up(&mut self) {
        if self.carry.is_some() || self.stun > 0 {
            return;
        }
        for i in 0..self.open * 4 {
            if self.loc[i] == Loc::Owner {
                let p = Map::plinth(i / 4, i % 4);
                if dist(self.x, self.y, p.0, p.1) < 1.1 {
                    self.loud = false;
                    self.carry = Some(i as u8);
                    self.loc[i] = Loc::Player;
                    self.ev.push((Ev::Take, i as i8, 0));
                    return;
                }
            }
        }
    }

    fn raids(&mut self) {
        if self.owned() < 2 {
            return;
        }
        self.raid_t -= 1;
        if self.raid_t > 0 {
            return;
        }
        // They wait until you are out.
        if self.at_home() && self.raid_t > -60 * 40 {
            return;
        }
        let here = yard_of(self.x, self.y);
        let ok: Vec<usize> = (0..self.open)
            .filter(|&y| {
                let g = RAIDER[y];
                here != Some(y)
                    && self.guards[g].mode == Mode::Routine
                    && (y * 4..y * 4 + 4).any(|o| matches!(self.loc[o], Loc::Plinth(_)))
            })
            .collect();
        if ok.is_empty() {
            self.raid_t = 0;
            return;
        }
        let y = ok[self.rand() as usize % ok.len()];
        let g = RAIDER[y];
        self.guards[g].mode = Mode::ToGarden;
        self.guards[g].sus = 0.0;
        self.guards[g].target = -1;
        self.guards[g].age = 0;
        self.guards[g].way_t = 0;
        self.guards[g].goosed = 0;
        self.stats.raids += 1;
        self.ev.push((Ev::RaidOut, g as i8, 0));
        let base = [80, 70, 62, 54, 46, 40][self.open - 1];
        self.raid_t = 60 * (base + (self.rand() % 20) as i32);
    }

    /// Is the player where this guard would object to them?
    pub fn offends(&self, g: usize) -> bool {
        if self.at_home() {
            return false;
        }
        let y = SPEC[g].yard;
        yard_of(self.x, self.y) == Some(y) || self.carry.is_some_and(|c| c as usize / 4 == y)
    }
    pub fn range(&self, g: usize) -> f32 {
        SPEC[g].range * (1.0 + (self.sharp() - 1.0) * 0.6) * if self.quirk() == Some(Quirk::Bright) { 1.35 } else { 1.0 }
    }
    pub fn sees(&self, g: usize, x: f32, y: f32) -> bool {
        let e = &self.guards[g];
        let (dx, dy) = (x - e.x, y - e.y);
        let d = (dx * dx + dy * dy).sqrt();
        d < self.range(g) && (d < 0.5 || (dx * e.dx + dy * e.dy) / d > SPEC[g].cos_half) && self.map.clear(e.x, e.y, x, y, true)
    }

    fn go(&mut self, g: usize, tx: f32, ty: f32, speed: f32) -> bool {
        let d = dist(self.guards[g].x, self.guards[g].y, tx, ty);
        let v = speed / 60.0;
        if d <= v.max(0.05) {
            self.guards[g].x = tx;
            self.guards[g].y = ty;
            self.guards[g].moving = false;
            return true;
        }
        let e = &mut self.guards[g];
        e.moving = true;
        if e.way_t == 0 || dist(e.x, e.y, e.way.0, e.way.1) < 0.12 {
            if d < 1.3 {
                e.way = (tx, ty); // the last stretch, also onto a trampoline
            } else if let Some(w) = self.map.next(e.x, e.y, tx, ty) {
                e.way = w;
            }
            e.way_t = 12;
        }
        e.way_t -= 1;
        let (dx, dy) = norm(e.way.0 - e.x, e.way.1 - e.y);
        let left = dist(e.x, e.y, e.way.0, e.way.1);
        let m = v.min(left);
        e.x += dx * m;
        e.y += dy * m;
        if dx != 0.0 || dy != 0.0 {
            let (nx, ny) = norm(e.dx + (dx - e.dx) * 0.2, e.dy + (dy - e.dy) * 0.2);
            if nx != 0.0 || ny != 0.0 {
                e.dx = nx;
                e.dy = ny;
            } else {
                e.dx = -e.dy;
            }
        }
        false
    }

    fn face(&mut self, g: usize, dx: f32, dy: f32, rate: f32) {
        // Turn at a constant rate, the short way round.
        let e = &mut self.guards[g];
        let cross = e.dx * dy - e.dy * dx;
        let dot = e.dx * dx + e.dy * dy;
        if dot > 0.999 {
            return;
        }
        let r = if dot > 0.0 { rate.min(cross.abs()) } else { rate };
        let s = if cross >= 0.0 { r } else { -r };
        (e.dx, e.dy) = norm(e.dx - e.dy * s, e.dy + e.dx * s);
    }

    fn catch(&mut self, g: usize) {
        self.quiet = 0;
        self.spotted = false;
        self.unlucky = (self.unlucky + 1).min(20);
        let c = self.carry.take();
        if let Some(c) = c {
            self.loc[c as usize] = Loc::Owner;
        }
        let y = SPEC[g].yard;
        self.stats.caught += 1;
        self.stats.by[y] = self.stats.by[y].saturating_add(1);
        self.ev.push((Ev::Caught, g as i8, c.map_or(-1, |c| c as i8)));
        // Shown the gate.
        let p = at(y, 13.4, 6.5);
        self.x = p.0;
        self.y = p.1;
        self.vx = 0.0;
        self.vy = 0.0;
        self.stun = 55;
        // Four in a row, and every time after that: they are so pleased with themselves that they stop for tea.
        let tea = self.unlucky >= 4;
        if tea {
            self.unlucky = 3;
            self.ev.push((Ev::Tea, g as i8, 0));
        }
        for k in 0..GUARDS {
            if SPEC[k].yard == y && !matches!(self.guards[k].mode, Mode::ToGarden | Mode::Grab(_) | Mode::Fetch | Mode::Dazed(_)) {
                self.guards[k].mode = Mode::Return;
                self.guards[k].sus = 0.0;
                self.guards[k].cool = if tea { 60 * 15 } else { 150 };
            }
        }
    }

    fn alarm(&mut self, g: usize) {
        if matches!(self.guards[g].mode, Mode::Routine | Mode::Return) {
            let e = &mut self.guards[g];
            e.mode = Mode::Alert(48);
            e.sus = 1.0;
            e.lost = 0;
            e.out = 0;
            e.age = 0;
            e.run = 0;
            e.slipped = false;
            e.goosed = 0;
            e.way_t = 0;
            e.tx = self.x;
            e.ty = self.y;
            self.spotted = true;
            self.burst = 110;
            let why = self.guards[g].why as i8;
            self.ev.push((Ev::Alert, g as i8, why));
        }
    }

    fn guard(&mut self, g: usize) {
        let s = &SPEC[g];
        let sharp = self.sharp();
        self.guards[g].cool = self.guards[g].cool.saturating_sub(1);
        let pd = dist(self.x, self.y, self.guards[g].x, self.guards[g].y);
        match self.guards[g].mode {
            Mode::Routine | Mode::Return => {
                self.sense(g, pd);
                if !matches!(self.guards[g].mode, Mode::Routine | Mode::Return) {
                    return;
                }
                if self.guards[g].sus > 0.35 && s.calls.is_none() {
                    // Stop and have a look.
                    let (tx, ty) = (self.guards[g].tx, self.guards[g].ty);
                    let d = norm(tx - self.guards[g].x, ty - self.guards[g].y);
                    self.guards[g].moving = false;
                    self.guards[g].eye = 1;
                    self.face(g, d.0, d.1, 0.07);
                    return;
                }
                let list = self.steps(g);
                let st = &list[self.guards[g].step % list.len()];
                let p = at(s.yard, st.x, st.y);
                let back = self.guards[g].mode == Mode::Return;
                if s.speed == 0.0 || self.go(g, p.0, p.1, if back { 2.4 } else { s.walk }) {
                    self.guards[g].mode = Mode::Routine;
                    let d = facing(s.yard, norm2(st.dir));
                    self.face(g, d.0, d.1, s.turn);
                    self.guards[g].eye = st.eye;
                    self.guards[g].t += 1;
                    if self.guards[g].t >= st.wait {
                        self.guards[g].t = 0;
                        self.guards[g].step = (self.guards[g].step + 1) % list.len();
                    }
                } else {
                    self.guards[g].eye = 1;
                }
            }
            Mode::Alert(n) => {
                let d = norm(self.x - self.guards[g].x, self.y - self.guards[g].y);
                self.guards[g].moving = false;
                self.guards[g].eye = 1;
                self.face(g, d.0, d.1, 0.25);
                self.guards[g].mode = if n == 0 { Mode::Chase } else { Mode::Alert(n - 1) };
            }
            Mode::Chase => {
                let hid = self.hidden && pd > 2.4;
                let leak = self.quirk() == Some(Quirk::Leaky);
                let visible = leak || (!hid && (pd < 2.2 || self.map.clear(self.guards[g].x, self.guards[g].y, self.x, self.y, true)));
                let inside = yard_of(self.x, self.y) == Some(s.yard);
                let home = self.at_home();
                let e = &mut self.guards[g];
                e.age += 1;
                e.run += 1;
                if visible {
                    e.tx = self.x;
                    e.ty = self.y;
                    e.lost = 0;
                } else {
                    e.lost += 1;
                }
                if !inside {
                    e.out += 1;
                }
                if home || e.lost > 110 || e.out > s.patience || e.run > 60 * 11 || (self.carry.is_none() && e.out > 110) {
                    e.mode = Mode::Return;
                    e.sus = 0.0;
                    e.cool = 70;
                    e.way_t = 0;
                    if self.stun == 0 {
                        self.ev.push((Ev::Escaped, g as i8, 0));
                    }
                    return;
                }
                let (tx, ty) = (e.tx, e.ty);
                // Something toppled in the way?
                let (gx, gy) = (e.x, e.y);
                if (0..PROPS).any(|i| {
                    let p = Game::prop_at(i);
                    self.props[i] > 60 * 15 && dist(gx, gy, p.0, p.1) < 0.95
                }) && self.guards[g].goosed == 0
                {
                    self.guards[g].goosed = 100;
                    self.guards[g].age = 0;
                    self.ev.push((Ev::Trip, g as i8, 0));
                }
                self.guards[g].goosed = self.guards[g].goosed.saturating_sub(1);
                // On the ground, or fumbling with the latch.
                let gate = if ORIGIN[s.yard].0 == 0 { gx > 10.2 && gx < 12.2 } else { gx < 18.8 && gx > 16.8 };
                if self.guards[g].goosed > 40 || (gate && self.latch[s.yard] > 0) {
                    self.guards[g].moving = false;
                    self.guards[g].age = self.guards[g].age.min(30);
                    return;
                }
                // They get up speed slowly, and lose it in every sharp turn.
                let (ox, oy) = (self.guards[g].dx, self.guards[g].dy);
                let up = (self.guards[g].age as f32 / 140.0).min(1.0);
                self.go(g, tx, ty, s.speed * sharp * (0.74 + if self.guards[g].slipped { 0.62 } else { 0.4 } * up) * (0.6 + 0.4 * self.mercy()));
                if ox * self.guards[g].dx + oy * self.guards[g].dy < 0.985 {
                    self.guards[g].age = (self.guards[g].age - 5).max(0);
                }
                self.guards[g].eye = 1;
                if pd < 0.78 && self.stun == 0 && !hid {
                    // Somebody on the run slips out of the first grab.
                    if !self.guards[g].slipped && self.vx * self.vx + self.vy * self.vy > 1.4 {
                        let e = &mut self.guards[g];
                        e.slipped = true;
                        e.goosed = 78;
                        e.age = 0;
                        self.burst = 110;
                        self.ev.push((Ev::Missed, g as i8, 0));
                    } else {
                        self.catch(g);
                    }
                }
            }
            Mode::ToGarden => {
                self.guards[g].eye = 0;
                self.guards[g].age += 1;
                if self.tagged(g, pd) {
                    return;
                }
                let inside = self.guards[g].y > HOME_Y as f32 + 0.6;
                if !inside {
                    self.go(g, 14.5, HOME_Y as f32 + 0.8, 3.3 * sharp);
                    return;
                }
                let k = self.defences(g);
                if k == 0.0 {
                    self.guards[g].moving = false;
                    return;
                }
                if !matches!(self.guards[g].mode, Mode::ToGarden) {
                    return;
                }
                // Choose, or choose again if somebody moved it.
                let mut t = self.guards[g].target;
                let still = t >= 100 || (t >= 0 && matches!(self.loc[t as usize], Loc::Plinth(_)));
                if !still {
                    t = -1;
                    if s.yard != IMMUNE[3] {
                        if let Some(d) = (0..SPOTS).find(|&d| self.def[d] == Some(3) && self.def_t[d] == 0) {
                            t = 100 + d as i8;
                        }
                    }
                    if t < 0 {
                        t = (s.yard * 4..s.yard * 4 + 4).rev().find(|&o| matches!(self.loc[o], Loc::Plinth(_))).map_or(-1, |o| o as i8);
                    }
                    self.guards[g].target = t;
                }
                if t < 0 {
                    self.guards[g].mode = Mode::Return;
                    return;
                }
                let p = if t >= 100 {
                    SPOT_AT[t as usize - 100]
                } else if let Loc::Plinth(p) = self.loc[t as usize] {
                    PLINTH_AT[p as usize]
                } else {
                    return;
                };
                if self.go(g, p.0, p.1 + 0.05, 2.9 * sharp * k) {
                    self.guards[g].mode = Mode::Grab(45);
                }
            }
            Mode::Grab(n) => {
                if self.tagged(g, pd) {
                    return;
                }
                if self.defences(g) == 0.0 || !matches!(self.guards[g].mode, Mode::Grab(_)) {
                    return;
                }
                if n > 0 {
                    self.guards[g].mode = Mode::Grab(n - 1);
                    return;
                }
                let t = self.guards[g].target;
                if t >= 100 {
                    self.def_t[t as usize - 100] = 60 * 45;
                    self.guards[g].mode = Mode::Return;
                    self.laugh(t as usize - 100, 3, s.yard);
                    self.ev.push((Ev::Decoyed, g as i8, t - 100));
                } else if t >= 0 && matches!(self.loc[t as usize], Loc::Plinth(_)) {
                    self.loc[t as usize] = Loc::Guard(g as u8);
                    self.guards[g].mode = Mode::Fetch;
                    self.ev.push((Ev::RaidGrab, g as i8, t));
                } else {
                    self.guards[g].mode = Mode::ToGarden;
                }
            }
            Mode::Fetch => {
                self.guards[g].eye = 0;
                if self.tagged(g, pd) {
                    return;
                }
                let mut k = 1.0;
                if self.guards[g].y > HOME_Y as f32 + 0.6 {
                    k = self.defences(g);
                    if k == 0.0 {
                        self.guards[g].moving = false;
                        return;
                    }
                    if self.guards[g].mode != Mode::Fetch {
                        return;
                    }
                }
                let t = self.guards[g].target as usize;
                let p = Map::plinth(t / 4, t % 4);
                if self.go(g, p.0, p.1, 2.9 * sharp * k) {
                    self.loc[t] = Loc::Owner;
                    self.stats.lost += 1;
                    // The gloating costs you some pride, never more than a fifth of it, and the good run.
                    self.quiet = 0;
                    self.money -= (OBJ[t].0 * self.glaze() * 26.0).min(self.money * 0.2);
                    self.guards[g].mode = Mode::Return;
                    self.guards[g].target = -1;
                    self.ev.push((Ev::RaidLost, g as i8, t as i8));
                }
            }
            Mode::Dazed(n) => {
                self.guards[g].eye = 0;
                self.guards[g].moving = false;
                self.guards[g].mode = if n == 0 { Mode::Return } else { Mode::Dazed(n - 1) };
            }
        }
    }

    /// Seeing and hearing.
    fn sense(&mut self, g: usize, pd: f32) {
        let s = &SPEC[g];
        let mut gain = 0.0;
        let returning = self.guards[g].mode == Mode::Return;
        let grace = self.mercy() * if s.yard == 0 && self.season == 0 { 0.6 } else { 1.0 };
        if self.stun == 0 && self.guards[g].cool == 0 && self.offends(g) {
            let eye = self.guards[g].eye;
            let still = self.vx * self.vx + self.vy * self.vy < 0.12;
            if eye > 0 && !(self.hidden && pd > 1.0) && !(eye == 2 && still) && self.sees(g, self.x, self.y) {
                let near = 1.0 - pd / self.range(g);
                // The twins are slower to tell on you, and a stare leaves time to freeze.
                let play = if s.yard == 3 { 0.5 } else { 1.0 };
                gain += (1.0 / 46.0 + near * near / 9.0) * grace * play;
                if self.guards[g].sus < 0.02 || self.guards[g].why == 0 {
                    self.guards[g].why = 1;
                }
            }
            if self.noise == 0.0 && !still && pd < 5.0 {
                self.tiptoe = self.tiptoe.saturating_add(1).min(200);
            }
            let ear = self.noise * s.hear;
            if ear > 0.0 && pd < ear && !returning {
                if self.guards[g].sus < 0.02 || self.guards[g].why == 0 {
                    self.guards[g].why = 2; // what started it is what gets told
                }
                gain += (0.013 + 0.028 * (1.0 - pd / ear)) * grace;
            }
        }
        let was = self.guards[g].sus;
        if gain > 0.0 {
            let (x, y) = (self.x, self.y);
            let e = &mut self.guards[g];
            e.sus += gain;
            e.tx = x;
            e.ty = y;
            if was <= 0.35 && e.sus > 0.35 {
                self.ev.push((Ev::Hmm, g as i8, 0));
            }
        } else {
            self.guards[g].sus = (was - 0.011).max(0.0);
        }
        // The first trip is for learning: he stirs and looks, but does not get up until you have tiptoed a little.
        if s.yard == 0 && self.stats.runs == 0 && self.season == 0 && self.tiptoe < 40 {
            self.guards[g].sus = self.guards[g].sus.min(0.9);
        }
        if self.guards[g].sus >= 1.0 {
            match s.calls {
                Some(k) => {
                    self.guards[g].sus = 0.0;
                    self.guards[g].cool = 60;
                    self.guards[k].why = 3;
                    self.alarm(k);
                }
                None => self.alarm(g),
            }
        }
    }

    fn give_back(&mut self, o: usize) {
        // Straight onto a free plinth, or home to its owner if you have filled them all meanwhile.
        match (0..self.plinths).find(|&p| self.on_plinth(p).is_none()) {
            Some(p) => self.loc[o] = Loc::Plinth(p as u8),
            None => self.loc[o] = Loc::Owner,
        }
    }

    /// Touching a neighbour on an errand is enough: they are terribly embarrassed.
    fn tagged(&mut self, g: usize, pd: f32) -> bool {
        if pd > 0.95 || self.stun > 0 || self.guards[g].y < 1.0 || yard_of(self.guards[g].x, self.guards[g].y).is_some() {
            return false;
        }
        self.stats.tagged += 1;
        if self.wish.kind == 4 {
            self.grant();
        }
        self.shoo(g, 70);
        true
    }
    fn shoo(&mut self, g: usize, daze: u16) {
        let t = self.guards[g].target;
        let mut o = -1;
        if self.guards[g].mode == Mode::Fetch {
            o = t;
            self.give_back(t as usize);
        }
        if (0..OBJECTS as i8).contains(&t) {
            self.money += OBJ[t as usize].0 * self.glaze() * 10.0;
        }
        self.guards[g].target = -1;
        self.guards[g].mode = Mode::Dazed(daze);
        self.guards[g].cool = 60;
        self.ev.push((Ev::Tag, g as i8, o));
    }

    /// A defence that works entertains the whole street, and that is worth some pride too.
    fn laugh(&mut self, d: usize, kind: i8, yard: usize) {
        self.money += OBJ[yard * 4 + 2].0 * self.glaze() * 12.0;
        self.ev.push((Ev::Defence, d as i8, kind));
    }

    /// Returns the speed factor; 0 means held up.
    fn defences(&mut self, g: usize) -> f32 {
        let yard = SPEC[g].yard;
        let mut k: f32 = 1.0;
        for d in 0..SPOTS {
            let Some(kind) = self.def[d] else { continue };
            if IMMUNE[kind as usize] == yard {
                continue;
            }
            let r = dist(self.guards[g].x, self.guards[g].y, SPOT_AT[d].0, SPOT_AT[d].1);
            match kind {
                0 if r < 1.7 => {
                    k = k.min(0.4);
                    if self.def_t[d] == 0 {
                        self.def_t[d] = 60 * 20;
                        self.laugh(d, 0, yard);
                    }
                }
                1 if r < 2.6 => {
                    // Wet for the first 130 steps, then it needs to refill.
                    if self.def_t[d] == 0 {
                        self.def_t[d] = 560;
                        self.laugh(d, 1, yard);
                    }
                    if self.def_t[d] > 460 {
                        return 0.0;
                    }
                }
                2 if r < 0.9 && self.def_t[d] == 0 => {
                    self.def_t[d] = 60 * 25;
                    self.laugh(d, 2, yard);
                    if self.guards[g].mode == Mode::Fetch {
                        self.shoo(g, 140);
                        return 0.0;
                    }
                    self.guards[g].goosed = 0;
                    self.guards[g].mode = Mode::Dazed(110);
                    return 0.0;
                }
                4 if r < 4.4 && self.def_t[d] == 0 => {
                    self.guards[g].goosed += 1;
                    k = k.min(0.75);
                    if self.guards[g].goosed == 1 {
                        self.laugh(d, 4, yard);
                    }
                    if self.guards[g].goosed > 150 {
                        self.def_t[d] = 60 * 50;
                        self.guards[g].goosed = 0;
                        self.shoo(g, 10);
                        return 0.0;
                    }
                }
                _ => {}
            }
        }
        k
    }

    // The way home with the big one: it is on wheels and the lane is downhill.
    fn start_roll(&mut self) {
        for i in 0..OBJECTS {
            if let Loc::Guard(_) = self.loc[i] {
                self.give_back(i);
            }
        }
        if let Some(c) = self.carry.take() {
            self.loc[c as usize] = Loc::Owner;
        }
        self.phase = Phase::Roll;
        self.stats.rolls += 1;
        self.roll_t = 0;
        (self.x, self.y) = PINK;
        self.vx = 0.0;
        self.vy = 0.0;
        self.stun = 0;
        self.noise = 0.0;
        self.reset_guards();
        self.place_blockers();
        self.ev.push((Ev::RollStart, 0, 0));
    }
    fn place_blockers(&mut self) {
        // Every try starts at another moment, and failed tries tire them out.
        let k = (1.0 + (self.sharp() - 1.0) * 0.8) * (0.45 + 0.55 * self.mercy()) * (1.0 - 0.04 * self.unlucky.clamp(6, 18) as f32 + 0.24);
        let t = self.roll_t as f32 / 60.0 * k + (self.stats.rolls % 7) as f32 * 1.7;
        // From the top of the lane: Chair, Ohm, Pim, Brian, Waters, Snoozle, each with their own gait.
        const ROW: [(usize, f32, f32, f32, f32); 6] = [
            (9, 9.5, 0.0, 0.30, 0.0),
            (6, 15.5, 0.0, 0.22, 0.4),
            (4, 21.5, 1.2, 0.42, 0.1),
            (2, 27.5, 0.0, 0.26, 0.7),
            (1, 33.5, 0.8, 0.20, 0.2),
            (0, 40.0, 0.0, 0.12, 0.5),
        ];
        for (g, y, bob, f, ph) in ROW {
            let e = &mut self.guards[g];
            let nx = 14.5 + 1.75 * tri(t * f + ph);
            e.dx = if nx > e.x { 1.0 } else { -1.0 };
            e.dy = 0.0;
            e.x = nx;
            e.y = y + bob * tri(t * 0.37 + ph);
            e.moving = true;
            e.eye = 0;
            e.mode = Mode::Routine;
        }
    }
    fn roll(&mut self) {
        self.roll_t += 1;
        self.place_blockers();
        let want = if self.roll_t < 50 { 0.0 } else { 4.4 + 1.8 * self.iy };
        self.vy += (want - self.vy).clamp(-0.12, 0.09);
        self.vx += (self.ix * 4.4 - self.vx).clamp(-0.22, 0.22);
        self.x += self.vx / 60.0;
        self.y += self.vy / 60.0;
        let (px, py) = (self.x, self.y);
        if self.map.push(&mut self.x, &mut self.y, 0.7) {
            if (self.x - px).abs() > 1e-4 {
                if self.vx.abs() > 2.0 {
                    self.ev.push((Ev::Bump, 0, 0));
                }
                self.vx *= -0.35;
            }
            if self.y < py {
                self.vy = 0.0;
            }
        }
        for g in RAIDER {
            if dist(self.x, self.y, self.guards[g].x, self.guards[g].y) < 0.88 {
                self.phase = Phase::Play;
                // The bolts stay undone: the next try is free.
                self.paid[9] = BOLT_COST * self.glaze();
                self.stats.caught += 1;
                self.unlucky = (self.unlucky + 1).min(20);
                self.stats.by[SPEC[g].yard] = self.stats.by[SPEC[g].yard].saturating_add(1);
                self.ev.push((Ev::RollLost, g as i8, 0));
                self.reset_guards();
                (self.x, self.y) = (14.5, 5.8);
                self.vx = 0.0;
                self.vy = 0.0;
                self.stun = 60;
                return;
            }
        }
        if self.y > HOME_Y as f32 + 2.0 {
            self.phase = Phase::Won;
            self.vx = 0.0;
            self.vy = 0.0;
            self.ev.push((Ev::Win, 0, 0));
        }
    }

    /// Where the little arrow points: (x, y, why) with why 1 = take this, 2 = bring it home, 3 = pay here, 4 = raid.
    pub fn hint(&self) -> (f32, f32, u8) {
        if self.phase != Phase::Play {
            return (0.0, 0.0, 0);
        }
        if self.carry.is_some() {
            let free = (0..self.plinths).filter(|&p| self.on_plinth(p).is_none());
            let p = free.min_by(|&a, &b| {
                let d = |p: usize| dist(self.x, self.y, PLINTH_AT[p].0, PLINTH_AT[p].1);
                d(a).total_cmp(&d(b))
            });
            // All taken: the least impressive one, if this is better.
            let p = p.unwrap_or_else(|| self.dullest());
            return (PLINTH_AT[p].0, PLINTH_AT[p].1, 2);
        }
        for y in 0..YARDS {
            let e = &self.guards[RAIDER[y]];
            if matches!(e.mode, Mode::ToGarden | Mode::Grab(_) | Mode::Fetch) && e.target < 100 && yard_of(e.x, e.y).is_none() {
                return (e.x, e.y, 4);
            }
        }
        for pad in [9, 8, 7, 6, 5, 4, 0, 1, 2, 3] {
            if let Some(p) = self.price(pad) {
                if p <= self.money {
                    let a = Game::pad_at(pad);
                    return (a.0, a.1, 3);
                }
            }
        }
        // Something new first, then the best one that beats the dullest on show.
        let least = if self.owned() < self.plinths { 0.0 } else { self.on_plinth(self.dullest()).map_or(0.0, |o| OBJ[o].0 * self.fresh(o)) };
        let good = |i: &usize| self.loc[*i] == Loc::Owner && OBJ[*i].0 > least;
        let new = (0..self.open * 4).filter(good).find(|&i| self.seen >> i & 1 == 0);
        let wished = (0..self.open * 4).rev().filter(good).find(|&i| match self.wish.kind {
            1 => OBJ[i].1 as u8 == self.wish.a,
            2 => i / 4 == self.wish.a as usize,
            6 => i == self.wish.a as usize,
            _ => false,
        });
        let pick = new.or(wished).or_else(|| (0..self.open * 4).rev().find(good));
        match pick {
            Some(i) => {
                let p = Map::plinth(i / 4, i % 4);
                (p.0, p.1, 1)
            }
            // Nothing worth a trip: show what to save up for.
            None => match [9, 8, 7, 6, 5, 4, 0].into_iter().find(|&p| self.price(p).is_some()) {
                Some(p) => (Game::pad_at(p).0, Game::pad_at(p).1, 5),
                None => (0.0, 0.0, 0),
            },
        }
    }

    // Saves are short hex strings with a check value; anything odd is refused.
    pub fn save(&self) -> String {
        let mut b: Vec<u8> = vec![2];
        b.extend(self.rng.to_le_bytes());
        b.extend(self.season.to_le_bytes());
        b.extend(self.money.to_le_bytes());
        for v in [self.plinths, self.shoes, self.gloves, self.soles, self.open] {
            b.push(v as u8);
        }
        b.push((self.phase == Phase::Won) as u8);
        b.push(self.quiet);
        b.extend([self.tiptoe, self.decor, self.wish.kind, self.wish.a, self.wish.done]);
        for y in 0..YARDS {
            b.extend([self.visits[y].min(HABIT_EVERY) as u8, self.habit[y] as u8]);
        }
        for (i, p) in self.paid.into_iter().enumerate() {
            // On the way down the bolts are paid for: a reload must not charge twice.
            let p = if i == 9 && self.phase == Phase::Roll { BOLT_COST * self.glaze() } else { p };
            b.extend(p.to_le_bytes());
        }
        for d in self.def {
            b.push(d.map_or(255, |k| k));
        }
        for i in 0..OBJECTS {
            // On the way home in somebody's arms still counts as yours.
            b.push(match self.loc[i] {
                Loc::Plinth(p) => p,
                Loc::Guard(_) => 254,
                Loc::Player => 253,
                Loc::Owner => 255,
            });
        }
        for v in self.stood {
            b.extend(v.to_le_bytes());
        }
        for v in [self.x, self.y] {
            b.extend(((v * 100.0) as u16).to_le_bytes());
        }
        b.extend(self.seen.to_le_bytes());
        let s = &self.stats;
        for v in [s.ticks, s.runs, s.caught, s.raids, s.lost, s.tagged, s.rolls] {
            b.extend(v.to_le_bytes());
        }
        for v in s.by {
            b.extend(v.to_le_bytes());
        }
        b.extend(fnv(&b).to_le_bytes());
        b.iter().map(|x| format!("{x:02x}")).collect()
    }

    pub fn load(s: &str) -> Option<Game> {
        let h = s.trim().as_bytes();
        if h.len() % 2 != 0 || h.len() > 1000 {
            return None;
        }
        let hex = |c: u8| (c as char).to_digit(16);
        let mut b = Vec::with_capacity(h.len() / 2);
        for p in h.chunks(2) {
            b.push((hex(p[0])? * 16 + hex(p[1])?) as u8);
        }
        if b.len() < 5 {
            return None;
        }
        let body = b.len() - 4;
        if fnv(&b[..body]) != u32::from_le_bytes(b[body..].try_into().ok()?) {
            return None;
        }
        let mut r = Rd(&b[..body]);
        if r.u8()? != 2 {
            return None;
        }
        let mut g = Game::new(1);
        g.rng = r.u32()?.max(1);
        g.season = r.u32()?;
        g.money = r.f64()?;
        g.plinths = r.u8()? as usize;
        g.shoes = r.u8()? as usize;
        g.gloves = r.u8()? as usize;
        g.soles = r.u8()? as usize;
        g.open = r.u8()? as usize;
        let won = r.u8()?;
        g.quiet = r.u8()?;
        g.tiptoe = r.u8()?;
        g.decor = r.u8()?;
        g.wish = Wish { kind: r.u8()?, a: r.u8()?, done: r.u8()? };
        if g.wish.kind > 0 {
            g.wish_t = 60 * 110;
        }
        for y in 0..YARDS {
            g.visits[y] = r.u8()? as u16;
            g.habit[y] = r.u8()? == 1;
        }
        let top = [1, 10, YARDS as u8, 1, 1, 1, OBJECTS as u8];
        if g.wish.kind > 6 || g.wish.a >= top[g.wish.kind as usize] || g.wish.done > 1 {
            return None;
        }
        for p in g.paid.iter_mut() {
            *p = r.f64()?;
            if !p.is_finite() || *p < 0.0 {
                return None;
            }
        }
        for d in g.def.iter_mut() {
            let v = r.u8()?;
            if v != 255 && v as usize >= DEFENCES {
                return None;
            }
            *d = (v != 255).then_some(v);
        }
        let ok = (PLINTHS_START..=PLINTHS_MAX).contains(&g.plinths)
            && g.shoes <= SHOES
            && g.gloves <= GLOVES
            && g.soles <= SOLES
            && (1..=YARDS).contains(&g.open)
            && won < 2
            && g.quiet <= 4
            && g.season < 100_000
            && g.money.is_finite()
            && g.money >= 0.0;
        if !ok {
            return None;
        }
        let mut used = 0u32;
        let mut held = vec![];
        for i in 0..OBJECTS {
            let v = r.u8()?;
            if v == 254 {
                held.push(i);
            } else if v == 253 {
                if g.carry.is_some() || i / 4 >= g.open {
                    return None;
                }
                g.carry = Some(i as u8);
                g.loc[i] = Loc::Player;
            } else if v != 255 {
                if v as usize >= g.plinths || used >> v & 1 == 1 || i / 4 >= g.open {
                    return None;
                }
                used |= 1 << v;
                g.loc[i] = Loc::Plinth(v);
            }
        }
        for i in held {
            g.give_back(i);
        }
        for v in g.stood.iter_mut() {
            *v = r.u32()?;
        }
        let (x, y) = (r.u16()? as f32 / 100.0, r.u16()? as f32 / 100.0);
        g.seen = r.u32()? & 0xff_ffff;
        let s = &mut g.stats;
        for v in [&mut s.ticks, &mut s.runs, &mut s.caught, &mut s.raids, &mut s.lost, &mut s.tagged, &mut s.rolls] {
            *v = r.u32()?;
        }
        for v in s.by.iter_mut() {
            *v = r.u16()?;
        }
        if !r.0.is_empty() {
            return None;
        }
        if won == 1 {
            g.phase = Phase::Won;
        }
        g.raid_t = 60 * 60;
        g.map = Map::build(g.open, stage_for(g.plinths));
        // Back where you were, with a few seconds of peace.
        if !solid(g.map.cell(x, y)) {
            (g.x, g.y) = (x, y);
            let rad = g.radius();
            g.map.push(&mut g.x, &mut g.y, rad);
        }
        g.reset_guards();
        for e in g.guards.iter_mut() {
            e.cool = 150;
        }
        Some(g)
    }

    /// One number for the whole state, to compare two runs.
    pub fn digest(&self) -> u32 {
        let mut b = self.save().into_bytes();
        for v in [self.x, self.y, self.vx, self.vy] {
            b.extend(v.to_bits().to_le_bytes());
        }
        for g in &self.guards {
            for v in [g.x, g.y, g.dx, g.dy, g.sus] {
                b.extend(v.to_bits().to_le_bytes());
            }
        }
        fnv(&b)
    }
}

fn norm2(d: (f32, f32)) -> (f32, f32) {
    norm(d.0, d.1)
}
/// Yards on the right are mirrored, and so are the looks.
fn facing(yard: usize, d: (f32, f32)) -> (f32, f32) {
    if ORIGIN[yard].0 > 0 {
        (-d.0, d.1)
    } else {
        d
    }
}
fn fnv(b: &[u8]) -> u32 {
    b.iter().fold(0x811c_9dc5, |h, &x| (h ^ x as u32).wrapping_mul(0x0100_0193))
}
struct Rd<'a>(&'a [u8]);
impl Rd<'_> {
    fn take<const N: usize>(&mut self) -> Option<[u8; N]> {
        let (a, b) = self.0.split_at_checked(N)?;
        self.0 = b;
        a.try_into().ok()
    }
    fn u8(&mut self) -> Option<u8> {
        self.take::<1>().map(|a| a[0])
    }
    fn u16(&mut self) -> Option<u16> {
        self.take().map(u16::from_le_bytes)
    }
    fn u32(&mut self) -> Option<u32> {
        self.take().map(u32::from_le_bytes)
    }
    fn f64(&mut self) -> Option<f64> {
        self.take().map(f64::from_le_bytes)
    }
}
