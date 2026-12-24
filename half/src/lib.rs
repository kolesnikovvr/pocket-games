//! Your Half, Please: the pen, the paper and the link format.

pub mod codec;
pub mod geom;
pub mod house;
pub mod prompts;
pub mod rng;
pub mod session;
#[cfg(target_arch = "wasm32")]
mod web;
