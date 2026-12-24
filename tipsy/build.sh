#!/bin/sh
# Rebuilds fonts/ and docs/font.wasm. Paths are remapped so the files do not depend on the machine.
set -eu
cd "$(dirname "$0")"
here=$(pwd -W 2>/dev/null || pwd)
home=${CARGO_HOME:-$HOME/.cargo}
if command -v cygpath >/dev/null 2>&1; then home=$(cygpath -m "$home"); fi
target=${CARGO_TARGET_DIR:-target}
export RUSTFLAGS="--remap-path-prefix=$here=/src --remap-path-prefix=$home=/cargo"
cargo run --release --locked --bin make-font -- fonts
cargo rustc --release --locked --lib --crate-type cdylib --target wasm32-unknown-unknown
cp "$target/wasm32-unknown-unknown/release/steady_now.wasm" docs/font.wasm
ls -l docs/font.wasm
