//! Plain extern "C" calls for the page. One shared buffer carries points in, and lines and text out.

use crate::geom::ink;
use crate::codec::Loss;
use crate::prompts::LANGUAGES;
use crate::session::Session;
use std::cell::UnsafeCell;

const FLOATS: usize = 1 << 19;
struct World {
    s: Option<Session>,
    buf: Vec<f32>,
    lang: usize,
}
struct Shared(UnsafeCell<World>);
// The page has one thread and no call re-enters another.
unsafe impl Sync for Shared {}
static WORLD: Shared = Shared(UnsafeCell::new(World { s: None, buf: Vec::new(), lang: 0 }));

fn with<R>(f: impl FnOnce(&mut Session, &mut [f32]) -> R) -> R {
    let w = unsafe { &mut *WORLD.0.get() };
    if w.buf.is_empty() {
        w.buf = vec![0.0; FLOATS];
    }
    f(w.s.get_or_insert_with(Session::new), &mut w.buf)
}
fn text(buf: &mut [f32], t: &str) -> u32 {
    let b = unsafe { std::slice::from_raw_parts_mut(buf.as_mut_ptr() as *mut u8, FLOATS * 4) };
    b[..t.len()].copy_from_slice(t.as_bytes());
    t.len() as u32
}

#[no_mangle]
pub extern "C" fn buffer() -> *const f32 {
    with(|_, b| b.as_ptr())
}
#[no_mangle]
pub extern "C" fn blank(seed: u32, n: u32) {
    with(|s, _| s.blank(seed, n))
}
#[no_mangle]
pub extern "C" fn house(seed: u32) {
    with(|s, _| s.house(seed))
}
#[no_mangle]
pub extern "C" fn pass() {
    with(|s, _| s.pass())
}
/// `n` points as (d, s) pairs in the buffer. Returns how many strokes they became.
#[no_mangle]
pub extern "C" fn add(n: u32, crayon: u32) -> u32 {
    with(|s, b| {
        let p: Vec<_> = b.chunks_exact(2).take(n as usize).map(|c| (c[0], c[1])).collect();
        s.add(&p, crayon != 0) as u32
    })
}
#[no_mangle]
pub extern "C" fn undo() -> u32 {
    with(|s, _| s.undo() as u32)
}
#[no_mangle]
pub extern "C" fn clear() {
    with(|s, _| s.clear())
}
/// Lines of one half: for each stroke crayon, count, then (d, s, width) for each point. Returns floats used.
#[no_mangle]
pub extern "C" fn lines(half: u32) -> u32 {
    with(|s, b| {
        let mut at = 0;
        for k in s.strokes((half & 1) as usize) {
            let l = ink(k);
            if at + 2 + l.len() * 3 > FLOATS {
                break;
            }
            b[at] = k.crayon as u32 as f32;
            b[at + 1] = l.len() as f32;
            at += 2;
            for p in l {
                b[at..at + 3].copy_from_slice(&[p.0, p.1, p.2]);
                at += 3;
            }
        }
        at as u32
    })
}
/// Text length, plus 1 << 24 if fine detail was dropped to fit, 2 << 24 if whole lines were.
#[no_mangle]
pub extern "C" fn link(whole: u32) -> u32 {
    with(|s, b| {
        let (t, loss) = s.link(whole != 0);
        text(b, &t) | match loss { Loss::None => 0, Loss::Detail => 1 << 24, Loss::Lines => 2 << 24 }
    })
}
#[no_mangle]
pub extern "C" fn draft() -> u32 {
    with(|s, b| text(b, &s.draft()))
}
fn input(b: &[f32], len: u32) -> &[u8] {
    unsafe { std::slice::from_raw_parts(b.as_ptr() as *const u8, (len as usize).min(FLOATS * 4)) }
}
#[no_mangle]
pub extern "C" fn resume(len: u32, mine: u32) -> u32 {
    with(|s, b| s.resume(input(b, len), mine as usize) as u32)
}
#[no_mangle]
pub extern "C" fn open(len: u32) -> u32 {
    with(|s, b| s.open(input(b, len)))
}
/// Unmatched line ends along the fold, as floats in the buffer.
#[no_mangle]
pub extern "C" fn loose() -> u32 {
    with(|s, b| {
        let l = s.loose_ends();
        b[..l.len()].copy_from_slice(&l);
        l.len() as u32
    })
}
#[no_mangle]
pub extern "C" fn language(l: u32) {
    with(|_, _| ());
    unsafe { (*WORLD.0.get()).lang = (l as usize).min(LANGUAGES - 1) }
}
/// 0 subject, 1 + h what half h is doing.
#[no_mangle]
pub extern "C" fn words(which: u32) -> u32 {
    let lang = unsafe { (*WORLD.0.get()).lang };
    with(|s, b| {
        let d = &s.doc;
        text(b, match which {
            0 => d.prompt.subject(lang),
            _ => d.prompt.doing((which as usize - 1) & 1, d.first, lang),
        })
    })
}
/// 0 fold is horizontal (tall picture), 1 my half, 2 the first half, 3 strokes in mine, 4 line ends of mine
/// at the fold, 5 line ends of the other half, 6 the game drew the first half.
#[no_mangle]
pub extern "C" fn info(which: u32) -> u32 {
    with(|s, _| match which {
        0 => s.doc.prompt.tall() as u32,
        1 => s.mine as u32,
        2 => s.doc.first as u32,
        3 => s.strokes(s.mine).len() as u32,
        4 => s.fold_ends(s.mine) as u32,
        5 => s.fold_ends(1 - s.mine) as u32,
        _ => s.doc.prompt.fields()[0],
    })
}
