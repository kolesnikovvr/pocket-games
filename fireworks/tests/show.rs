#![allow(clippy::field_reassign_with_default)]
use skyful::codec::*;
use skyful::sky::*;
use skyful::{ready, Rng};

const BASE: usize = "https://kolesnikovvr.github.io/pocket-games/fireworks/#".len();

fn full(msg: &str, from: &str) -> Show {
    let mut r = Rng::new(3);
    let mut t = 0;
    let events = (0..MAX_EVENTS)
        .map(|_| {
            t += (r.f() * 64.0) as u16;
            Event { t, shell: (r.f() * 8.0) as u16, color: (r.f() * 8.0) as u16, x: (r.f() * 128.0) as u16, y: (r.f() * 64.0) as u16 }
        })
        .collect();
    let mut s = Show { kind: 0, seed: 200, year: 2027, from: from.into(), msg: msg.into(), events };
    s.tidy();
    s
}

#[test]
fn links_survive_and_stay_short() {
    for (msg, from) in [
        ("Happy New Year 2027", "Anna"),
        ("С Новым годом, мама! Скоро приеду", "Серёжа"),
        ("Chúc mừng năm mới! Sức khỏe dồi dào nhé", "Tuấn Kiệt"),
        ("新年快乐 🎆", "小明"),
        ("С Новым годом!", "Бабушка и дедушка"),
        ("", ""),
    ] {
        let s = full(msg, from);
        let code = encode(&s);
        assert_eq!(decode(&code).unwrap(), s, "{msg}");
        assert!(code.bytes().all(|c| c.is_ascii_alphanumeric()));
        println!("{} characters: {msg}", BASE + code.len());
    }
    let worst = encode(&full(&"新".repeat(200), &"年".repeat(90)));
    println!("worst case {}", BASE + worst.len());
    assert!(BASE + worst.len() < 600 && worst.len() < MAX_CODE);
}

#[test]
fn links_made_before_names_grew_still_open() {
    let s = decode("8LSqGssB8lCM7HKSuh3Qihjx0rHqDYxHA8oM7Qao8HFNG1FE4blM94UaquSwXQfAI").unwrap();
    assert_eq!((s.kind, s.seed, s.from.as_str(), s.msg.as_str()), (2, 5, "Аня", "С Новым годом, мама!"));
}

#[test]
fn letters_in_the_sky_follow_a_turned_screen() {
    let mut sky = Sky::default();
    let wide = |n: usize, w: f32| (0..n).map(|i| [(i as f32 / n as f32 - 0.5) * w, 0.6, 1.0, 0.8, 0.5]).collect::<Vec<_>>();
    sky.text_in = wide(1500, 1.6);
    sky.write(0.0, 0.66, 6.0, false);
    (0..180).for_each(|_| sky.step());
    for (n, w) in [(2400, 0.6), (900, 1.6)] {
        sky.text_in = wide(n, w);
        sky.refit();
        (0..60).for_each(|_| sky.step());
        sky.draw();
        assert!(sky.count() >= n);
        assert!(sky.verts.iter().all(|v| v.x.abs() < w / 2.0 + 0.02));
    }
}

#[test]
fn damaged_links_never_pass() {
    let code = encode(&full("С Новым годом", "Аня"));
    for cut in 1..code.len() {
        assert!(decode(&code[..cut]).is_err(), "cut at {cut}");
    }
    let (mut r, mut passed) = (Rng::new(9), 0);
    for _ in 0..3000 {
        let mut b = code.clone().into_bytes();
        for _ in 0..1 + r.next() % 3 {
            let i = r.next() as usize % b.len();
            b[i] = b"09AZaz%_-<"[r.next() as usize % 10];
        }
        let s = String::from_utf8(b).unwrap();
        passed += (s != code && decode(&s).is_ok()) as u32;
    }
    assert!(passed <= 2, "{passed} altered links accepted"); // 16-bit checksum
    assert_eq!(decode(""), Err(Bad::Empty));
    assert_eq!(decode("#"), Err(Bad::Empty));
    for junk in ["<script>", "#%00%ff", "а", "0", "zzzzzzzzzzzzzzzzzzzzzz", &"z".repeat(100_000)] {
        assert_eq!(decode(junk), Err(Bad::Damaged), "{junk:.20}");
    }
    // punctuation that a messenger glued on is ignored
    assert!(decode(&format!("#{code}).")).is_ok());
}

#[test]
fn text_is_plain_and_bounded() {
    assert_eq!(clean("  a\n\tb\u{202E}c\u{200B}\0 ", 40, 140), "a bc");
    assert_eq!(clean(&format!("a{}", "\u{301}".repeat(50)), 40, 140), "a\u{301}\u{301}");
    assert_eq!(clean("Chúc mừng", 40, 140), "Chúc mừng");
    assert_eq!(clean("👨‍👩‍👧", 40, 140), "👨‍👩‍👧");
    assert!(clean(&"新".repeat(99), 60, 140).len() <= 140);
}

#[test]
fn undo_leaves_no_long_gap() {
    let mut s = full("", "");
    s.events.drain(5..50);
    s.tidy();
    assert_eq!(s.events[0].t, 0);
    assert!(s.events.windows(2).all(|w| w[1].t >= w[0].t && w[1].t - w[0].t <= MAX_GAP));
}

fn run(show: Show, aspect: f32, letters: usize) -> (u64, f32, usize, usize, f32) {
    let mut sky = Sky::default();
    sky.aspect = aspect;
    sky.show = show;
    sky.text_in = (0..letters).map(|i| [(i % 60) as f32 * 0.01 - 0.3, 0.6, 1.0, 0.8, 0.5]).collect();
    sky.start();
    let (mut hash, mut t, mut most, mut verts, mut dark, mut darkest) = (0u64, 0.0, 0, 0, 0.0, 0.0f32);
    while sky.phase != Phase::Done {
        sky.step();
        sky.draw();
        t += DT;
        assert!(t < 200.0, "the show never ends");
        most = most.max(sky.count());
        verts = verts.max(sky.verts.len());
        dark = if sky.count() < 40 { dark + DT } else { 0.0 };
        darkest = darkest.max(dark);
        for v in &sky.verts {
            assert!(v.x.is_finite() && v.y.is_finite() && v.size > 0.0);
            hash = hash.wrapping_mul(31).wrapping_add((v.x.to_bits() ^ v.y.to_bits() ^ v.rgba) as u64);
        }
        sky.sounds.clear();
    }
    (hash, t, most, verts, darkest)
}

#[test]
fn ready_made_shows_are_paced_and_repeatable() {
    for kind in 1..=3 {
        for seed in [0, 77, 255] {
            let ev = ready::events(kind, seed);
            let show = Show { kind, seed, msg: "x".into(), events: ev.clone(), ..Show::default() };
            let gap = ev.windows(2).map(|w| w[1].t - w[0].t).max().unwrap() as f32 / TICKS;
            let a = run(show.clone(), 0.7, 1200);
            assert_eq!(a.0, run(show.clone(), 0.7, 1200).0);
            println!("show {kind}/{seed}: {} shells, {:.1} s, longest gap {gap:.1} s, {} sparks, {} points, darkest {:.1} s", ev.len(), a.1, a.2, a.3, a.4);
            assert!(gap < 3.0 && (25.0..45.0).contains(&a.1) && a.2 > 3000);
            assert!(encode(&show).len() < 40);
        }
    }
}

#[test]
fn hand_made_and_empty_shows_end() {
    let a = run(full("x", ""), 2.1, 3000);
    println!("60 bursts by hand: {:.1} s, {} sparks, {} points", a.1, a.2, a.3);
    run(Show::default(), 0.5, 0);
    run(Show::default(), 0.5, 500);
}

#[test]
fn a_tap_lands_where_it_was_made() {
    for aspect in [0.5, 0.7, 1.0, 2.2] {
        let mut s = Sky::default();
        s.aspect = aspect;
        let (x, y) = (0.2 * aspect, 0.6);
        let (a, b) = s.unplace(x, y);
        let (x2, y2) = s.place(a, b);
        assert!((x - x2).abs() < 0.01 && (y - y2).abs() < 0.01);
    }
}
