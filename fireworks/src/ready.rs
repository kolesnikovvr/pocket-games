//! Ready-made shows: choreography from a seed.
use crate::codec::{Event, TICKS};
use crate::Rng;

pub const PEONY: u16 = 0;
pub const CHRYS: u16 = 1;
pub const WILLOW: u16 = 2;
pub const PALM: u16 = 3;
pub const RING: u16 = 4;
pub const CRACKLE: u16 = 5;
pub const SPLIT: u16 = 6;
pub const HEART: u16 = 7;

struct Score {
    ev: Vec<Event>,
    r: Rng,
}
impl Score {
    fn at(&mut self, t: f32, shell: u16, color: u16, x: f32, y: f32) {
        self.ev.push(Event {
            t: (t * TICKS).round().max(0.0) as u16,
            shell,
            color,
            x: (x.clamp(0.0, 1.0) * 127.0).round() as u16,
            y: (y.clamp(0.0, 1.0) * 0.8 * 63.0).round() as u16,
        });
    }
    fn pair(&mut self, t: f32, shell: u16, color: u16, dx: f32, y: f32) {
        self.at(t, shell, color, 0.5 - dx, y);
        self.at(t, shell, color, 0.5 + dx, y);
    }
    /// A run of small bursts from one side to the other.
    fn sweep(&mut self, t: f32, step: f32, n: usize, shell: u16, colors: &[u16], y: f32) {
        let flip = self.r.f() < 0.5;
        for i in 0..n {
            let u = i as f32 / (n - 1) as f32;
            let x = 0.08 + 0.84 * if flip { 1.0 - u } else { u };
            let arch = y + 0.22 * (u * std::f32::consts::PI).sin();
            self.at(t + i as f32 * step, shell, colors[i % colors.len()], x, arch);
        }
    }
    fn barrage(&mut self, t: f32, len: f32, n: usize, shells: &[u16], colors: &[u16]) {
        for i in 0..n {
            let u = i as f32 / n as f32;
            // closer and closer together, never twice on the same spot
            let x = (i as f32 * 0.618 + 0.13).fract() * 0.84 + 0.08;
            let y = 0.42 + 0.5 * self.r.f();
            let shell = shells[(self.r.f() * shells.len() as f32) as usize];
            self.at(t + len * u.powf(0.75), shell, colors[i % colors.len()], x, y);
        }
    }
}

/// colours: 0 gold 1 silver 2 red 3 green 4 blue 5 violet 6 pink 7 two colours
pub fn events(kind: u8, seed: u8) -> Vec<Event> {
    let mut s = Score { ev: vec![], r: Rng::new(seed as u32 * 977 + kind as u32 * 31 + 5) };
    let hues: [[u16; 3]; 4] = [[2, 0, 1], [4, 1, 5], [6, 5, 0], [3, 0, 4]];
    let c = hues[(s.r.f() * 4.0) as usize & 3];
    match kind {
        1 => {
            // Slow gold: long willows with air between them
            s.at(0.0, WILLOW, 0, 0.5, 0.82);
            s.pair(2.6, CHRYS, 0, 0.27, 0.6);
            s.at(4.4, RING, 1, 0.5, 0.76);
            s.pair(6.2, WILLOW, 0, 0.3, 0.7);
            s.sweep(8.4, 0.28, 7, PALM, &[0, 1], 0.45);
            s.at(11.6, CHRYS, 1, 0.5, 0.88);
            s.pair(12.6, CRACKLE, 0, 0.25, 0.62);
            s.at(14.6, WILLOW, 0, 0.3, 0.86);
            s.at(15.2, WILLOW, 0, 0.7, 0.86);
            s.at(15.8, WILLOW, 1, 0.5, 0.7);
            s.barrage(18.0, 4.2, 14, &[CHRYS, WILLOW, CHRYS], &[0, 0, 1]);
            s.pair(22.6, WILLOW, 0, 0.32, 0.84);
            s.at(22.6, WILLOW, 0, 0.5, 0.92);
        }
        2 => {
            // Quick step: hearts, rings and runs on a beat
            let b = 0.44;
            s.at(0.0, HEART, 6, 0.5, 0.78);
            for i in 0..8 {
                let side = if i % 2 == 0 { 0.24 } else { 0.76 };
                s.at(4.0 * b + i as f32 * b, [PEONY, RING][i / 2 % 2], c[i % 3], side, 0.5 + 0.05 * i as f32);
            }
            s.sweep(13.0 * b, b / 2.0, 9, PEONY, &c, 0.42);
            s.pair(19.0 * b, SPLIT, c[0], 0.24, 0.72);
            s.at(21.0 * b, SPLIT, c[1], 0.5, 0.86);
            s.sweep(24.0 * b, b / 2.0, 9, PALM, &c, 0.38);
            s.pair(30.0 * b, HEART, 2, 0.26, 0.66);
            s.at(32.0 * b, HEART, 6, 0.5, 0.86);
            for i in 0..6 {
                s.pair((35.0 + i as f32) * b, [RING, PEONY, CRACKLE][i % 3], c[i % 3], 0.34 - 0.05 * i as f32, 0.48 + 0.07 * i as f32);
            }
            s.barrage(42.0 * b, 9.0 * b, 20, &[PEONY, RING, SPLIT, PEONY, CRACKLE], &[c[0], c[1], c[2], 7]);
            s.pair(52.0 * b, HEART, 6, 0.27, 0.7);
            s.at(52.0 * b, HEART, 2, 0.5, 0.88);
        }
        _ => {
            // Whole sky: everything, building to a wall of light
            s.at(0.0, CHRYS, c[0], 0.5, 0.86);
            s.pair(1.6, PEONY, c[1], 0.28, 0.62);
            s.pair(2.8, RING, c[2], 0.2, 0.8);
            s.at(4.0, CRACKLE, 0, 0.5, 0.7);
            s.sweep(5.4, 0.2, 10, PEONY, &c, 0.42);
            s.pair(8.4, PALM, 0, 0.27, 0.74);
            s.at(9.6, SPLIT, c[0], 0.5, 0.88);
            s.pair(10.8, SPLIT, c[1], 0.3, 0.6);
            s.sweep(12.4, 0.16, 11, PALM, &[0, 1], 0.36);
            s.at(14.8, WILLOW, 0, 0.5, 0.9);
            s.pair(15.6, CHRYS, 7, 0.3, 0.72);
            s.barrage(17.6, 6.4, 34, &[PEONY, CHRYS, CRACKLE, PEONY, SPLIT, RING], &[c[0], c[1], 7, c[2]]);
            s.pair(24.4, WILLOW, 0, 0.32, 0.8);
            s.at(24.4, WILLOW, 1, 0.5, 0.93);
        }
    }
    s.ev.sort_by_key(|e| e.t);
    s.ev
}
