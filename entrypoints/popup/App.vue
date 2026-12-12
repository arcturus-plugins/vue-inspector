<script setup lang="ts">
import { onMounted, ref } from "vue";
import { Toaster } from "vue-sonner";
import { browser } from "wxt/browser";
import { ExternalLink, Loader2 } from "lucide-vue-next";
import Button from "@ui/button/Button.vue";
import { transport } from "@panel/transport";
import { applyTheme, initTheme, theme } from "@composables/useInspector";
import type { AppInfo } from "@lib/types";

const loading = ref(true);
const apps = ref<AppInfo[]>([]);
const vue = ref({ detected: false, version: "", vue2: false });
const page = ref({ url: "", title: "" });
const version = browser.runtime.getManifest().version;

/**
 * Firefox has no `devtools.panels.create`, so its DevTools sidebar can never host
 * the inspector — the panel is opened as its own window instead, pre-bound to the
 * active tab. Chrome keeps using the DevTools tab; the button still works there.
 */
async function openInspector() {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    const url = `${browser.runtime.getURL("/panel.html")}${tab?.id ? `?tabId=${tab.id}` : ""}`;
    await browser.windows.create({ url, type: "popup", width: 440, height: 780 });
    window.close();
  } catch {
    /* window creation refused — leave the popup open */
  }
}

async function load() {
  loading.value = true;
  try {
    const result = await transport.call<{ apps: AppInfo[]; vue: any; url: string; title: string }>("apps:list");
    apps.value = result.apps || [];
    vue.value = { detected: !!result.vue?.detected, version: result.vue?.version || "", vue2: !!result.vue?.vue2 };
    page.value = { url: result.url || "", title: result.title || "" };
  } catch {
    vue.value = { detected: false, version: "", vue2: false };
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  initTheme();
  applyTheme();
  await load();
});
</script>

<template>
  <div class="flex flex-col bg-surface text-on-surface">
    <header class="flex items-center justify-between border-b border-outline-variant px-3 py-2">
      <div class="flex items-center gap-2">
        <span class="flex h-5 w-5 items-center justify-center rounded-sm bg-[#42b883]/15">
          <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="#42b883" stroke-width="1.8" stroke-linejoin="round">
            <path d="M2 4h4l6 10 6-10h4L12 21Z" />
          </svg>
        </span>
        <span class="text-[12px] font-semibold">Vue Inspector</span>
        <span class="font-mono text-[10px] text-muted">{{ version }}</span>
      </div>
      <span class="flex items-center gap-1 text-[10px]" :class="vue.detected ? 'text-success' : 'text-muted'">
        <span class="h-1.5 w-1.5 rounded-full" :class="vue.detected ? 'bg-vue' : 'bg-muted'" />
        {{ vue.detected ? "Detected" : vue.vue2 ? "Vue 2" : "Idle" }}
      </span>
    </header>

    <div class="flex flex-col gap-2 p-3">
      <div v-if="loading" class="flex h-20 items-center justify-center gap-2 font-mono text-[11px] text-muted">
        <Loader2 class="h-3.5 w-3.5 animate-spin" /> Reading page…
      </div>

      <div v-else-if="apps.length" class="overflow-hidden rounded border border-outline-variant">
        <div class="flex items-center justify-between border-b border-outline-variant bg-surface-low px-2 py-1.5">
          <span class="truncate font-mono text-[11px] text-on-surface">{{ apps[0]?.name }}</span>
          <span class="font-mono text-[10px] text-muted num">v{{ apps[0]?.version || vue.version }}</span>
        </div>
        <div class="grid grid-cols-3 divide-x divide-outline-variant">
          <div class="px-2 py-1.5">
            <p class="font-mono text-[13px] leading-tight num">{{ apps[0]?.components ?? 0 }}</p>
            <p class="text-[10px] text-muted">components</p>
          </div>
          <div class="px-2 py-1.5">
            <p class="font-mono text-[13px] leading-tight">{{ apps[0]?.pinia ? "on" : "—" }}</p>
            <p class="text-[10px] text-muted">pinia</p>
          </div>
          <div class="px-2 py-1.5">
            <p class="font-mono text-[13px] leading-tight">{{ apps[0]?.router ? "on" : "—" }}</p>
            <p class="text-[10px] text-muted">router</p>
          </div>
        </div>
      </div>

      <div v-else class="rounded border border-outline-variant bg-surface-low px-2.5 py-2">
        <p class="text-[11px] font-medium">No Vue app detected</p>
        <p class="mt-0.5 text-[10px] text-muted">Reload the page after installing the extension, then reopen the panel.</p>
      </div>

      <p class="truncate font-mono text-[9px] text-muted/70" :title="page.url">{{ page.url || "about:blank" }}</p>

      <Button variant="primary" size="sm" class="mt-0.5 w-full justify-center" @click="openInspector">
        <ExternalLink class="h-3.5 w-3.5" /> Open Inspector
      </Button>
    </div>

    <Toaster position="bottom-center" :theme="theme" :duration="2000" :toast-options="{ style: { fontSize: '11px' } }" />
  </div>
</template>