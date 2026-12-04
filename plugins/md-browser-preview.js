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
