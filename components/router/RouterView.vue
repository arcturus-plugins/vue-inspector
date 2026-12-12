<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ArrowLeft, ArrowRight, CornerDownRight, Route, Search } from "lucide-vue-next";
import Button from "@ui/button/Button.vue";
import Reveal from "@ui/motion/Reveal.vue";
import { jsonStringify } from "@lib/utils";
import {
  appId,
  loadRouter,
  navigate,
  routeHistory,
  routerHistory,
  routerInfo,
  routerLoading,
} from "@composables/useInspector";
import { formatTime } from "@lib/utils";

const filter = ref("");
const target = ref("");

const routes = computed(() => {
  const query = filter.value.trim().toLowerCase();
  const list = routerInfo.value?.routes || [];
  return query ? list.filter((route) => route.path.toLowerCase().includes(query) || route.name.toLowerCase().includes(query)) : list;
});

const current = computed(() => routerInfo.value?.current || null);

watch(
  () => current.value?.fullPath,
  (value) => {
    if (value) target.value = value;
  },
  { immediate: true },
);

watch(appId, () => loadRouter());

function human(value: unknown): string {
  const text = jsonStringify(value, 0);
  return text.length > 120 ? text.slice(0, 120) + "…" : text;
}

async function go() {
  if (!target.value.trim()) return;
  await navigate(target.value.trim());
}
</script>

<template>
  <section class="flex min-h-0 flex-1">
    <aside class="flex w-60 shrink-0 flex-col border-r border-outline-variant bg-surface-low">
      <div class="border-b border-outline-variant px-2 py-1.5">
        <div class="relative">
          <Search class="pointer-events-none absolute left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted" />
          <input
            v-model="filter"
            placeholder="Filter routes..."
            class="h-7 w-full rounded border border-outline-variant bg-surface pl-6 pr-2 font-sans text-[11px] outline-none placeholder:text-muted/80 focus:border-primary/60"
          />
        </div>
      </div>
      <nav class="flex-1 overflow-y-auto p-1">
        <Reveal v-for="(route, index) in routes" :key="route.path" :index="index">
          <button
            type="button"
            class="flex h-7 w-full items-center gap-1.5 rounded-sm pr-1.5 text-left font-mono text-[11px] transition-colors duration-100"
            :class="route.matched ? 'bg-container-high text-on-surface' : 'text-muted hover:bg-surface-dim hover:text-on-surface'"
            :style="{ paddingLeft: `${6 + Math.min(route.depth, 5) * 10}px` }"
            :title="route.name ? `${route.path} · ${route.name}` : route.path"
            @click="target = route.path"
            @dblclick="navigate(route.path)"
          >
            <span class="min-w-0 flex-1 truncate">{{ route.path }}</span>
            <span v-if="route.redirect" class="shrink-0 text-[9px] text-muted">↪</span>
            <span v-if="route.matched" class="h-1.5 w-1.5 shrink-0 rounded-full bg-vue" />
          </button>
        </Reveal>
        <div v-if="!routes.length" class="px-2 py-6 text-center text-[11px] text-muted">
          {{ routerLoading ? "Reading routes…" : "No registered route" }}
        </div>
      </nav>
      <div class="flex h-6 shrink-0 items-center justify-between border-t border-outline-variant px-2 font-mono text-[10px] text-muted num">
        <span>{{ routes.length }} routes</span>
        <span>{{ routerInfo?.mode || "router" }}</span>
      </div>
    </aside>

    <main class="flex min-w-0 flex-1 flex-col overflow-y-auto bg-surface">
      <template v-if="routerInfo?.available">
        <Reveal :index="0">
        <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-outline-variant px-3 py-2">
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-medium uppercase tracking-wider text-muted">Current route ($route)</span>
            <span v-if="current?.name" class="rounded-sm border border-outline-variant bg-surface-low px-1 font-mono text-[10px] text-muted">{{ current.name }}</span>
          </div>
          <div class="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" title="Back" @click="routerHistory('back')"><ArrowLeft class="h-3.5 w-3.5" /></Button>
            <Button variant="ghost" size="icon-sm" title="Forward" @click="routerHistory('forward')"><ArrowRight class="h-3.5 w-3.5" /></Button>
            <input
              v-model="target"
              placeholder="/path"
              class="h-7 w-48 rounded border border-outline-variant bg-surface px-2 font-mono text-[11px] outline-none focus:border-primary"
              @keydown.enter="go"
            />
            <Button variant="primary" size="xs" @click="go">Navigate</Button>
          </div>
        </div>
        </Reveal>

        <div class="p-3">
          <Reveal :index="1">
          <div class="overflow-hidden rounded border border-outline-variant bg-surface">
            <div class="grid min-h-8 grid-cols-[110px_1fr] items-center gap-2 border-b border-outline-variant px-3 py-1.5">
              <span class="text-[11px] text-muted">fullPath</span>
              <span class="truncate font-mono text-[11px] text-syntax-string">{{ current ? `"${current.fullPath}"` : "—" }}</span>
            </div>
            <div class="grid min-h-8 grid-cols-[110px_1fr] items-center gap-2 border-b border-outline-variant px-3 py-1.5">
              <span class="text-[11px] text-muted">path</span>
              <span class="truncate font-mono text-[11px] text-syntax-string">{{ current ? `"${current.path}"` : "—" }}</span>
            </div>
            <div class="grid min-h-8 grid-cols-[110px_1fr] items-center gap-2 border-b border-outline-variant px-3 py-1.5">
              <span class="text-[11px] text-muted">params</span>
              <span class="truncate font-mono text-[11px]">{{ current ? human(current.params) : "—" }}</span>
            </div>
            <div class="grid min-h-8 grid-cols-[110px_1fr] items-center gap-2 border-b border-outline-variant px-3 py-1.5">
              <span class="text-[11px] text-muted">query</span>
              <span class="truncate font-mono text-[11px]">{{ current ? human(current.query) : "—" }}</span>
            </div>
            <div class="grid min-h-8 grid-cols-[110px_1fr] items-center gap-2 px-3 py-1.5">
              <span class="text-[11px] text-muted">meta</span>
              <span class="truncate font-mono text-[11px]">{{ current ? human(current.meta) : "—" }}</span>
            </div>
          </div>
          </Reveal>

          <Reveal :index="2">
          <div class="mt-4">
            <div class="mb-1.5 flex items-center justify-between">
              <span class="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted">
                <CornerDownRight class="h-3 w-3" /> Navigation history
              </span>
              <span class="font-mono text-[10px] text-muted num">{{ routeHistory.length }} entries</span>
            </div>
            <div v-if="routeHistory.length" class="divide-y divide-outline-variant rounded border border-outline-variant">
              <Reveal v-for="(entry, index) in routeHistory.slice(0, 12)" :key="`${entry.time}-${index}`" :index="index">
                <div class="flex items-center gap-2 px-2 py-1 font-mono text-[10px]">
                  <span class="w-16 shrink-0 text-muted num">{{ formatTime(entry.time) }}</span>
                  <span class="w-14 shrink-0 text-muted">{{ entry.direction }}</span>
                  <span class="truncate text-syntax-string">{{ entry.path }}</span>
                </div>
              </Reveal>
            </div>
            <p v-else class="rounded border border-dashed border-outline-variant px-3 py-4 text-center text-[11px] text-muted">
              Navigations in the app are captured here.
            </p>
          </div>
          </Reveal>
        </div>
      </template>

      <div v-else class="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <Route class="h-5 w-5 text-muted" />
        <p class="text-[13px] font-medium">Vue Router is not installed</p>
        <p class="text-[11px] text-muted">This application was mounted without vue-router.</p>
        <Button variant="secondary" size="sm" @click="loadRouter">Detect again</Button>
      </div>
    </main>
  </section>
</template>