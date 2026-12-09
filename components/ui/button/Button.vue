<script setup lang="ts">
import { computed } from "vue";
import { cx } from "@lib/utils";

const props = withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "ghost" | "outline" | "danger";
    size?: "xs" | "sm" | "md" | "icon" | "icon-sm";
    type?: "button" | "submit";
    disabled?: boolean;
  }>(),
  { variant: "secondary", size: "sm", type: "button", disabled: false },
);

const base =
  "inline-flex items-center justify-center gap-1.5 rounded font-medium whitespace-nowrap select-none transition-[color,background-color,border-color,transform,box-shadow] duration-100 active:scale-[0.97] focus-ring disabled:opacity-45 disabled:pointer-events-none";

const variants: Record<string, string> = {
  primary: "bg-primary text-on-primary hover:opacity-90",
  secondary: "bg-container text-on-surface hover:bg-container-high border border-outline-variant",
  ghost: "text-muted hover:text-on-surface hover:bg-container",
  outline: "border border-outline-variant text-on-surface hover:bg-container",
  danger: "bg-danger-container text-danger-fg border border-danger/30 hover:border-danger",
};

const sizes: Record<string, string> = {
  xs: "h-6 px-1.5 text-[11px]",
  sm: "h-7 px-2.5 text-[12px]",
  md: "h-8 px-3 text-[13px]",
  icon: "h-7 w-7",
  "icon-sm": "h-6 w-6",
};

const classes = computed(() => cx(base, variants[props.variant], sizes[props.size]));
</script>

<template>
  <button :type="type" :disabled="disabled" :class="classes">
    <slot />
  </button>
</template>