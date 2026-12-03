<p align="center">
  <img src="./assets/icon-preview.png" alt="T3 Code Plugin Launcher Icon" width="420" />
</p>

<h1 align="center">T3 Code Plugin Launcher</h1>

<p align="center">
  <strong>Non-invasive plugin launcher & manager for <a href="https://github.com/pingdotgg/t3code">T3 Code</a> — highlight-to-Side-Chat <code>Ask</code> button, math reading polish, and frosted vector launch overlay.</strong>
</p>

<p align="center">
  零侵入 T3 Code 桌面端 & Web 端轻量插件启动器 · 划词一键进 Side Chat · 雾化笔迹开屏蒙版 · 数学公式阅读增强
</p>

---

## Features / 核心特性

- **Zero-invasion architecture / 零侵入架构**：不修改 `T3 Code` 安装包或 `app.asar`，官方升级不失效；**零第三方 npm 依赖**（基于 Node 22+ 原生 `fetch` / `WebSocket` 与 Windows 自带 `.NET csc.exe`）。
- **Persistent reload-safe CDP host / 刷新不掉线**：`host/host.mjs --watch` 维持持久 CDP 会话，在 T3 Code 桌面端按 `Ctrl+R` 刷新后插件依然自动保留，同时具备单端口原子锁与目标身份校验，防止多开重复进程或误注入其他端口应用。
- **Native-integrated Plugin Manager / 原生风格插件管理器**：
  - 直接嵌入 T3 Code 左侧边栏底栏（`Settings` 旁）与右上角面板控制区，自动跟随亮/暗色与自定义主题；
  - 支持单插件**即时启用/停用**（免重启，状态持久化）以及 `plugins/*.js` 保存即**热重载（Hot Reload）**；快捷键 `Alt + P`。
- **3 Built-in Plugins / 开箱预装 3 款插件**：
  1. **`plugins/side-ask.js` — 划词侧边提问 (`Ask`)**：
     - 松开鼠标划选回复文字后，与原生 `Cite` 同步出现同款 glass 风格 **`Ask`** 按钮（也支持 `Alt + S`）；
     - **单击一次**直接展开/聚焦右侧原生 Side Chat 面板并填入选中引用（支持 `Shift + 点击` 强制新建侧边栏），**无需额外 API Key，完整继承主线程上下文，不污染主对话**；
     - 自动提取已渲染 KaTeX 公式的原始 LaTeX（`$...$` / `$$...$$`），不会复制出乱码重复文本。
  2. **`plugins/launch-overlay.js` — 开屏雾化蒙版动画**：
     - 直接蒙在 T3 Code 桌面窗口内的磨砂玻璃全屏启动动画：白色 `T3+` 矢量笔迹勾勒 → 陶瓷白填实 → 高光扫过，等待界面就绪后自动退雾淡出（随时可点击或按 `Esc` 跳过，自动遵循系统 `prefers-reduced-motion`；Web 端默认不抢占首屏，可在插件面板一键重播）。
  3. **`plugins/math-reading-polish.js` — 数学公式阅读增强**：
     - 优化宽块级 KaTeX 公式横向滚动与排版清晰度；**双击任意已渲染数学公式**即可一键复制原始 LaTeX 源码。

---

## Quick Start / 快速上手

### Prerequisites / 环境要求
- **Node.js >= 22**（使用内置 `WebSocket` 与 `fetch`，无需 `npm install`）
- **T3 Code Desktop** 或 **T3 Code Web UI**

### 1. Windows Desktop（推荐：开箱即用或一键编译 `T3 Plugin Launcher.exe`）

#### 方式 A：下载 Releases 便携包（免编译）
1. 前往本仓库 **Releases** 页面下载 `t3code-plugin-launcher-win-x64.zip`。
2. **解压整个压缩包到固定目录**（例如 `D:\Tools\t3code-plugin-launcher`，不要单独把 `T3 Plugin Launcher.exe` 拖出来）。
3. 在文件夹里右键 **`T3 Plugin Launcher.exe` → 显示更多选项 → 固定到任务栏**，以后直接点击启动即可（若原版 T3 仍在托盘运行，会弹出圆角提示卡片供一键重启切换）。

#### 方式 B：从源码一键编译
```powershell
git clone https://github.com/wdffdw07/t3code-plugin-launcher.git
cd t3code-plugin-launcher

# 编译原生无黑窗启动器（使用 Windows 内置 csc.exe，无需 Visual Studio / .NET SDK）
powershell -ExecutionPolicy Bypass -File .\launcher\build-launcher.ps1
```

> 自定义路径/端口（可选）：支持环境变量 `T3_CODE_EXE` / `T3_PLUGIN_PORT`，或在根目录创建 `t3-plugin-launcher.config.json`（相对路径相对于项目根目录解析，优先级：`CLI 参数 > 环境变量 > 配置文件 > 默认端口 9229`）：
> ```json
> {
>   "exePath": "D:\\Apps\\t3code\\T3 Code (Beta).exe",
>   "port": 9229
> }
> ```

### 2. macOS / Linux Desktop（通用 CLI）

> 注意：Electron 单实例模式不会给已打开的旧窗口补开调试端口，启动前请先**完全退出**原版 T3 Code（含菜单栏 / 系统托盘图标）。

```bash
# macOS：先启动带 CDP 端口的 T3 Code，再挂载宿主
open -a "T3 Code (Beta)" --args --remote-debugging-port=9229
npm start

# Linux（按实际安装命令替换，如 t3code / AppImage）
t3code --remote-debugging-port=9229 &
npm start
```

- 在前台运行 `npm start` 时按 `Ctrl + C` 可随时停止监听宿主；T3 Code 正常退出后宿主也会在几秒内自动退出。
- 如只需单次注入后立即退出，运行 `node host/host.mjs`（不带 `--watch`；注意单次模式下在应用内 `Ctrl+R` 刷新页面后需重新运行注入）。

### 3. Browser Web UI（Chrome / Edge 扩展或油猴脚本）

- **Chrome / Edge 扩展**：打开 `chrome://extensions`（或 `edge://extensions`）→ 开启「开发者模式」→「加载已解压的扩展程序」→ 选择本仓库的 `web/extension` 目录。
- **Tampermonkey / Violentmonkey**：新建脚本，粘入 `web/userscript/t3code-plugin-launcher.user.js` 保存即可。

> **说明**：
> - 默认匹配 `localhost`、`127.0.0.1`、`*.t3.gg`、`*.t3code.dev`、`*.ts.net`。如需用于自定义局域网/私有域名，请在 `web/extension/manifest.json`（遵循 [Chrome Match Patterns](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns) 语法）或油猴 `@match` 中添加该域名后重新加载。
> - 若通过非 `localhost` 的局域网地址访问，建议使用 **HTTPS**，否则浏览器可能限制 `navigator.clipboard.writeText`（影响双击复制公式源码和剪贴板回退）。
> - 修改 `plugins/*.js` 后运行 `npm run build:web` 即可同步刷新扩展与油猴脚本。

---

## Writing Your Own Plugin / 开发自定义插件

复制 `plugins/_template.js.disabled` 并在 `plugins/` 目录下改名为 `你的插件.js`（不以 `_` 开头即可自动识别；`--watch` 模式下保存后约 0.25 秒自动热重载进 T3 窗口）：

```js
(() => {
  "use strict";

  window.T3PM?.register({
    id: "my-plugin",
    name: "我的插件",
    version: "1.0.0",
    description: "一句话描述功能",
    file: "plugins/my-plugin.js",
    defaultEnabled: true,
    mount(ctx) {
      ctx.toast("插件已加载");
      // 返回清理函数，供关闭开关或热重载时自动卸载
      return () => {};
    },
  });
})();
```

---

## Project Structure / 目录结构

```text
t3code-plugin-launcher/
├── runtime/manager.js              # 原生嵌入 T3 UI 的插件管理器运行时
├── plugins/
│   ├── side-ask.js                 # 划词 Ask 按钮 -> 直达右侧 Side Chat
│   ├── launch-overlay.js           # 窗口内全屏雾化笔迹开屏蒙版
│   ├── math-reading-polish.js      # KaTeX 宽公式滚动 & 双击复制源码
│   └── _template.js.disabled       # 插件开发模板
├── host/host.mjs                   # 零依赖 Node 22+ 持久会话 CDP 注入与热重载宿主
├── launcher/
│   ├── Launcher.cs                 # Win32/WPF Per-Monitor HiDPI 静默启动器源码
│   ├── build-launcher.ps1          # 一键编译 T3 Plugin Launcher.exe
│   ├── start.ps1                   # PowerShell CLI 启动脚本
│   └── create-shortcut.ps1         # 创建桌面快捷方式
├── web/
│   ├── extension/                  # Chrome / Edge Manifest V3 扩展
│   └── userscript/                 # Tampermonkey 油猴脚本
├── assets/                         # 无边框白色 T3+ 图标 (PNG / ICO)
├── demo/launch-animations-demo.html # 4 套开屏蒙版动画交互式演示页
└── scripts/
    ├── build-web.mjs               # 同步打包 Web 扩展与油猴脚本
    └── check.mjs                   # 语法 / Chrome 匹配规则 / 打包完整性校验
```

## License

[MIT](./LICENSE)
