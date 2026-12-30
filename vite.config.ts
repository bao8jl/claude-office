import { defineConfig } from "vite";
export default defineConfig({ cacheDir: process.env.VITE_CACHE ?? ".tools/vite", base: "./", clearScreen: false, server: { strictPort: true, port: 5199, watch: { ignored: ["**/.tools/**", "**/src-tauri/**", "**/shots/**", "**/dist/**", "**/giong-noi/**"] } }, build: { target: "chrome120", assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 } });
