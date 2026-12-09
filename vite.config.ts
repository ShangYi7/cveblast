import { defineConfig } from "vite";
export default defineConfig({
  server: { host: "127.0.0.1", port: 8787, strictPort: true },
  worker: { format: "es" },
  build: {
    target: "esnext",
    rollupOptions: { input: { app: "index.html", engine: "engine.html" } },
  },
});
