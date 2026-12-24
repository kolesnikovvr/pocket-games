//! Finds a strong way to hang the basket. Used by the bots and by the "it could have
//! been" note after a lost run.
use crate::blow::*;
use crate::Rng;

const NONE: u8 = 255;

fn value(hand: &[Garment], pegs: &[u8], y: &Yard) -> u64 {
    let mut line = [None; MAX_PEGS];
    for (i, &p) in pegs.iter().enumerate() {
        if p != NONE { line[i] = Some(hand[p as usize]); }
    }
    blow(&line[..pegs.len()], y, None, None)
}

/// Steepest climb from `tries` shuffled starts.
pub fn best_line(hand: &[Garment], pegs: usize, y: &Yard, tries: usize, r: &mut Rng) -> (u64, Vec<u8>) {
    let mut top = (0, vec![NONE; pegs]);
    // Leaving pegs empty is only ever worth trying with a reason to.
    let gaps = y.n[h::WHISTLE] > 0 || y.n[h::SMALL_WASH] > 0;
    for t in 0..tries {
        // One long row: the pegs first, then what stays in the basket.
        let mut row: Vec<u8> = (0..hand.len() as u8).collect();
        r.shuffle(&mut row);
        while row.len() < pegs { row.push(NONE); }
        if gaps {
            for _ in 0..2 { row.push(NONE); }
            if t % 2 == 1 {
                let l = row.len();
                row.swap(1, l - 1);
                row.swap(2, l - 2);
            }
        }
        let mut now = value(hand, &row[..pegs], y);
        loop {
            let mut step: Option<(u64, usize, usize, bool)> = None;
            let mut best = now;
            for a in 0..pegs {
                for b in a + 1..row.len() {
                    row.swap(a, b);
                    let v = value(hand, &row[..pegs], y);
                    if v > best { best = v; step = Some((v, a, b, false)); }
                    row.swap(a, b);
                    if b < pegs && b > a + 1 {
                        row[a..=b].rotate_left(1);
                        let v = value(hand, &row[..pegs], y);
                        if v > best { best = v; step = Some((v, a, b, true)); }
                        row[a..=b].rotate_right(1);
                    }
                }
            }
            match step {
                Some((v, a, b, turn)) => {
                    if turn { row[a..=b].rotate_left(1) } else { row.swap(a, b) }
                    now = v;
                }
                None => break,
            }
        }
        if now > top.0 { top = (now, row[..pegs].to_vec()); }
    }
    top
}
