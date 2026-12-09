<script setup lang="ts">
import { RouterLink } from "vue-router";
import { useUserStore } from "../stores/user";

defineProps<{ theme: string }>();
defineEmits<{ toggleTheme: [] }>();

const user = useUserStore();
</script>

<template>
  <header class="topbar">
    <strong>Acme Dashboard</strong>
    <nav>
      <RouterLink to="/">Dashboard</RouterLink>
      <RouterLink to="/profile/14">Profile</RouterLink>
      <RouterLink to="/settings">Settings</RouterLink>
    </nav>
    <div class="right">
      <span class="user">{{ user.currentUser.name }} · {{ user.currentUser.role }}</span>
      <button @click="$emit('toggleTheme')">{{ theme === "light" ? "Dark" : "Light" }}</button>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 10px 20px;
  border-bottom: 1px solid #e4e4e7;
  background: #fff;
}
nav {
  display: flex;
  gap: 12px;
}
.right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
}
.user {
  font-size: 12px;
  color: #52525b;
}
a {
  font-size: 13px;
  color: #52525b;
  text-decoration: none;
}
a.router-link-active {
  color: #18181b;
  font-weight: 600;
}
button {
  height: 26px;
  padding: 0 10px;
  border: 1px solid #d4d4d8;
  border-radius: 4px;
  background: #fafafa;
  font-size: 12px;
}
</style>