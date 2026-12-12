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

/**
 * Events are only worth producing while a panel is attached: the content script
 * used to forward every emit to the background and the panel was never there to
 * receive it, which cost a message round trip per batch on every inspected page.
 * The sink starts closed and is opened by the first panel RPC (see runtime.ts).
 */
let sinkEnabled = false;

export function setEventSink(enabled: boolean) {
  if (sinkEnabled === enabled) return;
  sinkEnabled = enabled;
  // Records buffered while closed would arrive stale on the next open.
  if (!enabled) buffer = [];
}

export function emitEvent(type: string, data: Record<string, unknown> = {}) {
  if (!sinkEnabled) return;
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
  // Recording without a listener would only cost `toSerializable` on every
  // argument of every emit, which is the expensive half of this path.
  if (!sinkEnabled) return;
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