# Chính Sách Bảo Mật — Vie Launcher

## 1. Bảo vệ thông tin đăng nhập
- Toàn bộ `accessToken`, `refreshToken`, và thông tin phiên `Authlib` được lưu tách biệt khỏi metadata tài khoản trong tệp `tokens.enc`.
- Mã hóa trực tiếp bằng kho bảo mật hệ điều hành thông qua Electron `safeStorage` (**Windows DPAPI**, **macOS Keychain**, **Linux libsecret / KWallet**).
- Trường hợp môi trường Linux headless chưa bật keyring, ứng dụng sử dụng fallback AES-256-GCM gắn với máy cục bộ.
- Không bao giờ ghi token, JWT hoặc mật khẩu ra tệp nhật ký (`console`), crash log hoặc gửi về máy chủ bên thứ ba.

## 2. Kết nối mạng minh bạch
Launcher chỉ kết nối đến các endpoint công khai, rõ ràng:
- `piston-meta.mojang.com` / `launchermeta.mojang.com` / `resources.download.minecraft.net` (tải Minecraft & assets)
- `meta.fabricmc.net` / `maven.fabricmc.net` (Fabric Loader)
- `api.adoptium.net` (Adoptium Temurin Java)
- `api.modrinth.com` / `cdn.modrinth.com` (kho mod Modrinth)
- `login.microsoftonline.com` / `user.auth.xboxlive.com` / `xsts.auth.xboxlive.com` / `api.minecraftservices.com` (Microsoft OAuth2 & xác minh Session Token)
- Máy chủ `Authlib-Injector` do người dùng chủ động cấu hình (Ely.by, LittleSkin, v.v.).

## 3. Không telemetry & Bản phát hành tái tạo được
- Không thu thập dữ liệu hành vi, không analytics ẩn.
- Mọi bản phát hành chính thức được build qua **GitHub Actions** kèm tệp `SHA256SUMS.txt` để cộng đồng tự kiểm chứng.
- Dự án mã nguồn mở GPLv3 đủ điều kiện đăng ký ký số miễn phí qua **SignPath.io Foundation** nhằm loại bỏ cảnh báo Windows SmartScreen.

## 4. Báo cáo lỗ hổng bảo mật
Vui lòng báo cáo riêng tư qua mục **Security Advisories** trên kho lưu trữ GitHub chính thức thay vì mở issue công khai.
