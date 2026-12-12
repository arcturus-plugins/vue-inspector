<script setup lang="ts">
import { cx } from "@lib/utils";
import { motion } from "motion-v";
import { springSnap } from "@lib/motion";

defineProps<{ active?: boolean }>();
</script>

<template>
  <motion.button
    type="button"
    :class="
      cx(
        'flex h-7 w-7 items-center justify-center rounded-sm transition-colors duration-150 focus-ring',
        active
          ? 'bg-success-container text-success-fg'
          : 'text-muted hover:bg-container hover:text-on-surface',
      )
    "
    :while-hover="{ scale: 1.06 }"
    :while-press="{ scale: 0.9 }"
    :transition="springSnap"
  >
    <slot />
  </motion.button>
</template>