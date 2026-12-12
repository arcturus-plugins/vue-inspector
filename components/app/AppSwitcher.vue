<script setup lang="ts">
import { ref } from "vue";
import { onClickOutside } from "@vueuse/core";
import { Check, ChevronDown } from "lucide-vue-next";
import { motion, AnimatePresence } from "motion-v";
import { popIn, springSnap } from "@lib/motion";
import { appId, apps, currentApp, refreshTree, vue } from "@composables/useInspector";
import { cx } from "@lib/utils";

const open = ref(false);
const root = ref<HTMLElement | null>(null);
onClickOutside(root, () => (open.value = false));

async function choose(id: string) {
  if (id !== appId.value) {
    appId.value = id;
    await refreshTree();
  }
  open.value = false;
}
</script>

<template>
  <div ref="root" class="relative">
    <motion.button
      type="button"
      class="flex h-7 items-center gap-1.5 rounded-sm border border-outline-variant bg-surface-low px-2 text-[11px] text-on-surface transition-colors duration-150 hover:bg-container"
      :title="vue.detected ? 'Switch Vue application' : 'No Vue application detected'"
      :while-press="{ scale: 0.97 }"
      :transition="springSnap"
      @click="open = !open"
    >
      <span class="h-1.5 w-1.5 rounded-full" :class="vue.detected ? 'bg-vue' : 'bg-muted'" />
      <span class="max-w-32 truncate font-medium">{{ currentApp?.name || (vue.vue2 ? "Vue 2" : "No app") }}</span>
      <span class="font-mono text-[10px] text-muted num">v{{ currentApp?.version || vue.version || "—" }}</span>
      <motion.span class="flex" :animate="{ rotate: open ? 180 : 0 }" :transition="springSnap">
        <ChevronDown class="h-3 w-3 text-muted" />
      </motion.span>
    </motion.button>

    <AnimatePresence :initial="false">
      <motion.div
        v-if="open"
        key="menu"
        :variants="popIn"
        initial="initial"
        animate="animate"
        exit="exit"
        class="absolute left-0 top-8 z-50 w-72 origin-top overflow-hidden rounded border border-outline-variant bg-surface shadow-[0_10px_30px_rgba(0,0,0,0.25)]"
      >
      <div class="border-b border-outline-variant px-2.5 py-1.5 font-label text-[10px] uppercase tracking-wider text-muted">
        Applications
      </div>
      <div v-if="apps.length" class="max-h-64 overflow-y-auto py-1">
        <motion.button
          v-for="(app, index) in apps"
          :key="app.id"
          type="button"
          class="flex w-full items-center gap-2 px-2.5 py-2 text-left transition-colors duration-150 hover:bg-surface-dim"
          :initial="{ opacity: 0, y: -4 }"
          :animate="{ opacity: 1, y: 0 }"
          :transition="{ duration: 0.2, ease: [0.16, 1, 0.3, 1], delay: 0.03 + Math.min(index, 8) * 0.025 }"
          @click="choose(app.id)"
        >
          <span class="h-1.5 w-1.5 shrink-0 rounded-full" :class="app.id === appId ? 'bg-vue' : 'bg-outline'" />
          <span class="min-w-0 flex-1">
            <span class="flex items-baseline gap-1.5">
              <span class="truncate text-[12px] font-medium text-on-surface">{{ app.name }}</span>
              <span class="font-mono text-[10px] text-muted num">v{{ app.version }}</span>
            </span>
            <span class="flex items-center gap-1.5 font-mono text-[10px] text-muted">
              <span>{{ app.mount || "mount" }}</span>
              <span>·</span>
              <span>{{ app.components }} components</span>
              <span v-if="app.pinia">· pinia</span>
              <span v-if="app.router">· router</span>
            </span>
          </span>
          <Check v-if="app.id === appId" class="h-3.5 w-3.5 text-vue" />
        </motion.button>
      </div>
      <p v-else class="px-2.5 py-3 text-[11px] text-muted">No Vue application is mounted on this page.</p>
      </motion.div>
    </AnimatePresence>
  </div>
</template>