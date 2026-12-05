/**
 * Kéo thả bằng Pointer Events (chạy cả chuột lẫn cảm ứng; HTML5 drag-drop KHÔNG chạy trên Android WebView).
 *  - Chuột: kéo khi di chuyển > 6px. Cảm ứng: nhấn giữ 300ms mới kéo (di chuyển sớm hơn = cuộn trang).
 *  - Kéo task: thả lên dòng tiêu đề/thành viên của group -> vào group; thả lên task lẻ -> ra khỏi group.
 *  - Kéo dòng tiêu đề group: mang cả nhóm, đổi chỗ khi qua nửa dòng group khác (hoạt ảnh FLIP ở render).
 */
import { Store } from "../core/store";
import { Task } from "../core/types";

export interface DragState { id: string; isGroup: boolean }

export class DragController {
  active: DragState | null = null;
  /** true khi đang tìm kiếm (danh sách đã lọc) — tắt kéo thả. */
  disabled = false;
  private ghost: HTMLElement | null = null;
  private suppressUntil = 0;

  constructor(private list: HTMLElement, private store: Store, private scroller: HTMLElement, private rerender: () => void) {
    list.addEventListener("pointerdown", (e) => this.down(e));
    document.addEventListener("touchmove", (e) => { if (this.active) e.preventDefault(); }, { passive: false });
    // Sau khi thả, chặn click "ma" để không bật/tắt thu gọn group ngoài ý muốn.
    list.addEventListener("click", (e) => { if (performance.now() < this.suppressUntil) { e.stopPropagation(); e.preventDefault(); } }, true);
  }

  private down(e: PointerEvent): void {
    if (e.button !== 0 || this.disabled) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>(".row[data-id]");
    if (!el || (e.target as HTMLElement).closest("button, input")) return;
    const task = this.store.find(el.dataset.id!);
    if (!task) return;

    const touch = e.pointerType === "touch";
    const sx = e.clientX, sy = e.clientY;
    let started = false, timer = 0;

    const cleanup = () => {
      clearTimeout(timer);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
    };
    const begin = (ev: PointerEvent) => { started = true; this.start(task, el, ev); };
    const move = (ev: PointerEvent) => {
      if (started) { this.move(ev); return; }
      const dist = Math.hypot(ev.clientX - sx, ev.clientY - sy);
      if (touch) { if (dist > 8) cleanup(); } // người dùng đang cuộn
      else if (dist > 6) begin(ev);
    };
    const up = (ev: PointerEvent) => { cleanup(); if (started) this.end(ev, ev.type === "pointercancel"); };

    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
    if (touch) timer = window.setTimeout(() => { navigator.vibrate?.(15); begin(e); }, 300);
  }

  private start(task: Task, el: HTMLElement, e: PointerEvent): void {
    this.store.pushUndo(); // cho phép hoàn tác thao tác kéo thả
    this.active = { id: task.id, isGroup: task.isGroupHeader };
    this.suppressUntil = Infinity;
    const r = el.getBoundingClientRect();
    this.ghost = el.cloneNode(true) as HTMLElement;
    this.ghost.classList.add("ghost");
    Object.assign(this.ghost.style, { width: `${r.width}px`, left: `${r.left}px`, top: `${r.top}px` });
    document.body.appendChild(this.ghost);
    this.offY = e.clientY - r.top;
    this.rerender(); // ẩn thành viên của group đang kéo, đánh dấu dòng gốc
    this.move(e);
  }
  private offY = 0;

  private elAt(x: number, y: number, sel: string): HTMLElement | null {
    const g = this.ghost; if (g) g.style.display = "none";
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>(sel) ?? null;
    if (g) g.style.display = "";
    return el;
  }
  private rowAt(x: number, y: number): HTMLElement | null { return this.elAt(x, y, ".row[data-id]"); }

  private move(e: PointerEvent): void {
    const a = this.active; if (!a || !this.ghost) return;
    this.ghost.style.top = `${e.clientY - this.offY}px`;
    this.autoScroll(e.clientY);

    const rowEl = this.rowAt(e.clientX, e.clientY);
    const target = rowEl ? this.store.find(rowEl.dataset.id!) : undefined;
    const dragged = this.store.find(a.id)!;

    if (a.isGroup) {
      if (!rowEl || !target) return;
      const header = this.store.headerOf(target);
      if (!header) return;
      const hEl = this.list.querySelector<HTMLElement>(`.row[data-id="${header.id}"]`);
      if (!hEl) return;
      const r = hEl.getBoundingClientRect();
      this.store.dragGroupOver(dragged, header, e.clientY > r.top + r.height / 2);
    } else {
      this.list.querySelectorAll(".drop, .hot").forEach((n) => n.classList.remove("drop", "hot"));
      const out = this.elAt(e.clientX, e.clientY, "[data-dropout]");
      if (out) { out.classList.add("hot"); return; }
      const header = target ? this.store.headerOf(target) : null;
      if (header && header.id !== dragged.groupId) {
        this.list.querySelector(`.row[data-id="${header.id}"]`)?.classList.add("drop");
      }
      // Cùng group (hoặc cùng vùng task lẻ), cùng mức ưu tiên: đổi chỗ trực tiếp khi qua nửa dòng.
      if (rowEl && target && !target.isGroupHeader && target.groupId === dragged.groupId) {
        const r = rowEl.getBoundingClientRect();
        this.store.reorderOver(dragged, target, e.clientY > r.top + r.height / 2);
      }
    }
  }

  private raf = 0;
  private autoScroll(y: number): void {
    cancelAnimationFrame(this.raf);
    const r = this.scroller.getBoundingClientRect();
    const dy = y < r.top + 40 ? -10 : y > r.bottom - 40 ? 10 : 0;
    if (!dy) return;
    const tick = () => { if (!this.active) return; this.scroller.scrollTop += dy; this.raf = requestAnimationFrame(tick); };
    this.raf = requestAnimationFrame(tick);
  }

  private end(e: PointerEvent, cancelled: boolean): void {
    const a = this.active; if (!a) return;
    const dragged = this.store.find(a.id)!;
    const rowEl = cancelled ? null : this.rowAt(e.clientX, e.clientY);
    const target = rowEl ? this.store.find(rowEl.dataset.id!) : undefined;
    const overOut = !cancelled && !!this.elAt(e.clientX, e.clientY, "[data-dropout]");

    cancelAnimationFrame(this.raf);
    this.ghost?.remove(); this.ghost = null;
    this.active = null;
    this.suppressUntil = performance.now() + 250;
    this.list.querySelectorAll(".drop, .hot").forEach((n) => n.classList.remove("drop", "hot"));

    if (overOut && !a.isGroup && dragged.groupId) { this.store.moveToGroup(dragged, null); return; }
    if (!a.isGroup && target && this.store.dropTaskOn(dragged, target)) return; // đã emit + lưu
    this.store.commitDrag(); // lưu thứ tự mới của group / vẽ lại
  }
}
