//! The page's side of the fence: numbers in, one array of floats out. One game per module.

use crate::game::{Game, State, BREATH, PASSENGERS};
use crate::math::turn;
use crate::math::{cos, sin};
use crate::world::Event;

struct Page {
    game: Option<Game>,
    out: Vec<f32>,
}

static mut PAGE: Page = Page { game: None, out: Vec::new() };

fn page() -> &'static mut Page {
    // The page calls from one thread and never from inside another call.
    unsafe { &mut *std::ptr::addr_of_mut!(PAGE) }
}

fn game() -> &'static mut Game {
    page().game.get_or_insert_with(|| Game::new(0, true))
}

#[no_mangle]
pub extern "C" fn start(seed: u32) {
    page().game = Some(Game::new(seed as u64, true));
}

/// 400 or more to either side is a heave, not an aim.
#[no_mangle]
pub extern "C" fn aim(at: i32) {
    if game().state == State::Sailing {
        game().aim(at);
    }
}

#[no_mangle]
pub extern "C" fn drop_at(at: i32) -> u32 {
    game().drop(at) as u32
}

/// Returns the frame number after the step. It stays the same while nothing can change.
#[no_mangle]
pub extern "C" fn step() -> u32 {
    game().step();
    game().frame
}

#[no_mangle]
pub extern "C" fn digest() -> u32 {
    game().digest()
}

/// Kind of the nth passenger, or 255 past the end.
#[no_mangle]
pub extern "C" fn passenger(n: u32) -> u32 {
    game().list.get(n as usize).map_or(255, |k| *k as u32)
}

pub const HEAD: usize = 32;

/// Fills the array the page draws from and returns its address. Layout: 32 numbers about the
/// round, then bodies by 7, touches by 3, events by 6. Positions are in the world's frame.
#[no_mangle]
pub extern "C" fn view() -> *const f32 {
    let g = page().game.get_or_insert_with(|| Game::new(0, true));
    let out = &mut page().out;
    let w = &g.world;
    let (s, c) = (sin(w.lean), cos(w.lean));
    out.clear();
    let state = match g.state {
        State::Sailing => 0,
        State::Arrived => 1,
        State::Sunk => 2,
    };
    for v in [g.frame, g.coins, g.lost, g.dropped as u32, g.chain, g.best_chain, g.biggest as u32, state,
        g.wait, g.tip, g.merges, w.bodies.len() as u32, 0, g.events.len() as u32, g.ready() as u32, g.idle() as u32] {
        out.push(v as f32);
    }
    out.push(w.lean);
    out.push(w.hold);
    out.push(g.list.get(g.dropped).map_or(0.0, |k| Game::reach(*k)));
    out.push(PASSENGERS as f32);
    out.extend(g.splashes.iter().map(|n| *n as f32));
    out.push(g.breath as f32 / BREATH as f32);
    out.push(w.heave);
    out.resize(HEAD, 0.0);
    for b in &w.bodies {
        let (x, y) = turn(b.x, b.y, s, c);
        out.extend([b.id as f32, b.kind as f32, x, y, b.r, b.angle + if b.landed { w.lean } else { 0.0 }, b.age as f32]);
    }
    let before = out.len();
    for (i, nx, ny, _) in w.presses() {
        let (nx, ny) = turn(nx, ny, s, c);
        out.extend([i as f32, nx, ny]);
    }
    out[12] = ((out.len() - before) / 3) as f32;
    let mut pays = g.pays.iter();
    for e in &g.events {
        out.extend(match *e {
            Event::Land { x, y, kind, speed } => [0.0, x, y, kind as f32, speed, 0.0],
            Event::Merge { x, y, kind } => {
                let (pay, chain, swept) = pays.next().copied().unwrap_or((0, 1, false));
                [if swept { 3.0 } else { 1.0 }, x, y, kind as f32, chain as f32, pay as f32]
            }
            Event::Overboard { x, y, kind } => [2.0, x, y, kind as f32, 0.0, 0.0],
        });
    }
    out.as_ptr()
}
