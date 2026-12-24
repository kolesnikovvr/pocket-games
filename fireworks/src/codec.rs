//! A show and its link. Everything read from a link is untrusted: lengths, characters and
//! numbers are checked here and nowhere else.

pub const MAX_EVENTS: usize = 60;
pub const MAX_MSG_CHARS: usize = 40;
pub const MAX_MSG_BYTES: usize = 140;
pub const MAX_FROM_CHARS: usize = 24;
/// The most that the six-bit length can say. Links made when this was 48 read the same.
pub const MAX_FROM_BYTES: usize = 63;
/// Longest code that is looked at. Real ones stay below 520.
pub const MAX_CODE: usize = 700;
/// One tick is 1/25 of a second. Gaps between bursts fit in six bits.
pub const MAX_GAP: u16 = 63;
pub const TICKS: f32 = 25.0;
const VERSION: u32 = 1;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
#[repr(C)]
pub struct Event {
    pub t: u16,
    pub shell: u16,
    pub color: u16,
    pub x: u16, // 0..127, left to right
    pub y: u16, // 0..63, water to top
}

#[derive(Clone, Debug, PartialEq, Eq, Default)]
pub struct Show {
    /// 0 = composed by hand, 1..3 = ready-made
    pub kind: u8,
    pub seed: u8,
    /// Hold until 1 January of this year, receiver's clock. 0 = play at once.
    pub year: u16,
    pub from: String,
    pub msg: String,
    pub events: Vec<Event>,
}

#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum Bad {
    Empty = 1,
    Damaged = 2,
    Newer = 3,
}

fn unwanted(c: char) -> bool {
    let u = c as u32;
    c.is_control()
        || matches!(u, 0xAD | 0x61C | 0x180E | 0x200B | 0x200E | 0x200F | 0x2028..=0x202E | 0x2060..=0x206F
            | 0xFEFF | 0xFFF0..=0xFFFD | 0xE000..=0xF8FF | 0xE0000..=0x10FFFF)
}

/// One line of plain text: no control or direction-changing characters, no piles of accents.
pub fn clean(s: &str, max_chars: usize, max_bytes: usize) -> String {
    let mut out = String::new();
    let (mut n, mut marks) = (0, 0);
    for c in s.chars() {
        let c = if c.is_whitespace() { ' ' } else { c };
        if unwanted(c) || (c == ' ' && (out.is_empty() || out.ends_with(' '))) {
            continue;
        }
        if matches!(c as u32, 0x300..=0x36F | 0x1AB0..=0x1AFF | 0x1DC0..=0x1DFF | 0x20D0..=0x20FF) {
            marks += 1;
            if marks > 2 || out.is_empty() {
                continue;
            }
        } else {
            marks = 0;
        }
        if n == max_chars || out.len() + c.len_utf8() > max_bytes {
            break;
        }
        out.push(c);
        n += 1;
    }
    out.truncate(out.trim_end_matches([' ', '\u{200D}']).len());
    out
}

impl Show {
    /// Sorted, starting at zero, no gap longer than the link can hold.
    pub fn tidy(&mut self) {
        self.events.truncate(MAX_EVENTS);
        self.events.sort_by_key(|e| e.t);
        let (mut before, mut now) = (None, 0u16);
        for e in &mut self.events {
            let gap = before.map_or(0, |b: u16| (e.t - b).min(MAX_GAP));
            before = Some(e.t);
            now += gap;
            e.t = now;
            e.shell &= 7;
            e.color &= 7;
            e.x &= 127;
            e.y &= 63;
        }
    }
}

struct Bits {
    bytes: Vec<u8>,
    at: usize,
}
impl Bits {
    fn put(&mut self, v: u32, n: usize) {
        for i in (0..n).rev() {
            if self.at % 8 == 0 {
                self.bytes.push(0);
            }
            *self.bytes.last_mut().unwrap() |= ((v >> i & 1) as u8) << (7 - self.at % 8);
            self.at += 1;
        }
    }
    fn get(&mut self, n: usize) -> Result<u32, Bad> {
        let mut v = 0;
        for _ in 0..n {
            let b = *self.bytes.get(self.at / 8).ok_or(Bad::Damaged)?;
            v = v << 1 | (b >> (7 - self.at % 8) & 1) as u32;
            self.at += 1;
        }
        Ok(v)
    }
    fn text(&mut self, len: usize) -> Result<String, Bad> {
        let mut b = Vec::new();
        for _ in 0..len {
            b.push(self.get(8)? as u8);
        }
        String::from_utf8(b).map_err(|_| Bad::Damaged)
    }
}

fn crc16(b: &[u8]) -> u16 {
    b.iter().fold(0xFFFF, |mut c, &x| {
        c ^= (x as u16) << 8;
        for _ in 0..8 {
            c = if c & 0x8000 != 0 { c << 1 ^ 0x1021 } else { c << 1 };
        }
        c
    })
}

// Letters and digits only: no messenger turns those into italics or cuts them off a link.
const ALPHABET: &[u8; 62] = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

fn to_base62(bytes: &[u8]) -> String {
    let mut digits: Vec<u8> = vec![0];
    for &b in bytes {
        let mut carry = b as u32;
        for d in digits.iter_mut() {
            carry += (*d as u32) << 8;
            *d = (carry % 62) as u8;
            carry /= 62;
        }
        while carry > 0 {
            digits.push((carry % 62) as u8);
            carry /= 62;
        }
    }
    digits.iter().rev().map(|&d| ALPHABET[d as usize] as char).collect()
}

fn from_base62(s: &[u8]) -> Vec<u8> {
    let mut out: Vec<u8> = vec![0];
    for c in s {
        let mut carry = ALPHABET.iter().position(|a| a == c).unwrap_or(0) as u32;
        for d in out.iter_mut() {
            carry += *d as u32 * 62;
            *d = carry as u8;
            carry >>= 8;
        }
        while carry > 0 {
            out.push(carry as u8);
            carry >>= 8;
        }
    }
    out.reverse();
    out
}

pub fn encode(show: &Show) -> String {
    let mut s = show.clone();
    s.tidy();
    s.from = clean(&s.from, MAX_FROM_CHARS, MAX_FROM_BYTES);
    s.msg = clean(&s.msg, MAX_MSG_CHARS, MAX_MSG_BYTES);
    if s.kind != 0 {
        s.events.clear();
    }
    let mut b = Bits { bytes: vec![], at: 0 };
    b.put(VERSION, 4);
    b.put(s.kind as u32 & 3, 2);
    b.put(s.seed as u32, 8);
    b.put(if s.year >= 2026 { (s.year - 2025).min(63) as u32 } else { 0 }, 6);
    b.put(s.from.len() as u32, 6);
    b.put(s.msg.len() as u32, 8);
    b.put(s.events.len() as u32, 6);
    for x in s.from.bytes().chain(s.msg.bytes()) {
        b.put(x as u32, 8);
    }
    let mut before = 0;
    for e in &s.events {
        b.put((e.t - before) as u32, 6);
        before = e.t;
        b.put(e.shell as u32, 3);
        b.put(e.color as u32, 3);
        b.put(e.x as u32, 7);
        b.put(e.y as u32, 6);
    }
    let mut all = vec![1u8]; // keeps leading zeros
    all.append(&mut b.bytes);
    let crc = crc16(&all);
    all.extend(crc.to_be_bytes());
    to_base62(&all)
}

pub fn decode(code: &str) -> Result<Show, Bad> {
    let raw = code.trim_start_matches(['#', '/', '?']).as_bytes();
    let end = raw.iter().position(|c| !c.is_ascii_alphanumeric()).unwrap_or(raw.len());
    let raw = &raw[..end];
    if raw.is_empty() {
        return Err(if code.len() > 1 { Bad::Damaged } else { Bad::Empty });
    }
    if raw.len() > MAX_CODE {
        return Err(Bad::Damaged);
    }
    let bytes = from_base62(raw);
    if bytes.len() < 8 || bytes[0] != 1 {
        return Err(Bad::Damaged);
    }
    let (body, crc) = bytes.split_at(bytes.len() - 2);
    if crc16(body) != u16::from_be_bytes([crc[0], crc[1]]) {
        return Err(Bad::Damaged);
    }
    let mut b = Bits { bytes: body[1..].to_vec(), at: 0 };
    if b.get(4)? != VERSION {
        return Err(Bad::Newer);
    }
    let mut s = Show { kind: b.get(2)? as u8, seed: b.get(8)? as u8, ..Show::default() };
    let y = b.get(6)? as u16;
    s.year = if y > 0 { 2025 + y } else { 0 };
    let from = b.get(6)? as usize;
    let msg = b.get(8)? as usize;
    let count = b.get(6)? as usize;
    if from > MAX_FROM_BYTES || msg > MAX_MSG_BYTES || count > MAX_EVENTS {
        return Err(Bad::Damaged);
    }
    s.from = clean(&b.text(from)?, MAX_FROM_CHARS, MAX_FROM_BYTES);
    s.msg = clean(&b.text(msg)?, MAX_MSG_CHARS, MAX_MSG_BYTES);
    let mut t = 0;
    for _ in 0..count {
        t += b.get(6)? as u16;
        s.events.push(Event {
            t,
            shell: b.get(3)? as u16,
            color: b.get(3)? as u16,
            x: b.get(7)? as u16,
            y: b.get(6)? as u16,
        });
    }
    Ok(s)
}
