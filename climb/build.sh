#!/bin/sh
# Rebuilds docs/thwup.wasm. Paths are remapped so the file does not depend on the machine.
set -eu
cd "$(dirname "$0")"
here=$(pwd -W 2>/dev/null || pwd)
home=${CARGO_HOME:-$HOME/.cargo}
if command -v cygpath >/dev/null 2>&1; then home=$(cygpath -m "$home"); fi
RUSTFLAGS="--remap-path-prefix=$here=/src --remap-path-prefix=$home=/cargo" \
  cargo rustc --release --locked --lib --crate-type cdylib --target wasm32-unknown-unknown
cp "${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release/thwup.wasm" docs/thwup.wasm
ls -l docs/thwup.wasm
