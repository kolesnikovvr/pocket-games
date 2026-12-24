use overboo::bot::{play, Who};
use overboo::game::{Game, State, BREATH, HEAVE_AT, PASSENGERS};
use overboo::world::{World, RADIUS};

fn run(w: &mut World, frames: usize) {
    let mut events = Vec::new();
    for _ in 0..frames {
        w.step(&mut events);
    }
}

#[test]
fn same_seed_same_bits() {
    for seed in 0..4 {
        let (a, b) = (play(Who::Sensible, seed, true, 60), play(Who::Sensible, seed, true, 60));
        assert_eq!((a.digest(), a.coins, a.frame), (b.digest(), b.coins, b.frame));
    }
    assert_ne!(play(Who::Middle, 1, true, 60).digest(), play(Who::Middle, 2, true, 60).digest());
}

#[test]
fn a_mixed_pile_comes_to_rest_without_jitter() {
    let mut w = World::new(true);
    // Neighbours always differ, so that little merges.
    for i in 0..22 {
        w.add([5, 2, 4, 1, 3, 6, 0][i % 7], ((i * 37) % 80) as f32 / 10.0 - 4.0, 10.8);
        run(&mut w, 40);
    }
    run(&mut w, 900);
    assert!(w.still(), "still moving after fifteen seconds");
    let before = w.bodies.clone();
    run(&mut w, 600);
    assert_eq!(before.len(), w.bodies.len());
    for (a, b) in before.iter().zip(&w.bodies) {
        assert!((a.x - b.x).abs() < 0.05 && (a.y - b.y).abs() < 0.05, "crept from {a:?} to {b:?}");
    }
    assert!(w.overlap() < 0.05, "overlap {}", w.overlap());
}

#[test]
fn nobody_goes_through_the_boards() {
    // The planks are thinner than a ghost, so whoever is below the floor went through it.
    for seed in 0..12 {
        let mut g = Game::new(seed, true);
        let mut n = 0i32;
        while g.state == State::Sailing {
            n += 1;
            if n % 150 == 0 {
                g.aim(if n % 300 == 0 { HEAVE_AT } else { -HEAVE_AT });
            }
            g.drop(((n * 97) % 560) - 280);
            g.step();
            for b in &g.world.bodies {
                assert!(b.x.is_finite() && b.y.is_finite());
                assert!(b.x.abs() > 3.0 || b.y > -0.05, "seed {seed}: {b:?} is under the floor");
            }
            assert!(g.world.lean.abs() < 0.55);
        }
    }
}

#[test]
fn every_round_ends() {
    for who in [Who::Random, Who::Middle, Who::Sensible, Who::Heaver, Who::Shaker] {
        for seed in 0..25 {
            let g = play(who, seed, true, 60);
            assert!(g.dropped == PASSENGERS || g.lost >= 3);
            assert!(g.frame < 60 * 60 * 6);
        }
    }
}

fn median(who: Who, pace: u32) -> u32 {
    let mut c: Vec<u32> = (0..120).map(|s| play(who, s, true, pace).coins).collect();
    c.sort();
    c[60]
}

#[test]
fn care_beats_carelessness() {
    let sensible = median(Who::Sensible, 100);
    for (who, pace) in [(Who::Random, 100), (Who::Random, 1), (Who::Middle, 100), (Who::Middle, 1)] {
        let lazy = median(who, pace);
        assert!(sensible * 2 >= lazy * 3, "sensible {sensible}, lazy {lazy}");
    }
}

#[test]
fn heaving_on_purpose_pays() {
    let heaver = median(Who::Heaver, 100);
    let (sensible, blind) = (median(Who::Sensible, 100), median(Who::Jolter, 100));
    assert!(heaver * 100 >= sensible * 115, "heaver {heaver}, sensible {sensible}");
    assert!(heaver * 100 >= blind * 108, "heaver {heaver}, heaving without looking {blind}");
}

#[test]
fn breath_runs_out_and_comes_back() {
    let mut g = Game::new(3, true);
    let heave = |g: &mut Game| {
        let before = g.heaves;
        g.aim(HEAVE_AT);
        for _ in 0..200 {
            g.step();
        }
        g.heaves > before
    };
    assert!(heave(&mut g));
    while heave(&mut g) {}
    let spent = g.heaves;
    assert!(!g.can_heave());
    for _ in 0..BREATH {
        assert!(g.drop(0));
        for _ in 0..200 {
            g.step();
        }
    }
    assert!(g.can_heave());
    assert!(heave(&mut g) && g.heaves == spent + 1);
}

#[test]
fn the_list_is_fair() {
    for seed in 0..200 {
        let g = Game::new(seed, true);
        assert_eq!(g.list.len(), PASSENGERS);
        let weight = |l: &[u8]| l.iter().map(|k| 1u32 << k).sum::<u32>();
        // Every crossing carries exactly the same crowd, only in another order.
        assert_eq!(weight(&g.list), weight(&Game::new(0, true).list));
        assert!(g.list.iter().all(|k| (*k as usize) < RADIUS.len() - 4));
    }
}
