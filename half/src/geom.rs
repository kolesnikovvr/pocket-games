//! Lines. A half sheet is 1024 units along the fold and 768 deep. A point is (d, s): d is the distance
//! from the fold, s the position along it. Both halves and both fold directions share this system.

pub const DEPTH: f32 = 768.0;
pub const ALONG: f32 = 1024.0;
/// Size of the storage grid in units.
pub const Q: f32 = 3.0;
pub const MAX_D: i16 = 256;
pub const MAX_S: i16 = 341;

pub type P = (f32, f32);
pub type G = (i16, i16);

/// Points on the grid. A point stored twice in a row is a sharp corner.
#[derive(Clone, Debug, PartialEq, Default)]
pub struct Stroke {
    pub crayon: bool,
    pub closed: bool,
    pub pts: Vec<G>,
}

fn dist(a: P, b: P) -> f32 {
    ((a.0 - b.0).powi(2) + (a.1 - b.1).powi(2)).sqrt()
}
fn lerp(a: P, b: P, t: f32) -> P {
    (a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t)
}
fn length(p: &[P]) -> f32 {
    p.windows(2).map(|w| dist(w[0], w[1])).sum()
}
pub fn grid(p: P) -> G {
    (
        ((p.0 / Q).round() as i32).clamp(0, MAX_D as i32) as i16,
        ((p.1 / Q).round() as i32).clamp(0, MAX_S as i32) as i16,
    )
}
fn units(g: G) -> P {
    (g.0 as f32 * Q, g.1 as f32 * Q)
}
fn inside(p: P) -> bool {
    p.0 >= 0.0 && p.0 <= DEPTH && p.1 >= 0.0 && p.1 <= ALONG
}

/// Cuts a raw line at the paper's edges and at the fold.
fn clip(raw: &[P]) -> Vec<Vec<P>> {
    let edge = |mut a: P, mut b: P| {
        // a is inside, b is outside
        for _ in 0..16 {
            let m = lerp(a, b, 0.5);
            if inside(m) { a = m } else { b = m }
        }
        a
    };
    let mut runs = vec![];
    let mut cur: Vec<P> = vec![];
    for (i, &p) in raw.iter().enumerate() {
        if inside(p) {
            if cur.is_empty() && i > 0 {
                cur.push(edge(p, raw[i - 1]));
            }
            cur.push(p);
        } else if let Some(&last) = cur.last() {
            cur.push(edge(last, p));
            runs.push(std::mem::take(&mut cur));
        }
    }
    if !cur.is_empty() {
        runs.push(cur);
    }
    runs
}

fn resample(p: &[P], step: f32) -> Vec<P> {
    let mut out = vec![p[0]];
    let mut need = step;
    for w in p.windows(2) {
        let l = dist(w[0], w[1]);
        let mut at = need;
        while at <= l {
            out.push(lerp(w[0], w[1], at / l));
            at += step;
        }
        need = at - l;
    }
    let last = *p.last().unwrap();
    if dist(*out.last().unwrap(), last) > step * 0.4 || out.len() == 1 {
        out.push(last);
    } else {
        *out.last_mut().unwrap() = last;
    }
    out
}

fn blur(p: &mut [P], passes: usize, closed: bool, hold: &[usize]) {
    let n = p.len();
    if n < 3 {
        return;
    }
    let mut held = vec![false; n];
    for &h in hold {
        held[h] = true;
    }
    if !closed {
        held[0] = true;
        held[n - 1] = true;
    }
    for _ in 0..passes {
        let old = p.to_vec();
        for i in 0..n {
            if !held[i] {
                let (a, b, c) = (old[(i + n - 1) % n], old[i], old[(i + 1) % n]);
                p[i] = ((a.0 + 2.0 * b.0 + c.0) / 4.0, (a.1 + 2.0 * b.1 + c.1) / 4.0);
            }
        }
    }
}

fn corners(p: &[P], closed: bool) -> Vec<usize> {
    let (n, k) = (p.len(), 4usize);
    if n < 2 * k + 3 {
        return vec![];
    }
    let turn = |i: usize| -> f32 {
        if !closed && (i < k || i + k >= n) {
            return 0.0;
        }
        let (a, b, c) = (p[(i + n - k) % n], p[i], p[(i + k) % n]);
        let (u, v) = ((b.0 - a.0, b.1 - a.1), (c.0 - b.0, c.1 - b.1));
        (u.0 * v.1 - u.1 * v.0).atan2(u.0 * v.0 + u.1 * v.1).abs()
    };
    let t: Vec<f32> = (0..n).map(turn).collect();
    let mut out: Vec<usize> = vec![];
    for i in 0..n {
        if t[i] < 1.15 {
            continue;
        }
        let best = (0..=2 * k).all(|j| {
            let o = (i + n + j - k) % n;
            t[o] < t[i] || (t[o] == t[i] && o >= i)
        });
        if best {
            out.push(i);
        }
    }
    out
}

/// A loop that is nearly an ellipse is pulled half way to a true one.
fn rounder(p: &mut [P]) {
    let n = p.len() as f32;
    let c = p.iter().fold((0.0, 0.0), |a, b| (a.0 + b.0 / n, a.1 + b.1 / n));
    let (mut xx, mut xy, mut yy) = (0.0, 0.0, 0.0);
    for q in p.iter() {
        let (x, y) = (q.0 - c.0, q.1 - c.1);
        xx += x * x / n;
        xy += x * y / n;
        yy += y * y / n;
    }
    let ang = 0.5 * (2.0 * xy).atan2(xx - yy);
    let (co, si) = (ang.cos(), ang.sin());
    let va = xx * co * co + 2.0 * xy * co * si + yy * si * si;
    let vb = xx + yy - va;
    let (a, b) = ((2.0 * va).sqrt(), (2.0 * vb.max(0.0)).sqrt());
    if b < 4.0 {
        return;
    }
    let to: Vec<P> = p
        .iter()
        .map(|q| {
            let (x, y) = (q.0 - c.0, q.1 - c.1);
            let (u, v) = (x * co + y * si, -x * si + y * co);
            let f = (v / b).atan2(u / a);
            let (u, v) = (a * f.cos(), b * f.sin());
            (c.0 + u * co - v * si, c.1 + u * si + v * co)
        })
        .collect();
    let err = (p.iter().zip(&to).map(|(x, y)| dist(*x, *y).powi(2)).sum::<f32>() / n).sqrt();
    if err / (a * b).sqrt() < 0.16 {
        for (x, y) in p.iter_mut().zip(to) {
            *x = lerp(*x, y, 0.55);
        }
    }
}

/// A line that is nearly straight is made straighter.
fn straighter(p: &mut [P]) {
    let (a, b) = (p[0], *p.last().unwrap());
    let l = dist(a, b);
    if l < 50.0 {
        return;
    }
    let off = |q: P| ((b.0 - a.0) * (q.1 - a.1) - (b.1 - a.1) * (q.0 - a.0)) / l;
    if p.iter().all(|q| off(*q).abs() < l * 0.045) {
        let nrm = (-(b.1 - a.1) / l, (b.0 - a.0) / l);
        for q in p.iter_mut() {
            let o = off(*q) * 0.7;
            *q = (q.0 - nrm.0 * o, q.1 - nrm.1 * o);
        }
    }
}

/// Moves an end that stops just short of the fold onto it, bending the line near that end.
fn reach_fold(p: &mut [P], snaps: &[f32]) {
    let e = p[0];
    let near = snaps.iter().copied().min_by(|a, b| (a - e.1).abs().total_cmp(&(b - e.1).abs()));
    let to = match near {
        Some(s) if e.0 < 44.0 && (s - e.1).abs() < 36.0 => (0.0, s),
        _ if e.0 < 24.0 => (0.0, e.1),
        _ => return,
    };
    let delta = (to.0 - e.0, to.1 - e.1);
    let m = 14.min(p.len() - 1);
    for j in 0..m {
        let w = 1.0 - j as f32 / m as f32;
        let w = w * w * (3.0 - 2.0 * w);
        p[j].0 = (p[j].0 + delta.0 * w).max(0.0);
        p[j].1 += delta.1 * w;
    }
}

fn rdp(p: &[P], tol: f32, keep: &mut Vec<P>) {
    // keeps everything but the last point
    let (a, b) = (p[0], *p.last().unwrap());
    let l = dist(a, b);
    let (mut far, mut at) = (0.0, 0);
    for (i, q) in p.iter().enumerate().take(p.len() - 1).skip(1) {
        let t = if l > 0.0 {
            (((q.0 - a.0) * (b.0 - a.0) + (q.1 - a.1) * (b.1 - a.1)) / (l * l)).clamp(0.0, 1.0)
        } else {
            0.0
        };
        let o = dist(*q, lerp(a, b, t));
        if o > far {
            far = o;
            at = i;
        }
    }
    if far > tol {
        rdp(&p[..=at], tol, keep);
        rdp(&p[at..], tol, keep);
    } else {
        keep.push(a);
    }
}

fn thin(p: &[P], hold: &[usize], closed: bool, tol: f32) -> Vec<G> {
    let mut p = p.to_vec();
    if closed {
        p.push(p[0]);
    }
    let mut cuts = vec![0];
    cuts.extend(hold.iter().copied().filter(|h| *h > 0 && *h < p.len() - 1));
    cuts.push(p.len() - 1);
    let mut out: Vec<G> = vec![];
    for (i, w) in cuts.windows(2).enumerate() {
        let mut keep = vec![];
        rdp(&p[w[0]..=w[1]], tol, &mut keep);
        if i > 0 && out.last() != Some(&grid(keep[0])) {
            out.push(grid(keep[0]));
        }
        for (j, k) in keep.iter().enumerate() {
            let g = grid(*k);
            if (i > 0 && j == 0) || out.last() != Some(&g) {
                out.push(g);
            }
        }
    }
    let end = grid(*p.last().unwrap());
    if !closed && out.last() != Some(&end) {
        out.push(end);
    }
    if closed {
        while out.len() > 1 && out.last() == out.first() {
            out.pop();
        }
    }
    out
}

fn tidy_run(run: &[P], crayon: bool, snaps: &[f32]) -> Stroke {
    let len = length(run);
    if len < 12.0 || run.len() < 2 {
        let c = run.iter().fold((0.0, 0.0), |a, b| (a.0 + b.0, a.1 + b.1));
        let n = run.len() as f32;
        return Stroke { crayon, closed: false, pts: vec![grid((c.0 / n, c.1 / n))] };
    }
    let mut p = resample(run, (len / 3000.0).max(if len < 90.0 { 3.0 } else { 6.0 }));
    let (a, b) = (p[0], *p.last().unwrap());
    let closed = !crayon && len > 90.0 && a.0 > 2.0 && b.0 > 2.0 && p.len() > 12 && dist(a, b) < (len * 0.11).max(26.0);
    if closed {
        let n = p.len() as f32 - 1.0;
        for (i, q) in p.iter_mut().enumerate() {
            let t = 0.5 - i as f32 / n;
            *q = (q.0 + (b.0 - a.0) * t, q.1 + (b.1 - a.1) * t);
        }
        p.pop();
    }
    blur(&mut p, 2, closed, &[]);
    let mut hold = if crayon { vec![] } else { corners(&p, closed) };
    if closed && !hold.is_empty() {
        let first = hold[0];
        p.rotate_left(first);
        hold.iter_mut().for_each(|h| *h -= first);
    }
    blur(&mut p, ((len / 55.0) as usize).clamp(2, 11), closed, &hold);
    if closed && hold.is_empty() {
        rounder(&mut p);
    }
    if !closed && !crayon {
        if hold.is_empty() {
            straighter(&mut p);
        } else {
            let mut cuts = vec![0];
            cuts.extend(&hold);
            cuts.push(p.len() - 1);
            for w in cuts.windows(2) {
                if w[1] > w[0] + 2 {
                    straighter(&mut p[w[0]..=w[1]]);
                }
            }
        }
        if len > 60.0 {
            reach_fold(&mut p, snaps);
            p.reverse();
            reach_fold(&mut p, snaps);
            p.reverse();
        }
    }
    Stroke { crayon, closed, pts: thin(&p, &hold, closed, if crayon { 5.0 } else { 1.7 }) }
}

/// Raw pointer positions in, flattering strokes out. `snaps` are line ends of the other half.
pub fn tidy(raw: &[P], crayon: bool, snaps: &[f32]) -> Vec<Stroke> {
    let mut clean: Vec<P> = vec![];
    for &(d, s) in raw {
        if !d.is_finite() || !s.is_finite() {
            continue;
        }
        let q = (d.clamp(-2000.0, 4000.0), s.clamp(-2000.0, 4000.0));
        if clean.last().map_or(true, |l| dist(*l, q) > 0.8) {
            clean.push(q);
        }
    }
    clip(&clean).iter().map(|r| tidy_run(r, crayon, snaps)).collect()
}

/// Fewer points, used only when a link would become too long.
pub fn coarser(s: &Stroke, tol: f32) -> Stroke {
    if s.pts.len() < 3 {
        return s.clone();
    }
    let (mut p, mut hold) = (vec![], vec![]);
    for g in &s.pts {
        let u = units(*g);
        if p.last() == Some(&u) {
            hold.push(p.len() - 1);
        } else {
            p.push(u);
        }
    }
    let mut out = Stroke { crayon: s.crayon, closed: s.closed, pts: thin(&p, &hold, s.closed, tol) };
    if out.closed && out.pts.len() < 3 {
        out.closed = false;
    }
    out
}

/// Length of a stroke in units.
pub fn size(s: &Stroke) -> f32 {
    let u: Vec<P> = s.pts.iter().map(|g| units(*g)).collect();
    length(&u)
}

/// Where the lines of a half meet the fold.
pub fn ends(h: &[Stroke]) -> Vec<f32> {
    let mut out = vec![];
    for s in h.iter().filter(|s| !s.crayon && !s.closed && s.pts.len() > 1) {
        for g in [s.pts[0], *s.pts.last().unwrap()] {
            if g.0 == 0 {
                out.push(g.1 as f32 * Q);
            }
        }
    }
    out
}

fn spline(p: &[P], cyclic: bool, out: &mut Vec<P>) {
    let n = p.len();
    if n < 2 {
        out.extend(p);
        return;
    }
    let get = |i: isize| -> P {
        if cyclic {
            p[i.rem_euclid(n as isize) as usize]
        } else if i < 0 {
            (2.0 * p[0].0 - p[1].0, 2.0 * p[0].1 - p[1].1)
        } else if i >= n as isize {
            (2.0 * p[n - 1].0 - p[n - 2].0, 2.0 * p[n - 1].1 - p[n - 2].1)
        } else {
            p[i as usize]
        }
    };
    for i in 0..(if cyclic { n } else { n - 1 }) as isize {
        let (a, b, c, d) = (get(i - 1), get(i), get(i + 1), get(i + 2));
        let k = |x: P, y: P| dist(x, y).sqrt().max(0.01);
        let (t1, t2, t3) = (k(a, b), k(b, c), k(c, d));
        let tan = |x: f32, y: f32, z: f32, ta: f32, tb: f32, by: f32| {
            by * ((y - x) / ta - (z - x) / (ta + tb) + (z - y) / tb)
        };
        let m1 = (tan(a.0, b.0, c.0, t1, t2, t2), tan(a.1, b.1, c.1, t1, t2, t2));
        let m2 = (tan(b.0, c.0, d.0, t2, t3, t2), tan(b.1, c.1, d.1, t2, t3, t2));
        let steps = (dist(b, c) / 7.0).ceil().clamp(1.0, 60.0) as usize;
        for j in 0..steps {
            let t = j as f32 / steps as f32;
            let (t2, t3) = (t * t, t * t * t);
            let h = (2.0 * t3 - 3.0 * t2 + 1.0, t3 - 2.0 * t2 + t, 3.0 * t2 - 2.0 * t3, t3 - t2);
            out.push((
                h.0 * b.0 + h.1 * m1.0 + h.2 * c.0 + h.3 * m2.0,
                h.0 * b.1 + h.1 * m1.1 + h.2 * c.1 + h.3 * m2.1,
            ));
        }
    }
    out.push(if cyclic { p[0] } else { p[n - 1] });
}

/// The line as it is inked: (d, s, width).
pub fn ink(s: &Stroke) -> Vec<(f32, f32, f32)> {
    let mut p: Vec<P> = s.pts.iter().map(|g| units(*g)).collect();
    if p.len() == 1 {
        return vec![(p[0].0, p[0].1, if s.crayon { 46.0 } else { 17.0 })];
    }
    let sharp = p.windows(2).any(|w| w[0] == w[1]);
    let mut line = vec![];
    if s.closed && !sharp && p.len() > 2 {
        spline(&p, true, &mut line);
    } else {
        if s.closed {
            p.push(p[0]);
        }
        let mut from = 0;
        for i in 1..=p.len() {
            if i == p.len() || p[i] == p[i - 1] {
                if i - from > 1 {
                    spline(&p[from..i], false, &mut line);
                }
                from = i;
            }
        }
    }
    if line.is_empty() {
        line.push(p[0]);
    }
    if s.crayon {
        return line.iter().map(|q| (q.0, q.1, 46.0)).collect();
    }
    let total = length(&line);
    let (from_fold, to_fold) = (s.pts[0].0 == 0, s.pts.last().unwrap().0 == 0);
    let run = 46f32.min(total * 0.4).max(1.0);
    let phase = (s.pts[0].0 * 7 + s.pts[0].1) as f32;
    let (mut at, mut last) = (0.0, line[0]);
    line.iter()
        .map(|&q| {
            at += dist(last, q);
            last = q;
            let mut near = f32::MAX;
            if !s.closed && !from_fold {
                near = at;
            }
            if !s.closed && !to_fold {
                near = near.min(total - at);
            }
            let t = (near / run).clamp(0.0, 1.0);
            let edge = if s.closed { 1.0 } else { (at.min(total - at) / 60.0).clamp(0.0, 1.0) };
            (q.0, q.1, 10.5 * (0.45 + 0.55 * t * (2.0 - t)) + 1.6 * edge * (at / 75.0 + phase).sin())
        })
        .collect()
}
