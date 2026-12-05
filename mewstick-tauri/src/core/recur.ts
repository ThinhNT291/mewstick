import { getLang } from "../i18n";
import { Repeat } from "./types";

const UNIT_VI: Record<Repeat["unit"], string> = { day: "ngày", week: "tuần", month: "tháng", year: "năm" };
const UNIT_EN: Record<Repeat["unit"], string> = { day: "day", week: "week", month: "month", year: "year" };
const EN_WD = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const EN_FIXED: Record<Repeat["unit"], string> = { day: "daily", week: "weekly", month: "monthly", year: "yearly" };

/** Thêm n tháng, giữ ngày trong tháng; tháng ngắn hơn thì lùi về ngày cuối tháng (31/1 + 1 tháng = 28/2). */
export function addMonths(d: Date, n: number): Date {
  const r = new Date(d.getFullYear(), d.getMonth() + n, 1, d.getHours(), d.getMinutes(), d.getSeconds());
  const last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
  r.setDate(Math.min(d.getDate(), last));
  return r;
}

function step(d: Date, r: Repeat): Date {
  const n = Math.max(1, r.interval);
  if (r.unit === "day") return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
  if (r.unit === "week") {
    if (r.weekday === undefined) return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * n, d.getHours(), d.getMinutes());
    const ahead = ((r.weekday - d.getDay() + 7) % 7) || 7; // thứ kế tiếp sau ngày hiện tại
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + ahead + 7 * (n - 1), d.getHours(), d.getMinutes());
  }
  if (r.unit === "month") return addMonths(d, n);
  return addMonths(d, 12 * n);
}

/**
 * Lần hẹn kế tiếp sau `due` theo lịch lặp. Nếu bản tick muộn nhiều kỳ (đã quá hạn lâu) thì nhảy tiếp
 * cho tới khi lớn hơn `now` — không sinh ra một loạt việc đã quá hạn.
 */
export function nextDue(due: Date, r: Repeat, now: Date = new Date()): Date {
  let d = step(due, r);
  for (let i = 0; d <= now && i < 5000; i++) d = step(d, r);
  return d;
}

/** Tên ngày trong tuần để hiển thị: 1 -> "thứ 2", 0 -> "chủ nhật". */
export function weekdayLabel(w: number): string { return getLang() === "en" ? EN_WD[w] : w === 0 ? "chủ nhật" : `thứ ${w + 1}`; }

/** Mô tả ngắn cho chip / ô sửa: "hàng ngày", "mỗi 2 tuần", "mỗi thứ 2". */
export function repeatLabel(r: Repeat): string {
  if (getLang() === "en") {
    if (r.unit === "week" && r.weekday !== undefined) return `every ${weekdayLabel(r.weekday)}`;
    return r.interval > 1 ? `every ${r.interval} ${UNIT_EN[r.unit]}s` : EN_FIXED[r.unit];
  }
  if (r.unit === "week" && r.weekday !== undefined) return `mỗi ${weekdayLabel(r.weekday)}`;
  return r.interval > 1 ? `mỗi ${r.interval} ${UNIT_VI[r.unit]}` : `hàng ${UNIT_VI[r.unit]}`;
}

/** Mã gõ tắt tái tạo từ Repeat (để đưa vào ô sửa). */
export function repeatToken(r: Repeat): string { return `-${repeatLabel(r)}`; }
