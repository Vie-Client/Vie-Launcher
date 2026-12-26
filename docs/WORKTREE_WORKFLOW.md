# Multi-Platform Git Worktree Workflow

Vie Launcher uses an isolated Git repository (`d:\Vie-Client-main\vie-launcher`) with dedicated sibling worktrees so **Windows**, **macOS**, **Linux**, and **Android Mobile** evolve in parallel without merge collisions or touching the Vie Client mod repo.

## Worktree Map
| Branch | Path | Purpose |
|---|---|---|
| `main` | `d:\Vie-Client-main\vie-launcher` | Shared core, Windows flagship build, `shared/types.ts` |
| `platform/macos` | `d:\Vie-Worktrees\vie-launcher-macos` | Universal `arm64`/`x86_64` `.dmg`, Mach-O C11 + Rust |
| `platform/linux` | `d:\Vie-Worktrees\vie-launcher-linux` | `.AppImage` / `.deb`, GameMode & Mesa tuning |
| `platform/android-mobile` | `d:\Vie-Worktrees\vie-launcher-android` | Kotlin + Jetpack Compose + NDK `arm64-v8a` JNI |

## Common Commands
```powershell
# Inspect all worktrees and dirty status
.\tools\sync_worktrees.ps1

# Pull latest shared main into a platform branch
cd d:\Vie-Worktrees\vie-launcher-macos
git rebase main
```
