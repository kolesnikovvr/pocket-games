//! Writes the TrueType file: glyphs for every level of drink and the rules that pass the drink along.

use crate::pen::{characters, outline, Outline, LEVELS};

/// What each number of rounds does: (letters per level, level of the first letter).
/// Round 0 is a plain font without any rules.
pub const ROUNDS: [(usize, usize); 7] = [(0, 0), (12, 0), (8, 0), (5, 0), (3, 0), (2, 0), (2, 3)];

pub const UPM: u16 = 1000;
const ASCENT: i16 = 980;
const DESCENT: i16 = -300;
const VERSION: &str = "Version 1.001";

#[derive(Default)]
struct W(Vec<u8>);
impl W {
    fn u8(&mut self, v: u8) { self.0.push(v) }
    fn u16(&mut self, v: usize) { self.0.extend(u16::try_from(v).expect("fits 16 bits").to_be_bytes()) }
    fn i16(&mut self, v: i16) { self.0.extend(v.to_be_bytes()) }
    fn u32(&mut self, v: usize) { self.0.extend((v as u32).to_be_bytes()) }
    fn tag(&mut self, t: &str) { self.0.extend(t.as_bytes()) }
    fn put(&mut self, b: &[u8]) { self.0.extend(b) }
    fn len(&self) -> usize { self.0.len() }
    /// Writes the current position, counted from `base`, into the 16-bit slot at `slot`.
    fn here(&mut self, slot: usize, base: usize) {
        let v = u16::try_from(self.len() - base).expect("offset fits").to_be_bytes();
        self.0[slot..slot + 2].copy_from_slice(&v);
    }
    fn slot(&mut self) -> usize { self.u16(0); self.len() - 2 }
}

/// The level and lean of every state after sober: 1A 1B 2A 2B ...
fn state(level: usize, alt: usize) -> usize {
    if level == 0 { 0 } else { 1 + (level - 1) * 2 + alt }
}
fn states(levels: usize) -> usize { 1 + levels * 2 }

pub fn family(rounds: usize) -> String {
    if rounds == 0 { "Steady Now Sober".into() } else { format!("Steady Now {rounds}") }
}

/// Builds the whole font file.
pub fn build(rounds: usize) -> Vec<u8> {
    let rounds = rounds.min(ROUNDS.len() - 1);
    let (every, start) = ROUNDS[rounds];
    let chars = characters();
    let levels = if rounds == 0 { 0 } else { LEVELS - start };
    let rows = states(levels);
    let cols = chars.len() + 1; // the space comes first

    // glyph 0 is the empty box, then one full alphabet per state
    let mut glyphs: Vec<Outline> = vec![outline('□', 0, 0).unwrap_or_else(missing)];
    for s in 0..rows {
        let (level, alt) = if s == 0 { (0, 0) } else { ((s - 1) / 2 + 1, (s - 1) % 2) };
        let level_drawn = level + start;
        let wide = [270, 280, 260, 300, 250, 330, 270, 350][level_drawn];
        glyphs.push(Outline { contours: vec![], advance: wide });
        for &c in &chars {
            glyphs.push(outline(c, level_drawn, alt).expect("drawn"));
        }
    }

    let (glyf, loca, bounds, max) = glyf(&glyphs);
    let mut tables: Vec<(&str, Vec<u8>)> = vec![
        ("DSIG", vec![0, 0, 0, 1, 0, 0, 0, 0]), // empty signature: old Office wants the table
        ("OS/2", os2(&glyphs, cols, &chars)),
        ("cmap", cmap(&chars)),
        ("gasp", vec![0, 1, 0, 1, 0xFF, 0xFF, 0, 0x0F]),
        ("glyf", glyf),
        ("head", head(bounds)),
        ("hhea", hhea(&glyphs, bounds)),
        ("hmtx", hmtx(&glyphs)),
        ("loca", loca),
        ("maxp", maxp(glyphs.len(), max)),
        ("name", name(rounds)),
        ("post", post()),
    ];
    if rounds > 0 {
        tables.push(("GSUB", gsub(cols, every, levels)));
    }
    tables.sort_by_key(|t| t.0);
    assemble(&tables)
}

fn missing() -> Outline {
    use crate::pen::Pt;
    let p = |x, y| Pt { x, y, on: true };
    Outline {
        contours: vec![
            vec![p(60, 0), p(60, 700), p(440, 700), p(440, 0)],
            vec![p(120, 60), p(380, 60), p(380, 640), p(120, 640)],
        ],
        advance: 500,
    }
}

type Bounds = (i16, i16, i16, i16);

fn bounds_of(o: &Outline) -> Bounds {
    let mut b = (i16::MAX, i16::MAX, i16::MIN, i16::MIN);
    for p in o.contours.iter().flatten() {
        b = (b.0.min(p.x), b.1.min(p.y), b.2.max(p.x), b.3.max(p.y));
    }
    if b.0 == i16::MAX { (0, 0, 0, 0) } else { b }
}

fn glyf(glyphs: &[Outline]) -> (Vec<u8>, Vec<u8>, Bounds, (usize, usize)) {
    let (mut g, mut loca) = (W::default(), W::default());
    let mut all = (0, 0, 0, 0);
    let mut max = (0, 0);
    for o in glyphs {
        loca.u32(g.len());
        if o.contours.is_empty() {
            continue;
        }
        let b = bounds_of(o);
        all = (all.0.min(b.0), all.1.min(b.1), all.2.max(b.2), all.3.max(b.3));
        g.i16(o.contours.len() as i16);
        for v in [b.0, b.1, b.2, b.3] { g.i16(v) }
        let mut end = 0;
        for c in &o.contours {
            end += c.len();
            g.u16(end - 1);
        }
        max = (max.0.max(end), max.1.max(o.contours.len()));
        g.u16(0); // no instructions
        let (mut flags, mut xs, mut ys) = (Vec::new(), W::default(), W::default());
        let (mut px, mut py) = (0i16, 0i16);
        for p in o.contours.iter().flatten() {
            let mut f = p.on as u8;
            f |= coordinate(p.x - px, 0x02, 0x10, &mut xs);
            f |= coordinate(p.y - py, 0x04, 0x20, &mut ys);
            (px, py) = (p.x, p.y);
            flags.push(f);
        }
        flags[0] |= 0x40; // strokes overlap
        let mut i = 0;
        while i < flags.len() {
            let mut n = 1;
            while i + n < flags.len() && flags[i + n] == flags[i] && n < 256 { n += 1 }
            if n > 2 {
                g.u8(flags[i] | 8);
                g.u8((n - 1) as u8);
            } else {
                for _ in 0..n { g.u8(flags[i]) }
            }
            i += n;
        }
        g.put(&xs.0);
        g.put(&ys.0);
        while g.len() % 4 != 0 { g.u8(0) }
    }
    loca.u32(g.len());
    (g.0, loca.0, all, max)
}

fn coordinate(d: i16, short: u8, same: u8, out: &mut W) -> u8 {
    match d {
        0 => same,
        1..=255 => { out.u8(d as u8); short | same }
        -255..=-1 => { out.u8(-d as u8); short }
        _ => { out.i16(d); 0 }
    }
}

fn head(b: Bounds) -> Vec<u8> {
    let mut w = W::default();
    w.u32(0x0001_0000);
    w.u32(0x0001_0042); // 1.001
    w.u32(0); // checksum, filled in at the end
    w.u32(0x5F0F_3CF5);
    w.u16(0b1011);
    w.u16(UPM as usize);
    for _ in 0..2 { w.u32(0); w.u32(3_880_915_200) } // 2026-12-24, fixed so that builds repeat
    for v in [b.0, b.1, b.2, b.3] { w.i16(v) }
    w.u16(0);
    w.u16(9);
    w.i16(2);
    w.i16(1); // long loca
    w.i16(0);
    w.0
}

fn hhea(g: &[Outline], b: Bounds) -> Vec<u8> {
    let mut w = W::default();
    w.u32(0x0001_0000);
    w.i16(ASCENT);
    w.i16(DESCENT);
    w.i16(0);
    w.u16(g.iter().map(|o| o.advance).max().unwrap() as usize);
    let right = g.iter().filter(|o| !o.contours.is_empty()).map(|o| o.advance as i16 - bounds_of(o).2);
    w.i16(b.0);
    w.i16(right.min().unwrap());
    w.i16(b.2);
    w.i16(1);
    for _ in 0..7 { w.i16(0) }
    w.u16(g.len());
    w.0
}

fn hmtx(g: &[Outline]) -> Vec<u8> {
    let mut w = W::default();
    for o in g {
        w.u16(o.advance as usize);
        w.i16(bounds_of(o).0);
    }
    w.0
}

fn maxp(n: usize, max: (usize, usize)) -> Vec<u8> {
    let mut w = W::default();
    w.u32(0x0001_0000);
    w.u16(n);
    w.u16(max.0);
    w.u16(max.1);
    w.u16(0);
    w.u16(0);
    w.u16(2);
    for _ in 0..8 { w.u16(0) }
    w.0
}

fn post() -> Vec<u8> {
    let mut w = W::default();
    w.u32(0x0003_0000);
    w.u32(0);
    w.i16(-110);
    w.i16(74);
    for _ in 0..5 { w.u32(0) }
    w.0
}

fn os2(g: &[Outline], cols: usize, chars: &[char]) -> Vec<u8> {
    let mut w = W::default();
    let sober = &g[1..=cols];
    let mean = sober.iter().map(|o| o.advance as usize).sum::<usize>() / cols;
    w.u16(4);
    w.u16(mean);
    w.u16(400);
    w.u16(5);
    w.u16(0); // may be embedded and installed freely
    for v in [650, 600, 0, 75, 650, 600, 0, 350, 74, 300, 0] { w.i16(v) }
    w.put(&[0; 10]);
    w.u32(0b1 | 1 << 1 | 1 << 2 | 1 << 9); // Latin, Cyrillic
    for _ in 0..3 { w.u32(0) }
    w.tag("STDY");
    w.u16(0xC0); // regular; line height comes from the typographic metrics
    w.u16(0x20);
    w.u16(*chars.last().unwrap() as usize);
    w.i16(ASCENT);
    w.i16(DESCENT);
    w.i16(0);
    w.u16(1100);
    w.u16(420);
    w.u32(0b1 | 1 << 1 | 1 << 2 | 1 << 4); // Windows 1252, 1250, 1251, 1254
    w.u32(0);
    w.i16(530);
    w.i16(720);
    w.u16(0);
    w.u16(0x20);
    w.u16(33);
    w.0
}

fn cmap(chars: &[char]) -> Vec<u8> {
    // space and the no-break space share a glyph
    let mut map: Vec<(usize, usize)> = vec![(0x20, 1), (0xA0, 1)];
    map.extend(chars.iter().enumerate().map(|(i, &c)| (c as usize, i + 2)));
    map.sort_unstable();
    let mut runs: Vec<(usize, usize, usize)> = Vec::new();
    for (c, g) in map {
        match runs.last_mut() {
            Some(r) if r.1 + 1 == c && r.2 + (c - r.0) == g => r.1 = c,
            _ => runs.push((c, c, g)),
        }
    }
    runs.push((0xFFFF, 0xFFFF, 0));
    let n = runs.len();
    let mut t = W::default();
    t.u16(4);
    t.u16(16 + 8 * n);
    t.u16(0);
    t.u16(n * 2);
    let log = n.ilog2() as usize;
    t.u16(2 << log);
    t.u16(log);
    t.u16(n * 2 - (2 << log));
    for r in &runs { t.u16(r.1) }
    t.u16(0);
    for r in &runs { t.u16(r.0) }
    for r in &runs { t.u16((r.2 + 0x10000 - r.0) & 0xFFFF) }
    for _ in &runs { t.u16(0) }
    let mut w = W::default();
    w.u16(0);
    w.u16(2);
    for p in [0, 3] {
        w.u16(p);
        w.u16(if p == 0 { 3 } else { 1 });
        w.u32(20);
    }
    w.put(&t.0);
    w.0
}

fn name(rounds: usize) -> Vec<u8> {
    let fam = family(rounds);
    let ps = fam.replace(' ', "") + "-Regular";
    let items: [(usize, String); 10] = [
        (0, "Copyright 2026 The Steady Now Project Authors".into()),
        (1, fam.clone()),
        (2, "Regular".into()),
        (3, format!("1.001;STDY;{ps}")),
        (4, fam),
        (5, VERSION.into()),
        (6, ps),
        (10, "The further along the line you type, the drunker the letters. Drawn in code by AI agents (Claude).".into()),
        (13, "This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is available with a FAQ at: https://openfontlicense.org".into()),
        (14, "https://openfontlicense.org".into()),
    ];
    let (mut w, mut text) = (W::default(), W::default());
    w.u16(0);
    w.u16(items.len());
    w.u16(6 + 12 * items.len());
    for (id, s) in &items {
        let bytes: Vec<u8> = s.encode_utf16().flat_map(u16::to_be_bytes).collect();
        for v in [3, 1, 0x409, *id, bytes.len(), text.len()] { w.u16(v) }
        text.put(&bytes);
    }
    w.put(&text.0);
    w.0
}

/// The drink rules.
///
/// One chaining lookup runs over the text from the first letter to the last. It only touches sober
/// letters and looks at what the letters before them have already become:
/// `every` letters in a row at one level mean that the next one goes a level up,
/// otherwise the next one stays at the level of its neighbour and leans the other way.
/// Nothing before the letter means that nothing happens: a new line starts sober.
fn gsub(cols: usize, every: usize, levels: usize) -> Vec<u8> {
    let mut w = W::default();
    w.u32(0x0001_0000);
    let (s, f, l) = (w.slot(), w.slot(), w.slot());

    w.here(s, 0);
    let base = w.len();
    let scripts = ["DFLT", "cyrl", "latn"];
    w.u16(scripts.len());
    let slots: Vec<usize> = scripts.iter().map(|t| { w.tag(t); w.slot() }).collect();
    for s in slots { w.here(s, base) }
    w.u16(4); // default language system follows
    w.u16(0);
    w.u16(0);
    w.u16(0xFFFF);
    w.u16(2);
    w.u16(0);
    w.u16(1);

    // The same lookup under two names: some programs leave `calt` off until asked.
    w.here(f, 0);
    let base = w.len();
    w.u16(2);
    let slots: Vec<usize> = ["calt", "ccmp"].iter().map(|t| { w.tag(t); w.slot() }).collect();
    for s in slots { w.here(s, base) }
    w.u16(0);
    w.u16(1);
    w.u16(0);

    w.here(l, 0);
    let base = w.len();
    let n = states(levels);
    w.u16(n); // lookup 0 is the chain, lookup s turns a sober letter into state s
    let slots: Vec<usize> = (0..n).map(|_| w.slot()).collect();
    for (i, slot) in slots.into_iter().enumerate() {
        w.here(slot, base);
        w.u16(if i == 0 { 6 } else { 1 });
        w.u16(0);
        w.u16(1);
        w.u16(8);
        if i == 0 {
            chain(&mut w, cols, every, levels);
        } else {
            let at = w.len();
            w.u16(1);
            let c = w.slot();
            w.u16(i * cols);
            w.here(c, at);
            coverage(&mut w, cols);
        }
    }
    w.0
}

fn coverage(w: &mut W, cols: usize) {
    for v in [2, 1, 1, cols, 0] { w.u16(v) }
}

fn chain(w: &mut W, cols: usize, every: usize, levels: usize) {
    let mut rules: Vec<(Vec<usize>, usize)> = Vec::new(); // (what stands before, nearest first; new state)
    rules.push((vec![0; every], state(1, 0)));
    let mut alt = 0; // the way the first letter of this level leans
    for level in 1..=levels {
        if level < levels {
            let last = (alt + every - 1) % 2;
            let before = (0..every).map(|i| state(level, (last + i) % 2)).collect();
            alt = 1 - last;
            rules.push((before, state(level + 1, alt)));
        }
        rules.push((vec![state(level, 0)], state(level, 1)));
        rules.push((vec![state(level, 1)], state(level, 0)));
    }

    let base = w.len();
    w.u16(2);
    let (cov, back, input, ahead) = (w.slot(), w.slot(), w.slot(), w.slot());
    w.u16(2);
    w.u16(0);
    let set = w.slot();
    w.here(cov, base);
    coverage(w, cols);
    w.here(back, base);
    w.u16(2);
    w.u16(states(levels));
    for s in 0..states(levels) {
        for v in [1 + s * cols, (s + 1) * cols, s + 1] { w.u16(v) }
    }
    w.here(input, base);
    for v in [2, 1, 1, cols, 1] { w.u16(v) }
    w.here(ahead, base);
    for v in [2, 0] { w.u16(v) }
    w.here(set, base);
    let base = w.len();
    w.u16(rules.len());
    let slots: Vec<usize> = rules.iter().map(|_| w.slot()).collect();
    for ((before, to), slot) in rules.iter().zip(slots) {
        w.here(slot, base);
        w.u16(before.len());
        for s in before { w.u16(s + 1) }
        for v in [1, 0, 1, 0, *to] { w.u16(v) }
    }
}

fn checksum(b: &[u8]) -> u32 {
    b.chunks(4).fold(0u32, |a, c| {
        let mut v = [0; 4];
        v[..c.len()].copy_from_slice(c);
        a.wrapping_add(u32::from_be_bytes(v))
    })
}

fn assemble(tables: &[(&str, Vec<u8>)]) -> Vec<u8> {
    let n = tables.len();
    let log = n.ilog2() as usize;
    let mut w = W::default();
    w.u32(0x0001_0000);
    w.u16(n);
    w.u16(16 << log);
    w.u16(log);
    w.u16(n * 16 - (16 << log));
    let mut at = 12 + 16 * n;
    let mut head = 0;
    for (tag, b) in tables {
        w.tag(tag);
        w.u32(checksum(b) as usize);
        w.u32(at);
        w.u32(b.len());
        if *tag == "head" { head = at }
        at += b.len().next_multiple_of(4);
    }
    for (_, b) in tables {
        w.put(b);
        while w.len() % 4 != 0 { w.u8(0) }
    }
    let sum = 0xB1B0_AFBAu32.wrapping_sub(checksum(&w.0));
    w.0[head + 8..head + 12].copy_from_slice(&sum.to_be_bytes());
    w.0
}
