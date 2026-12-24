//! Hand-written interface to the page. One player, at most one ghost, one shared buffer.
use crate::run::{apply, code, Ev, Run, MAX_TICKS};
use crate::sim::*;

struct Ghost {
    w: World,
    log: Vec<Ev>,
    i: usize,
    end: u32,
}

struct State {
    ghost_peak: f32,
    run: Run,
    ghost: Option<Ghost>,
    hit: f32,
    bytes: Vec<u8>,
    nums: Vec<f32>,
}

static mut STATE: Option<State> = None;

fn st() -> &'static mut State {
    // The page is single-threaded and calls are never nested.
    unsafe {
        (*std::ptr::addr_of_mut!(STATE)).get_or_insert_with(|| State {
            run: Run::default(),
            ghost: None,
            ghost_peak: 0.0,
            hit: 0.0,
            bytes: Vec::new(),
            nums: Vec::new(),
        })
    }
}

impl Ghost {
    fn to(&mut self, tick: u32) {
        while self.w.tick < tick.min(self.end) && !self.w.done {
            let next = self.log.get(self.i).map_or(u32::MAX, |e| e.tick);
            if next <= self.w.tick {
                apply(&mut self.w, self.log[self.i].code);
                self.i += 1;
                continue;
            }
            self.w.advance((next.min(tick).min(self.end)) - self.w.tick);
        }
    }
}

#[no_mangle]
pub extern "C" fn buffer(n: usize) -> *mut u8 {
    let s = st();
    s.bytes = vec![0; n.min(1 << 20)];
    s.bytes.as_mut_ptr()
}

#[no_mangle]
pub extern "C" fn restart() {
    st().run = Run::default();
}

/// Steps the player and the ghost; returns the events of all steps together.
#[no_mangle]
pub extern "C" fn step(n: u32) -> u32 {
    let s = st();
    let mut e = 0;
    s.hit = 0.0;
    for _ in 0..n {
        s.run.w.step();
        e |= s.run.w.ev;
        if s.run.w.ev & (ev::STICK | ev::BONK | ev::CLACK | ev::SPONGE) != 0 {
            s.hit = s.hit.max(s.run.w.hit);
        }
    }
    if let Some(g) = &mut s.ghost {
        g.to(s.run.w.tick);
    }
    e
}

#[no_mangle]
pub extern "C" fn fling(angle: f32, power: f32) -> u32 {
    if !angle.is_finite() || !power.is_finite() {
        return 0;
    }
    // The log holds the direction after clamping, so clamp first.
    let r = &mut st().run;
    if !r.w.stuck {
        return 0;
    }
    let a = r.w.clamp_aim(angle);
    r.input(code(a, power)) as u32
}

#[no_mangle]
pub extern "C" fn puff() -> u32 {
    st().run.input(0) as u32
}

#[no_mangle]
pub extern "C" fn calm() -> u32 {
    let r = &mut st().run;
    (!r.w.calm && r.input(64)) as u32
}

#[no_mangle]
pub extern "C" fn aim(angle: f32) -> f32 {
    let w = &st().run.w;
    if w.stuck && angle.is_finite() {
        wrap(w.clamp_aim(angle))
    } else {
        angle
    }
}

fn nums(v: Vec<f32>) -> *const f32 {
    let s = st();
    s.nums = v;
    s.nums.as_ptr()
}

/// 0 = player, 1 = ghost. A null pointer means there is no ghost.
#[no_mangle]
pub extern "C" fn state(which: u32) -> *const f32 {
    let s = st();
    let w = match (which, &s.ghost) {
        (0, _) => &s.run.w,
        (_, Some(g)) => &g.w,
        _ => return std::ptr::null(),
    };
    let f = w.foot();
    let n = if w.stuck { w.normal() } else { (0.0, 0.0) };
    let mut v = vec![
        w.tick as f32,
        w.stuck as u8 as f32,
        w.x,
        w.y,
        w.a,
        w.vx,
        w.vy,
        w.om,
        n.0,
        n.1,
        f.0,
        f.1,
        w.puffed as u8 as f32,
        w.done as u8 as f32,
        w.calm as u8 as f32,
        w.cp as f32,
        w.section as f32,
        w.flings as f32,
        w.falls as f32,
        w.worst,
        w.fallen,
        w.peak,
        s.hit,
        if w.stuck { level().shapes[w.shape as usize].mat as u8 as f32 } else { -1.0 },
        w.miss as f32,
    ];
    v.extend(w.loose.iter().map(|&l| l as f32));
    nums(v)
}

/// Ghost: 1 while its log still runs, 0 when it has ended.
#[no_mangle]
pub extern "C" fn ghost_alive() -> u32 {
    st().ghost.as_ref().is_some_and(|g| g.w.tick < g.end && !g.w.done) as u32
}

/// Path of a fling not yet made: n points, `every` ticks apart; returns how many were filled.
#[no_mangle]
pub extern "C" fn preview(angle: f32, power: f32, n: u32, every: u32) -> *const f32 {
    let mut w = st().run.w;
    let mut v = vec![0.0];
    if angle.is_finite() && power.is_finite() && w.fling(angle, power) {
        'a: for _ in 0..n.min(200) {
            for _ in 0..every {
                w.step();
                if w.stuck || w.done {
                    break 'a;
                }
            }
            v.push(w.x);
            v.push(w.y);
        }
    }
    v[0] = ((v.len() - 1) / 2) as f32;
    nums(v)
}

/// Count, then per shape: corners, 4 x (x, y), material, travel x, travel y, loose number.
#[no_mangle]
pub extern "C" fn shapes() -> *const f32 {
    let l = level();
    let mut v = vec![l.shapes.len() as f32];
    for s in &l.shapes {
        v.push(s.n as f32);
        s.pts.iter().for_each(|p| v.extend([p.0, p.1]));
        v.extend([s.mat as u8 as f32, s.mv.0, s.mv.1, s.loose as f32]);
    }
    nums(v)
}

#[no_mangle]
pub extern "C" fn zones() -> *const f32 {
    let l = level();
    let mut v = vec![l.zones.len() as f32];
    l.zones.iter().for_each(|z| v.extend([z.x0, z.y0, z.x1, z.y1, z.vy, z.ph]));
    nums(v)
}

#[no_mangle]
pub extern "C" fn offset(shape: usize, tick: u32, axis: u32) -> f32 {
    let o = level().shapes.get(shape).map_or((0.0, 0.0), |s| s.off(tick));
    if axis == 0 {
        o.0
    } else {
        o.1
    }
}

#[no_mangle]
pub extern "C" fn zone_on(i: usize, tick: u32) -> u32 {
    level().zones.get(i).is_some_and(|z| z.on(tick)) as u32
}

/// Writes the player's run into the buffer and returns its length.
#[no_mangle]
pub extern "C" fn save() -> usize {
    let s = st();
    s.bytes = s.run.encode();
    s.bytes.len()
}

#[no_mangle]
pub extern "C" fn bytes() -> *const u8 {
    st().bytes.as_ptr()
}

/// Loads the buffer as the player's run.
#[no_mangle]
pub extern "C" fn load() -> u32 {
    let s = st();
    match Run::decode(&s.bytes, MAX_TICKS * 8) {
        Some(r) => {
            s.run = r;
            1
        }
        None => 0,
    }
}

/// Loads the buffer as the ghost, brought to the player's tick.
/// Returns its length in ticks, plus one if it reached the top; 0 if it was refused.
#[no_mangle]
pub extern "C" fn load_ghost() -> u32 {
    let s = st();
    s.ghost = None;
    let Some(r) = Run::decode(&s.bytes, MAX_TICKS) else { return 0 };
    let mut g = Ghost { w: World::new(), end: r.w.tick, log: r.log, i: 0 };
    g.to(s.run.w.tick);
    s.ghost = Some(g);
    s.ghost_peak = r.w.peak;
    r.w.tick.max(1) * 2 + r.w.done as u32
}

/// Highest point the loaded ghost will reach.
#[no_mangle]
pub extern "C" fn ghost_peak() -> f32 {
    st().ghost_peak
}

#[no_mangle]
pub extern "C" fn drop_ghost() {
    st().ghost = None;
}
