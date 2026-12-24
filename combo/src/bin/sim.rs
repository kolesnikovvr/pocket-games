//! Bots for balance. `sim play N`, `sim tune N`.
use gale::blow::*;
use gale::run::*;
use gale::search::best_line;
use gale::Rng;
use std::collections::BTreeMap;

const NONE: u8 = 255;
#[derive(Clone, Copy, PartialEq, Debug)]
enum Bot { Random, Casual, Greedy, Planner, Lazy, NoShop, LazyHang, Thumb, Newcomer }

#[derive(Default, Clone)]
struct Stats {
    offered: BTreeMap<String, u32>,
    taken: BTreeMap<String, u32>,
    /// Runs that ever held a helper, and how many of them were won.
    held: BTreeMap<String, (u32, u32)>,
    passed: [u32; 8],
    flaps: Vec<u32>,
    lines: u32,
    best: Vec<u64>,
    wins: u32,
}

fn name(o: Offer) -> String {
    const N: [&str; HELPERS] = ["spare pegs","prop","fan","odd sock","sock drawer","starch","quilt","iron","runny red","cat","sparrows","bell","vane","kite","bunting","powder","blue bag","sunflower","ketchup","radiator","pulley","big basket","whistle","kettle","twin","barrel","moth","duvet","catcher","jumble","tidy","loose peg","evening","small wash"];
    match o {
        Offer::Helper(i) => N[i as usize].into(),
        Offer::Add(..) => "+add".into(), Offer::Give(_) => "+give".into(), Offer::Dye(..) => "+dye".into(),
        Offer::Mend(_) => "+mend".into(), Offer::Swap => "+swap".into(), Offer::Gust => "+gust".into(),
    }
}

/// Average log of what the state can blow, over the same sample hands for every option.
fn worth(r: &Run, samples: usize, seed: u64, planner: bool) -> f64 {
    let mut s = r.clone();
    s.day = (r.day + 1).min(7);
    let left = (7 - s.day) as u64;
    let c = s.counts();
    if planner { s.gust += (c[h::BARREL] as u64) * (1 + left) + (c[h::MOTH] as u64) * (1 + left); }
    let (pegs, size) = (s.pegs(), s.hand_size());
    let mut sum = 0.0;
    for k in 0..samples {
        let mut rng = Rng(seed + k as u64 * 977);
        s.second = k % 2 == 1;
        let y = s.yard();
        let mut top = 1;
        let hands = if planner { 1 + s.swaps as usize } else { 1 };
        for _ in 0..hands {
            let mut b = s.basket.clone();
            rng.shuffle(&mut b);
            b.truncate(size);
            let (mut v, l) = best_line(&b, pegs, &y, 1, &mut rng);
            if c[h::LOOSE_PEG] > 0 {
                let line: Vec<_> = l.iter().map(|&p| if p == NONE { None } else { Some(b[p as usize]) }).collect();
                v = (0..6).map(|_| blow(&line, &y, Some(&mut rng), None) / 6).sum();
            }
            top = top.max(v);
        }
        sum += (top as f64).ln();
    }
    sum / samples as f64
}

fn kitchen(r: &mut Run, bot: Bot, rng: &mut Rng, st: &mut Stats) {
    for o in &r.offers { *st.offered.entry(name(o.0)).or_default() += 1; }
    while r.picks > 0 && bot != Bot::NoShop {
        let open: Vec<usize> = (0..r.offers.len()).filter(|&i| !r.offers[i].1).collect();
        if open.is_empty() { break; }
        let mut choice = None;
        if bot == Bot::Lazy {
            choice = Some((open[0], 0));
        } else if bot == Bot::Newcomer {
            // Takes whatever would have helped the last line most, as the kitchen shows it.
            let mut best = -1.0;
            for &i in &open {
                for slot in 0..if r.helpers.len() == SLOTS { SLOTS } else { 1 } {
                    let v = r.what_if(i, slot).map_or(0.0, |(a, b)| b as f64 / a.max(1) as f64 - 1.0);
                    if v > best { best = v; choice = Some((i, slot)); }
                }
            }
            if best < 0.0 { choice = None; }
        } else if matches!(bot, Bot::Random | Bot::Casual | Bot::Thumb) {
            choice = Some((open[rng.below(open.len())], rng.below(5)));
        } else {
            let (samples, plan) = if matches!(bot, Bot::Planner | Bot::LazyHang) { (10, true) } else { (2, false) };
            let seed = rng.next() >> 8;
            let mut best = worth(r, samples, seed, plan);
            for &i in &open {
                let full = matches!(r.offers[i].0, Offer::Helper(_)) && r.helpers.len() == SLOTS;
                for slot in 0..if full { SLOTS } else { 1 } {
                    let mut t = r.clone();
                    if !t.pick(i, slot) { continue; }
                    let v = worth(&t, samples, seed, plan);
                    if v > best { best = v; choice = Some((i, slot)); }
                }
            }
        }
        match choice {
            Some((i, slot)) => {
                *st.taken.entry(name(r.offers[i].0)).or_default() += 1;
                assert!(r.pick(i, slot));
            }
            None => break,
        }
    }
    assert!(r.leave());
}

fn choose(r: &mut Run, bot: Bot, rng: &mut Rng) -> Vec<u8> {
    let pegs = r.pegs();
    match bot {
        // As dealt, never swapped, first things in the kitchen.
        Bot::Lazy | Bot::LazyHang => (0..r.hand.len().min(pegs) as u8).collect(),
        Bot::Random => {
            let mut v: Vec<u8> = (0..r.hand.len() as u8).collect();
            rng.shuffle(&mut v);
            v.truncate(pegs);
            v
        }
        Bot::Casual => {
            // Someone who tries a dozen arrangements, looks at the forecast and keeps the best.
            loop {
                let y = r.yard();
                let mut top = (0, vec![]);
                for _ in 0..12 {
                    let mut v: Vec<u8> = (0..r.hand.len() as u8).collect();
                    rng.shuffle(&mut v);
                    v.truncate(pegs);
                    let g = blow(&r.hang(&v).unwrap(), &y, None, None);
                    if g > top.0 { top = (g, v); }
                }
                let lines = if r.second { 1 } else { 2 };
                if r.swaps_left > 0 && r.score + top.0 * lines < r.target() && r.swap(&top.1) { continue; }
                return top.1;
            }
        }
        // Gust makers first, heavy things last, then fifteen tries at a better order.
        Bot::Thumb | Bot::Newcomer => loop {
            let y = r.yard();
            let mut v: Vec<u8> = (0..r.hand.len() as u8).collect();
            let place = |i: u8| { let g = r.hand[i as usize]; (match g.t { SHEET => 0, SHIRT => 1, SOCK => 2, TROUSERS => 3, _ => 4 }, g.c) };
            v.sort_by_key(|&i| place(i));
            // What does not fit is taken from the middle.
            for _ in pegs..v.len() { let k = pegs / 2; let x = v.remove(k); v.push(x); }
            let val = |v: &[u8]| blow(&r.hang(&v[..pegs.min(v.len())]).unwrap(), &y, None, None);
            let mut now = val(&v);
            for _ in 0..15 {
                let (a, b) = (rng.below(pegs.min(v.len())), rng.below(v.len()));
                v.swap(a, b);
                let n = val(&v);
                if n > now { now = n } else { v.swap(a, b) }
            }
            v.truncate(pegs);
            let lines = if r.second { 1 } else { 2 };
            if r.swaps_left > 0 && r.score + now * lines < r.target() {
                // Keeps the four that look best placed at the end.
                let keep: Vec<u8> = v.iter().enumerate().map(|(i, &p)| if i < 2 { NONE } else { p }).collect();
                if r.swap(&keep) { continue; }
            }
            return v;
        },
        Bot::Greedy | Bot::NoShop => loop {
            let (v, line) = best_line(&r.hand, pegs, &r.yard(), 1, rng);
            let lines = if r.second { 1 } else { 2 };
            if r.swaps_left > 0 && (r.score as u128 + v as u128 * lines) < r.target() as u128 && r.swap(&line) { continue; }
            return line;
        },
        Bot::Planner => loop {
            let y = r.yard();
            let (v, line) = best_line(&r.hand, pegs, &y, 5, rng);
            if r.swaps_left == 0 || r.score.saturating_add(v) >= r.target() { return line; }
            let mut plans = vec![vec![], line.clone()];
            for i in 0..line.len() {
                let mut l = line.clone();
                l[i] = NONE;
                plans.push(l);
            }
            let mut top = (0.0, vec![]);
            for p in plans {
                let mut sum = 0.0;
                let seed = 5;
                for k in 0..6 {
                    let mut t = r.clone();
                    // The bot knows what is still in the basket, not the order.
                    Rng(seed + k * 31).shuffle(&mut t.draw);
                    if !t.swap(&p) { break; }
                    sum += (best_line(&t.hand, pegs, &y, 1, rng).0 as f64 + 1.0).ln();
                }
                if sum / 6.0 > top.0 { top = (sum / 6.0, p); }
            }
            if top.0 > (v as f64 + 1.0).ln() { assert!(r.swap(&top.1)); } else { return line; }
        },
    }
}

/// Plays until the run ends or `stop` days are done; returns the run.
fn play(seed: u32, bot: Bot, targets: &[u64; 8], st: &mut Stats) -> Run {
    let mut r = Run::new(seed);
    r.targets = *targets;
    let mut rng = Rng(seed as u64 * 7919 + bot as u64);
    let mut held: Vec<u8> = vec![];
    loop {
        match r.phase {
            Phase::Hang => {
                let line = choose(&mut r, bot, &mut rng);
                let mut log = vec![];
                r.blow(&line, &mut log).unwrap();
                st.lines += 1;
                st.flaps.push(log.iter().filter(|s| s.kind == Kind::Flap).count() as u32);
            }
            Phase::Kitchen => {
                st.passed[r.day] += 1;
                kitchen(&mut r, bot, &mut rng, st);
                for &x in &r.helpers { if !held.contains(&x) { held.push(x); } }
            }
            _ => {
                let won = r.phase == Phase::Won;
                if won { st.passed[7] += 1; st.wins += 1; }
                for x in held { let e = st.held.entry(name(Offer::Helper(x))).or_default(); e.0 += 1; e.1 += won as u32; }
                st.best.push(r.best);
                return r;
            }
        }
    }
}

fn table(n: u32, targets: [u64; 8]) {
    for (bot, n) in [(Bot::Lazy, n * 4), (Bot::NoShop, n), (Bot::LazyHang, n), (Bot::Thumb, n * 2), (Bot::Newcomer, n * 2), (Bot::Random, n * 4), (Bot::Casual, n * 4), (Bot::Greedy, n * 2), (Bot::Planner, n)] {
        let (mut s, _) = many(n, 1, bot, targets);
        s.flaps.sort();
        s.best.sort();
        let pct = |x: u32| (x as f64 * 100.0 / n as f64 * 10.0).round() / 10.0;
        println!("{bot:?} n={n} win {}% | days passed {:?} | lines/run {:.1} | flaps med {} max {} | best line med {} max {}",
            pct(s.wins), s.passed.map(pct), s.lines as f64 / n as f64, s.flaps[s.flaps.len() / 2], s.flaps.last().unwrap(),
            s.best[s.best.len() / 2], s.best.last().unwrap());
        if bot == Bot::Planner || bot == Bot::Greedy {
            let mut v: Vec<_> = s.offered.iter().map(|(k, &o)| {
                let t = *s.taken.get(k).unwrap_or(&0);
                let w = s.held.get(k).map_or(0.0, |x| x.1 as f64 * 100.0 / x.0.max(1) as f64);
                (t as f64 * 100.0 / o as f64, k.clone(), o, w)
            }).collect();
            v.sort_by(|a, b| b.0.total_cmp(&a.0));
            println!("{}", v.iter().map(|x| format!("{} {:.0}%/{} w{:.0}", x.1, x.0, x.2, x.3)).collect::<Vec<_>>().join(" | "));
        }
    }
}

fn many(n: u32, from: u32, bot: Bot, targets: [u64; 8]) -> (Stats, Vec<Run>) {
    let threads = 2u32;
    let parts: Vec<_> = (0..threads).map(|t| std::thread::spawn(move || {
        let mut st = Stats::default();
        let runs: Vec<Run> = (0..n).filter(|i| i % threads == t).map(|i| play(from + i, bot, &targets, &mut st)).collect();
        (st, runs)
    })).collect();
    let mut all = Stats::default();
    let mut runs = vec![];
    for p in parts {
        let (s, r) = p.join().unwrap();
        for (k, v) in s.offered { *all.offered.entry(k).or_default() += v; }
        for (k, v) in s.taken { *all.taken.entry(k).or_default() += v; }
        for (k, v) in s.held { let e = all.held.entry(k).or_default(); e.0 += v.0; e.1 += v.1; }
        for i in 0..8 { all.passed[i] += s.passed[i]; }
        all.flaps.extend(s.flaps); all.best.extend(s.best); all.lines += s.lines; all.wins += s.wins;
        runs.extend(r);
    }
    (all, runs)
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let n: u32 = a.get(2).and_then(|x| x.parse().ok()).unwrap_or(200);
    if a.get(1).map(String::as_str) == Some("tune") {
        let keep = [0.995, 0.985, 0.97, 0.93, 0.93, 0.90, 0.89, 0.82];
        let mut t = [0u64; 8];
        for d in 0..8 {
            t[d] = u64::MAX;
            let (_, runs) = many(n, 900_000, Bot::Planner, t);
            let mut v: Vec<u64> = runs.iter().filter(|r| r.day == d).map(|r| r.score).collect();
            v.sort();
            let q = |x: f64| v[((v.len() - 1) as f64 * x) as usize];
            println!("day {}: n {} q05 {} q25 {} q50 {} q75 {} q95 {}", d + 1, v.len(), q(0.05), q(0.25), q(0.5), q(0.75), q(0.95));
            t[d] = q(1.0 - keep[d]);
        }
        println!("{t:?}");
        return;
    }
    // `sim try N t5 t6 t7 t8`: other targets for the last four days, one bot.
    if a.get(1).map(String::as_str) == Some("try") {
        let mut t = TARGETS;
        for d in 4..8 { t[d] = a[d - 1].parse().unwrap(); }
        let (s, _) = many(n, 1, Bot::Newcomer, t);
        println!("{:?}: {:?}", &t[4..], s.passed.map(|x| (x as f64 * 100.0 / n as f64).round()));
        return;
    }
    for (name, t) in [("Fair wind", FAIR_WIND), ("Gale", TARGETS)] {
        println!("== {name}");
        table(n, t);
    }
}
