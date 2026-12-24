//! Lays out the eight pages and places them on the sheet.
use crate::{cal::*, covers, draw::*, font::Font};

pub const SANS: usize = 0;
pub const BOLD: usize = 1;
pub const SERIF: usize = 2;
const INK: Rgb = 0x1c2433;
const GREY: Rgb = 0x6a7383;
const FAINT: Rgb = 0xc3c9d2;

#[derive(Clone, Debug, PartialEq)]
pub struct Entry { pub birthday: bool, pub d: u32, pub m: u32, pub y: Option<i32>, pub name: String }
#[derive(Clone, Debug, Default)]
pub struct Config {
    pub letter: bool, pub sunday: bool, pub leap_mar: bool, pub cover: usize, pub lang: usize,
    pub title: String, pub from: String, pub entries: Vec<Entry>,
}
pub struct Doc {
    pub w: f64, pub h: f64, pub pages: Vec<Page>, pub marks: Page,
    /// Entries refused for an impossible date, moved to the last page, and left out for lack of room.
    pub bad: Vec<usize>, pub moved: usize, pub dropped: Vec<usize>,
}

/// Column and row of a page on the printed side. The top row is upside down.
pub fn spot(page: usize) -> (usize, usize) { [(3, 1), (3, 0), (2, 0), (1, 0), (0, 0), (0, 1), (1, 1), (2, 1)][page - 1] }
/// [scale of both axes (1 or -1), dx, dy]: page millimetres to sheet millimetres.
pub fn place(page: usize, w: f64, h: f64) -> [f64; 3] {
    let (c, r) = spot(page);
    if r == 1 { [1., c as f64 * w, h] } else { [-1., (c + 1) as f64 * w, h] }
}

impl Entry {
    pub fn valid(&self) -> bool {
        (1..=12).contains(&self.m) && self.d >= 1 && self.d <= days(self.y.unwrap_or(2024), self.m) && self.y.map_or(true, |y| (1000..=YEAR).contains(&y))
    }
    /// Where the entry stands in the printed year.
    pub fn day(&self, leap_mar: bool) -> (u32, u32) {
        if (self.d, self.m) == (29, 2) && !leap(YEAR) { if leap_mar { (3, 1) } else { (2, 28) } } else { (self.m, self.d) }
    }
    fn label(&self, lang: &Lang) -> String {
        let mut x = vec![];
        if let Some(y) = self.y { if y < YEAR { x.push((YEAR - y).to_string()) } }
        if (self.d, self.m) == (29, 2) && !leap(YEAR) { x.push(lang.date(2, 29)) }
        if x.is_empty() { self.name.clone() } else { format!("{}\u{a0}({})", self.name, x.join(",\u{a0}")) }
    }
}

/// Breaks text into lines no wider than `w`. A single word that is too wide is cut where it has to be.
pub fn wrap(f: &Font, s: &str, size: f64, w: f64) -> Vec<String> {
    let mut out = vec![];
    let mut cur = String::new();
    for word in s.split(' ').filter(|x| !x.is_empty()) {
        let joined = if cur.is_empty() { word.to_string() } else { format!("{cur} {word}") };
        if f.width(&joined, size) <= w { cur = joined; continue }
        if !cur.is_empty() { out.push(std::mem::take(&mut cur)) }
        for c in word.chars() {
            cur.push(c);
            if f.width(&cur, size) > w && cur.chars().count() > 1 { cur.pop(); out.push(std::mem::replace(&mut cur, c.to_string())) }
        }
    }
    if !cur.is_empty() { out.push(cur) }
    out
}

pub fn text(p: &mut Page, x: f64, y: f64, size: f64, font: usize, color: Rgb, s: &str) { p.push(Op::Text { x, y, size, font, color, s: s.into() }) }
pub fn mid(p: &mut Page, f: &[Font], x: f64, y: f64, size: f64, font: usize, color: Rgb, s: &str) { text(p, x - f[font].width(s, size) / 2., y, size, font, color, s) }

struct Item { key: (u32, u32), tag: String, text: String, id: usize }
/// Room for the day in front of the names.
fn gap(f: &[Font], it: &[Item], fit: Fit) -> f64 { it.iter().map(|i| f[BOLD].width(&i.tag, fit.1)).fold(f[BOLD].width("88", fit.1), f64::max) + fit.1 * 0.45 }
/// Column count, type size, line height.
type Fit = (usize, f64, f64);

fn lines(f: &[Font], it: &[Item], fit: Fit, w: f64) -> Vec<(String, String)> {
    let tag = gap(f, it, fit);
    let cw = (w - (fit.0 - 1) as f64 * 2.5) / fit.0 as f64 - tag;
    let mut v = vec![];
    let mut i = 0;
    while i < it.len() {
        let mut j = i;
        while j < it.len() && it[j].key == it[i].key { j += 1 }
        let s: Vec<&str> = it[i..j].iter().map(|x| x.text.as_str()).collect();
        for (k, l) in wrap(&f[SANS], &s.join(" · "), fit.1, cw).into_iter().enumerate() { v.push((if k == 0 { it[i].tag.clone() } else { String::new() }, l)) }
        i = j;
    }
    v
}
/// Writes the items into a box with the largest type that holds them all. Returns how many went in and the height used.
fn list(p: &mut Page, f: &[Font], it: &[Item], fits: &[Fit], b: [f64; 4], color: Rgb, more: &str) -> (usize, f64) {
    if it.is_empty() { return (0, 0.) }
    let rows = |t: Fit| ((b[3] + 0.01) / t.2) as usize;
    let whole = fits.iter().find(|t| lines(f, it, **t, b[2]).len() <= t.0 * rows(**t));
    let (fit, n) = match whole {
        Some(t) => (*t, it.len()),
        None => {
            // Nothing holds them all: take the setting that holds the most, the larger type if two are equal.
            let (mut t, mut n) = (fits[0], 0);
            for &q in fits {
                let cap = (q.0 * rows(q)).saturating_sub(1);
                let k = (0..it.len()).rev().find(|&k| lines(f, &it[..k], q, b[2]).len() <= cap).unwrap_or(0);
                if k > n { (t, n) = (q, k) }
            }
            (t, n)
        }
    };
    let mut v = lines(f, &it[..n], fit, b[2]);
    let tag = gap(f, &it[..n], fit);
    if n < it.len() { v.push((String::new(), format!("+{} · {more}", it.len() - n))) }
    let r = rows(fit).max(1);
    let step = (b[2] + 2.5) / fit.0 as f64;
    for (i, (t, l)) in v.iter().enumerate() {
        let (x, y) = (b[0] + (i / r) as f64 * step, b[1] + (i % r) as f64 * fit.2 + fit.2 * 0.78);
        if !t.is_empty() { text(p, x, y, fit.1, BOLD, color, t) }
        text(p, x + tag, y, fit.1, SANS, INK, l);
    }
    (n, v.len().min(r) as f64 * fit.2)
}
fn ruled(p: &mut Page, x: f64, w: f64, top: f64, bottom: f64) {
    let mut y = bottom;
    while y - 4.4 >= top { p.push(Op::Line { path: seg(x, y, x + w, y), color: FAINT, width: 0.12, dash: 0. }); y -= 5.2 }
}

pub fn build(c: &Config, f: &[Font]) -> Doc {
    let (w, h) = if c.letter { (279.4 / 4., 107.95) } else { (74.25, 105.) };
    let lang = &LANGS[c.lang.min(LANGS.len() - 1)];
    let (accent, second) = covers::colors(c.cover);
    let bad: Vec<usize> = (0..c.entries.len()).filter(|&i| !c.entries[i].valid()).collect();
    let mut all: Vec<(u32, u32, usize)> = (0..c.entries.len()).filter(|i| !bad.contains(i))
        .map(|i| { let (m, d) = c.entries[i].day(c.leap_mar); (m, d, i) }).collect();
    all.sort();
    let mut pages: Vec<Page> = vec![covers::cover(c, f, w, h, &all)];
    let (mx, top) = (6.2, 5.6);
    let (cw, mh) = (w - 2. * mx, (h - top - 7.6) / 2.);
    let mut rest: Vec<Item> = vec![];
    for k in 0..6u32 {
        let mut p = Page::new();
        for half in 0..2u32 {
            let m = k * 2 + half + 1;
            let y0 = top + half as f64 * (mh + 1.);
            text(&mut p, mx, y0 + 4.6, 6., SERIF, accent, lang.months[m as usize - 1]);
            let no = format!("{m:02}");
            if lang.code != "vi" { text(&mut p, mx + cw - f[SERIF].width(&no, 6.), y0 + 4.6, 6., SERIF, FAINT, &no) }
            let cell = cw / 7.;
            for i in 0..7 {
                let wd = if c.sunday { (i + 6) % 7 } else { i };
                mid(&mut p, f, mx + cell * (i as f64 + 0.5), y0 + 8.4, 2.3, BOLD, if wd > 4 { second } else { GREY }, lang.week[wd]);
            }
            let lead = if c.sunday { (weekday(YEAR, m, 1) + 1) % 7 } else { weekday(YEAR, m, 1) };
            let n = days(YEAR, m);
            let rows = (lead + n).div_ceil(7);
            for d in 1..=n {
                let at = lead + d - 1;
                let (x, y) = (mx + cell * ((at % 7) as f64 + 0.5), y0 + 11.7 + (at / 7) as f64 * 3.72);
                let here: Vec<_> = all.iter().filter(|e| (e.0, e.1) == (m, d)).collect();
                let bday = here.iter().any(|e| c.entries[e.2].birthday);
                let col = if bday { p.push(Op::Fill(circle(x, y - 0.93, 1.78), accent)); 0xffffff }
                    else if weekday(YEAR, m, d) > 4 { second } else { INK };
                if !here.is_empty() && !bday { p.push(Op::Line { path: circle(x, y - 0.93, 1.66), color: accent, width: 0.26, dash: 0. }) }
                mid(&mut p, f, x, y, 2.75, if here.is_empty() { SANS } else { BOLD }, col, &d.to_string());
            }
            let ly = y0 + 11.7 + (rows - 1) as f64 * 3.72 + 1.7;
            let end = y0 + mh - 0.6;
            let mut it: Vec<Item> = all.iter().filter(|e| e.0 == m).map(|e| Item { key: (e.0, e.1), tag: e.1.to_string(), text: c.entries[e.2].label(lang), id: e.2 }).collect();
            let (got, used) = list(&mut p, f, &it, &[(1, 2.65, 3.1), (2, 2.5, 2.95), (1, 2.3, 2.65), (2, 2.15, 2.5)], [mx, ly, cw, end - ly], accent, lang.more);
            ruled(&mut p, mx, cw, ly + used, end);
            rest.extend(it.drain(got..));
        }
        pages.push(p);
    }
    // Last page: what did not fit, then lines to write on.
    let mut p = Page::new();
    text(&mut p, mx, top + 4.6, 6., SERIF, accent, if rest.is_empty() { lang.notes } else { lang.more });
    let (mut fz, mut foot) = (3.4, wrap(&f[SERIF], &c.from, 3.4, cw));
    while foot.len() > 3 { fz *= 0.96; foot = wrap(&f[SERIF], &c.from, fz, cw) }
    let end = h - 7.6 - foot.len() as f64 * 4.2;
    for (i, l) in foot.iter().enumerate() { mid(&mut p, f, w / 2., end + 4.2 * (i + 1) as f64, fz, SERIF, second, l) }
    for i in &mut rest { i.tag = lang.date(i.key.0, i.key.1) }
    let ly = top + 7.6;
    let end = end - if foot.is_empty() { 0. } else { 2. };
    let (got, used) = list(&mut p, f, &rest, &[(1, 2.65, 3.2), (2, 2.4, 2.8), (2, 2.15, 2.5), (3, 2., 2.3)], [mx, ly, cw, end - ly], accent, "…");
    ruled(&mut p, mx, cw, ly + used, end);
    pages.push(p);

    // The cut, and short ticks where the folds go.
    let mut marks = vec![Op::Line { path: seg(w + 1., h, 3. * w - 1., h), color: 0x8a93a3, width: 0.2, dash: 1.4 }];
    let mut tick = |x: f64, y: f64, dx: f64, dy: f64| marks.push(Op::Line { path: seg(x, y, x + dx, y + dy), color: 0xa9b1be, width: 0.15, dash: 0. });
    for k in 1..4 { tick(k as f64 * w, 4., 0., 3.); tick(k as f64 * w, 2. * h - 7., 0., 3.) }
    tick(4., h, 3., 0.); tick(4. * w - 7., h, 3., 0.);
    Doc { w, h, pages, marks, bad, moved: got, dropped: rest[got..].iter().map(|i| i.id).collect() }
}
