<script setup lang="ts">
defineProps<{ initials: string; active: boolean }>();
</script>

<template>
  <span class="avatar" :class="{ on: active }">{{ initials }}</span>
</template>

<style scoped>
.avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  background: #e4e4e7;
  font-size: 11px;
  font-weight: 600;
  color: #3f3f46;
}
.avatar.on {
  background: #d1fae5;
  color: #065f46;
}
</style>