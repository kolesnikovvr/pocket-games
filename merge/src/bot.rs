//! Players for measuring the game: careless, sensible and one that looks ahead.

use crate::game::{BREATH, Game, State, HEAVE_AT, REACH};
use crate::math::Rng;
use crate::world::RADIUS;

#[derive(Clone, Copy, PartialEq)]
pub enum Who {
    Random,
    Middle,
    Sensible,
    /// Sensible, but blind to the balance of the boat.
    Blind,
    /// Tries every drop in its head, about a second and a half ahead.
    Ahead,
    /// The same, and may first rock the boat to one side.
    Rocker,
    /// Sensible, and heaves when it sees two equal ghosts with a free run between them.
    Heaver,
    /// Sensible, but knows beforehand whether a heave would help.
    Seer,
    /// Heaves left and right before every drop and lets go in the middle.
    Shaker,
    /// Sensible drops, but heaves left and right without looking.
    Jolter,
}

/// Decides where to lean first and where to let the next ghost go, in 1/64 units.
pub fn choose(who: Who, g: &Game, rng: &mut Rng) -> (i32, i32) {
    let kind = g.list[g.dropped];
    let reach = Game::reach(kind);
    let same = |x: i32| (x, x);
    match who {
        Who::Random => same(((rng.below(1001) as f32 / 500.0 - 1.0) * reach * 64.0) as i32),
        Who::Middle | Who::Shaker => (0, 0),
        Who::Sensible | Who::Heaver | Who::Seer | Who::Jolter => same(sensible(g, kind, reach, rng, 14.0)),
        Who::Blind => same(sensible(g, kind, reach, rng, 0.0)),
        Who::Ahead | Who::Rocker => {
            let side = (REACH * 64.0) as i32;
            let mut best = (f32::MIN, (0, 0));
            for i in 0..9 {
                let at = ((i as f32 / 4.0 - 1.0) * reach * 64.0) as i32;
                for first in [at, -side, side] {
                    if first != at && who == Who::Ahead {
                        continue;
                    }
                    let mut t = g.clone();
                    let mut left = 120;
                    lean_then_drop(&mut t, first, at, || left -= 1);
                    for _ in 0..left {
                        t.step();
                    }
                    let v = worth(&t);
                    if v > best.0 {
                        best = (v, (first, at));
                    }
                }
            }
            best.1
        }
    }
}

const LEAN_FRAMES: u32 = 45;

fn lean_then_drop(g: &mut Game, first: i32, at: i32, mut tick: impl FnMut()) {
    if first != at {
        g.aim(first);
        for _ in 0..LEAN_FRAMES {
            g.step();
            tick();
        }
    }
    g.drop(at);
}

fn worth(g: &Game) -> f32 {
    let mut v = g.coins as f32 - g.lost as f32 * 150.0 - g.world.lean.abs() * 30.0;
    if g.state == State::Sunk {
        v -= 1000.0;
    }
    let b = &g.world.bodies;
    v -= b.len() as f32 * 3.0;
    for (i, p) in b.iter().enumerate() {
        v -= (p.y - 3.5).max(0.0) * 4.0;
        for q in &b[i + 1..] {
            let d = ((p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y)).sqrt() - p.r - q.r;
            if d < 0.6 && p.kind.abs_diff(q.kind) <= 1 {
                v += 2.0;
            }
        }
    }
    v
}

/// What a person does at a glance: hit an equal one if it can be reached, else help the balance.
fn sensible(g: &Game, kind: u8, reach: f32, rng: &mut Rng, balance: f32) -> i32 {
    let r = RADIUS[kind as usize];
    let seen: Vec<_> = g.world.bodies.iter().map(|b| (g.world.to_world(b.x, b.y), b.r, b.kind)).collect();
    let (mut mass, mut moment) = (4.0, 0.0);
    for b in &g.world.bodies {
        mass += b.mass();
        moment += b.mass() * b.x;
    }
    let m = r * r.sqrt();
    let mut best = (f32::MIN, 0.0);
    for i in 0..25 {
        let x = (i as f32 / 12.0 - 1.0) * reach;
        // The first thing a straight fall meets.
        let mut hit: Option<(f32, u8)> = None;
        for &((bx, by), br, bk) in &seen {
            let d = (bx - x).abs();
            if d < br + r {
                let y = by + ((br + r) * (br + r) - d * d).sqrt();
                if hit.map_or(true, |h| y > h.0) {
                    hit = Some((y, bk));
                }
            }
        }
        let (y, k) = hit.unwrap_or((r, 99));
        let mut v = -y * 2.2 - ((moment + m * x) / (mass + m)).abs() * balance;
        if k == kind {
            v += 22.0;
        } else if k == kind + 1 {
            v += 4.0;
        }
        v += rng.below(100) as f32 / 50.0;
        if v > best.0 {
            best = (v, x);
        }
    }
    // Hands are not exact.
    ((best.1 + (rng.below(100) as f32 / 100.0 - 0.5) * 0.3) * 64.0) as i32
}

/// Would leaning to one side roll two equal ghosts together? What a player can see at a glance.
fn glance(g: &Game) -> i32 {
    let b = &g.world.bodies;
    let mut score = [0.0f32; 2];
    for (side, v) in [(-1.0f32, 0usize), (1.0, 1)] {
        for (i, p) in b.iter().enumerate() {
            // Somebody sitting high at the rim we would lean to.
            if p.x * side + p.r > 3.9 && p.y > 5.0 {
                score[v] -= 6.0;
            }
            for q in &b[i + 1..] {
                if p.kind != q.kind {
                    continue;
                }
                let (dx, dy) = (q.x - p.x, q.y - p.y);
                let d = (dx * dx + dy * dy).sqrt();
                let free = b.iter().all(|o| {
                    if o.id == p.id || o.id == q.id {
                        return true;
                    }
                    let along = ((o.x - p.x) * dx + (o.y - p.y) * dy) / (d * d);
                    let off = ((o.x - p.x) * dy - (o.y - p.y) * dx).abs() / d;
                    !(0.0..1.0).contains(&along) || off > o.r * 0.6 + p.r * 0.4
                });
                // The higher one has to roll down towards the other.
                let up = if p.y > q.y { p } else { q };
                let to = if p.y > q.y { q } else { p };
                let toward = (to.x - up.x) * side > 0.0 || (up.y - to.y) < 0.3;
                if free && toward && d - p.r - q.r < 2.5 {
                    score[v] += 1.0 + p.kind as f32;
                }
            }
        }
    }
    // With little breath left, only for something worth it.
    let least = if g.breath >= 2 * BREATH { 0.5 } else { 3.0 };
    if score[0].max(score[1]) < least { 0 } else if score[0] > score[1] { -1 } else { 1 }
}

fn foresee(g: &Game) -> i32 {
    let mut best = (f32::MIN, 0);
    for side in [0, -1, 1] {
        let mut t = g.clone();
        if side != 0 {
            t.aim(side * HEAVE_AT);
        }
        for _ in 0..130 {
            t.step();
        }
        let v = worth(&t);
        if v > best.0 + 1.0 {
            best = (v, side);
        }
    }
    best.1
}

/// Plays one crossing. `hurry` drops as soon as allowed, otherwise the player waits for calm.
pub fn play(who: Who, seed: u64, leans: bool, think: u32) -> Game {
    let mut g = Game::new(seed, leans);
    let mut rng = Rng::new(seed ^ 77);
    let mut since = 0;
    while g.state == State::Sailing {
        since += 1;
        if g.ready() && (since >= think || g.idle()) {
            let side = match who {
                Who::Heaver => glance(&g),
                Who::Seer => foresee(&g),
                Who::Shaker | Who::Jolter => if g.dropped % 2 == 0 { 1 } else { -1 },
                _ => 0,
            };
            if side != 0 && g.can_heave() {
                g.aim(side * HEAVE_AT);
                for _ in 0..130 {
                    g.step();
                }
                if !g.ready() {
                    continue;
                }
            }
            let (mut first, mut at) = choose(who, &g, &mut rng);
            if matches!(who, Who::Sensible | Who::Blind | Who::Heaver | Who::Seer | Who::Jolter) {
                // Holds the ghost there, lets the boat answer, and looks again.
                for _ in 0..2 {
                    g.aim(at);
                    for _ in 0..25 {
                        g.step();
                    }
                    (first, at) = choose(who, &g, &mut rng);
                }
            }
            lean_then_drop(&mut g, first, at, || ());
            since = 0;
        }
        g.step();
    }
    g
}
