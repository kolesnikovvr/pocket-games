//! Climbs with a steady hand through the same input log as the page, and prints a save (hex) at each
//! floor and one fling before the top. Used to look at every floor and to compare native with WASM.
use thwup::{run::*, sim::*, solve::*};
fn hex(r: &Run) -> String { r.encode().iter().map(|b| format!("{b:02x}")).collect() }
fn main() {
    let mut t = Table::build(60);
    t.solve(true);
    let mut r = Run::default();
    let mut sec = 0;
    let think = 45;
    let mut air = false;
    while !r.w.done && r.w.tick < 120 * 900 {
        if !r.w.stuck { r.w.step(); continue; }
        r.w.advance(think);
        if !r.w.stuck { continue; }
        let mut best = (INF, 0, 0);
        let mut c = r.w;
        for d in 0..if c.y > 190. { 24 } else { 1 } {
            let (v, k) = t.choose(&c, true, 200);
            if v + (d * 20) as f32 <= best.0 { best = (v + (d * 20) as f32, k, d * 20); }
            c.advance(20);
            if !c.stuck { break; }
        }
        r.w.advance(best.2);
        let before = r.clone();
        let n = r.w.normal();
        let (a, p, q) = action(best.1, atan2(n.1, n.0));
        let t0 = r.w.tick;
        r.input(code(r.w.clamp_aim(a), p));
        while !r.w.stuck && !r.w.done {
            r.w.step();
            if r.w.y > 237.0 && !air { air = true; println!("air {}", hex(&r)); }
            if q > 0 && r.w.tick - t0 == q { r.input(0); }
        }
        if r.w.section as usize > sec { sec = r.w.section as usize; println!("{} {}", sec + 1, hex(&r)); }
        if r.w.done { println!("last {}\nend {}", hex(&before), hex(&r)); }
    }
    println!("bits {:08x}{:08x}", r.w.x.to_bits(), r.w.y.to_bits());
    eprintln!("{}s, {} flings, {} falls, state x {:?} y {:?}", r.w.tick / 120, r.w.flings, r.w.falls, r.w.x, r.w.y);
}
