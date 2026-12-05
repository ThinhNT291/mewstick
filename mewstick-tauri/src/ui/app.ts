import { Store, StatRange, importLegacy } from "../core/store";
import { filterRows, filterToday, fold } from "../core/search";
import logoUrl from "../assets/logo.png";
import { fromLocalIso, fmtDue, toLocalIso } from "../core/time";
import { repeatLabel } from "../core/recur";
import { QUADRANT_LABEL, Quadrant, RowView, Task, quadrantCode } from "../core/types";
import * as platform from "../platform";
import { DragController } from "./drag";
import { icon } from "./icons";

const PAGES = [
  { id: "tasks", title: "Công việc", icon: "tasks" },
  { id: "stats", title: "Thống kê", icon: "stats" },
  { id: "deleted", title: "Đã xóa", icon: "trash" },
  { id: "settings", title: "Cài đặt", icon: "gear" },
] as const;

/** Bảy sắc cầu vồng, bắt đầu bằng xanh navy (224°), rồi tím → hồng đỏ → cam → vàng → lục → lam; lặp lại sau 7 dòng. */
const RAINBOW = [224, 275, 345, 25, 48, 140, 190];
const rainbowHue = (i: number) => RAINBOW[i % RAINBOW.length];
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;

export class App {
  private page = 0;
  private statRange: StatRange = "day";
  private editingId: string | null = null;
  private pendingText: string | null = null; // đang chờ chọn mức ưu tiên cho ô nhập
  private showHelp = false;
  private query = "";
  private todayOnly = false;
  private searchOpen = false;
  private targetGroupId: string | null = null; // ô nhập đang thêm việc thẳng vào group này
  private pinHotkey = "Win+Ctrl+G";
  private drag!: DragController;
  private listEl!: HTMLElement;
  private root: HTMLElement;
  /** Desktop (Tauri, không phải Android/iOS): ô tìm kiếm nằm trên thanh tiêu đề, tự co giãn chiều cao. `?desktop=1` để thử trên trình duyệt. */
  private desktop = false;
  private fitTimer = 0;

  constructor(root: HTMLElement, private store: Store) {
    this.root = root;
    this.desktop = (platform.isTauri() && !/Android|iPhone|iPad/i.test(navigator.userAgent)) || new URLSearchParams(location.search).has("desktop");
    if (this.desktop) root.classList.add("is-desktop");
    this.buildShell();
    store.onChange(() => this.render());
    this.render();
  }

  // ============ Khung ============
  private buildShell(): void {
    const nav = PAGES.map((p, i) => `<button class="navbtn" data-page="${i}" aria-label="${p.title}" title="${p.title}">${icon(p.icon)}<span>${p.title}</span></button>`).join("");
    this.root.innerHTML = `
      <div class="shell">
        <aside class="sidebar"><div class="brand"><img src="${logoUrl}" alt="" />Mtask</div>${nav}</aside>
        <div class="main">
          <header class="titlebar" data-tauri-drag-region>
            <img class="tb-logo" src="${logoUrl}" alt="" data-tauri-drag-region />
            <span class="title" data-tauri-drag-region>Mtask</span>
            <label class="tb-search" id="tbsearch">${icon("search")}<input id="tbinput" placeholder="Tìm kiếm (Ctrl+F)" autocomplete="off" /><span class="chip" id="tbcount"></span></label>
            <span class="tb-spacer" data-tauri-drag-region></span>
            <button class="iconbtn mobile-only" id="search" title="Tìm kiếm (Ctrl+F)">${icon("search")}</button>
            <button class="iconbtn" id="theme" title="Chuyển giao diện sáng / tối"></button>
            <button class="iconbtn desktop-only" id="pin" title="Ghim luôn trên cùng">${icon("pin")}</button>
            <button class="iconbtn desktop-only" id="hide" title="Ẩn xuống khay hệ thống">${icon("close")}</button>
          </header>
          <section class="page" data-p="0">
            <div class="composer" id="composer"></div>
            <div class="searchbar" id="searchbar" hidden></div>
            <div class="strip" id="strip" hidden></div>
            <div class="scroll" id="scroll"><div class="list" id="list"></div></div>
          </section>
          <section class="page" data-p="1"><div class="scroll" id="stats"></div></section>
          <section class="page" data-p="2"><div class="scroll" id="deleted"></div></section>
          <section class="page" data-p="3"><div class="scroll" id="settings"></div></section>
        </div>
        <nav class="bottombar">${nav}</nav>
      </div>
      <div id="layer"></div>`;

    this.root.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      const nb = t.closest<HTMLElement>(".navbtn");
      if (nb) { this.page = +nb.dataset.page!; this.render(); return; }
      if (t.closest("#search")) this.searchOpen ? this.closeSearch() : this.openSearch();
      else if (t.closest("#theme")) this.store.updateSettings({ dark: !this.store.settings.dark });
      else if (t.closest("#pin")) this.setPinned(!this.store.settings.pinned);
      else if (t.closest("#hide")) void platform.hideWindow();
    });

    this.listEl = $("#list");
    this.drag = new DragController(this.listEl, this.store, $("#scroll"), () => this.renderList());
    this.listEl.addEventListener("click", (e) => this.onListClick(e));
    $("#strip").addEventListener("click", (e) => this.onStripClick(e));
    this.listEl.addEventListener("dblclick", (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>(".row[data-id]");
      if (row && !(e.target as HTMLElement).closest("button, input")) this.beginEdit(row.dataset.id!);
    });
    this.listEl.addEventListener("contextmenu", (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>(".row[data-id]");
      if (!row) return;
      e.preventDefault();
      this.openRowMenu(this.store.find(row.dataset.id!)!, e.clientX, e.clientY);
    });
    const tb = $("#tbinput") as HTMLInputElement;
    tb.addEventListener("input", () => { this.query = tb.value; if (this.page !== 0) { this.page = 0; this.render(); } else this.renderList(); });
    tb.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); this.closeSearch(); } });
    window.addEventListener("keydown", (e) => this.onKey(e));
    new ResizeObserver(() => this.scheduleFit()).observe($("#composer"));
    this.setupPullToSearch($("#scroll"));
  }

  render(): void {
    const s = this.store.settings;
    document.documentElement.dataset.theme = s.dark ? "dark" : "light";
    $("#theme").innerHTML = icon(s.dark ? "sun" : "moon");
    $("#pin").classList.toggle("on", s.pinned);
    $("#search").classList.toggle("on", this.searchOpen);
    $("#search").style.visibility = this.page === 0 ? "visible" : "hidden";
    this.root.querySelectorAll<HTMLElement>(".navbtn").forEach((b) => b.classList.toggle("sel", +b.dataset.page! === this.page));
    this.root.querySelectorAll<HTMLElement>(".page").forEach((p) => p.classList.toggle("active", +p.dataset.p! === this.page));

    if (this.page === 0) { this.renderComposer(); this.renderList(); }
    else if (this.page === 1) this.renderStats();
    else if (this.page === 2) this.renderDeleted();
    else this.renderSettings();
  }

  // ============ Ô nhập ============
  private renderComposer(): void {
    const host = $("#composer");
    let input = host.querySelector<HTMLInputElement>("input");
    if (!input) {
      host.innerHTML = `
        <div class="field">
          <span id="target"></span>
          <input id="newtask" placeholder="Thêm việc… (mã: -gq -9h -mai -thứ 2)" autocomplete="off" enterkeyhint="done" />
          <button class="iconbtn" id="newgroup" title="Tạo group mới">${icon("folderplus")}</button>
          <button class="iconbtn" id="help" title="Hướng dẫn gõ tắt">${icon("help")}</button>
        </div>
        <div id="extra"></div>`;
      input = $("#newtask", host) as HTMLInputElement;
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); this.submitNew(); }
        else if (e.key === "Escape") { this.pendingText = null; this.showHelp = false; this.renderExtra(); }
      });
      $("#newgroup", host).addEventListener("click", () => { const h = this.store.createEmptyGroup(); this.beginEdit(h.id); });
      host.addEventListener("click", (e) => { if ((e.target as HTMLElement).closest("#cleartarget")) { this.targetGroupId = null; this.renderTarget(); input!.focus(); } });
      $("#help", host).addEventListener("click", () => { this.showHelp = !this.showHelp; this.renderExtra(); });
    }
    this.renderTarget();
    this.renderExtra();
  }

  private renderTarget(): void {
    const g = this.targetGroupId ? this.store.groups().find((h) => h.id === this.targetGroupId) : null;
    if (!g) this.targetGroupId = null;
    $("#target").innerHTML = g ? `<span class="chip targetchip">${icon("folder")}${esc(g.content)}<button id="cleartarget" title="Bỏ chọn group" aria-label="Bỏ chọn group">${icon("close")}</button></span>` : "";
  }

  /** Chọn group đích cho ô nhập: việc mới sẽ vào thẳng group này. */
  setTarget(header: Task): void {
    this.page = 0; this.targetGroupId = header.id;
    this.render();
    ($("#newtask") as HTMLInputElement).focus();
  }

  private renderExtra(): void {
    const extra = $("#extra");
    if (this.pendingText !== null) {
      extra.innerHTML = `<div class="panel">
        <h4>Chọn mức ưu tiên <span class="muted">— Enter lần nữa để thêm không cần mã</span></h4>
        <div class="pick">
          ${([1, 2, 3, 4] as Quadrant[]).map((q) => `<button data-q="${q}" style="--c:var(--p${q})">${QUADRANT_LABEL[q]}<small>-${quadrantCode(q)}</small></button>`).join("")}
        </div>
        <div class="timefields"><span class="muted">Hẹn giờ (tuỳ chọn):</span>
          <input type="date" id="pd" /><input type="time" id="pt" /></div></div>`;
      extra.querySelectorAll<HTMLElement>("[data-q]").forEach((b) => b.addEventListener("click", () => this.submitNew(+b.dataset.q! as Quadrant)));
    } else if (this.showHelp) {
      extra.innerHTML = `<div class="panel"><h4>Gõ tắt (mã nào cũng bắt đầu bằng dấu <code>-</code>, không phân biệt hoa/thường)</h4>
        <div><code>-gq</code> Gấp &amp; Quan trọng · <code>-kq</code> Quan trọng · <code>-gk</code> Gấp · <code>-kk</code> Còn lại</div>
        <div style="margin-top:6px"><b>Giờ (24h):</b> <code>-14:30</code> · <code>-8 giờ 5 phút</code> · <code>9h</code> · <code>21h</code> · <code>10h30</code> <span class="muted">(9h/21h/10h30/9 giờ không cần dấu <code>-</code>)</span></div>
        <div style="margin-top:4px"><b>Ngày:</b> <code>-25/12</code> · <code>-25/12/27</code> · <code>-ngày 25 tháng 12 năm 2027</code> · <code>-ngày 25</code> (thiếu tháng/năm lấy hiện tại)</div>
        <div style="margin-top:4px"><b>Hôm nay / mai:</b> <code>-hôm nay</code> · <code>-mai</code> · <code>-ngày mốt</code> · <b>Buổi:</b> <code>-sáng mai</code> · <code>-chiều nay</code> · <code>-tối thứ 6</code> (không kèm giờ: sáng 6h, trưa 12h, chiều 18h, tối 19h; kèm giờ thì đổi sang 24h: <code>-chiều -3 giờ</code> = 15:00)</div>
        <div style="margin-top:4px"><b>Thứ:</b> <code>-thứ hai</code> … <code>-thứ bảy</code> · <code>-thứ 2</code> … <code>-thứ 7</code> · <code>-chủ nhật</code> (lần tới, không tính hôm nay)</div>
        <div style="margin-top:4px"><b>Tuần sau:</b> <code>-tuần sau</code> · <code>-thứ 2 tuần sau</code> · <code>-cuối tuần</code> · <code>-tháng sau</code></div>
        <div style="margin-top:4px"><b>Lặp lại:</b> <code>-hàng ngày</code> · <code>-mỗi 2 ngày</code> · <code>-hàng tuần</code> · <code>-mỗi thứ 2</code> · <code>-hàng tháng</code> · <code>-hàng năm</code> (tick xong sẽ tự tạo việc kế tiếp)</div>
        <div class="muted" style="margin-top:6px">Chỉ có giờ → hôm nay. Chỉ có ngày/thứ → 06:00. Ví dụ: <b>Họp nhóm -gq -thứ 6 -14 giờ 30 phút</b></div></div>`;
    } else extra.innerHTML = "";
  }

  private submitNew(picked?: Quadrant): void {
    const input = $("#newtask") as HTMLInputElement;
    const raw = input.value;
    if (!raw.trim()) return;
    const hasCode = /(?:^|\s)-(gq|gk|kq|kk)\b/i.test(raw);
    if (this.pendingText === null && picked === undefined && !hasCode) {
      this.pendingText = raw; this.renderExtra(); return; // lần Enter đầu: hỏi mức ưu tiên
    }
    let dueAt: Date | null | undefined;
    const pd = (document.getElementById("pd") as HTMLInputElement | null)?.value;
    const pt = (document.getElementById("pt") as HTMLInputElement | null)?.value;
    if (pd || pt) {
      const d = pd ? new Date(pd + "T00:00:00") : new Date();
      const [h, m] = pt ? pt.split(":").map(Number) : [6, 0];
      d.setHours(h, m, 0, 0);
      dueAt = d;
    }
    this.pendingText = null;
    input.value = "";
    this.store.addFromText(raw, { quadrant: picked, dueAt, groupId: this.targetGroupId });
    input.focus();
  }

  // ============ Tự co giãn chiều cao cửa sổ (desktop) ============
  /** Cửa sổ cao vừa đúng số việc hiện có (tối đa 10 việc; ít hơn thì co lại). */
  private scheduleFit(): void {
    if (!this.desktop || !this.store.settings.autoFit || this.page !== 0 || this.drag?.active) return;
    clearTimeout(this.fitTimer);
    this.fitTimer = window.setTimeout(() => this.fit(), 180);
  }

  private fit(): void {
    if (this.activeQuery().trim() || this.drag.active || this.page !== 0) return;
    const rows = [...this.listEl.children].filter((el) => el.classList.contains("row")) as HTMLElement[];
    const n = Math.min(10, rows.length);
    const content = n ? rows[n - 1].offsetTop + rows[n - 1].offsetHeight - rows[0].offsetTop : 76;
    const scroller = $("#scroll");
    const chrome = innerHeight - scroller.clientHeight; // tiêu đề + ô nhập + panel đang mở + (bottom bar)
    const want = Math.round(Math.min(Math.max(chrome + content + 14, 140), screen.availHeight - 40));
    if (Math.abs(want - innerHeight) > 3) void platform.setWindowHeight(want);
  }

  focusComposer(): void { this.page = 0; this.render(); ($("#newtask") as HTMLInputElement).focus(); }

  // ============ Danh sách ============
  renderList(): void {
    const list = this.listEl;
    const old = new Map<string, number>();
    list.querySelectorAll<HTMLElement>("[data-id]").forEach((el) => old.set(el.dataset.id!, el.getBoundingClientRect().top));

    const dragged = this.drag?.active ?? null;
    const all = this.store.rows();
    const q = this.activeQuery().trim();
    this.drag.disabled = !!q; // đang tìm kiếm thì tắt kéo thả
    const base = this.todayOnly ? filterToday(all) : all;
    const rows = (q ? filterRows(base, q) : base).filter((r) => !r.hidden && !(dragged?.isGroup && r.task.groupId === dragged.id));
    const frag = document.createDocumentFragment();
    let rb = 0; // đếm riêng các dòng chưa đặt ưu tiên: dòng đầu tiên luôn là navy
    rows.forEach((r) => frag.appendChild(this.rowEl(r, dragged?.id === r.task.id, r.task.isGroupHeader || r.task.quadrant ? 0 : rb++)));
    list.replaceChildren(frag);
    const dt = dragged && !dragged.isGroup ? this.store.find(dragged.id) : null;
    if (dt?.groupId) list.insertAdjacentHTML("beforeend", `<div class="dropout" data-dropout>Thả vào đây để đưa ra khỏi group</div>`);
    if (!rows.length && !dt?.groupId) list.innerHTML = q ? `<div class="empty">Không tìm thấy “${esc(q)}”.</div>` : this.todayOnly ? `<div class="empty">Hôm nay không còn việc nào đến hạn 🎉</div>` : `<div class="empty">Chưa có việc nào. Gõ ở ô phía trên để thêm.</div>`;
    this.renderStrip();
    const cnt = document.getElementById(this.desktop ? "tbcount" : "searchcount"); if (cnt) cnt.textContent = q ? `${rows.filter((r) => !r.task.isGroupHeader).length} kết quả` : "";

    // FLIP: dòng nào đổi chỗ thì trượt từ vị trí cũ về vị trí mới.
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      list.querySelectorAll<HTMLElement>("[data-id]").forEach((el) => {
        const was = old.get(el.dataset.id!);
        if (was === undefined) return;
        const dy = was - el.getBoundingClientRect().top;
        if (Math.abs(dy) > 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" });
      });
    }
    this.scheduleFit();
    const input = list.querySelector<HTMLInputElement>("input.edit");
    if (input && document.activeElement !== input) { input.focus(); input.select(); }
  }

  private rowEl(r: RowView, isDragging: boolean, index: number): HTMLElement {
    const t = r.task, el = document.createElement("div");
    el.dataset.id = t.id;
    const editing = this.editingId === t.id;
    const content = editing
      ? `<input class="edit" value="${esc(this.store.rawText(t))}" />`
      : `<span class="content">${this.hl(t.content)}${t.note && !t.isGroupHeader ? `<small class="note">${this.hl(t.note)}</small>` : ""}</span>`;
    if (t.isGroupHeader) {
      el.className = `row group${t.isCollapsed ? " collapsed" : ""}${r.groupDone ? " gdone" : ""}${isDragging ? " dragging" : ""}`;
      el.title = "Bấm để thu gọn/mở rộng · kéo task vào đây · kéo tiêu đề để di chuyển cả group";
      if (t.hue !== null) { el.style.setProperty("--gb1", `hsl(${t.hue} 60% 28%)`); el.style.setProperty("--gb2", `hsl(${t.hue} 56% 32%)`); }
      el.innerHTML = `<span class="chev" data-act="toggle">${icon("chev")}</span>${content}
        ${r.progress ? `<span class="badge">${r.groupDone ? icon("check") : ""}${r.progress}</span>` : ""}
        <button class="more" data-act="addto" title="Thêm việc vào group này" aria-label="Thêm việc vào group này">${icon("plus")}</button>
        <button class="more" data-act="menu" aria-label="Tuỳ chọn">${icon("more")}</button>`;
    } else {
      const q = t.quadrant ? ` p${t.quadrant}` : "";
      const due = t.dueAt ? fromLocalIso(t.dueAt) : null;
      const late = due && !t.isDone && due < new Date();
      // Task chưa đặt ưu tiên: mỗi dòng lệch 18° hue so với dòng trước (như bản WPF) cho dải màu chuyển dần.
      if (!t.quadrant) { el.style.setProperty("--h", String(rainbowHue(index))); el.style.setProperty("--k", String(index % RAINBOW.length)); }
      el.className = `row task${q}${!t.quadrant ? " rainbow" : ""}${t.groupId ? " member" : ""}${t.isDone ? " done" : ""}${isDragging ? " dragging" : ""}`;
      el.innerHTML = `<button class="check" data-act="done" role="checkbox" aria-checked="${t.isDone}" aria-label="Hoàn thành">${icon("check")}</button>
        ${content}
        ${t.repeat ? `<span class="chip" title="Lặp lại">${icon("repeat")}${repeatLabel(t.repeat)}</span>` : ""}
        ${due ? `<button class="chip due${late ? " late" : ""}" data-act="remind" title="Sửa nhắc hẹn">${icon("clock")}${fmtDue(due)}</button>` : ""}
        <button class="more trash" data-act="trash" title="Xóa" aria-label="Xóa">${icon("trash")}</button>
        <button class="more" data-act="menu" aria-label="Tuỳ chọn">${icon("more")}</button>`;
    }
    const input = el.querySelector<HTMLInputElement>("input.edit");
    if (input) {
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { this.editingId = null; this.store.editFromText(t, input.value); }
        else if (e.key === "Escape") { this.editingId = null; this.renderList(); }
      });
      input.addEventListener("blur", () => { if (this.editingId === t.id) { this.editingId = null; this.store.editFromText(t, input.value); } });
    }
    return el;
  }

  private snooze(ts: Task[], by: number | "tomorrow"): void {
    this.store.pushUndo();
    for (const t of ts) this.store.snooze(t, by);
    this.toast(ts.length > 1 ? `Đã hoãn ${ts.length} việc` : "Đã hoãn", () => this.store.undo());
  }

  /** Dải trên danh sách: bộ lọc "Hôm nay" + việc đang quá hạn (hoãn hàng loạt). */
  private renderStrip(): void {
    const el = $("#strip");
    const now = new Date();
    const over = this.store.overdueTasks(now);
    const todayN = filterToday(this.store.rows(), now).filter((r) => !r.task.isGroupHeader).length;
    const show = todayN > 0 || this.todayOnly;
    el.hidden = !show;
    if (!show) { el.innerHTML = ""; return; }
    el.innerHTML = `<button class="chip todaychip${this.todayOnly ? " on" : ""}" data-strip="today" aria-pressed="${this.todayOnly}">${icon("clock")}Hôm nay · ${todayN}</button>
      ${over.length ? `<span class="overtxt">${over.length} việc đến hạn</span>
        <button class="chip snz" data-strip="10">Hoãn 10 phút</button><button class="chip snz" data-strip="60">1 giờ</button><button class="chip snz" data-strip="mai">Sang mai</button>` : ""}`;
  }

  private onStripClick(e: MouseEvent): void {
    const k = (e.target as HTMLElement).closest<HTMLElement>("[data-strip]")?.dataset.strip;
    if (!k) return;
    if (k === "today") { this.todayOnly = !this.todayOnly; this.renderList(); return; }
    this.snooze(this.store.overdueTasks(), k === "mai" ? "tomorrow" : Number(k));
  }

  private beginEdit(id: string): void { this.editingId = id; this.renderList(); }

  private onListClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    const row = target.closest<HTMLElement>(".row[data-id]");
    if (!row || target.closest("input")) return;
    const t = this.store.find(row.dataset.id!)!;
    const act = target.closest<HTMLElement>("[data-act]")?.dataset.act;
    if (act === "menu") { const b = target.closest("button")!.getBoundingClientRect(); this.openRowMenu(t, b.right, b.bottom); }
    else if (act === "addto") this.setTarget(t);
    else if (act === "trash") { this.store.deleteTask(t); this.toast("Đã xóa task", () => this.store.undo()); }
    else if (act === "done") this.store.toggleDone(t);
    else if (act === "remind") this.openReminder(t);
    else if (t.isGroupHeader && this.editingId !== t.id) this.store.toggleCollapse(t);
  }

  // ============ Menu / hộp thoại ============
  private get layer(): HTMLElement { return $("#layer"); }
  private closeLayer(): void { this.layer.innerHTML = ""; }

  private openMenu(x: number, y: number, build: (m: HTMLElement) => void): void {
    this.layer.innerHTML = `<div class="overlay" id="ov"><div class="menu" role="menu"></div></div>`;
    const menu = $(".menu", this.layer);
    build(menu);
    $("#ov").addEventListener("pointerdown", (e) => { if (e.target === $("#ov")) this.closeLayer(); });
    const r = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(6, Math.min(x - r.width, innerWidth - r.width - 6))}px`;
    menu.style.top = `${Math.max(6, Math.min(y, innerHeight - r.height - 6))}px`;
  }

  private item(menu: HTMLElement, label: string, fn: () => void, cls = ""): void {
    const b = document.createElement("button");
    b.textContent = label; b.className = cls; b.setAttribute("role", "menuitem");
    b.addEventListener("click", () => { this.closeLayer(); fn(); });
    menu.appendChild(b);
  }
  private sep(menu: HTMLElement): void { menu.appendChild(document.createElement("hr")); }

  private openRowMenu(t: Task, x: number, y: number): void {
    const s = this.store;
    this.openMenu(x, y, (m) => {
      if (t.isGroupHeader) {
        this.item(m, t.isCollapsed ? "Mở rộng" : "Thu gọn", () => s.toggleCollapse(t));
        this.item(m, "Thêm việc vào group này", () => this.setTarget(t));
        this.item(m, "Đổi tên group", () => this.beginEdit(t.id));
        this.item(m, "Đổi màu group…", () => this.openHue(t));
        const mem = s.members(t);
        if (mem.length) this.item(m, mem.every((x) => x.isDone) ? "Bỏ hoàn thành tất cả" : "Hoàn thành tất cả", () => s.setGroupDone(t, !mem.every((x) => x.isDone)));
        this.item(m, "Gỡ group (giữ lại các task)", () => s.ungroup(t));
        if (s.groups().length > 1) {
          this.sep(m);
          this.item(m, "Thu gọn tất cả group", () => s.setAllCollapsed(true));
          this.item(m, "Mở rộng tất cả group", () => s.setAllCollapsed(false));
        }
        this.sep(m);
        this.item(m, "Xóa group (và các task bên trong)", () => this.confirm(`Xóa group "${t.content}" và các task bên trong?`, () => { s.deleteGroup(t); this.toast("Đã xóa group", () => s.undo()); }), "danger");
        return;
      }
      this.item(m, "Sửa", () => this.beginEdit(t.id));
      this.item(m, "Đặt nhắc hẹn", () => this.openReminder(t));
      this.item(m, "Đổi mức ưu tiên", () => this.openPriority(t));
      if (t.dueAt && !t.isDone) {
        this.sep(m);
        this.item(m, "Hoãn 10 phút", () => this.snooze([t], 10));
        this.item(m, "Hoãn 1 giờ", () => this.snooze([t], 60));
        this.item(m, "Hoãn sang mai", () => this.snooze([t], "tomorrow"));
      }
      this.sep(m);
      this.item(m, "Create group", () => { const h = s.createGroup(t); if (h) this.beginEdit(h.id); });
      const others = s.groups().filter((g) => g.id !== t.groupId);
      if (others.length) this.item(m, t.groupId ? "Move to group…" : "Add to group…", () => this.openGroupPicker(t, x, y));
      if (t.groupId) this.item(m, "Remove from group", () => s.moveToGroup(t, null));
      this.sep(m);
      this.item(m, "Xóa", () => { s.deleteTask(t); this.toast("Đã xóa task", () => s.undo()); }, "danger");
    });
  }

  private openGroupPicker(t: Task, x: number, y: number): void {
    this.openMenu(x, y, (m) => {
      m.insertAdjacentHTML("beforeend", `<div class="label">Chọn group</div>`);
      for (const g of this.store.groups().filter((g) => g.id !== t.groupId)) this.item(m, g.content, () => this.store.moveToGroup(t, g));
    });
  }

  private dialog(html: string): HTMLElement {
    this.layer.innerHTML = `<div class="overlay scrim" id="ov"><div class="dlg" role="dialog">${html}</div></div>`;
    $("#ov").addEventListener("pointerdown", (e) => { if (e.target === $("#ov")) this.closeLayer(); });
    return $(".dlg", this.layer);
  }

  private confirm(msg: string, ok: () => void): void {
    const d = this.dialog(`<h3>${esc(msg)}</h3><div class="actions"><button class="btn" id="no">Hủy</button><button class="btn primary" id="yes">Đồng ý</button></div>`);
    $("#no", d).addEventListener("click", () => this.closeLayer());
    $("#yes", d).addEventListener("click", () => { this.closeLayer(); ok(); });
  }

  private openHue(h: Task): void {
    const hues = [224, 190, 150, 38, 345, 265, 210];
    const d = this.dialog(`<h3>Màu group</h3><div class="swatches">
      ${hues.map((x) => `<button class="swatch${h.hue === x ? " sel" : ""}" data-h="${x}" style="background:linear-gradient(135deg,hsl(${x} 60% 28%),hsl(${x} 56% 32%))" aria-label="Màu ${x}"></button>`).join("")}</div>
      <div class="actions"><button class="btn" data-h="">Mặc định</button></div>`);
    d.querySelectorAll<HTMLElement>("[data-h]").forEach((b) => b.addEventListener("click", () => { this.closeLayer(); this.store.setGroupHue(h, b.dataset.h ? +b.dataset.h : null); }));
  }

  private openPriority(t: Task): void {
    const d = this.dialog(`<h3>Mức ưu tiên</h3><div class="pick">
      ${([1, 2, 3, 4] as Quadrant[]).map((q) => `<button data-q="${q}" style="--c:var(--p${q})">${QUADRANT_LABEL[q]}<small>-${quadrantCode(q)}</small></button>`).join("")}</div>
      <div class="actions"><button class="btn" data-q="0">Bỏ ưu tiên</button></div>`);
    d.querySelectorAll<HTMLElement>("[data-q]").forEach((b) => b.addEventListener("click", () => { this.closeLayer(); this.store.setQuadrant(t, +b.dataset.q! as Quadrant); }));
  }

  private openReminder(t: Task): void {
    const due = t.dueAt ? fromLocalIso(t.dueAt) : null;
    const iso = due ? toLocalIso(due) : "";
    const d = this.dialog(`<h3>Nhắc hẹn</h3>
      <div class="timefields"><input type="date" id="rd" value="${iso.slice(0, 10)}" /><input type="time" id="rt" value="${iso.slice(11, 16)}" /></div>
      <div class="actions"><button class="btn danger" id="clr">Xóa hẹn</button><button class="btn" id="cn">Hủy</button><button class="btn primary" id="sv">Lưu</button></div>`);
    $("#cn", d).addEventListener("click", () => this.closeLayer());
    $("#clr", d).addEventListener("click", () => { this.closeLayer(); this.store.setDue(t, null); });
    $("#sv", d).addEventListener("click", () => {
      const rd = ($("#rd", d) as HTMLInputElement).value, rt = ($("#rt", d) as HTMLInputElement).value;
      this.closeLayer();
      if (!rd && !rt) { this.store.setDue(t, null); return; }
      const when = rd ? new Date(rd + "T00:00:00") : new Date();
      const [h, m] = rt ? rt.split(":").map(Number) : [6, 0];
      when.setHours(h, m, 0, 0);
      this.store.setDue(t, when);
    });
  }

  /** Thông báo nổi; có `undo` thì kèm nút "Hoàn tác" (hiện 6 giây). */
  toast(msg: string, undo?: () => void): void {
    document.querySelectorAll(".toast").forEach((n) => n.remove());
    const el = document.createElement("div");
    el.className = "toast";
    el.append(msg);
    if (undo) {
      const b = document.createElement("button");
      b.textContent = "Hoàn tác";
      b.addEventListener("click", () => { undo(); el.remove(); });
      el.append(b);
    }
    document.body.appendChild(el);
    setTimeout(() => el.remove(), undo ? 6000 : 3200);
  }

  // ============ Tìm kiếm ============
  /** Hiện thanh tìm kiếm, trỏ vào ô nhập (Ctrl+F, Ctrl+Alt+F, nút kính lúp, hoặc vuốt xuống ở đầu danh sách). */
  /** Từ khoá đang lọc: desktop = nội dung ô trên thanh tiêu đề; mobile = thanh tìm khi đang mở. */
  private activeQuery(): string { return this.desktop || this.searchOpen ? this.query : ""; }

  openSearch(): void {
    if (this.desktop) {
      this.page = 0; this.render();
      const tb = $("#tbinput") as HTMLInputElement;
      tb.focus(); tb.select();
      return;
    }
    this.page = 0;
    this.searchOpen = true;
    this.renderSearchbar();
    this.render();
    const input = $("#searchinput") as HTMLInputElement;
    input.focus(); input.select();
  }

  private closeSearch(): void {
    if (this.desktop) {
      this.query = ""; ($("#tbinput") as HTMLInputElement).value = ""; ($("#tbinput") as HTMLInputElement).blur();
      this.render();
      return;
    }
    this.searchOpen = false;
    this.query = "";
    this.renderSearchbar();
    this.render();
  }

  private renderSearchbar(): void {
    const bar = $("#searchbar");
    bar.hidden = !this.searchOpen || this.desktop;
    if (!this.searchOpen || this.desktop) { bar.innerHTML = ""; return; }
    if (bar.querySelector("input")) return;
    bar.innerHTML = `<div class="field">${icon("search")}
      <input id="searchinput" placeholder="Tìm việc hoặc tên group (không cần gõ dấu)" autocomplete="off" enterkeyhint="search" value="${esc(this.query)}" />
      <span class="chip" id="searchcount"></span>
      <button class="iconbtn" id="searchclose" title="Đóng (Esc)">${icon("close")}</button></div>`;
    const input = $("#searchinput", bar) as HTMLInputElement;
    input.addEventListener("input", () => { this.query = input.value; this.renderList(); });
    input.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); this.closeSearch(); } });
    $("#searchclose", bar).addEventListener("click", () => this.closeSearch());
  }

  /** Làm đậm phần khớp từ khoá (so khớp không dấu nhưng vẫn giữ nguyên chữ gốc). */
  private hl(text: string): string {
    const q = fold(this.activeQuery()).split(/\s+/).filter(Boolean);
    if (!q.length) return esc(text);
    // fold giữ nguyên độ dài khi chuỗi đã NFC và chỉ có dấu dựng sẵn; nếu lệch thì bỏ làm nổi để không sai vị trí.
    const folded = fold(text.normalize("NFC"));
    const src = text.normalize("NFC");
    if (folded.length !== src.length) return esc(text);
    const mark = new Array<boolean>(src.length).fill(false);
    for (const w of q) for (let i = folded.indexOf(w); i >= 0; i = folded.indexOf(w, i + w.length)) for (let k = 0; k < w.length; k++) mark[i + k] = true;
    let out = "", open = false;
    for (let i = 0; i < src.length; i++) {
      if (mark[i] !== open) { out += open ? "</mark>" : "<mark>"; open = mark[i]; }
      out += esc(src[i]);
    }
    return out + (open ? "</mark>" : "");
  }

  /** Vuốt xuống ở đầu danh sách (cảm ứng) để mở tìm kiếm — giống Ghi chú/Nhắc nhở của iOS. */
  private setupPullToSearch(scroller: HTMLElement): void {
    let startY = -1, fired = false;
    scroller.addEventListener("touchstart", (e) => { startY = scroller.scrollTop <= 0 ? e.touches[0].clientY : -1; fired = false; }, { passive: true });
    scroller.addEventListener("touchmove", (e) => {
      if (startY < 0 || fired || this.drag.active) return;
      if (e.touches[0].clientY - startY > 70 && scroller.scrollTop <= 0) { fired = true; this.openSearch(); }
    }, { passive: true });
  }

  // ============ Phím tắt trong app ============
  private onKey(e: KeyboardEvent): void {
    const typing = (e.target as HTMLElement)?.matches?.("input, textarea");
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === "Escape") { this.closeLayer(); return; }
    if (mod && !e.altKey && e.key.toLowerCase() === "f") { e.preventDefault(); this.openSearch(); }
    else if (mod && !e.altKey && e.key.toLowerCase() === "n") { e.preventDefault(); this.focusComposer(); }
    else if (mod && !e.altKey && e.key.toLowerCase() === "z" && !typing) {
      e.preventDefault();
      this.toast(this.store.undo() ? "Đã hoàn tác" : "Không có gì để hoàn tác");
    } else if (e.key === "/" && !typing && !mod) { e.preventDefault(); this.openSearch(); }
  }

  // ============ Thống kê / Đã xóa / Cài đặt ============
  private renderStats(): void {
    const data = this.store.stats(this.statRange);
    const max = Math.max(1, ...data.map((b) => b.unfinished + b.finished));
    const ranges: Array<[StatRange, string]> = [["day", "Ngày"], ["week", "Tuần"], ["month", "Tháng"]];
    const host = $("#stats");
    host.innerHTML = `<div class="pagehead">Thống kê task</div>
      <div class="seg">${ranges.map(([k, l]) => `<button data-r="${k}" class="${k === this.statRange ? "sel" : ""}">${l}</button>`).join("")}</div>
      <div class="chart">${data.map((b) => `<div class="bar" title="${b.label}: ${b.finished}/${b.finished + b.unfinished} xong">
        <div class="stack"><i class="un" style="height:${(b.unfinished / max) * 100}%"></i><i class="fin" style="height:${(b.finished / max) * 100}%"></i></div><span>${b.label}</span></div>`).join("")}</div>
      <div class="legend"><span><b style="background:var(--p3)"></b>Chưa xong</span><span><b style="background:var(--accent)"></b>Đã xong</span></div>`;
    host.querySelectorAll<HTMLElement>("[data-r]").forEach((b) => b.addEventListener("click", () => { this.statRange = b.dataset.r as StatRange; this.renderStats(); }));
  }

  private renderDeleted(): void {
    const host = $("#deleted"), items = this.store.deleted;
    host.innerHTML = `<div class="pagehead">Task đã xóa</div>` + (items.length
      ? items.map((t) => `<div class="dlrow" data-id="${t.id}"><span class="content">${esc(t.content)}</span>
          <button class="iconbtn" data-act="restore" title="Khôi phục">${icon("restore")}</button>
          <button class="iconbtn" data-act="purge" title="Xóa vĩnh viễn">${icon("close")}</button></div>`).join("")
      : `<div class="empty">Chưa có task nào bị xóa.</div>`);
    host.querySelectorAll<HTMLElement>("[data-act]").forEach((b) => b.addEventListener("click", () => {
      const t = this.store.find(b.closest<HTMLElement>("[data-id]")!.dataset.id!)!;
      if (b.dataset.act === "restore") this.store.restoreTask(t);
      else this.confirm(`Xóa vĩnh viễn "${t.content}"?`, () => this.store.purgeTask(t));
    }));
  }

  setPinHotkey(text: string): void { this.pinHotkey = text; if (this.page === 3) this.renderSettings(); }

  async setPinned(on: boolean): Promise<void> {
    this.store.updateSettings({ pinned: on });
    await platform.setAlwaysOnTop(on);
  }

  private renderSettings(): void {
    const s = this.store.settings, host = $("#settings");
    const sw = (id: string, on: boolean) => `<button class="switch" role="switch" id="${id}" aria-checked="${on}"></button>`;
    host.innerHTML = `<div class="pagehead">Cài đặt</div>
      <div class="setrow"><div class="grow">Giao diện tối<small>Chuyển giữa sáng và tối</small></div>${sw("s-dark", s.dark)}</div>
      <div class="setrow"><div class="grow">Thứ tự sắp xếp<small>${s.sortMode === "priority" ? "Mức Eisenhower → giờ hẹn → A–Z" : "Giờ hẹn → mức Eisenhower → A–Z"}</small></div>
        <div class="seg"><button data-sort="priority" class="${s.sortMode === "priority" ? "sel" : ""}">Ưu tiên</button><button data-sort="time" class="${s.sortMode === "time" ? "sel" : ""}">Giờ hẹn</button></div></div>
      <div class="setrow"><div class="grow">Nhắc trước giờ hẹn<small>${s.remindBefore ? `Báo trước ${s.remindBefore} phút` : "Tắt: chỉ báo đúng giờ"}</small></div>
        <div class="seg">${[0, 5, 10, 30, 60].map((m) => `<button data-rb="${m}" class="${s.remindBefore === m ? "sel" : ""}">${m ? m + "′" : "Tắt"}</button>`).join("")}</div></div>
      <div class="desktop-section">
        <div class="setrow"><div class="grow">Tự co giãn chiều cao<small>Cửa sổ vừa khít số việc hiện có, tối đa 10 việc</small></div>${sw("s-fit", s.autoFit)}</div>
        <div class="setrow"><div class="grow">Ghim luôn trên cùng<small>Cửa sổ luôn nằm trên các ứng dụng khác</small></div>${sw("s-pin", s.pinned)}</div>
        <div class="setrow"><div class="grow">Khởi động cùng Windows</div>${sw("s-auto", s.autostart)}</div>
        <div class="pagehead" style="margin-top:18px">Phím tắt</div>
        <div class="keys"><span class="chip code">Ctrl+Alt+N</span><span>Thêm nhanh (popup góc phải dưới)</span>
          <span class="chip code">Ctrl+Alt+M</span><span>Bật/tắt cửa sổ chính</span>
          <span class="chip code">${esc(this.pinHotkey)}</span><span>Ghim / bỏ ghim luôn trên cùng</span>
          <span class="chip code">Ctrl+Alt+F</span><span>Mở app và tìm kiếm</span></div>
      </div>
      <div class="pagehead" style="margin-top:18px">Phím tắt trong app</div>
      <div class="keys"><span class="chip code">Ctrl+F</span><span>Tìm kiếm (hoặc phím <b>/</b>; trên điện thoại: vuốt xuống ở đầu danh sách)</span>
        <span class="chip code">Ctrl+N</span><span>Thêm việc mới</span>
        <span class="chip code">Ctrl+Z</span><span>Hoàn tác</span>
        <span class="chip code">Esc</span><span>Đóng tìm kiếm / menu</span></div>
      <div class="pagehead" style="margin-top:18px">Dữ liệu</div>
      <div class="setrow"><div class="grow">Xuất sao lưu<small>Tải về file JSON chứa toàn bộ task (kể cả đã xóa).</small></div>
        <button class="btn" id="export">${icon("download")}</button></div>
      <div class="setrow"><div class="grow">Nhập dữ liệu<small>Chọn file sao lưu của bản này, hoặc tasks.json của bản WPF (%AppData%\\Mewstick\\tasks.json). Chỉ thêm các mục chưa có, không ghi đè.</small></div>
        <button class="btn" id="import">Chọn file</button><input type="file" id="file" accept=".json" hidden /></div>`;
    $("#s-dark").addEventListener("click", () => this.store.updateSettings({ dark: !s.dark }));
    host.querySelectorAll<HTMLElement>("[data-sort]").forEach((b) => b.addEventListener("click", () => this.store.updateSettings({ sortMode: b.dataset.sort as "priority" | "time" })));
    host.querySelectorAll<HTMLElement>("[data-rb]").forEach((b) => b.addEventListener("click", () => this.store.updateSettings({ remindBefore: Number(b.dataset.rb) })));
    host.querySelector("#s-fit")?.addEventListener("click", () => this.store.updateSettings({ autoFit: !s.autoFit }));
    host.querySelector("#s-pin")?.addEventListener("click", () => void this.setPinned(!s.pinned));
    host.querySelector("#s-auto")?.addEventListener("click", async () => {
      const on = await platform.setAutostart(!s.autostart);
      this.store.updateSettings({ autostart: on });
    });
    $("#export").addEventListener("click", () => {
      const d = new Date(), p2 = (n: number) => String(n).padStart(2, "0");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(this.store.snapshot(), null, 2)], { type: "application/json" }));
      a.download = `mewstick-backup-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    const file = $("#file") as HTMLInputElement;
    $("#import").addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const f = file.files?.[0]; if (!f) return;
      try {
        const text = await f.text();
        const parsed = JSON.parse(text);
        const items: Task[] = Array.isArray(parsed) ? importLegacy(text) : (parsed.tasks as Task[]);
        if (!Array.isArray(items)) throw new Error("sai định dạng");
        const have = new Set([...this.store.tasks, ...this.store.deleted].map((t) => t.id));
        const fresh = items.filter((t) => !have.has(t.id));
        this.store.pushUndo();
        this.store.load({ version: 2, settings: this.store.settings, tasks: [...this.store.snapshot().tasks, ...fresh] });
        this.store.updateSettings({});
        this.toast(`Đã nhập ${fresh.length} mục`);
      } catch { this.toast("File không hợp lệ"); }
    });
  }
}

export { quadrantCode };
