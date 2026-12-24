//! Scripted players. They see the road and the signs, react late and mistime things, like people.

use crate::rng::Rng;
use crate::sim::{Run, State, RIDE};
use crate::terrain::{DIG, HOP, RUN};

#[derive(Clone, Copy, PartialEq)]
pub enum Style {
    /// Reads the signs: digs in, hops, lets go.
    Timing,
    /// Never lets go of the right side.
    Hold,
    /// Never lets go and hops all the time.
    Mash,
}

#[derive(Clone, Copy)]
pub struct Player {
    pub style: Style,
    /// Steps between seeing and doing.
    pub delay: usize,
    /// How far off a hop can be, in seconds.
    pub slop: f64,
    /// Chance to miss a sign completely.
    pub miss: f64,
    /// Hops in time on calm stretches.
    pub skip: bool,
    /// Hops when the beetle, not the egg, is at the thistles.
    pub early: bool,
}

pub const GOOD: Player = Player { style: Style::Timing, delay: 20, slop: 0.05, miss: 0.02, skip: false, early: false };
pub const CASUAL: Player = Player { style: Style::Timing, delay: 28, slop: 0.10, miss: 0.10, skip: false, early: false };
pub const WEAK: Player = Player { style: Style::Timing, delay: 36, slop: 0.16, miss: 0.25, skip: false, early: false };
pub const EARLY: Player = Player { early: true, ..CASUAL };
pub const SKIPPER: Player = Player { skip: true, ..CASUAL };
pub const HOLD: Player = Player { style: Style::Hold, delay: 1, slop: 0.0, miss: 0.0, skip: false, early: false };
pub const MASH: Player = Player { style: Style::Mash, delay: 1, slop: 0.0, miss: 0.0, skip: false, early: false };

pub fn play(run: &mut Run, who: Player, seed: u64, limit: f64) -> State {
    let mut rng = Rng::new(seed);
    let mut queue = std::collections::VecDeque::from(vec![1.0; who.delay.max(1)]);
    let mut slop: Vec<(f64, bool, bool)> = Vec::new();
    for _ in &run.land.marks {
        slop.push((rng.range(-who.slop, who.slop), rng.unit() < who.miss, false));
    }
    let mut i = 0u32;
    while run.state == State::Going && run.time < limit {
        i += 1;
        let want = match who.style {
            Style::Hold => 1.0,
            Style::Mash => {
                if i % 70 == 0 {
                    run.press_hop();
                }
                1.0
            }
            Style::Timing => read(run, &mut slop, who),
        };
        queue.push_back(want);
        run.step(queue.pop_front().unwrap());
        run.events.clear();
    }
    run.state
}

pub fn read(run: &mut Run, slop: &mut [(f64, bool, bool)], who: Player) -> f64 {
    let (x, v) = (run.e.x, run.e.vx);
    let mut top: f64 = [6.3, 6.8, 7.6, 8.4][run.kit[RIDE] as usize];
    let foot = if run.feet > 0 { run.foot_x } else { 0.2 };
    let mut hop = false;
    let mut go = false;
    for (m, s) in run.land.marks.iter().zip(slop.iter_mut()) {
        if s.1 || m.x + m.len < x || m.x > x + 14.0 {
            continue;
        }
        match m.kind {
            DIG if x > m.x - 1.5 - v.max(0.0) * 0.55 => top = top.min(3.6),
            RUN if x > m.x - 3.0 => go = true,
            HOP if !s.2 && if who.early { run.b.x + run.b.vx * s.0 > m.x - 0.8 } else { x + foot + v * (0.07 + s.0) > m.x } => {
                s.2 = true;
                hop = true;
            }
            HOP if x > m.x - 3.5 && v < 7.5 => go = true,
            _ => {}
        }
    }
    if hop {
        run.press_hop();
    }
    if who.skip && !hop && v > 3.5 && run.wind == 0.0 {
        let calm = run.land.marks.iter().all(|m| m.x + m.len < x - 2.0 || m.x > x + 10.0) && (run.land.at(x + 7.0) - run.land.at(x)).abs() < 0.7;
        // About a tenth of a second after he lands, which is what people manage.
        if calm && run.grounded && run.stand > 0.08 {
            run.press_hop();
            return 1.0;
        }
        if calm && run.chain > 0 {
            return 1.0;
        }
    }
    if go || hop {
        return 1.0;
    }
    if run.wind >= 0.5 {
        top = top.min(4.2);
    }
    let steep = run.land.at(x) - run.land.at(x + 4.0);
    if steep > 1.2 {
        top = top.min(5.5);
    }
    if v > top {
        -1.0
    } else if v > top * 0.9 {
        0.0
    } else {
        1.0
    }
}
