# Mtask (Tauri 2 + Rust + TypeScript)

Bản viết lại của Mewstick (WPF) để nhẹ, không cần cài .NET, và có thể build APK về sau.
Ưu tiên hiện tại: **bản Windows chạy ngon trước**, Android sau.

## Chạy thử

```bash
npm install
npm run dev      # chỉ giao diện, trong trình duyệt (dữ liệu lưu localStorage) – nhanh nhất để chỉnh UI
npm run app      # app Tauri thật (cần Rust + WebView2; Windows 10/11 có sẵn WebView2)
npm test         # kiểm thử logic (vitest)
npm run contrast # kiểm tra độ tương phản màu
npm run release  # tạo bộ cài .exe (NSIS) trong src-tauri/target/release/bundle/nsis
```

Yêu cầu trên Windows: Node 20+, Rust (rustup, toolchain `stable-x86_64-pc-windows-msvc`), Visual Studio Build Tools (C++).

## Tài liệu (đọc theo thứ tự)

| File | Nội dung |
|---|---|
| [docs/DECISIONS.md](docs/DECISIONS.md) | Các quyết định đã chốt và lý do |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Cấu trúc thư mục, mô hình dữ liệu, luồng xử lý, đặc tả kỹ thuật |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | Đã làm gì, phiên bản nào |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Việc còn lại, chưa kiểm chứng được gì |
| [docs/GOTCHAS.md](docs/GOTCHAS.md) | Lỗi thường gặp & lưu ý |
| [docs/THEME.md](docs/THEME.md) | Bảng màu navy, quy tắc tương phản |
| [docs/SKILL-NOTES.md](docs/SKILL-NOTES.md) | Nguyên liệu để tổng hợp thành skill dựng app/web sau này |

> Ứng dụng có tên hiển thị **Mtask** (thư mục/repo vẫn là mewstick).
