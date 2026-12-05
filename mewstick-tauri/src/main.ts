import "@fontsource-variable/inter";
import "./style.css";
import { Store } from "./core/store";
import { fromLocalIso } from "./core/time";
import * as platform from "./platform";
import { App } from "./ui/app";

async function boot(): Promise<void> {
  if (new URLSearchParams(location.search).has("quick")) {
    // Cửa sổ popup Thêm nhanh: chỉ có một ô nhập, theo giao diện sáng/tối của hệ thống.
    document.documentElement.dataset.theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    await platform.runQuickWindow();
    return;
  }
  const data = await platform.loadData();
  const store = new Store(data);
  if (!data) store.settings.dark = matchMedia("(prefers-color-scheme: dark)").matches; // lần đầu: theo hệ thống

  const app = new App(document.getElementById("app")!, store);

  // Lưu có debounce để thao tác kéo thả/tick liên tục không ghi đĩa dồn dập.
  let timer = 0;
  const flush = () => { clearTimeout(timer); void platform.saveData(store.snapshot()); };
  store.onPersist(() => { clearTimeout(timer); timer = window.setTimeout(flush, 250); });
  addEventListener("beforeunload", flush);
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });

  if (store.settings.pinned) void platform.setAlwaysOnTop(true);

  // Nhắc hẹn: kiểm tra mỗi 30 giây.
  const check = () => {
    for (const t of store.preDueTasks()) {
      const mins = Math.max(1, Math.ceil((fromLocalIso(t.dueAt!).getTime() - Date.now()) / 60_000));
      void platform.notify(`Mtask — còn ${mins} phút`, t.content);
      store.markPreNotified(t);
    }
    for (const t of store.dueTasks()) {
      void platform.notify("Mtask — đến giờ rồi", t.content);
      store.markNotified(t);
    }
  };
  const badge = () => void platform.setBadge(store.hasOverdue());
  setInterval(() => { check(); badge(); }, 30_000);
  store.onChange(badge); // tick xong / đổi giờ hẹn thì cập nhật chấm đỏ ngay
  check();
  badge();

  void platform.registerShortcuts({
    quickAdd: () => void platform.openQuick(),
    toggleWindow: () => void platform.toggleWindow(),
    togglePin: () => void app.setPinned(!store.settings.pinned),
    search: async () => { await platform.showWindow(); app.openSearch(); },
  }).then((r) => { if (r) app.setPinHotkey(r.pin); });

  void platform.onQuickTask((text) => store.addFromText(text));
}

void boot();
