import { defineContentScript } from "wxt/utils/define-content-script";
import "@page/runtime";

export default defineContentScript({
  matches: ["<all_urls>"],
  runAt: "document_start",
  world: "MAIN",
  allFrames: false,
  main() {
    // The runtime module bootstraps itself on import.
  },
});