use formerly_dung::bot::{play, Player, CASUAL, EARLY, GOOD, HOLD, MASH, WEAK};
use formerly_dung::eggs::EGGS;
use formerly_dung::profile::{Profile, PRICE, SAVED, WOOL};
use formerly_dung::sim::{Kit, Run, State};
use formerly_dung::terrain::{Terrain, PIECES};

fn home(region: usize, kit: Kit, runs: u64, who: Player) -> u32 {
    (0..runs)
        .filter(|&i| {
            let egg = EGGS[(region * 4 + i as usize % 3).min(24)];
            play(&mut Run::haul(region, egg, i * 17 + 3, i as u32, kit, 1.0, 1.0), who, i, 400.0) == State::Home
        })
        .count() as u32
}

#[test]
fn same_seed_same_haul() {
    let go = || {
        let mut r = Run::haul(5, EGGS[23], 99, 3, [2; 5], 1.0, 9.0);
        play(&mut r, CASUAL, 5, 60.0);
        (r.b, r.e, r.hp.to_bits(), r.crumbs)
    };
    assert_eq!(go(), go());
    let heights = |s| Run::endless(s).land.h;
    assert_eq!(heights(20811), heights(20811));
    assert_ne!(heights(20811), heights(20812));
}

#[test]
fn the_first_egg_teaches_itself() {
    for seed in 0..200 {
        let mut r = Profile::new(seed).start(0);
        assert_eq!(play(&mut r, CASUAL, seed as u64, 60.0), State::Home, "seed {seed}");
        assert!(r.time < 45.0);
    }
}

#[test]
fn early_and_late_hauls_can_be_finished() {
    assert!(home(0, [0; 5], 20, GOOD) >= 10);
    assert!(home(3, [2; 5], 20, GOOD) >= 12);
    assert!(home(5, [3; 5], 20, GOOD) >= 12);
    assert!(home(6, [3; 5], 20, GOOD) >= 15);
}

#[test]
fn upgrades_matter() {
    for region in [2, 4, 5] {
        assert!(home(region, [3; 5], 20, GOOD) > home(region, [0; 5], 20, GOOD) + 5, "place {region}");
    }
}

/// Holding right is not a plan. Kits are what people have when they get to each place, or better.
#[test]
fn timing_beats_holding() {
    for (region, levels) in [(1, [1, 2]), (2, [1, 2]), (3, [1, 2]), (4, [2, 3]), (5, [2, 3]), (6, [2, 3])] {
        let count = |who| levels.iter().map(|&l| home(region, [l; 5], 50, who)).sum::<u32>();
        let (good, hold, mash) = (count(GOOD), count(HOLD), count(MASH));
        println!("place {region}: timing {good}, holding {hold}, holding and hopping {mash} of 100");
        assert!(good >= 72 && hold <= 38 && mash <= 38, "place {region}: {good} {hold} {mash}");
    }
}

#[test]
fn pieces_do_not_repeat() {
    for region in 0..6 {
        let mut before = Terrain::deck(region, 77, 0);
        for turn in 1..60 {
            let deck = Terrain::deck(region, 77, turn);
            let mut all = deck;
            all.sort();
            assert_eq!(all, std::array::from_fn::<usize, PIECES, _>(|i| i));
            let half = PIECES / 2;
            assert!(deck[..half].iter().all(|p| !before[..half].contains(p)));
            before = deck;
        }
    }
}

/// Wherever somebody stands, wool ends a run of bad luck before it becomes a wall.
#[test]
fn nobody_loses_for_long() {
    for (name, who) in [("casual", CASUAL), ("weak", WEAK), ("hops early", EARLY)] {
        for (region, level) in [(1, 0), (1, 1), (2, 1), (3, 1), (4, 2), (5, 2)] {
            let mut worst = 0;
            for seed in 0..30 {
                let mut p = Profile::new(seed);
                p.hauls = 1;
                p.kit = [level; 5];
                p.turn[region] = seed;
                let mut lost = 0;
                loop {
                    let mut run = p.start(region);
                    let state = play(&mut run, who, seed as u64 * 100 + lost as u64, 400.0);
                    p.settle(region, &run);
                    if state == State::Home {
                        break;
                    }
                    lost += 1;
                }
                worst = worst.max(lost);
            }
            println!("{name}, place {region} level {level}: at most {worst} broken in a row");
            assert!(worst <= 6);
        }
    }
    assert!(WOOL.windows(2).all(|w| w[1] >= w[0]));
}

#[test]
fn the_first_egg_pays_for_something() {
    let mut p = Profile::new(5);
    let mut run = p.start(0);
    run.state = State::Home;
    run.hp = 1.0;
    run.time = 900.0;
    p.settle(0, &run);
    assert!(PRICE.iter().any(|l| l[0] <= p.crumbs));
}

/// An unbreakable egg, no upgrades, one finger on the right: everybody gets home in the end.
#[test]
fn nobody_gets_stuck() {
    for (k, egg) in EGGS.iter().enumerate() {
        for ride in 0..4 {
            for seed in 0..6 {
                let mut r = Run::haul(egg.region as usize, *egg, seed * 7 + 1, seed as u32, [0, ride, 0, 0, 0], 1.0, 1e9);
                assert_eq!(play(&mut r, HOLD, seed, 420.0), State::Home, "egg {k} ride {ride} seed {seed} at {:.0}", r.e.x);
            }
        }
    }
}

#[test]
fn mower_ends_every_endless_run() {
    for seed in 0..10 {
        let mut r = Run::endless(seed);
        let end = play(&mut r, CASUAL, seed, 1200.0);
        assert!(matches!(end, State::Broken | State::Mown) && r.e.x > 25.0, "{end:?} at {}", r.e.x);
    }
}

#[test]
fn damaged_saves_load() {
    let mut p = Profile::new(7);
    p.crumbs = 123;
    p.kit = [1, 2, 3, 0, 1];
    p.got[5] = 2;
    p.daily_day = 20811;
    p.lost[2] = 3;
    assert_eq!(Profile::load(&p.save(), 1), p);
    assert_eq!(Profile::load(&[], 1), Profile::new(1));
    assert_eq!(Profile::load(&p.save()[..20], 1), Profile::new(1));
    let mut rng = formerly_dung::rng::Rng::new(3);
    for _ in 0..500 {
        let mut junk: Vec<u32> = (0..SAVED).map(|_| rng.next() as u32).collect();
        junk[0] = 1;
        let q = Profile::load(&junk, 1);
        assert!(q.kit.iter().all(|&l| l <= 3));
        for r in 0..7 {
            q.start(r).step(1.0);
        }
    }
}

#[test]
fn shown_odds_are_the_real_ones() {
    for region in 0..6 {
        let mut p = Profile::new(11);
        p.hauls = 1;
        p.got[region * 4] = 1;
        let odds = p.odds(region);
        let mut seen = [0u32; 4];
        for i in 0..20_000 {
            p.turn[region] = i;
            seen[p.waiting(region) - region * 4] += 1;
        }
        for i in 0..4 {
            assert!((seen[i] as f64 / 20.0 - odds[i] as f64).abs() < 15.0, "{seen:?} {odds:?}");
        }
    }
}
