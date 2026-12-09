<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from "reka-ui";
import { Check, RotateCcw, Wand2, X } from "lucide-vue-next";
import { AnimatePresence, motion } from "motion-v";
import { popIn } from "@lib/motion";
import { jsonStringify, safeParseJson } from "@lib/utils";
import Button from "@ui/button/Button.vue";

const props = defineProps<{
  title: string;
  subtitle?: string;
  value: unknown;
}>();

const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ apply: [value: unknown] }>();

const text = ref("{}");
const error = ref("");
const dirty = ref(false);

watch(
  () => [open.value, props.value],
  () => {
    if (!open.value) return;
    text.value = jsonStringify(props.value ?? null, 2);
    error.value = "";
    dirty.value = false;
  },
  { immediate: true },
);

const bytes = computed(() => new Blob([text.value]).size);

function format() {
  const parsed = safeParseJson(text.value);
  if (!parsed.ok) {
    error.value = parsed.error;
    return;
  }
  text.value = jsonStringify(parsed.value, 2);
  error.value = "";
  dirty.value = true;
}

function apply() {
  const parsed = safeParseJson(text.value);
  if (!parsed.ok) {
    error.value = parsed.error;
    return;
  }
  emit("apply", parsed.value);
  open.value = false;
}

function reset() {
  text.value = jsonStringify(props.value ?? null, 2);
  error.value = "";
  dirty.value = false;
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay as-child>
        <motion.div class="fixed inset-0 z-[100] bg-black/45" :initial="{ opacity: 0 }" :animate="{ opacity: 1 }" :transition="{ duration: 0.12 }" />
      </DialogOverlay>
      <DialogContent
        class="fixed left-1/2 top-1/2 z-[101] flex h-[min(72vh,560px)] w-[min(680px,92vw)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-md border border-outline-variant bg-surface shadow-[0_18px_60px_rgba(0,0,0,0.35)] outline-none"
        @keydown.ctrl.enter.prevent="apply"
        @keydown.meta.enter.prevent="apply"
      >
        <motion.div :variants="popIn" initial="initial" animate="animate" class="flex min-h-0 flex-1 flex-col">
        <header class="flex shrink-0 items-center justify-between border-b border-outline-variant px-3 py-2">
          <div class="flex min-w-0 items-baseline gap-2">
            <DialogTitle class="font-mono text-[12px] font-semibold text-on-surface">{{ title }}</DialogTitle>
            <span v-if="subtitle" class="truncate font-mono text-[11px] text-muted">{{ subtitle }}</span>
          </div>
          <button class="flex h-6 w-6 items-center justify-center rounded-sm text-muted hover:bg-container hover:text-on-surface" @click="open = false">
            <X class="h-3.5 w-3.5" />
          </button>
        </header>

        <textarea
          v-model="text"
          class="min-h-0 flex-1 resize-none bg-surface px-3 py-2 font-mono text-[12px] leading-[18px] text-on-surface outline-none"
          spellcheck="false"
          @input="dirty = true; error = ''"
        />

        <footer class="flex shrink-0 items-center justify-between gap-2 border-t border-outline-variant px-3 py-2">
          <div class="flex min-w-0 items-center gap-2 font-mono text-[10px]">
            <span :class="error ? 'text-danger' : 'text-muted'" class="truncate">{{ error || (dirty ? "Modified · Ctrl+Enter to apply" : "Valid JSON") }}</span>
            <span class="text-muted/60">{{ bytes }} B</span>
          </div>
          <div class="flex items-center gap-1.5">
            <Button variant="ghost" size="xs" @click="format"><Wand2 class="h-3 w-3" /> Format</Button>
            <Button variant="ghost" size="xs" @click="reset"><RotateCcw class="h-3 w-3" /> Reset</Button>
            <Button variant="secondary" size="xs" @click="open = false">Cancel</Button>
            <Button variant="primary" size="xs" @click="apply"><Check class="h-3 w-3" /> Apply</Button>
          </div>
        </footer>
        </motion.div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>