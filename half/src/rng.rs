/// Small seeded generator (splitmix).
pub struct Rng(u64);
impl Rng {
    pub fn new(seed: u32) -> Self {
        Rng((seed as u64 ^ 0x9E37_79B9).wrapping_mul(0xD134_2543_DE82_EF95))
    }
    pub fn next(&mut self) -> u32 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ z >> 30).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ z >> 27).wrapping_mul(0x94D0_49BB_1331_11EB);
        (z ^ z >> 31) as u32
    }
    pub fn below(&mut self, n: u32) -> u32 {
        ((self.next() as u64 * n as u64) >> 32) as u32
    }
    /// Uniform in -a..a.
    pub fn near(&mut self, a: f32) -> f32 {
        (self.next() as f32 / 4294967296.0 * 2.0 - 1.0) * a
    }
}
