import { defineConfig } from "vite";

// Tauri dev server cần cổng cố định; clearScreen=false để thấy lỗi Rust.
export default defineConfig({
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: "0.0.0.0",
    // Không theo dõi src-tauri: cargo ghi file liên tục vào target/ và Windows khoá chúng (lỗi EBUSY làm Vite sập).
    watch: { ignored: ["**/src-tauri/**"] },
  },
  build: { target: "es2021", outDir: "dist" },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
