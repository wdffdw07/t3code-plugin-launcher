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
