# Còn lại / chưa kiểm chứng

## Chưa kiểm chứng (cần test trên Windows thật)
- `npm run app` chạy được không; WebView2 hiển thị đúng font/màu.
- Phím tắt toàn cục: đăng ký được `Win+Ctrl+G`? (nếu không sẽ tự chuyển `Ctrl+Alt+G`; Settings hiển thị phím đang dùng).
- Tray, đóng=ẩn, nhớ vị trí cửa sổ, autostart, thông báo hẹn giờ, kéo cửa sổ bằng thanh tiêu đề, resize khi `decorations:false`.
- `npm run release` ra được bộ cài NSIS; kích thước bộ cài.
- Nhập tasks.json của bản WPF với dữ liệu thật.

## Việc kế tiếp (Windows)
- [ ] Popup "Thêm nhanh" riêng (cửa sổ nhỏ góc phải dưới) thay vì mở cả app — hiện Ctrl+Alt+N chỉ đưa app lên và trỏ vào ô nhập.
- [ ] Font Nunito đóng gói cục bộ (hiện dùng font hệ thống: Nunito nếu máy có, nếu không Segoe UI).
- [ ] Icon app chất lượng cao (nguồn hiện chỉ 32×32 phóng to → mờ). Thay `docs/app-icon-source.png` rồi `npx tauri icon`.
- [ ] Icon tray tối/sáng theo theme hệ thống.
- [ ] Kéo task giữa các group qua dòng member hiện giữ nguyên vị trí theo ưu tiên (không sắp xếp tay trong group) — giống bản WPF.
- [ ] CI (GitHub Actions) build NSIS cho Windows.

## Android (sau khi Windows ổn)
- [ ] `npx tauri android init`, thêm capability riêng cho mobile (không có global-shortcut/autostart).
- [ ] Nhắc hẹn: dùng plugin notification với **lịch báo** (schedule) của hệ điều hành thay vì `setInterval` (app bị hệ thống đóng thì timer chết). Xin quyền `POST_NOTIFICATIONS` và quyền báo thức chính xác.
- [ ] Kiểm tra nhấn giữ 300ms kéo thả trên cảm ứng thật (rung, cuộn, tự cuộn mép).
- [ ] Nút "Thêm nhanh" nổi / widget thay cho phím tắt toàn cục.
- [ ] Ký APK (keystore tự tạo) để cài thủ công; không cần Play Store.
- [ ] Safe-area/notch, bàn phím ảo che ô nhập.
