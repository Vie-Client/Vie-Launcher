# Upstream Attribution — Zalith Launcher 2

Vie Launcher Mobile (`android-app/`) builds its Android Minecraft: Java Edition launch, JVM runtime, LWJGL, renderer, touch control, download, and account engine on top of **Zalith Launcher 2** via a reproducible overlay assembler ([assemble_vie_mobile.py](tools/assemble_vie_mobile.py)).

## Pinned Upstream
- **Project**: Zalith Launcher 2 (`https://github.com/ZalithLauncher/ZalithLauncher2`)
- **Copyright**: MovTery & Zalith Launcher contributors
- **License**: GNU General Public License v3.0 (GPL-3.0)
- **Pinned Commit**: `38c3e644389bd7f6659ec62c0234910e9d63f768` (2.9.3)

## Additional Credits
- **PojavLauncher** (`https://github.com/PojavLauncherTeam/PojavLauncher`) — foundational Android JVM/LWJGL execution pipeline inherited by Zalith Launcher 2.
- **Vie Launcher Overlay** (`android-app/vie-overlay/`) — Discord OAuth2 verification, Vie Client Free/Paid arm64 installer, native C11 `libvie_boost_jni.so` hardware telemetry & priority tuner, and 6-file reversible FPS config tuner.

## Distribution & License
Vie Launcher Mobile is distributed under **GPL-3.0-or-later** in compliance with Zalith Launcher 2's GPL-3.0 license. No upstream binary blobs or signing keystores are committed directly to this repository; `assemble_vie_mobile.py` fetches the pinned upstream commit at build time and applies the overlay cleanly.
