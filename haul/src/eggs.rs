//! The 24 eggs and the last one. Names and looks live in the page; everything that moves is here.

#[derive(Clone, Copy, Debug)]
pub struct Egg {
    pub region: u8,
    /// Chance weight inside its region.
    pub weight: u32,
    /// Half of the short axis.
    pub r: f64,
    pub mass: f64,
    /// Long axis divided by short axis.
    pub long: f64,
    /// 0 is an oval, 1 is close to a box.
    pub boxy: f64,
    /// Centre of mass offset along the long axis, in r.
    pub lop: f64,
    pub bounce: f64,
    /// Share of gravity that acts on it.
    pub grav: f64,
    /// Strength of the kicks from inside.
    pub kick: f64,
    /// Damage multiplier.
    pub thin: f64,
}

const fn e(region: u8, weight: u32, r: f64, mass: f64, long: f64) -> Egg {
    Egg { region, weight, r, mass, long, boxy: 0.0, lop: 0.0, bounce: 0.12, grav: 1.0, kick: 0.0, thin: 1.0 }
}

pub const KINDS: usize = 24;
pub const LAST: usize = 24;
pub const REGIONS: usize = 6;

pub const EGGS: [Egg; 25] = [
    // Cabbage Rows
    e(0, 10, 0.80, 1.2, 1.22),
    e(0, 8, 0.75, 1.3, 1.45),
    e(0, 6, 0.62, 0.7, 1.12),
    Egg { lop: 0.42, ..e(0, 2, 0.90, 1.5, 1.25) },
    // Puddle End
    e(1, 10, 1.05, 1.1, 1.15),
    e(1, 8, 0.74, 1.6, 1.70),
    e(1, 6, 0.86, 2.3, 1.20),
    Egg { kick: 3.2, ..e(1, 2, 0.92, 1.5, 1.25) },
    // Cracked Patio
    Egg { boxy: 0.75, ..e(2, 10, 0.80, 1.5, 1.10) },
    Egg { boxy: 0.6, ..e(2, 8, 1.00, 2.7, 1.20) },
    e(2, 6, 0.80, 2.8, 1.04),
    Egg { thin: 1.12, ..e(2, 2, 0.85, 1.2, 1.55) },
    // Dropped Ice Cream
    e(3, 10, 0.95, 1.7, 1.08),
    e(3, 8, 1.25, 2.6, 1.20),
    Egg { boxy: 0.8, ..e(3, 6, 0.95, 1.2, 1.25) },
    Egg { lop: 0.45, ..e(3, 2, 1.15, 2.4, 1.20) },
    // Toadstool Ring
    Egg { bounce: 0.72, thin: 0.75, ..e(4, 10, 0.95, 1.5, 1.10) },
    Egg { kick: 3.2, thin: 0.7, ..e(4, 8, 0.72, 1.1, 1.25) },
    Egg { grav: 0.45, ..e(4, 6, 1.35, 1.5, 1.15) },
    Egg { lop: 0.40, bounce: 0.6, thin: 0.7, ..e(4, 2, 1.05, 1.9, 1.40) },
    // Shed Roof
    Egg { kick: 3.4, thin: 0.8, ..e(5, 10, 1.05, 2.7, 1.20) },
    Egg { grav: 0.8, thin: 0.7, ..e(5, 8, 1.55, 1.7, 1.12) },
    Egg { boxy: 0.7, thin: 0.7, ..e(5, 6, 1.15, 4.0, 1.15) },
    Egg { kick: 3.2, thin: 0.7, ..e(5, 2, 1.00, 1.9, 1.60) },
    // The last egg
    Egg { thin: 0.42, ..e(6, 1, 2.2, 5.5, 1.22) },
];

/// The egg everybody gets in the endless run.
pub const ENDLESS: Egg = e(0, 1, 0.9, 1.5, 1.22);
