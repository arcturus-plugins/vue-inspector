<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { Braces, Check, Code2, Component, Copy, Crosshair, MousePointerClick, Terminal } from "lucide-vue-next";
import { toast } from "vue-sonner";
import type { ComponentDetails } from "@lib/types";
import { transport } from "@panel/transport";
import { buildConsoleSnippet } from "@panel/consoleSnippet";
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

/**
 * `inspect()` is a DevTools-only helper. A stand-alone panel — the only form
 * Firefox can open, since it has no `devtools.panels.create` — cannot call it,
 * so the button is not offered there instead of failing on click.
 */
const canInspect = transport.devtools;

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
    // Served by the page runtime rather than `devtools.inspectedWindow.eval`: the
    // DevTools API only exists in a DevTools panel, and Firefox has none.
    const result = await transport.call<{ html: string; total: number } | null>("dom:html", {
      selector: props.details.selector,
      limit: HTML_LIMIT,
    });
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

/* ------------------------------ highlighting ------------------------------- */

/*
 * A 12k-character dump in one grey colour is unreadable, and a full highlighter
 * (shiki/prism) is a dependency this extension does not want. The tokenizer below
 * only needs to know about comments, tag names, attribute names and quoted
 * values — everything else stays body text. Every page-supplied string is escaped
 * before it reaches the v-html sink, so the only markup in the output is ours.
 */
const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };

function escapeHtml(value: string): string {
  return value.replace(/[&<>]/g, (char) => ESCAPES[char]!);
}

function pushTag(source: string, push: (text: string, cls?: string) => void) {
  const parts = /^(<\/?)([\w:-]*)([\s\S]*?)(\/?>)$/.exec(source);
  if (!parts) {
    push(source);
    return;
  }
  push(parts[1]!, "text-muted");
  if (parts[2]) push(parts[2]!, "text-syntax-tag");
  const attrs = parts[3]!;
  const attr = /([^\s=/]+)(=)("[^"]*"|'[^']*'|[^\s>]+)?/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = attr.exec(attrs))) {
    push(attrs.slice(cursor, match.index));
    push(match[1]!, "text-syntax-attr");
    push(match[2]!, "text-muted");
    if (match[3]) push(match[3], "text-syntax-string");
    cursor = match.index + match[0].length;
  }
  push(attrs.slice(cursor));
  push(parts[4]!, "text-muted");
}

/** End of a tag, ignoring `>` inside quoted attribute values (`title="a > b"`). */
function tagEnd(source: string, start: number): number {
  let quote = "";
  for (let index = start + 1; index < source.length; index++) {
    const char = source[index]!;
    if (quote) {
      if (char === quote) quote = "";
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === ">") return index + 1;
  }
  return source.length;
}

const highlighted = computed(() => {
  const source = pretty.value;
  if (!source) return "";
  const out: string[] = [];
  const push = (text: string, cls?: string) => {
    if (!text) return;
    out.push(cls ? `<span class="${cls}">${escapeHtml(text)}</span>` : escapeHtml(text));
  };
  let index = 0;
  while (index < source.length) {
    if (source.startsWith("<!--", index)) {
      const end = source.indexOf("-->", index);
      const stop = end === -1 ? source.length : end + 3;
      push(source.slice(index, stop), "text-muted italic");
      index = stop;
      continue;
    }
    // Only `<name`, `</name`, `<!` start a tag; a bare `<` in text stays text.
    if (source[index] === "<" && /[A-Za-z!/]/.test(source[index + 1] ?? "")) {
      const stop = tagEnd(source, index);
      pushTag(source.slice(index, stop), push);
      index = stop;
      continue;
    }
    // Text runs to the next *valid* tag start; a stray `<` stays text and must not
    // stall the cursor (scanning from `index` would return itself and loop forever).
    let next = source.indexOf("<", index);
    while (next !== -1 && !/[A-Za-z!/]/.test(source[next + 1] ?? "")) {
      next = source.indexOf("<", next + 1);
    }
    const stop = next === -1 ? source.length : next;
    push(source.slice(index, stop));
    index = stop;
  }
  return out.join("");
});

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
    const result = await transport.call<{ html: string; total: number } | null>("dom:html", {
      selector: props.details.selector,
      limit: 2_000_000,
    });
    const full = result?.total ? result.html : null;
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

/**
 * Handle-based snippet: returns the instance the extension already indexed.
 * Only works on pages where the extension is installed and the page was
 * reloaded after installation.
 */
const vueSnippet = computed(() => `window.__vueInspector.component(${props.details.uid})`);

async function copyVue() {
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

/**
 * A self-contained IIFE that resolves the instance straight from the DOM, so it
 * works in a plain DevTools console on machines without the extension installed.
 * Returns a handle: `{ state, props, get, set, forceUpdate, instance }`.
 */
const consoleSnippet = computed(() =>
  props.details.selector ? buildConsoleSnippet(props.details.selector) : "",
);

async function copyConsole() {
  if (!consoleSnippet.value) {
    toast.error("This component has no element of its own to query.");
    return;
  }
  await copy(consoleSnippet.value, "Console");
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
      <Button v-if="canInspect" variant="secondary" size="xs" :disabled="!hasElement" @click="inspectInElements"><MousePointerClick class="h-3 w-3" /> Inspect in Elements</Button>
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
      <Button variant="ghost" size="xs" :disabled="!hasElement" @click="copyConsole" title="Self-contained snippet: paste into any DevTools console, no extension needed (falls back to the Elements-panel selection $0)">
        <Check v-if="copied === 'Console'" class="h-3 w-3 text-success" />
        <Braces v-else class="h-3 w-3" />
        Copy console
      </Button>
    </div>

    <div class="relative min-h-0 flex-1">
      <div ref="scroller" class="h-full overflow-auto" @scroll="onScroll">
        <pre
          v-if="pretty"
          class="whitespace-pre-wrap break-words p-3 pb-6 font-mono text-[11px] leading-[17px] text-on-surface"
          v-html="highlighted"
        ></pre>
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