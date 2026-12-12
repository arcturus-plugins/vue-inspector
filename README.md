# Vue Inspector

一个面向 Vue 3 的浏览器 DevTools 扩展：组件树、运行时状态编辑、Provide/Inject、事件、Pinia 与 Vue Router 全部收在一个面板里。技术栈为 **WXT + pnpm + Vue 3 + Tailwind CSS v4 + reka-ui（shadcn-vue 风格组件）**，支持 Chrome / Edge（MV3）与 Firefox。

## 为什么更快

- **零协议往返**：页面运行时直接读取 `app._instance` 与组件子树，不实现 devtools hook 的握手与序列化协议。
- **按需取数**：`tree:get` 只返回 uid / 名称 / 文件 / props 数量；选中节点后才请求详情，避免一次性序列化整棵树。
- **按需插桩**：页面加载只做组件检测，第一次打开面板才建树、才给组件包装 `emit`；面板关闭后事件不再序列化、也不再跨进程转发。没人检查的页面基本零开销。
- **没变化不重传**：树在页面侧做签名比对，结构没变时只回一个几十字节的 `unchanged` 提示，面板跳过 Map 重建与可见节点重算。
- **虚拟滚动树**：固定 26px 行高，只渲染视口附近的节点，万级节点仍可滚动。
- **事件合批**：组件 `emit` 在页面内按 200ms 合并、上限 200 条，聊天型应用不会冲垮面板（仅在面板连接时采集）。
- **DOM 变更驱动刷新**：MutationObserver 350ms 防抖触发增量刷新，而不是定时轮询；且只在有面板连着的标签页上转发。
- **实测延迟**：工具栏常驻显示最近一次 RPC 往返（本机 3–8ms）。

## 功能

**Overview**（面板默认落点）

- 应用名与挂载点、Vue 版本与 API 风格、组件数与最大深度、已装插件（Pinia / Vue Router，可直接点进对应模块）、桥接往返延迟。
- 面板打开时先显示整体 loading，应用列表与首棵树都就绪后一次性出界面；没有 Vue 的页面直接落到空状态。

**Components**

- 组件树：过滤、展开/折叠全部、键盘导航、右键菜单（选中 / 页面高亮 / 复制名称 / 复制文件路径）、KeepAlive 缓存节点标记。
- 鼠标悬停树节点，页面立即描出对应组件边界并标注 `<组件名> 宽 × 高`；组件自身不可见（0×0、`display:none`、公告类组件）时自动退到最近可见的父容器描边。点击选中，双击滚动定位。
- 左右拖拽调整树宽度（180–560px，双击分割线复位，宽度记忆在本地）。
- 详情标签页：Overview / Props / State / Provide-Inject / Events / DOM。
- 值与官方 DevTools 一致标注响应式类型：`(Ref)` `(Computed)` `(ShallowRef)` `(Reactive)` `(Readonly)`，生产构建同样可识别。
- 双击任意标量值内联编辑，立即写回运行中的组件；支持新增、删除与整段 JSON 弹窗编辑（带格式校验、格式化、重置）。
- Overview 提供 Scroll into view、Force re-render、Copy selector。

**Provide / Inject**：本组件自己的 provide 可编辑；来自祖先的注入只读，并标注 `inject · <组件名>`；Vue Router 的内部 symbol 排在末尾。

**Events**：实时记录组件 `emit`，显示事件名与参数预览。

**DOM**：选择器、标签与 class、`outerHTML`（DevTools 面板内可用），一键在 Elements 面板定位。

**Pinia**：store 列表、State 内联编辑（走 `$state`，保持响应式）、Getters 只读、Actions 可直接调用（JSON 参数）。

**Vue Router**：路由表、当前路由详情、按路径导航、前进/后退、导航历史。

**拾取器**：`Ctrl+Shift+C` 或工具栏准星，鼠标在页面里移动即出现绿色边框与 `<组件名> 宽 × 高` 标签，点击选中并自动展开组件树。

- 守卫监听器在 `document_start` 就注册到 `window` 捕获阶段，早于任何页面脚本，`pointerdown/pointerup/mousedown/mouseup/click/auxclick/dblclick/dragstart/contextmenu` 全部拦截并 `preventDefault`，所以在链接、卡片、`router-link` 上拾取也不会跳走。
- 选中后额外吞掉 450ms 内的尾随 `click`（浏览器在 `pointerup` 之后还会补一个 click，这是之前“点元素导致页面跳转”的真因），之后页面交互立即恢复正常。

**其他**：浅色/深色主题（跟随系统、可记忆）、可选自动刷新、隐藏内置组件、Vue 未检测 / 运行时离线两种空状态。

## 生产环境检测

线上站点（压缩构建、没有 `__VUE_DEVTOOLS_GLOBAL_HOOK__`、水合后才挂载）同样可以检测和拾取，不依赖官方 hook，也不依赖只在开发构建里存在的 `el.__vueParentComponent`：

- 组件树直接读 `app._instance` 与 `subTree`；同时为每个组件登记“根 DOM 节点 → uid”索引，拾取时从点击元素向上匹配最近的组件根节点，因此压缩后的生产构建也能定位组件。
- 组件名被 minify 成匿名时回退显示宿主标签名；`setupState` 里的 ref/computed 通过属性描述符取原始值，徽标照常显示。
- 面板打开时页面还没挂载：运行时先按 500ms 重试，未命中就指数退避到 4s（累计约 1 分钟），面板同步轮询并在 DOM 变化时重扫，挂载后自动出现组件树，不需要手动刷新。
- 挂载点不在 `#app` / 自定义元素 / 开放 Shadow DOM 里也能找到（全文档深度扫描，始终执行并合并结果，不再“找到第一个就收工”）。
- Vue 2 页面走一条独立的收集路径（`__vue__` / `$root` / `$children`），组件树、详情（props / data / computed / provide-inject）、拾取器和 Vue Router 3 一样可用；Pinia 依赖 Vue 3 的 `app.config.globalProperties.$pinia`，Vue 2 下不显示。

实测：B 站首页（Vue 3.4.29、427 组件、生产构建、无 hook）冷启动 609ms 出树；在页头点击后能正确选中 `<BiliHeader>` / `<RightChannelList>`；`BiliHeader` 的 State 正确标出 8 个 `(Ref)` / `(Computed)`。

## 多个 Vue 应用

一个页面可以同时挂载多个 Vue 应用（门户站、微前端、独立小组件各起一个 `createApp`）。工具栏的 app 下拉会列出全部实例，并显示版本、挂载点、组件数、是否有 Pinia / Router：

- 扫描覆盖整篇文档与开放 Shadow DOM，任意元素上的 `__vue_app__` 都会被发现；
- 挂载点没有 id 时用 `tag-class` 兜底命名，同名应用按 `App 1 / App 2 …` 编号；
- 延迟挂载的新应用会在 DOM 变化后 1.5 秒内自动出现在列表里，不用手动刷新；
- 切换应用即切换整棵树，悬停描边、拾取器、Pinia、Router 都会跟着当前应用走；
- 组件计数用轻量遍历（不建节点、不重建索引），五个应用同页也不会拖慢下拉。

实测（自建三应用 + 一个 Shadow DOM 内应用 + 一个 2.5 秒后挂载的应用）：列表自动从 3 apps 变 4 apps，逐个切换都能出树；在第二个应用的卡片上拾取，正确跳到 `RootB` 并高亮。

> 关于 GitLab 官网：官方 DevTools 左栏显示 `App 1..4`，但页面里实际只存在一个 `#__nuxt` 应用（Vue 3.5.29）。官方那几条是同一标签页多次刷新/跳转后残留的应用记录（版本号、组件树完全相同），并非四个活着的应用；本扩展只列当前真实存在的实例。

## 与官方 Vue DevTools 的取舍

- 更轻：页面运行时约 25KB，整包（含字体、图标）约 490KB，无 devtools kit / 协议包。
- 更聚焦：只保留 Overview / Components / Pinia / Vue Router 四个模块，不堆 Network、Console、Performance。
- 取舍：Vue 2 的 Pinia 面板不可用；Timeline、Router 守卫可视化等官方高级面板未实现。

## 安装

**Chrome / Edge**

1. `pnpm build`，产物在 `.output/chrome-mv3`。
2. 打开 `chrome://extensions`（Edge 为 `edge://extensions`），开启开发者模式，选择“加载已解压的扩展程序”，指向该目录。
3. 打开任意 Vue 3 页面，按 F12 → 顶部出现 **Vue Inspector** 标签。

**Firefox**

1. `pnpm build:firefox`。
2. `about:debugging` → 临时载入附加组件 → 选择 `.output/firefox-mv3/manifest.json`（要求 Firefox 126+）。

## 开发

```bash
pnpm install
pnpm dev          # Chrome 开发模式（自动打开浏览器）
pnpm playground   # 本地 Vue 3 测试应用，http://localhost:5199
pnpm compile      # vue-tsc 类型检查
pnpm build        # Chrome MV3 构建
pnpm zip          # 生成可分发的 Chrome zip
```

`playground/` 是一个包含 Pinia、Vue Router、provide/inject、多层组件与 emit 的最小应用，用于端到端验证：组件树、状态写回、Store 编辑、路由跳转与拾取器。

## 快捷键

| 按键 | 作用 |
| --- | --- |
| `/` | 聚焦组件过滤框 |
| `↑` / `↓` | 移动选中节点 |
| `→` / `←` | 展开 / 折叠（或回到父节点） |
| `Enter` | 在页面中高亮选中组件 |
| `Ctrl+Shift+C` | 开启 / 关闭元素拾取 |
| `Esc` | 取消拾取 / 关闭弹窗 |

## 已知限制

- Vue 2 的组件顺序取自 `$children`，是挂载序而非渲染序，与真实渲染可能略有出入；Vue 2 下 Pinia 面板不可用。
- Events 面板从**面板打开后**开始记录组件 `emit`（插桩按需激活，与官方 DevTools 行为一致），打开前的历史事件不会补录。
- 生产构建没有 `__file`，文件路径显示为 `no source file`，其余功能不受影响。
- 元素 → 组件索引随组件树刷新重建；若组件在两次刷新之间刚挂载，拾取会退化为一次“根节点包含判断”的兜底扫描。
- Pinia 的 action 参数需要合法 JSON；暂不支持整段 store state 替换（可逐行编辑）。
- 组件 render 次数未统计，Overview 用直属子组件数与子树规模替代。

## 目录结构

```
entrypoints/          devtools / panel / popup / content / page-runtime / background
lib/page/             页面 MAIN world 运行时（tree、sections、dom、serialize、channel）
lib/panel/            面板与页面之间的 transport
composables/          面板状态（useInspector）
components/           Toolbar、组件树、Inspector、Pinia、Router、UI 原子组件
assets/app.css        设计令牌（浅色/深色）、字体、滚动条
playground/           本地验证应用
```