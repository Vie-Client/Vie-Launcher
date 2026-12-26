# Vie Launcher Mobile — Android (`platform/android-mobile`)

Worktree path: `d:\Vie-Worktrees\vie-launcher-android` (branch `platform/android-mobile`).

## Stack
- **UI**: Kotlin + Jetpack Compose consuming `platforms/shared/theme-tokens.json` (`#0A0A0D`, `#141419`, `#D92626`, `#D4A94E`, `#10B981`).
- **Native Core**: `native/vie_boost_core/` compiled via Android NDK r27c (`arm64-v8a`, API 24+, `-Wl,-z,max-page-size=16384`) wrapped by `platforms/android/jni/vie_boost_jni.c`.
- **Launcher Backend**: Shares `/v1/launcher/*` Discord OAuth2 + signed Vie Client loader download URLs with Desktop.
- **Mobile Renderer Strategy**: Auto-selects `MobileGlues` / `Angle` / `Zink` based on Adreno vs Mali GPU detection.
