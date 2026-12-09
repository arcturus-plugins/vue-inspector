<script setup lang="ts">
import { provide, ref } from "vue";
import AppShell from "./components/AppShell.vue";
import TopBar from "./components/TopBar.vue";

const themeMode = ref("light");
const cardDensity = ref("compact");

provide("themeMode", themeMode);
provide("cardDensity", cardDensity);
</script>

<template>
  <div class="app">
    <TopBar :theme="themeMode" @toggle-theme="themeMode = themeMode === 'light' ? 'dark' : 'light'" />
    <AppShell />
  </div>
</template>

<style>
body {
  margin: 0;
  font-family: Inter, system-ui, sans-serif;
  background: #fafafa;
  color: #18181b;
}
.app {
  min-height: 100vh;
}
</style>