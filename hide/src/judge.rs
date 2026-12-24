//! The verdict. Everything here reads only two pictures: the painted creature and the wall it covers.
use crate::body::{BH, BW};
type V = [f32; 3];

pub fn oklab(r: f32, g: f32, b: f32) -> V {
    let f = |c: f32| if c <= 0.04045 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) };
    let (r, g, b) = (f(r), f(g), f(b));
    let l = (0.41222147 * r + 0.53633254 * g + 0.051445995 * b).cbrt();
    let m = (0.2119035 * r + 0.6806995 * g + 0.10739696 * b).cbrt();
    let s = (0.08830246 * r + 0.28171884 * g + 0.6299787 * b).cbrt();
    [0.21045426 * l + 0.7936178 * m - 0.004072047 * s, 1.9779985 * l - 2.4285922 * m + 0.4505937 * s, 0.025904037 * l + 0.78277177 * m - 0.80867577 * s]
}
/// two pixels a unit, RGBA -> one Lab value a unit
pub fn to_lab(img: &[u8], m: &[bool]) -> Vec<V> {
    let mut o = vec![[0.; 3]; BW * BH];
    for j in 0..BH {
        for i in 0..BW {
            if !m[j * BW + i] { continue; }
            let mut s = [0f32; 3];
            for (a, b) in [(0, 0), (1, 0), (0, 1), (1, 1)] {
                let q = ((j * 2 + b) * BW * 2 + i * 2 + a) * 4;
                for k in 0..3 { s[k] += img[q + k] as f32 / 1020.; }
            }
            o[j * BW + i] = oklab(s[0], s[1], s[2]);
        }
    }
    o
}
/// gaussian blur that only looks inside the mask
fn blur<const N: usize>(src: &[[f32; N]], m: &[bool], sigma: f32) -> Vec<[f32; N]> { blur_by(src, m, sigma, 1) }
/// with step 2 only every second pixel each way is read and written
fn blur_by<const N: usize>(src: &[[f32; N]], m: &[bool], sigma: f32, step: usize) -> Vec<[f32; N]> {
    let r = (sigma * 1.25).ceil() as i32 * 2;
    let k: Vec<f32> = (-r..=r).map(|i| (-(i * i) as f32 / (2. * sigma * sigma)).exp()).collect();
    let n = BW * BH;
    let inside: Vec<usize> = (0..n).filter(|q| m[*q]).collect();
    let (x0, x1) = (inside.iter().map(|q| q % BW).min().unwrap_or(0) & !1, inside.iter().map(|q| q % BW).max().unwrap_or(0) + 1);
    let (y0, y1) = (inside.first().map_or(0, |q| q / BW) & !1, inside.last().map_or(0, |q| q / BW) + 1);
    let (mut a, mut wa) = (vec![[0f32; N]; n], vec![0f32; n]);
    for j in (y0..y1).step_by(step) {
        for i in (x0..x1).step_by(step) {
            for d in (-r..=r).step_by(step) {
                let x = i as i32 + d;
                if x < 0 || x >= BW as i32 { continue; }
                let q = j * BW + x as usize;
                if !m[q] { continue; }
                let w = k[(d + r) as usize];
                wa[j * BW + i] += w;
                for c in 0..N { a[j * BW + i][c] += w * src[q][c]; }
            }
        }
    }
    let mut o = vec![[0f32; N]; n];
    for j in (y0..y1).step_by(step) {
        for i in (x0..x1).step_by(step) {
            if !m[j * BW + i] { continue; }
            let mut ww = 0.;
            let mut s = [0f32; N];
            for d in (-r..=r).step_by(step) {
                let y = j as i32 + d;
                if y < 0 || y >= BH as i32 { continue; }
                let q = y as usize * BW + i;
                let w = k[(d + r) as usize];
                ww += w * wa[q];
                for c in 0..N { s[c] += w * a[q][c]; }
            }
            for c in 0..N { o[j * BW + i][c] = s[c] / ww.max(1e-6); }
        }
    }
    o
}
fn dist2(a: &V, b: &V) -> f32 {
    let d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    d[0] * d[0] + d[1] * d[1] + d[2] * d[2]
}
fn dist(a: &V, b: &V) -> f32 {
    dist2(a, b).sqrt()
}
fn ramp(d: f32, lo: f32, hi: f32) -> f32 {
    ((d - lo) / (hi - lo)).clamp(0., 1.)
}

#[derive(Default)]
pub struct Verdict {
    /// 0..1, 1 = cannot be told apart: whole, colour, pattern, outline
    pub total: f32,
    pub parts: [f32; 3],
    /// 0..1 for the picture shown afterwards
    pub heat: Vec<f32>,
    /// what each square unit adds to 1 - total; the lens adds these up
    pub share: Vec<f32>,
}
/// how much each inspector cares for colour, pattern, outline; the last one has all three pairs of eyes
pub const EYES: [[f32; 3]; 4] = [[0.80, 0.10, 0.10], [0.10, 0.80, 0.10], [0.08, 0.12, 0.80], [0.34, 0.34, 0.32]];

/// The verdict in small steps, so that a slow phone does not miss a frame while it is worked out.
#[derive(Default)]
pub struct Job {
    at: usize,
    eyes: usize,
    loose: bool,
    m: Vec<bool>,
    rim: Vec<bool>,
    p: Vec<V>,
    t: Vec<V>,
    pb: Vec<V>,
    tb: Vec<V>,
    p1: Vec<V>,
    t1: Vec<V>,
    ts: Vec<[f32; 4]>,
    tw: Vec<[f32; 4]>,
    pw: Vec<[f32; 4]>,
    best: Vec<f32>,
    na: f32,
    nr: f32,
    sum: [f32; 3],
    pub out: Verdict,
}
const N: usize = BW * BH;
const SHIFTS: [(i32, i32); 13] = [(0, 0), (2, 0), (-2, 0), (0, 2), (0, -2), (4, 0), (-4, 0), (0, 4), (0, -4), (3, 3), (-3, 3), (3, -3), (-3, -3)];
const ROWS: usize = 8;
fn sq(v: &[V]) -> Vec<[f32; 4]> { v.iter().map(|c| [c[0], c[1], c[2], c[0] * c[0] + c[1] * c[1] + c[2] * c[2]]).collect() }
fn var(b: &[f32; 4]) -> f32 { (b[3] - b[0] * b[0] - b[1] * b[1] - b[2] * b[2]).max(0.) }

pub fn judge(paint: &[u8], wall: &[u8], mask: &[u8], eyes: usize, loose: bool) -> Verdict {
    let mut j = Job::new(mask, eyes, loose);
    while !j.step(paint, wall) {}
    j.out
}
impl Job {
    pub fn new(mask: &[u8], eyes: usize, loose: bool) -> Job {
        let m: Vec<bool> = (0..N).map(|q| mask[(q / BW * 2) * BW * 2 + (q % BW) * 2] > 127).collect();
        let mut j = Job { eyes, loose, m, best: vec![0.; N], ..Default::default() };
        // rim: inside, within 8 units of the outline
        let ring: Vec<(i32, i32)> = (0..24).map(|i| { let a = i as f32 * 0.2618; ((a.cos() * 8.).round() as i32, (a.sin() * 8.).round() as i32) }).collect();
        j.rim = (0..N).map(|q| j.m[q] && ring.iter().any(|d| !j.ins((q % BW) as i32 + d.0, (q / BW) as i32 + d.1))).collect();
        j.na = j.m.iter().filter(|v| **v).count().max(1) as f32;
        j.nr = j.rim.iter().filter(|v| **v).count().max(1) as f32;
        j.out = Verdict { total: 0., parts: [0.; 3], heat: vec![0.; N], share: vec![0.; N] };
        j
    }
    fn ins(&self, x: i32, y: i32) -> bool { x >= 0 && y >= 0 && x < BW as i32 && y < BH as i32 && self.m[y as usize * BW + x as usize] }
    /// nearest look-alike within r, both ways: what the wall has and you lack, what you have and the wall lacks
    fn near(&self, x: i32, y: i32, r: i32, step: usize) -> f32 {
        let q = y as usize * BW + x as usize;
        let (mut a, mut b) = (dist2(&self.t1[q], &self.p1[q]), 9f32);
        if a < 0.0009 { return 0.; }
        b = b.min(a);
        for dy in (-r..=r).step_by(step) { for dx in (-r..=r).step_by(step) {
            if dx * dx + dy * dy > r * r || !self.ins(x + dx, y + dy) { continue; }
            let z = (y + dy) as usize * BW + (x + dx) as usize;
            a = a.min(dist2(&self.t1[q], &self.p1[z]));
            b = b.min(dist2(&self.p1[q], &self.t1[z]));
        } }
        a.max(b).sqrt()
    }
    /// true when done
    pub fn step(&mut self, paint: &[u8], wall: &[u8]) -> bool {
        let k = self.at;
        self.at += 1;
        match k {
            0 => self.p = to_lab(paint, &self.m),
            1 => self.t = to_lab(wall, &self.m),
            2 => self.pb = blur_by(&self.p, &self.m, 8., 2),
            3 => self.tb = blur_by(&self.t, &self.m, 8., 2),
            4 => self.p1 = blur(&self.p, &self.m, 1.3),
            5 => self.t1 = blur(&self.t, &self.m, 1.3),
            6 => self.ts = blur_by(&sq(&self.t1), &self.m, 6., 2),
            // the same, seen from further away: which colours there are, and how lively
            7 => if self.loose { self.tw = blur_by(&sq(&self.t1), &self.m, 24., 2) },
            8 => if self.loose { self.pw = blur_by(&sq(&self.p1), &self.m, 24., 2) },
            9..=21 => self.shift(SHIFTS[k - 9]),
            _ => {
                let y = (k - 22) * ROWS;
                for y in y..(y + ROWS).min(BH) { self.row(y as i32); }
                if y + ROWS >= BH {
                    self.out.parts = [1. - self.sum[0], 1. - self.sum[1], 1. - self.sum[2]];
                    self.out.total = 1. - self.out.share.iter().sum::<f32>();
                    return true;
                }
            }
        }
        false
    }
    /// structure: does the picture change where the wall changes? best of a few small shifts
    fn shift(&mut self, (dx, dy): (i32, i32)) {
        let mut pr = vec![[0f32; 5]; N];
        for y in (0..BH as i32).step_by(2) { for x in (0..BW as i32).step_by(2) {
            let q = y as usize * BW + x as usize;
            if !self.m[q] { continue; }
            let z = if self.ins(x + dx, y + dy) { (y + dy) as usize * BW + (x + dx) as usize } else { q };
            let (a, b) = (&self.p1[z], &self.t1[q]);
            pr[q] = [a[0], a[1], a[2], a[0] * a[0] + a[1] * a[1] + a[2] * a[2], a[0] * b[0] + a[1] * b[1] + a[2] * b[2]];
        } }
        let pr = blur_by(&pr, &self.m, 6., 2);
        for q in (0..N).filter(|q| q % BW % 2 == 0 && q / BW % 2 == 0) { if self.m[q] {
            let (a, b) = (&pr[q], &self.ts[q]);
            let cov = a[4] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2];
            let v = (a[3] - a[0] * a[0] - a[1] * a[1] - a[2] * a[2]).max(0.);
            self.best[q] = self.best[q].max((2. * cov + 0.0006) / (v + var(b) + 0.0006));
        } }
    }
    fn row(&mut self, y: i32) {
        let w = EYES[self.eyes.min(3)];
        for x in 0..BW as i32 {
            let q = y as usize * BW + x as usize;
            if !self.m[q] { continue; }
            // nearest even pixel that is on the creature
            let (ox, oy) = ((x & 1) as usize, (y & 1) as usize * BW);
            let e = [q - ox - oy, q + ox - oy, q - ox + oy, q + ox + oy].into_iter().find(|e| *e < N && self.m[*e]);
            let ec = e.map_or(0., |e| ramp(dist(&self.pb[e], &self.tb[e]), 0.02, 0.11));
            let shape = e.map_or(0., |e| (1. - self.best[e]).clamp(0., 1.));
            // on a wall without rhythm the right colours in the right amount count more than the exact place
            let ep = if self.loose {
                let amount = e.map_or(0., |e| {
                    let (a, b) = (&self.tw[e], &self.pw[e]);
                    ramp((var(a).sqrt() - var(b).sqrt()).abs(), 0.02, 0.08).max(ramp(dist(&[a[0], a[1], a[2]], &[b[0], b[1], b[2]]), 0.03, 0.12))
                });
                0.15 * ramp(self.near(x, y, 10, 2), 0.03, 0.11) + 0.1 * shape + 0.75 * amount
            } else { 0.3 * ramp(self.near(x, y, 4, 1), 0.03, 0.14) + 0.7 * shape };
            let eo = if self.rim[q] { ramp(self.near(x, y, 3, 1), 0.03, 0.11) } else { 0. };
            self.sum[0] += ec / self.na; self.sum[1] += ep / self.na; self.sum[2] += eo / self.nr;
            self.out.share[q] = w[0] * ec / self.na + w[1] * ep / self.na + w[2] * eo / self.nr;
            self.out.heat[q] = if self.rim[q] { w[0] * ec + w[1] * ep + w[2] * eo } else { (w[0] * ec + w[1] * ep) / (w[0] + w[1]) };
        }
    }
}
