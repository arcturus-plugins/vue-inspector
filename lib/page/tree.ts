import type { AppInfo, TreeNode } from "@lib/types";
import { firstElement } from "@page/dom";
import { queueEmit } from "@page/channel";
import { toSerializable } from "@page/serialize";

export interface AppEntry {
  id: string;
  app: any;
  root: any;
  vue2: boolean;
}

const BUILTINS = new Set(["KeepAlive", "Suspense", "Transition", "TransitionGroup", "BaseTransition", "Teleport"]);

/** A Vue 2 public instance exposes `$options` / `$children` but no internal `subTree`. */
export function isVue2Instance(inst: any): boolean {
  return !!inst && typeof inst === "object" && "$options" in inst && "$children" in inst && !("subTree" in inst);
}

function vue2Options(vm: any): Record<string, any> {
  return (vm && vm.$options) || {};
}

/** Component label resolved the way Vue 2 devtools does: options name, tag, or inferred prop. */
function vue2Name(vm: any): string {
  const opts = vue2Options(vm);
  return opts.name || opts._componentTag || opts._propName || "";
}

function vue2File(vm: any): string {
  const file = vue2Options(vm).__file;
  return typeof file === "string" ? file : "";
}

/** Root DOM node owned by a Vue 2 instance (comments count as a fragment anchor). */
function vue2Element(vm: any): Element | null {
  const el = vm?.$el as Node | undefined;
  return el && el.nodeType === 1 ? (el as Element) : null;
}

const instances = new Map<number, any>();
const instanceUids = new WeakMap<object, number>();
const appByInstance = new WeakMap<object, AppEntry>();
const entryByApp = new WeakMap<object, AppEntry>();
/** element → component, filled while walking the tree (works in production builds too). */
const elementIndex = new WeakMap<Element, { uid: number; depth: number }>();
const rootElsByUid = new Map<number, Element[]>();
const depthByUid = new Map<number, number>();
let apps: AppEntry[] = [];
let seq = 0;

/** Top-level DOM nodes rendered by a component, used as its identity in the page. */
function topElements(vnode: any, guard = 0): Element[] {
  if (!vnode || typeof vnode !== "object" || guard > 12) return [];
  const el = vnode.el as Node | null;
  if (el && el.nodeType === 1) return [el as Element];
  const out: Element[] = [];
  const push = (list: Element[]) => {
    for (const item of list) if (!out.includes(item)) out.push(item);
  };
  if (vnode.component) push(topElements(vnode.component.subTree, guard + 1));
  if (Array.isArray(vnode.children)) {
    for (const child of vnode.children) {
      push(topElements(child, guard + 1));
      if (out.length > 32) break;
    }
  } else if (vnode.children && typeof vnode.children === "object" && Array.isArray(vnode.children.children)) {
    for (const child of vnode.children.children) {
      push(topElements(child, guard + 1));
      if (out.length > 32) break;
    }
  }
  if (vnode.ssContent) push(topElements(vnode.ssContent, guard + 1));
  if (vnode.suspense?.activeBranch) push(topElements(vnode.suspense.activeBranch, guard + 1));
  return out.slice(0, 32);
}

function deepFirstElement(vnode: any, guard = 0): Element | null {
  if (!vnode || typeof vnode !== "object" || guard > 24) return null;
  const el = vnode.el as Node | null;
  if (el && el.nodeType === 1) return el as Element;
  if (vnode.component) {
    const found = deepFirstElement(vnode.component.subTree, guard + 1);
    if (found) return found;
  }
  if (Array.isArray(vnode.children)) {
    for (const child of vnode.children) {
      const found = deepFirstElement(child, guard + 1);
      if (found) return found;
    }
  }
  if (vnode.ssContent) {
    const found = deepFirstElement(vnode.ssContent, guard + 1);
    if (found) return found;
  }
  if (vnode.suspense?.activeBranch) {
    const found = deepFirstElement(vnode.suspense.activeBranch, guard + 1);
    if (found) return found;
  }
  return null;
}

function indexElements(inst: any, uid: number, depth: number) {
  let els: Element[] = [];
  if (isVue2Instance(inst)) {
    const own = vue2Element(inst);
    if (own) els = [own];
  } else {
    els = topElements(inst?.subTree);
    if (!els.length) {
      const first = deepFirstElement(inst?.subTree);
      if (first) els = [first];
    }
  }
  if (!els.length) return;
  rootElsByUid.set(uid, els);
  depthByUid.set(uid, depth);
  for (const el of els) {
    const prev = elementIndex.get(el);
    // A stale entry (its component was pruned) must not shadow a live, shallower
    // one, or picking that element resolves to a uid that no longer exists.
    if (!prev || prev.depth <= depth || !instances.has(prev.uid)) elementIndex.set(el, { uid, depth });
  }
}

/**
 * Maps a clicked element to a component. `__vueParentComponent` only exists in
 * dev builds, so production pages fall back to the root elements collected
 * while building the tree, then to a containment scan for late-mounted nodes.
 *
 * `deep` splits two very different callers: hovering the page (`deep = false`)
 * and acting on one element (`deep = true` — a click, a picker commit, an RPC).
 * The containment scan is thousands of `contains()` calls over every root, which
 * is fine once but ran on every pointermove inside static content, where nothing
 * is ever indexed and the climb always falls through to it. With the scan out of
 * the hover path, its old 4000-root cap is gone too: that cap silently disabled
 * picking for late-mounted nodes on large apps, a correctness bug rather than a
 * perf trade-off.
 */
export function resolveElementUid(target: Element, deep = true): number {
  let node: Element | null = target;
  let guard = 0;
  while (node && guard++ < 300) {
    const hit = elementIndex.get(node);
    if (hit) return hit.uid;
    const direct = (node as any).__vueParentComponent;
    if (direct) {
      const uid = instanceUids.get(direct);
      if (uid) return uid;
    }
    const legacy = (node as any).__vue__;
    if (legacy) {
      const uid = instanceUids.get(legacy);
      if (uid) return uid;
    }
    node = node.parentElement;
  }

  if (deep && rootElsByUid.size) {
    let best = 0;
    let bestDepth = -1;
    for (const [uid, cached] of rootElsByUid) {
      const inst = instances.get(uid);
      if (!inst) continue;
      let els = cached;
      if (!els.some((el) => el.isConnected)) {
        els = topElements(inst.subTree);
        if (!els.length) continue;
        rootElsByUid.set(uid, els);
      }
      let matched = false;
      for (const el of els) {
        if (el === target || el.contains(target)) {
          matched = true;
          break;
        }
      }
      if (!matched) continue;
      const depth = depthByUid.get(uid) ?? 0;
      if (depth >= bestDepth) {
        bestDepth = depth;
        best = uid;
      }
    }
    if (best) return best;
  }
  return 0;
}

export function nameOf(type: any): string {
  if (!type) return "Anonymous";
  if (typeof type === "function") return type.name || "Anonymous";
  const name =
    type.name ||
    type.__name ||
    type.displayName ||
    type.$options?.name ||
    type.$options?._componentTag ||
    (typeof type.__file === "string" ? type.__file.split(/[\\/]/).pop()?.replace(/\.\w+$/, "") : "");
  return name || "Anonymous";
}

export function fileOf(inst: any): string {
  if (isVue2Instance(inst)) return vue2File(inst);
  const type = inst?.type || inst?.$options;
  const file = type?.__file || type?.$options?.__file || "";
  return typeof file === "string" ? file : "";
}

/** Production builds minify names away; fall back to the host tag. */
export function displayNameOf(inst: any): string {
  if (isVue2Instance(inst)) {
    const name = vue2Name(inst);
    if (name) return name;
    const el = vue2Element(inst);
    return el ? el.tagName.toLowerCase() : "Anonymous";
  }
  const name = nameOf(inst?.type);
  if (name !== "Anonymous") return name;
  const tag = firstElement(inst)?.tagName;
  return tag ? tag.toLowerCase() : "Anonymous";
}

export function ensureUid(inst: any, app: AppEntry | null): number {
  if (!inst) return 0;
  let uid = instanceUids.get(inst);
  if (uid) {
    // The instance was pruned as unreachable by an earlier refresh; keep the id
    // the panel already knows and re-attach the strong reference.
    if (!instances.has(uid)) instances.set(uid, inst);
    if (app && !appByInstance.has(inst)) appByInstance.set(inst, app);
    return uid;
  }
  uid = ++seq;
  instances.set(uid, inst);
  instanceUids.set(inst, uid);
  if (app) appByInstance.set(inst, app);
  classifyApp(inst, app);
  patchEmit(inst, uid);
  return uid;
}

/**
 * Records component emits without touching the return value of the original
 * emitter.
 *
 * `instance.emit` is what `$emit` and `useTemplateRef`-style calls reach, but a
 * production build captures `emit` into the setup context the moment `setup()`
 * runs — after our injection — so `defineEmits()` calls would sail past a pure
 * `instance.emit` patch. Listener props (`onXxx`) live on the child's vnode and
 * are looked up by Vue at call time, so wrapping those catches every emit path.
 * The two together would log each event twice, hence the per-call token that
 * lets the listener wrapper skip an event the emitter patch already recorded.
 */
function patchEmit(inst: any, uid: number) {
  if (isVue2Instance(inst)) {
    patchVue2Emit(inst, uid);
    return;
  }
  if (!inst.__vi_emit_patched && typeof inst.emit === "function") {
    inst.__vi_emit_patched = true;
    const original = inst.emit;
    inst.emit = function (this: any, event: string, ...args: any[]) {
      try {
        recordEmit(inst, uid, String(event), args);
        inst.__vi_emit_token = String(event);
      } catch {
        /* never break the app because of inspection */
      }
      try {
        return original.apply(this, arguments as any);
      } finally {
        inst.__vi_emit_token = null;
      }
    };
  }
  wrapListeners(inst, uid);
}

function recordEmit(inst: any, uid: number, event: string, args: unknown[]) {
  try {
    const app = appByInstance.get(inst);
    queueEmit({
      appId: app?.id || "",
      uid,
      name: displayNameOf(inst),
      event,
      args: args.slice(0, 4).map((arg) => toSerializable(arg)),
    });
  } catch {
    /* serialising a payload must never break the page */
  }
}

const LISTENER = /^on[^a-z]/;

/** Vue 2: wrap `$emit` and the parent listeners kept on `vm.$listeners`. */
function wrapVue2Listener(vm: any, uid: number, event: string, listener: any): any {
  const wrapOne = (handler: any) => {
    if (typeof handler !== "function" || handler.__vi_wrapped) return handler;
    const wrapped = function (this: any, ...args: any[]) {
      try {
        recordEmit(vm, uid, event, args);
      } catch {
        /* never break the app because of inspection */
      }
      return handler.apply(this, args);
    };
    (wrapped as any).__vi_wrapped = true;
    return wrapped;
  };
  if (Array.isArray(listener)) return listener.map(wrapOne);
  return wrapOne(listener);
}

function patchVue2Emit(vm: any, uid: number) {
  if (!vm.__vi_emit_patched && typeof vm.$emit === "function") {
    vm.__vi_emit_patched = true;
    const original = vm.$emit.bind(vm);
    vm.$emit = function (this: any, event: string, ...args: any[]) {
      try {
        recordEmit(vm, uid, String(event), args);
      } catch {
        /* never break the app because of inspection */
      }
      return original(event, ...args);
    };
  }
  const listeners = vm.$listeners;
  if (listeners && typeof listeners === "object") {
    for (const event of Object.keys(listeners)) {
      try {
        listeners[event] = wrapVue2Listener(vm, uid, event, listeners[event]);
      } catch {
        /* a frozen listener map just keeps its original handlers */
      }
    }
  }
}

/** `onUpdate:modelValue` → `update:modelValue`, `onClick` → `click`. */
function eventOfListener(key: string): string {
  const raw = key.slice(2);
  return raw ? raw[0]!.toLowerCase() + raw.slice(1) : raw;
}

function wrapListeners(inst: any, uid: number) {
  const props = inst?.vnode?.props;
  if (!props || typeof props !== "object") return;
  let keys: string[] = [];
  try {
    keys = Object.keys(props);
  } catch {
    return;
  }
  for (const key of keys) {
    // onVnodeMounted / onVnodeUnmounted are vnode hooks, not component events.
    if (!LISTENER.test(key) || key.startsWith("onVnode")) continue;
    let handler: any;
    try {
      handler = (props as any)[key];
    } catch {
      continue;
    }
    if (typeof handler !== "function" || (handler as any).__vi_wrapped) continue;
    const event = eventOfListener(key);
    const wrapped = function (this: any, ...args: any[]) {
      // The instance-level patch already logged this emit for this exact call.
      if (inst.__vi_emit_token !== event) recordEmit(inst, uid, event, args);
      return handler.apply(this, args);
    };
    (wrapped as any).__vi_wrapped = true;
    try {
      (props as any)[key] = wrapped;
    } catch {
      /* a frozen vnode just keeps its original listener */
    }
  }
}

function classifyApp(inst: any, app: AppEntry | null) {
  if (!app || app.vue2) return;
  if (app.root && inst === app.root) return;
  if (!app.root && inst?.parent == null) app.root = inst;
}

export function instanceByUid(uid: number): any {
  return instances.get(uid) || null;
}

export function uidOf(inst: any): number {
  return inst ? instanceUids.get(inst) || 0 : 0;
}

export function appIdOf(uid: number): string {
  const inst = instances.get(uid);
  const app = inst ? appByInstance.get(inst) : null;
  return app?.id || "";
}

export function appEntry(id: string): AppEntry | null {
  return apps.find((entry) => entry.id === id) || null;
}

/**
 * Whether an app handle is still mounted. Two shapes: a Vue 3 app object keeps
 * `_instance` and a `_container` that goes away on unmount, while a Vue 2 root
 * instance only loses its `$el` connection. Shared by `detectApps` (which prunes
 * dead apps) and by `tree:get`, which checks the one app the panel asked about
 * instead of rescanning the whole document to find that out.
 */
export function appIsAlive(app: any, vue2 = false): boolean {
  if (!app) return false;
  if (vue2) {
    const el = app.$el as Element | undefined;
    return !el || el.isConnected;
  }
  const container = app._container as Element | null;
  return !(!app._instance && container && !container.isConnected);
}

export function isEntryAlive(entry: AppEntry): boolean {
  return appIsAlive(entry.app, entry.vue2);
}

export function allApps(): AppEntry[] {
  return apps;
}

export function appOfInstance(inst: any): AppEntry | null {
  let node = inst;
  let guard = 0;
  while (node && guard++ < 200) {
    const found = appByInstance.get(node);
    if (found) return found;
    node = node.parent || node.$parent;
  }
  // fall back to the app whose root contains this instance
  for (const entry of apps) {
    if (entry.root === inst) return entry;
  }
  return null;
}

function containerLabel(app: any): string {
  const container = (app?._container as Element | undefined) || (app?.$el as Element | undefined);
  if (!container) return "";
  if (container.id) return `#${container.id}`;
  return `<${container.tagName.toLowerCase()}>`;
}

function rootInstanceOf(app: any): any {
  return app?._instance || app?._container?._vnode?.component || null;
}

function appKey(app: any): string {
  const el = (app?._container as Element | undefined) || (app?.$el as Element | undefined);
  if (!el) return "app";
  if (el.id) return el.id;
  const tag = (el.tagName || "div").toLowerCase();
  const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean)[0] : "";
  return cls ? `${tag}-${cls}` : tag;
}

let scanCache: { at: number; vue3: any[]; vue2: any[] } | null = null;

/**
 * Walks the document (including open shadow roots) looking for mounted apps.
 * A page can host several Vue apps (GitLab mounts four), so this always runs
 * instead of stopping at the first `#app`. Results are cached briefly because
 * the panel asks for the app list fairly often.
 */
function scanDocument(limit = 20000): { vue3: any[]; vue2: any[] } {
  const now = Date.now();
  if (scanCache && now - scanCache.at < 700) return scanCache;
  const vue3: any[] = [];
  const vue2: any[] = [];
  const queue: any[] = [];
  if (document.documentElement) queue.push(document.documentElement);
  let head = 0;
  while (head < queue.length && head < limit) {
    const el = queue[head++];
    if (el.__vue_app__) vue3.push(el.__vue_app__);
    else if (el.__vue__) vue2.push(el.__vue__);
    const shadow = el.shadowRoot;
    if (shadow) for (const child of shadow.children) queue.push(child);
    const children = el.children;
    if (children) for (let i = 0; i < children.length; i++) queue.push(children[i]);
  }
  scanCache = { at: now, vue3, vue2 };
  return scanCache;
}

/** Finds every mounted Vue 3 application on the page. */
export function detectApps(force = false): AppEntry[] {
  if (force) scanCache = null;
  const found: any[] = [];
  const hook = (window as any).__VUE_DEVTOOLS_GLOBAL_HOOK__;
  if (hook?.apps && typeof hook.apps.forEach === "function") {
    hook.apps.forEach((app: any) => app && found.push(app));
  }

  const containers = new Set<Element>();
  document.querySelectorAll("#app, #root, #__nuxt, [data-v-app], [data-vue-app], body > *").forEach((el) => containers.add(el));
  for (const el of containers) {
    const app = (el as any).__vue_app__;
    if (app) found.push(app);
  }

  // Deep mount points: production apps may mount on any element, including
  // inside open shadow roots, and a page can host several apps at once.
  const scanned = scanDocument();
  for (const app of scanned.vue3) found.push(app);

  // Vue 2 mounts one root instance per application; every component root carries
  // its own `__vue__`, so collapse them onto `$root` and dedupe by reference.
  const vue2Roots = new Map<object, any>();
  for (const vm of scanned.vue2) {
    if (!vm) continue;
    const root = vm.$root || vm;
    if (!vue2Roots.has(root)) vue2Roots.set(root, root);
  }

  const unique: any[] = [];
  for (const app of found) {
    if (!app || unique.includes(app)) continue;
    // Drop apps that were unmounted (container detached, instance gone).
    if (!appIsAlive(app)) continue;
    unique.push(app);
  }

  const next: AppEntry[] = [];
  const usedIds = new Set<string>();
  unique.forEach((app) => {
    let entry = entryByApp.get(app);
    if (!entry) {
      const key = appKey(app);
      let id = `a-${key}`;
      let n = 1;
      while (usedIds.has(id)) id = `a-${key}-${++n}`;
      entry = { id, app, root: rootInstanceOf(app), vue2: false };
      entryByApp.set(app, entry);
    }
    usedIds.add(entry.id);
    entry.root = rootInstanceOf(app) || entry.root;
    next.push(entry);
  });

  for (const root of vue2Roots.values()) {
    if (!appIsAlive(root, true)) continue;
    let entry = entryByApp.get(root);
    if (!entry) {
      const key = appKey(root);
      let id = `a-${key}`;
      let n = 1;
      while (usedIds.has(id)) id = `a-${key}-${++n}`;
      entry = { id, app: root, root, vue2: true };
      entryByApp.set(root, entry);
    }
    usedIds.add(entry.id);
    next.push(entry);
  }

  const previous = apps;
  apps = next;
  if (!apps.length) {
    instances.clear();
    rootElsByUid.clear();
    depthByUid.clear();
    // `seq` keeps counting on purpose: `instanceUids` is a WeakMap that cannot be
    // cleared, so rewinding the counter could hand a still-referenced instance's
    // uid to a new one and leave two ids pointing at the same object.
  } else if (previous.length !== apps.length || previous.some((entry, index) => entry !== apps[index])) {
    pruneOrphanApps(next);
  }
  return apps;
}

/**
 * An app that unmounted takes its instances with it, and no later buildTree can
 * reach them: only the survivors get walked. Entry objects are stable for a live
 * app (`entryByApp`), so identity — not the id, which a remount into the same
 * container reuses — decides who is still around.
 */
function pruneOrphanApps(next: AppEntry[]) {
  const live = new Set<AppEntry>(next);
  for (const uid of instances.keys()) {
    const inst = instances.get(uid);
    const owner = inst ? appByInstance.get(inst) : null;
    if (!owner || live.has(owner)) continue;
    instances.delete(uid);
    rootElsByUid.delete(uid);
    depthByUid.delete(uid);
  }
}

export function vueVersion(): string {
  const globalVue = (window as any).Vue?.version as string | undefined;
  if (globalVue) return globalVue;
  for (const entry of apps) {
    const version = entry.app?.version;
    if (typeof version === "string" && version) return version;
  }
  const hook = (window as any).__VUE_DEVTOOLS_GLOBAL_HOOK__;
  return hook?.Vue?.version || "";
}

/**
 * API style of an app. The root component alone is a poor sample (many apps
 * mount a bare render-function shell), so walk a handful of instances and count
 * what they actually use.
 */
export function apiModeOf(entry: AppEntry): "composition" | "options" | "mixed" | "unknown" {
  if (entry.vue2) return "options";
  const root = entry.root;
  if (!root) return "unknown";
  let composition = 0;
  let options = 0;
  const seen = new Set<object>();
  const queue: any[] = [root];
  let head = 0;
  while (head < queue.length && seen.size < 80) {
    const inst = queue[head++];
    if (!inst || typeof inst !== "object" || seen.has(inst)) continue;
    seen.add(inst);
    const type = inst.type || {};
    const hasSetupState = !!inst.setupState && Object.keys(inst.setupState).length > 0;
    const hasData = !!inst.data && Object.keys(inst.data).length > 0;
    // Compiled SFCs often expose `setup` without any returned bindings, so the
    // options object itself is the better signal there.
    if (hasSetupState || typeof type.setup === "function") composition += 1;
    else if (hasData || type.data || type.methods || type.created) options += 1;
    const vnode = inst.subTree;
    const children = Array.isArray(vnode?.children)
      ? vnode.children
      : Array.isArray(vnode?.children?.children)
        ? vnode.children.children
        : [];
    for (const child of children) if (child?.component) queue.push(child.component);
    if (vnode?.component) queue.push(vnode.component);
    if (vnode?.dynamicChildren) for (const child of vnode.dynamicChildren) if (child?.component) queue.push(child.component);
  }
  if (composition && options) return "mixed";
  if (composition) return "composition";
  if (options) return "options";
  // Nothing conclusive among the first 80 components: say nothing rather than guess.
  return "unknown";
}

export function appNameOf(entry: AppEntry): string {
  if (entry.vue2) {
    const name = vue2Name(entry.root);
    return name || "App";
  }
  const type = entry.root?.type || entry.app?._component;
  const name = nameOf(type);
  return name === "Anonymous" ? "App" : name;
}

function pushNode(out: TreeNode[], seen: Set<number>, inst: any, app: AppEntry, parent: number, depth: number, inactive = false): TreeNode {
  const uid = ensureUid(inst, app);
  const name = displayNameOf(inst);
  const propCount = isVue2Instance(inst)
    ? inst.$props
      ? Object.keys(inst.$props).length
      : 0
    : inst.props
      ? Object.keys(inst.props).length
      : 0;
  const node: TreeNode = {
    uid,
    appId: app.id,
    parent,
    depth,
    name,
    file: fileOf(inst),
    children: 0,
    props: propCount,
    inactive: inactive || undefined,
    builtin: BUILTINS.has(name) || undefined,
  };
  out.push(node);
  seen.add(uid);
  indexElements(inst, uid, depth);
  return node;
}

function walkVNode(vnode: any, app: AppEntry, parent: number, depth: number, out: TreeNode[], seen: Set<number>, inactive = false): number {
  if (!vnode || typeof vnode !== "object" || depth > 500) return 0;

  if (vnode.component) {
    const inst = vnode.component;
    const existing = instanceUids.get(inst);
    if (existing && seen.has(existing)) return 0;
    const node = pushNode(out, seen, inst, app, parent, depth, inactive);
    const before = out.length;
    node.children = walkVNode(inst.subTree, app, node.uid, depth + 1, out, seen, inactive);
    if (!node.children) node.children = out.slice(before).filter((child) => child.parent === node.uid).length;
    return 1;
  }

  let count = 0;
  const children = vnode.children;
  if (Array.isArray(children)) {
    for (const child of children) count += walkVNode(child, app, parent, depth, out, seen, inactive);
  } else if (children && typeof children === "object" && Array.isArray(children.children)) {
    // Teleport payload
    for (const child of children.children) count += walkVNode(child, app, parent, depth, out, seen, inactive);
  } else if (Array.isArray(vnode.dynamicChildren)) {
    for (const child of vnode.dynamicChildren) count += walkVNode(child, app, parent, depth, out, seen, inactive);
  }

  if (vnode.ssContent) count += walkVNode(vnode.ssContent, app, parent, depth, out, seen, inactive);
  if (vnode.suspense?.activeBranch) count += walkVNode(vnode.suspense.activeBranch, app, parent, depth, out, seen, inactive);
  return count;
}

/** Walks a Vue 2 instance through its public `$children` chain. */
function walkVue2(vm: any, app: AppEntry, parent: number, depth: number, out: TreeNode[], seen: Set<number>, inactive = false): number {
  const existing = instanceUids.get(vm);
  if (existing && seen.has(existing)) return 0;
  const node = pushNode(out, seen, vm, app, parent, depth, inactive);
  const children = Array.isArray(vm.$children) ? vm.$children : [];
  for (const child of children) walkVue2(child, app, node.uid, depth + 1, out, seen, inactive);
  node.children = children.length;
  return 1;
}

/**
 * Instances that dropped out of the tree are unreachable from the panel, yet the
 * three strong maps kept every one of them — plus its detached DOM — for the
 * lifetime of the page, so a long-lived SPA paid for every route it ever
 * visited. Pruning is per app: building one app's tree must never drop another
 * app's components. KeepAlive cache entries are already in `live` because
 * walkVNode registered them as inactive nodes.
 */
function pruneAppInstances(app: AppEntry, live: Set<number>) {
  for (const uid of instances.keys()) {
    if (live.has(uid)) continue;
    const inst = instances.get(uid);
    if (!inst) continue;
    if (appByInstance.get(inst) !== app) continue;
    instances.delete(uid);
    rootElsByUid.delete(uid);
    depthByUid.delete(uid);
  }
}

/** Builds a flat, depth-annotated component tree for one app. */
export function buildTree(app: AppEntry): TreeNode[] {
  const out: TreeNode[] = [];
  const seen = new Set<number>();
  if (!app.root) return out;

  if (app.vue2) {
    // walkVue2 pushes the root itself; do not register it beforehand, or the
    // seen-set guard short-circuits before its `$children` are walked.
    walkVue2(app.root, app, 0, 0, out, seen);
    const rootNode = out[0];
    if (rootNode) rootNode.name = appNameOf(app);
  } else {
  const rootNode = pushNode(out, seen, app.root, app, 0, 0);
  rootNode.name = appNameOf(app);
  rootNode.children = walkVNode(app.root.subTree, app, rootNode.uid, 1, out, seen);

  // KeepAlive keeps unmounted instances around; expose them as inactive entries.
  for (const node of [...out]) {
    if (!node.builtin) continue;
    const inst = instances.get(node.uid);
    const cache = inst?.__v_cache as Map<any, any> | undefined;
    if (!cache) continue;
    for (const cachedVNode of cache.values()) {
      if (!cachedVNode?.component) continue;
      const uid = instanceUids.get(cachedVNode.component);
      if (uid && seen.has(uid)) continue;
      walkVNode(cachedVNode, app, node.uid, node.depth + 1, out, seen, true);
    }
  }
  }

  // propagate child counts for nodes that were registered without walking (kept for safety)
  const counts = new Map<number, number>();
  for (const node of out) {
    if (!node.parent) continue;
    counts.set(node.parent, (counts.get(node.parent) || 0) + 1);
  }
  for (const node of out) {
    if (!node.children && counts.has(node.uid)) node.children = counts.get(node.uid)!;
  }
  pruneAppInstances(app, seen);
  return out;
}

export function countComponents(app: AppEntry): number {
  return buildTree(app).length;
}

/**
 * Cheap component counter used by the app switcher: walks the vnode tree but
 * never allocates nodes or rebuilds the element index, so listing five apps on
 * a 600-component page stays fast.
 */
function countInstances(vnode: any, seen: Set<object>, guard = 0): number {
  if (!vnode || typeof vnode !== "object" || guard > 500) return 0;
  let total = 0;
  if (vnode.component) {
    const inst = vnode.component;
    if (seen.has(inst)) return 0;
    seen.add(inst);
    total += 1 + countInstances(inst.subTree, seen, guard + 1);
  }
  const children = vnode.children;
  if (Array.isArray(children)) {
    for (const child of children) total += countInstances(child, seen, guard + 1);
  } else if (children && typeof children === "object" && Array.isArray(children.children)) {
    for (const child of children.children) total += countInstances(child, seen, guard + 1);
  } else if (Array.isArray(vnode.dynamicChildren)) {
    for (const child of vnode.dynamicChildren) total += countInstances(child, seen, guard + 1);
  }
  if (vnode.ssContent) total += countInstances(vnode.ssContent, seen, guard + 1);
  if (vnode.suspense?.activeBranch) total += countInstances(vnode.suspense.activeBranch, seen, guard + 1);
  return total;
}

function countVue2(vm: any, seen: Set<object>, guard = 0): number {
  if (!vm || guard > 500) return 0;
  if (seen.has(vm)) return 0;
  seen.add(vm);
  let total = 1;
  for (const child of Array.isArray(vm.$children) ? vm.$children : []) total += countVue2(child, seen, guard + 1);
  return total;
}

export function countComponentsFast(app: AppEntry): number {
  if (!app.root) return 0;
  if (app.vue2) return countVue2(app.root, new Set([app.root]));
  return 1 + countInstances(app.root.subTree, new Set([app.root]));
}

export function listApps(): AppInfo[] {
  const list = apps.map((entry) => {
    let components = 0;
    try {
      components = countComponentsFast(entry);
    } catch {
      components = 0;
    }
    const globalProps = entry.app?.config?.globalProperties;
    const root: any = entry.root;
    return {
      id: entry.id,
      name: appNameOf(entry),
      mount: containerLabel(entry.app),
      version: entry.app?.version || root?.$options?._base?.version || vueVersion() || (entry.vue2 ? "2.x" : "3.x"),
      api: apiModeOf(entry),
      components,
      pinia: !!globalProps?.$pinia,
      router: entry.vue2 ? !!root?.$router : !!globalProps?.$router,
      piniaVersion: globalProps?.$pinia?.version,
      routerVersion: globalProps?.$router?.version || root?.$router?.version,
      vue2: entry.vue2,
      updatedAt: Date.now(),
    };
  });

  // Pages like GitLab mount several apps that all resolve to "App"; number the
  // duplicates the way the official DevTools does (App 1, App 2, …).
  const totals = new Map<string, number>();
  for (const item of list) totals.set(item.name, (totals.get(item.name) || 0) + 1);
  const seen = new Map<string, number>();
  for (const item of list) {
    if ((totals.get(item.name) || 0) < 2) continue;
    const n = (seen.get(item.name) || 0) + 1;
    seen.set(item.name, n);
    item.name = `${item.name} ${n}`;
  }
  return list;
}

export function findAppByRoot(inst: any): AppEntry | null {
  if (!inst) return null;
  for (const entry of apps) {
    if (entry.root === inst) return entry;
    if (entry.app === inst) return entry;
  }
  return null;
}

/** Temporary diagnostic: dump the raw Vue2 `$children` chain the collector sees per app. */
export function debugAppTree(): Array<{
  id: string;
  vue2: boolean;
  rootName: string;
  mount: string;
  subtree: number;
  treeCount: number;
  chain: Array<{ depth: number; name: string; children: number; el: string }>;
  tree: Array<{ depth: number; name: string; children: number }>;
}> {
  return apps.map((entry) => {
    const root = entry.root;
    const chain: Array<{ depth: number; name: string; children: number; el: string }> = [];
    const seen = new Set<object>();
    const walk = (vm: any, depth: number) => {
      if (!vm || depth > 30 || seen.has(vm)) return;
      seen.add(vm);
      const opts = vm.$options || {};
      chain.push({
        depth,
        name: opts.name || opts._componentTag || opts._propName || "(anon)",
        children: Array.isArray(vm.$children) ? vm.$children.length : 0,
        el: vm.$el ? String(vm.$el.tagName || "#text") : "",
      });
      for (const child of Array.isArray(vm.$children) ? vm.$children : []) walk(child, depth + 1);
    };
    walk(root, 0);
    const tree = buildTree(entry).map((n) => ({ depth: n.depth, name: n.name, children: n.children }));
    return {
      id: entry.id,
      vue2: entry.vue2,
      rootName: vue2Name(root) || "App",
      mount: containerLabel(entry.app),
      subtree: chain.length,
      treeCount: tree.length,
      chain,
      tree,
    };
  });
}

export function elementOf(uid: number): Element | null {
  const inst = instances.get(uid);
  if (!inst) return null;
  if (isVue2Instance(inst)) return vue2Element(inst);
  const roots = topElements(inst.subTree);
  if (roots.length) return roots[0] || null;
  const deep = deepFirstElement(inst.subTree);
  if (deep) return deep;
  const loose = firstElement(inst.subTree);
  if (loose) return loose;
  const own = inst.vnode?.el || inst.el;
  return own && own.nodeType === 1 ? (own as Element) : null;
}