# Nguyên liệu cho skill "dựng app" (gom từ dự án này)

> Mục đích: về sau gộp kinh nghiệm nhiều app/web thành một bộ skill. File này chỉ ghi **những gì đã học, có thể tái dùng**; chỉnh sửa tiếp khi có dự án mới.

## Quy trình đã chạy tốt
1. **Chốt quyết định bằng bảng** (DECISIONS.md) trước khi code: lý do + ngày.
2. **Tách logic khỏi UI ngay từ đầu** (`core/` thuần, không import DOM/framework/nền tảng) → test được trong container Linux, đổi UI/nền tảng không đụng nghiệp vụ.
3. **Port từ bản cũ theo hành vi**: liệt kê hành vi giữ nguyên (DECISIONS.md) → viết test mô tả hành vi → mới viết UI.
4. **Một lớp `platform.ts`** bọc mọi API nền tảng, mỗi lệnh try/catch, có fallback trình duyệt → `npm run dev` vẫn chạy để chỉnh UI nhanh và để Playwright test được.
5. **Kiểm chứng nhiều tầng**: unit test → `tsc` → build → `cargo check` → kịch bản Playwright có ảnh chụp (nhìn ảnh thật, không chỉ assert).
6. **Ghi rõ cái gì chưa kiểm chứng** (ROADMAP.md) thay vì nói "xong".

## Mẫu tái dùng
- **Điều hướng responsive một nguồn**: một mảng `PAGES` → render vào cả sidebar và bottom bar; đổi bằng một media query. Hợp web, desktop, mobile.
- **Kéo thả đa nền tảng**: pointer events, chuột kéo sau ngưỡng px, cảm ứng nhấn giữ; ghost clone `position:fixed`; `elementFromPoint` với ghost tạm ẩn; tự cuộn gần mép; chặn click sau thả bằng mốc thời gian.
- **Hoạt ảnh sắp xếp lại danh sách (FLIP)**: ghi `top` theo id → vẽ lại → `animate` từ chênh lệch về 0. Không cần thư viện.
- **Lưu file an toàn**: ghi `.tmp` rồi rename; debounce; ghi ngay khi ẩn/đóng.
- **Token màu + script kiểm tra tương phản** chạy được bằng node, nhúng vào `npm run contrast`; mọi chỉnh màu chạy lại script.
- **Dữ liệu suy ra không lưu**: ẩn/tiến độ/trạng thái group tính lại mỗi lần từ danh sách phẳng → ít lỗi đồng bộ.
- **Hysteresis khi hoán đổi bằng kéo** (chỉ đổi khi qua nửa dòng, theo hướng đi) để không nhấp nháy.

## Cạm bẫy đáng thành checklist
- Plugin desktop-only phải `cfg`-gate để build mobile; capability khớp plugin.
- Không dùng HTML5 DnD nếu có kế hoạch mobile.
- Giờ hẹn lưu giờ địa phương, đừng `toISOString()`.
- Test UI có animation: chờ animation xong trước khi đo toạ độ.
- Windows: kiểm tra phím tắt toàn cục có bị chiếm không, luôn có phương án dự phòng.
- Đừng hứa thứ chưa chạy thật (XAML/BAML, WebView2, Android): nói rõ phạm vi đã kiểm.

## Ý có thể thêm vào skill
- Mẫu `docs/` chuẩn cho mọi dự án (README, DECISIONS, ARCHITECTURE, CHANGELOG, ROADMAP, GOTCHAS, THEME, SKILL-NOTES).
- Script khởi tạo dự án Tauri 2 + Vite TS + vitest + contrast + docs (template).
- Checklist phát hành Windows (NSIS, chữ ký số, WebView2 bootstrapper) và Android (keystore, `POST_NOTIFICATIONS`, báo thức chính xác).
- Mẫu CI GitHub Actions build Windows + Android.
- Quy ước commit/nhánh: một nhánh làm việc, người dùng tự PR/merge.

## Bổ sung (nhận diện ngôn ngữ tự nhiên cho ô nhập)
- Đặt **tiền tố bắt buộc** (`-`) cho mọi mã để phân biệt với chữ thường; chuẩn hoá Unicode (NFC, khoảng trắng lạ, dấu gạch/hai chấm toàn góc) trước khi so khớp.
- JS: `\b` không hiểu chữ có dấu → dùng lookbehind/lookahead `(?<=^|\s)` và `(?=\s|$)` với cờ `u`.
- Mã sai (giờ 25, ngày 31/02) **giữ nguyên chữ** thay vì đoán; kiểm ngày bằng cách dựng `Date` rồi so lại từng thành phần.
- Quy ước "thứ" = lần tới (không tính hôm nay) — ghi rõ trong hướng dẫn trên UI.
- Test bảng giá trị với `now` cố định (không phụ thuộc ngày chạy test).

## Bổ sung (xử lý ảnh icon, tìm kiếm, hoàn tác)
- **Tách nền caro nướng sẵn:** (1) tính "độ bão hoà" = max−min kênh màu; nền caro xám/trắng ≈ 0, màu thương hiệu cao; (2) alpha mép = sat / sat_đầy; (3) flood-fill nền từ 4 góc qua điểm ảnh sat thấp; phần không với tới = bên trong hình; (4) bên trong: tô trắng + giữ màu có sat cao; (5) cắt sát bbox + lề 3% rồi `tauri icon`. Python: Pillow + numpy + scipy.
- **Tìm kiếm:** bỏ dấu bằng `normalize("NFD")` + xoá `\u0300-\u036f` + `đ→d`; mọi từ phải khớp; làm nổi bằng `<mark>` chỉ khi độ dài chuỗi gốc/folded bằng nhau; tắt kéo thả khi lọc.
- **Hoàn tác:** snapshot JSON trước mỗi mutation (giới hạn 50) là đủ cho app nhỏ; nhớ `pushUndo` ở thao tác kéo thả (gọi lúc bắt đầu kéo).
- **Tính năng ẩn trên mobile (vuốt xuống) luôn kèm nút nhìn thấy được.**
- **Chọn phím tắt:** tra danh sách phím tắt Windows trước (Win+F=Feedback Hub…); phím toàn cục dùng Ctrl+Alt+X.

## Bổ sung (thiết kế "group"/section trong danh sách việc)
- Một nhóm cần đủ 4 đường vào/ra: **tạo rỗng**, **thêm thẳng vào nhóm**, **kéo vào**, **kéo ra** (vùng thả rõ ràng, vì có thể không còn dòng lẻ nào để thả lên).
- Thứ tự trong nhóm: nếu app có thứ tự tự động (ưu tiên/ngày), cho xếp tay **trong cùng bậc** thay vì để người dùng tưởng kéo được mà không có tác dụng.
- Thao tác hàng loạt trên nhóm (xong tất cả, thu/mở tất cả) và màu nhóm giúp nhận diện nhanh; màu tuỳ chọn phải có kiểm tra tương phản tự động.
