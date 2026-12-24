//! One gust along one washing line. Pure and finite: flaps are counted before they
//! happen and every number stops at `CAP`, which JavaScript still holds exactly.
use crate::Rng;

pub const SOCK: u8 = 0;
pub const SHIRT: u8 = 1;
pub const TROUSERS: u8 = 2;
pub const SHEET: u8 = 3;
pub const TOWEL: u8 = 4;
pub const WHITE: u8 = 0;
pub const RED: u8 = 1;
pub const BLUE: u8 = 2;
pub const YELLOW: u8 = 3;

pub const CAP: u64 = 9_000_000_000_000_000;
pub const MAX_PEGS: usize = 8;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Garment {
    pub t: u8,
    pub c: u8,
}

pub const HELPERS: usize = 34;
pub mod h {
    pub const SPARE_PEGS: usize = 0;
    pub const PROP: usize = 1;
    pub const FAN: usize = 2;
    pub const ODD_SOCK: usize = 3;
    pub const DRAWER: usize = 4;
    pub const STARCH: usize = 5;
    pub const QUILT: usize = 6;
    pub const IRON: usize = 7;
    pub const RED_RUN: usize = 8;
    pub const CAT: usize = 9;
    pub const SPARROWS: usize = 10;
    pub const BELL: usize = 11;
    pub const VANE: usize = 12;
    pub const KITE: usize = 13;
    pub const BUNTING: usize = 14;
    pub const POWDER: usize = 15;
    pub const BLUE_BAG: usize = 16;
    pub const SUNFLOWER: usize = 17;
    pub const KETCHUP: usize = 18;
    pub const RADIATOR: usize = 19;
    pub const LONG_LINE: usize = 20;
    pub const BIG_BASKET: usize = 21;
    pub const WHISTLE: usize = 22;
    pub const KETTLE: usize = 23;
    pub const TWIN: usize = 24;
    pub const BARREL: usize = 25;
    pub const MOTH: usize = 26;
    pub const DUVET: usize = 27;
    pub const CATCHER: usize = 28;
    pub const JUMBLE: usize = 29;
    pub const TIDY: usize = 30;
    pub const LOOSE_PEG: usize = 31;
    pub const EVENING: usize = 32;
    pub const SMALL_WASH: usize = 33;
}

pub mod weather {
    pub const FAIR: u8 = 0;
    pub const DRIZZLE: u8 = 1;
    pub const FOG: u8 = 2;
    pub const SHORT: u8 = 3;
    pub const HEAVY: u8 = 4;
    pub const HURRY: u8 = 5;
}

/// Everything the gust needs to know apart from what hangs on the line.
#[derive(Clone)]
pub struct Yard {
    /// How many of each helper count; the copying neighbour can make it two.
    pub n: [u8; HELPERS],
    pub gust: u64,
    pub level: [u32; 5],
    pub second_line: bool,
    pub weather: u8,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    Start,
    Gap,
    Arrive,
    Flap,
}

#[derive(Clone, Copy, Debug)]
pub struct Step {
    pub kind: Kind,
    pub peg: u8,
    pub gain: u64,
    pub gust: u64,
    pub total: u64,
    pub who: u64,
}

/// Marks the way out along the line; anything else names the helper that brings a garment back.
const OUT: usize = usize::MAX;

fn mul(a: u64, b: u64) -> u64 {
    a.saturating_mul(b).min(CAP)
}
fn add(a: u64, b: u64) -> u64 {
    a.saturating_add(b).min(CAP)
}

pub fn base_points(t: u8) -> u64 {
    [4, 6, 9, 5, 16][t as usize]
}

/// `luck` is None for the forecast: the loose peg then never slips.
pub fn blow(line: &[Option<Garment>], y: &Yard, mut luck: Option<&mut Rng>, mut log: Option<&mut Vec<Step>>) -> u64 {
    let n = &y.n;
    let k = |i: usize| n[i] as u64;
    let mut total = 0u64;
    let mut who = 0u64;
    macro_rules! hit { ($i:expr) => { if n[$i] > 0 { who |= 1 << $i; true } else { false } } }

    let mut gust = 1u64;
    if y.weather != weather::HEAVY {
        gust = add(gust, y.gust);
        if hit!(h::FAN) { gust = add(gust, 3 * k(h::FAN)); }
        if y.second_line && hit!(h::EVENING) { gust = add(gust, 7 * k(h::EVENING)); }
        if n[h::BARREL] > 0 { who |= 1 << h::BARREL; }
        if n[h::MOTH] > 0 { who |= 1 << h::MOTH; }
    }
    if let Some(l) = log.as_deref_mut() {
        l.push(Step { kind: Kind::Start, peg: 0, gain: 0, gust, total, who });
    }

    let hung = line.iter().flatten().count();
    let first = line.iter().position(|g| g.is_some());
    let last = line.iter().rposition(|g| g.is_some());
    let socks = line.iter().flatten().filter(|g| g.t == SOCK).count();
    let mut colours = 0u8;
    for g in line.iter().flatten() { colours |= 1 << g.c; }
    // A running red dyes everything hung after it; the garments keep their own colour as well.
    let first_red = if n[h::RED_RUN] > 0 { line.iter().position(|g| g.is_some_and(|g| g.c == RED)) } else { None };
    let is_red = |g: Garment, i: usize| g.c == RED || first_red.is_some_and(|r| i > r);

    let mut flaps = 0u64;
    let mut seen_sheet = false;
    let mut row = 1; // same type in a row
    let mut worth_before = 0u64;

    // The way out over every peg, then the weathervane's way back over the last ones.
    let back = if n[h::VANE] > 0 { (3 * n[h::VANE] as usize).min(hung) } else { 0 };
    let mut order = [(0usize, 0usize); MAX_PEGS * 2 + 1];
    let mut len = 0;
    for i in 0..line.len() { order[len] = (i, OUT); len += 1; }
    for i in (0..line.len()).rev().filter(|&i| line[i].is_some()).take(back) { order[len] = (i, h::VANE); len += 1; }
    // The pulley brings the first garment round again.
    if let (Some(f), true) = (first, n[h::LONG_LINE] > 0) { order[len] = (f, h::LONG_LINE); len += 1; }

    for &(i, by) in &order[..len] {
        let returning = by != OUT;
        who = 0;
        let g = match line[i] {
            Some(g) => g,
            None => {
                // Only a gap with washing after it counts, so an unfinished line is no trick.
                if hung > 0 && last > Some(i) && hit!(h::WHISTLE) {
                    gust = mul(gust, 1 + k(h::WHISTLE));
                    if let Some(l) = log.as_deref_mut() {
                        l.push(Step { kind: Kind::Gap, peg: i as u8, gain: 0, gust, total, who });
                    }
                }
                continue;
            }
        };
        let prev = if i > 0 { line[i - 1] } else { None };
        let next = line.get(i + 1).copied().flatten();
        let cat = i == 2 && n[h::CAT] > 0;

        if !returning {
            let before = gust;
            if let Some(p) = prev {
                let same = p.c == g.c || (is_red(p, i - 1) && is_red(g, i));
                if same && y.weather != weather::FOG {
                    gust = add(gust, 1);
                    if p.c != g.c { who |= 1 << h::RED_RUN; }
                    if hit!(h::CATCHER) { gust = add(gust, 3 * k(h::CATCHER)); }
                }
                if !same && p.t != g.t && hit!(h::JUMBLE) { gust = add(gust, 2 * k(h::JUMBLE)); }
                row = if p.t == g.t { row + 1 } else { 1 };
            } else {
                row = 1;
            }
            if row >= 3 && hit!(h::TIDY) { gust = mul(gust, 1 + k(h::TIDY)); }
            if g.t == SHEET && !seen_sheet {
                seen_sheet = true;
                if hit!(h::QUILT) { gust = mul(gust, 1 + k(h::QUILT)); }
            }
            if cat && hit!(h::CAT) { gust = mul(gust, 1 + k(h::CAT)); }
            if Some(i) == last && colours == 15 && hit!(h::BUNTING) { gust = mul(gust, 1 + 2 * k(h::BUNTING)); }
            if gust != before {
                if let Some(l) = log.as_deref_mut() {
                    l.push(Step { kind: Kind::Arrive, peg: i as u8, gain: 0, gust, total, who });
                }
            }
        }

        // How often it flaps is settled here, before the first flap.
        who = 0;
        let mut times = 1u64;
        if returning {
            if by == h::LONG_LINE { times = 2 * k(by); }
            who |= 1 << by;
        } else {
            let sock_near = |o: Option<Garment>| o.is_some_and(|o| o.t == SOCK);
            if g.t == SOCK {
                if sock_near(prev) || sock_near(next) { times += 1; }
                if hit!(h::DRAWER) { times += 2 * k(h::DRAWER); }
            }
            if Some(i) == first && hit!(h::SPARE_PEGS) { times += 2 * k(h::SPARE_PEGS); }
            if Some(i) == last && hit!(h::PROP) { times += 2 * k(h::PROP); }
            if is_red(g, i) && prev.is_some_and(|p| is_red(p, i - 1)) && hit!(h::KETCHUP) { times += 2 * k(h::KETCHUP); }
            if hung <= 4 && hit!(h::SMALL_WASH) { times += 2 * k(h::SMALL_WASH); }
        }
        let steady = times;
        if !returning && n[h::LOOSE_PEG] > 0 {
            if let Some(r) = luck.as_deref_mut() {
                for _ in 0..n[h::LOOSE_PEG] { if r.below(4) == 0 { times += 2; } }
            }
        }
        let flap_who = who;

        // What it is worth this time round.
        let mut own = base_points(g.t) + y.level[g.t as usize] as u64;
        if y.weather == weather::DRIZZLE { own = own.saturating_sub(3).max(1); }
        let mut worth_who = 0u64;
        if g.c == WHITE && n[h::POWDER] > 0 { own += 12 * k(h::POWDER); worth_who |= 1 << h::POWDER; }
        if g.t == TROUSERS && n[h::IRON] > 0 { own *= 1 + 2 * k(h::IRON); worth_who |= 1 << h::IRON; }
        if g.c == YELLOW && n[h::SUNFLOWER] > 0 { own *= 1 + 2 * k(h::SUNFLOWER); worth_who |= 1 << h::SUNFLOWER; }
        let plain = own;
        if Some(i) == last && n[h::DUVET] > 0 { own += worth_before * k(h::DUVET); worth_who |= 1 << h::DUVET; }
        if cat { own = 0; }

        for f in 0..times {
            who = if f == 0 { 0 } else { flap_who } | worth_who;
            if returning { who |= 1 << by; }
            if f >= steady { who |= 1 << h::LOOSE_PEG; }
            flaps += 1;
            let mut worth = own;
            if gust >= 12 && !cat && hit!(h::KETTLE) { worth += 20 * k(h::KETTLE); }
            let gain = mul(worth, gust);
            total = add(total, gain);
            // After the flap the garment pushes the gust, or drags on it.
            match g.t {
                SHIRT => {
                    gust = add(gust, 1);
                    if hit!(h::STARCH) { gust = add(gust, 3 * k(h::STARCH)); }
                }
                SHEET => gust = add(gust, 2),
                TOWEL => {
                    if hit!(h::RADIATOR) { gust = add(gust, 3 * k(h::RADIATOR)); }
                    else if f < steady { gust = (gust - 1).max(1); }
                }
                SOCK if socks == 1 && hit!(h::ODD_SOCK) => gust = mul(gust, 1 + k(h::ODD_SOCK)),
                _ => {}
            }
            if g.c == BLUE && hit!(h::BLUE_BAG) { gust = add(gust, 2 * k(h::BLUE_BAG)); }
            if (f > 0 || returning) && hit!(h::KITE) { gust = add(gust, 2 * k(h::KITE)); }
            if flaps % 3 == 0 && hit!(h::SPARROWS) { gust = add(gust, 4 * k(h::SPARROWS)); }
            if flaps % 6 == 0 && hit!(h::BELL) { gust = mul(gust, 1 + k(h::BELL)); }
            if let Some(l) = log.as_deref_mut() {
                l.push(Step { kind: Kind::Flap, peg: i as u8, gain, gust, total, who });
            }
        }
        if !returning { worth_before = add(worth_before, plain); }
    }
    total
}
