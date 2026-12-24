use sealed::*;
use std::panic::{catch_unwind, AssertUnwindSafe};

// Published by the network: curl https://api.drand.sh/<CHAIN>/public/<round>
const R1000: &str = "b44679b9a59af2ec876b1a6b1ad52ea9b1615fc3982b19576350f93447cb1125e342b73a8dd2bacbe47e4b6b63ed5e39";
const R123: &str = "b75c69d0b72a5d906e854e808ba7e2accb1542ac355ae486d591aa9d43765482e26cd02df835d3546d23c4b13e0dfc92";
fn sig(s: &str) -> Vec<u8> {
    hex::decode(s).unwrap()
}
fn env(round: u64) -> Envelope {
    Envelope { round, kind: 2, from: "Аня & <b>Bo</b>".into() }
}
fn seal(text: &str) -> Letter {
    Letter::seal(env(1000), 20812, text).unwrap()
}

#[test]
fn the_date() {
    let new_year = 1_830_297_600; // 2028-01-01T00:00:00Z
    assert_eq!(round_at(new_year), 45_831_412);
    assert_eq!(time_of(45_831_412), new_year);
    assert_eq!(round_at(GENESIS), 1);
    assert_eq!(round_at(GENESIS + 1), 2);
    // seen live: round 35113959 was the latest at 2026-12-24T20:4x
    assert_eq!(time_of(35_113_959), 1_798_145_241);
}

#[test]
fn beacons() {
    assert!(beacon_is_genuine(1000, &sig(R1000)));
    assert!(beacon_is_genuine(123, &sig(R123)));
    assert!(!beacon_is_genuine(1001, &sig(R1000)));
    let mut bad = sig(R1000);
    bad[20] ^= 1;
    assert!(!beacon_is_genuine(1000, &bad));
    assert!(!beacon_is_genuine(1000, &[0; 48]));
    let mut infinity = [0; 48];
    infinity[0] = 0xc0;
    assert!(!beacon_is_genuine(1000, &infinity));
}

#[test]
fn round_trip() {
    let long = "Прогноз на 2028: 🎉 <script>alert(1)</script>\n".repeat(200);
    for text in ["", "x", "Dear me,\n\nhello\0 \u{202e}", &long] {
        let l = seal(text);
        let code = l.code().unwrap();
        assert_eq!(code.len(), Letter::measure(&env(1000), text).unwrap());
        assert!(code.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_'));
        for tail in ["", ".", ")", "\u{a0}", "\">"] {
            assert_eq!(Letter::parse(&format!("{code}{tail}")).unwrap(), l);
        }
        let o = l.open(&sig(R1000)).unwrap();
        assert_eq!((o.text.as_str(), o.day, o.envelope_intact), (text, 20812, true));
    }
    assert_ne!(seal("same").code(), seal("same").code());
}

#[test]
fn wrong_key_and_too_early() {
    let l = Letter::seal(env(45_831_412), 0, "later").unwrap();
    assert_eq!(l.open(&sig(R1000)), Err(Fault::BadKey));
    assert_eq!(l.open(&[]), Err(Fault::BadKey));
}

#[test]
fn damaged_links() {
    let code = seal("hello").code().unwrap();
    for n in 0..code.len() {
        assert_eq!(Letter::parse(&code[..n]), Err(Fault::Cut), "cut at {n}");
        let mut c = code.clone().into_bytes();
        c[n] = if c[n] == b'A' { b'B' } else { b'A' };
        assert_eq!(Letter::parse(std::str::from_utf8(&c).unwrap()), Err(Fault::Cut), "changed at {n}");
    }
    assert_eq!(Letter::parse(&format!("2{}", &code[1..])), Err(Fault::Version));
    for s in ["", "E", "1E", "1", "1é", "1AAAAAAAAE", "about", "1====E"] {
        assert_eq!(Letter::parse(s), Err(Fault::Cut), "{s}");
    }
}

#[test]
fn forged_letters() {
    // Someone who rebuilds the checksum still cannot change a letter unnoticed.
    let l = seal("hello");
    let fails = |l: Letter| {
        let l = Letter::parse(&l.code().unwrap()).unwrap();
        // tlock panics on a mismatched key; the page turns that into the same message
        assert!(!matches!(catch_unwind(AssertUnwindSafe(|| l.open(&sig(R1000)))), Ok(Ok(_))));
    };
    for i in [0, 50, 95, 96, 111, 112, 127] {
        let mut x = l.clone();
        x.age.wrapped[i] ^= 1;
        fails(x);
    }
    let mut x = l.clone();
    x.age.mac[0] ^= 1;
    fails(x);
    let mut x = l.clone();
    x.age.nonce[0] ^= 1;
    fails(x);
    let mut x = l.clone();
    x.age.body[3] ^= 1;
    fails(x);
    let mut x = l.clone();
    x.age.body.pop();
    fails(x);
    let mut x = l;
    x.envelope.from = "Someone else".into();
    let o = x.open(&sig(R1000)).unwrap();
    assert!(!o.envelope_intact && o.text == "hello");
}

#[test]
fn limits() {
    let e = Envelope { round: 1000, kind: 0, from: "x".repeat(161) };
    assert_eq!(Letter::measure(&e, ""), Err(Fault::TooLong));
    assert_eq!(Letter::seal(Envelope { round: 1 << 39, kind: 0, from: String::new() }, 0, ""), Err(Fault::TooLong));
}

/// Files written by drand's tlock-js 0.9.0, see tests/interop.mjs.
#[test]
fn we_read_tlock_js() {
    use base64::{engine::general_purpose::{STANDARD, STANDARD_NO_PAD}, Engine};
    let all = include_str!("from-tlock-js.txt").replace('\r', "");
    let mut n = 0;
    for part in all.split_inclusive("-----END AGE ENCRYPTED FILE-----\n").filter(|p| p.contains("BEGIN")) {
        let mut lines = part.trim().lines();
        let round: u64 = lines.next().unwrap().parse().unwrap();
        let text = lines.next().unwrap().trim_matches('"').to_owned();
        let file = STANDARD.decode(lines.filter(|l| !l.starts_with('-')).collect::<String>()).unwrap();
        let at = file.windows(4).position(|w| w == b"\n---").unwrap();
        let head = std::str::from_utf8(&file[..at]).unwrap();
        let mut h = head.lines();
        assert_eq!(h.next(), Some("age-encryption.org/v1"));
        assert_eq!(h.next(), Some(format!("-> tlock {round} {CHAIN}").as_str()));
        let wrapped = STANDARD_NO_PAD.decode(h.collect::<String>()).unwrap().try_into().unwrap();
        let mac = STANDARD_NO_PAD.decode(&file[at + 5..at + 48]).unwrap().try_into().unwrap();
        let rest = &file[at + 49..];
        let parts = AgeParts { wrapped, mac, nonce: rest[..16].try_into().unwrap(), body: rest[16..].to_vec() };
        assert_eq!(parts.file(round), file, "same bytes as tlock-js");
        let key = sig(if round == 1000 { R1000 } else { R123 });
        assert_eq!(std::str::from_utf8(&parts.decrypt(round, &key).unwrap()).unwrap(), text);
        n += 1;
    }
    assert_eq!(n, 3);
}
