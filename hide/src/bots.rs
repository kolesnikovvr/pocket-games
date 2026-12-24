//! Scripted players. They get the same strokes, clock and tools as a person and are judged by the same code.
use crate::{body::*, game::Game, judge::oklab, rooms::Room, wall::color};

pub struct Rng(pub u64);
impl Rng {
    pub fn f(&mut self) -> f32 {
        self.0 ^= self.0 << 13; self.0 ^= self.0 >> 7; self.0 ^= self.0 << 17;
        ((self.0.wrapping_mul(0x2545F4914F6CDD1D)) >> 40) as f32 / 16_777_216.
    }
    pub fn n(&mut self) -> f32 { (0..6).map(|_| self.f() - 0.5).sum::<f32>() * 1.414 }
}
fn lab(c: u32) -> [f32; 3] { oklab((c >> 16 & 255) as f32 / 255., (c >> 8 & 255) as f32 / 255., (c & 255) as f32 / 255.) }
fn d(a: &[f32; 3], b: &[f32; 3]) -> f32 { ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt() }

/// colours behind the creature, commonest first, and their mean
pub fn colours(g: &Game) -> (Vec<u32>, u32) {
    let mut v: Vec<(u32, u32)> = vec![];
    let mut s = [0f32; 3];
    let mut n = 0.;
    for j in 0..BH / 3 { for i in 0..BW / 3 {
        let (x, y) = (g.x - 80. + i as f32 * 3., g.y - 92. + j as f32 * 3.);
        if !g.on_body(x, y) { continue; }
        let c = g.pick(x, y);
        for k in 0..3 { s[k] += (c >> (16 - 8 * k) & 255) as f32; }
        n += 1.;
        match v.iter_mut().find(|e| e.0 == c) { Some(e) => e.1 += 1, None => v.push((c, 1)) }
    } }
    v.sort_by_key(|e| std::cmp::Reverse(e.1));
    let m = (0..3).fold(0, |a, k| a << 8 | (s[k] / n + 0.5) as u32);
    (v.into_iter().map(|e| e.0).collect(), m)
}
/// tries many places and all poses unless the room forbids it
pub fn places(room: &Room, mut f: impl FnMut(&mut Game)) {
    let mut g = Game::new(*room, false);
    for pose in 0..4 {
        g.set_pose(pose);
        if room.flags & 1 == 1 { g.place(room.x, room.y); f(&mut g); continue; }
        for j in 0..4 { for i in 0..4 { g.place(265. + i as f32 * 91., 75. + j as f32 * 101.); f(&mut g); } }
    }
}
/// one flat colour: the mean or any colour of the wall, best place, best pose
pub fn flat(room: &Room) -> f32 {
    let mut best = (0f32, 0f32, 0f32, 0usize);
    let coat = |g: &mut Game| {
        let (c, m) = colours(g);
        let mut v = 0f32;
        for c in [c[0], m] { g.clean(); g.fill(c); v = v.max(g.judge()); }
        v
    };
    places(room, |g| { let v = coat(g); if v > best.0 { best = (v, g.x, g.y, g.pose); } });
    if room.flags & 1 == 1 { return best.0; }
    // then nudges the best place until nothing helps
    let mut g = Game::new(*room, false);
    g.set_pose(best.3);
    let mut step = 24.;
    while step > 5. {
        let from = best;
        for (dx, dy) in [(1., 0.), (-1., 0.), (0., 1.), (0., -1.)] {
            g.place(from.1 + dx * step, from.2 + dy * step);
            let v = coat(&mut g);
            if v > best.0 { best = (v, g.x, g.y, g.pose); }
        }
        if best.0 <= from.0 { step /= 2.; }
    }
    best.0
}
/// a flat coat with hundreds of dabs in the right colours at random places
pub fn noise(room: &Room, r: f32, dabs: usize, rng: &mut Rng) -> f32 {
    let mut best = 0f32;
    let mut k = 0;
    places(room, |g| {
        k += 1;
        if room.flags & 1 == 0 && k % 5 != 0 { return; }
        g.clean();
        let (c, _) = colours(g);
        g.fill(c[0]);
        for _ in 0..dabs {
            let p = (g.x + (rng.f() - 0.5) * 150., g.y + (rng.f() - 0.5) * 170.);
            // as common as they are on the wall
            let q = (g.x + (rng.f() - 0.5) * 100., g.y + (rng.f() - 0.5) * 120.);
            let c = g.pick(q.0, q.1);
            g.seg(p, p, r, c, false);
        }
        best = best.max(g.judge());
    });
    best
}
/// the right wall, but copied from 25 units further along
pub fn misplaced(room: &Room, dx: f32, dy: f32) -> f32 {
    let mut g = Game::new(*room, false);
    copy(&mut g, dx, dy);
    g.judge()
}
pub fn copy(g: &mut Game, dx: f32, dy: f32) {
    for j in 0..BH { for i in 0..BW {
        let p = (g.x - 80. + i as f32 + 0.5, g.y - 92. + j as f32 + 0.5);
        if g.on_body(p.0, p.1) { let c = g.pick(p.0 + dx, p.1 + dy); g.seg(p, p, 0.8, c, false); }
    } }
}
/// How somebody paints. `shake`: units the hand misses by; `off`: how wrongly the hidden wall is remembered;
/// `think`: seconds lost for every stroke; `ideas`: how many strokes are weighed before one is chosen.
#[derive(Clone, Copy)]
pub struct Hand { pub shake: f32, pub off: f32, pub think: f32, pub ideas: usize, pub ruler: bool, pub most: f32 }
pub const CAREFUL: Hand = Hand { shake: 1.7, off: 1.2, think: 0.65, ideas: 1600, ruler: true, most: 99. };
pub const ORDINARY: Hand = Hand { shake: 2.2, off: 2.0, think: 1.0, ideas: 130, ruler: false, most: 36. };
pub const WEAK: Hand = Hand { shake: 3.6, off: 3.5, think: 1.3, ideas: 60, ruler: false, most: 28. };

pub fn paint(room: &Room, hand: Hand, extra: f32, rng: &mut Rng) -> f32 {
    let mut g = Game::new(*room, false);
    person(&mut g, hand, room.time.min(hand.most) * extra, rng);
    g.judge()
}
/// the same, but standing in front of the poster, in the pose that fits, in the little time there is
pub fn paint_nook(room: &Room, hand: Hand, rng: &mut Rng) -> f32 {
    let mut g = Game::new(*room, false);
    let k = room.wall.nook;
    g.set_pose(if k.kind == 1 { 3 } else { 1 });
    g.place(k.x, k.y);
    let t = g.time();
    person(&mut g, hand, t, rng);
    g.judge()
}
pub fn person(g: &mut Game, hand: Hand, time: f32, rng: &mut Rng) -> usize {
    let (shake, off) = (hand.shake, hand.off);
    let (gw, gh) = (BW / 2, BH / 2);
    let o = (rng.n() * off, rng.n() * off);
    let at = |g: &Game, i: usize, j: usize| (g.x - 80. + i as f32 * 2. + 1., g.y - 92. + j as f32 * 2. + 1.);
    let mut on = vec![false; gw * gh];
    let mut t = vec![[0f32; 3]; gw * gh];
    for j in 0..gh { for i in 0..gw {
        let p = at(g, i, j);
        on[j * gw + i] = g.on_body(p.0, p.1);
        let c = color(&g.room.wall, p.0 + o.0, p.1 + o.1);
        t[j * gw + i] = oklab(c[0], c[1], c[2]);
    } }
    let inside: Vec<usize> = (0..gw * gh).filter(|q| on[*q]).collect();
    let (mut pal, _) = colours(g);
    pal.truncate(6);
    let labs: Vec<_> = pal.iter().map(|c| lab(*c)).collect();
    g.fill(pal[0]);
    let mut left = time - 2.;
    let (mut lc, mut lr) = (0usize, 0f32);
    let mut n = 0;
    let mut cur = vec![labs[0]; gw * gh];
    loop {
        for &q in &inside {
            let s = ((q / gw) * 4 + 1) * BW * 2 + (q % gw) * 4 + 1;
            cur[q] = lab((g.skin[s * 4] as u32) << 16 | (g.skin[s * 4 + 1] as u32) << 8 | g.skin[s * 4 + 2] as u32);
        }
        let mut best = (0f32, 0usize, (0., 0.), (0., 0.), 0f32, false, 0f32);
        for _ in 0..hand.ideas {
            let q = inside[(rng.f() * inside.len() as f32) as usize];
            let a = at(g, q % gw, q / gw);
            let c = (rng.f() * pal.len() as f32) as usize;
            if d(&cur[q], &labs[c]) < 0.02 { continue; }
            let r = [3.5, 8., 16.][(rng.f() * 3.) as usize];
            let ang = if rng.f() < 0.5 { (rng.f() * 4.).floor() * 1.5708 } else { rng.f() * 6.283 };
            let l = if rng.f() < 0.15 { 0. } else { rng.f() * 110. };
            let b = (a.0 + ang.cos() * l, a.1 + ang.sin() * l);
            let flat = hand.ruler && l > 12.;
            let cost = hand.think + l / 220. + if c != lc { 0.7 } else { 0. } + if r != lr { 0.4 } else { 0. };
            if cost > left { continue; }
            let mut gain = 0.;
            let (lx, ly) = (b.0 - a.0, b.1 - a.1);
            let i0 = (((a.0.min(b.0) - r - g.x + 80.) / 2.).max(0.)) as usize;
            let j0 = (((a.1.min(b.1) - r - g.y + 92.) / 2.).max(0.)) as usize;
            let i1 = ((((a.0.max(b.0) + r - g.x + 80.) / 2.) + 1.).max(0.) as usize).min(gw);
            let j1 = ((((a.1.max(b.1) + r - g.y + 92.) / 2.) + 1.).max(0.) as usize).min(gh);
            for j in j0..j1 { for i in i0..i1 {
                let q = j * gw + i;
                if !on[q] { continue; }
                let p = at(g, i, j);
                let (x, y) = (p.0 - a.0, p.1 - a.1);
                let hit = if flat { let (u, v) = ((x * lx + y * ly) / l, (x * ly - y * lx) / l); u >= 0. && u <= l && v.abs() < r }
                    else { let k = if l > 0. { ((x * lx + y * ly) / (l * l)).clamp(0., 1.) } else { 0. }; (x - lx * k).powi(2) + (y - ly * k).powi(2) < r * r };
                if hit { gain += d(&cur[q], &t[q]).min(0.2) - d(&labs[c], &t[q]).min(0.2); }
            } }
            let v = gain / cost;
            if v > best.0 { best = (v, c, a, b, r, flat, cost); }
        }
        if best.0 <= 0.12 { break; }
        let (_, c, a, b, r, flat, cost) = best;
        if !hand.ruler {
            // freehand: the line wanders on its way
            let k = 1 + (((a.0 - b.0).powi(2) + (a.1 - b.1).powi(2)).sqrt() / 22.) as usize;
            let mut from = (a.0 + rng.n() * shake, a.1 + rng.n() * shake);
            g.save();
            for i in 1..=k {
                let t = i as f32 / k as f32;
                let to = (a.0 + (b.0 - a.0) * t + rng.n() * shake, a.1 + (b.1 - a.1) * t + rng.n() * shake);
                g.seg(from, to, r, pal[c], false);
                from = to;
            }
            left -= cost; lc = c; lr = r; n += 1;
            continue;
        }
        let mut j = |p: (f32, f32)| (p.0 + rng.n() * shake, p.1 + rng.n() * shake);
        let a2 = j(a);
        // a ruler snaps to level and plumb
        let b2 = if flat && (a.0 - b.0).abs() < 0.01 { (a2.0, j(b).1) } else if flat && (a.1 - b.1).abs() < 0.01 { (j(b).0, a2.1) } else { j(b) };
        g.save();
        g.seg(a2, if best.5 || a != b { b2 } else { a2 }, r, pal[c], flat);
        left -= cost;
        lc = c; lr = r; n += 1;
    }
    n
}
