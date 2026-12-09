<script setup lang="ts">
import { cx } from "@lib/utils";

defineProps<{ active?: boolean }>();
</script>

<template>
  <button
    type="button"
    :class="
      cx(
        'flex h-7 w-7 items-center justify-center rounded-sm transition-colors duration-100 focus-ring',
        active
          ? 'bg-success-container text-success-fg'
          : 'text-muted hover:bg-container hover:text-on-surface',
      )
    "
  >
    <slot />
  </button>
</template>