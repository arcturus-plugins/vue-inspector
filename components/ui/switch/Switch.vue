<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from "reka-ui";

const model = defineModel<boolean>({ default: false });
</script>

<template>
  <SwitchRoot
    v-model="model"
    class="relative h-4 w-7 shrink-0 cursor-pointer rounded-full border border-outline-variant bg-container transition-colors duration-100 data-[state=checked]:border-primary data-[state=checked]:bg-primary"
  >
    <SwitchThumb
      class="block h-3 w-3 translate-x-0.5 rounded-full bg-muted transition-transform duration-100 data-[state=checked]:translate-x-3.5 data-[state=checked]:bg-on-primary"
    />
  </SwitchRoot>
</template>