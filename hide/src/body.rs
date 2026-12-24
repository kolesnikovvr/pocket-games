//! The creature: four poses of the same area, so that no pose is a smaller target.
pub const BW: usize = 160;
pub const BH: usize = 184;
pub const AREA: f32 = 8000.;
/// what an unpainted creature looks like
pub const BLANK: [u8; 3] = [0xF6, 0xF1, 0xEC];

fn cap(x: f32, y: f32, a: (f32, f32), b: (f32, f32), ra: f32, rb: f32) -> f32 {
    let (dx, dy) = (b.0 - a.0, b.1 - a.1);
    let l = dx * dx + dy * dy;
    let t = if l > 0. { (((x - a.0) * dx + (y - a.1) * dy) / l).clamp(0., 1.) } else { 0. };
    ((x - a.0 - dx * t).powi(2) + (y - a.1 - dy * t).powi(2)).sqrt() - ra - (rb - ra) * t
}
fn smin(a: f32, b: f32, k: f32) -> f32 {
    let h = (k - (a - b).abs()).max(0.) / k;
    a.min(b) - h * h * k * 0.25
}
fn shape(pose: usize, x: f32, y: f32) -> f32 {
    let parts: &[((f32, f32), (f32, f32), f32, f32)] = match pose {
        0 => &[((0., -22.), (0., 20.), 31., 41.), ((-17., -52.), (-24., -66.), 9., 7.), ((17., -52.), (24., -66.), 9., 7.),
               ((-19., 58.), (-22., 62.), 14., 12.), ((19., 58.), (22., 62.), 14., 12.)],
        1 => &[((-27., 8.), (27., 10.), 35., 37.), ((-42., -22.), (-52., -34.), 10., 7.), ((-18., -24.), (-14., -38.), 10., 7.),
               ((58., 22.), (68., 8.), 11., 7.)],
        2 => &[((0., -4.), (0., 16.), 30., 32.), ((0., -36.), (0., -36.), 25., 25.), ((-14., -54.), (-22., -68.), 9., 6.), ((14., -54.), (22., -68.), 9., 6.),
               ((-24., -6.), (-56., -30.), 13., 12.), ((24., -6.), (56., -30.), 13., 12.), ((-17., 34.), (-38., 62.), 16., 13.), ((17., 34.), (38., 62.), 16., 13.)],
        _ => &[((0., -44.), (0., 46.), 28., 31.), ((-14., -66.), (-19., -78.), 8., 6.), ((14., -66.), (19., -78.), 8., 6.),
               ((-24., 6.), (-34., 22.), 10., 9.), ((24., 6.), (34., 22.), 10., 9.)],
    };
    let mut d = 1e9;
    for p in parts { d = smin(d, cap(x, y, p.0, p.1, p.2, p.3), 9.); }
    d
}
pub fn scale(pose: usize) -> f32 {
    let mut n = 0;
    for j in -110..110 { for i in -110..110 { if shape(pose, i as f32 + 0.5, j as f32 + 0.5) < 0. { n += 1; } } }
    (AREA / n as f32).sqrt()
}
/// coverage 0..255 at two pixels a unit
pub fn mask(pose: usize) -> Vec<u8> {
    let s = scale(pose);
    let mut m = vec![0u8; BW * BH * 4];
    for j in 0..BH * 2 {
        for i in 0..BW * 2 {
            let (x, y) = ((i as f32 + 0.5) / 2. - BW as f32 / 2., (j as f32 + 0.5) / 2. - BH as f32 / 2.);
            let d = shape(pose, x / s, y / s) * s * 2.;
            m[j * BW * 2 + i] = ((0.5 - d).clamp(0., 1.) * 255.) as u8;
        }
    }
    m
}
