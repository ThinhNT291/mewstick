# Changelog

## 2.0.0-alpha.1 — 2026-12-05 (chưa chạy thử trên Windows)
Khởi tạo bản Tauri 2, port đủ tính năng của bản WPF 1.0.3:
- Core: parser gõ tắt, Store (task, group, xoá mềm/khôi phục, sắp xếp, thống kê, nhập dữ liệu WPF) + 18 test.
- UI: sidebar/bottom bar responsive; 4 trang (Công việc, Thống kê, Đã xóa, Cài đặt); composer với hộp chọn ưu tiên; menu chuột phải / nút ⋯; sửa tại chỗ (double-click); dialog nhắc hẹn & ưu tiên.
- Kéo thả bằng pointer events: task vào/ra group, kéo cả group, hoạt ảnh FLIP.
- Giao diện navy sáng/tối + script tương phản (tất cả cặp đạt WCAG AA).
- Rust: lưu file nguyên tử, tray, đóng=ẩn, single-instance, nhớ cửa sổ, phím tắt toàn cục, autostart, thông báo.
- Kiểm tra đã làm: `vitest` (18 pass), `tsc --noEmit`, `vite build`, `cargo check` (Linux), kịch bản Playwright trên Chromium (thêm task, tạo group, kéo task vào group, kéo group đổi chỗ, tick, thu gọn, dark, bottom bar, lưu/tải lại — không lỗi console).

## 2.0.0-alpha.2
- Đổi font sang Inter, đóng gói cục bộ (chạy offline, hỗ trợ tiếng Việt).
- Popup Thêm nhanh: Ctrl+Alt+N / menu khay mở cửa sổ nhỏ không viền; Enter gửi sự kiện `quick-add-task` về cửa sổ chính (chỉ cửa sổ chính ghi file), Esc hoặc mất focus thì ẩn.
- CI: workflow build bộ cài Windows, chạy test + contrast, đính kèm .exe.

## 2.0.0-alpha.3
- Sửa lỗi `npm run app` trên Windows: Vite không còn theo dõi `src-tauri` (EBUSY).

## 2.0.0-alpha.4
- Sửa popup Thêm nhanh trắng/treo app trên Windows: `open_quick` thành lệnh async; popup không tự ẩn ở lần mất focus đầu.
- Lưu vị trí/kích thước cửa sổ khi ẩn xuống khay và khi thoát.
- Task chưa đặt ưu tiên có màu khác nhau theo dòng (dải hue lệch 18°/dòng như bản WPF), cả sáng và tối.

## 2.0.0-alpha.5
- Parser: nhận `-8 giờ 5 phút`, `-8h30`, `-ngày 25 tháng 12 năm 2027`, `-ngày 25/12/27`, `-dd/mm/yy`, `-thứ hai…-chủ nhật` (không phân biệt hoa/thường, gõ không dấu cũng được), chuẩn hoá khoảng trắng/ký tự đặc biệt; mã sai giữ nguyên chữ. 27 test.
- Icon đổi sang Heroicons (outline).
- Màu dòng: cùng dải navy, sáng hơn nền; ô nhập cùng kiểu dòng task.
- Bảng hướng dẫn gõ tắt cập nhật.

## 2.0.0-alpha.6
- Icon mới (tách nền ảnh huy hiệu), áp dụng cho app, tray, installer NSIS (sidebar/header), logo ở sidebar.
- Tìm kiếm: Ctrl+F, `/`, Ctrl+Alt+F (toàn cục), nút kính lúp, vuốt xuống trên cảm ứng; làm nổi phần khớp; không phân biệt dấu.
- Hoàn tác (Ctrl+Z / nút "Hoàn tác" sau khi xoá) cho mọi thao tác thay đổi dữ liệu.
- Xuất/nhập sao lưu JSON.
- Phím tắt trong app: Ctrl+F, Ctrl+N, Ctrl+Z, /, Esc.
- Parser: `-hôm nay`, `-mai`, `-ngày mai`, `-ngày mốt/kia`. 34 test.

## 2.0.0-alpha.7 — hoàn thiện group
- Tạo group rỗng; nút + trên tiêu đề group và mục menu "Thêm việc vào group này" (chip đích trong ô nhập, bấm × để bỏ).
- Kéo đổi chỗ task trong cùng group/cùng ưu tiên (hoạt ảnh FLIP, hysteresis nửa dòng).
- Vùng "Thả vào đây để đưa ra khỏi group" xuất hiện khi kéo task đang ở trong group.
- Hoàn thành tất cả / bỏ hoàn thành tất cả trong group; đổi màu group; ✓ khi group xong.
- 40 test.

## 2.0.0-alpha.8
- Parser: `9h`, `21h`, `10h30`, `9 giờ` nhận cả khi không có dấu `-`; thêm buổi `-sáng/-trưa/-chiều/-tối/-đêm` (+ nay/mai/mốt/thứ…), giờ mặc định theo buổi, đổi 12h→24h khi kèm giờ. 46 test.
- Icon mới: ô vuông trắng + dấu tick xanh lá dày, không vòng tròn; áp dụng cho app, tray, installer, sidebar.
- Chấm đỏ trên icon khay và taskbar (Windows overlay) khi có việc quá giờ chưa tick.

## Quy trình phiên bản
- `npm run release` tự nâng **minor** (x.y.z → x.(y+1).0) ở `tauri.conf.json`, `package.json`, `package-lock.json`, `Cargo.toml`, `Cargo.lock` (script `scripts/bump-version.mjs`) rồi build bộ cài; nhớ commit các file đổi số. `npm run release:nobump` build không nâng (CI dùng cái này).
- Thông tin tác giả: ThinhNT <tienthinh036@gmail.com> (package.json, Cargo.toml, publisher/copyright của bộ cài, mục Giới thiệu trong Cài đặt).

## 2.0.0-alpha.14 — Khoá hành vi web, tạo group từ Thêm nhanh
- `src/lockdown.ts`: chặn menu chuột phải mặc định của WebView (Back/Refresh/Save as/Print/More tools), Ctrl+P/S/U/J/G/O, zoom (Ctrl+lăn, Ctrl +/−/0), Alt+←/→, kéo-thả link/ảnh/file vào cửa sổ, chuột giữa, gạch đỏ chính tả. Bản build (PROD) chặn thêm F5/Ctrl+R/F12/Ctrl+Shift+I; khi `npm run app` (DEV) vẫn để F5/F12 để debug. Áp cho cả popup Thêm nhanh.
- Popup Thêm nhanh: gõ `@` + tên (được có dấu cách) chưa có → mục "＋ Tạo group “tên”"; Tab/Enter chọn → thẻ `＋tên`; Enter ghi việc vào group mới (tạo nếu chưa có, dùng lại group trùng tên không phân biệt hoa/thường/dấu).
- Tên group mặc định theo ngôn ngữ ("Group mới" / "New group").
- `scripts/reset-icon-cache.ps1`: xoá cache icon Windows khi taskbar vẫn hiện icon cũ.

## 2.0.0-alpha.13 — Icon mới (C1)
- Icon C1: nền navy bo tròn, ba dòng kẻ trắng, huy hiệu tick xanh lá ở góc dưới phải. Áp cho exe/ico/icns, các cỡ Windows Store, Android (mipmap), tray (`tray.png`, `tray-badge.png` có chấm đỏ góc trên phải), icon phủ taskbar (`overlay-dot.png`), logo trên thanh tiêu đề/sidebar, ảnh bộ cài NSIS (`sidebar.bmp`, `header.bmp`).
- Nguồn: `docs/icon-options/c1-lines.svg` → `docs/app-icon-source.png` (1024px) → `npx tauri icon docs/app-icon-source.png`.

## 2.0.0-alpha.12 — Thêm nhanh chọn group, chữ nhỏ hơn
- Popup Ctrl+Alt+N: gõ `@` hiện danh sách group (lọc theo chữ gõ sau @, không cần dấu); ↑/↓ chọn, Tab hoặc Enter xác nhận → chip `@Group` hiện cạnh ô nhập, Enter ghi việc vào group đó; Backspace trên ô trống bỏ chip; Esc đóng danh sách. Cửa sổ popup tự cao lên (mép dưới cố định) qua lệnh Rust `quick_resize`; danh sách group đọc lại từ file mỗi lần popup hiện.
- Chữ 12 → 11px, dòng 34 → 30px, chip 10px.
- `docs/icon-options/`: hai phương án icon (A mèo tick, B monogram M) để chọn.

## 2.0.0-alpha.11 — Gọn hơn, ghim việc, tiếng Anh
- Chữ nhỏ hơn một cỡ (13 → 12px), dòng thấp hơn (34px), nút tròn/nút ⋯ nhỏ lại.
- Bỏ thanh màu bên trái mỗi dòng (nền dòng đã có màu); nền dòng ưu tiên đậm hơn chút (11%).
- Nền group nhạt hơn một chút (52%/33% → 48%/35%), tương phản chữ trắng vẫn ≥ 4.5.
- Ghim việc: menu → "Ghim lên đầu". Việc lẻ ghim nằm trên cả group; việc trong group chỉ lên đầu group. Việc đã xong bỏ qua ghim. Có biểu tượng bookmark trên dòng.
- Desktop: bỏ nút ⋯ (dùng chuột phải), menu bỏ "Sửa" (bấm đúp để sửa); mobile giữ nguyên. Bỏ mục ghim cửa sổ trong Cài đặt (còn nút trên thanh tiêu đề).
- Tiếng Anh: nút **EN/VI** cạnh nút sáng/tối trên thanh tiêu đề (hiện ngôn ngữ sẽ đổi sang); lần chạy đầu theo ngôn ngữ hệ thống. Toàn bộ giao diện, thông báo, nhãn lặp. Gõ tắt tiếng Anh: `-p1..-p4 -today -tomorrow -mon..-sun -next week -weekend -next month -morning/-afternoon/-evening -daily -weekly -every 2 days -every mon -9am -9:30pm`; mã tiếng Việt vẫn dùng được song song.
- 67 test.

## 2.0.0-alpha.10 — Tiện ích nhỏ
- Ghi chú một dòng: gõ `... // ghi chú` (cần dấu cách trước `//`, link `http://` không bị cắt; mã trong ghi chú không được nhận diện). Hiện dưới tên việc, tìm kiếm cả ghi chú.
- Hoãn: menu ⋯ của việc có hẹn → Hoãn 10 phút / 1 giờ / sang mai; dải trên danh sách có nút hoãn hàng loạt cho mọi việc đang quá hạn (có Hoàn tác).
- Nhắc trước giờ hẹn (Cài đặt: Tắt/5/10/30/60 phút), mỗi việc báo một lần; đổi giờ thì báo lại.
- Bộ lọc "Hôm nay · n" (quá hạn + hôm nay, chưa xong) trên dải phía trên danh sách.
- Android: APK debug build qua GitHub Actions (job `android`).
- 61 test.

## 2.0.0-alpha.9 — Mtask
- Đổi tên thành **Mtask** (cửa sổ, khay, bộ cài, exe `Mtask.exe`).
- Việc lặp lại; hẹn `-tuần sau`, `-thứ N tuần sau`, `-cuối tuần`, `-tháng sau`.
- Sắp xếp: Eisenhower → giờ hẹn → A–Z (hoặc giờ hẹn trước, chọn trong Cài đặt); bỏ xếp tay.
- Rê chuột: thùng rác trượt ra, xóa 1 click (có Hoàn tác).
- Giao diện sáng có dải 7 sắc cầu vồng bắt đầu từ navy (cả giao diện tối); thanh dưới chỉ icon khi thu nhỏ.
- Thanh tiêu đề: logo + Mtask + ô tìm kiếm (desktop), phím tìm kiếm nhảy vào ô; bỏ nút kính lúp trên desktop.
- Tự co giãn chiều cao cửa sổ theo số việc (tối đa 10).
- 56 test.
