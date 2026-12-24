//! `pace [seeds] [lazy|weak|casual|nimble|bare|open]`: lets the scripted player play and prints how long things take.
//! `pace save <minutes>`: prints a saved game from that point (add `rich` for the last step), for looking at later stages.

use flamingo_grudge::bot::{Bot, Style};
use flamingo_grudge::*;

fn mmss(t: u32) -> String {
    format!("{}:{:02}", t / 3600, t / 60 % 60)
}

fn pct(v: &[u32]) -> Vec<f32> {
    let mut v = v.to_vec();
    v.push(0);
    v.sort();
    [10, 50, 90].iter().map(|p| (v[v.len() * p / 100] / 6) as f32 / 10.0).collect()
}

fn style(s: Option<&String>) -> Style {
    match s.map(|s| s.as_str()) {
        Some("lazy") => Style::Lazy,
        Some("weak") => Style::Weak,
        Some("bare") => Style::Bare,
        Some("open") => Style::Open,
        Some("nimble") => Style::Nimble,
        _ => Style::Casual,
    }
}

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    if a.first().is_some_and(|s| s == "save") {
        let want: u32 = a[1].parse().unwrap();
        let (mut g, mut b) = (Game::new(3), Bot::new(3, Style::Casual));
        while g.stats.ticks < want * 3600 && g.phase != Phase::Won {
            b.tick(&mut g);
        }
        if a.get(2).is_some_and(|x| x == "rich") {
            // In front of the last prize with a full purse.
            g.open = 6;
            g.paid[9] = data::BOLT_COST;
            g.unlucky = 0;
            (g.x, g.y) = (15.5, 12.0);
            g.money = 100.0;
        }
        println!("{}", g.save());
        return;
    }
    if a.first().is_some_and(|s| s == "trace") {
        // Every five seconds: where the player is and what it is doing.
        let (from, to): (u32, u32) = (a[1].parse().unwrap(), a[2].parse().unwrap());
        let (mut g, mut b) = {
            let k: u32 = a.get(3).map_or(1, |s| s.parse().unwrap());
            (Game::new(77 * k), Bot::new(31 * k, style(a.get(4))))
        };
        while g.stats.ticks < to * 60 {
            b.tick(&mut g);
            if g.stats.ticks >= from * 60 && g.stats.ticks % if to - from < 4 { 8 } else { 120 } == 0 {
                let m: Vec<String> = g.guards.iter().take(g.open + 2).map(|e| format!("{:?}({:.0},{:.0})", e.mode, e.x, e.y)).collect();
                println!("{} at {:.1},{:.1} in {:.1},{:.1} money {:.0} own {} carry {:?} goal {:?} hint {:?} spots {:?} | {}", mmss(g.stats.ticks), g.x, g.y, g.ix, g.iy, g.money, g.owned(), g.carry, b.goal(), g.hint(), g.def, m.join(" "));
            }
        }
        return;
    }
    let seeds: u32 = a.first().map_or(6, |s| s.parse().unwrap());
    let kind = style(a.get(1));
    for seed in 1..=seeds {
        let (mut g, mut b) = (Game::new(seed * 77), Bot::new(seed * 31, kind));
        while g.phase != Phase::Won && g.stats.ticks < 3600 * 240 {
            b.tick(&mut g);
        }
        let s = g.stats.clone();
        let mut r = b.log.run_len.clone();
        r.sort();
        let gates: Vec<String> = b.log.gates.iter().map(|x| mmss(x.0)).collect();
        println!(
            "seed {seed}: {:?} {} gates {:?} runs {} caught {}, brought/caught by yard {:?}/{:?} worst streak {} raids {} lost {} tagged {} rolls {} seen {}/24 idle {}% carry p50 {}s p90 {}s chases won {}% p10/50/90 {:?}s decor {} longest wait for news {}",
            g.phase, mmss(s.ticks), gates, s.runs, s.caught, b.log.places, b.log.fails, b.log.worst, s.raids, s.lost, s.tagged, s.rolls, g.seen.count_ones(),
            b.log.idle * 100 / s.ticks, r[r.len() / 2] / 60, r[r.len() * 9 / 10] / 60, b.log.won as usize * 100 / b.log.chases.len().max(1), pct(&b.log.chases), g.decor, mmss(b.log.max_gap)
        );
        if seed == 1 {
            let f: Vec<String> = b.log.first.iter().map(|x| format!("{}@{}", x.1 + 1, mmss(x.0))).collect();
            println!("  firsts {}", f.join(" "));
            let f: Vec<String> = b.log.buys.iter().map(|&x| mmss(x)).collect();
            println!("  buys {}", f.join(" "));
            for _ in 0..3 {
                g.next_season();
                let t = g.stats.ticks;
                while g.phase != Phase::Won && g.stats.ticks < t + 3600 * 120 {
                    b.tick(&mut g);
                }
                if g.phase != Phase::Won {
                    println!("  stuck at {:.1},{:.1} in {:.1},{:.1} carry {:?} goal {:?} hint {:?} money {:.0} {:?}", g.x, g.y, g.ix, g.iy, g.carry, b.goal(), g.hint(), g.money, g.guards);
                    return;
                }
                println!("  season {} {:?} {}", g.season + 1, g.phase, mmss(g.stats.ticks - t));
            }
        }
    }
}
