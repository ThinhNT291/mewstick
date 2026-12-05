import { parseInput } from "./parser";
import { nextDue, repeatToken } from "./recur";
import { addDays, fromLocalIso, startOfDay, toLocalIso, fmtDayMonth, fmtTime } from "./time";
import { DEFAULT_SETTINGS, PersistedData, Quadrant, RowView, Settings, Task, quadrantCode } from "./types";

export type StatRange = "day" | "week" | "month";
export interface StatBucket { label: string; unfinished: number; finished: number }

let idCounter = 0;
export function newId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `id-${Date.now().toString(36)}-${(idCounter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function blank(over: Partial<Task>): Task {
  return {
    id: newId(), content: "", isDone: false, createdAt: toLocalIso(new Date()), dueAt: null,
    quadrant: 0, completedAt: null, isDeleted: false, deletedAt: null, isGroupHeader: false,
    groupId: null, isCollapsed: false, hue: null, repeat: null, order: 0, isNotified: false, preNotified: false, note: "", pinned: false, ...over,
  };
}

/**
 * Toàn bộ trạng thái + nghiệp vụ. Không đụng DOM/Tauri để test được bằng vitest.
 * Mọi thay đổi gọi emit() -> UI vẽ lại; lưu file do lớp ngoài đăng ký qua onChange.
 */
export class Store {
  /** Danh sách chính (đã sắp xếp theo thứ tự hiển thị). */
  tasks: Task[] = [];
  deleted: Task[] = [];
  settings: Settings = { ...DEFAULT_SETTINGS };
  private undoStack: string[] = [];
  private listeners: Array<() => void> = [];
  private persistListeners: Array<() => void> = [];

  constructor(data?: PersistedData | null) {
    if (data) this.load(data);
    this.resort();
  }

  load(data: PersistedData): void {
    this.settings = { ...DEFAULT_SETTINGS, ...data.settings };
    const all = data.tasks.map((t) => ({ ...t, hue: t.hue ?? null, repeat: t.repeat ?? null, note: t.note ?? "", pinned: !!t.pinned, preNotified: !!t.preNotified })); // dữ liệu cũ chưa có hue/repeat
    this.tasks = all.filter((t) => !t.isDeleted).sort((a, b) => a.order - b.order);
    this.deleted = all.filter((t) => t.isDeleted)
      .sort((a, b) => (b.deletedAt ?? "").localeCompare(a.deletedAt ?? ""));
    this.resort();
  }

  snapshot(): PersistedData {
    return { version: 2, tasks: [...this.tasks, ...this.deleted], settings: this.settings };
  }

  onChange(fn: () => void): void { this.listeners.push(fn); }
  onPersist(fn: () => void): void { this.persistListeners.push(fn); }
  private emit(persist = true): void {
    this.listeners.forEach((f) => f());
    if (persist) this.persistListeners.forEach((f) => f());
  }

  // ---------------- Hoàn tác ----------------
  /** Chụp trạng thái trước khi thay đổi (tối đa 50 bước). */
  pushUndo(): void {
    this.undoStack.push(JSON.stringify({ t: this.tasks, d: this.deleted }));
    if (this.undoStack.length > 50) this.undoStack.shift();
  }
  get canUndo(): boolean { return this.undoStack.length > 0; }
  undo(): boolean {
    const snap = this.undoStack.pop();
    if (!snap) return false;
    const { t, d } = JSON.parse(snap) as { t: Task[]; d: Task[] };
    this.tasks = t; this.deleted = d;
    this.resort();
    this.emit();
    return true;
  }

  /** Báo UI vẽ lại mà không lưu (vd. đang kéo thả). */
  refresh(): void { this.emit(false); }

  // ---------------- Task ----------------

  /** Thêm task từ chuỗi gõ tắt. Trả về task hoặc null nếu nội dung rỗng. */
  addFromText(raw: string, overrides?: { quadrant?: Quadrant; dueAt?: Date | null; groupId?: string | null }): Task | null {
    const p = parseInput(raw);
    if (!p.clean) return null;
    this.pushUndo();
    const quadrant = overrides?.quadrant ?? p.quadrant;
    const dueAt = overrides?.dueAt === undefined ? p.dueAt : overrides.dueAt;
    const t = blank({
      content: p.clean, quadrant, dueAt: dueAt ? toLocalIso(dueAt) : null,
      repeat: p.repeat, note: p.note,
      groupId: overrides?.groupId && this.tasks.some((h) => h.isGroupHeader && h.id === overrides.groupId) ? overrides.groupId : null,
      order: this.tasks.length,
    });
    this.tasks.push(t);
    this.resort();
    this.emit();
    return t;
  }

  find(id: string): Task | undefined {
    return this.tasks.find((t) => t.id === id) ?? this.deleted.find((t) => t.id === id);
  }

  toggleDone(task: Task): void {
    this.pushUndo();
    task.isDone = !task.isDone;
    task.completedAt = task.isDone ? toLocalIso(new Date()) : null;
    // Việc lặp lại: tick xong -> sinh bản kế tiếp theo lịch; bản vừa xong thành lịch sử (không lặp nữa).
    if (task.isDone && task.repeat && task.dueAt && !task.isGroupHeader) {
      const next = blank({
        content: task.content, quadrant: task.quadrant, groupId: task.groupId, repeat: task.repeat, note: task.note,
        dueAt: toLocalIso(nextDue(fromLocalIso(task.dueAt), task.repeat)), order: this.tasks.length,
      });
      task.repeat = null;
      this.tasks.push(next);
    }
    this.resort();
    this.emit();
  }

  /** Xoá mềm. */
  deleteTask(task: Task): void {
    this.pushUndo();
    this.softDelete(task);
    this.resort();
    this.emit();
  }

  private softDelete(task: Task): void {
    task.isDeleted = true;
    task.deletedAt = toLocalIso(new Date());
    this.tasks = this.tasks.filter((t) => t !== task);
    this.deleted.unshift(task);
  }

  restoreTask(task: Task): void {
    if (!this.deleted.includes(task)) return;
    this.pushUndo();
    this.deleted = this.deleted.filter((t) => t !== task);
    task.isDeleted = false;
    task.deletedAt = null;
    this.tasks.push(task);
    const h = this.headerOf(task);
    if (h?.isCollapsed) h.isCollapsed = false; // mở group cũ để thấy task vừa khôi phục
    this.resort();
    this.emit();
  }

  purgeTask(task: Task): void {
    this.pushUndo();
    this.deleted = this.deleted.filter((t) => t !== task);
    this.emit();
  }

  /** Sửa từ chuỗi gõ tắt (giống lúc thêm). Với group chỉ đổi tên. */
  editFromText(task: Task, raw: string): void {
    this.pushUndo();
    if (task.isGroupHeader) {
      const name = raw.trim();
      if (name) task.content = name;
    } else {
      const p = parseInput(raw);
      if (p.clean) {
        task.content = p.clean;
        task.quadrant = p.quadrant;
        task.dueAt = p.dueAt ? toLocalIso(p.dueAt) : null;
        task.repeat = p.repeat;
        task.note = p.note;
        task.isNotified = false;
        task.preNotified = false;
      }
    }
    this.resort();
    this.emit();
  }

  /** Chuỗi gõ tắt tái tạo từ task (để đưa vào ô sửa). */
  rawText(task: Task): string {
    if (task.isGroupHeader) return task.content;
    let s = task.content;
    if (task.quadrant) s += ` -${quadrantCode(task.quadrant)}`;
    if (task.dueAt) {
      const d = fromLocalIso(task.dueAt);
      const yr = d.getFullYear() === new Date().getFullYear() ? "" : `/${d.getFullYear()}`;
      s += ` -${fmtTime(d)} -${fmtDayMonth(d)}${yr}`;
    }
    if (task.repeat) s += ` ${repeatToken(task.repeat)}`;
    if (task.note) s += ` // ${task.note}`;
    return s;
  }

  setQuadrant(task: Task, q: Quadrant): void {
    this.pushUndo();
    task.quadrant = q;
    this.resort();
    this.emit();
  }

  togglePin(task: Task): void {
    this.pushUndo();
    task.pinned = !task.pinned;
    this.resort();
    this.emit();
  }

  setDue(task: Task, due: Date | null): void {
    this.pushUndo();
    task.dueAt = due ? toLocalIso(due) : null;
    task.isNotified = false;
    task.preNotified = false;
    this.resort();
    this.emit();
  }

  markNotified(task: Task): void {
    task.isNotified = true;
    this.emit();
  }

  /** Có task quá giờ hẹn mà chưa tick xong (kể cả đã báo) — để hiện chấm đỏ trên icon. */
  hasOverdue(now: Date = new Date()): boolean {
    return this.tasks.some((t) => !t.isGroupHeader && !t.isDone && t.dueAt !== null && fromLocalIso(t.dueAt) <= now);
  }

  /** Hoãn một việc: "min" phút kể từ bây giờ, hoặc "tomorrow" = ngày mai cùng giờ hẹn (mặc định 06:00). */
  snooze(task: Task, by: number | "tomorrow", now: Date = new Date()): void {
    let d: Date; // không tự pushUndo: người gọi chụp một lần cho cả lô
    if (by === "tomorrow") {
      const base = task.dueAt ? fromLocalIso(task.dueAt) : now;
      d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, task.dueAt ? base.getHours() : 6, task.dueAt ? base.getMinutes() : 0);
    } else d = new Date(now.getTime() + by * 60_000);
    task.dueAt = toLocalIso(d);
    task.isNotified = false;
    task.preNotified = true; // vừa hoãn thì không cần nhắc trước nữa
    this.resort();
    this.emit();
  }

  /** Việc đang quá hạn (đến giờ mà chưa tick) — để hoãn hàng loạt. */
  overdueTasks(now: Date = new Date()): Task[] {
    return this.tasks.filter((t) => !t.isGroupHeader && !t.isDone && t.dueAt && fromLocalIso(t.dueAt) <= now);
  }

  /** Task sắp đến giờ trong "remindBefore" phút, chưa nhắc trước. */
  preDueTasks(now: Date = new Date()): Task[] {
    const m = this.settings.remindBefore;
    if (!m) return [];
    return this.tasks.filter((t) => {
      if (t.isGroupHeader || t.isDone || !t.dueAt || t.isNotified || t.preNotified) return false;
      const due = fromLocalIso(t.dueAt).getTime();
      return due > now.getTime() && due - now.getTime() <= m * 60_000;
    });
  }

  markPreNotified(task: Task): void {
    task.preNotified = true;
    this.emit();
  }

  /** Task đến hạn mà chưa báo. */
  dueTasks(now: Date = new Date()): Task[] {
    return this.tasks.filter(
      (t) => !t.isGroupHeader && t.dueAt && !t.isDone && !t.isNotified && fromLocalIso(t.dueAt) <= now,
    );
  }

  // ---------------- Sắp xếp ----------------

  /**
   * Thứ tự: group còn việc -> task lẻ -> group đã xong hết (rớt xuống dưới cùng).
   * Trong mỗi vùng: chưa xong theo ưu tiên, đã xong theo thời điểm tick mới -> cũ.
   */
  private buildOrder(): Task[] {
    const headers = this.tasks.filter((t) => t.isGroupHeader).sort((a, b) => a.order - b.order);
    const ids = new Set(headers.map((h) => h.id));
    for (const t of this.tasks) if (!t.isGroupHeader && t.groupId && !ids.has(t.groupId)) t.groupId = null;

    const active: Task[] = [], finished: Task[] = [];
    for (const h of headers) {
      const members = sortMembers(this.tasks.filter((t) => !t.isGroupHeader && t.groupId === h.id), this.settings.sortMode);
      const block = members.length > 0 && members.every((m) => m.isDone) ? finished : active;
      block.push(h, ...members);
    }
    const loose = sortMembers(this.tasks.filter((t) => !t.isGroupHeader && !t.groupId), this.settings.sortMode);
    // Việc lẻ đã ghim nằm trên cùng (trên cả group); việc trong group chỉ ghim lên đầu group (xử lý trong sortMembers).
    const top = loose.filter((t) => t.pinned && !t.isDone);
    return [...top, ...active, ...loose.filter((t) => !top.includes(t)), ...finished];
  }

  private resort(): void {
    const sorted = this.buildOrder();
    sorted.forEach((t, i) => { if (!t.isGroupHeader) t.order = i; });
    this.tasks = sorted;
    // Order của group = thứ tự người dùng sắp xếp, đánh số lại liên tục.
    this.tasks.filter((t) => t.isGroupHeader).sort((a, b) => a.order - b.order).forEach((h, i) => (h.order = i));
  }

  /** Các dòng để vẽ, kèm thông tin suy ra (ẩn/tiến độ). */
  rows(): RowView[] {
    return this.tasks.map((task) => {
      if (task.isGroupHeader) {
        const m = this.tasks.filter((t) => !t.isGroupHeader && t.groupId === task.id);
        const done = m.filter((t) => t.isDone).length;
        return {
          task, hidden: false,
          groupDone: m.length > 0 && done === m.length,
          progress: m.length ? `${done}/${m.length}` : "",
        };
      }
      const h = task.groupId ? this.headerOf(task) : null;
      return { task, hidden: !!h?.isCollapsed, groupDone: false, progress: "" };
    });
  }

  // ---------------- Group ----------------

  headerOf(row: Task): Task | null {
    if (row.isGroupHeader) return row;
    if (!row.groupId) return null;
    return this.tasks.find((t) => t.isGroupHeader && t.id === row.groupId) ?? null;
  }

  groups(): Task[] { return this.tasks.filter((t) => t.isGroupHeader); }
  members(h: Task): Task[] { return this.tasks.filter((t) => !t.isGroupHeader && t.groupId === h.id); }

  /** Tạo group mới ở đầu danh sách chứa task này. Trả về header để UI cho sửa tên. */
  createGroup(task: Task, name = "New group"): Task | null {
    if (task.isGroupHeader) return null;
    this.pushUndo();
    const h = blank({ content: name, isGroupHeader: true, order: -1 });
    this.tasks.push(h);
    task.groupId = h.id;
    this.resort();
    this.emit();
    return h;
  }

  moveToGroup(task: Task, header: Task | null): void {
    if (task.isGroupHeader) return;
    this.pushUndo();
    task.groupId = header ? header.id : null;
    if (header?.isCollapsed) header.isCollapsed = false;
    this.resort();
    this.emit();
  }

  /** Gỡ group, giữ các task bên trong. */
  ungroup(header: Task): void {
    if (!header.isGroupHeader) return;
    this.pushUndo();
    this.members(header).forEach((m) => (m.groupId = null));
    this.tasks = this.tasks.filter((t) => t !== header);
    this.resort();
    this.emit();
  }

  /** Xoá group: các task bên trong sang danh sách đã xoá. */
  deleteGroup(header: Task): void {
    if (!header.isGroupHeader) return;
    this.pushUndo();
    for (const m of this.members(header)) {
      m.groupId = null;
      this.softDelete(m);
    }
    this.tasks = this.tasks.filter((t) => t !== header);
    this.resort();
    this.emit();
  }

  /** Tạo group rỗng ở đầu danh sách (rồi thêm việc vào sau). */
  createEmptyGroup(name = "New group"): Task {
    this.pushUndo();
    const h = blank({ content: name, isGroupHeader: true, order: -1 });
    this.tasks.push(h);
    this.resort();
    this.emit();
    return h;
  }

  /** Đánh dấu xong / bỏ xong toàn bộ task trong group. */
  setGroupDone(header: Task, done: boolean): void {
    if (!header.isGroupHeader) return;
    this.pushUndo();
    const now = toLocalIso(new Date());
    for (const m of this.members(header)) {
      if (m.isDone === done) continue;
      m.isDone = done;
      m.completedAt = done ? now : null;
    }
    this.resort();
    this.emit();
  }

  setGroupHue(header: Task, hue: number | null): void {
    if (!header.isGroupHeader) return;
    this.pushUndo();
    header.hue = hue;
    this.emit();
  }

  toggleCollapse(header: Task): void {
    if (!header.isGroupHeader) return;
    header.isCollapsed = !header.isCollapsed;
    this.emit();
  }

  setAllCollapsed(collapsed: boolean): void {
    this.groups().forEach((h) => (h.isCollapsed = collapsed));
    this.emit();
  }

  /** Thả task lên một dòng: vào group của dòng đó; thả lên task lẻ thì ra khỏi group. */
  dropTaskOn(dragged: Task, target: Task): boolean {
    if (dragged.isGroupHeader || dragged === target) return false;
    const newGroup = target.isGroupHeader ? target.id : target.groupId;
    if (dragged.groupId === newGroup) return false;
    this.pushUndo();
    dragged.groupId = newGroup;
    if (target.isGroupHeader && target.isCollapsed) target.isCollapsed = false;
    this.resort();
    this.emit();
    return true;
  }

  /**
   * Kéo group `group` qua tiêu đề `target`: hoán đổi khi con trỏ qua nửa dòng
   * (xuống: nửa dưới; lên: nửa trên) để không nhấp nháy. Group đã xong không đổi chỗ với group còn việc.
   */
  dragGroupOver(group: Task, target: Task, pointerInLowerHalf: boolean): boolean {
    if (!group.isGroupHeader || !target.isGroupHeader || group === target) return false;
    const done = (h: Task) => this.rows().find((r) => r.task === h)!.groupDone;
    if (done(group) !== done(target)) return false;

    const zone = this.groups().filter((h) => done(h) === done(group)).sort((a, b) => a.order - b.order);
    const from = zone.indexOf(group), to = zone.indexOf(target);
    if (from < 0 || to < 0) return false;
    if ((from < to) !== pointerInLowerHalf) return false;

    const slots = zone.map((h) => h.order);
    zone.splice(from, 1);
    zone.splice(to, 0, group);
    zone.forEach((h, i) => (h.order = slots[i]));
    this.resort();
    this.emit(false);
    return true;
  }

  commitDrag(): void {
    this.resort();
    this.emit();
  }

  // ---------------- Cài đặt ----------------

  updateSettings(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch };
    if (patch.sortMode) this.resort();
    this.emit();
  }

  // ---------------- Thống kê ----------------

  stats(range: StatRange, now: Date = new Date()): StatBucket[] {
    const today = startOfDay(now);
    const buckets: Array<{ label: string; start: Date; end: Date }> = [];
    if (range === "week") {
      const offset = today.getDay() === 0 ? 6 : today.getDay() - 1;
      const thisMonday = addDays(today, -offset);
      for (let i = 7; i >= 0; i--) {
        const s = addDays(thisMonday, -7 * i);
        buckets.push({ label: fmtDayMonth(s), start: s, end: addDays(s, 7) });
      }
    } else if (range === "month") {
      for (let i = 5; i >= 0; i--) {
        const s = new Date(today.getFullYear(), today.getMonth() - i, 1);
        const e = new Date(today.getFullYear(), today.getMonth() - i + 1, 1);
        buckets.push({ label: `${String(s.getMonth() + 1).padStart(2, "0")}/${s.getFullYear()}`, start: s, end: e });
      }
    } else {
      for (let i = 6; i >= 0; i--) {
        const s = addDays(today, -i);
        buckets.push({ label: fmtDayMonth(s), start: s, end: addDays(s, 1) });
      }
    }
    const items = this.tasks.filter((t) => !t.isGroupHeader);
    return buckets.map((b) => {
      const inRange = items.filter((t) => {
        const c = fromLocalIso(t.createdAt);
        return c >= b.start && c < b.end;
      });
      return { label: b.label, unfinished: inRange.filter((t) => !t.isDone).length, finished: inRange.filter((t) => t.isDone).length };
    });
  }
}

/** So sánh A–Z theo tiếng Việt, không phân biệt hoa/thường/dấu ở mức cơ bản. */
const alpha = (a: Task, b: Task) => a.content.localeCompare(b.content, "vi", { sensitivity: "base" });

/**
 * Thứ tự trong một vùng (group hoặc task lẻ):
 *  - chưa xong: theo `mode` — "priority": Eisenhower → giờ hẹn → A–Z; "time": giờ hẹn → Eisenhower → A–Z.
 *    (Không có mức ưu tiên xếp sau; không có giờ hẹn xếp sau.)
 *  - đã xong: xuống dưới, tick gần nhất ở trên.
 */
export function sortMembers(items: Task[], mode: "priority" | "time" = "priority"): Task[] {
  const rank = (t: Task) => (t.quadrant === 0 ? 99 : t.quadrant);
  const due = (t: Task) => t.dueAt ?? "9999"; // ISO giờ địa phương so sánh theo chuỗi được
  const cmp = (x: number | string, y: number | string) => (x < y ? -1 : x > y ? 1 : 0);
  return [...items].sort((a, b) => {
    if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;
    if (a.isDone) return (b.completedAt ?? "").localeCompare(a.completedAt ?? "");
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const k = mode === "time" ? cmp(due(a), due(b)) || cmp(rank(a), rank(b)) : cmp(rank(a), rank(b)) || cmp(due(a), due(b));
    return k || alpha(a, b);
  });
}

/**
 * Đọc dữ liệu từ file tasks.json của bản WPF (khoá PascalCase, Quadrant dạng số).
 * Lưu ý: Quadrant của WPF: 1=gq, 2=kq, 3=gk, 4=kk — trùng với bản này.
 */
export function importLegacy(json: string): Task[] {
  const arr = JSON.parse(json) as Array<Record<string, unknown>>;
  const iso = (v: unknown) => (typeof v === "string" && v ? toLocalIso(fromLocalIso(v)) : null);
  return arr.map((o, i) => blank({
    id: String(o.Id ?? newId()),
    content: String(o.Content ?? ""),
    isDone: !!o.IsDone,
    createdAt: iso(o.CreatedAt) ?? toLocalIso(new Date()),
    dueAt: iso(o.DueAt),
    quadrant: ([0, 1, 2, 3, 4].includes(Number(o.Quadrant)) ? Number(o.Quadrant) : 0) as Quadrant,
    completedAt: iso(o.CompletedAt),
    isDeleted: !!o.IsDeleted,
    deletedAt: iso(o.DeletedAt),
    isGroupHeader: !!o.IsGroupHeader,
    groupId: o.GroupId ? String(o.GroupId) : null,
    isCollapsed: !!o.IsCollapsed,
    order: Number(o.Order ?? i),
    isNotified: !!o.IsNotified,
  }));
}
