<script setup lang="ts">
import { computed } from "vue";
import { AnimatePresence, motion } from "motion-v";
import type { EmitRecord } from "@lib/types";
import { fadeUp, stagger } from "@lib/motion";
import { formatTime, jsonStringify } from "@lib/utils";
import { details, eventsForComponent, selectedUid } from "@composables/useInspector";

const records = computed<EmitRecord[]>(() => eventsForComponent(selectedUid.value));
const declared = computed<string[]>(() => details.value?.emits || []);

function argsPreview(record: EmitRecord): string {
  const text = jsonStringify(record.args, 0);
  return text.length > 140 ? text.slice(0, 140) + "…" : text;
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-y-auto">
    <div v-if="records.length" class="divide-y divide-outline-variant">
      <AnimatePresence :initial="false">
        <motion.div
          v-for="(record, index) in records"
          :key="record.id"
          :variants="fadeUp"
          initial="initial"
          animate="animate"
          :transition="{ delay: stagger(index, 0, 0) }"
          class="flex items-start gap-3 px-3 py-1.5 hover:bg-surface-dim"
        >
          <span class="w-20 shrink-0 font-mono text-[10px] text-muted num">{{ formatTime(record.time) }}</span>
          <div class="min-w-0 flex-1">
            <p class="font-mono text-[12px] text-on-surface">
              <span class="text-syntax-boolean">emit</span>
              <span class="text-muted">(</span><span class="text-syntax-string">"{{ record.event }}"</span><span class="text-muted">)</span>
            </p>
            <pre class="mt-0.5 overflow-hidden text-ellipsis whitespace-pre-wrap break-all font-mono text-[10px] text-muted">{{ argsPreview(record) }}</pre>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
    <div v-else class="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
      <p class="font-mono text-[12px] text-muted">No emits recorded yet</p>
      <div v-if="declared.length" class="mt-1 w-full max-w-96 rounded border border-outline-variant bg-surface-low p-2 text-left">
        <p class="mb-1 font-mono text-[10px] uppercase tracking-wide text-muted">declared emits</p>
        <div class="flex flex-wrap gap-1">
          <span v-for="event in declared" :key="event" class="rounded-sm border border-outline-variant bg-surface px-1.5 py-0.5 font-mono text-[10px] text-syntax-string">{{ event }}</span>
        </div>
      </div>
    </div>
  </div>
</template>