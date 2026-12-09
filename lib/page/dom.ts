/* DOM helpers shared by the page runtime: element lookup, selectors and the inspect overlay. */

const OVERLAY_ID = "__vue_inspector_overlay__";

interface OverlayParts {
  root: HTMLDivElement;
  shadow: ShadowRoot;
  box: HTMLDivElement;
  label: HTMLDivElement;
  tip: HTMLDivElement;
}

let overlay: OverlayParts | null = null;
let boxVersion = 0;

export function firstElement(vnode: any, depth = 0): Element | null {
  if (!vnode || depth > 8) return null;
  const el = vnode.el;
  if (el && el.nodeType === 1) return el as Element;
  if (vnode.component) return firstElement(vnode.component.subTree, depth + 1);
  if (Array.isArray(vnode.children)) {
    for (const child of vnode.children) {
      const found = firstElement(child, depth + 1);
      if (found) return found;
    }
  }
  if (vnode.ssContent) return firstElement(vnode.ssContent, depth + 1);
  if (vnode.suspense?.activeBranch) return firstElement(vnode.suspense.activeBranch, depth + 1);
  if (vnode.children && !Array.isArray(vnode.children) && Array.isArray(vnode.children.children)) {
    return firstElement({ children: vnode.children.children }, depth + 1);
  }
  return null;
}

export function elementOfInstance(inst: any): Element | null {
  if (!inst) return null;
  const candidates = [firstElement(inst.subTree), inst.vnode?.el, inst.el];
  for (const candidate of candidates) {
    if (candidate && candidate.nodeType === 1) return candidate as Element;
  }
  return null;
}

export function cssSelector(el: Element | null): string {
  if (!el) return "";
  if (el.id) return `#${el.id}`;
  const parts: string[] = [];
  let node: Element | null = el;
  let guard = 0;
  while (node && node.nodeType === 1 && guard++ < 5) {
    let part = node.tagName.toLowerCase();
    const cls = Array.from(node.classList).slice(0, 2);
    if (cls.length) part += "." + cls.join(".");
    const parent: Element | null = node.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter((child) => child.tagName === node!.tagName);
      if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
    }
    parts.unshift(part);
    if (node.parentElement?.id) {
      parts.unshift(`#${node.parentElement.id}`);
      break;
    }
    node = node.parentElement;
  }
  return parts.join(" > ");
}

export function describeElement(el: Element | null): { tag: string; classes: string; selector: string } {
  if (!el) return { tag: "", classes: "", selector: "" };
  return {
    tag: el.tagName.toLowerCase(),
    classes: typeof el.className === "string" ? el.className : "",
    selector: cssSelector(el),
  };
}

export function instanceFromElement(el: Element | null): any {
  let node: Element | null = el;
  let guard = 0;
  while (node && guard++ < 80) {
    const inst = (node as any).__vueParentComponent;
    if (inst) return inst;
    node = node.parentElement;
  }
  return null;
}

function ensureOverlay(): OverlayParts {
  if (overlay) return overlay;
  const root = document.createElement("div");
  root.id = OVERLAY_ID;
  root.style.cssText = "all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;";
  const shadow = root.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    :host { all: initial; }
    .box {
      position: fixed; display: none; box-sizing: border-box;
      border: 1px solid #10b981; background: rgba(16,185,129,.12);
      border-radius: 2px; pointer-events: none;
      transition: left .06s linear, top .06s linear, width .06s linear, height .06s linear;
    }
    .box.pinned { background: rgba(16,185,129,.05); border-style: dashed; }
    .label {
      position: fixed; display: none; box-sizing: border-box;
      padding: 2px 6px; border-radius: 3px; background: #18181b; color: #fafafa;
      font: 500 11px/16px "JetBrains Mono", ui-monospace, monospace;
      white-space: nowrap; pointer-events: none;
      box-shadow: 0 2px 8px rgba(0,0,0,.28);
    }
    .label b { color: #34d399; font-weight: 600; }
    .label .dim { color: #a1a1aa; margin-left: 6px; font-variant-numeric: tabular-nums; }
    .tip {
      position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%);
      display: none; box-sizing: border-box; align-items: center; gap: 8px;
      padding: 5px 10px; border-radius: 6px; background: #18181b; color: #e4e4e7;
      font: 400 11px/16px "Inter", system-ui, sans-serif;
      box-shadow: 0 6px 20px rgba(0,0,0,.35); pointer-events: none;
    }
    .tip span { color: #a1a1aa; }
  `;
  const box = document.createElement("div");
  box.className = "box";
  const label = document.createElement("div");
  label.className = "label";
  const tip = document.createElement("div");
  tip.className = "tip";
  tip.innerHTML = 'Click a component to inspect it <span>·</span> <span>Esc to cancel</span>';
  shadow.append(style, box, label, tip);
  document.documentElement.appendChild(root);
  overlay = { root, shadow, box, label, tip };
  return overlay;
}

export function showBox(el: Element, text: string, pinned = false) {
  const parts = ensureOverlay();
  boxVersion += 1;
  const rect = el.getBoundingClientRect();
  parts.box.style.display = "block";
  parts.box.style.left = `${rect.left}px`;
  parts.box.style.top = `${rect.top}px`;
  parts.box.style.width = `${Math.max(rect.width, 1)}px`;
  parts.box.style.height = `${Math.max(rect.height, 1)}px`;
  parts.box.classList.toggle("pinned", pinned);
  parts.label.style.display = "block";
  parts.label.innerHTML = text;
  const labelTop = Math.max(
    4,
    Math.min(window.innerHeight - 24, rect.top > 24 ? rect.top - 20 : rect.bottom + 2),
  );
  parts.label.style.left = `${Math.max(4, Math.min(rect.left, window.innerWidth - 220))}px`;
  parts.label.style.top = `${labelTop}px`;
}

export function hideBox() {
  if (!overlay) return;
  overlay.box.style.display = "none";
  overlay.label.style.display = "none";
  boxVersion += 1;
}

/** Draws the inspect box without scrolling the page (used for tree hover). */
export function showHighlight(el: Element, label: string, duration = 3000) {
  showBox(el, label);
  const version = boxVersion;
  window.setTimeout(() => {
    if (version === boxVersion) hideBox();
  }, duration);
}

export function clearHighlight() {
  hideBox();
}

export function showTip(visible: boolean) {
  const parts = ensureOverlay();
  parts.tip.style.display = visible ? "flex" : "none";
}

export function highlightElement(el: Element | null, label: string, duration = 1800) {
  if (!el) return;
  el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
  showBox(el, label, true);
  const rect = el.getBoundingClientRect();
  const viewportTop = rect.top < 0 || rect.bottom > window.innerHeight;
  if (viewportTop) {
    window.setTimeout(() => {
      const next = el.getBoundingClientRect();
      showBox(el, label, true);
      overlay && (overlay.box.style.top = `${Math.max(next.top, 4)}px`);
    }, 220);
  }
  window.setTimeout(hideBox, duration);
}

export interface PickerOptions {
  resolve: (el: Element) => { uid: number; name: string; appId: string } | null;
  elementOf?: (uid: number) => Element | null;
  onPick: (result: { uid: number; name: string; appId: string }) => void;
  onCancel: () => void;
  onHover?: (result: { uid: number; name: string; appId: string } | null) => void;
}

let stopPicker: (() => void) | null = null;

export function isPicking(): boolean {
  return stopPicker !== null;
}

const CURSOR_CLASS = "__vi-picking";

/**
 * Inspect mode. Listeners sit on `window` in the capture phase (the earliest
 * point a page can be observed) and swallows pointerdown/up so sites that
 * stop propagation — or navigate on click — cannot break the picker.
 */
export function startPicker(options: PickerOptions) {
  if (stopPicker) stopPicker();
  const parts = ensureOverlay();
  showTip(true);

  let current: { uid: number; name: string; appId: string; el: Element } | null = null;
  let done = false;
  let cursorStyle: HTMLStyleElement | null = null;

  const resolveAt = (event: PointerEvent | MouseEvent) => {
    if (done) return null;
    const target = document.elementFromPoint(event.clientX, event.clientY) as Element | null;
    if (!target || target === parts.root || parts.root.contains(target)) return null;
    const hit = options.resolve(target);
    if (!hit) {
      current = null;
      hideBox();
      options.onHover?.(null);
      return null;
    }
    const el = options.elementOf?.(hit.uid) || target;
    const rect = el.getBoundingClientRect();
    current = { ...hit, el };
    showBox(
      el,
      `<b>&lt;${hit.name}&gt;</b><span class="dim">${Math.round(rect.width)} × ${Math.round(rect.height)}</span>`,
    );
    options.onHover?.(hit);
    return current;
  };

  const onMove = (event: PointerEvent) => {
    resolveAt(event);
  };

  const onDown = (event: PointerEvent) => {
    if (done) return;
    // Keep the page from navigating, focusing or starting a drag.
    event.preventDefault();
    event.stopImmediatePropagation();
    resolveAt(event);
  };

  const onUp = (event: PointerEvent) => {
    if (done) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const hit = current || resolveAt(event);
    if (!hit) return;
    done = true;
    const result = { uid: hit.uid, name: hit.name, appId: hit.appId };
    const version = boxVersion;
    cleanup(true);
    window.setTimeout(() => {
      if (version === boxVersion) hideBox();
    }, 1200);
    options.onPick(result);
  };

  const onClick = (event: MouseEvent) => {
    // Some browsers deliver click without pointerup (e.g. synthetic events).
    if (done || !current) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const result = { uid: current.uid, name: current.name, appId: current.appId };
    done = true;
    cleanup(true);
    options.onPick(result);
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    done = true;
    cleanup();
    options.onCancel();
  };

  const onContextMenu = (event: MouseEvent) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  const onScroll = () => {
    hideBox();
  };

  function cleanup(keepBox = false) {
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerdown", onDown, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("click", onClick, true);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("contextmenu", onContextMenu, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("blur", onScroll, true);
    if (!keepBox) hideBox();
    showTip(false);
    document.documentElement.classList.remove(CURSOR_CLASS);
    cursorStyle?.remove();
    cursorStyle = null;
    stopPicker = null;
  }

  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("pointerdown", onDown, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("click", onClick, true);
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("contextmenu", onContextMenu, true);
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("blur", onScroll, true);

  try {
    cursorStyle = document.createElement("style");
    cursorStyle.textContent = `html.${CURSOR_CLASS}, html.${CURSOR_CLASS} * { cursor: crosshair !important; }`;
    (document.head || document.documentElement).appendChild(cursorStyle);
    document.documentElement.classList.add(CURSOR_CLASS);
  } catch {
    /* styling is optional */
  }
  stopPicker = cleanup;
}

export function cancelPicker() {
  stopPicker?.();
}