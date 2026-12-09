<script setup lang="ts">
import { RouterView } from "vue-router";
import SideNav from "./SideNav.vue";
</script>

<template>
  <div class="shell">
    <SideNav />
    <main class="main">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  min-height: calc(100vh - 46px);
}
.main {
  flex: 1;
  padding: 20px;
}
</style>