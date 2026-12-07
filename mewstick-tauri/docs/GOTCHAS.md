# Lỗi thường gặp & lưu ý

## Tauri / Rust
- **`cargo check` trên Linux cần thư viện hệ thống**: `libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libsoup-3.0-dev patchelf`. Không có thì lỗi `webkit2gtk-sys`.
- **Permission trong capabilities phải khớp plugin đã cài** — `tauri-build` kiểm tra lúc build. Thêm plugin = thêm cả `Cargo.toml`, `lib.rs` (`.plugin(...)`), `package.json` (`@tauri-apps/plugin-*`) và capability.
- **Plugin desktop-only** (global-shortcut, autostart, window-state, single-instance) phải đặt dưới `[target.'cfg(not(any(target_os="android", target_os="ios")))'.dependencies]` và `#[cfg(desktop)]`, nếu không build Android sẽ lỗi.
- `npx tauri icon` cần chạy **sau khi** có `src-tauri/tauri.conf.json`, và ảnh nguồn vuông, tốt nhất ≥ 1024px.
- Tauri 2 `app.default_window_icon()` chỉ có khi có icon trong bundle; tray dùng nó.
- `decorations:false` → phải tự có vùng kéo (`data-tauri-drag-region`) và quyền `core:window:allow-start-dragging`.
- `CloseRequested` + `prevent_close` + `hide` = ẩn xuống khay. Nhớ có đường thoát thật (menu khay).

- **Windows: Vite sập với `EBUSY ... src-tauri\\target\\...`** → Vite đang watch `src-tauri/target` lúc cargo build. Cấu hình `server.watch.ignored: ["**/src-tauri/**"]` trong `vite.config.ts` (có sẵn từ alpha.3).

- **Windows: tạo cửa sổ trong lệnh Tauri ĐỒNG BỘ gây treo/trắng** (deadlock). Lệnh nào gọi `WebviewWindowBuilder` phải là `async fn`; từ sự kiện menu/tray thì `tauri::async_runtime::spawn`.
- **Đóng = ẩn xuống khay thì window-state không tự lưu** (app không thoát). Gọi `save_window_state(StateFlags::all())` thủ công khi ẩn và khi thoát bằng menu khay.
- Popup tự ẩn khi mất focus: bỏ qua sự kiện mất focus đầu tiên lúc cửa sổ vừa tạo, nếu không popup biến mất trước khi hiện.

## Web/UI
- **HTML5 drag & drop không chạy trên Android WebView** → dùng pointer events. Trên cảm ứng cần `touchmove` listener `{passive:false}` + `preventDefault` khi đang kéo, nếu không trang cuộn theo ngón tay.
- Sau khi kéo thả trình duyệt vẫn bắn `click` → chặn click ngắn hạn, nếu không group bị thu gọn nhầm.
- Vẽ lại danh sách bằng `replaceChildren` làm mất focus ô sửa → sau khi vẽ phải focus lại `input.edit`.
- `blur` ô sửa cũng commit: đặt `editingId=null` **trước** khi gọi lưu để không commit hai lần.
- Dùng `element.animate` (Web Animations) cho FLIP; tôn trọng `prefers-reduced-motion`.
- Ngày giờ: lưu ISO **không múi giờ** (giờ địa phương) vì hẹn giờ là "lúc 14:30 theo đồng hồ của tôi"; tránh `toISOString()` (ra UTC, lệch ngày).
- `crypto.randomUUID` chỉ có ở secure context; `newId()` có dự phòng.
- Khi test bằng Playwright: nhớ **chờ ~400ms** sau thao tác làm danh sách di chuyển (hoạt ảnh FLIP làm `boundingBox` sai) và sau khi thả (đang chặn click 250ms).

## Dữ liệu
- Bản WPF dùng khoá PascalCase và `CreatedAt` có thể kèm múi giờ/phần lẻ giây → `importLegacy` chuẩn hoá về `YYYY-MM-DDTHH:mm:ss`.
- Task đã xoá mềm vẫn nằm trong file (thống kê & khôi phục); xoá vĩnh viễn mới thực sự bỏ.

## Nhiều cửa sổ
- Chỉ **một** cửa sổ được ghi `tasks.json`; cửa sổ phụ gửi sự kiện (`emit`) cho cửa sổ chính. Hai webview cùng ghi file sẽ đè dữ liệu nhau.
- Cửa sổ phụ tạo từ Rust (`WebviewWindowBuilder`) phải có tên trong `capabilities.windows`. Loại cửa sổ phụ khỏi `window-state` (`with_denylist`) và đừng chặn đóng nó (chỉ `prevent_close` cho cửa sổ `main`).
- Popup tự ẩn khi mất focus: lắng nghe `onFocusChanged`.

## Ảnh / icon
- Ảnh AI/web "trong suốt" thường **nướng sẵn nền caro** (không có kênh alpha) → phải tách: flood-fill nền từ góc qua điểm ảnh không phải màu chủ đạo, tính alpha mép theo độ bão hoà (khử caro xám/trắng), phần bên trong vòng tròn tô trắng. Script mẫu: xem SKILL-NOTES.
- Win+F là Feedback Hub, Win+Ctrl+F (tìm PC trong domain) – tránh; dùng tổ hợp Ctrl+Alt+<phím> cho phím tắt toàn cục.

## Icon khay / taskbar
- Tray cần `TrayIconBuilder::with_id("main")` mới đổi được icon sau này (`app.tray_by_id`). `Image::from_bytes` cần feature `image-png` của tauri.
- Overlay icon trên taskbar (`set_overlay_icon`) chỉ có trên Windows và chỉ hiện khi nút taskbar đang hiện; khi cửa sổ ẩn xuống khay thì dựa vào icon khay. Phần `cfg(windows)` KHÔNG được `cargo check` trên Linux kiểm tra → xem kết quả CI Windows.
- Icon nhỏ (taskbar/tray) phải: nền đặc, nét dày, tile gần sát mép; vòng/chi tiết mảnh sẽ biến mất ở 16–32px.

## Đổi tên sản phẩm (Tauri)
- Đổi `productName` + `mainBinaryName` (tên exe) trong `tauri.conf.json`; giữ nguyên `identifier` nếu muốn giữ thư mục dữ liệu (`%AppData%\<identifier>`). Cargo package name có thể giữ nguyên.
- Tên trong menu khay/tooltip/tiêu đề cửa sổ/`index.html` là chuỗi riêng — tìm toàn bộ bằng grep.

## Co giãn cửa sổ
- Đo nội dung bằng offset của dòng, không dùng `window.innerHeight` làm đầu vào của chính nó (tránh vòng lặp); chỉ gọi `setSize` khi lệch > 3px.

## Taskbar/khay vẫn hiện icon cũ sau khi đổi icon
Icon nút ghim taskbar lấy từ lối tắt đã ghim, và Windows cache icon theo đường dẫn exe. Cách xử lý: bỏ ghim nút cũ, chạy `scripts/reset-icon-cache.ps1`, build lại (`cargo clean -p mewstick` nếu chạy dev), mở lại và ghim lại.

## Menu "Back / Refresh / Save as / Print / More tools"
Đó là menu chuột phải mặc định của WebView2. Phải `preventDefault` trên `contextmenu` ở mức document (xem `src/lockdown.ts`); menu riêng của app gắn trên danh sách vẫn chạy vì chỉ gọi preventDefault, không chặn lan truyền.
