//! The tower: one handmade level, 12 units wide, ten bathrooms of 24 units each.
use crate::sim::{Mat, Shape, Zone};

pub const W: f32 = 12.0;
pub const FLOOR: f32 = 24.0;
pub const SECTIONS: usize = 10;

pub struct Level {
    pub shapes: Vec<Shape>,
    pub zones: Vec<Zone>,
    /// Index of the base floor of each section, used by calm mode as a checkpoint.
    pub base: [usize; SECTIONS],
    /// Shapes whose vertical extent touches each 4-unit band.
    pub bands: Vec<Vec<u16>>,
    pub hash: u16,
    pub loose: usize,
}

struct B {
    s: Vec<Shape>,
    z: Vec<Zone>,
    y: f32,
    loose: usize,
}

impl B {
    fn poly(&mut self, p: &[(f32, f32)], mat: Mat) -> usize {
        let mut pts = [(0.0, 0.0); 4];
        for (i, q) in p.iter().enumerate() {
            pts[i] = (q.0, q.1 + self.y);
        }
        let mut loose = 0;
        if mat == Mat::Loose {
            self.loose += 1;
            loose = self.loose;
        }
        self.s.push(Shape { pts, n: p.len(), mat, mv: (0.0, 0.0), ph: 0.0, loose, faces: Default::default(), bb: (0.0, 0.0, 0.0, 0.0) });
        self.s.len() - 1
    }
    /// Box from corner to corner, anticlockwise.
    fn b(&mut self, x0: f32, y0: f32, x1: f32, y1: f32, m: Mat) -> usize {
        self.poly(&[(x0, y0), (x1, y0), (x1, y1), (x0, y1)], m)
    }
    /// Shelf by its top edge.
    fn l(&mut self, x0: f32, x1: f32, top: f32, m: Mat) -> usize {
        self.b(x0, top - 0.5, x1, top, m)
    }
    /// Tile patch on the left / right outer wall.
    fn lw(&mut self, y0: f32, y1: f32, m: Mat) {
        self.b(0.0, y0, 0.35, y1, m);
    }
    fn rw(&mut self, y0: f32, y1: f32, m: Mat) {
        self.b(W - 0.35, y0, W, y1, m);
    }
    /// Platform on rails: x0..x1 at `top`, travelling by (dx,dy) and back.
    fn mv(&mut self, x0: f32, x1: f32, top: f32, d: (f32, f32), ph: f32) {
        let i = self.b(x0, top - 0.6, x1, top, Mat::Tile);
        self.s[i].mv = d;
        self.s[i].ph = ph;
    }
    fn zone(&mut self, x0: f32, y0: f32, x1: f32, y1: f32, vy: f32, ph: f32) {
        self.z.push(Zone { x0, y0: y0 + self.y, x1, y1: y1 + self.y, vy, ph });
    }
}

pub fn build() -> Level {
    use Mat::*;
    let mut b = B { s: vec![], z: vec![], y: 0.0, loose: 0 };
    let mut base = [0; SECTIONS];

    // 1. Harvest gold: shelves. Learn to fling, then to stick.
    base[0] = b.b(0.0, -1.0, 12.0, 0.0, Tile);
    b.l(6.0, 10.4, 1.7, Wood);
    b.l(0.8, 5.0, 4.3, Wood);
    b.l(6.0, 10.4, 7.0, Wood);
    b.b(0.0, 7.6, 0.8, 12.0, Tile); // the first wall that holds
    b.l(6.2, 10.6, 12.6, Wood);
    b.l(1.2, 4.7, 15.4, Wood);
    b.l(5.8, 8.6, 18.1, Wood);
    b.l(9.8, 12.0, 20.8, Wood);
    b.rw(21.6, 25.0, Tile);

    // 2. Avocado: glazed tile holds on walls.
    b.y = 24.0;
    base[1] = b.b(0.0, -0.5, 8.6, 0.0, Tile);
    b.b(5.2, 3.8, 6.8, 17.0, Rough);
    b.lw(2.2, 5.0, Tile);
    b.b(4.9, 5.0, 5.2, 8.0, Tile);
    b.lw(8.2, 11.0, Tile);
    b.b(4.9, 11.2, 5.2, 14.0, Tile);
    b.lw(14.2, 17.2, Tile);
    b.rw(18.2, 21.0, Tile);
    b.l(3.6, 5.4, 20.4, Wood);
    b.lw(21.4, 25.0, Tile);

    // 3. Sky blue: hang from the undersides.
    b.y = 48.0;
    base[2] = b.b(3.0, -0.5, 12.0, 0.0, Tile);
    b.l(9.6, 12.0, 4.4, Wood);
    b.b(2.6, 8.4, 12.0, 9.0, Tile);
    b.lw(5.6, 9.6, Tile);
    b.l(3.4, 5.0, 13.0, Wood);
    b.l(0.0, 1.8, 11.0, Wood);
    b.b(0.0, 16.4, 9.4, 17.0, Tile);
    b.rw(13.6, 17.8, Tile);
    b.l(3.6, 6.0, 20.6, Wood);
    b.lw(21.2, 25.0, Tile);

    // 4. Burgundy: soap slides.
    b.y = 72.0;
    base[3] = b.b(3.0, -0.5, 12.0, 0.0, Tile);
    b.b(5.4, 3.0, 6.6, 14.4, Rough);
    b.rw(2.0, 7.0, Soap);
    b.b(6.6, 6.0, 6.9, 10.5, Soap);
    b.rw(9.4, 14.0, Soap);
    b.poly(&[(0.6, 16.6), (4.2, 15.4), (4.2, 15.9), (0.6, 17.1)], Soap);
    b.l(7.8, 10.2, 18.4, Wood);
    b.poly(&[(3.0, 20.6), (6.0, 21.4), (6.0, 21.9), (3.0, 21.1)], Soap);
    b.rw(20.6, 25.0, Tile);

    // 5. Aqua: one squelch stops you in the air.
    b.y = 96.0;
    base[4] = b.b(0.0, -0.5, 9.2, 0.0, Tile);
    b.l(3.6, 5.1, 3.0, Wood);
    b.l(8.0, 9.4, 6.0, Wood);
    b.l(9.9, 12.0, 4.4, Wood); // catches what would drop through the entry hole
    b.l(2.2, 3.6, 8.8, Wood);
    b.l(7.4, 8.7, 11.6, Wood);
    b.l(0.0, 2.6, 14.4, Wood);
    b.poly(&[(5.2, 13.0), (5.9, 13.0), (5.55, 18.8)], Rough);
    b.l(5.9, 7.5, 14.8, Wood);
    b.l(7.6, 9.4, 18.4, Wood);
    b.l(2.6, 4.2, 20.8, Wood);
    b.lw(21.4, 25.0, Tile);

    // 6. Mexican pink: sponges throw you higher than you can jump.
    b.y = 120.0;
    base[5] = b.b(2.8, -0.5, 12.0, 0.0, Tile);
    b.b(8.6, 0.0, 11.4, 0.6, Sponge);
    b.l(3.6, 6.0, 4.2, Wood);
    b.l(3.6, 6.2, 9.0, Wood);
    b.poly(&[(12.0, 9.8), (12.0, 13.0), (8.8, 9.8)], Sponge);
    b.l(0.8, 3.8, 14.0, Wood);
    b.l(5.4, 8.2, 11.6, Sponge);
    b.l(9.2, 12.0, 19.2, Wood);
    b.rw(21.4, 25.0, Tile);

    // 7. Primrose: loose tiles come off.
    b.y = 144.0;
    base[6] = b.b(0.0, -0.5, 9.2, 0.0, Tile);
    b.l(9.6, 11.4, 2.8, Loose);
    b.l(5.8, 7.4, 5.2, Loose);
    b.l(1.8, 3.4, 7.8, Loose);
    b.l(6.0, 7.6, 10.4, Loose);
    b.l(10.0, 12.0, 12.8, Wood);
    b.l(6.2, 7.8, 15.4, Loose);
    b.l(2.6, 4.2, 18.0, Loose);
    b.l(6.6, 8.2, 20.4, Loose);
    b.lw(20.6, 25.0, Tile);

    // 8. Peach: steam lifts.
    b.y = 168.0;
    base[7] = b.b(2.8, -0.5, 12.0, 0.0, Tile);
    b.zone(9.4, 0.0, 11.6, 7.0, 10.0, -1.0);
    b.l(5.2, 8.0, 8.0, Wood);
    b.zone(0.6, 5.0, 2.8, 14.5, 10.0, -1.0);
    b.l(4.4, 6.8, 15.6, Wood);
    b.zone(8.4, 12.5, 9.6, 19.0, 9.0, -1.0);
    b.l(10.4, 12.0, 20.4, Wood);
    b.rw(21.4, 25.0, Tile);

    // 9. Lilac: shower rails.
    b.y = 192.0;
    base[8] = b.b(0.0, -0.5, 9.2, 0.0, Tile);
    b.mv(1.0, 3.0, 3.6, (6.0, 0.0), 0.0);
    b.mv(9.6, 11.4, 5.6, (0.0, 4.6), 0.25);
    b.mv(6.6, 8.4, 12.4, (-5.6, 0.0), 0.0);
    b.l(0.0, 1.6, 15.2, Wood);
    b.mv(4.6, 6.4, 15.0, (0.0, 4.4), 0.5);
    b.mv(8.0, 9.8, 21.0, (-4.4, 0.0), 0.25);
    b.lw(21.4, 25.0, Tile);

    // 10. Porcelain: the overflow, and the throne that causes it.
    b.y = 216.0;
    base[9] = b.b(2.8, -0.5, 12.0, 0.0, Tile);
    b.zone(5.0, 0.0, 7.0, 21.4, -15.0, 0.0);
    b.l(8.6, 10.8, 3.0, Wood);
    b.l(1.4, 3.4, 5.8, Tile);
    b.l(8.8, 11.0, 8.6, Tile);
    b.lw(8.8, 12.4, Soap);
    b.rw(12.0, 15.0, Tile);
    b.l(2.2, 3.8, 14.8, Loose);
    b.mv(8.4, 10.2, 15.6, (0.0, 3.6), 0.0);
    b.l(0.8, 2.6, 19.6, Wood);
    b.b(3.6, 21.4, 8.4, 22.0, Tile);
    b.b(5.2, 22.0, 6.8, 23.4, Throne);

    // Outer walls, plain plaster.
    b.y = 0.0;
    b.b(-2.0, -2.0, 0.0, 275.0, Rough);
    b.b(12.0, -2.0, 14.0, 275.0, Rough);

    b.s.iter_mut().for_each(Shape::prepare);
    let mut bands = vec![vec![]; 72];
    let mut h: u32 = 2166136261;
    for (i, s) in b.s.iter().enumerate() {
        let (mut lo, mut hi) = (f32::MAX, f32::MIN);
        for p in &s.pts[..s.n] {
            lo = lo.min(p.1).min(p.1 + s.mv.1);
            hi = hi.max(p.1).max(p.1 + s.mv.1);
            for v in [p.0, p.1, s.mv.0, s.mv.1, s.ph, s.mat as u8 as f32] {
                h = (h ^ v.to_bits()).wrapping_mul(16777619);
            }
        }
        for (k, band) in bands.iter_mut().enumerate() {
            let y = k as f32 * 4.0 - 4.0;
            if hi > y - 1.6 && lo < y + 5.6 {
                band.push(i as u16);
            }
        }
    }
    for z in &b.z {
        for v in [z.x0, z.x1, z.y0, z.y1, z.vy, z.ph] {
            h = (h ^ v.to_bits()).wrapping_mul(16777619);
        }
    }
    Level { shapes: b.s, zones: b.z, base, bands, hash: (h ^ (h >> 16)) as u16, loose: b.loose }
}
