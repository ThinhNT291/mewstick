/** Mức ưu tiên (ma trận Eisenhower). Giá trị số = thứ tự sắp xếp (nhỏ = lên trên), 0 = chưa đặt. */
export type Quadrant = 0 | 1 | 2 | 3 | 4;
export const Q_NONE = 0, Q_GQ = 1, Q_KQ = 2, Q_GK = 3, Q_KK = 4 as const;

export const QUADRANT_CODES: Record<string, Quadrant> = { gq: 1, kq: 2, gk: 3, kk: 4 };
export const QUADRANT_LABEL: Record<Quadrant, string> = {
  0: "Chưa đặt", 1: "Gấp & Quan trọng", 2: "Quan trọng", 3: "Gấp", 4: "Thấp",
};
export function quadrantCode(q: Quadrant): string {
  return ({ 0: "", 1: "gq", 2: "kq", 3: "gk", 4: "kk" } as const)[q];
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
  order: number;
  isNotified: boolean;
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
}
export const DEFAULT_SETTINGS: Settings = { dark: false, pinned: false, autostart: false };

export interface PersistedData {
  version: 2;
  tasks: Task[]; // gồm cả task đã xoá mềm (isDeleted)
  settings: Settings;
}
