//! A small ZIP reader for hostile input. It writes nothing to disk and stops at a shared budget.
use crate::Budget;

pub struct Entry {
    pub name: String,
    pub data: Vec<u8>,
    pub size: u64,
    pub problem: Option<&'static str>,
    pub symlink: bool,
    /// The two places where a ZIP stores the name do not agree.
    pub renamed: Option<String>,
}

pub struct Archive {
    pub entries: Vec<Entry>,
    pub notes: Vec<(&'static str, usize)>,
    /// Files that lie in the ZIP but are missing from its list. Some programs unpack them.
    pub unlisted: Vec<String>,
}

fn u16_at(d: &[u8], at: usize) -> Option<usize> {
    Some(u16::from_le_bytes(d.get(at..at.checked_add(2)?)?.try_into().ok()?) as usize)
}
fn u32_at(d: &[u8], at: usize) -> Option<usize> {
    Some(u32::from_le_bytes(d.get(at..at.checked_add(4)?)?.try_into().ok()?) as usize)
}

pub const TOO_BIG: &str = "Larger than the size limit; only the first part was read";
pub const UNLISTED: &str = "In the ZIP but missing from its list of files; not read";
pub const SPENT: &str = "Not read: the limit for the whole check was reached";

pub fn read(d: &[u8], budget: &mut Budget) -> Result<Archive, &'static str> {
    const BROKEN: &str = "The ZIP is damaged and could not be opened";
    let lowest = d.len().saturating_sub(65_557);
    let end = (lowest..d.len().saturating_sub(21))
        .rev()
        .find(|&i| d[i..].starts_with(b"PK\x05\x06"))
        .ok_or(BROKEN)?;
    let total = u16_at(d, end + 10).ok_or(BROKEN)?;
    let dir_len = u32_at(d, end + 12).ok_or(BROKEN)?;
    let dir_at = u32_at(d, end + 16).ok_or(BROKEN)?;
    if total == 0xFFFF || dir_at == 0xFFFF_FFFF {
        return Err("A ZIP64 archive; this format is not opened");
    }
    // Data in front of the archive moves every offset; the directory still ends at `end`.
    let shift = end.checked_sub(dir_len).and_then(|s| s.checked_sub(dir_at)).ok_or(BROKEN)?;
    let mut out = Archive { entries: Vec::new(), notes: Vec::new(), unlisted: Vec::new() };
    if shift > 0 {
        out.notes.push(("The ZIP has other data in front of it, which was not read", 1));
    }
    if end + 22 + u16_at(d, end + 20).unwrap_or(0) < d.len() {
        out.notes.push(("The ZIP has extra data after its end, which was not read", 1));
    }
    let mut at = dir_at + shift;
    let mut seen = 0;
    let mut left = 0;
    // Every stretch of the file that the list accounts for.
    let mut known: Vec<(usize, usize)> = Vec::new();
    while at < end {
        if d.get(at..at + 4) != Some(b"PK\x01\x02") {
            out.notes.push(("Part of the ZIP list of files is damaged; what it named is not known", 1));
            break;
        }
        let head = (|| {
            Some((u16_at(d, at + 8)?, u16_at(d, at + 10)?, u32_at(d, at + 16)?, u32_at(d, at + 20)?,
                u32_at(d, at + 24)?, u16_at(d, at + 28)?, u16_at(d, at + 30)?, u16_at(d, at + 32)?,
                u32_at(d, at + 38)?, u32_at(d, at + 42)?))
        })();
        let Some((flags, method, crc, packed, size, nl, xl, cl, attr, local)) = head else {
            return Err(BROKEN);
        };
        let Some(raw_name) = d.get(at + 46..at + 46 + nl) else { return Err(BROKEN) };
        let made_by_unix = d.get(at + 5).is_some_and(|&b| b == 3 || b == 19);
        at += 46 + nl + xl + cl;
        seen += 1;
        let lh = local + shift;
        let start = if d.get(lh..lh.saturating_add(4)) == Some(b"PK\x03\x04") {
            u16_at(d, lh + 26).zip(u16_at(d, lh + 28)).map(|(n, x)| (lh + 30, n, lh + 30 + n + x))
        } else {
            None
        };
        if let Some((_, _, s)) = start {
            let mut to = (s + packed).min(d.len());
            if flags & 8 != 0 {
                // Sizes may be repeated after the data, with or without a mark.
                let marked = d.get(to..to + 4) == Some(b"PK\x07\x08");
                let from = if marked { to + 4 } else { to };
                if u32_at(d, from) == Some(crc) {
                    to = from + 12;
                }
            }
            known.push((lh, to));
        }
        let name = String::from_utf8_lossy(raw_name).into_owned();
        if name.ends_with('/') && size == 0 {
            continue;
        }
        if !budget.file() {
            left += 1;
            continue;
        }
        let mut e = Entry {
            name,
            data: Vec::new(),
            size: size as u64,
            problem: None,
            symlink: made_by_unix && attr >> 16 & 0o170000 == 0o120000,
            renamed: None,
        };
        let body = start.and_then(|(_, _, s)| d.get(s..s.checked_add(packed)?));
        let Some(body) = body else {
            e.problem = Some("Damaged inside the ZIP; not read");
            out.entries.push(e);
            continue;
        };
        if let Some((s, n, _)) = start
            && d.get(s..s + n) != Some(raw_name)
        {
            e.renamed = Some(String::from_utf8_lossy(&d[s..s + n]).into_owned());
        }
        let cap = budget.room();
        if flags & 1 != 0 {
            e.problem = Some("Locked with a password; not read");
        } else if cap == 0 {
            e.problem = Some(SPENT);
        } else if method == 0 {
            e.data = body[..body.len().min(cap)].to_vec();
            e.problem = (body.len() > cap).then_some(TOO_BIG);
        } else if method == 8 {
            match miniz_oxide::inflate::decompress_to_vec_with_limit(body, cap) {
                Ok(v) => e.data = v,
                Err(x) => {
                    e.problem = Some(if x.status == miniz_oxide::inflate::TINFLStatus::HasMoreOutput {
                        TOO_BIG
                    } else {
                        "Damaged inside the ZIP; only the first part was read"
                    });
                    e.data = x.output;
                    e.data.truncate(cap);
                }
            }
        } else {
            e.problem = Some("Packed with a method that is not supported; not read");
        }
        budget.spend(e.data.len());
        if e.problem.is_none() && (crc32(&e.data) as usize != crc || e.data.len() != size) {
            e.problem = Some("The ZIP gives a different size or checksum for this file");
        }
        out.entries.push(e);
    }
    if seen != total && out.notes.is_empty() {
        out.notes.push(("The ZIP states a different number of files than it holds", 1));
    }
    if left > 0 {
        out.notes.push(("Not read: more files in the ZIP than this check takes", left));
    }
    known.sort();
    let mut at = shift;
    let mut stray = 0;
    for (from, to) in known.into_iter().chain([(dir_at + shift, d.len())]) {
        if from > at {
            let gap = &d[at..from];
            let mut i = 0;
            let mut named = false;
            while let Some(j) = find(&gap[i..], b"PK\x03\x04") {
                let h = at + i + j;
                i += j + 4;
                let Some(name) = u16_at(d, h + 26).and_then(|n| d.get(h + 30..h + 30 + n)) else { continue };
                if out.unlisted.len() >= 50 || !budget.file() {
                    out.notes.push(("More files missing from the list of the ZIP than are named here", 1));
                    break;
                }
                named = true;
                out.unlisted.push(String::from_utf8_lossy(name).into_owned());
            }
            stray += usize::from(!named);
        }
        at = at.max(to);
    }
    if stray > 0 {
        out.notes.push(("The ZIP has data between its files that belongs to none of them; it was not read", stray));
    }
    Ok(out)
}

fn find(d: &[u8], what: &[u8]) -> Option<usize> {
    d.windows(what.len()).position(|w| w == what)
}

pub fn crc32(d: &[u8]) -> u32 {
    static TABLE: [u32; 256] = {
        let mut t = [0u32; 256];
        let mut i = 0;
        while i < 256 {
            let mut c = i as u32;
            let mut k = 0;
            while k < 8 {
                c = if c & 1 == 1 { 0xEDB8_8320 ^ (c >> 1) } else { c >> 1 };
                k += 1;
            }
            t[i] = c;
            i += 1;
        }
        t
    };
    !d.iter().fold(!0u32, |c, &b| TABLE[((c ^ b as u32) & 255) as usize] ^ (c >> 8))
}
