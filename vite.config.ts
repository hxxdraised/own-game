import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import svgr from "vite-plugin-svgr";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), svgr()],
  base: "./",
  resolve: {
    alias: {
      "@/public": "/public",
      "@": "/src",
    },
  },
  server: {
    // Доступ из локальной сети — чтобы QR-код работал и в dev-режиме
    host: true,
    strictPort: true,
    // API и WebSocket проксируются на игровой сервер
    proxy: {
      "/api": "http://localhost:8080",
      "/ws": { target: "http://localhost:8080", ws: true },
    },
  },
});
