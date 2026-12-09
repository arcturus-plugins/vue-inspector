<script setup lang="ts">
import { inject, ref } from "vue";
import UserCard from "../components/UserCard.vue";

const density = inject<{ value: string }>("cardDensity", ref("comfortable"));
const people = ref([
  { name: "Tom", role: "admin", editable: true },
  { name: "Ada", role: "editor", editable: false },
  { name: "Lin", role: "viewer", editable: false },
]);

const selected = ref("—");
</script>

<template>
  <section>
    <header class="head">
      <h1>Dashboard</h1>
      <span class="density">density: {{ density }}</span>
      <span class="chip">selected: {{ selected }}</span>
    </header>
    <div class="grid">
      <UserCard
        v-for="person in people"
        :key="person.name"
        :name="person.name"
        :role="person.role"
        :editable="person.editable"
        @select="selected = $event"
      />
    </div>
  </section>
</template>

<style scoped>
.head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
h1 {
  font-size: 16px;
  margin: 0;
}
.chip {
  font-size: 11px;
  color: #71717a;
}
.density {
  font-family: ui-monospace, monospace;
  font-size: 11px;
  color: #71717a;
}
.grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>