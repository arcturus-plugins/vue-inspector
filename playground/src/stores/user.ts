import { defineStore } from "pinia";

export const useUserStore = defineStore("user", {
  state: () => ({
    currentUser: { name: "Tom", role: "admin" },
    permissions: ["read", "write", "deploy"],
    visits: 12,
  }),
  getters: {
    isAdmin: (state) => state.currentUser.role === "admin",
    permissionCount: (state) => state.permissions.length,
  },
  actions: {
    rename(name: string) {
      this.currentUser.name = name;
    },
    grant(permission: string) {
      this.permissions.push(permission);
    },
  },
});