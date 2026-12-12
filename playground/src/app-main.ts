import { createApp } from "vue";
import "@assets/app.css";
import App from "@/entrypoints/panel/App.vue";
import { __setResolver } from "./browser-stub";
import type { ComponentDetails, TreeNode } from "@lib/types";
import * as vi from "@composables/useInspector";
(window as any).__vi = vi;

const providerProps = [
  { key: "layoutProps", kind: "object", type: "Object", preview: "{ ref }", value: {}, size: 1, editable: false, source: "prop" },
  { key: "isRenderingNewLayout", kind: "function", type: "Function", preview: "ƒ isRenderingNewLayout()", value: { __type: "Function", name: "isRenderingNewLayout", src: "p=>p!==d&&p===i.value" }, editable: false, source: "prop" },
  { key: "name", kind: "boolean", type: "Boolean", preview: "false", value: false, editable: false, source: "prop" },
  { key: "hasTransition", kind: "boolean", type: "Boolean", preview: "false", value: false, editable: false, source: "prop" },
  { key: "shouldProvide", kind: "boolean", type: "Boolean", preview: "true", value: true, editable: false, source: "prop" },
];

const siblingProps = [
  { key: "atomic", kind: "boolean", type: "Boolean", preview: "false", value: false, editable: false, source: "prop" },
  // A Ref wrapping undefined keeps kind "object" but serializes to undefined.
  { key: "pendingRef", kind: "object", type: "Object", preview: "{}", value: undefined, editable: false, source: "prop", rx: "Ref" },
];

function makeDetails(uid: number, name: string, props: any[], provide: any[]): ComponentDetails {
  return {
    appId: "a-__nuxt",
    uid,
    name,
    file: "",
    tag: "div",
    selector: "",
    classes: "",
    parents: [{ uid: Math.max(0, uid - 1), name: "parent" }],
    sections: {
      props: { count: props.length, entries: props },
      state: { count: 0, entries: [] },
      attrs: { count: 0, entries: [] },
      provide: { count: provide.length, entries: provide },
    },
    emits: [],
    slots: [],
    subtree: 1,
    ownComponents: 1,
    renderMode: "setup",
  };
}

const provideEntries = [
  { key: "Symbol(layout-meta)", kind: "object", type: "Object", preview: "{}", value: {}, editable: false, source: "provide" },
  { key: "Symbol(route)", kind: "object", type: "Reactive", preview: "{}", value: {}, editable: false, source: "provide" },
];

const raw: Array<[number, number, number, string, number, number]> = [
  // uid, parent, depth, name, children, props
  [1, 0, 0, "nuxt-root", 1, 0],
  [2, 1, 1, "span", 1, 0],
  [3, 2, 2, "NuxtLayout", 1, 2],
  [4, 3, 3, "NuxtLayoutProvider", 1, 5],
  [5, 4, 4, "NuxtRouteAnnouncer", 0, 2],
  [6, 4, 4, "NuxtPage", 1, 0],
  [7, 6, 5, "RouterView", 1, 2],
  [8, 7, 6, "RouteProvider", 1, 5],
  [9, 8, 7, "[...slug]", 0, 0],
];

const TREE: TreeNode[] = raw.map(([uid, parent, depth, name, children, props]) => ({
  uid,
  appId: "a-__nuxt",
  parent,
  depth,
  name,
  file: "",
  children,
  props,
}));

function detailsFor(uid: number): ComponentDetails | null {
  const node = TREE.find((n) => n.uid === uid);
  if (!node) return null;
  const props = node.props === 5 ? providerProps : node.props === 2 ? siblingProps : [];
  const provide = uid === 4 || uid === 8 ? provideEntries : [];
  return makeDetails(uid, node.name, props, provide);
}

__setResolver((message: any) => {
  const method = message?.call?.method;
  const params = message?.call?.params;
  if (method === "apps:list") {
    return {
      result: {
        apps: [{ id: "a-__nuxt", name: "nuxt-root", mount: "#__nuxt", version: "3.5.29", api: "composition", components: 9, pinia: false, router: true }],
        vue: { detected: true, version: "3.5.29", vue2: false, mode: "composition" },
        url: "http://localhost/",
        title: "harness",
      },
    };
  }
  if (method === "tree:get") return { result: { nodes: TREE, appId: "a-__nuxt", detected: true } };
  if (method === "component:get") return { result: detailsFor(Number(params?.uid)) };
  return { result: null };
});

createApp(App).mount("#app");
