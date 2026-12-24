//! Three covers. Each one is drawn from the dates that were typed in.
use crate::{cal::*, draw::*, font::Font, sheet::*};
use std::f64::consts::PI;

pub fn colors(k: usize) -> (Rgb, Rgb) { [(0xd2560a, 0x1d6b48), (0x2c3a8c, 0xb07400), (0xb02a2f, 0x1f5a45)][k.min(2)] }

pub fn cover(c: &Config, f: &[Font], w: f64, h: f64, all: &[(u32, u32, usize)]) -> Page {
    match c.cover { 0 => mandarin(c, f, w, h, all), 1 => windows(c, f, w, h, all), _ => jumper(c, f, w, h) }
}
/// Up to two centred lines, made smaller until they fit; very long words may break, over up to three lines. No letter is left out.
fn title(p: &mut Page, f: &[Font], s: &str, x: f64, y: f64, w: f64, tall: f64, size: f64, font: usize, color: Rgb) {
    for (least, most, broken) in [(2.6, 2, false), (0.5, 3, true)] {
        let mut z = size;
        while z >= least {
            let l = wrap(&f[font], s, z, w);
            let whole = broken || s.split(' ').all(|q| f[font].width(q, z) <= w);
            if l.len() <= most && whole && l.len() as f64 * z * 1.16 <= tall {
                let y = y - 1.5 + z * 0.33 - (l.len().max(1) - 1) as f64 * z * 0.58;
                for (i, t) in l.iter().enumerate() { mid(p, f, x, y + i as f64 * z * 1.16, z, font, color, t) }
                return;
            }
            z *= 0.96;
        }
    }
}
fn per_month(all: &[(u32, u32, usize)]) -> [usize; 12] { let mut n = [0; 12]; for e in all { n[e.0 as usize - 1] += 1 } n }

/// A mandarin cut across: twelve segments, one pip for each date of that month.
fn mandarin(c: &Config, f: &[Font], w: f64, h: f64, all: &[(u32, u32, usize)]) -> Page {
    let mut p = Page::new();
    let (x, y, r) = (w / 2., 41.5, 25.5);
    let leaf = |p: &mut Page, a: f64, l: f64, wd: f64, col: Rgb, vein: Rgb| {
        let (s, k) = a.sin_cos();
        let (ox, oy) = (x + 0.5, y - r + 1.);
        let t = |u: f64, v: f64| (ox + u * k - v * s, oy + u * s + v * k);
        let (a0, a1, a2, a3) = (t(0., 0.), t(l * 0.3, -wd), t(l * 0.75, -wd * 0.8), t(l, 0.));
        let (b1, b2) = (t(l * 0.75, wd * 0.6), t(l * 0.3, wd));
        p.push(Op::Fill(vec![P::M(a0.0, a0.1), P::C(a1.0, a1.1, a2.0, a2.1, a3.0, a3.1), P::C(b1.0, b1.1, b2.0, b2.1, a0.0, a0.1), P::Z], col));
        let e = t(l * 0.86, 0.);
        p.push(Op::Line { path: seg(a0.0, a0.1, e.0, e.1), color: vein, width: 0.25, dash: 0. });
    };
    leaf(&mut p, -0.42, 21., 5.6, 0x1d6b48, 0x8fc3a4);
    leaf(&mut p, -2.75, 14., 4.2, 0x2f8a5e, 0xa9d6b9);
    p.push(Op::Fill(circle(x, y, r), 0xe06a0c));
    p.push(Op::Fill(circle(x, y, r - 1.5), 0xffefd2));
    let n = per_month(all);
    for m in 0..12 {
        let a = -PI / 2. + (m as f64 + 0.5) * PI / 6.;
        let at = |rad: f64, da: f64| (x + rad * (a + da).cos(), y + rad * (a + da).sin());
        let (ri, ro) = (2.4, r - 2.7);
        let g = |rad: f64| PI / 12. - 0.42 / rad;
        // Outer edge drawn as an arc through short chords, corners softened.
        let mut q = vec![at(ri, 0.)];
        for i in 0..=8 { q.push(at(ro, g(ro) * (i as f64 / 4. - 1.))) }
        p.push(Op::Fill(round(&q, 1.5), 0xf5911e));
        for (i, &(rad, da)) in [(9.5, 0.), (13., -0.1), (13.4, 0.11), (17., 0.02), (17.4, -0.15), (17.2, 0.17), (20.3, -0.08), (20.4, 0.1)].iter().enumerate() {
            let da = da + ((m * 5 + i * 3) % 7) as f64 * 0.008 - 0.024;
            let (s, e) = (at(rad, da), at(rad + 1.6, da));
            p.push(Op::Line { path: seg(s.0, s.1, e.0, e.1), color: 0xffb65a, width: 0.6, dash: 0. });
        }
        let k = n[m].min(5);
        for i in 0..k {
            let (rad, da) = if k == 1 { (11.6, 0.) } else { [(10.2, 0.), (14.2, -0.1), (14.8, 0.1), (18.6, -0.06), (19., 0.12)][i] };
            let (s, t, l, rr) = (at(rad - 1.5, da), at(rad + 1.7, da), at(rad + 0.7, da - 1.05 / rad), at(rad + 0.7, da + 1.05 / rad));
            let o = at(rad + 2.2, da);
            let _ = t;
            p.push(Op::Fill(vec![P::M(s.0, s.1), P::C(l.0, l.1, l.0 + (o.0 - l.0) * 0.7, l.1 + (o.1 - l.1) * 0.7, o.0, o.1),
                P::C(rr.0 + (o.0 - rr.0) * 0.7, rr.1 + (o.1 - rr.1) * 0.7, rr.0, rr.1, s.0, s.1), P::Z], 0xfffaf0));
        }
    }
    p.push(Op::Fill(circle(x, y, 1.5), 0xffefd2));
    mid(&mut p, f, x, h - 20.5, 15.5, SERIF, 0xd2560a, "2027");
    title(&mut p, f, &c.title, x, h - 11.2, w - 14., 10., 5., SERIF, 0x1d6b48);
    p
}

/// Twelve houses at night with a window for every day. Your days have the light on.
fn windows(c: &Config, f: &[Font], w: f64, h: f64, all: &[(u32, u32, usize)]) -> Page {
    let mut p = Page::new();
    let (x0, y0, pw, ph) = (5., 5., w - 10., h - 12.);
    p.push(Op::Fill(rrect(x0, y0, pw, ph, 2.5), 0x18204f));
    let mut s = 7u32;
    let mut rnd = |n: u32| { s = s.wrapping_mul(1103515245).wrapping_add(12345); (s >> 16) % n };
    for _ in 0..70 {
        let (a, b) = (x0 + 3. + rnd(1000) as f64 / 1000. * (pw - 6.), y0 + 3. + rnd(1000) as f64 / 1000. * 33.);
        if (b > y0 + 6. && b < y0 + 21. && (a - w / 2. - 3.).abs() < 25.) || (!c.title.is_empty() && b > y0 + 21. && b < y0 + 32.5 && (a - w / 2.).abs() < 27.) { continue }
        p.push(Op::Fill(circle(a, b, 0.16 + rnd(3) as f64 * 0.07), 0xdfe5ff));
    }
    // Moon: a disc with the sky laid over it.
    p.push(Op::Fill(circle(x0 + pw - 10., y0 + 10., 4.6), 0xfff0c2));
    p.push(Op::Fill(circle(x0 + pw - 11.9, y0 + 9., 4.1), 0x18204f));
    mid(&mut p, f, w / 2. - 5., y0 + 18.4, 15., SERIF, 0xfff6dd, "2027");
    title(&mut p, f, &c.title, w / 2., y0 + 28., pw - 10., 9.6, 4.8, SERIF, 0xffcf5c);
    let tw = (pw - 6.) / 6.;
    let base = y0 + ph;
    for m in 0..12usize {
        let front = m >= 6;
        let x = x0 + 3. + (m % 6) as f64 * tw + 0.35;
        let bw = tw - 0.7;
        let lift = [3.0, 0.4, 4.4, 1.6, 3.6, 0.8, 0.6, 3.2, 1.2, 4.0, 0.2, 2.6][m];
        let ground = if front { base - 2.6 } else { base - 27.6 };
        let roof = ground - 20.6 - lift * 0.55;
        let col = if front { [0x3a4791, 0x33407f, 0x424f9b][m % 3] } else { [0x2a3570, 0x303b7a, 0x263066][m % 3] };
        let snow = 0xf3f6ff;
        match m % 4 {
            0 => { p.push(Op::Fill(poly(&[(x, roof), (x + bw / 2., roof - 3.), (x + bw, roof)]), col));
                p.push(Op::Fill(round(&[(x - 0.4, roof + 0.3), (x + bw / 2., roof - 3.5), (x + bw + 0.4, roof + 0.3), (x + bw + 0.1, roof + 0.7), (x + bw / 2., roof - 2.2), (x - 0.1, roof + 0.7)], 0.3), snow)) }
            1 => { p.push(Op::Fill(rect(x + bw * 0.62, roof - 2.4, 1.5, 2.6), col)); p.push(Op::Fill(rrect(x + bw * 0.62 - 0.2, roof - 2.9, 1.9, 0.8, 0.35), snow));
                p.push(Op::Fill(rrect(x - 0.3, roof - 0.6, bw + 0.6, 1.1, 0.5), snow)) }
            2 => { p.push(Op::Line { path: seg(x + bw * 0.3, roof, x + bw * 0.3, roof - 3.4), color: 0x9aa6dd, width: 0.22, dash: 0. });
                p.push(Op::Line { path: seg(x + bw * 0.3 - 1., roof - 2.6, x + bw * 0.3 + 1., roof - 2.6), color: 0x9aa6dd, width: 0.22, dash: 0. });
                p.push(Op::Fill(rrect(x - 0.3, roof - 0.6, bw + 0.6, 1.1, 0.5), snow)) }
            _ => { p.push(Op::Fill(rect(x + 1.2, roof - 1.7, bw - 2.4, 1.9), col)); p.push(Op::Fill(rrect(x + 0.9, roof - 2.2, bw - 1.8, 0.9, 0.4), snow));
                p.push(Op::Fill(rrect(x - 0.3, roof - 0.5, 1.6, 0.9, 0.4), snow)); p.push(Op::Fill(rrect(x + bw - 1.3, roof - 0.5, 1.6, 0.9, 0.4), snow)) }
        }
        p.push(Op::Fill(rect(x, roof, bw, base - roof - 2.), col));
        let (gx, gy) = ((bw - 1.) / 4., 2.42);
        for d in 1..=days(YEAR, m as u32 + 1) {
            let i = d - 1;
            let (a, b) = (x + 0.5 + gx * (i % 4) as f64 + gx * 0.2, roof + 1.5 + gy * (i / 4) as f64);
            let lit = all.iter().any(|e| (e.0, e.1) == (m as u32 + 1, d));
            if lit { p.push(Op::Fill(rrect(a - 0.3, b - 0.3, gx * 0.6 + 0.6, 2.2, 0.4), 0xa87b32)); }
            p.push(Op::Fill(rect(a, b, gx * 0.6, 1.6), if lit { 0xffd35e } else if front { 0x222c66 } else { 0x1b2455 }));
        }
        // Snow on the ground in front of each row.
        if m == 5 || m == 11 {
            let g = if front { base - 2.9 } else { base - 27.9 };
            let c0 = if front { 0xf3f6ff } else { 0xc4cdf0 };
            if front { p.push(Op::Fill(vec![P::M(x0, g + 0.6), P::C(x0 + pw * 0.3, g - 1.4, x0 + pw * 0.6, g + 1.6, x0 + pw, g - 0.4), P::L(x0 + pw, base - 2.5),
                P::C(x0 + pw, base - 1., x0 + pw - 1., base, x0 + pw - 2.5, base), P::L(x0 + 2.5, base), P::C(x0 + 1., base, x0, base - 1., x0, base - 2.5), P::Z], c0)) }
            else { p.push(Op::Fill(vec![P::M(x0, g), P::C(x0 + pw * 0.3, g + 1.6, x0 + pw * 0.7, g - 1.4, x0 + pw, g + 0.4), P::L(x0 + pw, g + 2.2), P::L(x0, g + 2.2), P::Z], c0));
                p.push(Op::Fill(rect(x0, g + 2.1, pw, 3.), 0x18204f)) }
        }
    }
    p
}

const DIGITS: [[&str; 9]; 3] = [
    ["#####", "...##", "...##", "...##", "#####", "##...", "##...", "##...", "#####"], // 2
    ["#####", "##.##", "##.##", "##.##", "##.##", "##.##", "##.##", "##.##", "#####"], // 0
    ["#####", "...##", "...##", "..##.", "..##.", ".##..", ".##..", ".##..", ".##.."], // 7
];
const FLAKE: [&str; 9] = ["....#....", ".#.###.#.", "..#.#.#..", ".#.###.#.", "####.####", ".#.###.#.", "..#.#.#..", ".#.###.#.", "....#...."];
const FIR: [&str; 8] = ["...#...", "..###..", "...#...", "..###..", ".#####.", "..###..", ".#####.", "###.###"];

/// Knitted: every stitch is a V. The title sits on a sewn-in label.
fn jumper(c: &Config, f: &[Font], w: f64, h: f64) -> Page {
    let mut p = Page::new();
    let (x0, y0, pw, ph) = (5., 5., w - 10., h - 12.);
    let cols = 33usize;
    let sw = pw / cols as f64;
    let rows = (ph / (sw * 0.86)).round() as usize;
    let sh = ph / rows as f64;
    p.push(Op::Fill(rrect(x0 - 0.4, y0 - 0.4, pw + 0.8, ph + 0.8, 1.6), 0x861a22));
    let mut g = vec![vec![0u8; cols]; rows];
    let mut put = |r: usize, c: usize, art: &[&str], v: u8| for (i, l) in art.iter().enumerate() { for (j, ch) in l.bytes().enumerate() { if ch == b'#' && r + i < rows && c + j < cols { g[r + i][c + j] = v } } };
    let zig = "#...#...#...#...#...#...#...#...#"; let zag = ".#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#."; let zog = "..#...#...#...#...#...#...#...#..";
    let dots = "#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#"; let full = "#################################";
    put(1, 0, &[dots], 1);
    put(3, 0, &[full, zig, zag, zog], 2);
    put(5, 0, &[zig, zag, zog], 1);
    for k in 0..3 { put(10, 1 + k * 11, &FLAKE, 1) }
    put(20, 0, &[dots], 2);
    for (k, d) in [0, 1, 0, 2].into_iter().enumerate() { put(23, 2 + k * 8, &DIGITS[d], 1) }
    put(33, 0, &[dots], 2);
    for k in 0..4 { put(rows - 14, 1 + k * 8, &FIR, 2) }
    put(rows - 5, 0, &[zog, zag, zig], 1);
    put(rows - 1, 0, &[dots], 1);
    let mut v: [Vec<P>; 3] = Default::default();
    for r in 0..rows { for k in 0..cols {
        let (x, y) = (x0 + k as f64 * sw, y0 + r as f64 * sh);
        let q = &mut v[g[r][k] as usize];
        let (a, b, e) = ((x + sw * 0.24, y - sh * 0.02), (x + sw * 0.5, y + sh * 0.84), (x + sw * 0.76, y - sh * 0.02));
        q.extend([P::M(a.0, a.1 + 0.25), P::L(b.0, b.1 + 0.1), P::L(e.0, e.1 + 0.25)]);
    } }
    for (path, color) in v.into_iter().zip([0xc2333a, 0xfff4e4, 0x9fd0b4]) { p.push(Op::Line { path, color, width: sw * 0.4, dash: 0. }) }
    if !c.title.is_empty() {
        // Between the year and the firs.
        let (top, bot) = (y0 + 35. * sh, y0 + (rows as f64 - 15.) * sh);
        let hh = (bot - top)
            .clamp(7.6, 11.);
        let lw = (f[SERIF].width(&c.title, 4.6) + 10.).clamp(24., pw - 8.);
        let (lx, ly) = (w / 2. - lw / 2., (top + bot) / 2. - hh / 2.);
        p.push(Op::Fill(rrect(lx, ly, lw, hh, 0.8), 0xfff4e4));
        p.push(Op::Line { path: rrect(lx + 0.9, ly + 0.9, lw - 1.8, hh - 1.8, 0.4), color: 0xb02a2f, width: 0.25, dash: 0.9 });
        title(&mut p, f, &c.title, w / 2., ly + hh / 2. + 1.5, lw - 5., hh - 2.6, 4.6, SERIF, 0x1f5a45);
    }
    p
}
