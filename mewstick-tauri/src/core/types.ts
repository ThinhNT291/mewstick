import { L } from "../i18n";
/** Mức ưu tiên (ma trận Eisenhower). Giá trị số = thứ tự sắp xếp (nhỏ = lên trên), 0 = chưa đặt. */
export type Quadrant = 0 | 1 | 2 | 3 | 4;
export const Q_NONE = 0, Q_GQ = 1, Q_KQ = 2, Q_GK = 3, Q_KK = 4 as const;

export const QUADRANT_CODES: Record<string, Quadrant> = { gq: 1, kq: 2, gk: 3, kk: 4 };
export const QUADRANT_LABEL = (q: Quadrant): string => ({
  0: L("Chưa đặt", "Not set"), 1: L("Gấp & Quan trọng", "Urgent & Important"), 2: L("Quan trọng", "Important"), 3: L("Gấp", "Urgent"), 4: L("Thấp", "Low"),
})[q];
export function quadrantCode(q: Quadrant): string {
  return ({ 0: "", 1: "gq", 2: "kq", 3: "gk", 4: "kk" } as const)[q];
}

/** Lặp lại: mỗi `interval` đơn vị; `weekday` (0 = CN … 6 = T7) chỉ dùng với unit "week" (vd. mỗi thứ 2). */
export interface Repeat {
  unit: "day" | "week" | "month" | "year";
  interval: number;
  weekday?: number;
}

/** Một dòng trong danh sách: task thường HOẶC dòng tiêu đề group (isGroupHeader). */
export interface Task {
  id: string;
  content: string;
  isDone: boolean;
  createdAt: string; // ISO
  dueAt: string | null; // ISO giờ địa phương
  quadrant: Quadrant;
  completedAt: string | null;
  isDeleted: boolean;
  deletedAt: string | null;
  isGroupHeader: boolean;
  groupId: string | null;
  isCollapsed: boolean;
  /** (header) màu group: góc hue 0–359; null = navy mặc định. */
  hue: number | null;
  /** Lặp lại; khi tick xong sẽ tạo bản kế tiếp theo lịch này. */
  repeat: Repeat | null;
  order: number;
  isNotified: boolean;
  /** Đã nhắc trước giờ hẹn (Settings.remindBefore). */
  preNotified: boolean;
  /** Ghi chú một dòng (gõ sau " // "). */
  note: string;
  /** Ghim lên đầu (danh sách, hoặc đầu group nếu thuộc group). */
  pinned: boolean;
}

/** Dữ liệu suy ra khi hiển thị — KHÔNG lưu xuống file. */
export interface RowView {
  task: Task;
  hidden: boolean; // task nằm trong group đang thu gọn
  groupDone: boolean; // (header) tất cả task trong group đã xong
  progress: string; // (header) "2/5"
}

export interface Settings {
  dark: boolean;
  pinned: boolean;
  autostart: boolean;
  /** Thứ tự: "priority" = Eisenhower trước rồi tới giờ hẹn; "time" = giờ hẹn trước rồi tới Eisenhower. Cuối cùng là A–Z. */
  sortMode: "priority" | "time";
  /** Desktop: tự co giãn chiều cao cửa sổ theo số việc (tối đa 10 việc). */
  autoFit: boolean;
  /** Ngôn ngữ giao diện. */
  lang: "vi" | "en";
  /** Nhắc trước giờ hẹn bấy nhiêu phút; 0 = tắt. */
  remindBefore: number;
}
export const DEFAULT_SETTINGS: Settings = { dark: false, pinned: false, autostart: false, sortMode: "priority", autoFit: true, lang: "vi", remindBefore: 0 };

export interface PersistedData {
  version: 2;
  tasks: Task[]; // gồm cả task đã xoá mềm (isDeleted)
  settings: Settings;
}
