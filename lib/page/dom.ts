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
  const rect = el.getBoundingClientRect();
  parts.box.style.display = "block";
  parts.box.style.left = `${rect.left}px`;
  parts.box.style.top = `${rect.top}px`;
  parts.box.style.width = `${Math.max(rect.width, 1)}px`;
  parts.box.style.height = `${Math.max(rect.height, 1)}px`;
  parts.box.classList.toggle("pinned", pinned);
  parts.label.style.display = "block";
  parts.label.innerHTML = text;
  const labelTop = rect.top > 24 ? rect.top - 20 : rect.bottom + 2;
  parts.label.style.left = `${Math.max(4, Math.min(rect.left, window.innerWidth - 220))}px`;
  parts.label.style.top = `${labelTop}px`;
}

export function hideBox() {
  if (!overlay) return;
  overlay.box.style.display = "none";
  overlay.label.style.display = "none";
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
  onPick: (result: { uid: number; name: string; appId: string }) => void;
  onCancel: () => void;
  onHover?: (result: { uid: number; name: string; appId: string } | null) => void;
}

let stopPicker: (() => void) | null = null;

export function isPicking(): boolean {
  return stopPicker !== null;
}

export function startPicker(options: PickerOptions) {
  if (stopPicker) stopPicker();
  const parts = ensureOverlay();
  showTip(true);

  let current: { uid: number; name: string; appId: string } | null = null;

  const onMove = (event: PointerEvent) => {
    const target = document.elementFromPoint(event.clientX, event.clientY);
    if (!target || parts.root.contains(target)) return;
    const hit = options.resolve(target);
    if (!hit) {
      hideBox();
      return;
    }
    current = hit;
    showBox(target, `<b>&lt;${hit.name}&gt;</b>`);
    options.onHover?.(hit);
  };

  const onClick = (event: MouseEvent) => {
    if (!current) return;
    event.preventDefault();
    event.stopPropagation();
    const result = current;
    cleanup();
    options.onPick(result);
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    cleanup();
    options.onCancel();
  };

  const onScroll = () => {
    hideBox();
  };

  function cleanup() {
    document.removeEventListener("pointermove", onMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("scroll", onScroll, true);
    hideBox();
    showTip(false);
    document.documentElement.style.cursor = "";
    stopPicker = null;
  }

  document.addEventListener("pointermove", onMove, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKey, true);
  window.addEventListener("scroll", onScroll, true);
  document.documentElement.style.cursor = "crosshair";
  stopPicker = cleanup;
}

export function cancelPicker() {
  stopPicker?.();
}