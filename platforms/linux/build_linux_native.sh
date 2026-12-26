#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
DIST_DIR="$ROOT_DIR/native/dist"
mkdir -p "$DIST_DIR"

echo "[Linux] Building C11 vie_boost_core..."
cmake -S "$ROOT_DIR/native/vie_boost_core" -B "$ROOT_DIR/native/vie_boost_core/build-linux" \
  -DCMAKE_BUILD_TYPE=Release
cmake --build "$ROOT_DIR/native/vie_boost_core/build-linux" --config Release

cp "$ROOT_DIR/native/vie_boost_core/build-linux/vie_boost_cli" "$DIST_DIR/vie_boost_cli"
cp "$ROOT_DIR/native/vie_boost_core/build-linux/libvie_boost_native.so" "$DIST_DIR/libvie_boost_native.so"
strip --strip-unneeded "$DIST_DIR/libvie_boost_native.so" || true

echo "[Linux] Building Rust vie_rust_engine..."
(cd "$ROOT_DIR/native/vie_rust_engine" && cargo build --release)
cp "$ROOT_DIR/native/vie_rust_engine/target/release/vie_rust_engine" "$DIST_DIR/vie_rust_engine"

echo "[Linux] Done -> $DIST_DIR"
