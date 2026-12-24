//! What to draw. Order is part of the link format: add new entries only at the end.
//! The English cards also say which way the sheet folds: s for front and back, t for top and bottom.

pub const LANGUAGES: usize = 3;
const CARDS: [&str; LANGUAGES] =
    [include_str!("../text/cards.en.txt"), include_str!("../text/cards.ru.txt"), include_str!("../text/cards.vi.txt")];
/// Lines: creatures of the two folds; what the game's half does (front, back, top, bottom; each has a drawing
/// in house.rs); what the player's half does, in the same order.
const HOUSE: [&str; LANGUAGES] =
    [include_str!("../text/house.en.txt"), include_str!("../text/house.ru.txt"), include_str!("../text/house.vi.txt")];

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Prompt {
    Card(u32),
    /// The game drew one half: axis (0 side, 1 tall), creature, what its half is doing, what yours is doing.
    House { axis: u32, who: u32, prop: u32, twist: u32 },
}

pub fn cards() -> usize {
    CARDS[0].lines().count()
}

fn cell(text: &'static str, line: usize, col: usize) -> &'static str {
    text.lines().nth(line).and_then(|l| l.split('|').nth(col)).unwrap_or("")
}

impl Prompt {
    pub fn fields(&self) -> [u32; 5] {
        match *self {
            Prompt::Card(i) => [0, i, 0, 0, 0],
            Prompt::House { axis, who, prop, twist } => [1, axis, who, prop, twist],
        }
    }
    pub fn from_fields(f: [u32; 5]) -> Option<Self> {
        if f[0] == 0 {
            return ((f[1] as usize) < cards()).then_some(Prompt::Card(f[1]));
        }
        (f[1] < 2 && f[2] < 12 && f[3] < 6 && f[4] < 20).then_some(Prompt::House { axis: f[1], who: f[2], prop: f[3], twist: f[4] })
    }
    pub fn tall(&self) -> bool {
        match *self {
            Prompt::Card(i) => cell(CARDS[0], i as usize, 0) == "t",
            Prompt::House { axis, .. } => axis == 1,
        }
    }
    pub fn subject(&self, lang: usize) -> &'static str {
        match *self {
            Prompt::Card(i) => cell(CARDS[lang], i as usize, (lang == 0) as usize),
            Prompt::House { axis, who, .. } => cell(HOUSE[lang], axis as usize, who as usize),
        }
    }
    /// `first` is the half drawn first, which for a house prompt is the game's half.
    pub fn doing(&self, half: usize, first: usize, lang: usize) -> &'static str {
        match *self {
            Prompt::Card(i) => cell(CARDS[lang], i as usize, half + 1 + (lang == 0) as usize),
            Prompt::House { axis, prop, twist, .. } => {
                let k = axis as usize * 2 + half;
                if half == first { cell(HOUSE[lang], 2 + k, prop as usize) } else { cell(HOUSE[lang], 6 + k, twist as usize) }
            }
        }
    }
}
