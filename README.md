# Vue Inspector

A browser DevTools extension for Vue 3: component tree, live state editing, provide/inject, Pinia and Vue Router in a single panel. Built with **WXT + Vue 3 + Tailwind CSS v4 + reka-ui**; runs on Chrome / Edge (MV3) and Firefox 128+.

![Component tree with live state editing](docs/screenshots/components.png)

## Features

- **Component tree** — filter, expand/collapse, keyboard navigation, context menu, KeepAlive markers. Hovering a node outlines the component on the page as `<Name> width × height`; double-click scrolls it into view.
- **Live state editing** — Overview / Props / State / Provide-Inject / Events / DOM tabs. Values carry the same reactive tags the official DevTools uses (`(Ref)`, `(Computed)`, `(Reactive)`…); double-click a scalar to write it straight back to the running component, add or delete entries, or edit a subtree as JSON.
- **Provide / Inject** — a component's own provides are editable; values injected from ancestors stay read-only and are labelled `inject · <Component>`.
- **Pinia** — store list, state edited through `$state` so it stays reactive, read-only getters, actions callable with JSON arguments.

![Pinia](docs/screenshots/pinia.png)

- **Vue Router** — route table, current route, navigate by path, back/forward, navigation history.

![Vue Router](docs/screenshots/router.png)

- **Picker** — `Ctrl+Shift+C`, hover to outline, click to select and expand the tree. Links and cards can be picked without the page navigating away.
- **Works on production builds** — no `__VUE_DEVTOOLS_GLOBAL_HOOK__` required, so minified live sites still produce a tree and resolve a clicked element to its component. Several Vue apps on one page are listed separately and switchable.
- **Light** — about 25KB of page runtime, about 490KB packaged. Detection only until the panel opens.
- Follows the system light/dark theme; the RPC round-trip is shown in the toolbar (3–8ms locally).

### Shortcuts

| Key | Action |
| --- | --- |
| `/` | Focus the component filter |
| `↑` / `↓` | Move the selection |
| `→` / `←` | Expand / collapse (or go to the parent) |
| `Enter` | Highlight the selected component on the page |
| `Ctrl+Shift+C` | Toggle the element picker |
| `Esc` | Cancel picking / close the dialog |

## Install

**Firefox** — download `vue-inspector-1.4.2.xpi` from [Releases](../../releases). It is signed by Mozilla, so it installs on release Firefox (128+) directly: open the file, or use `about:addons` → gear menu → *Install Add-on From File*.

**Chrome / Edge** — build it (below), then open `chrome://extensions` (Edge: `edge://extensions`), enable developer mode, choose *Load unpacked* and point it at `.output/chrome-mv3`.

## Development

```bash
pnpm install
pnpm dev           # Chrome dev mode (opens the browser)
pnpm playground    # local Vue 3 test app on http://localhost:5199
pnpm compile       # vue-tsc type check
pnpm build         # Chrome MV3 build → .output/chrome-mv3
pnpm build:firefox # Firefox build → .output/firefox-mv3
pnpm zip           # distributable Chrome zip
```

`playground/` is a small app with Pinia, Vue Router, provide/inject, nested components and emits, used to check the tree, state write-back, store editing, navigation and the picker end to end.

```
entrypoints/   devtools / panel / popup / content / page-runtime / background
lib/page/      MAIN-world runtime (tree, sections, dom, serialize, channel)
lib/panel/     transport between panel and page
composables/   panel state (useInspector)
components/    toolbar, component tree, inspector, Pinia, router, UI primitives
playground/    local test app
```

## License

[GPL-3.0](LICENSE). Free to use, modify and redistribute; derivative works must be released under the same license.
