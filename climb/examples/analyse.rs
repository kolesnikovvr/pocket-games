use thwup::sim::*;
use thwup::solve::*;
fn main() {
    let t0 = std::time::Instant::now();
    let mut t = Table::build(60);
    println!("{} nodes, {:?}", t.nodes.len(), t0.elapsed());
    for noise in [false, true] {
        t.solve(noise);
        let mut bad = [0; 11];
        let mut lo = [f32::MAX; 11];
        let mut tot = 0;
        let mut ex = vec![];
        for (i, n) in t.nodes.iter().enumerate() {
            if !t.used(i) { continue; }
            tot += 1;
            let s = section_of(n.y).min(10);
            if t.v[i] >= 2e5 { bad[s] += 1; if n.y > 16.0 && ex.len() < 8 { ex.push((n.x, n.y - 24.0 * s as f32, s + 1, n.face)); } }
            else { lo[s] = lo[s].min(t.v[i]); }
        }
        println!("noise {noise}: used {tot}, no route {bad:?}\n{ex:.1?}");
        println!("  ticks->s from best spot of section {:.0?}", lo.map(|v| v / 120.0));
        println!("  from start {:.0}s {:?}", t.v[t.find(&World::new())] / 120.0, t0.elapsed());
        if !noise {
            // the shortest line
            let mut w = World::new(); let mut k = 0;
            print!("line: ");
            while !w.done && k < 200 { k += 1;
                let mut best = (INF, 0, 0); let mut c = w;
                let phases = if w.y > 190.0 { 16 } else { 1 };
                for d in 0..phases { let (v, k) = t.choose(&c, false, 400); if v + (d * 30) as f32 <= best.0 { best = (v + (d * 30) as f32, k, d * 30); } c.advance(30); if !c.stuck { break; } }
                w.advance(best.2);
                let n = w.normal(); let (a, p, q) = action(best.1, atan2(n.1, n.0));
                w.advance(30);
                fly(&mut w, a, p, q);
                let f = w.foot(); print!("({:.1},{:.1}{}) ", f.0, f.1, if q > 0 { "p" } else { "" });
            }
            println!("\n  exact play: {}s flings {} falls {}", w.tick / 120, w.flings, w.falls);
        }
    }
    for (name, think, sh, n) in [("expert", 0.45, (0.02, 0.02), 12), ("practised", 0.9, (0.05, 0.035), 12), ("newcomer", 2.2, (0.14, 0.05), 24), ("clumsy", 2.5, (0.18, 0.08), 12)] {
        let mut v: Vec<_> = (0..n).map(|s| play(&t, &mut Rng(77 + s * 991), think, 0.8, sh, 120 * 3600 * 2)).collect();
        v.sort_by_key(|o| o.w.tick);
        let d = v.iter().filter(|o| o.w.done).count();
        let m = &v[v.len() / 2];
        println!("{name}: {d}/{n} done, min {:.1} med {:.1} max {:.1} min; med flings {} falls {} worst {:.0} rescues {}", v[0].w.tick as f32 / 7200., m.w.tick as f32 / 7200., v[v.len()-1].w.tick as f32 / 7200., m.w.flings, m.w.falls, m.w.worst, v.iter().map(|o| o.w.rescues).sum::<u32>());
        let at: Vec<f32> = (1..10).map(|k| { let mut x: Vec<u32> = v.iter().filter_map(|o| Some(o.at.get(k)? - o.at[k - 1])).collect(); x.sort(); x.get(x.len() / 2).map_or(-1., |&q| q as f32 / 120.) }).collect();
        println!("  seconds per section {at:.0?}");
    }
    println!("{:?}", t0.elapsed());
}
