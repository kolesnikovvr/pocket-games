use std::collections::HashSet;
use your_half::codec::*;
use your_half::geom::*;
use your_half::house;
use your_half::prompts::*;
use your_half::rng::Rng;
use your_half::session::*;

/// 25 seconds of a shaky finger at 60 points a second: loops, zigzags, long lines, dots.
fn messy(s: &mut Session, r: &mut Rng, speed: f32) {
    let mut left = 25.0f32;
    while left > 0.0 {
        let secs = (0.25 + r.near(1.0).abs() * 1.6).min(left);
        let n = (secs * 60.0) as usize + 2;
        let kind = r.below(6);
        let (mut d, mut t) = (30.0 + r.below(700) as f32, 60.0 + r.below(900) as f32);
        let (mut a, bend) = (r.near(3.14), r.near(0.16));
        let v = speed * (0.5 + r.near(0.5).abs());
        let raw: Vec<P> = (0..n)
            .map(|i| {
                match kind {
                    0 | 1 => a += bend + r.near(0.12),
                    2 => a += 0.17,
                    3 => if i % 9 == 0 { a += 2.7 + r.near(0.3) },
                    4 => a += r.near(0.6),
                    _ => return (d + r.near(3.0), t + r.near(3.0)),
                }
                d += a.cos() * v / 60.0;
                t += a.sin() * v / 60.0;
                (d + r.near(4.0), t + r.near(4.0))
            })
            .collect();
        s.add(&raw, r.below(6) == 0);
        left -= secs + 0.22;
    }
}

#[test]
fn messy_links_stay_short_and_open_again() {
    for (name, speed) in [("careful", 500.0), ("normal", 1000.0), ("frantic", 2500.0)] {
        let (mut half, mut whole, mut cut) = (vec![], vec![], 0);
        for seed in 0..150 {
            let mut r = Rng::new(seed);
            let mut s = Session::new();
            s.blank(seed, 1);
            messy(&mut s, &mut r, speed);
            let (a, _) = s.link(false);
            assert!(a.bytes().all(|c| c.is_ascii_alphanumeric()));
            let mut full = s.doc.clone();
            full.halves[1 - full.first].clear();
            let mut b = Session::new();
            assert_eq!(b.open(a.as_bytes()), 1);
            assert_eq!(b.mine, 1 - s.mine);
            if b.doc.halves != full.halves { cut += 1 }
            messy(&mut b, &mut r, speed);
            let (w, loss) = b.link(true);
            assert_eq!(loss, Loss::None);
            let mut c = Session::new();
            assert_eq!(c.open(w.as_bytes()), 2);
            assert_eq!(c.doc.prompt, s.doc.prompt);
            half.push(a.len());
            whole.push(w.len());
        }
        half.sort();
        whole.sort();
        println!("{name}: half median {} max {}, whole median {} max {}, coarsened {cut}/150", half[75], half[149], whole[75], whole[149]);
        assert!(half[149] <= HALF_CHARS && whole[149] <= WHOLE_CHARS);
    }
}

#[test]
fn same_strokes_come_back() {
    for seed in 0..400 {
        let mut s = Session::new();
        s.house(seed);
        let mut d = s.doc.clone();
        d.halves[1 - d.first] = d.halves[d.first].clone();
        d.whole = true;
        assert_eq!(unpack(pack(&d, 3000).0.as_bytes()), Some(d));
    }
}

#[test]
fn damaged_links_do_not_open_or_crash() {
    let mut s = Session::new();
    s.house(5);
    let good = s.link(false).0;
    assert_eq!(s.open(good.as_bytes()), 1);
    let (mut r, mut opened) = (Rng::new(9), 0);
    for i in 0..20000 {
        let mut b = good.clone().into_bytes();
        match i % 4 {
            0 => b.truncate(r.below(b.len() as u32) as usize),
            1 => { let k = r.below(b.len() as u32) as usize; b[k] = b"ABCxyz019-_<%\0"[r.below(14) as usize]; }
            2 => b = (0..r.below(4000)).map(|_| b"ABCDEFGHabcdefgh012345-_"[r.below(24) as usize]).collect(),
            _ => { let k = r.below(b.len() as u32) as usize; let c = b[k]; b.insert(k, c); }
        }
        if b != good.as_bytes() && s.open(&b) != 0 { opened += 1 }
    }
    println!("damaged but accepted: {opened} of 20000");
    assert!(opened < 6);
    assert_eq!(s.open(b""), 0);
    assert_eq!(s.open(&vec![b'A'; 100000]), 0);
}

/// Random bytes behind a correct checksum: what someone who read the source could send.
#[test]
fn hostile_links_stay_inside_the_limits() {
    let mut r = Rng::new(4);
    let crc = |data: &[u8]| data.iter().fold(0x5A17u16, |c, b| (0..8).fold(c ^ (*b as u16) << 8, |c, _| if c & 0x8000 != 0 { c << 1 ^ 0x1021 } else { c << 1 }));
    let mut opened = 0;
    for _ in 0..60000 {
        let mut d: Vec<u8> = (0..1 + r.below(300)).map(|_| r.next() as u8).collect();
        d[0] = 0x20 | d[0] & 0x1F;
        if r.below(2) == 0 { d.iter_mut().skip(6).for_each(|b| *b &= 0x31) }
        let k = crc(&d);
        d.splice(0..0, k.to_be_bytes());
        let t = letters(&d).into_bytes();
        let mut s = Session::new();
        if s.open(&t) > 0 {
            opened += 1;
            for h in &s.doc.halves {
                assert!(h.len() <= MAX_STROKES && h.iter().map(|k| k.pts.len()).sum::<usize>() <= MAX_POINTS);
                let floats: usize = h.iter().map(|k| { let l = ink(k); assert!(l.iter().all(|p| p.0.is_finite() && p.1.is_finite() && p.2 > 0.0)); 2 + 3 * l.len() }).sum();
                assert!(floats < 1 << 19);
            }
            assert!(s.link(true).0.len() <= WHOLE_CHARS);
        }
    }
    println!("hostile and accepted as drawings: {opened} of 60000");
    assert!(opened > 0);
}

#[test]
fn cards_are_sound() {
    assert_eq!(cards(), 150);
    for lang in 0..LANGUAGES {
        let mut seen = HashSet::new();
        for i in 0..cards() as u32 {
            let p = Prompt::Card(i);
            assert!(!p.subject(lang).is_empty() && seen.insert(p.subject(lang)), "{lang} twice: {}", p.subject(lang));
            for h in 0..2 {
                let d = p.doing(h, 0, lang);
                assert!(d.chars().count() > 3 && d.chars().count() < 48 && !d.ends_with('.'), "{lang}: {d}");
            }
        }
        for axis in 0..2 { for who in 0..12 { for prop in 0..6 { for twist in 0..20 { for h in 0..2 {
            let p = Prompt::House { axis, who, prop, twist };
            assert!(p.subject(lang).len() > 2 && p.doing(h, 0, lang).len() > 3 && p.doing(h, 1, lang).len() > 3);
        } } } } }
    }
    let mut s = Session::new();
    let mut ids = HashSet::new();
    for n in 0..150 { s.blank(77, n); ids.insert(s.doc.prompt.fields()[1]); }
    assert_eq!(ids.len(), 150);
}

#[test]
fn the_games_own_halves_fit_the_paper() {
    let (mut most, mut texts, mut off) = (0, HashSet::new(), std::collections::BTreeSet::new());
    for axis in 0..2 { for who in 0..12 { for prop in 0..6 { for half in 0..2 { for seed in 0..5 {
        let h = house::draw(axis, who, prop, half, seed);
        assert_eq!(h, house::draw(axis, who, prop, half, seed));
        assert!(ends(&h).len() >= 2, "{axis} {who} {half}: no line reaches the fold");
        for k in &h { for p in &k.pts {
            if !(p.0 < MAX_D - 1 && p.1 > 1 && p.1 < MAX_S - 1) { off.insert(format!("axis {axis} who {who} prop {prop} half {half}")); }
        } }
        let d = Doc { prompt: Prompt::House { axis, who, prop, twist: 0 }, first: half, whole: false, halves: if half == 0 { [h, vec![]] } else { [vec![], h] } };
        most = most.max(pack(&d, 9999).0.len());
    } } } } }
    for day in 0..365 { let mut s = Session::new(); s.house(day); texts.insert(s.doc.prompt.fields()); }
    println!("largest house half {most} characters, {} different days in a year", texts.len());
    assert!(off.is_empty(), "off the paper: {off:#?}");
    assert!(most < 1450);
}

#[test]
fn tidying_flatters() {
    let mut r = Rng::new(1);
    let raw: Vec<P> = (0..70).map(|i| { let a = i as f32 / 66.0 * 6.283; (400.0 + 150.0 * a.cos() + r.near(9.0), 500.0 + 130.0 * a.sin() + r.near(9.0)) }).collect();
    let s = &tidy(&raw, false, &[])[0];
    assert!(s.closed);
    for (d, t, _) in ink(s) { let e = (((d - 400.0) / 150.0).powi(2) + ((t - 500.0) / 130.0).powi(2)).sqrt(); assert!((e - 1.0).abs() < 0.12, "{e}"); }
    // a line that stops short joins the friend's line, one that crosses the fold is cut there
    let s = &tidy(&(0..40).map(|i| (30.0 + i as f32 * 6.0, 300.0)).collect::<Vec<_>>(), false, &[320.0])[0];
    assert_eq!(s.pts[0], (0, 107));
    let s = tidy(&(0..60).map(|i| (100.0 - i as f32 * 6.0, 300.0)).collect::<Vec<_>>(), false, &[]);
    assert_eq!((s.len(), s[0].pts.last().unwrap().0), (1, 0));
    // corners survive
    let mut sq = vec![];
    for (a, b) in [((200., 200.), (400., 200.)), ((400., 200.), (400., 400.)), ((400., 400.), (200., 400.)), ((200., 400.), (200., 205.))] {
        for i in 0..20 { let t = i as f32 / 20.0; let (a, b): (P, P) = (a, b); sq.push((a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t)); }
    }
    let s = &tidy(&sq, false, &[])[0];
    assert!(s.closed && s.pts.windows(2).filter(|w| w[0] == w[1]).count() >= 3, "{s:?}");
    // junk input
    assert!(tidy(&[(f32::NAN, 1.0)], false, &[]).is_empty());
    assert!(tidy(&[], true, &[]).is_empty());
    assert_eq!(tidy(&[(5.0, 5.0)], true, &[]).len(), 1);
}

#[test]
fn a_very_full_sheet_says_what_it_lost_and_drafts_lose_nothing() {
    let mut s = Session::new();
    s.blank(1, 1);
    let mut r = Rng::new(3);
    for _ in 0..6 { messy(&mut s, &mut r, 2500.0) }
    let (t, loss) = s.link(false);
    println!("six times 25 seconds: {} strokes, {} characters, {loss:?}", s.strokes(s.mine).len(), t.len());
    assert!(t.len() <= HALF_CHARS && loss != Loss::None);
    let (d, mut b) = (s.draft(), Session::new());
    assert!(b.resume(d.as_bytes(), s.mine));
    assert_eq!(b.doc.halves, s.doc.halves);
    while b.undo() {}
    assert!(b.strokes(b.mine).is_empty());
}

#[test]
fn loose_ends_are_the_ones_that_meet_nothing() {
    let mut s = Session::new();
    s.blank(1, 1);
    assert_eq!(s.loose_ends(), [512.0]);
    let v = |d0: f32, at: f32| (0..40).map(|i| (d0 + i as f32 * 6.0, at)).collect::<Vec<_>>();
    s.add(&v(0.0, 300.0), false);
    s.add(&v(0.0, 700.0), false);
    s.pass();
    s.add(&v(10.0, 310.0), false);
    s.add(&v(10.0, 900.0), false);
    assert_eq!(s.loose_ends().iter().map(|x| x.round()).collect::<Vec<_>>(), [699.0, 900.0]);
}

/// A stroke that starts on the desk, crosses the paper and leaves over the fold is cut, not lost.
#[test]
fn odd_starting_places_work() {
    let raw: Vec<P> = (0..200).map(|i| (900.0 - i as f32 * 6.0, -60.0 + i as f32 * 5.0)).collect();
    let k = tidy(&raw, false, &[]);
    assert_eq!(k.len(), 1);
    assert!(k[0].pts[0].0 > 240 && k[0].pts.last().unwrap().0 == 0);
}
