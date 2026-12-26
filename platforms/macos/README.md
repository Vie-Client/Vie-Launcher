# Vie Launcher — macOS Target (`platform/macos`)

Worktree path: `d:\Vie-Worktrees\vie-launcher-macos` (branch `platform/macos`).

## Native Stack
- **C11**: `native/vie_boost_core/` built as Universal Mach-O (`arm64` + `x86_64`) via Clang / CMake.
- **Rust**: `native/vie_rust_engine/` built for `aarch64-apple-darwin` and `x86_64-apple-darwin`, merged with `lipo`.
- **Electron**: `.dmg` universal package (`electron-builder --mac --universal`).

## Key Platform Notes
- On Apple Silicon (`arm64`), ad-hoc codesign every Mach-O binary (`codesign --force --sign - <bin>`).
- Default JVM flag `-XstartOnFirstThread` is required for LWJGL/GLFW on macOS.
- Use `~/Library/Application Support/VieLauncher` for instances and `~/Library/Caches/vie-launcher` for staging.
