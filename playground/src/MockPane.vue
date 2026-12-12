<script setup lang="ts">
import ValueList from "@components/inspector/ValueList.vue";
import type { SectionData } from "@lib/types";

const propsSection: SectionData = {
  count: 2,
  entries: [
    { key: "atomic", kind: "boolean", type: "Boolean", preview: "false", value: false, editable: true, source: "prop" },
    { key: "politeness", kind: "string", type: "String", preview: '"polite"', value: "polite", editable: true, source: "prop" },
  ],
};

const mixedSection: SectionData = {
  count: 4,
  entries: [
    { key: "num", kind: "number", type: "Number", preview: "4", value: 4, editable: true, source: "prop" },
    { key: "str", kind: "string", type: "String", preview: '"x"', value: "x", editable: true, source: "prop" },
    { key: "flag", kind: "boolean", type: "Boolean", preview: "true", value: true, editable: true, source: "prop" },
    { key: "obj", kind: "object", type: "Object", preview: "{ a: 1 }", value: { a: 1 }, editable: true, source: "prop" },
  ],
};

const edgeSection: SectionData = {
  count: 5,
  entries: [
    { key: "nul", kind: "null", type: "Null", preview: "null", value: null, editable: true, source: "prop" },
    { key: "undef", kind: "undefined", type: "Undefined", preview: "undefined", value: undefined, editable: false, source: "prop" },
    { key: "unk", kind: "unknown", type: "Unknown", preview: "[unreadable: x]", value: null, editable: false, source: "prop" },
    { key: "emptyPreview", kind: "string", type: "String", preview: "", value: "", editable: true, source: "prop" },
    { key: "fn", kind: "function", type: "Function", preview: "ƒ anon()", value: { __type: "Function", name: "", src: "function () {}" }, editable: false, source: "prop" },
  ],
};
</script>

<template>
  <div class="flex h-screen w-[720px] flex-col bg-surface text-on-surface">
    <div class="flex h-9 items-center gap-2 border-b border-outline-variant px-3 font-mono text-[13px]">
      <span>&lt;MockAnnouncer&gt;</span>
    </div>
    <div class="flex h-8 items-center gap-3 border-b border-outline-variant px-3 text-[11px]">
      <span class="border-b-2 border-primary">Props 2</span>
      <span class="text-muted">State 0</span>
    </div>
    <ValueList :section="propsSection" section-key="props" empty-text="No props received" />
    <div class="mt-4 border-t border-outline-variant px-3 py-1 text-[11px] text-muted">mixed对照</div>
    <ValueList :section="mixedSection" section-key="state" />
    <div class="mt-4 border-t border-outline-variant px-3 py-1 text-[11px] text-muted">边界形态</div>
    <ValueList :section="edgeSection" section-key="props" />
  </div>
</template>
