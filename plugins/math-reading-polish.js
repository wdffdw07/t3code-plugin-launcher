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
