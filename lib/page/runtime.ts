/* MAIN-world runtime: responds to panel RPC and drives the element picker. */
import type { PageInfo } from "@lib/types";
import {
  cancelPicker,
  clearHighlight,
  elementOfInstance,
  highlightElement,
  instanceFromElement,
  installPickerGuards,
  showHighlight,
  startPicker,
} from "@page/dom";
import { emitEvent, post } from "@page/channel";
import {
  apiModeOf,
  appEntry,
  appIdOf,
  buildTree,
  detectApps,
  displayNameOf,
  elementOf,
  ensureUid,
  findAppByRoot,
  instanceByUid,
  listApps,
  resolveElementUid,
  vueVersion,
} from "@page/tree";
import {
  callStoreAction,
  getDetails,
  getRouterInfo,
  getStore,
  listStores,
  navigate,
  routerHistory,
  setComponentValue,
  setSectionJson,
  setStoreValue,
} from "@page/sections";

declare global {
  interface Window {
    __VI_RUNTIME__?: boolean;
    __VI_LAST_PICKED__?: number;
  }
}

const RUNTIME_KEY = "__VI_RUNTIME__";

function reply(id: string, result: unknown) {
  post({ dir: "reply", id, result });
}

function replyError(id: string, error: unknown) {
  post({ dir: "reply", id, error: error instanceof Error ? error.message : String(error) });
}

function pageInfo(): PageInfo {
  const apps = detectApps();
  return {
    url: location.href,
    title: document.title,
    ready: apps.length > 0,
    runtime: true,
    vue: {
      detected: apps.length > 0,
      version: vueVersion(),
      mode: apps.some((entry) => entry.vue2) ? "vue2" : apps.length ? "vue3" : "none",
      apps: apps.length,
    },
  };
}

function detectForUid(inst: any): any {
  if (!inst) return null;
  const known = findAppByRoot(inst) || null;
  if (known) return known;
  const apps = detectApps();
  const found = apps.find((entry) => entry.root === inst);
  if (found) return found;
  if (apps.length === 1) return apps[0];
  let node = inst;
  let guard = 0;
  while (node?.parent && guard++ < 200) node = node.parent;
  return findAppByRoot(node) || apps[0] || null;
}

function resolvePicked(el: Element) {
  // Element → component lookup that also works in production builds, where
  // Vue never writes `__vueParentComponent` onto DOM nodes.
  const uid = resolveElementUid(el);
  if (uid) {
    const inst = instanceByUid(uid);
    const owner = appIdOf(uid);
    if (inst && owner) return { uid, name: displayNameOf(inst), appId: owner };
  }
  const legacy = instanceFromElement(el);
  if (!legacy) return null;
  const app = detectForUid(legacy);
  if (!app || app.vue2) return null;
  return { uid: ensureUid(legacy, app), name: displayNameOf(legacy), appId: app.id };
}

/** Hidden components (announcers, 0×0 wrappers) still need a visible outline. */
function visibleAncestor(el: Element | null): Element | null {
  let node: Element | null = el;
  let guard = 0;
  while (node && guard++ < 12) {
    const rect = node.getBoundingClientRect();
    if (rect.width >= 8 && rect.height >= 8) return node;
    node = node.parentElement;
  }
  return null;
}

function anchorFor(uid: number): Element | null {
  const el = elementOf(uid);
  const visible = visibleAncestor(el);
  if (visible) return visible;
  let inst = instanceByUid(uid)?.parent;
  let guard = 0;
  while (inst && guard++ < 30) {
    const candidate = visibleAncestor(elementOfInstance(inst));
    if (candidate) return candidate;
    inst = inst.parent;
  }
  return el;
}

function boxLabel(uid: number, el: Element): string {
  const rect = el.getBoundingClientRect();
  return `<b>&lt;${componentLabel(uid)}&gt;</b><span class="dim">${Math.round(rect.width)} × ${Math.round(rect.height)}</span>`;
}

function reveal(uid: number) {
  const el = elementOf(uid);
  if (!el) throw new Error("Element is not in the document");
  const anchor = anchorFor(uid) || el;
  highlightElement(anchor, boxLabel(uid, anchor));
  return { ok: true };
}

function componentLabel(uid: number): string {
  const inst = instanceByUid(uid);
  return inst ? displayNameOf(inst) : "component";
}

const handlers: Record<string, (params: any) => unknown> = {
  "runtime:ping": () => ({ ok: true, runtime: true }),

  "page:info": () => pageInfo(),

  "apps:list": () => {
    const apps = detectApps();
    return {
      apps: listApps(),
      vue: {
        version: vueVersion(),
        detected: apps.length > 0,
        vue2: apps.some((entry) => entry.vue2),
        mode: apps.length ? apiModeOf(apps[0]!) : "unknown",
      },
      url: location.href,
      title: document.title,
    };
  },

  "tree:get": (params) => {
    const apps = detectApps();
    const app = appEntry(params?.appId) || apps[0];
    if (!app) return { nodes: [], appId: "", detected: apps.length > 0 };
    return { nodes: buildTree(app), appId: app.id, detected: true };
  },

  "component:get": (params) => {
    const details = getDetails(params?.appId, Number(params?.uid));
    if (!details) throw new Error("Component is no longer mounted");
    return details;
  },

  "component:set": (params) => setComponentValue(params),

  "component:setJson": (params) => setSectionJson(params),

  "component:forceUpdate": (params) => {
    const inst = instanceByUid(Number(params?.uid));
    if (!inst) throw new Error("Component is no longer mounted");
    inst.update?.();
    try {
      inst.proxy?.$forceUpdate?.();
    } catch {
      /* proxy may be unavailable for functional components */
    }
    return { ok: true };
  },

  "component:reveal": (params) => reveal(Number(params?.uid)),

  "component:highlight": (params) => {
    const uid = Number(params?.uid);
    const anchor = anchorFor(uid);
    if (!anchor) return { ok: false };
    showHighlight(anchor, boxLabel(uid, anchor));
    return { ok: true };
  },

  "component:unhighlight": () => {
    clearHighlight();
    return { ok: true };
  },

  "component:uidOfElement": (params) => {
    const selector = typeof params?.selector === "string" ? params.selector.trim() : "";
    if (!selector) throw new Error("This component has no element selector");
    let el: Element | null = null;
    try {
      el = document.querySelector(selector);
    } catch {
      throw new Error(`Invalid selector: ${selector}`);
    }
    if (!el) throw new Error("Element not found");
    const picked = resolvePicked(el);
    return picked || null;
  },

  "picker:start": () => {
    // Refresh the element → component index before the user starts hovering.
    for (const entry of detectApps()) buildTree(entry);
    startPicker({
      resolve: resolvePicked,
      elementOf: (uid) => elementOf(uid),
      onPick: (result) => {
        window.__VI_LAST_PICKED__ = result.uid;
        emitEvent("picker:result", result);
      },
      onCancel: () => emitEvent("picker:cancel", {}),
    });
    return { ok: true };
  },

  "picker:cancel": () => {
    cancelPicker();
    return { ok: true };
  },

  "pinia:list": () => listStores(),

  "pinia:get": (params) => {
    const store = getStore(params?.appId, String(params?.id));
    if (!store) throw new Error("Store not found");
    return store;
  },

  "pinia:set": (params) => setStoreValue(params),

  "pinia:call": (params) => callStoreAction(params),

  "router:get": (params) => getRouterInfo(params?.appId),

  "router:go": async (params) => navigate(params?.appId, String(params?.path || "/")),

  "router:history": (params) => routerHistory(params?.appId, params?.direction),
};

function handleCall(id: string, method: string, params: any) {
  const handler = handlers[method];
  if (!handler) {
    replyError(id, `Unknown method: ${method}`);
    return;
  }
  try {
    const result = handler(params);
    if (result && typeof (result as any).then === "function") {
      (result as Promise<unknown>).then(
        (value) => reply(id, value),
        (error) => replyError(id, error),
      );
    } else {
      reply(id, result);
    }
  } catch (error) {
    replyError(id, error);
  }
}

/**
 * Console handle: the panel's copy buttons paste expressions that point here, so
 * a pasted line returns the real instance instead of relying on
 * `__vueParentComponent`, which production builds never write.
 */
function rebuildTrees() {
  try {
    for (const entry of detectApps()) buildTree(entry);
  } catch {
    /* a page mid-teardown must not throw out of the console helper */
  }
}

function installConsoleApi() {
  const api = {
    apps: () => listApps().map((entry) => ({ id: entry.id, name: entry.name, mount: entry.mount, version: entry.version, api: entry.api, components: entry.components, vue2: false })),
    // A uid only exists once the tree has been built, so rebuild on a miss
    // instead of handing back null for a component the panel already listed.
    component: (uid: number) => instanceByUid(Number(uid)) || (rebuildTrees(), instanceByUid(Number(uid))) || null,
    element: (uid: number) => {
      const inst = instanceByUid(Number(uid));
      return inst ? elementOfInstance(inst) : null;
    },
    componentOf: (el: Element | null) => (el ? instanceByUid(resolveElementUid(el)) || null : null),
    uid: (el: Element | null) => (el ? resolveElementUid(el) : 0),
  };
  try {
    (window as any).__vueInspector = api;
  } catch {
    /* a hostile page may freeze window */
  }
}

function bootstrap() {
  if ((window as any)[RUNTIME_KEY]) return;
  (window as any)[RUNTIME_KEY] = true;

  installConsoleApi();

  // Registered before any page script so inspect mode always wins the gesture.
  installPickerGuards();

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.__VI_PAGE__ !== true) return;
    if (data.dir !== "call") return;
    handleCall(String(data.id || ""), String(data.method || ""), data.params);
  });

  let announced = 0;
  const kickoff = () => {
    try {
      const apps = detectApps();
      if (!apps.length) return false;
      for (const entry of apps) buildTree(entry);
      if (apps.length !== announced) {
        announced = apps.length;
        emitEvent("runtime:ready", { apps: apps.length });
      }
      return true;
    } catch (error) {
      console.debug("[vue-inspector] bootstrap failed", error);
      return false;
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(kickoff, 0), { once: true });
  } else {
    setTimeout(kickoff, 0);
  }
  window.addEventListener("load", () => setTimeout(kickoff, 80), { once: true });

  // Production SPAs often mount long after load; keep watching so the panel
  // does not stay on "Vue not detected" when it was opened too early.
  let ticks = 0;
  const timer = window.setInterval(() => {
    ticks += 1;
    const found = kickoff();
    if (found || ticks >= 120) window.clearInterval(timer);
  }, 500);
}

bootstrap();

export {};