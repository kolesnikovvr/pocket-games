//! The few functions we need, written out so that every machine gets the same bits.

/// Sine for small angles (the boat never leans past about half a radian).
pub fn sin(a: f32) -> f32 {
    let s = a * a;
    a * (1.0 - s / 6.0 * (1.0 - s / 20.0 * (1.0 - s / 42.0)))
}

pub fn cos(a: f32) -> f32 {
    let s = a * a;
    1.0 - s / 2.0 * (1.0 - s / 12.0 * (1.0 - s / 30.0 * (1.0 - s / 56.0)))
}

/// Turns (x, y) by the angle whose sine and cosine are given.
pub fn turn(x: f32, y: f32, s: f32, c: f32) -> (f32, f32) {
    (c * x - s * y, s * x + c * y)
}

#[derive(Clone)]
pub struct Rng(u64);

impl Rng {
    pub fn new(seed: u64) -> Self {
        Rng(seed ^ 0x6f76_6572_626f_6f21)
    }
    pub fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }
    pub fn below(&mut self, n: u32) -> u32 {
        (((self.next() >> 32) * n as u64) >> 32) as u32
    }
}
