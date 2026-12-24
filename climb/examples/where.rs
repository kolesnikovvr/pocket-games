//! Expected seconds to the top, for a shaky hand, along the tops of one section's shapes.
use thwup::{sim::*, solve::*};
fn main() {
    let secs: Vec<usize> = std::env::args().skip(1).map(|a| a.parse().unwrap()).collect();
    let mut t = Table::build(60);
    t.solve(true);
    for s in secs {
        println!("section {s}");
        let mut last = (0, 9);
        for (i, n) in t.nodes.iter().enumerate() {
            if section_of(n.y) + 1 != s || !t.used(i) || (n.shape, n.face) == last || n.phase != 0 { continue; }
            last = (n.shape, n.face);
            let j = i + t.nodes[i..].iter().filter(|m| (m.shape, m.face, m.phase) == (n.shape, n.face, 0)).count() / 2 * if n.y > 190. { 8 } else { 1 };
            let m = t.nodes[j];
            let w = t.world(j).normal();
            if t.act[j] as usize == NX { println!("  shape {} at ({:.1},{:.1}) {:.0}s waits", n.shape, m.x, m.y - 24. * (s - 1) as f32, t.v[j] / 120.); continue; }
            let (a, p, q) = action(t.act[j] as usize, atan2(w.1, w.0));
            let mut c = t.world(j);
            fly(&mut c, a, p, q);
            let f = c.foot();
            println!("  shape {} {:?} at ({:.1},{:.1}) {:.0}s  best: {:.0} deg power {:.1} puff {q} -> ({:.1},{:.1})", n.shape, level().shapes[n.shape as usize].mat, m.x, m.y - 24. * (s - 1) as f32, t.v[j] / 120., a * 57.3, p, f.0, f.1 - 24. * (s - 1) as f32);
        }
    }
}
