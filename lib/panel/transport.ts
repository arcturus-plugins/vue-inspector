import { browser } from "wxt/browser";
import { uid } from "@lib/utils";

type EventHandler = (event: { type: string; [key: string]: any }) => void;

/**
 * Panel state lives in Vue refs, so values handed back to the page may still be
 * reactive proxies. `runtime.sendMessage` uses the structured clone algorithm,
 * which refuses proxies ("Proxy object could not be cloned"), so every outbound
 * payload is copied into plain, clone-safe data first.
 */
function toMessageSafe(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value === null || typeof value !== "object") return value;
  const obj = value as any;
  if (obj instanceof Date) return obj.toISOString();
  if (obj instanceof RegExp) return String(obj);
  if (typeof Node !== "undefined" && obj instanceof Node) return "[Node]";
  if (typeof value === "function") return "[Function]";
  if (seen.has(obj)) return "[Circular]";
  seen.add(obj);
  if (Array.isArray(obj)) return obj.map((item) => toMessageSafe(item, seen));
  if (obj instanceof Map) {
    const entries: Record<string, unknown> = {};
    for (const [key, val] of obj) entries[String(key)] = toMessageSafe(val, seen);
    return { __type: "Map", entries };
  }
  if (obj instanceof Set) {
    return { __type: "Set", values: Array.from(obj).map((val) => toMessageSafe(val, seen)) };
  }
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(obj)) {
    try {
      out[key] = toMessageSafe(obj[key], seen);
    } catch {
      out[key] = "[unreadable]";
    }
  }
  return out;
}

export class PanelTransport {
  tabId = 0;
  devtools = false;
  lastLatency = 0;
  /**
   * Identifies this panel instance to the page. The page answers an unchanged
   * tree with a stub, so a reloaded panel would otherwise be told "unchanged"
   * while holding an empty list — a new epoch always forces one full reply.
   */
  readonly sessionId = Math.random().toString(36).slice(2, 10);
  private handlers = new Set<EventHandler>();
  private initPromise: Promise<void> | null = null;
  private port: any = null;

  constructor() {
    if (typeof location === "undefined") return;
    const params = new URLSearchParams(location.search);
    this.devtools = params.get("devtools") === "1";
    this.tabId = Number(params.get("tabId")) || 0;
    browser.runtime.onMessage.addListener((message) => {
      if (message?.type !== "VI_EVENT") return false;
      if (this.tabId && Number(message.tabId) !== this.tabId) return false;
      this.emit(message.event);
      return false;
    });
  }

  private emit(event: any) {
    if (!event || !event.type) return;
    for (const handler of this.handlers) {
      try {
        handler(event);
      } catch (error) {
        console.debug("[vue-inspector] event handler failed", error);
      }
    }
  }

  onEvent(handler: EventHandler) {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  /** Resolves the inspected tab when the panel is opened stand-alone. */
  async ready(): Promise<void> {
    if (this.tabId) return;
    if (!this.initPromise) {
      this.initPromise = (async () => {
        try {
          const tabs = await browser.tabs.query({ currentWindow: true });
          const httpTab = tabs.find((tab) => /^https?:/.test(tab.url || ""));
          const active = tabs.find((tab) => tab.active && /^https?:/.test(tab.url || ""));
          this.tabId = active?.id || httpTab?.id || 0;
        } catch {
          this.tabId = 0;
        }
      })();
    }
    await this.initPromise;
  }

  /**
   * Tells the background this panel is watching `tabId`. The port doubles as the
   * "somebody is listening" signal the content script uses to stop forwarding
   * events once the panel closes; it is re-opened after a service-worker restart.
   */
  private attachPanel() {
    if (!this.tabId) return;
    if (!this.port) {
      try {
        const port = (browser.runtime as any).connect({ name: "vi-panel" });
        // One listener per port; re-registering on every RPC would pile them up.
        port.onDisconnect?.addListener?.(() => {
          if (this.port === port) this.port = null;
        });
        this.port = port;
      } catch {
        this.port = null;
        return;
      }
    }
    try {
      this.port.postMessage({ type: "VI_PANEL_HELLO", tabId: this.tabId });
    } catch {
      this.port = null;
    }
  }

  async call<T = any>(method: string, params?: unknown, timeout = 15000): Promise<T> {
    await this.ready();
    if (!this.tabId) throw new Error("No inspected tab");
    this.attachPanel();
    const started = performance.now();
    const response = await this.send({ type: "VI_CALL", tabId: this.tabId, call: { id: uid("c"), method, params } }, timeout);
    this.lastLatency = Math.round(performance.now() - started);
    if (response?.error) throw new Error(String(response.error));
    return response?.result as T;
  }

  private send(payload: unknown, timeout: number): Promise<any> {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("Inspector runtime did not answer")), timeout);
      try {
        browser.runtime.sendMessage(toMessageSafe(payload) as any).then(
          (response) => {
            window.clearTimeout(timer);
            resolve(response);
          },
          (error) => {
            window.clearTimeout(timer);
            reject(new Error(error?.message || String(error)));
          },
        );
      } catch (error) {
        window.clearTimeout(timer);
        reject(error as Error);
      }
    });
  }

  /** Runs an expression in the inspected page (DevTools panel only). */
  evalInPage<T = unknown>(expression: string): Promise<T> {
    return new Promise((resolve, reject) => {
      const devtoolsApi = (browser as any).devtools;
      if (!this.devtools || !devtoolsApi?.inspectedWindow?.eval) {
        reject(new Error("Only available inside the DevTools panel"));
        return;
      }
      devtoolsApi.inspectedWindow.eval(expression, (result: T, exception: any) => {
        if (exception) {
          reject(new Error(exception.description || exception.value || "Evaluation failed"));
          return;
        }
        resolve(result);
      });
    });
  }
}

export const transport = new PanelTransport();