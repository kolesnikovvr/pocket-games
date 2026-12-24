//! mkfont IN.ttf OUT.ttf "New name" - cuts a font down to the characters the calendar can print.
use pocket_year::font::Font;
use std::collections::BTreeSet;
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let f = Font::parse(std::fs::read(&a[1]).unwrap()).expect("not a TrueType font");
    let r = [(0x20, 0x7e), (0xa0, 0x17f), (0x192, 0x192), (0x1a0, 0x1a1), (0x1af, 0x1b0), (0x1cd, 0x1dc), (0x218, 0x21b), (0x2bb, 0x2bc),
        (0x2c6, 0x2dd), (0x300, 0x30c), (0x323, 0x328), (0x386, 0x3ce), (0x400, 0x4ff), (0x1e80, 0x1e85), (0x1e9e, 0x1e9e),
        (0x1ea0, 0x1ef9), (0x2010, 0x2026), (0x2030, 0x203a), (0x20ac, 0x20ac), (0x2116, 0x2116), (0x2122, 0x2122), (0x2190, 0x2193),
        (0x2605, 0x2605), (0x2640, 0x2642), (0x2665, 0x2665)];
    let chars: BTreeSet<char> = r.iter().flat_map(|&(x, y)| x..=y).filter_map(char::from_u32).collect();
    let (out, order) = f.subset(&chars, &a[3]);
    println!("{} -> {} glyphs, {} bytes", a[1].rsplit(['/', '\\']).next().unwrap(), order.len(), out.len());
    std::fs::write(&a[2], out).unwrap();
}
