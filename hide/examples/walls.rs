// contact sheet of walls as a PPM: walls <out> [first daily]
use act_like_wallpaper::{game::Game, rooms::*};
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let day: Option<i32> = a.get(2).map(|v| v.parse().unwrap());
    let (cw, ch) = (180usize, 225usize);
    let mut o = vec![255u8; cw * 8 * ch * 3 * 3];
    for k in 0..24 {
        let mut g = Game::new(match day { Some(d) => daily(d + k as i32), None => room(k) }, false);
        for j in 0..ch { for i in 0..cw {
            let s = (j * 4 * 720 + i * 4) * 4;
            let d = ((k / 8 * ch + j) * cw * 8 + k % 8 * cw + i) * 3;
            let on = g.on_body(220. + i as f32 * 2., j as f32 * 2.);
            let edge = on && !(g.on_body(220. + i as f32 * 2. + 4., j as f32 * 2.) && g.on_body(216. + i as f32 * 2., j as f32 * 2.) && g.on_body(220. + i as f32 * 2., j as f32 * 2. + 4.) && g.on_body(220. + i as f32 * 2., j as f32 * 2. - 4.));
            for c in 0..3 { o[d + c] = if edge { 255 } else { g.wall[s + c] }; }
        } }
        g.judge();
    }
    let mut f = format!("P6\n{} {}\n255\n", cw * 8, ch * 3).into_bytes();
    f.extend(o);
    std::fs::write(&a[1], f).unwrap();
}
