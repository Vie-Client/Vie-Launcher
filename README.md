# Vie Launcher

Trình khởi chạy Minecraft **miễn phí, mã nguồn mở (GPLv3)** với giao diện hiện đại tối giản, banner cảnh quan Minecraft nhiều khung cảnh, hỗ trợ đa tài khoản/alting và **nhân tăng tốc FPS viết bằng C11 + Rust**.

> **Minh bạch mã nguồn:** Repo này **chỉ chứa mã nguồn Launcher**, tuyệt đối **không** chứa mã bảo mật nội bộ, khóa riêng tư hay thành phần đóng nguồn của Vie Client. Mọi phiên đăng nhập (Microsoft / Session Token / Authlib) được mã hóa cục bộ bằng kho khóa hệ điều hành (`safeStorage`: Windows DPAPI / macOS Keychain / Linux libsecret).

## Kiến trúc đa ngôn ngữ

```text
vie-launcher/
├── native/vie_boost_core/   # Nhân C11 (CMake + Ninja + Clang) — Boost FPS, P-Core, Timer 1ms, SHA-1 đa luồng
├── native/vie_rust_engine/  # Nhân Rust — Parse servers.dat/latest.log, giải nén ZIP/JAR, xác minh hash Rayon, auto-tune options.txt
├── electron/                # Shell đa nền tảng (Node/TypeScript/esbuild) — Auth, Engine tải MC, Modrinth, IPC an toàn
├── shared/types.ts          # Hợp đồng dữ liệu dùng chung cho Windows / macOS / Linux / Android tương lai
├── src/                     # Giao diện React + Tailwind + Framer Motion (ZERO emoji, song ngữ VI/EN)
├── tools/                   # Script Python / Node build native, nhập logo gốc và sinh tài nguyên
└── docs/                    # Lộ trình mở rộng macOS / Linux / Android ARM64
```

## Tính năng chính

- **Giao diện sạch & hiện đại:** Logo rồng đỏ–vàng chính gốc của Vie Client, banner bầu trời/cảnh quan Minecraft (Hoàng hôn / Đêm sao / Anh đào), phông chữ `Be Vietnam Pro` hỗ trợ tiếng Việt có dấu chuẩn 100%, song ngữ `VI / EN`.
- **Đa tài khoản & Alting:**
  - **Microsoft OAuth2** (Device Code Flow chính thức, tự làm mới token).
  - **Session Token** (nhập token trực tiếp hoặc `user:uuid:token`, tự xác minh UUID/tên từ Mojang, xem hạn JWT, sao chép token an toàn).
  - **Authlib-Injector / Yggdrasil** (hỗ trợ Ely.by, LittleSkin, máy chủ tùy chỉnh).
  - **Cracked / Offline** (tạo UUIDv3 đúng chuẩn Minecraft `OfflinePlayer:<tên>`).
- **Nhân C11 Tăng Tốc FPS (`vie_boost_core`):**
  - Tự dò lõi P-Core / E-Core (CPU lai Intel/AMD), dung lượng RAM, tên GPU.
  - Ưu tiên CPU Cao cho tiến trình Minecraft, gắn lõi P-Core thông minh, độ phân giải Timer `1ms` (tự khôi phục khi thoát game), ép GPU rời hiệu năng cao, giải phóng RAM launcher khi thu gọn xuống khay hệ thống.
  - Tổng hợp cờ JVM tối ưu (`Generational ZGC` cho Java 21 + RAM >= 6GB, hoặc `Tuned G1GC` cho máy cấu hình thấp).
  - Kiểm tra SHA-1 đa luồng cực nhanh bằng C11.
- **Kho Mod & Gói Tối Ưu FPS 1-Click:** Tích hợp Modrinth API v2 cài `Fabric API`, `Sodium`, `Lithium`, `FerriteCore`, `ImmediatelyFast`, `EntityCulling`, `BadOptimizations`, `Krypton` chỉ với 1 lần nhấn.
- **Nhật ký an toàn:** Xuất crash log tự động che `--accessToken`, JWT, email, địa chỉ IP và đường dẫn người dùng.

## Build từ mã nguồn

```bash
cd vie-launcher
npm install
npm run build:native     # Biên dịch C11 core bằng CMake + Ninja + Clang
npm run build:branding   # Nhập logo Vie Client và sinh assets/icon.png, icon.ico & scene banners
npm run build            # Kiểm tra TypeScript + đóng gói Electron & Renderer
npm test                 # Chạy toàn bộ unit test (Vitest)
npm start                # Mở Vie Launcher
npm run pack:win         # Đóng gói bộ cài Windows NSIS x64
```

## Giấy phép & Thương hiệu

Mã nguồn được phát hành theo giấy phép **GNU GPLv3** (`LICENSE`). Tên thương hiệu **"Vie Launcher"** và biểu tượng rồng độc quyền không thuộc phạm vi cấp phép mã nguồn mở.

### Ghi công ảnh nền Minecraft Shader (MIT)
Các ảnh chụp in-game Minecraft shader trong `src/assets/mc-scene-*.jpg` được sử dụng theo giấy phép **MIT** từ các dự án mã nguồn mở trên Modrinth:
- **Mellow Shader** (`mc-scene-sunset.jpg`)
- **Miniature Shader** (`mc-scene-night.jpg`, `mc-scene-cherry.jpg`, `mc-scene-dawn.jpg`)
