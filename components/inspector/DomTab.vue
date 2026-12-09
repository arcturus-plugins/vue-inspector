<script setup lang="ts">
import { ref, watch } from "vue";
import { Check, Code2, Copy, Crosshair, MousePointerClick } from "lucide-vue-next";
import { toast } from "vue-sonner";
import type { ComponentDetails } from "@lib/types";
import { transport } from "@panel/transport";
import { reveal } from "@composables/useInspector";
import Button from "@ui/button/Button.vue";

const props = defineProps<{ details: ComponentDetails }>();

const html = ref("");
const htmlError = ref("");
const loading = ref(false);
const copied = ref("");

async function loadHtml() {
  loading.value = true;
  htmlError.value = "";
  try {
    const selector = JSON.stringify(props.details.selector || "");
    html.value = await transport.evalInPage<string>(
      `(() => { const el = document.querySelector(${selector}); if (!el) return ""; return el.outerHTML.slice(0, 6000); })()`,
    );
  } catch (error) {
    htmlError.value = (error as Error).message;
  } finally {
    loading.value = false;
  }
}

watch(() => props.details.selector, loadHtml, { immediate: true });

async function copy(text: string, label: string) {
  await navigator.clipboard?.writeText(text);
  copied.value = label;
  toast.success(`${label} copied`, { duration: 1200 });
  window.setTimeout(() => (copied.value = ""), 1200);
}

async function inspectInElements() {
  try {
    await transport.evalInPage(`inspect(document.querySelector(${JSON.stringify(props.details.selector)}))`);
  } catch (error) {
    toast.error((error as Error).message);
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-y-auto">
    <div class="border-b border-outline-variant bg-surface-low px-3 py-2">
      <div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
        <span class="text-muted">element</span>
        <span class="rounded-sm border border-outline-variant bg-surface px-1.5 py-0.5 text-on-surface">&lt;{{ details.tag || "unknown" }}&gt;</span>
        <span class="text-muted">selector</span>
        <code class="max-w-[280px] truncate rounded-sm border border-outline-variant bg-surface px-1.5 py-0.5 text-syntax-string">{{ details.selector || "—" }}</code>
        <button class="flex h-5 w-5 items-center justify-center rounded-sm text-muted hover:bg-container hover:text-on-surface" title="Copy selector" @click="copy(details.selector, 'Selector')">
          <Copy class="h-3 w-3" />
        </button>
      </div>
      <div class="mt-1 truncate font-mono text-[10px] text-muted">{{ details.classes || "no classes" }}</div>
    </div>

    <div class="flex flex-wrap items-center gap-1.5 border-b border-outline-variant px-3 py-1.5">
      <Button variant="secondary" size="xs" @click="reveal(details.uid)"><Crosshair class="h-3 w-3" /> Reveal in page</Button>
      <Button variant="secondary" size="xs" @click="inspectInElements"><MousePointerClick class="h-3 w-3" /> Inspect in Elements</Button>
      <Button variant="ghost" size="xs" @click="loadHtml"><Code2 class="h-3 w-3" /> Reload HTML</Button>
      <Button variant="ghost" size="xs" @click="copy(html, 'HTML')">
        <Check v-if="copied === 'HTML'" class="h-3 w-3 text-success" />
        <Copy v-else class="h-3 w-3" />
        Copy HTML
      </Button>
    </div>

    <div class="min-h-0 flex-1 overflow-auto">
      <pre v-if="html" class="whitespace-pre-wrap break-all p-3 font-mono text-[11px] leading-[17px] text-muted">{{ html }}</pre>
      <div v-else class="p-3 font-mono text-[11px] text-muted">
        {{ loading ? "Reading element…" : htmlError || "Element is not attached to the document." }}
      </div>
    </div>
  </div>
</template>