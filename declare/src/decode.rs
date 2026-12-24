//! Finds text that is written as numbers or letters of a code, and turns it back into bytes.
//! The result is only read, never run.

pub struct Blob {
    pub start: usize,
    pub end: usize,
    pub how: &'static str,
    pub bytes: Vec<u8>,
}

fn b64(b: u8) -> Option<u32> {
    Some(match b {
        b'A'..=b'Z' => b - b'A',
        b'a'..=b'z' => b - b'a' + 26,
        b'0'..=b'9' => b - b'0' + 52,
        b'+' | b'-' => 62,
        b'/' | b'_' => 63,
        _ => return None,
    } as u32)
}

pub fn base64(src: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(src.len() * 3 / 4);
    let (mut acc, mut bits) = (0u32, 0);
    for v in src.iter().filter_map(|&b| b64(b)) {
        acc = acc << 6 | v;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((acc >> bits) as u8);
        }
    }
    out
}

fn hex(b: u8) -> Option<u8> {
    (b as char).to_digit(16).map(|v| v as u8)
}

/// Every stretch of `src` that may be encoded text. Most are not; the caller looks at the bytes.
pub fn blobs(src: &str, out: &mut impl FnMut(Blob)) {
    let d = src.as_bytes();
    let mut i = 0;
    while i < d.len() {
        let b = d[i];
        // \x41 \u0041 %41 &#65; &#x41;
        if matches!(b, b'\\' | b'%' | b'&') {
            let (mut at, mut bytes, mut n) = (i, Vec::new(), 0);
            while let Some((len, c)) = escape(&d[at..]) {
                if b == b'%' {
                    bytes.push(c as u8);
                } else {
                    let mut buf = [0; 4];
                    bytes.extend(char::from_u32(c).unwrap_or('\u{FFFD}').encode_utf8(&mut buf).bytes());
                }
                n += 1;
                at += len;
            }
            if n >= 8 {
                out(Blob { start: i, end: at, how: "character codes", bytes });
            }
            i = at.max(i + 1);
            continue;
        }
        if d[i..].starts_with(b"fromCharCode(") || d[i..].starts_with(b"fromCodePoint(") {
            let from = i + d[i..].iter().position(|&x| x == b'(').unwrap() + 1;
            let len = d[from..].iter().position(|x| !matches!(x, b'0'..=b'9' | b',' | b' ' | b'\n' | b'\r')).unwrap_or(0);
            let text: String = src[from..from + len]
                .split(',')
                .filter_map(|n| char::from_u32(n.trim().parse().ok()?))
                .collect();
            if text.chars().count() >= 6 {
                out(Blob { start: i, end: from + len, how: "character numbers", bytes: text.into_bytes() });
            }
            i = from + len;
            continue;
        }
        if b64(b).is_none() {
            i += 1;
            continue;
        }
        let start = i;
        let mut all_hex = true;
        let mut line = i;
        loop {
            while i < d.len() && b64(d[i]).is_some() {
                all_hex &= hex(d[i]).is_some();
                i += 1;
            }
            // Encoded text is often broken into lines of 60 to 76 characters.
            let mut j = i;
            while j < d.len() && matches!(d[j], b'\r' | b'\n' | b' ' | b'\t') {
                j += 1;
            }
            let wrapped = i - line >= 56 && j > i && d[i..j].contains(&b'\n');
            if !wrapped || d[j..].iter().take(4).filter(|&&x| b64(x).is_some()).count() < 4 {
                break;
            }
            i = j;
            line = j;
        }
        let word = &d[start..i];
        if word.len() < 20 {
            continue;
        }
        if all_hex && word.len() % 2 == 0 {
            let bytes = word.chunks(2).map(|p| hex(p[0]).unwrap_or(0) << 4 | hex(p[1]).unwrap_or(0)).collect();
            out(Blob { start, end: i, how: "hexadecimal", bytes });
        } else {
            out(Blob { start, end: i, how: "Base64", bytes: base64(word) });
        }
    }
}

fn escape(d: &[u8]) -> Option<(usize, u32)> {
    let num = |from: usize, len: usize| {
        d.get(from..from + len)?.iter().try_fold(0u32, |a, &b| Some(a << 4 | hex(b)? as u32))
    };
    match d {
        [b'\\', b'x', ..] => Some((4, num(2, 2)?)),
        [b'\\', b'u', b'{', ..] => {
            let n = d[3..].iter().take(7).position(|&b| b == b'}')?;
            Some((n + 4, num(3, n)?))
        }
        [b'\\', b'u', ..] => Some((6, num(2, 4)?)),
        [b'%', ..] => Some((3, num(1, 2)?)),
        [b'&', b'#', rest @ ..] => {
            let n = rest.iter().take(8).position(|&b| b == b';')?;
            let s = std::str::from_utf8(&rest[..n]).ok()?;
            let v = match s.strip_prefix(['x', 'X']) {
                Some(h) => u32::from_str_radix(h, 16).ok()?,
                None => s.parse().ok()?,
            };
            Some((n + 3, v))
        }
        _ => None,
    }
}

/// The bytes as text, if a person would call them text.
pub fn readable(d: &[u8]) -> Option<String> {
    let wide: Vec<u8>;
    let mut s = std::str::from_utf8(d).ok().map(str::to_string);
    // PowerShell encodes commands with two bytes for each letter.
    if d.len() >= 8 && d.iter().skip(1).step_by(2).filter(|&&b| b == 0).count() * 10 >= d.len() * 4 {
        wide = d.iter().step_by(2).copied().collect();
        s = String::from_utf8(wide).ok();
    }
    let s = s?;
    let n = s.chars().count();
    if n < 6 {
        return None;
    }
    let odd = s.chars().filter(|c| c.is_control() && !matches!(c, '\n' | '\r' | '\t')).count();
    let ascii = s.bytes().filter(|b| b.is_ascii_graphic() || *b == b' ').count();
    let words = s.chars().filter(|c| c.is_alphanumeric() || c.is_ascii()).count();
    // Chance bytes are almost never valid text of any length.
    (odd == 0 && (ascii * 10 >= n * 5 || n >= 10 && words * 10 >= n * 9)).then_some(s)
}
