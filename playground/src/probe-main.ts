import { createApp, defineComponent, h, Fragment, Suspense } from "vue";
import "@page/runtime";

const NuxtRouteAnnouncer = defineComponent({
  name: "NuxtRouteAnnouncer",
  setup() {
    return () => h("span", { class: "nuxt-route-announcer" }, "");
  },
});

const NuxtPage = defineComponent({
  name: "NuxtPage",
  setup() {
    return () => h("div", { class: "nuxt-page" }, "page");
  },
});

const NuxtLayoutProvider = defineComponent({
  name: "NuxtLayoutProvider",
  props: {
    layoutProps: { type: Object, default: () => ({}) },
    ref: { type: null, default: null },
    isRenderingNewLayout: { type: Function, default: null },
    name: { type: String, default: "" },
    hasTransition: { type: Boolean, default: false },
    shouldProvide: { type: Boolean, default: false },
  },
  setup(_, { slots }) {
    return () => h(Fragment, [slots.default?.()]);
  },
});

const NuxtLayout = defineComponent({
  name: "NuxtLayout",
  setup(_, { slots }) {
    return () =>
      h(
        NuxtLayoutProvider,
        {
          layoutProps: { mode: "card" },
          name: "default",
          hasTransition: false,
          shouldProvide: true,
          isRenderingNewLayout: () => true,
        },
        { default: () => h(NuxtPage) },
      );
  },
});

const Root = defineComponent({
  name: "nuxt-root",
  setup() {
    return () =>
      h(Fragment, [
        h(NuxtRouteAnnouncer),
        h(
          Suspense,
          {},
          () => h(NuxtLayout, {}, () => h(NuxtPage)),
        ),
      ]);
  },
});

const app = createApp(Root);
app.mount("#app");
