//! The interface of the WebAssembly module: numbers in, one pointer out.
use crate::{Budget, Input, check, output, sample};

#[unsafe(no_mangle)]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    Box::leak(vec![0u8; len].into_boxed_slice()).as_mut_ptr()
}

/// Checks files packed as: name length, name, how many files it stands for, state (0 data follows, 1 too big, 2 unreadable,
/// 3 over the limit of the page, 4 stored Git history), data length, data. All numbers are little-endian `u32`.
/// An empty list checks the built-in sample. Returns the length of the JSON and the JSON.
///
/// # Safety
/// The range must come from [`alloc`], be filled, and not be used again.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn run(at: *mut u8, len: usize) -> *const u8 {
    // SAFETY: promised by the caller.
    let d: Box<[u8]> = unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(at, len)) };
    let mut files = Vec::new();
    let mut pos = 0;
    let mut take = |n: usize| {
        let s = &d[pos..pos + n];
        pos += n;
        s
    };
    let mut left = len;
    while left > 0 {
        let n = u32::from_le_bytes(take(4).try_into().unwrap()) as usize;
        let name = String::from_utf8_lossy(take(n)).into_owned();
        let times = u32::from_le_bytes(take(4).try_into().unwrap()) as usize;
        let state = u32::from_le_bytes(take(4).try_into().unwrap());
        let m = u32::from_le_bytes(take(4).try_into().unwrap()) as usize;
        let data = take(m).to_vec();
        left -= 16 + n + m;
        let skipped = match state {
            0 => None,
            1 => Some("Too large for this page; not read"),
            2 => Some("The browser could not read this file"),
            4 => Some("The stored history of a Git folder was not read"),
            _ => Some("Not read: more files than this page takes at once"),
        };
        files.push(Input { name, data, skipped, times });
    }
    drop(d);
    let report = check(if files.is_empty() { sample::files() } else { files }, Budget::default());
    let text = output::json(&report, true);
    let mut out = (text.len() as u32).to_le_bytes().to_vec();
    out.extend_from_slice(text.as_bytes());
    Box::leak(out.into_boxed_slice()).as_ptr()
}
