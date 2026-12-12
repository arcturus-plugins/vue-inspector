import { defineContentScript } from "wxt/utils/define-content-script";
import { browser } from "wxt/browser";

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: number;
}

const pending = new Map<string, Pending>();
let seq = 0;

/**
 * Whether a panel is currently attached to this tab. Events used to be forwarded
 * unconditionally, so every mutating page kept waking the MV3 service worker
 * every 800ms with nobody listening. The background owns the truth (it tracks
 * panel ports) and pushes changes here; any panel RPC also counts as attached.
 */
let panelAttached = false;

function setPanelState(attached: boolean) {
  if (panelAttached === attached) return;
  panelAttached = attached;
  // Let the page runtime skip serialising emits while nobody is listening.
  callPage("runtime:panel", { attached }, 3000).catch(() => undefined);
}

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
  if (!panelAttached) return;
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
        // Anything the panel asks proves somebody is listening, even if the
        // attach notification was missed (torn-down port, worker restart).
        setPanelState(true);
        callPage(message.call?.method, message.call?.params, message.call?.timeout)
          .then((result) => sendResponse({ result }))
          .catch((error) => sendResponse({ error: error?.message || String(error) }));
        return true;
      }
      if (message?.type === "VI_PANEL_STATE") {
        setPanelState(message.attached !== false);
        sendResponse({ ok: true });
        return false;
      }
      if (message?.type === "VI_CONTENT_PING") {
        sendResponse({ ok: true });
        return false;
      }
      return false;
    });

    // A panel may already be open when this content script starts — right after a
    // navigation, for instance — so ask once instead of waiting for a push.
    try {
      browser.runtime
        .sendMessage({ type: "VI_PANEL_QUERY" })
        .then((reply: any) => setPanelState(!!reply?.attached))
        .catch(() => undefined);
    } catch {
      /* background may not be reachable yet */
    }

    // Let the panel know the DOM structure changed so the component tree can refresh.
    let last = 0;
    let timer: number | undefined;
    const notify = () => {
      if (!panelAttached) return;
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