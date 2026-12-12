<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Toaster } from "vue-sonner";
import { Loader2, X } from "lucide-vue-next";
import { MotionConfig } from "motion-v";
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
  currentApp,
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

const noVueKind = computed<"no-vue" | "offline">(() => {
  if (!connected.value) return "offline";
  return "no-vue";
});

const showNoVue = computed(() => !vue.detected);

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
  const app = currentApp.value;
  if (activeModule.value === "pinia" && !app?.pinia) activeModule.value = "components";
  if (activeModule.value === "router" && !app?.router) activeModule.value = "components";
  if (activeModule.value === "pinia") await loadStores();
  if (activeModule.value === "router") await loadRouter();
});
</script>

<template>
  <MotionConfig reduced-motion="user">
    <div class="flex h-full flex-col overflow-hidden bg-surface text-on-surface" :class="resizing && 'select-none'">
      <!-- One gate for the whole panel: the toolbar used to render before the tree
           existed, so opening DevTools assembled the UI in pieces. Nothing appears
           until the app list and the first tree are both in. -->
      <div v-if="booting" class="flex flex-1 flex-col items-center justify-center gap-2 font-mono text-[11px] text-muted">
        <Loader2 class="h-4 w-4 animate-spin" />
        {{ connected ? "Building component tree…" : "Connecting to the page runtime…" }}
      </div>

      <template v-else>
        <Toolbar />

        <div
          v-if="pickerActive"
          class="anim-slide-down flex h-7 shrink-0 items-center justify-between border-b border-outline-variant bg-success-container px-3 text-[11px] text-success-fg"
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
          <!-- Module swap: views remount on key change and their own Reveal rows carry the
               entrance stagger. A presence container here deadlocks the out-in leave and
               leaves a stale exit transform on the shell, so the module shell is plain. -->
          <div :key="activeModule" class="anim-pop-in flex min-h-0 min-w-0 flex-1">
            <template v-if="activeModule === 'overview'">
              <!-- A page with no Vue must land on the empty state, not an overview
                   full of dashes. -->
              <NoVue v-if="showNoVue" :kind="noVueKind" />
              <OverviewView v-else />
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
                    class="absolute inset-y-0 left-[2px] w-px transition-all duration-150"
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
          </div>
        </main>

        <div
          v-if="errorMessage && !showNoVue"
          class="anim-slide-up flex h-6 shrink-0 items-center gap-2 border-t border-outline-variant bg-danger-container px-2 font-mono text-[10px] text-danger-fg"
        >
          {{ errorMessage }}
        </div>
      </template>

      <Toaster
        position="bottom-center"
        :duration="2000"
        :theme="theme"
        :offset="14"
        :gap="8"
        :toast-options="{ style: { fontSize: '11px', fontFamily: 'var(--font-sans)' } }"
        :visible-toasts="3"
      />
    </div>
  </MotionConfig>
</template>