//! One haul: a beetle, a rope, an egg and the ground, at 120 steps a second.

use crate::eggs::{Egg, ENDLESS};
use crate::rng::{cos, sin, Rng};
use crate::terrain::{Terrain, CAP, DIG, HOP, ICE, RUN, STONE, THORN, TIN};

pub const DT: f64 = 1.0 / 120.0;
const G: f64 = 20.0;
/// Beetle radius. The beetle weighs 1.
pub const RB: f64 = 0.5;
const PROBES: usize = 24;

pub const ROPE: usize = 0;
pub const RIDE: usize = 1;
pub const PAD: usize = 2;
pub const LEGS: usize = 3;
pub const HELP: usize = 4;

/// Levels of the five upgrade lines, 0 to 3 each.
pub type Kit = [u8; 5];
pub const ENDLESS_KIT: Kit = [1, 2, 1, 1, 0];

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum State {
    Going,
    Home,
    Broken,
    /// Endless only: the mower got there.
    Mown,
}

pub mod event {
    pub const THUD: u8 = 1;
    pub const CRACK: u8 = 2;
    pub const BREAK: u8 = 3;
    pub const CRUMB: u8 = 4;
    pub const HOP: u8 = 5;
    pub const SPLASH: u8 = 6;
    pub const BONK: u8 = 7;
    pub const MOTH: u8 = 8;
    pub const AIRBAG: u8 = 9;
    pub const KICK: u8 = 10;
    pub const HOME: u8 = 11;
    pub const MOWN: u8 = 12;
    pub const PLASTER: u8 = 13;
    pub const BOING: u8 = 14;
    pub const LAND: u8 = 15;
    pub const FLAP: u8 = 16;
    pub const HEAVE: u8 = 17;
    pub const PRICK: u8 = 18;
    pub const GUST: u8 = 19;
    /// A hop in time with the last one; power is how many in a row.
    pub const SKIP: u8 = 20;
    /// Past a sign without a scratch; power is the crumbs it is worth.
    pub const CLEAR: u8 = 21;
}

/// What hurt an egg.
pub mod cause {
    pub const THISTLES: usize = 1;
    pub const LEDGE: usize = 2;
    pub const WAFER: usize = 3;
    pub const LANDING: usize = 4;
    pub const RAMP: usize = 5;
    pub const GUST: usize = 6;
    pub const KICK: usize = 7;
}

#[derive(Clone, Copy, Debug)]
pub struct Event {
    pub kind: u8,
    pub power: f64,
    pub x: f64,
    pub y: f64,
}

#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct Body {
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
    pub a: f64,
    pub w: f64,
}

#[derive(Clone, Copy)]
struct Contact {
    rx: f64,
    ry: f64,
    nx: f64,
    ny: f64,
    kn: f64,
    kt: f64,
    want: f64,
    mu: f64,
    n: f64,
    t: f64,
}

pub struct Run {
    pub land: Terrain,
    pub egg: Egg,
    pub kit: Kit,
    pub endless: bool,
    pub state: State,
    pub b: Body,
    pub e: Body,
    pub prev_b: Body,
    pub prev_e: Body,
    pub hp: f64,
    pub time: f64,
    pub crumbs: u32,
    pub mower: f64,
    pub tension: f64,
    pub rope: f64,
    pub grit: f64,
    pub flat: f64,
    pub moth: f64,
    pub cousin: bool,
    pub airbag_used: bool,
    pub wind: f64,
    pub tell: f64,
    pub grounded: bool,
    pub egg_grounded: bool,
    pub wet: bool,
    pub events: Vec<Event>,
    /// Egg centre above the body origin; the ride pulls the weight down.
    pub lift: f64,
    pub feet: usize,
    pub foot_x: f64,
    pub foot_y: f64,
    pub foot_r: f64,
    pub strength: f64,
    pub tough: f64,
    /// Layers of wool after losses in a row.
    pub wool: u8,
    /// Hops in time, in a row.
    pub chain: u32,
    /// Shell lost to each cause, and the last one.
    pub hurts: [f64; 8],
    pub last_hurt: usize,
    /// Seconds since the beetle landed from a hop.
    pub stand: f64,
    spoiled: bool,
    pub hopping: bool,
    skip_x: f64,
    pressed: f64,
    /// A hop the beetle made at the thistles, kept for the egg behind it: where, and for how long.
    owed: Option<(f64, f64)>,
    /// For every sign: shell lost and speed when the egg got there.
    passing: Vec<Option<(f64, f64)>>,
    signs_done: usize,
    since_kick: f64,
    since_tug: f64,
    held: f64,
    gentle: f64,
    shape: [(f64, f64); PROBES],
    im: f64,
    ii: f64,
    pace: f64,
    hop: f64,
    tug: f64,
    air_hop: bool,
    air: f64,
    egg_air: f64,
    ghost: bool,
    moth_rest: f64,
    quiet: f64,
    sting: f64,
    next_kick: f64,
    egg_wet: bool,
    gust: f64,
    rng: Rng,
}

impl Run {
    pub fn haul(region: usize, egg: Egg, seed: u64, turn: u32, kit: Kit, strength: f64, tough: f64) -> Self {
        Self::new(Terrain::haul(region, seed, turn), egg, seed ^ turn as u64, kit, strength, tough, false)
    }
    pub fn endless(seed: u64) -> Self {
        Self::new(Terrain::endless(seed), ENDLESS, seed, ENDLESS_KIT, 1.0, 1.0, true)
    }

    fn new(land: Terrain, egg: Egg, seed: u64, kit: Kit, strength: f64, tough: f64, endless: bool) -> Self {
        let r = egg.r;
        let ride = kit[RIDE];
        let lift = if ride > 0 { 0.25 * r } else { 0.0 };
        let mut shape = [(0.0, 0.0); PROBES];
        for (i, p) in shape.iter_mut().enumerate() {
            let t = i as f64 * 2.0 * std::f64::consts::PI / PROBES as f64;
            let (c, s) = (cos(t), sin(t));
            let square = (1.0 / c.abs().max(s.abs())).min(1.36);
            let k = 1.0 + (square - 1.0) * egg.boxy;
            let taper = 1.0 - 0.16 * c * (1.0 - egg.boxy);
            *p = (c * k * r * egg.long - egg.lop * r, s * k * r * taper + lift);
        }
        let mass = egg.mass + if ride > 0 { 0.4 } else { 0.0 };
        let reach = r * (1.0 + egg.long) / 2.0;
        let inertia = 0.45 * mass * reach * reach * if ride > 0 { 1.7 } else { 1.0 };
        let (feet, foot_r) = match ride {
            0 => (0, 0.0),
            1 => (3, 0.12),
            2 => (2, 0.24 + 0.14 * r),
            _ => (2, 0.32 + 0.18 * r),
        };
        let foot_y = -0.85 * r;
        let x = 3.5 + r;
        let ey = land.at(x) + if ride > 0 { -foot_y + foot_r } else { r } + 0.05;
        let bx = x + 2.4 + r;
        let e = Body { x, y: ey, ..Body::default() };
        let b = Body { x: bx, y: land.at(bx) + RB, ..Body::default() };
        let passing = vec![None; land.marks.len()];
        Run {
            wool: 0,
            chain: 0,
            hurts: [0.0; 8],
            last_hurt: 0,
            stand: 9.0,
            spoiled: false,
            hopping: false,
            skip_x: 0.0,
            pressed: -9.0,
            owed: None,
            passing,
            signs_done: 0,
            since_kick: 9.0,
            since_tug: 9.0,
            held: 0.0,
            gentle: 0.0,
            land,
            egg,
            kit,
            endless,
            state: State::Going,
            b,
            e,
            prev_b: b,
            prev_e: e,
            hp: 100.0,
            time: 0.0,
            crumbs: 0,
            mower: -16.0,
            tension: 0.0,
            rope: 2.6 + r,
            grit: 0.0,
            flat: 0.0,
            moth: 0.0,
            cousin: false,
            airbag_used: false,
            wind: 0.0,
            tell: 0.0,
            grounded: true,
            egg_grounded: true,
            wet: false,
            events: Vec::new(),
            lift,
            feet,
            foot_x: 0.8 * r * egg.long,
            foot_y,
            foot_r,
            strength,
            tough,
            shape,
            im: 1.0 / mass,
            ii: 1.0 / inertia,
            pace: 0.0,
            hop: 0.0,
            tug: 0.0,
            air_hop: false,
            air: 0.0,
            egg_air: 0.0,
            ghost: false,
            moth_rest: 0.0,
            quiet: 0.0,
            sting: 0.0,
            next_kick: 3.0,
            egg_wet: false,
            gust: 1.0,
            rng: Rng::new(seed ^ 0xE66),
        }
    }

    pub fn full_rope(&self) -> f64 {
        2.6 + self.egg.r
    }
    fn say(&mut self, kind: u8, power: f64, x: f64, y: f64) {
        if self.events.len() < 64 {
            self.events.push(Event { kind, power, x, y });
        }
    }
    /// Seconds until the beetle is back on the ground, if it is on its way down.
    pub fn landing(&self) -> f64 {
        let high = self.b.y - RB - self.land.at(self.b.x);
        if self.b.vy < 0.0 { (high / -self.b.vy).max(0.0) } else { 9.0 }
    }
    pub fn press_hop(&mut self) {
        // In time means as he lands. Hammering the button is not keeping time.
        if !self.grounded && !self.wet && self.landing() > 0.2 {
            self.spoiled = true;
        }
        self.hop = 0.22;
    }
    fn world(&self, lx: f64, ly: f64) -> (f64, f64) {
        let (c, s) = (cos(self.e.a), sin(self.e.a));
        (c * lx - s * ly, s * lx + c * ly)
    }
    /// Where the rope is tied, relative to the body origin.
    pub fn hitch(&self) -> (f64, f64) {
        if self.feet > 0 {
            self.world(self.foot_x, self.foot_y * 0.6)
        } else {
            (0.0, 0.0)
        }
    }
    /// How far along the road, 0 to 1.
    pub fn progress(&self) -> f64 {
        (self.e.x / self.land.home).clamp(0.0, 1.0)
    }
    /// Share of the speed bonus still left.
    pub fn warm(&self) -> f64 {
        let par = self.land.home / 5.0;
        (2.0 - self.time / par).clamp(0.0, 1.0)
    }

    pub fn step(&mut self, throttle: f64) {
        self.prev_b = self.b;
        self.prev_e = self.e;
        if matches!(self.state, State::Broken | State::Mown) {
            // Nothing left to pull, but nobody hangs in the air.
            self.b.vy -= G * DT;
            self.b.vx *= 1.0 - 3.0 * DT;
            self.b.x += self.b.vx * DT;
            self.b.y = (self.b.y + self.b.vy * DT).max(self.land.at(self.b.x) + RB);
            self.grounded = self.b.y <= self.land.at(self.b.x) + RB;
            if self.grounded {
                self.b.vy = 0.0;
            }
            return;
        }
        let going = self.state == State::Going;
        let mut thr = if going { throttle.clamp(-1.0, 1.0) } else { 0.0 };
        // Tapping in time is pulling: no need to hold as well.
        if thr == 0.0 && going && self.chain > 0 {
            thr = 1.0;
        }
        if going {
            self.time += DT;
        }
        self.beetle_moves(thr);
        self.egg_moves(thr);
        self.solve(thr);
        self.collect();
        if going {
            self.signs();
        }
        if going {
            if self.endless {
                let speed = (3.3 + self.mower.max(0.0) / 260.0).min(6.6);
                self.mower = (self.mower + speed * DT).max(self.e.x - 30.0);
                if self.mower > self.e.x - self.egg.r {
                    self.state = State::Mown;
                    self.say(event::MOWN, 1.0, self.e.x, self.e.y);
                }
            }
            if self.e.x > self.land.home {
                self.state = State::Home;
                self.say(event::HOME, 1.0, self.e.x, self.e.y);
            }
        }
        if self.state == State::Home {
            self.e.vx *= 1.0 - 3.0 * DT;
            self.e.w *= 1.0 - 4.0 * DT;
        }
    }

    fn beetle_moves(&mut self, thr: f64) {
        self.flat = (self.flat - DT).max(0.0);
        let boots = self.kit[LEGS] >= 1;
        let wings = self.kit[LEGS] >= 2;
        // Legs take a moment to get going; that is most of what weight feels like.
        let rate = if thr.abs() > self.pace.abs() { 5.0 } else { 12.0 };
        self.pace += (thr - self.pace) * (rate * DT).min(1.0);
        self.air = if self.grounded { 0.0 } else { self.air + DT };
        self.stand = if self.grounded { self.stand + DT } else { 0.0 };
        if self.stand > 0.2 || self.flat > 0.0 {
            self.chain = 0;
            self.hopping &= self.stand <= 0.2;
        }
        if self.grounded || self.wet {
            self.air_hop = wings;
        }
        // A press that comes a little early waits for the ground, and gets a flat beetle back on its feet.
        self.hop = (self.hop - DT).max(0.0);
        self.tug = (self.tug - DT).max(0.0);
        if self.hop > 0.0 {
            let first = self.air < 0.12 || self.wet;
            let soon = !first && self.landing() < 0.2;
            if first || (self.air_hop && !soon) {
                self.hop = 0.0;
                let kept = first && !self.spoiled && self.stand <= 0.16 && self.hopping;
                let rushed = std::mem::take(&mut self.spoiled);
                self.hopping = true;
                let calm = !rushed && (self.time - self.pressed > 0.8 || kept);
                self.pressed = self.time;
                self.gentle = if rushed { 0.0 } else { 1.5 };
                self.chain = if kept { (self.chain + 1).min(9) } else { 0 };
                if kept {
                    self.b.vx += 0.5;
                    if self.chain >= 2 && self.e.x > self.skip_x + 4.0 {
                        self.skip_x = self.e.x;
                        self.crumbs += if self.chain >= 4 { 3 } else { 2 };
                    }
                    self.say(event::SKIP, self.chain as f64, self.b.x, self.b.y);
                }
                let foot = self.nose();
                let at = self.land.marks.iter().find(|m| m.kind == HOP && self.b.x > m.x - 2.2 && self.b.x < m.x + m.len + 0.8);
                self.owed = at.filter(|m| calm && self.e.x + foot + self.e.vx * 0.2 < m.x).map(|m| (m.x, 1.4));
                self.flat = 0.0;
                if !first {
                    self.air_hop = false;
                }
                self.b.vy = self.b.vy.max(0.0) * 0.3 + if first { 8.6 } else { 7.4 };
                self.b.vx += 0.8 * thr;
                self.air = 1.0;
                self.stand = 0.0;
                self.grounded = false;
                self.ghost = true;
                self.tug = if self.owed.is_some() { 0.0 } else { 0.25 };
                self.say(if first { event::HOP } else { event::FLAP }, 1.0, self.b.x, self.b.y);
            }
        }
        // Hopped when the beetle was at the thistles: the rope passes it on when the egg gets there.
        if let Some((at, left)) = self.owed {
            if self.e.x + self.nose() + self.e.vx * 0.1 > at {
                self.owed = None;
                self.tug = 0.12;
            } else {
                self.owed = Some((at, left - DT)).filter(|o| o.1 > 0.0);
            }
        }
        // A hop always tugs the egg up with it, as soon as the egg is on the ground to be tugged.
        if self.tug > 0.0 && self.egg_air < 0.12 {
            self.tug = 0.0;
            self.since_tug = 0.0;
            self.held = if self.chain > 0 { 9.0 } else { self.gentle };
            let knot = self.kit[ROPE] >= 3;
            let cap = self.land.mat(self.e.x) == CAP;
            let up = if knot { 7.0 } else { 6.0 } * if cap { 1.2 } else { 1.0 } * self.egg.grav.sqrt();
            self.e.vy = self.e.vy.max(0.0) * 0.4 + up;
            if self.feet > 0 {
                self.e.w *= 0.2;
            }
            // The rope yanks a slow egg along, so a hop always covers some ground.
            let to = if knot { 9.0 } else { 7.5 } + 0.2 * self.chain.min(5) as f64;
            if thr > -0.05 && self.e.vx < to {
                self.e.vx += (to - self.e.vx) * 0.65;
            }
            self.say(event::HEAVE, if knot { 1.0 } else { 0.4 }, self.e.x, self.e.y);
        }
        let glide = wings && thr != 0.0 && self.b.vy < 0.0 && !self.grounded;
        self.b.vy -= G * if glide { 0.4 } else { 1.0 } * DT;
        let water = self.land.water(self.b.x);
        let under = ((water - (self.b.y - RB)) / (2.0 * RB)).clamp(0.0, 1.0);
        let was = self.wet;
        self.wet = under > 0.35;
        if under > 0.0 {
            self.b.vy += (G * 1.5 * under - self.b.vy * 5.0 * under) * DT;
            self.b.vx += (self.pace * 5.0 - self.b.vx) * 5.0 * under * DT * if boots { 1.2 } else { 1.0 };
            if self.wet && !was && self.b.vy < -2.0 {
                self.say(event::SPLASH, 0.5, self.b.x, water);
            }
        }
        // Grit: held back long enough, the beetle simply refuses to lose.
        if thr > 0.2 && self.e.vx < 1.6 && self.flat == 0.0 {
            self.grit = (self.grit + 1.3 * DT).min(7.0);
        } else {
            self.grit = (self.grit - 2.5 * DT).max(0.0);
        }
        if self.kit[ROPE] >= 2 {
            let short = self.egg.r + RB + 0.7;
            let to = if thr <= 0.0 { short } else { self.full_rope() };
            self.rope += (to - self.rope).clamp(-3.2 * DT, 2.4 * DT);
        }
    }

    fn egg_moves(&mut self, thr: f64) {
        let egg = self.egg;
        self.quiet = (self.quiet - DT).max(0.0);
        self.sting = (self.sting - DT).max(0.0);
        self.moth_rest = (self.moth_rest - DT).max(0.0);
        self.egg_air = if self.egg_grounded { 0.0 } else { self.egg_air + DT };
        let mut grav = egg.grav;
        if self.kit[HELP] >= 2 {
            grav *= 0.72;
        }
        self.e.vy -= G * grav * DT;

        if self.kit[HELP] >= 1 && self.moth == 0.0 && self.moth_rest == 0.0 && self.egg_air > 0.12 && self.e.vy < -4.5 {
            self.moth = 1.2;
            self.moth_rest = 9.0;
            self.say(event::MOTH, 1.0, self.e.x, self.e.y);
        }
        if self.moth > 0.0 {
            self.moth = (self.moth - DT).max(0.0);
            self.e.vy += (-1.6 - self.e.vy) * 14.0 * DT;
        }
        self.cousin = self.kit[HELP] >= 3 && thr > 0.1 && self.egg_grounded && self.e.vx < 4.0;
        if self.cousin {
            let s = self.land.slope(self.e.x).clamp(-1.0, 1.0);
            let f = 22.0 * self.im * DT / (1.0 + s * s).sqrt();
            self.e.vx += f;
            self.e.vy += f * s;
        }

        let water = self.land.water(self.e.x);
        let r = egg.r;
        // Enough grit moves the egg itself, so no hill and no egg is ever the end of the road.
        if thr > 0.2 && self.grit > 2.0 {
            let s = self.land.slope(self.e.x + 0.5 * egg.r).clamp(0.0, 1.0);
            let f = (self.grit - 2.0) * 5.0 * DT;
            self.e.vx += f;
            self.e.vy += f * s;
        }
        let under = ((water - (self.e.y - r)) / (2.0 * r)).clamp(0.0, 1.0);
        if under > 0.0 {
            let k = (2.2 * under * DT).min(1.0);
            self.e.vy += G * grav * 2.1 * under * DT - self.e.vy * 2.0 * k;
            self.e.vx -= self.e.vx * 0.35 * k;
            self.e.w -= self.e.w * k;
            if !self.egg_wet && self.e.vy < -1.0 {
                self.say(event::SPLASH, (-self.e.vy / 6.0).min(1.5), self.e.x, water);
            }
        }
        self.egg_wet = under > 0.05;

        // Gusts live on the roof. One second of whistling, then a shove towards home that only claws can hold.
        self.wind = 0.0;
        if self.land.region(self.e.x) == 5 && self.state == State::Going {
            let before = self.gust;
            self.gust = (self.gust + DT) % 5.6;
            if before < 3.2 && self.gust >= 3.2 {
                self.say(event::GUST, 1.0, self.e.x, self.e.y);
            }
            if self.gust >= 4.2 {
                self.wind = 1.0;
                let push = (15.0 * r * r * self.im).clamp(6.0, 13.0);
                if self.e.vx < 17.0 {
                    self.e.vx += push * DT;
                }
            } else if self.gust >= 3.2 {
                self.wind = 0.5;
            }
        }

        self.since_kick += DT;
        self.since_tug += DT;
        if egg.kick > 0.0 && self.state == State::Going {
            self.next_kick -= DT;
            self.tell = (1.0 - self.next_kick / 0.7).clamp(0.0, 1.0);
            if self.next_kick <= 0.0 {
                self.next_kick = self.rng.range(3.4, 6.0);
                let side = self.rng.range(-1.0, 1.0);
                self.since_kick = 0.0;
                self.e.vy += egg.kick;
                self.e.vx += side * egg.kick * 0.4;
                self.e.w += side * 3.0;
                self.say(event::KICK, egg.kick / 6.0, self.e.x, self.e.y);
            }
        }

        if self.feet > 0 {
            // A low centre of mass, plus a little stage magic so that nobody ends up on their head.
            let ground = self.land.slope(self.e.x).clamp(-1.5, 1.5) * 0.6;
            let err = sin(self.e.a - ground);
            let over = cos(self.e.a) < 0.2;
            let k = if over { 26.0 } else if self.egg_grounded { 4.0 } else { 7.0 };
            self.e.w -= (k * if over && err.abs() < 0.5 { 0.5 } else { err } + self.e.w * 1.2) * DT;
        }
    }

    fn egg_contacts(&self) -> ([Contact; 6], usize, f64, f64, f64, bool, u8) {
        let none = Contact { rx: 0.0, ry: 0.0, nx: 0.0, ny: 1.0, kn: 1.0, kt: 1.0, want: 0.0, mu: 0.0, n: 0.0, t: 0.0 };
        let mut out = [none; 6];
        let mut n = 0;
        let (mut deep, mut hit, mut foot_hit, mut hit_mat) = (0.0, 0.0, false, 0);
        let (ca, sa) = (cos(self.e.a), sin(self.e.a));
        let ride = self.kit[RIDE];
        let pad = self.kit[PAD];
        let mut push = (0.0, 0.0);
        for i in 0..self.feet + PROBES {
            let foot = i < self.feet;
            let (lx, ly, rad) = if foot {
                let side = [1.0, -1.0, 0.0][i];
                (side * self.foot_x, self.foot_y, self.foot_r)
            } else {
                let p = self.shape[i - self.feet];
                (p.0, p.1, 0.0)
            };
            let (mut rx, mut ry) = (ca * lx - sa * ly, sa * lx + ca * ly);
            let px = self.e.x + rx;
            let s = self.land.slope(px);
            let inv = 1.0 / (1.0 + s * s).sqrt();
            let (nx, ny) = (-s * inv, inv);
            rx -= nx * rad;
            ry -= ny * rad;
            let (wx, wy) = (self.e.x + rx, self.e.y + ry);
            let pen = (self.land.at(wx) - wy) * ny;
            if pen <= 0.0 || n == 6 {
                continue;
            }
            let mat = self.land.mat(wx);
            let vx = self.e.vx - self.e.w * ry;
            let vy = self.e.vy + self.e.w * rx;
            let vn = vx * nx + vy * ny;
            let mut bounce = self.egg.bounce.max([0.0, 0.05, 0.42, 0.42][pad as usize]);
            if foot {
                bounce = if ride == 3 { 0.05 } else { 0.12 };
            }
            if mat == CAP {
                bounce = 0.95;
            }
            let mut want = if vn < -1.2 { -bounce * vn } else { 0.0 };
            if mat == CAP && vn < -1.2 {
                want = want.clamp(4.5, 6.0);
            }
            let slick = match mat {
                ICE => 0.12,
                TIN => 0.8,
                STONE => 0.9,
                _ => 1.0,
            };
            let mu = slick
                * if foot {
                    [0.0, 0.16, 0.015, 0.01][ride as usize]
                } else if pad == 1 {
                    0.9
                } else {
                    0.6
                };
            let rn = rx * ny - ry * nx;
            let rt = rx * -nx - ry * ny;
            out[n] = Contact {
                rx,
                ry,
                nx,
                ny,
                kn: 1.0 / (self.im + self.ii * rn * rn),
                kt: 1.0 / (self.im + self.ii * rt * rt),
                want,
                mu,
                n: 0.0,
                t: 0.0,
            };
            n += 1;
            if hit_mat != THORN && (-vn > hit || mat == THORN) {
                hit = -vn;
                foot_hit = foot;
                hit_mat = mat;
            }
            if pen > deep {
                deep = pen;
                push = (nx * pen, ny * pen);
            }
        }
        (out, n, push.0, push.1, hit, foot_hit, hit_mat)
    }

    fn solve(&mut self, thr: f64) {
        let (mut cs, n, push_x, push_y, hit, foot_hit, hit_mat) = self.egg_contacts();
        self.egg_grounded = n > 0;
        if hit > 0.0 || (n > 0 && hit_mat == THORN) {
            self.land_egg(hit, foot_hit, hit_mat);
            if self.state == State::Broken {
                return;
            }
        }

        // Beetle against the ground: the deepest of three points on its belly.
        let mut b_pen = -1.0;
        let (mut bnx, mut bny) = (0.0, 1.0);
        for k in [-0.7, 0.0, 0.7] {
            let dx = k * RB;
            let low = (RB * RB - dx * dx).sqrt();
            let s = self.land.slope(self.b.x + dx);
            let inv = 1.0 / (1.0 + s * s).sqrt();
            let pen = (self.land.at(self.b.x + dx) - (self.b.y - low)) * inv;
            if pen > b_pen {
                b_pen = pen;
                bnx = -s * inv;
                bny = inv;
            }
        }
        let b_touch = b_pen > -0.02;
        let b_mat = self.land.mat(self.b.x);
        if b_touch && !self.grounded && self.b.vy < -3.0 {
            self.say(event::LAND, (-self.b.vy / 10.0).min(1.5), self.b.x, self.b.y - RB);
        }
        let mut b_want = 0.0;
        if b_touch && b_mat == CAP {
            let vn = self.b.vx * bnx + self.b.vy * bny;
            if vn < -4.0 {
                b_want = (-vn * 0.9).min(8.5);
                self.say(event::BOING, 0.6, self.b.x, self.b.y);
            }
        }
        self.grounded = b_touch;

        let boots = self.kit[LEGS] >= 1;
        let thighs = self.kit[LEGS] >= 3;
        let grip = match b_mat {
            ICE => {
                if boots {
                    0.8
                } else {
                    0.42
                }
            }
            _ => 1.0,
        };
        let top = 7.6 / (1.0 + 0.045 * self.egg.mass) * if thighs { 1.18 } else { 1.0 } * [1.0, 1.08, 1.18, 1.26][self.kit[RIDE] as usize] * (1.0 + 0.05 * self.chain.min(5) as f64);
        let dig = thr < -0.05 && (self.b.vx > 0.8 || self.e.vx > 0.8);
        let (belt, mut force) = if self.flat > 0.0 {
            (0.0, 6.0)
        } else if dig {
            (0.0, 52.0)
        } else if thr.abs() < 0.05 {
            (0.0, 20.0)
        } else {
            (self.pace * if thr < 0.0 { 4.5 } else { top }, 38.0)
        };
        force *= grip * self.strength * if thighs { 1.35 } else { 1.0 } * if boots { 1.12 } else { 1.0 };
        force *= 1.0 + self.grit;
        let max_t = force * DT;
        // Pulling never slows anything down: on a slope the egg sets the speed until somebody digs in.
        let hold_t = if belt > 0.0 { max_t * 0.12 } else { max_t };

        // The rope only pulls.
        let (hx, hy) = self.hitch();
        let (dx, dy) = (self.b.x - self.e.x - hx, self.b.y - self.e.y - hy);
        let dist = (dx * dx + dy * dy).sqrt().max(1e-6);
        let (ux, uy) = (dx / dist, dy / dist);
        let over = dist - self.rope;
        let ru = hx * uy - hy * ux;
        let k_rope = 1.0 + self.im + self.ii * ru * ru;
        let (stiff, damp) = if self.kit[ROPE] == 0 {
            (1400.0, 30.0)
        } else if over > 0.9 * self.rope {
            (900.0, 20.0)
        } else {
            (46.0, 2.2)
        };
        let gamma = 1.0 / (DT * (damp + DT * stiff));
        let bias = over * DT * stiff * gamma;
        let mut pull = 0.0;

        // Beetle against egg.
        let (ox, oy) = self.world(0.0, self.lift);
        let (gx, gy) = (self.b.x - self.e.x - ox, self.b.y - self.e.y - oy);
        let gap = (gx * gx + gy * gy).sqrt().max(1e-6);
        let (mx, my) = (gx / gap, gy / gap);
        let (ca, sa) = (cos(self.e.a), sin(self.e.a));
        let (qx, qy) = (ca * mx + sa * my, -sa * mx + ca * my);
        let long = self.egg.long;
        let reach = self.egg.r / ((qx / long) * (qx / long) + qy * qy).sqrt();
        let overlap = reach + RB * 0.85 - gap;
        let mut touch = overlap > 0.0;
        if !touch && self.flat == 0.0 {
            self.ghost = false;
        }
        if touch && !self.ghost {
            let closing = -((self.b.vx - self.e.vx) * mx + (self.b.vy - self.e.vy) * my);
            // Run over: a fast egg wins, and the beetle is flat for a moment.
            if closing > 5.2 && (self.e.vx * mx + self.e.vy * my) > 3.0 && self.b.y < self.e.y + oy + 0.6 * self.egg.r {
                self.ghost = true;
                self.flat = 0.75;
                self.say(event::BONK, (closing / 9.0).min(1.5), self.b.x, self.b.y);
            }
        }
        touch &= !self.ghost;
        let mut shove = 0.0;

        let (mut bn, mut bt) = (0.0, 0.0);
        for _ in 0..10 {
            // rope
            let vr = (self.b.vx - self.e.vx + self.e.w * hy) * ux + (self.b.vy - self.e.vy - self.e.w * hx) * uy;
            if over > 0.0 {
                let old = pull;
                pull = (old - (vr + bias + gamma * old) / (k_rope + gamma)).min(0.0);
                let d = pull - old;
                self.b.vx += d * ux;
                self.b.vy += d * uy;
                self.e.vx -= d * ux * self.im;
                self.e.vy -= d * uy * self.im;
                self.e.w -= d * ru * self.ii;
            }
            // beetle and egg
            if touch {
                let v = (self.b.vx - self.e.vx) * mx + (self.b.vy - self.e.vy) * my;
                let old = shove;
                shove = (old - (v - 2.0 * overlap.min(0.5)) / (1.0 + self.im)).max(0.0);
                let d = shove - old;
                self.b.vx += d * mx;
                self.b.vy += d * my;
                self.e.vx -= d * mx * self.im;
                self.e.vy -= d * my * self.im;
            }
            // egg and ground
            for c in cs[..n].iter_mut() {
                let vx = self.e.vx - self.e.w * c.ry;
                let vy = self.e.vy + self.e.w * c.rx;
                let vn = vx * c.nx + vy * c.ny;
                let old = c.n;
                c.n = (old - (vn - c.want) * c.kn).max(0.0);
                self.push_egg(c.nx * (c.n - old), c.ny * (c.n - old), c.rx, c.ry);
                let vx = self.e.vx - self.e.w * c.ry;
                let vy = self.e.vy + self.e.w * c.rx;
                let vt = vx * c.ny - vy * c.nx;
                let old = c.t;
                c.t = (old - vt * c.kt).clamp(-c.mu * c.n, c.mu * c.n);
                self.push_egg(c.ny * (c.t - old), -c.nx * (c.t - old), c.rx, c.ry);
            }
            // beetle and ground
            if b_touch {
                let v = self.b.vx * bnx + self.b.vy * bny;
                let old = bn;
                bn = (old - (v - b_want)).max(0.0);
                self.b.vx += (bn - old) * bnx;
                self.b.vy += (bn - old) * bny;
                let v = self.b.vx * bny - self.b.vy * bnx;
                let old = bt;
                bt = (old - (v - belt)).clamp(-hold_t, max_t);
                self.b.vx += (bt - old) * bny;
                self.b.vy -= (bt - old) * bnx;
            }
        }
        self.tension = -pull / DT;
        if n > 0 && self.feet == 0 {
            self.e.w *= 1.0 - 0.35 * DT;
        }
        self.e.w = self.e.w.clamp(-14.0, 14.0);
        // Air control, enough to feel alive.
        if !b_touch && !self.wet && self.flat == 0.0 {
            self.b.vx += (self.pace * top - self.b.vx) * 0.8 * DT;
        }

        self.b.x += self.b.vx * DT;
        self.b.y += self.b.vy * DT;
        self.e.x += self.e.vx * DT;
        self.e.y += self.e.vy * DT;
        self.e.a += self.e.w * DT;
        if b_pen > 0.0 {
            self.b.x += bnx * b_pen * 0.4;
            self.b.y += bny * b_pen * 0.4;
        }
        self.e.x += push_x * 0.35;
        self.e.y += push_y * 0.35;
        // Never through the floor, never off the left edge.
        let floor = self.land.at(self.b.x) + RB * 0.6;
        if self.b.y < floor {
            self.b.y = floor;
            self.b.vy = self.b.vy.max(0.0);
        }
        let floor = self.land.at(self.e.x) + self.egg.r * 0.4;
        if self.e.y < floor {
            self.e.y = floor;
            self.e.vy = self.e.vy.max(0.0);
        }
        for b in [&mut self.b, &mut self.e] {
            if b.x < 2.0 {
                b.x = 2.0;
                b.vx = b.vx.max(0.0);
            }
        }
    }

    fn push_egg(&mut self, px: f64, py: f64, rx: f64, ry: f64) {
        self.e.vx += px * self.im;
        self.e.vy += py * self.im;
        self.e.w += (rx * py - ry * px) * self.ii;
    }

    fn land_egg(&mut self, hit: f64, foot: bool, mat: u8) {
        if mat == THORN && self.sting == 0.0 && self.state == State::Going {
            self.sting = 0.5;
            // Thistles get through bouncy shells too; only the last egg is thick enough to matter.
            let prickly = if self.egg.thin < 0.5 { self.egg.thin } else { self.egg.thin.clamp(0.88, 1.0) };
            // Ouch: it jumps, so a slow egg is not pricked again and again.
            self.e.vy = self.e.vy.max(4.2);
            self.e.vx = self.e.vx.max(4.0);
            self.say(event::PRICK, 1.0, self.e.x, self.e.y);
            self.hurt(31.0 * if foot { 0.8 } else { 1.0 } * prickly / self.tough, if self.sign_here() == RUN { cause::RAMP } else { cause::THISTLES });
            return;
        }
        if hit < 1.6 || self.quiet > 0.0 {
            return;
        }
        self.quiet = 0.09;
        let (x, y) = (self.e.x, self.land.at(self.e.x));
        if mat == CAP {
            self.say(event::BOING, (hit / 8.0).min(1.5), x, y);
            return;
        }
        self.say(event::THUD, (hit / 9.0).min(1.6), x, y);
        if self.state != State::Going {
            return;
        }
        let ride = self.kit[RIDE] as usize;
        let pad = self.kit[PAD] as usize;
        let hard = match mat {
            STONE => 1.42,
            TIN => 0.7,
            _ => 0.85,
        };
        let soft = if foot { [1.0, 0.85, 0.8, 0.65][ride] } else { [1.0, 0.85, 0.8, 0.75][pad] };
        // The rope lets a hopped egg down gently, and keeping time makes it gentler still.
        let held = if self.since_tug < 1.3 { self.held } else { 0.0 };
        let mut dmg = (hit - held - 5.6).max(0.0) * 9.5 * hard * soft * self.egg.thin / self.tough;
        if dmg <= 0.0 {
            return;
        }
        if pad == 3 && !self.airbag_used && (dmg > 26.0 || dmg >= self.hp) {
            self.airbag_used = true;
            dmg = 0.0;
            self.e.vy = 9.0;
            self.say(event::AIRBAG, 1.0, x, y);
        }
        let why = if self.wind == 1.0 {
            cause::GUST
        } else if mat == STONE && self.land.region(self.e.x) == 3 {
            cause::WAFER
        } else if self.since_kick < 0.9 {
            cause::KICK
        } else if self.sign_here() == DIG {
            cause::LEDGE
        } else {
            cause::LANDING
        };
        self.hurt(dmg, why);
    }

    /// The sign that is about this bit of road, 0 if there is none.
    fn sign_here(&self) -> u8 {
        let x = self.e.x;
        self.land.marks.iter().find(|m| x > m.x - 0.5 && x < m.x + m.len + 3.0).map_or(0, |m| m.kind)
    }
    /// How far the load sticks out in front.
    fn nose(&self) -> f64 {
        if self.feet > 0 { self.foot_x } else { 0.2 }
    }

    /// Crumbs for getting past a sign without a scratch, more for doing it fast.
    fn signs(&mut self) {
        let x = self.e.x;
        for i in self.signs_done..self.land.marks.len() {
            let m = self.land.marks[i];
            if x < m.x - 0.8 {
                break;
            }
            let lost: f64 = self.hurts.iter().sum();
            match self.passing[i] {
                None => self.passing[i] = Some((lost, self.e.vx)),
                Some((before, v)) if x > m.x + m.len + 3.0 && self.egg_grounded => {
                    self.signs_done = i + 1;
                    if lost == before {
                        let bold = match m.kind {
                            HOP => v > 8.0,
                            DIG => v > 6.5,
                            _ => true,
                        };
                        let worth = if bold { 3 } else { 1 };
                        self.crumbs += worth;
                        self.say(event::CLEAR, worth as f64, self.e.x, self.e.y);
                    }
                }
                _ => {}
            }
        }
    }

    fn hurt(&mut self, dmg: f64, why: usize) {
        // Small knocks do not count, so every crack is one that could be seen coming.
        if dmg < 3.0 {
            return;
        }
        self.hurts[why] += dmg.min(self.hp);
        self.last_hurt = why;
        self.hp -= dmg;
        if self.hp <= 0.0 {
            self.hp = 0.0;
            self.state = State::Broken;
            self.say(event::BREAK, 1.0, self.e.x, self.e.y);
        } else {
            self.say(event::CRACK, dmg / 25.0, self.e.x, self.e.y);
        }
    }

    fn collect(&mut self) {
        let lo = self.b.x.min(self.e.x) - 3.0;
        let hi = self.b.x.max(self.e.x) + 3.0;
        for i in 0..self.land.crumbs.len() {
            let c = self.land.crumbs[i];
            if c.taken || c.x < lo || c.x > hi {
                continue;
            }
            let near = |b: &Body, r: f64| (b.x - c.x) * (b.x - c.x) + (b.y - c.y) * (b.y - c.y) < r * r;
            if near(&self.b, RB + 0.55) || near(&self.e, self.egg.r + 0.35) {
                self.land.crumbs[i].taken = true;
                if c.kind == 1 {
                    self.hp = (self.hp + 35.0).min(100.0);
                    self.say(event::PLASTER, 1.0, c.x, c.y);
                } else {
                    self.crumbs += 1;
                    self.say(event::CRUMB, 1.0, c.x, c.y);
                }
            }
        }
    }
}
