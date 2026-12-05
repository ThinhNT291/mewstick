import { QUADRANT_CODES, Quadrant } from "./types";

export interface ParsedInput {
  clean: string;
  quadrant: Quadrant;
  dueAt: Date | null;
}

/**
 * Gõ tắt trong ô nhập task:
 *   -gq / -gk / -kq / -kk -> mức ưu tiên
 *   -hh:mm                -> giờ (ngày mặc định = hôm nay)
 *   -dd/mm                -> ngày (giờ mặc định = 06:00)
 */
export function parseInput(raw: string, now: Date = new Date()): ParsedInput {
  let text = raw;
  let quadrant: Quadrant = 0;
  let time: [number, number] | null = null;
  let date: [number, number] | null = null; // [day, month]

  const pm = /(?:^|\s)-(gq|gk|kq|kk)\b/i.exec(text);
  if (pm) {
    quadrant = QUADRANT_CODES[pm[1].toLowerCase()];
    text = text.slice(0, pm.index) + text.slice(pm.index + pm[0].length);
  }

  const tm = /(?:^|\s)-(\d{1,2}):(\d{2})\b/.exec(text);
  if (tm) {
    const hh = +tm[1], mm = +tm[2];
    if (hh <= 23 && mm <= 59) {
      time = [hh, mm];
      text = text.slice(0, tm.index) + text.slice(tm.index + tm[0].length);
    }
  }

  const dm = /(?:^|\s)-(\d{1,2})\/(\d{1,2})\b/.exec(text);
  if (dm) {
    const dd = +dm[1], mo = +dm[2];
    if (mo >= 1 && mo <= 12 && dd >= 1 && dd <= 31) {
      date = [dd, mo];
      text = text.slice(0, dm.index) + text.slice(dm.index + dm[0].length);
    }
  }

  let dueAt: Date | null = null;
  if (time || date) {
    const d = date
      ? new Date(now.getFullYear(), date[1] - 1, date[0])
      : new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const [h, m] = time ?? [6, 0];
    d.setHours(h, m, 0, 0);
    dueAt = d;
  }

  return { clean: text.replace(/\s{2,}/g, " ").trim(), quadrant, dueAt };
}
