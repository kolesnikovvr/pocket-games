//! A scripted player for pacing and for hunting dead ends. It sees what a person sees, thinks a few times
//! a second, takes gaps between glances, and never uses anything but the thumb and the defence buttons.

use crate::data::*;
use crate::map::*;
use crate::*;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Style {
    /// Runs straight there and straight back, never looks, never waits.
    Lazy,
    /// Slow to react, overlooks things a third of the time, seldom runs after visitors.
    Weak,
    Casual,
    Nimble,
    /// Casual, but never buys a defence.
    Bare,
    /// Casual, but never buys a defence and never runs after anybody.
    Open,
}

#[derive(Default, Clone, Debug)]
pub struct Log {
    pub streak: u32,
    pub worst: u32,
    pub places: [u32; 6],
    pub fails: [u32; 6],
    pub first: Vec<(u32, usize)>,
    pub gates: Vec<(u32, usize)>,
    pub buys: Vec<u32>,
    pub wins: Vec<u32>,
    pub idle: u32,
    pub run_len: Vec<u32>,
    pub empties: u32,
    pub max_gap: u32,
    pub news: u32,
    /// Chases: when the last began, how long each lasted, how many were won.
    pub from: u32,
    pub chases: Vec<u32>,
    pub won: u32,
}

pub struct Bot {
    rng: u32,
    /// Ticks between two decisions.
    pub slow: u32,
    pub style: Style,
    blind: bool,
    goal: Option<usize>,
    avoid: [u32; OBJECTS],
    out: (i32, i32),
    since: u32,
    waited: u32,
    pub log: Log,
}

impl Bot {
    pub fn new(seed: u32, style: Style) -> Bot {
        let slow = match style {
            Style::Lazy => 14,
            Style::Weak => 30,
            Style::Casual | Style::Bare | Style::Open => 16,
            Style::Nimble => 8,
        };
        Bot { rng: seed | 1, slow, style, blind: style == Style::Lazy, goal: None, avoid: [0; OBJECTS], out: (0, 0), since: 0, waited: 0, log: Log::default() }
    }
    pub fn goal(&self) -> Option<usize> {
        self.goal
    }
    fn rand(&mut self) -> u32 {
        self.rng ^= self.rng << 13;
        self.rng ^= self.rng >> 17;
        self.rng ^= self.rng << 5;
        self.rng
    }

    pub fn tick(&mut self, g: &mut Game) {
        if g.stats.ticks % self.slow == 0 {
            self.think(g);
        }
        g.input(self.out.0, self.out.1);
        if g.owned() > 0 && g.carry.is_none() && g.phase == Phase::Play && self.out == (0, 0) {
            self.log.idle += 1;
        }
        g.step();
        let now = g.stats.ticks;
        let mut news = false;
        for (e, a, b) in std::mem::take(&mut g.ev) {
            match e {
                Ev::Take => self.since = now,
                Ev::Place => {
                    if self.log.from > 0 {
                        self.log.chases.push(now - self.log.from);
                        self.log.from = 0;
                        self.log.won += 1;
                    }
                    self.goal = None;
                    self.log.streak = 0;
                    self.log.places[a as usize / 4] += 1;
                    self.log.run_len.push(now - self.since);
                    if b == 1 {
                        self.log.first.push((now, a as usize));
                        news = true;
                    }
                }
                Ev::Alert => {
                    if self.log.from == 0 && g.carry.is_some() {
                        self.log.from = now;
                    }
                }
                Ev::Escaped if self.log.from > 0 && !g.chased() => {
                    self.log.chases.push(now - self.log.from);
                    self.log.from = 0;
                    self.log.won += 1;
                }
                Ev::Granted if (a as usize) <= DECOR => news = true,
                Ev::Habit if b == 1 => news = true,
                Ev::Caught => {
                    if self.log.from > 0 {
                        self.log.chases.push(now - self.log.from);
                    }
                    self.log.from = 0;
                    self.log.fails[SPEC[a as usize].yard] += 1;
                    self.log.streak += 1;
                    self.log.worst = self.log.worst.max(self.log.streak);
                    if let Some(o) = self.goal.take() {
                        self.avoid[o] = now + 60 * 25;
                    }
                }
                Ev::Buy => {
                    self.log.buys.push(now);
                    news = true;
                    if (4..=8).contains(&a) {
                        self.log.gates.push((now, a as usize - 3));
                    }
                }
                Ev::RaidLost if g.owned() == 0 => self.log.empties += 1,
                Ev::Win => {
                    self.log.wins.push(now);
                    news = true;
                }
                _ => {}
            }
        }
        if news {
            self.log.max_gap = self.log.max_gap.max(now - self.log.news);
            self.log.news = now;
        }
    }

    fn think(&mut self, g: &mut Game) {
        self.out = (0, 0);
        if self.style == Style::Weak && g.stats.ticks % (self.slow * 3) == 0 {
            self.blind = self.rand() % 3 == 0;
        }
        match g.phase {
            Phase::Won => return,
            Phase::Roll => {
                self.out = roll(g);
                return;
            }
            Phase::Play => {}
        }
        if g.stun > 0 {
            return;
        }
        // Statues: whoever is stared at stands still.
        if !self.blind && (0..GUARDS).any(|k| g.guards[k].eye == 2 && g.offends(k) && g.sees(k, g.x, g.y)) {
            return;
        }
        let chased = (0..GUARDS).any(|k| matches!(g.guards[k].mode, Mode::Chase | Mode::Alert(_)));
        if g.carry.is_some() {
            let (x, y, _) = g.hint();
            if dist(g.x, g.y, x, y) > 0.5 {
                self.walk(g, x, y, chased);
            }
            return;
        }
        // The lazy one goes for the ornament whatever is behind it.
        if chased && self.style != Style::Lazy {
            let y = yard_of(g.x, g.y);
            if y.is_some() {
                self.walk(g, 14.5, g.y, true);
                if self.out == (0, 0) {
                    self.walk(g, 14.5, HOME_Y as f32 + 2.0, true);
                }
            } else {
                self.walk(g, 14.5, HOME_Y as f32 + 2.0, true);
            }
            return;
        }
        // Somebody is on the way to the garden, or leaving with something.
        for yard in 0..g.open {
            let e = &g.guards[RAIDER[yard]];
            if matches!(e.mode, Mode::ToGarden | Mode::Grab(_) | Mode::Fetch) && yard_of(e.x, e.y).is_none() {
                let (x, y) = (e.x, e.y);
                if dist(g.x, g.y, x, y) < match self.style {
                    Style::Weak | Style::Lazy | Style::Open => 2.5,
                    // With a few defences standing there is no need to run back for everybody.
                    _ if g.def.iter().flatten().count() >= 3 => 5.0,
                    _ => 11.0,
                } && yard_of(g.x, g.y).is_none() {
                    self.walk(g, x, y, true);
                    return;
                }
            }
        }
        // Shopping: gates first, then room, then the rest by price.
        let mut best: Option<(f64, usize)> = None;
        for p in 0..PADS {
            let Some(left) = g.price(p) else { continue };
            let weight = [1.0, 1.4, 1.5, 2.0, 0.6, 0.6, 0.6, 0.6, 0.6, 0.5][p];
            if left <= g.money && best.is_none_or(|b| left * weight < b.0) {
                best = Some((left * weight, p));
            }
        }
        if let Some((_, p)) = best {
            let (x, y) = Game::pad_at(p);
            if dist(g.x, g.y, x, y) > 0.5 {
                self.walk(g, x, y, false);
            }
            return;
        }
        if g.at_home() && !matches!(self.style, Style::Open | Style::Bare) {
            let spots = spots_for(stage_for(g.plinths));
            for (s, k) in [(0, 0), (1, 1), (2, 2), (3, 3), (4, 1), (5, 4)] {
                if s < spots && g.def[s].is_none() && g.money > DEFENCE_COST[k] * 1.3 {
                    if !g.build(s, k) {
                        self.walk(g, SPOT_AT[s].0, SPOT_AT[s].1, false);
                    }
                    return;
                }
            }
        }
        // What to fetch next.
        let now = g.stats.ticks;
        let free = g.owned() < g.plinths;
        let least = if free { 0.0 } else { g.on_plinth(g.dullest()).map_or(0.0, |o| OBJ[o].0 * g.fresh(o)) };
        let good = |i: usize, b: &Bot| g.loc[i] == Loc::Owner && b.avoid[i] < now;
        if self.goal.is_none_or(|i| !good(i, self)) {
            self.goal = None;
            let mut best = f64::MIN;
            for i in 0..g.open * 4 {
                if good(i, self) {
                    let mut pay = if g.seen >> i & 1 == 0 { 15.0 } else { 8.0 };
                    let wished = match g.wish.kind {
                        1 => OBJ[i].1 as u8 == g.wish.a,
                        2 => i / 4 == g.wish.a as usize,
                        6 => i == g.wish.a as usize,
                        _ => false,
                    };
                    if wished {
                        pay += OBJ[g.open * 4 - 2].0 / OBJ[i].0 * 7.0;
                    }
                    let s = (OBJ[i].0 * pay + (OBJ[i].0 - least) * 3.0) * (0.6 + 0.8 * (self.rand() % 100) as f64 / 100.0);
                    if s > best {
                        best = s;
                        self.goal = Some(i);
                    }
                }
            }
        }
        if let Some(i) = self.goal {
            let p = Map::plinth(i / 4, i % 4);
            self.walk(g, p.0, p.1, false);
        } else if !g.at_home() {
            self.walk(g, 14.5, HOME_Y as f32 + 3.0, false);
        }
    }

    /// Cheapest way with a dislike for being seen; tiptoes near ears; waits if the next bit is being watched.
    fn walk(&mut self, g: &Game, tx: f32, ty: f32, hurry: bool) {
        let hurry = hurry || self.blind;
        let wide = g.radius() > 0.5;
        let me = yard_of(g.x, g.y);
        let mut risk = vec![0u16; W * H];
        for k in 0..GUARDS {
            let s = &SPEC[k];
            if s.yard >= g.open || (g.carry.is_some_and(|c| c as usize / 4 != s.yard) && me != Some(s.yard) && yard_of(tx, ty) != Some(s.yard)) {
                continue;
            }
            let e = &g.guards[k];
            if self.blind || matches!(e.mode, Mode::ToGarden | Mode::Grab(_) | Mode::Fetch | Mode::Dazed(_)) {
                continue;
            }
            let (ox, oy) = ORIGIN[s.yard];
            for y in oy..oy + 13 {
                for x in ox..ox + 12 {
                    let (cx, cy) = (x as f32 + 0.5, y as f32 + 0.5);
                    let d = dist(cx, cy, e.x, e.y);
                    let r = &mut risk[y * W + x];
                    if d < 1.4 && s.speed > 0.0 {
                        *r += 11;
                    } else if d < 3.0 && s.speed > 0.0 {
                        *r += 4;
                    }
                    if e.eye > 0 && g.sees(k, cx, cy) && g.map.get(x as i32, y as i32) != BUSH {
                        *r += 1000;
                    }
                }
            }
        }
        let fits = |x: i32, y: i32| {
            if solid(g.map.get(x, y)) {
                return false;
            }
            // A wide load needs an open side both ways.
            !wide
                || [(0, 0), (-1, 0), (0, -1), (-1, -1)]
                    .iter()
                    .any(|&(ax, ay)| (0..2).all(|i| (0..2).all(|j| !solid(g.map.get(x + ax + i, y + ay + j)))))
        };
        // Dijkstra with small whole costs: buckets are enough.
        let cell = |x: f32, y: f32| (y.floor().clamp(0.0, H as f32 - 1.0) as usize) * W + x.floor().clamp(0.0, W as f32 - 1.0) as usize;
        let (from, to) = (cell(g.x, g.y), cell(tx, ty));
        let mut cost = vec![u32::MAX; W * H];
        let mut heap = std::collections::BinaryHeap::new();
        cost[to] = 0;
        heap.push(std::cmp::Reverse((0u32, to)));
        while let Some(std::cmp::Reverse((c, p))) = heap.pop() {
            if c > cost[p] {
                continue;
            }
            if p == from {
                break;
            }
            let (px, py) = ((p % W) as i32, (p / W) as i32);
            for (ax, ay) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
                let (nx, ny) = (px + ax, py + ay);
                if !fits(nx, ny) {
                    continue;
                }
                let n = ny as usize * W + nx as usize;
                let nc = c + 1 + {
                    let (eyes, near) = (risk[n] as u32 / 1000 * 16, risk[n] as u32 % 1000);
                    if hurry { (eyes + near) / 8 } else { eyes + near }
                };
                if nc < cost[n] {
                    cost[n] = nc;
                    heap.push(std::cmp::Reverse((nc, n)));
                }
            }
        }
        // Follow it a few cells and aim there if the way is straight.
        let mut p = from;
        let mut aim = (tx, ty);
        let mut hot = false;
        if from != to {
            for i in 0..5 {
                let (px, py) = ((p % W) as i32, (p / W) as i32);
                let mut best = (cost[p], p);
                for (ax, ay) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
                    let n = ((py + ay).clamp(0, H as i32 - 1) as usize) * W + (px + ax).clamp(0, W as i32 - 1) as usize;
                    if cost[n] < best.0 {
                        best = (cost[n], n);
                    }
                }
                if best.1 == p {
                    if i == 0 {
                        return;
                    }
                    break;
                }
                p = best.1;
                let mut q = ((p % W) as f32 + 0.5, (p / W) as f32 + 0.5);
                if wide {
                    // Lean towards the open side.
                    for (ax, ay) in [(1i32, 0i32), (-1, 0), (0, 1), (0, -1)] {
                        if solid(g.map.get((p % W) as i32 + ax, (p / W) as i32 + ay)) {
                            q.0 -= ax as f32 * 0.35;
                            q.1 -= ay as f32 * 0.35;
                        }
                    }
                }
                if i < 2 && risk[p] >= 1000 {
                    hot = true;
                }
                let ok = i == 0 || (!wide && risk[p] < 1000 && g.map.clear(g.x, g.y, q.0, q.1, false));
                if !ok {
                    break;
                }
                aim = if p == to { (tx, ty) } else { q };
                if wide {
                    break;
                }
            }
        }
        if hot && !hurry && risk[from] < 1000 && self.waited < 60 * 7 {
            self.waited += self.slow;
            return; // somebody is looking there right now
        }
        if !hot {
            self.waited = self.waited.saturating_sub(self.slow / 2);
        }
        let mut pace: f32 = 100.0;
        if !hurry && risk[from] < 1000 {
            for k in 0..GUARDS {
                let (s, e) = (&SPEC[k], &g.guards[k]);
                let near = dist(g.x, g.y, e.x, e.y);
                let loud = if g.quirk() == Some(Quirk::Noisy) { 5.6 } else if g.map.cell(g.x, g.y) == GRAVEL { 4.6 } else { 3.0 };
                if s.yard < g.open && g.offends(k) && near < loud * s.hear + 0.4 {
                    pace = 56.0;
                }
            }
        }
        let d = dist(g.x, g.y, aim.0, aim.1).max(1e-3);
        if dist(g.x, g.y, tx, ty) < 1.3 && !g.guards.iter().any(|e| (e.x, e.y) == (tx, ty)) {
            pace = 50.0;
        }
        if d < 0.35 && from == to {
            pace = 50.0;
        }
        // Do not run past the next corner before the next thought.
        let reach = g.top_speed() * self.slow as f32 / 60.0;
        pace = pace.min((d / reach * 100.0).max(36.0));
        self.out = (((aim.0 - g.x) / d * pace) as i32, ((aim.1 - g.y) / d * pace) as i32);
    }
}

/// On wheels: try a few steady thumbs in the head and keep the one that gets furthest.
fn roll(g: &Game) -> (i32, i32) {
    let mut best = (-1.0f32, (0, 0));
    for iy in [100, 0, -100] {
        for ix in [0, -100, 100, -50, 50] {
            let mut h = g.clone();
            h.input(ix, iy);
            let mut t = 0;
            while t < 70 && h.phase == Phase::Roll {
                if t == 28 {
                    h.input(0, iy);
                }
                h.step();
                t += 1;
            }
            let s = match h.phase {
                Phase::Won => 1000.0,
                Phase::Roll => 200.0 + h.y,
                Phase::Play => t as f32,
            };
            if s > best.0 {
                best = (s, (ix, iy));
            }
        }
    }
    best.1
}
