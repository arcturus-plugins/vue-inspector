import { createApp, h } from "vue";
import "@assets/app.css";
import { MotionConfig } from "motion-v";
import InspectorPane from "@components/inspector/InspectorPane.vue";
import { select } from "@composables/useInspector";
import { __setResolver } from "./browser-stub";
import type { ComponentDetails } from "@lib/types";

function providerPayload(): ComponentDetails {
  return {
    appId: "a-__nuxt",
    uid: 4,
    name: "NuxtLayoutProvider",
    file: "",
    tag: "span",
    selector: "",
    classes: "",
    parents: [{ uid: 3, name: "NuxtLayout" }],
    sections: {
      props: {
        count: 5,
        entries: [
          {
            key: "layoutProps",
            kind: "object",
            type: "Object",
            preview: "{ ref }",
            value: {},
            size: 1,
            editable: false,
            source: "prop",
          },
          {
            key: "isRenderingNewLayout",
            kind: "function",
            type: "Function",
            preview: "ƒ isRenderingNewLayout()",
            value: { __type: "Function", name: "isRenderingNewLayout", src: "p=>p!==d&&p===i.value" },
            editable: false,
            source: "prop",
          },
          { key: "name", kind: "boolean", type: "Boolean", preview: "false", value: false, editable: false, source: "prop" },
          { key: "hasTransition", kind: "boolean", type: "Boolean", preview: "false", value: false, editable: false, source: "prop" },
          { key: "shouldProvide", kind: "boolean", type: "Boolean", preview: "true", value: true, editable: false, source: "prop" },
        ],
      },
      state: { count: 0, entries: [] },
      attrs: { count: 0, entries: [] },
      provide: {
        count: 2,
        entries: [
          { key: "Symbol(layout-meta)", kind: "object", type: "Object", preview: "{}", value: {}, editable: false, source: "provide" },
          { key: "Symbol(route)", kind: "object", type: "Reactive", preview: "{}", value: {}, editable: false, source: "provide" },
        ],
      },
    },
    emits: [],
    slots: [],
    subtree: 1,
    ownComponents: 1,
    renderMode: "setup",
  };
}

function siblingPayload(): ComponentDetails {
  return {
    ...providerPayload(),
    uid: 5,
    name: "NuxtRouteAnnouncer",
    sections: {
      props: { count: 1, entries: [{ key: "atomic", kind: "boolean", type: "Boolean", preview: "false", value: false, editable: false, source: "prop" }] },
      state: { count: 0, entries: [] },
      attrs: { count: 0, entries: [] },
      provide: { count: 0, entries: [] },
    },
  };
}

const byUid: Record<number, ComponentDetails> = { 4: providerPayload(), 5: siblingPayload() };

// Mimic the real bridge: panel calls component:get through transport.call and
// receives the reply `{ result }`; the resolver stands in for background/content.
__setResolver((message: any) => {
  const method = message?.call?.method;
  const params = message?.call?.params;
  if (method === "component:get") return { result: byUid[Number(params?.uid)] || null };
  if (method === "tree:get") return { result: { nodes: [], appId: "a-__nuxt", detected: true } };
  if (method === "apps:list") return { result: { apps: [], vue: { detected: true }, url: location.href, title: document.title } };
  return { result: null };
});

createApp({ render: () => h(MotionConfig, { reducedMotion: "user" }, () => h(InspectorPane)) }).mount("#app");

select(4);

const bar = document.createElement("div");
bar.style.cssText = "position:fixed;top:0;left:0;z-index:9999;display:flex;gap:6px;padding:4px;background:#111";
const mk = (label: string, uid: number) => {
  const b = document.createElement("button");
  b.textContent = label;
  b.style.cssText = "padding:2px 8px;font:12px monospace;cursor:pointer";
  b.addEventListener("click", () => select(uid));
  bar.appendChild(b);
};
mk("A: provider", 4);
mk("B: sibling", 5);
document.body.appendChild(bar);
