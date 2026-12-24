//! Everything that can be tuned: ornaments, neighbours, prices.

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Quirk {
    Light,
    Heavy,  // slow, and thuds when you hurry
    Noisy,  // heard from afar unless you tiptoe
    Wide,   // does not fit through narrow gaps
    Slippy, // you slide
    Windy,  // gusts push you
    Tuggy,  // pulls back towards where it lived
    Leaky,  // leaves a trail, so nobody loses you
    Bright, // seen from further, and bushes do not hide you
    Speedy, // on wheels: it never quite stops
}
use Quirk::*;

pub const OBJECTS: usize = 24;
/// (value, quirk); four per yard in the order of the yard drawing.
pub const OBJ: [(f64, Quirk); OBJECTS] = [
    (5.0, Light),   // fishing gnome
    (6.0, Light),   // plastic flamingo
    (8.0, Heavy),   // concrete hedgehog
    (10.0, Light),   // ceramic toad
    (14.0, Noisy),   // wind chime cow
    (16.0, Leaky),   // watering-can elephant
    (19.0, Windy),   // tin sunflower
    (22.0, Leaky),   // moss dolphin
    (30.0, Heavy),   // iron snail
    (34.0, Noisy),   // squeaky duck
    (39.0, Slippy),  // mirror ball
    (45.0, Wide),   // very long dachshund
    (65.0, Speedy), // skating tortoise
    (75.0, Windy),  // balloon rhino
    (85.0, Bright), // disco pineapple
    (95.0, Wide),   // totem of owls
    (140.0, Bright), // lighthouse
    (158.0, Tuggy),  // robot mole
    (178.0, Windy),  // weathercock
    (200.0, Leaky),  // drinking heron
    (300.0, Heavy),  // lion in slippers
    (340.0, Wide),   // marble foot
    (390.0, Tuggy),  // topiary bear
    (440.0, Slippy), // champagne swan
];

pub fn load_factor(q: Quirk) -> f32 {
    match q {
        Light => 0.93,
        Heavy => 0.68,
        Noisy => 0.88,
        Wide => 0.8,
        Slippy => 0.95,
        Windy => 0.88,
        Tuggy => 0.86,
        Leaky => 0.82,
        Bright => 0.86,
        Speedy => 1.25,
    }
}

pub struct Step {
    pub x: f32,
    pub y: f32,
    pub wait: u16,
    pub dir: (f32, f32),
    /// 0 eyes shut, 1 looking, 2 looking for movement only
    pub eye: u8,
}
const fn st(x: f32, y: f32, wait: u16, dx: f32, dy: f32, eye: u8) -> Step {
    Step { x, y, wait, dir: (dx, dy), eye }
}
const D: f32 = std::f32::consts::FRAC_1_SQRT_2;

pub struct Spec {
    pub yard: usize,
    pub speed: f32,
    pub walk: f32,
    pub range: f32,
    pub cos_half: f32,
    pub hear: f32,
    pub patience: i32,
    pub turn: f32,
    /// A lamp calls this neighbour instead of running itself.
    pub calls: Option<usize>,
    pub steps: &'static [Step],
    /// What they do after a few thefts: the same garden, another puzzle.
    pub alt: &'static [Step],
}

pub const GUARDS: usize = 11;
/// Who comes to your garden from each yard.
pub const RAIDER: [usize; 6] = [0, 1, 2, 4, 6, 9];

pub const SPEC: [Spec; GUARDS] = [
    // 0 Mr Snoozle naps in his deckchair and opens his eyes three ways in turn.
    Spec { yard: 0, speed: 3.9, walk: 1.6, range: 6.0, cos_half: 0.84, hear: 0.8, patience: 260, turn: 0.16, calls: None, steps: &[
        st(4.4, 6.5, 290, 1.0, 0.0, 0), st(4.4, 6.5, 100, 1.0, 0.0, 1),
        st(4.4, 6.5, 290, D, -D, 0), st(4.4, 6.5, 100, D, -D, 1),
        st(4.4, 6.5, 290, D, D, 0), st(4.4, 6.5, 100, D, D, 1),
    ], alt: &[
        st(8.4, 8.6, 260, -D, -D, 0), st(8.4, 8.6, 100, -D, -D, 1),
        st(8.4, 8.6, 260, 0.0, -1.0, 0), st(8.4, 8.6, 100, 0.0, -1.0, 1),
        st(8.4, 8.6, 260, -1.0, 0.0, 0), st(8.4, 8.6, 100, -1.0, 0.0, 1),
    ] },
    // 1 Mrs Waters walks her round and looks only at the plant she is watering.
    Spec { yard: 1, speed: 4.2, walk: 1.5, range: 5.4, cos_half: 0.82, hear: 1.0, patience: 300, turn: 0.1, calls: None, steps: &[
        st(6.5, 2.6, 130, 0.0, -1.0, 1), st(9.6, 5.6, 110, 0.0, -1.0, 1), st(6.2, 9.4, 150, D, D, 1),
        st(2.6, 7.4, 130, -D, D, 1), st(4.6, 5.5, 130, 0.0, -1.0, 1),
    ], alt: &[
        st(6.2, 9.4, 130, -D, D, 1), st(9.6, 9.6, 130, 0.0, -1.0, 1), st(9.6, 5.6, 110, -1.0, 0.0, 1),
        st(6.5, 2.6, 150, 1.0, 0.0, 1), st(4.6, 5.5, 110, 0.0, 1.0, 1),
    ] },
    // 2 Brian reads his newspaper and lowers it to turn the page.
    Spec { yard: 2, speed: 4.8, walk: 1.6, range: 7.0, cos_half: 0.8, hear: 0.6, patience: 300, turn: 0.2, calls: None, steps: &[
        st(3.0, 4.4, 330, 1.0, 0.3, 0), st(3.0, 4.4, 90, 1.0, 0.3, 1),
    ], alt: &[
        st(8.6, 9.6, 300, -0.4, -1.0, 0), st(8.6, 9.6, 90, -0.4, -1.0, 1),
    ] },
    // 3 Biscuit sees nothing and hears everything.
    Spec { yard: 2, speed: 5.6, walk: 2.0, range: 0.0, cos_half: 1.0, hear: 1.7, patience: 150, turn: 0.2, calls: None, steps: &[
        st(5.4, 7.4, 600, 1.0, 0.0, 0), st(6.2, 9.4, 240, 0.0, 1.0, 0),
    ], alt: &[
        st(8.4, 7.6, 500, 1.0, 0.0, 0), st(6.0, 5.4, 300, -1.0, 0.0, 0),
    ] },
    // 4 Pim bounces and turns an eighth of a circle each bounce.
    Spec { yard: 3, speed: 4.7, walk: 1.9, range: 4.9, cos_half: 0.87, hear: 0.5, patience: 330, turn: 0.2, calls: None, steps: &[
        st(5.0, 7.0, 58, 1.0, 0.0, 1), st(5.0, 7.0, 58, D, D, 1), st(5.0, 7.0, 58, 0.0, 1.0, 1), st(5.0, 7.0, 58, -D, D, 1),
        st(5.0, 7.0, 58, -1.0, 0.0, 1), st(5.0, 7.0, 58, -D, -D, 1), st(5.0, 7.0, 58, 0.0, -1.0, 1), st(5.0, 7.0, 58, D, -D, 1),
    ], alt: &[
        st(5.0, 7.0, 90, 1.0, 0.0, 1), st(5.0, 7.0, 90, 0.0, -1.0, 1), st(5.0, 7.0, 90, -1.0, 0.0, 1), st(5.0, 7.0, 90, 0.0, 1.0, 1),
    ] },
    // 5 Pom counts against the tree, then turns round and stares: stand still.
    Spec { yard: 3, speed: 4.8, walk: 1.9, range: 7.5, cos_half: 0.7, hear: 0.0, patience: 330, turn: 0.3, calls: None, steps: &[
        st(3.5, 9.5, 280, -1.0, 0.0, 0), st(3.5, 9.5, 110, 1.0, -0.25, 2),
    ], alt: &[
        st(3.5, 9.5, 190, -1.0, 0.0, 0), st(3.5, 9.5, 80, 1.0, -0.25, 2),
    ] },
    // 6 Professor Ohm tinkers with his back to you. His lamps do the looking.
    Spec { yard: 4, speed: 5.0, walk: 2.0, range: 4.6, cos_half: 0.82, hear: 0.7, patience: 340, turn: 0.12, calls: None, steps: &[
        st(4.4, 6.6, 420, 0.0, -1.0, 0), st(4.4, 6.6, 80, 1.0, 0.0, 1),
    ], alt: &[
        st(7.6, 4.6, 360, -1.0, 0.0, 0), st(7.6, 4.6, 80, 0.0, 1.0, 1),
    ] },
    Spec { yard: 4, speed: 0.0, walk: 0.0, range: 6.4, cos_half: 0.93, hear: 0.0, patience: 0, turn: 0.022, calls: Some(6), steps: &[
        st(10.4, 3.5, 170, -1.0, 0.2, 1), st(10.4, 3.5, 170, -0.1, 1.0, 1),
    ], alt: &[
        st(10.4, 3.5, 120, -1.0, 0.1, 1), st(10.4, 3.5, 200, -0.7, 0.7, 1),
    ] },
    Spec { yard: 4, speed: 0.0, walk: 0.0, range: 6.4, cos_half: 0.93, hear: 0.0, patience: 0, turn: 0.022, calls: Some(6), steps: &[
        st(3.5, 8.5, 150, 1.0, -0.15, 1), st(3.5, 8.5, 150, 0.35, 1.0, 1),
    ], alt: &[
        st(3.5, 8.5, 200, 0.7, 0.7, 1), st(3.5, 8.5, 120, 0.4, -1.0, 1),
    ] },
    // 9 Madam Chair marches round the edge and looks back after every corner.
    Spec { yard: 5, speed: 5.2, walk: 2.1, range: 6.4, cos_half: 0.9, hear: 0.9, patience: 380, turn: 0.13, calls: None, steps: &[
        st(3.5, 2.5, 50, 0.0, 1.0, 1), st(8.5, 3.4, 50, -1.0, 0.0, 1), st(10.5, 8.5, 50, 0.0, -1.0, 1),
        st(8.0, 10.6, 50, D, -D, 1), st(3.0, 10.6, 50, 1.0, 0.0, 1), st(1.5, 5.0, 50, 0.0, 1.0, 1),
    ], alt: &[
        st(3.0, 10.6, 50, 0.0, -1.0, 1), st(8.0, 10.6, 50, -1.0, 0.0, 1), st(10.5, 8.5, 50, -D, D, 1),
        st(8.5, 3.4, 50, 0.0, 1.0, 1), st(3.5, 2.5, 50, 1.0, 0.0, 1), st(1.5, 5.0, 50, 0.0, -1.0, 1),
    ] },
    // 10 Her secretary goes the other way round the pond and is short-sighted.
    Spec { yard: 5, speed: 4.7, walk: 1.4, range: 3.2, cos_half: 0.6, hear: 0.9, patience: 260, turn: 0.1, calls: None, steps: &[
        st(8.0, 4.0, 90, 1.0, 0.0, 1), st(3.8, 3.8, 90, -D, -D, 1), st(3.6, 8.2, 90, 0.0, 1.0, 1), st(8.0, 8.3, 90, D, D, 1),
    ], alt: &[
        st(3.6, 8.2, 90, -1.0, 0.0, 1), st(3.8, 3.8, 90, 0.0, -1.0, 1), st(8.0, 4.0, 90, D, D, 1), st(8.0, 8.3, 90, 0.0, 1.0, 1),
    ] },
];

pub const SHOES: usize = 5;
pub const GLOVES: usize = 4;
pub const SOLES: usize = 3;
pub const PLINTHS_START: usize = 3;
pub const PLINTHS_MAX: usize = 12;

pub const PLINTH_COST: [f64; 9] = [70.0, 200.0, 430.0, 810.0, 1440.0, 2340.0, 3780.0, 4700.0, 8550.0];
pub const SHOE_COST: [f64; SHOES] = [130.0, 430.0, 1350.0, 3780.0, 8100.0];
pub const GLOVE_COST: [f64; GLOVES] = [270.0, 990.0, 2880.0, 7200.0];
pub const SOLE_COST: [f64; SOLES] = [360.0, 1710.0, 5400.0];
pub const GATE_COST: [f64; 6] = [0.0, 200.0, 900.0, 2600.0, 4600.0, 9500.0];
pub const BOLT_COST: f64 = 34000.0;

/// What a shown ornament earns each second, as a share of its value.
pub const SHOW: f64 = 0.024;
/// Steps until the street starts and finishes getting used to an ornament.
pub const NEW_FOR: f64 = 3600.0 * 2.0;
pub const DULL_AT: f64 = 3600.0 * 7.0;

pub const PLINTH_AT: [(f32, f32); PLINTHS_MAX] = [
    (12.4, 49.8), (16.6, 49.8), (14.5, 51.4), (12.4, 53.2), (16.6, 53.2),
    (10.1, 48.8), (18.9, 48.8), (10.1, 52.6), (18.9, 52.6),
    (8.1, 50.6), (20.9, 50.6), (14.5, 49.0),
];
pub const SPAWN: (f32, f32) = (14.5, 54.0);
pub const PINK: (f32, f32) = (14.5, 2.9);

pub const SPOTS: usize = 6;
pub const SPOT_AT: [(f32, f32); SPOTS] = [(14.5, 47.0), (12.2, 47.6), (16.8, 47.6), (10.2, 50.7), (18.8, 50.7), (14.5, 53.2)];
pub const DEFENCES: usize = 5;
/// Jelly, sprinkler, rake, cardboard decoy, goose.
pub const DEFENCE_COST: [f64; DEFENCES] = [40.0, 80.0, 140.0, 280.0, 550.0];
/// The one neighbour (by yard) who is not bothered by each.
pub const IMMUNE: [usize; DEFENCES] = [1, 4, 3, 5, 2];

/// Stacks of flowerpots, dustbins and the like: run into one with somebody behind you and it goes over.
/// Yard and place in its drawing; the lane ones are plain street points.
pub const PROPS: usize = 9;
pub const PROP_YARD: [(usize, f32, f32); 6] = [(0, 9.4, 7.6), (1, 9.4, 6.6), (2, 9.5, 7.6), (3, 9.4, 7.6), (4, 9.4, 7.6), (5, 8.6, 6.5)];
pub const PROP_LANE: [(f32, f32); 3] = [(13.0, 34.6), (15.9, 22.0), (13.1, 9.2)];

/// Decorations your garden gets, one for every wish of the street you grant.
pub const DECOR: usize = 12;
/// Deliveries from a garden before its owner changes a habit.
pub const HABIT_EVERY: u16 = 4;
