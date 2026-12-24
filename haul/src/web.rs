//! The page's side door: plain functions over a few fixed buffers.
#![allow(static_mut_refs)] // one thread, and every function here is called from the page only

use crate::profile::{Profile, OPENS, PAY, SAVED};
use crate::sim::{Run, State};

static mut PROFILE: Option<Profile> = None;
static mut RUN: Option<Run> = None;
static mut REGION: usize = 0;
static mut SAVE: [u32; SAVED] = [0; SAVED];
static mut META: [u32; 100] = [0; 100];
static mut VIEW: [f32; 64] = [0.0; 64];
static mut EVENTS: [f32; 256] = [0.0; 256];
static mut CRUMBS: Vec<f32> = Vec::new();

fn profile() -> &'static mut Profile {
    unsafe { PROFILE.get_or_insert_with(|| Profile::new(1)) }
}
fn run() -> &'static mut Run {
    unsafe { RUN.get_or_insert_with(|| profile().start(0)) }
}

#[no_mangle]
pub extern "C" fn save_buffer() -> *mut u32 {
    unsafe { SAVE.as_mut_ptr() }
}
#[no_mangle]
pub extern "C" fn save_size() -> usize {
    SAVED
}
#[no_mangle]
pub extern "C" fn load(n: usize, seed: u32) {
    unsafe { PROFILE = Some(Profile::load(&SAVE[..n.min(SAVED)], seed)) }
}
#[no_mangle]
pub extern "C" fn save() {
    unsafe { SAVE = profile().save() }
}

#[no_mangle]
pub extern "C" fn meta() -> *const u32 {
    let p = profile();
    let m = unsafe { &mut META };
    m[0] = p.crumbs;
    for i in 0..5 {
        m[1 + i] = p.kit[i] as u32;
        m[6 + i] = p.price(i).unwrap_or(0);
    }
    m[11..35].copy_from_slice(&p.got);
    for i in 0..7 {
        m[35 + i] = p.is_open(i) as u32;
        m[73 + i] = OPENS[i];
        m[80 + i] = PAY[i];
    }
    m[42] = p.found();
    m[43] = p.ended as u32;
    m[44] = p.hauls;
    m[45] = p.breaks;
    m[46] = p.best;
    m[47] = p.daily_day;
    m[48] = p.daily_best;
    for r in 0..6 {
        m[49 + r * 4..53 + r * 4].copy_from_slice(&p.odds(r));
    }
    let (a, b, c) = p.yard();
    m[87] = a;
    m[88] = b;
    m[89] = c;
    m[90..97].copy_from_slice(&p.lost);
    m.as_ptr()
}

#[no_mangle]
pub extern "C" fn buy(line: usize) -> u32 {
    profile().buy(line) as u32
}
#[no_mangle]
pub extern "C" fn leave(region: usize) {
    profile().leave(region)
}
#[no_mangle]
pub extern "C" fn start(region: usize) {
    let region = if profile().is_open(region) { region } else { 0 };
    unsafe {
        REGION = region;
        RUN = Some(profile().start(region));
    }
}
#[no_mangle]
pub extern "C" fn start_endless(seed: u32) {
    unsafe { RUN = Some(Run::endless(seed as u64)) }
}
#[no_mangle]
pub extern "C" fn waiting() -> usize {
    profile().waiting(unsafe { REGION })
}
#[no_mangle]
pub extern "C" fn step(n: u32, throttle: f64) {
    let r = run();
    for _ in 0..n {
        r.step(throttle);
    }
}
#[no_mangle]
pub extern "C" fn hop() {
    run().press_hop()
}
/// Pays out the finished haul: kind, fresh, egg, warm, picked, clean, yard, total.
#[no_mangle]
pub extern "C" fn settle() -> *const u32 {
    let w = profile().settle(unsafe { REGION }, run());
    let m = unsafe { &mut META };
    m[..8].copy_from_slice(&[w.kind, w.fresh as u32, w.egg, w.warm, w.picked, w.clean, w.yard, w.total]);
    m.as_ptr()
}
#[no_mangle]
pub extern "C" fn settle_endless(day: u32) -> u32 {
    profile().settle_endless(run(), day)
}

#[no_mangle]
pub extern "C" fn land_len() -> usize {
    run().land.h.len()
}
#[no_mangle]
pub extern "C" fn land_h() -> *const f32 {
    run().land.h.as_ptr()
}
#[no_mangle]
pub extern "C" fn land_mat() -> *const u8 {
    run().land.mat.as_ptr()
}
#[no_mangle]
pub extern "C" fn land_region() -> *const u8 {
    run().land.region.as_ptr()
}
#[no_mangle]
pub extern "C" fn land_water() -> *const f32 {
    run().land.water.as_ptr()
}
#[no_mangle]
pub extern "C" fn crumb_len() -> usize {
    run().land.crumbs.len() + run().land.marks.len()
}
#[no_mangle]
pub extern "C" fn crumbs() -> *const f32 {
    let v = unsafe { &mut CRUMBS };
    v.clear();
    for c in &run().land.crumbs {
        v.extend([c.x as f32, c.y as f32, c.kind as f32, c.taken as u8 as f32]);
    }
    // Signs come after the crumbs: 2 hop, 3 dig in, 4 let it run.
    for m in &run().land.marks {
        v.extend([m.x as f32, m.len as f32, m.kind as f32, 0.0]);
    }
    v.as_ptr()
}

/// Copies what happened since the last call: kind, power, x, y.
#[no_mangle]
pub extern "C" fn events() -> usize {
    let r = run();
    let n = r.events.len().min(64);
    for (i, e) in r.events.iter().take(n).enumerate() {
        unsafe {
            EVENTS[i * 4..i * 4 + 4].copy_from_slice(&[e.kind as f32, e.power as f32, e.x as f32, e.y as f32]);
        }
    }
    r.events.clear();
    n
}
#[no_mangle]
pub extern "C" fn event_buffer() -> *const f32 {
    unsafe { EVENTS.as_ptr() }
}

/// Shell lost to each cause; the first number is the last cause.
#[no_mangle]
pub extern "C" fn hurts() -> *const f32 {
    static mut OUT: [f32; 8] = [0.0; 8];
    let r = run();
    unsafe {
        for i in 0..8 {
            OUT[i] = r.hurts[i] as f32;
        }
        OUT[0] = r.last_hurt as f32;
        OUT.as_ptr()
    }
}

#[no_mangle]
pub extern "C" fn view(alpha: f64) -> *const f32 {
    let r = run();
    let mix = |a: f64, b: f64| a + (b - a) * alpha;
    let (b, e, pb, pe) = (&r.b, &r.e, &r.prev_b, &r.prev_e);
    let (hx, hy) = r.hitch();
    let all = [
        mix(pb.x, b.x),
        mix(pb.y, b.y),
        b.vx,
        b.vy,
        r.grounded as u8 as f64,
        r.flat,
        r.grit,
        mix(pe.x, e.x),
        mix(pe.y, e.y),
        mix(pe.a, e.a),
        e.vx,
        e.vy,
        r.hp,
        r.tension,
        r.rope,
        r.moth,
        r.cousin as u8 as f64,
        r.airbag_used as u8 as f64,
        r.mower,
        match r.state {
            State::Going => 0.0,
            State::Home => 1.0,
            State::Broken => 2.0,
            State::Mown => 3.0,
        },
        r.time,
        r.wind,
        r.warm(),
        r.tell,
        r.land.home,
        mix(pe.x, e.x) + hx,
        mix(pe.y, e.y) + hy,
        r.egg.r,
        r.egg.long,
        r.egg.boxy,
        r.egg.lop,
        r.lift,
        r.kit[0] as f64,
        r.kit[1] as f64,
        r.kit[2] as f64,
        r.kit[3] as f64,
        r.kit[4] as f64,
        r.foot_x,
        r.foot_y,
        r.foot_r,
        r.crumbs as f64,
        r.wet as u8 as f64,
        r.land.slope(b.x),
        r.egg_grounded as u8 as f64,
        r.egg.kick,
        r.chain as f64,
        if r.grounded || !r.hopping { 0.0 } else { r.landing() },
        r.wool as f64,
        r.tough,
    ];
    let v = unsafe { &mut VIEW };
    for (o, x) in v.iter_mut().zip(all) {
        *o = x as f32;
    }
    v.as_ptr()
}
