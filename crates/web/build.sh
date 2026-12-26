#!/usr/bin/env bash
# Builds the core for the browser. Needs the wasm32-unknown-unknown Rust target
# and WASI SDK 34 (https://github.com/WebAssembly/wasi-sdk), which supplies the C
# library that Lua uses. Flags follow docs/wasm32.md in mlua.
set -euo pipefail

: "${WASI_SDK_PATH:?Set WASI_SDK_PATH to the folder of WASI SDK 34}"
cd "$(dirname "$0")/../.."

lib="$WASI_SDK_PATH/share/wasi-sysroot/lib/wasm32-wasip1"
export CC_wasm32_unknown_unknown="$WASI_SDK_PATH/bin/clang"
export AR_wasm32_unknown_unknown="$WASI_SDK_PATH/bin/llvm-ar"
export CFLAGS_wasm32_unknown_unknown="--target=wasm32-wasip1"
# What the linker used, for the licence notices (see notices.mjs).
map=target/wasm32-unknown-unknown/web/smolcade_web.map
mkdir -p "$(dirname "$map")"
# Encoded form, so a space in the SDK path is not read as a separator.
sep=$'\x1f'
export CARGO_ENCODED_RUSTFLAGS="-Lnative=$lib/eh${sep}-Lnative=$lib${sep}-lstatic=c++abi${sep}-lstatic=unwind${sep}-lstatic=wasi-emulated-process-clocks${sep}-lstatic=c${sep}-Clink-arg=-Map=$map"

cargo build -p smolcade-web --target wasm32-unknown-unknown --profile web --locked
ls -l target/wasm32-unknown-unknown/web/smolcade_web.wasm
