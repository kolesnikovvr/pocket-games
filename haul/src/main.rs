//! Measures pacing with the scripted player: `cargo run --release` prints how long everything takes.

use formerly_dung::bot::{play, Player, CASUAL, EARLY, GOOD, HOLD, MASH, SKIPPER, WEAK};
use formerly_dung::profile::{Profile, OPENS};
use formerly_dung::sim::State;

/// Seconds a person spends on the hatching and the menus.
const BETWEEN: f64 = 11.0;
const SHOPPING: f64 = 7.0;

fn main() {
    if std::env::args().nth(1).as_deref() == Some("trace") {
        return trace();
    }
    regions();
    first();
    let runs = 24;
    for (name, who) in [("casual", CASUAL), ("weak", WEAK), ("early hop", EARLY), ("skips", SKIPPER), ("good", GOOD)] {
        let mut ends = vec![];
        for seed in 0..runs {
            ends.push(career(seed, who, seed == 0 && name == "casual"));
        }
        let mut t: Vec<f64> = ends.iter().map(|e| e.0 / 60.0).collect();
        t.sort_by(f64::total_cmp);
        let mean = |f: fn(&(f64, u32, u32, f64, u32)) -> f64| ends.iter().map(f).sum::<f64>() / runs as f64;
        let mut streak: Vec<u32> = ends.iter().map(|e| e.4).collect();
        streak.sort();
        println!("{name}: longest row of broken eggs in one place, middle {} worst {}", streak[streak.len() / 2], streak[streak.len() - 1]);
        println!(
            "{name}: ending after {:.0} / {:.0} / {:.0} min (fastest / middle / slowest), {:.0} hauls home, {:.0} broken, all 24 at {:.0} min",
            t[0], t[t.len() / 2], t[t.len() - 1], mean(|e| e.1 as f64), mean(|e| e.2 as f64), mean(|e| e.3 / 60.0)
        );
    }
}

/// Numbers for check-wasm.mjs: the same button presses in every place, then where everything ended up.
fn trace() {
    for region in 0..6 {
        let mut p = Profile::new(4242);
        p.got = [1; 24];
        p.hauls = 1;
        p.kit = [2, region as u8 % 4, 1, 2, 3];
        let mut run = p.start(region);
        for i in 0..6000 {
            if i % 300 == 299 {
                run.press_hop();
            }
            run.step(if i % 700 > 600 { -1.0 } else { 1.0 });
        }
        println!("{} {} {} {} {}", run.b.x as f32, run.b.y as f32, run.e.x as f32, run.e.a as f32, run.hp as f32);
    }
}

fn regions() {
    println!("place, kit level: eggs home %, shell left, seconds; for good, casual, weak, hopping with the beetle, casual who skips, only holding right, holding and hopping");
    for region in 0..7 {
        for level in 0..4u8 {
            print!("{region} level {level}  ");
            for who in [GOOD, CASUAL, WEAK, EARLY, SKIPPER, HOLD, MASH] {
                let (mut home, mut secs, mut hp) = (0, 0.0, 0.0);
                let n = 40;
                for i in 0..n {
                    let mut p = Profile::new(i * 7 + 1);
                    p.turn[region] = 1 + i;
                    p.hauls = 1;
                    p.kit = [level; 5];
                    let mut run = p.start(region);
                    if play(&mut run, who, i as u64, 400.0) == State::Home {
                        home += 1;
                        secs += run.time;
                        hp += run.hp;
                    }
                }
                let k = (home as f64).max(1.0);
                print!(" | {:3}% {:3.0} {:4.0}s", home * 100 / n, hp / k, secs / k);
            }
            println!();
        }
    }
}

fn first() {
    for (name, who) in [("casual", CASUAL), ("just holding", HOLD)] {
        let (mut home, mut worst) = (0, 0.0f64);
        for i in 0..500 {
            let mut run = Profile::new(i).start(0);
            home += (play(&mut run, who, i as u64, 400.0) == State::Home) as u32;
            worst = worst.max(run.time);
        }
        println!("very first egg, {name}: {home} of 500 home, slowest {worst:.0} s");
    }
}

/// Plays from nothing to the ending. Returns seconds, eggs home, eggs broken, seconds to the whole collection.
fn career(seed: u32, who: Player, talk: bool) -> (f64, u32, u32, f64, u32) {
    let mut p = Profile::new(seed * 977 + 5);
    let mut t = 0.0;
    let mut end = 0.0;
    let mut n = 0u64;
    let mut fails = 0;
    let mut streak = 0;
    let mut row = [0u32; 7];
    let note = |t: f64, s: String| {
        if talk {
            println!("  {:5.1} min  {s}", t / 60.0);
        }
    };
    let mut open = 1;
    while p.found() < 24 || !p.ended {
        // New creatures first, from the furthest place that still has some.
        let region = if p.is_open(6) && !p.ended {
            6
        } else {
            (0..6).rev().filter(|&r| p.is_open(r)).find(|&r| p.got[r * 4..r * 4 + 4].contains(&0)).unwrap_or(0)
        };
        let mut run = p.start(region);
        n += 1;
        let state = play(&mut run, who, n ^ ((seed as u64) << 32), 400.0);
        t += run.time + if state == State::Home { BETWEEN } else { 4.0 };
        let before = row[region];
        row[region] = if state == State::Home { 0 } else { before + 1 };
        streak = streak.max(row[region]);
        p.settle(region, &run);
        if state == State::Home {
            fails = 0;
        } else {
            fails += 1;
            if fails == 3 {
                p.leave(region);
                fails = 0;
            }
        }
        if n == 1 {
            note(t, format!("first egg: {state:?} in {:.0} s", run.time));
        }
        while open < 7 && p.found() >= OPENS[open] {
            note(t, format!("place {open} opens, {} hauls", p.hauls));
            open += 1;
        }
        // Cheapest first.
        while let Some(line) = (0..5).filter(|&l| p.price(l).is_some_and(|c| c <= p.crumbs)).min_by_key(|&l| p.price(l)) {
            p.buy(line);
            t += SHOPPING;
            note(t, format!("buys line {line} level {} ({} left)", p.kit[line], p.crumbs));
        }
        if p.ended && end == 0.0 {
            end = t;
            note(t, format!("the ending, {} found", p.found()));
        }
        if n >= 300 {
            println!("gave up at {} found", p.found());
            break;
        }
    }
    (end, p.hauls, p.breaks, t, streak)
}
