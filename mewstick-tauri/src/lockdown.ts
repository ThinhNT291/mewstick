/**
 * Khoá các hành vi "của trình duyệt" để app giống ứng dụng desktop thật:
 * menu chuột phải mặc định (Back/Refresh/Save as/Print/More tools…), in/lưu/xem nguồn, zoom, điều hướng lùi/tiến,
 * kéo thả link/ảnh, gạch đỏ chính tả. Menu của app (chuột phải trên dòng việc) tự xử lý riêng.
 * Bản build thương mại (PROD) còn chặn tải lại trang và DevTools; khi `npm run app` (DEV) vẫn để F5/F12 cho việc debug.
 */
const PROD = import.meta.env.PROD;

document.documentElement.setAttribute("spellcheck", "false"); // thuộc tính này được thừa kế cho mọi ô nhập
document.addEventListener("contextmenu", (e) => e.preventDefault(), true);
document.addEventListener("dragstart", (e) => e.preventDefault(), true);
document.addEventListener("dragover", (e) => e.preventDefault(), true); // thả file lên cửa sổ không mở file trong webview
document.addEventListener("drop", (e) => e.preventDefault(), true);
document.addEventListener("auxclick", (e) => { if (e.button === 1) e.preventDefault(); }, true); // bấm giữa: cuộn tự do / mở link
addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false, capture: true }); // Ctrl+lăn chuột = zoom

addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;
  const block =
    (mod && !e.altKey && ["p", "s", "u", "j", "g", "o", "+", "-", "=", "0"].includes(k)) || // in, lưu, xem nguồn, tải xuống, tìm tiếp, mở file, zoom
    (e.altKey && (k === "arrowleft" || k === "arrowright")) || // lùi / tiến
    k === "f3" || k === "f7" || k === "browserback" || k === "browserforward" ||
    (PROD && (k === "f5" || k === "f12" || (mod && k === "r") || (mod && e.shiftKey && ["i", "j", "c", "r"].includes(k))));
  if (block) e.preventDefault();
}, true);
