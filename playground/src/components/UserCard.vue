<script setup lang="ts">
import { computed, ref } from "vue";
import AvatarBadge from "./AvatarBadge.vue";

const props = withDefaults(defineProps<{ name: string; role: string; editable?: boolean; variant?: string }>(), {
  editable: false,
  variant: "detailed",
});

const emit = defineEmits<{ select: [name: string]; rename: [value: string] }>();

const user = ref({ name: props.name, age: 25, city: "Shanghai", active: true });
const clicks = ref(0);
const initials = computed(() => user.value.name.slice(0, 1).toUpperCase());

function bump() {
  clicks.value += 1;
  emit("select", user.value.name);
}
</script>

<template>
  <article class="card" @click="bump">
    <AvatarBadge :initials="initials" :active="user.active" />
    <div class="body">
      <p class="name">{{ user.name }}</p>
      <p class="meta">{{ role }} · {{ user.city }} · {{ variant }}</p>
    </div>
    <span class="count">{{ clicks }}</span>
    <button v-if="editable" @click.stop="user.name = user.name === 'Tom' ? 'Ada' : 'Tom'; emit('rename', user.name)">Rename</button>
  </article>
</template>

<style scoped>
.card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid #e4e4e7;
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
}
.body {
  flex: 1;
}
.name {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}
.meta {
  margin: 2px 0 0;
  font-size: 11px;
  color: #71717a;
}
.count {
  font-family: ui-monospace, monospace;
  font-size: 11px;
  color: #71717a;
}
button {
  font-size: 11px;
  border: 1px solid #d4d4d8;
  border-radius: 4px;
  background: #fafafa;
  height: 24px;
}
</style>