// Tự nâng số minor (x.y.z -> x.(y+1).0) trước khi build bộ cài, đồng bộ ở mọi nơi giữ số phiên bản.
// Chạy trong `npm run release`. Build không nâng (CI, thử nhanh): `npm run release:nobump`.
// Sau khi build xong, nhớ commit các file đã đổi số phiên bản.
import { readFileSync, writeFileSync } from "node:fs";

const edit = (file, fn) => { const a = readFileSync(file, "utf8"); const b = fn(a); if (a !== b) writeFileSync(file, b); return a !== b; };

const conf = "src-tauri/tauri.conf.json";
const cur = /"version":\s*"(\d+)\.(\d+)\.(\d+)[^"]*"/.exec(readFileSync(conf, "utf8"));
if (!cur) { console.error("Không đọc được version trong tauri.conf.json"); process.exit(1); }
const next = `${cur[1]}.${+cur[2] + 1}.0`;
const prev = `${cur[1]}.${cur[2]}.${cur[3]}`;

edit(conf, (s) => s.replace(/("version":\s*")[^"]+(")/, `$1${next}$2`));
edit("package.json", (s) => s.replace(/("version":\s*")[^"]+(")/, `$1${next}$2`));
edit("package-lock.json", (s) => s
  .replace(/^(\{\s*"name":\s*"[^"]+",\s*"version":\s*")[^"]+(")/, `$1${next}$2`)
  .replace(/("packages":\s*\{\s*"":\s*\{\s*"name":\s*"[^"]+",\s*"version":\s*")[^"]+(")/, `$1${next}$2`));
edit("src-tauri/Cargo.toml", (s) => s.replace(/(\[package\][^[]*?\nversion\s*=\s*")[^"]+(")/, `$1${next}$2`));
edit("src-tauri/Cargo.lock", (s) => s.replace(/(name = "mewstick"\nversion = ")[^"]+(")/, `$1${next}$2`));

console.log(`Phiên bản: ${prev} -> ${next}`);
