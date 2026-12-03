// ==UserScript==
// @name         T3 Code Plugin Launcher
// @namespace    https://github.com/wdffdw07/t3code-plugin-launcher
// @version      1.0.0
// @description  Non-invasive plugin manager for T3 Code: highlight-to-Side-Chat Ask button, math reading polish, and frosted vector launch overlay.
// @match        http://localhost:*/*
// @match        http://127.0.0.1:*/*
// @match        https://localhost:*/*
// @match        https://127.0.0.1:*/*
// @match        https://*.t3.gg/*
// @match        https://*.t3code.dev/*
// @match        https://*.ts.net/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
  "use strict";
  function looksLikeT3Code() {
    if (
      document.querySelector(
        '[data-chat-composer-form], [data-workspace-area="conversation"], [data-right-panel-surface-content]'
      )
    ) {
      return true;
    }
    return Boolean(
      document.querySelector('[data-slot="sidebar"]') &&
        document.querySelector('[data-chat-header], .messages-timeline-scroll, [data-settings-page-scroll]')
    );
  }
  function boot() {
    if (window.__t3CodePlusWebBooted) return;
    window.__t3CodePlusWebBooted = true;
    window.__t3CodePlusMode = "web";
    /* === T3 Code Plugin Launcher Runtime === */
    (() => {
      "use strict";
    
      const VERSION = "1.2.0";
      const STORAGE_KEY = "t3pm:enabled-map:v1";
      const ROOT_ID = "t3pm-root";
      const STYLE_ID = "t3pm-styles";
      const SIDEBAR_ITEM_ATTR = "data-t3pm-sidebar-entry";
      const HEADER_BTN_ATTR = "data-t3pm-header-entry";
    
      if (window.T3PM && typeof window.T3PM._teardown === "function") {
        try {
          window.T3PM._teardown();
        } catch {
          // ignore teardown errors
        }
      }
    
      const PUZZLE_SVG = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4 shrink-0">
          <path d="M19.439 7.85c-.049.322.059.648.289.878l1.568 1.568c.47.47.706 1.087.706 1.704s-.235 1.233-.706 1.704l-1.611 1.611a.98.98 0 0 1-.837.276c-.47-.07-.802-.48-.968-.925a2.501 2.501 0 1 0-3.214 3.214c.446.166.855.497.925.968a.979.979 0 0 1-.276.837l-1.61 1.61a2.404 2.404 0 0 1-1.705.707 2.402 2.402 0 0 1-1.704-.706l-1.568-1.568a1.026 1.026 0 0 0-.877-.29c-.493.074-.84.504-1.02.968a2.5 2.5 0 1 1-3.237-3.237c.464-.18.894-.527.967-1.02a1.026 1.026 0 0 0-.289-.877l-1.568-1.568A2.402 2.402 0 0 1 1.998 12c0-.617.236-1.234.706-1.704L4.23 8.77c.24-.24.581-.353.917-.303.515.077.877.528 1.073 1.01a2.5 2.5 0 1 0 3.259-3.259c-.482-.196-.933-.558-1.01-1.073-.05-.336.062-.676.303-.917l1.525-1.525A2.402 2.402 0 0 1 12 1.998c.617 0 1.234.236 1.704.706l1.568 1.568c.23.23.556.338.877.29.493-.074.84-.504 1.02-.968a2.5 2.5 0 1 1 3.237 3.237c-.464.18-.894.527-.967 1.02Z"/>
        </svg>
      `;
    
      // Styled strictly with T3 Code's native theme tokens (--popover, --card, --border, --accent, --muted, --radius).
      const STYLES = `
    #${ROOT_ID} {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 2147482500;
      font-family: var(--font-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
    }
    #${ROOT_ID} * { box-sizing: border-box; }
    
    [${SIDEBAR_ITEM_ATTR}="true"] {
      list-style: none;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
    }
    
    .t3pm-sidebar-btn-fallback {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      border: none;
      border-radius: var(--radius, 6px);
      background: transparent;
      color: var(--sidebar-muted-foreground, var(--muted-foreground, currentColor));
      cursor: pointer;
      transition: background-color 0.12s ease, color 0.12s ease;
      -webkit-app-region: no-drag;
    }
    .t3pm-sidebar-btn-fallback:hover {
      background: var(--sidebar-row-hover, var(--accent, rgba(128, 128, 128, 0.14)));
      color: var(--sidebar-foreground, var(--foreground, currentColor));
    }
    
    .t3pm-header-btn-fallback {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      border: none;
      border-radius: var(--radius, 6px);
      background: transparent;
      color: var(--muted-foreground, currentColor);
      cursor: pointer;
      flex-shrink: 0;
      transition: background-color 0.12s ease, color 0.12s ease;
      -webkit-app-region: no-drag;
    }
    .t3pm-header-btn-fallback:hover {
      background: var(--accent, rgba(128, 128, 128, 0.14));
      color: var(--foreground, currentColor);
    }
    
    .t3pm-fab {
      position: fixed;
      left: 14px;
      bottom: 14px;
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 28px;
      padding: 0 10px;
      border-radius: 9999px;
      border: 1px solid color-mix(in srgb, var(--border, rgba(128, 128, 128, 0.35)) 70%, transparent);
      background: color-mix(in srgb, var(--popover, var(--card, #1c1d21)) 88%, transparent);
      color: var(--foreground, #f2f3f5);
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
      backdrop-filter: blur(12px);
      user-select: none;
    }
    
    .t3pm-backdrop {
      position: fixed;
      inset: 0;
      pointer-events: auto;
      background: rgba(0, 0, 0, 0.32);
      backdrop-filter: blur(2px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      animation: t3pm-fade 0.12s ease-out;
    }
    @keyframes t3pm-fade {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    
    .t3pm-panel {
      width: min(480px, 100%);
      max-height: min(600px, calc(100vh - 40px));
      display: flex;
      flex-direction: column;
      border-radius: calc(var(--radius, 10px) + 4px);
      border: 1px solid var(--border, rgba(128, 128, 128, 0.28));
      background: var(--popover, var(--card, #18191d));
      color: var(--popover-foreground, var(--foreground, #f2f3f5));
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.28);
      overflow: hidden;
    }
    
    .t3pm-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 14px 16px 12px;
      border-bottom: 1px solid color-mix(in srgb, var(--border, rgba(128, 128, 128, 0.25)) 70%, transparent);
    }
    .t3pm-header-left { display: flex; align-items: center; gap: 8px; }
    .t3pm-header-left svg { color: var(--muted-foreground, currentColor); }
    .t3pm-title { font-size: 14px; font-weight: 600; letter-spacing: -0.01em; }
    .t3pm-badge {
      font-size: 11px;
      font-weight: 500;
      padding: 1px 7px;
      border-radius: 9999px;
      background: var(--secondary, rgba(128, 128, 128, 0.14));
      color: var(--muted-foreground, inherit);
    }
    .t3pm-close {
      width: 26px;
      height: 26px;
      border: none;
      border-radius: var(--radius, 6px);
      background: transparent;
      color: var(--muted-foreground, currentColor);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background-color 0.12s ease, color 0.12s ease;
    }
    .t3pm-close:hover {
      background: var(--accent, rgba(128, 128, 128, 0.14));
      color: var(--foreground, currentColor);
    }
    
    .t3pm-list {
      flex: 1;
      overflow-y: auto;
      padding: 12px 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    
    .t3pm-card {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      padding: 11px 12px;
      border-radius: var(--radius, 8px);
      border: 1px solid color-mix(in srgb, var(--border, rgba(128, 128, 128, 0.25)) 75%, transparent);
      background: color-mix(in srgb, var(--secondary, rgba(128, 128, 128, 0.08)) 55%, transparent);
    }
    .t3pm-card-main { min-width: 0; flex: 1; }
    .t3pm-card-head { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
    .t3pm-card-name { font-size: 13px; font-weight: 500; color: var(--foreground, inherit); }
    .t3pm-card-ver { font-size: 11px; color: var(--muted-foreground, inherit); }
    .t3pm-card-desc {
      margin-top: 3px;
      font-size: 12px;
      line-height: 1.45;
      color: var(--muted-foreground, inherit);
    }
    .t3pm-card-meta {
      margin-top: 5px;
      font-size: 11px;
      font-family: var(--font-mono, ui-monospace, SFMono-Regular, Consolas, monospace);
      color: var(--muted-foreground, inherit);
      opacity: 0.78;
    }
    .t3pm-card-actions {
      margin-top: 7px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .t3pm-card-action-btn {
      height: 24px;
      padding: 0 9px;
      border-radius: calc(var(--radius, 8px) - 2px);
      border: 1px solid var(--border, rgba(128, 128, 128, 0.28));
      background: transparent;
      color: var(--foreground, inherit);
      font-size: 11.5px;
      cursor: pointer;
      transition: background-color 0.12s ease;
    }
    .t3pm-card-action-btn:hover {
      background: var(--accent, rgba(128, 128, 128, 0.16));
    }
    .t3pm-card-err {
      margin-top: 5px;
      font-size: 11.5px;
      color: var(--destructive, #ef4444);
    }
    
    .t3pm-switch {
      position: relative;
      width: 34px;
      height: 20px;
      margin-top: 1px;
      border-radius: 9999px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.35));
      background: var(--input, var(--muted, rgba(128, 128, 128, 0.25)));
      cursor: pointer;
      flex-shrink: 0;
      transition: background-color 0.14s ease, border-color 0.14s ease;
      padding: 0;
    }
    .t3pm-switch[aria-checked="true"] {
      background: var(--primary, var(--foreground, #18181b));
      border-color: transparent;
    }
    .t3pm-switch-thumb {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: var(--background, #ffffff);
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
      transition: transform 0.14s ease;
    }
    .t3pm-switch[aria-checked="true"] .t3pm-switch-thumb {
      transform: translateX(14px);
      background: var(--primary-foreground, #ffffff);
    }
    
    .t3pm-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 16px;
      border-top: 1px solid color-mix(in srgb, var(--border, rgba(128, 128, 128, 0.25)) 70%, transparent);
      font-size: 11.5px;
      color: var(--muted-foreground, inherit);
    }
    .t3pm-footer code {
      font-family: var(--font-mono, ui-monospace, SFMono-Regular, Consolas, monospace);
      padding: 1px 5px;
      border-radius: 4px;
      background: var(--secondary, rgba(128, 128, 128, 0.14));
    }
    
    .t3pm-empty {
      text-align: center;
      padding: 28px 12px;
      font-size: 13px;
      color: var(--muted-foreground, inherit);
    }
    
    .t3pm-toast {
      position: fixed;
      right: 16px;
      bottom: 16px;
      pointer-events: auto;
      max-width: 340px;
      padding: 8px 12px;
      border-radius: var(--radius, 8px);
      border: 1px solid var(--border, rgba(128, 128, 128, 0.28));
      background: var(--popover, var(--card, #1c1d21));
      color: var(--popover-foreground, var(--foreground, #f2f3f5));
      font-size: 12px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
    }
    `;
    
      function loadEnabledMap() {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (!raw) return {};
          const parsed = JSON.parse(raw);
          return parsed && typeof parsed === "object" ? parsed : {};
        } catch {
          return {};
        }
      }
    
      function saveEnabledMap(map) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
        } catch {
          // ignore
        }
      }
    
      function ensureRoot() {
        if (!document.getElementById(STYLE_ID)) {
          const style = document.createElement("style");
          style.id = STYLE_ID;
          style.textContent = STYLES;
          (document.head || document.documentElement).appendChild(style);
        }
        let root = document.getElementById(ROOT_ID);
        if (!root) {
          root = document.createElement("div");
          root.id = ROOT_ID;
          document.body.appendChild(root);
        }
        return root;
      }
    
      const registry = new Map();
      const enabledMap = loadEnabledMap();
      let fabEl = null;
      let backdropEl = null;
      let toastEl = null;
      let toastTimer = null;
      let domObserver = null;
      let syncRafId = 0;
      let pendingReadyListener = null;
    
      function showToast(message, durationMs = 2600) {
        const root = ensureRoot();
        if (toastEl) toastEl.remove();
        if (toastTimer) clearTimeout(toastTimer);
        toastEl = document.createElement("div");
        toastEl.className = "t3pm-toast";
        toastEl.textContent = message;
        root.appendChild(toastEl);
        toastTimer = setTimeout(() => {
          toastEl?.remove();
          toastEl = null;
        }, durationMs);
      }
    
      function isEnabled(entry) {
        if (Object.prototype.hasOwnProperty.call(enabledMap, entry.id)) {
          return Boolean(enabledMap[entry.id]);
        }
        return entry.defaultEnabled !== false;
      }
    
      function getCounts() {
        const total = registry.size;
        let active = 0;
        for (const entry of registry.values()) {
          if (entry.mounted) active += 1;
        }
        return { active, total };
      }
    
      function mountPlugin(entry) {
        if (entry.mounted) return;
        entry.error = null;
        try {
          const cleanup = entry.mount({
            toast: showToast,
            managerVersion: VERSION,
            closeManagerPanel: closePanel,
          });
          entry.cleanup = typeof cleanup === "function" ? cleanup : null;
          entry.mounted = true;
        } catch (err) {
          entry.error = err?.message || String(err);
          entry.mounted = false;
          console.error(`[T3PM] 插件 ${entry.id} 启动失败:`, err);
        }
      }
    
      function unmountPlugin(entry) {
        if (!entry.mounted) return;
        try {
          if (typeof entry.cleanup === "function") entry.cleanup();
          if (typeof entry.unmount === "function") entry.unmount();
        } catch (err) {
          console.error(`[T3PM] 插件 ${entry.id} 卸载失败:`, err);
        } finally {
          entry.cleanup = null;
          entry.mounted = false;
        }
      }
    
      function findSidebarUtilityMenu() {
        const footer = document.querySelector('[data-slot="sidebar-footer"]');
        if (footer) {
          const menu = footer.querySelector('[data-slot="sidebar-menu"], ul');
          if (menu) return menu;
        }
        const sidebar = document.querySelector('[data-slot="sidebar"], [data-slot="sidebar-inner"]');
        if (sidebar) {
          const settingsBtn = sidebar.querySelector(
            'button[aria-label="Settings"], button[aria-label="设置"], button:has(svg.lucide-settings)'
          );
          const list = settingsBtn?.closest('ul, [data-slot="sidebar-menu"]');
          if (list) return list;
        }
        return null;
      }
    
      function findPanelControlsMount() {
        return document.querySelector("[data-panel-layout-controls]");
      }
    
      function updateNativeButtons() {
        const { active, total } = getCounts();
        const tooltip = `插件 (${active}/${total}) · Alt+P`;
    
        // 1. Mount into Sidebar footer utility bar — cloning the native Settings button's exact className!
        let hasSidebarMount = false;
        const sidebarMenu = findSidebarUtilityMenu();
        if (sidebarMenu) {
          hasSidebarMount = true;
          const peerBtn = sidebarMenu.querySelector("button:not([data-t3pm-btn])");
          let li = sidebarMenu.querySelector(`[${SIDEBAR_ITEM_ATTR}="true"]`);
          if (!li) {
            li = document.createElement("li");
            li.setAttribute(SIDEBAR_ITEM_ATTR, "true");
            if (peerBtn?.closest("li")?.className) {
              li.className = peerBtn.closest("li").className;
            }
            const btn = document.createElement("button");
            btn.type = "button";
            btn.setAttribute("data-t3pm-btn", "sidebar");
            btn.setAttribute("aria-label", "插件");
            btn.className = peerBtn?.className || "t3pm-sidebar-btn-fallback";
            btn.innerHTML = PUZZLE_SVG;
            btn.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              openPanel();
            });
            li.appendChild(btn);
            sidebarMenu.appendChild(li);
          } else if (peerBtn?.className) {
            const btn = li.querySelector("button");
            if (btn && btn.className !== peerBtn.className) {
              btn.className = peerBtn.className;
            }
          }
          const btn = li.querySelector("button");
          if (btn) btn.title = tooltip;
        }
    
        // 2. Mount into top-right [data-panel-layout-controls] — cloning the native ghost Toggle button's exact className!
        let hasHeaderMount = false;
        const panelControls = findPanelControlsMount();
        if (panelControls) {
          hasHeaderMount = true;
          const peerBtn = panelControls.querySelector("button:not([data-t3pm-btn])");
          let btn = panelControls.querySelector(`[${HEADER_BTN_ATTR}="true"]`);
          if (!btn) {
            btn = document.createElement("button");
            btn.type = "button";
            btn.setAttribute(HEADER_BTN_ATTR, "true");
            btn.setAttribute("data-t3pm-btn", "header");
            btn.setAttribute("aria-label", "插件");
            btn.className = peerBtn?.className || "t3pm-header-btn-fallback";
            btn.innerHTML = PUZZLE_SVG;
            btn.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              openPanel();
            });
            panelControls.insertBefore(btn, panelControls.firstChild);
          } else if (peerBtn?.className && btn.className !== peerBtn.className) {
            btn.className = peerBtn.className;
          }
          btn.title = tooltip;
        }
    
        // 3. Fallback floating pill ONLY if neither native mount point exists.
        if (hasSidebarMount || hasHeaderMount) {
          if (fabEl) {
            fabEl.remove();
            fabEl = null;
          }
        } else {
          const root = ensureRoot();
          if (!fabEl) {
            fabEl = document.createElement("button");
            fabEl.type = "button";
            fabEl.className = "t3pm-fab";
            fabEl.innerHTML = `${PUZZLE_SVG}<span class="t3pm-fab-text"></span>`;
            fabEl.addEventListener("click", openPanel);
            root.appendChild(fabEl);
          }
          fabEl.title = tooltip;
          const textEl = fabEl.querySelector(".t3pm-fab-text");
          if (textEl) textEl.textContent = `插件 ${active}/${total}`;
        }
      }
    
      function scheduleNativeSync() {
        if (syncRafId) return;
        syncRafId = requestAnimationFrame(() => {
          syncRafId = 0;
          ensureRoot();
          updateNativeButtons();
        });
      }
    
      function renderPanel() {
        if (!backdropEl) return;
        const listEl = backdropEl.querySelector(".t3pm-list");
        const badgeEl = backdropEl.querySelector(".t3pm-badge");
        if (!listEl || !badgeEl) return;
    
        const entries = Array.from(registry.values());
        const { active, total } = getCounts();
        badgeEl.textContent = `${active} / ${total}`;
    
        listEl.innerHTML = "";
        if (entries.length === 0) {
          const empty = document.createElement("div");
          empty.className = "t3pm-empty";
          empty.textContent = "plugins/ 目录下还没有检测到插件。";
          listEl.appendChild(empty);
          return;
        }
    
        for (const entry of entries) {
          const card = document.createElement("div");
          card.className = "t3pm-card";
    
          const main = document.createElement("div");
          main.className = "t3pm-card-main";
    
          const head = document.createElement("div");
          head.className = "t3pm-card-head";
          const name = document.createElement("span");
          name.className = "t3pm-card-name";
          name.textContent = entry.name || entry.id;
          head.appendChild(name);
    
          if (entry.version) {
            const ver = document.createElement("span");
            ver.className = "t3pm-card-ver";
            ver.textContent = `v${entry.version}`;
            head.appendChild(ver);
          }
          main.appendChild(head);
    
          if (entry.description) {
            const desc = document.createElement("div");
            desc.className = "t3pm-card-desc";
            desc.textContent = entry.description;
            main.appendChild(desc);
          }
    
          if (entry.file || entry.shortcut) {
            const meta = document.createElement("div");
            meta.className = "t3pm-card-meta";
            const parts = [];
            if (entry.file) parts.push(entry.file);
            if (entry.shortcut) parts.push(entry.shortcut);
            meta.textContent = parts.join(" · ");
            main.appendChild(meta);
          }
    
          if (entry.mounted && Array.isArray(entry.actions) && entry.actions.length > 0) {
            const actionsWrap = document.createElement("div");
            actionsWrap.className = "t3pm-card-actions";
            for (const act of entry.actions) {
              const btn = document.createElement("button");
              btn.type = "button";
              btn.className = "t3pm-card-action-btn";
              btn.textContent = act.label;
              btn.addEventListener("click", () => {
                closePanel();
                act.onClick?.();
              });
              actionsWrap.appendChild(btn);
            }
            main.appendChild(actionsWrap);
          }
    
          if (entry.error) {
            const errEl = document.createElement("div");
            errEl.className = "t3pm-card-err";
            errEl.textContent = `加载出错: ${entry.error}`;
            main.appendChild(errEl);
          }
    
          const sw = document.createElement("button");
          sw.type = "button";
          sw.className = "t3pm-switch";
          sw.setAttribute("role", "switch");
          sw.setAttribute("aria-label", `切换 ${entry.name || entry.id}`);
          sw.setAttribute("aria-checked", String(isEnabled(entry)));
          sw.innerHTML = `<span class="t3pm-switch-thumb"></span>`;
          sw.addEventListener("click", () => {
            const next = !isEnabled(entry);
            enabledMap[entry.id] = next;
            saveEnabledMap(enabledMap);
            if (next) mountPlugin(entry);
            else unmountPlugin(entry);
            updateNativeButtons();
            renderPanel();
            showToast(`${entry.name || entry.id} 已${next ? "启用" : "停用"}`);
          });
    
          card.appendChild(main);
          card.appendChild(sw);
          listEl.appendChild(card);
        }
      }
    
      function closePanel() {
        if (backdropEl) {
          backdropEl.remove();
          backdropEl = null;
        }
      }
    
      function openPanel() {
        if (backdropEl) {
          closePanel();
          return;
        }
        const root = ensureRoot();
        backdropEl = document.createElement("div");
        backdropEl.className = "t3pm-backdrop";
        backdropEl.innerHTML = `
          <div class="t3pm-panel" role="dialog" aria-label="插件">
            <div class="t3pm-header">
              <div class="t3pm-header-left">
                ${PUZZLE_SVG}
                <span class="t3pm-title">插件</span>
                <span class="t3pm-badge"></span>
              </div>
              <button type="button" class="t3pm-close" aria-label="关闭" title="关闭 (Esc)">✕</button>
            </div>
            <div class="t3pm-list"></div>
            <div class="t3pm-footer">
              <span>往 <code>plugins/</code> 放入 .js 自动热加载</span>
              <span>T3PM v${VERSION}</span>
            </div>
          </div>
        `;
    
        backdropEl.addEventListener("click", (e) => {
          if (e.target === backdropEl) closePanel();
        });
        backdropEl.querySelector(".t3pm-close").addEventListener("click", closePanel);
    
        root.appendChild(backdropEl);
        renderPanel();
      }
    
      const onGlobalKeyDown = (e) => {
        if (e.key === "Escape" && backdropEl) {
          e.preventDefault();
          e.stopPropagation();
          closePanel();
          return;
        }
        if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "p") {
          e.preventDefault();
          e.stopPropagation();
          openPanel();
        }
      };
    
      document.addEventListener("keydown", onGlobalKeyDown, true);
    
      function startObserver() {
        ensureRoot();
        updateNativeButtons();
        if (domObserver) domObserver.disconnect();
        domObserver = new MutationObserver(() => {
          const hasSidebar = Boolean(document.querySelector(`[${SIDEBAR_ITEM_ATTR}="true"]`));
          const hasHeader = Boolean(document.querySelector(`[${HEADER_BTN_ATTR}="true"]`));
          if (
            (!hasSidebar && findSidebarUtilityMenu()) ||
            (!hasHeader && findPanelControlsMount())
          ) {
            scheduleNativeSync();
          }
        });
        domObserver.observe(document.body, { childList: true, subtree: true });
      }
    
      window.T3PM = {
        version: VERSION,
        toast: showToast,
        openPanel,
        closePanel,
        register(pluginDef) {
          if (!pluginDef || !pluginDef.id || typeof pluginDef.mount !== "function") {
            throw new Error("Invalid plugin definition: requires id and mount()");
          }
          const existing = registry.get(pluginDef.id);
          if (existing) unmountPlugin(existing);
    
          const entry = {
            ...pluginDef,
            mounted: false,
            cleanup: null,
            error: null,
          };
          registry.set(entry.id, entry);
    
          if (isEnabled(entry)) {
            mountPlugin(entry);
          }
          updateNativeButtons();
          if (backdropEl) renderPanel();
        },
        list() {
          return Array.from(registry.values()).map((e) => ({
            id: e.id,
            name: e.name,
            version: e.version,
            enabled: isEnabled(e),
            mounted: e.mounted,
            error: e.error,
          }));
        },
        _teardown() {
          if (pendingReadyListener) {
            document.removeEventListener("DOMContentLoaded", pendingReadyListener);
            pendingReadyListener = null;
          }
          if (syncRafId) {
            cancelAnimationFrame(syncRafId);
            syncRafId = 0;
          }
          document.removeEventListener("keydown", onGlobalKeyDown, true);
          if (domObserver) {
            domObserver.disconnect();
            domObserver = null;
          }
          for (const entry of registry.values()) {
            unmountPlugin(entry);
          }
          registry.clear();
          closePanel();
          document.querySelectorAll(`[${SIDEBAR_ITEM_ATTR}="true"]`).forEach((el) => el.remove());
          document.querySelectorAll(`[${HEADER_BTN_ATTR}="true"]`).forEach((el) => el.remove());
          fabEl?.remove();
          fabEl = null;
          toastEl?.remove();
          toastEl = null;
          document.getElementById(ROOT_ID)?.remove();
          document.getElementById(STYLE_ID)?.remove();
        },
      };
    
      if (document.readyState === "loading") {
        pendingReadyListener = () => {
          pendingReadyListener = null;
          startObserver();
        };
        document.addEventListener("DOMContentLoaded", pendingReadyListener, { once: true });
      } else {
        startObserver();
      }
    
      console.info(`[T3 Plugin Manager v${VERSION}] ready.`);
    })();
    
    
    /* === Plugin: launch-overlay.js === */
    try {
    (() => {
      "use strict";
    
      const OVERLAY_ID = "t3pm-launch-overlay";
      const STYLE_ID = "t3pm-launch-overlay-style";
    
      // Exact clean geometric paths matching the borderless white T3+ icon.
      const PATH_T =
        "M 42,144 L 352,144 Q 360,144 360,152 L 360,194 Q 360,202 352,202 L 172,202 L 172,402 Q 172,410 164,410 L 122,410 Q 114,410 114,402 L 114,202 L 42,202 Q 34,202 34,194 L 34,152 Q 34,144 42,144 Z";
      const PATH_3 =
        "M 204,218 L 342,218 C 386,218 408,240 408,268 C 408,290 394,304 374,312 C 398,320 412,338 412,364 C 412,396 386,410 342,410 L 204,410 Q 196,410 196,402 L 196,364 Q 196,356 204,356 L 332,356 C 346,356 352,350 352,340 C 352,330 346,324 332,324 L 244,324 Q 236,324 236,316 L 236,286 Q 236,278 244,278 L 330,278 C 342,278 348,272 348,264 C 348,256 342,250 330,250 L 204,250 Q 196,250 196,242 L 196,226 Q 196,218 204,218 Z";
      const PATH_PLUS =
        "M 412,92 L 438,92 Q 444,92 444,98 L 444,126 L 472,126 Q 478,126 478,132 L 478,158 Q 478,164 472,164 L 444,164 L 444,192 Q 444,198 438,198 L 412,198 Q 406,198 406,192 L 406,164 L 378,164 Q 372,164 372,158 L 372,132 Q 372,126 378,126 L 406,126 L 406,98 Q 406,92 412,92 Z";
    
      const STYLES = `
    #${OVERLAY_ID} {
      position: fixed;
      inset: 0;
      z-index: 2147483640;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      user-select: none;
      background: rgba(10, 11, 15, 0.80);
      backdrop-filter: blur(22px);
      -webkit-backdrop-filter: blur(22px);
      opacity: 1;
      transition:
        opacity 0.58s cubic-bezier(0.16, 1, 0.3, 1),
        backdrop-filter 0.58s cubic-bezier(0.16, 1, 0.3, 1),
        -webkit-backdrop-filter 0.58s cubic-bezier(0.16, 1, 0.3, 1);
    }
    
    :root:not(.dark) #${OVERLAY_ID} {
      background: rgba(245, 247, 251, 0.82);
    }
    
    #${OVERLAY_ID}.t3lo-leaving {
      opacity: 0;
      backdrop-filter: blur(0px);
      -webkit-backdrop-filter: blur(0px);
      pointer-events: none;
    }
    
    .t3lo-center {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      transition:
        transform 0.54s cubic-bezier(0.16, 1, 0.3, 1),
        opacity 0.42s ease;
    }
    
    #${OVERLAY_ID}.t3lo-leaving .t3lo-center {
      transform: scale(1.06);
      opacity: 0;
    }
    
    .t3lo-svg {
      width: 96px;
      height: 96px;
      overflow: visible;
      filter: drop-shadow(0 12px 30px rgba(0, 0, 0, 0.32));
    }
    
    :root:not(.dark) .t3lo-svg {
      filter: drop-shadow(0 10px 24px rgba(15, 23, 42, 0.14));
    }
    
    .t3lo-stroke {
      fill: transparent;
      stroke: rgba(255, 255, 255, 0.96);
      stroke-width: 10;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-dasharray: 1200;
      stroke-dashoffset: 1080;
      animation: t3lo-draw 0.84s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    
    :root:not(.dark) .t3lo-stroke {
      stroke: rgba(24, 28, 38, 0.88);
    }
    
    .t3lo-stroke.s2 { animation-delay: 0.12s; }
    .t3lo-stroke.s3 { animation-delay: 0.28s; stroke: rgba(203, 213, 225, 0.92); }
    :root:not(.dark) .t3lo-stroke.s3 { stroke: rgba(71, 85, 105, 0.85); }
    
    @keyframes t3lo-draw {
      to { stroke-dashoffset: 0; }
    }
    
    .t3lo-fill {
      opacity: 0;
      animation: t3lo-fill-in 0.52s cubic-bezier(0.16, 1, 0.3, 1) 0.50s forwards;
    }
    
    @keyframes t3lo-fill-in {
      to { opacity: 1; }
    }
    
    .t3lo-sheen {
      opacity: 0;
      animation: t3lo-sheen-sweep 0.72s cubic-bezier(0.25, 0.1, 0.25, 1) 0.92s forwards;
    }
    
    @keyframes t3lo-sheen-sweep {
      0% { opacity: 0; transform: translateX(-260px); }
      30% { opacity: 0.9; }
      100% { opacity: 0; transform: translateX(320px); }
    }
    
    .t3lo-label {
      font-family: var(--font-mono, ui-monospace, SFMono-Regular, Consolas, monospace);
      font-size: 11px;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: rgba(244, 245, 248, 0.52);
      opacity: 0;
      transform: translateY(6px);
      animation: t3lo-label-in 0.45s cubic-bezier(0.16, 1, 0.3, 1) 0.44s forwards;
    }
    
    :root:not(.dark) .t3lo-label {
      color: rgba(30, 41, 59, 0.56);
    }
    
    @keyframes t3lo-label-in {
      to { opacity: 1; transform: translateY(0); }
    }
    
    .t3lo-skip {
      position: absolute;
      right: 18px;
      bottom: 16px;
      font-family: var(--font-mono, ui-monospace, SFMono-Regular, Consolas, monospace);
      font-size: 11px;
      color: rgba(255, 255, 255, 0.34);
      padding: 4px 10px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: rgba(255, 255, 255, 0.03);
      cursor: pointer;
      transition: color 0.14s ease, border-color 0.14s ease;
    }
    
    .t3lo-skip:hover {
      color: rgba(255, 255, 255, 0.82);
      border-color: rgba(255, 255, 255, 0.24);
    }
    
    :root:not(.dark) .t3lo-skip {
      color: rgba(30, 41, 59, 0.42);
      border-color: rgba(15, 23, 42, 0.1);
      background: rgba(15, 23, 42, 0.03);
    }
    :root:not(.dark) .t3lo-skip:hover {
      color: rgba(15, 23, 42, 0.85);
    }
    `;
    
      let playOverlayFn = null;
    
      function ensureStyle() {
        if (!document.getElementById(STYLE_ID)) {
          const style = document.createElement("style");
          style.id = STYLE_ID;
          style.textContent = STYLES;
          (document.head || document.documentElement).appendChild(style);
        }
      }
    
      function isAppReady() {
        return Boolean(
          document.querySelector(
            '[data-slot="sidebar"], [data-chat-composer-form], .messages-timeline-scroll, [data-settings-page-scroll]'
          )
        );
      }
    
      function playLaunchOverlay({ force = false } = {}) {
        if (!force && window.__t3pmLaunchOverlayPlayed) return;
        window.__t3pmLaunchOverlayPlayed = true;
    
        // Remove any existing overlay cleanly first.
        document.getElementById(OVERLAY_ID)?.remove();
        ensureStyle();
    
        // Single unified theme signal matching CSS (:root.dark vs :root:not(.dark))
        const isLight = !document.documentElement.classList.contains("dark");
        const fillMain = isLight ? "url(#t3lo-light-1)" : "url(#t3lo-dark-1)";
        const fillPlus = isLight ? "url(#t3lo-light-2)" : "url(#t3lo-dark-2)";
    
        const overlay = document.createElement("div");
        overlay.id = OVERLAY_ID;
        overlay.setAttribute("role", "presentation");
        overlay.innerHTML = `
          <div class="t3lo-center">
            <svg class="t3lo-svg" viewBox="0 0 512 512" aria-hidden="true">
              <defs>
                <linearGradient id="t3lo-dark-1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#ffffff"/>
                  <stop offset="100%" stop-color="#dfe5ef"/>
                </linearGradient>
                <linearGradient id="t3lo-dark-2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#eef2f9"/>
                  <stop offset="100%" stop-color="#cbd5e1"/>
                </linearGradient>
                <linearGradient id="t3lo-light-1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#1e293b"/>
                  <stop offset="100%" stop-color="#0f172a"/>
                </linearGradient>
                <linearGradient id="t3lo-light-2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#475569"/>
                  <stop offset="100%" stop-color="#334155"/>
                </linearGradient>
                <linearGradient id="t3lo-sheen" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stop-color="rgba(255,255,255,0)"/>
                  <stop offset="50%" stop-color="rgba(255,255,255,0.92)"/>
                  <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
                </linearGradient>
                <clipPath id="t3lo-clip">
                  <path d="${PATH_T}"/><path d="${PATH_3}"/><path d="${PATH_PLUS}"/>
                </clipPath>
              </defs>
              <g class="t3lo-fill">
                <path d="${PATH_T}" fill="${fillMain}"/>
                <path d="${PATH_3}" fill="${fillMain}"/>
                <path d="${PATH_PLUS}" fill="${fillPlus}"/>
                <g clip-path="url(#t3lo-clip)">
                  <rect class="t3lo-sheen" x="0" y="0" width="160" height="512" fill="url(#t3lo-sheen)" transform="skewX(-22)"/>
                </g>
              </g>
              <path class="t3lo-stroke" d="${PATH_T}"/>
              <path class="t3lo-stroke s2" d="${PATH_3}"/>
              <path class="t3lo-stroke s3" d="${PATH_PLUS}"/>
            </svg>
            <span class="t3lo-label">T3 Code Workspace</span>
          </div>
          <button type="button" class="t3lo-skip" aria-label="跳过启动动画">ESC 跳过</button>
        `;
    
        const host = document.body || document.documentElement;
        host.appendChild(overlay);
    
        let dismissed = false;
        let pollTimer = null;
        let hardTimeout = null;
        let removeTimer = null;
    
        const dismiss = () => {
          if (dismissed) return;
          dismissed = true;
          if (pollTimer) clearInterval(pollTimer);
          if (hardTimeout) clearTimeout(hardTimeout);
          document.removeEventListener("keydown", onEsc, true);
          overlay.classList.add("t3lo-leaving");
          removeTimer = setTimeout(() => {
            overlay.remove();
          }, 620);
        };
    
        const onEsc = (e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            dismiss();
          }
        };
    
        overlay.addEventListener("click", dismiss);
        document.addEventListener("keydown", onEsc, true);
    
        const startTime = Date.now();
        const minDisplayMs = 1580; // Let trace + fill + sheen finish cleanly
        const maxDisplayMs = 3600; // Never hang even on an unexpected route
    
        pollTimer = setInterval(() => {
          const elapsed = Date.now() - startTime;
          if (elapsed >= minDisplayMs && isAppReady()) {
            dismiss();
          }
        }, 80);
    
        hardTimeout = setTimeout(dismiss, maxDisplayMs);
    
        return () => {
          if (pollTimer) clearInterval(pollTimer);
          if (hardTimeout) clearTimeout(hardTimeout);
          if (removeTimer) clearTimeout(removeTimer);
          document.removeEventListener("keydown", onEsc, true);
          overlay.remove();
        };
      }
    
      function mount() {
        let activeCleanup = null;
        let pendingReadyHandler = null;
        playOverlayFn = () => {
          activeCleanup?.();
          activeCleanup = playLaunchOverlay({ force: true });
        };
    
        const reducedMotion = Boolean(
          window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
        );
        const isWebMode = window.__t3CodePlusMode === "web";
    
        // Auto-play once on real desktop boot / reload. Skip auto-play on Web builds (already rendered)
        // or when the OS prefers reduced motion; users can still replay anytime via the Plugin Manager.
        if (!isWebMode && !reducedMotion && !window.__t3pmLaunchOverlayPlayed) {
          if (document.body) {
            activeCleanup = playLaunchOverlay({ force: false });
          } else {
            pendingReadyHandler = () => {
              pendingReadyHandler = null;
              activeCleanup = playLaunchOverlay({ force: false });
            };
            document.addEventListener("DOMContentLoaded", pendingReadyHandler, { once: true });
          }
        }
    
        return () => {
          playOverlayFn = null;
          if (pendingReadyHandler) {
            document.removeEventListener("DOMContentLoaded", pendingReadyHandler);
            pendingReadyHandler = null;
          }
          activeCleanup?.();
          document.getElementById(OVERLAY_ID)?.remove();
          document.getElementById(STYLE_ID)?.remove();
        };
      }
    
      window.T3PM?.register({
        id: "launch-overlay",
        name: "开屏雾化蒙版动画",
        version: "1.0.0",
        description:
          "在 T3 Code 窗口内直接覆盖磨砂玻璃蒙版并播放白色 T3+ 矢量笔迹显影与高光扫过，界面就绪后自动退雾淡出（随时可点击或按 Esc 跳过）。",
        file: "plugins/launch-overlay.js",
        shortcut: "启动/刷新自动播放 · ESC 跳过",
        defaultEnabled: true,
        actions: [
          {
            label: "重播开屏动画",
            onClick: () => playOverlayFn?.(),
          },
        ],
        mount,
      });
    })();
    
    } catch (err) { console.error("[T3PM] Failed loading " + "launch-overlay.js", err); }
    
    
    /* === Plugin: math-reading-polish.js === */
    try {
    (() => {
      "use strict";
    
      const STYLE_ID = "t3pm-math-polish-style";
    
      const CSS = `
    .chat-markdown .katex-display {
      overflow-x: auto;
      overflow-y: hidden;
      padding: 0.35rem 0.25rem;
      margin: 0.65rem 0;
      scrollbar-width: thin;
    }
    
    .chat-markdown .katex {
      font-size: 1.06em;
      border-radius: 4px;
      transition: background-color 0.12s ease;
    }
    
    .chat-markdown .katex:hover {
      background-color: var(--accent, rgba(128, 128, 128, 0.12));
      cursor: copy;
    }
    `;
    
      function mount(ctx) {
        if (!document.getElementById(STYLE_ID)) {
          const style = document.createElement("style");
          style.id = STYLE_ID;
          style.textContent = CSS;
          (document.head || document.documentElement).appendChild(style);
        }
    
        const onDoubleClick = async (event) => {
          const target = event.target instanceof Element ? event.target : null;
          const katexEl = target?.closest(".katex-display, .katex");
          if (!katexEl) return;
    
          const annotation = katexEl.querySelector('annotation[encoding="application/x-tex"]');
          if (!annotation || !annotation.textContent) return;
    
          const isDisplay =
            katexEl.classList.contains("katex-display") || Boolean(katexEl.closest(".katex-display"));
          const tex = annotation.textContent.trim();
          const formatted = isDisplay ? `$$\n${tex}\n$$` : `$${tex}$`;
    
          try {
            await navigator.clipboard.writeText(formatted);
            ctx?.toast?.("已复制公式 LaTeX 源码");
          } catch {
            ctx?.toast?.("复制失败：请检查剪贴板权限");
          }
        };
    
        document.addEventListener("dblclick", onDoubleClick, true);
    
        return () => {
          document.removeEventListener("dblclick", onDoubleClick, true);
          document.getElementById(STYLE_ID)?.remove();
        };
      }
    
      window.T3PM?.register({
        id: "math-reading-polish",
        name: "数学公式阅读增强",
        version: "1.0.0",
        description:
          "优化长 KaTeX 块级公式横向滚动与字号显示，双击任意已渲染数学公式即可一键复制原始 LaTeX 源码。",
        file: "plugins/math-reading-polish.js",
        shortcut: "双击公式复制",
        defaultEnabled: true,
        mount,
      });
    })();
    
    } catch (err) { console.error("[T3PM] Failed loading " + "math-reading-polish.js", err); }
    
    
    /* === Plugin: side-ask.js === */
    try {
    (() => {
      "use strict";
    
      const ROOT_ID = "t3-side-ask-root";
      const STYLE_ID = "t3-side-ask-styles";
    
      const CHAT_ICON_SVG = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-3.5 shrink-0">
          <path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/>
          <path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1"/>
        </svg>
      `;
    
      // Fallback pill style matching T3 Code's native Button variant="glass" size="xs".
      const STYLES = `
    #${ROOT_ID} {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 60;
    }
    
    .t3sa-trigger-fallback {
      position: fixed;
      z-index: 60;
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      height: 24px;
      padding: 0 8px;
      border-radius: 9999px;
      border: 1px solid color-mix(in srgb, var(--border, rgba(128, 128, 128, 0.35)) 60%, transparent);
      background: color-mix(in srgb, var(--popover, var(--card, #1c1d21)) 84%, transparent);
      color: var(--foreground, #f2f3f5);
      font-family: var(--font-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
      font-size: 12px;
      font-weight: 500;
      line-height: 1;
      cursor: pointer;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.16), 0 1px 2px rgba(0, 0, 0, 0.1);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      white-space: nowrap;
      user-select: none;
      transition: border-color 0.12s ease, background-color 0.12s ease;
    }
    
    .t3sa-trigger-fallback:hover {
      border-color: var(--border, rgba(128, 128, 128, 0.6));
    }
    
    .t3sa-trigger-fallback svg {
      width: 14px;
      height: 14px;
      flex-shrink: 0;
    }
    
    .t3sa-trigger-native {
      pointer-events: auto !important;
    }
    `;
    
      function mount(ctx) {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const notify = (msg) => ctx?.toast?.(msg);
    
        const ensureMounted = () => {
          if (!document.getElementById(STYLE_ID)) {
            const style = document.createElement("style");
            style.id = STYLE_ID;
            style.textContent = STYLES;
            (document.head || document.documentElement).appendChild(style);
          }
          let root = document.getElementById(ROOT_ID);
          if (!root) {
            root = document.createElement("div");
            root.id = ROOT_ID;
            document.body.appendChild(root);
          }
          return root;
        };
    
        const isVisible = (el) => {
          if (!el || !(el instanceof HTMLElement)) return false;
          const st = window.getComputedStyle(el);
          if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0") return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        };
    
        const firePointerOnly = (el) => {
          if (!el) return;
          const rect = el.getBoundingClientRect();
          const common = {
            bubbles: true,
            cancelable: true,
            clientX: rect.left + rect.width / 2,
            clientY: rect.top + rect.height / 2,
            button: 0,
            detail: 1,
          };
          try {
            el.dispatchEvent(
              new PointerEvent("pointerdown", { ...common, pointerId: 1, pointerType: "mouse", isPrimary: true })
            );
          } catch {
            // ignore
          }
          el.dispatchEvent(new MouseEvent("mousedown", common));
          try {
            el.dispatchEvent(
              new PointerEvent("pointerup", { ...common, pointerId: 1, pointerType: "mouse", isPrimary: true })
            );
          } catch {
            // ignore
          }
          el.dispatchEvent(new MouseEvent("mouseup", common));
        };
    
        const extractCleanText = (range) => {
          try {
            const container = document.createElement("div");
            container.appendChild(range.cloneContents());
            for (const node of container.querySelectorAll(".katex-display, .katex")) {
              if (!node.isConnected) continue;
              const isDisplay =
                node.classList.contains("katex-display") || Boolean(node.closest(".katex-display"));
              const annotation = node.querySelector('annotation[encoding="application/x-tex"]');
              if (annotation && annotation.textContent) {
                const tex = annotation.textContent.trim();
                node.replaceWith(document.createTextNode(isDisplay ? `$$${tex}$$` : `$${tex}$`));
              }
            }
            const cleaned = (container.innerText || container.textContent || "")
              .replace(/\r\n/g, "\n")
              .split("\n")
              .map((l) => l.replace(/[ \t]+$/g, ""))
              .join("\n")
              .replace(/\n{3,}/g, "\n\n")
              .trim();
            if (cleaned) return cleaned;
          } catch {
            // fallback below
          }
          return range.toString().replace(/\r\n/g, "\n").trim();
        };
    
        const isAssistantSourceNode = (node) => {
          const el = node instanceof Element ? node : node?.parentElement;
          return Boolean(el?.closest("[data-assistant-citation-source]"));
        };
    
        const isSelectableTarget = (node) => {
          const el = node instanceof Element ? node : node?.parentElement;
          if (!el) return false;
          if (el.closest(`#${ROOT_ID}, #t3pm-root`)) return false;
          if (
            el.closest(
              'input, textarea, select, [contenteditable="true"], [contenteditable="plaintext-only"], [data-chat-composer-form]'
            )
          ) {
            return false;
          }
          return Boolean(
            el.closest(
              '[data-assistant-citation-source], .chat-markdown, [data-message-role="assistant"], [data-message-role="user"], .messages-timeline-scroll, [data-right-panel-surface-content]'
            )
          );
        };
    
        const findNativeCiteButton = () => {
          const candidates = document.querySelectorAll("body > button, body > div button.fixed");
          for (const btn of candidates) {
            if (btn.closest(`#${ROOT_ID}, #t3pm-root`)) continue;
            if (!isVisible(btn)) continue;
            const st = window.getComputedStyle(btn);
            if (st.position !== "fixed") continue;
            const aria = (btn.getAttribute("aria-label") || "").toLowerCase();
            const text = (btn.textContent || "").trim().toLowerCase();
            if (
              btn.querySelector("svg.lucide-quote") ||
              aria.includes("cite") ||
              aria.includes("引用") ||
              text === "cite" ||
              text === "引用"
            ) {
              return btn;
            }
          }
          return null;
        };
    
        const findRightPanel = () => {
          const el = document.querySelector("[data-right-panel-surface-content]");
          return el && isVisible(el) ? el : null;
        };
    
        const getEditor = (form) =>
          form?.querySelector(
            '.composer-tiptap[contenteditable="true"], [contenteditable="true"], textarea:not(:disabled)'
          ) || null;
    
        // Only treat a Side Chat composer as ready once its editable TipTap/textarea node is mounted & visible.
        const findReadySideChatForm = () => {
          const panel = findRightPanel();
          if (!panel) return null;
          for (const form of panel.querySelectorAll('form[data-chat-composer-form="true"]')) {
            if (!isVisible(form)) continue;
            const ed = getEditor(form);
            if (ed && isVisible(ed)) return form;
          }
          return null;
        };
    
        const getPlainText = (editor) => {
          if (!editor) return "";
          if (editor instanceof HTMLTextAreaElement || editor instanceof HTMLInputElement) {
            return editor.value.trim();
          }
          return (editor.innerText || editor.textContent || "").replace(/\u200B/g, "").trim();
        };
    
        const moveCaretEnd = (editor) => {
          if (editor instanceof HTMLTextAreaElement || editor instanceof HTMLInputElement) {
            editor.setSelectionRange(editor.value.length, editor.value.length);
            return;
          }
          const sel = window.getSelection();
          if (!sel) return;
          const range = document.createRange();
          range.selectNodeContents(editor);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        };
    
        const tryInsertOnce = async (form, text) => {
          const editor = getEditor(form);
          if (!editor) return false;
          editor.focus();
          await sleep(30);
          moveCaretEnd(editor);
    
          const before = getPlainText(editor);
          const payload = before ? `\n\n${text}` : text;
    
          if (editor instanceof HTMLTextAreaElement || editor instanceof HTMLInputElement) {
            const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(editor), "value")?.set;
            const nextVal = editor.value ? `${editor.value}\n\n${text}` : text;
            if (setter) setter.call(editor, nextVal);
            else editor.value = nextVal;
            editor.dispatchEvent(new Event("input", { bubbles: true }));
            editor.focus();
            moveCaretEnd(editor);
            return true;
          }
    
          // Strategy 1: synthetic paste event (natively handled by TipTap / ProseMirror).
          try {
            const dt = new DataTransfer();
            dt.setData("text/plain", payload);
            editor.dispatchEvent(
              new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })
            );
            await sleep(50);
            if (getPlainText(editor).length > before.length) {
              editor.focus();
              moveCaretEnd(editor);
              return true;
            }
          } catch {
            // fall through
          }
    
          // Strategy 2: execCommand('insertText').
          try {
            editor.focus();
            moveCaretEnd(editor);
            document.execCommand("insertText", false, payload);
            await sleep(50);
            if (getPlainText(editor).length > before.length) {
              editor.focus();
              moveCaretEnd(editor);
              return true;
            }
          } catch {
            // fall through
          }
    
          return false;
        };
    
        // Retry briefly in case TipTap finishes attaching ProseMirror right after Side Chat mounts.
        const insertTextWithRetry = async (form, text, attempts = 6) => {
          for (let i = 0; i < attempts; i += 1) {
            const activeForm = form.isConnected ? form : findReadySideChatForm();
            if (activeForm && (await tryInsertOnce(activeForm, text))) {
              return true;
            }
            await sleep(120);
          }
          return false;
        };
    
        const waitFor = async (pred, timeoutMs = 4500, intervalMs = 50) => {
          const start = Date.now();
          while (Date.now() - start < timeoutMs) {
            const val = pred();
            if (val) return val;
            await sleep(intervalMs);
          }
          return null;
        };
    
        const findRightPanelToggleButton = () => {
          const direct = document.querySelector("[data-right-panel-toggle]:not(:disabled)");
          if (direct && isVisible(direct)) return direct;
    
          const controls = document.querySelector("[data-panel-layout-controls]");
          if (controls) {
            const buttons = Array.from(controls.querySelectorAll("button:not(:disabled)")).filter(isVisible);
            const byIcon = buttons.find((b) => b.querySelector("svg.lucide-panel-right"));
            if (byIcon) return byIcon;
            const byAria = buttons.find((b) => {
              const aria = (b.getAttribute("aria-label") || b.getAttribute("title") || "").toLowerCase();
              return aria.includes("right panel") || aria.includes("右侧");
            });
            if (byAria) return byAria;
            if (buttons.length > 0) return buttons[buttons.length - 1];
          }
          return null;
        };
    
        const findSideChatMenuItem = () => {
          const popups = document.querySelectorAll('[data-slot="menu-popup"], [role="menu"]');
          for (const popup of popups) {
            if (!isVisible(popup)) continue;
            for (const item of popup.querySelectorAll('[role="menuitem"], button')) {
              if (!isVisible(item)) continue;
              if (item.getAttribute("aria-disabled") === "true" || item.hasAttribute("disabled")) continue;
              const text = (item.textContent || "").trim();
              if (
                /\bside\s*chat\b/i.test(text) ||
                /侧边/.test(text) ||
                item.querySelector("svg.lucide-messages-square")
              ) {
                return item;
              }
            }
          }
          return null;
        };
    
        const openOrFocusSideChat = async (forceNew = false) => {
          if (disposed) return null;
          // 1. Reuse already-open Side Chat immediately unless Shift+click requested a new tab.
          if (!forceNew) {
            const currentForm = findReadySideChatForm();
            if (currentForm) return currentForm;
          }
    
          // 2. Open the right panel with a single clean click (never double-toggle).
          let panel = findRightPanel();
          if (!panel) {
            const toggleBtn = findRightPanelToggleButton();
            if (toggleBtn) {
              toggleBtn.click();
              panel = await waitFor(() => (disposed ? null : findRightPanel()), 1800, 40);
              if (!panel && !disposed) {
                firePointerOnly(toggleBtn);
                panel = await waitFor(() => (disposed ? null : findRightPanel()), 1200, 40);
              }
            }
          }
          if (!panel || disposed) return null;
    
          // After expanding right panel, the active tab may already be a Side Chat.
          if (!forceNew) {
            const existingForm = await waitFor(() => (disposed ? null : findReadySideChatForm()), 320, 40);
            if (existingForm) return existingForm;
          }
    
          const prevForm = findReadySideChatForm();
    
          // 3. Empty-state launcher inside right panel (scoped strictly to the surface launcher container).
          const launcherScope =
            panel.querySelector('[aria-label="Open a surface"], [data-surface-launcher-keys]') || null;
          if (launcherScope && isVisible(launcherScope)) {
            for (const btn of launcherScope.querySelectorAll("button:not(:disabled)")) {
              if (!isVisible(btn)) continue;
              const text = (btn.textContent || "").trim();
              if (
                /\bside\s*chat\b/i.test(text) ||
                /侧边/.test(text) ||
                btn.querySelector("svg.lucide-messages-square")
              ) {
                btn.click();
                const created = await waitFor(() => {
                  if (disposed) return null;
                  const cand = findReadySideChatForm();
                  if (!cand) return null;
                  return forceNew && prevForm ? (cand !== prevForm ? cand : null) : cand;
                }, 5000, 70);
                return created;
              }
            }
          }
    
          // 4. Right panel tabbar '+' MenuTrigger -> "Side chat".
          const tabbar = document.querySelector("[data-right-panel-tabbar]");
          if (!tabbar || !isVisible(tabbar) || disposed) return null;
          let addBtn = tabbar.querySelector(
            'button[aria-label*="Add panel" i]:not(:disabled), button[aria-label*="添加"]:not(:disabled)'
          );
          if (!addBtn || !isVisible(addBtn)) {
            addBtn = Array.from(tabbar.querySelectorAll("button:not(:disabled)")).find(
              (b) =>
                isVisible(b) &&
                (b.querySelector("svg.lucide-plus") || b.getAttribute("aria-haspopup") === "menu")
            );
          }
          if (!addBtn) return null;
    
          addBtn.click();
          let menuItem = await waitFor(() => (disposed ? null : findSideChatMenuItem()), 450, 35);
          if (!menuItem && !disposed) {
            firePointerOnly(addBtn);
            menuItem = await waitFor(() => (disposed ? null : findSideChatMenuItem()), 900, 40);
          }
    
          if (!menuItem || disposed) {
            document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
            return null;
          }
    
          menuItem.click();
          const nextForm = await waitFor(() => {
            if (disposed) return null;
            const candidate = findReadySideChatForm();
            if (!candidate) return null;
            if (forceNew && prevForm) {
              return candidate !== prevForm ? candidate : null;
            }
            return candidate;
          }, 5000, 70);
    
          // When Shift+Ask requested a brand-new tab, NEVER silently fall back to appending into prevForm.
          if (forceNew && prevForm) {
            return nextForm && nextForm !== prevForm ? nextForm : null;
          }
          return nextForm || findReadySideChatForm();
        };
    
        const formatQuoteDraft = (selectedText) => {
          const quoted = selectedText
            .split("\n")
            .map((line) => (line.trim() ? `> ${line}` : ">"))
            .join("\n");
          return `${quoted}\n\n`;
        };
    
        const clamp = (x, y, w, h, pad = 8) => ({
          left: Math.max(pad, Math.min(x, window.innerWidth - w - pad)),
          top: Math.max(pad, Math.min(y, window.innerHeight - h - pad)),
        });
    
        let triggerEl = null;
        let isPointerDown = false;
        let isSending = false;
        let disposed = false;
        let latestSelection = null;
        let pointerUpTime = 0;
        let syncRaf = 0;
        let fallbackTimer = null;
        let bodyObserver = null;
    
        const hideTrigger = () => {
          if (triggerEl) {
            triggerEl.remove();
            triggerEl = null;
          }
        };
    
        const readCurrentSelection = () => {
          const sel = window.getSelection();
          if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
          const range = sel.getRangeAt(0);
          if (!isSelectableTarget(range.commonAncestorContainer)) return null;
          const text = extractCleanText(range);
          if (!text) return null;
          const rects = range.getClientRects();
          const rect = rects.length > 0 ? rects[rects.length - 1] : range.getBoundingClientRect();
          if (!rect || (rect.width === 0 && rect.height === 0)) return null;
          return {
            text,
            rect,
            inAssistant: isAssistantSourceNode(range.commonAncestorContainer),
          };
        };
    
        const sendSelectionDirectlyToSideChat = async (text, forceNew = false) => {
          if (isSending || disposed || !text) return;
          isSending = true;
          hideTrigger();
    
          const draft = formatQuoteDraft(text);
          try {
            const sideForm = await openOrFocusSideChat(forceNew);
            if (disposed) return;
            if (sideForm && sideForm.isConnected) {
              const ok = await insertTextWithRetry(sideForm, draft);
              if (ok && !disposed) {
                window.getSelection()?.removeAllRanges();
                return;
              }
            }
            if (disposed) return;
    
            try {
              await navigator.clipboard.writeText(`/side ${draft}`);
              notify(
                forceNew
                  ? "未能新建侧边栏，已将 /side 引用复制到剪贴板"
                  : "未能自动写入侧边栏，已将 /side 引用复制到剪贴板"
              );
            } catch {
              notify("当前线程暂不可用侧边栏（请先确认当前线程已发过首条消息）");
            }
          } finally {
            isSending = false;
          }
        };
    
        const renderOrSyncTrigger = (citeBtn, selInfo) => {
          const root = ensureMounted();
          if (!triggerEl) {
            triggerEl = document.createElement("button");
            triggerEl.type = "button";
            triggerEl.title = "直接带入右侧 Side Chat 提问（Shift+点击强制新建侧边栏）";
            triggerEl.innerHTML = `${CHAT_ICON_SVG}<span>Ask</span>`;
            // Fire immediately on left-button pointerdown BEFORE T3's Cite toolbar dismisses on document pointerdown!
            // This guarantees a single click ALWAYS works.
            triggerEl.addEventListener("pointerdown", (e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              e.stopPropagation();
              e.stopImmediatePropagation();
              const activeSel = readCurrentSelection() || latestSelection;
              if (activeSel?.text) {
                void sendSelectionDirectlyToSideChat(activeSel.text, e.shiftKey);
              }
            });
            triggerEl.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
            });
            root.appendChild(triggerEl);
          }
    
          if (citeBtn) {
            const nativeClasses = citeBtn.className || "";
            const targetClass = `${nativeClasses} t3sa-trigger-native`;
            if (triggerEl.className !== targetClass) {
              triggerEl.className = targetClass;
            }
          } else if (triggerEl.className !== "t3sa-trigger-fallback") {
            triggerEl.className = "t3sa-trigger-fallback";
          }
    
          const tr = triggerEl.getBoundingClientRect();
          const w = tr.width || 62;
          const h = tr.height || 24;
          let x;
          let y;
    
          if (citeBtn) {
            const cr = citeBtn.getBoundingClientRect();
            x = cr.right + 6;
            y = cr.top + (cr.height - h) / 2;
            if (x + w > window.innerWidth - 8) {
              x = cr.left - w - 6;
            }
          } else {
            x = selInfo.rect.right - w / 2;
            y = selInfo.rect.bottom + 8;
          }
    
          const pos = clamp(x, y, w, h, 8);
          triggerEl.style.left = `${pos.left}px`;
          triggerEl.style.top = `${pos.top}px`;
        };
    
        const syncNow = () => {
          syncRaf = 0;
          if (isPointerDown || isSending) {
            hideTrigger();
            return;
          }
    
          const citeBtn = findNativeCiteButton();
          const selInfo = readCurrentSelection();
    
          if (!selInfo) {
            latestSelection = null;
            hideTrigger();
            return;
          }
    
          latestSelection = selInfo;
    
          if (selInfo.inAssistant) {
            if (citeBtn) {
              renderOrSyncTrigger(citeBtn, selInfo);
              return;
            }
            const elapsed = Date.now() - pointerUpTime;
            if (elapsed < 140) {
              hideTrigger();
              if (fallbackTimer) clearTimeout(fallbackTimer);
              fallbackTimer = setTimeout(scheduleSync, 145 - elapsed);
              return;
            }
          }
    
          renderOrSyncTrigger(citeBtn, selInfo);
        };
    
        const scheduleSync = () => {
          if (syncRaf) return;
          syncRaf = requestAnimationFrame(syncNow);
        };
    
        const onPointerDown = (e) => {
          if (e.target instanceof Element && e.target.closest(`#${ROOT_ID}`)) return;
          isPointerDown = true;
          if (fallbackTimer) {
            clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
          hideTrigger();
        };
    
        const onPointerUp = (e) => {
          if (e.target instanceof Element && e.target.closest(`#${ROOT_ID}`)) return;
          isPointerDown = false;
          pointerUpTime = Date.now();
          scheduleSync();
          setTimeout(scheduleSync, 45);
        };
    
        const onPointerCancel = () => {
          isPointerDown = false;
          hideTrigger();
        };
    
        const onKeyDown = (e) => {
          if (e.key === "Escape" && triggerEl) {
            hideTrigger();
            return;
          }
          if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "s") {
            const info = readCurrentSelection();
            if (info?.text) {
              e.preventDefault();
              e.stopPropagation();
              void sendSelectionDirectlyToSideChat(info.text, e.shiftKey);
            }
          }
        };
    
        const onSelectionChange = () => {
          const sel = window.getSelection();
          if (!sel || sel.isCollapsed) {
            latestSelection = null;
            hideTrigger();
            return;
          }
          if (!isPointerDown) scheduleSync();
        };
    
        const onScroll = () => {
          if (triggerEl && !isPointerDown) scheduleSync();
        };
    
        ensureMounted();
    
        bodyObserver = new MutationObserver(() => {
          if (!isPointerDown) scheduleSync();
        });
        bodyObserver.observe(document.body, {
          childList: true,
          subtree: true,
        });
    
        document.addEventListener("pointerdown", onPointerDown, true);
        document.addEventListener("pointerup", onPointerUp, true);
        document.addEventListener("pointercancel", onPointerCancel, true);
        document.addEventListener("selectionchange", onSelectionChange);
        document.addEventListener("keydown", onKeyDown, true);
        window.addEventListener("scroll", onScroll, true);
    
        return () => {
          disposed = true;
          if (syncRaf) cancelAnimationFrame(syncRaf);
          if (fallbackTimer) clearTimeout(fallbackTimer);
          bodyObserver?.disconnect();
          bodyObserver = null;
          document.removeEventListener("pointerdown", onPointerDown, true);
          document.removeEventListener("pointerup", onPointerUp, true);
          document.removeEventListener("pointercancel", onPointerCancel, true);
          document.removeEventListener("selectionchange", onSelectionChange);
          document.removeEventListener("keydown", onKeyDown, true);
          window.removeEventListener("scroll", onScroll, true);
          hideTrigger();
          document.getElementById(ROOT_ID)?.remove();
          document.getElementById(STYLE_ID)?.remove();
        };
      }
    
      window.T3PM?.register({
        id: "side-ask",
        name: "划词侧边提问 (Ask)",
        version: "1.2.2",
        description:
          "松开鼠标划选后与原生 Cite 同步出现同款 glass 风格 Ask 按钮；单击一次即直接展开右侧 Side Chat 并填入引用，在侧边栏里直接输入提问（Shift+点击强制新建侧边栏）。",
        file: "plugins/side-ask.js",
        shortcut: "Cite 旁 Ask 按钮 / Alt+S",
        defaultEnabled: true,
        mount,
      });
    })();
    
    } catch (err) { console.error("[T3PM] Failed loading " + "side-ask.js", err); }
    
  }
  if (looksLikeT3Code()) {
    boot();
  } else {
    let checkScheduled = false;
    const obs = new MutationObserver(() => {
      if (checkScheduled) return;
      checkScheduled = true;
      requestAnimationFrame(() => {
        checkScheduled = false;
        if (looksLikeT3Code()) {
          obs.disconnect();
          boot();
        }
      });
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
  }
})();
