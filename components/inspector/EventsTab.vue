<script setup lang="ts">
import { computed } from "vue";
import type { EmitRecord } from "@lib/types";
import { formatTime, jsonStringify } from "@lib/utils";
import { eventsForComponent, selectedUid } from "@composables/useInspector";

const records = computed<EmitRecord[]>(() => eventsForComponent(selectedUid.value));

function argsPreview(record: EmitRecord): string {
  const text = jsonStringify(record.args, 0);
  return text.length > 140 ? text.slice(0, 140) + "…" : text;
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-y-auto">
    <div v-if="records.length" class="divide-y divide-outline-variant">
      <div v-for="record in records" :key="record.id" class="flex items-start gap-3 px-3 py-1.5 hover:bg-surface-dim">
        <span class="w-20 shrink-0 font-mono text-[10px] text-muted num">{{ formatTime(record.time) }}</span>
        <div class="min-w-0 flex-1">
          <p class="font-mono text-[12px] text-on-surface">
            <span class="text-syntax-boolean">emit</span>
            <span class="text-muted">(</span><span class="text-syntax-string">"{{ record.event }}"</span><span class="text-muted">)</span>
          </p>
          <pre class="mt-0.5 overflow-hidden text-ellipsis whitespace-pre-wrap break-all font-mono text-[10px] text-muted">{{ argsPreview(record) }}</pre>
        </div>
      </div>
    </div>
    <div v-else class="flex flex-1 flex-col items-center justify-center gap-1 p-8 text-center">
      <p class="font-mono text-[12px] text-muted">No emits recorded yet</p>
      <p class="text-[11px] text-muted/70">Interaction events emitted by this component appear here live.</p>
    </div>
  </div>
</template>