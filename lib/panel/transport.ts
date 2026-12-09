import { browser } from "wxt/browser";
import { uid } from "@lib/utils";

type EventHandler = (event: { type: string; [key: string]: any }) => void;

export class PanelTransport {
  tabId = 0;
  devtools = false;
  lastLatency = 0;
  private handlers = new Set<EventHandler>();
  private initPromise: Promise<void> | null = null;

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

  async call<T = any>(method: string, params?: unknown, timeout = 15000): Promise<T> {
    await this.ready();
    if (!this.tabId) throw new Error("No inspected tab");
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
        browser.runtime.sendMessage(payload as any).then(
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