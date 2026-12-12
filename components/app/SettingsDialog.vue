<script setup lang="ts">
import { BookOpen, ExternalLink, Keyboard } from "lucide-vue-next";
import { motion } from "motion-v";
import { springLayout } from "@lib/motion";
import Reveal from "@ui/motion/Reveal.vue";
import DialogShell from "@ui/dialog/DialogShell.vue";
import Switch from "@ui/switch/Switch.vue";
import { autoRefresh, hideBuiltins, setAutoRefresh, setHideBuiltins, theme, toggleTheme } from "@composables/useInspector";
import { cx } from "@lib/utils";

const open = defineModel<boolean>("open", { default: false });
</script>

<template>
  <DialogShell v-model:open="open" title="Settings" width="min(460px, 92vw)">
    <header class="flex shrink-0 items-center justify-between border-b border-outline-variant px-3 py-2">
      <span class="text-[12px] font-semibold">Settings</span>
      <button
        class="rounded-sm px-1 text-[11px] text-muted transition-colors duration-150 hover:text-on-surface"
        @click="open = false"
      >
        Close
      </button>
    </header>

    <div class="min-h-0 flex-1 divide-y divide-outline-variant overflow-y-auto">
      <Reveal :delay="0.08" class="flex items-center justify-between px-3 py-3">
        <div>
          <p class="text-[12px] font-medium">Appearance</p>
          <p class="text-[11px] text-muted">Hairline surfaces, zinc neutrals.</p>
        </div>
        <div class="relative flex items-center gap-0.5 rounded border border-outline-variant bg-container p-0.5">
          <button
            v-for="option in ['light', 'dark']"
            :key="option"
            type="button"
            :class="
              cx(
                'relative h-6 rounded-sm px-2 text-[11px] capitalize transition-colors duration-150',
                theme === option ? 'text-on-surface' : 'text-muted hover:text-on-surface',
              )
            "
            @click="theme !== option && toggleTheme()"
          >
            <motion.span
              v-if="theme === option"
              layout-id="vi-theme-pill"
              class="absolute inset-0 rounded-sm border border-outline-variant bg-surface"
              :transition="springLayout"
            />
            <span class="relative z-10">{{ option }}</span>
          </button>
        </div>
      </Reveal>

      <Reveal :delay="0.115" class="flex items-center justify-between px-3 py-3">
        <div>
          <p class="text-[12px] font-medium">Live tree updates</p>
          <p class="text-[11px] text-muted">Refresh when components mount or unmount.</p>
        </div>
        <Switch :model-value="autoRefresh" @update:model-value="setAutoRefresh" />
      </Reveal>

      <Reveal :delay="0.15" class="flex items-center justify-between px-3 py-3">
        <div>
          <p class="text-[12px] font-medium">Hide built-in wrappers</p>
          <p class="text-[11px] text-muted">KeepAlive, Suspense and Transition nodes.</p>
        </div>
        <Switch :model-value="hideBuiltins" @update:model-value="setHideBuiltins" />
      </Reveal>

      <Reveal :delay="0.185" class="px-3 py-3">
        <p class="mb-2 flex items-center gap-1.5 text-[12px] font-medium"><Keyboard class="h-3.5 w-3.5 text-muted" /> Shortcuts</p>
        <dl class="grid grid-cols-[1fr_auto] gap-y-1.5 font-mono text-[11px] text-muted">
          <dt>Focus filter</dt><dd>/</dd>
          <dt>Move selection</dt><dd>↑ / ↓</dd>
          <dt>Expand / collapse</dt><dd>→ / ←</dd>
          <dt>Reveal in page</dt><dd>Enter</dd>
          <dt>Element picker</dt><dd>Ctrl+Shift+C</dd>
        </dl>
      </Reveal>

      <Reveal :delay="0.22" class="flex items-center justify-between px-3 py-3 text-[11px] text-muted">
        <span class="flex items-center gap-1.5"><BookOpen class="h-3.5 w-3.5" /> Vue Inspector 1.0.0</span>
        <a class="flex items-center gap-1 transition-colors duration-150 hover:text-on-surface" href="https://vuejs.org" target="_blank" rel="noreferrer">Vue docs <ExternalLink class="h-3 w-3" /></a>
      </Reveal>
    </div>
  </DialogShell>
</template>