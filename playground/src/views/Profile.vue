<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { useUserStore } from "../stores/user";
import UserCard from "../components/UserCard.vue";

const route = useRoute();
const user = useUserStore();

const id = computed(() => route.params.id);
</script>
<template>
  <section>
    <h1>Profile #{{ id }}</h1>
    <p class="meta">{{ user.currentUser.name }} · {{ user.isAdmin ? "administrator" : "member" }} · {{ user.permissionCount }} permissions</p>
    <UserCard name="Tom" role="owner" editable />
  </section>
</template>
<style scoped>
h1 {
  font-size: 16px;
  margin: 0 0 4px;
}
.meta {
  font-size: 11px;
  color: #71717a;
  margin: 0 0 12px;
}
</style>