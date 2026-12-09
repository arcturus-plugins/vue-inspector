<script setup lang="ts">
import { motion } from "motion-v";
import { fadeUp, stagger } from "@lib/motion";

/* Entrance wrapper for rows, cards and sections. Runs once per mount, so a
   live-refreshing list does not re-animate on every value change. */
const props = withDefaults(defineProps<{ index?: number; delay?: number; step?: number }>(), {
  index: 0,
  delay: 0,
  step: 0.014,
});
</script>

<template>
  <motion.div
    :variants="fadeUp"
    initial="initial"
    animate="animate"
    :transition="{ delay: props.delay || stagger(props.index, props.step) }"
  >
    <slot />
  </motion.div>
</template>