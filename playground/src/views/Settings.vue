<script setup lang="ts">
import { ref } from "vue";

const email = ref("tom@example.com");
const notifications = ref(true);
</script>
<template>
  <section>
    <h1>Settings</h1>
    <label class="row">
      <span>Email</span>
      <input v-model="email" />
    </label>
    <label class="row">
      <span>Notifications</span>
      <input v-model="notifications" type="checkbox" />
    </label>
    <p class="meta">{{ email }} · {{ notifications ? "on" : "off" }}</p>
  </section>
</template>
<style scoped>
h1 {
  font-size: 16px;
  margin: 0 0 10px;
}
.row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  margin-bottom: 8px;
}
input[type="text"],
input:not([type]) {
  height: 26px;
  border: 1px solid #d4d4d8;
  border-radius: 4px;
  padding: 0 6px;
  font-size: 12px;
}
.meta {
  font-size: 11px;
  color: #71717a;
}
</style>