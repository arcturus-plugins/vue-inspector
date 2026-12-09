import { createApp } from "vue";
import { createPinia } from "pinia";
import { createRouter, createWebHashHistory } from "vue-router";
import App from "./App.vue";
import Dashboard from "./views/Dashboard.vue";
import Profile from "./views/Profile.vue";
import Settings from "./views/Settings.vue";

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: "/", name: "dashboard", component: Dashboard, meta: { title: "Dashboard" } },
    { path: "/profile/:id", name: "profile", component: Profile, meta: { requiresAuth: true } },
    { path: "/settings", name: "settings", component: Settings, meta: { title: "Settings" } },
  ],
});

const app = createApp(App);
app.use(createPinia());
app.use(router);

// ?late=1 simulates a production SPA that mounts long after load.
const delay = new URLSearchParams(location.search).has("late") ? 4000 : 0;
setTimeout(() => app.mount("#app"), delay);