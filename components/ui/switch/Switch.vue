<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from "reka-ui";
import { motion } from "motion-v";
import { springSnap } from "@lib/motion";

const model = defineModel<boolean>({ default: false });
</script>

<template>
  <SwitchRoot
    v-model="model"
    class="relative h-4 w-7 shrink-0 cursor-pointer rounded-full border border-outline-variant bg-container transition-colors duration-150 data-[state=checked]:border-primary data-[state=checked]:bg-primary"
  >
    <SwitchThumb as-child>
      <motion.span
        class="mt-px ml-0.5 block h-3 w-3 rounded-full transition-colors duration-150"
        :class="model ? 'bg-on-primary' : 'bg-muted'"
        :animate="{ x: model ? 12 : 0 }"
        :transition="springSnap"
        :while-press="{ scale: 0.88 }"
      />
    </SwitchThumb>
  </SwitchRoot>
</template>