# Mewstick (.NET / WPF)

Bản viết lại của Mewstick từ Tauri sang **WPF trên .NET Framework 4.8**, giữ nguyên các tính năng cốt lõi:
danh sách task, cửa sổ "thêm nhanh" (quick add) dạng popup frameless, tray icon, phím tắt toàn cục,
single-instance.

## Chạy thử và đóng gói

```bash
cd Mewstick
dotnet run
```

(Chỉ chạy được trên Windows vì dùng WPF + Win32 API cho hotkey/tray.)

- **Yêu cầu:** .NET Framework 4.8 — có sẵn trong Windows 10 (từ bản 1903) và Windows 11 nên máy người dùng
  không phải cài runtime. Bộ cài (`Installer/Mewstick.iss`) kiểm tra và hướng dẫn tải nếu thiếu.
- **Đóng gói:** Visual Studio → Publish (profile `FolderProfile`, ra `Mewstick\bin\Release\net48\publish`),
  rồi compile `Mewstick.iss` bằng Inno Setup. Hoặc: `dotnet publish -c Release`.

## Kiến trúc

```
Mewstick/
  Mewstick.sln
  Mewstick/
    App.xaml(.cs)              - khởi động, single-instance, wiring tray + hotkey
    MainWindow.xaml(.cs)       - danh sách task chính
    Views/QuickAddWindow       - popup thêm nhanh (frameless, always-on-top)
    Models/TaskItem.cs         - model task (ObservableObject)
    ViewModels/MainViewModel   - CRUD task, MVVM (CommunityToolkit.Mvvm)
    Services/DataService       - lưu/đọc JSON tại %AppData%\Mewstick\tasks.json
    Services/HotkeyService     - đăng ký phím tắt toàn cục (RegisterHotKey)
    Services/TrayIconService   - icon khay hệ thống + menu ngữ cảnh
```

Mặc định: **Ctrl+Alt+N** mở popup thêm nhanh gần vị trí con trỏ chuột (giống Todoist/TickTick).
Nút X trên cửa sổ chính chỉ ẩn app (vẫn chạy nền qua tray) — thoát thật sự qua menu tray → "Thoát".

## Group

- Chuột phải vào 1 task → **Create group**: tạo group mới (hiện ở đầu danh sách, tiêu đề màu nổi bật, chữ đậm) và đưa task đó vào; gõ tên rồi Enter.
- Kéo một task thả lên tiêu đề (hoặc lên 1 task đang ở trong group) để đưa vào group; thả lên task ngoài group để đưa ra khỏi group.
- Kéo tiêu đề group để di chuyển cả nhóm; kéo qua group khác thì group đó trượt ra nhường chỗ.
- Bấm vào tiêu đề để **thu gọn / mở rộng** group. Tiêu đề hiện tiến độ `đã xong/tổng`.
- Task tick hoàn thành bị gạch nhưng vẫn ở trong group, tự dồn xuống cuối group. Khi **tất cả** task trong group đã xong, cả group tự rớt xuống cuối danh sách (bỏ tick 1 task thì group trở về chỗ cũ).
- Chuột phải vào tiêu đề: **Collapse/Expand**, **Rename group**, **Ungroup (keep tasks)**, **Delete group** (xoá group và chuyển các task trong đó vào danh sách đã xoá, có hỏi xác nhận). Chuột phải vào task trong group: **Remove from group**.
- Group được lưu trong `tasks.json` (`IsGroupHeader`, `GroupId`, `IsCollapsed`); file cũ vẫn đọc được bình thường.

## Khôi phục, giao diện tối, nhớ cửa sổ

- **Khôi phục task đã xoá:** tab Thống kê → mở *Deleted Task* → nút mũi tên xanh để đưa task về danh sách chính
  (về lại group cũ nếu group còn; group đang thu gọn sẽ tự mở ra). Nút thùng rác đỏ vẫn là xoá vĩnh viễn.
- **Thu gọn / mở rộng tất cả group:** chuột phải → *Collapse all groups* / *Expand all groups*.
- **Giao diện sáng / tối:** nút ☀/🌙 trên thanh tiêu đề; lựa chọn được nhớ cho lần sau.
- **Nhớ cửa sổ:** vị trí, kích thước và trạng thái ghim được lưu tại `%AppData%\Mewstick\settings.json`;
  nếu vị trí cũ nằm ngoài màn hình (rút màn hình phụ) thì mở lại giữa màn hình.

## Phím tắt toàn cục

| Phím | Chức năng |
|---|---|
| `Ctrl+Alt+N` | Mở popup thêm nhanh |
| `Ctrl+Alt+M` | Bật/tắt cửa sổ chính |
| `Win+Ctrl+G` | Ghim / bỏ ghim luôn trên cùng (nếu app khác đã chiếm tổ hợp này thì tự dùng `Ctrl+Alt+G`; tooltip nút 📌 hiện phím đang dùng) |

## Thêm task vào group, mức ưu tiên

- Chuột phải vào task → **Add to group** (task lẻ) hoặc **Move to group** (task đang trong group) → chọn group trong danh sách.
- Mức ưu tiên hiển thị bằng thanh màu bên trái + nền nhạt cùng tông (đỏ hồng: Gấp & Quan trọng, tím: Quan trọng,
  hổ phách: Gấp, xanh dương: Còn lại) thay cho các nút màu đặc.

## Roadmap

- [x] **Giai đoạn 1-7 (MVP, đã dựng ở đây):** khung dự án, lưu JSON, task list CRUD,
      quick add popup, tray icon, global hotkey, single instance.
- [ ] **Giai đoạn 8 — Polish:**
  - Chọn màu cho từng ghi chú (bảng màu như Microsoft Sticky Notes)
  - Due date / reminder + thông báo Windows (Notezilla)
  - Ô tìm kiếm/lọc task (Google Keep)
  - Kéo-thả sắp xếp lại thứ tự
  - Icon riêng cho app + tray (thay `SystemIcons.Application`)
  - Cấu hình hotkey tùy chỉnh trong Settings thay vì cố định Ctrl+Alt+N
  - Khởi động cùng Windows (registry Run key hoặc Task Scheduler)
- [ ] **Giai đoạn 9 — Nâng cấp lưu trữ:** chuyển từ JSON sang SQLite
      (Microsoft.Data.Sqlite) nếu cần tìm kiếm nhanh trên nhiều task hoặc đồng bộ.
- [ ] **Giai đoạn 10 — Đóng gói:** publish self-contained hoặc dùng MSIX/Inno Setup
      để tạo installer cho Windows.

## Ghi chú kỹ thuật

- Icon app hiện đang dùng tạm `SystemIcons.Application` — bỏ comment dòng
  `ApplicationIcon` trong `Mewstick.csproj` và thêm file `Resources/app.ico` khi có icon thật.
- `TaskItem` dùng `[ObservableProperty]` của CommunityToolkit.Mvvm nên checkbox
  `IsDone` cập nhật UI ngay khi tick, nhưng việc ghi xuống JSON hiện chỉ chạy khi
  đóng app hoặc thêm/xóa task — nếu muốn lưu ngay khi tick checkbox, subscribe
  `PropertyChanged` của từng `TaskItem` trong `MainViewModel` và gọi `Persist()`.

## Giao diện điều hướng

- Cửa sổ rộng (>= 560px): sidebar bên trái với 4 trang — Công việc, Thống kê, Đã xóa, Cài đặt.
- Cửa sổ hẹp (< 560px): sidebar ẩn, các trang chuyển xuống thanh bottom bar.
- Trang Cài đặt chứa: giao diện tối, ghim cửa sổ, khởi động cùng Windows và bảng phím tắt.
