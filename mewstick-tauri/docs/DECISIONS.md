# Các quyết định đã chốt

| # | Quyết định | Lý do | Ngày |
|---|---|---|---|
| D1 | Viết lại bằng **Tauri 2** (lõi Rust, UI web). Giữ bản WPF (thư mục `Mewstick/`) cho tới khi bản này thay thế được. | WPF/.NET Framework không ra được APK; Tauri 2 hỗ trợ Android. Người dùng chấp nhận WebView2 (~150MB RAM, giống Dlendar). | 2026-12-05 |
| D2 | Ưu tiên **Windows trước**, Android sau. Người dùng tự test APK. | Cần bản Windows ổn định trước. | 2026-12-05 |
| D3 | UI = **TypeScript thuần + Vite**, không dùng framework (React/Vue…). | App nhỏ; ít phụ thuộc, bundle ~36KB, dễ port sang Android. Logic tách khỏi DOM nên đổi framework về sau không đau. | 2026-12-05 |
| D4 | **Logic nghiệp vụ nằm trong `src/core`** (thuần TS, không đụng DOM/Tauri) và có test. | Test được bằng vitest trong CI/container Linux; port 1:1 từ `MainViewModel.cs`. | 2026-12-05 |
| D5 | Rust chỉ làm phần **hệ thống**: lưu file, tray, phím tắt, autostart, đóng = ẩn. | Giữ Rust mỏng cho dễ bảo trì; mọi nghiệp vụ ở TS. | 2026-12-05 |
| D6 | Điều hướng responsive: **sidebar ≥ 560px, bottom bar < 560px** (CSS media query). | Yêu cầu người dùng; dùng chung cho Windows và Android. | 2026-12-05 |
| D7 | Màu chủ đạo **xanh navy** (kiểu Microsoft To Do), chữ/menu không chói, không chìm. Có script kiểm tra tương phản (WCAG AA). | Yêu cầu người dùng. | 2026-12-05 |
| D8 | Kéo thả bằng **Pointer Events**, không dùng HTML5 drag & drop. Cảm ứng: nhấn giữ 300ms. | HTML5 DnD không chạy trên Android WebView. | 2026-12-05 |
| D9 | Lưu dữ liệu: file JSON `tasks.json` trong app data dir, ghi qua file tạm + đổi tên. Có debounce 250ms. Ngoài Tauri (dev trên trình duyệt) dùng localStorage. | Đơn giản, không hỏng file khi mất điện; cùng định dạng trên mọi nền tảng. | 2026-12-05 |
| D10 | Định dạng JSON mới (camelCase, `version: 2`) + có nút **nhập từ tasks.json của bản WPF**. | Không mất dữ liệu cũ khi chuyển. | 2026-12-05 |
| D11 | Phím tắt toàn cục (Ctrl+Alt+N / Ctrl+Alt+M / Win+Ctrl+G, dự phòng Ctrl+Alt+G) chỉ trên desktop. | Android không có khái niệm này. | 2026-12-05 |
| D12 | Git: nhánh riêng `claude/mewstick-tauri`, người dùng tự merge. (Bản WPF vẫn dùng nhánh `claude/mewstick-fix-build`.) | Yêu cầu người dùng. | 2026-12-05 |
| D13 | Icon dùng **Heroicons (outline)** — bộ icon của Tailwind. | Yêu cầu người dùng; đồng bộ nét, đổi màu theo `currentColor`. | 2026-12-05 |
| D14 | Màu dòng chưa đặt ưu tiên: cùng dải xanh navy (hue 205–265°), **sáng hơn nền** một chút, đổi dần theo dòng; ô nhập có kiểu dòng task (không bo góc/padding ngoài). | Yêu cầu người dùng: khác nhau nhưng không chói. | 2026-12-05 |
| D15 | Nhận diện thời gian mở rộng: giờ/ngày bằng chữ tiếng Việt, thứ trong tuần; thứ = lần tới, không tính hôm nay. | Yêu cầu người dùng; "hôm nay" hiếm khi là ý người gõ thứ trùng hôm nay. | 2026-12-05 |
| D16 | Icon app = ảnh huy hiệu navy (do người dùng cung cấp), đã tách nền (nền caro "giả trong suốt" bị nướng vào ảnh), phần trong vòng tròn tô trắng, cắt sát viền. Dùng cho app, tray, bộ cài NSIS (sidebar/header). | Yêu cầu người dùng. | 2026-12-05 |
| D17 | **Tìm kiếm:** Ctrl+F và `/` trong app; **Ctrl+Alt+F** toàn cục (mở app + tìm); nút kính lúp ở thanh tiêu đề; **vuốt xuống ở đầu danh sách** trên cảm ứng. KHÔNG dùng Win+F. | Win+F là phím của Windows (Feedback Hub) nên không đăng ký được/đè phím hệ thống. Vuốt xuống là mẫu quen thuộc (Ghi chú/Nhắc nhở iOS) nhưng khó phát hiện → luôn kèm nút kính lúp nhìn thấy được. | 2026-12-05 |
| D18 | Tìm không phân biệt hoa/thường/dấu, mọi từ phải khớp; khớp task trong group thu gọn vẫn hiện; khớp tên group thì hiện cả task trong group; tắt kéo thả khi đang lọc. | Tránh thao tác sắp xếp trên danh sách đã lọc. | 2026-12-05 |
| D19 | **Hoàn tác** (Ctrl+Z, nút trong thông báo sau khi xoá, 50 bước) bằng snapshot JSON trước mỗi thay đổi, gồm cả kéo thả. | Đơn giản, đúng cho mọi thao tác. | 2026-12-05 |
| D20 | **Xuất/nhập sao lưu** JSON; nhập chỉ thêm mục chưa có (theo id), tự nhận file bản WPF hoặc bản này. | Không ghi đè dữ liệu. | 2026-12-05 |
| D21 | **Group hoàn thiện:** tạo group rỗng (nút thư mục+), thêm việc thẳng vào group (nút + trên tiêu đề → ô nhập có chip "đang thêm vào"), kéo đổi chỗ task cùng ưu tiên trong group, vùng "thả để đưa ra khỏi group" khi kéo task đang ở trong group, hoàn thành/bỏ hoàn thành cả group, đổi màu group (7 màu, chữ trắng đạt AA), dấu ✓ trên huy hiệu khi group xong. | Bản WPF chỉ tạo group từ một task, không thêm trực tiếp, không sắp xếp tay, muốn đưa task ra khỏi group phải thả lên task lẻ (không có thì bó tay). | 2026-12-05 |
| D22 | ~~Xếp tay trong cùng mức ưu tiên~~ **đã bỏ** (D27). | | 2026-12-05 |
| D23 | **Icon app mới:** ô vuông bo góc nền trắng, dấu tick xanh lá đậm (#1b8a4c) nét dày, bỏ vòng tròn; tile gần sát mép (lề 1.5%) để không "chìm" trên taskbar tối. Ảnh huy hiệu cũ không còn dùng. | Phản hồi người dùng: icon taskbar nhỏ, chìm. | 2026-12-05 |
| D24 | **Chấm đỏ** trên icon khay + taskbar khi có việc tới giờ mà chưa tick; mất khi tick/xoá/dời giờ hẹn. | Yêu cầu người dùng. | 2026-12-05 |
| D25 | Buổi trong ngày mặc định: sáng 6h, trưa 12h, chiều 18h (= 6h chiều), tối 19h, đêm 22h. | Người dùng nói "không kèm giờ thì mặc định 6h"; hiểu là 6h của buổi đó. Có thể đổi trong `PERIOD_DEFAULT` (parser.ts). | 2026-12-05 |
| D26 | Giờ có đơn vị (9h, 21h, 10h30, 9 giờ) nhận cả khi không có dấu `-`. Các dạng còn lại (hh:mm, ngày, thứ, buổi) vẫn cần `-`. | Yêu cầu người dùng; dạng có đơn vị hiếm khi nhầm với chữ thường. | 2026-12-05 |
| D27 | **Sắp xếp tự động hoàn toàn:** mặc định *Eisenhower → giờ hẹn → A–Z*; có tuỳ chọn *giờ hẹn → Eisenhower → A–Z* trong Cài đặt. Không có mức/giờ thì A–Z (tiếng Việt, không phân biệt hoa/thường). Task xong xuống dưới, tick gần nhất ở trên. Bỏ kéo đổi chỗ thủ công. | Yêu cầu người dùng ("theo thời gian và thang Eisenhower, không có thì alphabet"); thứ tự cố định theo khoá thì xếp tay không còn ý nghĩa. Thứ tự ưu tiên của hai khoá chưa được nói rõ nên để người dùng chọn. | 2026-12-05 |
| D28 | **Lặp lại:** `-hàng ngày/tuần/tháng/năm`, `-mỗi N ngày|tuần|tháng|năm`, `-mỗi thứ N`. Tick xong → sinh bản kế tiếp (giờ giữ nguyên, nhảy qua các kỳ đã trễ), bản vừa xong thành lịch sử. Không có ngày bắt đầu thì lần đầu là lần kế tiếp sau bây giờ. | Yêu cầu người dùng. Sinh bản mới (thay vì dời hạn) để thống kê đếm đúng số lần hoàn thành. | 2026-12-05 |
| D29 | **Hẹn:** `-tuần sau` (cùng thứ, +7 ngày), `-thứ N tuần sau` (tuần bắt đầu thứ 2), `-cuối tuần` (thứ 7, đang cuối tuần = hôm nay), `-tháng sau`. | Yêu cầu người dùng. | 2026-12-05 |
| D30 | **Tên app: Mtask** (productName, exe, cửa sổ, khay, bộ cài, tile). Giữ `identifier` cũ (io.github.thinhnt291.mewstick) để không đổi thư mục dữ liệu. Repo/thư mục vẫn là mewstick. | Yêu cầu người dùng. | 2026-12-05 |
| D31 | **Thanh tiêu đề (desktop):** logo + "Mtask" + ô tìm kiếm (rộng tối đa 220px, chừa vùng trống để kéo cửa sổ). Ctrl+F / Ctrl+Alt+F nhảy vào ô này. Mobile: nút kính lúp + vuốt xuống như cũ. | Yêu cầu người dùng. | 2026-12-05 |
| D32 | **Co giãn chiều cao tự động (desktop):** cao vừa số việc (tối thiểu ~140px), tối đa 10 việc rồi cuộn; bật/tắt trong Cài đặt. Chiều rộng giữ nguyên. | Yêu cầu người dùng. | 2026-12-05 |
| D33 | **Rê chuột hiện thùng rác trượt ra, 1 click xóa, không hỏi** (có "Hoàn tác" 6 giây). Xóa group vẫn hỏi xác nhận (xóa cả task bên trong). Ẩn trên cảm ứng (dùng menu ⋯). | Yêu cầu người dùng. | 2026-12-05 |
| D34 | **Dòng chưa đặt ưu tiên: 7 sắc cầu vồng** lần lượt (navy → tím → hồng đỏ → cam → vàng → lục → lam), đếm riêng cho các dòng không có ưu tiên nên dòng đầu luôn navy; sáng `hsl(h 72% 94%)`, tối `hsl(h 36% 21%)`; đã kiểm tra tương phản. Thanh dưới (thu nhỏ) chỉ hiện icon. | Yêu cầu người dùng. | 2026-12-05 |

## Giữ nguyên hành vi từ bản WPF
- Gõ tắt `-gq -kq -gk -kk`, `-hh:mm`, `-dd/mm`; Enter lần đầu không mã → hỏi mức ưu tiên; Enter lần hai → thêm không mã.
- Group: tạo từ menu, kéo task vào, kéo cả group đổi chỗ (có hysteresis nửa dòng), thu gọn/mở rộng, đổi tên, gỡ group, xoá group (task sang "Đã xóa"), thu/mở tất cả.
- Group xong hết tự rớt xuống cuối; task xong vẫn nằm trong group, xếp dưới cùng, tick gần nhất ở trên.
- Xoá mềm + khôi phục (khôi phục vào lại group cũ nếu còn, tự mở group nếu đang thu gọn).
- Màu ưu tiên: thanh bên trái + nền nhạt cùng tông. Đường kẻ 1px giữa các dòng.

## D35 — Hoãn trong app, không dùng nút trên thông báo
Plugin notification của Tauri không hỗ trợ nút hành động trên Windows desktop, nên hoãn nằm trong app (menu ⋯ + dải hoãn hàng loạt). Thông báo chỉ để báo.

## D36 — Ghi chú `//`, không mở màn hình soạn thảo riêng
Ghi chú là một dòng gõ sau ` // ` để giữ app gọn; không bóc mã giờ/ưu tiên trong phần ghi chú.

## D37 — Chưa làm: kéo link/ảnh/thư mục thành việc, đồng bộ file
Cần bàn thêm cách xử lý dữ liệu (user quyết định sau); không nằm trong 2.0.0-alpha.10.

## D38 — i18n bằng L(vi, en) tại chỗ
Không dùng file từ điển: mỗi chuỗi hiển thị là `L("vi", "en")` ngay tại chỗ dùng (src/i18n.ts). Đổi ngôn ngữ dựng lại khung (buildShell) và vẽ lại; listener toàn cục chỉ gắn một lần. Parser tiếng Anh là bước tiền xử lý `englishToVi` đổi mã Anh → mã Việt rồi dùng chung bộ nhận diện; `-thu` trần vẫn là "thứ" không dấu, thứ Năm tiếng Anh phải gõ `thur`/`thursday`. Popup Thêm nhanh theo ngôn ngữ hệ thống (cửa sổ riêng không đọc cài đặt).

## D39 — Ghim việc
`Task.pinned`. Việc lẻ ghim lên trên cả group (buildOrder); việc trong group ghim lên đầu group (sortMembers). Việc đã xong bỏ qua ghim.
