import { defineConfig } from "wxt";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  modules: ["@wxt-dev/module-vue"],
  srcDir: ".",
  outDir: ".output",
  manifestVersion: 3,
  imports: false,
  alias: {
    "@lib": "lib",
    "@ui": "components/ui",
    "@components": "components",
    "@composables": "composables",
    "@page": "lib/page",
    "@panel": "lib/panel",
    "@assets": "assets",
    "@": ".",
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: ({ browser }) => {
    const isFirefox = browser === "firefox";
    return {
      name: "Vue Inspector",
      description: "Fast Vue 3 inspector: component tree, live state editing, provide/inject, Pinia and Vue Router.",
      version: "1.0.0",
      author: "ARCTURUS",
      permissions: ["storage"],
      host_permissions: ["<all_urls>"],
      devtools_page: "devtools.html",
      ...(isFirefox
        ? {
            browser_specific_settings: {
              gecko: {
                id: "vue-inspector@arcturus",
                strict_min_version: "128.0",
                data_collection_permissions: {
                  required: ["none"],
                },
              },
            },
          }
        : {
            minimum_chrome_version: "111",
          }),
      content_security_policy: {
        extension_pages: "script-src 'self'; object-src 'self'",
      },
      web_accessible_resources: [
        {
          resources: ["icons/*", "fonts/*"],
          matches: ["<all_urls>"],
        },
      ],
      icons: {
        16: "icons/icon16.png",
        32: "icons/icon32.png",
        48: "icons/icon48.png",
        128: "icons/icon128.png",
      },
      action: {
        default_title: "Vue Inspector",
        default_icon: {
          16: "icons/icon16.png",
          32: "icons/icon32.png",
          48: "icons/icon48.png",
        },
      },
    };
  },
});