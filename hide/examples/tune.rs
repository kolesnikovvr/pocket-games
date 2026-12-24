// Pass marks from what an ordinary painter scores. tune > src/rooms.in; tune year > src/marks.in
use act_like_wallpaper::{bots::*, rooms::*};
use std::thread;
// ONLY=irregular, KIND=7 or ROOMS=9,10 keeps the other marks
fn skip(r: &Room) -> bool { if let Ok(k) = std::env::var("KIND") { return k != r.wall.kind.to_string(); } std::env::var("ONLY").is_ok() && !act_like_wallpaper::wall::irregular(r.wall.kind) }
/// how many of a hundred first tries should get through, room by room
const AIM: [i32; 24] = [96, 95, 93, 92, 88, 82, 80, 85, 72, 68, 65, 68, 64, 60, 58, 60, 54, 52, 50, 48, 46, 44, 42, 40];
fn mark(r: &Room, aim: f32, runs: usize, g: &mut Rng) -> (i32, i32, i32) {
    let mut o: Vec<f32> = (0..runs).map(|_| paint(r, ORDINARY, 1., g)).collect();
    o.sort_by(f32::total_cmp);
    let want = (o[((runs as f32 * (1. - aim)) as usize).min(runs - 1)] * 100.).floor() as i32;
    let trick = (flat(r).max(noise(r, 3., 500, g)).max(if act_like_wallpaper::wall::irregular(r.wall.kind) { 0. } else { noise(r, 7., 90, g) }) * 100.).ceil() as i32 + 3;
    (want.max(trick).clamp(50, 88), want, trick)
}
fn main() {
    if std::env::args().nth(1).as_deref() == Some("year") {
        let day = |d: i32| { let r = daily(d); if skip(&r) { return (r.pass * 100.).round() as i32; } mark(&r, 0.55, 9, &mut Rng(d as u64 * 31 + 7)).0 - 3 };
        let mut v = vec![0; YEAR];
        for d in (0..YEAR).step_by(2) {
            let h = thread::spawn(move || day(d as i32 + 2));
            v[d] = day(d as i32 + 1);
            v[d + 1] = h.join().unwrap();
        }
        println!("{v:?}");
        return;
    }
    let mut out = vec![];
    for k in (0..24).step_by(2) {
        let f = |k: usize| {
            let r = room(k);
            if skip(&r) || std::env::var("ROOMS").is_ok_and(|v| !v.split(',').any(|q| q == (k + 1).to_string())) { return ((r.pass * 100.).round() as i32, (r.floor * 100.).round() as i32); }
            let m = mark(&room(k), AIM[k] as f32 / 100., 60, &mut Rng(k as u64 + 3));
            // a wall everybody manages keeps a friendly mark
            (m.0.min(match k { 0 => 66, 1 => 68, 2 | 3 => 70, 4..=6 => 72, 7 => 84, 14 => 88, 15 => 84, 20 => 70, 21 => 84, _ => 80 }).max(m.2 - 1), m.2 - 1)
        };
        let h = thread::spawn(move || f(k + 1));
        out.push(f(k));
        out.push(h.join().unwrap());
    }
    println!("{out:?}");
}
