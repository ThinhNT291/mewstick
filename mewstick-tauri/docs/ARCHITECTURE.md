# Kiến trúc & đặc tả kỹ thuật

## Sơ đồ
```
┌──────────────── WebView (HTML/CSS/TS) ────────────────┐      ┌──────── Rust (src-tauri) ────────┐
│ ui/app.ts  ── vẽ DOM, menu, dialog                    │      │ load_data / save_data (JSON)     │
│ ui/drag.ts ── kéo thả (pointer events)                │ IPC  │ tray, đóng=ẩn, single-instance   │
│ core/store.ts ── trạng thái + nghiệp vụ (thuần TS)    │◄────►│ plugin: global-shortcut,         │
│ platform.ts ── cầu nối Tauri/trình duyệt              │      │ autostart, notification,         │
└───────────────────────────────────────────────────────┘      │ window-state                     │
                                                               └──────────────────────────────────┘
```

## Cây thư mục
```
mewstick-tauri/
  index.html, vite.config.ts, tsconfig.json, package.json
  src/
    main.ts            khởi động: nạp dữ liệu → Store → App; lưu debounce; timer nhắc hẹn; phím tắt
    platform.ts        MỌI thứ phụ thuộc nền tảng (lưu, ghim, thông báo, phím tắt, autostart). try/catch từng lệnh
    style.css          token màu + toàn bộ CSS (responsive bằng media query 560px)
    core/              KHÔNG import DOM/Tauri
      types.ts         Task, RowView, Settings, Quadrant
      parser.ts        gõ tắt -gq/-hh:mm/-dd/mm
      time.ts          ISO giờ địa phương (không múi giờ), định dạng
      store.ts         Store: mọi thao tác task/group, sắp xếp, thống kê, importLegacy
    ui/
      app.ts           khung (sidebar/bottom bar), 4 trang, composer, danh sách, menu, dialog
      drag.ts          DragController
      icons.ts         icon SVG (path Material)
  src-tauri/           Rust: Cargo.toml, tauri.conf.json, capabilities/default.json, src/lib.rs, icons/
  tests/core.test.ts   vitest
  scripts/contrast.mjs kiểm tra tương phản
  docs/                tài liệu
```

## Mô hình dữ liệu (`tasks.json`)
```jsonc
{ "version": 2,
  "settings": { "dark": false, "pinned": false, "autostart": false },
  "tasks": [ {
    "id": "uuid", "content": "Họp nhóm", "isDone": false,
    "createdAt": "2026-12-05T08:00:00",      // giờ địa phương, KHÔNG có múi giờ
    "dueAt": "2026-12-05T14:30:00" | null, "completedAt": null,
    "quadrant": 0..4,                         // 0 chưa đặt, 1 gq, 2 kq, 3 gk, 4 kk
    "isDeleted": false, "deletedAt": null,    // xoá mềm: vẫn nằm trong file
    "isGroupHeader": false,                   // true = dòng tiêu đề group (content = tên group)
    "groupId": "uuid của header" | null,
    "isCollapsed": false,                     // chỉ có nghĩa với header
    "hue": null,                              // (header) màu group 0–359, null = navy
    "order": 0, "isNotified": false } ] }
```
Group là **danh sách phẳng**: header là một `Task` có `isGroupHeader`, thành viên trỏ `groupId`. Dữ liệu suy ra (ẩn, tiến độ "2/5", group xong) tính lại mỗi lần ở `Store.rows()`, không lưu.

## Quy tắc sắp xếp (`Store.buildOrder`)
1. Group còn việc (theo `order` của header) → mỗi group: header + thành viên.
2. Task lẻ.
3. Group xong hết (≥1 task và tất cả tick) rớt xuống cuối.
Trong mỗi vùng thành viên: chưa xong theo ưu tiên (gq<kq<gk<kk<chưa đặt, ổn định), đã xong xếp theo `completedAt` mới → cũ.
Task trỏ tới group không tồn tại tự ra ngoài group. `order` của header được đánh số lại liên tục sau mỗi lần sắp xếp.

## Kéo thả
- Chuột: kéo khi dịch >6px. Cảm ứng: nhấn giữ 300ms (rung nhẹ), di chuyển sớm hơn = cuộn.
- Kéo task: dòng "ma" bám con trỏ; group đích được viền sáng; thả → `Store.dropTaskOn`.
- Kéo header: thành viên của group đang kéo bị ẩn khỏi danh sách trong lúc kéo (mang cả nhóm); `Store.dragGroupOver` hoán đổi khi con trỏ qua nửa dòng group đích.
- Hoạt ảnh trượt: **FLIP** trong `renderList` (đo `top` cũ theo `data-id`, vẽ lại, `element.animate` từ chênh lệch về 0).
- Sau khi thả chặn click 250ms để không bật/tắt thu gọn nhầm.

## Lưu trữ
`Store.onPersist` → debounce 250ms → `platform.saveData` → lệnh Rust `save_data` (ghi `tasks.json.tmp` rồi rename). Còn ghi ngay khi `beforeunload`/ẩn tab.
Đường dẫn: Windows `%AppData%\io.github.thinhnt291.mewstick\tasks.json`.

## Nhắc hẹn
`setInterval` 30s: `Store.dueTasks()` (quá hạn, chưa xong, chưa báo) → `platform.notify` → `markNotified`. Đổi giờ hẹn thì `isNotified` về false.
**Hạn chế:** timer chỉ chạy khi app còn sống (ẩn xuống khay vẫn chạy). Android cần thông báo lên lịch của hệ điều hành (xem ROADMAP).

## Cửa sổ & hệ thống (desktop)
- `decorations:false` + thanh tiêu đề tự vẽ (`data-tauri-drag-region`), nút Ghim/Ẩn.
- Đóng cửa sổ = ẩn xuống khay; thoát bằng menu khay. Single-instance. Nhớ vị trí/kích thước (window-state).
- Phím tắt toàn cục: `Ctrl+Alt+N` (mở + trỏ vào ô nhập), `Ctrl+Alt+M` (bật/tắt), `Win+Ctrl+G` ghim (dự phòng `Ctrl+Alt+G` nếu bị chiếm).
- Capabilities (`src-tauri/capabilities/default.json`) chỉ cấp quyền UI thực sự dùng; giới hạn `platforms` desktop.

## Responsive
`@media (max-width: 559.98px)`: ẩn sidebar, hiện bottom bar (4 nút, có `env(safe-area-inset-bottom)`). Cùng một danh sách nút `PAGES` render vào cả hai.

## Quy tắc nhận diện giờ/ngày (`core/parser.ts`)
Chuẩn hoá trước (`normalizeInput`): NFC, mọi khoảng trắng lạ → 1 dấu cách, gạch ngang Unicode → `-`, `：`/`／` toàn góc → `:` `/`.
Mọi mã phải có **`-` ngay trước** (đầu chuỗi hoặc sau dấu cách), không phân biệt hoa/thường, nhận cả gõ không dấu.

| Loại | Dạng nhận | Ghi chú |
|---|---|---|
| Ưu tiên | `-gq -kq -gk -kk` | |
| Giờ | `-14:30`, `-8 giờ 5 phút`, `-8 giờ 30`, `-8 giờ`, `-8h30` | 24 giờ; phút bỏ trống = 0; giờ > 23 hoặc phút > 59 → để nguyên chữ |
| Ngày | `-25/12`, `-25/12/27`, `-25/12/2027`, `-ngày 25 tháng 12 năm 2027`, `-ngày 25/12/27`, `-ngày 25` | thiếu tháng/năm lấy hiện tại; năm 2 chữ số = 20xx; ngày không tồn tại (31/02) → để nguyên chữ |
| Thứ | `-thứ hai`…`-thứ bảy`, `-thứ 2`…`-thứ 7`, `-chủ nhật`, `-cn` | lần tới của thứ đó, **không tính hôm nay** (hôm nay thứ bảy + `-thứ bảy` = thứ bảy tuần sau) |
| Hôm nay/mai | `-hôm nay`, `-nay`, `-mai`, `-ngày mai`, `-ngày mốt`, `-ngày kia` | |
| Buổi | `-sáng`, `-trưa`, `-chiều`, `-tối`, `-đêm`; hoặc kèm: `-chiều nay`, `-sáng mai`, `-tối thứ 6`, `-chiều ngày mai` | không kèm giờ: sáng 06:00, trưa 12:00, chiều 18:00, tối 19:00, đêm 22:00. Kèm giờ thì đổi sang 24h: chiều/tối +12 (nếu <12), đêm 12→0 và 6–11→+12, trưa ≤4→+12. Đứng riêng = hôm nay |
**Giờ có đơn vị không cần dấu `-`:** `9h`, `21h`, `10h30`, `9 giờ`, `8 giờ 5 phút` (chữ thường hiếm khi trùng). Lưu ý "tập 2h mỗi ngày" sẽ bị hiểu là 02:00 — hãy gõ cách khác (vd. "tập 2 tiếng").
Tổ hợp: ngày cụ thể thắng thứ. Chỉ có giờ → hôm nay. Chỉ có ngày/thứ → 06:00. Chữ không có `-` phía trước (vd. "hẹn thứ hai") KHÔNG bị nhận.

## Chấm đỏ báo việc quá giờ
`Store.hasOverdue()` (task có hẹn, quá giờ, chưa tick; kể cả đã báo) → `platform.setBadge(bool)` mỗi 30s và mỗi lần dữ liệu đổi → lệnh Rust `set_badge`: đổi icon khay (`icons/tray.png` ↔ `tray-badge.png`, tray id `"main"`) và trên Windows đặt/xoá overlay icon (`icons/overlay-dot.png`) lên nút taskbar. Chỉ gọi khi trạng thái đổi.

## Lặp lại (`core/recur.ts`)
`Task.repeat = {unit: day|week|month|year, interval, weekday?}`. `toggleDone` khi tick xong một task có `repeat` và `dueAt`: tạo task mới cùng nội dung/ưu tiên/group, `dueAt = nextDue(dueAt, repeat)` (giữ giờ; tháng ngắn lùi về cuối tháng; trễ nhiều kỳ thì nhảy tới kỳ đầu tiên sau bây giờ), rồi đặt `repeat = null` ở bản vừa xong. `rawText` tái tạo mã (`-hàng ngày`, `-mỗi 2 tuần`, `-mỗi thứ 2`) để sửa.

## Sắp xếp (`sortMembers`)
Chưa xong: `priority` → [Eisenhower, giờ hẹn, A–Z]; `time` → [giờ hẹn, Eisenhower, A–Z]. Không có mức/giờ xếp sau. A–Z dùng `localeCompare("vi", {sensitivity:"base"})`. Đã xong: `completedAt` mới → cũ. Áp dụng riêng cho từng vùng (mỗi group; task lẻ).

## Tự co giãn chiều cao (desktop, `App.fit`)
`want = chrome + nội dung 10 dòng đầu + 14px`, trong đó `chrome = innerHeight − scroller.clientHeight` (tiêu đề + ô nhập + panel đang mở). Gọi (debounce 180ms) sau mỗi lần vẽ danh sách và khi ô nhập đổi cao (ResizeObserver); bỏ qua khi đang tìm kiếm/kéo thả/không ở trang Công việc/tắt trong Cài đặt. `core:window:allow-set-size` trong capabilities.
