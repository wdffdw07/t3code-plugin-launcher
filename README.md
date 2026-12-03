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

如果 T3 Code 装在非默认路径，或想换端口，可在安装目录下新建 `t3-plugin-launcher.config.json`：

```json
{
  "exePath": "D:\\Apps\\t3code\\T3 Code (Beta).exe",
  "port": 9229
}
```

也支持环境变量 `T3_CODE_EXE` 和 `T3_PLUGIN_PORT`。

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
npm run check
```

## License

[MIT](./LICENSE)
