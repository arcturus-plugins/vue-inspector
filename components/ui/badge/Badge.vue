<script setup lang="ts">
import { computed } from "vue";
import { cx } from "@lib/utils";

const props = withDefaults(
  defineProps<{ variant?: "neutral" | "outline" | "success" | "warning" | "danger" | "muted"; mono?: boolean }>(),
  { variant: "neutral", mono: false },
);

const variants: Record<string, string> = {
  neutral: "bg-container text-muted border border-outline-variant",
  outline: "bg-surface text-muted border border-outline-variant",
  success: "bg-success-container text-success-fg border border-success/25",
  warning: "bg-warning-container text-warning-fg border border-warning/25",
  danger: "bg-danger-container text-danger-fg border border-danger/25",
  muted: "bg-transparent text-muted",
};

const classes = computed(() =>
  cx(
    "inline-flex items-center gap-1 rounded-sm px-1.5 h-[18px] text-[10px] font-medium leading-none whitespace-nowrap",
    variants[props.variant],
    props.mono && "font-mono num",
  ),
);
</script>

<template>
  <span :class="classes"><slot /></span>
</template>