#!/bin/sh
# Rebuilds docs/wasm.js (the module as text, so that the page never needs a request).
# Paths are remapped so the file does not depend on the machine.
set -eu
cd "$(dirname "$0")"
here=$(pwd -W 2>/dev/null || pwd)
home=${CARGO_HOME:-$HOME/.cargo}
if command -v cygpath >/dev/null 2>&1; then home=$(cygpath -m "$home"); fi
target=${CARGO_TARGET_DIR:-target}
RUSTFLAGS="--remap-path-prefix=$here=/src --remap-path-prefix=$home=/cargo" \
  cargo rustc --release --lib --crate-type cdylib --target wasm32-unknown-unknown
wasm="$target/wasm32-unknown-unknown/release/skyful.wasm"
printf 'export default "%s";\n' "$(base64 < "$wasm" | tr -d '\r\n')" > docs/wasm.js
ls -l "$wasm" docs/wasm.js
