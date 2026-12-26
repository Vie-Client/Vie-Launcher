# Vie Launcher — Linux Target (`platform/linux`)

Worktree path: `d:\Vie-Worktrees\vie-launcher-linux` (branch `platform/linux`).

## Native Stack
- **C11**: `native/vie_boost_core/` built with Clang/GCC for `x86_64` and `aarch64`.
- **Rust**: `native/vie_rust_engine/` built in release mode (`opt-level=3, LTO`).
- **Electron**: `.AppImage` and `.deb` packages.

## Performance Integrations
- `MESA_GLTHREAD=true`, `__GL_THREADED_OPTIMIZATIONS=1`, `__GL_SHADER_DISK_CACHE=1`, `vblank_mode=0` (already wired in `minecraftEngine.ts`).
- Optional `gamemoderun` wrapper auto-detected when `libgamemodeauto.so` is present.
- Wayland/X11 safe flags: `--ozone-platform-hint=auto`.
