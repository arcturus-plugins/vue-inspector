import type { ValueEntry, ValueKind } from "@lib/types";

const MAX_ARRAY = 60;
const MAX_KEYS = 80;
const MAX_DEPTH = 6;
const MAX_FN_SRC = 4000;

/**
 * Component instances expand to their own data — props, setup state and the
 * values they provide — instead of the 58 internal keys of the instance object,
 * which is what the official DevTools shows too.
 */
function describeComponent(value: any, depth: number, seen: WeakSet<object>): unknown {
  const inst = value.$ && value.$.type ? value.$ : value;
  const name = componentNameOf(inst) || "Anonymous";
  let children: Record<string, unknown> | undefined;
  try {
    const merged: Record<string, unknown> = {};
    const props = inst.props || {};
    for (const key of Object.keys(props).slice(0, 40)) merged[key] = toSerializable(props[key], depth + 1, seen);
    const state = inst.setupState || inst.data || {};
    for (const key of Object.keys(state).slice(0, 40)) {
      if (key in merged) continue;
      merged[key] = toSerializable(state[key], depth + 1, seen);
    }
    const provides = inst.provides || {};
    const provided: Record<string, unknown> = {};
    for (const key of Object.keys(provides).slice(0, 20)) provided[key] = toSerializable(provides[key], depth + 1, seen);
    if (Object.keys(provided).length) merged.provided = provided;
    children = merged;
  } catch {
    children = undefined;
  }
  return children && Object.keys(children).length ? { __type: "Component", name, children } : { __type: "Component", name };
}

/**
 * Names a Vue component instance (internal instance or its public proxy).
 */
export function componentNameOf(value: any): string {
  try {
    if (!value || typeof value !== "object") return "";
    const inst = value.$ && value.$.type ? value.$ : value;
    if (!inst || typeof inst !== "object") return "";
    if (!inst.type || inst.subTree === undefined) return "";
    const type = inst.type;
    return type.name || type.__name || type.displayName || "Anonymous";
  } catch {
    return "";
  }
}

/** Renders a DOM node the way Chrome prints it: `<ul>`, `#text`, `#comment`. */
export function nodeLabelOf(value: any): string {
  try {
    if (!value || typeof value !== "object" || typeof Node === "undefined" || !(value instanceof Node)) return "";
    if (value.nodeType === 11) return "#fragment";
    if (value.nodeType === 3) return "#text";
    if (value.nodeType === 8) return "#comment";
    const tag = String((value as any).tagName || value.nodeName || "node").toLowerCase();
    return `<${tag}>`;
  } catch {
    return "";
  }
}

/**
 * Functions cross the bridge as a tagged descriptor instead of a bare string so
 * the panel can render `ƒ name()` and show the real source on demand, the way
 * the official DevTools does.
 */
export function describeFunction(fn: Function): { __type: "Function"; name: string; src: string } {
  let name = "";
  try {
    name = fn.name || "";
  } catch {
    name = "";
  }
  let src = "";
  try {
    src = String(fn);
  } catch {
    src = "function () {}";
  }
  if (src.length > MAX_FN_SRC) src = `${src.slice(0, MAX_FN_SRC)}\n… truncated`;
  return { __type: "Function", name, src };
}

/** Converts page values into structured-clone friendly data without touching Vue internals too hard. */
export function toSerializable(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null) return null;
  const type = typeof value;
  if (type === "string" || type === "boolean") return value;
  if (type === "number") return Number.isFinite(value as number) ? value : String(value);
  if (type === "undefined") return undefined;
  if (type === "bigint") return `${value}n`;
  if (type === "symbol") return String(value);
  if (type === "function") return describeFunction(value as Function);

  const obj = value as any;
  if (obj === window || obj === document) return "[Window]";
  if (seen.has(obj)) return "[Circular]";
  if (depth > MAX_DEPTH) return "[Depth]";
  seen.add(obj);

  try {
    if (obj.__v_isRef === true) return toSerializable(obj.value, depth + 1, seen);
    if (obj instanceof Date) return obj.toISOString();
    if (obj instanceof RegExp) return String(obj);
    if (obj instanceof Error) return { name: obj.name, message: obj.message };
    if (obj instanceof Promise) return "[Promise]";
    if (typeof Node !== "undefined" && obj instanceof Node) {
      return { __type: "Node", label: nodeLabelOf(obj) || "<node>" };
    }
    const compName = componentNameOf(obj);
    if (compName) return describeComponent(obj, depth, seen);
    if (obj instanceof Map) {
      const out: Record<string, unknown> = {};
      let count = 0;
      for (const [key, val] of obj) {
        if (count++ >= MAX_KEYS) break;
        out[String(key)] = toSerializable(val, depth + 1, seen);
      }
      return { __type: "Map", size: obj.size, entries: out };
    }
    if (obj instanceof Set) {
      return {
        __type: "Set",
        size: obj.size,
        values: Array.from(obj)
          .slice(0, MAX_ARRAY)
          .map((item) => toSerializable(item, depth + 1, seen)),
      };
    }
    if (ArrayBuffer.isView(obj)) return Array.from(obj as unknown as ArrayLike<number>).slice(0, MAX_ARRAY);
    if (Array.isArray(obj)) {
      const list = obj.slice(0, MAX_ARRAY).map((item) => toSerializable(item, depth + 1, seen));
      if (obj.length > MAX_ARRAY) list.push(`[…${obj.length - MAX_ARRAY} more]`);
      return list;
    }

    const out: Record<string, unknown> = {};
    let count = 0;
    const keys = Object.keys(obj);
    for (const key of keys) {
      if (count++ >= MAX_KEYS) {
        out["…"] = `[+${keys.length - MAX_KEYS} keys]`;
        break;
      }
      let val: unknown;
      try {
        val = obj[key];
      } catch {
        val = "[Getter error]";
      }
      if (val === undefined) continue;
      out[key] = toSerializable(val, depth + 1, seen);
    }
    return out;
  } catch {
    return "[Unserializable]";
  }
}

export function kindOf(value: unknown): ValueKind {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  const type = typeof value;
  if (type === "string" || type === "number" || type === "boolean") return type as ValueKind;
  if (type === "function") return "function";
  if (type === "symbol") return "symbol";
  if (type === "bigint") return "bigint";
  const obj = value as any;
  const ctor = obj?.constructor?.name;
  if (Array.isArray(value)) return "array";
  if (ctor === "Map") return "map";
  if (ctor === "Set") return "set";
  if (ctor === "Date") return "date";
  if (ctor === "RegExp") return "regexp";
  if (ctor === "Promise") return "promise";
  if (value instanceof Error) return "error";
  if (typeof Node !== "undefined" && value instanceof Node) return "node";
  return "object";
}

export function typeLabel(value: unknown): string {
  const kind = kindOf(value);
  switch (kind) {
    case "array":
      return `Array(${(value as unknown[]).length})`;
    case "map":
      return `Map(${(value as Map<unknown, unknown>).size})`;
    case "set":
      return `Set(${(value as Set<unknown>).size})`;
    case "object": {
      const ctor = (value as any)?.constructor?.name;
      return ctor && ctor !== "Object" ? ctor : "Object";
    }
    case "date":
      return "Date";
    case "function":
      return "Function";
    case "null":
      return "Null";
    case "undefined":
      return "Undefined";
    case "number":
      return "Number";
    case "string":
      return "String";
    case "boolean":
      return "Boolean";
    default:
      return kind.charAt(0).toUpperCase() + kind.slice(1);
  }
}

export function previewText(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  const type = typeof value;
  if (type === "string") {
    const text = value as string;
    return text.length > 60 ? JSON.stringify(`${text.slice(0, 60)}…`) : JSON.stringify(text);
  }
  if (type === "number" || type === "boolean" || type === "bigint") return String(value);
  if (type === "function") return `ƒ ${(value as Function).name || "anonymous"}()`;
  if (type === "symbol") return String(value);
  if (Array.isArray(value)) return `Array(${value.length})`;
  const nodeLabel = nodeLabelOf(value);
  if (nodeLabel) return nodeLabel;
  const compName = componentNameOf(value);
  if (compName) return `<${compName}>`;
  const ctor = (value as any)?.constructor?.name;
  if (ctor === "Map") return `Map(${(value as Map<unknown, unknown>).size})`;
  if (ctor === "Set") return `Set(${(value as Set<unknown>).size})`;
  if (ctor === "Date") return (value as Date).toISOString();
  if (value instanceof Error) return `${(value as Error).name}: ${(value as Error).message}`;
  const keys = Object.keys(value as object);
  if (!keys.length) return "{}";
  return `{ ${keys.slice(0, 4).join(", ")}${keys.length > 4 ? ", …" : ""} }`;
}

/**
 * Names the reactivity wrapper of a raw value, the way the official DevTools
 * labels values: Ref, Computed, ShallowRef, Reactive, Readonly…
 * Production builds keep these flags, so this works without `__DEV__`.
 */
export function reactiveLabel(raw: unknown): string {
  if (!raw || typeof raw !== "object") return "";
  try {
    const obj = raw as any;
    if (obj.__v_isRef === true) {
      // ComputedRefImpl keeps an effect and no cached raw value; RefImpl has `_rawValue`.
      if (obj.effect && typeof obj.effect === "object" && !("_rawValue" in obj)) return "Computed";
      if (obj.__v_isShallow === true) return "ShallowRef";
      return "Ref";
    }
    if (obj.__v_isReadonly === true) return obj.__v_isShallow === true ? "ShallowReadonly" : "Readonly";
    if (obj.__v_isReactive === true) return obj.__v_isShallow === true ? "ShallowReactive" : "Reactive";
  } catch {
    return "";
  }
  return "";
}

/**
 * Page values can be exotic: revoked proxies, accessors that throw, getters
 * bound to destroyed instances. Every step here degrades on its own instead of
 * taking the whole row down.
 */
export function makeEntry(key: string, value: unknown, source: string, editable: boolean, rx = ""): ValueEntry {
  let kind: ValueKind = "unknown";
  try {
    kind = kindOf(value);
  } catch {
    kind = "unknown";
  }

  let preview = "";
  try {
    preview = previewText(value);
  } catch {
    preview = `[unreadable: ${describeError(value)}]`;
  }

  let serialized: unknown = null;
  try {
    serialized = toSerializable(value);
  } catch {
    serialized = null;
  }

  let type = "";
  try {
    type = typeLabel(value);
  } catch {
    type = "Unknown";
  }
  // A component instance would otherwise be labelled "Object", which hides what it is.
  if (serialized && typeof serialized === "object" && (serialized as any).__type === "Component") type = "Component";
  if (serialized && typeof serialized === "object" && (serialized as any).__type === "Node") type = "Element";

  const entry: ValueEntry = {
    key,
    kind,
    type,
    preview,
    value: serialized,
    editable: editable && kind !== "function" && kind !== "symbol",
    source,
    rx: rx || undefined,
  };
  try {
    if (kind === "array") entry.size = (value as unknown[]).length;
    if (kind === "map" || kind === "set") entry.size = (value as Map<unknown, unknown>).size;
    if (kind === "object") entry.size = Object.keys(value as object).length;
  } catch {
    /* size is cosmetic */
  }
  return entry;
}

function describeError(value: unknown): string {
  if (value === null) return "null";
  const type = typeof value;
  if (type !== "object" && type !== "function") return type;
  try {
    const ctor = (value as any)?.constructor?.name;
    return ctor ? `unreadable ${ctor}` : "unreadable object";
  } catch {
    return "unreadable proxy";
  }
}

export function isPlainEditable(entry: ValueEntry): boolean {
  return ["string", "number", "boolean", "null", "undefined", "bigint"].includes(entry.kind);
}