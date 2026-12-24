use flamingo_grudge::bot::{Bot, Style};
use flamingo_grudge::data::*;
use flamingo_grudge::map::*;
use flamingo_grudge::*;

/// The same thumb as in tests/wasm.mjs.
fn thumb(t: u32) -> (i32, i32) {
    let k = (t / 45).wrapping_mul(2654435761) >> 7;
    ((k % 201) as i32 - 100, (k / 201 % 201) as i32 - 120)
}

#[test]
fn same_seed_same_street() {
    let run = || {
        let mut g = Game::new(20261224);
        for t in 0..40_000 {
            let (x, y) = thumb(t);
            g.input(x, y);
            g.step();
        }
        g.digest()
    };
    assert_eq!(run(), run());
    println!("digest {}", run());
    // The page's WebAssembly must agree: tests/wasm.mjs compares with this file.
    let want: u32 = include_str!("digest.txt").trim().parse().unwrap();
    assert_eq!(run(), want);
}

fn play(seed: u32, style: Style, minutes: u32, mut each: impl FnMut(&mut Game)) -> (Game, Bot) {
    let (mut g, mut b) = (Game::new(seed * 77), Bot::new(seed * 31, style));
    while g.phase != Phase::Won && g.stats.ticks < minutes * 3600 {
        b.tick(&mut g);
        each(&mut g);
        let on: Vec<_> = (0..PLINTHS_MAX).map(|p| g.loc.iter().filter(|l| **l == Loc::Plinth(p as u8)).count()).collect();
        assert!(on.iter().enumerate().all(|(p, &n)| n <= (p < g.plinths) as usize), "one ornament a plinth");
        assert!(g.money >= 0.0 && g.money.is_finite());
        assert!(!solid(g.map.cell(g.x, g.y)), "player inside a wall at {},{}", g.x, g.y);
    }
    (g, b)
}

#[test]
fn casual_weak_and_lazy() {
    let mins = |s: Style| -> Vec<f32> {
        (1..=4)
            .map(|seed| {
                let (g, b) = play(seed, s, 150, |_| ());
                assert_eq!(g.phase, Phase::Won, "{s:?} {seed}");
                assert!(s == Style::Lazy || b.log.worst <= 8, "{s:?} {seed}: {} in a row", b.log.worst);
                g.stats.ticks as f32 / 3600.0
            })
            .collect()
    };
    let (casual, weak, lazy) = (mins(Style::Casual), mins(Style::Weak), mins(Style::Lazy));
    let open = mins(Style::Open);
    println!("without defences {open:?}");
    println!("casual {casual:?}\nweak {weak:?}\nlazy {lazy:?}");
    let mean = |v: &[f32]| v.iter().sum::<f32>() / v.len() as f32;
    assert!((30.0..60.0).contains(&mean(&casual)));
    assert!(mean(&weak) < 90.0);
    // Looking after the garden pays.
    assert!(mean(&open) > 1.1 * mean(&casual));
    assert!(mean(&lazy) > 1.25 * mean(&casual));
}

#[test]
fn losing_everything_is_never_the_end() {
    // Every seven minutes everything goes: ornaments, purse and part payments.
    let mut n = 0;
    let (g, _) = play(5, Style::Casual, 400, |g| {
        if g.stats.ticks % (7 * 3600) == 0 && g.phase == Phase::Play && g.stats.ticks < 60 * 3600 {
            g.loc = [Loc::Owner; OBJECTS];
            g.carry = None;
            g.money = 0.0;
            g.paid = [0.0; PADS];
            n += 1;
        }
    });
    println!("stripped {n} times, won after {} min", g.stats.ticks / 3600);
    assert_eq!(g.phase, Phase::Won);
}

#[test]
fn from_nothing_at_every_stage() {
    // Any number of open gates, any upgrades or none, empty garden, empty purse: something comes home soon.
    for open in 1..=YARDS {
        for plinths in [PLINTHS_START, PLINTHS_MAX] {
            for season in [0, 9] {
                let mut g = Game::new(9);
                g.open = open;
                g.plinths = plinths;
                g.season = season;
                g.map = Map::build(open, stage_for(plinths));
                let mut b = Bot::new(11, Style::Weak);
                while g.stats.runs < 3 {
                    b.tick(&mut g);
                    assert!(g.stats.ticks < 3600 * 12, "stuck: open {open} plinths {plinths} season {season}");
                }
                assert!(g.money > 0.0);
            }
        }
    }
}

#[test]
fn everything_can_be_reached_and_carried_out() {
    for i in 0..OBJECTS {
        let m = Map::build(YARDS, 0);
        let p = Map::plinth(i / 4, i % 4);
        assert!(!solid(m.cell(p.0, p.1)));
        let d = m.flood(p.0, p.1);
        assert!(d[50 * W + 14] < 200, "ornament {i}");
        if OBJ[i].1 != Quirk::Wide {
            continue;
        }
        // Two cells of width all the way for the wide ones.
        let fits = |x: usize, y: usize| (0..2).all(|a| (0..2).all(|b| !solid(m.get((x + a) as i32, (y + b) as i32))));
        let mut seen = vec![false; W * H];
        let (px, py) = (p.0 as usize, p.1 as usize);
        let mut q: Vec<(usize, usize)> = (px - 1..=px).flat_map(|x| (py - 1..=py).map(move |y| (x, y))).filter(|&(x, y)| fits(x, y)).collect();
        let mut home = false;
        while let Some((x, y)) = q.pop() {
            if seen[y * W + x] {
                continue;
            }
            seen[y * W + x] = true;
            home |= y > HOME_Y + 2;
            for (nx, ny) in [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)] {
                if ny < H - 1 && nx < W - 1 && fits(nx, ny) {
                    q.push((nx, ny));
                }
            }
        }
        assert!(home, "wide ornament {i}");
    }
}

#[test]
fn nobody_who_sees_nobody_minds() {
    // Standing in the lane empty-handed is always safe.
    let mut g = Game::new(4);
    g.open = 6;
    g.map = Map::build(6, 0);
    (g.x, g.y) = (14.5, 25.0);
    for _ in 0..20_000 {
        g.step();
    }
    assert_eq!(g.stats.caught, 0);
}

#[test]
fn saves() {
    let (mut g, mut b) = (Game::new(77), Bot::new(31, Style::Casual));
    for _ in 0..60_000 {
        b.tick(&mut g);
        if g.stats.ticks % 997 == 0 {
            let s = g.save();
            let h = Game::load(&s).expect("own save");
            assert_eq!(h.save().len(), s.len());
            assert_eq!(h.money, g.money);
            assert_eq!(h.carry, g.carry);
        }
    }
    let s = g.save();
    for i in 0..s.len() {
        assert!(Game::load(&s[..i]).is_none());
        let mut t = s.clone().into_bytes();
        t[i] = if t[i] == b'0' { b'1' } else { b'0' };
        assert!(Game::load(std::str::from_utf8(&t).unwrap()).is_none(), "digit {i}");
    }
    for bad in ["", "0", "zz", "\u{442}\u{435}", "00000000000000"] {
        assert!(Game::load(bad).is_none());
    }
}

#[test]
fn a_reload_on_the_way_down_does_not_charge_twice() {
    let (mut g, mut b) = (Game::new(77), Bot::new(31, Style::Casual));
    while g.phase != Phase::Roll {
        b.tick(&mut g);
        assert!(g.stats.ticks < 3600 * 150);
    }
    for _ in 0..90 {
        b.tick(&mut g);
    }
    assert_eq!(g.phase, Phase::Roll);
    let mut h = Game::load(&g.save()).expect("own save");
    assert_eq!(h.price(9), Some(0.0));
    assert_eq!(h.money, g.money);
    // Put down next to it, and it rolls again.
    let mut b = Bot::new(5, Style::Casual);
    let t = h.stats.ticks;
    while h.phase != Phase::Won {
        b.tick(&mut h);
        assert!(h.stats.ticks - t < 3600 * 15, "did not roll again");
    }
}

#[test]
fn things_to_knock_over_stand_on_open_ground() {
    let m = Map::build(YARDS, 0);
    for i in 0..PROPS {
        let p = Game::prop_at(i);
        assert!(!solid(m.cell(p.0, p.1)), "prop {i}");
    }
}

#[test]
fn endless_summers() {
    let (mut g, mut b) = play(2, Style::Casual, 150, |_| ());
    for _ in 0..8 {
        g.next_season();
        let t = g.stats.ticks;
        while g.phase != Phase::Won {
            b.tick(&mut g);
            assert!(g.stats.ticks - t < 3600 * 60, "season {}", g.season);
        }
        println!("summer {} took {} min", g.season + 1, (g.stats.ticks - t) / 3600);
    }
}
