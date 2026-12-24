use crate::codec::{pack, unpack, unpack_long, Doc, Loss, MAX_INK, MAX_POINTS, MAX_STROKES};
use crate::geom::{ends, size, tidy, Stroke, P};
use crate::house;
use crate::prompts::{cards, Prompt};
use crate::rng::Rng;

pub const HALF_CHARS: usize = 1450;
pub const WHOLE_CHARS: usize = 2900;

/// One sheet of paper and whoever holds the pen.
pub struct Session {
    pub doc: Doc,
    pub mine: usize,
    /// Strokes made by each pen movement, for undo.
    moves: Vec<usize>,
}

impl Session {
    pub fn new() -> Self {
        Session { doc: Doc { prompt: Prompt::Card(0), first: 0, whole: false, halves: [vec![], vec![]] }, mine: 0, moves: vec![] }
    }
    /// A blank sheet to start for a friend. `n` counts sheets: ideas repeat only after all were seen.
    pub fn blank(&mut self, seed: u32, n: u32) {
        let c = cards() as u32;
        // a stride coprime with the number of cards walks through all of them
        let gcd = |mut a: u32, mut b: u32| { while b > 0 { (a, b) = (b, a % b) } a };
        let mut r = Rng::new(seed);
        let from = r.below(c);
        let mut step = 1 + r.below(c - 1);
        while gcd(step, c) != 1 {
            step = step % (c - 1) + 1;
        }
        let id = ((from as u64 + n as u64 * step as u64) % c as u64) as u32;
        let first = (Rng::new(seed ^ n.wrapping_mul(7919)).below(2)) as usize;
        *self = Session::new();
        self.doc.prompt = Prompt::Card(id);
        self.doc.first = first;
        self.mine = first;
    }
    /// The game draws the first half. The same seed gives everyone the same half.
    pub fn house(&mut self, seed: u32) {
        let mut r = Rng::new(seed.wrapping_mul(31) ^ 0x4A17);
        // neighbouring days differ in fold and creature
        let axis = seed % 2;
        let who = ((seed / 2).wrapping_mul(5).wrapping_add(seed / 24)) % 12;
        let half = r.below(2) as usize;
        let prop = r.below(6);
        let twist = r.below(20);
        *self = Session::new();
        self.doc.prompt = Prompt::House { axis, who, prop, twist };
        self.doc.first = half;
        self.doc.halves[half] = house::draw(axis, who, prop, half, r.next());
        self.mine = 1 - half;
    }
    /// The other person takes the pen.
    pub fn pass(&mut self) {
        self.mine = 1 - self.mine;
        self.moves.clear();
    }
    pub fn add(&mut self, raw: &[P], crayon: bool) -> usize {
        let snaps = ends(&self.doc.halves[1 - self.mine]);
        let h = &mut self.doc.halves[self.mine];
        let mut n = 0;
        for s in tidy(raw, crayon, &snaps) {
            let points: usize = h.iter().map(|s| s.pts.len()).sum();
            if h.len() < MAX_STROKES && points + s.pts.len() <= MAX_POINTS && h.iter().map(size).sum::<f32>() + size(&s) <= MAX_INK {
                h.push(s);
                n += 1;
            }
        }
        if n > 0 {
            self.moves.push(n);
        }
        n
    }
    pub fn undo(&mut self) -> bool {
        let Some(n) = self.moves.pop() else { return false };
        let h = &mut self.doc.halves[self.mine];
        h.truncate(h.len() - n);
        true
    }
    pub fn clear(&mut self) {
        self.moves.clear();
        self.doc.halves[self.mine].clear();
    }
    pub fn link(&self, whole: bool) -> (String, Loss) {
        let mut d = self.doc.clone();
        d.whole = whole;
        if !whole {
            d.halves[1 - d.first].clear();
        }
        pack(&d, if whole { WHOLE_CHARS } else { HALF_CHARS })
    }
    /// The sheet as it is, finished or not, for this device's own storage.
    pub fn draft(&self) -> String {
        let mut d = self.doc.clone();
        d.whole = true;
        pack(&d, usize::MAX).0
    }
    /// Takes a draft back. Undo starts afresh, one stroke at a time.
    pub fn resume(&mut self, text: &[u8], mine: usize) -> bool {
        let Some(d) = unpack_long(text) else { return false };
        let moves = vec![1; d.halves[mine & 1].len()];
        *self = Session { doc: d, mine: mine & 1, moves };
        true
    }
    /// Positions on the fold where a line of one half meets nothing on the other.
    pub fn loose_ends(&self) -> Vec<f32> {
        let (a, b) = (ends(&self.doc.halves[0]), ends(&self.doc.halves[1]));
        let mut out: Vec<f32> = vec![];
        for (x, y) in [(&a, &b), (&b, &a)] {
            for e in x {
                if y.iter().all(|o| (o - e).abs() > 16.0) && out.iter().all(|o| (o - e).abs() > 40.0) {
                    out.push(*e);
                }
            }
        }
        out.sort_by(f32::total_cmp);
        if a.is_empty() && b.is_empty() {
            // nothing touches the fold at all: one plaster in the middle has to do
            out.push(512.0);
        }
        out
    }
    /// 0 unreadable, 1 half a picture, 2 a whole one. An unreadable link changes nothing.
    pub fn open(&mut self, text: &[u8]) -> u32 {
        let Some(d) = unpack(text) else { return 0 };
        if d.halves[d.first].is_empty() || (d.whole && d.halves[1 - d.first].is_empty()) {
            return 0;
        }
        let kind = 1 + d.whole as u32;
        *self = Session { mine: 1 - d.first, doc: d, moves: vec![] };
        kind
    }
    pub fn fold_ends(&self, half: usize) -> usize {
        ends(&self.doc.halves[half]).len()
    }
    pub fn strokes(&self, half: usize) -> &[Stroke] {
        &self.doc.halves[half]
    }
}
impl Default for Session {
    fn default() -> Self {
        Self::new()
    }
}
