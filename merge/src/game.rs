//! One crossing: a fixed list of passengers, three splashes allowed, coins for every merge.

use crate::math::Rng;
use crate::world::{Event, World, KINDS, RADIUS};

pub const PASSENGERS: usize = 100;
pub const LIVES: u32 = 3;
pub const DROP_Y: f32 = 10.8;
pub const REACH: f32 = 4.4;
/// Frames between two drops.
pub const PAUSE: u32 = 32;
const CHAIN_FRAMES: u32 = 60;
/// An aim this far out is not an aim: the ferryman jumps on the rim and the boat heaves over.
pub const HEAVE_AT: i32 = 400;
const HEAVE_FRAMES: u32 = 50;
/// Passengers to board before he has the breath for another heave, and how many he can save up.
pub const BREATH: u32 = 6;
pub const BREATHS: u32 = 3;
/// Merges this soon after a heave are its doing.
const SWEEP_FRAMES: u32 = 110;
/// Only a sweep of ghosts at least this big gives the breath back.
const REFUND_FROM: u8 = 3;
pub const SWEPT_PAYS: u32 = 3;
/// Coins for a merge, by what the pair was.
pub const FARE: [u32; KINDS] = [1, 2, 4, 7, 12, 20, 35, 60, 100, 250];

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum State {
    Sailing,
    Arrived,
    Sunk,
}

#[derive(Clone)]
pub struct Game {
    pub world: World,
    pub list: Vec<u8>,
    pub dropped: usize,
    pub frame: u32,
    pub wait: u32,
    pub coins: u32,
    pub tip: u32,
    pub lost: u32,
    pub chain: u32,
    chain_left: u32,
    pub best_chain: u32,
    pub biggest: u8,
    pub merges: u32,
    /// Merges brought about by a heave.
    pub swept: u32,
    /// Heaves he has breath for, counted in passengers: one costs `BREATH`.
    pub breath: u32,
    heave_left: u32,
    owed: bool,
    sweep_left: u32,
    /// What each merge among `events` paid, which link of the chain it was, and whether it was swept.
    pub pays: Vec<(u32, u32, bool)>,
    chain_swept: bool,
    pub heaves: u32,
    pub state: State,
    /// One entry per ten passengers: how many fell in meanwhile.
    pub splashes: [u8; PASSENGERS / 10],
    pub events: Vec<Event>,
    ending: u32,
}

/// Who boards. The first ones are small, and every ten contain the same mix, so luck is mild.
fn manifest(seed: u64) -> Vec<u8> {
    let mut rng = Rng::new(seed);
    let mut out = Vec::with_capacity(PASSENGERS);
    while out.len() < PASSENGERS {
        let mut ten: [u8; 10] = match out.len() / 10 {
            0..=1 => [0, 0, 1, 1, 1, 2, 2, 2, 3, 3],
            2 => [0, 0, 0, 1, 1, 1, 2, 2, 3, 3],
            3..=5 => [1, 1, 1, 1, 2, 2, 3, 3, 4, 4],
            _ => [1, 1, 1, 1, 2, 2, 3, 4, 4, 5],
        };
        for i in (1..10).rev() {
            ten.swap(i, rng.below(i as u32 + 1) as usize);
        }
        out.extend(ten);
    }
    out
}

impl Game {
    pub fn new(seed: u64, leans: bool) -> Self {
        // Aunt Sprout was early. She sits to one side, so the boat leans from the start.
        let mut world = World::new(leans);
        world.seat(4, if Rng::new(!seed).below(2) == 0 { -2.4 } else { 2.4 });
        Game {
            world, list: manifest(seed), dropped: 0, frame: 0, wait: 0, coins: 0, tip: 0,
            lost: 0, chain: 0, chain_left: 0, best_chain: 0, biggest: 4, merges: 0, swept: 0, breath: BREATH, heave_left: 0, owed: false, sweep_left: 0, pays: Vec::new(), chain_swept: false, heaves: 0, state: State::Sailing,
            splashes: [0; PASSENGERS / 10], events: Vec::new(), ending: 0,
        }
    }

    pub fn ready(&self) -> bool {
        self.state == State::Sailing && self.wait == 0 && self.dropped < PASSENGERS
    }

    pub fn can_heave(&self) -> bool {
        self.breath >= BREATH && self.heave_left == 0 && self.state == State::Sailing && self.dropped < PASSENGERS
    }

    /// How far to either side this passenger can be let go.
    pub fn reach(kind: u8) -> f32 {
        REACH - RADIUS[kind as usize] * 0.5
    }

    /// Moves the ferryman's arm. Same units as `drop`.
    pub fn aim(&mut self, at: i32) {
        if at.abs() >= HEAVE_AT {
            if self.can_heave() {
                self.breath -= BREATH;
                self.heaves += 1;
                self.owed = true;
                self.heave_left = HEAVE_FRAMES;
                self.sweep_left = SWEEP_FRAMES;
                self.chain = 0;
                self.world.heave = at.signum() as f32;
                self.world.quiet = 0;
            }
            return;
        }
        let hold = (at as f32 / 64.0).clamp(-REACH, REACH);
        if hold != self.world.hold {
            self.world.hold = hold;
            self.world.quiet = 0;
        }
    }

    /// `at` is in 1/64 of a unit, so that a saved game replays exactly.
    pub fn drop(&mut self, at: i32) -> bool {
        if !self.ready() {
            return false;
        }
        let kind = self.list[self.dropped];
        let reach = Self::reach(kind);
        self.world.add(kind, (at as f32 / 64.0).clamp(-reach, reach), DROP_Y);
        // A chain is one reaction. Dropping again before it is over cuts it short.
        self.chain = 0;
        self.chain_swept = false;
        self.sweep_left = 0;
        self.breath = (self.breath + 1).min(BREATHS * BREATH);
        self.aim(at);
        self.dropped += 1;
        self.biggest = self.biggest.max(kind);
        self.wait = PAUSE;
        true
    }

    /// True when nothing will change until the next drop.
    pub fn idle(&self) -> bool {
        self.state != State::Sailing || (self.ready() && self.chain_left == 0 && self.heave_left == 0 && self.world.still())
    }

    pub fn step(&mut self) {
        self.events.clear();
        self.pays.clear();
        if self.idle() {
            return;
        }
        self.frame += 1;
        self.wait = self.wait.saturating_sub(1);
        self.chain_left = self.chain_left.saturating_sub(1);
        if self.chain_left == 0 {
            self.chain = 0;
        }
        self.sweep_left = self.sweep_left.saturating_sub(1);
        self.heave_left = self.heave_left.saturating_sub(1);
        if self.heave_left == 0 {
            self.world.heave = 0.0;
        }
        let mut events = std::mem::take(&mut self.events);
        self.world.step(&mut events);
        for e in &events {
            match *e {
                Event::Merge { kind, .. } => {
                    // The ferryman's leap brought them together. The rest of the chain counts too.
                    let swept = self.sweep_left > 0 || (self.chain > 0 && self.chain_swept);
                    self.chain_swept = swept;
                    self.swept += swept as u32;
                    if self.sweep_left > 0 && self.owed && kind >= REFUND_FROM {
                        // A heave that worked well costs nothing.
                        self.owed = false;
                        self.breath = (self.breath + BREATH).min(BREATHS * BREATH);
                    }
                    self.chain += 1;
                    self.chain_left = CHAIN_FRAMES;
                    self.best_chain = self.best_chain.max(self.chain);
                    self.merges += 1;
                    let pay = FARE[kind as usize] * (1 + self.chain) / 2 * if swept { SWEPT_PAYS } else { 1 };
                    self.pays.push((pay, self.chain, swept));
                    self.coins += pay;
                    self.biggest = self.biggest.max((kind + 1).min(KINDS as u8 - 1));
                }
                Event::Overboard { .. } => {
                    self.lost += 1;
                    let ten = (self.dropped.max(1) - 1) / 10;
                    self.splashes[ten] = self.splashes[ten].saturating_add(1);
                }
                Event::Land { .. } => {}
            }
        }
        self.events = events;
        if self.lost >= LIVES {
            self.state = State::Sunk;
        } else if self.dropped == PASSENGERS {
            self.ending += 1;
            // Land once everything is calm, or after ten seconds at the most.
            if self.ending > 90 && (self.world.still() || self.ending > 600) {
                self.state = State::Arrived;
                // Everybody still aboard pays for the trip, big ones a lot.
                self.tip = self.world.bodies.iter().map(|b| 2 * FARE[b.kind as usize]).sum::<u32>() + 100 * (LIVES - self.lost);
                self.coins += self.tip;
            }
        }
    }

    /// A number that differs if any bit of the scene differs.
    pub fn digest(&self) -> u32 {
        let mut h = 0x811c_9dc5u32;
        let mut eat = |v: u32| h = (h ^ v).wrapping_mul(0x0100_0193).rotate_left(5);
        eat(self.frame);
        eat(self.coins);
        eat(self.world.lean.to_bits());
        for b in &self.world.bodies {
            for v in [b.x, b.y, b.vx, b.vy, b.angle] {
                eat(v.to_bits());
            }
        }
        h
    }
}
