#!/bin/sh
# Rebuilds docs/gale.wasm. Paths are remapped so the file does not depend on the machine.
set -eu
cd "$(dirname "$0")"
here=$(pwd -W 2>/dev/null || pwd)
home=${CARGO_HOME:-$HOME/.cargo}
if command -v cygpath >/dev/null 2>&1; then home=$(cygpath -m "$home"); fi
target=${CARGO_TARGET_DIR:-target}
RUSTFLAGS="--remap-path-prefix=$here=/src --remap-path-prefix=$home=/cargo -C opt-level=s" \
  cargo rustc --release --lib --crate-type cdylib --target wasm32-unknown-unknown
cp "$target/wasm32-unknown-unknown/release/gale.wasm" docs/gale.wasm
ls -l docs/gale.wasm
