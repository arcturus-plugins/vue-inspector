<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { Braces, ChevronRight, Trash2 } from "lucide-vue-next";
import { AnimatePresence, motion } from "motion-v";
import { cx, jsonStringify, previewOf, safeParseJson } from "@lib/utils";
import { collapse } from "@lib/motion";
import type { ValueKind } from "@lib/types";

const props = withDefaults(
  defineProps<{
    label: string;
    value: unknown;
    kind: ValueKind;
    path: Array<string | number>;
    depth?: number;
    typeLabel?: string;
    editable?: boolean;
    source?: string;
    rx?: string;
    preview?: string;
    allowRemove?: boolean;
    defaultExpanded?: boolean;
  }>(),
  { depth: 0, typeLabel: "", editable: false, source: "", rx: "", preview: "", allowRemove: false, defaultExpanded: false },
);

const emit = defineEmits<{
  commit: [path: Array<string | number>, value: unknown, remove: boolean];
  json: [path: Array<string | number>, value: unknown];
}>();

const editing = ref(false);
const draft = ref("");
const input = ref<HTMLInputElement | null>(null);

const tagged = computed(() => {
  const value = props.value as any;
  if (!value || typeof value !== "object") return "";
  return typeof value.__type === "string" ? value.__type : "";
});

/** DOM nodes print as `<ul>`; components as `<Name>` but still expand to their data. */
const isNode = computed(() => tagged.value === "Node");
const isComponent = computed(() => tagged.value === "Component");

const componentChildren = computed<Record<string, unknown>>(() => (isComponent.value ? ((props.value as any).children || {}) : {}));

const container = computed(() => {
  if (isNode.value) return false;
  if (isComponent.value) return Object.keys(componentChildren.value).length > 0;
  // A Ref wrapping `undefined` keeps kind "object" but serializes to undefined.
  // Treat null/undefined as a leaf so Object.keys/.map never run on it.
  if (props.value == null) return false;
  return ["object", "array"].includes(props.kind);
});

const expanded = ref(props.defaultExpanded || (props.depth === 0 && props.kind !== "function" && tagged.value !== "Component" && tagged.value !== "Node"));

/** Functions arrive as `{ __type: "Function", name, src }` so we can show `ƒ name()` and the source. */
const isFunction = computed(() => props.kind === "function" && !!props.value && typeof props.value === "object");
const fnName = computed(() => (isFunction.value ? String((props.value as any).name || "anonymous") : ""));
const fnSrc = computed(() => {
  if (!isFunction.value) return "";
  const raw = String((props.value as any).src || "");
  // Dedent so the body lines up under the signature instead of keeping the
  // source file's indentation.
  const lines = raw.split("\n");
  const rest = lines.slice(1);
  const indents = rest.filter((line) => line.trim()).map((line) => line.match(/^[ \t]*/)?.[0].length || 0);
  const cut = indents.length ? Math.min(...indents) : 0;
  return [lines[0], ...rest.map((line) => (line.trim() ? line.slice(cut) : ""))].join("\n");
});
const childCount = computed(() => {
  if (props.value == null) return 0;
  if (props.kind === "array") return (props.value as unknown[]).length;
  if (props.kind === "object") return Object.keys(props.value as object).length;
  return 0;
});

const children = computed<Array<{ key: string; value: unknown; kind: ValueKind; label: string; path: Array<string | number> }>>(() => {
  if (!container.value) return [];
  if (isComponent.value) {
    return Object.keys(componentChildren.value).map((key) => ({
      key,
      label: key,
      value: componentChildren.value[key],
      kind: kindOfSerialized(componentChildren.value[key]),
      path: [...props.path, key],
    }));
  }
  if (props.kind === "array") {
    return (props.value as unknown[]).map((item, index) => ({
      key: String(index),
      label: String(index),
      value: item,
      kind: kindOfSerialized(item),
      path: [...props.path, index],
    }));
  }
  if (props.value == null) return [];
  const record = props.value as Record<string, unknown>;
  return Object.keys(record).map((key) => ({
    key,
    label: key,
    value: record[key],
    kind: kindOfSerialized(record[key]),
    path: [...props.path, key],
  }));
});

function kindOfSerialized(value: unknown): ValueKind {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  const type = typeof value;
  if (type === "string" || type === "number" || type === "boolean") return type as ValueKind;
  if (value && typeof value === "object" && (value as any).__type === "Map") return "map";
  if (value && typeof value === "object" && (value as any).__type === "Set") return "set";
  if (value && typeof value === "object" && (value as any).__type === "Function") return "function";
  if (value && typeof value === "object" && (value as any).__type === "Node") return "node";
  return "object";
}

const valueClass = computed(() => {
  if (isComponent.value) return "text-vue";
  switch (props.kind) {
    case "string":
      return "text-syntax-string";
    case "number":
      return "text-syntax-number num";
    case "boolean":
      return "text-syntax-boolean";
    case "null":
    case "undefined":
      return "text-muted italic";
    case "function":
      return "text-primary/80";
    case "node":
      return "text-vue";
    default:
      return "text-muted";
  }
});

const displayValue = computed(() => {
  if (isFunction.value) return `ƒ ${fnName.value}()`;
  if (isNode.value) return String((props.value as any).label || "<node>");
  if (isComponent.value) return `<${(props.value as any).name || "Anonymous"}>`;
  if (container.value) {
    return props.kind === "array" ? `Array(${childCount.value})` : `{ ${childCount.value} }`;
  }
  const preview = props.preview || previewOf(props.value);
  return preview.length > 90 ? preview.slice(0, 90) + "…" : preview;
});

const containerLabel = computed(() => (props.kind === "array" ? `[${childCount.value}]` : `{${childCount.value}}`));

const canEditInPlace = computed(() => props.editable && ["string", "number", "boolean", "null", "undefined", "bigint"].includes(props.kind));

const readonlyHint = computed(() => {
  if (props.rx === "Computed") return "Computed value — read-only";
  if (props.rx === "Readonly" || props.rx === "ShallowReadonly") return `${props.rx} value — read-only`;
  return "";
});

const rowTitle = computed(() => {
  if (readonlyHint.value) return readonlyHint.value;
  if (props.editable) return canEditInPlace.value ? "Double-click to edit" : displayValue.value;
  return displayValue.value;
});

async function startEdit() {
  if (!canEditInPlace.value || editing.value) return;
  editing.value = true;
  if (props.kind === "string") draft.value = String(props.value ?? "");
  else if (props.kind === "null") draft.value = "null";
  else if (props.kind === "undefined") draft.value = "";
  else draft.value = String(props.value);
  await nextTick();
  input.value?.focus();
  input.value?.select();
}

function commitEdit(save: boolean) {
  if (!editing.value) return;
  editing.value = false;
  if (!save) return;
  const text = draft.value;
  if (props.kind === "number") {
    const next = Number(text);
    if (!Number.isFinite(next)) return;
    if (next === props.value) return;
    emit("commit", props.path, next, false);
    return;
  }
  if (props.kind === "boolean") {
    const normalized = text.trim().toLowerCase();
    const next = normalized === "true" ? true : normalized === "false" ? false : null;
    if (next === null || next === props.value) return;
    emit("commit", props.path, next, false);
    return;
  }
  if (props.kind === "null" || props.kind === "undefined") {
    const parsed = safeParseJson(text);
    if (parsed.ok) emit("commit", props.path, parsed.value, false);
    return;
  }
  if (text !== props.value) emit("commit", props.path, text, false);
}

function openJson() {
  emit("json", props.path, props.value);
}

function copyValue() {
  const text = isFunction.value ? fnSrc.value : jsonStringify(props.value);
  navigator.clipboard?.writeText(text).catch(() => undefined);
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Enter") {
    event.preventDefault();
    commitEdit(true);
  } else if (event.key === "Escape") {
    event.preventDefault();
    commitEdit(false);
  }
}
</script>

<template>
  <div>
    <div
      class="group relative flex h-7 items-center gap-1 pr-2 hover:bg-surface-dim"
      :style="{ paddingLeft: `${8 + depth * 12}px` }"
      :title="source ? `source: ${source}` : undefined"
    >
      <button
        v-if="container || isFunction"
        type="button"
        class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm text-muted hover:text-on-surface"
        :aria-expanded="expanded"
        :title="isFunction ? 'Show source' : undefined"
        @click="expanded = !expanded"
      >
        <ChevronRight class="h-3 w-3 transition-transform duration-100" :class="expanded && 'rotate-90'" />
      </button>
      <span v-else class="h-3.5 w-3.5 shrink-0" />

      <span class="flex min-w-0 flex-1 items-baseline gap-1 truncate font-mono text-[12px] leading-[18px]">
        <span class="shrink-0 text-syntax-key">{{ label }}</span>
        <span class="shrink-0 text-muted">:</span>
        <input
          v-if="editing"
          ref="input"
          v-model="draft"
          class="h-5 w-44 min-w-0 rounded-sm border border-primary bg-surface px-1 font-mono text-[12px] text-on-surface outline-none"
          spellcheck="false"
          @keydown="onKeydown"
          @blur="commitEdit(true)"
        />
        <button
          v-else
          type="button"
          class="min-w-0 truncate text-left"
          :class="[valueClass, canEditInPlace ? 'cursor-text' : '']"
          :title="editable ? rowTitle : displayValue"
          @dblclick.stop="startEdit"
          @click="container && (expanded = !expanded)"
        >
          <span v-if="container && !isComponent && !isNode">{{ containerLabel }}</span>
          <span v-else>{{ displayValue }}</span>
        </button>
        <span v-if="rx" class="shrink-0 font-mono text-[10px] leading-[16px] text-secondary/85">({{ rx }})</span>
      </span>

      <span class="ml-2 flex shrink-0 items-center gap-1">
        <span
          class="flex items-center gap-0.5 opacity-0 transition-opacity duration-100 group-hover:opacity-100"
        >
          <button
            v-if="!isFunction && editable"
            type="button"
            class="flex h-5 w-5 items-center justify-center rounded-sm text-muted hover:bg-container hover:text-on-surface"
            title="Edit as JSON"
            @click.stop="openJson"
          >
            <Braces class="h-3 w-3" />
          </button>
          <button
            v-if="allowRemove"
            type="button"
            class="flex h-5 w-5 items-center justify-center rounded-sm text-muted hover:bg-danger-container hover:text-danger-fg"
            title="Remove"
            @click.stop="emit('commit', path, undefined, true)"
          >
            <Trash2 class="h-3 w-3" />
          </button>
        </span>
        <button
          v-if="typeLabel"
          type="button"
          class="font-mono text-[10px] text-muted hover:text-on-surface"
          title="Copy value"
          @click.stop="copyValue"
        >
          {{ typeLabel }}
        </button>
      </span>
    </div>

    <AnimatePresence :initial="false">
      <motion.div
        v-if="container && expanded"
        :key="`c-${path.join('.')}`"
        :variants="collapse"
        initial="initial"
        animate="animate"
        exit="exit"
        class="relative overflow-hidden"
      >
        <div class="absolute bottom-0 top-0 w-px bg-outline-variant" :style="{ left: `${14 + depth * 12}px` }" />
        <ValueTree
          v-for="child in children"
          :key="child.key"
          :label="child.label"
          :value="child.value"
          :kind="child.kind"
          :path="child.path"
          :depth="depth + 1"
          :editable="isComponent ? false : editable"
          :allow-remove="allowRemove && editable && !isComponent"
          :source="source"
          @commit="(path, value, remove) => emit('commit', path, value, remove)"
          @json="(path, value) => emit('json', path, value)"
        />
      </motion.div>
    </AnimatePresence>

    <AnimatePresence :initial="false">
      <motion.div
        v-if="isFunction && expanded"
        key="src"
        :variants="collapse"
        initial="initial"
        animate="animate"
        exit="exit"
        class="my-1 overflow-hidden"
        :style="{ marginLeft: `${8 + depth * 12 + 18}px` }"
      >
        <pre class="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-sm border border-outline-variant bg-surface-low px-2 py-1.5 font-mono text-[11px] leading-[16px] text-on-surface/85">{{ fnSrc }}</pre>
      </motion.div>
    </AnimatePresence>
  </div>
</template>