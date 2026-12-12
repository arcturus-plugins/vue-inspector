import { computed, reactive, ref } from "vue";
import { toast } from "vue-sonner";
import type {
  AppInfo,
  ComponentDetails,
  EmitRecord,
  PickResult,
  RouterInfo,
  StoreDetails,
  StoreSummary,
  TreeNode,
} from "@lib/types";
import { transport } from "@panel/transport";

export type ModuleId = "overview" | "components" | "pinia" | "router";

export const activeModule = ref<ModuleId>("overview");
export const connected = ref(false);
export const booting = ref(true);
export const errorMessage = ref("");

export const page = reactive({ url: "", title: "" });
export const vue = reactive({ detected: false, version: "", apps: 0, vue2: false, mode: "" });

export const apps = ref<AppInfo[]>([]);
export const appId = ref("");

export const tree = ref<TreeNode[]>([]);
export const treeLoading = ref(false);
export const expanded = reactive(new Set<number>());
export const selectedUid = ref(0);
export const details = ref<ComponentDetails | null>(null);
export const detailsLoading = ref(false);
export const componentError = ref("");

export const events = ref<EmitRecord[]>([]);
export const pickerActive = ref(false);

export const stores = ref<StoreSummary[]>([]);
export const storeId = ref("");
export const storeAppId = ref("");
export const storeDetails = ref<StoreDetails | null>(null);
export const storesLoading = ref(false);

export const routerInfo = ref<RouterInfo | null>(null);
export const routerLoading = ref(false);
export const routeHistory = ref<Array<{ path: string; name: string; time: number; direction: "push" | "back" | "forward" }>>([]);

export const theme = ref<"light" | "dark">("dark");
export const autoRefresh = ref(true);
export const hideBuiltins = ref(false);
export const latency = ref(0);

let initialized = false;
let treeTimer: number | undefined;

export const currentApp = computed(() => apps.value.find((item) => item.id === appId.value) || null);
export const componentCount = computed(() => tree.value.length);
export const selectedNode = computed(() => tree.value.find((node) => node.uid === selectedUid.value) || null);

/* --------------------------------- theme ---------------------------------- */

export function applyTheme() {
  const root = document.documentElement;
  root.classList.toggle("dark", theme.value === "dark");
}

export function initTheme() {
  try {
    const saved = localStorage.getItem("vi:theme");
    if (saved === "light" || saved === "dark") theme.value = saved;
    else theme.value = window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
    autoRefresh.value = localStorage.getItem("vi:auto-refresh") !== "0";
    hideBuiltins.value = localStorage.getItem("vi:hide-builtins") === "1";
  } catch {
    /* localStorage may be unavailable */
  }
  applyTheme();
}

export function toggleTheme() {
  theme.value = theme.value === "dark" ? "light" : "dark";
  applyTheme();
  try {
    localStorage.setItem("vi:theme", theme.value);
  } catch {
    /* noop */
  }
}

export function setAutoRefresh(value: boolean) {
  autoRefresh.value = value;
  try {
    localStorage.setItem("vi:auto-refresh", value ? "1" : "0");
  } catch {
    /* noop */
  }
}

export function setHideBuiltins(value: boolean) {
  hideBuiltins.value = value;
  try {
    localStorage.setItem("vi:hide-builtins", value ? "1" : "0");
  } catch {
    /* noop */
  }
}

/* -------------------------------- refresh --------------------------------- */

export async function refreshApps(silent = false): Promise<void> {
  try {
    const result = await transport.call<{ apps: AppInfo[]; vue: any; url: string; title: string }>("apps:list");
    latency.value = transport.lastLatency;
    const incoming = result.apps || [];
    const signature = (list: AppInfo[]) => list.map((item) => `${item.id}:${item.name}:${item.components}`).join("|");
    if (signature(incoming) !== signature(apps.value)) apps.value = incoming;
    vue.detected = !!result.vue?.detected;
    vue.version = result.vue?.version || "";
    vue.vue2 = !!result.vue?.vue2;
    vue.mode = result.vue?.mode || "";
    vue.apps = apps.value.length;
    page.url = result.url || location.href;
    page.title = result.title || "";
    connected.value = true;
    errorMessage.value = "";

    if (!apps.value.some((item) => item.id === appId.value)) {
      appId.value = apps.value[0]?.id || "";
    }
    if (!apps.value.length) {
      tree.value = [];
      details.value = null;
      selectedUid.value = 0;
    }
  } catch (error) {
    connected.value = false;
    errorMessage.value = (error as Error).message;
    if (!silent) vue.detected = false;
  }
}

export async function refreshTree(): Promise<void> {
  if (!appId.value) await refreshApps(true);
  if (!appId.value) return;
  if (treeLoading.value) return;
  treeLoading.value = true;
  try {
    const result = await transport.call<{ nodes: TreeNode[]; appId: string; detected: boolean; unchanged?: boolean }>(
      "tree:get",
      { appId: appId.value, epoch: transport.sessionId },
    );
    latency.value = transport.lastLatency;
    if (!result.detected) {
      await refreshApps(true);
      tree.value = [];
      return;
    }
    if (result.appId && result.appId !== appId.value) appId.value = result.appId;
    // The page compares a signature and answers with a stub when nothing moved,
    // which skips the panel-side Map rebuild and the O(N×depth) visible pass.
    if (result.unchanged) return;
    tree.value = result.nodes || [];
    const root = tree.value.find((node) => node.depth === 0);
    if (root) {
      expanded.add(root.uid);
      for (const node of tree.value) if (node.depth === 1) expanded.add(node.uid);
    }
    if (selectedUid.value && !tree.value.some((node) => node.uid === selectedUid.value)) {
      selectedUid.value = 0;
      details.value = null;
    }
  } catch (error) {
    errorMessage.value = (error as Error).message;
  } finally {
    treeLoading.value = false;
  }
}

/**
 * `throttle` keeps a pending refresh instead of restarting it — on a page that
 * mutates continuously the debounced 600ms timer would never fire for the slower
 * Overview cadence, because every DOM change pushed it back.
 */
export function scheduleTreeRefresh(delay = 500, throttle = false) {
  if (treeTimer) {
    if (throttle) return;
    window.clearTimeout(treeTimer);
  }
  treeTimer = window.setTimeout(() => {
    treeTimer = undefined;
    if (!autoRefresh.value) return;
    if (activeModule.value !== "components" && activeModule.value !== "overview") return;
    refreshTree();
  }, delay);
}

export async function bootstrap(): Promise<void> {
  // `booting` stays up until the first tree attempt finishes, not just until the
  // app list arrives: opening the panel used to flash "No components" for the
  // whole build, which now runs on demand and can take a few hundred ms.
  try {
    await refreshApps();
    if (appId.value) await refreshTree();
    else watchForLateMount();
  } finally {
    booting.value = false;
  }
}

let lateTimer: number | undefined;

/** A production SPA may mount after the panel opens; poll briefly for it. */
function watchForLateMount() {
  if (lateTimer) window.clearInterval(lateTimer);
  let ticks = 0;
  lateTimer = window.setInterval(async () => {
    ticks += 1;
    if (apps.value.length) {
      window.clearInterval(lateTimer);
      lateTimer = undefined;
      return;
    }
    await refreshApps(true);
    if (appId.value) {
      window.clearInterval(lateTimer);
      lateTimer = undefined;
      await refreshTree();
      return;
    }
    if (ticks >= 40) {
      window.clearInterval(lateTimer);
      lateTimer = undefined;
    }
  }, 500) as unknown as number;
}

/* ------------------------------- selection -------------------------------- */

export async function select(uid: number, revealAncestors = false): Promise<void> {
  if (!uid) return;
  selectedUid.value = uid;
  if (revealAncestors) expandAncestors(uid);
  componentError.value = "";
  detailsLoading.value = true;
  try {
    details.value = await transport.call<ComponentDetails>("component:get", { appId: appId.value, uid });
  } catch (error) {
    details.value = null;
    componentError.value = (error as Error).message;
  } finally {
    detailsLoading.value = false;
  }
}

export async function reloadDetails(): Promise<void> {
  if (!selectedUid.value) return;
  try {
    details.value = await transport.call<ComponentDetails>("component:get", { appId: appId.value, uid: selectedUid.value });
  } catch (error) {
    componentError.value = (error as Error).message;
  }
}

export function toggleExpanded(uid: number) {
  if (expanded.has(uid)) expanded.delete(uid);
  else expanded.add(uid);
}

export function expandAncestors(uid: number) {
  let node = tree.value.find((item) => item.uid === uid);
  let guard = 0;
  while (node && node.parent && guard++ < 100) {
    expanded.add(node.parent);
    node = tree.value.find((item) => item.uid === node!.parent);
  }
}

export function collapseAll() {
  expanded.clear();
  const root = tree.value.find((node) => node.depth === 0);
  if (root) expanded.add(root.uid);
}

export function expandAll() {
  for (const node of tree.value) if (node.children) expanded.add(node.uid);
}

/* --------------------------------- edits ---------------------------------- */

export async function editValue(section: string, path: Array<string | number>, value: unknown, remove = false) {
  try {
    await transport.call("component:set", { appId: appId.value, uid: selectedUid.value, section, path, value, remove });
    await reloadDetails();
    toast.success(`${remove ? "Removed" : "Updated"} ${String(path[path.length - 1])}`, { duration: 1400 });
    return true;
  } catch (error) {
    toast.error((error as Error).message);
    return false;
  }
}

export async function editSectionJson(section: string, data: Record<string, unknown>, replace = false) {
  try {
    await transport.call("component:setJson", { appId: appId.value, uid: selectedUid.value, section, data, replace });
    await reloadDetails();
    toast.success("Section updated", { duration: 1400 });
    return true;
  } catch (error) {
    toast.error((error as Error).message);
    return false;
  }
}

export async function forceUpdate() {
  if (!selectedUid.value) return;
  try {
    await transport.call("component:forceUpdate", { appId: appId.value, uid: selectedUid.value });
    toast.success("Component re-rendered", { duration: 1200 });
    await reloadDetails();
  } catch (error) {
    toast.error((error as Error).message);
  }
}

export async function reveal(uid = selectedUid.value) {
  if (!uid) return;
  try {
    await transport.call("component:reveal", { appId: appId.value, uid });
  } catch (error) {
    toast.error((error as Error).message);
  }
}

export async function startPicker() {
  try {
    clearPreviewHighlight();
    await transport.call("picker:start");
    pickerActive.value = true;
  } catch (error) {
    toast.error((error as Error).message);
  }
}

/* --------------------------- hover preview in page ------------------------ */

let hoverUid = 0;
let hoverTimer: number | undefined;
let hoverClearTimer: number | undefined;

/** Mirrors DevTools: hovering a tree row outlines the component in the page. */
export function previewHighlight(uid: number) {
  if (!uid || pickerActive.value) return;
  if (hoverClearTimer) {
    window.clearTimeout(hoverClearTimer);
    hoverClearTimer = undefined;
  }
  if (hoverUid === uid) return;
  hoverUid = uid;
  if (hoverTimer) window.clearTimeout(hoverTimer);
  // Coalesce fast pointer movement across rows into a single round trip.
  hoverTimer = window.setTimeout(() => {
    hoverTimer = undefined;
    if (hoverUid !== uid) return;
    transport.call("component:highlight", { appId: appId.value, uid }).catch(() => undefined);
  }, 70);
}

export function clearPreviewHighlight() {
  if (hoverTimer) {
    window.clearTimeout(hoverTimer);
    hoverTimer = undefined;
  }
  if (!hoverUid) return;
  hoverUid = 0;
  if (hoverClearTimer) window.clearTimeout(hoverClearTimer);
  hoverClearTimer = window.setTimeout(() => {
    hoverClearTimer = undefined;
    transport.call("component:unhighlight").catch(() => undefined);
  }, 40);
}

export async function stopPicker() {
  try {
    await transport.call("picker:cancel");
  } catch {
    /* noop */
  }
  pickerActive.value = false;
}

export async function selectFromElement(selector: string): Promise<boolean> {
  try {
    const result = await transport.call<PickResult | null>("component:uidOfElement", { selector });
    if (!result) return false;
    if (result.appId) appId.value = result.appId;
    activeModule.value = "components";
    await select(result.uid, true);
    return true;
  } catch {
    return false;
  }
}

/* --------------------------------- pinia ---------------------------------- */

export async function loadStores(): Promise<void> {
  storesLoading.value = true;
  try {
    stores.value = await transport.call<StoreSummary[]>("pinia:list");
    if (!stores.value.some((item) => item.id === storeId.value)) {
      storeId.value = stores.value[0]?.id || "";
      storeAppId.value = stores.value[0]?.appId || "";
    }
    if (storeId.value) await loadStore(storeId.value, storeAppId.value);
  } catch (error) {
    errorMessage.value = (error as Error).message;
  } finally {
    storesLoading.value = false;
  }
}

export async function loadStore(id: string, ownerAppId = "") {
  storeId.value = id;
  const summary = stores.value.find((item) => item.id === id);
  storeAppId.value = ownerAppId || summary?.appId || appId.value;
  try {
    storeDetails.value = await transport.call<StoreDetails>("pinia:get", { appId: storeAppId.value, id });
    latency.value = transport.lastLatency;
  } catch (error) {
    storeDetails.value = null;
    toast.error((error as Error).message);
  }
}

export async function setStoreValue(path: Array<string | number>, value: unknown, remove = false) {
  if (!storeId.value) return;
  try {
    await transport.call("pinia:set", { appId: storeAppId.value, id: storeId.value, path, value, remove });
    await loadStore(storeId.value, storeAppId.value);
    toast.success(`Updated ${String(path[path.length - 1])}`, { duration: 1400 });
  } catch (error) {
    toast.error((error as Error).message);
  }
}

export async function callAction(name: string, args: unknown[] = []) {
  if (!storeId.value) return;
  try {
    const result = await transport.call<{ result: unknown }>("pinia:call", { appId: storeAppId.value, id: storeId.value, action: name, args });
    toast.success(`${name}() → ${JSON.stringify(result?.result ?? null)}`, { duration: 1800 });
    await loadStore(storeId.value, storeAppId.value);
  } catch (error) {
    toast.error((error as Error).message);
  }
}

/* --------------------------------- router --------------------------------- */

export async function loadRouter(): Promise<void> {
  if (!appId.value) return;
  routerLoading.value = true;
  try {
    routerInfo.value = await transport.call<RouterInfo>("router:get", { appId: appId.value });
    latency.value = transport.lastLatency;
  } catch (error) {
    routerInfo.value = { available: false, mode: "", current: null, routes: [] };
  } finally {
    routerLoading.value = false;
  }
}

export async function navigate(path: string) {
  try {
    routerInfo.value = await transport.call<RouterInfo>("router:go", { appId: appId.value, path });
    toast.success(`Navigated to ${path}`, { duration: 1400 });
  } catch (error) {
    toast.error((error as Error).message);
  }
}

export async function routerHistory(direction: "back" | "forward" | "reload") {
  try {
    await transport.call("router:history", { appId: appId.value, direction });
    window.setTimeout(loadRouter, 120);
  } catch (error) {
    toast.error((error as Error).message);
  }
}

/* -------------------------------- lifecycle ------------------------------- */

let appRefreshTimer: number | undefined;

/**
 * Pages can mount extra Vue apps long after load (widgets, micro-frontends).
 * Re-read the app list on DOM churn, but at most once every 1.5s so a busy page
 * never turns this into a hot loop.
 */
function scheduleAppRefresh() {
  if (appRefreshTimer) return;
  appRefreshTimer = window.setTimeout(() => {
    appRefreshTimer = undefined;
    refreshApps(true);
  }, 1500);
}

function pushRoute(path: string, name: string, direction: "push" | "back" | "forward") {
  routeHistory.value.unshift({ path, name, direction, time: Date.now() });
  if (routeHistory.value.length > 40) routeHistory.value.pop();
}

export function initInspector(): () => void {
  if (initialized) return () => undefined;
  initialized = true;

  const off = transport.onEvent((event) => {
    switch (event.type) {
      case "component:emit": {
        const incoming = (event.events || []) as EmitRecord[];
        if (!incoming.length) return;
        events.value = [...incoming.reverse(), ...events.value].slice(0, 400);
        return;
      }
      case "dom:changed": {
        // Same throttle whether or not an app is known: a busy page with no Vue on
        // it used to run the whole RPC chain on every change, only to be told again
        // that there is still nothing to inspect.
        scheduleAppRefresh();
        // Overview only needs its node count to stay roughly right, so it rides a
        // slower throttle; the page answers an unchanged tree with a tiny stub.
        if (activeModule.value === "overview") scheduleTreeRefresh(3000, true);
        else scheduleTreeRefresh(600);
        return;
      }
      case "picker:result": {
        pickerActive.value = false;
        const result = event as unknown as PickResult;
        if (result?.uid) {
          if (result.appId) appId.value = result.appId;
          activeModule.value = "components";
          select(result.uid, true);
        }
        return;
      }
      case "picker:cancel": {
        pickerActive.value = false;
        return;
      }
      case "router:change": {
        const to = event.to;
        if (to?.fullPath) {
          pushRoute(to.fullPath, to.name || "", "push");
          if (activeModule.value === "router") loadRouter();
        }
        return;
      }
      case "runtime:ready": {
        refreshApps(true);
        return;
      }
      default:
        return;
    }
  });

  return off;
}

export function eventsForComponent(uid: number): EmitRecord[] {
  return events.value.filter((event) => event.uid === uid);
}

export function clearEvents() {
  events.value = [];
}