<script setup lang="ts">
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from "reka-ui";
import { BookOpen, ExternalLink, Keyboard } from "lucide-vue-next";
import Switch from "@ui/switch/Switch.vue";
import { autoRefresh, hideBuiltins, setAutoRefresh, setHideBuiltins, theme, toggleTheme } from "@composables/useInspector";
import { cx } from "@lib/utils";

const open = defineModel<boolean>("open", { default: false });
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-[100] bg-black/40" />
      <DialogContent
        class="fixed left-1/2 top-1/2 z-[101] flex max-h-[calc(100%_-_1.5rem)] w-[min(460px,92vw)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-md border border-outline-variant bg-surface shadow-[0_18px_60px_rgba(0,0,0,0.35)] outline-none"
      >
        <header class="flex shrink-0 items-center justify-between border-b border-outline-variant px-3 py-2">
          <DialogTitle class="text-[12px] font-semibold">Settings</DialogTitle>
          <button class="text-[11px] text-muted hover:text-on-surface" @click="open = false">Close</button>
        </header>

        <div class="min-h-0 flex-1 divide-y divide-outline-variant overflow-y-auto">
          <section class="flex items-center justify-between px-3 py-3">
            <div>
              <p class="text-[12px] font-medium">Appearance</p>
              <p class="text-[11px] text-muted">Hairline surfaces, zinc neutrals.</p>
            </div>
            <div class="flex items-center gap-0.5 rounded border border-outline-variant bg-container p-0.5">
              <button
                v-for="option in ['light', 'dark']"
                :key="option"
                type="button"
                :class="cx('h-6 rounded-sm px-2 text-[11px] capitalize', theme === option ? 'bg-surface text-on-surface border border-outline-variant' : 'text-muted')"
                @click="theme !== option && toggleTheme()"
              >
                {{ option }}
              </button>
            </div>
          </section>

          <section class="flex items-center justify-between px-3 py-3">
            <div>
              <p class="text-[12px] font-medium">Live tree updates</p>
              <p class="text-[11px] text-muted">Refresh when components mount or unmount.</p>
            </div>
            <Switch :model-value="autoRefresh" @update:model-value="setAutoRefresh" />
          </section>

          <section class="flex items-center justify-between px-3 py-3">
            <div>
              <p class="text-[12px] font-medium">Hide built-in wrappers</p>
              <p class="text-[11px] text-muted">KeepAlive, Suspense and Transition nodes.</p>
            </div>
            <Switch :model-value="hideBuiltins" @update:model-value="setHideBuiltins" />
          </section>

          <section class="px-3 py-3">
            <p class="mb-2 flex items-center gap-1.5 text-[12px] font-medium"><Keyboard class="h-3.5 w-3.5 text-muted" /> Shortcuts</p>
            <dl class="grid grid-cols-[1fr_auto] gap-y-1.5 font-mono text-[11px] text-muted">
              <dt>Focus filter</dt><dd>/</dd>
              <dt>Move selection</dt><dd>↑ / ↓</dd>
              <dt>Expand / collapse</dt><dd>→ / ←</dd>
              <dt>Reveal in page</dt><dd>Enter</dd>
              <dt>Element picker</dt><dd>Ctrl+Shift+C</dd>
            </dl>
          </section>

          <section class="flex items-center justify-between px-3 py-3 text-[11px] text-muted">
            <span class="flex items-center gap-1.5"><BookOpen class="h-3.5 w-3.5" /> Vue Inspector 1.0.0</span>
            <a class="flex items-center gap-1 hover:text-on-surface" href="https://vuejs.org" target="_blank" rel="noreferrer">Vue docs <ExternalLink class="h-3 w-3" /></a>
          </section>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>