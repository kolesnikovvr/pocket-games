//! The browser door: plain exported functions, a small input buffer for the pegs and a
//! text buffer for JSON. The page is single threaded, so one global run is enough.
use crate::blow::*;
use crate::run::*;
use crate::search::best_line;
use crate::Rng;
use std::cell::RefCell;
use std::fmt::Write;

struct Door {
    run: Run,
    pegs: [u8; 16],
    out: String,
}
thread_local!(static DOOR: RefCell<Door> = RefCell::new(Door { run: Run::new(1), pegs: [255; 16], out: String::new() }));

fn with<T>(f: impl FnOnce(&mut Door) -> T) -> T {
    DOOR.with(|d| f(&mut d.borrow_mut()))
}
fn list<T: std::fmt::Display>(v: impl IntoIterator<Item = T>) -> String {
    let v: Vec<String> = v.into_iter().map(|x| x.to_string()).collect();
    format!("[{}]", v.join(","))
}
fn garments(v: &[Garment]) -> String {
    list(v.iter().map(|g| format!("[{},{}]", g.t, g.c)))
}
fn steps(total: u64, log: &[Step]) -> String {
    let mut s = format!("{{\"total\":{total},\"steps\":[");
    for (i, x) in log.iter().enumerate() {
        let comma = if i > 0 { "," } else { "" };
        let _ = write!(s, "{comma}[{},{},{},{},{},{}]", x.kind as u8, x.peg, x.gain, x.gust, x.total, x.who);
    }
    s + "]}"
}

#[no_mangle]
pub extern "C" fn pegs_ptr() -> *const u8 {
    with(|d| d.pegs.as_ptr())
}
#[no_mangle]
pub extern "C" fn out_ptr() -> *const u8 {
    with(|d| d.out.as_ptr())
}
/// `gale` picks the harder targets; everything else is the same.
#[no_mangle]
pub extern "C" fn new_run(seed: u32, gale: u32) {
    with(|d| {
        d.run = Run::new(seed);
        if gale == 0 { d.run.targets = FAIR_WIND; }
    });
}

#[no_mangle]
pub extern "C" fn state() -> usize {
    with(|d| {
        let r = &d.run;
        let offers = list(r.offers.iter().map(|(o, taken)| {
            let (k, a, b) = match *o {
                Offer::Helper(i) => (0, i, 0),
                Offer::Add(t, c) => (1, t, c),
                Offer::Give(t) => (2, t, 0),
                Offer::Dye(t, c) => (3, t, c),
                Offer::Mend(t) => (4, t, 0),
                Offer::Swap => (5, 0, 0),
                Offer::Gust => (6, 0, 0),
            };
            format!("[{k},{a},{b},{}]", *taken as u8)
        }));
        d.out = format!(
            "{{\"seed\":{},\"day\":{},\"phase\":{},\"second\":{},\"pegs\":{},\"hand\":{},\"basket\":{},\"helpers\":{},\"gust\":{},\"level\":{},\"swaps\":{},\"left\":{},\"score\":{},\"best\":{},\"gale\":{},\"scores\":{},\"targets\":{},\"weather\":{},\"picks\":{},\"offers\":{}}}",
            r.seed, r.day, r.phase as u8, r.second, r.pegs(), garments(&r.hand), garments(&r.basket), list(&r.helpers),
            r.gust, list(r.level), r.swaps, r.swaps_left, r.score, r.best, r.best_gust, list(&r.scores), list(r.targets), list(r.weather), r.picks, offers
        );
        d.out.len()
    })
}

/// What the line on the pegs would blow, step by step. 0 when it cannot hang like that.
#[no_mangle]
pub extern "C" fn forecast(n: usize) -> usize {
    with(|d| {
        let Some(line) = d.run.hang(&d.pegs[..n.min(16)]) else { return 0 };
        let mut log = vec![];
        let total = blow(&line, &d.run.yard(), None, Some(&mut log));
        d.out = steps(total, &log);
        d.out.len()
    })
}
#[no_mangle]
pub extern "C" fn blow_line(n: usize) -> usize {
    with(|d| {
        let mut log = vec![];
        let pegs = d.pegs;
        let Some(got) = d.run.blow(&pegs[..n.min(16)], &mut log) else { return 0 };
        d.out = steps(got, &log);
        d.out.len()
    })
}
#[no_mangle]
pub extern "C" fn swap(n: usize) -> u32 {
    with(|d| { let pegs = d.pegs; d.run.swap(&pegs[..n.min(16)]) as u32 })
}
#[no_mangle]
pub extern "C" fn pick(i: usize, slot: usize) -> u32 {
    with(|d| d.run.pick(i, slot) as u32)
}
#[no_mangle]
pub extern "C" fn leave() -> u32 {
    with(|d| d.run.leave() as u32)
}
#[no_mangle]
pub extern "C" fn shift(a: usize, b: usize) -> u32 {
    with(|d| d.run.shift(a, b) as u32)
}

/// The last line with offer `i`: [then, with it], or 0 when that says nothing.
#[no_mangle]
pub extern "C" fn what_if(i: usize, slot: usize) -> usize {
    with(|d| {
        let Some((was, now)) = d.run.what_if(i, slot) else { return 0 };
        d.out = format!("[{was},{now}]");
        d.out.len()
    })
}

/// The best order the search finds for the line blown last, luck aside.
#[no_mangle]
pub extern "C" fn could_have() -> usize {
    with(|d| {
        let Some(l) = &d.run.last else { return 0 };
        let (hand, got) = (&l.hand, l.got);
        let (v, line) = best_line(hand, l.line.len(), &l.yard, 8, &mut Rng(7));
        let hung: Vec<Garment> = line.iter().filter(|&&p| p != 255).map(|&p| hand[p as usize]).collect();
        d.out = format!("{{\"total\":{v},\"got\":{got},\"left\":{},\"line\":{}}}", l.left, garments(&hung));
        d.out.len()
    })
}
