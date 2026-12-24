#!/bin/sh
# Rebuilds docs/letter.wasm. Paths are remapped so the file does not depend on the machine.
set -eu
cd "$(dirname "$0")"
here=$(pwd -W 2>/dev/null || pwd)
home=${CARGO_HOME:-$HOME/.cargo}
if command -v cygpath >/dev/null 2>&1; then home=$(cygpath -m "$home"); fi
target=${CARGO_TARGET_DIR:-target}
# Randomness comes from the one import in src/wasm.rs, crypto.getRandomValues.
RUSTFLAGS="--cfg getrandom_backend=\"custom\" --remap-path-prefix=$here=/src --remap-path-prefix=$home=/cargo" \
  cargo rustc --release --locked --lib --crate-type cdylib --target wasm32-unknown-unknown
cp "$target/wasm32-unknown-unknown/release/sealed.wasm" docs/letter.wasm
ls -l docs/letter.wasm
