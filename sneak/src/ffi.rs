//! The thin layer the page talks to: one game, one buffer of numbers, one list of events.

use crate::data::*;
use crate::map::*;
use crate::*;
use std::cell::RefCell;

pub const VIEW: usize = 320;
pub const GEO: usize = 180;

struct Host {
    g: Game,
    view: [f32; VIEW],
    geo: [f32; GEO],
    ev: Vec<i8>,
    text: Vec<u8>,
}

thread_local! {
    static HOST: RefCell<Option<Host>> = const { RefCell::new(None) };
}

fn with<T: Default>(f: impl FnOnce(&mut Host) -> T) -> T {
    HOST.with(|h| h.borrow_mut().as_mut().map_or_else(T::default, f))
}
fn put(g: Game) {
    HOST.with(|h| {
        let text = h.borrow_mut().take().map_or_else(Vec::new, |h| h.text);
        *h.borrow_mut() = Some(Host { g, view: [0.0; VIEW], geo: [0.0; GEO], ev: Vec::with_capacity(256), text });
    });
}

#[no_mangle]
pub extern "C" fn fg_new(seed: u32) {
    put(Game::new(seed));
}
/// A place to write a saved game before `fg_load`.
#[no_mangle]
pub extern "C" fn fg_text(len: u32) -> *mut u8 {
    with(|h| {
        h.text = vec![0; len.min(4000) as usize];
        h.text.as_mut_ptr() as usize
    }) as *mut u8
}
#[no_mangle]
pub extern "C" fn fg_load() -> u32 {
    let g = with(|h| std::str::from_utf8(&h.text).ok().and_then(Game::load));
    match g {
        Some(g) => {
            put(g);
            1
        }
        None => 0,
    }
}
/// Writes the save into the text buffer and returns its length.
#[no_mangle]
pub extern "C" fn fg_save() -> u32 {
    with(|h| {
        h.text = h.g.save().into_bytes();
        h.text.len() as u32
    })
}
#[no_mangle]
pub extern "C" fn fg_text_ptr() -> *const u8 {
    with(|h| h.text.as_ptr() as usize) as *const u8
}
#[no_mangle]
pub extern "C" fn fg_input(x: i32, y: i32) {
    with(|h| h.g.input(x, y));
}
#[no_mangle]
pub extern "C" fn fg_step(n: u32) {
    with(|h| {
        for _ in 0..n.min(30) {
            h.g.step();
        }
    });
}
#[no_mangle]
pub extern "C" fn fg_build(spot: u32, kind: u32) -> u32 {
    with(|h| h.g.build(spot as usize, kind as usize) as u32)
}
#[no_mangle]
pub extern "C" fn fg_next() {
    with(|h| h.g.next_season());
}
#[no_mangle]
pub extern "C" fn fg_money() -> f64 {
    with(|h| h.g.money)
}
#[no_mangle]
pub extern "C" fn fg_income() -> f64 {
    with(|h| h.g.income())
}
#[no_mangle]
pub extern "C" fn fg_price(pad: u32) -> f64 {
    with(|h| h.g.price(pad as usize).unwrap_or(-1.0))
}
#[no_mangle]
pub extern "C" fn fg_digest() -> u32 {
    with(|h| h.g.digest())
}
#[no_mangle]
pub extern "C" fn fg_map() -> *const u8 {
    with(|h| h.g.map.c.as_ptr() as usize) as *const u8
}

/// Moves the events of the last steps into a list of triples; returns how many.
#[no_mangle]
pub extern "C" fn fg_events() -> u32 {
    with(|h| {
        h.ev.clear();
        for (e, a, b) in h.g.ev.drain(..) {
            h.ev.extend([e as i8, a, b]);
        }
        h.ev.len() as u32 / 3
    })
}
#[no_mangle]
pub extern "C" fn fg_events_ptr() -> *const i8 {
    with(|h| h.ev.as_ptr() as usize) as *const i8
}

/// Positions that never change: ornaments at their owners, your plinths, defence spots, pads, costs.
#[no_mangle]
pub extern "C" fn fg_geo() -> *const f32 {
    with(|h| {
        let mut v = vec![];
        for i in 0..OBJECTS {
            let p = Map::plinth(i / 4, i % 4);
            v.extend([p.0, p.1]);
        }
        for p in PLINTH_AT.iter().chain(SPOT_AT.iter()) {
            v.extend([p.0, p.1]);
        }
        for i in 0..PADS {
            let p = Game::pad_at(i);
            v.extend([p.0, p.1]);
        }
        v.extend(DEFENCE_COST.iter().map(|&c| c as f32));
        v.extend(OBJ.iter().map(|o| o.0 as f32));
        v.extend(OBJ.iter().map(|o| o.1 as u8 as f32));
        for i in 0..PROPS {
            let p = Game::prop_at(i);
            v.extend([p.0, p.1]);
        }
        h.geo[..v.len()].copy_from_slice(&v);
        h.geo.as_ptr() as usize
    }) as *const f32
}

#[no_mangle]
pub extern "C" fn fg_view() -> *const f32 {
    with(|h| {
        let g = &h.g;
        let v = &mut h.view;
        let hint = g.hint();
        let head = [
            g.x, g.y, g.vx, g.vy,
            g.carry.map_or(-1.0, |c| c as f32),
            g.stun as f32, g.noise, g.hidden as u8 as f32,
            g.phase as u8 as f32, 0.0, 0.0,
            g.plinths as f32, g.shoes as f32, g.gloves as f32, g.soles as f32, g.open as f32, g.season as f32,
            stage_for(g.plinths) as f32, hint.0, hint.1, hint.2 as f32,
            g.dwell as f32, g.roll_t as f32, g.seen as f32, g.tick as f32, g.fx, g.fy, g.raid_t as f32,
            spots_for(stage_for(g.plinths)) as f32, g.quirk().map_or(-1.0, |q| q as u8 as f32), g.owned() as f32, g.quiet as f32 + if g.spotted { 10.0 } else { 0.0 },
        ];
        v[..head.len()].copy_from_slice(&head);
        for (i, e) in g.guards.iter().enumerate() {
            let (m, t) = match e.mode {
                Mode::Routine => {
                    // Warning before the eyes open.
                    let s = g.steps(i);
                    let soon = e.eye == 0 && s[(e.step + 1) % s.len()].eye > 0;
                    let w = s[e.step % s.len()].wait;
                    (0, if soon { w - e.t.min(w) } else { 0 })
                }
                Mode::Alert(t) => (1, t),
                Mode::Chase => (2, 0),
                Mode::Return => (3, 0),
                Mode::ToGarden => (4, 0),
                Mode::Grab(t) => (5, t),
                Mode::Fetch => (6, 0),
                Mode::Dazed(t) => (7, t),
            };
            let sees = if e.eye > 0 && e.cool == 0 { g.range(i) } else { 0.0 };
            v[264 + i] = e.cool as f32;
            v[32 + i * 12..44 + i * 12].copy_from_slice(&[
                e.x, e.y, e.dx, e.dy, m as f32, t as f32, e.sus, e.eye as f32, sees, SPEC[i].cos_half, e.target as f32, e.moving as u8 as f32,
            ]);
        }
        for i in 0..OBJECTS {
            v[164 + i] = match g.loc[i] {
                Loc::Owner => -1.0,
                Loc::Plinth(p) => p as f32,
                Loc::Player => 100.0,
                Loc::Guard(k) => 200.0 + k as f32,
            };
        }
        for p in 0..PADS {
            let left = g.price(p);
            v[188 + p * 2] = left.map_or(-1.0, |l| l as f32);
            v[189 + p * 2] = left.map_or(0.0, |l| (g.paid[p] / (l + g.paid[p]).max(1e-9)) as f32);
        }
        for d in 0..SPOTS {
            v[210 + d * 2] = g.def[d].map_or(-1.0, |k| k as f32);
            v[211 + d * 2] = g.def_t[d] as f32;
        }
        for i in 0..OBJECTS {
            v[240 + i] = g.fresh(i) as f32;
        }
        for i in 0..PROPS {
            v[276 + i] = g.props[i] as f32;
        }
        for i in 0..YARDS {
            v[286 + i] = g.latch[i] as f32;
        }
        let rest = [g.wish.kind, g.wish.a, g.wish.done, g.decor, g.tiptoe, g.unlucky];
        for (i, n) in rest.into_iter().enumerate() {
            v[292 + i] = n as f32;
        }
        v[298] = g.burst as f32;
        for i in 0..GUARDS {
            v[300 + i] = if g.guards[i].mode == Mode::Chase { g.guards[i].goosed as f32 } else { 0.0 };
        }
        let s = &g.stats;
        for (i, n) in [s.ticks, s.runs, s.caught, s.raids, s.lost, s.tagged, s.rolls].into_iter().enumerate() {
            v[224 + i] = n as f32;
        }
        for (i, n) in s.by.into_iter().enumerate() {
            v[232 + i] = n as f32;
        }
        v.as_ptr() as usize
    }) as *const f32
}
