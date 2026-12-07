/** Ngôn ngữ giao diện: "vi" | "en". L(vi, en) trả về chuỗi theo ngôn ngữ đang dùng (không cần file từ điển). */
export type Lang = "vi" | "en";
let current: Lang = "vi";
export const getLang = (): Lang => current;
export const setLang = (l: Lang): void => { current = l; if (typeof document !== "undefined") document.documentElement.lang = l; };
export const L = (vi: string, en: string): string => (current === "vi" ? vi : en);
/** Ngôn ngữ ban đầu theo hệ thống (lần chạy đầu). */
export const detectLang = (): Lang => (/^vi\b/i.test(navigator.language) ? "vi" : "en");
