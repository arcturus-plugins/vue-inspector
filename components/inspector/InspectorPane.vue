<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Braces, Copy, Crosshair, Loader2, MousePointer2, RefreshCw } from "lucide-vue-next";
import { motion } from "motion-v";
import { toast } from "vue-sonner";
import { springLayout } from "@lib/motion";
import OverviewTab from "@components/inspector/OverviewTab.vue";
import EventsTab from "@components/inspector/EventsTab.vue";
import DomTab from "@components/inspector/DomTab.vue";
import ValueList from "@components/inspector/ValueList.vue";
import JsonEditorDialog from "@components/json/JsonEditorDialog.vue";
import Button from "@ui/button/Button.vue";
import Tip from "@ui/tip/Tip.vue";
import {
  componentError,
  details,
  detailsLoading,
  editSectionJson,
  editValue,
  eventsForComponent,
  pickerActive,
  reloadDetails,
  reveal,
  selectedUid,
  select,
  startPicker,
  stopPicker,
} from "@composables/useInspector";
import { jsonStringify, shortFile } from "@lib/utils";

type TabId = "overview" | "props" | "state" | "attrs" | "provide" | "events" | "dom";
type JsonTarget = { kind: "value"; section: string; path: Array<string | number> } | { kind: "section"; section: string };

const tab = ref<TabId>("overview");
const jsonOpen = ref(false);
const jsonTitle = ref("");
const jsonValue = ref<unknown>(null);
const jsonTarget = ref<JsonTarget | null>(null);

// Selecting a different component opens its Overview (the first tab), matching
// the official DevTools; a manual tab choice only sticks for the current component.
watch(selectedUid, (uid) => {
  if (uid) tab.value = "overview";
});

const tabs = computed(() => {
  const data = details.value;
  const attrs = data?.sections.attrs.count ?? 0;
  return [
    { id: "overview" as TabId, label: "Overview", count: null as number | null },
    { id: "props" as TabId, label: "Props", count: data?.sections.props.count ?? null },
    { id: "state" as TabId, label: "State", count: data?.sections.state.count ?? null },
    // Attrs only exist when the parent render passes something down.
    ...(attrs ? [{ id: "attrs" as TabId, label: "Attrs", count: attrs as number | null }] : []),
    { id: "provide" as TabId, label: "Provide / Inject", count: data?.sections.provide.count ?? null },
    { id: "events" as TabId, label: "Events", count: eventsForComponent(selectedUid.value).length || null },
    { id: "dom" as TabId, label: "DOM", count: null },
  ];
});

const sectionForTab = computed(() => (tab.value === "props" ? "props" : tab.value === "state" ? "state" : tab.value === "provide" ? "provide" : ""));
const sectionData = computed(() => {
  if (!details.value) return null;
  if (tab.value === "props") return details.value.sections.props;
  if (tab.value === "state") return details.value.sections.state;
  if (tab.value === "attrs") return details.value.sections.attrs;
  if (tab.value === "provide") return details.value.sections.provide;
  return null;
});

function openRowJson(section: string, path: Array<string | number>, value: unknown) {
  jsonTarget.value = { kind: "value", section, path };
  jsonTitle.value = `${section}.${path.join(".")}`;
  jsonValue.value = value;
  jsonOpen.value = true;
}

function openSectionJson(section: string) {
  if (!details.value) return;
  const data = section === "props" ? details.value.sections.props : section === "state" ? details.value.sections.state : details.value.sections.provide;
  const object: Record<string, unknown> = {};
  for (const entry of data.entries) object[entry.key] = entry.value;
  jsonTarget.value = { kind: "section", section };
  jsonTitle.value = `${section} · whole section`;
  jsonValue.value = object;
  jsonOpen.value = true;
}

async function applyJson(value: unknown) {
  const target = jsonTarget.value;
  if (!target) return;
  if (target.kind === "value") {
    await editValue(target.section, target.path, value);
    return;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    toast.error("Section JSON must be an object");
    return;
  }
  await editSectionJson(target.section, value as Record<string, unknown>, false);
}

function commit(section: string, path: Array<string | number>, value: unknown, remove: boolean) {
  editValue(section, path, value, remove);
}

function copyInfo() {
  if (!details.value) return;
  const payload = {
    name: details.value.name,
    uid: details.value.uid,
    file: details.value.file,
    selector: details.value.selector,
    parents: details.value.parents.map((item) => item.name),
  };
  navigator.clipboard?.writeText(jsonStringify(payload)).catch(() => undefined);
  toast.success("Component info copied", { duration: 1200 });
}

async function togglePicker() {
  if (pickerActive.value) await stopPicker();
  else await startPicker();
}
</script>

<template>
  <section class="flex min-w-0 flex-1 flex-col bg-surface">
    <template v-if="details">
      <header class="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-outline-variant px-3">
        <div class="flex min-w-0 items-center gap-2">
          <motion.span
            :key="details.uid"
            class="truncate font-mono text-[13px] font-semibold text-on-surface"
            :initial="{ opacity: 0, x: -6 }"
            :animate="{ opacity: 1, x: 0 }"
            :transition="{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }"
            >&lt;{{ details.name }}&gt;</motion.span
          >
          <span class="shrink-0 rounded-sm border border-outline-variant bg-surface-low px-1 font-mono text-[10px] text-muted num">uid {{ details.uid }}</span>
          <span v-if="details.tag" class="hidden shrink-0 rounded-sm border border-outline-variant bg-surface-low px-1 font-mono text-[10px] text-muted sm:inline">&lt;{{ details.tag }}&gt;</span>
        </div>
        <div class="flex min-w-0 items-center gap-1">
          <span class="hidden max-w-64 truncate font-mono text-[10px] text-muted lg:inline" :title="details.file">{{ shortFile(details.file) || "no source file" }}</span>
          <Tip content="Reveal in page">
            <Button variant="ghost" size="icon-sm" @click="reveal(details.uid)"><Crosshair class="h-3.5 w-3.5" /></Button>
          </Tip>
          <Tip content="Copy component info">
            <Button variant="ghost" size="icon-sm" @click="copyInfo"><Copy class="h-3.5 w-3.5" /></Button>
          </Tip>
          <Tip content="Reload values">
            <Button variant="ghost" size="icon-sm" @click="reloadDetails"><RefreshCw class="h-3.5 w-3.5" /></Button>
          </Tip>
        </div>
      </header>

      <div class="flex h-8 shrink-0 items-center justify-between border-b border-outline-variant px-2">
        <div class="no-scrollbar flex h-full min-w-0 flex-1 items-center gap-3 overflow-x-auto overflow-y-hidden" role="tablist">
          <button
            v-for="item in tabs"
            :key="item.id"
            type="button"
            role="tab"
            class="relative flex h-full shrink-0 items-center gap-1 whitespace-nowrap px-0.5 text-[11px] transition-colors duration-150"
            :class="tab === item.id ? 'font-medium text-on-surface' : 'text-muted hover:text-on-surface'"
            @click="tab = item.id"
          >
            {{ item.label }}
            <span v-if="item.count !== null" class="font-mono text-[10px] text-muted num">{{ item.count }}</span>
            <motion.span
              v-if="tab === item.id"
              layout-id="vi-tab-underline"
              class="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-primary"
              :transition="springLayout"
            />
          </button>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <Tip v-if="sectionForTab" content="Edit section as JSON">
            <Button variant="ghost" size="icon-sm" title="Edit section as JSON" aria-label="Edit section as JSON" @click="openSectionJson(sectionForTab)"><Braces class="h-3.5 w-3.5" /></Button>
          </Tip>
        </div>
      </div>

      <div v-if="detailsLoading" class="flex flex-1 items-center justify-center gap-2 font-mono text-[11px] text-muted">
        <Loader2 class="h-3.5 w-3.5 animate-spin" /> Reading component…
      </div>

      <template v-else>
        <div :key="tab" class="anim-pop-in flex min-h-0 flex-1 flex-col">
            <OverviewTab v-if="tab === 'overview'" :details="details" />
            <ValueList
              v-else-if="tab === 'props'"
              :section="sectionData"
              section-key="props"
              empty-text="No props received"
              @commit="commit"
              @json="openRowJson"
            />
            <ValueList
              v-else-if="tab === 'state'"
              :section="sectionData"
              section-key="state"
              empty-text="No reactive state"
              hint="Double-click a value to edit · computed and readonly values are locked"
              allow-remove
              allow-add
              @commit="commit"
              @json="openRowJson"
            />
            <ValueList
              v-else-if="tab === 'attrs'"
              :section="sectionData"
              section-key="attrs"
              empty-text="No attributes passed"
              :hint="sectionData?.note || 'Attributes are read-only here.'"
              @commit="commit"
              @json="openRowJson"
            />
            <ValueList
              v-else-if="tab === 'provide'"
              :section="sectionData"
              section-key="provide"
              empty-text="Nothing provided or injected"
              :hint="sectionData?.note || 'Values provided by this component are editable.'"
              @commit="commit"
              @json="openRowJson"
            />
            <EventsTab v-else-if="tab === 'events'" />
            <DomTab v-else-if="tab === 'dom'" :details="details" />
        </div>
      </template>
    </template>

    <div v-else-if="detailsLoading" class="flex flex-1 items-center justify-center gap-2 font-mono text-[11px] text-muted">
      <Loader2 class="h-3.5 w-3.5 animate-spin" /> Reading component…
    </div>

    <div v-else class="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <div class="flex h-10 w-10 items-center justify-center rounded-md border border-outline-variant bg-container">
        <MousePointer2 class="h-4 w-4 text-muted" />
      </div>
      <div>
        <p class="text-[13px] font-medium text-on-surface">No component selected</p>
        <p class="mt-0.5 text-[11px] text-muted">
          {{ componentError || "Pick a node in the tree or inspect an element on the page." }}
        </p>
      </div>
      <Button variant="primary" size="sm" @click="togglePicker">
        <Crosshair class="h-3.5 w-3.5" />
        {{ pickerActive ? "Cancel picker" : "Inspect element" }}
      </Button>
      <button v-if="componentError" class="text-[11px] text-muted underline hover:text-on-surface" @click="selectedUid && select(selectedUid)">
        Try again
      </button>
    </div>

    <JsonEditorDialog v-model:open="jsonOpen" :title="jsonTitle" :subtitle="details ? `<${details.name}> uid ${details.uid}` : ''" :value="jsonValue" @apply="applyJson" />
  </section>
</template>