//! Hand-written bridge to the page. One thread, one sky.
use crate::codec::{self, Event, Show};
use crate::sky::{Phase, Sky, DT, MAX_TEXT};
use std::cell::UnsafeCell;

struct One<T>(UnsafeCell<Option<T>>);
unsafe impl<T> Sync for One<T> {} // the page is single-threaded
static SKY: One<Sky> = One(UnsafeCell::new(None));
const IO: usize = MAX_TEXT * 20;
struct Buf(UnsafeCell<[u8; IO]>);
unsafe impl Sync for Buf {}
static BUF: Buf = Buf(UnsafeCell::new([0; IO]));

fn sky() -> &'static mut Sky {
    unsafe { (*SKY.0.get()).get_or_insert_with(Sky::default) }
}
fn io() -> &'static mut [u8; IO] {
    unsafe { &mut *BUF.0.get() }
}
fn read(len: usize) -> String {
    String::from_utf8_lossy(&io()[..len.min(IO)]).into_owned()
}
fn give(s: &str) -> usize {
    let n = s.len().min(IO);
    io()[..n].copy_from_slice(&s.as_bytes()[..n]);
    n
}

#[no_mangle]
pub extern "C" fn io_ptr() -> *const u8 {
    io().as_ptr()
}
#[no_mangle]
pub extern "C" fn view(aspect: f32, quality: f32, calm: u32) {
    let s = sky();
    s.aspect = aspect.clamp(0.2, 6.0);
    s.quality = quality.clamp(0.3, 1.0);
    s.calm = calm != 0;
}
#[no_mangle]
pub extern "C" fn step() {
    sky().step();
}
#[no_mangle]
pub extern "C" fn dt() -> f32 {
    DT
}
#[no_mangle]
pub extern "C" fn draw() -> usize {
    sky().draw();
    sky().verts.len()
}
#[no_mangle]
pub extern "C" fn verts() -> *const u8 {
    sky().verts.as_ptr() as *const u8
}
#[no_mangle]
pub extern "C" fn puffs() -> *const u8 {
    sky().puffs.as_ptr() as *const u8
}
#[no_mangle]
pub extern "C" fn puff_count() -> usize {
    sky().puffs.len()
}
#[no_mangle]
pub extern "C" fn sounds() -> *const u8 {
    sky().sounds.as_ptr() as *const u8
}
#[no_mangle]
pub extern "C" fn sound_count() -> usize {
    sky().sounds.len()
}
#[no_mangle]
pub extern "C" fn sounds_heard() {
    sky().sounds.clear();
}
#[no_mangle]
pub extern "C" fn light() -> *const f32 {
    sky().light.as_ptr()
}
#[no_mangle]
pub extern "C" fn spark_count() -> usize {
    sky().count()
}
#[no_mangle]
pub extern "C" fn phase() -> u32 {
    sky().phase as u32
}
#[no_mangle]
pub extern "C" fn clock() -> f32 {
    sky().clock
}
#[no_mangle]
pub extern "C" fn length() -> f32 {
    sky().length()
}
#[no_mangle]
pub extern "C" fn start() {
    sky().start();
}
/// Stops the running order. What is already in the air finishes.
#[no_mangle]
pub extern "C" fn halt(wipe: u32) {
    if wipe != 0 {
        sky().clear();
    }
    sky().phase = Phase::Idle;
}
/// Points for the message: x, y, r, g, b as f32 in the shared buffer.
#[no_mangle]
pub extern "C" fn text(count: usize, gap: f32) {
    sky().text_gap = gap;
    let b = io();
    sky().text_in = (0..count.min(MAX_TEXT))
        .map(|i| std::array::from_fn(|j| {
            let at = (i * 5 + j) * 4;
            let v = f32::from_le_bytes([b[at], b[at + 1], b[at + 2], b[at + 3]]);
            if v.is_finite() { v } else { 0.0 }
        }))
        .collect();
}
#[no_mangle]
pub extern "C" fn write_now(hold: f32) {
    sky().write(0.0, 0.66, hold, true);
}
#[no_mangle]
pub extern "C" fn let_go() {
    sky().let_go();
}
#[no_mangle]
pub extern "C" fn refit() {
    sky().refit();
}
/// Lights a shell at once. Returns nothing: recording it is a separate step.
#[no_mangle]
pub extern "C" fn tap(shell: u32, color: u32, x: f32, y: f32, seed: u32) {
    let s = sky();
    let (a, b) = s.unplace(x, y);
    let (x, y) = s.place(a, b);
    s.burst(shell as u16 & 7, color as u16 & 7, x, y, seed);
}
/// Records a burst at tick `t`. 1 = kept, 0 = the show is full.
#[no_mangle]
pub extern "C" fn keep(t: u32, shell: u32, color: u32, x: f32, y: f32) -> u32 {
    let s = sky();
    if s.show.events.len() >= codec::MAX_EVENTS {
        return 0;
    }
    let (x, y) = s.unplace(x, y);
    s.show.events.push(Event { t: t.min(4000) as u16, shell: shell as u16, color: color as u16, x, y });
    s.show.tidy();
    if s.phase == Phase::Playing {
        s.skip_past();
    }
    1
}
/// Removes the burst recorded at tick `t` with this shell; the last one if there is no such.
#[no_mangle]
pub extern "C" fn drop_at(i: usize) {
    let s = sky();
    if i < s.show.events.len() {
        s.show.events.remove(i);
        s.show.tidy();
    }
}
#[no_mangle]
pub extern "C" fn new_show(kind: u32, seed: u32) {
    let s = sky();
    let (from, msg, year) = (std::mem::take(&mut s.show.from), std::mem::take(&mut s.show.msg), s.show.year);
    s.show = Show { kind: kind as u8 & 3, seed: seed as u8, year, from, msg, events: vec![] };
    fill(s);
}
fn fill(s: &mut Sky) {
    if s.show.kind != 0 {
        s.show.events = crate::ready::events(s.show.kind, s.show.seed);
    }
}
#[no_mangle]
pub extern "C" fn kind() -> u32 {
    sky().show.kind as u32
}
#[no_mangle]
pub extern "C" fn year() -> u32 {
    sky().show.year as u32
}
#[no_mangle]
pub extern "C" fn set_year(y: u32) {
    sky().show.year = y as u16;
}
#[no_mangle]
pub extern "C" fn events() -> *const u8 {
    sky().show.events.as_ptr() as *const u8
}
#[no_mangle]
pub extern "C" fn event_count() -> usize {
    sky().show.events.len()
}
#[no_mangle]
pub extern "C" fn set_text(which: u32, len: usize) {
    let t = read(len);
    if which == 0 {
        sky().show.msg = codec::clean(&t, codec::MAX_MSG_CHARS, codec::MAX_MSG_BYTES);
    } else {
        sky().show.from = codec::clean(&t, codec::MAX_FROM_CHARS, codec::MAX_FROM_BYTES);
    }
}
#[no_mangle]
pub extern "C" fn get_text(which: u32) -> usize {
    give(if which == 0 { &sky().show.msg } else { &sky().show.from })
}
#[no_mangle]
pub extern "C" fn encode() -> usize {
    give(&codec::encode(&sky().show))
}
/// 0 = loaded, 1 = empty, 2 = damaged, 3 = made by a newer version. On failure nothing changes.
#[no_mangle]
pub extern "C" fn decode(len: usize) -> u32 {
    match codec::decode(&read(len)) {
        Ok(show) => {
            sky().show = show;
            fill(sky());
            0
        }
        Err(e) => e as u32,
    }
}
