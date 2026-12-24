//! Pocket 2027: one sheet of paper, eight pages, your dates.
pub mod cal;
pub mod covers;
pub mod draw;
pub mod font;
pub mod out;
pub mod sheet;

use sheet::{Config, Entry};

/// "key<TAB>value" lines; an entry is "e<TAB>b|o<TAB>day<TAB>month<TAB>year or empty<TAB>name".
pub fn parse(s: &str) -> Config {
    let mut c = Config::default();
    for l in s.split('\n') {
        let v: Vec<&str> = l.split('\t').collect();
        let one = v.get(1).copied().unwrap_or("");
        match v[0] {
            "paper" => c.letter = one == "letter",
            "week" => c.sunday = one == "sunday",
            "leap" => c.leap_mar = one == "mar",
            "cover" => c.cover = one.parse().unwrap_or(0),
            "lang" => c.lang = cal::LANGS.iter().position(|l| l.code == one).unwrap_or(0),
            "title" => c.title = one.trim().chars().take(60).collect(),
            "from" => c.from = one.trim().chars().take(120).collect(),
            "e" if v.len() == 6 && c.entries.len() < 1000 => c.entries.push(Entry {
                birthday: one == "b", d: v[2].parse().unwrap_or(0), m: v[3].parse().unwrap_or(0),
                y: if v[4].is_empty() { None } else { Some(v[4].parse().unwrap_or(0)) },
                name: v[5].trim().chars().take(100).collect(),
            }),
            _ => {}
        }
    }
    c
}

/// Characters the font of their place cannot draw: names use the sans, the cover and last-page words the serif.
pub fn missing(c: &Config, f: &[font::Font]) -> String {
    let mut s: Vec<char> = c.entries.iter().map(|e| (&e.name, sheet::SANS)).chain([(&c.title, sheet::SERIF), (&c.from, sheet::SERIF)])
        .flat_map(|(s, k)| s.chars().filter(move |&c| f[k].gid(c) == 0)).collect();
    s.sort(); s.dedup();
    s.into_iter().collect()
}

#[cfg(target_arch = "wasm32")]
mod ffi {
    use super::*;
    static mut FONTS: Vec<font::Font> = vec![];
    static mut DOC: Option<(sheet::Doc, String)> = None;
    static mut OUT: Vec<u8> = vec![];
    #[no_mangle] pub extern "C" fn alloc(n: usize) -> *mut u8 { let mut v = Vec::<u8>::with_capacity(n.max(1)); let p = v.as_mut_ptr(); std::mem::forget(v); p }
    unsafe fn take(p: *mut u8, n: usize) -> Vec<u8> { Vec::from_raw_parts(p, n, n.max(1)) }
    /// Fonts must be given in order: sans, bold, serif.
    #[no_mangle] #[allow(static_mut_refs)]
    pub unsafe extern "C" fn add_font(p: *mut u8, n: usize) -> u32 { match font::Font::parse(take(p, n)) { Some(f) => { FONTS.push(f); 1 } None => 0 } }
    #[no_mangle] #[allow(static_mut_refs)]
    pub unsafe extern "C" fn set(p: *mut u8, n: usize) {
        let c = parse(&String::from_utf8_lossy(&take(p, n)));
        let d = sheet::build(&c, &FONTS);
        let j = |v: &[usize]| v.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(",");
        let r = format!("{}\n{}\n{}\n{}", j(&d.bad), d.moved, j(&d.dropped), missing(&c, &FONTS));
        DOC = Some((d, r));
    }
    /// 0 report, 1 to 8 a page, 9 the sheet, 10 the PDF. Returns the length; the bytes are at `out_ptr`.
    #[no_mangle] #[allow(static_mut_refs)]
    pub unsafe extern "C" fn get(what: usize) -> usize {
        let Some((d, r)) = &DOC else { return 0 };
        OUT = match what { 0 => r.clone().into_bytes(), 1..=8 => out::page_svg(d, what, &FONTS).into_bytes(), 9 => out::sheet_svg(d, &FONTS).into_bytes(), _ => out::pdf(d, &FONTS) };
        OUT.len()
    }
    #[no_mangle] #[allow(static_mut_refs)]
    pub unsafe extern "C" fn out_ptr() -> *const u8 { OUT.as_ptr() }
}
