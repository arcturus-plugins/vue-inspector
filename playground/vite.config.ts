import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      "@lib": fileURLToPath(new URL("../lib", import.meta.url)),
      "@ui": fileURLToPath(new URL("../components/ui", import.meta.url)),
      "@components": fileURLToPath(new URL("../components", import.meta.url)),
      "@composables": fileURLToPath(new URL("../composables", import.meta.url)),
      "@page": fileURLToPath(new URL("../lib/page", import.meta.url)),
      "@panel": fileURLToPath(new URL("../lib/panel", import.meta.url)),
      "@assets": fileURLToPath(new URL("../assets", import.meta.url)),
      "@": root,
      "wxt/browser": fileURLToPath(new URL("./src/browser-stub.ts", import.meta.url)),
    },
  },
  server: {
    port: 5199,
    strictPort: true,
  },
});
