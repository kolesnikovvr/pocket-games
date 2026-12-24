//! Fixed-step physics of one plunger: a rigid stick with a heavy rubber cup.
//! Only + - * / and sqrt are used on floats, so native tests and the browser agree bit for bit.
use crate::level::{Level, FLOOR, SECTIONS};
use std::sync::OnceLock;

pub const DT: f32 = 1.0 / 120.0;
pub const G: f32 = 22.0;
pub const PI: f32 = std::f32::consts::PI;
/// Everything that moves repeats with this period, in ticks.
pub const PERIOD: u32 = 480;
pub const LOOSE_HOLD: u16 = 190;
pub const LOOSE_GONE: u16 = 300;
pub const CUP: f32 = 0.34; // cup radius
const CUP_D: f32 = 0.2; // cup centre from centre of mass
const TIP_D: f32 = 0.95; // handle end from centre of mass
const TIP_R: f32 = 0.1;
const INERTIA: f32 = 0.22;
pub const VMIN: f32 = 4.0;
pub const VMAX: f32 = 15.5;

#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u8)]
pub enum Mat {
    Tile,
    Wood,
    Rough,
    Soap,
    Sponge,
    Loose,
    Throne,
}

#[derive(Clone, Copy)]
pub struct Shape {
    pub pts: [(f32, f32); 4],
    pub n: usize,
    pub mat: Mat,
    pub mv: (f32, f32),
    pub ph: f32,
    pub loose: usize, // 1-based, 0 = fixed
    pub faces: [Face; 4],
    pub bb: (f32, f32, f32, f32),
}

/// Start, unit tangent, outward normal and length of a face.
pub type Face = ((f32, f32), (f32, f32), (f32, f32), f32);

#[derive(Clone, Copy)]
pub struct Zone {
    pub x0: f32,
    pub y0: f32,
    pub x1: f32,
    pub y1: f32,
    pub vy: f32,
    /// Negative: always on. Otherwise on for half of each period, from this phase.
    pub ph: f32,
}

impl Zone {
    pub fn on(&self, tick: u32) -> bool {
        self.ph < 0.0 || fract((tick % PERIOD) as f32 / PERIOD as f32 + self.ph) < 0.5
    }
}

pub fn level() -> &'static Level {
    static L: OnceLock<Level> = OnceLock::new();
    L.get_or_init(crate::level::build)
}

fn fract(x: f32) -> f32 {
    x - (x as i32) as f32
}

/// sin and cos by polynomial, good to about 1e-6.
pub fn sincos(a: f32) -> (f32, f32) {
    let mut x = wrap(a);
    let mut sg = 1.0;
    if x > PI / 2.0 {
        x = PI - x;
        sg = -1.0;
    } else if x < -PI / 2.0 {
        x = -PI - x;
        sg = -1.0;
    }
    let q = x * x;
    let s = x * (1.0 + q * (-1.0 / 6.0 + q * (1.0 / 120.0 + q * (-1.0 / 5040.0 + q / 362880.0))));
    let c = 1.0 + q * (-0.5 + q * (1.0 / 24.0 + q * (-1.0 / 720.0 + q * (1.0 / 40320.0 - q / 3628800.0))));
    (s, c * sg)
}

pub fn wrap(mut a: f32) -> f32 {
    while a > PI {
        a -= 2.0 * PI;
    }
    while a < -PI {
        a += 2.0 * PI;
    }
    a
}

pub fn atan2(y: f32, x: f32) -> f32 {
    let (ax, ay) = (x.abs(), y.abs());
    if ax + ay < 1e-9 {
        return 0.0;
    }
    let (lo, hi) = if ax < ay { (ax, ay) } else { (ay, ax) };
    let t = lo / hi;
    let q = t * t;
    let mut r = t
        * (0.999_977_2 + q * (-0.332_623_47 + q * (0.193_543_46 + q * (-0.116_432_87 + q * (0.052_653_32 - q * 0.011_912_12)))));
    if ay > ax {
        r = PI / 2.0 - r;
    }
    if x < 0.0 {
        r = PI - r;
    }
    if y < 0.0 {
        -r
    } else {
        r
    }
}

impl Shape {
    /// Offset of a railed shape at a tick.
    pub fn off(&self, tick: u32) -> (f32, f32) {
        if self.mv == (0.0, 0.0) {
            return (0.0, 0.0);
        }
        let k = 0.5 * (1.0 - sincos(2.0 * PI * fract((tick % PERIOD) as f32 / PERIOD as f32 + self.ph)).1);
        (self.mv.0 * k, self.mv.1 * k)
    }
    fn vel(&self, tick: u32) -> (f32, f32) {
        if self.mv == (0.0, 0.0) {
            return (0.0, 0.0);
        }
        let (a, b) = (self.off(tick), self.off(tick + 1));
        ((b.0 - a.0) / DT, (b.1 - a.1) / DT)
    }
    #[inline]
    pub fn face(&self, i: usize) -> Face {
        self.faces[i]
    }
    /// Fills in the faces and the bounding box.
    pub fn prepare(&mut self) {
        self.bb = (f32::MAX, f32::MAX, f32::MIN, f32::MIN);
        for i in 0..self.n {
            let (a, b) = (self.pts[i], self.pts[(i + 1) % self.n]);
            let (dx, dy) = (b.0 - a.0, b.1 - a.1);
            let l = (dx * dx + dy * dy).sqrt();
            let t = (dx / l, dy / l);
            self.faces[i] = (a, t, (t.1, -t.0), l);
            let q = &mut self.bb;
            *q = (q.0.min(a.0), q.1.min(a.1), q.2.max(a.0), q.3.max(a.1));
        }
    }
}

/// Sound and effect flags raised by a step.
pub mod ev {
    pub const FLING: u32 = 1;
    pub const STICK: u32 = 2;
    pub const CLACK: u32 = 4;
    pub const BONK: u32 = 8;
    pub const SPONGE: u32 = 16;
    pub const PUFF: u32 = 32;
    pub const DROP: u32 = 64;
    pub const FALL: u32 = 128;
    pub const FINISH: u32 = 256;
    pub const NET: u32 = 512;
    pub const SECTION: u32 = 1024;
    pub const SLIP: u32 = 2048;
}

pub const MAX_LOOSE: usize = 12;

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct World {
    pub tick: u32,
    pub stuck: bool,
    pub x: f32,
    pub y: f32,
    pub a: f32, // direction from handle to cup
    pub vx: f32,
    pub vy: f32,
    pub om: f32,
    pub shape: u16,
    pub face: u8,
    pub s: f32,
    pub slide: f32,
    handle: bool,
    pub puffed: bool,
    spin: f32,
    pub bounces: u8,
    slow: u16,
    still: (f32, f32),
    wedged: u16,
    pub loose: [u16; MAX_LOOSE],
    pub calm: bool,
    pub cp: u8,
    pub section: u8,
    pub flings: u32,
    pub falls: u32,
    pub worst: f32,
    pub fallen: f32, // metres of the latest fall
    hi: f32,
    pub peak: f32,
    pub done: bool,
    pub rescues: u32,
    pub ev: u32,
    pub hit: f32,
    /// Why the cup last failed to hold, see `why`.
    pub miss: u8,
}

impl World {
    pub fn new() -> World {
        let mut w = World {
            tick: 0,
            stuck: true,
            x: 0.0,
            y: 0.0,
            a: 0.0,
            vx: 0.0,
            vy: 0.0,
            om: 0.0,
            shape: 0,
            face: 2,
            s: 0.0,
            slide: 0.0,
            handle: false,
            puffed: false,
            spin: 1.0,
            bounces: 0,
            slow: 0,
            still: (0.0, 0.0),
            wedged: 0,
            loose: [0; MAX_LOOSE],
            calm: false,
            cp: 0,
            section: 0,
            flings: 0,
            falls: 0,
            worst: 0.0,
            fallen: 0.0,
            hi: 0.0,
            peak: 0.0,
            done: false,
            rescues: 0,
            ev: 0,
            hit: 0.0,
            miss: 0,
        };
        w.place(level().base[0], 2, 8.5);
        w
    }

    /// Puts the plunger on a face, `s` along it from its first corner.
    pub fn place(&mut self, shape: usize, face: usize, s: f32) {
        let l = level().shapes[shape].face(face).3;
        self.stuck = true;
        self.shape = shape as u16;
        self.face = face as u8;
        let m = (l * 0.5).min(0.15);
        self.s = s.clamp(m, l - m);
        self.slide = 0.0;
        self.vx = 0.0;
        self.vy = 0.0;
        self.om = 0.0;
        self.puffed = false;
        self.bounces = 0;
        self.slow = 0;
        self.wedged = 0;
        self.pose();
    }

    pub fn normal(&self) -> (f32, f32) {
        level().shapes[self.shape as usize].face(self.face as usize).2
    }

    fn pose(&mut self) {
        let sh = &level().shapes[self.shape as usize];
        let (p, t, n, _) = sh.face(self.face as usize);
        let o = sh.off(self.tick);
        self.a = atan2(-n.1, -n.0);
        let k = CUP + CUP_D;
        self.x = p.0 + o.0 + t.0 * self.s + n.0 * k;
        self.y = p.1 + o.1 + t.1 * self.s + n.1 * k;
    }

    /// Point where the cup touches, in the world.
    pub fn foot(&self) -> (f32, f32) {
        let (s, c) = sincos(self.a);
        (self.x + c * (CUP + CUP_D), self.y + s * (CUP + CUP_D))
    }

    /// Nearest allowed direction: no flatter than about 8 degrees to the surface.
    pub fn clamp_aim(&self, a: f32) -> f32 {
        let n = self.normal();
        let na = atan2(n.1, n.0);
        na + wrap(a - na).clamp(-1.43, 1.43)
    }

    pub fn fling(&mut self, angle: f32, power: f32) -> bool {
        if !self.stuck || self.done {
            return false;
        }
        let a = self.clamp_aim(angle);
        let (s, c) = sincos(a);
        let v = VMIN + (VMAX - VMIN) * power.clamp(0.0, 1.0);
        let sh = &level().shapes[self.shape as usize];
        let pv = sh.vel(self.tick);
        let (sa, ca) = sincos(self.a);
        let cup = (self.x + ca * CUP_D, self.y + sa * CUP_D);
        self.a = wrap(a + PI);
        self.x = cup.0 + c * CUP_D;
        self.y = cup.1 + s * CUP_D;
        self.vx = c * v + pv.0;
        self.vy = s * v + pv.1;
        self.spin = if c >= 0.0 { -1.0 } else { 1.0 };
        self.om = self.spin * 7.0;
        self.stuck = false;
        self.handle = false;
        self.puffed = false;
        self.slow = 0;
        self.wedged = 0;
        self.flings += 1;
        self.ev |= ev::FLING;
        true
    }

    /// Once per flight: squelch to a near stop.
    pub fn puff(&mut self) -> bool {
        if self.stuck || self.puffed || self.done {
            return false;
        }
        self.puffed = true;
        self.vx *= 0.06;
        self.vy = 2.5;
        self.ev |= ev::PUFF;
        true
    }

    fn release(&mut self) {
        let n = self.normal();
        self.stuck = false;
        self.handle = false;
        self.puffed = false;
        self.vx = n.0 * 0.8;
        self.vy = n.1 * 0.8 - 0.5;
        self.spin = if n.0 >= 0.0 { -1.0 } else { 1.0 };
        self.om = 0.0;
        self.ev |= ev::DROP;
    }

    fn rest(&mut self, shape: usize, face: usize, s: f32, impact: f32) {
        self.place(shape, face, s);
        self.hit = impact;
        self.ev |= ev::STICK;
        let y = self.foot().1.max(0.0);
        self.peak = self.peak.max(y);
        if self.hi - y > 4.0 {
            self.falls += 1;
            self.fallen = self.hi - y;
            self.worst = self.worst.max(self.fallen);
            self.hi = y;
            self.ev |= ev::FALL;
        }
        self.hi = self.hi.max(y);
        let sec = ((y + 0.6) / FLOOR) as u8;
        if sec > self.section && (sec as usize) < SECTIONS {
            self.section = sec;
            self.ev |= ev::SECTION;
        }
        if (sec as usize) < SECTIONS && self.normal().1 > 0.9 {
            self.cp = self.cp.max(sec);
        }
    }

    fn broken(&self, l: usize) -> bool {
        l > 0 && self.loose[l - 1] > LOOSE_HOLD
    }

    /// Skips n ticks, quickly when nothing can happen.
    pub fn advance(&mut self, n: u32) {
        let mut left = n;
        while left > 0 {
            if self.done {
                return;
            }
            if self.stuck {
                let sh = &level().shapes[self.shape as usize];
                if sh.mat != Mat::Soap && sh.loose == 0 && self.slide == 0.0 && self.loose.iter().all(|&v| v == 0) {
                    self.tick += left;
                    self.pose();
                    return;
                }
            }
            self.step();
            left -= 1;
        }
    }

    pub fn step(&mut self) {
        self.ev = 0;
        if self.done {
            return;
        }
        self.tick += 1;
        let lv = level();
        for t in self.loose.iter_mut() {
            if *t > 0 {
                *t += 1;
                if *t > LOOSE_HOLD + LOOSE_GONE {
                    *t = 0;
                }
            }
        }
        if self.stuck {
            self.step_stuck(lv);
        } else {
            self.step_air(lv);
        }
        if self.calm && !self.stuck && self.y < self.cp as f32 * FLOOR - 1.2 {
            self.net();
            self.falls += 1;
        }
    }

    /// Back to the highest floor stood on.
    fn net(&mut self) {
        let b = level().base[self.cp as usize];
        self.place(b, 2, level().shapes[b].face(2).3 * 0.5);
        self.hi = self.foot().1.max(0.0);
        self.ev |= ev::NET;
    }

    /// Calm mode on. It also makes good a fall that has already happened.
    pub fn calm_on(&mut self) {
        self.calm = true;
        if self.y < self.cp as f32 * FLOOR - 1.2 {
            self.net();
        }
    }

    fn step_stuck(&mut self, lv: &Level) {
        let sh = &lv.shapes[self.shape as usize];
        if sh.loose > 0 {
            let t = &mut self.loose[sh.loose - 1];
            if *t == 0 {
                *t = 1;
            }
            if *t > LOOSE_HOLD {
                self.release();
                return;
            }
        }
        let (_, t, n, l) = sh.face(self.face as usize);
        if sh.mat == Mat::Soap {
            // Gravity along the face; walls creep, slopes run.
            let g = -t.1;
            if g.abs() > 0.05 {
                let max = 2.4;
                self.slide = (self.slide + g * (if n.1.abs() < 0.3 { 1.4 } else { 7.0 }) * DT).clamp(-max, max);
            } else {
                self.slide *= 0.99;
            }
        } else {
            self.slide = 0.0;
        }
        if self.slide != 0.0 {
            self.s += self.slide * DT;
            if self.s < 0.0 || self.s > l {
                let v = self.slide;
                self.pose();
                self.release();
                self.vx += t.0 * v;
                self.vy += t.1 * v;
                self.ev |= ev::SLIP;
                return;
            }
        }
        self.pose();
    }

    fn push(&mut self, r: (f32, f32), n: (f32, f32), pv: (f32, f32), e: f32, mu: f32) -> f32 {
        let v = (self.vx - self.om * r.1 - pv.0, self.vy + self.om * r.0 - pv.1);
        let vn = v.0 * n.0 + v.1 * n.1;
        if vn >= 0.0 {
            return 0.0;
        }
        let rn = r.0 * n.1 - r.1 * n.0;
        let j = -(1.0 + e) * vn / (1.0 + rn * rn / INERTIA);
        let t = (-n.1, n.0);
        let vt = v.0 * t.0 + v.1 * t.1;
        let rt = r.0 * t.1 - r.1 * t.0;
        let jt = (-vt / (1.0 + rt * rt / INERTIA)).clamp(-mu * j, mu * j);
        self.vx += n.0 * j + t.0 * jt;
        self.vy += n.1 * j + t.1 * jt;
        self.om = (self.om + (rn * j + rt * jt) / INERTIA).clamp(-25.0, 25.0);
        -vn
    }

    fn step_air(&mut self, lv: &Level) {
        self.vy -= G * DT;
        for z in &lv.zones {
            if self.x > z.x0 && self.x < z.x1 && self.y > z.y0 && self.y < z.y1 && z.on(self.tick) {
                self.vy += (z.vy - self.vy) * 7.0 * DT + if z.vy > 0.0 { G * DT } else { 0.0 };
            }
        }
        let sp = (self.vx * self.vx + self.vy * self.vy).sqrt();
        if sp > 23.0 {
            self.vx *= 23.0 / sp;
            self.vy *= 23.0 / sp;
        }
        // The cup is heavy: the stick turns to fly cup first.
        if sp > 1.0 {
            let mut e = wrap(atan2(self.vy, self.vx) - self.a);
            if e.abs() > 2.4 && e * self.spin < 0.0 {
                e += 2.0 * PI * self.spin;
            }
            self.om += (e * 150.0 - self.om * 17.0) * DT;
        }
        self.x += self.vx * DT;
        self.y += self.vy * DT;
        self.a = wrap(self.a + self.om * DT);

        let (sa, ca) = sincos(self.a);
        let band = (((self.y + 4.0) / 4.0).max(0.0) as usize).min(lv.bands.len() - 1);
        let mut clear = true;
        for &i in &lv.bands[band] {
            let sh = &lv.shapes[i as usize];
            if self.broken(sh.loose) {
                continue;
            }
            let o = sh.off(self.tick);
            let (qx, qy) = (self.x - o.0, self.y - o.1);
            if qx < sh.bb.0 - 1.1 || qx > sh.bb.2 + 1.1 || qy < sh.bb.1 - 1.1 || qy > sh.bb.3 + 1.1 {
                continue;
            }
            let pv = sh.vel(self.tick);
            let cup = (self.x + ca * CUP_D - o.0, self.y + sa * CUP_D - o.1);
            if let Some(c) = touch(sh, cup, CUP) {
                if sh.mat == Mat::Throne {
                    self.done = true;
                    self.peak = self.peak.max(self.y);
                    self.ev |= ev::FINISH;
                    return;
                }
                let vn = (self.vx - pv.0) * c.n.0 + (self.vy - pv.1) * c.n.1;
                if sh.mat == Mat::Sponge {
                    self.x += c.n.0 * c.d;
                    self.y += c.n.1 * c.d;
                    if vn < 0.0 {
                        let damp = [1.3, 1.0, 0.6][self.bounces.min(2) as usize];
                        let lo = [13.0, 8.0, 0.0][self.bounces.min(2) as usize];
                        if self.bounces >= 3 && c.n.1 > 0.7 {
                            self.rest(i as usize, c.face, c.s, -vn);
                            return;
                        }
                        let out = (-vn * damp).clamp(lo, 21.0);
                        self.vx += c.n.0 * (out - vn);
                        self.vy += c.n.1 * (out - vn);
                        self.bounces = self.bounces.saturating_add(1);
                        self.puffed = false;
                        self.hit = -vn;
                        self.ev |= ev::SPONGE;
                    }
                    continue;
                }
                if vn < 0.0 {
                    let sticky = matches!(sh.mat, Mat::Tile | Mat::Soap | Mat::Loose);
                    let mut best = (0.45, usize::MAX);
                    for f in 0..sh.n {
                        // A corner may belong to either face next to it.
                        if f == c.face || (c.corner && f == c.other) {
                            let n = sh.face(f).2;
                            let al = -(n.0 * ca + n.1 * sa);
                            let ok = sticky || (n.1 > 0.7 && vn > -13.0);
                            if ok && al > best.0 {
                                best = (al, f);
                            }
                        }
                    }
                    if best.1 != usize::MAX {
                        let (p, t, _, _) = sh.face(best.1);
                        let s = (cup.0 - p.0) * t.0 + (cup.1 - p.1) * t.1;
                        let along = self.vx * t.0 + self.vy * t.1;
                        self.rest(i as usize, best.1, s, -vn);
                        if sh.mat == Mat::Soap {
                            self.slide = (along * 0.12).clamp(-1.2, 1.2);
                        }
                        return;
                    }
                }
                self.x += c.n.0 * c.d;
                self.y += c.n.1 * c.d;
                let r = (ca * CUP_D - c.n.0 * CUP, sa * CUP_D - c.n.1 * CUP);
                let h = self.push(r, c.n, pv, 0.35, 0.3);
                if h > 1.5 {
                    self.hit = h;
                    self.miss = why(sh, &c, (ca, sa), vn);
                    self.ev |= ev::BONK;
                }
                if c.n.1 > 0.5 {
                    if self.settle(sp, i as usize, sh, cup) {
                        return;
                    }
                }
            }
            // Handle: its end, and any corner poking its side.
            let tip = (self.x - ca * TIP_D - o.0, self.y - sa * TIP_D - o.1);
            let mut hits = [None; 5];
            hits[0] = touch(sh, tip, TIP_R).map(|c| (c.n, c.d, tip));
            for f in 0..sh.n {
                let q = sh.pts[f];
                let u = (q.0 - tip.0) * ca + (q.1 - tip.1) * sa;
                if u > 0.0 && u < TIP_D {
                    let m = (tip.0 + ca * u, tip.1 + sa * u);
                    let d = (m.0 - q.0, m.1 - q.1);
                    let l = (d.0 * d.0 + d.1 * d.1).sqrt();
                    if l < TIP_R && l > 1e-4 {
                        hits[f + 1] = Some(((d.0 / l, d.1 / l), TIP_R - l, m));
                    }
                }
            }
            for (n, d, at) in hits.into_iter().flatten() {
                clear = false;
                if !self.handle {
                    continue;
                }
                self.x += n.0 * d;
                self.y += n.1 * d;
                let r = (at.0 + o.0 - self.x - n.0 * TIP_R, at.1 + o.1 - self.y - n.1 * TIP_R);
                let h = self.push(r, n, pv, 0.3, 0.25);
                if h > 1.5 {
                    self.hit = h;
                    self.ev |= ev::CLACK;
                }
                if n.1 > 0.5 {
                    if self.settle(sp, i as usize, sh, at) {
                        return;
                    }
                }
            }
        }
        if clear {
            self.handle = true;
        }
        // Safety net for being wedged or balanced: nothing stays in one spot without holding on.
        let (dx, dy) = (self.x - self.still.0, self.y - self.still.1);
        if dx * dx + dy * dy > 0.16 {
            self.still = (self.x, self.y);
            self.wedged = 0;
        } else {
            self.wedged += 1;
            if self.wedged > 200 {
                self.wedged = 0;
                self.rescues += 1;
                self.vy = 9.0;
                self.vx = if self.x < 6.0 { 3.0 } else { -3.0 };
                self.handle = false;
            }
        }
    }

    /// Stands up after coming to rest on something level.
    fn settle(&mut self, sp: f32, i: usize, sh: &Shape, at: (f32, f32)) -> bool {
        if sp > 1.6 {
            return false;
        }
        self.slow += 1;
        if self.slow < 14 {
            return false;
        }
        for f in 0..sh.n {
            let (p, t, n, l) = sh.face(f);
            if n.1 > 0.7 {
                let s = (at.0 - p.0) * t.0 + (at.1 - p.1) * t.1;
                if s > -0.4 && s < l + 0.4 {
                    self.rest(i, f, s, 1.0);
                    return true;
                }
            }
        }
        false
    }
}

impl Default for World {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Clone, Copy)]
struct Contact {
    n: (f32, f32),
    d: f32,
    face: usize,
    other: usize,
    corner: bool,
    s: f32,
}

/// The true reason a cup did not hold: 1 = this side of a shelf never holds, 2 = bare stone,
/// 3 = came in too flat, 4 = too fast for a shelf, 5 = clipped a corner.
fn why(sh: &Shape, c: &Contact, ax: (f32, f32), vn: f32) -> u8 {
    let sticky = matches!(sh.mat, Mat::Tile | Mat::Soap | Mat::Loose);
    let holds = |f: usize| sticky || sh.face(f).2 .1 > 0.7;
    let level = |f: usize| -(sh.face(f).2 .0 * ax.0 + sh.face(f).2 .1 * ax.1) > 0.45;
    let near = [c.face, c.other];
    if !near.iter().any(|&f| holds(f)) {
        if sh.mat == Mat::Wood { 1 } else { 2 }
    } else if !sticky && vn <= -13.0 && near.iter().any(|&f| holds(f) && level(f)) {
        4
    } else if c.corner {
        5
    } else {
        3
    }
}

/// Circle against a convex polygon.
fn touch(sh: &Shape, c: (f32, f32), r: f32) -> Option<Contact> {
    let (mut best, mut bf, mut bs, mut bl) = (f32::MIN, 0, 0.0, 0.0);
    for f in 0..sh.n {
        let (p, t, n, l) = sh.face(f);
        let q = (c.0 - p.0, c.1 - p.1);
        let d = q.0 * n.0 + q.1 * n.1;
        if d > r {
            return None;
        }
        if d > best {
            best = d;
            bf = f;
            bs = q.0 * t.0 + q.1 * t.1;
            bl = l;
        }
    }
    let n = sh.face(bf).2;
    if best > 0.0 && (bs < 0.0 || bs > bl) {
        let (v, other) = if bs < 0.0 { (bf, (bf + sh.n - 1) % sh.n) } else { ((bf + 1) % sh.n, (bf + 1) % sh.n) };
        let p = sh.pts[v];
        let d = (c.0 - p.0, c.1 - p.1);
        let l = (d.0 * d.0 + d.1 * d.1).sqrt();
        if l > r {
            return None;
        }
        return Some(Contact { n: (d.0 / l, d.1 / l), d: r - l, face: bf, other, corner: true, s: bs });
    }
    Some(Contact { n, d: r - best, face: bf, other: bf, corner: false, s: bs })
}
