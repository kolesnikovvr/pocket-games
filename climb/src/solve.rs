//! Proof tools, not shipped in the page: a table of every place to stand, every fling from it,
//! and the cheapest way up from each.
use crate::level::FLOOR;
use crate::sim::*;

pub const NA: usize = 31;
pub const NP: usize = 10;
pub const PUFFS: [u32; 5] = [0, 24, 42, 64, 92];
pub const NX: usize = NA * NP * PUFFS.len();
const STEP: f32 = 0.4;
const PH: u32 = 8;
const PHASED: f32 = 190.0;
pub const INF: f32 = 1e9;
const DONE: u32 = u32::MAX;

#[derive(Clone, Copy)]
pub struct Node {
    pub shape: u16,
    pub face: u8,
    pub s: f32,
    pub phase: u32,
    pub y: f32,
    pub x: f32,
}

pub struct Table {
    pub nodes: Vec<Node>,
    first: Vec<[u32; 4]>, // per shape and face
    pub next: Vec<u32>,   // node * NX + action
    pub time: Vec<u16>,
    pub v: Vec<f32>,
    pub act: Vec<u32>,
}

/// Direction, power, squelch tick for an action index at a face normal.
pub fn action(k: usize, na: f32) -> (f32, f32, u32) {
    let (a, r) = (k / (NP * PUFFS.len()), k % (NP * PUFFS.len()));
    let (p, q) = (r / PUFFS.len(), r % PUFFS.len());
    (na + (a as f32 / (NA - 1) as f32 * 2.0 - 1.0) * 1.42, p as f32 / (NP - 1) as f32, PUFFS[q])
}

/// Flings and flies until the plunger rests again. Returns the ticks used, or None if it never does.
pub fn fly(w: &mut World, a: f32, p: f32, puff: u32) -> Option<u32> {
    let t0 = w.tick;
    if !w.fling(a, p) {
        return None;
    }
    while !w.stuck && !w.done {
        w.step();
        if puff > 0 && w.tick - t0 == puff {
            w.puff();
        }
        if w.tick - t0 > 6000 {
            return None;
        }
    }
    Some(w.tick - t0)
}

fn standable(m: Mat, ny: f32) -> bool {
    matches!(m, Mat::Tile | Mat::Soap | Mat::Loose) || (m != Mat::Throne && ny > 0.7)
}

fn free(w: &World) -> bool {
    let n = w.normal();
    let f = w.foot();
    let c = (f.0 + n.0 * CUP, f.1 + n.1 * CUP);
    if c.0 < 0.2 || c.0 > 11.8 || c.1 < 0.1 {
        return false;
    }
    level().shapes.iter().enumerate().all(|(i, s)| {
        i == w.shape as usize || {
            let o = s.off(w.tick);
            (0..s.n).any(|k| {
                let (p, _, n, _) = s.face(k);
                (c.0 - p.0 - o.0) * n.0 + (c.1 - p.1 - o.1) * n.1 > 0.1
            })
        }
    })
}

impl Table {
    pub fn world(&self, i: usize) -> World {
        let n = self.nodes[i];
        let mut w = World::new();
        w.tick = n.phase * PERIOD / PH;
        w.place(n.shape as usize, n.face as usize, n.s);
        w
    }

    pub fn find(&self, w: &World) -> usize {
        let f = self.first[w.shape as usize][w.face as usize] as usize;
        let phase = ((w.tick % PERIOD) * PH + PERIOD / 2) / PERIOD % PH;
        let mut best = (f32::MAX, f);
        for (i, n) in self.nodes.iter().enumerate().skip(f) {
            if n.shape != w.shape || n.face != w.face {
                break;
            }
            let d = (n.s - w.s).abs() + if n.phase == phase { 0.0 } else { 100.0 };
            if d < best.0 {
                best = (d, i);
            }
        }
        best.1
    }

    pub fn build(think: u32) -> Table {
        let lv = level();
        let mut t = Table { nodes: vec![], first: vec![[0; 4]; lv.shapes.len()], next: vec![], time: vec![], v: vec![], act: vec![] };
        for (i, sh) in lv.shapes.iter().enumerate() {
            for f in 0..sh.n {
                t.first[i][f] = t.nodes.len() as u32;
                let (p, _, n, l) = sh.face(f);
                if !standable(sh.mat, n.1) {
                    continue;
                }
                let k = ((l - 0.3) / STEP).max(0.0) as usize + 1;
                for j in 0..k {
                    let s = if k == 1 { l / 2.0 } else { 0.15 + (l - 0.3) * j as f32 / (k - 1) as f32 };
                    for ph in 0..if p.1 > PHASED { PH } else { 1 } {
                        t.nodes.push(Node { shape: i as u16, face: f as u8, s, phase: ph, y: 0.0, x: 0.0 });
                        let q = t.nodes.len() - 1;
                        let w = t.world(q);
                        (t.nodes[q].x, t.nodes[q].y) = w.foot();
                    }
                }
            }
        }
        let nn = t.nodes.len();
        let th = 2;
        let ids: Vec<usize> = (0..nn).collect();
        let tr = &t;
        let mut parts: Vec<(usize, Vec<u32>, Vec<u16>)> = std::thread::scope(|sc| {
            let hs: Vec<_> = (0..th)
                .map(|m| {
                    let ids = &ids;
                    sc.spawn(move || {
                        let mut out = vec![];
                        for &i in ids.iter().skip(m).step_by(th) {
                            let (mut nx, mut tm) = (vec![DONE - 1; NX], vec![60000u16; NX]);
                            let mut w0 = tr.world(i);
                            let reachable = free(&w0);
                            for _ in 0..think {
                                w0.step();
                            }
                            let na = atan2(w0.normal().1, w0.normal().0);
                            if reachable {
                                for k in 0..NX {
                                    let mut w = w0;
                                    let (a, p, q) = action(k, na);
                                    if !w.stuck {
                                        // Slipped off while thinking: no aim, it just falls.
                                        while !w.stuck && !w.done && w.tick < w0.tick + 6000 {
                                            w.step();
                                        }
                                    } else {
                                        if fly(&mut w, a, p, q).is_none() {
                                            continue;
                                        }
                                    }
                                    nx[k] = if w.done { DONE } else { tr.find(&w) as u32 };
                                    tm[k] = (w.tick - w0.tick + think).min(60000) as u16;
                                }
                            }
                            out.push((i, nx, tm));
                        }
                        out
                    })
                })
                .collect();
            hs.into_iter().flat_map(|h| h.join().unwrap()).collect()
        });
        parts.sort_by_key(|p| p.0);
        for (_, a, b) in parts {
            t.next.extend(a);
            t.time.extend(b);
        }
        t
    }

    pub fn used(&self, i: usize) -> bool {
        self.next[i * NX..(i + 1) * NX].iter().any(|&n| n != DONE - 1)
    }

    /// Expected ticks to the top for every fling from a node.
    pub fn row(&self, i: usize, noise: bool) -> Vec<f32> {
        let nq = PUFFS.len();
        let row = &self.next[i * NX..(i + 1) * NX];
        let tm = &self.time[i * NX..(i + 1) * NX];
        let q1: Vec<f32> = (0..NX)
            .map(|k| match row[k] {
                DONE => tm[k] as f32,
                n if n == DONE - 1 => INF,
                n => tm[k] as f32 + self.v[n as usize],
            })
            .collect();
        if !noise {
            return q1;
        }
        const NEAR: [(i32, i32, f32); 8] =
            [(-1, 0, 0.12), (1, 0, 0.12), (0, -1, 0.12), (0, 1, 0.12), (-1, -1, 0.06), (1, 1, 0.06), (-1, 1, 0.06), (1, -1, 0.06)];
        (0..NX)
            .map(|k| {
                let (a, p, u) = ((k / (NP * nq)) as i32, ((k / nq) % NP) as i32, k % nq);
                q1[k] * 0.28
                    + NEAR
                        .iter()
                        .map(|&(da, dp, wt)| {
                            let (a, p) = ((a + da).clamp(0, NA as i32 - 1) as usize, (p + dp).clamp(0, NP as i32 - 1) as usize);
                            wt * q1[(a * NP + p) * nq + u]
                        })
                        .sum::<f32>()
            })
            .collect()
    }

    /// Best fling from the exact state: tries the table's `top` choices for real.
    pub fn choose(&self, w: &World, noise: bool, top: usize) -> (f32, usize) {
        let row = self.row(self.find(w), noise);
        let mut ids: Vec<usize> = (0..NX).collect();
        ids.sort_by(|&a, &b| row[a].total_cmp(&row[b]));
        let n = w.normal();
        let na = atan2(n.1, n.0);
        let mut best = (INF, ids[0]);
        for &k in &ids[..top.min(NX)] {
            let mut c = *w;
            let (a, p, q) = action(k, na);
            if let Some(d) = fly(&mut c, a, p, q) {
                let v = d as f32 + if c.done { 0.0 } else { self.v[self.find(&c)] };
                // Keep the robust estimate in the balance.
                let v = if noise { 0.5 * v + 0.5 * row[k] } else { v };
                if v < best.0 {
                    best = (v, k);
                }
            }
        }
        best
    }

    /// Least expected ticks to the top. With `noise`, each fling lands as one of its eight
    /// neighbours in angle and power three times out of four.
    pub fn solve(&mut self, noise: bool) {
        let nn = self.nodes.len();
        self.v = vec![if noise { 3e5 } else { INF }; nn];
        self.act = vec![0; nn];
        for it in 0..600 {
            let mut ch = 0.0f32;
            for ii in 0..nn {
                let i = if it % 2 == 0 { nn - 1 - ii } else { ii };
                let q = self.row(i, noise);
                let mut best = (INF, 0);
                for (k, &q) in q.iter().enumerate() {
                    if q < best.0 {
                        best = (q, k);
                    }
                }
                // Or wait for the next phase of the moving parts.
                if self.nodes[i].y > PHASED && self.used(i) {
                    let ph = self.nodes[i].phase;
                    let j = if ph + 1 < PH { i + 1 } else { i + 1 - PH as usize };
                    let q = self.v[j] + (PERIOD / PH) as f32;
                    if q < best.0 {
                        best = (q, NX);
                    }
                }
                if best.0 < INF * 0.5 && (self.v[i] - best.0).abs() > 0.5 {
                    ch = ch.max((self.v[i] - best.0).abs());
                    self.v[i] = best.0;
                    self.act[i] = best.1 as u32;
                }
            }
            if ch == 0.0 {
                break;
            }
        }
    }
}

pub struct Rng(pub u64);
impl Rng {
    pub fn f(&mut self) -> f32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 >> 40) as f32 / 16777216.0
    }
    /// Roughly normal, variance one.
    pub fn g(&mut self) -> f32 {
        (0..12).map(|_| self.f()).sum::<f32>() - 6.0
    }
}

pub struct Outcome {
    pub w: World,
    /// Tick of first arrival at each section.
    pub at: Vec<u32>,
    /// Falls of more than 30 m: from and to.
    pub big: Vec<(f32, f32)>,
}

/// Plays with a table and a shaky hand: `shake` runs from the first fling's to the practised one.
/// `rush` caps the seconds spent aiming on soap and loose tiles, which people learn to respect.
pub fn play(t: &Table, rng: &mut Rng, think: f32, rush: f32, shake: (f32, f32), limit: u32) -> Outcome {
    let mut w = World::new();
    let mut at = vec![0];
    let mut big = vec![];
    while !w.done && w.tick < limit {
        if !w.stuck {
            w.step();
            continue;
        }
        let sh = &level().shapes[w.shape as usize];
        let hurry = sh.mat == Mat::Soap || sh.loose > 0;
        let th = (if hurry { rush.min(think) } else { think } * 120.0 * (0.6 + 0.8 * rng.f())) as u32;
        for _ in 0..th {
            if w.stuck {
                w.step();
            }
        }
        if !w.stuck {
            continue;
        }
        let k = if t.nodes[t.find(&w)].y > PHASED && !hurry {
            // Watches the moving parts for one round and picks the moment.
            let mut best = (INF, 0, 0);
            let mut c = w;
            for d in 0..PH * 2 {
                let (v, k) = t.choose(&c, true, 60);
                let v = v + (d * PERIOD / PH / 2) as f32;
                if v < best.0 {
                    best = (v, k, d * PERIOD / PH / 2);
                }
                c.advance(PERIOD / PH / 2);
            }
            w.advance(best.2);
            best.1
        } else {
            t.choose(&w, true, 120).1
        };
        if !w.stuck {
            continue;
        }
        let n = w.normal();
        let (a, p, q) = action(k, atan2(n.1, n.0));
        let m = shake.1 + (shake.0 - shake.1) / (1.0 + w.flings as f32 / 80.0);
        let q = if q > 0 { (q as f32 + rng.g() * m * 60.0).max(4.0) as u32 } else { 0 };
        let r = w.rescues;
        let from = w.foot();
        fly(&mut w, a + rng.g() * m, p + rng.g() * m * 0.8, q);
        if w.rescues > r && std::env::var("WEDGE").is_ok() {
            println!("wedge from {from:.2?} to {:.2?}", w.foot());
        }
        if w.ev & ev::FALL != 0 && w.fallen > 30.0 {
            big.push((w.foot().1 + w.fallen, w.foot().1));
        }
        while at.len() <= w.section as usize {
            at.push(w.tick);
        }
    }
    Outcome { w, at, big }
}

pub fn section_of(y: f32) -> usize {
    ((y + 0.6).max(0.0) / FLOOR) as usize
}
