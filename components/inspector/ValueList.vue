<script setup lang="ts">
import { ref } from "vue";
import { Plus } from "lucide-vue-next";
import type { SectionData } from "@lib/types";
import ValueTree from "@components/inspector/ValueTree.vue";
import Reveal from "@ui/motion/Reveal.vue";

const props = withDefaults(
  defineProps<{
    section: SectionData | null | undefined;
    sectionKey: string;
    emptyText?: string;
    allowRemove?: boolean;
    allowAdd?: boolean;
    hint?: string;
  }>(),
  { emptyText: "No values", allowRemove: false, allowAdd: false, hint: "" },
);

const emit = defineEmits<{
  commit: [section: string, path: Array<string | number>, value: unknown, remove: boolean];
  json: [section: string, path: Array<string | number>, value: unknown];
}>();

const adding = ref(false);
const newKey = ref("");
const newValue = ref("null");

function submitAdd() {
  const key = newKey.value.trim();
  if (!key) return;
  let value: unknown = null;
  try {
    value = newValue.value.trim() === "" ? null : JSON.parse(newValue.value);
  } catch {
    value = newValue.value;
  }
  emit("commit", props.sectionKey, [key], value, false);
  adding.value = false;
  newKey.value = "";
  newValue.value = "null";
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-y-auto">
    <div v-if="hint" class="flex h-8 items-center justify-between border-b border-outline-variant bg-surface-low px-3 text-[11px] text-muted">
      <span>{{ hint }}</span>
    </div>

    <template v-if="section && section.entries.length">
      <Reveal v-for="(entry, index) in section.entries" :key="entry.key" :index="index">
        <ValueTree
          :label="entry.key"
          :value="entry.value"
          :kind="entry.kind"
          :path="[entry.key]"
          :type-label="entry.type"
          :preview="entry.preview"
          :editable="entry.editable"
          :source="entry.source"
          :rx="entry.rx"
          :allow-remove="allowRemove && entry.editable"
          @commit="(path, value, remove) => emit('commit', sectionKey, path, value, remove)"
          @json="(path, value) => emit('json', sectionKey, path, value)"
        />
      </Reveal>
    </template>
    <div v-else class="flex flex-1 flex-col items-center justify-center gap-1 p-8 text-center">
      <p class="font-mono text-[12px] text-muted">{{ emptyText }}</p>
      <p class="text-[11px] text-muted/70">Nothing is exposed by this section.</p>
    </div>

    <div v-if="allowAdd" class="border-t border-outline-variant">
      <form v-if="adding" class="flex items-center gap-1.5 px-2 py-1.5" @submit.prevent="submitAdd">
        <input
          v-model="newKey"
          placeholder="key"
          class="h-6 w-28 rounded-sm border border-outline-variant bg-surface px-1.5 font-mono text-[11px] outline-none focus:border-primary"
          autofocus
        />
        <input
          v-model="newValue"
          placeholder="JSON value"
          class="h-6 flex-1 rounded-sm border border-outline-variant bg-surface px-1.5 font-mono text-[11px] outline-none focus:border-primary"
        />
        <button type="submit" class="h-6 rounded-sm bg-primary px-2 text-[11px] font-medium text-on-primary">Add</button>
        <button type="button" class="h-6 rounded-sm px-1.5 text-[11px] text-muted hover:text-on-surface" @click="adding = false">Cancel</button>
      </form>
      <button
        v-else
        type="button"
        class="flex h-8 w-full items-center gap-1 px-3 text-left text-[11px] text-muted hover:bg-surface-dim hover:text-on-surface"
        @click="adding = true"
      >
        <Plus class="h-3 w-3" />
        Add value
      </button>
    </div>
  </div>
</template>