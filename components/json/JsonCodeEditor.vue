<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { jsonTokenClass, jsonTokens } from "@lib/highlight";

/* A textarea can't render colours, so the highlighted JSON is painted by a
   <pre> underneath and the textarea sits on top with transparent text — only
   its caret stays visible. Both share padding, font size and line height so
   the caret lands exactly on the coloured glyphs. `wrap="off"` keeps a line
   per row, which lets the gutter count rows instead of measuring them. */

const model = defineModel<string>({ default: "" });
const emit = defineEmits<{ input: [] }>();

const area = ref<HTMLTextAreaElement | null>(null);
const pre = ref<HTMLPreElement | null>(null);
const gutter = ref<HTMLElement | null>(null);

const lineCount = computed(() => model.value.split("\n").length);
/* Long sections would turn the gutter into thousands of nodes; drop it then. */
const showGutter = computed(() => lineCount.value <= 300);

function escapeHtml(text: string): string {
  return text.replace(/[&<>]/g, (char) => (char === "&" ? "&amp;" : char === "<" ? "&lt;" : "&gt;"));
}

const html = computed(() =>
  jsonTokens(model.value)
    .map((token) => `<span class="${jsonTokenClass(token.kind)}">${escapeHtml(token.text)}</span>`)
    .join(""),
);

function syncScroll() {
  if (!area.value) return;
  if (pre.value) {
    pre.value.scrollTop = area.value.scrollTop;
    pre.value.scrollLeft = area.value.scrollLeft;
  }
  if (gutter.value) {
    gutter.value.scrollTop = area.value.scrollTop;
  }
}

function onInput(event: Event) {
  model.value = (event.target as HTMLTextAreaElement).value;
  emit("input");
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== "Tab") return;
  const el = area.value;
  if (!el) return;
  event.preventDefault();
  const start = el.selectionStart ?? 0;
  const end = el.selectionEnd ?? 0;
  model.value = `${model.value.slice(0, start)}  ${model.value.slice(end)}`;
  emit("input");
  requestAnimationFrame(() => {
    el.selectionStart = start + 2;
    el.selectionEnd = start + 2;
  });
}

onMounted(() => area.value?.focus());
</script>

<template>
  <div class="relative min-h-0 flex-1 overflow-hidden bg-surface">
    <div
      v-if="showGutter"
      ref="gutter"
      aria-hidden="true"
      class="pointer-events-none absolute inset-y-0 left-0 w-9 overflow-hidden border-r border-outline-variant/70 bg-surface-low/60 pt-2 text-right font-mono text-[10px] leading-[18px] text-muted/50"
    >
      <div v-for="line in lineCount" :key="line" class="pr-1.5">{{ line }}</div>
    </div>

    <pre
      ref="pre"
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 m-0 overflow-hidden py-2 pr-3 font-mono text-[12px] leading-[18px] whitespace-pre"
      :class="showGutter ? 'pl-11' : 'pl-3'"
      v-html="html"
    />

    <textarea
      ref="area"
      :value="model"
      spellcheck="false"
      wrap="off"
      aria-label="JSON source"
      class="absolute inset-0 h-full w-full resize-none overflow-auto bg-transparent py-2 pr-3 font-mono text-[12px] leading-[18px] whitespace-pre text-transparent outline-none"
      :class="showGutter ? 'pl-11' : 'pl-3'"
      :style="{ caretColor: 'var(--vi-on-surface)' }"
      @input="onInput"
      @scroll="syncScroll"
      @keydown="onKeydown"
    />
  </div>
</template>