import { browser } from "wxt/browser";

function createPanel() {
  const devtools = (browser as any).devtools;
  if (!devtools?.panels?.create) return;
  const tabId = devtools.inspectedWindow?.tabId;
  if (!tabId) return;
  const page = `panel.html?devtools=1&tabId=${tabId}`;
  const create = devtools.panels.create;

  try {
    if (navigator.userAgent.includes("Firefox")) {
      const result = create("Vue Inspector", "/icons/icon32.png", page);
      result?.catch?.(() => undefined);
    } else {
      create("Vue Inspector", "/icons/icon32.png", page, () => {
        /* panel created */
      });
    }
  } catch {
    /* DevTools API unavailable */
  }
}

createPanel();