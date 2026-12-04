<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/icon.png" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/icon-light.png" />
    <img src="./assets/icon.png" alt="T3 Code Plugin Launcher" width="112" />
  </picture>
</p>

<h1 align="center">T3 Code Plugin Launcher</h1>

<p align="center">
  给 <a href="https://github.com/pingdotgg/t3code">T3 Code</a> 用的轻量插件启动器：不改原版安装包，支持一键安装与彻底卸载。
</p>

---

## 功能简介

1. **划词一键追问（`Ask`）**
   - 在回复里选中任意文字，旁边会出现 **`Ask`** 按钮（快捷键 `Alt + S`）。
   - 点一下直接带入右侧 **Side Chat** 继续追问，不打断主对话；按住 `Shift` 点击可新建侧边栏。
   - 选中包含数学公式的段落时，会自动还原成干净的公式文本，不会乱码。
2. **启动开屏动画**
   - 打开 T3 Code 桌面端时播放一层磨砂 `T3+` 启动动画，界面就绪后自动淡出（随时可点击或按 `Esc` 跳过）。
3. **内置插件管理面板（`Alt + P`）**
   - 直接嵌在 T3 Code 左侧栏底部和右上角，随时开关单个插件，不用重启。
   - 自己写的插件放进 `plugins/` 目录，保存后自动生效。
4. **Markdown 浏览器网页预览（`Alt + M`）**
   - 在文件树、Diff 文件列表或标题栏、聊天中的 Markdown 文件链接上右键，选择「在浏览器中打开网页预览」。按住 `Shift` 右键可直接打开 T3 Code 原版菜单。
   - 文件预览面板打开 Markdown 后，点击顶栏地球图标，或按 `Alt + M`，即可在系统默认浏览器中打开网页预览。
   - 支持目录、亮暗主题、源文切换、打印或保存 PDF、YAML 元数据、GFM 表格与任务列表、GitHub Alerts、相对图片灯箱和相对 Markdown 跳转。保存后，处于前台的预览约一秒内刷新并保留滚动位置。
   - 基础预览可离线使用。代码高亮、KaTeX 和 Mermaid 按需加载，可在 `preview/vendor/` 配置离线资源。纯 Web 模式可以从当前已渲染的文件预览打开静态副本。

---

## 安装与使用

### Windows 桌面端（最推荐，无需装 Node.js）

1. 去 **[Releases](https://github.com/wdffdw07/t3code-plugin-launcher/releases/latest)** 下载 **`T3-Plugin-Launcher-Setup.exe`**。
2. 双击安装（自动找到本地 T3 Code，免管理员权限，也不用装 Node.js）。
3. 右键桌面或开始菜单里的 **`T3 Plugin Launcher` → 固定到任务栏**，以后直接从这里启动 T3 Code 即可。

> - 想卸载时，直接在 Windows **设置 → 应用** 里卸载即可，完全不影响原版 T3 Code 和聊天记录。
> - 覆盖升级会自动保留你自己放在 `plugins/` 里的自定义插件。
> - 如果不想安装，也可以下载 Releases 里的便携压缩包 `t3code-plugin-launcher-win-x64.zip`，完整解压后直接双击 `T3 Plugin Launcher.exe`。

### macOS / Linux 桌面端（需要 Node.js >= 22）

先完全退出原版 T3 Code，再执行：

```bash
# macOS
open -a "T3 Code (Beta)" --args --remote-debugging-port=9229
npm start

# Linux（按实际安装命令替换）
t3code --remote-debugging-port=9229 &
npm start
```

### 浏览器 Web 版

- **Chrome / Edge 扩展**：打开 `chrome://extensions`（或 `edge://extensions`）→ 开启「开发者模式」→「加载已解压的扩展程序」→ 选择 `web/extension` 目录。
- **油猴脚本**：在 Tampermonkey / Violentmonkey 中新建脚本，粘贴 `web/userscript/t3code-plugin-launcher.user.js` 保存即可。

---

## 自定义设置（可选）

如需指定端口，可在安装目录下新建 `t3-plugin-launcher.config.json`：

```json
{
  "port": 9229,
  "previewPort": 0
}
```

如果 T3 Code 装在非默认位置，可在同一文件中添加 `exePath`，或设置环境变量 `T3_CODE_EXE`。CDP 端口也可用 `T3_PLUGIN_PORT` 指定。Markdown 预览服务仅监听 `127.0.0.1`，默认由系统分配空闲端口。可用 `previewPort` 或优先级更高的 `T3_PREVIEW_PORT` 指定端口。

离线增强资源分别放在 `preview/vendor/highlight/`（`highlight.min.js` 和 `styles/` 下的 GitHub 主题）、`preview/vendor/katex/`（KaTeX JS、CSS 和 `fonts/`）和 `preview/vendor/mermaid/`（`mermaid.min.js`）。预览会依次尝试本地资源、jsDelivr 和 unpkg，并对全部远程脚本与样式执行严格 SHA-384 完整性校验。

---

## 自己写插件

复制 `plugins/_template.js.disabled`，在 `plugins/` 目录下改名为 `my-plugin.js`（不以 `_` 开头即可）保存即可自动加载：

```js
(() => {
  "use strict";

  window.T3PM?.register({
    id: "my-plugin",
    name: "我的插件",
    version: "1.0.0",
    description: "一句话说明用途",
    file: "plugins/my-plugin.js",
    defaultEnabled: true,
    mount(ctx) {
      ctx.toast("插件已加载");
      return () => {};
    },
  });
})();
```

---

## 从源码编译（开发者）

```powershell
# 编译 Windows 单文件安装器 dist\T3-Plugin-Launcher-Setup.exe（使用系统自带 csc.exe）
powershell -ExecutionPolicy Bypass -File .\installer\build-installer.ps1

# 同步打包 Web 扩展与油猴脚本 / 运行检查
npm run build:web
npm run build:launcher
npm run check
npm run test:md
node scripts/smoke-native-host.mjs
```

## License

[MIT](./LICENSE)
