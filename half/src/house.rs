//! The game's own hand: draws one half of a creature from a seed, in the same strokes a player makes.
//! Coordinates are (d, s): d away from the fold, s along it.

use crate::geom::{grid, Stroke, P};
use crate::rng::Rng;

const M: f32 = 512.0;

pub struct Hand {
    r: Rng,
    out: Vec<Stroke>,
}

impl Hand {
    fn put(&mut self, pts: &[P], closed: bool, crayon: bool, sharp: bool) {
        let mut g = vec![];
        for (i, p) in pts.iter().enumerate() {
            let j = if crayon { 9.0 } else { 3.2 };
            let d = if p.0 < 1.0 { 0.0 } else { (p.0 + self.r.near(j)).max(1.0) };
            let q = grid((d, p.1 + self.r.near(j)));
            if g.last() == Some(&q) {
                continue;
            }
            g.push(q);
            if sharp && (closed || i > 0) && i + 1 < pts.len() + closed as usize {
                g.push(q);
            }
        }
        self.out.push(Stroke { crayon, closed, pts: g });
    }
    fn line(&mut self, p: &[P]) {
        self.put(p, false, false, false)
    }
    fn poly(&mut self, p: &[P]) {
        self.put(p, false, false, true)
    }
    fn shape(&mut self, p: &[P]) {
        self.put(p, true, false, true)
    }
    fn dot(&mut self, d: f32, s: f32) {
        self.out.push(Stroke { crayon: false, closed: false, pts: vec![grid((d, s))] })
    }
    fn ring(&mut self, d: f32, s: f32, rd: f32, rs: f32) {
        let n = if rd.max(rs) > 60.0 { 11 } else { 7 };
        let p: Vec<P> = (0..n)
            .map(|i| {
                let a = i as f32 / n as f32 * std::f32::consts::TAU;
                (d + rd * a.cos(), s + rs * a.sin())
            })
            .collect();
        self.put(&p, true, false, false)
    }
    /// A limb: the outline of a thick bent line, open where it starts.
    fn tube(&mut self, p: &[P], w0: f32, w1: f32) {
        let (mut a, mut b) = (vec![], vec![]);
        for i in 0..p.len() {
            let (x, y) = (p[i.max(1) - 1], p[(i + 1).min(p.len() - 1)]);
            let l = ((y.0 - x.0).powi(2) + (y.1 - x.1).powi(2)).sqrt().max(1.0);
            let w = (w0 + (w1 - w0) * i as f32 / (p.len() - 1) as f32) / 2.0;
            let n = (-(y.1 - x.1) / l * w, (y.0 - x.0) / l * w);
            a.push(((p[i].0 + n.0).max(0.0), p[i].1 + n.1));
            b.push(((p[i].0 - n.0).max(0.0), p[i].1 - n.1));
        }
        a.extend(b.iter().rev());
        self.line(&a)
    }
    /// Crayon: a zigzag over an oval.
    fn shade(&mut self, d: f32, s: f32, rd: f32, rs: f32) {
        let n = ((rs * 2.0 / 30.0) as usize).max(2);
        let p: Vec<P> = (0..=n)
            .map(|i| {
                let t = i as f32 / n as f32 * 1.8 - 0.9;
                let h = rd * (1.0 - t * t).sqrt() * if i % 2 == 0 { 1.0 } else { -1.0 };
                ((d + h).max(4.0), s + rs * t)
            })
            .collect();
        self.put(&p, false, true, false)
    }
    fn eye(&mut self, d: f32, s: f32, r: f32) {
        self.ring(d, s, r, r);
        let look = (self.r.near(r * 0.4), self.r.near(r * 0.4));
        self.dot(d + look.0, s + look.1);
    }
    fn balloon(&mut self, d: f32, s: f32, up: P, tall: bool) {
        let c = (d + up.0, s + up.1);
        let (rd, rs) = if tall { (84.0, 66.0) } else { (66.0, 84.0) };
        self.shade(c.0, c.1, rd * 0.8, rs * 0.8);
        self.ring(c.0, c.1, rd, rs);
        let k = if tall { (c.0 - rd, c.1) } else { (c.0, c.1 + rs) };
        self.line(&[k, ((k.0 + d) / 2.0 + 14.0, (k.1 + s) / 2.0 + 14.0), (d, s)]);
    }
}

struct Beast {
    top: f32,
    belly: f32,
    neck: f32,
    r: f32,
    snout: f32,
    ear: u8,
    horn: u8,
    tail: u8,
    leg: f32,
    coat: u8,
}

fn beast(who: u32) -> Beast {
    let b = |top, belly, neck, r, snout, ear, horn, tail, leg, coat| Beast { top, belly, neck, r, snout, ear, horn, tail, leg, coat };
    match who {
        0 => b(420.0, 640.0, 60.0, 78.0, 1.2, 0, 1, 0, 44.0, 0),
        1 => b(500.0, 670.0, 270.0, 56.0, 1.0, 0, 2, 1, 40.0, 1),
        2 => b(440.0, 690.0, 20.0, 82.0, 0.8, 0, 3, 1, 52.0, 2),
        3 => b(450.0, 650.0, 130.0, 66.0, 1.2, 1, 0, 2, 44.0, 3),
        4 => b(490.0, 660.0, 50.0, 98.0, 0.05, 1, 0, 3, 44.0, 4),
        5 => b(610.0, 770.0, 40.0, 76.0, 1.0, 2, 0, 4, 48.0, 0),
        6 => b(450.0, 690.0, 160.0, 74.0, 1.0, 1, 4, 5, 58.0, 5),
        7 => b(420.0, 690.0, 10.0, 70.0, 0.6, 2, 0, 0, 36.0, 6),
        8 => b(350.0, 690.0, 0.0, 118.0, 0.0, 3, 0, 6, 84.0, 0),
        9 => b(460.0, 730.0, 0.0, 92.0, 0.35, 2, 0, 7, 50.0, 0),
        10 => b(460.0, 650.0, 100.0, 68.0, 1.1, 4, 0, 1, 42.0, 3),
        _ => b(450.0, 650.0, 130.0, 66.0, 1.2, 1, 5, 2, 44.0, 3),
    }
}
const GROUND: f32 = 900.0;

impl Hand {
    fn leg(&mut self, d: f32, w: f32, from: f32) -> P {
        let h = w / 2.0;
        let mid = (from + GROUND) / 2.0;
        self.line(&[(d - h - 6.0, from), (d - h, mid), (d - h + 2.0, GROUND - 12.0)]);
        self.poly(&[(d - h + 2.0, GROUND - 30.0), (d - h - 4.0, GROUND), (d + h + 16.0, GROUND), (d + h, GROUND - 30.0)]);
        self.line(&[(d + h + 6.0, from - 10.0), (d + h, mid), (d + h, GROUND - 28.0)]);
        (d, GROUND)
    }

    fn front(&mut self, who: u32, prop: u32) {
        let b = beast(who);
        let (t, y, r) = (b.top, b.belly, b.r);
        let h = (350.0 + b.neck * 0.3 + r * 0.3, t - b.neck - r * 0.15 + self.r.near(16.0));
        let at = |x: f32, z: f32| (h.0 + x * r, h.1 + z * r);
        // colour under the ink
        match b.coat {
            1 | 2 => {
                for (d, s, q) in [(70.0, t + 60.0, 44.0), (190.0, y - 70.0, 40.0), (250.0, t + 60.0, 34.0)] {
                    self.shade(d, s, q, q);
                }
            }
            _ => {
                self.shade(150.0, (t + y) / 2.0, 135.0, (y - t) * 0.4);
            }
        }
        // back, neck, chest, belly
        if b.coat == 6 {
            let mut p = vec![(0.0, t)];
            for i in 0..5 {
                let d = 30.0 + i as f32 * 58.0;
                p.push((d, t - 34.0));
                p.push((d + 30.0, t - 4.0));
            }
            self.line(&p);
            self.line(&[(0.0, y), (40.0, y + 20.0), (80.0, y - 2.0), (130.0, y + 20.0), (180.0, y - 2.0), (240.0, y + 10.0), (300.0, y - 40.0), (290.0, y - 80.0), (330.0, y - 120.0), at(-0.3, 0.8)]);
        } else {
            self.line(&[(0.0, t), (120.0, t - 6.0), (215.0, t - 22.0), (h.0 - r * 1.25, (t + h.1) / 2.0 - 10.0), at(-0.78, -0.1)]);
            self.line(&[(0.0, y), (150.0, y + 8.0), (290.0, y - 24.0), (345.0, y - 100.0), ((345.0 + h.0) / 2.0 + 10.0, (y - 100.0 + h.1 + r) / 2.0), at(-0.05, 0.78)]);
        }
        self.leg(150.0, b.leg, y);
        self.leg(275.0, b.leg, y - 14.0);
        // head
        if who == 8 {
            self.line(&[at(-0.7, -0.4), at(-0.2, -0.9), at(0.5, -0.75), at(0.95, 0.0), at(1.25, 1.2), at(1.3, 2.3), at(1.75, 2.8), at(2.3, 2.4)]);
            self.line(&[at(2.1, 2.1), at(1.8, 2.35), at(1.65, 2.0), at(1.65, 1.0), at(1.4, 0.0)]);
            self.line(&[at(0.75, 0.7), at(1.0, 1.1), at(1.0, 1.7)]);
        } else {
            let n = b.snout;
            self.line(&[at(-0.8, 0.1), at(-0.75, -0.45), at(-0.3, -0.86), at(0.3, -0.76), at(0.75, -0.25), at(0.9 + n, -0.08), at(1.08 + n, 0.25), at(0.95 + n, 0.66), at(0.5, 0.78), at(-0.1, 0.78)]);
            let mood = self.r.near(0.16);
            self.line(&[at(1.0 + n, 0.42), at(0.7 + n * 0.4, 0.5), at(0.35, 0.3 + mood)]);
            if who == 9 {
                let c = at(1.05 + n, 0.25);
                self.ring(c.0, c.1, 20.0, 34.0);
            }
            let c = at(0.88 + n, 0.14);
            self.dot(c.0, c.1);
            if who == 4 {
                for z in [0.25, 0.42] {
                    self.line(&[at(0.75, z), at(1.6, z * 2.0 - 0.4)]);
                }
            }
        }
        let e = at(0.2, -0.3);
        self.eye(e.0, e.1, (r * 0.2).max(15.0));
        match b.ear {
            1 => self.poly(&[at(-0.65, -0.55), at(-0.5, -1.4), at(-0.05, -0.85)]),
            2 => self.line(&[at(-0.35, -0.7), at(-0.85, -0.2), at(-0.75, 0.55), at(-0.35, 0.4), at(-0.15, -0.5)]),
            3 => {
                self.shade(h.0 - r * 0.65, h.1 + r * 0.1, r * 0.5, r * 0.6);
                self.line(&[at(-0.1, -0.6), at(-0.8, -1.0), at(-1.4, -0.2), at(-1.1, 0.8), at(-0.4, 0.8), at(-0.05, 0.1)])
            }
            4 => {
                self.line(&[at(-0.6, -0.6), at(-0.95, -1.7), at(-0.7, -2.1), at(-0.35, -1.4), at(-0.25, -0.8)]);
                self.line(&[at(-0.2, -0.85), at(0.0, -1.8), at(0.25, -2.0), at(0.25, -1.3), at(0.1, -0.85)])
            }
            _ => self.line(&[at(-0.5, -0.6), at(-1.15, -0.95), at(-1.0, -0.4), at(-0.7, -0.35)]),
        }
        match b.horn {
            1 => {
                for (x, k) in [(-0.35, -1.0), (0.2, 1.0)] {
                    let p = |a: f32, z: f32| at(x + a * k, z);
                    self.line(&[p(0.0, -0.8), p(0.4, -1.4), p(0.35, -2.3), p(0.75, -1.65), p(0.95, -2.5), p(1.2, -1.7), p(1.7, -2.2), p(1.4, -1.35), p(0.9, -1.1), p(0.2, -0.8)]);
                }
            }
            2 => {
                for x in [-0.25, 0.15] {
                    self.line(&[at(x, -0.85), at(x + 0.05, -1.5)]);
                    let c = at(x + 0.05, -1.65);
                    self.ring(c.0, c.1, 9.0, 9.0);
                }
            }
            3 => self.line(&[at(-0.2, -0.85), at(-0.3, -1.4), at(0.2, -1.65), at(0.05, -1.3), at(0.15, -0.8)]),
            4 => {
                self.poly(&[at(-0.8, 0.2), at(-1.4, -0.1), at(-1.0, 0.7), at(-1.75, 0.6), at(-1.25, 1.3), at(-2.0, 1.4), at(-1.5, 1.9)]);
                self.line(&[at(2.2, 0.4), at(2.8, 0.0), at(3.5, 0.1), at(3.0, 0.4), at(3.7, 0.7), at(2.9, 0.8), at(2.2, 0.55)]);
                let c = at(2.9, 0.4);
                self.shade(c.0, c.1, 44.0, 24.0);
            }
            5 => {
                self.poly(&[at(0.1, -0.8), at(0.65, -2.4), at(0.42, -0.65)]);
                self.line(&[at(0.2, -1.2), at(0.48, -1.1)]);
                self.line(&[at(0.36, -1.65), at(0.54, -1.55)]);
            }
            _ => {}
        }
        if b.coat == 3 {
            self.line(&[at(-0.4, -0.9), at(-1.1, -0.6), at(-0.85, -0.1), at(-1.6, 0.2), at(-1.15, 0.6), at(-1.9, 1.0), at(-1.4, 1.3)]);
        }
        // what it is up to
        match prop {
            0 => {
                let k = r.clamp(60.0, 90.0);
                let q = |a: f32, z: f32| (h.0 + a * k, h.1 - 0.8 * r + z * k);
                self.shape(&[q(-0.55, 0.0), q(-0.5, -1.15), q(0.5, -1.15), q(0.5, 0.0)]);
                self.line(&[q(-0.95, 0.02), q(0.0, 0.08), q(0.95, -0.02)]);
                self.shade(q(0.0, -0.3).0, q(0.0, -0.3).1, 14.0, k * 0.2);
                let c = at(-0.15, 1.25);
                self.shape(&[c, (c.0 - 44.0, c.1 - 28.0), (c.0 - 44.0, c.1 + 28.0), c, (c.0 + 44.0, c.1 - 28.0), (c.0 + 44.0, c.1 + 28.0)]);
            }
            1 => {
                let c = (285.0, y - 100.0);
                self.shade(c.0, c.1, 30.0, 30.0);
                self.ring(c.0, c.1, 38.0, 38.0);
                self.line(&[(c.0 - 6.0, c.1 - 14.0), (c.0 + 14.0, c.1 - 10.0), (c.0 - 10.0, c.1 + 14.0), (c.0 + 14.0, c.1 + 14.0)]);
                self.poly(&[(c.0 - 22.0, c.1 + 34.0), (c.0 - 34.0, c.1 + 100.0), (c.0 - 8.0, c.1 + 84.0), (c.0 + 6.0, c.1 + 40.0)]);
            }
            2 => {
                let c = at(0.1, -1.1);
                self.ring(c.0 - 34.0, c.1, 30.0, 25.0);
                self.ring(c.0 + 38.0, c.1 + 4.0, 30.0, 25.0);
                self.line(&[(c.0 - 6.0, c.1), (c.0 + 8.0, c.1)]);
                self.line(&[(c.0 - 64.0, c.1), at(-0.9, -0.7)]);
            }
            3 => {
                let c = at(-0.55, 1.0);
                self.shade(c.0, c.1 + 8.0, 66.0, 24.0);
                self.line(&[(c.0 - 76.0, c.1 - 22.0), (c.0, c.1 + 6.0), (c.0 + 80.0, c.1 - 14.0)]);
                self.line(&[(c.0 - 80.0, c.1 + 22.0), (c.0, c.1 + 50.0), (c.0 + 84.0, c.1 + 28.0)]);
                self.poly(&[(c.0 + 20.0, c.1 + 44.0), (c.0 + 26.0, c.1 + 170.0), (c.0 + 64.0, c.1 + 166.0), (c.0 + 66.0, c.1 + 36.0)]);
            }
            4 => {
                let m = if who == 8 { at(2.2, 2.3) } else { at(0.95 + b.snout, 0.45) };
                let up = (60f32.min(660.0 - m.0), 150.0 - m.1);
                self.balloon(m.0, m.1, up, false);
            }
            _ => {
                let q = |a: f32, z: f32| (h.0 + a * r, h.1 - 0.75 * r + z * r);
                self.shade(q(0.0, -0.3).0, q(0.0, -0.3).1, r * 0.45, r * 0.25);
                self.shape(&[q(-0.6, 0.0), q(-0.75, -0.9), q(-0.32, -0.45), q(0.0, -1.05), q(0.32, -0.45), q(0.75, -0.9), q(0.6, 0.0)]);
            }
        }
    }

    fn back(&mut self, who: u32, prop: u32) {
        let b = beast(who);
        let (t, y) = (b.top, b.belly);
        if b.coat == 1 || b.coat == 2 {
            for (d, s, q) in [(60.0, t + 70.0, 40.0), (180.0, y - 80.0, 44.0), (290.0, t + 90.0, 40.0)] {
                self.shade(d, s, q, q);
            }
        } else {
            self.shade(190.0, (t + y) / 2.0, 170.0, (y - t) * 0.4);
        }
        if b.coat == 6 {
            let mut p = vec![(0.0, t)];
            for i in 0..5 {
                let d = 30.0 + i as f32 * 60.0;
                p.push((d, t - 34.0));
                p.push((d + 32.0, t - 2.0));
            }
            p.extend([(390.0, t + 30.0), (365.0, t + 80.0), (420.0, t + 130.0), (375.0, y - 60.0), (400.0, y)]);
            self.line(&p);
        } else {
            self.line(&[(0.0, t), (160.0, t - 8.0), (290.0, t + 8.0), (375.0, t + 80.0), (392.0, y - 60.0), (372.0, y + 10.0)]);
        }
        self.line(&[(0.0, y), (100.0, y + 6.0), (200.0, y - 8.0)]);
        let l1 = self.leg(225.0, b.leg, y - 4.0);
        let l2 = self.leg(345.0, b.leg, y);
        let q = (375.0, t + 60.0);
        let p = |a: f32, z: f32| (q.0 + a, q.1 + z);
        match b.tail {
            0 => self.line(&[p(-6.0, -10.0), p(34.0, -40.0), p(58.0, -6.0), p(12.0, 26.0)]),
            1 => {
                self.line(&[p(0.0, 0.0), p(60.0, 10.0), p(80.0, 90.0), p(74.0, 160.0)]);
                self.line(&[p(74.0, 156.0), p(44.0, 220.0), p(70.0, 210.0), p(84.0, 246.0), p(94.0, 200.0), p(116.0, 214.0), p(76.0, 156.0)]);
            }
            2 => {
                for k in [0.0, 26.0, 52.0] {
                    self.line(&[p(-4.0, -6.0 + k * 0.2), p(70.0 + k, -30.0 + k * 0.8), p(100.0 + k, 90.0), p(74.0 + k, 230.0 - k)]);
                }
            }
            3 => self.tube(&[p(-6.0, 0.0), p(90.0, 10.0), p(130.0, -100.0), p(90.0, -230.0), p(150.0, -300.0)], 34.0, 24.0),
            4 => {
                self.tube(&[p(-6.0, -14.0), p(70.0, -50.0), p(130.0, -130.0)], 26.0, 12.0);
                self.line(&[p(160.0, -70.0), p(180.0, -110.0), p(172.0, -150.0)]);
            }
            5 => {
                self.tube(&[p(-30.0, 40.0), p(90.0, 110.0), p(200.0, 90.0), p(270.0, -20.0), p(250.0, -130.0)], 110.0, 22.0);
                self.shape(&[p(250.0, -140.0), p(200.0, -150.0), p(255.0, -240.0), p(300.0, -140.0)]);
                self.poly(&[p(30.0, -4.0), p(60.0, -40.0), p(90.0, 24.0), p(130.0, -30.0), p(160.0, 20.0), p(210.0, -50.0), p(215.0, 0.0)]);
            }
            6 => {
                self.line(&[p(0.0, 20.0), p(50.0, 60.0), p(60.0, 190.0)]);
                self.line(&[p(60.0, 188.0), p(40.0, 230.0), p(62.0, 222.0), p(84.0, 232.0), p(61.0, 188.0)]);
            }
            _ => self.line(&[p(0.0, 10.0), p(50.0, -20.0), p(70.0, 30.0), p(36.0, 40.0), p(40.0, -10.0), p(90.0, -26.0), p(120.0, 10.0)]),
        }
        match prop {
            0 => self.puddle(290.0, GROUND, false),
            1 => {
                for l in [l1, l2] {
                    self.line(&[(l.0 - 40.0, l.1 + 14.0), (l.0 + 50.0, l.1 + 14.0)]);
                    self.ring(l.0 - 24.0, l.1 + 36.0, 18.0, 18.0);
                    self.ring(l.0 + 34.0, l.1 + 36.0, 18.0, 18.0);
                }
            }
            2 => {
                let s = t - 14.0;
                self.shade(170.0, s - 60.0, 80.0, 44.0);
                self.shape(&[(70.0, s), (74.0, s - 120.0), (274.0, s - 116.0), (270.0, s)]);
                self.line(&[(140.0, s - 120.0), (146.0, s - 158.0), (200.0, s - 158.0), (206.0, s - 118.0)]);
                self.line(&[(110.0, s - 120.0), (104.0, s), (90.0, y)]);
                self.line(&[(238.0, s - 118.0), (240.0, s), (226.0, y - 10.0)]);
            }
            3 => {
                self.shape(&[(270.0, t + 60.0), (320.0, t + 40.0), (356.0, t + 110.0), (304.0, t + 132.0)]);
                self.line(&[(290.0, t + 74.0), (336.0, t + 100.0)]);
                self.line(&[(296.0, t + 104.0), (328.0, t + 66.0)]);
                self.shape(&[(480.0, GROUND), (500.0, GROUND - 80.0), (520.0, GROUND)]);
                self.shape(&[(530.0, GROUND), (552.0, GROUND - 66.0), (572.0, GROUND)]);
                self.line(&[(460.0, GROUND + 2.0), (600.0, GROUND)]);
            }
            4 => {
                self.line(&[(190.0, t - 6.0), (190.0, t - 90.0)]);
                self.shade(120.0, t - 104.0, 60.0, 22.0);
                self.shade(262.0, t - 104.0, 60.0, 22.0);
                self.line(&[(190.0, t - 90.0), (110.0, t - 128.0), (40.0, t - 104.0), (110.0, t - 80.0), (190.0, t - 90.0), (270.0, t - 128.0), (342.0, t - 104.0), (270.0, t - 80.0), (190.0, t - 90.0)]);
                self.line(&[(60.0, t - 160.0), (190.0, t - 176.0), (320.0, t - 158.0)]);
            }
            _ => {
                let h = b.leg / 2.0 + 5.0;
                let top = GROUND - 110.0;
                for i in 0..3 {
                    let s = top + i as f32 * 26.0;
                    self.line(&[(l1.0 - h, s), (l1.0, s + 6.0), (l1.0 + h, s)]);
                }
                self.shade(l2.0, top + 44.0, h, 40.0);
                self.line(&[(l2.0 - h, top - 4.0), (l2.0, top + 4.0), (l2.0 + h, top - 4.0)]);
            }
        }
    }

    fn puddle(&mut self, a: f32, b: f32, tall: bool) {
        let f = |along: f32, down: f32| if tall { (b + down, a + along) } else { (a + along, b + down) };
        for (x, z, w) in [(0.0, 22.0, 150.0), (0.0, 42.0, 100.0)] {
            self.put(&[f(x - w, z), f(x, z + 12.0), f(x + w, z)], false, true, false);
        }
        self.line(&[f(-190.0, 14.0), f(-80.0, 62.0), f(90.0, 64.0), f(200.0, 18.0), f(150.0, -8.0)]);
        self.line(&[f(-150.0, -20.0), f(-176.0, -50.0)]);
        self.line(&[f(176.0, -34.0), f(200.0, -64.0)]);
    }

    fn top(&mut self, who: u32, prop: u32) {
        let hw = 170.0 + self.r.near(16.0);
        let c = (480.0, M);
        let at = |x: f32, z: f32| (c.0 + z, c.1 + x);
        self.shade(150.0, M, 130.0, hw * 0.85);
        for k in [-1.0, 1.0] {
            if who == 1 {
                self.poly(&[(0.0, M + k * hw), (290.0, M + k * hw), (296.0, M + k * 40.0), (350.0, M + k * 40.0)]);
            } else if who == 8 || who == 9 {
                self.line(&[(0.0, M + k * hw), (240.0, M + k * hw), (480.0, M + k * 165.0), (620.0, M + k * 90.0), (656.0, M)]);
            } else {
                self.line(&[(0.0, M + k * hw), (150.0, M + k * (hw - 8.0)), (270.0, M + k * hw * 0.95), (318.0, M + k * 90.0), (372.0, M + k * 46.0)]);
            }
        }
        // arms: one on the hip, one holding something
        let hand = (330.0, M + hw + 170.0);
        self.tube(&[(262.0, M - hw), (170.0, M - hw - 120.0), (60.0, M - hw - 20.0)], 58.0, 44.0);
        self.tube(&[(250.0, M + hw), (170.0, M + hw + 90.0), (hand.0 - 26.0, hand.1)], 58.0, 42.0);
        self.ring(hand.0, hand.1, 30.0, 30.0);
        // head
        let eyes = |h: &mut Hand, z: f32, gap: f32, r: f32| {
            h.eye(c.0 + z, M - gap, r);
            h.eye(c.0 + z, M + gap, r);
        };
        let smile = self.r.near(26.0);
        match who {
            0 | 5 | 6 => {
                self.ring(c.0, c.1, 122.0, 108.0);
                self.line(&[at(-8.0, 16.0), at(26.0, -22.0), at(-6.0, -28.0)]);
                if who == 0 {
                    eyes(self, 28.0, 44.0, 17.0);
                    self.shade(c.0 + 156.0, M, 46.0, 84.0);
                    self.shape(&[at(-96.0, 96.0), at(-118.0, 220.0), at(-52.0, 160.0), at(0.0, 240.0), at(52.0, 160.0), at(118.0, 220.0), at(96.0, 96.0)]);
                    self.line(&[at(-100.0, -40.0), at(-80.0, -150.0), at(-30.0, -128.0), at(0.0, -176.0), at(30.0, -128.0), at(80.0, -150.0), at(100.0, -40.0)]);
                    self.line(&[at(-36.0, -56.0), at(0.0, -72.0), at(36.0, -56.0)]);
                } else if who == 5 {
                    self.eye(c.0 + 28.0, M + 44.0, 18.0);
                    self.shade(c.0 + 28.0, M - 44.0, 22.0, 24.0);
                    self.ring(c.0 + 28.0, M - 44.0, 30.0, 32.0);
                    self.line(&[at(-104.0, 40.0), at(0.0, 74.0), at(100.0, 70.0)]);
                    self.line(&[at(-190.0, 60.0), at(-120.0, 190.0), at(0.0, 230.0), at(120.0, 190.0), at(190.0, 60.0), at(0.0, 100.0), at(-186.0, 62.0)]);
                    self.ring(c.0 + 158.0, M, 24.0, 24.0);
                    self.line(&[at(-34.0, 112.0), at(34.0, 136.0)]);
                    self.line(&[at(34.0, 112.0), at(-34.0, 136.0)]);
                    self.poly(&[at(-44.0, -60.0), at(-16.0, -76.0), at(-8.0, -58.0), at(8.0, -58.0), at(16.0, -76.0), at(48.0, -52.0)]);
                } else {
                    eyes(self, 28.0, 42.0, 16.0);
                    self.shade(c.0 + 150.0, M, 44.0, 76.0);
                    self.line(&[at(-160.0, 74.0), at(0.0, 98.0), at(160.0, 78.0)]);
                    self.poly(&[at(-100.0, 90.0), at(-6.0, 262.0), at(104.0, 92.0)]);
                    self.line(&[at(-98.0, -40.0), at(-96.0, -170.0), at(-40.0, -240.0), at(0.0, -340.0), at(44.0, -236.0), at(98.0, -160.0), at(98.0, -40.0)]);
                    self.line(&[at(-54.0, -50.0), at(-20.0, -40.0), at(0.0, -50.0), at(22.0, -40.0), at(56.0, -52.0)]);
                    self.line(&[at(-20.0, -110.0), at(-28.0, -180.0), at(-8.0, -240.0)]);
                }
            }
            1 => {
                self.shape(&[at(-120.0, -124.0), at(-120.0, 110.0), at(120.0, 110.0), at(120.0, -124.0)]);
                eyes(self, 34.0, 52.0, 30.0);
                self.shape(&[at(-66.0, -84.0), at(-66.0, -44.0), at(66.0, -44.0), at(66.0, -84.0)]);
                for x in [-34.0, 0.0, 34.0] {
                    self.line(&[at(x, -46.0), at(x, -82.0)]);
                }
                self.poly(&[at(0.0, 110.0), at(16.0, 150.0), at(-16.0, 176.0), at(0.0, 214.0)]);
                self.ring(c.0 + 232.0, M, 18.0, 18.0);
                self.ring(170.0, M - 70.0, 24.0, 24.0);
                self.line(&[(170.0, M - 70.0), (186.0, M - 60.0)]);
                self.shape(&[(140.0, M + 10.0), (200.0, M + 10.0), (200.0, M + 100.0), (140.0, M + 100.0)]);
            }
            2 => {
                self.ring(c.0, c.1, 118.0, 98.0);
                eyes(self, 36.0, 40.0, 18.0);
                self.shape(&[at(-34.0, 4.0), at(34.0, 4.0), at(2.0, -46.0)]);
                self.line(&[at(-14.0, -36.0), at(-26.0, -84.0), at(0.0, -96.0), at(24.0, -80.0), at(10.0, -36.0)]);
                self.shade(c.0 + 142.0, M, 30.0, 50.0);
                self.line(&[at(-54.0, 104.0), at(-60.0, 160.0), at(-24.0, 150.0), at(0.0, 196.0), at(24.0, 150.0), at(62.0, 160.0), at(54.0, 104.0)]);
            }
            3 => {
                self.line(&[at(-60.0, 70.0), at(-150.0, 10.0), at(-140.0, -80.0), at(0.0, -118.0), at(140.0, -80.0), at(150.0, 10.0), at(60.0, 70.0), at(0.0, 60.0), at(-58.0, 70.0)]);
                self.eye(c.0 + 100.0, M - 84.0, 42.0);
                self.eye(c.0 + 100.0, M + 84.0, 42.0);
                self.line(&[at(-124.0, -18.0), at(-60.0, -52.0), at(0.0, -56.0 + smile * 0.4), at(60.0, -52.0), at(124.0, -18.0)]);
                self.dot(c.0 + 24.0, M - 14.0);
                self.dot(c.0 + 24.0, M + 14.0);
            }
            4 => {
                self.ring(c.0, c.1, 124.0, 128.0);
                for k in [-1.0, 1.0] {
                    self.line(&[at(k * 118.0, 56.0), at(k * 162.0, 110.0), at(k * 124.0, 156.0), at(k * 64.0, 112.0)]);
                }
                eyes(self, 34.0, 50.0, 15.0);
                self.ring(c.0 - 44.0, M, 48.0, 62.0);
                self.shade(c.0 - 22.0, M, 12.0, 24.0);
                self.ring(c.0 - 20.0, M, 16.0, 26.0);
                self.line(&[at(0.0, -38.0), at(0.0, -60.0), at(26.0, -70.0 + smile * 0.3)]);
            }
            7 => {
                self.line(&[at(0.0, -124.0), at(-70.0, -50.0), at(-140.0, 70.0), at(-80.0, 160.0), at(0.0, 176.0), at(80.0, 160.0), at(140.0, 70.0), at(70.0, -50.0), at(2.0, -124.0)]);
                for k in [-1.0, 1.0] {
                    self.shade(c.0 + 40.0, M + k * 60.0, 26.0, 28.0);
                    self.ring(c.0 + 40.0, M + k * 60.0, 40.0, 34.0);
                    self.line(&[at(k * 50.0, 168.0), at(k * 70.0, 220.0), at(k * 110.0, 236.0)]);
                    self.ring(c.0 + 240.0, M + k * 124.0, 14.0, 14.0);
                }
                self.line(&[at(-24.0, -64.0), at(0.0, -72.0), at(26.0, -62.0)]);
            }
            8 | 9 => {
                eyes(self, 20.0, 56.0, if who == 8 { 34.0 } else { 26.0 });
                if who == 8 {
                    self.line(&[at(-30.0, -70.0), at(0.0, -84.0 + smile), at(34.0, -68.0)]);
                    for (x, z) in [(-60.0, 110.0), (30.0, 130.0), (-10.0, 90.0)] {
                        self.ring(c.0 + z, M + x, 13.0, 15.0);
                    }
                } else {
                    self.shade(c.0 - 80.0, M, 24.0, 24.0);
                    self.ring(c.0 - 80.0, M, 38.0, 30.0);
                }
            }
            10 => {
                self.ring(c.0, c.1, 112.0, 122.0);
                self.poly(&[at(-112.0, 50.0), at(-120.0, 176.0), at(-40.0, 106.0)]);
                self.poly(&[at(112.0, 50.0), at(120.0, 176.0), at(40.0, 106.0)]);
                self.shade(c.0 + 28.0, M, 26.0, 110.0);
                self.line(&[at(-120.0, 62.0), at(0.0, 74.0), at(120.0, 60.0)]);
                self.line(&[at(-120.0, -8.0), at(0.0, 0.0), at(120.0, -10.0)]);
                eyes(self, 32.0, 48.0, 20.0);
                self.line(&[at(-40.0, -44.0), at(-16.0, -58.0), at(0.0, -28.0), at(18.0, -58.0), at(42.0, -42.0)]);
                for k in [-1.0, 1.0] {
                    self.line(&[at(k * 60.0, -30.0), at(k * 160.0, -14.0)]);
                    self.line(&[at(k * 60.0, -44.0), at(k * 156.0, -58.0)]);
                }
                for z in [60.0, 130.0, 200.0] {
                    self.line(&[(z, M - hw + 6.0), (z - 12.0, M), (z, M + hw - 6.0)]);
                }
            }
            _ => {
                self.ring(c.0, c.1, 118.0, 112.0);
                self.dot(c.0 + 40.0, M - 38.0);
                self.dot(c.0 + 40.0, M + 38.0);
                self.shade(c.0, M - 60.0, 10.0, 44.0);
                self.poly(&[at(0.0, 18.0), at(-124.0, -6.0), at(0.0, -14.0)]);
                for (x, z) in [(-46.0, -46.0), (-22.0, -62.0), (4.0, -66.0), (30.0, -60.0), (52.0, -44.0)] {
                    self.dot(c.0 + z, M + x);
                }
                self.line(&[at(-40.0, 112.0), at(-100.0, 190.0), at(-76.0, 230.0)]);
                self.line(&[at(-76.0, 160.0), at(-130.0, 176.0)]);
                self.line(&[at(40.0, 112.0), at(90.0, 200.0)]);
                self.line(&[at(66.0, 160.0), at(116.0, 170.0)]);
                self.dot(210.0, M);
                self.dot(120.0, M);
            }
        }
        let g = |a: f32, z: f32| (hand.0 + z, hand.1 + a);
        match prop {
            0 => self.balloon(hand.0, hand.1, (300.0, 10.0), true),
            1 => {
                self.line(&[g(0.0, -40.0), g(4.0, 250.0)]);
                self.shade(hand.0 + 290.0, hand.1, 40.0, 110.0);
                self.line(&[g(-140.0, 230.0), g(-90.0, 330.0), g(4.0, 370.0), g(90.0, 330.0), g(136.0, 230.0), g(90.0, 254.0), g(48.0, 232.0), g(4.0, 256.0), g(-44.0, 232.0), g(-92.0, 256.0), g(-138.0, 232.0)]);
            }
            2 => {
                self.shade(hand.0 + 130.0, hand.1, 50.0, 48.0);
                self.line(&[g(-64.0, 190.0), g(-54.0, 100.0), g(0.0, 66.0), g(54.0, 100.0), g(64.0, 190.0), g(-62.0, 190.0)]);
                self.line(&[g(-60.0, 170.0), g(-104.0, 166.0), g(-96.0, 110.0), g(-52.0, 104.0)]);
                self.line(&[g(60.0, 170.0), g(104.0, 166.0), g(96.0, 110.0), g(52.0, 104.0)]);
                self.line(&[g(0.0, 66.0), g(0.0, 34.0)]);
                self.ring(hand.0 + 226.0, hand.1, 34.0, 26.0);
            }
            3 => {
                self.shade(hand.0 + 120.0, hand.1, 80.0, 34.0);
                self.line(&[g(-10.0, 30.0), g(-58.0, 110.0), g(-34.0, 200.0), g(0.0, 236.0), g(38.0, 196.0), g(58.0, 110.0), g(10.0, 30.0)]);
                self.line(&[g(-10.0, 30.0), g(-60.0, -30.0), g(0.0, -14.0), g(60.0, -32.0), g(10.0, 30.0)]);
                self.eye(hand.0 + 180.0, hand.1 - 4.0, 15.0);
                self.line(&[g(-16.0, 222.0), g(0.0, 212.0), g(18.0, 222.0)]);
            }
            4 => {
                self.shade(hand.0 + 70.0, hand.1, 30.0, 50.0);
                self.line(&[g(-70.0, 116.0), g(-56.0, 50.0), g(0.0, 34.0), g(56.0, 50.0), g(70.0, 116.0), g(-68.0, 116.0)]);
                self.line(&[g(66.0, 100.0), g(108.0, 94.0), g(98.0, 58.0), g(56.0, 56.0)]);
                for a in [-26.0, 24.0] {
                    self.line(&[g(a, 140.0), g(a + 16.0, 166.0), g(a - 10.0, 196.0), g(a + 8.0, 226.0)]);
                }
            }
            _ => {
                self.poly(&[g(-52.0, 130.0), g(0.0, -34.0), g(52.0, 130.0)]);
                self.line(&[g(-34.0, 80.0), g(24.0, 44.0)]);
                self.line(&[g(-16.0, 126.0), g(36.0, 84.0)]);
                self.shade(hand.0 + 170.0, hand.1, 40.0, 50.0);
                self.line(&[g(-58.0, 130.0), g(-66.0, 190.0), g(0.0, 246.0), g(66.0, 190.0), g(56.0, 130.0), g(-56.0, 130.0)]);
                self.line(&[g(30.0, 128.0), g(38.0, 88.0), g(48.0, 128.0)]);
            }
        }
    }

    fn bottom(&mut self, who: u32, prop: u32) {
        let hw = 170.0 + self.r.near(16.0);
        let floor = 600.0;
        // each foot: where it stands, how wide it is
        let mut feet: Vec<(f32, f32)> = vec![];
        let x = |k: f32, a: f32| M + k * a;
        match who {
            0 | 6 => {
                self.shade(260.0, M, 220.0, hw * 0.95);
                self.line(&[(0.0, M - hw), (240.0, M - hw - 40.0), (520.0, M - hw - 80.0)]);
                self.line(&[(0.0, M + hw), (240.0, M + hw + 40.0), (520.0, M + hw + 80.0)]);
                self.line(&[(520.0, M - hw - 80.0), (548.0, M - 120.0), (524.0, M - 30.0), (550.0, M + 70.0), (520.0, M + hw + 80.0)]);
                if who == 0 {
                    self.line(&[(470.0, M - hw - 70.0), (498.0, M - 110.0), (476.0, M), (498.0, M + 110.0), (470.0, M + hw + 70.0)]);
                    for a in [-190.0, -90.0, 0.0, 100.0, 196.0] {
                        self.dot(514.0, M + a);
                    }
                } else {
                    for (d, s) in [(140.0, M - 80.0), (260.0, M + 90.0), (390.0, M - 110.0)] {
                        self.shape(&[(d + 34.0, s), (d - 24.0, s + 22.0), (d + 12.0, s - 34.0), (d + 12.0, s + 34.0), (d - 24.0, s - 22.0)]);
                    }
                }
                for k in [-1.0, 1.0] {
                    self.line(&[(544.0, x(k, 50.0)), (floor, x(k, 46.0)), (floor, x(k, 130.0)), (570.0, x(k, 186.0)), (548.0, x(k, 130.0))]);
                    feet.push((x(k, 100.0), 60.0));
                }
            }
            1 => {
                self.shade(110.0, M, 90.0, hw * 0.8);
                self.poly(&[(0.0, M - hw), (200.0, M - hw), (200.0, M + hw), (0.0, M + hw)]);
                for k in [-1.0, 1.0] {
                    self.poly(&[(200.0, x(k, 80.0)), (450.0, x(k, 80.0))]);
                    self.poly(&[(200.0, x(k, 124.0)), (450.0, x(k, 124.0))]);
                    self.line(&[(320.0, x(k, 80.0)), (330.0, x(k, 124.0))]);
                    self.line(&[(450.0, x(k, 30.0)), (450.0, x(k, 180.0)), (525.0, x(k, 214.0)), (floor, x(k, 180.0)), (floor, x(k, 30.0)), (525.0, x(k, 8.0)), (452.0, x(k, 30.0))]);
                    self.ring(526.0, x(k, 62.0), 32.0, 32.0);
                    self.ring(526.0, x(k, 150.0), 32.0, 32.0);
                    feet.push((x(k, 106.0), 80.0));
                }
                self.ring(100.0, M, 40.0, 40.0);
                self.line(&[(100.0, M), (124.0, M + 18.0)]);
            }
            2 => {
                self.shade(110.0, M, 100.0, hw * 0.8);
                self.line(&[(0.0, M - hw), (110.0, M - hw - 6.0), (220.0, M - 80.0), (244.0, M), (220.0, M + 80.0), (110.0, M + hw + 6.0), (0.0, M + hw)]);
                self.line(&[(70.0, M + hw), (20.0, M + hw + 120.0), (80.0, M + hw + 90.0), (90.0, M + hw + 150.0), (130.0, M + hw + 70.0), (150.0, M + hw - 20.0)]);
                for k in [-1.0, 1.0] {
                    self.line(&[(236.0, x(k, 56.0)), (400.0, x(k, 76.0)), (floor - 10.0, x(k, 70.0))]);
                    self.poly(&[(floor, x(k, 10.0)), (floor - 20.0, x(k, 70.0)), (floor + 6.0, x(k, 76.0)), (floor - 20.0, x(k, 74.0)), (floor, x(k, 140.0))]);
                    feet.push((x(k, 74.0), 50.0));
                }
            }
            3 => {
                self.shade(120.0, M, 100.0, hw * 0.8);
                self.line(&[(0.0, M - hw), (130.0, M - hw), (230.0, M - 60.0), (230.0, M + 60.0), (130.0, M + hw), (0.0, M + hw)]);
                for k in [-1.0, 1.0] {
                    self.tube(&[(170.0, x(k, 110.0)), (250.0, x(k, 300.0)), (420.0, x(k, 230.0)), (570.0, x(k, 200.0))], 80.0, 40.0);
                    self.poly(&[(565.0, x(k, 180.0)), (floor, x(k, 110.0)), (floor - 14.0, x(k, 170.0)), (floor + 6.0, x(k, 200.0)), (floor - 14.0, x(k, 230.0)), (floor, x(k, 300.0)), (565.0, x(k, 220.0))]);
                    feet.push((x(k, 200.0), 66.0));
                }
            }
            4 | 7 | 5 | 10 => {
                let fat = who == 4;
                self.shade(105.0, M, 90.0, hw * 0.85);
                let (out, inn) = if fat { (hw + 14.0, 40.0) } else { (150.0, 46.0) };
                let hem = 500.0;
                for k in [-1.0, 1.0] {
                    let peg = who == 5 && k > 0.0;
                    let end = if peg { 330.0 } else { hem };
                    self.line(&[(0.0, x(k, hw)), (160.0, x(k, hw + 4.0)), (end - 80.0, x(k, out)), (end, x(k, out - 6.0))]);
                    self.line(&[(end, x(k, out - 6.0)), (end + 10.0, x(k, 96.0)), (end, x(k, inn))]);
                    self.line(&[(end, x(k, inn)), (260.0, x(k, 30.0)), (200.0, M)]);
                    if peg {
                        self.poly(&[(end + 6.0, x(k, 76.0)), (floor, x(k, 88.0)), (floor, x(k, 112.0)), (end + 6.0, x(k, 122.0))]);
                    } else {
                        self.line(&[(hem + 8.0, x(k, 56.0)), (floor, x(k, 44.0)), (floor, x(k, 150.0)), (floor - 24.0, x(k, 206.0)), (floor - 60.0, x(k, 180.0)), (hem + 8.0, x(k, 132.0))]);
                    }
                    feet.push((x(k, 100.0), 62.0));
                }
                if who == 10 {
                    self.tube(&[(100.0, M + hw), (190.0, M + hw + 90.0), (90.0, M + hw + 170.0), (20.0, M + hw + 130.0)], 34.0, 26.0);
                }
                if who == 5 || who == 10 {
                    self.line(&[(44.0, M - hw), (56.0, M), (44.0, M + hw)]);
                    self.shape(&[(24.0, M - 28.0), (24.0, M + 28.0), (80.0, M + 28.0), (80.0, M - 28.0)]);
                }
                if who == 7 {
                    for k in [-1.0, 1.0] {
                        self.ring(400.0, x(k, 98.0), 26.0, 30.0);
                    }
                    self.line(&[(60.0, M - 90.0), (90.0, M), (60.0, M + 90.0)]);
                }
                if fat {
                    self.ring(90.0, M, 50.0, 84.0);
                    self.dot(90.0, M);
                }
            }
            8 => {
                self.shade(90.0, M, 80.0, hw * 0.85);
                self.line(&[(0.0, M - hw), (90.0, M - hw - 10.0), (150.0, M - hw - 60.0)]);
                self.line(&[(0.0, M + hw), (90.0, M + hw + 10.0), (150.0, M + hw + 60.0)]);
                for (i, a) in [-190.0f32, -112.0, -38.0, 38.0, 112.0, 190.0].into_iter().enumerate() {
                    let w = if a < 0.0 { -34.0 } else { 34.0 };
                    let e = a * 1.6;
                    self.tube(&[(130.0, M + a), (290.0, M + a * 1.25 + w), (430.0, M + e - w * 0.6), (565.0, M + e), (540.0, M + e + w * 1.7)], 58.0, 20.0);
                    if i == 1 || i == 4 {
                        feet.push((M + e, 44.0));
                    }
                }
            }
            9 => {
                self.shade(240.0, M, 210.0, hw * 0.85);
                self.line(&[(0.0, M - hw), (260.0, M - hw - 10.0), (470.0, M - hw - 50.0), (560.0, M - hw - 30.0), (450.0, M - 110.0), (570.0, M - 50.0), (460.0, M), (572.0, M + 54.0), (450.0, M + 110.0), (560.0, M + hw + 30.0), (470.0, M + hw + 50.0), (260.0, M + hw + 10.0), (0.0, M + hw)]);
                feet.push((M - 50.0, 50.0));
                feet.push((M + 54.0, 50.0));
            }
            _ => {
                self.shade(330.0, M, 230.0, 220.0);
                self.line(&[(0.0, M - hw), (50.0, M - hw + 30.0), (150.0, M - 240.0), (330.0, M - 290.0), (520.0, M - 200.0), (floor, M), (520.0, M + 200.0), (330.0, M + 290.0), (150.0, M + 240.0), (50.0, M + hw - 30.0), (0.0, M + hw)]);
                for d in [140.0, 260.0, 380.0] {
                    self.ring(d, M, 16.0, 16.0);
                }
                feet.push((M - 90.0, 60.0));
                feet.push((M + 90.0, 60.0));
            }
        }
        let f = floor;
        match prop {
            0 => {
                for &(s, w) in &feet {
                    self.poly(&[(f + 4.0, s - w), (f + 24.0, s - w), (f + 24.0, s + w), (f + 4.0, s + w)]);
                    for a in [-0.62, 0.62] {
                        self.ring(f + 48.0, s + a * w, 22.0, 22.0);
                    }
                }
            }
            1 => {
                let s = 900.0;
                self.shade(f - 40.0, s, 26.0, 50.0);
                self.line(&[(f - 60.0, s - 40.0), (f - 90.0, s - 54.0), (f - 130.0, s - 50.0), (f - 146.0, s - 20.0), (f - 120.0, s + 4.0), (f - 80.0, s + 4.0), (f - 74.0, s + 50.0), (f - 90.0, s + 84.0), (f - 40.0, s + 74.0), (f - 12.0, s + 20.0), (f - 20.0, s - 34.0), (f - 62.0, s - 40.0)]);
                self.line(&[(f - 124.0, s - 52.0), (f - 108.0, s - 90.0), (f - 100.0, s - 54.0)]);
                self.dot(f - 122.0, s - 24.0);
                for a in [0.0, 30.0] {
                    self.poly(&[(f - 14.0, s + a), (f + 14.0, s + a), (f + 14.0, s + a - 24.0)]);
                }
            }
            2 => {
                let (s, w) = feet[0];
                self.shade(f - 20.0, s, 60.0, w);
                self.poly(&[(f - 100.0, s - w - 34.0), (f + 50.0, s - w - 6.0), (f + 50.0, s + w + 6.0), (f - 100.0, s + w + 34.0)]);
                self.line(&[(f - 100.0, s - w - 34.0), (f - 80.0, s), (f - 100.0, s + w + 34.0), (f - 118.0, s), (f - 100.0, s - w - 30.0)]);
                self.line(&[(f - 100.0, s - w - 34.0), (f - 30.0, s - w - 90.0), (f + 10.0, s - w - 40.0)]);
            }
            3 => self.puddle(M, f, true),
            4 => {
                for (i, &(s, w)) in feet.iter().enumerate() {
                    if i % 2 == 0 {
                        for j in 0..3 {
                            let d = f - 150.0 + j as f32 * 30.0;
                            self.line(&[(d, s - w), (d + 8.0, s), (d, s + w)]);
                        }
                    } else {
                        self.shade(f - 110.0, s, 40.0, w);
                        self.line(&[(f - 164.0, s - w), (f - 154.0, s), (f - 164.0, s + w)]);
                    }
                }
            }
            _ => {
                self.shape(&[(f + 6.0, M - 240.0), (f + 130.0, M - 236.0), (f + 130.0, M + 236.0), (f + 6.0, M + 240.0)]);
                self.line(&[(f + 40.0, M - 236.0), (f + 44.0, M + 236.0)]);
                self.line(&[(f + 92.0, M - 236.0), (f + 88.0, M + 236.0)]);
            }
        }
    }
}

/// `half`: 0 front or top, 1 back or bottom.
pub fn draw(axis: u32, who: u32, prop: u32, half: usize, seed: u32) -> Vec<Stroke> {
    let mut h = Hand { r: Rng::new(seed), out: vec![] };
    match (axis, half) {
        (0, 0) => h.front(who, prop),
        (0, _) => h.back(who, prop),
        (_, 0) => h.top(who, prop),
        _ => h.bottom(who, prop),
    }
    h.out
}
