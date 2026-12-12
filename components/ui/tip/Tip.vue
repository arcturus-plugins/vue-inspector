<script setup lang="ts">
import { TooltipContent, TooltipPortal, TooltipProvider, TooltipRoot, TooltipTrigger } from "reka-ui";

withDefaults(
  defineProps<{ content: string; side?: "top" | "bottom" | "left" | "right"; delay?: number; shortcut?: string }>(),
  { side: "bottom", delay: 340, shortcut: "" },
);
</script>

<template>
  <TooltipProvider :delay-duration="delay">
    <TooltipRoot>
      <TooltipTrigger as-child>
        <slot />
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent
          :side="side"
          :side-offset="6"
          class="anim-pop-in z-[120] flex items-center gap-2 rounded border border-outline-variant bg-surface px-2 py-1 text-[11px] text-on-surface shadow-[0_4px_14px_rgba(0,0,0,0.18)]"
        >
          {{ content }}
          <kbd v-if="shortcut" class="font-mono text-[10px] text-muted">{{ shortcut }}</kbd>
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
</template>