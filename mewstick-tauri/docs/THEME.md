# Bảng màu navy

Mọi màu là token trong `src/style.css` (`:root` = sáng, `:root[data-theme="dark"]` = tối). **Chỉnh màu ở đó, rồi chạy `npm run contrast`.**

| Token | Sáng | Tối | Dùng cho |
|---|---|---|---|
| `--bg` / `--surface` / `--surface2` | #f3f5fa / #fff / #eaeef7 | #0e1424 / #161e33 / #1d2842 | nền, thẻ, nền phụ |
| `--text` / `--muted` | #172033 / #52607f | #e6ebf7 / #a3b0cf | chữ chính / phụ |
| `--accent` | #1f4bb8 | #7b9bf2 | nhấn, nút, tick |
| `--nav-bg` `--nav-sel` `--nav-sel-text` | #e6ebf6 #cfdbf5 #12306f | #0a101e #223259 #dce6ff | sidebar / bottom bar |
| `--group-bg` → `--group-bg2` | #1e3a8a → #24459f | #27408a → #2e4aa0 | dòng tiêu đề group (chữ trắng) |
| `--p1..p4` | #e11d48 #7c3aed #d97706 #2563eb | #fb7185 #a78bfa #fbbf24 #60a5fa | thanh ưu tiên gq/kq/gk/kk (nền = 11% màu trộn với thẻ) |

Quy tắc: chữ ≥ 4.5:1, thành phần UI (thanh ưu tiên, accent trên nav) ≥ 3:1; tối không dùng trắng/đen tinh khiết cho nền chữ (đỡ chói). Script kiểm tra đủ các cặp chính cho cả hai chế độ.
