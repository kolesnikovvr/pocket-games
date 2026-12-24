//! Every wall is a pure function of a point: colour(x, y). Units: 1100 x 450 from x = -150, the playable part is x 220..580.
pub type C = [f32; 3];
pub const WALL_W: i32 = 1100;
pub const WALL_H: i32 = 450;

#[derive(Clone, Copy)]
pub struct Wall {
    pub kind: u8,
    pub pal: [u32; 6],
    pub s: f32,
    pub seed: u32,
    pub ox: f32,
    pub oy: f32,
    pub nook: Nook,
}
/// a poster that asks for few strokes from a creature that fits it: 0 none, 1 tall, 2 wide
#[derive(Clone, Copy, PartialEq)]
pub struct Nook {
    pub kind: u8,
    pub look: u8,
    pub x: f32,
    pub y: f32,
}
pub const NO_NOOK: Nook = Nook { kind: 0, look: 0, x: 0., y: 0. };
impl Nook {
    pub fn half(&self) -> (f32, f32) { match self.kind { 1 => (48., 98.), 2 => (84., 58.), _ => (0., 0.) } }
}
/// walls without a rhythm: nobody can tell one chip from another, so the judge does not insist on it
pub fn irregular(kind: u8) -> bool { matches!(kind, 14 | 17 | 20 | 21) }

pub fn rgb(h: u32) -> C {
    [(h >> 16 & 255) as f32 / 255., (h >> 8 & 255) as f32 / 255., (h & 255) as f32 / 255.]
}
pub fn hash(i: i32, j: i32, s: u32) -> f32 {
    let mut h = (i as u32).wrapping_mul(0x9E37_79B1) ^ (j as u32).wrapping_mul(0x85EB_CA77) ^ s.wrapping_mul(0xC2B2_AE3D);
    h ^= h >> 15;
    h = h.wrapping_mul(0x2C1B_3C6D);
    h ^= h >> 12;
    h = h.wrapping_mul(0x297A_2D39);
    h ^= h >> 15;
    (h & 0xFF_FFFF) as f32 / 16_777_216.
}
fn md(a: f32, b: f32) -> f32 {
    a - (a / b).floor() * b
}
fn mix(a: C, b: C, t: f32) -> C {
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}
fn len(x: f32, y: f32) -> f32 {
    (x * x + y * y).sqrt()
}
fn ell(x: f32, y: f32, a: f32, b: f32) -> bool {
    (x / a) * (x / a) + (y / b) * (y / b) < 1.
}

pub fn color(w: &Wall, px: f32, py: f32) -> C {
    let p = |i: usize| rgb(w.pal[i]);
    if w.nook.kind > 0 {
        let (hw, hh) = w.nook.half();
        let (u, v) = (px - w.nook.x, py - w.nook.y);
        if u.abs() < hw && v.abs() < hh {
            if u.abs() > hw - 5. || v.abs() > hh - 5. { return [0.97, 0.94, 0.86]; }
            let (t, paper) = (v / hh, [0.97, 0.94, 0.86]);
            let r = hw.min(hh);
            let d = len(u + hw * 0.12, v + hh * 0.2);
            return match w.nook.look {
                // sun over two fields
                0 => if d < r * 0.34 { paper } else if t < 0.15 { p(1) } else if t < 0.5 { p(0) } else { p(2) },
                // target and stripes
                1 => if d < r * 0.3 { p(2) } else if d < r * 0.62 { paper } else if t < 0.42 { p(0) } else if md(u, 64.) < 32. { p(1) } else { p(2) },
                // slanted bands
                _ => { let k = md(v - u * 0.5 + 75., 150.); if k < 50. { p(1) } else if k < 64. { paper } else if k < 108. { p(0) } else { p(2) } }
            };
        }
    }
    let (x, y) = (px / w.s + w.ox, py / w.s + w.oy);
    let sd = w.seed;
    match w.kind {
        // two-tone hallway
        0 => {
            if py < 214. { p(0) } else if py < 230. { p(2) } else if py < 236. { p(3) } else { p(1) }
        }
        // broad stripes
        1 => if md(x, 88.) < 44. { p(0) } else { p(1) },
        // ribbon stripes
        2 => {
            let u = md(x, 78.);
            if u < 30. { p(0) } else if u < 38. { p(2) } else if u < 58. { p(1) } else if u < 66. { p(2) } else { p(0) }
        }
        // dots
        3 => {
            let (cw, ch) = (62., 54.);
            let j = (y / ch).floor();
            let u = md(x + if j as i32 & 1 == 1 { cw / 2. } else { 0. }, cw) - cw / 2.;
            let v = md(y, ch) - ch / 2.;
            let d = len(u, v);
            if d < 19. { p(1) } else { p(0) }
        }
        // bathroom tiles
        4 => {
            let t = 46.;
            let (i, j) = ((x / t).floor() as i32, (y / t).floor() as i32);
            if md(x, t) < 5. || md(y, t) < 5. { p(3) } else {
                let h = hash(i, j, sd);
                if h < 0.3 { p(1) } else if h < 0.48 { p(2) } else { p(0) }
            }
        }
        // argyle
        5 => {
            let (a, b) = ((x + y * 0.62) / 58., (x - y * 0.62) / 58.);
            let (fa, fb) = (md(a + 0.5, 1.) - 0.5, md(b + 0.5, 1.) - 0.5);
            if fa.abs() < 0.035 || fb.abs() < 0.035 { p(2) } else if (a.floor() + b.floor()) as i32 & 1 == 0 { p(0) } else { p(1) }
        }
        // planks
        6 => {
            let t = 42.;
            let j = (y / t).floor() as i32;
            let xx = x + hash(j, 7, sd) * 300.;
            let i = (xx / 128.).floor() as i32;
            if md(y, t) < 3.5 || md(xx, 128.) < 3.5 { p(3) } else {
                let h = hash(i, j, sd);
                let (u, v) = (md(xx, 128.) - 30. - 60. * hash(i, j, sd + 1), md(y, t) - 23.);
                if h > 0.45 && ell(u, v, 11., 7.) { p(3) } else if h < 0.38 { p(0) } else if h < 0.7 { p(1) } else { p(2) }
            }
        }
        // bookshelf
        7 => {
            let t = 104.;
            let j = (y / t).floor() as i32;
            let v = md(y, t);
            if v > 92. { return if v < 96. { p(5) } else { p(4) }; }
            // books: cells of 27 units, edge wobble
            let cw = 27.;
            let mut i = (x / cw).floor() as i32;
            let e = i as f32 * cw + 9. * hash(i, j, sd + 3);
            if x < e { i -= 1; }
            let top = 12. + 26. * hash(i, j, sd + 5);
            if v < top { return p(3); }
            let h = (hash(i, j, sd + 9) * 5.) as i32;
            let base = [p(0), p(1), p(2), p(5), p(0)][h.rem_euclid(5) as usize];
            let band = hash(i, j, sd + 11) > 0.45 && v > top + 12. && v < top + 21.;
            if band { p(4) } else { base }
        }
        // lamp rings
        8 => {
            let d = len(px - 400., (py - 225.) * 1.05) / w.s;
            let k = (d / 31.) as usize;
            let k = if k > 5 { 3 + (k & 1) * 2 } else { k };
            p(k)
        }
        // fish scales
        9 => {
            let (cw, ch) = (56., 28.);
            // the lowest scale on top
            let j0 = (y / ch).floor() as i32;
            for dj in [1, 0, -1] {
                let j = j0 + dj;
                let sh = if j & 1 == 0 { 0. } else { cw / 2. };
                let i = ((x + sh) / cw).floor();
                let u = x + sh - (i + 0.5) * cw;
                let v = y - j as f32 * ch;
                let d = len(u, v);
                if v <= 0.01 || d > cw / 2. {
                    if d <= cw / 2. && v > -0.01 { } else { continue; }
                }
                let c = match (j.rem_euclid(3), 0) { (0, _) => p(0), (1, _) => p(1), _ => p(2) };
                return if d > cw / 2. - 5. { p(3) } else { c };
            }
            p(3)
        }
        // brick
        10 => {
            let (bw, bh) = (62., 30.);
            let j = (y / bh).floor() as i32;
            let xx = x + if j & 1 == 0 { 0. } else { bw / 2. };
            let i = (xx / bw).floor() as i32;
            if md(xx, bw) < 4.5 || md(y, bh) < 4.5 { p(3) } else {
                let h = hash(i, j, sd);
                if h < 0.5 { p(0) } else if h < 0.8 { p(1) } else { p(2) }
            }
        }
        // tartan
        11 => {
            let band = |u: f32| { let m = md(u, 96.); if m < 38. { 1 } else if m > 62. && m < 70. { 2 } else { 0 } };
            let (a, b) = (band(x), band(y));
            if a == 2 || b == 2 { return p(3); }
            match a + b { 0 => p(0), 1 => p(1), _ => p(2) }
        }
        // chevrons
        12 => {
            let z = (md(x, 72.) - 36.).abs();
            let k = ((y + z * 0.9) / 22.).floor() as i32;
            p(k.rem_euclid(3) as usize)
        }
        // window light over stripes
        13 => {
            let st = md(x, 64.) < 32.;
            let u = px + py * 0.45 - 330.;
            let (cx, cy) = (md(u, 116.), md(py - 40., 128.));
            let lit = u > 0. && u < 232. && py > 40. && py < 424. && cx > 9. && cx < 107. && cy > 9. && cy < 119.;
            match (st, lit) { (true, false) => p(0), (false, false) => p(1), (true, true) => p(2), _ => p(3) }
        }
        // leaves on stems
        14 => {
            let cw = 74.;
            let i = (x / cw).floor() as i32;
            let u = md(x, cw) - cw / 2. + 7. * (y / 34. + i as f32).sin();
            let ph = hash(i, 1, sd) * 60.;
            for side in [-1.0f32, 1.] {
                let yy = y + ph + if side > 0. { 27. } else { 0. };
                let j = (yy / 54.).floor() as i32;
                let v = md(yy, 54.) - 27.;
                let (lx, ly) = (u * side - 19., v + 7.);
                let (c, s) = (0.83, 0.56);
                let (a, b) = (lx * c - ly * s, lx * s + ly * c);
                if ell(a, b, 20., 9.5) {
                    return if hash(i * 2 + side as i32, j, sd) < 0.35 { p(3) } else { p(1) };
                }
            }
            if u.abs() < 2.6 { p(2) } else { p(0) }
        }
        // quilt of equally light colours
        15 => {
            let t = 52.;
            let (i, j) = ((x / t).floor() as i32, (y / t).floor() as i32);
            let k = (i + 2 * j + (hash(i, j, sd) * 1.6) as i32).rem_euclid(5);
            p(k as usize)
        }
        // landscapes in frames
        16 => {
            let (gx, gy) = (md(x - 330., 156.), md(y - 30. - 65. * md((x - 330.).div_euclid(156.), 2.), 142.));
            if gx > 132. || gy > 116. { return if md(x, 26.) < 13. { p(0) } else { mix(p(0), [1.; 3], 0.38) }; }
            if gx < 9. || gx > 123. || gy < 9. || gy > 107. { return p(5); }
            let q = (x - 330.).div_euclid(156.) * 1.7 + (y * 0.007).floor();
            if gy > 80. + 9. * (gx / 20. + q).sin() { p(1) }
            else if gy > 56. + 13. * (gx / 27. + 2. + q).sin() { p(2) }
            else if len(gx - 86., gy - 31.) < 14. { p(4) }
            else { p(3) }
        }
        // terrazzo
        17 => {
            let t = 38.;
            let (i0, j0) = ((x / t).floor() as i32, (y / t).floor() as i32);
            for i in i0 - 1..=i0 + 1 {
                for j in j0 - 1..=j0 + 1 {
                    let (cx, cy) = ((i as f32 + 0.25 + 0.5 * hash(i, j, sd)) * t, (j as f32 + 0.25 + 0.5 * hash(i, j, sd + 1)) * t);
                    let a = hash(i, j, sd + 2) * 6.283;
                    let (dx, dy) = (x - cx, y - cy);
                    let r = 9. + 6. * hash(i, j, sd + 3);
                    let mut inside = true;
                    for k in 0..5 {
                        let b = a + k as f32 * 1.2566;
                        if dx * b.cos() + dy * b.sin() > r * (0.7 + 0.5 * hash(i * 5 + k, j, sd + 4)) { inside = false; break; }
                    }
                    if inside { return p(1 + (hash(i, j, sd + 6) * 4.) as usize % 4); }
                }
            }
            p(0)
        }
        // jars on a kitchen shelf
        18 => {
            let t = 108.;
            let j = (y / t).floor() as i32;
            let v = md(y, t);
            if v > 98. { return p(5); }
            let cw = 50.;
            let i = (x / cw).floor() as i32;
            let u = md(x, cw) - cw / 2.;
            let k = (hash(i, j, sd) * 3.) as i32;
            let c = 1 + (hash(i, j, sd + 1) * 3.) as usize % 3;
            let b = 98. - v; // height above the shelf
            match k {
                0 => { if u.abs() < 19. && b < 48. { return if b > 14. && b < 34. { p(4) } else { p(c) }; }
                       if u.abs() < 15. && b < 58. { return p(5); } }
                1 => { let d = len(u, b - 25.); if d < 25. { return if d < 14. { p(4) } else { p(c) }; } }
                _ => { if u.abs() < 11. && b < 40. || ell(u, b - 40., 11., 9.) || u.abs() < 5. && b < 70. { return if b > 62. { p(5) } else { p(c) }; } }
            }
            p(0)
        }
        // seventies arches
        19 => {
            let (cw, ch) = (112., 124.);
            let i = (x / cw).floor() as i32;
            let yy = y + if i & 1 == 0 { 0. } else { ch / 2. };
            let u = md(x, cw) - cw / 2.;
            let v = md(yy, ch) - 58.;
            let d = if v < 0. { len(u, v) } else { u.abs() };
            let k = (d / 11.5) as usize;
            if k < 5 { p(k) } else { p(4) }
        }
        // big daisies
        20 => {
            let (cw, ch) = (104., 92.);
            let j = (y / ch).floor() as i32;
            let xx = x + if j & 1 == 0 { 0. } else { cw / 2. };
            let i = (xx / cw).floor() as i32;
            let (u, v) = (md(xx, cw) - cw / 2., md(y, ch) - ch / 2.);
            let d = len(u, v);
            if d < 13. { return p(3); }
            let a = v.atan2(u) + hash(i, j, sd) * 1.;
            let r = 31. + 15. * (a * 6.).cos();
            if d < r { if (i + j) & 1 == 0 { p(1) } else { p(2) } } else { p(0) }
        }
        // cards pinned to cork
        21 => {
            let t = 74.;
            let (i0, j0) = ((x / t).floor() as i32, (y / t).floor() as i32);
            for j in (j0 - 1..=j0 + 1).rev() {
                for i in (i0 - 1..=i0 + 1).rev() {
                    let (cx, cy) = ((i as f32 + 0.35 + 0.3 * hash(i, j, sd)) * t, (j as f32 + 0.35 + 0.3 * hash(i, j, sd + 1)) * t);
                    let a = (hash(i, j, sd + 2) - 0.5) * 0.9;
                    let (dx, dy) = (x - cx, y - cy);
                    let (u, v) = (dx * a.cos() + dy * a.sin(), dy * a.cos() - dx * a.sin());
                    let tall = hash(i, j, sd + 3) < 0.5;
                    let (hw, hh) = if tall { (24., 32.) } else { (33., 23.) };
                    if u.abs() < hw && v.abs() < hh {
                        if len(u, v + hh - 7.) < 4. { return p(4); }
                        let c = 1 + (hash(i, j, sd + 4) * 3.) as usize % 3;
                        return if v > hh * 0.25 { p(5) } else { p(c) };
                    }
                }
            }
            p(0)
        }
        // stained glass
        22 => {
            let t = 58.;
            let (i0, j0) = ((x / t).floor() as i32, (y / t).floor() as i32);
            let (mut a, mut b, mut k) = (1e9f32, 1e9f32, (0, 0));
            let mut pa = (0., 0.);
            let mut pb = (0., 0.);
            for i in i0 - 2..=i0 + 2 {
                for j in j0 - 2..=j0 + 2 {
                    let c = ((i as f32 + 0.15 + 0.7 * hash(i, j, sd)) * t, (j as f32 + 0.15 + 0.7 * hash(i, j, sd + 1)) * t);
                    let d = len(x - c.0, y - c.1);
                    if d < a { b = a; pb = pa; a = d; pa = c; k = (i, j); } else if d < b { b = d; pb = c; }
                }
            }
            let e = (b * b - a * a) / (2. * len(pa.0 - pb.0, pa.1 - pb.1).max(1.));
            if e < 3. { p(5) } else { p((hash(k.0, k.1, sd + 2) * 5.) as usize % 5) }
        }
        // gallery: pictures over stripes
        _ => {
            let (cw, ch) = (104., 118.);
            let i = (x / cw).floor() as i32;
            let yy = y + hash(i, 3, sd) * 90.;
            let j = (yy / ch).floor() as i32;
            let (u, v) = (md(x, cw) - cw / 2., md(yy, ch) - ch / 2.);
            let (hw, hh) = (30. + 12. * hash(i, j, sd), 32. + 16. * hash(i, j, sd + 1));
            if u.abs() < hw && v.abs() < hh {
                if u.abs() > hw - 6. || v.abs() > hh - 6. { return p(5); }
                return match (hash(i, j, sd + 2) * 4.) as i32 {
                    0 => if len(u, v) < 17. { p(2) } else { p(4) },
                    1 => if v > 4. + u * 0.4 { p(3) } else { p(4) },
                    2 => if md(v, 20.) < 10. { p(2) } else { p(3) },
                    _ => if u > 0. { p(2) } else if v > 0. { p(4) } else { p(3) },
                };
            }
            if md(x, 26.) < 13. { p(0) } else { p(1) }
        }
    }
}

/// RGBA raster, two pixels a unit, starting at unit x0. Only pixels on an edge are supersampled.
pub fn raster(w: &Wall, x0: i32, vw: i32, out: &mut Vec<u8>) {
    let (rw, rh) = ((vw * 2) as usize, (WALL_H * 2) as usize);
    let pack = |c: C| ((c[0] * 255. + 0.5) as u32) << 16 | ((c[1] * 255. + 0.5) as u32) << 8 | (c[2] * 255. + 0.5) as u32;
    let mut one = vec![0u32; rw * rh];
    for j in 0..rh {
        for i in 0..rw {
            one[j * rw + i] = pack(color(w, x0 as f32 + (i as f32 + 0.5) / 2., (j as f32 + 0.5) / 2.));
        }
    }
    out.clear();
    out.resize(rw * rh * 4, 255);
    for j in 0..rh {
        for i in 0..rw {
            let c = one[j * rw + i];
            let edge = (i > 0 && one[j * rw + i - 1] != c) || (i + 1 < rw && one[j * rw + i + 1] != c)
                || (j > 0 && one[(j - 1) * rw + i] != c) || (j + 1 < rh && one[(j + 1) * rw + i] != c);
            let v = if edge {
                let mut s = [0f32; 3];
                for a in 0..3 {
                    for b in 0..3 {
                        let q = color(w, x0 as f32 + (i as f32 + (a as f32 + 0.5) / 3.) / 2., (j as f32 + (b as f32 + 0.5) / 3.) / 2.);
                        for k in 0..3 { s[k] += q[k] / 9.; }
                    }
                }
                pack(s)
            } else { c };
            let o = (j * rw + i) * 4;
            out[o] = (v >> 16) as u8;
            out[o + 1] = (v >> 8) as u8;
            out[o + 2] = v as u8;
        }
    }
}
