(() => {
  "use strict";

  const root = document.documentElement;
  const themeKey = "t3md-theme";
  const widthKey = "t3md-wide";
  const query = new URLSearchParams(location.search);
  const validTheme = (value) => value === "light" || value === "dark";
  const contentId = /^\/view\/([a-f0-9]{24})\/$/.exec(location.pathname)?.[1];

  function readPreference(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function savePreference(key, value) {
    try { localStorage.setItem(key, value); } catch { /* Private browsing can disable storage. */ }
  }

  const initialTheme = query.get("theme");
  const savedTheme = readPreference(themeKey);
  root.dataset.theme = validTheme(initialTheme) ? initialTheme : validTheme(savedTheme) ? savedTheme :
    matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  root.dataset.wide = String(readPreference(widthKey) === "true");

  const resources = new Map();
  const cdn = ["https://cdn.jsdelivr.net/npm/", "https://unpkg.com/"];
  const files = (local, remote, integrity) => [
    { url: "/__t3md/vendor/" + local },
    ...cdn.map((base) => ({ url: base + remote, integrity })),
  ];
  const highlightScript = files("highlight/highlight.min.js", "@highlightjs/cdn-assets@11.12.0/highlight.min.js",
    "sha384-wjfDDhOPPdjtva8vWBhWeVprSpmxisEu5aYT3q1JyACqXpdKpo3PWZTMVq24MBix");
  const highlightStyles = {
    light: files("highlight/styles/github.min.css", "@highlightjs/cdn-assets@11.12.0/styles/github.min.css",
      "sha384-eFTL69TLRZTkNfYZOLM+G04821K1qZao/4QLJbet1pP4tcF+fdXq/9CdqAbWRl/L"),
    dark: files("highlight/styles/github-dark.min.css", "@highlightjs/cdn-assets@11.12.0/styles/github-dark.min.css",
      "sha384-wH75j6z1lH97ZOpMOInqhgKzFkAInZPPSPlZpYKYTOqsaizPvhQZmAtLcPKXpLyH"),
  };
  const katexScript = files("katex/katex.min.js", "katex@0.19.1/dist/katex.min.js",
    "sha384-a1WQdjRj162i159OYq041X6I4K8NenkrI09LlPmiHg0YOb7CR+wJOraXwK9abpnE");
  const katexStyle = files("katex/katex.min.css", "katex@0.19.1/dist/katex.min.css",
    "sha384-WwGtaC6ywCHxA5cstpj/3+xIZvTez8dq2IcBQaXRkenHZ7FVVq1ZROtURwfbtTlG");
  const mermaidScript = files("mermaid/mermaid.min.js", "mermaid@11.17.2/dist/mermaid.min.js",
    "sha384-EOXBFmc3gx5mb+vn0vPvvGqACToJD24hhacX5Yx+8NUUQrHIle/Qi5Bg9o3zKwW2");

  function loadResource(resource, type) {
    const key = type + ":" + resource.url;
    if (resources.has(key)) return resources.get(key);
    if (/^https?:\/\//i.test(resource.url) && !resource.integrity) {
      return Promise.reject(new Error("Missing SRI integrity for remote resource"));
    }
    const pending = new Promise((resolve, reject) => {
      let element;
      const timer = setTimeout(() => fail(new Error("Resource timed out")), 8000);
      function fail(error) {
        clearTimeout(timer);
        element?.remove();
        reject(error);
      }
      function done(value) {
        clearTimeout(timer);
        resolve(value);
      }
      element = document.createElement(type === "style" ? "link" : "script");
      if (resource.integrity) {
        element.integrity = resource.integrity;
        element.crossOrigin = "anonymous";
      }
      if (type === "style") {
        element.rel = "stylesheet";
        element.href = resource.url;
      } else element.src = resource.url;
      element.onload = () => done(element);
      element.onerror = () => fail(new Error("Resource unavailable"));
      document.head.append(element);
    });
    resources.set(key, pending);
    return pending;
  }

  async function loadResourceWithFallback(candidates, type, select = (loaded) => loaded) {
    for (const resource of candidates) {
      try {
        const result = select(await loadResource(resource, type));
        if (result) return result;
      } catch { /* Continue to the next source. */ }
    }
    return null;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const byId = (id) => document.getElementById(id);
    const article = byId("md-content");
    const source = byId("md-source");
    const frontmatter = byId("frontmatter");
    const status = byId("status");
    const sidebar = byId("toc-sidebar");
    const tocLinks = byId("toc-links");
    const lightbox = byId("lightbox");
    const lightboxContent = byId("lightbox-content");
    const toolbar = document.querySelector(".toolbar");
    const mobile = matchMedia("(max-width: 820px)");
    const apiRoot = "/api/doc/" + contentId;
    let current = null, parsed = null, etag = null;
    let timer, noticeTimer, scrollFrame, headingsObserver;
    let live = true, running = false, missing = false, showingSource = false;
    let tocOpen = !mobile.matches, toolbarHeight = toolbar.offsetHeight;
    let zoom = 1, lightboxWidth = 0;
    let renderVersion = 0, themeVersion = 0, diagramIndex = 0;
    let activeHighlight, activeToc;
    let diagrams = Promise.resolve();
    const diagramUrls = new Set();

    function showStatus(message, isError = false) {
      status.textContent = message;
      status.hidden = !message;
      status.toggleAttribute("data-error", isError);
    }

    function notify(message) {
      const notice = byId("notice");
      notice.textContent = message;
      notice.hidden = false;
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => { notice.hidden = true; }, 2200);
    }

    async function copy(text) {
      try {
        await navigator.clipboard.writeText(text);
        notify("Copied");
      } catch {
        notify("Clipboard unavailable");
      }
    }

    async function request(action, body) {
      const params = { cache: "no-store", signal: AbortSignal.timeout(5000) };
      if (body) Object.assign(params, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const response = await fetch(apiRoot + "/" + action, params);
      const data = await response.json();
      if (!response.ok || data.ok !== true) throw new Error(data.error || "Preview request failed");
      return data;
    }

    function splitLink(url) {
      const hashAt = url.indexOf("#");
      const hash = hashAt >= 0 ? url.slice(hashAt) : "";
      const encoded = (hashAt >= 0 ? url.slice(0, hashAt) : url).split("?")[0];
      try { return { path: decodeURIComponent(encoded), hash }; }
      catch { return { path: encoded, hash }; }
    }

    function getHeading() {
      let hash = location.hash.slice(1);
      try { hash = decodeURIComponent(hash); } catch { /* Keep the original fragment. */ }
      return hash ? document.getElementById(hash) : null;
    }

    function setActiveToc(id) {
      if (activeToc === id) return;
      activeToc = id;
      for (const link of tocLinks.children) {
        if (link.dataset.heading === id) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      }
    }

    function updateScrollspy() {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = null;
        if (sidebar.hidden || !parsed?.toc.length) return;
        let active = parsed.toc[0].id;
        for (const { id } of parsed.toc) {
          if (document.getElementById(id)?.getBoundingClientRect().top > toolbarHeight + 28) break;
          active = id;
        }
        setActiveToc(active);
      });
    }

    function observeHeadings() {
      headingsObserver?.disconnect();
      headingsObserver = new IntersectionObserver(updateScrollspy, { rootMargin: "-" + (toolbarHeight + 10) + "px 0px -65% 0px" });
      for (const { id } of parsed?.toc || []) {
        const heading = document.getElementById(id);
        if (heading) headingsObserver.observe(heading);
      }
      updateScrollspy();
    }

    function updateToc() {
      const available = Boolean(parsed?.toc.length) && !showingSource;
      byId("toc-toggle").disabled = !available;
      sidebar.hidden = !available || !tocOpen;
      byId("toc-toggle").setAttribute("aria-expanded", String(!sidebar.hidden));
      updateScrollspy();
    }

    function renderToc(entries) {
      const baseline = entries.reduce((level, entry) => Math.min(level, entry.level), 6);
      const links = entries.map(({ id, text, level }) => {
        const link = document.createElement("a");
        link.href = "#" + encodeURIComponent(id);
        link.dataset.heading = id;
        link.textContent = text || "Section";
        link.style.setProperty("--indent", level - baseline);
        return link;
      });
      tocLinks.replaceChildren(...links);
      activeToc = null;
      updateToc();
      observeHeadings();
    }

    function prepareImages(scope) {
      for (const image of scope.querySelectorAll("img")) {
        if (image.closest("a")) continue;
        image.dataset.zoom = "true";
        image.tabIndex = 0;
        image.title ||= "Click to enlarge";
      }
    }

    function prepareCode() {
      for (const code of article.querySelectorAll("pre > code")) {
        const value = code.textContent;
        const pre = code.parentElement;
        const block = document.createElement("div");
        block.className = "code-block";
        const bar = document.createElement("div");
        bar.className = "code-bar";
        const language = document.createElement("span");
        language.textContent = code.className.replace(/^language-/, "") || "Text";
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Copy";
        button.setAttribute("aria-label", "Copy code");
        button.addEventListener("click", () => void copy(value));
        bar.append(language, button);
        pre.before(block);
        block.append(bar, pre);
      }
    }

    async function setHighlightTheme(version = themeVersion) {
      const candidates = root.dataset.theme === "dark" ? highlightStyles.dark : highlightStyles.light;
      const style = await loadResourceWithFallback(candidates, "style",
        (element) => {
          if (element !== activeHighlight) element.disabled = true;
          return element;
        });
      if (version !== themeVersion || !style) return;
      if (activeHighlight) activeHighlight.disabled = true;
      style.disabled = false;
      activeHighlight = style;
    }

    function enhancementStatus(element, message) {
      let label = element.querySelector(".enhancement-status");
      if (!label) {
        label = document.createElement("p");
        label.className = "enhancement-status";
        element.prepend(label);
      }
      label.textContent = message;
    }

    function releaseDiagrams() {
      if (lightbox.open) lightbox.close();
      for (const url of diagramUrls) URL.revokeObjectURL(url);
      diagramUrls.clear();
    }

    function renderDiagrams(version = renderVersion, theme = themeVersion) {
      const elements = [...article.querySelectorAll(".t3md-mermaid")];
      if (!elements.length) return;
      diagrams = diagrams.catch(() => {}).then(async () => {
        if (version !== renderVersion || theme !== themeVersion) return;
        const engine = await loadResourceWithFallback(mermaidScript, "script", () => globalThis.mermaid);
        if (version !== renderVersion || theme !== themeVersion) return;
        if (!engine) {
          for (const element of elements) enhancementStatus(element, "Diagram renderer unavailable");
          return;
        }
        engine.initialize({ startOnLoad: false, securityLevel: "strict", htmlLabels: false,
          theme: root.dataset.theme === "dark" ? "dark" : "neutral", maxTextSize: 50000 });
        releaseDiagrams();
        for (const element of elements) {
          if (version !== renderVersion || theme !== themeVersion) return;
          element.querySelector("img")?.remove();
          try {
            // Diagram text does not override the renderer's configuration or theme.
            const value = element.dataset.source.replace(/^\s*---[ \t]*\n[\s\S]*?\n---[ \t]*(?:\n|$)/, "")
              .replace(/%%\{[\s\S]*?\}%%/g, "");
            const { svg } = await engine.render("t3md-diagram-" + (++diagramIndex), value);
            if (version !== renderVersion || theme !== themeVersion) return;
            const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
            diagramUrls.add(url);
            const image = document.createElement("img");
            image.src = url;
            image.alt = "Mermaid diagram";
            element.prepend(image);
            element.querySelector(".enhancement-status")?.remove();
            prepareImages(element);
          } catch {
            if (version === renderVersion && theme === themeVersion) enhancementStatus(element, "Diagram could not be rendered");
          }
        }
      });
    }

    function enhance(version) {
      if (parsed.hasCode) {
        void setHighlightTheme();
        void loadResourceWithFallback(highlightScript, "script", () => globalThis.hljs).then((engine) => {
          if (!engine || version !== renderVersion) return;
          for (const code of article.querySelectorAll(".code-block pre > code")) {
            const language = code.className.replace(/^language-/, "");
            try {
              if (!language || engine.getLanguage(language)) engine.highlightElement(code);
            } catch { /* Keep the original source. */ }
          }
        });
      }
      if (parsed.hasMath) {
        void Promise.all([loadResourceWithFallback(katexScript, "script", () => globalThis.katex),
          loadResourceWithFallback(katexStyle, "style")]).then(([engine, style]) => {
          if (version !== renderVersion) return;
          for (const element of article.querySelectorAll(".t3md-math-inline, .t3md-math-display")) {
            if (!engine || !style) {
              element.title = "Math renderer unavailable. Showing TeX source.";
              continue;
            }
            try {
              engine.render(element.dataset.source, element, { displayMode: element.classList.contains("t3md-math-display"), trust: false, maxExpand: 500, maxSize: 24 });
            } catch {
              element.textContent = element.dataset.source;
              element.title = "Formula could not be rendered. Showing TeX source.";
            }
          }
        });
      }
      if (parsed.hasMermaid) renderDiagrams(version);
    }

    function render(data) {
      const version = ++renderVersion;
      const scroll = scrollY;
      const first = current === null;
      current = data;
      etag = data.etag;
      document.title = data.fileName;
      byId("file-name").textContent = data.fileName;
      const path = byId("copy-path");
      path.textContent = data.filePath;
      path.title = "Copy file path · " + data.filePath;
      path.disabled = false;
      byId("copy-markdown").disabled = false;
      releaseDiagrams();
      parsed = globalThis.T3MdParser.parseMarkdown(data.content, {
        resolveAssetUrl: (url) => apiRoot + "/asset?p=" + encodeURIComponent(splitLink(url).path),
        resolveMdLink: (url) => ({ href: "#", path: url }),
      });
      article.innerHTML = parsed.html;
      source.textContent = data.content;
      const details = [];
      for (const [key, value] of parsed.frontmatter) {
        const term = document.createElement("dt");
        const description = document.createElement("dd");
        term.textContent = key;
        description.textContent = value;
        details.push(term, description);
      }
      frontmatter.replaceChildren(...details);
      updateMode();
      renderToc(parsed.toc);
      prepareCode();
      prepareImages(article);
      showStatus("");
      if (first) getHeading()?.scrollIntoView();
      else scrollTo(0, scroll);
      enhance(version);
    }

    function schedulePoll(delay = 1000) {
      clearTimeout(timer);
      if (live && !document.hidden) timer = setTimeout(() => void poll(), delay);
    }

    async function poll() {
      if (running || document.hidden || !live) return;
      running = true;
      try {
        const meta = await request("meta");
        if (!meta.exists) {
          missing = true;
          showStatus("File is missing. Waiting for it to return.", true);
          byId("live").dataset.state = "error";
        } else {
          if (meta.etag !== etag || missing) render(await request("content"));
          missing = false;
          showStatus("");
          delete byId("live").dataset.state;
        }
      } catch (error) {
        showStatus(error.message === "Preview not found" ? "This preview has expired. Reopen it from T3 Code." :
          "Preview server unavailable. Retrying when this tab is visible.", true);
        byId("live").dataset.state = "error";
      } finally {
        running = false;
        schedulePoll();
      }
    }

    function updateMode() {
      article.hidden = showingSource;
      source.hidden = !showingSource;
      frontmatter.hidden = showingSource || !parsed?.frontmatter.length;
      byId("mode").textContent = showingSource ? "Preview" : "Source";
      byId("mode").setAttribute("aria-pressed", String(showingSource));
      updateToc();
    }

    function updateThemeButton() {
      const dark = root.dataset.theme === "dark";
      byId("theme").textContent = dark ? "Light" : "Dark";
      byId("theme").title = dark ? "Switch to light theme" : "Switch to dark theme";
    }

    function setZoom(value) {
      zoom = Math.max(.25, Math.min(5, value));
      lightboxContent.style.setProperty("--zoom-width", (lightboxWidth * zoom) + "px");
    }

    function openImage(image) {
      if (!image.currentSrc || !image.naturalWidth || lightbox.open) return;
      const clone = new Image();
      clone.src = image.currentSrc;
      clone.alt = image.alt;
      lightboxContent.replaceChildren(clone);
      lightbox.showModal();
      lightboxWidth = Math.min(image.naturalWidth, lightboxContent.clientWidth - 32);
      setZoom(1);
    }

    byId("copy-path").addEventListener("click", () => void copy(current.filePath));
    byId("copy-markdown").addEventListener("click", () => void copy(current.content));
    byId("print").addEventListener("click", () => window.print());
    byId("live").addEventListener("click", () => {
      live = !live;
      byId("live").setAttribute("aria-pressed", String(live));
      byId("live").title = live ? "Pause live reload" : "Resume live reload";
      byId("live-label").textContent = live ? "Live" : "Paused";
      if (live) schedulePoll(0);
      else clearTimeout(timer);
    });
    byId("toc-toggle").addEventListener("click", () => { tocOpen = !tocOpen; updateToc(); });
    byId("width").setAttribute("aria-pressed", root.dataset.wide);
    byId("width").addEventListener("click", () => {
      root.dataset.wide = String(root.dataset.wide !== "true");
      byId("width").setAttribute("aria-pressed", root.dataset.wide);
      savePreference(widthKey, root.dataset.wide);
    });
    updateThemeButton();
    byId("theme").addEventListener("click", () => {
      themeVersion += 1;
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      const url = new URL(location.href);
      url.searchParams.set("theme", root.dataset.theme);
      history.replaceState(null, "", url);
      savePreference(themeKey, root.dataset.theme);
      updateThemeButton();
      if (parsed?.hasCode) void setHighlightTheme();
      if (parsed?.hasMermaid) renderDiagrams();
    });
    byId("mode").addEventListener("click", () => { showingSource = !showingSource; updateMode(); });
    byId("close-lightbox").addEventListener("click", () => lightbox.close());
    byId("zoom-out").addEventListener("click", () => setZoom(zoom / 1.25));
    byId("zoom-in").addEventListener("click", () => setZoom(zoom * 1.25));
    lightbox.addEventListener("click", (event) => { if (event.target === lightbox) lightbox.close(); });
    lightbox.addEventListener("close", () => lightboxContent.replaceChildren());
    article.addEventListener("keydown", (event) => {
      if ((event.key === "Enter" || event.key === " ") && event.target.matches("img[data-zoom]")) {
        event.preventDefault();
        openImage(event.target);
      }
    });
    article.addEventListener("click", async (event) => {
      const link = event.target.closest("a[data-t3md-link]");
      if (!link) {
        if (event.target.matches("img[data-zoom]")) openImage(event.target);
        return;
      }
      event.preventDefault();
      try {
        const { path, hash } = splitLink(link.dataset.t3mdLink);
        const data = await request("follow-link", { path, theme: root.dataset.theme });
        const destination = new URL(data.url);
        if (destination.origin !== location.origin || !/^\/view\/[a-f0-9]{24}\/$/.test(destination.pathname)) throw new Error("Invalid preview link");
        destination.hash = hash;
        location.assign(destination);
      } catch (error) { notify(error.message); }
    });
    tocLinks.addEventListener("click", (event) => {
      if (mobile.matches && event.target.closest("a")) { tocOpen = false; updateToc(); }
    });
    mobile.addEventListener("change", () => { tocOpen = !mobile.matches; updateToc(); });
    new ResizeObserver(() => {
      if (toolbar.offsetHeight === toolbarHeight) return;
      toolbarHeight = toolbar.offsetHeight;
      root.style.setProperty("--toolbar-height", toolbarHeight + "px");
      observeHeadings();
    }).observe(toolbar);
    window.addEventListener("scroll", updateScrollspy, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) clearTimeout(timer);
      else schedulePoll(0);
    });
    root.style.setProperty("--toolbar-height", toolbarHeight + "px");
    updateMode();

    if (!contentId) {
      showStatus("Open a Markdown file from T3 Code to start a preview.", true);
      return;
    }
    running = true;
    void request("content").then(render).catch((error) => {
      showStatus(error.message, true);
      byId("live").dataset.state = "error";
    }).finally(() => {
      running = false;
      schedulePoll();
    });
  });
})();
