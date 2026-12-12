/* MAIN-world runtime: responds to panel RPC and drives the element picker. */
import type { PageInfo, TreeNode } from "@lib/types";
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
import { emitEvent, post, setEventSink } from "@page/channel";
import {
  apiModeOf,
  allApps,
  appEntry,
  appIdOf,
  appOfInstance,
  buildTree,
  debugAppTree,
  detectApps,
  displayNameOf,
  elementOf,
  ensureUid,
  findAppByRoot,
  instanceByUid,
  isEntryAlive,
  listApps,
  resolveElementUid,
  vueVersion,
} from "@page/tree";
import {
  callStoreAction,
  debugRouter,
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
  if (!node) {
    node = inst;
    guard = 0;
    while (node?.$parent && guard++ < 200) node = node.$parent;
  }
  return findAppByRoot(node) || apps[0] || null;
}

function resolvePicked(el: Element, deep = true) {
  // Element → component lookup that also works in production builds, where
  // Vue never writes `__vueParentComponent` onto DOM nodes.
  const uid = resolveElementUid(el, deep);
  if (uid) {
    const inst = instanceByUid(uid);
    const owner = appIdOf(uid);
    if (inst && owner) return { uid, name: displayNameOf(inst), appId: owner };
  }
  const legacy = instanceFromElement(el);
  if (!legacy) return null;
  const app = detectForUid(legacy);
  if (!app) return null;
  return { uid: ensureUid(legacy, app), name: displayNameOf(legacy), appId: app.id };
}

/**
 * Hidden components (announcers, 0×0 wrappers) still need a visible outline.
 * Keep the component's own node whenever it is connected and has a non-zero
 * box — a 24×24 icon must not jump up to its wrapping button. Only a detached
 * or zero-size node walks up to the first visible ancestor.
 */
function visibleAncestor(el: Element | null): Element | null {
  if (!el) return null;
  if (el.isConnected) {
    const own = el.getBoundingClientRect();
    if (own.width > 0 && own.height > 0) return el;
  }
  let node: Element | null = el.parentElement;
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
  let inst = instanceByUid(uid)?.parent || instanceByUid(uid)?.$parent;
  let guard = 0;
  while (inst && guard++ < 30) {
    const candidate = visibleAncestor(elementOfInstance(inst));
    if (candidate) return candidate;
    inst = inst.parent || inst.$parent;
  }
  return el;
}

/**
 * Name and size for the overlay label. Kept as two plain strings — the overlay
 * builds the `<b>` / `.dim` nodes itself, because the component name comes from
 * page code and must never be parsed as markup.
 */
function boxLabel(uid: number, el: Element): { name: string; meta: string } {
  const rect = el.getBoundingClientRect();
  return { name: componentLabel(uid), meta: `${Math.round(rect.width)} × ${Math.round(rect.height)}` };
}

function reveal(uid: number) {
  const el = elementOf(uid);
  if (!el) throw new Error("Element is not in the document");
  const anchor = anchorFor(uid) || el;
  const label = boxLabel(uid, anchor);
  highlightElement(anchor, label.name, label.meta);
  return { ok: true };
}

function componentLabel(uid: number): string {
  const inst = instanceByUid(uid);
  return inst ? displayNameOf(inst) : "component";
}

/**
 * Busy pages re-ask for the tree on every DOM change, and every reply is
 * structured-cloned three times on its way to the panel (page → content →
 * background → panel). Keying the last reply by app and by the panel's epoch
 * lets an unchanged tree answer with a few bytes, while a freshly opened panel
 * — new epoch — always receives the full list instead of "unchanged".
 */
let treeCache: { appId: string; epoch: string; sig: number } | null = null;

/** FNV-1a over exactly the fields the tree renders; one pass, no strings built. */
function treeSignature(nodes: TreeNode[], appId: string): number {
  let hash = 0x811c9dc5;
  const mix = (value: number) => {
    hash ^= value;
    hash = Math.imul(hash, 0x01000193);
  };
  const text = (value: string) => {
    for (let i = 0; i < value.length; i++) mix(value.charCodeAt(i));
  };
  text(appId);
  mix(nodes.length);
  for (const node of nodes) {
    mix(node.uid);
    mix(node.parent);
    mix(node.depth);
    mix(node.children);
    mix(node.props);
    mix(node.inactive ? 1 : 0);
    mix(node.builtin ? 1 : 0);
    text(node.name);
    text(node.file);
  }
  return hash >>> 0;
}

const handlers: Record<string, (params: any) => unknown> = {
  "runtime:ping": () => ({ ok: true, runtime: true }),

  /** The content script reports when a panel attaches or goes away. */
  "runtime:panel": (params) => {
    setEventSink(params?.attached !== false);
    return { ok: true };
  },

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
    // The panel names the app it is looking at, so liveness is checked on that one
    // entry instead of rescanning the document: `detectApps` walks every element
    // (cached for a bare 700ms) and the panel asks roughly once a second, which made
    // this the most expensive thing a "nothing changed" reply still paid for.
    // `apps:list` keeps the app list itself fresh on its own cadence; only an app
    // that actually went away forces a rescan here, so an unmounted app can never
    // answer for a uid the panel still holds.
    const id = typeof params?.appId === "string" ? params.appId : "";
    let app = appEntry(id);
    if (app && !isEntryAlive(app)) {
      detectApps();
      app = appEntry(id);
    }
    let known = allApps();
    if (!known.length) {
      detectApps();
      known = allApps();
    }
    app = app || known[0] || null;
    if (!app) {
      treeCache = null;
      return { nodes: [], appId: "", detected: known.length > 0 };
    }
    // This is also the lazy activation point: the first panel request builds the
    // tree, which is what patches `emit` on every instance.
    const nodes = buildTree(app);
    const epoch = typeof params?.epoch === "string" ? params.epoch : "";
    const sig = treeSignature(nodes, app.id);
    const unchanged = epoch !== "" && treeCache?.appId === app.id && treeCache.epoch === epoch && treeCache.sig === sig;
    treeCache = { appId: app.id, epoch, sig };
    if (unchanged) return { nodes: [], appId: app.id, detected: true, unchanged: true };
    return { nodes, appId: app.id, detected: true };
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
      inst.$forceUpdate?.();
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
    const label = boxLabel(uid, anchor);
    showHighlight(anchor, label.name, label.meta);
    return { ok: true };
  },

  "component:unhighlight": () => {
    clearHighlight();
    return { ok: true };
  },

  /**
   * Element HTML for the panel's DOM tab. This used to go through
   * `devtools.inspectedWindow.eval`, which only exists inside a DevTools panel and
   * Firefox has no devtools panel at all — serving it from the page runtime means
   * the same tab works wherever the panel is opened from.
   */
  "dom:html": (params) => {
    const selector = typeof params?.selector === "string" ? params.selector.trim() : "";
    if (!selector) return null;
    let el: Element | null = null;
    try {
      el = document.querySelector(selector);
    } catch {
      throw new Error(`Invalid selector: ${selector}`);
    }
    if (!el) return null;
    const full = el.outerHTML || "";
    const limit = Math.min(Math.max(Number(params?.limit) || 12000, 1), 2_000_000);
    return { html: full.slice(0, limit), total: full.length };
  },

  "page:reload": () => {
    // The reply is usually lost to the unload; callers fire this and do not wait.
    location.reload();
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
    if (picked) return picked;
    // The tree may never have been built (lazy activation), and without it there
    // is no element → component index; index once and retry before giving up.
    rebuildTrees();
    return resolvePicked(el) || null;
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
  // Any panel RPC means somebody is listening again; this also re-arms the event
  // sink after a previous panel closed.
  if (method !== "runtime:panel") setEventSink(true);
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
    apps: () => listApps().map((entry) => ({ id: entry.id, name: entry.name, mount: entry.mount, version: entry.version, api: entry.api, components: entry.components, vue2: entry.vue2 })),
    // A uid only exists once the tree has been built, so rebuild on a miss
    // instead of handing back null for a component the panel already listed.
    component: (uid: number) => instanceByUid(Number(uid)) || (rebuildTrees(), instanceByUid(Number(uid))) || null,
    element: (uid: number) => {
      const inst = instanceByUid(Number(uid));
      return inst ? elementOfInstance(inst) : null;
    },
    componentOf: (el: Element | null) => (el ? instanceByUid(resolveElementUid(el)) || null : null),
    uid: (el: Element | null) => (el ? resolveElementUid(el) : 0),
    // Temporary debug hook: dump the raw section details the panel receives.
    _debug: (uid: number) => getDetails(appIdOf(Number(uid)), Number(uid)),
    // Temporary debug hook: dump the per-app instance chain the collector sees.
    _debugApps: () => debugAppTree(),
    // Temporary debug hook: dump the raw router config and normalized paths.
    _debugRouter: () => debugRouter(),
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
  /**
   * Detection only. Building the tree is deferred to the first panel request
   * (tree:get / picker:start / the console helper): doing it here patched `emit`
   * on every component of every page, inspected or not, and that cost followed
   * the page for its whole life.
   */
  const kickoff = () => {
    try {
      const found = detectApps();
      if (!found.length) return false;
      if (found.length !== announced) {
        announced = found.length;
        emitEvent("runtime:ready", { apps: found.length });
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

  // Production SPAs often mount long after load; keep watching so the panel does
  // not stay on "Vue not detected" when it was opened too early. Every probe is a
  // document scan, so back off instead of scanning twice a second for a minute.
  const startedAt = Date.now();
  let delay = 500;
  const tick = () => {
    if (kickoff()) return;
    if (Date.now() - startedAt > 60000) return;
    delay = Math.min(delay * 2, 4000);
    window.setTimeout(tick, delay);
  };
  window.setTimeout(tick, 500);
}

bootstrap();

export {};