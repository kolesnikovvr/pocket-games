//! Circles in a hull. Everything is simulated in the boat's own frame, so the walls never move
//! and leaning is only a change in the direction of gravity. That is what keeps stacks quiet.
//!
//! The solver is the small-step kind: a few substeps per frame, one soft pass that removes
//! overlap and one stiff pass that removes the speed the first one added.

use crate::math::{cos, sin, turn};

pub const KINDS: usize = 10;
pub const RADIUS: [f32; KINDS] = [0.40, 0.51, 0.64, 0.79, 0.96, 1.15, 1.37, 1.62, 1.90, 2.22];
pub const HULL: [(f32, f32); 6] =
    [(-5.1, 5.8), (-4.3, 1.3), (-3.0, 0.0), (3.0, 0.0), (4.3, 1.3), (5.1, 5.8)];
pub const HULL_THICK: f32 = 0.14;
/// Height of the river above the inside of the keel.
pub const WATER: f32 = 1.0;

const DT: f32 = 1.0 / 60.0;
const SUBSTEPS: usize = 6;
const H: f32 = DT / SUBSTEPS as f32;
const GRAVITY: f32 = 30.0;
const TOP_SPEED: f32 = 24.0;
const FRICTION: f32 = 0.35;
const ROLLING: f32 = 0.05;
const PUSH: f32 = 4.0;
const GROW_FRAMES: u32 = 10;
/// A ghost this young does not merge, so a chain reaction can be seen and heard link by link.
const MERGE_AGE: u32 = 11;
const LEAN: f32 = 0.3;
/// How quickly the boat rocks, how soon it calms down, and what a landing adds.
const SWAY: f32 = 4.0;
const CALM: f32 = 0.3;
const THUMP: f32 = 0.012;
/// A heave: how far it adds, how fast it comes, and how little grip is left meanwhile.
const HEAVE_LEAN: f32 = 0.30;
const HEAVE_SWAY: f32 = 7.0;
const HEAVE_FRICTION: f32 = 0.05;
const LEAN_MAX: f32 = 0.36;
/// The empty boat's own steadiness, in the same unit as ghosts' mass.
const BALLAST: f32 = 4.0;
const FERRYMAN: f32 = 1.0;

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Body {
    pub id: u32,
    pub kind: u8,
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub angle: f32,
    pub spin: f32,
    pub r: f32,
    from: f32,
    pub age: u32,
    pub landed: bool,
    inv_m: f32,
    inv_i: f32,
}

impl Body {
    fn weigh(&mut self) {
        let m = self.r * self.r.sqrt();
        self.inv_m = 1.0 / m;
        self.inv_i = 2.0 / (m * self.r * self.r);
    }
    pub fn mass(&self) -> f32 {
        1.0 / self.inv_m
    }
}

#[derive(Clone, Copy)]
struct Contact {
    key: u64,
    a: usize,
    b: usize, // past the bodies: a hull segment
    nx: f32,
    ny: f32,
    gap: f32,
    normal: f32,
    tangent: f32,
    roll: f32,
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Event {
    Land { x: f32, y: f32, kind: u8, speed: f32 },
    /// `kind` is what the pair was; KINDS - 1 means that both left for good.
    Merge { x: f32, y: f32, kind: u8 },
    Overboard { x: f32, y: f32, kind: u8 },
}

#[derive(Clone)]
pub struct World {
    pub bodies: Vec<Body>,
    contacts: Vec<Contact>,
    /// Bodies were removed since the contacts were found, so their indices are off.
    shuffled: bool,
    pub lean: f32,
    pub lean_v: f32,
    /// The furthest the boat has leaned so far.
    pub worst_lean: f32,
    pub leans: bool,
    /// Where the ferryman holds the next passenger. He stands in the boat, so it leans with him.
    pub hold: f32,
    /// -1 or 1 while the ferryman throws his whole weight on that rim.
    pub heave: f32,
    pub quiet: u32,
    pub next_id: u32,
}

const WALL: usize = 1 << 20;

impl World {
    pub fn new(leans: bool) -> Self {
        World { bodies: Vec::new(), contacts: Vec::new(), shuffled: false, lean: 0.0, lean_v: 0.0, worst_lean: 0.0, leans, hold: 0.0, heave: 0.0, quiet: 0, next_id: 1 }
    }

    pub fn to_world(&self, x: f32, y: f32) -> (f32, f32) {
        turn(x, y, sin(self.lean), cos(self.lean))
    }

    /// Adds a ghost at a point given in the world's frame.
    pub fn add(&mut self, kind: u8, wx: f32, wy: f32) {
        let (s, c) = (sin(self.lean), cos(self.lean));
        // No hand is so steady that ghosts stand on each other's heads.
        let wobble = (self.next_id.wrapping_mul(2_654_435_769) >> 24) as f32 / 255.0 - 0.5;
        let (x, y) = turn(wx + wobble * 0.06, wy, -s, c);
        let (vx, vy) = turn(0.0, -3.0, -s, c);
        self.push(kind, x, y, vx, vy, 0.0, RADIUS[kind as usize], false);
        self.quiet = 0;
    }

    /// Puts a ghost on the boards before the trip begins.
    pub fn seat(&mut self, kind: u8, x: f32) {
        let r = RADIUS[kind as usize];
        self.push(kind, x, r + HULL_THICK, 0.0, 0.0, 0.0, r, true);
    }

    #[allow(clippy::too_many_arguments)]
    fn push(&mut self, kind: u8, x: f32, y: f32, vx: f32, vy: f32, angle: f32, r: f32, landed: bool) {
        let mut b = Body {
            id: self.next_id, kind, x, y, vx, vy, angle, spin: 0.0, r, from: r, age: 0, landed,
            inv_m: 0.0, inv_i: 0.0,
        };
        b.weigh();
        self.next_id += 1;
        self.bodies.push(b);
    }

    /// Nothing has moved for a while: stepping would change nothing worth seeing.
    pub fn still(&self) -> bool {
        self.quiet >= 20
    }

    pub fn step(&mut self, events: &mut Vec<Event>) {
        for b in &mut self.bodies {
            b.age += 1;
            let full = RADIUS[b.kind as usize];
            if b.r < full {
                let t = (b.age as f32 / GROW_FRAMES as f32).min(1.0);
                b.r = if t >= 1.0 { full } else { b.from + (full - b.from) * t };
                b.weigh();
            }
        }
        self.pair();
        self.shuffled = false;
        for _ in 0..SUBSTEPS {
            self.sway();
            self.substep(events);
        }
        self.merge(events);
        self.spill(events);

        // A ghost wedged between others may turn on the spot for ever. Friction it cannot feel stops it.
        for b in self.bodies.iter_mut().filter(|b| b.landed) {
            if b.vx * b.vx + b.vy * b.vy < 0.01 && b.spin.abs() * b.r < 0.4 {
                b.spin *= 0.7;
            }
        }

        let mut fastest = self.lean_v.abs() * 4.0;
        for b in &self.bodies {
            let v = (b.vx * b.vx + b.vy * b.vy).sqrt();
            fastest = fastest.max(v).max(b.spin.abs() * b.r);
            if b.age < MERGE_AGE { fastest = 9.0; }
        }
        self.quiet = if fastest < 0.05 { self.quiet + 1 } else { 0 };
    }

    /// The boat heels towards its passengers' common centre of mass.
    fn sway(&mut self) {
        if !self.leans {
            return;
        }
        let (mut mass, mut moment) = (BALLAST + FERRYMAN, FERRYMAN * self.hold);
        for b in self.bodies.iter().filter(|b| b.landed) {
            mass += b.mass();
            moment += b.mass() * b.x;
        }
        let goal = (-LEAN * moment / mass - self.heave * HEAVE_LEAN).clamp(-LEAN_MAX, LEAN_MAX);
        let sway = if self.heave != 0.0 { HEAVE_SWAY } else { SWAY };
        self.lean_v += ((goal - self.lean) * sway * sway - self.lean_v * 2.0 * CALM * sway) * H;
        // The river pushes back harder the further she goes.
        let past = (self.lean.abs() - LEAN_MAX).max(0.0) * self.lean.signum();
        self.lean_v -= (past * 160.0 + if past != 0.0 { self.lean_v * 8.0 } else { 0.0 }) * H;
        let d = self.lean_v * H;
        self.lean += d;
        self.worst_lean = self.worst_lean.max(self.lean.abs());
        // A ghost still in the air belongs to the world, not to the boat.
        let (s, c) = (sin(-d), cos(d));
        for b in self.bodies.iter_mut().filter(|b| !b.landed) {
            (b.x, b.y) = turn(b.x, b.y, s, c);
            (b.vx, b.vy) = turn(b.vx, b.vy, s, c);
        }
    }

    /// Lists the pairs that may touch during this frame, keeping last frame's impulses.
    fn pair(&mut self) {
        let old = std::mem::take(&mut self.contacts);
        let n = self.bodies.len();
        let recall = |key: u64| match old.binary_search_by_key(&key, |c| c.key) {
            Ok(i) => (old[i].normal, old[i].tangent, old[i].roll),
            Err(_) => (0.0, 0.0, 0.0),
        };
        let mut list = Vec::with_capacity(old.len() + 16);
        for a in 0..n {
            let p = self.bodies[a];
            let reach = 0.1 + (p.vx.abs() + p.vy.abs()) * DT;
            for b in a + 1..n + HULL.len() - 1 {
                let (key, near, b) = if b < n {
                    let q = self.bodies[b];
                    let d = p.r + q.r + reach + (q.vx.abs() + q.vy.abs()) * DT;
                    let (dx, dy) = (q.x - p.x, q.y - p.y);
                    ((p.id as u64) << 32 | q.id as u64, dx * dx + dy * dy < d * d, b)
                } else {
                    let s = b - n;
                    let (_, _, gap) = hull_gap(&p, s);
                    ((p.id as u64) << 32 | (0xffff_ff00 + s as u64), gap < reach, WALL + s)
                };
                if near {
                    let (normal, tangent, roll) = recall(key);
                    list.push(Contact { key, a, b, nx: 0.0, ny: 0.0, gap: 0.0, normal, tangent, roll });
                }
            }
        }
        self.contacts = list;
    }

    fn substep(&mut self, events: &mut Vec<Event>) {
        let (gx, gy) = turn(0.0, -GRAVITY * H, -sin(self.lean), cos(self.lean));
        for b in &mut self.bodies {
            b.vx += gx;
            b.vy += gy;
            let v = (b.vx * b.vx + b.vy * b.vy).sqrt();
            if v > TOP_SPEED {
                b.vx *= TOP_SPEED / v;
                b.vy *= TOP_SPEED / v;
            }
        }
        let bodies = &mut self.bodies;
        let mut kick = 0.0;
        for c in &mut self.contacts {
            let p = bodies[c.a];
            if c.b >= WALL {
                (c.nx, c.ny, c.gap) = hull_gap(&p, c.b - WALL);
            } else {
                let q = bodies[c.b];
                let (dx, dy) = (q.x - p.x, q.y - p.y);
                let d = (dx * dx + dy * dy).sqrt();
                (c.nx, c.ny) = if d > 1e-5 { (dx / d, dy / d) } else { (0.0, 1.0) };
                c.gap = d - p.r - q.r;
            }
            if c.gap > 0.0 {
                // Not touching: nothing to remember.
                (c.normal, c.tangent, c.roll) = (0.0, 0.0, 0.0);
                continue;
            }
            for i in [c.a, c.b] {
                if i < WALL && !bodies[i].landed {
                    let b = &mut bodies[i];
                    b.landed = true;
                    let speed = (b.vx * b.vx + b.vy * b.vy).sqrt();
                    kick -= b.mass() * speed * b.x;
                    let (x, y) = turn(b.x + if i == c.a { c.nx * b.r } else { -c.nx * b.r },
                        b.y + if i == c.a { c.ny * b.r } else { -c.ny * b.r }, sin(self.lean), cos(self.lean));
                    events.push(Event::Land { x, y, kind: b.kind, speed });
                }
            }
            let (n, t, r) = (c.normal, c.tangent, c.roll);
            push(bodies, c, n, t, r);
        }
        if self.leans && kick != 0.0 {
            let mass = bodies.iter().filter(|b| b.landed).fold(BALLAST, |m, b| m + b.mass());
            self.lean_v += (kick * THUMP / mass).clamp(-0.5, 0.5);
        }
        // Nobody holds on when the deck goes from under them.
        let grip = if self.leans && self.heave != 0.0 { (HEAVE_FRICTION, 0.0) } else { (FRICTION, ROLLING) };
        solve(bodies, &mut self.contacts, true, grip);
        for b in bodies.iter_mut() {
            b.x += b.vx * H;
            b.y += b.vy * H;
            b.angle += b.spin * H;
        }
        solve(bodies, &mut self.contacts, false, grip);
    }

    fn merge(&mut self, events: &mut Vec<Event>) {
        let mut gone: Vec<usize> = Vec::new();
        let mut born: Vec<(u8, f32, f32, f32, f32, f32, f32)> = Vec::new();
        for c in &self.contacts {
            if c.b >= WALL || c.gap > 0.01 || gone.contains(&c.a) || gone.contains(&c.b) {
                continue;
            }
            let (p, q) = (self.bodies[c.a], self.bodies[c.b]);
            if p.kind != q.kind || p.age < MERGE_AGE || q.age < MERGE_AGE {
                continue;
            }
            gone.push(c.a);
            gone.push(c.b);
            let (x, y) = ((p.x + q.x) / 2.0, (p.y + q.y) / 2.0);
            let (wx, wy) = turn(x, y, sin(self.lean), cos(self.lean));
            events.push(Event::Merge { x: wx, y: wy, kind: p.kind });
            if (p.kind as usize) < KINDS - 1 {
                let angle = if p.age > q.age { p.angle } else { q.angle };
                born.push((p.kind + 1, x, y, (p.vx + q.vx) / 2.0, (p.vy + q.vy) / 2.0, angle, p.r));
            }
        }
        if gone.is_empty() {
            return;
        }
        let mut i = 0;
        self.bodies.retain(|_| {
            i += 1;
            !gone.contains(&(i - 1))
        });
        self.shuffled = true;
        for (kind, x, y, vx, vy, angle, r) in born {
            self.push(kind, x, y, vx, vy, angle, r, true);
        }
        self.quiet = 0;
    }

    fn spill(&mut self, events: &mut Vec<Event>) {
        let (s, c) = (sin(self.lean), cos(self.lean));
        let before = self.bodies.len();
        self.bodies.retain(|b| {
            let (x, y) = turn(b.x, b.y, s, c);
            let outside = b.x.abs() > HULL[5].0 || b.y < -HULL_THICK;
            if outside && y - b.r * 0.2 < WATER {
                events.push(Event::Overboard { x, y, kind: b.kind });
                return false;
            }
            true
        });
        if self.bodies.len() != before {
            self.shuffled = true;
            self.quiet = 0;
        }
    }

    /// The deepest overlap, for tests.
    pub fn overlap(&self) -> f32 {
        self.contacts.iter().fold(0.0, |m: f32, c| m.max(-c.gap))
    }

    /// How hard each touching neighbour presses: (body index, direction, amount). For drawing.
    pub fn presses(&self) -> impl Iterator<Item = (usize, f32, f32, f32)> + '_ {
        self.contacts.iter().filter(|c| c.gap <= 0.0 && !self.shuffled).flat_map(|c| {
            let other = (c.b < WALL).then_some((c.b, -c.nx, -c.ny, c.normal));
            [Some((c.a, c.nx, c.ny, c.normal)), other].into_iter().flatten()
        })
    }
}

/// Direction from the body to a hull plank, and the gap between them.
fn hull_gap(p: &Body, s: usize) -> (f32, f32, f32) {
    let ((ax, ay), (bx, by)) = (HULL[s], HULL[s + 1]);
    let (ex, ey) = (bx - ax, by - ay);
    let t = (((p.x - ax) * ex + (p.y - ay) * ey) / (ex * ex + ey * ey)).clamp(0.0, 1.0);
    let (dx, dy) = (ax + ex * t - p.x, ay + ey * t - p.y);
    let d = (dx * dx + dy * dy).sqrt();
    if d < 1e-5 {
        return (0.0, -1.0, -p.r);
    }
    (dx / d, dy / d, d - p.r - HULL_THICK)
}

fn push(bodies: &mut [Body], c: &Contact, n: f32, t: f32, roll: f32) {
    let (ix, iy) = (c.nx * n - c.ny * t, c.ny * n + c.nx * t);
    let a = &mut bodies[c.a];
    a.vx -= ix * a.inv_m;
    a.vy -= iy * a.inv_m;
    a.spin -= (t * a.r + roll) * a.inv_i;
    if c.b < WALL {
        let b = &mut bodies[c.b];
        b.vx += ix * b.inv_m;
        b.vy += iy * b.inv_m;
        b.spin += (roll - t * b.r) * b.inv_i;
    }
}

fn solve(bodies: &mut [Body], contacts: &mut [Contact], soft: bool, grip: (f32, f32)) {
    // Overlap closes like a heavily damped 30 Hz spring.
    const OMEGA: f32 = 2.0 * 3.141_592_7 * 30.0;
    const A1: f32 = 2.0 * 10.0 + H * OMEGA;
    const A2: f32 = H * OMEGA * A1;
    const A3: f32 = 1.0 / (1.0 + A2);
    const SLOP: f32 = 0.005;
    for c in contacts.iter_mut().filter(|c| c.gap <= 0.0) {
        let p = bodies[c.a];
        let q = if c.b < WALL {
            bodies[c.b]
        } else {
            Body { vx: 0.0, vy: 0.0, spin: 0.0, r: 0.0, inv_m: 0.0, inv_i: 0.0, ..p }
        };
        let (rx, ry) = (q.vx - p.vx, q.vy - p.vy);
        let inv_m = p.inv_m + q.inv_m;

        let vt = -rx * c.ny + ry * c.nx - p.spin * p.r - q.spin * q.r;
        let kt = inv_m + p.r * p.r * p.inv_i + q.r * q.r * q.inv_i;
        let limit = grip.0 * c.normal;
        let tangent = (c.tangent - vt / kt).clamp(-limit, limit);
        let t = tangent - c.tangent;
        c.tangent = tangent;

        let limit = grip.1 * c.normal * p.r;
        let roll = (c.roll - (q.spin - p.spin) / (p.inv_i + q.inv_i)).clamp(-limit, limit);
        let dr = roll - c.roll;
        c.roll = roll;
        push(bodies, c, 0.0, t, dr);

        let (p, (qvx, qvy)) = (bodies[c.a], if c.b < WALL { (bodies[c.b].vx, bodies[c.b].vy) } else { (0.0, 0.0) });
        let vn = (qvx - p.vx) * c.nx + (qvy - p.vy) * c.ny;
        let over = (c.gap + SLOP).min(0.0);
        let (bias, scale, leak) =
            if soft { ((OMEGA / A1 * over).max(-PUSH), A2 * A3, A3) } else { (0.0, 1.0, 0.0) };
        let normal = (c.normal - (vn + bias) / inv_m * scale - leak * c.normal).max(0.0);
        let n = normal - c.normal;
        c.normal = normal;
        push(bodies, c, n, 0.0, 0.0);
    }
}
