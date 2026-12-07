# Mtask

Ứng dụng việc cần làm gọn nhẹ (trước đây là Mewstick), viết bằng **Tauri 2 + Rust + TypeScript**. Chạy trên Windows, có bản Android.

Toàn bộ mã nguồn, cách chạy, cách đóng gói và tài liệu nằm trong [`mewstick-tauri/`](mewstick-tauri/README.md).

```bash
cd mewstick-tauri
npm ci
npm run app        # chạy thử
npm run release    # tạo bộ cài Windows
```

Bản WPF cũ (.NET Framework 4.8) đã được gỡ khỏi nhánh này; lịch sử vẫn còn trong git (commit `b3c543e`, nhánh `claude/mewstick-fix-build`).
