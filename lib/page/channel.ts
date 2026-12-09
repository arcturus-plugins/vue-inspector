/* MAIN-world ⇄ isolated-world channel helpers. */

const MARK = "__VI_PAGE__";

export interface RuntimeEvent {
  type: string;
  [key: string]: any;
}

export function post(message: Record<string, unknown>, target: Window = window) {
  try {
    target.postMessage({ __VI_PAGE__: true, ...message }, "*");
  } catch {
    /* page may be tearing down */
  }
}

export function emitEvent(type: string, data: Record<string, unknown> = {}) {
  post({ dir: "event", event: { type, ...data } });
}

interface QueuedEmit {
  id: string;
  appId: string;
  uid: number;
  name: string;
  event: string;
  args: unknown[];
  time: number;
}

const MAX_BUFFER = 200;
let buffer: QueuedEmit[] = [];
let flushTimer: number | undefined;
let emitSeq = 0;

/** Batches component emits so a chatty app cannot flood the panel. */
export function queueEmit(record: Omit<QueuedEmit, "id" | "time">) {
  if (buffer.length >= MAX_BUFFER) buffer.shift();
  buffer.push({ ...record, id: `e${++emitSeq}`, time: Date.now() });
  if (flushTimer) return;
  flushTimer = window.setTimeout(() => {
    flushTimer = undefined;
    if (!buffer.length) return;
    const events = buffer;
    buffer = [];
    emitEvent("component:emit", { events });
  }, 200);
}

export function flushEmits() {
  if (!buffer.length) return;
  const events = buffer;
  buffer = [];
  emitEvent("component:emit", { events });
}