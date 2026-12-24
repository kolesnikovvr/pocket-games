use crate::body::*;
use crate::judge::{judge, Job, Verdict};
use crate::rooms::*;
use crate::wall::*;

pub struct Game {
    pub room: Room,
    pub wall: Vec<u8>,
    pub x0: i32,
    pub vw: i32,
    pub pose: usize,
    /// centre of the creature, in units
    pub x: f32,
    pub y: f32,
    pub mask: Vec<u8>,
    pub skin: Vec<u8>,
    undo: Vec<Vec<u8>>,
    pub verdict: Verdict,
    job: Option<Job>,
    pub behind: Vec<u8>,
    /// extents of the pose: left, top, right, bottom from the centre
    pub ext: [f32; 4],
}
const RW: usize = BW * 2;
const RH: usize = BH * 2;

impl Game {
    pub fn new(room: Room, wide: bool) -> Game {
        let mut g = Game { room, wall: vec![], x0: 0, vw: 0, pose: 0, x: room.x, y: room.y, mask: vec![], skin: vec![], undo: vec![],
            verdict: Verdict::default(), job: None, behind: vec![], ext: [0.; 4] };
        g.view(wide);
        g.set_pose(room.pose);
        g
    }
    pub fn view(&mut self, wide: bool) {
        self.x0 = if wide { -150 } else { 220 };
        self.vw = if wide { WALL_W } else { 360 };
        raster(&self.room.wall, self.x0, self.vw, &mut self.wall);
    }
    pub fn set_pose(&mut self, p: usize) {
        self.pose = p % 4;
        self.mask = mask(self.pose);
        let mut e = [0usize, 0, 0, 0];
        e[0] = RW; e[1] = RH;
        for j in 0..RH { for i in 0..RW { if self.mask[j * RW + i] > 127 {
            e[0] = e[0].min(i); e[1] = e[1].min(j); e[2] = e[2].max(i + 1); e[3] = e[3].max(j + 1);
        } } }
        self.ext = [e[0] as f32 / 2. - BW as f32 / 2., e[1] as f32 / 2. - BH as f32 / 2., e[2] as f32 / 2. - BW as f32 / 2., e[3] as f32 / 2. - BH as f32 / 2.];
        self.clean();
        self.place(self.x, self.y);
    }
    /// seconds to paint here: the poster is looked at first, so there it is much less
    pub fn time(&self) -> f32 {
        let k = self.room.wall.nook;
        if k.kind == 0 { return self.room.time; }
        let (hw, hh) = k.half();
        let (mut a, mut b) = (0, 0);
        for j in (0..RH).step_by(6) { for i in (0..RW).step_by(6) { if self.mask[j * RW + i] > 127 {
            a += 1;
            let (x, y) = (self.x - BW as f32 / 2. + i as f32 / 2., self.y - BH as f32 / 2. + j as f32 / 2.);
            if (x - k.x).abs() < hw && (y - k.y).abs() < hh { b += 1; }
        } } }
        if b * 2 > a { (self.room.time * 0.4).round() } else { self.room.time }
    }
    pub fn clean(&mut self) {
        self.job = None;
        self.skin = vec![0; RW * RH * 4];
        self.undo.clear();
        for (q, m) in self.mask.iter().enumerate() {
            self.skin[q * 4..q * 4 + 3].copy_from_slice(&BLANK);
            self.skin[q * 4 + 3] = *m;
        }
    }
    /// always whole, always on the wall
    pub fn place(&mut self, x: f32, y: f32) {
        let e = self.ext;
        self.x = x.clamp(222. - e[0], 578. - e[2]).round();
        self.y = y.clamp(2. - e[1], 448. - e[3]).round();
    }
    pub fn pick(&self, x: f32, y: f32) -> u32 {
        let c = color(&self.room.wall, x.clamp(-150., 949.9), y.clamp(0., 449.9));
        ((c[0] * 255. + 0.5) as u32) << 16 | ((c[1] * 255. + 0.5) as u32) << 8 | (c[2] * 255. + 0.5) as u32
    }
    fn local(&self, x: f32, y: f32) -> (f32, f32) {
        ((x - self.x + BW as f32 / 2.) * 2., (y - self.y + BH as f32 / 2.) * 2.)
    }
    pub fn on_body(&self, x: f32, y: f32) -> bool {
        let (i, j) = self.local(x, y);
        i >= 0. && j >= 0. && (i as usize) < RW && (j as usize) < RH && self.mask[j as usize * RW + i as usize] > 127
    }
    pub fn save(&mut self) {
        if self.undo.len() == 16 { self.undo.remove(0); }
        self.undo.push(self.skin.clone());
    }
    pub fn undo(&mut self) -> bool {
        match self.undo.pop() { Some(s) => { self.skin = s; true } None => false }
    }
    pub fn rewind(&mut self) {
        if let Some(s) = self.undo.last() { self.skin.copy_from_slice(s); }
    }
    pub fn fill(&mut self, c: u32) {
        self.save();
        for q in 0..RW * RH { self.put(q, c, 1.); }
    }
    fn put(&mut self, q: usize, c: u32, a: f32) {
        for k in 0..3 {
            let v = (c >> (16 - 8 * k) & 255) as f32;
            let o = self.skin[q * 4 + k] as f32;
            self.skin[q * 4 + k] = (o + (v - o) * a + 0.5) as u8;
        }
    }
    /// one piece of a stroke, radius in units; flat ends for the ruler. Returns how many pixels of the creature it changed.
    pub fn seg(&mut self, a: (f32, f32), b: (f32, f32), r: f32, c: u32, flat: bool) -> u32 {
        let (a, b, r) = (self.local(a.0, a.1), self.local(b.0, b.1), r * 2.);
        let (dx, dy) = (b.0 - a.0, b.1 - a.1);
        let l = (dx * dx + dy * dy).sqrt();
        let lo = |v: f32, m: usize| (v - r - 2.).max(0.).min(m as f32) as usize;
        let hi = |v: f32, m: usize| (v + r + 2.).max(0.).min(m as f32) as usize;
        let mut n = 0;
        for j in lo(a.1.min(b.1), RH)..hi(a.1.max(b.1), RH) {
            for i in lo(a.0.min(b.0), RW)..hi(a.0.max(b.0), RW) {
                let q = j * RW + i;
                if self.mask[q] == 0 { continue; }
                let (x, y) = (i as f32 + 0.5 - a.0, j as f32 + 0.5 - a.1);
                let d = if flat && l > 0.1 {
                    let (t, s) = ((x * dx + y * dy) / l, (x * dy - y * dx) / l);
                    (s.abs() - r).max(-t).max(t - l)
                } else {
                    let t = if l > 0. { ((x * dx + y * dy) / (l * l)).clamp(0., 1.) } else { 0. };
                    ((x - dx * t).powi(2) + (y - dy * t).powi(2)).sqrt() - r
                };
                let k = (0.5 - d).clamp(0., 1.);
                if k > 0. {
                    let was = [self.skin[q * 4], self.skin[q * 4 + 1], self.skin[q * 4 + 2]];
                    self.put(q, c, k);
                    if was != self.skin[q * 4..q * 4 + 3] { n += 1; }
                }
            }
        }
        n
    }
    pub fn wall_behind(&self) -> Vec<u8> {
        let mut o = vec![255u8; RW * RH * 4];
        let (sx, sy) = (((self.x - self.x0 as f32) as i32 - BW as i32 / 2) * 2, (self.y as i32 - BH as i32 / 2) * 2);
        for j in 0..RH as i32 { for i in 0..RW as i32 {
            let (x, y) = (sx + i, sy + j);
            if x < 0 || y < 0 || x >= self.vw * 2 || y >= WALL_H * 2 { continue; }
            let s = ((y * self.vw * 2 + x) * 4) as usize;
            let d = (j as usize * RW + i as usize) * 4;
            o[d..d + 3].copy_from_slice(&self.wall[s..s + 3]);
        } }
        o
    }
    pub fn judge(&mut self) -> f32 {
        self.behind = self.wall_behind();
        self.verdict = judge(&self.skin, &self.behind, &self.mask, self.room.eyes, irregular(self.room.wall.kind));
        self.verdict.total
    }
    /// the same verdict bit by bit: call until it says true
    pub fn judge_step(&mut self) -> bool {
        if self.job.is_none() {
            self.behind = self.wall_behind();
            self.job = Some(Job::new(&self.mask, self.room.eyes, irregular(self.room.wall.kind)));
            return false;
        }
        let done = self.job.as_mut().is_some_and(|j| j.step(&self.skin, &self.behind));
        if done { if let Some(j) = self.job.take() { self.verdict = j.out; } }
        done
    }
}
