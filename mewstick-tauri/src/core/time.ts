const p2 = (n: number) => String(n).padStart(2, "0");

/** ISO không múi giờ ("2026-12-05T08:30:00") — luôn hiểu là giờ địa phương. */
export function toLocalIso(d: Date): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
}
export function fromLocalIso(s: string): Date {
  return new Date(s.length === 19 ? s : s.replace(/Z$|[+-]\d\d:\d\d$/, "").slice(0, 19));
}
export const fmtTime = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const fmtDayMonth = (d: Date) => `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`;
export function fmtDue(d: Date, now: Date = new Date()): string {
  const same = d.toDateString() === now.toDateString();
  return same ? fmtTime(d) : `${fmtTime(d)} ${fmtDayMonth(d)}`;
}
export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
