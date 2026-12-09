<script setup lang="ts">
import { cx } from "@lib/utils";

withDefaults(
  defineProps<{
    placeholder?: string;
    type?: string;
    size?: "sm" | "md";
    invalid?: boolean;
  }>(),
  { placeholder: "", type: "text", size: "sm", invalid: false },
);

const model = defineModel<string>({ default: "" });
</script>

<template>
  <input
    v-model="model"
    :type="type"
    :placeholder="placeholder"
    :class="
      cx(
        'w-full rounded border bg-surface font-mono text-[12px] text-on-surface placeholder:text-muted/80 outline-none transition-colors duration-100',
        'focus:border-primary/70',
        size === 'sm' ? 'h-7 px-2' : 'h-8 px-2.5',
        invalid ? 'border-danger' : 'border-outline-variant',
      )
    "
  />
</template>