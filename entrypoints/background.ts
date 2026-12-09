import { defineBackground } from "wxt/utils/define-background";
import { browser } from "wxt/browser";

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message?.type) {
      case "VI_EVENT": {
        const tabId = sender.tab?.id;
        if (tabId == null) {
          sendResponse({ ok: false });
          return false;
        }
        browser.runtime.sendMessage({ type: "VI_EVENT", tabId, event: message.event }).catch(() => undefined);
        sendResponse({ ok: true });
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