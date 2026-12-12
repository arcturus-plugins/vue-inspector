<script setup lang="ts">
import { computed } from "vue";
import { Crosshair, RefreshCw, RotateCw, TriangleAlert } from "lucide-vue-next";
import Button from "@ui/button/Button.vue";
import Reveal from "@ui/motion/Reveal.vue";
import { transport } from "@panel/transport";
import { pickerActive, refreshApps, refreshTree, startPicker, stopPicker, errorMessage } from "@composables/useInspector";

const props = withDefaults(defineProps<{ kind?: "no-vue" | "offline" }>(), { kind: "no-vue" });

const title = computed(() => (props.kind === "offline" ? "Inspector bridge offline" : "Vue not detected"));

const description = computed(() => {
  if (props.kind === "offline") return errorMessage.value || "The content script is not available on this page.";
  return "No Vue application is mounted on this page yet.";
});

const causes = computed(() => {
  if (props.kind === "offline") {
    return ["The page was open before the extension was installed or updated.", "The URL is a browser page where content scripts cannot run.", "The tab was discarded and needs to be reloaded."];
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
  // RPC instead of `inspectedWindow.eval`: works in a stand-alone panel too, where
  // the reply is lost to the unload — hence no await on the result.
  try {
    if (transport.devtools) await transport.evalInPage("location.reload()");
    else void transport.call("page:reload", undefined, 2000).catch(() => undefined);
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
    <div class="anim-float flex h-11 w-11 items-center justify-center rounded-md border border-outline-variant bg-container">
      <TriangleAlert class="h-5 w-5 text-warning" />
    </div>

    <div class="anim-fade-in max-w-md text-center">
      <h2 class="text-[15px] font-semibold tracking-[-0.2px]">{{ title }}</h2>
      <p class="mt-1 font-mono text-[11px] text-muted">{{ description }}</p>
    </div>

    <ul class="w-full max-w-md space-y-1.5 rounded border border-outline-variant bg-surface-low p-3">
      <Reveal v-for="(cause, index) in causes" :key="cause" :index="index" :step="0.05">
        <li class="flex gap-2 text-[11px] text-muted">
          <span class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-outline" />
          <span>{{ cause }}</span>
        </li>
      </Reveal>
    </ul>

    <div class="anim-fade-in flex flex-wrap items-center justify-center gap-1.5">
      <Button variant="primary" size="sm" @click="redetect"><RefreshCw class="h-3.5 w-3.5" /> Re-detect Vue</Button>
      <Button variant="secondary" size="sm" @click="togglePicker"><Crosshair class="h-3.5 w-3.5" /> Inspect element</Button>
      <Button v-if="kind === 'offline'" variant="ghost" size="sm" @click="reloadPage"><RotateCw class="h-3.5 w-3.5" /> Reload page</Button>
    </div>

    <p class="font-mono text-[10px] text-muted/70">Shortcut: Ctrl+Shift+C · Esc cancels the picker</p>
  </div>
</template>