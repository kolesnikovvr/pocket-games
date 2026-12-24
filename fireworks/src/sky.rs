//! Shells, sparks, smoke and the running order of a show.
//! World units: y = 0 is the waterline, y = 1 the top of the screen, x = 0 the middle.
use crate::codec::{Show, TICKS};
use crate::ready::*;
use crate::Rng;
use std::f32::consts::{PI, TAU};

pub const DT: f32 = 1.0 / 60.0;
/// How long a shell climbs before it opens.
pub const LEAD: f32 = 1.3;
pub const HOLD: f32 = 6.0;
const MAX_VERTS: usize = 40_000;
pub const MAX_TEXT: usize = 3000;

const COLORS: [[f32; 3]; 7] = [
    [1.0, 0.62, 0.2],
    [0.8, 0.9, 1.0],
    [1.0, 0.13, 0.1],
    [0.2, 1.0, 0.3],
    [0.2, 0.36, 1.0],
    [0.62, 0.22, 1.0],
    [1.0, 0.26, 0.56],
];

#[derive(Clone, Copy, PartialEq, Debug)]
enum Kind {
    Star,
    Trail,
    Ember,
    Crackler,
    Splitter,
}

#[derive(Clone, Copy)]
struct P {
    kind: Kind,
    x: f32,
    y: f32,
    z: f32,
    vx: f32,
    vy: f32,
    vz: f32,
    px: f32,
    py: f32,
    age: f32,
    life: f32,
    size: f32,
    drag: f32,
    grav: f32,
    c: [f32; 3],
    glow: f32,
    emit: f32,
    tail: f32,
    phase: f32,
}

#[derive(Clone, Copy)]
struct Rocket {
    x0: f32,
    x1: f32,
    y1: f32,
    age: f32,
    lead: f32,
    shell: u16,
    color: u16,
    seed: u32,
    px: f32,
    py: f32,
}

#[derive(Clone, Copy)]
struct Letter {
    x: f32,
    y: f32,
    vx: f32,
    vy: f32,
    px: f32,
    py: f32,
    tx: f32,
    ty: f32,
    c: [f32; 3],
    phase: f32,
}

#[derive(Clone, Copy)]
struct Flash {
    x: f32,
    y: f32,
    size: f32,
    c: [f32; 3],
    k: f32,
    decay: f32,
}

#[derive(Clone, Copy)]
#[repr(C)]
pub struct Vert {
    pub x: f32,
    pub y: f32,
    pub size: f32,
    pub rgba: u32,
}

#[derive(Clone, Copy)]
#[repr(C)]
pub struct Puff {
    pub x: f32,
    pub y: f32,
    pub r: f32,
    pub density: f32,
    pub seed: f32,
}

/// kind: 0 launch, 1 burst, 2 crackle, 3 split, 4 message, 5 fountains
#[derive(Clone, Copy, Debug, PartialEq)]
#[repr(C)]
pub struct Sound {
    pub kind: f32,
    pub x: f32,
    pub y: f32,
    pub size: f32,
    pub shell: f32,
}

#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u32)]
pub enum Phase {
    Idle = 0,
    Playing = 1,
    Message = 2,
    Done = 3,
}

pub struct Sky {
    pub aspect: f32,
    pub quality: f32,
    pub calm: bool,
    pub show: Show,
    pub phase: Phase,
    pub clock: f32,
    pub text_in: Vec<[f32; 5]>,
    /// Distance between neighbouring dots of the message.
    pub text_gap: f32,
    pub verts: Vec<Vert>,
    pub puffs: Vec<Puff>,
    pub sounds: Vec<Sound>,
    pub light: [f32; 5],
    next: usize,
    text_at: f32,
    text_age: f32,
    text_hold: f32,
    letters: Vec<Letter>,
    text_sent: bool,
    ps: Vec<P>,
    rockets: Vec<Rocket>,
    flashes: Vec<Flash>,
    puff_age: Vec<[f32; 3]>,
    fountain: f32,
    r: Rng,
    time: f32,
}

fn hue(color: u16, r: &mut Rng) -> [f32; 3] {
    COLORS[if color < 7 { color as usize } else { (r.f() * 7.0) as usize % 7 }]
}
fn mix(a: [f32; 3], b: [f32; 3], t: f32) -> [f32; 3] {
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

impl Default for Sky {
    fn default() -> Self {
        Sky {
            aspect: 0.7,
            quality: 1.0,
            calm: false,
            show: Show::default(),
            phase: Phase::Idle,
            clock: 0.0,
            text_in: vec![],
            text_gap: 0.005,
            verts: Vec::with_capacity(MAX_VERTS),
            puffs: vec![],
            sounds: vec![],
            light: [0.0; 5],
            next: 0,
            text_at: 0.0,
            text_age: -1.0,
            text_hold: 0.0,
            letters: vec![],
            text_sent: false,
            ps: Vec::with_capacity(14_000),
            rockets: vec![],
            flashes: vec![],
            puff_age: vec![],
            fountain: 0.0,
            r: Rng::new(7),
            time: 0.0,
        }
    }
}

impl Sky {
    fn half(&self) -> f32 {
        (self.aspect * 0.5).min(0.95) * 0.9
    }
    fn scale(&self) -> f32 {
        (self.aspect / 0.85).clamp(0.5, 1.0)
    }
    pub fn place(&self, x: u16, y: u16) -> (f32, f32) {
        ((x as f32 / 63.5 - 1.0) * self.half(), 0.24 + y as f32 / 63.0 * 0.68)
    }
    pub fn unplace(&self, x: f32, y: f32) -> (u16, u16) {
        (
            ((x / self.half() + 1.0) * 63.5).round().clamp(0.0, 127.0) as u16,
            ((y - 0.24) / 0.68 * 63.0).round().clamp(0.0, 63.0) as u16,
        )
    }
    pub fn count(&self) -> usize {
        self.ps.len() + self.letters.len()
    }
    pub fn clear(&mut self) {
        self.ps.clear();
        self.rockets.clear();
        self.letters.clear();
        self.flashes.clear();
        self.puffs.clear();
        self.puff_age.clear();
        self.sounds.clear();
        self.fountain = 0.0;
        self.text_age = -1.0;
        self.phase = Phase::Idle;
    }
    /// Seconds from the first burst to the last.
    pub fn length(&self) -> f32 {
        self.show.events.last().map_or(0.0, |e| e.t as f32 / TICKS)
    }
    /// What still glows in the air may finish while the first shells climb.
    pub fn start(&mut self) {
        self.rockets.clear();
        self.letters.clear();
        self.sounds.clear();
        self.fountain = 0.0;
        self.text_age = -1.0;
        self.r = Rng::new(self.show.seed as u32 + 1);
        self.clock = -LEAD - 0.4;
        self.next = 0;
        self.text_sent = false;
        self.phase = Phase::Playing;
    }
    /// A burst added by hand while the show runs has already happened.
    pub fn skip_past(&mut self) {
        let now = self.clock + LEAD;
        self.next = self.show.events.iter().filter(|e| e.t as f32 / TICKS <= now).count();
    }

    fn push(&mut self, p: P) {
        let cap = (11_000.0 * self.quality) as usize;
        if self.ps.len() < cap || (p.kind != Kind::Ember && self.ps.len() < 13_500) {
            self.ps.push(p);
        }
    }

    pub fn burst(&mut self, shell: u16, color: u16, x: f32, y: f32, seed: u32) {
        let mut r = Rng::new(seed);
        let q = self.quality * if self.calm { 0.7 } else { 1.0 };
        let s = self.scale() * (0.94 + 0.12 * r.f());
        let c = hue(color, &mut r);
        let mut c2 = if color == 7 { hue(7, &mut r) } else { mix(c, [1.0, 0.95, 0.85], 0.75) };
        if color == 7 && c2 == c {
            c2 = COLORS[0];
        }
        let base = P {
            kind: Kind::Star, x, y, z: 0.0, vx: 0.0, vy: 0.0, vz: 0.0, px: x, py: y,
            age: 0.0, life: 1.7, size: 0.0075 * s.max(0.75), drag: 2.2, grav: 0.1, c, glow: 1.0,
            emit: 0.0, tail: 0.0, phase: 0.0,
        };
        let radius = [0.25, 0.28, 0.26, 0.27, 0.22, 0.2, 0.2, 0.23][shell as usize & 7] * s;
        let count = [190, 130, 96, 15, 84, 100, 13, 120][shell as usize & 7];
        let n = if shell == PALM || shell == SPLIT { count } else { (count as f32 * q.max(0.5)) as usize };
        let (tilt, turn) = (0.35 + 0.5 * r.f(), r.f() * PI);
        for i in 0..n {
            let mut p = base;
            p.phase = r.f() * TAU;
            // even spread over a ball
            let z = 1.0 - 2.0 * (i as f32 + 0.5) / n as f32;
            let a = i as f32 * 2.399_963 + turn;
            let h = (1.0 - z * z).sqrt();
            let mut d = [h * a.cos(), h * a.sin(), z];
            let mut reach = radius * (0.93 + 0.1 * r.f());
            match shell {
                PEONY => {
                    p.life = 1.35 + 0.45 * r.f();
                    if i % 5 == 0 {
                        reach *= 0.45;
                        p.c = c2;
                    }
                }
                CHRYS => {
                    p.kind = Kind::Trail;
                    p.life = 1.7 + 0.4 * r.f();
                    p.emit = 34.0;
                    p.tail = 0.55;
                    if i % 4 == 0 {
                        p.c = c2;
                    }
                }
                WILLOW => {
                    p.kind = Kind::Trail;
                    p.life = 2.9 + 0.9 * r.f();
                    p.drag = 1.5;
                    p.grav = 0.2;
                    p.emit = 36.0;
                    p.tail = 0.95;
                    p.glow = 0.75;
                    p.size *= 0.85;
                    d[1] = d[1] * 0.85 + 0.15;
                }
                PALM => {
                    p.kind = Kind::Trail;
                    p.life = 1.9 + 0.3 * r.f();
                    p.drag = 1.9;
                    p.grav = 0.17;
                    p.emit = 110.0;
                    p.tail = 0.6;
                    p.size *= 1.7;
                    p.glow = 1.3;
                    d[2] *= 0.5;
                    d[1] = d[1] * 0.8 + 0.3;
                }
                RING => {
                    if i * 10 < n * 7 {
                        let a = i as f32 / (n as f32 * 0.7) * TAU;
                        let (u, v) = (a.cos(), a.sin() * tilt);
                        d = [u * turn.cos() - v * turn.sin(), u * turn.sin() + v * turn.cos(), a.sin() * 0.7];
                        reach = radius * 1.12;
                        p.size *= 1.15;
                    } else {
                        reach *= 0.42;
                        p.c = c2;
                    }
                    p.life = 1.5 + 0.35 * r.f();
                }
                CRACKLE => {
                    p.kind = Kind::Crackler;
                    p.life = 0.85 + 0.95 * r.f();
                    p.glow = 0.5;
                    p.size *= 0.8;
                    reach *= 0.55 + 0.6 * r.f();
                }
                SPLIT => {
                    p.kind = Kind::Splitter;
                    p.life = 0.62 + 0.1 * r.f();
                    p.emit = 60.0;
                    p.tail = 0.4;
                    p.size *= 1.4;
                    d[2] *= 0.4;
                }
                _ => {
                    let a = i as f32 / n as f32 * TAU;
                    let hx = 16.0 * a.sin().powi(3);
                    let hy = 13.0 * a.cos() - 5.0 * (2.0 * a).cos() - 2.0 * (3.0 * a).cos() - (4.0 * a).cos();
                    let lean = (turn - PI / 2.0) * 0.16;
                    let (hx, hy) = (hx / 16.0, (hy + 2.5) / 16.0);
                    d = [hx * lean.cos() - hy * lean.sin(), hx * lean.sin() + hy * lean.cos(), 0.0];
                    reach = radius * if i % 4 == 3 { 0.6 } else { 1.0 };
                    if i % 4 == 3 {
                        p.c = c2;
                    }
                    p.size *= 1.1;
                    p.life = 1.6 + 0.35 * r.f();
                }
            }
            let v = reach * p.drag;
            p.vx = d[0] * v;
            p.vy = d[1] * v;
            p.vz = d[2] * v;
            self.push(p);
        }
        self.flash(x, y, 0.17 * s, mix(c, [1.0; 3], 0.45), 1.0, 9.0);
        self.smoke(x, y, radius, &mut r);
        self.sounds.push(Sound { kind: 1.0, x, y, size: s, shell: shell as f32 });
        if shell == CRACKLE {
            self.sounds.push(Sound { kind: 2.0, x, y, size: s, shell: 0.85 });
        } else if shell == SPLIT {
            self.sounds.push(Sound { kind: 3.0, x, y, size: s, shell: 0.65 });
        }
    }

    fn flash(&mut self, x: f32, y: f32, size: f32, c: [f32; 3], k: f32, decay: f32) {
        if self.flashes.len() < 400 {
            self.flashes.push(Flash { x, y, size, c, k, decay });
        }
        if size > 0.05 {
            let k = if self.calm { 0.3 } else { 1.0 } * k;
            let old = self.light[0].max(self.light[1]).max(self.light[2]);
            let w = k / (old + k);
            self.light[3] += (x - self.light[3]) * w;
            self.light[4] += (y - self.light[4]) * w;
            for i in 0..3 {
                self.light[i] = (self.light[i] + c[i] * k * 0.8).min(1.5);
            }
        }
    }

    fn smoke(&mut self, x: f32, y: f32, radius: f32, r: &mut Rng) {
        for _ in 0..3 {
            if self.puffs.len() >= 72 {
                self.puffs.remove(0);
                self.puff_age.remove(0);
            }
            self.puffs.push(Puff {
                x: x + r.s() * radius * 0.45,
                y: y + r.s() * radius * 0.4,
                r: radius * (0.35 + 0.25 * r.f()),
                density: 0.0,
                seed: r.f(),
            });
            self.puff_age.push([0.0, 6.0 + 4.0 * r.f(), 0.012 + 0.02 * r.f()]);
        }
    }

    /// `quick` is for the countdown digits: they appear at once and leave soon.
    pub fn write(&mut self, x: f32, y: f32, hold: f32, quick: bool) {
        self.letters.clear();
        let mut r = Rng::new(99);
        for t in self.text_in.iter().take(MAX_TEXT) {
            let a = r.f() * TAU;
            let v = (0.25 + 0.75 * r.f().sqrt()) * 1.15 * self.scale();
            let (sx, sy) = if quick { (t[0] + r.s() * 0.03, t[1] + r.s() * 0.03) } else { (x, y) };
            let v = if quick { 0.05 } else { v };
            self.letters.push(Letter {
                x: sx, y: sy, px: sx, py: sy, vx: a.cos() * v, vy: a.sin() * v,
                tx: t[0], ty: t[1], c: [t[2], t[3], t[4]], phase: r.f() * TAU,
            });
        }
        self.text_age = if quick { 1.0 } else { 0.0 };
        self.text_hold = hold + self.text_age;
        if !quick {
            self.flash(x, y, 0.32 * self.scale(), [1.0, 0.85, 0.6], 1.3, 6.0);
            self.smoke(x, y, 0.25, &mut r);
            self.sounds.push(Sound { kind: 4.0, x, y, size: 1.3, shell: 0.0 });
        }
    }

    /// The letters fall at once.
    pub fn let_go(&mut self) {
        self.text_hold = self.text_hold.min(self.text_age);
    }

    /// The screen turned: letters already in the sky fly to the places in `text_in`.
    pub fn refit(&mut self) {
        let (old, new) = (self.letters.len(), self.text_in.len().min(MAX_TEXT));
        if old == 0 || new == 0 {
            return;
        }
        self.letters = (0..new)
            .map(|i| {
                let t = self.text_in[i];
                Letter { tx: t[0], ty: t[1], c: [t[2], t[3], t[4]], ..self.letters[i * old / new] }
            })
            .collect();
    }

    fn launch(&mut self, shell: u16, color: u16, x: f32, y: f32, seed: u32) {
        let mut r = Rng::new(seed ^ 0xA5A5);
        let x0 = x * 0.8 + r.s() * 0.04;
        self.rockets.push(Rocket { x0, x1: x, y1: y, age: 0.0, lead: LEAD, shell, color, seed, px: x0, py: 0.0 });
        self.sounds.push(Sound { kind: 0.0, x: x0, y, size: r.f(), shell: shell as f32 });
    }

    fn conduct(&mut self) {
        self.clock += DT;
        while let Some(e) = self.show.events.get(self.next).copied() {
            if e.t as f32 / TICKS - LEAD > self.clock {
                break;
            }
            let seed = self.show.seed as u32 * 256 + self.next as u32 + 1;
            self.next += 1;
            let (x, y) = self.place(e.x, e.y);
            self.launch(e.shell, e.color, x, y, seed);
        }
        if self.next < self.show.events.len() {
            return;
        }
        let end = self.length();
        self.text_at = end + if self.show.events.is_empty() { 0.4 } else { 3.0 };
        let has_text = !self.text_in.is_empty();
        if self.phase == Phase::Playing {
            if has_text && !self.text_sent && self.clock >= self.text_at - LEAD {
                self.text_sent = true;
                self.launch(99, 0, 0.0, 0.66, 4242);
            }
            if has_text && self.clock >= self.text_at {
                self.phase = Phase::Message;
            }
            if !has_text && self.clock >= end + 3.6 {
                self.phase = Phase::Done;
            }
        } else if self.phase == Phase::Message && self.clock >= self.text_at + HOLD + 1.6 {
            self.phase = Phase::Done;
        }
    }

    pub fn step(&mut self) {
        self.time += DT;
        if matches!(self.phase, Phase::Playing | Phase::Message) {
            self.conduct();
        }
        // climbing shells
        let mut open = vec![];
        let mut rockets = std::mem::take(&mut self.rockets);
        rockets.retain_mut(|k| {
            k.age += DT;
            let u = (k.age / k.lead).min(1.0);
            let e = 1.0 - (1.0 - u) * (1.0 - u) * (0.75 + 0.25 * (1.0 - u));
            let (px, py) = (k.px, k.py);
            k.px = k.x0 + (k.x1 - k.x0) * e + (u * 23.0 + k.x0 * 9.0).sin() * 0.0025 * (1.0 - u);
            k.py = k.y1 * e;
            let loud = 1.0 - u * 0.75;
            for i in 0..if u < 0.92 { 3 } else { 0 } {
                let f = i as f32 / 3.0;
                let (jx, jy, l) = (self.r.s(), self.r.f(), self.r.f());
                let (x, y) = (px + (k.px - px) * f, py + (k.py - py) * f);
                self.push(P {
                    kind: Kind::Ember, x, y, z: 0.0, vx: jx * 0.02, vy: -jy * 0.05, vz: 0.0, px: x, py: y,
                    age: 0.0, life: 0.18 + 0.4 * l, size: 0.0045, drag: 2.0, grav: 0.08,
                    c: [1.0, 0.6, 0.25], glow: 0.55 * loud, emit: 0.0, tail: 0.0, phase: l * TAU,
                });
            }
            if u >= 1.0 {
                open.push(*k);
            }
            u < 1.0
        });
        self.rockets = rockets;
        for k in open {
            if k.shell == 99 {
                self.write(k.x1, k.y1, HOLD, false);
                self.fountain = HOLD - 1.0;
                self.sounds.push(Sound { kind: 5.0, x: 0.0, y: 0.0, size: 1.0, shell: HOLD - 1.0 });
            } else {
                self.burst(k.shell, k.color, k.x1, k.y1, k.seed);
            }
        }
        self.sparks();
        self.fountains();
        self.write_step();
        for f in &mut self.flashes {
            f.k *= (-f.decay * DT).exp();
        }
        self.flashes.retain(|f| f.k > 0.02);
        for i in 0..3 {
            self.light[i] *= (-3.2 * DT).exp();
        }
        let mut i = 0;
        while i < self.puffs.len() {
            let a = &mut self.puff_age[i];
            a[0] += DT;
            let u = a[0] / a[1];
            if u >= 1.0 {
                self.puff_age.remove(i);
                self.puffs.remove(i);
                continue;
            }
            let p = &mut self.puffs[i];
            p.x += (0.016 + a[2] * 0.5) * DT;
            p.y -= 0.006 * DT;
            p.r += (a[2] + 0.05 * (-a[0]).exp()) * DT;
            p.density = (a[0] * 1.6).min(1.0) * (1.0 - u) * (1.0 - u);
            i += 1;
        }
    }

    fn sparks(&mut self) {
        let mut born: Vec<P> = vec![];
        let mut pops: Vec<(f32, f32, [f32; 3])> = vec![];
        let mut ps = std::mem::take(&mut self.ps);
        let q = self.quality;
        let r = &mut self.r;
        ps.retain_mut(|p| {
            p.age += DT;
            p.px = p.x;
            p.py = p.y;
            let k = (-p.drag * DT).exp();
            p.vx *= k;
            p.vy = p.vy * k - p.grav * DT;
            p.vz *= k;
            p.x += p.vx * DT;
            p.y += p.vy * DT;
            p.z += p.vz * DT;
            if p.y < 0.0 {
                return false;
            }
            let u = p.age / p.life;
            if p.emit > 0.0 && u < 0.86 && p.age > 0.04 {
                let mut want = p.emit * q * DT * (1.0 - u * 0.5);
                while r.f() < want {
                    want -= 1.0;
                    let f = r.f();
                    let (x, y) = (p.px + (p.x - p.px) * f, p.py + (p.y - p.py) * f);
                    born.push(P {
                        kind: Kind::Ember, x: x + r.s() * p.size * 0.35, y: y + r.s() * p.size * 0.35, z: p.z,
                        vx: p.vx * 0.12 + r.s() * 0.008, vy: p.vy * 0.12 + r.s() * 0.008, vz: 0.0, px: x, py: y,
                        age: 0.0, life: p.tail * (0.45 + 0.8 * r.f()), size: p.size * 0.55, drag: 1.6,
                        grav: 0.05, c: mix(p.c, COLORS[0], 0.35), glow: p.glow * 0.42, emit: 0.0, tail: 0.0,
                        phase: r.f() * TAU,
                    });
                }
            }
            if u < 1.0 {
                return true;
            }
            if p.kind == Kind::Crackler {
                pops.push((p.x, p.y, mix(p.c, [1.0; 3], 0.6)));
                for _ in 0..(5.0 * q) as usize {
                    let (a, v) = (r.f() * TAU, 0.1 + 0.22 * r.f());
                    born.push(P {
                        kind: Kind::Star, vx: a.cos() * v, vy: a.sin() * v, age: 0.0, life: 0.14 + 0.2 * r.f(),
                        size: p.size * 0.75, drag: 5.0, c: mix(p.c, [1.0, 0.95, 0.85], 0.6), glow: 0.9, ..*p
                    });
                }
            }
            if p.kind == Kind::Splitter {
                pops.push((p.x, p.y, p.c));
                let turn = r.f() * TAU;
                for i in 0..5 {
                    let a = turn + i as f32 / 5.0 * TAU;
                    let v = 0.3;
                    born.push(P {
                        kind: Kind::Trail, vx: p.vx * 0.3 + a.cos() * v, vy: p.vy * 0.3 + a.sin() * v, age: 0.0,
                        life: 0.95 + 0.3 * r.f(), size: p.size * 0.72, emit: 46.0, tail: 0.35, drag: 2.6, ..*p
                    });
                }
            }
            false
        });
        self.ps = ps;
        for p in born {
            self.push(p);
        }
        let calm = self.calm;
        for (x, y, c) in pops {
            self.flash(x, y, 0.024, c, if calm { 0.35 } else { 0.9 }, 22.0);
        }
    }

    fn fountains(&mut self) {
        if self.fountain <= 0.0 {
            return;
        }
        self.fountain -= DT;
        let n = if self.aspect > 1.1 { 7 } else { 5 };
        let power = (self.fountain * 1.5).min(1.0);
        for i in 0..n {
            let x = (i as f32 / (n - 1) as f32 - 0.5) * 2.0 * self.half();
            for _ in 0..(4.0 * self.quality).ceil() as usize {
                let (a, v, l) = (self.r.s() * self.r.f() * 0.4, 0.35 + 0.2 * self.r.f(), self.r.f());
                self.push(P {
                    kind: Kind::Star, x, y: 0.004, z: 0.0, vx: a * v, vy: v * power.max(0.4), vz: 0.0, px: x, py: 0.004,
                    age: 0.0, life: 0.55 + 0.6 * l, size: 0.0042, drag: 0.9, grav: 0.42,
                    c: mix(COLORS[0], COLORS[1], l * 0.4), glow: 0.5, emit: 0.0, tail: 0.0, phase: l * TAU,
                });
            }
        }
    }

    fn write_step(&mut self) {
        if self.text_age < 0.0 {
            return;
        }
        self.text_age += DT;
        let pull = ((self.text_age - 0.32) / 1.0).clamp(0.0, 1.0);
        let (k, d) = (70.0 * pull * pull, 2.0 + 13.0 * pull);
        for l in &mut self.letters {
            l.px = l.x;
            l.py = l.y;
            l.vx += ((l.tx - l.x) * k - l.vx * d) * DT;
            l.vy += ((l.ty - l.y) * k - l.vy * d - 0.12 * (1.0 - pull)) * DT;
            l.x += l.vx * DT;
            l.y += l.vy * DT;
        }
        if self.text_age > self.text_hold {
            self.text_age = -1.0;
            let mut letters = std::mem::take(&mut self.letters);
            for l in letters.drain(..) {
                let (a, b, f) = (self.r.s(), self.r.s(), self.r.f());
                self.push(P {
                    kind: Kind::Star, x: l.x, y: l.y, z: 0.0, vx: a * 0.05, vy: 0.02 + b * 0.05, vz: 0.0, px: l.x, py: l.y,
                    age: 0.0, life: 0.5 + 1.3 * f, size: 0.005, drag: 1.0, grav: 0.16, c: l.c, glow: 0.8,
                    emit: 0.0, tail: 0.0, phase: l.phase,
                });
            }
        }
    }

    /// Fills `verts` for the renderer.
    pub fn draw(&mut self) {
        let mut out = std::mem::take(&mut self.verts);
        out.clear();
        let time = self.time;
        let calm = self.calm;
        fn put(out: &mut Vec<Vert>, a: [f32; 4], size: f32, c: [f32; 3], k: f32) {
            // several dots per frame along the way, so that fast sparks draw lines
            let d = ((a[0] - a[2]).powi(2) + (a[1] - a[3]).powi(2)).sqrt();
            let n = (d / (size * 0.5)).ceil().clamp(1.0, 6.0) as usize;
            let top = c[0].max(c[1]).max(c[2]).max(1e-3);
            let k = (k * top / (n as f32).sqrt()).clamp(0.0, 4.0);
            let b = |v: f32| (v / top * 255.0) as u32;
            let rgba = b(c[0]) | b(c[1]) << 8 | b(c[2]) << 16 | ((k / 4.0 * 255.0).ceil() as u32) << 24;
            for i in 0..n {
                if out.len() >= MAX_VERTS {
                    return;
                }
                let f = i as f32 / n as f32;
                out.push(Vert { x: a[0] + (a[2] - a[0]) * f, y: a[1] + (a[3] - a[1]) * f, size, rgba });
            }
        }
        for p in &self.ps {
            let u = p.age / p.life;
            let mut k = p.glow * (1.0 - u * u) * if u > 0.7 { (1.0 - u) / 0.3 } else { 1.0 };
            let blink = (time * 31.0 + p.phase * 7.0).sin();
            if !calm && (p.kind == Kind::Ember || u > 0.6) {
                k *= 0.65 + 0.55 * blink;
            }
            let near = 1.0 + (p.z * 1.4).clamp(-0.5, 0.5);
            let hot = (1.0 - p.age / 0.22).max(0.0) * if p.kind == Kind::Ember { 0.3 } else { 0.8 };
            put(&mut out, [p.x, p.y, p.px, p.py], p.size * near, mix(p.c, [1.0; 3], hot), k * near * (1.0 + hot * 0.8));
        }
        for l in &self.letters {
            let t = self.text_age;
            let tw = if calm { 0.0 } else { (time * 7.0 + l.phase * 5.0).sin() };
            let settle = (t - 0.9).clamp(0.0, 1.0);
            let k = 0.42 + 0.2 * tw + 0.1 * (l.phase * 9.0).sin() + 0.5 * (1.0 - settle);
            put(&mut out, [l.x, l.y, l.px, l.py], self.text_gap.clamp(0.0045, 0.0095), l.c, k);
        }
        for f in &self.flashes {
            let k = if calm && f.size > 0.05 { 0.35 } else { 1.0 };
            put(&mut out, [f.x, f.y, f.x, f.y], f.size, f.c, f.k * k);
        }
        self.verts = out;
    }
}
