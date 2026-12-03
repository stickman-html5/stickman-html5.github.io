pub mod levels;
pub mod particles;
pub mod physics;

use core::ptr::{addr_of, addr_of_mut};
use physics::StickmanEngine;

static mut ENGINE: Option<StickmanEngine> = None;

fn with_engine_mut<R>(f: impl FnOnce(&mut StickmanEngine) -> R) -> R {
    unsafe {
        let slot = &mut *addr_of_mut!(ENGINE);
        let engine = slot.get_or_insert_with(StickmanEngine::new);
        f(engine)
    }
}

fn with_engine<R>(f: impl FnOnce(&StickmanEngine) -> R) -> R {
    unsafe {
        let slot = &mut *addr_of_mut!(ENGINE);
        if slot.is_none() {
            *slot = Some(StickmanEngine::new());
        }
        let engine_opt = &*addr_of!(ENGINE);
        f(engine_opt.as_ref().unwrap())
    }
}

#[no_mangle]
pub extern "C" fn level_count() -> u32 {
    StickmanEngine::level_count() as u32
}

#[no_mangle]
pub extern "C" fn init_level(level_idx: u32) {
    with_engine_mut(|e| e.init_level(level_idx as usize));
}

#[no_mangle]
pub extern "C" fn step(dt: f32, holding: u32, relaxed: u32) -> u32 {
    with_engine_mut(|e| e.step(dt, holding != 0, relaxed != 0))
}

#[no_mangle]
pub extern "C" fn state_ptr() -> *const f32 {
    with_engine(|e| e.state_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn anchors_ptr() -> *const f32 {
    with_engine(|e| e.anchors_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn anchors_len() -> u32 {
    with_engine(|e| e.anchors_buf.len() as u32)
}

#[no_mangle]
pub extern "C" fn pads_ptr() -> *const f32 {
    with_engine(|e| e.pads_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn pads_len() -> u32 {
    with_engine(|e| e.pads_buf.len() as u32)
}

#[no_mangle]
pub extern "C" fn bumpers_ptr() -> *const f32 {
    with_engine(|e| e.bumpers_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn bumpers_len() -> u32 {
    with_engine(|e| e.bumpers_buf.len() as u32)
}

#[no_mangle]
pub extern "C" fn rings_ptr() -> *const f32 {
    with_engine(|e| e.rings_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn rings_len() -> u32 {
    with_engine(|e| e.rings_buf.len() as u32)
}

#[no_mangle]
pub extern "C" fn trail_ptr() -> *const f32 {
    with_engine(|e| e.trail_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn trail_len() -> u32 {
    with_engine(|e| e.trail_buf.len() as u32)
}

#[no_mangle]
pub extern "C" fn trajectory_ptr() -> *const f32 {
    with_engine(|e| e.trajectory_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn trajectory_len() -> u32 {
    with_engine(|e| e.trajectory_buf.len() as u32)
}

#[no_mangle]
pub extern "C" fn particles_ptr() -> *const f32 {
    with_engine(|e| e.particles_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn particles_len() -> u32 {
    with_engine(|e| e.particles_buf.len() as u32)
}
