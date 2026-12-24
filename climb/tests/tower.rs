use thwup::{level::SECTIONS, run::*, sim::*, solve::*};

fn random_run(seed: u64, minutes: u32, pick: impl Fn(&mut Rng, &World) -> (f32, f32)) -> Run {
    let mut rng = Rng(seed * 7919 + 13);
    let mut r = Run::default();
    while r.w.tick < minutes * 7200 && !r.w.done {
        if r.w.stuck {
            r.w.advance(60 + (rng.f() * 90.0) as u32);
            let (a, p) = pick(&mut rng, &r.w);
            r.input(code(a, p));
        } else {
            r.w.step();
        }
    }
    r
}

fn any(rng: &mut Rng, w: &World) -> (f32, f32) {
    let n = w.normal();
    (atan2(n.1, n.0) + (rng.f() * 2.0 - 1.0) * 1.4, rng.f())
}

/// The whole proof, sharing one table: routes, dead ends, pacing.
#[test]
fn every_place_leads_up_and_people_get_there() {
    let mut t = Table::build(60);
    let used: Vec<usize> = (0..t.nodes.len()).filter(|&i| t.used(i)).collect();
    assert!(used.len() > 2000);
    // Any fling from anywhere comes to rest again.
    for &i in &used {
        let row = &t.next[i * NX..(i + 1) * NX];
        assert!(row.iter().all(|&n| n != u32::MAX - 1), "endless flight from {:?}", (t.nodes[i].x, t.nodes[i].y));
    }
    t.solve(false);
    for &i in &used {
        assert!(t.v[i] < INF * 0.5, "no way up from {:?}", (t.nodes[i].x, t.nodes[i].y));
    }
    // Even with a shaky hand the expected time is finite from everywhere.
    t.solve(true);
    for &i in &used {
        assert!(t.v[i] < 1e5, "too hard from {:?}: {}", (t.nodes[i].x, t.nodes[i].y), t.v[i]);
    }
    let med = |think, rush, shake, n: u64| {
        let mut big = vec![];
        let mut v: Vec<f32> = (0..n)
            .map(|s| {
                let o = play(&t, &mut Rng(31 + s * 97), think, rush, shake, 7200 * 150);
                assert!(o.w.done, "never finished, reached {}", o.w.peak);
                assert_eq!(o.at.len(), SECTIONS);
                big.extend(o.big);
                o.w.tick as f32 / 7200.0
            })
            .collect();
        v.sort_by(f32::total_cmp);
        println!("{v:.1?} min; falls over 30 m: {big:.0?}");
        v[v.len() / 2]
    };
    let (expert, newcomer, weak) = (med(0.45, 0.45, (0.02, 0.02), 9), med(2.2, 0.8, (0.14, 0.05), 15), med(2.5, 0.8, (0.18, 0.08), 7));
    println!("median minutes: expert {expert:.1}, newcomer {newcomer:.1}, weak {weak:.1}");
    assert!((1.5..3.5).contains(&expert) && (10.0..35.0).contains(&newcomer) && weak < 90.0);
}

#[test]
fn luck_and_laziness_do_not_climb() {
    let mut top = [0.0f32; 3];
    for s in 0..8 {
        top[0] = top[0].max(random_run(s, 60, any).w.peak);
        top[1] = top[1].max(random_run(s, 60, |r, _| (1.571 + r.g() * 0.35, 1.0)).w.peak);
        top[2] = top[2].max(random_run(s, 60, |r, w| (if w.x < 6.0 { 1.05 } else { 2.09 } + r.g() * 0.05, 1.0)).w.peak);
    }
    println!("best of 8 hours each: random {:.0} m, always up {:.0} m, always to the other side {:.0} m", top[0], top[1], top[2]);
    assert!(top.iter().all(|&t| t < 120.0), "{top:?}");
}

#[test]
fn runs_replay_exactly_and_damage_is_refused() {
    for s in 0..6 {
        let r = random_run(s, 6, |g, w| if g.f() < 0.5 { any(g, w) } else { (1.2, 0.9) });
        let b = r.encode();
        let d = Run::decode(&b, MAX_TICKS).unwrap();
        let mut w = r.w;
        w.ev = 0;
        assert_eq!(format!("{w:?}"), format!("{:?}", d.w));
        assert_eq!(d.log, r.log);
        assert!(Run::decode(&b, 100).is_none());
        let mut g = Rng(s + 5);
        for _ in 0..400 {
            let mut c = b.clone();
            let i = (g.f() * c.len() as f32) as usize;
            c[i] ^= 1 << (g.f() * 8.0) as u8;
            let _ = Run::decode(&c, MAX_TICKS); // must not panic; a 16-bit sum may rarely collide
            assert!(Run::parse(&b[..i], MAX_TICKS).is_none() || i == b.len());
        }
    }
    assert!(Run::decode(&[], 1).is_none());
}

#[test]
fn time_may_come_in_any_portions() {
    let mut a = World::new();
    let mut b = World::new();
    let mut g = Rng(3);
    for _ in 0..300 {
        let (x, p) = any(&mut g, &a);
        assert_eq!(a.fling(x, p), b.fling(x, p));
        for _ in 0..700 {
            a.step();
        }
        let mut left = 700;
        while left > 0 {
            let n = (1 + (g.f() * 40.0) as u32).min(left);
            b.advance(n);
            left -= n;
        }
        a.ev = 0;
        b.ev = 0;
        assert_eq!((a.x.to_bits(), a.y.to_bits(), a.tick, a.falls), (b.x.to_bits(), b.y.to_bits(), b.tick, b.falls));
    }
}

#[test]
fn calm_mode_keeps_every_floor() {
    let mut t = 0;
    for s in 0..4 {
        let mut g = Rng(s + 90);
        let mut w = World::new();
        let b = level().base[4];
        w.place(b, 2, 3.0);
        w.calm = true;
        w.cp = 4;
        while w.tick < 7200 * 10 {
            if w.stuck {
                w.advance(30);
                let (x, p) = any(&mut g, &w);
                w.fling(x, p);
            } else {
                w.step();
                t += (w.ev & ev::NET != 0) as u32;
            }
            assert!(w.y > 4.0 * 24.0 - 2.5, "{}", w.y);
        }
    }
    assert!(t > 0);
}

/// A shelf top, a glazed wall and so on must never be blamed for not holding.
#[test]
fn a_miss_is_explained_truly() {
    let mut seen = [0; 6];
    for s in 0..6 {
        let mut g = Rng(s * 31 + 7);
        let mut w = World::new();
        for i in 0..20_000 {
            if w.stuck {
                w.place(level().base[i % 10], 2, 1.0 + g.f() * 6.0);
                let (a, p) = any(&mut g, &w);
                w.fling(a, p);
            }
            for _ in 0..30 {
                w.step();
                if w.ev & ev::BONK != 0 {
                    seen[w.miss as usize] += 1;
                }
            }
        }
    }
    println!("reasons {seen:?}");
    assert!(seen[0] == 0 && seen[1] > 0 && seen[2] > 0 && seen[3] > 0 && seen[5] > 0);
}
