import { defineContentScript } from "wxt/utils/define-content-script";
import { browser } from "wxt/browser";

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: number;
}

const pending = new Map<string, Pending>();
let seq = 0;

function callPage(method: string, params: unknown, timeout = 20000): Promise<unknown> {
  const id = `c${++seq}`;
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Page runtime did not answer ${method}`));
    }, timeout);
    pending.set(id, { resolve, reject, timer });
    window.postMessage({ __VI_PAGE__: true, dir: "call", id, method, params }, "*");
  });
}

function forwardEvent(event: unknown) {
  try {
    browser.runtime.sendMessage({ type: "VI_EVENT", event }).catch(() => undefined);
  } catch {
    /* extension context may be gone after reload */
  }
}

export default defineContentScript({
  matches: ["<all_urls>"],
  runAt: "document_start",
  allFrames: false,
  main() {
    if (window.top !== window) return;

    window.addEventListener("message", (messageEvent) => {
      if (messageEvent.source !== window) return;
      const data = messageEvent.data;
      if (!data || data.__VI_PAGE__ !== true) return;

      if (data.dir === "reply") {
        const entry = pending.get(data.id);
        if (!entry) return;
        window.clearTimeout(entry.timer);
        pending.delete(data.id);
        if (data.error) entry.reject(new Error(String(data.error)));
        else entry.resolve(data.result);
        return;
      }

      if (data.dir === "event" && data.event) forwardEvent(data.event);
    });

    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === "VI_CONTENT_CALL") {
        callPage(message.call?.method, message.call?.params, message.call?.timeout)
          .then((result) => sendResponse({ result }))
          .catch((error) => sendResponse({ error: error?.message || String(error) }));
        return true;
      }
      if (message?.type === "VI_CONTENT_PING") {
        sendResponse({ ok: true });
        return false;
      }
      return false;
    });

    // Let the panel know the DOM structure changed so the component tree can refresh.
    let last = 0;
    let timer: number | undefined;
    const notify = () => {
      const now = Date.now();
      if (now - last < 800) return;
      last = now;
      forwardEvent({ type: "dom:changed", url: location.href });
    };
    try {
      const observer = new MutationObserver(() => {
        if (timer) return;
        timer = window.setTimeout(() => {
          timer = undefined;
          notify();
        }, 350);
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch {
      /* noop */
    }
  },
});