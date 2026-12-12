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
  // Vue 2 public instance: the root element hangs straight off `$el`.
  if ("$options" in inst && "$children" in inst && !("subTree" in inst)) {
    const el = inst.$el as Node | undefined;
    return el && el.nodeType === 1 ? (el as Element) : null;
  }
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
    const legacy = (node as any).__vue__;
    if (legacy) return legacy;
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
      font: 400 11px/16px "JetBrains Mono", monospace;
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
  // Built as nodes, not markup: this script runs in the page's own world and
  // assigning innerHTML here is exactly what extension reviewers flag.
  const separator = document.createElement("span");
  separator.textContent = "·";
  const cancelHint = document.createElement("span");
  cancelHint.textContent = "Esc to cancel";
  tip.append("Click a component to inspect it ", separator, " ", cancelHint);
  shadow.append(style, box, label, tip);
  document.documentElement.appendChild(root);
  overlay = { root, shadow, box, label, tip };
  return overlay;
}

export function showBox(el: Element, name: string, meta: string, pinned = false) {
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
  // `name` is component data from the page, so it is written as text into the
  // styled nodes instead of being concatenated into an HTML string.
  const strong = document.createElement("b");
  strong.textContent = `<${name}>`;
  const dim = document.createElement("span");
  dim.className = "dim";
  dim.textContent = meta;
  parts.label.replaceChildren(strong, dim);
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
export function showHighlight(el: Element, name: string, meta: string, duration = 3000) {
  showBox(el, name, meta);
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

export function highlightElement(el: Element | null, name: string, meta: string, duration = 1800) {
  if (!el) return;
  el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
  showBox(el, name, meta, true);
  const rect = el.getBoundingClientRect();
  const viewportTop = rect.top < 0 || rect.bottom > window.innerHeight;
  if (viewportTop) {
    window.setTimeout(() => {
      const next = el.getBoundingClientRect();
      showBox(el, name, meta, true);
      overlay && (overlay.box.style.top = `${Math.max(next.top, 4)}px`);
    }, 220);
  }
  window.setTimeout(hideBox, duration);
}

export interface PickerOptions {
  /**
   * `deep` marks the one-shot lookups (press / click): they may run the expensive
   * containment fallback. Hover passes `false` because it fires per pointermove.
   */
  resolve: (el: Element, deep: boolean) => { uid: number; name: string; appId: string } | null;
  elementOf?: (uid: number) => Element | null;
  onPick: (result: { uid: number; name: string; appId: string }) => void;
  onCancel: () => void;
  onHover?: (result: { uid: number; name: string; appId: string } | null) => void;
}

let activePicker: {
  move: (event: PointerEvent) => void;
  block: (event: Event) => void;
  scroll: () => void;
  cancel: () => void;
} | null = null;

/** After a pick the browser still dispatches click/mouseup; keep swallowing briefly. */
let sealUntil = 0;
let guardsInstalled = false;

export function isPicking(): boolean {
  return activePicker !== null;
}

const SWALLOWED = [
  "pointerdown",
  "pointerup",
  "mousedown",
  "mouseup",
  "click",
  "auxclick",
  "dblclick",
  "dragstart",
  "contextmenu",
];

/**
 * Inspect mode needs to win against the page. The guards are installed once, at
 * runtime bootstrap (document_start), so they are registered before any page
 * listener and always run first in the capture phase — a site that navigates on
 * pointerdown, mouseup or click can no longer steal the gesture.
 */
export function installPickerGuards() {
  if (guardsInstalled) return;
  guardsInstalled = true;

  const shouldSwallow = () => activePicker !== null || performance.now() < sealUntil;

  window.addEventListener(
    "pointermove",
    (event) => activePicker?.move(event as PointerEvent),
    true,
  );

  const block = (event: Event) => {
    if (!shouldSwallow()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    activePicker?.block(event);
  };
  for (const type of SWALLOWED) window.addEventListener(type, block, true);

  window.addEventListener(
    "keydown",
    (event) => {
      if (!activePicker || event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      activePicker.cancel();
    },
    true,
  );

  window.addEventListener("scroll", () => activePicker?.scroll(), true);
  window.addEventListener("blur", () => activePicker?.scroll(), true);
}

const CURSOR_CLASS = "__vi-picking";

export function startPicker(options: PickerOptions) {
  installPickerGuards();
  if (activePicker) cancelPicker();

  const parts = ensureOverlay();
  showTip(true);

  let current: { uid: number; name: string; appId: string; el: Element } | null = null;
  let done = false;
  let cursorStyle: HTMLStyleElement | null = null;

  const resolveAt = (event: PointerEvent | MouseEvent, deep: boolean) => {
    if (done) return null;
    const target = document.elementFromPoint(event.clientX, event.clientY) as Element | null;
    if (!target || target === parts.root || parts.root.contains(target)) return null;
    const hit = options.resolve(target, deep);
    if (!hit) {
      current = null;
      hideBox();
      options.onHover?.(null);
      return null;
    }
    const el = options.elementOf?.(hit.uid) || target;
    const rect = el.getBoundingClientRect();
    current = { ...hit, el };
    showBox(el, hit.name, `${Math.round(rect.width)} × ${Math.round(rect.height)}`);
    options.onHover?.(hit);
    return current;
  };

  function teardown(keepBox = false) {
    if (!keepBox) hideBox();
    showTip(false);
    document.documentElement.classList.remove(CURSOR_CLASS);
    cursorStyle?.remove();
    cursorStyle = null;
    activePicker = null;
  }

  const commit = (event?: MouseEvent) => {
    if (done) return;
    const hit = current || (event ? resolveAt(event, true) : null);
    if (!hit) {
      // Nothing to inspect here: still stop the gesture from reaching the page.
      return;
    }
    done = true;
    const result = { uid: hit.uid, name: hit.name, appId: hit.appId };
    // Keep eating the trailing click/pointerup that follows this gesture.
    sealUntil = performance.now() + 450;
    const version = boxVersion;
    teardown(true);
    window.setTimeout(() => {
      if (version === boxVersion) hideBox();
    }, 1200);
    options.onPick(result);
  };

  activePicker = {
    move: (event) => {
      if (done) return;
      resolveAt(event, false);
    },
    block: (event) => {
      if (done) return;
      const type = event.type;
      if (type === "pointerdown") {
        resolveAt(event as PointerEvent, true);
        return;
      }
      if (type === "pointerup" || type === "click") {
        commit(event as MouseEvent);
        return;
      }
      // mousedown/mouseup/auxclick/dblclick/dragstart/contextmenu: swallow only.
    },
    scroll: () => {
      if (!done) hideBox();
    },
    cancel: () => {
      if (done) return;
      done = true;
      teardown();
      options.onCancel();
    },
  };

  try {
    cursorStyle = document.createElement("style");
    cursorStyle.textContent = `html.${CURSOR_CLASS}, html.${CURSOR_CLASS} * { cursor: crosshair !important; }`;
    (document.head || document.documentElement).appendChild(cursorStyle);
    document.documentElement.classList.add(CURSOR_CLASS);
  } catch {
    /* styling is optional */
  }
}

export function cancelPicker() {
  activePicker?.cancel();
}