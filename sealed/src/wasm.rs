//! Hand-written exports. Every call from the page runs in a fresh instance, so nothing is kept between calls.
use crate::*;
use std::cell::RefCell;

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    /// crypto.getRandomValues; returns 0 when it worked.
    fn random(ptr: *mut u8, len: usize) -> i32;
}

#[unsafe(no_mangle)]
unsafe extern "Rust" fn __getrandom_v03_custom(dest: *mut u8, len: usize) -> Result<(), getrandom::Error> {
    if unsafe { random(dest, len) } == 0 { Ok(()) } else { Err(getrandom::Error::UNSUPPORTED) }
}

thread_local! {
    static IN: RefCell<Vec<u8>> = const { RefCell::new(vec![]) };
    static OUT: RefCell<Vec<u8>> = const { RefCell::new(vec![]) };
}

#[unsafe(no_mangle)]
pub extern "C" fn input(len: usize) -> *mut u8 {
    IN.with_borrow_mut(|v| {
        *v = vec![0; len];
        v.as_mut_ptr()
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn output() -> *const u8 {
    OUT.with_borrow(|v| v.as_ptr())
}

/// Length of the output, or minus the fault.
fn give(r: Result<Vec<u8>, Fault>) -> i32 {
    match r {
        Ok(v) => OUT.with_borrow_mut(|o| {
            *o = v;
            o.len() as i32
        }),
        Err(f) => -(f as i32),
    }
}
fn letter(b: &[u8]) -> Result<Letter, Fault> {
    Letter::parse(std::str::from_utf8(b).map_err(|_| Fault::Cut)?)
}
fn with_text<T>(round: f64, kind: u32, from_len: usize, f: impl Fn(Envelope, &str) -> Result<T, Fault>) -> Result<T, Fault> {
    IN.with_borrow(|b| {
        let (from, text) = b.split_at_checked(from_len).ok_or(Fault::Damaged)?;
        let from = String::from_utf8(from.to_vec()).map_err(|_| Fault::Damaged)?;
        f(Envelope { round: round as u64, kind: kind as u8, from }, std::str::from_utf8(text).map_err(|_| Fault::Damaged)?)
    })
}

/// Input: name on the envelope, then the letter. Output: the code for the link.
#[unsafe(no_mangle)]
pub extern "C" fn seal(round: f64, kind: u32, day: u32, from_len: usize) -> i32 {
    give(with_text(round, kind, from_len, |e, t| Ok(Letter::seal(e, day as u16, t)?.code()?.into_bytes())))
}
#[unsafe(no_mangle)]
pub extern "C" fn measure(round: f64, kind: u32, from_len: usize) -> i32 {
    match with_text(round, kind, from_len, |e, t| Letter::measure(&e, t)) {
        Ok(n) => n as i32,
        Err(f) => -(f as i32),
    }
}
/// Input: code. Output: kind, name.
#[unsafe(no_mangle)]
pub extern "C" fn look() -> i32 {
    give(IN.with_borrow(|b| letter(b)).map(|l| {
        let mut v = vec![l.envelope.kind];
        v.extend(l.envelope.from.bytes());
        v
    }))
}
/// Input: code. The round, or 0.
#[unsafe(no_mangle)]
pub extern "C" fn round() -> f64 {
    IN.with_borrow(|b| letter(b)).map_or(0.0, |l| l.envelope.round as f64)
}
/// Input: 48 bytes of beacon signature, then the code. Output: intact flag, day (2 bytes), letter.
#[unsafe(no_mangle)]
pub extern "C" fn open() -> i32 {
    give(IN.with_borrow(|b| {
        let (sig, code) = b.split_at_checked(48).ok_or(Fault::BadKey)?;
        let o = letter(code)?.open(sig)?;
        let mut v = vec![o.envelope_intact as u8];
        v.extend(o.day.to_be_bytes());
        v.extend(o.text.bytes());
        Ok(v)
    }))
}
#[unsafe(no_mangle)]
pub extern "C" fn age_file() -> i32 {
    give(IN.with_borrow(|b| letter(b)).map(|l| l.age_file().into_bytes()))
}
#[unsafe(no_mangle)]
pub extern "C" fn round_for(unix: f64) -> f64 {
    round_at(unix as u64) as f64
}
#[unsafe(no_mangle)]
pub extern "C" fn time_for(round: f64) -> f64 {
    time_of(round as u64) as f64
}
