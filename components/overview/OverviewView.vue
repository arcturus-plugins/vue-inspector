<script setup lang="ts">
import { computed } from "vue";
import { Activity, ArrowRight, Boxes, Cpu, Route, Zap } from "lucide-vue-next";
import Button from "@ui/button/Button.vue";
import Reveal from "@ui/motion/Reveal.vue";
import { activeModule, apps, componentCount, currentApp, latency, loadRouter, loadStores, page, refreshApps, refreshTree, tree, vue } from "@composables/useInspector";

const app = computed(() => currentApp.value);

/** Only claim an API style when the sampled components actually showed one. */
const apiLabel = computed(() => {
  switch (app.value?.api) {
    case "composition":
      return "Composition API";
    case "options":
      return "Options API";
    case "mixed":
      return "Composition + Options";
    default:
      return "";
  }
});

const treeDepthLabel = computed(() => {
  const max = tree.value.reduce((acc, node) => Math.max(acc, node.depth), 0);
  return max ? `depth ${max}` : "empty";
});

const plugins = computed(() => {
  const list: Array<{ label: string; module: "pinia" | "router"; version: string }> = [];
  if (app.value?.pinia) list.push({ label: "pinia", module: "pinia", version: app.value.piniaVersion || "" });
  if (app.value?.router) list.push({ label: "vue-router", module: "router", version: app.value.routerVersion || "" });
  return list;
});

async function jump(module: "components" | "pinia" | "router") {
  if (module === "pinia" && !app.value?.pinia) return;
  if (module === "router" && !app.value?.router) return;
  activeModule.value = module;
  if (module === "components") await refreshTree();
  if (module === "pinia") await loadStores();
  if (module === "router") await loadRouter();
}

async function rescan() {
  await refreshApps();
  await refreshTree();
}
</script>

<template>
  <section class="flex-1 overflow-y-auto bg-surface p-4">
    <div class="mx-auto flex max-w-3xl flex-col gap-4">
      <div class="flex items-start justify-between gap-3 border-b border-outline-variant pb-3">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-[16px] font-semibold tracking-[-0.2px]">Application Overview</h1>
            <span class="rounded-sm bg-success-container px-1.5 py-0.5 font-mono text-[10px] text-success-fg">Runtime Active</span>
          </div>
          <p class="mt-1 text-[11px] text-muted">
            {{ apps.length }} Vue application{{ apps.length === 1 ? "" : "s" }} mounted on
            <code class="font-mono text-[11px] text-on-surface">{{ page.url || "this page" }}</code>
          </p>
        </div>
        <div class="flex items-center gap-1.5">
          <Button variant="secondary" size="sm" @click="rescan">Re-detect</Button>
          <Button variant="primary" size="sm" @click="jump('components')">Inspect Components</Button>
        </div>
      </div>

      <div class="divide-y divide-outline-variant overflow-hidden rounded border border-outline-variant">
        <div class="grid min-h-8 grid-cols-[160px_1fr] items-center gap-2 px-3 py-1.5">
          <span class="text-[11px] text-muted">App name / mount</span>
          <span class="font-mono text-[12px]">{{ app?.name || "—" }} <span class="text-muted">{{ app?.mount || "" }}</span></span>
        </div>
        <div class="grid min-h-8 grid-cols-[160px_1fr] items-center gap-2 px-3 py-1.5">
          <span class="text-[11px] text-muted">Vue version</span>
          <span class="flex items-center gap-1.5 font-mono text-[12px]">
            <span class="num">{{ vue.version || app?.version || "—" }}</span>
            <span v-if="apiLabel" class="rounded-sm border border-outline-variant px-1 font-mono text-[10px] font-normal text-muted">{{ apiLabel }}</span>
          </span>
        </div>
        <div class="grid min-h-8 grid-cols-[160px_1fr] items-center gap-2 px-3 py-1.5">
          <span class="text-[11px] text-muted">Components</span>
          <span class="flex items-center gap-2 font-mono text-[12px] num">
            {{ componentCount }} nodes
            <span class="text-muted">· {{ treeDepthLabel }}</span>
          </span>
        </div>
        <div class="grid min-h-8 grid-cols-[160px_1fr] items-center gap-2 px-3 py-1.5">
          <span class="text-[11px] text-muted">Installed plugins</span>
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              v-for="plugin in plugins"
              :key="plugin.label"
              type="button"
              class="rounded-sm border border-outline-variant bg-container px-1.5 py-0.5 font-mono text-[10px] hover:border-primary/50"
              @click="jump(plugin.module)"
            >
              {{ plugin.label }}<span v-if="plugin.version" class="text-muted"> v{{ plugin.version }}</span> <ArrowRight class="ml-0.5 inline h-2.5 w-2.5" />
            </button>
            <span v-if="!plugins.length" class="font-mono text-[11px] text-muted">none detected</span>
          </div>
        </div>
        <div class="grid min-h-8 grid-cols-[160px_1fr] items-center gap-2 px-3 py-1.5">
          <span class="text-[11px] text-muted">Inspector bridge</span>
          <span class="flex items-center gap-1.5 font-mono text-[12px]">
            <Zap class="h-3 w-3 text-vue" />
            direct instance access
            <span class="text-muted">· {{ latency }} ms round-trip</span>
          </span>
        </div>
      </div>

      <div class="grid gap-2 sm:grid-cols-3">
        <Reveal :index="0" class="flex">
          <button class="card-lift flex w-full flex-col gap-1 rounded border border-outline-variant bg-surface-low p-2.5 text-left hover:border-primary/40" @click="jump('components')">
            <Boxes class="h-4 w-4 text-muted" />
            <span class="text-[12px] font-medium">Component tree</span>
            <span class="text-[10px] text-muted">Props, state, provide/inject and emits.</span>
          </button>
        </Reveal>
        <Reveal :index="1" class="flex">
          <button
            :disabled="!app?.pinia"
            class="card-lift flex w-full flex-col gap-1 rounded border border-outline-variant bg-surface-low p-2.5 text-left hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-outline-variant"
            @click="jump('pinia')"
          >
            <Cpu class="h-4 w-4 text-muted" />
            <span class="flex items-center gap-1.5 text-[12px] font-medium">
              Pinia stores
              <span v-if="!app?.pinia" class="rounded-sm bg-container px-1 py-px font-mono text-[9px] font-normal text-muted">not installed</span>
            </span>
            <span class="text-[10px] text-muted">Mutate state, inspect getters, run actions.</span>
          </button>
        </Reveal>
        <Reveal :index="2" class="flex">
          <button
            :disabled="!app?.router"
            class="card-lift flex w-full flex-col gap-1 rounded border border-outline-variant bg-surface-low p-2.5 text-left hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-outline-variant"
            @click="jump('router')"
          >
            <Route class="h-4 w-4 text-muted" />
            <span class="flex items-center gap-1.5 text-[12px] font-medium">
              Vue Router
              <span v-if="!app?.router" class="rounded-sm bg-container px-1 py-px font-mono text-[9px] font-normal text-muted">not installed</span>
            </span>
            <span class="text-[10px] text-muted">Routes, current route and navigation.</span>
          </button>
        </Reveal>
      </div>

      <Reveal :index="3">
        <div class="flex items-center gap-2 rounded border border-outline-variant bg-surface-low px-3 py-2 text-[11px] text-muted">
          <Activity class="h-3.5 w-3.5 text-vue" />
          Live updates stream from the page through a batched bridge; the tree refreshes only when the DOM structure changes.
        </div>
      </Reveal>
    </div>
  </section>
</template>