<script setup lang="ts">
import { computed } from "vue";
import { Crosshair, RefreshCw, RotateCw, TriangleAlert } from "lucide-vue-next";
import Button from "@ui/button/Button.vue";
import { transport } from "@panel/transport";
import { pickerActive, refreshApps, refreshTree, startPicker, stopPicker, errorMessage } from "@composables/useInspector";

const props = withDefaults(defineProps<{ kind?: "no-vue" | "offline" | "vue2" }>(), { kind: "no-vue" });

const title = computed(() =>
  props.kind === "offline" ? "Inspector bridge offline" : props.kind === "vue2" ? "Vue 2 runtime" : "Vue not detected",
);

const description = computed(() => {
  if (props.kind === "offline") return errorMessage.value || "The content script is not available on this page.";
  if (props.kind === "vue2") return "This page runs Vue 2. The inspector targets the Vue 3 runtime API.";
  return "No Vue 3 application is mounted on this page yet.";
});

const causes = computed(() => {
  if (props.kind === "offline") {
    return ["The page was open before the extension was installed or updated.", "The URL is a browser page where content scripts cannot run.", "The tab was discarded and needs to be reloaded."];
  }
  if (props.kind === "vue2") {
    return ["Vue 2 exposes a different instance model (__vue__).", "Use the official Vue Devtools for Vue 2 applications."];
  }
  return [
    "The extension was installed after this page loaded — reload the page.",
    "The page is not a Vue application, or it never mounted.",
    "The app mounts inside a sandboxed iframe that content scripts cannot reach.",
  ];
});

async function redetect() {
  await refreshApps();
  await refreshTree();
}

async function reloadPage() {
  try {
    await transport.evalInPage("location.reload()");
  } catch {
    /* ignore */
  }
}

async function togglePicker() {
  if (pickerActive.value) await stopPicker();
  else await startPicker();
}
</script>

<template>
  <div class="flex flex-1 flex-col items-center justify-center gap-4 p-8">
    <div class="flex h-11 w-11 items-center justify-center rounded-md border border-outline-variant bg-container">
      <TriangleAlert class="h-5 w-5 text-warning" />
    </div>

    <div class="max-w-md text-center">
      <h2 class="text-[15px] font-semibold tracking-[-0.2px]">{{ title }}</h2>
      <p class="mt-1 font-mono text-[11px] text-muted">{{ description }}</p>
    </div>

    <ul class="w-full max-w-md space-y-1.5 rounded border border-outline-variant bg-surface-low p-3">
      <li v-for="cause in causes" :key="cause" class="flex gap-2 text-[11px] text-muted">
        <span class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-outline" />
        <span>{{ cause }}</span>
      </li>
    </ul>

    <div class="flex flex-wrap items-center justify-center gap-1.5">
      <Button variant="primary" size="sm" @click="redetect"><RefreshCw class="h-3.5 w-3.5" /> Re-detect Vue</Button>
      <Button variant="secondary" size="sm" @click="togglePicker"><Crosshair class="h-3.5 w-3.5" /> Inspect element</Button>
      <Button v-if="kind === 'offline'" variant="ghost" size="sm" @click="reloadPage"><RotateCw class="h-3.5 w-3.5" /> Reload page</Button>
    </div>

    <p class="font-mono text-[10px] text-muted/70">Shortcut: Ctrl+Shift+C · Esc cancels the picker</p>
  </div>
</template>