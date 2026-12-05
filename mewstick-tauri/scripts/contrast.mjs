// Kiểm tra độ tương phản WCAG của các cặp màu chính trong src/style.css. Chạy: npm run contrast
import { readFileSync } from "node:fs";
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const block = (sel) => Object.fromEntries([...css.split(sel)[1].split("}")[0].matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
const light = block(":root {"), dark = { ...light, ...block(':root[data-theme="dark"] {') };
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const mix = (a, b, pa) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * pa + parseInt(b.slice(i, i + 2), 16) * (1 - pa)).toString(16).padStart(2, "0")).join("");
// [tên, màu chữ, màu nền, ngưỡng]
const pairs = (t) => [
  ["chữ / nền", t.text, t.bg, 4.5], ["chữ / thẻ", t.text, t.surface, 4.5], ["chữ phụ / thẻ", t.muted, t.surface, 4.5],
  ["chữ phụ / nền", t.muted, t.bg, 4.5], ["accent / thẻ", t.accent, t.surface, 4.5], ["chữ trên accent", t["on-accent"], t.accent, 4.5],
  ["menu thường", t.muted, t["nav-bg"], 4.5], ["menu chọn", t["nav-sel-text"], t["nav-sel"], 4.5], ["accent / nav", t.accent, t["nav-bg"], 3],
  ["chữ trên group", t["on-group"], t["group-bg"], 4.5], ["chữ trên group (cuối dải)", t["on-group"], t["group-bg2"], 4.5],
  ...[1, 2, 3, 4].map((i) => [`chữ / task ưu tiên ${i}`, t.text, mix(t[`p${i}`], t.surface, .11), 4.5]),
  ...[1, 2, 3, 4].map((i) => [`thanh ưu tiên ${i} / thẻ`, t[`p${i}`], t.surface, 3]),
  ["danger / thẻ", t.danger, t.surface, 4.5],
];
// Màu group do người dùng chọn (khớp openHue trong ui/app.ts): chữ trắng trên hsl(h 52% 33%) → hsl(h 48% 35%)
const hsl = (h, s, l) => { s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return "#" + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join(""); };
let bad = 0;
const RAINBOW = [224, 275, 345, 25, 48, 140, 190]; // khớp RAINBOW trong ui/app.ts
for (const [name, t, sat, l] of [["sáng", light, 72, 94], ["tối", dark, 36, 21]]) for (const [k, h] of RAINBOW.entries()) {
  const r = ratio(t.text, hsl(h, sat, name === "tối" ? 18 + k * 1.7 : l)); const ok = r >= 4.5; if (!ok) bad++; console.log(`${ok ? "OK  " : "LOW "} ${r.toFixed(2).padStart(5)} (>=4.5)  chữ / dòng cầu vồng hue ${h} (${name})`);
}
for (const h of [224, 190, 150, 38, 345, 265, 210]) for (const [s2, l2] of [[52, 33], [48, 35]]) {
  const r = ratio("#ffffff", hsl(h, s2, l2)); const ok = r >= 4.5; if (!ok) bad++; console.log(`${ok ? "OK  " : "LOW "} ${r.toFixed(2).padStart(5)} (>=4.5)  chữ trắng / group hue ${h} (${s2}%,${l2}%)`);
}
for (const [name, t] of [["SÁNG", light], ["TỐI", dark]]) {
  console.log(`\n== ${name} ==`);
  for (const [n, fg, bg, min] of pairs(t)) { const r = ratio(fg, bg); const ok = r >= min; if (!ok) bad++; console.log(`${ok ? "OK  " : "LOW "} ${r.toFixed(2).padStart(5)} (>=${min})  ${n}`); }
}
console.log(bad ? `\n${bad} cặp chưa đạt` : "\nTất cả đạt"); process.exit(bad ? 1 : 0);
