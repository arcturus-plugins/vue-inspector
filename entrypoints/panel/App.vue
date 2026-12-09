<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Toaster } from "vue-sonner";
import { Loader2, X } from "lucide-vue-next";
import { AnimatePresence, MotionConfig, motion } from "motion-v";
import { tabSwitch } from "@lib/motion";
import Toolbar from "@components/app/Toolbar.vue";
import ComponentTree from "@components/tree/ComponentTree.vue";
import InspectorPane from "@components/inspector/InspectorPane.vue";
import PiniaView from "@components/pinia/PiniaView.vue";
import RouterView from "@components/router/RouterView.vue";
import OverviewView from "@components/overview/OverviewView.vue";
import NoVue from "@components/empty/NoVue.vue";
import {
  activeModule,
  appId,
  booting,
  bootstrap,
  connected,
  details,
  errorMessage,
  initInspector,
  initTheme,
  loadRouter,
  loadStores,
  pickerActive,
  refreshApps,
  refreshTree,
  selectedUid,
  startPicker,
  stopPicker,
  theme,
  vue,
} from "@composables/useInspector";
import { cx } from "@lib/utils";

let offEvents: (() => void) | null = null;
let focusTimer: number | undefined;

const noVueKind = computed<"no-vue" | "offline" | "vue2">(() => {
  if (!connected.value) return "offline";
  if (vue.vue2) return "vue2";
  return "no-vue";
});

const showNoVue = computed(() => !vue.detected || vue.vue2);

/* ------------------------------ resizable tree ---------------------------- */

const DEFAULT_TREE_WIDTH = 240;
const treeWidth = ref(DEFAULT_TREE_WIDTH);
const resizing = ref(false);

function clampTreeWidth(value: number) {
  const max = Math.max(220, Math.min(560, window.innerWidth - 340));
  return Math.min(max, Math.max(180, Math.round(value)));
}

function startResize(event: PointerEvent) {
  event.preventDefault();
  resizing.value = true;
  const startX = event.clientX;
  const startWidth = treeWidth.value;
  const move = (moveEvent: PointerEvent) => {
    treeWidth.value = clampTreeWidth(startWidth + (moveEvent.clientX - startX));
  };
  const up = () => {
    resizing.value = false;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    try {
      localStorage.setItem("vi:tree-width", String(treeWidth.value));
    } catch {
      /* noop */
    }
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}

function resetTreeWidth() {
  treeWidth.value = DEFAULT_TREE_WIDTH;
  try {
    localStorage.setItem("vi:tree-width", String(treeWidth.value));
  } catch {
    /* noop */
  }
}

function onWindowResize() {
  treeWidth.value = clampTreeWidth(treeWidth.value);
}

async function togglePicker() {
  if (pickerActive.value) await stopPicker();
  else await startPicker();
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && pickerActive.value) {
    event.preventDefault();
    stopPicker();
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "c") {
    event.preventDefault();
    togglePicker();
  }
}

async function onFocus() {
  if (focusTimer) window.clearTimeout(focusTimer);
  focusTimer = window.setTimeout(async () => {
    await refreshApps(true);
    if (activeModule.value === "components") await refreshTree();
    if (activeModule.value === "pinia") await loadStores();
    if (activeModule.value === "router") await loadRouter();
  }, 220);
}

onMounted(async () => {
  initTheme();
  try {
    const saved = Number(localStorage.getItem("vi:tree-width"));
    if (saved) treeWidth.value = clampTreeWidth(saved);
  } catch {
    /* noop */
  }
  offEvents = initInspector();
  await bootstrap();
  if (activeModule.value === "pinia") await loadStores();
  if (activeModule.value === "router") await loadRouter();
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("focus", onFocus);
  window.addEventListener("resize", onWindowResize);
});

onBeforeUnmount(() => {
  offEvents?.();
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("focus", onFocus);
  window.removeEventListener("resize", onWindowResize);
  if (focusTimer) window.clearTimeout(focusTimer);
});

watch(appId, async () => {
  selectedUid.value = 0;
  details.value = null;
  if (activeModule.value === "pinia") await loadStores();
  if (activeModule.value === "router") await loadRouter();
});
</script>

<template>
  <MotionConfig reduced-motion="user">
    <div class="flex h-full flex-col overflow-hidden bg-surface text-on-surface" :class="resizing && 'select-none'">
      <Toolbar />

    <div
      v-if="pickerActive"
      class="flex h-7 shrink-0 items-center justify-between border-b border-outline-variant bg-success-container px-3 text-[11px] text-success-fg"
    >
      <span class="flex items-center gap-2">
        <span class="relative flex h-1.5 w-1.5">
          <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-vue opacity-60" />
          <span class="relative inline-flex h-1.5 w-1.5 rounded-full bg-vue" />
        </span>
        Select an element on the page to inspect its component
      </span>
      <button class="flex items-center gap-1 hover:underline" @click="stopPicker"><X class="h-3 w-3" /> Cancel (Esc)</button>
    </div>

    <main class="flex min-h-0 flex-1">
      <div v-if="booting" class="flex flex-1 items-center justify-center gap-2 font-mono text-[11px] text-muted">
        <Loader2 class="h-3.5 w-3.5 animate-spin" /> Connecting to the page runtime…
      </div>

      <AnimatePresence v-else mode="wait" :initial="false">
        <motion.div
          :key="activeModule"
          :variants="tabSwitch"
          initial="initial"
          animate="animate"
          exit="exit"
          class="flex min-h-0 min-w-0 flex-1"
        >
          <template v-if="activeModule === 'overview'">
            <OverviewView />
          </template>

          <template v-else-if="activeModule === 'components'">
            <NoVue v-if="showNoVue" :kind="noVueKind" />
            <template v-else>
              <ComponentTree :width="treeWidth" />
              <div
                class="group relative -ml-px w-[5px] shrink-0 cursor-col-resize"
                role="separator"
                aria-orientation="vertical"
                :aria-valuenow="treeWidth"
                title="Drag to resize · double-click to reset"
                @pointerdown="startResize"
                @dblclick="resetTreeWidth"
              >
                <div
                  class="absolute inset-y-0 left-[2px] w-px transition-colors duration-100"
                  :class="resizing ? 'bg-primary' : 'bg-outline-variant group-hover:bg-primary/70'"
                />
              </div>
              <InspectorPane />
            </template>
          </template>

          <template v-else-if="activeModule === 'pinia'">
            <PiniaView />
          </template>

          <template v-else>
            <RouterView />
          </template>
        </motion.div>
      </AnimatePresence>
    </main>

    <div
      v-if="errorMessage && !showNoVue"
      class="flex h-6 shrink-0 items-center gap-2 border-t border-outline-variant bg-danger-container px-2 font-mono text-[10px] text-danger-fg"
    >
      {{ errorMessage }}
    </div>

    <Toaster
      position="bottom-center"
      :duration="2000"
      :theme="theme"
      :toast-options="{ style: { fontSize: '12px', fontFamily: 'inherit' } }"
      :visible-toasts="3"
    />
    </div>
  </MotionConfig>
</template>