import type {
  ComponentDetails,
  RouteRecord,
  RouterInfo,
  SectionData,
  StoreDetails,
  StoreSummary,
  ValueEntry,
} from "@lib/types";
import { describeElement, elementOfInstance } from "@page/dom";
import { makeEntry, previewText, reactiveLabel, toSerializable } from "@page/serialize";
import { allApps, appEntry, displayNameOf, fileOf, instanceByUid, uidOf } from "@page/tree";
import { emitEvent } from "@page/channel";

const HIDDEN_KEYS = new Set(["__v_skip", "__v_isReactive", "__v_isReadonly", "__v_raw"]);

function isVue2Instance(inst: any): boolean {
  return !!inst && typeof inst === "object" && "$options" in inst && "$children" in inst && !("subTree" in inst);
}

function unwrap(value: unknown): unknown {
  let current: any = value;
  let guard = 0;
  while (guard++ < 3) {
    let isRef = false;
    try {
      isRef = !!current && current.__v_isRef === true;
    } catch {
      return current;
    }
    if (!isRef) break;
    try {
      current = current.value;
    } catch {
      return current;
    }
  }
  return current;
}

/** Computed refs and readonly wrappers reject writes, so the panel must not offer editing. */
function isWritableRx(rx: string): boolean {
  return rx !== "Computed" && rx !== "Readonly" && rx !== "ShallowReadonly";
}

function keysOf(record: Record<string, unknown> | null | undefined): string[] {
  if (!record) return [];
  return Object.keys(record).filter((key) => !HIDDEN_KEYS.has(key) && !key.startsWith("__v_"));
}

/**
 * Reads the raw value behind a key. `setupState` is a `proxyRefs` proxy, so a
 * plain property read returns the unwrapped value and loses the ref itself;
 * the property descriptor still points at the raw ref — which is what the
 * DevTools needs in order to print (Ref) / (Computed).
 */
function rawValueOf(record: any, key: string | symbol): unknown {
  try {
    const desc = Object.getOwnPropertyDescriptor(record, key);
    if (desc && "value" in desc) return desc.value;
  } catch {
    /* exotic proxies may refuse */
  }
  try {
    return record[key];
  } catch {
    return undefined;
  }
}

function looksLikeProps(value: unknown, props: Record<string, unknown> | null | undefined): boolean {
  if (!value || !props || typeof value !== "object") return false;
  const valueKeys = Object.keys(value);
  const propKeys = Object.keys(props);
  if (!propKeys.length || valueKeys.length !== propKeys.length) return false;
  return propKeys.every((key) => valueKeys.includes(key));
}

/** Imported SFCs land in setupState; they are not app state. */
function isComponentDefinition(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const def = value as Record<string, any>;
  if (def.__v_isRef || def.__v_raw) return false;
  const named = typeof def.__name === "string" || typeof def.name === "string";
  return named && typeof def.render === "function" && (typeof def.setup === "function" || !!def.props);
}

/**
 * `inst.props` is the resolved proxy and is usually readable, but some builds
 * hand back a dead proxy after an in-place update. In that case fall back to the
 * raw vnode props, which are plain data.
 */
function readProps(inst: any): SectionData {
  // Props flow down one way in both Vue 2 and Vue 3; never offer editing them.
  const section = buildSection(inst?.props, "prop", false);
  const broken = !section.entries.length || section.entries.every((entry) => String(entry.preview).startsWith("[unreadable"));
  if (!broken) return section;
  try {
    const declared = inst?.type?.props;
    const raw: Record<string, unknown> | null = inst?.vnode?.props || null;
    if (!raw) return section;
    const names = Array.isArray(declared) ? declared : declared && typeof declared === "object" ? Object.keys(declared) : Object.keys(raw);
    const filtered: Record<string, unknown> = {};
    for (const name of names) {
      if (!(name in raw)) continue;
      try {
        filtered[name] = (raw as any)[name];
      } catch {
        /* skip */
      }
    }
    const fallback = buildSection(filtered, "prop", false);
    return fallback.entries.length ? fallback : section;
  } catch {
    return section;
  }
}

/**
 * Attributes the parent render passed down but the component never declared as
 * props: `class`, `style`, `id`, `data-*`, plus inline listeners. Vue keeps them
 * on `inst.attrs`, so the panel can show them the way the official devtools does.
 */
function attrsSection(inst: any): SectionData {
  const attrs = inst?.attrs;
  if (!attrs) return { entries: [], count: 0 };
  const section = buildSection(attrs, "attr", false);
  if (!section.count) return section;
  return { ...section, note: "Attributes are passed in by the parent render — read-only here." };
}

function buildSection(record: Record<string, unknown> | null | undefined, source: string, editable: boolean, filter?: (key: string) => boolean): SectionData {
  const entries: ValueEntry[] = [];
  let keys: string[] = [];
  try {
    keys = keysOf(record);
  } catch {
    // A record whose own keys cannot be enumerated (revoked proxy) must not
    // take the whole section down.
    keys = [];
  }
  for (const key of keys) {
    try {
      if (filter && !filter(key)) continue;
    } catch {
      continue;
    }
    try {
      const raw = rawValueOf(record, key);
      const rx = reactiveLabel(raw);
      entries.push(makeEntry(key, unwrap(raw), source, editable && isWritableRx(rx), rx));
    } catch (error) {
      // Last resort: expose the key with whatever we could read, so a hostile
      // getter can no longer blank out a whole section.
      let preview = `[unreadable: ${(error as Error)?.message || String(error)}]`;
      try {
        preview = previewText(unwrap((record as any)[key]));
      } catch {
        /* keep the diagnostic text */
      }
      entries.push({
        key,
        kind: "unknown",
        type: "Unknown",
        preview,
        value: null,
        editable: false,
        source,
      });
    }
  }
  return { entries, count: entries.length };
}

function symbolEntries(record: Record<PropertyKey, unknown>, source: string): ValueEntry[] {
  const entries: ValueEntry[] = [];
  for (const symbol of Object.getOwnPropertySymbols(record)) {
    try {
      const raw = rawValueOf(record, symbol);
      entries.push(makeEntry(String(symbol), unwrap(raw), source, false, reactiveLabel(raw)));
    } catch {
      /* ignore */
    }
  }
  return entries;
}

function countSubtree(inst: any): number {
  let total = 0;
  const seen = new Set<any>();
  const walk = (vnode: any, depth: number) => {
    if (!vnode || typeof vnode !== "object" || depth > 300) return;
    if (vnode.component) {
      if (seen.has(vnode.component)) return;
      seen.add(vnode.component);
      total += 1;
      walk(vnode.component.subTree, depth + 1);
      if (vnode.component.__v_cache) {
        for (const cached of (vnode.component.__v_cache as Map<any, any>).values()) walk(cached, depth + 1);
      }
      return;
    }
    if (Array.isArray(vnode.children)) {
      for (const child of vnode.children) walk(child, depth + 1);
    } else if (vnode.children && typeof vnode.children === "object" && Array.isArray(vnode.children.children)) {
      for (const child of vnode.children.children) walk(child, depth + 1);
    }
    if (vnode.ssContent) walk(vnode.ssContent, depth + 1);
    if (vnode.suspense?.activeBranch) walk(vnode.suspense.activeBranch, depth + 1);
  };
  if (inst?.subTree) walk(inst.subTree, 0);
  return total;
}

function directChildren(inst: any): number {
  let count = 0;
  const seen = new Set<any>();
  if (!inst) return 0;
  const walk = (vnode: any, depth: number) => {
    if (!vnode || typeof vnode !== "object" || depth > 4) return;
    if (vnode.component) {
      if (seen.has(vnode.component)) return;
      seen.add(vnode.component);
      count += 1;
      return;
    }
    if (Array.isArray(vnode.children)) for (const child of vnode.children) walk(child, depth + 1);
    if (vnode.ssContent) walk(vnode.ssContent, depth + 1);
    if (vnode.suspense?.activeBranch) walk(vnode.suspense.activeBranch, depth + 1);
  };
  walk(inst.subTree, 0);
  return count;
}

function provideSection(inst: any): SectionData {
  const entries: ValueEntry[] = [];
  const own: Record<PropertyKey, unknown> = inst?.provides || {};
  if (inst?.provides) {
    for (const key of Object.keys(own)) {
      try {
        const raw = rawValueOf(own, key);
        const rx = reactiveLabel(raw);
        entries.push(makeEntry(key, unwrap(raw), "provide", isWritableRx(rx), rx));
      } catch {
        /* ignore */
      }
    }
    entries.push(...symbolEntries(own, "provide"));
  }

  const seen = new Set(entries.map((entry) => entry.key));
  let parent = inst?.parent;
  let guard = 0;
  while (parent && guard++ < 60) {
    const provides = parent.provides as Record<PropertyKey, unknown> | undefined;
    if (provides) {
      for (const key of Object.keys(provides)) {
        if (seen.has(key)) continue;
        seen.add(key);
        try {
          const raw = rawValueOf(provides, key);
          entries.push(makeEntry(key, unwrap(raw), `inject · ${displayNameOf(parent)}`, false, reactiveLabel(raw)));
        } catch {
          /* ignore */
        }
      }
      for (const symbol of Object.getOwnPropertySymbols(provides)) {
        const label = String(symbol);
        if (seen.has(label)) continue;
        seen.add(label);
        try {
          const raw = rawValueOf(provides, symbol);
          entries.push(makeEntry(label, unwrap(raw), `inject · ${displayNameOf(parent)}`, false, reactiveLabel(raw)));
        } catch {
          /* ignore */
        }
      }
    }
    parent = parent.parent;
  }

  return {
    entries: sortProvideEntries(entries),
    count: entries.length,
    note: entries.some((entry) => entry.source.startsWith("inject")) ? "Values provided by ancestors are read-only here." : undefined,
  };
}

/** Vue Router and Vue internals register symbols; keep app values on top. */
function isInternalKey(key: string): boolean {
  if (!key.startsWith("Symbol(")) return false;
  return /router|vnode|devtools|transition|suspense|teleport/i.test(key);
}

function sortProvideEntries(entries: ValueEntry[]): ValueEntry[] {
  const rank = (entry: ValueEntry) => {
    if (isInternalKey(entry.key)) return 2;
    if (entry.key.startsWith("Symbol(")) return 1;
    return 0;
  };
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => rank(a.entry) - rank(b.entry) || a.index - b.index)
    .map((item) => item.entry);
}

/* --------------------------------- Vue 2 ---------------------------------- */

function readPropsVue2(vm: any): SectionData {
  // Vue 2 props flow down one way; never offer editing them from the inspector.
  return buildSection(vm.$props || {}, "prop", false);
}

function stateSectionVue2(vm: any): SectionData {
  const entries: ValueEntry[] = [];
  const data = vm.$data || {};
  entries.push(...buildSection(data, "data", true).entries);

  const computed = vm.$options?.computed;
  if (computed && typeof computed === "object") {
    for (const key of Object.keys(computed)) {
      if (entries.some((entry) => entry.key === key)) continue;
      try {
        entries.push(makeEntry(key, unwrap(vm[key]), "computed", false, "Computed"));
      } catch {
        /* computed may throw */
      }
    }
  }
  return { entries, count: entries.length, note: entries.some((e) => e.kind === "function") ? "Functions are listed but not editable." : undefined };
}

function provideSectionVue2(vm: any): SectionData {
  const entries: ValueEntry[] = [];
  const own: Record<PropertyKey, unknown> = vm._provided || {};
  for (const key of Object.keys(own)) {
    try {
      const raw = (own as any)[key];
      entries.push(makeEntry(key, unwrap(raw), "provide", false, reactiveLabel(raw)));
    } catch {
      /* ignore */
    }
  }

  const seen = new Set(entries.map((entry) => entry.key));
  let parent = vm.$parent;
  let guard = 0;
  while (parent && guard++ < 60) {
    const provided = parent._provided as Record<PropertyKey, unknown> | undefined;
    if (provided) {
      for (const key of Object.keys(provided)) {
        if (seen.has(key)) continue;
        seen.add(key);
        try {
          const raw = (provided as any)[key];
          entries.push(makeEntry(key, unwrap(raw), `inject · ${displayNameOf(parent)}`, false, reactiveLabel(raw)));
        } catch {
          /* ignore */
        }
      }
    }
    parent = parent.$parent;
  }

  return {
    entries: sortProvideEntries(entries),
    count: entries.length,
    note: entries.some((entry) => entry.source.startsWith("inject")) ? "Values provided by ancestors are read-only here." : undefined,
  };
}

function getDetailsVue2(appId: string, vm: any): ComponentDetails | null {
  const el = elementOfInstance(vm);
  const dom = describeElement(el);
  const state = stateSectionVue2(vm);
  const props = readPropsVue2(vm);
  const attrs: SectionData = buildSection(vm.$attrs || {}, "attr", false);
  if (attrs.count) attrs.note = "Attributes and listeners are passed in by the parent — read-only here.";

  const parents: Array<{ uid: number; name: string }> = [];
  let parent = vm.$parent;
  let guard = 0;
  while (parent && guard++ < 60) {
    parents.unshift({ uid: uidOf(parent), name: displayNameOf(parent) });
    parent = parent.$parent;
  }

  const declaredEmits = vm.$options?.emits;
  const emitNames = Array.isArray(declaredEmits) ? declaredEmits.map(String) : Object.keys(declaredEmits || {});
  const emits = Array.from(new Set([...Object.keys(vm.$listeners || {}), ...emitNames]));

  return {
    appId,
    uid: uidOf(vm),
    name: displayNameOf(vm),
    file: fileOf(vm),
    tag: dom.tag,
    selector: dom.selector,
    classes: dom.classes,
    parents,
    sections: {
      props,
      state: { entries: state.entries, count: state.count, note: state.note },
      attrs,
      provide: provideSectionVue2(vm),
    },
    emits,
    slots: Object.keys(vm.$slots || {}),
    subtree: countVue2Subtree(vm),
    ownComponents: Array.isArray(vm.$children) ? vm.$children.length : 0,
    renderMode: "Options API",
  };
}

function countVue2Subtree(vm: any): number {
  let total = 0;
  const seen = new Set<any>();
  const walk = (node: any, depth: number) => {
    if (!node || depth > 300 || seen.has(node)) return;
    seen.add(node);
    total += 1;
    for (const child of Array.isArray(node.$children) ? node.$children : []) walk(child, depth + 1);
  };
  walk(vm, 0);
  return total - 1;
}

export function getDetails(appId: string, uid: number): ComponentDetails | null {
  const entry = appEntry(appId);
  const inst = instanceByUid(uid);
  if (!entry || !inst) return null;
  if (isVue2Instance(inst)) return getDetailsVue2(appId, inst);

  const el = elementOfInstance(inst);
  const dom = describeElement(el);
  const stateEntries: ValueEntry[] = [];
  let stateSource = "setup";

  if (inst.setupState && Object.keys(inst.setupState).length) {
    const section = buildSection(
      inst.setupState,
      "setup",
      true,
      (key) => !isComponentDefinition(inst.setupState[key]) && !(key === "props" && looksLikeProps(inst.setupState.props, inst.props)),
    );
    stateEntries.push(...section.entries);
  }
  if (inst.data && Object.keys(inst.data).length) {
    const section = buildSection(inst.data, "data", true);
    stateEntries.push(...section.entries);
    stateSource = "data";
  }
  // Options API computed values live on ctx; list them read-only.
  const optionComputed = inst.type?.computed || inst.$options?.computed;
  if (optionComputed && typeof optionComputed === "object") {
    for (const key of Object.keys(optionComputed)) {
      if (stateEntries.some((entry) => entry.key === key)) continue;
      try {
        const value = inst.ctx?.[key];
        stateEntries.push(makeEntry(key, unwrap(value), "computed", false, "Computed"));
      } catch {
        /* computed may throw */
      }
    }
  }

  const props = readProps(inst);
  const parents: Array<{ uid: number; name: string }> = [];
  let parent = inst.parent;
  let guard = 0;
  while (parent && guard++ < 60) {
    parents.unshift({ uid: uidOf(parent), name: displayNameOf(parent) });
    parent = parent.parent;
  }

  const declares = inst.type?.emits || inst.emitsOptions;
  let emits: string[] = [];
  if (Array.isArray(declares)) emits = declares.map(String);
  else if (declares && typeof declares === "object") emits = Object.keys(declares);

  return {
    appId,
    uid,
    name: displayNameOf(inst),
    file: fileOf(inst),
    tag: dom.tag,
    selector: dom.selector,
    classes: dom.classes,
    parents,
    sections: {
      props,
      state: { entries: stateEntries, count: stateEntries.length, note: stateEntries.some((e) => e.kind === "function") ? "Functions are listed but not editable." : undefined },
      attrs: attrsSection(inst),
      provide: provideSection(inst),
    },
    emits,
    slots: Object.keys(inst.slots || {}),
    subtree: countSubtree(inst),
    ownComponents: directChildren(inst),
    renderMode: inst.setupState && Object.keys(inst.setupState).length ? "Composition API" : inst.data ? "Options API" : "Unknown",
  };
}

function resolveRoot(inst: any, section: string, path: Array<string | number>): any {
  if (isVue2Instance(inst)) {
    if (section === "props") return inst.$props;
    if (section === "attrs") return inst.$attrs;
    if (section === "provide") return inst._provided;
    if (section === "state") return inst.$data;
  }
  if (section === "props") return inst.props;
  if (section === "attrs") return inst.attrs;
  if (section === "provide") return inst.provides;
  if (section === "state") {
    const first = path[0];
    if (first != null && inst.setupState && first in inst.setupState) return inst.setupState;
    if (first != null && inst.data && first in inst.data) return inst.data;
    return inst.setupState && Object.keys(inst.setupState).length ? inst.setupState : inst.data;
  }
  throw new Error(`Unknown section: ${section}`);
}

function writePath(root: any, path: Array<string | number>, value: unknown, remove: boolean) {
  if (!root) throw new Error("Nothing to write to");
  if (!path.length) throw new Error("Empty path");
  let target = root;
  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i]!;
    const next = target?.[key];
    if (next == null) throw new Error(`Path not found: ${path.slice(0, i + 1).join(".")}`);
    target = next;
  }
  const last = path[path.length - 1]!;
  if (remove) {
    if (Array.isArray(target) && typeof last === "number") target.splice(last, 1);
    else delete target[last];
  } else {
    target[last] = value;
  }
}

function readPath(root: any, path: Array<string | number>): unknown {
  let target = root;
  for (const key of path) {
    if (target == null) return undefined;
    try {
      target = target[key as any];
    } catch {
      return undefined;
    }
  }
  return target;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return false;
  if (typeof a === "object" && typeof b === "object") {
    try {
      return JSON.stringify(toSerializable(a)) === JSON.stringify(toSerializable(b));
    } catch {
      return false;
    }
  }
  return false;
}

export function setComponentValue(params: {
  appId: string;
  uid: number;
  section: string;
  path: Array<string | number>;
  value?: unknown;
  remove?: boolean;
}) {
  const inst = instanceByUid(params.uid);
  if (!inst) throw new Error("Component is no longer mounted");
  if (params.section === "attrs") throw new Error("Attributes belong to the parent render — edit the parent instead");
  if (params.section === "props") throw new Error("Props are read-only — edit the parent component instead");
  const root = resolveRoot(inst, params.section, params.path);
  const label = params.path.join(".");
  const before = readPath(root, params.path);
  // A computed or readonly binding swallows writes silently in production, so
  // say so instead of reporting a change that never happened.
  if (!params.remove && (params.section === "state" || params.section === "provide")) {
    const key = params.path[params.path.length - 1];
    const rx = params.path.length === 1 && typeof key === "string" ? reactiveLabel(rawValueOf(root, key)) : "";
    if (rx && !isWritableRx(rx)) throw new Error(`${label} is a ${rx.toLowerCase()} value — Vue ignores writes to it`);
  }
  writePath(root, params.path, params.value, !!params.remove);
  if (!params.remove) {
    const after = readPath(root, params.path);
    if (!sameValue(after, params.value)) {
      throw new Error(`${label} did not change — the binding is derived or read-only (was ${String(before)})`);
    }
  }
  emitEvent("component:changed", { appId: params.appId, uid: params.uid, section: params.section });
  return { ok: true };
}

export function setSectionJson(params: {
  appId: string;
  uid: number;
  section: string;
  data: Record<string, unknown>;
  replace?: boolean;
}) {
  const inst = instanceByUid(params.uid);
  if (!inst) throw new Error("Component is no longer mounted");
  if (params.section === "props") throw new Error("Props are read-only — edit the parent component instead");
  const root = resolveRoot(inst, params.section, []);
  if (!root) throw new Error("Section is not writable");
  const currentKeys = new Set(Object.keys(root).filter((key) => !key.startsWith("__")));
  for (const [key, value] of Object.entries(params.data || {})) {
    try {
      (root as any)[key] = value;
    } catch (error) {
      throw new Error(`Cannot write ${key}: ${(error as Error).message}`);
    }
  }
  if (params.replace) {
    for (const key of currentKeys) {
      if (key in (params.data || {})) continue;
      if (params.section === "props") continue;
      try {
        delete (root as any)[key];
      } catch {
        /* non-configurable bindings stay */
      }
    }
  }
  emitEvent("component:changed", { appId: params.appId, uid: params.uid, section: params.section });
  return { ok: true };
}

/* ---------------------------------- Pinia --------------------------------- */

interface PiniaHandle {
  appId: string;
  pinia: any;
}

function piniaHandles(): PiniaHandle[] {
  const out: PiniaHandle[] = [];
  for (const entry of allApps()) {
    const pinia = entry.app?.config?.globalProperties?.$pinia;
    if (pinia) out.push({ appId: entry.id, pinia });
  }
  return out;
}

function storesOf(pinia: any): Map<string, any> {
  return (pinia?._s as Map<string, any>) || new Map();
}

export function listStores(): StoreSummary[] {
  const out: StoreSummary[] = [];
  for (const handle of piniaHandles()) {
    for (const [id, store] of storesOf(handle.pinia)) {
      const state = store?.$state || {};
      const getters = storeGetters(store);
      out.push({
        appId: handle.appId,
        id: String(id),
        name: String(id),
        stateCount: Object.keys(state).length,
        gettersCount: getters.length,
        actionsCount: storeActions(store).length,
      });
    }
  }
  return out;
}

function storeGetters(store: any): string[] {
  if (!store) return [];
  const state = store.$state || {};
  return Object.keys(store).filter(
    (key) => !key.startsWith("$") && !key.startsWith("_") && typeof store[key] !== "function" && !(key in state),
  );
}

function storeActions(store: any): Array<{ name: string; params: number }> {
  if (!store) return [];
  return Object.keys(store)
    .filter((key) => !key.startsWith("$") && !key.startsWith("_") && typeof store[key] === "function")
    .map((key) => ({ name: key, params: store[key].length }));
}

export function getStore(appId: string, id: string): StoreDetails | null {
  const handle = piniaHandles().find((entry) => entry.appId === appId);
  const store = handle ? storesOf(handle.pinia).get(id) : null;
  if (!store) return null;
  const state = store.$state || {};
  const entries: ValueEntry[] = [];
  for (const key of Object.keys(state)) {
    try {
      entries.push(makeEntry(key, unwrap(state[key]), "state", true));
    } catch {
      /* ignore */
    }
  }
  const getterEntries: ValueEntry[] = [];
  for (const key of storeGetters(store)) {
    try {
      getterEntries.push(makeEntry(key, unwrap(store[key]), "getter", false));
    } catch {
      /* getter threw */
    }
  }
  return {
    appId,
    id,
    name: String(id),
    state: { entries, count: entries.length },
    getters: { entries: getterEntries, count: getterEntries.length },
    actions: storeActions(store),
  };
}

export function setStoreValue(params: { appId: string; id: string; path: Array<string | number>; value?: unknown; remove?: boolean }) {
  const handle = piniaHandles().find((entry) => entry.appId === params.appId);
  const store = handle ? storesOf(handle.pinia).get(params.id) : null;
  if (!store) throw new Error("Store not found");
  writePath(store.$state, params.path, params.value, !!params.remove);
  emitEvent("store:changed", { appId: params.appId, id: params.id });
  return { ok: true };
}

export function callStoreAction(params: { appId: string; id: string; action: string; args?: unknown[] }) {
  const handle = piniaHandles().find((entry) => entry.appId === params.appId);
  const store = handle ? storesOf(handle.pinia).get(params.id) : null;
  const action = store?.[params.action];
  if (typeof action !== "function") throw new Error("Action not found");
  const result = action.apply(store, Array.isArray(params.args) ? params.args : []);
  return { ok: true, result: toSerializable(result) };
}

/* --------------------------------- Router --------------------------------- */

const hookedRouters = new WeakSet<object>();

function routerOf(appId: string): any {
  const entry = appEntry(appId);
  return entry?.app?.config?.globalProperties?.$router || entry?.root?.$router || null;
}

function routeSnapshot(route: any) {
  if (!route) return null;
  return {
    path: String(route.path ?? ""),
    fullPath: String(route.fullPath ?? route.path ?? ""),
    name: route.name != null ? String(route.name) : "",
    params: toSerializable(route.params || {}),
    query: toSerializable(route.query || {}),
    hash: String(route.hash || ""),
    meta: toSerializable(route.meta || {}),
  };
}

function installRouterHook(appId: string, router: any) {
  if (!router || hookedRouters.has(router) || typeof router.afterEach !== "function") return;
  hookedRouters.add(router);
  try {
    router.afterEach((to: any, from: any, failure: any) => {
      emitEvent("router:change", {
        appId,
        to: routeSnapshot(to),
        from: routeSnapshot(from),
        failure: failure ? String(failure.message || failure) : "",
      });
    });
  } catch {
    /* ignore */
  }
}

/** Collapse duplicate slashes and trailing slash so cosmetic variants of the same route merge. */
function normalizePath(raw: string): string {
  let p = String(raw || "").trim();
  p = p.replace(/\/{2,}/g, "/");
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p || "/";
}

function routeRecordOf(record: any, currentPaths: Set<string>, resolvedPath?: string): RouteRecord {
  const path = normalizePath(resolvedPath || "/");
  const meta = toSerializable(record.meta || {});
  return {
    path,
    name: record.name != null ? String(record.name) : "",
    fullPath: path,
    redirect: record.redirect ? String(record.redirect) : undefined,
    meta,
    depth: path.split("/").filter(Boolean).length,
    components: record.components ? Object.keys(record.components).length : 0,
    matched: currentPaths.has(path),
  };
}

/** Vue Router 3 exposes the raw route config (with relative children) instead of `getRoutes()`. */
function flattenRouteConfig(records: any[], prefix: string, currentPaths: Set<string>, out: RouteRecord[]) {
  for (const record of records || []) {
    const raw = record.path == null ? "" : String(record.path);
    let full: string;
    if (raw === "") {
      // Default child route: inherits the parent's path instead of resolving to "/".
      full = prefix || "/";
    } else if (raw.startsWith("/")) {
      full = raw;
    } else {
      full = `${prefix.endsWith("/") ? prefix.slice(0, -1) : prefix}/${raw}`;
    }
    full = normalizePath(full);
    out.push(routeRecordOf(record, currentPaths, full));
    if (Array.isArray(record.children)) flattenRouteConfig(record.children, full, currentPaths, out);
  }
}

export function getRouterInfo(appId: string): RouterInfo {
  const router = routerOf(appId);
  if (!router) {
    return { available: false, mode: "", current: null, routes: [] };
  }
  installRouterHook(appId, router);
  const current = router.currentRoute?.value || router.currentRoute || null;
  const currentPaths = new Set<string>((current?.matched || []).map((record: any) => String(record.path)));
  const routes: RouteRecord[] = [];
  if (typeof router.getRoutes === "function") {
    // Vue Router 4's matcher already hands back fully resolved paths, so pass them
    // through — without this every record falls back to "/" and the dedupe below
    // collapses the whole table into a single row.
    for (const record of router.getRoutes()) routes.push(routeRecordOf(record, currentPaths, record.path));
  } else if (Array.isArray(router.options?.routes)) {
    flattenRouteConfig(router.options.routes, "", currentPaths, routes);
  }
  // Merge nested default-child routes that resolve to the same path; keep the record
  // carrying a name / redirect / components over a bare placeholder record.
  const deduped = new Map<string, RouteRecord>();
  for (const record of routes) {
    const existing = deduped.get(record.path);
    if (!existing) {
      deduped.set(record.path, record);
    } else if ((!existing.name && record.name) || (!existing.redirect && record.redirect) || existing.components < record.components) {
      deduped.set(record.path, record);
    }
  }
  routes.length = 0;
  routes.push(...deduped.values());
  routes.sort((a, b) => a.path.localeCompare(b.path));
  return {
    available: true,
    mode: location.hash.startsWith("#/") ? "hash" : "html5",
    current: current ? routeSnapshot(current) : null,
    routes,
  };
}

export async function navigate(appId: string, target: string) {
  const router = routerOf(appId);
  if (!router) throw new Error("Vue Router is not installed");
  await router.push(target);
  return getRouterInfo(appId);
}

export async function routerHistory(appId: string, direction: "back" | "forward" | "reload") {
  const router = routerOf(appId);
  if (!router) throw new Error("Vue Router is not installed");
  if (direction === "back") router.back();
  else if (direction === "forward") router.forward();
  else await router.replace(router.currentRoute?.value?.fullPath || router.currentRoute.fullPath);
  return { ok: true };
}

export function routerVersion(appId: string): string {
  const router = routerOf(appId);
  return router?.version ? String(router.version) : "";
}

/** Temporary diagnostic: dump the raw router config tree and normalized paths. */
export function debugRouter(appId?: string): unknown {
  const router = appId ? routerOf(appId) : allApps().map((e) => e.root?.$router || e.app?.config?.globalProperties?.$router).find(Boolean);
  if (!router) return { available: false };
  const walk = (records: any[], depth: number): unknown[] =>
    (records || []).map((r) => ({
      depth,
      path: r.path == null ? null : String(r.path),
      name: r.name != null ? String(r.name) : "",
      redirect: r.redirect ? String(r.redirect) : "",
      children: Array.isArray(r.children) ? walk(r.children, depth + 1) : undefined,
    }));
  return {
    available: true,
    version: router.version || "",
    hasGetRoutes: typeof router.getRoutes === "function",
    optionsRoutes: walk(router.options?.routes || [], 0),
    getRoutesPaths: typeof router.getRoutes === "function" ? router.getRoutes().map((r: any) => String(r.path)) : null,
  };
}
