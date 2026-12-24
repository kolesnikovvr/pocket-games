//! Gale Force Laundry: the rules. No I/O here; `api` is the browser door.
pub mod api;
pub mod blow;
pub mod run;
pub mod search;

/// Small splitmix generator. Every use gets its own stream so that a seed always
/// deals the same laundry, whatever the player did before.
#[derive(Clone)]
pub struct Rng(pub u64);
impl Rng {
    pub fn new(seed: u32, purpose: u32, a: u32, b: u32) -> Rng {
        let mut r = Rng(seed as u64 ^ ((purpose as u64) << 32) ^ ((a as u64) << 40) ^ ((b as u64) << 52));
        r.next();
        r
    }
    pub fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
    pub fn below(&mut self, n: usize) -> usize {
        (((self.next() >> 32) * n as u64) >> 32) as usize
    }
    pub fn shuffle<T>(&mut self, v: &mut [T]) {
        for i in (1..v.len()).rev() {
            let j = self.below(i + 1);
            v.swap(i, j);
        }
    }
}
