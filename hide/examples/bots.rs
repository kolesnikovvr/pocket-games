// what every scripted player scores: bots [first day, days]; ONLY=8,18 names rooms; RUNS=20
use act_like_wallpaper::{bots::*, rooms::*};
use std::thread;
fn main() {
    let a: Vec<i32> = std::env::args().skip(1).map(|v| v.parse().unwrap()).collect();
    let list: Vec<(i32, Room)> = if a.is_empty() { (1..=24).map(|k| (k, room(k as usize - 1))).collect() } else { (0..a[1]).map(|k| (a[0] + k, daily(a[0] + k))).collect() };
    let only = std::env::var("ONLY").unwrap_or_default();
    let list: Vec<_> = list.into_iter().filter(|(k, _)| only.is_empty() || only.split(',').any(|v| v == k.to_string())).collect();
    let runs: usize = std::env::var("RUNS").ok().and_then(|v| v.parse().ok()).unwrap_or(20);
    println!("room kind eyes pass | flat noise3 noise7 shifted blank | careful min med | ordinary q10 q25 q50 q75 q90 pass% | poster med pass% | weak q25 q50 q75 pass% fourth-try%");
    for ch in list.chunks(2) {
        let hs: Vec<_> = ch.iter().map(|&(k, r)| thread::spawn(move || {
            let mut g = Rng(k as u64 * 977 + 5);
            let mut many = |n: usize, f: &mut dyn FnMut(&mut Rng) -> f32| { let mut v: Vec<f32> = (0..n).map(|_| f(&mut g)).collect(); v.sort_by(f32::total_cmp); v };
            let c = many(3, &mut |g| paint(&r, CAREFUL, 1., g));
            let o = many(runs, &mut |g| paint(&r, ORDINARY, 1., g));
            let n = if r.wall.nook.kind > 0 { many(runs, &mut |g| paint_nook(&r, ORDINARY, g)) } else { vec![] };
            let w = many(runs / 2, &mut |g| paint(&r, WEAK, 1., g));
            let w3 = many(runs / 2, &mut |g| paint(&r, WEAK, 1.6, g));
            let z = many(1, &mut |g| noise(&r, 3., 500, g))[0];
            let z7 = many(1, &mut |g| noise(&r, 7., 90, g))[0];
            let p = |v: f32| (v * 100.).round() as i32;
            let q = |v: &Vec<f32>, t: f32| if v.is_empty() { 0 } else { p(v[((v.len() - 1) as f32 * t) as usize]) };
            let win = |v: &Vec<f32>, m: f32| if v.is_empty() { 0 } else { 100 * v.iter().filter(|s| **s >= m).count() / v.len() };
            format!("{:4} {:3} {} {:3} | {:3} {:3} {:3} {:3} {:3} | {:3} {:3} | {:3} {:3} {:3} {:3} {:3} {:4}% | {:3} {:4}% | {:3} {:3} {:3} {:4}% {:4}%", k, r.wall.kind, r.eyes, p(r.pass),
                p(flat(&r)), p(z), p(z7), p(misplaced(&r, 25., 17.)), p({ let mut g = act_like_wallpaper::game::Game::new(r, false); g.judge() }), q(&c, 0.), q(&c, 0.5),
                q(&o, 0.1), q(&o, 0.25), q(&o, 0.5), q(&o, 0.75), q(&o, 0.9), win(&o, r.pass), q(&n, 0.5), win(&n, r.pass), q(&w, 0.25), q(&w, 0.5), q(&w, 0.75), win(&w, r.pass), win(&w3, (r.pass - 0.12).max(r.floor)))
        })).collect();
        for h in hs { println!("{}", h.join().unwrap()); }
    }
}
