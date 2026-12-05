import { QUADRANT_CODES, Quadrant } from "./types";

export interface ParsedInput {
  clean: string;
  quadrant: Quadrant;
  dueAt: Date | null;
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

// Mốc đầu token: dấu "-" ngay trước (đầu chuỗi hoặc sau dấu cách) để phân biệt với chữ thường.
const S = String.raw`(?<=^|\s)-`;
// Kết thúc token: hết chuỗi hoặc dấu cách.
const E = String.raw`(?=\s|$)`;
// Từ khoá tiếng Việt, chấp nhận gõ không dấu.
const GIO = "(?:giờ|gio|h)", PHUT = "(?:phút|phut)", NGAY = "(?:ngày|ngay)", THANG = "(?:tháng|thang)", NAM = "(?:năm|nam)";

const PRIORITY = new RegExp(`${S}(gq|gk|kq|kk)${E}`, "iu");
// -8 giờ 5 phút | -8 giờ 30 | -8 giờ | -8h30 | -8h
const TIME_WORDS_MIN = new RegExp(`${S}(\\d{1,2})\\s*${GIO}\\s*(\\d{1,2})\\s*${PHUT}${E}`, "iu");
const TIME_WORDS_BARE = new RegExp(`${S}(\\d{1,2})\\s*${GIO}\\s*(\\d{1,2})(?=\\s+-|$)`, "iu");
const TIME_WORDS = new RegExp(`${S}(\\d{1,2})\\s*${GIO}${E}`, "iu");
const TIME_H_MIN = new RegExp(`${S}(\\d{1,2})h(\\d{2})${E}`, "iu");
const TIME_COLON = new RegExp(`${S}(\\d{1,2}):(\\d{2})${E}`, "u");
// -ngày 15 | -ngày 15 tháng 3 | -ngày 15 tháng 3 năm 2027 | -ngày 15/3 | -ngày 15/3/27
const DATE_WORDS = new RegExp(
  `${S}${NGAY}\\s+(\\d{1,2})(?:\\s*(?:${THANG}|/)\\s*(\\d{1,2})(?:\\s*(?:${NAM}|/)\\s*(\\d{2}|\\d{4}))?)?${E}`, "iu");
// -dd/mm | -dd/mm/yy | -dd/mm/yyyy
const DATE_SLASH = new RegExp(`${S}(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?${E}`, "u");
// -hôm nay | -nay | -mai | -ngày mai | -mốt | -ngày mốt | -ngày kia
const REL_DAY = new RegExp(`${S}(?:${NGAY}\\s+)?(hôm\\s+nay|hom\\s+nay|nay|mai|mốt|mot|kia)${E}`, "iu");
const REL_OFFSET: Record<string, number> = { nay: 0, mai: 1, mốt: 2, mot: 2, kia: 2 };
const WEEKDAY = new RegExp(`${S}(?:(?:thứ|thu)\\s*(hai|ba|tư|tu|năm|nam|sáu|sau|bảy|bay|[2-7])|(chủ\\s*nhật|chu\\s*nhat|cn))${E}`, "iu");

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
 *   -14:30 | -8 giờ 5 phút | -8 giờ | -8h30   giờ (24h); ngày mặc định hôm nay
 *   -25/12 | -25/12/27 | -25/12/2027           ngày; giờ mặc định 06:00
 *   -ngày 25 tháng 12 năm 2027 | -ngày 25/12/27 | -ngày 25   (thiếu tháng/năm thì lấy hiện tại)
 *   -hôm nay | -mai | -ngày mai | -ngày mốt (= ngày kia)
 *   -thứ hai … -thứ bảy | -thứ 2 … -thứ 7 | -chủ nhật | -cn   lần tới của thứ đó (không tính hôm nay)
 * Mã không hợp lệ (giờ 25:00, ngày 31/02…) được giữ nguyên trong nội dung.
 */
export function parseInput(raw: string, now: Date = new Date()): ParsedInput {
  let text = normalizeInput(raw);
  let quadrant: Quadrant = 0;
  let time: [number, number] | null = null;
  let date: Date | null = null;
  let weekday: number | null = null;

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

  // Thứ trong tuần (chỉ khi không có ngày cụ thể).
  const wd = WEEKDAY.exec(text);
  if (wd) {
    weekday = wd[2] ? 0 : WEEKDAY_INDEX[wd[1].toLowerCase()];
    text = cut(text, wd);
  }

  let dueAt: Date | null = null;
  if (time || date || weekday !== null || relDays !== null) {
    let day: Date;
    if (date) day = date;
    else if (relDays !== null) day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + relDays);
    else if (weekday !== null) {
      const ahead = ((weekday - now.getDay() + 7) % 7) || 7; // lần tới, không tính hôm nay
      day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead);
    } else day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const [h, m] = time ?? [6, 0];
    dueAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0);
  }

  return { clean: text.replace(/\s{2,}/g, " ").trim(), quadrant, dueAt };
}
