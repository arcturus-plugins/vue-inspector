<script setup lang="ts">
import { computed } from "vue";
import { ArrowRight, Layers, Crosshair, RefreshCw, Copy } from "lucide-vue-next";
import { toast } from "vue-sonner";
import type { ComponentDetails } from "@lib/types";
import { shortFile } from "@lib/utils";
import Button from "@ui/button/Button.vue";
import { forceUpdate, reveal, select } from "@composables/useInspector";

const props = defineProps<{ details: ComponentDetails }>();

const rows = computed(() => [
  { label: "Render mode", value: props.details.renderMode },
  { label: "Bound DOM", value: `<${props.details.tag || "component"}>${props.details.classes ? "." + props.details.classes.split(/\s+/).slice(0, 2).join(".") : ""}` },
  { label: "Selector", value: props.details.selector || "—" },
  { label: "Own components", value: String(props.details.ownComponents) },
  { label: "Subtree", value: `${props.details.subtree} components` },
  { label: "Props", value: `${props.details.sections.props.count} received` },
  { label: "State", value: `${props.details.sections.state.count} bindings` },
  { label: "Slots", value: props.details.slots.length ? props.details.slots.join(", ") : "—" },
  { label: "Emits", value: props.details.emits.length ? props.details.emits.join(", ") : "—" },
]);

async function copySelector() {
  if (!props.details.selector) return;
  await navigator.clipboard?.writeText(props.details.selector).catch(() => undefined);
  toast.success("Selector copied", { duration: 1200 });
}
</script>

<template>
  <div class="flex-1 overflow-y-auto p-3">
    <div class="mb-2 flex flex-wrap items-center gap-1.5">
      <Button variant="secondary" size="xs" title="Scroll the element into view" @click="reveal()">
        <Crosshair class="h-3 w-3" /> Scroll into view
      </Button>
      <Button variant="secondary" size="xs" title="Trigger a re-render of this component" @click="forceUpdate()">
        <RefreshCw class="h-3 w-3" /> Force re-render
      </Button>
      <Button variant="ghost" size="xs" :disabled="!details.selector" title="Copy the CSS selector" @click="copySelector">
        <Copy class="h-3 w-3" /> Copy selector
      </Button>
    </div>

    <div class="overflow-hidden rounded border border-outline-variant bg-surface">
      <div
        v-for="row in rows"
        :key="row.label"
        class="grid min-h-8 grid-cols-[132px_1fr] items-center gap-2 border-b border-outline-variant px-3 py-1.5 last:border-b-0"
      >
        <span class="text-[11px] text-muted">{{ row.label }}</span>
        <span class="truncate font-mono text-[11px] text-on-surface" :title="row.value">{{ row.value }}</span>
      </div>
    </div>

    <div class="mt-3">
      <p class="mb-1.5 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted">
        <Layers class="h-3 w-3" /> Parent chain
      </p>
      <div class="flex flex-wrap items-center gap-1">
        <template v-for="(parent, index) in details.parents" :key="`${parent.uid}-${index}`">
          <button
            v-if="parent.uid"
            class="rounded-sm border border-outline-variant bg-surface-low px-1.5 py-0.5 font-mono text-[10px] text-muted hover:border-primary/50 hover:text-on-surface"
            @click="select(parent.uid)"
          >
            &lt;{{ parent.name }}&gt;
          </button>
          <span v-else class="rounded-sm border border-outline-variant bg-surface-low px-1.5 py-0.5 font-mono text-[10px] text-muted">
            &lt;{{ parent.name }}&gt;
          </span>
          <ArrowRight v-if="index < details.parents.length - 1" class="h-2.5 w-2.5 text-muted/60" />
        </template>
        <span class="rounded-sm border border-primary/40 bg-container px-1.5 py-0.5 font-mono text-[10px] text-on-surface">
          &lt;{{ details.name }}&gt;
        </span>
      </div>
    </div>

    <div class="mt-4 flex items-center gap-2 border-t border-outline-variant pt-2 font-mono text-[10px] text-muted">
      <span>uid {{ details.uid }}</span>
      <span>·</span>
      <span class="truncate">{{ shortFile(details.file) || "no source file (production build)" }}</span>
    </div>
  </div>
</template>