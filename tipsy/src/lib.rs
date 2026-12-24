//! Steady Now: a font whose letters get drunker the further along the line you type.

mod font;
mod letters;
mod pen;

pub use font::{build, family, ROUNDS};
pub use pen::{characters, LEVELS};

/// The page calls this with the number of rounds, then reads `len` bytes at `font_ptr()`.
static mut OUT: Vec<u8> = Vec::new();

#[no_mangle]
pub extern "C" fn font_build(rounds: u32) -> usize {
    let bytes = build(rounds as usize);
    let len = bytes.len();
    // One thread only: the page never calls two functions at once.
    unsafe { OUT = bytes };
    len
}

#[no_mangle]
pub extern "C" fn font_ptr() -> *const u8 {
    unsafe { (*std::ptr::addr_of!(OUT)).as_ptr() }
}
