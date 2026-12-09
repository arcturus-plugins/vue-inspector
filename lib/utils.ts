import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Tailwind-aware class combinator. */
export function cx(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function uid(prefix = ""): string {
  return prefix + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function fileName(file: string | undefined): string {
  if (!file) return "";
  return file.split(/[\\/]/).pop() || file;
}

/** Shortens an absolute source path to something that fits a header. */
export function shortFile(file: string | undefined): string {
  if (!file) return "";
  const normalized = file.replace(/\\/g, "/");
  const marker = normalized.lastIndexOf("/src/");
  if (marker >= 0) return normalized.slice(marker + 1);
  const parts = normalized.split("/");
  return parts.slice(-2).join("/");
}

export function previewOf(value: unknown, depth = 0): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  const type = typeof value;
  if (type === "string") {
    const text = value as string;
    if (!text) return '""';
    return text.length > 42 ? JSON.stringify(text.slice(0, 42) + "…") : JSON.stringify(text);
  }
  if (type === "number" || type === "boolean" || type === "bigint") return String(value);
  if (type === "function") return "ƒ";
  if (type === "symbol") return String(value);
  if (Array.isArray(value)) return `Array(${value.length})`;
  if (value && typeof value === "object" && (value as any).__type === "Function") {
    return `ƒ ${(value as any).name || "anonymous"}()`;
  }
  if (value && typeof value === "object" && (value as any).__type === "Node") {
    return String((value as any).label || "<node>");
  }
  if (value && typeof value === "object" && (value as any).__type === "Component") {
    return `<${(value as any).name || "Anonymous"}>`;
  }
  if (value && typeof value === "object" && (value as any).__type === "Map") return `Map(${(value as any).size})`;
  if (value && typeof value === "object" && (value as any).__type === "Set") return `Set(${(value as any).size})`;
  if (depth > 0) return "{…}";
  const ctor = (value as any)?.constructor?.name;
  if (ctor === "Map") return `Map(${(value as any).size})`;
  if (ctor === "Set") return `Set(${(value as any).size})`;
  if (ctor === "Date") return (value as Date).toISOString();
  const keys = Object.keys(value as object);
  if (!keys.length) return "{}";
  return `{ ${keys.slice(0, 3).join(", ")}${keys.length > 3 ? ", …" : ""} }`;
}

export function jsonStringify(value: unknown, space = 2): string {
  const seen = new WeakSet<object>();
  try {
    return (
      JSON.stringify(
        value,
        (_key, val) => {
          if (typeof val === "object" && val !== null) {
            if (seen.has(val as object)) return "[Circular]";
            seen.add(val as object);
          }
          if (typeof val === "function") return "[Function]";
          if (typeof val === "bigint") return `${val}n`;
          if (typeof val === "symbol") return String(val);
          return val;
        },
        space,
      ) ?? "null"
    );
  } catch {
    return String(value);
  }
}

export function safeParseJson(text: string): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    return { ok: false, error: (error as Error).message };
  }
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

export function debounce<F extends (...args: any[]) => void>(fn: F, wait: number) {
  let timer: number | undefined;
  return (...args: Parameters<F>) => {
    if (timer) window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), wait);
  };
}

export function formatTime(time: number): string {
  const date = new Date(time);
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}