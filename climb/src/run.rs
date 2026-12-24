//! A run is its input log: the tick and value of every fling. Replaying it rebuilds the exact state,
//! so the same bytes serve as save file, ghost and challenge link.
use crate::sim::{level, World, PI};

pub const VERSION: u8 = 1;
/// Three hours of play; longer logs are refused when they come from outside.
pub const MAX_TICKS: u32 = 3 * 3600 * 120;
pub const MAX_EVENTS: usize = 40_000;
pub const ANGLES: u16 = 1024;

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Ev {
    pub tick: u32,
    /// Angle step * 64 + power 1..=63; power 0 means squelch (0) or calm mode on (1).
    pub code: u16,
}

pub fn code(angle: f32, power: f32) -> u16 {
    let a = ((angle / (2.0 * PI) + 2.0) * ANGLES as f32 + 0.5) as u32 % ANGLES as u32;
    let p = (power * 63.0 + 0.5).clamp(1.0, 63.0) as u16;
    a as u16 * 64 + p
}

#[derive(Clone)]
pub struct Run {
    pub w: World,
    pub log: Vec<Ev>,
}

impl Default for Run {
    fn default() -> Self {
        Run { w: World::new(), log: vec![] }
    }
}

pub fn apply(w: &mut World, code: u16) -> bool {
    match (code & 63, code >> 6) {
        (0, 0) => w.puff(),
        (0, 1) => {
            w.calm_on();
            true
        }
        (0, _) => false,
        (p, a) => w.fling(a as f32 / ANGLES as f32 * 2.0 * PI, p as f32 / 63.0),
    }
}

impl Run {
    pub fn input(&mut self, code: u16) -> bool {
        let ok = apply(&mut self.w, code);
        if ok {
            self.log.push(Ev { tick: self.w.tick, code });
        }
        ok
    }

    pub fn encode(&self) -> Vec<u8> {
        let mut o = vec![VERSION];
        o.extend(level().hash.to_le_bytes());
        varint(&mut o, self.w.tick);
        varint(&mut o, self.log.len() as u32);
        let mut last = 0;
        for e in &self.log {
            varint(&mut o, e.tick - last);
            o.extend(e.code.to_le_bytes());
            last = e.tick;
        }
        let c = sum(&o);
        o.extend(c.to_le_bytes());
        o
    }

    /// Reads and checks a log; None for anything damaged or from another tower.
    pub fn parse(b: &[u8], max_ticks: u32) -> Option<(u32, Vec<Ev>)> {
        if b.len() < 7 {
            return None;
        }
        let (body, tail) = b.split_at(b.len() - 2);
        if sum(body).to_le_bytes() != tail || body[0] != VERSION || body[1..3] != level().hash.to_le_bytes() {
            return None;
        }
        let mut i = 3;
        let end = unvar(body, &mut i)?;
        let n = unvar(body, &mut i)? as usize;
        if end > max_ticks || n > MAX_EVENTS {
            return None;
        }
        let mut log = Vec::with_capacity(n);
        let mut t = 0u32;
        for _ in 0..n {
            t = t.checked_add(unvar(body, &mut i)?)?;
            let c = u16::from_le_bytes([*body.get(i)?, *body.get(i + 1)?]);
            i += 2;
            if t > end {
                return None;
            }
            log.push(Ev { tick: t, code: c });
        }
        if i != body.len() {
            return None;
        }
        Some((end, log))
    }

    pub fn decode(b: &[u8], max_ticks: u32) -> Option<Run> {
        let (end, log) = Run::parse(b, max_ticks)?;
        let mut w = World::new();
        for e in &log {
            w.advance(e.tick - w.tick);
            if w.tick != e.tick || !apply(&mut w, e.code) {
                return None;
            }
        }
        w.advance(end - w.tick);
        w.ev = 0;
        Some(Run { w, log })
    }
}

fn sum(b: &[u8]) -> u16 {
    let mut h: u32 = 2166136261;
    for &x in b {
        h = (h ^ x as u32).wrapping_mul(16777619);
    }
    (h ^ (h >> 16)) as u16
}

fn varint(o: &mut Vec<u8>, mut v: u32) {
    while v > 127 {
        o.push(v as u8 | 128);
        v >>= 7;
    }
    o.push(v as u8);
}

fn unvar(b: &[u8], i: &mut usize) -> Option<u32> {
    let mut v = 0u32;
    for k in 0..5 {
        let x = *b.get(*i)?;
        *i += 1;
        v |= ((x & 127) as u32).checked_shl(7 * k)?;
        if x < 128 {
            return Some(v);
        }
    }
    None
}
