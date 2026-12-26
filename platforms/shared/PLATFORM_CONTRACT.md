# Shared Platform Contract (Windows / macOS / Linux / Android Mobile)

All four Vie Launcher targets share identical data contracts, native C11 ABI, server auth APIs, and design tokens.

## 1. Shared TypeScript & JSON Contract
- Source of truth: `shared/types.ts`
- Boost presets: `'turbo' | 'competitive' | 'balanced' | 'low_end'`
- Sound profiles: `'apple' | 'tactile' | 'off'`
- Telemetry payload (`LiveTelemetry`): `cpuLoadPct`, `totalRamMb`, `availRamMb`, `usedRamMb`, `gamePid`, `gameRamMb`, `timerResUs`
- Multi-mod FPS config tuner (`FpsTuneReport`): tunes & backs up `options.txt`, `sodium-options.json`, `immediatelyfast.json`, `entityculling.json`, `badoptimizations.txt`, `moreculling.toml`.

## 2. Shared C11 Native ABI (`native/vie_boost_core/include/vie_boost.h`)
- `vie_probe_hardware(VieHardwareInfo*)`
- `vie_sample_telemetry(uint32_t game_pid, VieTelemetry*)`
- `vie_optimize_game_process(...)`
- `vie_verify_sha1_batch(...)`

## 3. Shared Vie Client Backend API (`https://vieservices.top`)
- `GET /v1/launcher/status` — Discord license verification (Free / Paid)
- `POST /v1/launcher/claim-free` — Claim Adopt-Tag Free key
- `POST /v1/launcher/download-url` — Signed download URL for latest `vie-loader-*.jar` (auto-routes OS native guard for Windows, macOS arm64/x64, Linux x64/arm64, Android arm64)

## 4. Shared Visual Tokens
- Source of truth: `platforms/shared/theme-tokens.json`
- Strictly zero raw Unicode emojis in UI; vector icons only (`lucide-react` on Desktop, Material Symbols Rounded / custom VectorDrawable on Android).
