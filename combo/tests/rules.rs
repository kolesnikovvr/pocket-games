use gale::blow::*;
use gale::run::*;
use gale::Rng;

fn yard() -> Yard {
    Yard { n: [0; HELPERS], gust: 0, level: [0; 5], second_line: false, weather: 0 }
}
fn g(t: u8, c: u8) -> Option<Garment> {
    Some(Garment { t, c })
}

#[test]
fn plain_line_by_hand() {
    // Shirt 6x1, then gust 2. Red trousers do not match: 9x2. Red towel matches: gust 3, 16x3.
    let line = [g(SHIRT, WHITE), g(TROUSERS, RED), g(TOWEL, RED)];
    assert_eq!(blow(&line, &yard(), None, None), 6 + 18 + 48);
    // A pair of socks flaps twice each, the second also matches in colour.
    assert_eq!(blow(&[g(SOCK, BLUE), g(SOCK, BLUE)], &yard(), None, None), 4 + 4 + 8 + 8);
    // A gap breaks the match.
    assert_eq!(blow(&[g(SOCK, BLUE), None, g(SOCK, BLUE)], &yard(), None, None), 8);
}

#[test]
fn gaps_need_washing_after_them() {
    let mut y = yard();
    y.n[h::WHISTLE] = 1;
    assert_eq!(blow(&[g(TROUSERS, RED), None, None], &y, None, None), 9);
    assert_eq!(blow(&[None, None, g(TROUSERS, RED)], &y, None, None), 36);
}

#[test]
fn everything_at_once_stays_finite_and_exact() {
    let mut y = yard();
    y.n = [2; HELPERS];
    y.gust = CAP;
    y.level = [u32::MAX; 5];
    let mut r = Rng(3);
    for _ in 0..20_000 {
        let line: Vec<_> = (0..8).map(|_| if r.below(6) == 0 { None } else { g(r.below(5) as u8, r.below(4) as u8) }).collect();
        let mut log = vec![];
        let mut luck = r.clone();
        let total = blow(&line, &y, Some(&mut luck), Some(&mut log));
        assert!(total <= CAP);
        assert!(log.len() < 200, "{}", log.len());
        for s in log { assert!(s.gust >= 1 && s.gust <= CAP && s.total <= CAP); }
    }
}

/// Random but legal play, from every seed, never sticks and repeats exactly.
fn wander(seed: u32, easy: bool) -> (Vec<u64>, usize, usize) {
    let mut run = Run::new(seed);
    if easy { run.targets = [1; 8]; }
    let mut r = Rng(seed as u64);
    let mut moves = 0;
    loop {
        moves += 1;
        assert!(moves < 500);
        match run.phase {
            Phase::Hang => {
                assert!(!run.hand.is_empty());
                let total = run.hand.len() + run.draw.len() + run.spent.len();
                let mut p: Vec<u8> = (0..run.hand.len() as u8).collect();
                r.shuffle(&mut p);
                p.truncate(run.pegs());
                if r.below(2) == 0 { run.swap(&p[..2]); }
                assert_eq!(total, run.hand.len() + run.draw.len() + run.spent.len(), "washing got lost");
                run.blow(&p, &mut vec![]).unwrap();
            }
            Phase::Kitchen => {
                for i in 0..5 {
                    let plain = run.last.as_ref().map(|l| blow(&l.line, &l.yard, None, None));
                    if let Some((was, _)) = run.what_if(i, r.below(6)) { assert_eq!(Some(was), plain); }
                }
                while run.picks > 0 { let i = r.below(5); run.pick(i, r.below(5)); }
                if run.helpers.len() > 1 { run.shift(0, 1); }
                assert!(run.basket.len() >= 10 && run.helpers.len() <= SLOTS);
                assert!(run.leave());
            }
            _ => return (run.scores.clone(), run.day, moves),
        }
    }
}

#[test]
fn a_seed_always_plays_the_same_and_never_sticks() {
    for s in 0..3000 {
        assert_eq!(wander(s, false), wander(s, false));
        let (scores, day, _) = wander(s, true);
        assert_eq!((scores.len(), day), (8, 7));
    }
}

#[test]
fn bad_input_is_refused() {
    let mut run = Run::new(5);
    assert!(run.blow(&[], &mut vec![]).is_none());
    assert!(run.blow(&[255; 6], &mut vec![]).is_none());
    assert!(run.blow(&[0, 0], &mut vec![]).is_none());
    assert!(run.blow(&[90], &mut vec![]).is_none());
    assert!(run.blow(&[0, 1, 2, 3, 4, 5, 6], &mut vec![]).is_none());
    assert!(!run.pick(0, 0) && !run.leave() && !run.shift(0, 1));
}

#[test]
fn the_neighbour_copies_and_never_loops() {
    let mut run = Run::new(1);
    run.helpers = vec![h::TWIN as u8, h::FAN as u8];
    assert_eq!(run.counts()[h::FAN], 1);
    run.helpers = vec![h::FAN as u8, h::TWIN as u8];
    assert_eq!(run.counts()[h::FAN], 2);
}

/// An extra flap can bring the church bell forward, before a gust it would have doubled.
/// That is rare, and the forecast says "if no peg slips" for this reason.
#[test]
fn a_loose_peg_hardly_ever_hurts() {
    let mut r = Rng(11);
    let mut worse = 0;
    for _ in 0..50_000 {
        let mut y = yard();
        y.n[h::LOOSE_PEG] = 1;
        for _ in 0..4 { y.n[r.below(HELPERS)] = 1; }
        let line: Vec<_> = (0..6).map(|_| g(r.below(5) as u8, r.below(4) as u8)).collect();
        let sure = blow(&line, &y, None, None);
        if blow(&line, &y, Some(&mut r), None) < sure { worse += 1; }
    }
    assert!(worse < 100, "{worse}");
}

#[test]
fn a_running_red_dyes_what_follows() {
    let mut y = yard();
    y.n[h::RED_RUN] = 1;
    // The red shirt colours both others: gust 1, then 3, then 4.
    let line = [g(SHIRT, RED), g(TROUSERS, BLUE), g(TROUSERS, WHITE)];
    assert_eq!(blow(&line, &y, None, None), 6 + 9 * 3 + 9 * 4);
    // Nothing before the red changes.
    assert_eq!(blow(&[g(TROUSERS, BLUE), g(TROUSERS, WHITE), g(TROUSERS, RED)], &y, None, None), 27);
}

#[test]
fn the_pulley_brings_the_first_garment_round() {
    let mut y = yard();
    y.n[h::LONG_LINE] = 1;
    // Towel 16, shirt 6, then the towel twice at gust 2 and 1.
    assert_eq!(blow(&[g(TOWEL, RED), g(SHIRT, BLUE)], &y, None, None), 16 + 6 + 32 + 16);
}

#[test]
fn the_kitchen_comparison_matches_a_real_line() {
    let mut run = Run::new(4);
    run.targets[0] = 1;
    run.blow(&[0, 1, 2, 3, 4, 5], &mut vec![]).unwrap();
    run.offers = vec![(Offer::Gust, false), (Offer::Swap, false), (Offer::Helper(h::FAN as u8), false)];
    let l = run.last.clone().unwrap();
    let mut y = l.yard.clone();
    y.gust += 2;
    assert_eq!(run.what_if(0, 255), Some((l.got, blow(&l.line, &y, None, None))));
    assert_eq!(run.what_if(1, 255), None);
    y.gust += 1;
    assert_eq!(run.what_if(2, 255), Some((l.got, blow(&l.line, &y, None, None))));
}
