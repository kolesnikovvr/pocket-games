//! Characters: which ones a reader cannot see, which ones look like others, and how to show them.
use crate::Seg;

/// A character that takes no room on screen or changes the order of the text around it.
pub fn is_invisible(c: char) -> bool {
    matches!(c as u32,
        0x00..=0x08 | 0x0B | 0x0C | 0x0E..=0x1F | 0x7F..=0x9F | 0xAD | 0x34F | 0x61C
        | 0x115F | 0x1160 | 0x17B4 | 0x17B5 | 0x180B..=0x180F | 0x200B..=0x200F | 0x202A..=0x202E
        | 0x2060..=0x206F | 0x2028 | 0x2029 | 0x3164 | 0xFE00..=0xFE0F | 0xFEFF | 0xFFA0
        | 0xFFF9..=0xFFFB | 0x1D173..=0x1D17A | 0xE0000..=0xE0FFF)
}

pub fn is_bidi(c: char) -> bool {
    matches!(c as u32, 0x202A..=0x202E | 0x2066..=0x2069)
}

pub fn is_tag(c: char) -> bool {
    matches!(c as u32, 0xE0000..=0xE007F)
}

/// The byte that a variation selector can carry in the known hiding trick.
pub fn selector_byte(c: char) -> Option<u8> {
    match c as u32 {
        v @ 0xFE00..=0xFE0F => Some((v - 0xFE00) as u8),
        v @ 0xE0100..=0xE01EF => Some((v - 0xE0100 + 16) as u8),
        _ => None,
    }
}

/// The plain Latin letter or digit that this character can be mistaken for.
pub fn lookalike(c: char) -> Option<char> {
    let v = c as u32;
    if v < 0x131 {
        return None;
    }
    const PAIRS: &[(&str, &str)] = &[
        ("авеорсухіјѕһԁԛԝкмтньӏԍ", "abeopcyxijshdqwkmthblg"),
        ("АВЕКМНОРСТХУІЈЅԌԚԜҮӀ", "ABEKMHOPCTXYIJSGQWYI"),
        ("αοντικρυχγωεη", "aovtikpuxywen"),
        ("ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ", "ABEZHIKMNOPTYX"),
        ("ıɑɡɩʏᴏⅼⅰⅹⅽⅾⅿ", "iagiyolixcdm"),
        ("օոսցհ", "onugh"),
    ];
    for (from, to) in PAIRS {
        if let Some(at) = from.chars().position(|x| x == c) {
            return to.chars().nth(at);
        }
    }
    styled(c)
}

/// Full-width and mathematical letters: readable, but a search for the plain word misses them.
pub fn styled(c: char) -> Option<char> {
    let v = c as u32;
    let letter = |i: u32| {
        let i = i % 52;
        char::from_u32(if i < 26 { 65 + i } else { 97 + i - 26 })
    };
    match v {
        0xFF01..=0xFF5E => char::from_u32(v - 0xFF01 + 0x21),
        0x1D400..=0x1D6A3 => letter(v - 0x1D400),
        0x1D7CE..=0x1D7FF => char::from_u32(48 + (v - 0x1D7CE) % 10),
        0x24B6..=0x24CF => char::from_u32(65 + v - 0x24B6),
        0x24D0..=0x24E9 => char::from_u32(97 + v - 0x24D0),
        _ => None,
    }
}

/// Text as the rules read it: hidden characters gone, look-alikes made plain, lower case.
/// `map` gives the place in the original for every byte.
pub struct Norm {
    pub text: String,
    pub map: Vec<u32>,
}

impl Norm {
    pub fn new(src: &str) -> Norm {
        let mut text = String::with_capacity(src.len());
        let mut map = Vec::with_capacity(src.len() + 1);
        let mut it = src.char_indices().peekable();
        let mut line_at = 0;
        while let Some((at, c)) = it.next() {
            if c.is_ascii() {
                if c == '\\' {
                    // Letters written as \u0041 are read as letters; two backslashes stand for one.
                    let code = src.get(at + 2..at + 6).filter(|_| src.as_bytes().get(at + 1) == Some(&b'u'));
                    if let Some(p) = code.and_then(|h| u8::from_str_radix(h, 16).ok()).filter(|b| (b' '..=b'~').contains(b)) {
                        for _ in 0..5 {
                            it.next();
                        }
                        text.push((p as char).to_ascii_lowercase());
                        map.push(at as u32);
                        continue;
                    }
                    if src.as_bytes().get(at + 1) == Some(&b'\\') {
                        it.next();
                        text.push_str("\\\\");
                        map.extend([at as u32, at as u32 + 1]);
                        continue;
                    }
                    // A shell command continued on the next line is one command.
                    let rest = &src.as_bytes()[at + 1..];
                    let skip = if rest.starts_with(b"\r\n") { 2 } else { usize::from(rest.starts_with(b"\n")) };
                    if skip > 0 {
                        for _ in 0..skip {
                            it.next();
                        }
                        text.push(' ');
                        map.push(at as u32);
                        continue;
                    }
                }
                if c < ' ' && c != '\n' && c != '\t' {
                    continue;
                }
                if c == '\n' {
                    let line = text[line_at..].trim();
                    // A command that ends in a pipe or && goes on in the next line. A row of a table
                    // and a setting that opens a block of text end in the same sign.
                    let goes_on = (line.ends_with('|') && !line.starts_with('|') && !opens_block(line)) || line.ends_with("&&");
                    text.push(if goes_on { ' ' } else { '\n' });
                    map.push(at as u32);
                    if !goes_on {
                        line_at = text.len();
                    }
                    continue;
                }
                text.push(c.to_ascii_lowercase());
                map.push(at as u32);
                continue;
            }
            if is_invisible(c) {
                continue;
            }
            let c = match c {
                '\u{2018}' | '\u{2019}' => '\'',
                '\u{201C}' | '\u{201D}' => '"',
                c if c.is_whitespace() => ' ',
                c => lookalike(c).map_or(c, |p| p.to_ascii_lowercase()),
            };
            text.push(c);
            map.resize(text.len(), at as u32);
        }
        map.push(src.len() as u32);
        Norm { text, map }
    }

    pub fn origin(&self, at: usize) -> usize {
        self.map[at.min(self.map.len() - 1)] as usize
    }
}

fn opens_block(line: &str) -> bool {
    let key = line.trim_end_matches('|').trim_end();
    key.ends_with(':') && !key.trim_start_matches("- ").contains(' ')
}

pub struct Lines(Vec<u32>);

impl Lines {
    pub fn new(src: &str) -> Lines {
        let mut v = vec![0];
        v.extend(src.bytes().enumerate().filter(|(_, b)| *b == b'\n').map(|(i, _)| i as u32 + 1));
        Lines(v)
    }
    pub fn count(&self) -> usize {
        self.0.len()
    }
    /// Zero-based line that holds this byte.
    pub fn line(&self, at: usize) -> usize {
        self.0.partition_point(|&s| s as usize <= at) - 1
    }
    pub fn range(&self, line: usize, src: &str) -> (usize, usize) {
        let from = self.0[line] as usize;
        let to = self.0.get(line + 1).map_or(src.len(), |&n| n as usize - 1);
        (from, to.max(from))
    }
    /// Column in characters, from 1. Very long lines are counted all the same.
    pub fn col(&self, at: usize, src: &str) -> usize {
        let from = self.0[self.line(at)] as usize;
        src[from..at].chars().count() + 1
    }
}

pub fn floor(src: &str, mut at: usize) -> usize {
    at = at.min(src.len());
    while !src.is_char_boundary(at) {
        at -= 1;
    }
    at
}

fn name_of(c: char) -> String {
    format!("U+{:04X}", c as u32)
}

/// Splits text into plain parts, marked parts and stand-ins for what cannot be seen.
pub fn segments(src: &str, base: usize, mark: (usize, usize)) -> Vec<Seg> {
    let mut out: Vec<Seg> = Vec::new();
    let mut run: Vec<char> = Vec::new();
    let flush = |run: &mut Vec<char>, out: &mut Vec<Seg>| {
        if run.len() > 3 {
            out.push(Seg(2, format!("{} hidden characters", run.len())));
        } else {
            out.extend(run.iter().map(|&c| Seg(2, name_of(c))));
        }
        run.clear();
    };
    let mut prev = ' ';
    for (i, c) in src.char_indices() {
        // The selector that turns a character into its emoji form is part of ordinary writing.
        let plain_emoji = c == '\u{FE0F}' && !is_invisible(prev);
        prev = c;
        if c == '\r' || plain_emoji {
            continue;
        }
        if is_invisible(c) {
            run.push(c);
            continue;
        }
        if !run.is_empty() {
            flush(&mut run, &mut out);
        }
        let kind = u8::from(base + i >= mark.0 && base + i < mark.1);
        let c = if c == '\t' { ' ' } else { c };
        match out.last_mut() {
            Some(Seg(k, t)) if *k == kind => t.push(c),
            _ => out.push(Seg(kind, c.to_string())),
        }
    }
    flush(&mut run, &mut out);
    out
}

/// One line of output that no hidden character, escape code or line break can disturb.
pub fn safe(src: &str) -> String {
    let mut s = String::with_capacity(src.len());
    for Seg(kind, t) in segments(src, 0, (0, 0)) {
        if kind == 2 {
            s.push('[');
            s.push_str(&t);
            s.push(']');
        } else {
            s.push_str(&t.replace('\n', " "));
        }
    }
    s
}

pub fn clip(src: &str, max: usize) -> String {
    match src.char_indices().nth(max) {
        Some((at, _)) => format!("{}…", &src[..at]),
        None => src.to_string(),
    }
}
