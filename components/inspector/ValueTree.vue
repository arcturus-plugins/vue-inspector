<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { Braces, ChevronRight, Trash2 } from "lucide-vue-next";
import { cx, jsonStringify, previewOf, safeParseJson } from "@lib/utils";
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
    allowRemove?: boolean;
    defaultExpanded?: boolean;
  }>(),
  { depth: 0, typeLabel: "", editable: false, source: "", rx: "", allowRemove: false, defaultExpanded: false },
);

const emit = defineEmits<{
  commit: [path: Array<string | number>, value: unknown, remove: boolean];
  json: [path: Array<string | number>, value: unknown];
}>();

const expanded = ref(props.defaultExpanded || props.depth === 0);
const editing = ref(false);
const draft = ref("");
const input = ref<HTMLInputElement | null>(null);

const container = computed(() => ["object", "array"].includes(props.kind) && props.value !== null);
const childCount = computed(() => {
  if (props.kind === "array") return (props.value as unknown[]).length;
  if (props.kind === "object") return Object.keys(props.value as object).length;
  return 0;
});

const children = computed<Array<{ key: string; value: unknown; kind: ValueKind; label: string; path: Array<string | number> }>>(() => {
  if (!container.value) return [];
  if (props.kind === "array") {
    return (props.value as unknown[]).map((item, index) => ({
      key: String(index),
      label: String(index),
      value: item,
      kind: kindOfSerialized(item),
      path: [...props.path, index],
    }));
  }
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
  return "object";
}

const valueClass = computed(() => {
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
      return "text-muted";
    default:
      return "text-muted";
  }
});

const displayValue = computed(() => {
  if (container.value) {
    return props.kind === "array" ? `Array(${childCount.value})` : `{ ${childCount.value} }`;
  }
  const preview = previewOf(props.value);
  return preview.length > 90 ? preview.slice(0, 90) + "…" : preview;
});

const containerLabel = computed(() => (props.kind === "array" ? `[${childCount.value}]` : `{${childCount.value}}`));

const canEditInPlace = computed(() => props.editable && ["string", "number", "boolean", "null", "undefined", "bigint"].includes(props.kind));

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
  navigator.clipboard?.writeText(jsonStringify(props.value)).catch(() => undefined);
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
        v-if="container"
        type="button"
        class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm text-muted hover:text-on-surface"
        :aria-expanded="expanded"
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
          :title="editable ? 'Double-click to edit' : displayValue"
          @dblclick.stop="startEdit"
          @click="container && (expanded = !expanded)"
        >
          <span v-if="container">{{ containerLabel }}</span>
          <span v-else>{{ displayValue }}</span>
        </button>
        <span v-if="rx" class="shrink-0 font-mono text-[10px] leading-[16px] text-secondary/85">({{ rx }})</span>
      </span>

      <span class="ml-2 flex shrink-0 items-center gap-1">
        <span
          class="flex items-center gap-0.5 opacity-0 transition-opacity duration-100 group-hover:opacity-100"
        >
          <button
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

    <div v-if="container && expanded" class="relative">
      <div class="absolute bottom-0 top-0 w-px bg-outline-variant" :style="{ left: `${14 + depth * 12}px` }" />
      <ValueTree
        v-for="child in children"
        :key="child.key"
        :label="child.label"
        :value="child.value"
        :kind="child.kind"
        :path="child.path"
        :depth="depth + 1"
        :editable="editable"
        :allow-remove="allowRemove && editable"
        :source="source"
        @commit="(path, value, remove) => emit('commit', path, value, remove)"
        @json="(path, value) => emit('json', path, value)"
      />
    </div>
  </div>
</template>