/**
 * Builds a self-contained console snippet that carries the extension's own
 * instance-resolution strategy, so it works on machines without the extension
 * installed. Paste the result into any DevTools console on the target page.
 *
 * Resolution order mirrors the page runtime:
 *   1. Direct markers on the DOM (`__vueParentComponent` in Vue 3 dev builds,
 *      `__vue__` in Vue 2 — present in production too).
 *   2. Fallback: walk every mounted app's internal vnode / `$children` tree,
 *      record the root DOM each instance renders, then match the target
 *      element by identity or containment, picking the deepest match.
 *
 * When no instance matches, a diagnostic summary is printed instead of a bare
 * null, so it is clear whether the page is React, plain SSR markup, or just a
 * node outside the matched subtree.
 *
 * Returns a handle: `{ el, vm, instance, isVue2, state, props, get, set, forceUpdate }`.
 */
export function buildConsoleSnippet(selector: string): string {
  const sel = JSON.stringify(selector);
  return `(() => {
  var SEL = ${sel};
  // Fall back to $0 (the node selected in the Elements panel) when the recorded
  // selector no longer matches — dynamic pages reorder their cards between copy and paste.
  var el = document.querySelector(SEL) || (typeof $0 !== 'undefined' ? $0 : null);
  if (!el) { console.warn('[vue] element not found via selector:', SEL, '— select the node in the Elements panel, then rerun (the snippet falls back to $0).'); return null; }

  var registry = [];
  var seen = new Set();
  var apps = [];
  var vue2Count = 0;
  var reactContainers = 0;
  var reactFibers = 0;

  function collect(inst, els, depth) {
    if (!inst || seen.has(inst)) return;
    seen.add(inst);
    registry.push({ inst: inst, els: els || [], depth: depth || 0 });
  }

  // First element under a vnode, used as a fallback when no top-level element
  // could be recorded (fragment root whose own anchor is a comment node).
  function firstEl(vnode, guard) {
    guard = guard || 0;
    if (!vnode || typeof vnode !== 'object' || guard > 24) return null;
    var v = vnode.el;
    if (v && v.nodeType === 1) return v;
    if (vnode.component) { var f = firstEl(vnode.component.subTree, guard + 1); if (f) return f; }
    if (Array.isArray(vnode.children)) { for (var c = 0; c < vnode.children.length; c++) { var fc = firstEl(vnode.children[c], guard + 1); if (fc) return fc; } }
    else if (vnode.children && typeof vnode.children === 'object' && Array.isArray(vnode.children.children)) { for (var d = 0; d < vnode.children.children.length; d++) { var fd = firstEl(vnode.children.children[d], guard + 1); if (fd) return fd; } }
    if (Array.isArray(vnode.dynamicChildren)) { for (var k = 0; k < vnode.dynamicChildren.length; k++) { var fk = firstEl(vnode.dynamicChildren[k], guard + 1); if (fk) return fk; } }
    if (vnode.ssContent) { var fs = firstEl(vnode.ssContent, guard + 1); if (fs) return fs; }
    if (vnode.suspense && vnode.suspense.activeBranch) { var ft = firstEl(vnode.suspense.activeBranch, guard + 1); if (ft) return ft; }
    return null;
  }

  function topEls(vnode, guard) {
    guard = guard || 0;
    if (!vnode || typeof vnode !== 'object' || guard > 12) return [];
    var out = [];
    function push(list) { for (var i = 0; i < list.length; i++) { if (out.indexOf(list[i]) === -1) out.push(list[i]); } }
    var v = vnode.el;
    if (v && v.nodeType === 1) return [v];
    if (vnode.component) push(topEls(vnode.component.subTree, guard + 1));
    if (Array.isArray(vnode.children)) { for (var c = 0; c < vnode.children.length; c++) push(topEls(vnode.children[c], guard + 1)); }
    else if (vnode.children && typeof vnode.children === 'object' && Array.isArray(vnode.children.children)) { for (var d = 0; d < vnode.children.children.length; d++) push(topEls(vnode.children.children[d], guard + 1)); }
    if (Array.isArray(vnode.dynamicChildren)) { for (var k = 0; k < vnode.dynamicChildren.length; k++) push(topEls(vnode.dynamicChildren[k], guard + 1)); }
    if (vnode.ssContent) push(topEls(vnode.ssContent, guard + 1));
    if (vnode.suspense && vnode.suspense.activeBranch) push(topEls(vnode.suspense.activeBranch, guard + 1));
    if (!out.length) { var deep = firstEl(vnode, guard); if (deep) out.push(deep); }
    return out.slice(0, 32);
  }

  function walkVNode(vnode, depth) {
    if (!vnode || typeof vnode !== 'object' || depth > 300) return;
    if (vnode.component) {
      var inst = vnode.component;
      collect(inst, topEls(inst.subTree), depth);
      walkVNode(inst.subTree, depth + 1);
      return;
    }
    var ch = vnode.children;
    if (Array.isArray(ch)) { for (var i = 0; i < ch.length; i++) walkVNode(ch[i], depth); }
    else if (ch && typeof ch === 'object' && Array.isArray(ch.children)) { for (var j = 0; j < ch.children.length; j++) walkVNode(ch.children[j], depth); }
    if (Array.isArray(vnode.dynamicChildren)) { for (var k = 0; k < vnode.dynamicChildren.length; k++) walkVNode(vnode.dynamicChildren[k], depth); }
    if (vnode.ssContent) walkVNode(vnode.ssContent, depth);
    if (vnode.suspense && vnode.suspense.activeBranch) walkVNode(vnode.suspense.activeBranch, depth);
  }

  function rootOf(app) {
    if (app._instance) return app._instance;
    var container = app._container;
    if (container && container._vnode && container._vnode.component) return container._vnode.component;
    return null;
  }

  function walkVue2(vm, depth) {
    var kids = vm.$children || [];
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      collect(c, c.$el && c.$el.nodeType === 1 ? [c.$el] : [], depth);
      walkVue2(c, depth + 1);
    }
  }

  function collectApps() {
    var appSeen = new Set();
    var hook = window.__VUE_DEVTOOLS_GLOBAL_HOOK__;
    if (hook && hook.apps && typeof hook.apps.forEach === 'function') {
      hook.apps.forEach(function (a) { if (a && !appSeen.has(a)) { appSeen.add(a); apps.push(a); } });
    }
    var nodes = document.querySelectorAll('*');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.__vue_app__ && !appSeen.has(n.__vue_app__)) { appSeen.add(n.__vue_app__); apps.push(n.__vue_app__); }
      if (n.__vue__) {
        vue2Count++;
        var root = n.__vue__.$root || n.__vue__;
        collect(root, root.$el && root.$el.nodeType === 1 ? [root.$el] : [], 0);
        walkVue2(root, 1);
      }
      var keys = Object.keys(n);
      for (var k = 0; k < keys.length; k++) {
        if (keys[k].indexOf('__reactContainer$') === 0) reactContainers++;
        else if (keys[k].indexOf('__reactFiber$') === 0) reactFibers++;
      }
    }
    for (var a = 0; a < apps.length; a++) {
      var root = rootOf(apps[a]);
      if (root) walkVNode({ component: root, subTree: root.subTree }, 0);
    }
  }

  function fromDom(node) {
    while (node) {
      if (node.__vueParentComponent) return node.__vueParentComponent;
      if (node.__vue__) return node.__vue__;
      node = node.parentElement;
    }
    return null;
  }

  function matchRegistry(target) {
    // Two passes, mirroring elementOfInstance on the page runtime: a component
    // whose recorded root element IS the target node wins over one that merely
    // contains it. Single-root pass-through components share a DOM node between
    // parent and child, so containment alone hands the node to the deepest child.
    var bestIdentity = null, bestIdentityDepth = -1;
    var best = null, bestDepth = -1;
    for (var i = 0; i < registry.length; i++) {
      var item = registry[i];
      if (!item.els.length) continue;
      var isIdentity = false, contains = false;
      for (var j = 0; j < item.els.length; j++) {
        if (item.els[j] === target) { isIdentity = true; break; }
        if (item.els[j].contains(target)) contains = true;
      }
      if (isIdentity && item.depth >= bestIdentityDepth) { bestIdentity = item.inst; bestIdentityDepth = item.depth; }
      else if (contains && item.depth >= bestDepth) { best = item.inst; bestDepth = item.depth; }
    }
    return bestIdentity || best;
  }

  function markerOn(node) {
    var marks = [];
    if (node.__vueParentComponent) marks.push('vue3');
    if (node.__vue__) marks.push('vue2');
    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf('__reactContainer$') === 0) marks.push('react-container');
      else if (keys[i].indexOf('__reactFiber$') === 0) marks.push('react-fiber');
    }
    return marks;
  }

  function diagnose() {
    var chain = [];
    var p = el;
    while (p && chain.length < 8) {
      chain.push({ tag: p.tagName.toLowerCase(), id: p.id || '', class: (p.className || '').toString().slice(0, 80), marks: markerOn(p) });
      p = p.parentElement;
    }
    var withEls = 0;
    for (var r = 0; r < registry.length; r++) { if (registry[r].els.length) withEls++; }
    var summary = {
      vueApps: apps.length,
      vue2Instances: vue2Count,
      reactContainers: reactContainers,
      reactFibers: reactFibers,
      components: registry.length,
      componentsWithElement: withEls,
      target: chain[0],
      parentChain: chain,
    };
    var message;
    if (reactContainers || reactFibers) message = 'React page detected — this snippet resolves Vue instances only.';
    else if (!apps.length && !vue2Count) message = 'No Vue or React instance handle is exposed on the DOM. The element may be plain SSR markup with framework internals kept in closures, or another framework is in use.';
    else if (!withEls) message = 'Vue app(s) found, but no component exposed a DOM node to the vnode tree.';
    else message = 'Vue app(s) found, but this element is not inside a matched component subtree (Teleport target, fragment, or plain DOM node).';
    console.warn('[vue] ' + message, summary);
  }

  var inst = fromDom(el);
  if (!inst) { collectApps(); inst = matchRegistry(el); }

  if (!inst) {
    diagnose();
    return null;
  }

  var isVue2 = !!inst.$children || (!!inst.$options && !inst.subTree);
  var vm = inst.proxy || inst;

  function stateRoot() {
    if (isVue2) return inst.$data || {};
    return inst.setupState && Object.keys(inst.setupState).length ? inst.setupState : (inst.data || {});
  }
  function readState() {
    var root = stateRoot(), out = {};
    for (var key in root) { try { out[key] = root[key]; } catch (e) {} }
    return out;
  }
  function readProps() {
    var props = isVue2 ? (inst.$props || {}) : (inst.props || {});
    var out = {};
    for (var p in props) { try { out[p] = props[p]; } catch (e) {} }
    return out;
  }
  function get(key) {
    var root = stateRoot();
    return key in root ? root[key] : vm[key];
  }
  function set(key, value) {
    var root = stateRoot();
    if (isVue2) {
      inst.$data[key] = value;
      if (inst.$forceUpdate) inst.$forceUpdate();
    } else if (key in root) {
      root[key] = value;
      if (inst.proxy && inst.proxy.$forceUpdate) inst.proxy.$forceUpdate();
      if (inst.update) inst.update();
    } else {
      vm[key] = value;
    }
    return get(key);
  }
  function forceUpdate() {
    if (isVue2) { if (inst.$forceUpdate) inst.$forceUpdate(); }
    else { if (inst.proxy && inst.proxy.$forceUpdate) inst.proxy.$forceUpdate(); if (inst.update) inst.update(); }
  }

  return { el: el, vm: vm, instance: inst, isVue2: isVue2, state: readState(), props: readProps(), get: get, set: set, forceUpdate: forceUpdate };
})()`;
}
