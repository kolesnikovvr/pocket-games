//! The font is read back by code that knows nothing of the writer: ttf-parser for the file,
//! rustybuzz (a port of the HarfBuzz shaper) for the drink rules.

use rustybuzz::ttf_parser::{name_id, Face as Parsed, GlyphId, OutlineBuilder};
use rustybuzz::{shape, Face, UnicodeBuffer};
use steady_now::{build, characters, family, LEVELS, ROUNDS};

#[derive(Default)]
struct Count(usize);
impl OutlineBuilder for Count {
    fn move_to(&mut self, _: f32, _: f32) { self.0 += 1 }
    fn line_to(&mut self, _: f32, _: f32) { self.0 += 1 }
    fn quad_to(&mut self, _: f32, _: f32, _: f32, _: f32) { self.0 += 1 }
    fn curve_to(&mut self, _: f32, _: f32, _: f32, _: f32, _: f32, _: f32) { self.0 += 1 }
    fn close(&mut self) {}
}

/// Level of every letter after shaping, and the way it leans.
fn drink(font: &[u8], text: &str) -> Vec<(usize, usize)> {
    let face = Face::from_slice(font, 0).unwrap();
    let mut b = UnicodeBuffer::new();
    b.push_str(text);
    let cols = characters().len() + 1;
    shape(&face, &[], b)
        .glyph_infos()
        .iter()
        .map(|g| match (g.glyph_id as usize - 1) / cols {
            0 => (0, 0),
            s => ((s - 1) / 2 + 1, (s - 1) % 2),
        })
        .collect()
}

#[test]
fn every_glyph_reads_back() {
    for rounds in 0..ROUNDS.len() {
        let bytes = build(rounds);
        let f = Parsed::parse(&bytes, 0).unwrap();
        let levels = if rounds == 0 { 0 } else { LEVELS - ROUNDS[rounds].1 };
        let cols = characters().len() + 1;
        assert_eq!(f.number_of_glyphs() as usize, 1 + (1 + 2 * levels) * cols);
        for g in 0..f.number_of_glyphs() {
            let mut c = Count::default();
            let bb = f.outline_glyph(GlyphId(g), &mut c);
            let space = g > 0 && (g as usize - 1) % cols == 0;
            assert_eq!(bb.is_none(), space, "glyph {g}");
            assert!(f.glyph_hor_advance(GlyphId(g)).unwrap() > 60);
            if let Some(b) = bb {
                assert!(b.y_max < 1100 && b.y_min > -420, "round {rounds} glyph {g} {b:?} would be clipped");
            }
        }
        for c in characters().into_iter().chain([' ', '\u{a0}']) {
            assert!(f.glyph_index(c).is_some_and(|g| g.0 > 0), "{c}");
        }
        let fam = f.names().into_iter().find(|n| n.name_id == name_id::FAMILY).unwrap();
        assert_eq!(fam.to_string().unwrap(), family(rounds));
        assert!(bytes.len() < 900_000, "{}", bytes.len());
    }
}

#[test]
fn the_whole_line_gets_drunker_and_never_sobers_up() {
    let text: String = "I am perfectly fine, officer 24/7! ".repeat(60);
    for rounds in 1..ROUNDS.len() {
        let (every, start) = ROUNDS[rounds];
        let got = drink(&build(rounds), &text);
        assert_eq!(got.len(), text.len());
        for (i, &(level, _)) in got.iter().enumerate() {
            assert_eq!(level, (i / every).min(LEVELS - start), "round {rounds}, letter {i}");
        }
        for w in got.windows(2) {
            assert!(w[0].0 == 0 || w[1].1 != w[0].1, "neighbours lean opposite ways");
        }
    }
}

#[test]
fn cyrillic_and_accents_drink_too_and_each_line_starts_sober() {
    let f = build(5);
    for t in ["Я совершенно трезв, товарищ", "Żółć, à bientôt — über Ærø"] {
        assert_eq!(drink(&f, t).last().unwrap().0, LEVELS);
        assert_eq!(drink(&f, t)[0].0, 0);
    }
}

#[test]
fn builds_repeat_byte_for_byte() {
    assert!(build(4) == build(4));
}

#[test]
fn checksums_hold() {
    let b = build(3);
    let sum = b.chunks(4).fold(0u32, |a, c| a.wrapping_add(u32::from_be_bytes(c.try_into().unwrap())));
    assert_eq!(sum, 0xB1B0_AFBA);
}
