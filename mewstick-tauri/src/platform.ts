/**
 * Lớp bọc mọi thứ phụ thuộc nền tảng (Tauri / trình duyệt). UI và core không gọi trực tiếp Tauri,
 * nhờ đó `npm run dev` trong trình duyệt vẫn chạy được (dữ liệu lưu localStorage) để dev/test nhanh.
 * Mọi lệnh đều try/catch: tính năng không có trên nền tảng hiện tại (vd. phím tắt trên Android) thì bỏ qua êm.
 */
import type { PersistedData } from "./core/types";
import { L } from "./i18n";

export const isTauri = (): boolean => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
const LS_KEY = "mewstick.data.v2";

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export async function loadData(): Promise<PersistedData | null> {
  try {
    const raw = isTauri() ? await invoke<string | null>("load_data") : localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as PersistedData) : null;
  } catch (e) {
    console.error("loadData", e);
    return null;
  }
}

export async function saveData(data: PersistedData): Promise<void> {
  const json = JSON.stringify(data, null, 2);
  try {
    if (isTauri()) await invoke("save_data", { json });
    else localStorage.setItem(LS_KEY, json);
  } catch (e) {
    console.error("saveData", e);
  }
}

export async function setAlwaysOnTop(on: boolean): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().setAlwaysOnTop(on);
  } catch (e) { console.warn("alwaysOnTop", e); }
}

export async function hideWindow(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().hide();
  } catch (e) { console.warn("hide", e); }
}

export async function toggleWindow(): Promise<void> {
  if (!isTauri()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const w = getCurrentWindow();
  if ((await w.isVisible()) && (await w.isFocused())) await w.hide();
  else { await w.show(); await w.unminimize(); await w.setFocus(); }
}

export async function showWindow(): Promise<void> {
  if (!isTauri()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const w = getCurrentWindow();
  await w.show(); await w.unminimize(); await w.setFocus();
}

export async function setAutostart(on: boolean): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const m = await import("@tauri-apps/plugin-autostart");
    if (on) await m.enable(); else await m.disable();
    return await m.isEnabled();
  } catch (e) { console.warn("autostart", e); return false; }
}

export async function notify(title: string, body: string): Promise<void> {
  try {
    if (isTauri()) {
      const n = await import("@tauri-apps/plugin-notification");
      let ok = await n.isPermissionGranted();
      if (!ok) ok = (await n.requestPermission()) === "granted";
      if (ok) { n.sendNotification({ title, body }); return; }
    } else if ("Notification" in window) {
      if (Notification.permission === "default") await Notification.requestPermission();
      if (Notification.permission === "granted") { new Notification(title, { body }); return; }
    }
  } catch (e) { console.warn("notify", e); }
}

export interface ShortcutHandlers { quickAdd: () => void; toggleWindow: () => void; togglePin: () => void; search: () => void }

/** Đăng ký phím tắt toàn cục (chỉ desktop). Trả về phím tắt đã dùng cho ghim (có thể là phương án dự phòng). */
export async function registerShortcuts(h: ShortcutHandlers): Promise<{ pin: string } | null> {
  if (!isTauri()) return null;
  try {
    const g = await import("@tauri-apps/plugin-global-shortcut");
    const on = (fn: () => void) => (e: { state: string }) => { if (e.state === "Pressed") fn(); };
    await g.register("CommandOrControl+Alt+N", on(h.quickAdd));
    await g.register("CommandOrControl+Alt+M", on(h.toggleWindow));
    try { await g.register("CommandOrControl+Alt+F", on(h.search)); } catch (e) { console.warn("Ctrl+Alt+F bị chiếm", e); }
    let pin = "Super+Control+G";
    try { await g.register(pin, on(h.togglePin)); }
    catch { pin = "Control+Alt+G"; await g.register(pin, on(h.togglePin)); }
    return { pin: pin.replace("Super", "Win").replace(/Control/g, "Ctrl") };
  } catch (e) {
    console.warn("shortcuts", e);
    return null;
  }
}

/** Mở popup Thêm nhanh (cửa sổ riêng). */
export async function openQuick(): Promise<void> {
  try { await invoke("open_quick"); } catch (e) { console.warn("openQuick", e); }
}

/** Cửa sổ chính nhận task từ popup Thêm nhanh (hai cửa sổ không ghi file cùng lúc: chỉ cửa sổ chính ghi). */
export async function onQuickTask(handler: (task: QuickTask) => void): Promise<void> {
  if (!isTauri()) return;
  try {
    const { listen } = await import("@tauri-apps/api/event");
    await listen<QuickTask | string>("quick-add-task", (e) => handler(typeof e.payload === "string" ? { text: e.payload, groupId: null } : e.payload));
  } catch (e) { console.warn("onQuickTask", e); }
}

/** Việc gửi từ popup Thêm nhanh sang cửa sổ chính. */
export interface QuickTask { text: string; groupId: string | null; /** tên group sẽ tạo mới (nếu chưa có) rồi thêm việc vào đó */ newGroup?: string | null }

/**
 * Giao diện của popup Thêm nhanh. Gõ "@" để chọn group: ↑/↓ chọn, Tab (hoặc Enter) xác nhận; sau đó gõ nội dung và Enter
 * để thêm việc vào group đó. Backspace trên ô trống bỏ group đã chọn. Danh sách group đọc từ file dữ liệu mỗi lần popup hiện lên.
 */
export async function runQuickWindow(): Promise<void> {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const { emit } = await import("@tauri-apps/api/event");
  const { fold } = await import("./core/search");
  const win = getCurrentWindow();
  document.body.classList.add("quick");
  document.getElementById("app")!.innerHTML =
    `<div class="quickbox"><div class="qrow"><span id="qchip"></span><input id="q" placeholder="${L("Thêm nhanh: Họp nhóm -gq -14:30  ·  @ để chọn group", "Quick add: Team meeting -p1 -14:30  ·  @ to pick a group")}" autocomplete="off" /></div><div id="qlist" class="qlist" hidden></div></div>`;
  const input = document.getElementById("q") as HTMLInputElement;
  const chip = document.getElementById("qchip")!;
  const listEl = document.getElementById("qlist")!;
  const ROW = 28, BASE = 60;
  type Opt = { id: string | null; name: string; isNew?: boolean };
  let groups: Opt[] = [];
  let chosen: Opt | null = null;
  let matches: Opt[] = [];
  let sel = 0, open = false;
  const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

  const loadGroups = async () => {
    const d = await loadData();
    groups = (d?.tasks ?? []).filter((t) => t.isGroupHeader && !t.isDeleted).sort((a, b) => a.order - b.order).map((t) => ({ id: t.id, name: t.content }));
  };
  const resize = (rows: number) => { void invoke("quick_resize", { height: BASE + (rows ? rows * ROW + 10 : 0) }).catch(() => {}); };
  const renderChip = () => {
    chip.innerHTML = chosen ? `<span class="qchip${chosen.isNew ? " new" : ""}" title="${chosen.isNew ? L("Group mới", "New group") : ""}">${chosen.isNew ? "＋" : "@"}${esc(chosen.name)}</span>` : "";
  };
  /** Đoạn "@abc" ở cuối ô nhập (đứng đầu hoặc sau dấu cách); tên group được phép có dấu cách. */
  const fragment = () => /(?:^|\s)@([^@]*)$/.exec(input.value);
  const closeList = () => { if (open) { open = false; listEl.hidden = true; resize(0); } };
  const refreshList = () => {
    const m = fragment();
    if (!m) { closeList(); return; }
    const name = m[1].trim();
    const q = fold(name);
    matches = groups.filter((g) => fold(g.name).includes(q));
    // Gõ tên chưa có (hoặc khác hẳn tên có sẵn) thì cho tạo group mới với đúng tên đó.
    if (name && !groups.some((g) => fold(g.name) === q)) matches.push({ id: null, name, isNew: true });
    sel = Math.min(sel, Math.max(0, matches.length - 1));
    listEl.innerHTML = matches.length
      ? matches.map((g, i) => `<div class="qitem${i === sel ? " sel" : ""}${g.isNew ? " new" : ""}" data-i="${i}">${g.isNew ? `＋ ${L("Tạo group", "Create group")} “${esc(g.name)}”` : esc(g.name)}</div>`).join("")
      : `<div class="qempty">${groups.length ? L("Gõ tên để lọc, hoặc tên mới để tạo group", "Type to filter, or a new name to create a group") : L("Chưa có group nào — gõ tên để tạo", "No groups yet — type a name to create one")}</div>`;
    listEl.hidden = false; open = true;
    listEl.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
    resize(Math.min(Math.max(matches.length, 1), 6));
  };
  const choose = () => {
    const g = matches[sel];
    if (!g) return;
    chosen = g;
    input.value = input.value.replace(/(^|\s)@[^@]*$/, "$1");
    renderChip(); closeList(); input.focus();
  };
  const close = async () => { input.value = ""; chosen = null; renderChip(); closeList(); await win.hide(); };

  input.addEventListener("input", () => { sel = 0; refreshList(); });
  listEl.addEventListener("pointerdown", (e) => {
    const it = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
    if (it) { e.preventDefault(); sel = +it.dataset.i!; choose(); }
  });
  input.addEventListener("keydown", async (e) => {
    if (open && matches.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        sel = (sel + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length;
        refreshList(); return;
      }
      if (e.key === "Tab" || e.key === "Enter") { e.preventDefault(); choose(); return; }
    }
    if (e.key === "Tab") { e.preventDefault(); return; } // không để Tab nhảy focus ra khỏi ô
    if (e.key === "Escape") { if (open) { closeList(); } else await close(); return; }
    if (e.key === "Backspace" && !input.value && chosen) { chosen = null; renderChip(); return; }
    if (e.key !== "Enter" || !input.value.trim()) return;
    const task: QuickTask = { text: input.value, groupId: chosen?.id ?? null, newGroup: chosen?.isNew ? chosen.name : null };
    await emit("quick-add-task", task);
    await close();
  });
  // Hiện lên thì nạp lại danh sách group và trỏ vào ô nhập; mất focus thì ẩn.
  // (bỏ qua sự kiện mất focus đầu tiên khi cửa sổ vừa tạo, nếu không popup tự ẩn trước khi kịp hiện)
  let hadFocus = false;
  await win.onFocusChanged(({ payload: focused }) => {
    if (focused) { hadFocus = true; input.focus(); void loadGroups(); }
    else if (hadFocus) { hadFocus = false; closeList(); void win.hide(); } // mất focus: chỉ ẩn, giữ chữ đang gõ
  });
  await loadGroups();
  input.focus();
}

/** Chấm đỏ trên icon khay + taskbar khi có việc tới giờ mà chưa tick (chỉ desktop). */
let lastBadge: boolean | null = null;
export async function setBadge(on: boolean): Promise<void> {
  if (!isTauri() || lastBadge === on) return;
  lastBadge = on;
  try { await invoke("set_badge", { on }); } catch (e) { lastBadge = null; console.warn("setBadge", e); }
}

/** Đổi chiều cao cửa sổ (giữ nguyên chiều rộng hiện tại). */
export async function setWindowHeight(h: number): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow, LogicalSize } = await import("@tauri-apps/api/window");
    await getCurrentWindow().setSize(new LogicalSize(window.innerWidth, h));
  } catch (e) { console.warn("setWindowHeight", e); }
}
