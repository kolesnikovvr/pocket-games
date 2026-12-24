#!/bin/sh
# sh build.sh        the page's checker, docs/engine.js
# sh build.sh cli    the command-line program, in dist/
# sh build.sh test   the tests
# Everything is compiled with the same flags, which keep the paths of this machine out of the
# results. A plain "cargo build" or "cargo test" does not do that, so do not pass on its files.
set -eu
cd "$(dirname "$0")"
here=$(pwd -W 2>/dev/null || pwd)
home=${CARGO_HOME:-$HOME/.cargo}
sysroot=$(rustc --print sysroot)
target=${CARGO_TARGET_DIR:-$here/target}
if command -v cygpath >/dev/null 2>&1; then home=$(cygpath -m "$home"); sysroot=$(cygpath -m "$sysroot"); target=$(cygpath -m "$target"); fi
export CARGO_TARGET_DIR="$target/mapped"
flags="--remap-path-prefix=$here=/src --remap-path-prefix=$home=/cargo --remap-path-prefix=$sysroot=/rust --remap-path-prefix=$target=/target"
back() { printf %s "$1" | sed 's#/#\\#g'; }
flags="$flags --remap-path-prefix=$(back "$here")=/src --remap-path-prefix=$(back "$home")=/cargo"
case "${1:-page}" in
  page)
    RUSTFLAGS="$flags" cargo rustc --release --locked --lib --crate-type cdylib --target wasm32-unknown-unknown
    node web/pack.mjs "$CARGO_TARGET_DIR/wasm32-unknown-unknown/release/declare_check.wasm" docs/engine.js
    node web/no-paths.mjs docs/engine.js ;;
  cli | test)
    export RUSTFLAGS="$flags -C target-feature=+crt-static"
    if [ "$1" = test ]; then cargo test --release --locked -- --test-threads=1; fi
    cargo build --release --locked --bin declare-check
    exe=declare-check
    [ -f "$CARGO_TARGET_DIR/release/$exe.exe" ] && exe=declare-check.exe
    node web/no-paths.mjs "$CARGO_TARGET_DIR/release/$exe"
    mkdir -p dist
    cp "$CARGO_TARGET_DIR/release/$exe" LICENSE docs/THIRD-PARTY.txt dist/ ;;
  *) echo "Use: sh build.sh [page|cli|test]" >&2; exit 2 ;;
esac
