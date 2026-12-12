# Vue Inspector

一个面向 Vue 3 的浏览器 DevTools 扩展：组件树、运行时状态编辑、Provide/Inject、Pinia 与 Vue Router 全部收在一个面板里。技术栈为 **WXT + Vue 3 + Tailwind CSS v4 + reka-ui**，支持 Chrome / Edge（MV3）与 Firefox（126+）。

![组件树与状态编辑](docs/screenshots/components.png)

## 功能

- **组件树**：过滤、展开/折叠、键盘导航、右键菜单、KeepAlive 缓存标记；鼠标悬停在树节点上，页面立即描出组件边界并标注 `<组件名> 宽 × 高`，双击滚动定位。
- **状态编辑**：Props / State / Provide-Inject / Events / DOM 五个标签页；值按官方 DevTools 的规范标注 `(Ref)` `(Computed)` `(Reactive)` 等响应式类型，双击标量即时写回运行中的组件，支持新增、删除与 JSON 弹窗编辑。
- **Provide / Inject**：本组件的 provide 可改，来自祖先的注入只读并标注 `inject · <组件名>`。
- **Pinia**：store 列表、State 内联编辑（走 `$state`，保持响应式）、Getters 只读、Actions 可直接调用。

![Pinia](docs/screenshots/pinia.png)

- **Vue Router**：路由表、当前路由详情、按路径导航、前进/后退、导航历史。

![Vue Router](docs/screenshots/router.png)

- **拾取器**：`Ctrl+Shift+C` 开启后鼠标划过即出现描边，点击选中并自动展开组件树；在链接、卡片上拾取也不会触发页面跳转。
- **生产构建可用**：不依赖 `__VUE_DEVTOOLS_GLOBAL_HOOK__`，压缩后的线上站点一样能出树、能定位组件；同页多个 Vue 实例（微前端、门户站）分别列出并可切换。
- **轻**：页面运行时约 25KB，整包约 490KB；只做检测和按需插桩，面板不开几乎零开销。
- 深色 / 浅色主题跟随系统，RPC 往返延迟常驻显示（本机 3–8ms）。

### 快捷键

| 按键 | 作用 |
| --- | --- |
| `/` | 聚焦组件过滤框 |
| `↑` / `↓` | 移动选中节点 |
| `→` / `←` | 展开 / 折叠（或回到父节点） |
| `Enter` | 在页面中高亮选中组件 |
| `Ctrl+Shift+C` | 开启 / 关闭元素拾取 |
| `Esc` | 取消拾取 / 关闭弹窗 |

## 安装

**Chrome / Edge**：打开 `chrome://extensions`（Edge 为 `edge://extensions`），开启开发者模式，选择「加载已解压的扩展程序」，指向 `.output/chrome-mv3`（见下方构建）。

**Firefox**：下载 Release 里的 `.xpi`，或在 `about:debugging` → 临时载入附加组件中选择 `.output/firefox-mv3/manifest.json`。

## 开发

```bash
pnpm install
pnpm dev          # Chrome 开发模式（自动打开浏览器）
pnpm playground   # 本地 Vue 3 测试应用 http://localhost:5199
pnpm compile      # vue-tsc 类型检查
pnpm build        # Chrome MV3 构建 → .output/chrome-mv3
pnpm zip          # 生成可分发的 Chrome zip
pnpm build:firefox # Firefox 构建 → .output/firefox-mv3
```

`playground/` 是一个包含 Pinia、Vue Router、provide/inject、多层组件与 emit 的最小应用，用于端到端验证组件树、状态写回、Store 编辑、路由跳转与拾取器。

```
entrypoints/   devtools / panel / popup / content / page-runtime / background
lib/page/      页面 MAIN world 运行时（tree、sections、dom、serialize、channel）
lib/panel/     面板与页面之间的 transport
composables/   面板状态（useInspector）
components/    Toolbar、组件树、Inspector、Pinia、Router 与 UI 原子组件
playground/    本地验证应用
```

## 协议

[GPL-3.0](LICENSE)。你可以自由使用、修改和分发，衍生作品需以同样协议开源。
