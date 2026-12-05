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
export async function onQuickTask(handler: (text: string) => void): Promise<void> {
  if (!isTauri()) return;
  try {
    const { listen } = await import("@tauri-apps/api/event");
    await listen<string>("quick-add-task", (e) => handler(e.payload));
  } catch (e) { console.warn("onQuickTask", e); }
}

/** Giao diện của popup Thêm nhanh. */
export async function runQuickWindow(): Promise<void> {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const { emit } = await import("@tauri-apps/api/event");
  const win = getCurrentWindow();
  document.body.classList.add("quick");
  document.getElementById("app")!.innerHTML =
    `<div class="quickbox"><input id="q" placeholder="${L("Thêm nhanh: Họp nhóm -gq -14:30 -25/12", "Quick add: Team meeting -p1 -14:30 -25/12")}" autocomplete="off" /></div>`;
  const input = document.getElementById("q") as HTMLInputElement;
  const close = async () => { input.value = ""; await win.hide(); };
  input.addEventListener("keydown", async (e) => {
    if (e.key === "Escape") { await close(); return; }
    if (e.key !== "Enter" || !input.value.trim()) return;
    await emit("quick-add-task", input.value);
    await close();
  });
  // Hiện lên thì trỏ vào ô nhập; mất focus thì ẩn.
  // (bỏ qua sự kiện mất focus đầu tiên khi cửa sổ vừa tạo, nếu không popup tự ẩn trước khi kịp hiện)
  let hadFocus = false;
  await win.onFocusChanged(({ payload: focused }) => {
    if (focused) { hadFocus = true; input.focus(); }
    else if (hadFocus) { hadFocus = false; void win.hide(); }
  });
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
