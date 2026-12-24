//! A picture as a short piece of text for the address bar: adaptive range coding, checksum, letters and digits.
//! The same walk over the data both writes and reads, so the two cannot drift apart.

use crate::geom::{coarser, size, Stroke, MAX_D, MAX_S};
use crate::prompts::Prompt;

pub const MAX_STROKES: usize = 140;
pub const MAX_POINTS: usize = 3000;
/// Most ink on one half, in units: more than twice what fits into 25 frantic seconds.
pub const MAX_INK: f32 = 150_000.0;
pub const MAX_CHARS: usize = 3000;
const VERSION: u32 = 1;

#[derive(Clone, Debug, PartialEq)]
pub struct Doc {
    pub prompt: Prompt,
    /// Which half was drawn first: 0 is the front or the top.
    pub first: usize,
    pub whole: bool,
    pub halves: [Vec<Stroke>; 2],
}

trait Bits {
    fn bit(&mut self, p: &mut u16, b: u32) -> u32;
}

struct Enc {
    low: u64,
    range: u32,
    cache: u8,
    pending: u32,
    out: Vec<u8>,
}
impl Enc {
    fn shift(&mut self) {
        if self.low < 0xFF00_0000 || self.low > 0xFFFF_FFFF {
            let carry = (self.low >> 32) as u8;
            self.out.push(self.cache.wrapping_add(carry));
            for _ in 0..self.pending {
                self.out.push(0xFFu8.wrapping_add(carry));
            }
            self.pending = 0;
            self.cache = (self.low >> 24) as u8;
        } else {
            self.pending += 1;
        }
        self.low = (self.low & 0x00FF_FFFF) << 8;
    }
}
impl Bits for Enc {
    fn bit(&mut self, p: &mut u16, b: u32) -> u32 {
        let bound = (self.range >> 12) * *p as u32;
        if b == 0 {
            self.range = bound;
            *p += (4096 - *p) >> 4;
        } else {
            self.low += bound as u64;
            self.range -= bound;
            *p -= *p >> 4;
        }
        while self.range < 1 << 24 {
            self.range <<= 8;
            self.shift();
        }
        b
    }
}

struct Dec<'a> {
    code: u32,
    range: u32,
    at: usize,
    data: &'a [u8],
}
impl Dec<'_> {
    fn next(&mut self) -> u32 {
        let b = self.data.get(self.at).copied().unwrap_or(0);
        self.at += 1;
        b as u32
    }
}
impl Bits for Dec<'_> {
    fn bit(&mut self, p: &mut u16, _: u32) -> u32 {
        let bound = (self.range >> 12) * *p as u32;
        let b = if self.code < bound {
            self.range = bound;
            *p += (4096 - *p) >> 4;
            0
        } else {
            self.code -= bound;
            self.range -= bound;
            *p -= *p >> 4;
            1
        };
        while self.range < 1 << 24 {
            self.range <<= 8;
            self.code = (self.code << 8) | self.next();
        }
        b
    }
}

type Num = [u16; 48];
struct Model {
    count: Num,
    jump: [Num; 2],
    step: [[Num; 10]; 2],
    tool: [u16; 2],
    shut: [u16; 1],
}
impl Model {
    fn new() -> Self {
        let n = [2048u16; 48];
        Model { count: n, jump: [n; 2], step: [[n; 10]; 2], tool: [2048; 2], shut: [2048] }
    }
}

fn raw<B: Bits>(c: &mut B, bits: u32, v: u32) -> u32 {
    (0..bits).rev().fold(0, |a, i| a << 1 | c.bit(&mut 2048, v >> i & 1))
}

/// Unsigned number, small ones cheap. Never reads more than 14 bits.
fn num<B: Bits>(c: &mut B, m: &mut Num, v: u32) -> u32 {
    let v = v + 1;
    let k = 31 - v.leading_zeros();
    let mut n = 0;
    while n < 13 && c.bit(&mut m[n as usize], (n < k) as u32) == 1 {
        n += 1;
    }
    let mut r = 1;
    for i in (0..n).rev() {
        let b = v >> i & 1;
        r = r << 1 | if i + 1 == n { c.bit(&mut m[14 + n as usize], b) } else if i + 2 == n { c.bit(&mut m[28 + n as usize], b) } else { c.bit(&mut 2048, b) };
    }
    r - 1
}

fn signed<B: Bits>(c: &mut B, m: &mut Num, v: i32) -> i32 {
    let a = num(c, m, v.unsigned_abs()) as i32;
    if a != 0 && c.bit(&mut m[47], (v < 0) as u32) == 1 { -a } else { a }
}

fn bucket(v: i32) -> usize {
    match v {
        i32::MIN..=-6 => 0,
        -5..=-1 => 1,
        0 => 2,
        1..=5 => 3,
        _ => 4,
    }
}

fn half<B: Bits>(c: &mut B, src: &[Stroke]) -> Option<Vec<Stroke>> {
    let mut m = Model::new();
    let count = raw(c, 8, src.len() as u32) as usize;
    if count > MAX_STROKES {
        return None;
    }
    let blank = Stroke::default();
    let (mut out, mut total) = (Vec::with_capacity(count), 0);
    let (mut at, mut tool) = ((MAX_D as i32 / 2, MAX_S as i32 / 2), 0);
    for i in 0..count {
        let s = src.get(i).unwrap_or(&blank);
        tool = c.bit(&mut m.tool[tool as usize], s.crayon as u32);
        let shut = tool == 0 && c.bit(&mut m.shut[0], s.closed as u32) == 1;
        let n = num(c, &mut m.count, (s.pts.len() as u32).saturating_sub(1)) as usize + 1;
        total += n;
        if total > MAX_POINTS {
            return None;
        }
        let mut pts = Vec::with_capacity(n);
        let mut before = (0i32, 0i32);
        for j in 0..n {
            let p = s.pts.get(j).map_or(at, |g| (g.0 as i32, g.1 as i32));
            let (dx, dy);
            if j == 0 {
                dx = signed(c, &mut m.jump[0], p.0 - at.0);
                dy = signed(c, &mut m.jump[1], p.1 - at.1);
            } else {
                dx = signed(c, &mut m.step[0][bucket(before.0) + if before.1.abs() > 8 { 5 } else { 0 }], p.0 - at.0);
                dy = signed(c, &mut m.step[1][bucket(before.1) + if dx.abs() > 8 { 5 } else { 0 }], p.1 - at.1);
                before = (dx, dy);
            }
            at = (at.0 + dx, at.1 + dy);
            if at.0 < 0 || at.1 < 0 || at.0 > MAX_D as i32 || at.1 > MAX_S as i32 {
                return None;
            }
            pts.push((at.0 as i16, at.1 as i16));
        }
        out.push(Stroke { crayon: tool == 1, closed: shut, pts });
    }
    (out.iter().map(size).sum::<f32>() <= MAX_INK).then_some(out)
}

fn walk<B: Bits>(c: &mut B, d: &Doc) -> Option<Doc> {
    if raw(c, 3, VERSION) != VERSION {
        return None;
    }
    let whole = raw(c, 1, d.whole as u32) == 1;
    let first = raw(c, 1, d.first as u32) as usize;
    let mut f = d.prompt.fields();
    f[0] = raw(c, 1, f[0]);
    if f[0] == 0 {
        f[1] = raw(c, 10, f[1]);
    } else {
        for (v, bits) in f[1..].iter_mut().zip([1, 5, 4, 6]) {
            *v = raw(c, bits, *v);
        }
    }
    let prompt = Prompt::from_fields(f)?;
    let mut halves = [vec![], vec![]];
    halves[first] = half(c, &d.halves[first])?;
    if whole {
        halves[1 - first] = half(c, &d.halves[1 - first])?;
    }
    Some(Doc { prompt, first, whole, halves })
}

fn crc(data: &[u8]) -> u16 {
    data.iter().fold(0x5A17, |c, b| {
        (0..8).fold(c ^ (*b as u16) << 8, |c, _| if c & 0x8000 != 0 { c << 1 ^ 0x1021 } else { c << 1 })
    })
}

/// Letters and digits only: messengers read dashes, underscores and dots at the edges as formatting.
const ABC: &[u8; 62] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
/// Characters needed for a group of 0..=8 bytes.
const WIDTH: [usize; 9] = [0, 2, 3, 5, 6, 7, 9, 10, 11];

pub fn letters(b: &[u8]) -> String {
    let mut s = String::new();
    for g in b.chunks(8) {
        let mut v = g.iter().fold(0u64, |a, x| a << 8 | *x as u64);
        for _ in 0..WIDTH[g.len()] {
            s.push(ABC[(v % 62) as usize] as char);
            v /= 62;
        }
    }
    s
}

pub fn bytes(text: &[u8]) -> Option<Vec<u8>> {
    let mut b = vec![];
    for g in text.chunks(11) {
        let n = WIDTH.iter().position(|w| *w == g.len())?;
        let mut v = 0u128;
        for c in g.iter().rev() {
            v = v * 62 + ABC.iter().position(|a| a == c)? as u128;
        }
        if v >> (8 * n) != 0 {
            return None;
        }
        b.extend_from_slice(&(v as u64).to_be_bytes()[8 - n..]);
    }
    Some(b)
}

pub fn crc_ok(b: &[u8]) -> bool {
    b.len() > 2 && crc(&b[2..]).to_be_bytes() == b[..2]
}

fn write(d: &Doc) -> String {
    let mut e = Enc { low: 0, range: u32::MAX, cache: 0, pending: 0, out: vec![] };
    walk(&mut e, d);
    (0..5).for_each(|_| e.shift());
    let mut b = e.out[1..].to_vec();
    while b.last() == Some(&0) {
        b.pop();
    }
    let k = crc(&b);
    b.splice(0..0, [(k >> 8) as u8, k as u8]);
    letters(&b)
}

/// How much had to go to fit a picture into the link.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Loss {
    None,
    Detail,
    Lines,
}

/// Text of at most `budget` characters. Fine detail goes first, then the smallest strokes; the caller is told.
pub fn pack(d: &Doc, budget: usize) -> (String, Loss) {
    let mut s = write(d);
    if s.len() <= budget {
        return (s, Loss::None);
    }
    let mut slim = d.clone();
    for tol in [2.6, 3.6, 5.0, 7.0, 10.0, 14.0, 20.0, 30.0] {
        for (to, from) in slim.halves.iter_mut().zip(&d.halves) {
            *to = from.iter().map(|x| coarser(x, tol)).collect();
        }
        s = write(&slim);
        if s.len() <= budget {
            return (s, Loss::Detail);
        }
    }
    while s.len() > budget {
        let h = (slim.halves[1].len() > slim.halves[0].len()) as usize;
        let Some(i) = (0..slim.halves[h].len()).min_by(|a, b| size(&slim.halves[h][*a]).total_cmp(&size(&slim.halves[h][*b]))) else { break };
        slim.halves[h].remove(i);
        s = write(&slim);
    }
    (s, Loss::Lines)
}

/// Reads text from a stranger. Anything unexpected gives None.
pub fn unpack(text: &[u8]) -> Option<Doc> {
    if text.len() > MAX_CHARS { None } else { unpack_long(text) }
}

/// The same without the length limit of links, for drafts in local storage.
pub fn unpack_long(text: &[u8]) -> Option<Doc> {
    if text.len() < 6 || text.len() > 30_000 {
        return None;
    }
    let b = bytes(text)?;
    if !crc_ok(&b) {
        return None;
    }
    let data = &b[2..];
    let mut c = Dec { code: 0, range: u32::MAX, at: 0, data };
    for _ in 0..4 {
        c.code = c.code << 8 | c.next();
    }
    let blank = Doc { prompt: Prompt::Card(0), first: 0, whole: false, halves: [vec![], vec![]] };
    walk(&mut c, &blank)
}
