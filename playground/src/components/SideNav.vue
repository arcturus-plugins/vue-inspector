<script setup lang="ts">
import { RouterLink } from "vue-router";
</script>

<template>
  <aside class="side">
    <RouterLink to="/">Overview</RouterLink>
    <RouterLink to="/profile/14">Profile</RouterLink>
    <RouterLink to="/settings">Settings</RouterLink>
    <p class="hint">Vue Inspector playground</p>
  </aside>
</template>

<style scoped>
.side {
  width: 180px;
  padding: 16px;
  border-right: 1px solid #e4e4e7;
  background: #fff;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
a {
  font-size: 12px;
  color: #52525b;
  text-decoration: none;
}
a.router-link-active {
  color: #18181b;
  font-weight: 600;
}
.hint {
  margin-top: auto;
  font-size: 10px;
  color: #a1a1aa;
}
</style>