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
