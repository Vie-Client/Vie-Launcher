#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
DIST_DIR="$ROOT_DIR/native/dist"
mkdir -p "$DIST_DIR"

echo "[macOS] Building Universal (arm64 + x86_64) C11 vie_boost_core..."
cmake -S "$ROOT_DIR/native/vie_boost_core" -B "$ROOT_DIR/native/vie_boost_core/build-mac" \
  -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_OSX_ARCHITECTURES="arm64;x86_64" \
  -DCMAKE_OSX_DEPLOYMENT_TARGET="12.0"
cmake --build "$ROOT_DIR/native/vie_boost_core/build-mac" --config Release

cp "$ROOT_DIR/native/vie_boost_core/build-mac/vie_boost_cli" "$DIST_DIR/vie_boost_cli"
cp "$ROOT_DIR/native/vie_boost_core/build-mac/libvie_boost_native.dylib" "$DIST_DIR/libvie_boost_native.dylib"
codesign --force --sign - "$DIST_DIR/vie_boost_cli" "$DIST_DIR/libvie_boost_native.dylib"

echo "[macOS] Building Rust vie_rust_engine (arm64 + x86_64)..."
(cd "$ROOT_DIR/native/vie_rust_engine" && \
  cargo build --release --target aarch64-apple-darwin && \
  cargo build --release --target x86_64-apple-darwin && \
  lipo -create target/aarch64-apple-darwin/release/vie_rust_engine \
               target/x86_64-apple-darwin/release/vie_rust_engine \
               -output "$DIST_DIR/vie_rust_engine")
codesign --force --sign - "$DIST_DIR/vie_rust_engine"

echo "[macOS] Done -> $DIST_DIR"
