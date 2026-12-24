pub mod body;
pub mod game;
pub mod judge;
pub mod rooms;
pub mod wall;
#[cfg(not(target_arch = "wasm32"))]
pub mod bots;

#[cfg(target_arch = "wasm32")]
mod api {
    use crate::{body::*, game::Game, rooms::*};
    use core::ptr::addr_of_mut;
    static mut G: Option<Game> = None;
    static mut AT: (i32, bool) = (-1, false);
    fn g() -> &'static mut Game {
        unsafe { (*addr_of_mut!(G)).get_or_insert_with(|| Game::new(room(0), false)) }
    }
    /// id 0..23 = rooms, 1000 + day = room of the day
    #[no_mangle] pub extern "C" fn open(id: i32, wide: i32) {
        let r = if id >= 1000 { daily(id - 1000) } else { room(id.max(0) as usize) };
        unsafe {
            if AT == (id, wide != 0) && (*addr_of_mut!(G)).is_some() {
                let k = g(); k.x = r.x; k.y = r.y; k.set_pose(r.pose); return;
            }
            AT = (id, wide != 0);
            G = Some(Game::new(r, wide != 0));
        }
    }
    #[no_mangle] pub extern "C" fn view(wide: i32) { unsafe { AT.1 = wide != 0; } g().view(wide != 0) }
    #[no_mangle] pub extern "C" fn wall_ptr() -> *const u8 { g().wall.as_ptr() }
    #[no_mangle] pub extern "C" fn skin_ptr() -> *const u8 { g().skin.as_ptr() }
    #[no_mangle] pub extern "C" fn heat_ptr() -> *const f32 { g().verdict.heat.as_ptr() }
    #[no_mangle] pub extern "C" fn share_ptr() -> *const f32 { g().verdict.share.as_ptr() }
    #[no_mangle] pub extern "C" fn body_w() -> i32 { BW as i32 }
    #[no_mangle] pub extern "C" fn body_h() -> i32 { BH as i32 }
    #[no_mangle] pub extern "C" fn rooms() -> i32 { N as i32 }
    /// 0 time, 1 pass, 2 eyes, 3 flags, 4 x, 5 y, 6 pose, 7..10 extents, 11 time at this place, 12 lowest mark
    #[no_mangle] pub extern "C" fn info(k: i32) -> f32 {
        let g = g();
        match k { 0 => g.room.time, 1 => g.room.pass, 2 => g.room.eyes as f32, 3 => g.room.flags as f32, 4 => g.x, 5 => g.y, 6 => g.pose as f32,
            11 => g.time(), 12 => g.room.floor, 7..=10 => g.ext[k as usize - 7], _ => 0. }
    }
    #[no_mangle] pub extern "C" fn pose(p: i32) { g().set_pose(p.max(0) as usize) }
    #[no_mangle] pub extern "C" fn place(x: f32, y: f32) { g().place(x, y) }
    #[no_mangle] pub extern "C" fn pick(x: f32, y: f32) -> u32 { g().pick(x, y) }
    #[no_mangle] pub extern "C" fn on_body(x: f32, y: f32) -> i32 { g().on_body(x, y) as i32 }
    #[no_mangle] pub extern "C" fn save() { g().save() }
    #[no_mangle] pub extern "C" fn undo() -> i32 { g().undo() as i32 }
    #[no_mangle] pub extern "C" fn rewind() { g().rewind() }
    #[no_mangle] pub extern "C" fn fill(c: u32) { g().fill(c) }
    #[no_mangle] pub extern "C" fn seg(ax: f32, ay: f32, bx: f32, by: f32, r: f32, c: u32, flat: i32) -> u32 { g().seg((ax, ay), (bx, by), r, c, flat != 0) }
    #[no_mangle] pub extern "C" fn judge() -> f32 { g().judge() }
    #[no_mangle] pub extern "C" fn judge_step() -> i32 { g().judge_step() as i32 }
    #[no_mangle] pub extern "C" fn total() -> f32 { g().verdict.total }
    /// 0 colour, 1 pattern, 2 outline
    #[no_mangle] pub extern "C" fn part(k: i32) -> f32 { g().verdict.parts[k.clamp(0, 2) as usize] }
}
