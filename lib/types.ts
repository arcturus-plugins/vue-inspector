/* Shared contracts between the page runtime, the content bridge and the panel. */

export type ValueKind =
  | "string"
  | "number"
  | "boolean"
  | "null"
  | "undefined"
  | "array"
  | "object"
  | "map"
  | "set"
  | "date"
  | "regexp"
  | "function"
  | "symbol"
  | "bigint"
  | "promise"
  | "error"
  | "node"
  | "unknown";

export interface ValueEntry {
  key: string;
  displayKey?: string;
  kind: ValueKind;
  type: string;
  preview: string;
  value: unknown;
  editable: boolean;
  /** where the value comes from: ref, reactive, data, computed, prop, provide, store */
  source: string;
  /** reactive flavour of the raw value: Ref / Computed / Reactive / ShallowRef … */
  rx?: string;
  /** nested entry count for containers */
  size?: number;
}

export interface SectionData {
  entries: ValueEntry[];
  count: number;
  note?: string;
}

export interface AppInfo {
  id: string;
  name: string;
  mount: string;
  version: string;
  api: "composition" | "options" | "mixed" | "unknown";
  components: number;
  pinia: boolean;
  router: boolean;
  piniaVersion?: string;
  routerVersion?: string;
  vue2?: boolean;
  updatedAt: number;
}

export interface TreeNode {
  uid: number;
  appId: string;
  parent: number;
  depth: number;
  name: string;
  file: string;
  children: number;
  props: number;
  inactive?: boolean;
  builtin?: boolean;
}

export interface ComponentDetails {
  appId: string;
  uid: number;
  name: string;
  file: string;
  tag: string;
  selector: string;
  classes: string;
  parents: Array<{ uid: number; name: string }>;
  sections: {
    props: SectionData;
    state: SectionData;
    attrs: SectionData;
    provide: SectionData;
  };
  emits: string[];
  slots: string[];
  subtree: number;
  ownComponents: number;
  renderMode: string;
}

export interface EmitRecord {
  id: string;
  appId: string;
  uid: number;
  name: string;
  event: string;
  args: unknown[];
  time: number;
}

export interface PickResult {
  appId: string;
  uid: number;
  name: string;
}

export interface StoreSummary {
  appId: string;
  id: string;
  name: string;
  stateCount: number;
  gettersCount: number;
  actionsCount: number;
}

export interface StoreDetails {
  appId: string;
  id: string;
  name: string;
  state: SectionData;
  getters: SectionData;
  actions: Array<{ name: string; params: number }>;
}

export interface RouteRecord {
  path: string;
  name: string;
  fullPath: string;
  redirect?: string;
  meta: unknown;
  depth: number;
  components: number;
  matched: boolean;
}

export interface RouterInfo {
  available: boolean;
  mode: string;
  current: {
    path: string;
    fullPath: string;
    name: string;
    params: unknown;
    query: unknown;
    hash: string;
    meta: unknown;
  } | null;
  routes: RouteRecord[];
}

export interface PageInfo {
  url: string;
  title: string;
  ready: boolean;
  runtime: boolean;
  vue: {
    detected: boolean;
    version: string;
    mode: "vue3" | "vue2" | "none";
    apps: number;
  };
}