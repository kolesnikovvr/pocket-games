use act_like_wallpaper::{bots::*, body::*, game::Game, rooms::*};

#[test]
fn same_wall_for_everyone() {
    for id in 0..N { let (a, b) = (Game::new(room(id), false), Game::new(room(id), false)); assert_eq!(a.wall, b.wall); }
    for d in [1, 2, 400] { assert_eq!(Game::new(daily(d), false).wall, Game::new(daily(d), false).wall); }
    assert_ne!(Game::new(daily(1), false).wall, Game::new(daily(2), false).wall);
}
#[test]
fn wide_and_narrow_screens_judge_alike() {
    for id in [0, 7, 15, 23] {
        let score = |wide| { let mut g = Game::new(room(id), wide); g.fill(0x808080); g.judge() };
        assert_eq!(score(false), score(true));
    }
}
#[test]
fn no_pose_is_a_smaller_target() {
    for p in 0..4 {
        let a = mask(p).iter().map(|v| *v as f32 / 255.).sum::<f32>() / 4.;
        assert!((a / AREA - 1.).abs() < 0.02, "pose {p}: {a}");
    }
}
#[test]
fn a_perfect_copy_is_perfect_and_doing_nothing_is_not() {
    for id in 0..N {
        let r = &room(id);
        assert!(misplaced(r, 0., 0.) > 0.96, "room {id}");
        let mut g = Game::new(*r, false);
        assert!(g.judge() < 0.45, "blank in room {id}: {}", g.verdict.total);
    }
}
#[test]
fn what_the_glass_adds_up_is_the_verdict() {
    let mut g = Game::new(room(5), false);
    g.fill(0xC98B52);
    let t = g.judge();
    assert!((1. - g.verdict.share.iter().sum::<f32>() - t).abs() < 1e-4);
}
#[test]
fn tricks_fail_and_care_pays() {
    let mut rng = Rng(9);
    for id in 0..N {
        let r = &room(id);
        assert!(r.floor <= r.pass);
        let f = flat(r);
        assert!(f < r.floor, "one flat colour passes room {}: {f}", id + 1);
        assert!(misplaced(r, 25., 17.) < r.pass, "a copy of another place passes room {}", id + 1);
        let c = paint(r, CAREFUL, 1., &mut rng);
        assert!(c > r.pass, "a careful painter fails room {}: {c}", id + 1);
    }
}
#[test]
fn chips_of_the_right_kind_pass_the_terrazzo() {
    // the edge as it is, the middle from elsewhere on the same wall
    let r = room(20);
    let mut g = Game::new(r, false);
    copy(&mut g, 31., 23.);
    let ring: Vec<(f32, f32)> = (0..BH * BW).map(|q| (g.x - 80. + (q % BW) as f32 + 0.5, g.y - 92. + (q / BW) as f32 + 0.5)).collect();
    for p in ring {
        let edge = (0..16).any(|k| { let a = k as f32 * 0.3927; !g.on_body(p.0 + 9. * a.cos(), p.1 + 9. * a.sin()) });
        if edge && g.on_body(p.0, p.1) { let c = g.pick(p.0, p.1); g.seg(p, p, 0.8, c, false); }
    }
    let v = g.judge();
    assert!(v > r.pass, "{v} against {}", r.pass);
}
#[test]
fn inspectors_disagree() {
    // right at the edge, plain in the middle: only Dame Selvage is content
    let mut r = room(8);
    let score = |eyes: usize, r: &mut Room| {
        r.eyes = eyes;
        let mut g = Game::new(*r, false);
        g.fill(0xB23A48);
        for q in 0..BH * BW {
            let p = (g.x - 80. + (q % BW) as f32 + 0.5, g.y - 92. + (q / BW) as f32 + 0.5);
            let edge = (0..16).any(|k| { let a = k as f32 * 0.3927; !g.on_body(p.0 + 11. * a.cos(), p.1 + 11. * a.sin()) });
            if edge && g.on_body(p.0, p.1) { let c = g.pick(p.0, p.1); g.seg(p, p, 0.8, c, false); }
        }
        g.judge()
    };
    let (plumb, selvage) = (score(1, &mut r), score(2, &mut r));
    assert!(selvage > 0.85 && plumb < selvage - 0.2, "{plumb} {selvage}");
}
#[test]
fn stays_on_the_wall() {
    for p in 0..4 {
        let mut g = Game::new(room(1), false);
        g.set_pose(p);
        for (x, y) in [(-1e6, -1e6), (1e6, 1e6), (f32::MAX, 0.)] {
            g.place(x, y);
            assert!(g.x + g.ext[0] >= 220. && g.x + g.ext[2] <= 580. && g.y + g.ext[1] >= 0. && g.y + g.ext[3] <= 450.);
            g.judge();
        }
    }
}
#[test]
fn step_by_step_is_the_same_verdict() {
    for id in [3, 20] {
        let mut g = Game::new(room(id), false);
        g.fill(0x3E5BA9);
        let a = g.judge();
        while !g.judge_step() {}
        assert_eq!(a, g.verdict.total);
    }
}
