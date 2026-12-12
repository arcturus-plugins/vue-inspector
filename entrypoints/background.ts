import { defineBackground } from "wxt/utils/define-background";
import { browser } from "wxt/browser";

/**
 * Panels keep a long-lived port so the background knows which tabs somebody is
 * actually watching. Without it the content script forwarded every DOM change
 * and every emit to the worker, which woke an MV3 service worker on pages that
 * merely had the extension installed.
 */
const panelPorts = new Map<number, Set<{ port: unknown }>>();

function panelsOf(tabId: number): Set<{ port: unknown }> {
  let set = panelPorts.get(tabId);
  if (!set) {
    set = new Set();
    panelPorts.set(tabId, set);
  }
  return set;
}

function notifyPanelState(tabId: number, attached: boolean) {
  if (!tabId) return;
  browser.tabs.sendMessage(tabId, { type: "VI_PANEL_STATE", attached }).catch(() => undefined);
}

export default defineBackground(() => {
  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== "vi-panel") return;
    let boundTab = 0;
    const handle = { port };

    const unbind = () => {
      if (!boundTab) return;
      const set = panelPorts.get(boundTab);
      set?.delete(handle);
      if (!set || set.size === 0) {
        panelPorts.delete(boundTab);
        notifyPanelState(boundTab, false);
      }
      boundTab = 0;
    };

    port.onMessage.addListener((message: any) => {
      if (message?.type !== "VI_PANEL_HELLO") return;
      const tabId = Number(message.tabId) || 0;
      if (tabId === boundTab) return;
      unbind();
      if (!tabId) return;
      boundTab = tabId;
      panelsOf(tabId).add(handle);
      notifyPanelState(tabId, true);
    });

    port.onDisconnect.addListener(unbind);
  });

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message?.type) {
      case "VI_EVENT": {
        const tabId = sender.tab?.id;
        if (tabId == null) {
          sendResponse({ ok: false });
          return false;
        }
        // Nobody is watching this tab: drop the event instead of broadcasting it.
        // The content script may still think a panel is attached — its flag
        // survives a service-worker restart — so correct it here; otherwise the
        // page keeps waking this worker every 800ms for nothing.
        if (!panelPorts.get(tabId)?.size) {
          notifyPanelState(tabId, false);
          sendResponse({ ok: false });
          return false;
        }
        browser.runtime.sendMessage({ type: "VI_EVENT", tabId, event: message.event }).catch(() => undefined);
        sendResponse({ ok: true });
        return false;
      }
      case "VI_PANEL_QUERY": {
        const tabId = sender.tab?.id;
        sendResponse({ attached: tabId != null && !!panelPorts.get(tabId)?.size });
        return false;
      }
      case "VI_CALL": {
        const tabId = Number(message.tabId);
        if (!Number.isFinite(tabId) || tabId <= 0) {
          sendResponse({ error: "Unknown tab" });
          return false;
        }
        browser.tabs
          .sendMessage(tabId, { type: "VI_CONTENT_CALL", call: message.call })
          .then((response) => sendResponse(response ?? { error: "No response from page" }))
          .catch((error) => sendResponse({ error: String((error as Error)?.message || error) }));
        return true;
      }
      case "VI_PANEL_READY": {
        sendResponse({ ok: true });
        return false;
      }
      default:
        return false;
    }
  });
});
