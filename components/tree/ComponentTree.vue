<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ChevronsDownUp, ChevronsUpDown, ChevronRight, Copy, Crosshair, Loader2, Search, X } from "lucide-vue-next";
import { motion } from "motion-v";
import { springLayout, springSnap } from "@lib/motion";
import { toast } from "vue-sonner";
import {
  clearPreviewHighlight,
  collapseAll,
  expandAll,
  expanded,
  hideBuiltins,
  previewHighlight,
  reveal,
  select,
  selectedUid,
  toggleExpanded,
  tree,
  treeLoading,
} from "@composables/useInspector";
import type { TreeNode } from "@lib/types";
import { cx, shortFile } from "@lib/utils";

const ROW_HEIGHT = 26;
const props = withDefaults(defineProps<{ width?: number }>(), { width: 240 });
const filter = ref("");
const filterInput = ref<HTMLInputElement | null>(null);
const listEl = ref<HTMLElement | null>(null);
const scrollTop = ref(0);
const viewport = ref(420);

/**
 * One pass over the flat tree instead of walking each node's ancestor chain,
 * which was O(N×depth) and ran again on every keystroke in the filter box.
 * `tree` is pre-order (a parent always precedes its children), so a node is
 * visible exactly when its parent was already emitted and is expanded.
 */
const visible = computed<TreeNode[]>(() => {
  const query = filter.value.trim().toLowerCase();
  if (query) {
    return tree.value.filter(
      (node) => node.name.toLowerCase().includes(query) || node.file.toLowerCase().includes(query),
    );
  }
  const out: TreeNode[] = [];
  const shown = new Set<number>();
  for (const node of tree.value) {
    if (hideBuiltins.value && node.builtin) continue;
    if (node.parent && (!shown.has(node.parent) || !expanded.has(node.parent))) continue;
    out.push(node);
    shown.add(node.uid);
  }
  return out;
});

const totalHeight = computed(() => visible.value.length * ROW_HEIGHT);
const startIndex = computed(() => Math.max(0, Math.floor(scrollTop.value / ROW_HEIGHT) - 6));
const endIndex = computed(() => Math.min(visible.value.length, Math.ceil((scrollTop.value + viewport.value) / ROW_HEIGHT) + 6));
const slice = computed(() => visible.value.slice(startIndex.value, endIndex.value));

let observer: ResizeObserver | null = null;

onMounted(() => {
  if (listEl.value) {
    observer = new ResizeObserver((entries) => {
      viewport.value = entries[0]?.contentRect.height || 400;
    });
    observer.observe(listEl.value);
    viewport.value = listEl.value.clientHeight || 400;
  }
  window.addEventListener("keydown", onGlobalKey);
  document.addEventListener("click", closeMenu);
});

onBeforeUnmount(() => {
  observer?.disconnect();
  window.removeEventListener("keydown", onGlobalKey);
  document.removeEventListener("click", closeMenu);
  clearPreviewHighlight();
});

function onScroll(event: Event) {
  scrollTop.value = (event.target as HTMLElement).scrollTop;
  closeMenu();
  clearPreviewHighlight();
}

function onGlobalKey(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null;
  const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
  if (event.key === "/" && !typing) {
    event.preventDefault();
    filterInput.value?.focus();
  }
}

watch(selectedUid, async (uid) => {
  if (!uid) return;
  await nextTick();
  const index = visible.value.findIndex((node) => node.uid === uid);
  if (index < 0 || !listEl.value) return;
  const top = index * ROW_HEIGHT;
  const bottom = top + ROW_HEIGHT;
  if (top < listEl.value.scrollTop) listEl.value.scrollTop = top - 4;
  else if (bottom > listEl.value.scrollTop + viewport.value) listEl.value.scrollTop = bottom - viewport.value + 4;
});

function rowClick(node: TreeNode) {
  select(node.uid);
  if (node.children && !expanded.has(node.uid) && !filter.value) {
    // first click selects, double click toggles via chevron; keep selection only
  }
}

function onKeyNav(event: KeyboardEvent) {
  if (!visible.value.length) return;
  const index = visible.value.findIndex((node) => node.uid === selectedUid.value);
  if (event.key === "ArrowDown") {
    event.preventDefault();
    const next = visible.value[Math.min(visible.value.length - 1, index + 1)];
    if (next) select(next.uid);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    const next = visible.value[Math.max(0, index - 1)];
    if (next) select(next.uid);
  } else if (event.key === "ArrowRight") {
    const node = visible.value[index];
    if (node?.children && !expanded.has(node.uid)) {
      event.preventDefault();
      toggleExpanded(node.uid);
    }
  } else if (event.key === "ArrowLeft") {
    const node = visible.value[index];
    if (!node) return;
    if (node.children && expanded.has(node.uid)) {
      event.preventDefault();
      toggleExpanded(node.uid);
    } else if (node.parent) {
      event.preventDefault();
      select(node.parent);
    }
  } else if (event.key === "Enter") {
    event.preventDefault();
    reveal(selectedUid.value);
  }
}

/* ------------------------------ context menu ------------------------------ */

const menu = ref<{ x: number; y: number; node: TreeNode } | null>(null);

function openMenu(event: MouseEvent, node: TreeNode) {
  event.preventDefault();
  menu.value = { x: Math.min(event.clientX, window.innerWidth - 190), y: Math.min(event.clientY, window.innerHeight - 190), node };
}

function closeMenu() {
  menu.value = null;
}

async function menuAction(action: "copy-name" | "copy-file" | "reveal" | "inspect" | "expand" | "collapse") {
  const node = menu.value?.node;
  menu.value = null;
  if (!node) return;
  if (action === "copy-name") {
    await navigator.clipboard?.writeText(node.name);
    toast.success("Component name copied", { duration: 1200 });
  } else if (action === "copy-file") {
    await navigator.clipboard?.writeText(node.file || node.name);
    toast.success("File path copied", { duration: 1200 });
  } else if (action === "reveal") {
    await reveal(node.uid);
  } else if (action === "inspect") {
    select(node.uid);
  } else if (action === "expand") {
    expanded.add(node.uid);
  } else {
    expanded.delete(node.uid);
  }
}

function clearFilter() {
  filter.value = "";
  filterInput.value?.focus();
}
</script>

<template>
  <aside
    class="flex shrink-0 flex-col border-r border-outline-variant bg-surface-low"
    :style="{ width: `${props.width}px` }"
  >
    <div class="flex items-center gap-1 border-b border-outline-variant px-2 py-1.5">
      <div class="relative flex-1">
        <Search class="pointer-events-none absolute left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted" />
        <input
          ref="filterInput"
          v-model="filter"
          type="search"
          placeholder="Filter components..."
          class="h-7 w-full rounded border border-outline-variant bg-surface pl-6 pr-5 font-sans text-[11px] text-on-surface outline-none placeholder:text-muted/80 focus:border-primary/60"
          aria-label="Filter components"
          @keydown.escape="clearFilter"
        />
        <button v-if="filter" class="absolute right-1 top-1/2 flex h-4 w-4 -translate-y-1/2 items-center justify-center text-muted hover:text-on-surface" @click="clearFilter">
          <X class="h-3 w-3" />
        </button>
      </div>
      <button
        class="flex h-7 w-6 items-center justify-center rounded-sm text-muted hover:bg-container hover:text-on-surface"
        title="Expand all"
        @click="expandAll"
      >
        <ChevronsUpDown class="h-3.5 w-3.5" />
      </button>
      <button
        class="flex h-7 w-6 items-center justify-center rounded-sm text-muted hover:bg-container hover:text-on-surface"
        title="Collapse all"
        @click="collapseAll"
      >
        <ChevronsDownUp class="h-3.5 w-3.5" />
      </button>
    </div>

    <div
      ref="listEl"
      class="relative flex-1 overflow-y-auto py-1"
      tabindex="0"
      role="tree"
      aria-label="Component tree"
      @scroll="onScroll"
      @keydown="onKeyNav"
      @mouseleave="clearPreviewHighlight"
    >
      <div :style="{ height: `${totalHeight}px` }">
        <div :style="{ transform: `translateY(${startIndex * ROW_HEIGHT}px)` }">
          <!-- Virtual rows stay plain: an entrance animation here fires on every
               scroll step and, with stagger capped at index 10, delayed each newly
               mounted row by a fixed 0.35s so fast scrolling showed blank rows. -->
          <div
            v-for="node in slice"
            :key="node.uid"
            role="treeitem"
            :aria-selected="node.uid === selectedUid"
            :class="
              cx(
                'group relative flex h-[26px] items-center gap-1 pr-1.5 transition-colors duration-150',
                node.uid === selectedUid ? 'bg-container-high text-on-surface' : 'text-muted hover:bg-surface-dim hover:text-on-surface',
              )
            "
            :style="{ paddingLeft: `${4 + node.depth * 12}px` }"
            @click="rowClick(node)"
            @dblclick="reveal(node.uid)"
            @mouseenter="previewHighlight(node.uid)"
            @mouseleave="clearPreviewHighlight"
            @contextmenu="openMenu($event, node)"
          >
            <motion.span
              v-if="node.uid === selectedUid"
              layout-id="vi-tree-accent"
              class="pointer-events-none absolute left-0 top-0 h-[26px] w-[2px] rounded-r bg-primary"
              :transition="springLayout"
            />
            <button
              v-if="node.children"
              type="button"
              class="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm hover:bg-container"
              :aria-expanded="expanded.has(node.uid)"
              @click.stop="toggleExpanded(node.uid)"
            >
              <motion.span class="flex" :animate="{ rotate: expanded.has(node.uid) ? 90 : 0 }" :transition="springSnap">
                <ChevronRight class="h-3 w-3" />
              </motion.span>
            </button>
            <span v-else class="h-4 w-4 shrink-0" />

            <span class="min-w-0 flex-1 truncate font-mono text-[12px] leading-[18px]" :class="node.uid === selectedUid && 'font-medium'">
              &lt;{{ node.name }}&gt;
            </span>

            <span
              v-if="node.depth === 0"
              class="shrink-0 rounded-sm border border-outline-variant bg-surface px-1 font-mono text-[10px] text-muted"
              >root</span
            >
            <span
              v-else-if="node.inactive"
              class="shrink-0 rounded-sm border border-outline-variant bg-surface px-1 font-mono text-[10px] text-muted"
              >cached</span
            >
            <span v-else-if="node.builtin" class="shrink-0 font-mono text-[10px] text-muted/70">builtin</span>
            <span v-else-if="node.props" class="shrink-0 font-mono text-[10px] text-muted/70 num">{{ node.props }}</span>
          </div>
        </div>
      </div>

      <div v-if="!visible.length" class="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
        <!-- Keep the spinner until the tree is actually on screen; "No components"
             must never show while a build is still in flight. -->
        <Loader2 v-if="treeLoading" class="h-4 w-4 animate-spin text-muted" />
        <p class="font-mono text-[12px] text-muted">{{ treeLoading ? "Building component tree…" : filter ? "No component matches" : "No components" }}</p>
        <p v-if="filter && !treeLoading" class="text-[11px] text-muted/70">Try a component name or file path.</p>
      </div>
    </div>

    <div class="flex h-6 shrink-0 items-center justify-between border-t border-outline-variant px-2 font-mono text-[10px] text-muted num">
      <span>{{ visible.length }} / {{ tree.length }} nodes</span>
      <span class="truncate pl-2">{{ selectedUid ? `uid ${selectedUid}` : "—" }}</span>
    </div>
  </aside>

  <Teleport to="body">
    <div
      v-if="menu"
      class="anim-menu-in fixed z-[120] w-44 overflow-hidden rounded border border-outline-variant bg-surface py-1 shadow-[0_10px_30px_rgba(0,0,0,0.3)]"
      :style="{ left: `${menu.x}px`, top: `${menu.y}px` }"
      @click.stop
    >
      <div class="border-b border-outline-variant px-2 pb-1 pt-0.5 font-mono text-[10px] text-muted">{{ shortFile(menu.node.file) || menu.node.name }}</div>
      <button class="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-surface-dim" @click="menuAction('inspect')">
        <Crosshair class="h-3 w-3 text-muted" /> Select component
      </button>
      <button class="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-surface-dim" @click="menuAction('reveal')">
        <ChevronRight class="h-3 w-3 text-muted" /> Reveal in page
      </button>
      <button class="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-surface-dim" @click="menuAction('copy-name')">
        <Copy class="h-3 w-3 text-muted" /> Copy name
      </button>
      <button class="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-surface-dim" @click="menuAction('copy-file')">
        <Copy class="h-3 w-3 text-muted" /> Copy file path
      </button>
      <div class="my-1 border-t border-outline-variant" />
      <button class="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-surface-dim" @click="menuAction('expand')">Expand subtree</button>
      <button class="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-surface-dim" @click="menuAction('collapse')">Collapse subtree</button>
    </div>
  </Teleport>
</template>