<script setup lang="ts">
import { computed, ref } from "vue";
import { Boxes, Play, Search, X } from "lucide-vue-next";
import ValueList from "@components/inspector/ValueList.vue";
import JsonEditorDialog from "@components/json/JsonEditorDialog.vue";
import Button from "@ui/button/Button.vue";
import Reveal from "@ui/motion/Reveal.vue";
import {
  callAction,
  loadStore,
  loadStores,
  setStoreValue,
  storeDetails,
  storeId,
  stores,
  storesLoading,
} from "@composables/useInspector";
import { cx } from "@lib/utils";

type TabId = "state" | "getters" | "actions";
const tab = ref<TabId>("state");
const filter = ref("");
const runArgs = ref<Record<string, string>>({});

const filtered = computed(() => {
  const query = filter.value.trim().toLowerCase();
  return stores.value.filter((store) => !query || store.name.toLowerCase().includes(query));
});

const current = computed(() => stores.value.find((store) => store.id === storeId.value) || null);

const jsonOpen = ref(false);
const jsonTitle = ref("");
const jsonValue = ref<unknown>(null);
const jsonPath = ref<Array<string | number>>([]);

function openJson(section: string, path: Array<string | number>, value: unknown) {
  jsonPath.value = path;
  jsonTitle.value = `${section}.${path.join(".")}`;
  jsonValue.value = value;
  jsonOpen.value = true;
}

async function applyJson(value: unknown) {
  await setStoreValue(jsonPath.value, value);
}

async function run(action: string) {
  const raw = runArgs.value[action]?.trim();
  let args: unknown[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      args = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return;
    }
  }
  await callAction(action, args);
}
</script>

<template>
  <section class="flex min-h-0 flex-1">
    <aside class="flex w-60 shrink-0 flex-col border-r border-outline-variant bg-surface-low">
      <div class="flex items-center gap-1 border-b border-outline-variant px-2 py-1.5">
        <div class="relative flex-1">
          <Search class="pointer-events-none absolute left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted" />
          <input
            v-model="filter"
            placeholder="Filter stores..."
            class="h-7 w-full rounded border border-outline-variant bg-surface pl-6 pr-2 font-sans text-[11px] outline-none placeholder:text-muted/80 focus:border-primary/60"
          />
          <button v-if="filter" class="absolute right-1 top-1/2 -translate-y-1/2 text-muted" @click="filter = ''"><X class="h-3 w-3" /></button>
        </div>
        <button class="flex h-7 w-6 items-center justify-center rounded-sm text-muted hover:bg-container hover:text-on-surface" title="Reload stores" @click="loadStores">
          <Play class="h-3 w-3" />
        </button>
      </div>

      <nav class="flex-1 overflow-y-auto p-1">
        <Reveal v-for="(store, index) in filtered" :key="`${store.appId}-${store.id}`" :index="index">
          <button
            type="button"
            :class="
              cx(
                'flex h-8 w-full items-center justify-between rounded-sm px-2 text-left font-mono text-[12px] transition-colors duration-100',
                store.id === storeId ? 'bg-container-high text-on-surface' : 'text-muted hover:bg-surface-dim hover:text-on-surface',
              )
            "
            @click="loadStore(store.id, store.appId)"
          >
            <span class="truncate">{{ store.name }}</span>
            <span class="ml-1 shrink-0 font-mono text-[10px] text-muted num">{{ store.stateCount }}</span>
          </button>
        </Reveal>

        <div v-if="!filtered.length" class="px-2 py-6 text-center text-[11px] text-muted">
          {{ storesLoading ? "Reading stores…" : "No Pinia store" }}
        </div>
      </nav>

      <div class="flex h-6 shrink-0 items-center justify-between border-t border-outline-variant px-2 font-mono text-[10px] text-muted num">
        <span>{{ stores.length }} stores</span>
        <span>pinia</span>
      </div>
    </aside>

    <main class="flex min-w-0 flex-1 flex-col bg-surface">
      <template v-if="storeDetails">
        <header class="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-outline-variant px-3">
          <div class="flex min-w-0 items-center gap-2">
            <span class="truncate font-mono text-[13px] font-semibold">{{ storeDetails.name }}</span>
            <span class="shrink-0 rounded-sm border border-outline-variant bg-surface-low px-1 font-mono text-[10px] text-muted">$id: "{{ storeDetails.id }}"</span>
          </div>
          <span class="hidden text-[11px] text-muted sm:inline">Double-click a state value to mutate the store</span>
        </header>

        <div class="flex h-8 shrink-0 items-center gap-3 border-b border-outline-variant px-3" role="tablist">
          <button
            v-for="item in [
              { id: 'state' as TabId, label: 'State', count: storeDetails.state.count },
              { id: 'getters' as TabId, label: 'Getters', count: storeDetails.getters.count },
              { id: 'actions' as TabId, label: 'Actions', count: storeDetails.actions.length },
            ]"
            :key="item.id"
            class="flex h-full items-center gap-1 border-b-2 text-[11px]"
            :class="tab === item.id ? 'border-primary font-medium text-on-surface' : 'border-transparent text-muted hover:text-on-surface'"
            @click="tab = item.id"
          >
            {{ item.label }}
            <span class="font-mono text-[10px] text-muted num">{{ item.count }}</span>
          </button>
        </div>

        <ValueList
          v-if="tab === 'state'"
          :section="storeDetails.state"
          section-key="state"
          empty-text="Empty store state"
          hint="Edits are written through $state and stay reactive"
          allow-remove
          @commit="(_section, path, value, remove) => setStoreValue(path, value, remove)"
          @json="openJson"
        />
        <ValueList
          v-else-if="tab === 'getters'"
          :section="storeDetails.getters"
          section-key="getters"
          empty-text="No getters"
          hint="Computed values are read-only"
          @commit="() => undefined"
        />
        <div v-else class="flex-1 overflow-y-auto">
          <Reveal v-for="(action, index) in storeDetails.actions" :key="action.name" :index="index">
            <div class="flex items-center gap-2 border-b border-outline-variant px-3 py-1.5">
              <span class="w-40 shrink-0 truncate font-mono text-[12px] text-on-surface">{{ action.name }}()</span>
              <input
                v-model="runArgs[action.name]"
                placeholder="args JSON e.g. [1]"
                class="h-6 min-w-0 flex-1 rounded-sm border border-outline-variant bg-surface px-1.5 font-mono text-[11px] outline-none focus:border-primary"
              />
              <Button variant="secondary" size="xs" @click="run(action.name)"><Play class="h-3 w-3" /> Run</Button>
            </div>
          </Reveal>
          <div v-if="!storeDetails.actions.length" class="flex flex-col items-center justify-center gap-1 p-8 text-center">
            <p class="font-mono text-[12px] text-muted">No actions</p>
            <p class="text-[11px] text-muted/70">This store only holds state.</p>
          </div>
        </div>
      </template>

      <div v-else class="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <Boxes class="h-5 w-5 text-muted" />
        <p class="text-[13px] font-medium">No Pinia store selected</p>
        <p class="text-[11px] text-muted">Install Pinia and mount a store to inspect it here.</p>
        <Button variant="secondary" size="sm" @click="loadStores">Reload stores</Button>
      </div>
    </main>

    <JsonEditorDialog v-model:open="jsonOpen" :title="jsonTitle" :value="jsonValue" @apply="applyJson" />
  </section>
</template>