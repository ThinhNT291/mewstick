import { Store, StatRange, importLegacy } from "../core/store";
import { filterRows, filterToday, fold } from "../core/search";
import logoUrl from "../assets/logo.png";
import { fromLocalIso, fmtDue, toLocalIso } from "../core/time";
import { repeatLabel } from "../core/recur";
import { QUADRANT_LABEL, Quadrant, RowView, Task, quadrantCode } from "../core/types";
import * as platform from "../platform";
import { DragController } from "./drag";
import { icon } from "./icons";
import { L, getLang, setLang } from "../i18n";

const PAGES = [
  { id: "tasks", title: () => L("Công việc", "Tasks"), icon: "tasks" },
  { id: "stats", title: () => L("Thống kê", "Stats"), icon: "stats" },
  { id: "deleted", title: () => L("Đã xóa", "Deleted"), icon: "trash" },
  { id: "settings", title: () => L("Cài đặt", "Settings"), icon: "gear" },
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
  private bound = false; // listener toàn cục chỉ gắn một lần (buildShell có thể chạy lại khi đổi ngôn ngữ)
  private resizeObs?: ResizeObserver;

  constructor(root: HTMLElement, private store: Store) {
    this.root = root;
    setLang(store.settings.lang);
    this.desktop = (platform.isTauri() && !/Android|iPhone|iPad/i.test(navigator.userAgent)) || new URLSearchParams(location.search).has("desktop");
    if (this.desktop) root.classList.add("is-desktop");
    this.buildShell();
    store.onChange(() => this.render());
    this.render();
  }

  // ============ Khung ============
  private buildShell(): void {
    const nav = PAGES.map((p, i) => `<button class="navbtn" data-page="${i}" aria-label="${p.title()}" title="${p.title()}">${icon(p.icon)}<span>${p.title()}</span></button>`).join("");
    this.root.innerHTML = `
      <div class="shell">
        <aside class="sidebar"><div class="brand"><img src="${logoUrl}" alt="" />Mtask</div>${nav}</aside>
        <div class="main">
          <header class="titlebar" data-tauri-drag-region>
            <img class="tb-logo" src="${logoUrl}" alt="" data-tauri-drag-region />
            <span class="title" data-tauri-drag-region>Mtask</span>
            <label class="tb-search" id="tbsearch">${icon("search")}<input id="tbinput" placeholder="${L("Tìm kiếm (Ctrl+F)", "Search (Ctrl+F)")}" autocomplete="off" /><span class="chip" id="tbcount"></span></label>
            <span class="tb-spacer" data-tauri-drag-region></span>
            <button class="iconbtn mobile-only" id="search" title="${L("Tìm kiếm (Ctrl+F)", "Search (Ctrl+F)")}">${icon("search")}</button>
            <button class="iconbtn" id="lang"></button>
            <button class="iconbtn" id="theme" title="${L("Chuyển giao diện sáng / tối", "Switch light / dark theme")}"></button>
            <button class="iconbtn desktop-only" id="pin" title="${L("Ghim cửa sổ luôn trên cùng", "Keep window on top")}">${icon("pin")}</button>
            <button class="iconbtn desktop-only" id="hide" title="${L("Ẩn xuống khay hệ thống", "Hide to system tray")}">${icon("close")}</button>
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

    if (!this.bound) this.root.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      const nb = t.closest<HTMLElement>(".navbtn");
      if (nb) { this.page = +nb.dataset.page!; this.render(); return; }
      if (t.closest("#search")) this.searchOpen ? this.closeSearch() : this.openSearch();
      else if (t.closest("#theme")) this.store.updateSettings({ dark: !this.store.settings.dark });
      else if (t.closest("#lang")) this.switchLang();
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
    if (!this.bound) window.addEventListener("keydown", (e) => this.onKey(e));
    this.resizeObs?.disconnect();
    this.resizeObs = new ResizeObserver(() => this.scheduleFit());
    this.resizeObs.observe($("#composer"));
    this.bound = true;
    this.setupPullToSearch($("#scroll"));
  }

  /** Đổi ngôn ngữ: lưu cài đặt, dựng lại khung (mọi chuỗi trong HTML tĩnh) rồi vẽ lại. */
  private switchLang(): void {
    const next = getLang() === "vi" ? "en" : "vi";
    setLang(next);
    this.store.updateSettings({ lang: next }); // emit -> render() cũ chạy với chuỗi mới
    this.pendingText = null;
    this.buildShell();
    ($("#tbinput") as HTMLInputElement).value = this.query;
    this.render();
  }

  render(): void {
    const s = this.store.settings;
    document.documentElement.dataset.theme = s.dark ? "dark" : "light";
    $("#theme").innerHTML = icon(s.dark ? "sun" : "moon");
    const lg = $("#lang"); lg.textContent = getLang() === "vi" ? "EN" : "VI"; lg.title = L("Switch to English", "Chuyển sang tiếng Việt");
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
          <input id="newtask" placeholder="${L("Thêm việc… (mã: -gq -9h -mai -thứ 2)", "Add a task… (codes: -p1 -9am -tomorrow -mon)")}" autocomplete="off" enterkeyhint="done" />
          <button class="iconbtn" id="newgroup" title="${L("Tạo group mới", "New group")}">${icon("folderplus")}</button>
          <button class="iconbtn" id="help" title="${L("Hướng dẫn gõ tắt", "Shortcode help")}">${icon("help")}</button>
        </div>
        <div id="extra"></div>`;
      input = $("#newtask", host) as HTMLInputElement;
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); this.submitNew(); }
        else if (e.key === "Escape") { this.pendingText = null; this.showHelp = false; this.renderExtra(); }
      });
      $("#newgroup", host).addEventListener("click", () => { const h = this.store.createEmptyGroup(L("Group mới", "New group")); this.beginEdit(h.id); });
      host.addEventListener("click", (e) => { if ((e.target as HTMLElement).closest("#cleartarget")) { this.targetGroupId = null; this.renderTarget(); input!.focus(); } });
      $("#help", host).addEventListener("click", () => { this.showHelp = !this.showHelp; this.renderExtra(); });
    }
    this.renderTarget();
    this.renderExtra();
  }

  private renderTarget(): void {
    const g = this.targetGroupId ? this.store.groups().find((h) => h.id === this.targetGroupId) : null;
    if (!g) this.targetGroupId = null;
    $("#target").innerHTML = g ? `<span class="chip targetchip">${icon("folder")}${esc(g.content)}<button id="cleartarget" title="${L("Bỏ chọn group", "Clear group")}" aria-label="${L("Bỏ chọn group", "Clear group")}">${icon("close")}</button></span>` : "";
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
        <h4>${L("Chọn mức ưu tiên", "Choose a priority")} <span class="muted">— ${L("Enter lần nữa để thêm không cần mã", "press Enter again to add without one")}</span></h4>
        <div class="pick">
          ${([1, 2, 3, 4] as Quadrant[]).map((q) => `<button data-q="${q}" style="--c:var(--p${q})">${QUADRANT_LABEL(q)}<small>-${quadrantCode(q)}</small></button>`).join("")}
        </div>
        <div class="timefields"><span class="muted">${L("Hẹn giờ (tuỳ chọn):", "Due (optional):")}</span>
          <input type="date" id="pd" /><input type="time" id="pt" /></div></div>`;
      extra.querySelectorAll<HTMLElement>("[data-q]").forEach((b) => b.addEventListener("click", () => this.submitNew(+b.dataset.q! as Quadrant)));
    } else if (this.showHelp) {
      extra.innerHTML = getLang() === "en"
        ? `<div class="panel"><h4>Shortcodes (every code starts with <code>-</code>, case-insensitive; Vietnamese codes work too)</h4>
        <div><code>-p1</code> Urgent &amp; Important · <code>-p2</code> Important · <code>-p3</code> Urgent · <code>-p4</code> Low <span class="muted">(or <code>-gq -kq -gk -kk</code>)</span></div>
        <div style="margin-top:6px"><b>Time (24h):</b> <code>-14:30</code> · <code>-9am</code> · <code>-9:30pm</code> · <code>9h</code> · <code>10h30</code></div>
        <div style="margin-top:4px"><b>Date:</b> <code>-25/12</code> · <code>-25/12/27</code> · <code>-25/12/2027</code> (missing parts default to now)</div>
        <div style="margin-top:4px"><b>Today / tomorrow:</b> <code>-today</code> · <code>-tomorrow</code> · <b>Part of day:</b> <code>-morning</code> · <code>-afternoon</code> · <code>-evening</code> (no time: morning 6h, noon 12h, afternoon 18h, evening 19h; with a time it converts: <code>-afternoon -3h</code> = 15:00)</div>
        <div style="margin-top:4px"><b>Weekday:</b> <code>-mon</code> … <code>-sun</code> (next occurrence, never today) · <code>-mon next week</code></div>
        <div style="margin-top:4px"><b>Later:</b> <code>-next week</code> · <code>-weekend</code> · <code>-next month</code></div>
        <div style="margin-top:4px"><b>Repeat:</b> <code>-daily</code> · <code>-every 2 days</code> · <code>-weekly</code> · <code>-every mon</code> · <code>-monthly</code> · <code>-yearly</code> (ticking creates the next one)</div>
        <div style="margin-top:4px"><b>Note:</b> <code>// anything</code> after the task text</div>
        <div class="muted" style="margin-top:6px">Time only → today. Date/weekday only → 06:00. Example: <b>Team meeting -p1 -fri -2:30pm // room 4</b></div></div>`
        : `<div class="panel"><h4>Gõ tắt (mã nào cũng bắt đầu bằng dấu <code>-</code>, không phân biệt hoa/thường)</h4>
        <div><code>-gq</code> Gấp &amp; Quan trọng · <code>-kq</code> Quan trọng · <code>-gk</code> Gấp · <code>-kk</code> Còn lại</div>
        <div style="margin-top:6px"><b>Giờ (24h):</b> <code>-14:30</code> · <code>-8 giờ 5 phút</code> · <code>9h</code> · <code>21h</code> · <code>10h30</code> <span class="muted">(9h/21h/10h30/9 giờ không cần dấu <code>-</code>)</span></div>
        <div style="margin-top:4px"><b>Ngày:</b> <code>-25/12</code> · <code>-25/12/27</code> · <code>-ngày 25 tháng 12 năm 2027</code> · <code>-ngày 25</code> (thiếu tháng/năm lấy hiện tại)</div>
        <div style="margin-top:4px"><b>Hôm nay / mai:</b> <code>-hôm nay</code> · <code>-mai</code> · <code>-ngày mốt</code> · <b>Buổi:</b> <code>-sáng mai</code> · <code>-chiều nay</code> · <code>-tối thứ 6</code> (không kèm giờ: sáng 6h, trưa 12h, chiều 18h, tối 19h; kèm giờ thì đổi sang 24h: <code>-chiều -3 giờ</code> = 15:00)</div>
        <div style="margin-top:4px"><b>Thứ:</b> <code>-thứ hai</code> … <code>-thứ bảy</code> · <code>-thứ 2</code> … <code>-thứ 7</code> · <code>-chủ nhật</code> (lần tới, không tính hôm nay)</div>
        <div style="margin-top:4px"><b>Tuần sau:</b> <code>-tuần sau</code> · <code>-thứ 2 tuần sau</code> · <code>-cuối tuần</code> · <code>-tháng sau</code></div>
        <div style="margin-top:4px"><b>Lặp lại:</b> <code>-hàng ngày</code> · <code>-mỗi 2 ngày</code> · <code>-hàng tuần</code> · <code>-mỗi thứ 2</code> · <code>-hàng tháng</code> · <code>-hàng năm</code> (tick xong sẽ tự tạo việc kế tiếp)</div>
        <div style="margin-top:4px"><b>Ghi chú:</b> <code>// nội dung</code> sau tên việc</div>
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
    if (dt?.groupId) list.insertAdjacentHTML("beforeend", `<div class="dropout" data-dropout>${L("Thả vào đây để đưa ra khỏi group", "Drop here to take it out of the group")}</div>`);
    if (!rows.length && !dt?.groupId) list.innerHTML = q ? `<div class="empty">${L("Không tìm thấy", "No results for")} “${esc(q)}”.</div>` : this.todayOnly ? `<div class="empty">${L("Hôm nay không còn việc nào đến hạn 🎉", "Nothing due today 🎉")}</div>` : `<div class="empty">${L("Chưa có việc nào. Gõ ở ô phía trên để thêm.", "No tasks yet. Type above to add one.")}</div>`;
    this.renderStrip();
    const cnt = document.getElementById(this.desktop ? "tbcount" : "searchcount"); if (cnt) cnt.textContent = q ? `${rows.filter((r) => !r.task.isGroupHeader).length} ${L("kết quả", "results")}` : "";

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
      el.title = L("Bấm để thu gọn/mở rộng · kéo task vào đây · kéo tiêu đề để di chuyển cả group", "Click to collapse/expand · drop tasks here · drag the header to move the group");
      if (t.hue !== null) { el.style.setProperty("--gb1", `hsl(${t.hue} 52% 33%)`); el.style.setProperty("--gb2", `hsl(${t.hue} 48% 35%)`); }
      el.innerHTML = `<span class="chev" data-act="toggle">${icon("chev")}</span>${content}
        ${r.progress ? `<span class="badge">${r.groupDone ? icon("check") : ""}${r.progress}</span>` : ""}
        <button class="more" data-act="addto" title="${L("Thêm việc vào group này", "Add a task to this group")}" aria-label="${L("Thêm việc vào group này", "Add a task to this group")}">${icon("plus")}</button>
        <button class="more" data-act="menu" aria-label="${L("Tuỳ chọn", "Options")}">${icon("more")}</button>`;
    } else {
      const q = t.quadrant ? ` p${t.quadrant}` : "";
      const due = t.dueAt ? fromLocalIso(t.dueAt) : null;
      const late = due && !t.isDone && due < new Date();
      // Task chưa đặt ưu tiên: mỗi dòng lệch 18° hue so với dòng trước (như bản WPF) cho dải màu chuyển dần.
      if (!t.quadrant) { el.style.setProperty("--h", String(rainbowHue(index))); el.style.setProperty("--k", String(index % RAINBOW.length)); }
      el.className = `row task${q}${!t.quadrant ? " rainbow" : ""}${t.groupId ? " member" : ""}${t.isDone ? " done" : ""}${isDragging ? " dragging" : ""}`;
      el.innerHTML = `<button class="check" data-act="done" role="checkbox" aria-checked="${t.isDone}" aria-label="${L("Hoàn thành", "Done")}">${icon("check")}</button>
        ${content}
        ${t.pinned && !t.isDone ? `<span class="pinmark" title="${L("Đã ghim", "Pinned")}">${icon("bookmark")}</span>` : ""}
        ${t.repeat ? `<span class="chip" title="${L("Lặp lại", "Repeats")}">${icon("repeat")}${repeatLabel(t.repeat)}</span>` : ""}
        ${due ? `<button class="chip due${late ? " late" : ""}" data-act="remind" title="${L("Sửa nhắc hẹn", "Edit reminder")}">${icon("clock")}${fmtDue(due)}</button>` : ""}
        <button class="more trash" data-act="trash" title="${L("Xóa", "Delete")}" aria-label="${L("Xóa", "Delete")}">${icon("trash")}</button>
        <button class="more" data-act="menu" aria-label="${L("Tuỳ chọn", "Options")}">${icon("more")}</button>`;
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
    this.toast(ts.length > 1 ? L(`Đã hoãn ${ts.length} việc`, `Snoozed ${ts.length} tasks`) : L("Đã hoãn", "Snoozed"), () => this.store.undo());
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
    el.innerHTML = `<button class="chip todaychip${this.todayOnly ? " on" : ""}" data-strip="today" aria-pressed="${this.todayOnly}">${icon("clock")}${L("Hôm nay", "Today")} · ${todayN}</button>
      ${over.length ? `<span class="overtxt">${over.length} ${L("việc đến hạn", over.length === 1 ? "task due" : "tasks due")}</span>
        <button class="chip snz" data-strip="10">${L("Hoãn 10 phút", "Snooze 10 min")}</button><button class="chip snz" data-strip="60">${L("1 giờ", "1 hour")}</button><button class="chip snz" data-strip="mai">${L("Sang mai", "Tomorrow")}</button>` : ""}`;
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
    else if (act === "trash") { this.store.deleteTask(t); this.toast(L("Đã xóa task", "Task deleted"), () => this.store.undo()); }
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
        this.item(m, t.isCollapsed ? L("Mở rộng", "Expand") : L("Thu gọn", "Collapse"), () => s.toggleCollapse(t));
        this.item(m, L("Thêm việc vào group này", "Add a task to this group"), () => this.setTarget(t));
        this.item(m, L("Đổi tên group", "Rename group"), () => this.beginEdit(t.id));
        this.item(m, L("Đổi màu group…", "Group color…"), () => this.openHue(t));
        const mem = s.members(t);
        if (mem.length) this.item(m, mem.every((x) => x.isDone) ? L("Bỏ hoàn thành tất cả", "Mark all not done") : L("Hoàn thành tất cả", "Mark all done"), () => s.setGroupDone(t, !mem.every((x) => x.isDone)));
        this.item(m, L("Gỡ group (giữ lại các task)", "Ungroup (keep the tasks)"), () => s.ungroup(t));
        if (s.groups().length > 1) {
          this.sep(m);
          this.item(m, L("Thu gọn tất cả group", "Collapse all groups"), () => s.setAllCollapsed(true));
          this.item(m, L("Mở rộng tất cả group", "Expand all groups"), () => s.setAllCollapsed(false));
        }
        this.sep(m);
        this.item(m, L("Xóa group (và các task bên trong)", "Delete group (and its tasks)"), () => this.confirm(L(`Xóa group "${t.content}" và các task bên trong?`, `Delete group "${t.content}" and the tasks inside it?`), () => { s.deleteGroup(t); this.toast(L("Đã xóa group", "Group deleted"), () => s.undo()); }), "danger");
        return;
      }
      if (!this.desktop) this.item(m, L("Sửa", "Edit"), () => this.beginEdit(t.id)); // desktop: bấm đúp để sửa
      if (!t.isDone) this.item(m, t.pinned ? L("Bỏ ghim", "Unpin") : t.groupId ? L("Ghim lên đầu group", "Pin to top of group") : L("Ghim lên đầu", "Pin to top"), () => s.togglePin(t));
      this.item(m, L("Đặt nhắc hẹn", "Set reminder"), () => this.openReminder(t));
      this.item(m, L("Đổi mức ưu tiên", "Change priority"), () => this.openPriority(t));
      if (t.dueAt && !t.isDone) {
        this.sep(m);
        this.item(m, L("Hoãn 10 phút", "Snooze 10 minutes"), () => this.snooze([t], 10));
        this.item(m, L("Hoãn 1 giờ", "Snooze 1 hour"), () => this.snooze([t], 60));
        this.item(m, L("Hoãn sang mai", "Snooze until tomorrow"), () => this.snooze([t], "tomorrow"));
      }
      this.sep(m);
      this.item(m, L("Tạo group", "Create group"), () => { const h = s.createGroup(t, L("Group mới", "New group")); if (h) this.beginEdit(h.id); });
      const others = s.groups().filter((g) => g.id !== t.groupId);
      if (others.length) this.item(m, t.groupId ? L("Chuyển sang group…", "Move to group…") : L("Thêm vào group…", "Add to group…"), () => this.openGroupPicker(t, x, y));
      if (t.groupId) this.item(m, L("Đưa ra khỏi group", "Remove from group"), () => s.moveToGroup(t, null));
      this.sep(m);
      this.item(m, L("Xóa", "Delete"), () => { s.deleteTask(t); this.toast("Đã xóa task", () => s.undo()); }, "danger");
    });
  }

  private openGroupPicker(t: Task, x: number, y: number): void {
    this.openMenu(x, y, (m) => {
      m.insertAdjacentHTML("beforeend", `<div class="label">${L("Chọn group", "Choose group")}</div>`);
      for (const g of this.store.groups().filter((g) => g.id !== t.groupId)) this.item(m, g.content, () => this.store.moveToGroup(t, g));
    });
  }

  private dialog(html: string): HTMLElement {
    this.layer.innerHTML = `<div class="overlay scrim" id="ov"><div class="dlg" role="dialog">${html}</div></div>`;
    $("#ov").addEventListener("pointerdown", (e) => { if (e.target === $("#ov")) this.closeLayer(); });
    return $(".dlg", this.layer);
  }

  private confirm(msg: string, ok: () => void): void {
    const d = this.dialog(`<h3>${esc(msg)}</h3><div class="actions"><button class="btn" id="no">${L("Hủy", "Cancel")}</button><button class="btn primary" id="yes">${L("Đồng ý", "OK")}</button></div>`);
    $("#no", d).addEventListener("click", () => this.closeLayer());
    $("#yes", d).addEventListener("click", () => { this.closeLayer(); ok(); });
  }

  private openHue(h: Task): void {
    const hues = [224, 190, 150, 38, 345, 265, 210];
    const d = this.dialog(`<h3>${L("Màu group", "Group color")}</h3><div class="swatches">
      ${hues.map((x) => `<button class="swatch${h.hue === x ? " sel" : ""}" data-h="${x}" style="background:linear-gradient(135deg,hsl(${x} 52% 33%),hsl(${x} 48% 35%))" aria-label="${L("Màu", "Color")} ${x}"></button>`).join("")}</div>
      <div class="actions"><button class="btn" data-h="">${L("Mặc định", "Default")}</button></div>`);
    d.querySelectorAll<HTMLElement>("[data-h]").forEach((b) => b.addEventListener("click", () => { this.closeLayer(); this.store.setGroupHue(h, b.dataset.h ? +b.dataset.h : null); }));
  }

  private openPriority(t: Task): void {
    const d = this.dialog(`<h3>${L("Mức ưu tiên", "Priority")}</h3><div class="pick">
      ${([1, 2, 3, 4] as Quadrant[]).map((q) => `<button data-q="${q}" style="--c:var(--p${q})">${QUADRANT_LABEL(q)}<small>-${quadrantCode(q)}</small></button>`).join("")}</div>
      <div class="actions"><button class="btn" data-q="0">${L("Bỏ ưu tiên", "Clear priority")}</button></div>`);
    d.querySelectorAll<HTMLElement>("[data-q]").forEach((b) => b.addEventListener("click", () => { this.closeLayer(); this.store.setQuadrant(t, +b.dataset.q! as Quadrant); }));
  }

  private openReminder(t: Task): void {
    const due = t.dueAt ? fromLocalIso(t.dueAt) : null;
    const iso = due ? toLocalIso(due) : "";
    const d = this.dialog(`<h3>${L("Nhắc hẹn", "Reminder")}</h3>
      <div class="timefields"><input type="date" id="rd" value="${iso.slice(0, 10)}" /><input type="time" id="rt" value="${iso.slice(11, 16)}" /></div>
      <div class="actions"><button class="btn danger" id="clr">${L("Xóa hẹn", "Clear")}</button><button class="btn" id="cn">${L("Hủy", "Cancel")}</button><button class="btn primary" id="sv">${L("Lưu", "Save")}</button></div>`);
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
      b.textContent = L("Hoàn tác", "Undo");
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
      <input id="searchinput" placeholder="${L("Tìm việc hoặc tên group (không cần gõ dấu)", "Search tasks or groups")}" autocomplete="off" enterkeyhint="search" value="${esc(this.query)}" />
      <span class="chip" id="searchcount"></span>
      <button class="iconbtn" id="searchclose" title="${L("Đóng (Esc)", "Close (Esc)")}">${icon("close")}</button></div>`;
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
      this.toast(this.store.undo() ? L("Đã hoàn tác", "Undone") : L("Không có gì để hoàn tác", "Nothing to undo"));
    } else if (e.key === "/" && !typing && !mod) { e.preventDefault(); this.openSearch(); }
  }

  // ============ Thống kê / Đã xóa / Cài đặt ============
  private renderStats(): void {
    const data = this.store.stats(this.statRange);
    const max = Math.max(1, ...data.map((b) => b.unfinished + b.finished));
    const ranges: Array<[StatRange, string]> = [["day", L("Ngày", "Day")], ["week", L("Tuần", "Week")], ["month", L("Tháng", "Month")]];
    const host = $("#stats");
    host.innerHTML = `<div class="pagehead">${L("Thống kê task", "Task stats")}</div>
      <div class="seg">${ranges.map(([k, l]) => `<button data-r="${k}" class="${k === this.statRange ? "sel" : ""}">${l}</button>`).join("")}</div>
      <div class="chart">${data.map((b) => `<div class="bar" title="${b.label}: ${b.finished}/${b.finished + b.unfinished} ${L("xong", "done")}">
        <div class="stack"><i class="un" style="height:${(b.unfinished / max) * 100}%"></i><i class="fin" style="height:${(b.finished / max) * 100}%"></i></div><span>${b.label}</span></div>`).join("")}</div>
      <div class="legend"><span><b style="background:var(--p3)"></b>${L("Chưa xong", "Not done")}</span><span><b style="background:var(--accent)"></b>${L("Đã xong", "Done")}</span></div>`;
    host.querySelectorAll<HTMLElement>("[data-r]").forEach((b) => b.addEventListener("click", () => { this.statRange = b.dataset.r as StatRange; this.renderStats(); }));
  }

  private renderDeleted(): void {
    const host = $("#deleted"), items = this.store.deleted;
    host.innerHTML = `<div class="pagehead">${L("Task đã xóa", "Deleted tasks")}</div>` + (items.length
      ? items.map((t) => `<div class="dlrow" data-id="${t.id}"><span class="content">${esc(t.content)}</span>
          <button class="iconbtn" data-act="restore" title="${L("Khôi phục", "Restore")}">${icon("restore")}</button>
          <button class="iconbtn" data-act="purge" title="${L("Xóa vĩnh viễn", "Delete permanently")}">${icon("close")}</button></div>`).join("")
      : `<div class="empty">${L("Chưa có task nào bị xóa.", "No deleted tasks.")}</div>`);
    host.querySelectorAll<HTMLElement>("[data-act]").forEach((b) => b.addEventListener("click", () => {
      const t = this.store.find(b.closest<HTMLElement>("[data-id]")!.dataset.id!)!;
      if (b.dataset.act === "restore") this.store.restoreTask(t);
      else this.confirm(L(`Xóa vĩnh viễn "${t.content}"?`, `Permanently delete "${t.content}"?`), () => this.store.purgeTask(t));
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
    host.innerHTML = `<div class="pagehead">${L("Cài đặt", "Settings")}</div>
      <div class="setrow"><div class="grow">${L("Giao diện tối", "Dark theme")}<small>${L("Chuyển giữa sáng và tối", "Switch between light and dark")}</small></div>${sw("s-dark", s.dark)}</div>
      <div class="setrow"><div class="grow">${L("Thứ tự sắp xếp", "Sort order")}<small>${s.sortMode === "priority" ? L("Mức Eisenhower → giờ hẹn → A–Z", "Eisenhower priority → due time → A–Z") : L("Giờ hẹn → mức Eisenhower → A–Z", "Due time → Eisenhower priority → A–Z")}</small></div>
        <div class="seg"><button data-sort="priority" class="${s.sortMode === "priority" ? "sel" : ""}">${L("Ưu tiên", "Priority")}</button><button data-sort="time" class="${s.sortMode === "time" ? "sel" : ""}">${L("Giờ hẹn", "Due time")}</button></div></div>
      <div class="setrow"><div class="grow">${L("Nhắc trước giờ hẹn", "Remind before due time")}<small>${s.remindBefore ? L(`Báo trước ${s.remindBefore} phút`, `Notify ${s.remindBefore} min early`) : L("Tắt: chỉ báo đúng giờ", "Off: only notify at the due time")}</small></div>
        <div class="seg">${[0, 5, 10, 30, 60].map((m) => `<button data-rb="${m}" class="${s.remindBefore === m ? "sel" : ""}">${m ? m + "′" : L("Tắt", "Off")}</button>`).join("")}</div></div>
      <div class="desktop-section">
        <div class="setrow"><div class="grow">${L("Tự co giãn chiều cao", "Auto-fit window height")}<small>${L("Cửa sổ vừa khít số việc hiện có, tối đa 10 việc", "Window fits the tasks you have, up to 10")}</small></div>${sw("s-fit", s.autoFit)}</div>
        <div class="setrow"><div class="grow">${L("Khởi động cùng Windows", "Start with Windows")}</div>${sw("s-auto", s.autostart)}</div>
        <div class="pagehead" style="margin-top:18px">${L("Phím tắt", "Global shortcuts")}</div>
        <div class="keys"><span class="chip code">Ctrl+Alt+N</span><span>${L("Thêm nhanh (popup góc phải dưới)", "Quick add (popup, bottom right)")}</span>
          <span class="chip code">Ctrl+Alt+M</span><span>${L("Bật/tắt cửa sổ chính", "Show / hide the main window")}</span>
          <span class="chip code">${esc(this.pinHotkey)}</span><span>${L("Ghim / bỏ ghim luôn trên cùng", "Pin / unpin always on top")}</span>
          <span class="chip code">Ctrl+Alt+F</span><span>${L("Mở app và tìm kiếm", "Open the app and search")}</span></div>
      </div>
      <div class="pagehead" style="margin-top:18px">${L("Phím tắt trong app", "In-app shortcuts")}</div>
      <div class="keys"><span class="chip code">Ctrl+F</span><span>${L("Tìm kiếm (hoặc phím <b>/</b>; trên điện thoại: vuốt xuống ở đầu danh sách)", "Search (or the <b>/</b> key; on phones: pull down at the top of the list)")}</span>
        <span class="chip code">Ctrl+N</span><span>${L("Thêm việc mới", "New task")}</span>
        <span class="chip code">Ctrl+Z</span><span>${L("Hoàn tác", "Undo")}</span>
        <span class="chip code">Esc</span><span>${L("Đóng tìm kiếm / menu", "Close search / menu")}</span></div>
      <div class="pagehead" style="margin-top:18px">${L("Dữ liệu", "Data")}</div>
      <div class="setrow"><div class="grow">${L("Xuất sao lưu", "Export backup")}<small>${L("Tải về file JSON chứa toàn bộ task (kể cả đã xóa).", "Download a JSON file with all tasks (including deleted).")}</small></div>
        <button class="btn" id="export">${icon("download")}</button></div>
      <div class="setrow"><div class="grow">${L("Nhập dữ liệu", "Import data")}<small>${L("Chọn file sao lưu của bản này, hoặc tasks.json của bản WPF (%AppData%\\Mewstick\\tasks.json). Chỉ thêm các mục chưa có, không ghi đè.", "Pick a backup of this app, or tasks.json from the WPF version (%AppData%\\Mewstick\\tasks.json). Only adds missing items, never overwrites.")}</small></div>
        <button class="btn" id="import">${L("Chọn file", "Choose file")}</button><input type="file" id="file" accept=".json" hidden /></div>
      <div class="pagehead" style="margin-top:18px">${L("Giới thiệu", "About")}</div>
      <div class="about"><img src="${logoUrl}" alt="" /><div><b>Mtask</b> <span class="muted">v${__APP_VERSION__}</span>
        <div>${L("Phát triển bởi", "Developed by")} <b>ThinhNT</b></div>
        <div class="selectable">tienthinh036@gmail.com</div></div></div>`;
    $("#s-dark").addEventListener("click", () => this.store.updateSettings({ dark: !s.dark }));
    host.querySelectorAll<HTMLElement>("[data-sort]").forEach((b) => b.addEventListener("click", () => this.store.updateSettings({ sortMode: b.dataset.sort as "priority" | "time" })));
    host.querySelectorAll<HTMLElement>("[data-rb]").forEach((b) => b.addEventListener("click", () => this.store.updateSettings({ remindBefore: Number(b.dataset.rb) })));
    host.querySelector("#s-fit")?.addEventListener("click", () => this.store.updateSettings({ autoFit: !s.autoFit }));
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
        if (!Array.isArray(items)) throw new Error("bad format");
        const have = new Set([...this.store.tasks, ...this.store.deleted].map((t) => t.id));
        const fresh = items.filter((t) => !have.has(t.id));
        this.store.pushUndo();
        this.store.load({ version: 2, settings: this.store.settings, tasks: [...this.store.snapshot().tasks, ...fresh] });
        this.store.updateSettings({});
        this.toast(L(`Đã nhập ${fresh.length} mục`, `Imported ${fresh.length} items`));
      } catch { this.toast(L("File không hợp lệ", "Invalid file")); }
    });
  }
}

export { quadrantCode };
