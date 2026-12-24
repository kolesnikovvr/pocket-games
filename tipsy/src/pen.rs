//! Turns a pen path into an outline, after bending it by the amount of drink.

use crate::letters::{MARKED, ROWS, TAILED};
use std::f64::consts::PI;

pub type P = (f64, f64);

/// Half the pen width of upright strokes; horizontal ones are thinner.
pub const HALF: f64 = 46.0;
const THIN: f64 = 0.2;
/// Lifts the pen so that the outline, not its middle, stands on the baseline.
const LIFT: f64 = 40.0;
/// Levels above sober.
pub const LEVELS: usize = 7;

#[derive(Clone, Debug)]
pub enum Seg {
    Line(P, P),
    Cubic(P, P, P, P),
}

#[derive(Clone, Default)]
pub struct Drawing {
    pub width: f64,
    pub left: f64,
    pub right: f64,
    /// Strokes without corners; closed ones end where they start.
    pub strokes: Vec<Vec<Seg>>,
    pub dots: Vec<(f64, f64, f64)>,
}

/// One point of a TrueType contour.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Pt {
    pub x: i16,
    pub y: i16,
    pub on: bool,
}

pub struct Outline {
    pub contours: Vec<Vec<Pt>>,
    pub advance: u16,
}

/// Sine from plain arithmetic: the one in the system library differs between Windows and WebAssembly
/// in the last bit, and then the font from the page would not be the font in the repository.
fn sin(x: f64) -> f64 {
    let x = x - (x / (2.0 * PI)).round() * 2.0 * PI;
    let (mut term, mut sum) = (x, x);
    for k in 1..14 {
        term *= -x * x / ((2 * k) * (2 * k + 1)) as f64;
        sum += term;
    }
    sum
}
fn cos(x: f64) -> f64 {
    sin(x + PI / 2.0)
}
fn hypot(x: f64, y: f64) -> f64 {
    (x * x + y * y).sqrt()
}

/// Small seeded generator (SplitMix64), so every build gives the same font.
struct Rng(u64);
impl Rng {
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        ((z ^ (z >> 31)) >> 11) as f64 / (1u64 << 53) as f64
    }
    fn range(&mut self, a: f64, b: f64) -> f64 {
        a + (b - a) * self.next()
    }
}

fn row(c: char) -> Option<&'static crate::letters::Row> {
    ROWS.iter().find(|r| r.0.contains(c))
}

/// Every character of the font, in glyph order (space is added by the font writer).
pub fn characters() -> Vec<char> {
    let mut v: Vec<char> = ROWS.iter().flat_map(|r| r.0.chars()).collect();
    for (_, pairs) in MARKED.iter().chain(TAILED) {
        v.extend(pairs.chars().step_by(2));
    }
    v.sort_unstable();
    v.dedup();
    v
}

pub fn drawing(c: char) -> Option<Drawing> {
    if let Some(r) = row(c) {
        let side = |k: char| match k {
            's' => 58.0,
            'r' => 40.0,
            _ => 14.0,
        };
        let mut d = Drawing {
            width: r.1 as f64,
            left: side(r.2),
            right: side(r.3),
            ..Default::default()
        };
        trace(r.4, 0.0, 0.0, &mut d);
        return Some(d);
    }
    for (list, below) in [(MARKED, false), (TAILED, true)] {
        for (mark, pairs) in list {
            let all: Vec<char> = pairs.chars().collect();
            if let Some(p) = all.chunks(2).find(|p| p[0] == c) {
                let mut d = drawing(p[1])?;
                let tail = "ąęĄĘ".contains(c);
                let x = if tail { d.width } else { d.width / 2.0 };
                let y = match (below, p[1].is_lowercase()) {
                    (true, _) => 0.0,
                    (_, true) => 558.0,
                    _ => 750.0,
                };
                // hats wider than a narrow letter need room
                let need = if below { 0.0 } else { 105.0 - d.width / 2.0 };
                d.left = d.left.max(need);
                d.right = d.right.max(need);
                trace(mark, x, y, &mut d);
                return Some(d);
            }
        }
    }
    None
}

const K: f64 = 0.575;

fn trace(path: &str, ox: f64, oy: f64, d: &mut Drawing) {
    let mut words = path.split_whitespace();
    let (mut ox, mut oy) = (ox, oy);
    let mut at = (0.0, 0.0);
    let mut segs: Vec<Seg> = Vec::new();
    while let Some(w) = words.next() {
        if let Some(c) = w.strip_prefix('@') {
            split(&mut segs, d);
            let r = row(c.chars().next().unwrap()).unwrap();
            trace(r.4, ox, oy, d);
            continue;
        }
        let first: f64 = w[1..].parse().expect("number after command");
        let mut n = || -> f64 { words.next().unwrap().parse().unwrap() };
        match &w[..1] {
            "T" => {
                ox += first;
                oy += n();
            }
            "M" => {
                split(&mut segs, d);
                at = (first + ox, n() + oy);
            }
            "L" => {
                let p = (first + ox, n() + oy);
                segs.push(Seg::Line(at, p));
                at = p;
            }
            "H" | "V" => {
                let p = (first + ox, n() + oy);
                let (dx, dy) = ((p.0 - at.0) * K, (p.1 - at.1) * K);
                segs.push(if w.starts_with('H') {
                    Seg::Cubic(at, (at.0 + dx, at.1), (p.0, p.1 - dy), p)
                } else {
                    Seg::Cubic(at, (at.0, at.1 + dy), (p.0 - dx, p.1), p)
                });
                at = p;
            }
            "C" => {
                let a = (first + ox, n() + oy);
                let b = (n() + ox, n() + oy);
                let p = (n() + ox, n() + oy);
                segs.push(Seg::Cubic(at, a, b, p));
                at = p;
            }
            "O" => {
                split(&mut segs, d);
                let (cx, cy, rx, ry) = (first + ox, n() + oy, n(), n());
                let (kx, ky) = (rx * K, ry * K);
                let (l, r, t, b) = (cx - rx, cx + rx, cy + ry, cy - ry);
                segs.push(Seg::Cubic((cx, t), (cx + kx, t), (r, cy + ky), (r, cy)));
                segs.push(Seg::Cubic((r, cy), (r, cy - ky), (cx + kx, b), (cx, b)));
                segs.push(Seg::Cubic((cx, b), (cx - kx, b), (l, cy - ky), (l, cy)));
                segs.push(Seg::Cubic((l, cy), (l, cy + ky), (cx - kx, t), (cx, t)));
                split(&mut segs, d);
            }
            "D" => d.dots.push((first + ox, n() + oy, n())),
            other => panic!("unknown command {other}"),
        }
    }
    split(&mut segs, d);
}

fn norm(a: P) -> P {
    let l = hypot(a.0, a.1).max(1e-9);
    (a.0 / l, a.1 / l)
}
fn sub(a: P, b: P) -> P {
    (a.0 - b.0, a.1 - b.1)
}

fn ends(s: &Seg) -> (P, P) {
    match *s {
        Seg::Line(a, b) => (norm(sub(b, a)), norm(sub(b, a))),
        Seg::Cubic(a, b, c, d) => (norm(sub(b, a)), norm(sub(d, c))),
    }
}

/// Cuts a path at its corners: round pen ends then make round joins.
fn split(segs: &mut Vec<Seg>, d: &mut Drawing) {
    let mut cur: Vec<Seg> = Vec::new();
    for s in segs.drain(..) {
        if let Some(prev) = cur.last() {
            let (a, b) = (ends(prev).1, ends(&s).0);
            if a.0 * b.0 + a.1 * b.1 < 0.96 {
                d.strokes.push(std::mem::take(&mut cur));
            }
        }
        cur.push(s);
    }
    if !cur.is_empty() {
        d.strokes.push(cur);
    }
}

/// How a letter has been bent.
struct Pose {
    width: f64,
    angle: f64,
    skew: f64,
    sx: f64,
    sy: f64,
    sag: f64,
    phase: [f64; 3],
    lift: f64,
    pen: f64,
}

impl Pose {
    fn new(c: char, width: f64, level: usize, alt: usize) -> Pose {
        let mut r = Rng((c as u64) << 8 | (level as u64) << 4 | alt as u64);
        r.next();
        // degrees of lean, per level
        let lean = [0.0, 3.0, 6.0, 9.0, 13.0, 17.0, 25.0, 37.0][level];
        let sag = [0.0, 5.0, 11.0, 18.0, 25.0, 31.0, 37.0, 42.0][level];
        let jump = [0.0, 6.0, 16.0, 30.0, 44.0, 56.0, 90.0, 125.0][level];
        let grow = [0.0, 0.02, 0.05, 0.09, 0.12, 0.15, 0.2, 0.25][level];
        let dir = if alt == 0 { -1.0 } else { 1.0 };
        // a wide letter turned as far as a narrow one takes over the line
        let calm = (520.0 / (width + 300.0)).min(1.0);
        // Some letters turn into others when they fall. From level 5 on they keep part of
        // their manners: (lean, bend, how flat they may be squeezed).
        let (tame, stiff, flat): (f64, f64, f64) = match c {
            // a cross on its side is a plus
            'x' | 'X' | 'х' | 'Х' | '+' | '×' => (0.4, 1.0, 0.8),
            // a bent stick is a bracket, a fallen one a slash
            'l' | 'I' | 'i' | 'ı' | 'і' | 'І' | '1' | '|' | '/' | '\\' | '(' | ')' | '[' | ']' => (0.45, 0.25, 0.95),
            // short d is a, short h is n, short f is r
            'd' | 'h' | 'f' | 'b' | 'k' | 't' | 'đ' | 'ł' => (0.5, 0.45, 1.06),
            'j' | '?' | '!' | '7' | '6' | '9' | '1'..='4' | 'v' | 'u' | 'n' | 'r' | 'y' | 'q' => (0.55, 0.55, 0.95),
            'л' | 'и' | 'й' | 'ш' | 'щ' | 'н' | 'п' | 'г' | 'ґ' | 'ц' | 'ч' | 'т' | 'м' | 'к' | 'у' | 'ў' | 'ь' | 'ъ' | 'ы' | 'д' => (0.5, 0.45, 0.95),
            'Л' | 'И' | 'Й' | 'Ш' | 'Щ' | 'Н' | 'П' | 'Г' | 'Ґ' | 'Ц' | 'Ч' | 'У' | 'Ў' | 'Ь' | 'Ъ' | 'Ы' | 'Д' => (0.55, 0.5, 0.95),
            'N' | 'Z' | 'z' | 'H' | 'L' | 'J' | 'F' | 'V' | 'U' => (0.6, 0.6, 0.9),
            _ => (0.9, 0.9, 0.8),
        };
        let (tame, stiff, flat) = if level > 4 { (tame, stiff, flat) } else { (tame.sqrt(), stiff.sqrt(), 0.0) };
        Pose {
            width,
            angle: dir * r.range(0.45, 1.0) * lean * calm * tame * PI / 180.0,
            skew: r.range(-1.0, 1.0) * lean * 0.45 * tame * PI / 180.0,
            sx: 1.0 + r.range(-0.6, 1.0) * grow,
            // late in the evening letters take turns to stretch up and to sink
            sy: (1.0 + r.range(-1.0, 0.6) * grow + if level > 4 { dir * 0.13 } else { 0.0 }).max(flat),
            sag: sag * r.range(0.7, 1.0) * stiff,
            phase: [r.range(0.0, 2.0 * PI), r.range(0.0, 2.0 * PI), r.range(0.0, 1.0)],
            lift: r.range(-1.0, 1.0) * jump,
            pen: 1.0 + r.range(-1.0, 1.0) * grow * 0.8,
        }
    }

    fn bend(&self, p: P) -> P {
        let x = p.0 + self.sag * (sin(p.1 / 125.0 + self.phase[0]));
        let y = p.1 + self.sag * 0.7 * (sin(p.0 / 115.0 + self.phase[1]));
        let (x, y) = ((x - self.width / 2.0) * self.sx, y * self.sy);
        let x = x + y * sin(self.skew) / cos(self.skew);
        let (s, c) = (sin(self.angle), cos(self.angle));
        (x * c - y * s + self.width / 2.0, x * s + y * c)
    }
}

/// Point and direction on the path after bending.
type Sample = (P, P);

fn samples(stroke: &[Seg], pose: Option<&Pose>) -> Vec<Sample> {
    let mut out: Vec<Sample> = Vec::new();
    let mut put = |p: P, t: P| {
        out.push(match pose {
            None => (p, t),
            Some(q) => {
                let a = q.bend((p.0 - t.0, p.1 - t.1));
                let b = q.bend((p.0 + t.0, p.1 + t.1));
                (q.bend(p), norm(sub(b, a)))
            }
        })
    };
    for (i, s) in stroke.iter().enumerate() {
        let (from, to) = ends(s);
        match *s {
            Seg::Line(a, b) => {
                let len = hypot(b.0 - a.0, b.1 - a.1);
                let n = if pose.is_none() { 1 } else { ((len / 190.0).round() as usize).max(1) };
                for k in (if i == 0 { 0 } else { 1 })..=n {
                    let t = k as f64 / n as f64;
                    put((a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t), from);
                }
            }
            Seg::Cubic(a, b, c, d) => {
                let len = hypot(b.0 - a.0, b.1 - a.1) + hypot(c.0 - b.0, c.1 - b.1) + hypot(d.0 - c.0, d.1 - c.1);
                let n = if len > 420.0 { 3 } else { 2 };
                for k in (if i == 0 { 0 } else { 1 })..=n {
                    let t = k as f64 / n as f64;
                    let u = 1.0 - t;
                    let f = |a: f64, b: f64, c: f64, d: f64| {
                        u * u * u * a + 3.0 * u * u * t * b + 3.0 * u * t * t * c + t * t * t * d
                    };
                    let g = |a: f64, b: f64, c: f64, d: f64| {
                        u * u * (b - a) + 2.0 * u * t * (c - b) + t * t * (d - c)
                    };
                    let tan = if k == 0 {
                        from
                    } else if k == n {
                        to
                    } else {
                        norm((g(a.0, b.0, c.0, d.0), g(a.1, b.1, c.1, d.1)))
                    };
                    put((f(a.0, b.0, c.0, d.0), f(a.1, b.1, c.1, d.1)), tan);
                }
            }
        }
    }
    out
}

/// Where the curve between two samples keeps its control point.
fn control(a: Sample, b: Sample) -> P {
    let ((p, t), (q, u)) = (a, b);
    let mid = ((p.0 + q.0) / 2.0, (p.1 + q.1) / 2.0);
    let det = t.0 * u.1 - t.1 * u.0;
    if det.abs() < 0.03 {
        return mid;
    }
    let d = sub(q, p);
    let len = hypot(d.0, d.1);
    let s = (d.0 * u.1 - d.1 * u.0) / det;
    let r = (d.0 * t.1 - d.1 * t.0) / det;
    // the crossing must lie ahead of a and behind b
    if s < 0.0 || r > 0.0 || s > 2.0 * len || -r > 2.0 * len {
        return mid;
    }
    (p.0 + t.0 * s, p.1 + t.1 * s)
}

type Raw = Vec<(P, bool)>;

fn side(sm: &[Sample], half: f64, sign: f64, out: &mut Raw) {
    let moved: Vec<Sample> = sm
        .iter()
        .map(|&(p, t)| {
            let h = half * (1.0 - THIN * t.0.abs()) * sign;
            ((p.0 - t.1 * h, p.1 + t.0 * h), t)
        })
        .collect();
    let list: Vec<Sample> = if sign > 0.0 {
        moved
    } else {
        moved.into_iter().rev().map(|(p, t)| (p, (-t.0, -t.1))).collect()
    };
    for (i, s) in list.iter().enumerate() {
        if i > 0 {
            out.push((control(list[i - 1], *s), false));
        }
        out.push((s.0, true));
    }
}

fn cap(end: Sample, half: f64, out: &mut Raw) {
    let (p, t) = end;
    let h = half * (1.0 - THIN * t.0.abs());
    let f = h * 0.92;
    out.push(((p.0 - t.1 * h + t.0 * f, p.1 + t.0 * h + t.1 * f), false));
    out.push(((p.0 + t.1 * h + t.0 * f, p.1 - t.0 * h + t.1 * f), false));
}

fn ink(d: &Drawing, pose: Option<&Pose>, half: f64, shift: P, out: &mut Vec<Raw>) {
    let from = out.len();
    for s in &d.strokes {
        let sm = samples(s, pose);
        let (a, b) = (sm[0], sm[sm.len() - 1]);
        // compare before bending: a closed path closes exactly
        let closed = s.len() > 2 && hypot(a.0 .0 - b.0 .0, a.0 .1 - b.0 .1) < 0.01;
        if closed {
            for sign in [1.0, -1.0] {
                let mut c = Raw::new();
                side(&sm, half, sign, &mut c);
                c.pop(); // same as the first
                out.push(c);
            }
        } else {
            let mut c = Raw::new();
            side(&sm, half, 1.0, &mut c);
            cap(b, half, &mut c);
            side(&sm, half, -1.0, &mut c);
            cap((a.0, (-a.1 .0, -a.1 .1)), half, &mut c);
            out.push(c);
        }
    }
    for &(x, y, r) in &d.dots {
        let c = pose.map_or((x, y), |p| p.bend((x, y)));
        let r = r * half / HALF;
        // clockwise, control points of a quadratic circle in eight arcs
        out.push(
            (0..8)
                .map(|i| {
                    let a = -(i as f64) * PI / 4.0;
                    ((c.0 + cos(a) * r / cos(PI / 8.0), c.1 + sin(a) * r / cos(PI / 8.0)), false)
                })
                .collect(),
        );
    }
    for c in &mut out[from..] {
        for (p, _) in c.iter_mut() {
            p.0 += shift.0;
            p.1 += shift.1;
        }
    }
}

/// Rounds, then drops points that the format can work out by itself.
fn tidy(raw: &Raw) -> Vec<Pt> {
    let v: Vec<Pt> = raw
        .iter()
        .map(|&((x, y), on)| Pt { x: x.round() as i16, y: y.round() as i16, on })
        .collect();
    let n = v.len();
    let mut keep = vec![true; n];
    // control points in the middle of a straight line
    for i in 0..n {
        let (a, b, c) = (v[(i + n - 1) % n], v[i], v[(i + 1) % n]);
        if !b.on && a.on && c.on {
            let (dx, dy) = ((c.x - a.x) as f64, (c.y - a.y) as f64);
            let off = ((b.x - a.x) as f64 * dy - (b.y - a.y) as f64 * dx).abs() / hypot(dx, dy).max(1.0);
            if off < 1.2 {
                keep[i] = false;
            }
        }
    }
    let v: Vec<Pt> = v.iter().zip(&keep).filter(|p| *p.1).map(|p| *p.0).collect();
    let n = v.len();
    let mut keep = vec![true; n];
    for i in 0..n {
        let (a, b, c) = (v[(i + n - 1) % n], v[i], v[(i + 1) % n]);
        if b.on && !a.on && !c.on {
            let ex = (a.x + c.x) as f64 / 2.0 - b.x as f64;
            let ey = (a.y + c.y) as f64 / 2.0 - b.y as f64;
            keep[i] = hypot(ex, ey) > 2.0;
        }
    }
    v.iter().zip(&keep).filter(|p| *p.1).map(|p| *p.0).collect()
}

/// Draws one character at one level of drink (0 = sober); `alt` picks which way it leans.
pub fn outline(c: char, level: usize, alt: usize) -> Option<Outline> {
    let d = drawing(c)?;
    let natural = d.width + 2.0 * HALF + d.left + d.right;
    let mut raw = Vec::new();
    if level == 0 {
        ink(&d, None, HALF, (HALF + d.left, LIFT), &mut raw);
        return Some(finish(&raw, natural));
    }
    let pose = Pose::new(c, d.width, level, alt);
    let half = HALF * pose.pen;
    ink(&d, Some(&pose), half, (0.0, 0.0), &mut raw);
    let low = |raw: &[Raw]| raw.iter().flatten().map(|p| p.0 .1).fold(f64::MAX, f64::min);
    let left = |raw: &[Raw]| raw.iter().flatten().map(|p| p.0 .0).fold(f64::MAX, f64::min);
    let right = |raw: &[Raw]| raw.iter().flatten().map(|p| p.0 .0).fold(f64::MIN, f64::max);
    // A leaning letter stands on its lowest corner, as it did when it was sober.
    let mut sober = Vec::new();
    ink(&d, None, HALF, (0.0, LIFT), &mut sober);
    let top = |raw: &[Raw]| raw.iter().flatten().map(|p| p.0 .1).fold(f64::MIN, f64::max);
    // Some programs cut off what sticks out of the line box.
    let dy = (low(&sober) - low(&raw) + pose.lift).min(1085.0 - top(&raw)).max(-405.0 - low(&raw));
    let (l, r) = (left(&raw), right(&raw));
    // Neighbours may bump, but never sit on each other.
    let gap = 0.75 * (d.left + d.right).min(90.0) + 6.0;
    let advance = (r - l + gap).max(natural * 0.8);
    let dx = (advance - (r - l)) / 2.0 - l;
    for c in &mut raw {
        for (p, _) in c.iter_mut() {
            p.0 += dx;
            p.1 += dy;
        }
    }
    Some(finish(&raw, advance))
}

fn finish(raw: &[Raw], advance: f64) -> Outline {
    Outline {
        contours: raw.iter().map(tidy).filter(|c| c.len() > 2).collect(),
        advance: advance.round() as u16,
    }
}
