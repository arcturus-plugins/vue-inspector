<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from "reka-ui";
import { motion } from "motion-v";
import { springSoft } from "@lib/motion";

/* One animated shell for every reka-ui dialog.
 *
 * reka unmounts its content the moment `open` flips, which would slice the
 * exit animation in half; `visible` therefore trails the model by one exit
 * beat. The panel and its content move as a single unit — the shell leads and
 * the content follows — instead of a static frame with animated innards. */

const open = defineModel<boolean>("open", { default: false });

const props = withDefaults(
  defineProps<{ title: string; width?: string; height?: string; maxHeight?: string }>(),
  { width: "min(460px, 92vw)", height: "", maxHeight: "calc(100% - 1.5rem)" },
);

const EXIT_MS = 170;

const visible = ref(open.value);
const leaving = ref(false);
let timer: number | undefined;

function clearTimer() {
  if (timer) window.clearTimeout(timer);
  timer = undefined;
}

function startExit() {
  if (!visible.value || leaving.value) return;
  leaving.value = true;
  clearTimer();
  timer = window.setTimeout(() => {
    visible.value = false;
    leaving.value = false;
    timer = undefined;
  }, EXIT_MS);
}

watch(open, (value) => {
  if (value) {
    clearTimer();
    leaving.value = false;
    visible.value = true;
  } else {
    startExit();
  }
});

function onOpenChange(value: boolean) {
  if (!value) open.value = false;
}

onBeforeUnmount(clearTimer);

const enter = { opacity: 0, scale: 0.94, y: 14 };
const shown = { opacity: 1, scale: 1, y: 0 };
const leave = { opacity: 0, scale: 0.96, y: 10 };
</script>

<template>
  <DialogRoot :open="visible" @update:open="onOpenChange">
    <DialogPortal>
      <DialogOverlay as-child>
        <motion.div
          class="fixed inset-0 z-[100] bg-black/40"
          :initial="{ opacity: 0 }"
          :animate="{ opacity: leaving ? 0 : 1 }"
          :transition="{ duration: leaving ? 0.14 : 0.2, ease: [0.16, 1, 0.3, 1] }"
        />
      </DialogOverlay>

      <DialogContent as-child>
        <motion.div
          class="fixed left-1/2 top-1/2 z-[101] flex -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-md border border-outline-variant bg-surface shadow-[0_18px_60px_rgba(0,0,0,0.35)] outline-none"
          :style="{ width: props.width, height: props.height || undefined, maxHeight: props.maxHeight }"
          :initial="enter"
          :animate="leaving ? leave : shown"
          :transition="springSoft"
        >
          <DialogTitle class="sr-only">{{ props.title }}</DialogTitle>
          <slot />
        </motion.div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>