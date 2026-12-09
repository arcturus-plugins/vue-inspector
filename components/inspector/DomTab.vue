<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { Check, Code2, Component, Copy, Crosshair, MousePointerClick, Terminal } from "lucide-vue-next";
import { toast } from "vue-sonner";
import type { ComponentDetails } from "@lib/types";
import { transport } from "@panel/transport";
import { reveal } from "@composables/useInspector";
import Button from "@ui/button/Button.vue";

const props = defineProps<{ details: ComponentDetails }>();

const HTML_LIMIT = 12000;

const html = ref("");
const total = ref(0);
const htmlError = ref("");
const loading = ref(false);
const copied = ref("");

/** Components such as BaseTransition, KeepAlive or fragment roots never own an element. */
const hasElement = computed(() => !!props.details.selector);

async function loadHtml() {
  if (!hasElement.value) {
    html.value = "";
    total.value = 0;
    htmlError.value = "";
    return;
  }
  loading.value = true;
  htmlError.value = "";
  try {
    const selector = JSON.stringify(props.details.selector || "");
    const result = await transport.evalInPage<{ html: string; total: number } | null>(
      `(() => { const el = document.querySelector(${selector}); if (!el) return null; const full = el.outerHTML || ""; return { html: full.slice(0, ${HTML_LIMIT}), total: full.length }; })()`,
    );
    html.value = result?.html || "";
    total.value = result?.total || 0;
  } catch (error) {
    htmlError.value = (error as Error).message;
  } finally {
    loading.value = false;
  }
}

/** One element per line with indentation — a raw outerHTML is unreadable in a panel. */
const pretty = computed(() => {
  if (!html.value) return "";
  const lines = html.value.replace(/></g, ">\n<").split("\n");
  let depth = 0;
  return lines
    .map((line) => {
      const closing = /^<\//.test(line);
      if (closing) depth = Math.max(0, depth - 1);
      const out = `${"  ".repeat(depth)}${line}`;
      const opens = /^<[a-zA-Z][^>]*[^/]>$/.test(line);
      if (opens && !/^<(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)\b/i.test(line)) depth += 1;
      return out;
    })
    .join("\n");
});

const truncated = computed(() => total.value > html.value.length);

/* A subtle fade tells the eye "there is more below" — a bare cut-off line looks broken. */
const scroller = ref<HTMLElement | null>(null);
const atBottom = ref(false);

function onScroll() {
  const el = scroller.value;
  if (!el) return;
  atBottom.value = el.scrollTop + el.clientHeight >= el.scrollHeight - 24;
}

const hasMore = computed(() => !!pretty.value && (truncated.value || !atBottom.value));

watch(pretty, async () => {
  atBottom.value = false;
  await nextTick();
  const el = scroller.value;
  if (el) atBottom.value = el.scrollHeight <= el.clientHeight + 24;
});

/** Copies the whole element, even when the viewer only renders the first chunk. */
async function copyFullHtml() {
  if (!hasElement.value) {
    toast.error("This component has no element of its own to copy.");
    return;
  }
  try {
    const selector = JSON.stringify(props.details.selector);
    const full = await transport.evalInPage<string | null>(
      `(() => { const el = document.querySelector(${selector}); return el ? el.outerHTML : null; })()`,
    );
    if (!full) throw new Error("Element is not attached to the document.");
    await copy(full, "HTML");
  } catch (error) {
    toast.error((error as Error).message);
  }
}

watch(() => props.details.selector, loadHtml, { immediate: true });

/**
 * A ready-to-paste `document.querySelector(…)` call: drop it in the page console
 * and you get the element back, so its attrs/props can be read in JS directly.
 */
const jsSnippet = computed(() => {
  if (!props.details.selector) return "";
  return `document.querySelector(${JSON.stringify(props.details.selector)})`;
});

async function copyJs() {
  if (!jsSnippet.value) {
    toast.error("This component has no element of its own to query.");
    return;
  }
  await copy(jsSnippet.value, "JS");
}

/** The component instance itself, via the console API the page runtime exposes. */
const vueSnippet = computed(() => `window.__vueInspector.component(${props.details.uid})`);

async function copyVue() {
  // The handle lives in the page's main world, so it is absent on tabs that were
  // opened before the extension was installed or reloaded.
  let ready = true;
  try {
    ready = await transport.evalInPage<boolean>("typeof window.__vueInspector === 'object' && !!window.__vueInspector");
  } catch {
    ready = true; // Cannot ask the page — copy anyway rather than block the user.
  }
  if (!ready) {
    toast.error("Console handle is missing on this tab — reload the page once, then try again.", { duration: 4000 });
    return;
  }
  await copy(vueSnippet.value, "Vue");
}

async function copy(text: string, label: string) {
  await navigator.clipboard?.writeText(text);
  copied.value = label;
  toast.success(`${label} copied`, { duration: 1200 });
  window.setTimeout(() => (copied.value = ""), 1200);
}

async function inspectInElements() {
  if (!hasElement.value) {
    toast.error("This component has no element of its own to inspect.");
    return;
  }
  try {
    await transport.evalInPage(`inspect(document.querySelector(${JSON.stringify(props.details.selector)}))`);
  } catch (error) {
    toast.error((error as Error).message);
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="shrink-0 border-b border-outline-variant bg-surface-low px-3 py-2">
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

    <div class="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-outline-variant px-3 py-1.5">
      <Button variant="secondary" size="xs" :disabled="!hasElement" @click="reveal(details.uid)"><Crosshair class="h-3 w-3" /> Reveal in page</Button>
      <Button variant="secondary" size="xs" :disabled="!hasElement" @click="inspectInElements"><MousePointerClick class="h-3 w-3" /> Inspect in Elements</Button>
      <Button variant="ghost" size="xs" :disabled="!hasElement" @click="loadHtml"><Code2 class="h-3 w-3" /> Reload HTML</Button>
      <Button variant="ghost" size="xs" :disabled="!hasElement" @click="copyFullHtml">
        <Check v-if="copied === 'HTML'" class="h-3 w-3 text-success" />
        <Copy v-else class="h-3 w-3" />
        Copy HTML
      </Button>
    <Button variant="ghost" size="xs" :disabled="!hasElement" @click="copyJs" :title="jsSnippet || 'No element to query'">
        <Check v-if="copied === 'JS'" class="h-3 w-3 text-success" />
        <Terminal v-else class="h-3 w-3" />
        Copy JS
      </Button>
      <Button variant="ghost" size="xs" @click="copyVue" :title="vueSnippet">
        <Check v-if="copied === 'Vue'" class="h-3 w-3 text-success" />
        <Component v-else class="h-3 w-3" />
        Copy Vue
      </Button>
    </div>

    <div class="relative min-h-0 flex-1">
      <div ref="scroller" class="h-full overflow-auto" @scroll="onScroll">
        <pre v-if="pretty" class="whitespace-pre-wrap break-words p-3 pb-6 font-mono text-[11px] leading-[17px] text-muted">{{ pretty }}</pre>
        <div v-else-if="!hasElement" class="flex flex-col gap-1 p-3 font-mono text-[11px] text-muted">
          <span class="text-on-surface">{{ details.name }} does not render an element of its own.</span>
          <span class="text-muted">Built-in and structural components (Transition, KeepAlive, Suspense, fragment roots) pass their children straight through, so there is no HTML to show here. Pick one of its child components instead.</span>
        </div>
        <div v-else class="p-3 font-mono text-[11px] text-muted">
          {{ loading ? "Reading element…" : htmlError || "Element is not attached to the document." }}
        </div>
        <div v-if="truncated" class="border-t border-outline-variant bg-surface-low px-3 py-1.5 font-mono text-[10px] text-warning">
          showing first {{ HTML_LIMIT.toLocaleString() }} of {{ total.toLocaleString() }} characters · Copy HTML copies everything
        </div>
      </div>
      <div v-if="hasMore" class="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-linear-to-t from-surface to-transparent" />
    </div>
  </div>
</template>