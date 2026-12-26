# Kiến Trúc Đa Nền Tảng — Windows / macOS / Linux / Android

Vie Launcher được thiết kế theo mô hình **Core C11 thuần + Hợp đồng TypeScript dùng chung**, giúp mở rộng sang nhiều hệ điều hành mà không phải viết lại thuật toán lõi.

## 1. Phân tầng ngôn ngữ tối ưu

| Tầng | Ngôn ngữ | Vai trò | Windows | Linux | macOS | Android (Lộ trình) |
|---|---|---|---|---|---|---|
| **Native Boost Core** | **C11** (`native/vie_boost_core/`) | Dò CPU/P-Core/E-Core, RAM, GPU, ưu tiên tiến trình, Timer 1ms, SHA-1 đa luồng | `.dll` + `.exe` (LLVM-MinGW Clang, static CRT) | `.so` + ELF CLI (Clang/GCC) | `.dylib` + Mach-O CLI (Universal arm64/x64) | `.so` (`arm64-v8a`, NDK API 24+, `-Wl,-z,max-page-size=16384`) |
| **Desktop Engine & Shell** | **TypeScript / Electron** (`electron/`) | Auth OAuth2/Session/Authlib, tải MC/Fabric/Adoptium, Modrinth, Tray, `safeStorage` | NSIS x64 | AppImage / `.deb` | `.dmg` (arm64 + x64) | Thay bằng Kotlin/JVM service gọi chung C11 ABI |
| **UI Layer** | **React + Tailwind + Framer Motion** (`src/`) | Giao diện sơn mài Lạc Việt, hoạt họa spring 60fps | Chung | Chung | Chung | Lộ trình: Jetpack Compose tái sử dụng token màu & icon |
| **Build & Asset Tooling** | **Python 3 / Node** (`tools/`) | Biên dịch CMake cross-platform, sinh `icon.png` / `icon.ico` / `icon.icns` | Chung | Chung | Chung | Sinh thêm mipmap Android |

## 2. Hợp đồng dữ liệu dùng chung (`shared/types.ts`)
Toàn bộ mô hình dữ liệu (`AccountProfile`, `InstanceConfig`, `BoostSettings`, `HardwareInfo`, `LaunchProgress`, `ModrinthProject`) được tách biệt hoàn toàn khỏi Electron API. Nhờ vậy khi xây dựng **Vie Launcher Mobile (Android)** hoặc di chuyển sang **Tauri v2 (Rust backend)** trong tương lai, UI và giao thức JSON vẫn giữ nguyên 100%.

## 3. Lộ trình triển khai Android (`arm64-v8a`)
1. Biên dịch `native/vie_boost_core/` bằng Android NDK r26+ với `-fvisibility=hidden` và cờ page size 16KB (`-Wl,-z,max-page-size=16384`) tương thích Android 15/16.
2. Thêm lớp bọc `jni_bridge.c` đăng ký hàm `vie_probe_hardware`, `vie_verify_sha1_batch`, `vie_optimize_game_process` qua `RegisterNatives`.
3. Tích hợp với launcher mobile Kotlin + Jetpack Compose sử dụng chung hệ màu Lạc Việt Sơn Mài (`#09080C`, `#DA251D`, `#E8B949`, `#19A97A`) và bộ icon vector.

## 4. Tích hợp tùy chọn Rust (Khi mở rộng Tauri v2)
Nếu sau này muốn giảm dung lượng bộ cài từ ~90 MB xuống ~18 MB:
- Có thể liên kết trực tiếp `vie_boost_core` (C11 ABI) vào crate Rust thông qua `cc` / `bindgen` mà không sửa dòng code C nào.
