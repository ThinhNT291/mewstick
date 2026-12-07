import { addMonths, nextDue } from "./recur";
import { QUADRANT_CODES, Quadrant, Repeat } from "./types";

export interface ParsedInput {
  clean: string;
  quadrant: Quadrant;
  dueAt: Date | null;
  repeat: Repeat | null;
  note: string;
}

/**
 * Chuẩn hoá chuỗi gõ vào để nhận diện ổn định:
 *  - Unicode NFC (dấu tiếng Việt gõ dạng tổ hợp/dựng sẵn đều như nhau)
 *  - mọi loại khoảng trắng lạ (NBSP, tab, khoảng trắng Unicode…) -> 1 dấu cách, bỏ thừa
 *  - gạch ngang kiểu khác (– — − ‒ ‑), dấu hai chấm / gạch chéo toàn góc -> ký tự ASCII
 */
export function normalizeInput(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(/[   -​  　﻿\t\r\n]+/g, " ")
    .replace(/[‐-―−]/g, "-")
    .replace(/：/g, ":")
    .replace(/[／⁄∕]/g, "/")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Mã tiếng Anh -> mã tiếng Việt tương đương (chạy trước khi nhận diện), để dùng chung một bộ nhận diện:
 *   -p1..-p4 | -today -tomorrow -tonight | -mon..-sun (-monday…) | -next week | -mon next week | -weekend | -next month
 *   -morning -noon -afternoon -evening -night | -daily -weekly -monthly -yearly | -every 2 days | -every mon
 *   -9am -9pm -9:30pm -12am
 */
const EN_WD_NUM: Record<string, string> = { mon: "2", tue: "3", wed: "4", thu: "5", fri: "6", sat: "7", sun: "cn" };
const EN_WD_RE = "(mon|tue|wed|thur|fri|sat|sun)(?:day|sday|nesday|urday|s)?"; // "thu" trần để dành cho "thu tu" (thứ tư) không dấu
const wdVi = (k: string) => { const v = EN_WD_NUM[k.toLowerCase().slice(0, 3)]; return v === "cn" ? "chủ nhật" : `thứ ${v}`; };
function englishToVi(text: string): string {
  const w = (re: string, fn: (...m: string[]) => string) => { text = text.replace(new RegExp(`${S}${re}${E}`, "giu"), (...a) => fn(...(a as string[]))); };
  w("p([1-4])", (_m, n) => `-${["gq", "kq", "gk", "kk"][+n - 1]}`);
  w("(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)", (_m, h, mi, ap) => {
    let hh = +h % 12; if (ap.toLowerCase() === "pm") hh += 12;
    return `-${String(hh).padStart(2, "0")}:${mi ?? "00"}`;
  });
  w("today", () => "-hôm nay"); w("tomorrow|tmrw|tmr", () => "-mai"); w("tonight", () => "-tối");
  w("morning", () => "-sáng"); w("noon", () => "-trưa"); w("afternoon", () => "-chiều"); w("evening", () => "-tối"); w("night", () => "-đêm");
  w("next\\s+week", () => "-tuần sau"); w("next\\s+month", () => "-tháng sau"); w("weekend", () => "-cuối tuần");
  w(`${EN_WD_RE}\\s+next\\s+week`, (_m, d) => `-${wdVi(d)} tuần sau`);
  w(`every\\s+${EN_WD_RE}`, (_m, d) => `-mỗi ${wdVi(d)}`);
  w("every\\s+(?:(\\d{1,3})\\s+)?(day|week|month|year)s?", (_m, n, u) => `-mỗi ${n ? n + " " : ""}${({ day: "ngày", week: "tuần", month: "tháng", year: "năm" } as Record<string, string>)[u.toLowerCase()]}`);
  w("daily", () => "-hàng ngày"); w("weekly", () => "-hàng tuần"); w("monthly", () => "-hàng tháng"); w("(?:yearly|annually)", () => "-hàng năm");
  w(EN_WD_RE, (_m, d) => `-${wdVi(d)}`);
  return text;
}

// Mốc đầu token: dấu "-" ngay trước (đầu chuỗi hoặc sau dấu cách) để phân biệt với chữ thường.
const S = String.raw`(?<=^|\s)-`;
// Giờ có đơn vị rõ ràng (9h, 21h, 10h30, 9 giờ…) hiếm khi là chữ thường nên cho phép KHÔNG có dấu "-".
const SO = String.raw`(?<=^|\s)-?`;
// Kết thúc token: hết chuỗi hoặc dấu cách.
const E = String.raw`(?=\s|$)`;
// Từ khoá tiếng Việt, chấp nhận gõ không dấu.
const GIO = "(?:giờ|gio|h)", PHUT = "(?:phút|phut)", NGAY = "(?:ngày|ngay)", THANG = "(?:tháng|thang)", NAM = "(?:năm|nam)";

const PRIORITY = new RegExp(`${S}(gq|gk|kq|kk)${E}`, "iu");
// -8 giờ 5 phút | -8 giờ 30 | -8 giờ | -8h30 | -8h
const TIME_WORDS_MIN = new RegExp(`${SO}(\\d{1,2})\\s*${GIO}\\s*(\\d{1,2})\\s*${PHUT}${E}`, "iu");
const TIME_WORDS_BARE = new RegExp(`${SO}(\\d{1,2})\\s*${GIO}\\s*(\\d{1,2})(?=\\s+-|$)`, "iu");
const TIME_WORDS = new RegExp(`${SO}(\\d{1,2})\\s*${GIO}${E}`, "iu");
const TIME_H_MIN = new RegExp(`${SO}(\\d{1,2})h(\\d{2})${E}`, "iu");
const TIME_COLON = new RegExp(`${S}(\\d{1,2}):(\\d{2})${E}`, "u");
// -ngày 15 | -ngày 15 tháng 3 | -ngày 15 tháng 3 năm 2027 | -ngày 15/3 | -ngày 15/3/27
const DATE_WORDS = new RegExp(
  `${S}${NGAY}\\s+(\\d{1,2})(?:\\s*(?:${THANG}|/)\\s*(\\d{1,2})(?:\\s*(?:${NAM}|/)\\s*(\\d{2}|\\d{4}))?)?${E}`, "iu");
// -dd/mm | -dd/mm/yy | -dd/mm/yyyy
const DATE_SLASH = new RegExp(`${S}(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?${E}`, "u");
// -hôm nay | -nay | -mai | -ngày mai | -mốt | -ngày mốt | -ngày kia
const REL_DAY = new RegExp(`${S}(?:${NGAY}\\s+)?(hôm\\s+nay|hom\\s+nay|nay|mai|mốt|mot|kia)${E}`, "iu");
const REL_OFFSET: Record<string, number> = { nay: 0, mai: 1, mốt: 2, mot: 2, kia: 2 };
// Buổi trong ngày: -sáng -trưa -chiều -tối -đêm (đứng riêng = hôm nay; đứng trước nay/mai/thứ… như "-chiều nay").
const PERIOD_WORD = "(sáng|sang|trưa|trua|chiều|chieu|tối|toi|đêm|dem)";
const PERIOD_PREFIX = new RegExp(`${S}${PERIOD_WORD}\\s+(?=(?:${NGAY}\\s+)?(?:hôm\\s+nay|hom\\s+nay|nay|mai|mốt|mot|kia|thứ|thu|chủ|chu|cn|tuần|tuan|cuối|cuoi|tháng|thang)(?=\\s|$))`, "iu");
const PERIOD_ALONE = new RegExp(`${S}${PERIOD_WORD}${E}`, "iu");
type Period = "sang" | "trua" | "chieu" | "toi" | "dem";
const PERIOD_KEY: Record<string, Period> = { sáng: "sang", sang: "sang", trưa: "trua", trua: "trua", chiều: "chieu", chieu: "chieu", tối: "toi", toi: "toi", đêm: "dem", dem: "dem" };
/** Giờ mặc định khi chỉ nói buổi mà không nói giờ (sáng = 6h, chiều = 6h chiều…). */
const PERIOD_DEFAULT: Record<Period, [number, number]> = { sang: [6, 0], trua: [12, 0], chieu: [18, 0], toi: [19, 0], dem: [22, 0] };
/** "3 giờ chiều" -> 15; "10 giờ tối" -> 22; "12 giờ đêm" -> 0; "1 giờ trưa" -> 13. */
function applyPeriod(h: number, p: Period): number {
  if (p === "chieu" || p === "toi") return h < 12 ? h + 12 : h;
  if (p === "dem") return h === 12 ? 0 : h >= 6 && h < 12 ? h + 12 : h;
  if (p === "trua") return h <= 4 ? h + 12 : h;
  return h;
}
const WD_NAMES = "(?:thứ|thu)\\s*(hai|ba|tư|tu|năm|nam|sáu|sau|bảy|bay|[2-7])";
const WD_SUN = "(chủ\\s*nhật|chu\\s*nhat|cn)";
// -thứ 2 | -chủ nhật | -thứ 2 tuần sau
const WEEKDAY = new RegExp(`${S}(?:${WD_NAMES}|${WD_SUN})(\\s+(?:tuần|tuan)\\s+(?:sau|tới|toi))?${E}`, "iu");
// -tuần sau | -tuần tới | -cuối tuần | -tháng sau | -tháng tới
const NEXT_WEEK = new RegExp(`${S}(?:tuần|tuan)\\s+(?:sau|tới|toi)${E}`, "iu");
const WEEKEND = new RegExp(`${S}(?:cuối|cuoi)\\s+(?:tuần|tuan)${E}`, "iu");
const NEXT_MONTH = new RegExp(`${S}${THANG}\\s+(?:sau|tới|toi)${E}`, "iu");
// Lặp lại: -hàng ngày | -mỗi ngày | -mỗi 2 ngày | -hàng tuần | -mỗi tháng | -hàng năm | -mỗi thứ 2 | -hàng chủ nhật
const EVERY = "(?:mỗi|moi|hàng|hang|hằng)";
const REPEAT_UNIT = new RegExp(`${S}${EVERY}\\s+(?:(\\d{1,3})\\s+)?(ngày|ngay|tuần|tuan|tháng|thang|năm|nam)${E}`, "iu");
const REPEAT_WEEKDAY = new RegExp(`${S}${EVERY}\\s+(?:${WD_NAMES}|${WD_SUN})${E}`, "iu");
const UNIT_KEY: Record<string, Repeat["unit"]> = { ngày: "day", ngay: "day", tuần: "week", tuan: "week", tháng: "month", thang: "month", năm: "year", nam: "year" };

/** Số thứ tự JS getDay() (0 = Chủ nhật) từ tên thứ. */
const WEEKDAY_INDEX: Record<string, number> = {
  hai: 1, "2": 1, ba: 2, "3": 2, tư: 3, tu: 3, "4": 3, năm: 4, nam: 4, "5": 4,
  sáu: 5, sau: 5, "6": 5, bảy: 6, bay: 6, "7": 6,
};

function cut(text: string, m: RegExpExecArray): string {
  return text.slice(0, m.index) + text.slice(m.index + m[0].length);
}

/** Ngày hợp lệ (loại 31/02…) hoặc null. */
function makeDate(y: number, mo: number, d: number): Date | null {
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null;
}
function fullYear(s: string | undefined, fallback: number): number | null {
  if (!s) return fallback;
  const n = +s;
  return s.length === 2 ? 2000 + n : n;
}

/**
 * Gõ tắt trong ô nhập task. Mọi mã đều bắt đầu bằng "-" ngay trước (phân biệt với chữ thường),
 * không phân biệt hoa/thường, nhận cả gõ không dấu:
 *   -gq -kq -gk -kk                 mức ưu tiên
 *   -14:30 | -8 giờ 5 phút | -8 giờ | -8h30   giờ (24h); ngày mặc định hôm nay. Giờ có đơn vị (9h, 21h, 10h30, 9 giờ) nhận cả khi KHÔNG có dấu "-"
 *   -25/12 | -25/12/27 | -25/12/2027           ngày; giờ mặc định 06:00
 *   -ngày 25 tháng 12 năm 2027 | -ngày 25/12/27 | -ngày 25   (thiếu tháng/năm thì lấy hiện tại)
 *   -sáng | -trưa | -chiều | -tối | -đêm (đứng riêng = hôm nay; "-chiều nay", "-sáng mai", "-tối thứ 6"; không kèm giờ: sáng 6h, trưa 12h, chiều 18h, tối 19h, đêm 22h; kèm giờ thì đổi sang 24h: "-chiều -3 giờ" = 15:00)
 *   -tuần sau | -thứ 2 tuần sau | -cuối tuần | -tháng sau
 *   -hàng ngày | -mỗi 2 ngày | -hàng tuần | -mỗi thứ 2 | -hàng tháng | -hàng năm   (lặp lại)
 *   -hôm nay | -mai | -ngày mai | -ngày mốt (= ngày kia)
 *   -thứ hai … -thứ bảy | -thứ 2 … -thứ 7 | -chủ nhật | -cn   lần tới của thứ đó (không tính hôm nay)
 * Mã không hợp lệ (giờ 25:00, ngày 31/02…) được giữ nguyên trong nội dung.
 */
export function parseInput(raw: string, now: Date = new Date()): ParsedInput {
  let text = normalizeInput(raw);
  // Ghi chú: mọi thứ sau " // " (cần dấu cách đứng trước nên "http://…" không bị cắt); không nhận diện mã trong ghi chú.
  let note = "";
  const noteM = /(?:^|\s)\/\/\s*(.*)$/.exec(text);
  if (noteM) { note = noteM[1].trim(); text = text.slice(0, noteM.index); }
  text = englishToVi(text);
  let quadrant: Quadrant = 0;
  let time: [number, number] | null = null;
  let date: Date | null = null;
  let weekday: number | null = null;

  // Buổi trong ngày: "-chiều nay" -> bỏ "chiều", để "-nay" cho bước ngày tương đối xử lý.
  let period: Period | null = null;
  const pp = PERIOD_PREFIX.exec(text);
  if (pp) { period = PERIOD_KEY[pp[1].toLowerCase()]; text = text.slice(0, pp.index) + "-" + text.slice(pp.index + pp[0].length); }
  else {
    const pa = PERIOD_ALONE.exec(text);
    if (pa) { period = PERIOD_KEY[pa[1].toLowerCase()]; text = cut(text, pa); }
  }

  // Lặp lại (xử lý trước để "thứ 2" trong "-mỗi thứ 2" không bị bước thứ-trong-tuần lấy mất).
  let repeat: Repeat | null = null;
  let repeatWeekday: number | null = null;
  const rw = REPEAT_WEEKDAY.exec(text);
  if (rw) {
    const w = rw[2] ? 0 : WEEKDAY_INDEX[rw[1].toLowerCase()];
    repeat = { unit: "week", interval: 1, weekday: w };
    repeatWeekday = w;
    text = cut(text, rw);
  } else {
    const ru = REPEAT_UNIT.exec(text);
    if (ru) {
      repeat = { unit: UNIT_KEY[ru[2].toLowerCase()], interval: ru[1] ? Math.max(1, +ru[1]) : 1 };
      text = cut(text, ru);
    }
  }

  const pm = PRIORITY.exec(text);
  if (pm) {
    quadrant = QUADRANT_CODES[pm[1].toLowerCase()];
    text = cut(text, pm);
  }

  // Giờ: thử dạng đầy đủ trước, dạng ngắn sau. Giờ không hợp lệ thì để nguyên chữ.
  for (const re of [TIME_WORDS_MIN, TIME_WORDS_BARE, TIME_WORDS, TIME_H_MIN, TIME_COLON]) {
    const m = re.exec(text);
    if (!m) continue;
    const hh = +m[1], mm = m[2] === undefined ? 0 : +m[2];
    if (hh <= 23 && mm <= 59) { time = [hh, mm]; text = cut(text, m); break; }
  }

  // Ngày: dạng chữ trước, rồi dạng dd/mm[/yy].
  const dw = DATE_WORDS.exec(text);
  if (dw) {
    const y = fullYear(dw[3], now.getFullYear());
    const d = y === null ? null : makeDate(y, dw[2] ? +dw[2] : now.getMonth() + 1, +dw[1]);
    if (d) { date = d; text = cut(text, dw); }
  }
  if (!date) {
    const ds = DATE_SLASH.exec(text);
    if (ds) {
      const y = fullYear(ds[3], now.getFullYear());
      const d = y === null ? null : makeDate(y, +ds[2], +ds[1]);
      if (d) { date = d; text = cut(text, ds); }
    }
  }

  // Hôm nay / ngày mai / ngày mốt (chỉ khi không có ngày cụ thể).
  let relDays: number | null = null;
  const rd = REL_DAY.exec(text);
  if (rd) {
    relDays = REL_OFFSET[rd[1].toLowerCase().replace(/^(hôm|hom)\s+/, "")];
    text = cut(text, rd);
  }

  // Thứ trong tuần (chỉ khi không có ngày cụ thể). "thứ 2 tuần sau" = thứ 2 của tuần sau (tuần bắt đầu từ thứ 2).
  let inNextWeek = false;
  const wd = WEEKDAY.exec(text);
  if (wd) {
    weekday = wd[2] ? 0 : WEEKDAY_INDEX[wd[1].toLowerCase()];
    inNextWeek = !!wd[3];
    text = cut(text, wd);
  }

  // -tuần sau (= cùng thứ, 7 ngày nữa) / -cuối tuần / -tháng sau
  let plusDays: number | null = null, plusMonths: number | null = null, weekend = false;
  if (!inNextWeek) {
    const nw = NEXT_WEEK.exec(text);
    if (nw) { plusDays = 7; text = cut(text, nw); }
  }
  const we = WEEKEND.exec(text);
  if (we) { weekend = true; text = cut(text, we); }
  const nm = NEXT_MONTH.exec(text);
  if (nm) { plusMonths = 1; text = cut(text, nm); }

  // "-mỗi thứ 2" không kèm ngày: hẹn vào thứ 2 sắp tới.
  const explicitDay = !!(date || weekday !== null || relDays !== null || plusDays !== null || plusMonths !== null || weekend);
  if (repeatWeekday !== null && !explicitDay) weekday = repeatWeekday;

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let dueAt: Date | null = null;
  if (time || period || repeat || date || weekday !== null || relDays !== null || plusDays !== null || plusMonths !== null || weekend) {
    let day: Date;
    if (date) day = date;
    else if (relDays !== null) day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + relDays);
    else if (weekday !== null) {
      if (inNextWeek) {
        const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7) + 7);
        day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + ((weekday + 6) % 7));
      } else {
        const ahead = ((weekday - now.getDay() + 7) % 7) || 7; // lần tới, không tính hôm nay
        day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + ahead);
      }
    } else if (weekend) {
      const wdNow = now.getDay();
      day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + (wdNow === 6 || wdNow === 0 ? 0 : 6 - wdNow)); // T7 (đang cuối tuần thì hôm nay)
    } else if (plusMonths !== null) day = addMonths(today, plusMonths);
    else if (plusDays !== null) day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + plusDays);
    else day = today;
    const [h0, m] = time ?? (period ? PERIOD_DEFAULT[period] : [6, 0]);
    const h = time && period ? applyPeriod(h0, period) : h0;
    dueAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0);
    // Việc lặp lại không nói ngày bắt đầu mà giờ đó hôm nay đã qua -> bắt đầu từ lần kế tiếp.
    if (repeat && !explicitDay && dueAt <= now) dueAt = nextDue(dueAt, repeat, now);
  }

  return { clean: text.replace(/\s{2,}/g, " ").trim(), quadrant, dueAt, repeat, note };
}
