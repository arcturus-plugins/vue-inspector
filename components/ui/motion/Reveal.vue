<script setup lang="ts">
import { motion } from "motion-v";
import { fadeUp, stagger } from "@lib/motion";

/* Entrance wrapper for rows, cards and sections. Runs once per mount, so a
   live-refreshing list does not re-animate on every value change.

   The variants object stays a stable import: a fresh object per render makes
   motion-v resolve the variant again on the next commit and reset the row to
   its `initial` state (opacity 0), which can leave a remounted list blank. */
const props = withDefaults(defineProps<{ index?: number; delay?: number; step?: number }>(), {
  index: 0,
  delay: 0,
  step: 0.035,
});
</script>

<template>
  <motion.div :variants="fadeUp" initial="initial" animate="animate" :transition="{ delay: props.delay || stagger(props.index, props.step) }">
    <slot />
  </motion.div>
</template>
