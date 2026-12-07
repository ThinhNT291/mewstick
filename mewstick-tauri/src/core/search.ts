import { RowView } from "./types";
import { fromLocalIso } from "./time";

/** Bỏ dấu tiếng Việt + hạ chữ thường để tìm "toi" ra "tôi", "dự án" ra "du an". */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "d").toLowerCase();
}

/**
 * Lọc danh sách theo từ khoá (mọi từ phải xuất hiện, không phân biệt hoa/thường/dấu):
 *  - task khớp -> hiện (kể cả khi group đang thu gọn);
 *  - tên group khớp -> hiện group và toàn bộ task bên trong;
 *  - group có task khớp -> hiện tiêu đề group để biết task thuộc group nào.
 */
export function filterRows(rows: RowView[], query: string): RowView[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  const hit = (text: string) => { const f = fold(text); return words.every((w) => f.includes(w)); };

  const groupHit = new Map<string, boolean>(); // id group -> tên khớp
  const groupHasHit = new Set<string>();
  for (const r of rows) if (r.task.isGroupHeader) groupHit.set(r.task.id, hit(r.task.content));
  for (const r of rows) if (!r.task.isGroupHeader && r.task.groupId && hit(r.task.content + " " + r.task.note)) groupHasHit.add(r.task.groupId);

  return rows.flatMap((r) => {
    const t = r.task;
    if (t.isGroupHeader) return groupHit.get(t.id) || groupHasHit.has(t.id) ? [{ ...r, hidden: false }] : [];
    if (t.groupId && groupHit.get(t.groupId)) return [{ ...r, hidden: false }];
    return hit(t.content + " " + t.note) ? [{ ...r, hidden: false }] : [];
  });
}

/** Lọc "Hôm nay": việc chưa xong có giờ hẹn từ hôm nay trở về trước (gồm quá hạn). Group chỉ hiện khi có việc khớp. */
export function filterToday(rows: RowView[], now: Date = new Date()): RowView[] {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const hit = (t: RowView["task"]) => !t.isGroupHeader && !t.isDone && !!t.dueAt && fromLocalIso(t.dueAt!).getTime() < end;
  const groups = new Set(rows.filter((r) => hit(r.task) && r.task.groupId).map((r) => r.task.groupId));
  return rows.flatMap((r) => (r.task.isGroupHeader ? (groups.has(r.task.id) ? [{ ...r, hidden: false }] : []) : hit(r.task) ? [{ ...r, hidden: false }] : []));
}
