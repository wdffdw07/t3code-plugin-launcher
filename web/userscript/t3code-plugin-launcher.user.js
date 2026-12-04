// ==UserScript==
// @name         T3 Code Plugin Launcher
// @namespace    https://github.com/wdffdw07/t3code-plugin-launcher
// @version      1.2.0
// @description  Plugin manager for T3 Code with Markdown browser previews, Side Chat Ask, and a frosted launch animation.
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


    /* === Plugin: md-browser-preview.js === */
    try {
    (() => {
      "use strict";

      const previewId = "t3pm:open-md-browser";
      const treeSelector = "[data-file-browser-panel]";
      const chatSelector = ".chat-markdown-file-link, .chat-markdown a[href^='file://'], [data-message-role] a[href^='file://']";
      const toolbarMarker = "data-t3md-toolbar-btn";
      const menuMarker = "data-t3md-menu-item";
      const menuSelector = '[data-context-menu="true"][data-level="0"]';
      const markdown = /\.(md|markdown|mdx|mdown|mkd|mkdn)$/i;
      const openLabel = /^(?:open(?: (?:in (?!integrated browser\b).+|file))?|打开(?:文件)?|在.+中打开|開啟(?:檔案)?)$/i;
      const english = {
        preview: "Open web preview in browser", copy: "Copy path", mention: "Copy mention", add: "Add to chat",
        relative: "Copy relative path", full: "Copy full path", original: "Original context menu…",
        media: "Preview media", integrated: "Open in integrated browser", opened: "Opened Markdown preview",
        webUnavailable: "Open the file’s Markdown preview in T3 Code first, or launch T3 Code through the plugin launcher.",
        unavailable: "Unable to open Markdown preview", clipboard: "Clipboard unavailable",
        composer: "Open a chat for this project and try again.",
      };
      const chinese = {
        preview: "在浏览器中打开网页预览", copy: "复制路径", mention: "复制提及", add: "添加到对话",
        relative: "复制相对路径", full: "复制完整路径", original: "原版右键菜单…",
        media: "预览媒体", integrated: "在内置浏览器中打开", opened: "已打开 Markdown 网页预览",
        webUnavailable: "请先在 T3 Code 中打开该文件的 Markdown 预览，或通过插件启动器启动 T3 Code。",
        unavailable: "无法打开 Markdown 网页预览", clipboard: "无法访问剪贴板",
        composer: "请先打开此项目的对话。",
      };

      function strings(items = []) {
        const labels = items.map(({ label }) => label || "").join(" ");
        return /\p{Script=Han}/u.test(labels) || /^zh\b/i.test(document.documentElement.lang) ? chinese : english;
      }

      function absolute(path) {
        return typeof path === "string" && /^(?:[a-z]:[\\/]|[\\/])/i.test(path);
      }

      function join(root, path) {
        if (absolute(path) || !root) return path;
        const separator = /^[a-z]:|^\\\\/i.test(root) ? "\\" : "/";
        return root.replace(/[\\/]+$/, "") + separator + path.replace(/[\\/]/g, separator);
      }

      function normalize(path) {
        const text = path.replace(/\\/g, "/");
        const prefix = /^(?:[a-z]:\/|\/\/|\/)/i.exec(text)?.[0] || "";
        const parts = [];
        for (const part of text.slice(prefix.length).split("/")) {
          if (!part || part === ".") continue;
          if (part === ".." && parts.length && parts.at(-1) !== "..") parts.pop();
          else if (part !== ".." || !prefix) parts.push(part);
        }
        const result = prefix + parts.join("/");
        return /^[a-z]:|^\/\//i.test(result) ? result.toLowerCase() : result;
      }

      function workspaceFor(path, root) {
        if (!absolute(root)) return undefined;
        const directory = normalize(root);
        return !absolute(path) || normalize(path).startsWith(directory.endsWith("/") ? directory : directory + "/") ? root : undefined;
      }

      function markdownPath(raw, encoded = false) {
        if (typeof raw !== "string" || !raw.trim()) return null;
        let value = raw.trim();
        let hash = "";
        if (/^file:\/\//i.test(value)) {
          try {
            const url = new URL(value);
            if (url.host && url.host !== "localhost") return null;
            value = decodeURIComponent(url.pathname).replace(/^\/(?=[a-z]:\/)/i, "");
            hash = url.hash;
          } catch { return null; }
        } else if (encoded) {
          const fragment = value.indexOf("#");
          if (fragment >= 0) {
            hash = value.slice(fragment);
            value = value.slice(0, fragment);
          }
          try { value = decodeURIComponent(value); } catch { /* Keep the original path. */ }
        }
        if (!markdown.test(value)) {
          const split = /^(.*?\.(?:md|markdown|mdx|mdown|mkd|mkdn))(?::\d+(?::\d+)?(?:-\d+(?::\d+)?)?)?(#.*)?$/i.exec(value);
          if (!split) return null;
          value = split[1];
          hash ||= split[2] || "";
        }
        if (!absolute(value) && /^[a-z][\w+.-]*:/i.test(value)) return null;
        if (/^#L\d+(?:(?:-L?\d+)|(?::\d+))?$/i.test(hash)) hash = "";
        return { path: value, hash };
      }

      function getFiber(element) {
        if (!element) return null;
        const name = Object.keys(element).find((key) => key.startsWith("__reactFiber$"));
        const attached = element[name];
        if (!attached?.alternate) return attached;
        let top = attached;
        while (top.return) top = top.return;
        return top.stateNode?.current === top.alternate ? attached.alternate : attached;
      }

      function findFiberProp(element, extract, maxDepth = 45) {
        for (let fiber = getFiber(element), depth = 0; fiber && depth < maxDepth; fiber = fiber.return, depth += 1) {
          const value = extract(fiber.memoizedProps, fiber);
          if (value != null) return value;
        }
        return null;
      }

      function* cacheEntries(fiber) {
        const memo = fiber.updateQueue?.memoCache?.data;
        if (Array.isArray(memo)) yield* memo;
        let hook = fiber.memoizedState;
        for (let index = 0; hook && index < 100; index += 1, hook = hook.next) {
          yield [hook.memoizedState, hook.baseState];
          if (Array.isArray(hook.memoizedState?.data)) yield* hook.memoizedState.data;
        }
      }

      function* fiberValues(props, fiber) {
        if (props) {
          yield props;
          yield props.fileContextMenu;
          yield props.composerDraftTarget;
        }
        for (const entry of cacheEntries(fiber)) {
          if (Array.isArray(entry)) yield* entry;
          else yield entry;
        }
      }

      function isController(value) {
        return value?.capabilities && typeof value.buildItems === "function" &&
          typeof value.activate === "function" && typeof value.show === "function";
      }

      function nativeController(element) {
        return findFiberProp(element, (props, fiber) => {
          for (const value of fiberValues(props, fiber)) if (isController(value)) return value;
          return null;
        });
      }

      function composerRef(element) {
        return findFiberProp(element, (props, fiber) => {
          for (const value of fiberValues(props, fiber)) {
            if (typeof value?.current?.insertTextAtEnd === "function") return value;
          }
          return null;
        });
      }

      function treeDetails(panel) {
        if (!panel) return {};
        const context = findFiberProp(panel, (props) => typeof props?.cwd === "string" ? props : null);
        const marker = panel.getAttribute("data-file-browser-panel") || "";
        const colon = marker.indexOf(":");
        return {
          root: context?.cwd || (colon < 0 ? undefined : marker.slice(colon + 1)),
          environmentId: context?.environmentId || (colon < 0 ? null : marker.slice(0, colon)),
          hostFolder: context?.hostFolder,
        };
      }

      function visible(element) {
        return element?.isConnected && !element.closest('[hidden], [aria-hidden="true"], [inert]') &&
          (element.offsetWidth > 0 || element.offsetHeight > 0);
      }

      function defaultTree(element, environmentId) {
        const surface = element?.closest("[data-right-panel-surface-content], [data-workspace-area]");
        const panels = [...(surface?.querySelectorAll(treeSelector) || []), ...document.querySelectorAll(treeSelector)];
        for (const panel of panels) {
          const context = treeDetails(panel);
          if (visible(panel) && (!environmentId || context.environmentId === environmentId)) return context;
        }
        return {};
      }

      function chatDetails(link) {
        const props = findFiberProp(link, (value) => typeof value?.resolveCopyPaths === "function" ? value : null);
        if (props?.isDirectory || props?.kind === "directory") return null;
        const copySource = link.closest("[data-markdown-copy]")?.getAttribute("data-markdown-copy");
        const markdownDestination = /\]\(<?(.+?)>?\)$/.exec(copySource || "")?.[1];
        const file = markdownPath(props?.targetPath) || markdownPath(props?.href, true) ||
          markdownPath(link.getAttribute("href"), true) || markdownPath(markdownDestination, true);
        if (!file) return null;
        const context = findFiberProp(link, (value) => value?.cwd && typeof value.cwd === "string" ? value : null);
        const root = context?.cwd || defaultTree(link, props?.environmentId).root;
        return { ...file, kind: "chat", path: join(root, file.path), root, props };
      }

      function diffDetails(element, filePath) {
        const result = {};
        let section = null;
        findFiberProp(element, (props, fiber) => {
          const values = [...fiberValues(props, fiber)];
          if (!result.controller) result.controller = values.find(isController);
          for (const value of values) {
            if (!value || typeof value !== "object") continue;
            const context = value.input?.cwd && value.environmentId ? value.input : value;
            const cwd = context.worktreePath || context.cwd || context.workspaceRoot;
            if (!result.root && absolute(cwd)) result.root = cwd;
            if (!result.environmentId && typeof value.environmentId === "string") result.environmentId = value.environmentId;
            const repository = value.repositoryRoot || value.repositoryIdentity?.rootPath ||
              value.workingTree?.rootPath || value.data?.workingTree?.rootPath;
            if (!result.repositoryRoot && absolute(repository)) result.repositoryRoot = repository;
            const repositories = value.repositories || value.data?.repositories;
            if (!absolute(filePath) && Array.isArray(repositories)) {
              for (const entry of repositories) {
                const relative = typeof entry?.relativePath === "string" ? entry.relativePath.replace(/\\/g, "/") : null;
                if (!relative || !absolute(entry.cwd) || !filePath.startsWith(relative + "/")) continue;
                if (!section || relative.length > section.relative.length) section = { relative, cwd: entry.cwd };
              }
            }
          }
          return null;
        });
        if (section) return { ...result, root: section.cwd, repositoryRoot: undefined, filePath: filePath.slice(section.relative.length + 1) };
        return result;
      }

      function eventTarget(event) {
        const elements = event.composedPath().filter((node) => node instanceof Element);
        const chat = elements.find((node) => node.matches(chatSelector));
        if (chat) return chatDetails(chat);
        const panel = elements.find((node) => node.matches(treeSelector));
        const item = elements.find((node) => node.hasAttribute("data-item-path"));
        if (item?.matches('[data-item-type="folder"], [data-item-type="directory"], [aria-expanded]')) return null;
        const title = panel ? null : elements.find((node) => node.hasAttribute("data-title"));
        const dataTitle = title?.getAttribute("data-title");
        const raw = item?.getAttribute("data-item-path")?.replace(/\u200b+$/, "") ||
          (markdownPath(dataTitle) ? dataTitle : title?.textContent);
        if (/[/\\]$/.test(raw?.trim())) return null;
        const file = markdownPath(raw);
        if (!file) return null;
        const anchor = panel || elements.find((node) => getFiber(node));
        const context = panel ? treeDetails(panel) : diffDetails(anchor, file.path);
        const fallback = defaultTree(anchor, context.environmentId);
        const root = context.root || fallback.root;
        const repo = context.repositoryRoot;
        const relative = context.filePath || file.path;
        const rootPrefix = repo && root && normalize(root).startsWith(normalize(repo) + "/")
          ? normalize(root).slice(normalize(repo).length + 1) : null;
        const fromRepo = rootPrefix && normalize(relative).startsWith(rootPrefix + "/");
        return {
          ...file, path: join(fromRepo ? repo : root, relative), root,
          kind: panel ? "tree" : "diff", anchor,
          hostFolder: context.hostFolder, controller: context.controller,
          nativeTarget: { filePath: relative, workspaceRoot: root, repositoryRoot: repo,
            environmentId: context.environmentId || fallback.environmentId || null, isDirectory: false },
        };
      }

      function toolbarTarget(breadcrumbs) {
        const bar = breadcrumbs.closest("[data-surface-subheader]");
        let editor = null;
        for (const button of bar.querySelectorAll("button")) {
          editor = findFiberProp(button, (value) => typeof value?.openInCwdIsFile === "boolean" ? value : null, 12);
          if (editor) break;
        }
        if (editor?.openInCwdIsFile === false) return null;
        const crumb = breadcrumbs.querySelector('[data-current-file-crumb="true"]') || breadcrumbs;
        const props = findFiberProp(crumb, (value) => typeof value?.cwd === "string" && typeof value.relativePath === "string" ? value : null);
        if (props) {
          const file = markdownPath(props.relativePath);
          return file && { ...file, path: join(props.cwd, file.path), root: props.cwd, kind: "toolbar" };
        }
        if (editor) return markdownPath(editor.openInCwd);
        const context = defaultTree(bar);
        const leaf = crumb.querySelector("[title]")?.getAttribute("title") || crumb.querySelector("[aria-current]")?.textContent;
        const file = markdownPath(leaf);
        return file && { ...file, path: join(context.root, file.path), root: context.root, kind: "toolbar" };
      }

      function svgGlobe(className) {
        const namespace = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(namespace, "svg");
        for (const [key, value] of Object.entries({ viewBox: "0 0 24 24", width: "24", height: "24", fill: "none",
          stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round",
          class: className, "aria-hidden": "true" })) svg.setAttribute(key, value);
        const circle = document.createElementNS(namespace, "circle");
        circle.setAttribute("cx", "12"); circle.setAttribute("cy", "12"); circle.setAttribute("r", "10");
        const equator = document.createElementNS(namespace, "path");
        equator.setAttribute("d", "M2 12h20");
        const meridian = document.createElementNS(namespace, "path");
        meridian.setAttribute("d", "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20");
        svg.append(circle, meridian, equator);
        return svg;
      }

      function previewItem(items) {
        const result = items.slice();
        const index = result.findIndex(({ id }) => id === "open");
        result.splice(index + 1, 0, { id: previewId, label: strings(items).preview });
        return result;
      }

      function nativeMenu(target) {
        if (target.kind === "chat") {
          const props = target.props;
          if (!props) return null;
          const labels = strings([{ label: props.openInEditorMenuLabel }, { label: props.revealLabel }]);
          const items = [];
          if (props.onOpenMedia) items.push({ id: "preview-media", label: labels.media });
          if (props.onOpen) items.push({ id: "open", label: props.openInEditorMenuLabel || "Open" });
          if (props.onOpenInBrowser) items.push({ id: "open-in-browser", label: labels.integrated });
          if (props.onReveal && props.revealLabel) items.push({ id: "reveal", label: props.revealLabel });
          if (props.workspaceRelativePath != null) items.push({ id: "copy-relative", label: labels.relative });
          items.push({ id: "copy-full", label: labels.full });
          return {
            items: previewItem(items),
            activate(id) {
              if (id === "open") return props.onOpen();
              if (id === "reveal") return props.onReveal();
              if (id === "open-in-browser") return props.onOpenInBrowser();
              if (id === "preview-media") return props.onOpenMedia();
              return copyText(props.resolveCopyPaths().then((paths) => paths[id === "copy-relative" ? "relativePath" : "fullPath"]));
            },
          };
        }

        const controller = target.controller || nativeController(target.anchor);
        if (!controller) return null;
        const items = controller.buildItems(target.nativeTarget);
        if (!Array.isArray(items)) return null;
        const labels = strings(items);
        const result = previewItem(items);
        if (target.kind === "tree") {
          // The compiler cache retains the tree's translator next to its native controller.
          const translate = findFiberProp(target.anchor, (_props, fiber) => {
            for (const entry of cacheEntries(fiber)) {
              if (!Array.isArray(entry)) continue;
              const index = entry.indexOf(controller);
              if (index >= 2 && entry[index - 2] === target.root && entry[index - 1] === target.nativeTarget.environmentId &&
                  typeof entry[index + 1] === "function") return entry[index + 1];
            }
            return null;
          });
          const label = (key) => translate?.(english[key]) || labels[key];
          result.push({ id: "copy-path", label: label("copy") }, { id: "copy-mention", label: label("mention") },
            { id: "add-to-chat", label: label("add") });
        }
        return {
          items: result,
          activate(id) {
            if (id === "copy-path") return copyText(target.path);
            if (id === "copy-mention" || id === "add-to-chat") {
              const mention = fileMention(target.hostFolder ? target.path : target.nativeTarget.filePath);
              if (id === "copy-mention") return copyText(mention);
              const draft = composerRef(target.anchor);
              if (!draft?.current?.insertTextAtEnd(mention + " ", { ensureLeadingBoundary: true })) throw new Error(labels.composer);
              return;
            }
            return controller.activate(id, target.nativeTarget);
          },
        };
      }

      function fileMention(path) {
        const name = path.split(/[\\/]/).at(-1).replace(/[\\[\]*_~&]/g, (char) =>
          char === "[" ? "&#91;" : char === "]" ? "&#93;" : "\\" + char);
        let href = encodeURI(path).replace(/[()&#?\\]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase());
        if (!absolute(path) && !path.includes("/")) href = "./" + href;
        return "[" + name + "](" + href + ")";
      }

      async function copyText(value) {
        if (!navigator.clipboard?.writeText) throw new Error(strings().clipboard);
        if (typeof value !== "string" && navigator.clipboard.write && typeof ClipboardItem === "function") {
          return navigator.clipboard.write([new ClipboardItem({ "text/plain": Promise.resolve(value).then((text) => new Blob([text], { type: "text/plain" })) })]);
        }
        await navigator.clipboard.writeText(await value);
      }

      function styleMenuRow(button, baseColor) {
        const sync = () => {
          const active = button.matches(":focus, :hover");
          button.style.background = active ? "var(--accent)" : "transparent";
          button.style.color = active ? "var(--contrast-accent-foreground)" : baseColor;
        };
        button.addEventListener("mouseenter", () => { button.focus({ preventScroll: true }); sync(); });
        for (const event of ["mouseleave", "focus", "blur"]) button.addEventListener(event, sync);
        sync();
      }

      function plainWebCopy(target) {
        const output = document.implementation.createHTMLDocument(target.path.split(/[\\/]/).at(-1));
        const safeTags = new Set("a article blockquote br code dd del details div dl dt em h1 h2 h3 h4 h5 h6 hr img kbd li ol p pre s section span strong sub summary sup table tbody td th thead tr ul".split(" "));
        function transplant(node, parent) {
          if (node.nodeType === Node.TEXT_NODE) { parent.append(node.textContent); return; }
          if (node.nodeType !== Node.ELEMENT_NODE) return;
          const name = node.localName;
          if (["script", "style", "iframe", "object", "svg", "button", "form"].includes(name)) return;
          const child = safeTags.has(name) ? output.createElement(name) : parent;
          if (child !== parent) {
            for (const key of name === "img" ? ["src", "alt"] : name === "a" ? ["href"] : []) {
              const value = key === "src" ? node.currentSrc || node.getAttribute(key) : node.getAttribute(key);
              if (value == null) continue;
              if (key === "alt" || key === "href" && value.startsWith("#")) child.setAttribute(key, value);
              else {
                try {
                  const url = new URL(value, document.baseURI);
                  if (url.protocol === "https:" || url.protocol === "http:") child.setAttribute(key, url.href);
                } catch { /* Invalid URL. */ }
              }
            }
            parent.append(child);
          }
          for (const inner of node.childNodes) transplant(inner, child);
        }
        const charset = output.createElement("meta");
        charset.setAttribute("charset", "utf-8");
        const policy = output.createElement("meta");
        policy.httpEquiv = "Content-Security-Policy";
        policy.content = "default-src 'none'; style-src 'unsafe-inline'; img-src http: https:; base-uri 'none'";
        const style = output.createElement("style");
        const dark = document.documentElement.classList.contains("dark");
        style.textContent = "html{color-scheme:" + (dark ? "dark" : "light") +
          ";background:Canvas;color:CanvasText}body{margin:3rem auto;padding:0 1rem;max-width:76ch;font:16px/1.65 system-ui}img{max-width:100%}pre{overflow:auto;padding:1rem;background:color-mix(in srgb,CanvasText 7%,Canvas);border-radius:8px}td,th{border:1px solid GrayText;padding:.3em .6em}table{border-collapse:collapse}";
        output.head.prepend(charset, policy, style);
        for (const breadcrumbs of document.querySelectorAll("[data-file-breadcrumbs]")) {
          const bar = breadcrumbs.closest("[data-surface-subheader]");
          if (!bar || !visible(bar) || normalize(toolbarTarget(breadcrumbs)?.path || "") !== normalize(target.path)) continue;
          const surface = bar.closest("[data-right-panel-surface-content]") || bar.parentElement;
          const content = [...surface.querySelectorAll(".chat-markdown, [data-markdown-rendered]")].find(visible);
          if (!content) continue;
          transplant(content, output.body);
          return new Blob(["<!doctype html>", output.documentElement.outerHTML], { type: "text/html;charset=utf-8" });
        }
        return null;
      }

      function mount(ctx) {
        const bypassEvents = new WeakSet();
        const abort = new AbortController();
        const urls = new Map();
        const menuButtons = new Set();
        let raf = 0, pendingMenu = null, closeFallback = null;
        const toolbarTargets = new Map();
        const eventOptions = { capture: true, signal: abort.signal };

        function report(error) {
          if (!abort.signal.aborted) ctx.toast(error?.message || strings().unavailable);
        }

        async function openPreview(target) {
          if (abort.signal.aborted) return;
          const host = window.__t3pmHostBridge;
          if (!host || host.version !== 1) {
            const blob = plainWebCopy(target);
            if (!blob) { ctx.toast(strings().webUnavailable); return; }
            const url = URL.createObjectURL(blob);
            urls.set(url, setTimeout(() => { URL.revokeObjectURL(url); urls.delete(url); }, 60000));
            window.open(url, "_blank", "noopener,noreferrer");
            return;
          }

          let path = target.path;
          let hash = target.hash;
          if (target.props?.resolveCopyPaths) {
            try {
              const { fullPath } = await target.props.resolveCopyPaths();
              const resolved = markdownPath(fullPath);
              if (resolved && absolute(resolved.path)) {
                path = resolved.path;
                hash ||= resolved.hash;
              }
            } catch { /* Fall back to the path already resolved by T3. */ }
          }
          if (!absolute(path)) throw new Error(strings().unavailable);
          const base = host.previewBaseUrl;
          if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(base) || !/^[a-f0-9]{64}$/.test(host.token)) throw new Error(strings().unavailable);
          const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
          const response = await fetch(base + "/api/md/open", {
            method: "POST", credentials: "omit", redirect: "error", signal: abort.signal,
            headers: { "Content-Type": "application/json", "X-T3PM-Token": host.token },
            body: JSON.stringify({ filePath: path, workspaceRoot: workspaceFor(path, target.root), theme }),
          });
          const data = await response.json();
          if (!response.ok || !data.ok || !/^[a-f0-9]{24}$/.test(data.docId || "")) throw new Error(data.error || strings().unavailable);
          const url = base + "/view/" + data.docId + "/?theme=" + theme + (hash || "");
          if (abort.signal.aborted) return;
          if (typeof window.desktopBridge?.openExternal === "function") {
            if (await window.desktopBridge.openExternal(url) === false) throw new Error(strings().unavailable);
          } else window.open(url, "_blank", "noopener,noreferrer");
          if (!abort.signal.aborted) ctx.toast(strings().opened);
        }

        function showFallback(items, point, activate) {
          closeFallback?.();
          const focused = document.activeElement;
          const groups = [];
          const listeners = new AbortController();
          function close(restore = true) {
            for (const menu of groups) menu.remove();
            listeners.abort();
            closeFallback = null;
            if (restore && focused?.isConnected) focused.focus({ preventScroll: true });
          }
          function show(entries, x, y, depth = 0) {
            while (groups.length > depth) groups.pop().remove();
            const menu = document.createElement("div");
            groups.push(menu);
            menu.setAttribute("role", "menu");
            menu.className = "dropdown-glass fixed z-[10000] min-w-32 max-w-sm rounded-lg text-popover-foreground outline-none";
            menu.style.cssText = "position:fixed;z-index:10000;min-width:8rem;max-width:24rem;max-height:calc(100vh - 8px);overflow:auto;border-radius:var(--radius-lg);background:var(--popover);color:var(--contrast-popover-foreground);padding:.25rem;";
            for (const item of entries) {
              const button = document.createElement("button");
              button.type = "button";
              button.setAttribute("role", "menuitem");
              button.tabIndex = -1;
              button.disabled = item.disabled === true;
              button.style.cssText = "display:flex;width:100%;min-height:1.75rem;align-items:center;gap:.5rem;border:0;border-radius:var(--radius-sm);background:transparent;padding:.25rem .5rem;color:var(--contrast-foreground);font:inherit;font-size:.875rem;text-align:left;cursor:default;";
              if (item.iconImage) {
                const icon = document.createElement("img");
                icon.src = item.iconImage;
                icon.alt = "";
                icon.className = "size-4 shrink-0";
                button.append(icon);
              }
              button.append(item.label);
              if (item.children?.length) {
                button.setAttribute("aria-haspopup", "menu");
                button.append(" ›");
              }
              styleMenuRow(button, "var(--contrast-foreground)");
              button.addEventListener("click", () => {
                if (item.children?.length) {
                  const box = button.getBoundingClientRect();
                  show(item.children, box.right + 4, box.top, depth + 1);
                } else {
                  close();
                  void activate(item.id).catch(report);
                }
              });
              menu.append(button);
            }
            document.body.append(menu);
            menu.style.left = Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 4)) + "px";
            menu.style.top = Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 4)) + "px";
            menu.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
            menu.addEventListener("keydown", (event) => {
              const rows = [...menu.querySelectorAll("button:not(:disabled)")];
              const index = rows.indexOf(document.activeElement);
              const offset = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
              if (offset && rows.length) {
                event.preventDefault();
                rows[(index + offset + rows.length) % rows.length].focus();
              } else if (event.key === "Escape" || event.key === "Tab") close();
              else if (event.key === "ArrowRight") rows[index]?.click();
            });
          }
          closeFallback = close;
          document.addEventListener("pointerdown", (event) => {
            if (!groups.some((menu) => menu.contains(event.target))) close(false);
          }, { capture: true, signal: listeners.signal });
          window.addEventListener("blur", () => close(false), { signal: listeners.signal });
          show(items, point.x, point.y);
        }

        async function onContextMenu(event) {
          pendingMenu = null;
          if (event.shiftKey || bypassEvents.has(event)) return;
          const target = eventTarget(event);
          if (!target) return;
          const bridge = window.desktopBridge;
          if (!bridge) {
            pendingMenu = { target, at: performance.now(), old: new Set(document.querySelectorAll(menuSelector)) };
            schedule();
            return;
          }
          if (typeof bridge.showContextMenu !== "function") return;
          const composedTarget = event.composedPath()[0];
          if (!composedTarget?.dispatchEvent) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          let menu;
          try { menu = nativeMenu(target); } catch { /* A changed controller can use the original event path. */ }
          const labels = strings();
          const items = menu?.items || [
            { id: previewId, label: labels.preview }, { id: "t3pm:copy", label: labels.full },
            { id: "t3pm:original", label: labels.original },
          ];
          const activate = async (id) => {
            if (!id || abort.signal.aborted) return;
            if (id === previewId) return openPreview(target);
            if (id === "t3pm:copy") return copyText(target.path);
            if (id === "t3pm:original") {
              const replay = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, composed: true,
                button: 2, clientX: event.clientX, clientY: event.clientY, screenX: event.screenX, screenY: event.screenY });
              bypassEvents.add(replay);
              composedTarget.dispatchEvent(replay);
              return;
            }
            return menu?.activate(id);
          };
          let point = { x: event.clientX, y: event.clientY };
          if (!point.x && !point.y && composedTarget instanceof Element) {
            const bounds = composedTarget.getBoundingClientRect();
            point = { x: bounds.left, y: bounds.bottom };
          }
          let id;
          const source = event.clientX || event.clientY ? "mouse" : "keyboard";
          try { id = await bridge.showContextMenu(items, point, source); }
          catch {
            if (!abort.signal.aborted) showFallback(items, point, activate);
            return;
          }
          void activate(id).catch(report);
        }

        function syncWebMenu() {
          for (const button of menuButtons) if (!button.isConnected) menuButtons.delete(button);
          if (!pendingMenu) return;
          if (performance.now() - pendingMenu.at > 1500) { pendingMenu = null; return; }
          const menu = [...document.querySelectorAll(menuSelector)].find((element) => !pendingMenu.old.has(element));
          if (!menu) return;
          const rows = [...menu.querySelectorAll('button[role="menuitem"],button[role="menuitemradio"]')];
          const open = rows.find((row) => openLabel.test(row.querySelector("span")?.textContent?.trim() || row.textContent.trim()));
          const model = open || rows.find((row) => !row.disabled);
          if (!model) return;
          const { target } = pendingMenu;
          pendingMenu = null;
          const button = document.createElement("button");
          button.type = "button";
          button.tabIndex = model.tabIndex;
          button.className = model.className;
          button.style.cssText = model.style.cssText;
          button.setAttribute("role", "menuitem");
          button.setAttribute(menuMarker, "true");
          const label = document.createElement("span");
          label.className = model.querySelector("span.min-w-0")?.className || "";
          label.textContent = strings(rows.map((row) => ({ label: row.textContent }))).preview;
          if (rows.some((row) => row.querySelector("svg:not([data-context-menu-chevron])"))) {
            button.append(svgGlobe("size-4.5 shrink-0 sm:size-4 text-muted-foreground"));
          }
          button.append(label);
          styleMenuRow(button, model.style.color || "var(--contrast-foreground)");
          button.addEventListener("click", () => {
            // Run while the user's activation is still available for the Blob popup.
            void openPreview(target).catch(report);
            button.focus({ preventScroll: true });
            button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
          });
          if (open) open.after(button);
          else model.before(button);
          menuButtons.add(button);
        }

        function syncToolbars() {
          const mounted = new Set();
          for (const breadcrumbs of document.querySelectorAll("[data-file-breadcrumbs]")) {
            const bar = breadcrumbs.closest("[data-surface-subheader]");
            if (!bar || !visible(bar)) continue;
            const target = toolbarTarget(breadcrumbs);
            if (!target) continue;
            let button = bar.querySelector("[" + toolbarMarker + "]");
            const siblings = [...bar.querySelectorAll("button")].filter((node) =>
              !node.hasAttribute(toolbarMarker) && !breadcrumbs.contains(node) && node.querySelector("svg"));
            const explorer = siblings.find((node) => /(?:file explorer|文件资源管理器|文件浏览器|檔案總管)/i.test(
              (node.getAttribute("aria-label") || "") + " " + (node.title || "")));
            const model = explorer || siblings.at(-1);
            if (!model) continue;
            if (!button) {
              button = document.createElement("button");
              button.type = "button";
              button.setAttribute(toolbarMarker, "true");
              button.append(svgGlobe("size-3.5"));
              button.addEventListener("click", () => {
                const current = toolbarTarget(breadcrumbs);
                if (current) void openPreview(current).catch(report);
              });
              if (explorer) explorer.before(button);
              else model.after(button);
            }
            if (button.className !== model.className) button.className = model.className;
            const label = strings(siblings.map((node) => ({ label: node.getAttribute("aria-label") || node.title }))).preview;
            if (button.title !== label + " (Alt+M)") {
              button.title = label + " (Alt+M)";
              button.setAttribute("aria-label", button.title);
            }
            toolbarTargets.set(button, { ...target, bar });
            mounted.add(button);
          }
          for (const button of toolbarTargets.keys()) {
            if (!mounted.has(button)) { button.remove(); toolbarTargets.delete(button); }
          }
        }

        function schedule() {
          if (raf || abort.signal.aborted) return;
          raf = requestAnimationFrame(() => {
            raf = 0;
            syncWebMenu();
            syncToolbars();
          });
        }

        const observer = new MutationObserver(schedule);
        observer.observe(document.documentElement, {
          subtree: true, childList: true, characterData: true, attributes: true,
          attributeFilter: ["hidden", "aria-hidden", "data-current-file-crumb", "data-context-menu", "lang", "title"],
        });
        window.addEventListener("contextmenu", (event) => void onContextMenu(event).catch(report), eventOptions);
        window.addEventListener("keydown", (event) => {
          if (!event.altKey || event.shiftKey || event.ctrlKey || event.metaKey || event.isComposing || event.repeat ||
              event.key.toLowerCase() !== "m") return;
          const available = [...toolbarTargets.values()].filter(({ bar }) => visible(bar));
          const current = available.find(({ bar }) => bar.parentElement?.contains(document.activeElement)) || available[0];
          if (!current) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          void openPreview(current).catch(report);
        }, eventOptions);
        window.addEventListener("resize", schedule, { signal: abort.signal });
        schedule();
        return () => {
          abort.abort();
          observer.disconnect();
          if (raf) cancelAnimationFrame(raf);
          closeFallback?.(false);
          for (const node of [...toolbarTargets.keys(), ...menuButtons]) node.remove();
          toolbarTargets.clear();
          menuButtons.clear();
          for (const [url, timer] of urls) { clearTimeout(timer); URL.revokeObjectURL(url); }
          urls.clear();
        };
      }

      window.T3PM?.register({
        id: "md-browser-preview",
        name: "Markdown 浏览器网页预览",
        version: "1.2.0",
        description: "在文件树、Diff、聊天文件链接或文件预览顶栏中打开 Markdown 网页预览。",
        file: "plugins/md-browser-preview.js",
        shortcut: "Alt+M",
        defaultEnabled: true,
        mount,
      });
    })();

    } catch (err) { console.error("[T3PM] Failed loading " + "md-browser-preview.js", err); }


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
