# Còn lại / chưa kiểm chứng

## Chưa kiểm chứng (cần test trên Windows thật)
- `npm run app` chạy được không; WebView2 hiển thị đúng font/màu.
- Phím tắt toàn cục: đăng ký được `Win+Ctrl+G`? (nếu không sẽ tự chuyển `Ctrl+Alt+G`; Settings hiển thị phím đang dùng).
- Tray, đóng=ẩn, nhớ vị trí cửa sổ, autostart, thông báo hẹn giờ, kéo cửa sổ bằng thanh tiêu đề, resize khi `decorations:false`.
- `npm run release` ra được bộ cài NSIS; kích thước bộ cài.
- Nhập tasks.json của bản WPF với dữ liệu thật.

## Việc kế tiếp (Windows)
- [x] Popup "Thêm nhanh" riêng (đã làm, chưa test trên Windows: vị trí góc phải dưới có tính chừa taskbar xấp xỉ 72px, popup theo sáng/tối của hệ thống chứ không theo cài đặt app).
- [x] Font Inter (gói cục bộ qua @fontsource-variable/inter, có subset tiếng Việt) – đã làm.
- [x] Icon app (ảnh huy hiệu navy, `docs/app-icon-source.png`). Muốn thay: đặt ảnh vuông ≥1024px rồi `npx tauri icon <ảnh>`. Ở cỡ 16px vòng đỏ mảnh gần như mất – nếu cần có thể làm bản đơn giản riêng cho icon nhỏ.
- [ ] Icon tray tối/sáng theo theme hệ thống.
- [ ] Kéo task giữa các group qua dòng member hiện giữ nguyên vị trí theo ưu tiên (không sắp xếp tay trong group) — giống bản WPF.
- [x] CI GitHub Actions build NSIS cho Windows (`.github/workflows/mewstick-tauri.yml`): tải file .exe ở tab Actions → run → Artifacts.

## Android (sau khi Windows ổn)
- [ ] `npx tauri android init`, thêm capability riêng cho mobile (không có global-shortcut/autostart).
- [ ] Nhắc hẹn: dùng plugin notification với **lịch báo** (schedule) của hệ điều hành thay vì `setInterval` (app bị hệ thống đóng thì timer chết). Xin quyền `POST_NOTIFICATIONS` và quyền báo thức chính xác.
- [ ] Kiểm tra nhấn giữ 300ms kéo thả trên cảm ứng thật (rung, cuộn, tự cuộn mép).
- [ ] Nút "Thêm nhanh" nổi / widget thay cho phím tắt toàn cục.
- [ ] Ký APK (keystore tự tạo) để cài thủ công; không cần Play Store.
- [ ] Safe-area/notch, bàn phím ảo che ô nhập.

## Gợi ý tiếp (chưa làm)
- [ ] Tải file sao lưu trên Android WebView (thẻ `<a download>` không chạy) → dùng plugin dialog/fs của Tauri khi làm bản Android.
- [ ] Chọn hẹn "tuần sau", "cuối tuần"; lặp lại công việc (hàng ngày/tuần).
- [ ] Tìm kiếm trong trang "Đã xóa".
- [ ] Phím tắt Delete/Space khi chọn dòng (cần khái niệm chọn dòng bằng bàn phím).

## Ý tưởng, ưu tiên thấp (không cần thiết, chỉ làm nếu rảnh)
- [ ] Kéo thả link / ảnh / thư mục / file vào để thành việc kèm đính kèm. Thiết kế đã bàn: link lưu URL (dán `Ctrl+V` hoặc gõ vào ô nhập là chính; kéo từ trình duyệt chưa chắc dùng được trên Windows vì kéo thả native và HTML5 loại trừ nhau), thư mục/file lưu đường dẫn, ảnh copy vào thư mục dữ liệu của app; thả vào ô nhập = việc mới, thả lên dòng = đính kèm, thả lên group = việc mới trong group; không gọi mạng lấy tiêu đề trang trừ khi bật trong Cài đặt. Android: "Chia sẻ → Mtask" (cần plugin).
- [ ] Đồng bộ file `tasks.json` qua thư mục OneDrive/Dropbox/Syncthing tự chọn (lưu ý đường dẫn đính kèm sẽ sai trên máy khác).
