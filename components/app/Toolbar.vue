<script setup lang="ts">
import { ref } from "vue";
import { Crosshair, Moon, RefreshCw, Settings, Sun } from "lucide-vue-next";
import { motion } from "motion-v";
import { springLayout, springSnap } from "@lib/motion";
import AppSwitcher from "@components/app/AppSwitcher.vue";
import ToolButton from "@components/app/ToolButton.vue";
import Tip from "@ui/tip/Tip.vue";
import SettingsDialog from "@components/app/SettingsDialog.vue";
import {
  activeModule,
  apps,
  componentCount,
  connected,
  currentApp,
  latency,
  loadRouter,
  loadStores,
  pickerActive,
  refreshApps,
  refreshTree,
  startPicker,
  stopPicker,
  theme,
  toggleTheme,
  vue,
} from "@composables/useInspector";
import { cx } from "@lib/utils";
import type { ModuleId } from "@composables/useInspector";

const settingsOpen = ref(false);

const allModules: Array<{ id: ModuleId; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "components", label: "Components" },
  { id: "pinia", label: "Pinia" },
  { id: "router", label: "Vue Router" },
];

const modules = allModules;

function moduleEnabled(id: ModuleId): boolean {
  if (id === "pinia") return !!currentApp.value?.pinia;
  if (id === "router") return !!currentApp.value?.router;
  return true;
}

async function switchModule(id: ModuleId) {
  if (!moduleEnabled(id)) return;
  activeModule.value = id;
  if (id === "components") await refreshTree();
  if (id === "pinia") await loadStores();
  if (id === "router") await loadRouter();
}

async function refreshAll() {
  await refreshApps(true);
  await refreshTree();
}

async function togglePicker() {
  if (pickerActive.value) await stopPicker();
  else await startPicker();
}
</script>

<template>
  <header class="flex h-10 shrink-0 items-center justify-between border-b border-outline-variant bg-surface px-2.5">
    <div class="flex min-w-0 items-center gap-2">
      <AppSwitcher />
      <span class="hidden shrink-0 font-mono text-[10px] text-muted num md:inline">
        {{ apps.length }} {{ apps.length === 1 ? "app" : "apps" }} · {{ componentCount }} components
      </span>
      <span class="hidden h-4 w-px shrink-0 bg-outline-variant md:block" />
      <nav class="flex items-center gap-0.5 rounded border border-outline-variant bg-container p-0.5 text-[11px]" aria-label="Vue Inspector modules">
        <motion.button
          v-for="item in modules"
          :key="item.id"
          type="button"
          :disabled="!moduleEnabled(item.id)"
          :title="moduleEnabled(item.id) ? '' : 'Not installed on this application'"
          :class="
            cx(
              'relative h-6 rounded-sm px-2 font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40',
              activeModule === item.id ? 'text-on-surface' : 'text-muted hover:text-on-surface',
            )
          "
          :while-press="{ scale: 0.95 }"
          :transition="springSnap"
          @click="switchModule(item.id)"
        >
          <motion.span
            v-if="activeModule === item.id"
            layout-id="vi-module-pill"
            class="absolute inset-0 rounded-sm border border-outline-variant bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.16)]"
            :transition="springLayout"
          />
          <span class="relative z-10">{{ item.label }}</span>
        </motion.button>
      </nav>
    </div>

    <div class="flex shrink-0 items-center gap-1">
      <span
        class="mr-1 hidden items-center gap-1 rounded-sm px-1.5 py-0.5 text-[10px] font-medium sm:inline-flex"
        :class="
          connected && vue.detected
            ? 'bg-success-container text-success-fg'
            : connected
              ? 'bg-warning-container text-warning-fg'
              : 'bg-danger-container text-danger-fg'
        "
        :title="connected ? `Bridge round-trip ${latency} ms` : 'The page runtime is not answering'"
      >
        <span class="h-1 w-1 rounded-full" :class="vue.detected ? 'bg-vue' : 'bg-muted'" />
        {{ connected ? (vue.detected ? "Live" : "No Vue") : "Offline" }}
        <span v-if="connected" class="font-mono num opacity-70">{{ latency }}ms</span>
      </span>

      <Tip :content="pickerActive ? 'Cancel element picker' : 'Inspect element'">
        <ToolButton :active="pickerActive" title="Inspect element" aria-label="Inspect element" @click="togglePicker">
          <Crosshair class="h-3.5 w-3.5" />
        </ToolButton>
      </Tip>
      <Tip content="Refresh components">
        <ToolButton title="Refresh components" aria-label="Refresh components" @click="refreshAll">
          <RefreshCw class="h-3.5 w-3.5" />
        </ToolButton>
      </Tip>
      <Tip :content="theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'">
        <ToolButton title="Toggle theme" aria-label="Toggle theme" @click="toggleTheme">
          <motion.span
            :key="theme"
            class="flex"
            :initial="{ rotate: -70, scale: 0.6, opacity: 0 }"
            :animate="{ rotate: 0, scale: 1, opacity: 1 }"
            :transition="springSnap"
          >
            <Sun v-if="theme === 'dark'" class="h-3.5 w-3.5" />
            <Moon v-else class="h-3.5 w-3.5" />
          </motion.span>
        </ToolButton>
      </Tip>
      <Tip content="Settings">
        <ToolButton title="Settings" aria-label="Settings" @click="settingsOpen = true">
          <Settings class="h-3.5 w-3.5" />
        </ToolButton>
      </Tip>
    </div>

    <SettingsDialog v-model:open="settingsOpen" />
  </header>
</template>