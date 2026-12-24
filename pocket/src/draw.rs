//! The one list of drawing commands that both the SVG preview and the PDF are written from. Units: mm, y down.
#[derive(Clone, Copy)]
pub enum P { M(f64, f64), L(f64, f64), C(f64, f64, f64, f64, f64, f64), Z }
pub type Rgb = u32;
pub enum Op {
    Fill(Vec<P>, Rgb),
    Line { path: Vec<P>, color: Rgb, width: f64, dash: f64 },
    Text { x: f64, y: f64, size: f64, font: usize, color: Rgb, s: String },
}
pub type Page = Vec<Op>;

const K: f64 = 0.5522847498;
pub fn circle(x: f64, y: f64, r: f64) -> Vec<P> { ellipse(x, y, r, r) }
pub fn ellipse(x: f64, y: f64, a: f64, b: f64) -> Vec<P> {
    let (p, q) = (a * K, b * K);
    vec![P::M(x + a, y), P::C(x + a, y + q, x + p, y + b, x, y + b), P::C(x - p, y + b, x - a, y + q, x - a, y),
        P::C(x - a, y - q, x - p, y - b, x, y - b), P::C(x + p, y - b, x + a, y - q, x + a, y), P::Z]
}
pub fn poly(p: &[(f64, f64)]) -> Vec<P> {
    let mut v: Vec<P> = p.iter().enumerate().map(|(i, q)| if i == 0 { P::M(q.0, q.1) } else { P::L(q.0, q.1) }).collect();
    v.push(P::Z);
    v
}
pub fn rect(x: f64, y: f64, w: f64, h: f64) -> Vec<P> { poly(&[(x, y), (x + w, y), (x + w, y + h), (x, y + h)]) }
/// A closed polygon with every corner rounded by up to `r`.
pub fn round(p: &[(f64, f64)], r: f64) -> Vec<P> {
    let n = p.len();
    let mut v = vec![];
    for i in 0..n {
        let (a, b, c) = (p[(i + n - 1) % n], p[i], p[(i + 1) % n]);
        let go = |t: (f64, f64)| {
            let (dx, dy) = (t.0 - b.0, t.1 - b.1);
            let l = (dx * dx + dy * dy).sqrt();
            let k = r.min(l / 2.) / l;
            (b.0 + dx * k, b.1 + dy * k)
        };
        let (s, e) = (go(a), go(c));
        v.push(if i == 0 { P::M(s.0, s.1) } else { P::L(s.0, s.1) });
        let m = |q: (f64, f64)| (q.0 + (b.0 - q.0) * K, q.1 + (b.1 - q.1) * K);
        let (c1, c2) = (m(s), m(e));
        v.push(P::C(c1.0, c1.1, c2.0, c2.1, e.0, e.1));
    }
    v.push(P::Z);
    v
}
pub fn rrect(x: f64, y: f64, w: f64, h: f64, r: f64) -> Vec<P> { round(&[(x, y), (x + w, y), (x + w, y + h), (x, y + h)], r) }
pub fn seg(x: f64, y: f64, x2: f64, y2: f64) -> Vec<P> { vec![P::M(x, y), P::L(x2, y2)] }
