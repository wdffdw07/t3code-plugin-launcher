import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import http from "node:http";
import { createConnection } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { startPreviewServer } from "../host/preview-server.mjs";
import { attachWsFrameParser, completeWsHandshake, replyToCdpMetadata, sendWsText } from "./smoke-native-host.mjs";
import "../preview/md-parser.js";

const rootDir = fileURLToPath(new URL("../", import.meta.url));
const origin = "t3code://app";
const { parseMarkdown } = globalThis.T3MdParser;

function testParser() {
  const source = [
    "---", "title: '预览文档'", "tags:", "  - alpha", "  - beta", "---", "",
    "# 安装步骤", "# 安装步骤", "Other *title*", "============", "",
    "| Left | Center | Right |", "| :--- | :---: | ---: |",
    "| a\\|b | `a|b` | __bold__ |", "",
    "1. Parent", "   - [x] Child", "   - [ ] Another", "2. Sibling", "",
    ...["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"].flatMap((type) => ["> [!" + type + "]", "> Text", ""]),
    "$a_1 + b_2$ and \\(v_i\\) cost $5 and $10.", "",
    "$$", "x_0 = 1", "$$", "", "\\[z_0\\]", "",
    "```mermaid", "graph TD; A-->B", "```", "",
    "~~~~js", "const unsafe = '<script>';", "~~~~", "",
    "![photo](./hello%20world.png) and [Read](../next.MD#some-heading).",
    "<picture><source media=\"(prefers-color-scheme: dark)\" srcset=\"./hello.png\"><img src='./hello.png' width='3' onerror='alert(1)'></picture>",
    "Text[^note] followed by the same note[^note].", "", "[^note]: Note content.",
  ].join("\n");
  const result = parseMarkdown(source, {
    resolveAssetUrl: (url) => "/assets?p=" + encodeURIComponent(url),
    resolveMdLink: (url) => ({ href: "#", path: url }),
  });
  assert.deepEqual(result.frontmatter, [["title", "预览文档"], ["tags", "alpha beta"]]);
  assert.deepEqual(result.toc, [
    { text: "安装步骤", level: 1, id: "安装步骤" },
    { text: "安装步骤", level: 1, id: "安装步骤-1" },
    { text: "Other title", level: 1, id: "other-title" },
  ]);
  assert.match(result.html, /text-align:left">Left.*text-align:center">Center.*text-align:right">Right/);
  assert.match(result.html, /a\|b.*<code>a\|b<\/code>.*<strong>bold<\/strong>/);
  assert.match(result.html, /<ol><li>.*<ul class="t3md-task-list"><li class="t3md-task">.*disabled checked.*disabled>(?! checked)/s);
  for (const type of ["note", "tip", "important", "warning", "caution"]) assert.ok(result.html.includes("t3md-alert-" + type));
  assert.ok(result.hasMath && result.hasCode && result.hasMermaid);
  assert.match(result.html, /data-source="a_1 \+ b_2"/);
  assert.match(result.html, /data-source="v_i"/);
  assert.match(result.html, /cost \$5 and \$10\./);
  assert.match(result.html, /class="t3md-math-display" data-source="x_0 = 1"/);
  assert.match(result.html, /class="t3md-math-display" data-source="z_0"/);
  assert.match(result.html, /class="t3md-mermaid" data-source="graph TD; A--&gt;B"/);
  assert.match(result.html, /class="language-js"/);
  assert.match(result.html, /src="\/assets\?p=\.%2Fhello%2520world\.png"/);
  assert.match(result.html, /srcset="\/assets\?p=\.%2Fhello\.png"/);
  assert.match(result.html, /data-t3md-link="\.\.\/next\.MD#some-heading"/);
  assert.match(result.html, /id="fnref-1-2"/);
  assert.match(result.html, /id="fn-1".*Note content/s);
  assert.ok(result.stats.lines > 20 && result.stats.readingMinutes > 0);

  const untrusted = parseMarkdown([
    "<script>alert(1)</script>", "<iframe src='https://example.test'></iframe>", "<style>p{display:none}</style>",
    "<img src=x onerror=alert(1)>",
    "[x](javascript:alert(1)) [y](vbscript:alert(1)) [z](data:text/html;base64,AAAA)",
    '<a href="jav&#x61;script&colon;alert(1)" onclick="test">link</a>',
    '<img src="data:image/svg+xml;base64,AAA" style="position:fixed" srcset="javascript:bad, https://example.test/photo.png 2x">',
    '<details open><summary>Safe</summary><kbd>X</kbd></details>',
  ].join("\n")).html;
  assert.doesNotMatch(untrusted, /<(?:script|iframe|style)|alert\(1\)|onerror|onclick|javascript|vbscript|data:text|data:image\/svg|style=/i);
  assert.match(untrusted, /<details open><summary>Safe<\/summary><kbd>X<\/kbd><\/details>/);
  assert.match(untrusted, /srcset="https:\/\/example.test\/photo.png 2x"/);
  assert.match(parseMarkdown("$x$ ; ``a ` b``").html, /data-source="x".*<code>a ` b<\/code>/);
  assert.equal(new Set(parseMarkdown("# 你好\n# 你好-1\n# 你好").toc.map(({ id }) => id)).size, 3);
  assert.equal(parseMarkdown("# fn-1").toc[0].id, "heading-fn-1");
  console.log("[test:md] PASS parser · Markdown, math, Mermaid, links and HTML sanitization");
}

function deadline(promise, label, wait = 15000) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Timed out waiting for " + label)), wait); }),
  ]).finally(() => clearTimeout(timer));
}

async function testViewerIntegrity() {
  const viewerSrc = await fs.readFile(path.join(rootDir, "preview", "viewer.js"), "utf8");
  assert.doesNotMatch(viewerSrc, /\bimport\s*\(/, "viewer.js must not dynamically import unverified remote ESM modules");
  assert.ok(viewerSrc.includes("Missing SRI integrity"), "viewer.js must enforce SRI for all remote CDN resources");
  const filesCalls = [...viewerSrc.matchAll(/files\(\s*"[^"]+"\s*,\s*"([^"]+)"(?:\s*,\s*"(sha384-[A-Za-z0-9+/=]+)")?\s*\)/g)];
  assert.ok(filesCalls.length >= 6, "Expected SRI-verified definitions for highlight.js, styles, KaTeX, and Mermaid");
  for (const [, remote, integrity] of filesCalls) {
    assert.ok(integrity && integrity.startsWith("sha384-"), "Missing sha384 SRI for remote resource: " + remote);
  }
  console.log("[test:md] PASS viewer · strict SHA-384 SRI enforced on all remote CDN scripts/styles");
}

async function captureHost(mode, exe, previewPortOverride = "0") {
  const sockets = new Map();
  const pageUrl = origin + "/workspace/threads/test";
  const spoofUrl = "http://127.0.0.1:5173/docs";
  const spoofOrigin = new URL(spoofUrl).origin;
  const staleTarget = { id: "stale-target", url: spoofUrl, frameUrl: pageUrl, securityOrigin: origin, contextOrigin: origin };
  const targets = [
    { id: "test", url: pageUrl, frameUrl: pageUrl, securityOrigin: origin, contextOrigin: origin },
    { id: "spoof", url: spoofUrl, frameUrl: spoofUrl, securityOrigin: spoofOrigin, contextOrigin: spoofOrigin },
    { id: "stale-frame", url: pageUrl, frameUrl: spoofUrl, securityOrigin: origin, contextOrigin: origin },
    staleTarget,
    { id: "wrong-security-origin", url: pageUrl, frameUrl: pageUrl, securityOrigin: spoofOrigin, contextOrigin: origin },
    { id: "wrong-context-origin", url: pageUrl, frameUrl: pageUrl, securityOrigin: origin, contextOrigin: spoofOrigin },
    { id: "missing-unique-id", url: pageUrl, frameUrl: pageUrl, securityOrigin: origin, contextOrigin: origin },
  ];
  const capturedByTarget = new Map();
  const preloads = [];
  let rendererProbes = 0;
  let resolveAll;
  let resolveStaleReapply;
  let resolveNextMainEval;
  const capturedAll = new Promise((resolve) => { resolveAll = resolve; });
  const frameId = (targetId) => targetId + "-frame";
  const cdp = http.createServer((req, res) => {
    const port = cdp.address().port;
    const browserWs = "ws://127.0.0.1:" + port + "/devtools/browser/test";
    if (req.url === "/json/version") {
      res.end(JSON.stringify({ Browser: "T3 Code/1.0", "Protocol-Version": "1.3", "User-Agent": "Electron", webSocketDebuggerUrl: browserWs }));
    } else if (req.url === "/json/list") {
      res.end(JSON.stringify(targets.map((t) => ({
        id: t.id, type: "page", title: "T3 Code Test", url: t.url,
        webSocketDebuggerUrl: "ws://127.0.0.1:" + port + "/devtools/page/" + t.id,
      }))));
    } else { res.writeHead(404).end(); }
  });
  cdp.on("upgrade", (req, socket) => {
    const targetId = req.url.split("/").pop();
    const target = targets.find((t) => t.id === targetId);
    sockets.set(targetId, socket);
    socket.on("close", () => { if (sockets.get(targetId) === socket) sockets.delete(targetId); });
    socket.on("error", () => {});
    completeWsHandshake(req, socket);
    attachWsFrameParser(socket, (message) => {
      let result = {};
      const frame = { id: frameId(targetId), url: target.frameUrl, securityOrigin: target.securityOrigin };
      const mainContext = { id: 1, origin: target.contextOrigin, auxData: { frameId: frame.id, isDefault: true } };
      if (targetId !== "missing-unique-id") mainContext.uniqueId = "unique-" + targetId + "-1";
      const contexts = [
        mainContext,
        { id: 2, origin, auxData: { frameId: frame.id, isDefault: false } },
        { id: 3, origin, auxData: { frameId: frame.id + "-child", isDefault: true } },
      ];
      if (replyToCdpMetadata(socket, message, frame, contexts)) return;
      if (message.method === "Page.addScriptToEvaluateOnNewDocument") {
        preloads.push(message.params.source);
        result = { identifier: "test-preview-injection-" + targetId };
      } else if (message.method === "Runtime.evaluate") {
        const expression = message.params.expression;
        if (expression.startsWith("JSON.stringify(")) {
          rendererProbes++;
          result = { result: { value: JSON.stringify({ title: "T3 Code Test", url: pageUrl }) } };
        } else {
          capturedByTarget.set(targetId, message.params);
          if (capturedByTarget.size === targets.length) resolveAll();
          if (target === staleTarget && resolveStaleReapply) resolveStaleReapply(message.params);
          if (targetId === "test" && resolveNextMainEval) {
            const resolve = resolveNextMainEval;
            resolveNextMainEval = null;
            resolve(message.params);
          }
          result = { result: { type: "undefined" } };
        }
      }
      sendWsText(socket, JSON.stringify({ id: message.id, result }));
    });
  });
  cdp.listen(0, "127.0.0.1");
  await once(cdp, "listening");
  const port = cdp.address().port;
  const args = mode === "Native" ? ["--host", "--port", String(port), "--expected-pid", String(process.pid)] :
    [path.join(rootDir, "host", "host.mjs"), "--watch", "--port", String(port), "--timeout", "5000"];
  const child = spawn(mode === "Native" ? exe : process.execPath, args, {
    cwd: mode === "Native" ? path.dirname(exe) : rootDir,
    env: { ...process.env, T3_PREVIEW_PORT: String(previewPortOverride) }, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (data) => { log += data.toString(); });
  child.stderr.on("data", (data) => { log += data.toString(); });
  const exit = once(child, "exit");
  let stopped = false;
  const closeCdp = () => {
    if (stopped) return;
    stopped = true;
    cdp.close();
    cdp.closeAllConnections();
    for (const socket of sockets.values()) socket.destroy();
  };
  try {
    await deadline(Promise.race([
      capturedAll,
      exit.then(([code]) => { throw new Error(mode + " host exited early (" + code + ")\n" + log); }),
    ]), mode + " host bridge & spoof isolation");
    const { expression: source, contextId, uniqueContextId } = capturedByTarget.get("test");
    new vm.Script(source);
    assert.equal(uniqueContextId, "unique-test-1", mode + " host binds the bridge to the unique default main-world context");
    assert.equal(contextId, undefined);
    const bridgeAssignment = /window\.__t3pmHostBridge = Object\.freeze\(\{[^\n]+\}\);/.exec(source);
    assert.ok(bridgeAssignment, mode + " host injected the bridge on t3code://app");
    const isolated = new vm.Script(source.slice(0, bridgeAssignment.index + bridgeAssignment[0].length) + "\n})();");
    function execute(protocol, hostname, topLevel) {
      const window = { location: { protocol, host: hostname } };
      window.self = window;
      window.top = topLevel ? window : {};
      isolated.runInNewContext({ window });
      return window.__t3pmHostBridge;
    }
    assert.equal(execute("t3code:", "pair", true), undefined);
    assert.equal(execute("t3code:", "app", false), undefined);
    assert.equal(execute("https:", "example.test", true), undefined);
    const bridge = execute("t3code:", "app", true);
    assert.equal(bridge.version, 1);
    assert.ok(Object.isFrozen(bridge));
    assert.match(bridge.previewBaseUrl, /^http:\/\/127\.0\.0\.1:[1-9]\d*$/);
    assert.match(bridge.token, /^[a-f0-9]{64}$/);
    function assertNoBridge(expression, label) {
      new vm.Script(expression);
      assert.doesNotMatch(expression, /__t3pmHostBridge\s*=/, label);
      assert.ok(!expression.includes(bridge.token), label);
    }
    for (const { id } of targets.filter(({ id }) => id !== "test")) {
      assertNoBridge(capturedByTarget.get(id).expression, mode + " bridge isolation for " + id);
    }
    assert.equal(capturedByTarget.get("missing-unique-id").contextId, 1, mode + " evaluates the bundle alone with a numeric context ID");
    assert.equal(rendererProbes, 0, mode + " host uses Chromium metadata to authorize the bridge");

    const staleSocket = sockets.get(staleTarget.id);
    const staleReapply = new Promise((resolve) => { resolveStaleReapply = resolve; });
    staleTarget.url = pageUrl;
    const afterDiscoveryUpdate = await deadline(staleReapply, mode + " bridge after discovery URL catches up");
    assert.equal(sockets.get(staleTarget.id), staleSocket);
    assert.equal(afterDiscoveryUpdate.uniqueContextId, "unique-stale-target-1");
    assert.equal(afterDiscoveryUpdate.contextId, undefined);
    assert.match(afterDiscoveryUpdate.expression, /window\.__t3pmHostBridge\s*=/);
    assert.ok(afterDiscoveryUpdate.expression.includes(bridge.token), mode + " delivers the bridge on the next discovery poll");

    const mainSocket = sockets.get("test");
    const nextMainEval = (label, events) => {
      const next = new Promise((resolve) => { resolveNextMainEval = resolve; });
      for (const event of events) sendWsText(mainSocket, JSON.stringify(event));
      return deadline(next, mode + " " + label);
    };
    const frame = { id: frameId("test"), url: pageUrl, securityOrigin: origin };
    const navigated = { method: "Page.frameNavigated", params: { frame } };
    const afterDestroy = await nextMainEval("context destroyed", [
      { method: "Runtime.executionContextDestroyed", params: { executionContextId: 1 } },
      navigated,
    ]);
    assertNoBridge(afterDestroy.expression, mode + " discarded the destroyed execution context");

    const afterReload = await nextMainEval("replacement context", [
      { method: "Runtime.executionContextCreated", params: {
        context: { id: 5, origin: spoofOrigin, auxData: { frameId: frame.id, isDefault: true } },
      } },
      { method: "Runtime.executionContextsCleared", params: {} },
      { method: "Runtime.executionContextCreated", params: {
        context: { id: 4, uniqueId: "unique-main-context", origin, auxData: { frameId: frame.id, isDefault: true } },
      } },
      navigated,
    ]);
    assert.equal(afterReload.uniqueContextId, "unique-main-context");
    assert.equal(afterReload.contextId, undefined);
    assert.ok(afterReload.expression.includes(bridge.token), mode + " restored the bridge after navigation");
    assert.ok(preloads.length >= targets.length);
    for (const preload of preloads) assertNoBridge(preload, mode + " keeps the token out of future documents");
    return {
      baseUrl: bridge.previewBaseUrl,
      token: bridge.token,
      async close() {
        closeCdp();
        try {
          const [code] = await deadline(exit, mode + " host shutdown");
          assert.equal(code, 0, log);
          const response = await fetch(bridge.previewBaseUrl + "/health", { signal: AbortSignal.timeout(2000) }).catch(() => null);
          if (response) await response.arrayBuffer();
          assert.equal(response, null, mode + " preview server stopped");
        } catch (error) {
          child.kill();
          throw error;
        }
      },
    };
  } catch (error) {
    closeCdp();
    child.kill();
    throw error;
  }
}

function rawRequest(baseUrl, fragments) {
  return new Promise((resolve, reject) => {
    const socket = createConnection(Number(new URL(baseUrl).port), "127.0.0.1");
    const chunks = [];
    socket.setTimeout(5000, () => socket.destroy(new Error("HTTP socket timed out")));
    socket.on("error", reject);
    socket.on("data", (data) => chunks.push(data));
    socket.on("end", () => resolve(Buffer.concat(chunks)));
    socket.on("connect", async () => {
      for (const segment of fragments) {
        if (socket.destroyed) return;
        socket.write(segment);
        if (fragments.length > 1) await new Promise((resolve) => setTimeout(resolve, 15));
      }
    });
  });
}

async function testProtocol(mode, server, fixture) {
  const base = server.baseUrl;
  const host = new URL(base).host;
  const common = { signal: AbortSignal.timeout(5000) };
  const get = (resource, options) => fetch(base + resource, { ...common, ...options });
  const standard = { Origin: origin, "X-T3PM-Token": server.token, "Content-Type": "application/json" };
  const registration = { filePath: fixture.main, workspaceRoot: fixture.workspace, theme: "dark" };
  const post = (resource, data, headers = standard) => get(resource, { method: "POST", headers, body: JSON.stringify(data) });
  const open = (data = registration, headers) => post("/api/md/open", data, headers);
  async function expectStatus(response, code, { consume = true } = {}) {
    try {
      assert.equal(response.status, code, mode + " " + response.url + " · " + (response.status === code ? "" : await response.text()));
      assert.equal(response.headers.get("connection"), "close");
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    } catch (error) {
      if (!response.bodyUsed) await response.arrayBuffer();
      throw error;
    }
    if (consume) await response.arrayBuffer();
    return response;
  }
  async function json(response, code = 200) {
    await expectStatus(response, code, { consume: false });
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(Number(response.headers.get("content-length")), bytes.length);
    return JSON.parse(bytes);
  }

  assert.deepEqual(await json(await get("/health")), { ok: true, version: 1 });
  const foreignHost = await rawRequest(base, ["GET /health HTTP/1.1\r\nHost: example.test\r\n\r\n"]);
  assert.match(foreignHost.toString(), /^HTTP\/1\.1 403 /);
  for (const allowed of [origin, "t3code-dev://app", "http://127.0.0.1:3121", "https://localhost:3121"]) {
    const preflight = await get("/api/md/open", { method: "OPTIONS", headers: {
      Origin: allowed, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type, x-t3pm-token",
      "Access-Control-Request-Private-Network": "true",
    } });
    await expectStatus(preflight, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), allowed);
    assert.equal(preflight.headers.get("access-control-allow-private-network"), "true");
    assert.match(preflight.headers.get("access-control-allow-headers"), /X-T3PM-Token/i);
    assert.equal(preflight.headers.get("vary"), "Origin");
  }
  for (const disallowed of ["null", "t3code://pair", "http://localhost.example.test:3000", "http://127.0.0.1:65536", "https://example.test"]) {
    const rejected = await open(registration, { ...standard, Origin: disallowed });
    await expectStatus(rejected, 403);
    assert.equal(rejected.headers.get("access-control-allow-origin"), null);
  }
  // Production T3 Code Desktop strips `Origin: t3code://app` on outbound loopback requests via stripDesktopOriginHeaders.
  const strippedPreflight = await get("/api/md/open", { method: "OPTIONS", headers: {
    "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type,x-t3pm-token",
  } });
  await expectStatus(strippedPreflight, 204);
  assert.equal(strippedPreflight.headers.get("access-control-allow-origin"), "*");
  assert.equal(strippedPreflight.headers.get("cross-origin-resource-policy"), "cross-origin");
  await expectStatus(await get("/api/md/open", { method: "OPTIONS", headers: { "Access-Control-Request-Method": "POST" } }), 403);
  const strippedPost = await open(registration, { "X-T3PM-Token": server.token, "Content-Type": "application/json" });
  const strippedDoc = await json(strippedPost, 200);
  assert.equal(strippedPost.headers.get("access-control-allow-origin"), "*");
  assert.match(strippedDoc.docId, /^[a-f0-9]{24}$/);
  await expectStatus(await open(registration, { "Content-Type": "application/json" }), 403);
  await expectStatus(await open(registration, { Origin: origin }), 403);
  await expectStatus(await open(registration, { ...standard, "X-T3PM-Token": "0".repeat(64) }), 403);
  await expectStatus(await open({ ...registration, filePath: fixture.nonMarkdown }), 400);
  await expectStatus(await open({ ...registration, filePath: "relative.md" }), 400);
  await expectStatus(await open({ ...registration, filePath: path.join(fixture.outside, "outside.md") }), 403);
  await expectStatus(await open({ ...registration, workspaceRoot: 123 }), 400);
  await expectStatus(await open({ ...registration, filePath: fixture.large }), 413);

  const headers = "POST /api/md/open HTTP/1.1\r\nHost: " + host + "\r\nOrigin: " + origin +
    "\r\nX-T3PM-Token: " + server.token + "\r\nContent-Type: application/json\r\n";
  const payload = Buffer.from(JSON.stringify(registration));
  const head = headers + "Content-Length: " + payload.length + "\r\n\r\n";
  const raw = await rawRequest(base, [Buffer.concat([Buffer.from(head), payload.subarray(0, 6)]), payload.subarray(6)]);
  const rawHeader = raw.indexOf("\r\n\r\n");
  assert.match(raw.toString("utf8", 0, rawHeader), /^HTTP\/1\.1 200 /);
  const rawDoc = JSON.parse(raw.subarray(rawHeader + 4));
  assert.match(rawDoc.docId, /^[a-f0-9]{24}$/);
  const oversized = await rawRequest(base, [headers + "Content-Length: 65537\r\n\r\n"]);
  assert.match(oversized.toString(), /^HTTP\/1\.1 413 /);
  // HTTP edge-case parity checks between Node and Native hosts:
  const dupOrigin = (await rawRequest(base, [
    "OPTIONS /api/md/open HTTP/1.1\r\nHost: " + host + "\r\nOrigin: " + origin + "\r\nOrigin: " + origin + "\r\n\r\n",
  ])).toString();
  assert.match(dupOrigin, /^HTTP\/1\.1 400 /);
  assert.doesNotMatch(dupOrigin, /\r\nVary:/i);
  assert.doesNotMatch(dupOrigin, /\r\nAccess-Control-Allow-Origin:/i);
  for (const expectation of ["100-continue", "custom-expectation"]) {
    const head = "POST /api/md/open HTTP/1.1\r\nHost: " + host + "\r\nOrigin: " + origin +
      "\r\nExpect: " + expectation + "\r\nContent-Length: 2\r\n";
    assert.match((await rawRequest(base, [head + "\r\n"])).toString(), /^HTTP\/1\.1 417 /);
    assert.match((await rawRequest(base, [head + "Origin: " + origin + "\r\n\r\n"])).toString(), /^HTTP\/1\.1 400 /);
  }
  const manyHeaders = Array.from({ length: 2000 }, (_, i) => "X" + i.toString(36) + ":\r\n").join("");
  const lateDuplicate = "GET /health HTTP/1.1\r\nHost: " + host + "\r\nOrigin: " + origin + "\r\n" +
    manyHeaders + "Origin: " + origin + "\r\n\r\n";
  assert.ok(Buffer.byteLength(lateDuplicate) < 16 * 1024);
  assert.match((await rawRequest(base, [lateDuplicate])).toString(), /^HTTP\/1\.1 400 /);
  const splitPreflight = (await rawRequest(base, [
    "OPTIONS /api/md/open HTTP/1.1\r\nHost: " + host + "\r\nAccess-Control-Request-Method: POST\r\n" +
      "Access-Control-Request-Headers: content-type\r\nAccess-Control-Request-Headers: x-t3pm-token\r\n\r\n",
  ])).toString();
  assert.match(splitPreflight, /^HTTP\/1\.1 204 /);
  assert.match(splitPreflight, /\r\nAccess-Control-Allow-Origin: \*\r\n/i);
  const oversizedNoToken = (await rawRequest(base, [
    "POST /api/md/open HTTP/1.1\r\nHost: " + host + "\r\nOrigin: " + origin + "\r\nContent-Type: application/json\r\nContent-Length: 65537\r\n\r\n",
  ])).toString();
  assert.match(oversizedNoToken, /^HTTP\/1\.1 413 /);
  assert.doesNotMatch(oversizedNoToken, /\r\nAccess-Control-Allow-Origin:/i);
  const chunkedAuth = (await rawRequest(base, [
    headers + "Transfer-Encoding: chunked\r\n\r\n2\r\n{}\r\n0\r\n\r\n",
  ])).toString();
  assert.match(chunkedAuth, /^HTTP\/1\.1 400 /);
  assert.doesNotMatch(chunkedAuth, /\r\nAccess-Control-Allow-Origin:/i);
  assert.match(chunkedAuth, /\r\nCross-Origin-Resource-Policy: same-origin\r\n/i);
  const oversizedHeaders = await rawRequest(base, ["GET /health HTTP/1.1\r\nHost: " + host + "\r\nX-Long: " + "a".repeat(16500) + "\r\n\r\n"]);
  assert.match(oversizedHeaders.toString(), /^HTTP\/1\.1 431 /);
  await expectStatus(await get("/api/md/open", { method: "POST", headers: standard, body: "{" }), 400);

  const docs = await Promise.all(Array.from({ length: 8 }, async () => json(await open())));
  assert.deepEqual(new Set(docs.map(({ docId }) => docId)), new Set([rawDoc.docId]));
  const { docId, url } = docs[0];
  assert.equal(url, base + "/view/" + docId + "/?theme=dark");
  const sibling = await json(await open({ ...registration, workspaceRoot: null }));
  assert.notEqual(sibling.docId, docId, "A registration in a different root must retain its own confinement");
  const doc = "/api/doc/" + docId;
  const content = await json(await get(doc + "/content"));
  assert.equal(content.fileName, path.basename(fixture.main));
  assert.equal(content.content, fixture.original);
  assert.equal(content.etag, (await json(await get(doc + "/meta"))).etag);
  const viewer = await expectStatus(await get("/view/" + docId + "/"), 200, { consume: false });
  assert.match(await viewer.text(), /\/__t3md\/md-parser\.js/);
  assert.match(viewer.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  const redirect = await expectStatus(await get("/view/" + docId + "?theme=dark", { redirect: "manual" }), 302);
  assert.equal(redirect.headers.get("location"), "/view/" + docId + "/?theme=dark");
  await expectStatus(await get("/api/doc/" + "0".repeat(24) + "/content"), 404);
  for (const file of ["viewer.css", "viewer.js", "md-parser.js", "favicon.svg"]) await expectStatus(await get("/__t3md/" + file), 200);
  await expectStatus(await get("/__t3md/%2e%2e%2fpackage.json"), 404);
  await expectStatus(await get("/__t3md/vendor/missing.js"), 404);
  await expectStatus(await get("/__t3md/vendor/missing.html"), 404);

  const asset = (value) => get(doc + "/asset?p=" + encodeURIComponent(value));
  const svg = await expectStatus(await asset("../图.svg"), 200, { consume: false });
  assert.equal(await svg.text(), fixture.svg);
  assert.equal(svg.headers.get("content-type"), "image/svg+xml");
  assert.match(svg.headers.get("content-security-policy"), /default-src 'none'; style-src 'unsafe-inline'; sandbox/);
  await expectStatus(await asset("../photo.png"), 200);
  await expectStatus(await asset("../non-markdown.js"), 403);
  await expectStatus(await asset("../.env"), 403);
  await expectStatus(await asset("../../outside/photo.png"), 403);
  await expectStatus(await asset(fixture.outside), 403);
  await expectStatus(await asset("../linked/photo.png"), 403);
  await expectStatus(await asset("../missing.png"), 404);
  if (process.platform === "win32") await expectStatus(await asset("../photo.png:alternative"), 403);

  const follow = (value, headers) => post(doc + "/follow-link", { path: value, theme: "light" }, headers || { Origin: base });
  const dest = await json(await follow("../next.markdown"));
  assert.equal(dest.url, base + "/view/" + dest.docId + "/?theme=light");
  assert.equal((await json(await get("/api/doc/" + dest.docId + "/content"))).content, "# Next");
  await expectStatus(await follow("../non-markdown.js"), 403);
  await expectStatus(await follow("../../outside/outside.md"), 403);
  await expectStatus(await follow("../linked/outside.md"), 403);
  await expectStatus(await follow("../next.markdown", { Origin: "https://example.test" }), 403);

  const modified = "# Updated after first poll\n内容";
  await fs.writeFile(fixture.main, modified);
  const changed = await json(await get(doc + "/meta"));
  assert.notEqual(changed.etag, content.etag);
  assert.equal((await json(await get(doc + "/content"))).content, modified);
  await fs.rename(fixture.main, fixture.main + ".moved");
  assert.deepEqual(await json(await get(doc + "/meta")), { ok: true, exists: false, etag: null });
  await expectStatus(await get(doc + "/content"), 404);
  await fs.writeFile(fixture.main, fixture.original);
  assert.equal((await json(await get(doc + "/content"))).content, fixture.original);

  for (let index = 0; index < 256; index += 32) {
    await Promise.all(fixture.pages.slice(index, index + 32).map(async (filePath) =>
      json(await open({ ...registration, filePath }))));
  }
  await expectStatus(await get(doc + "/content"), 404);
  const reopened = await json(await open());
  assert.notEqual(reopened.docId, docId);
  console.log("[test:md] PASS " + mode + " · CORS, tokens, loopback Host, file confinement, UTF-8, request limits, navigation, live reload and LRU");
}

async function createFixture(dir) {
  const workspace = path.join(dir, "workspace");
  const outside = path.join(dir, "outside");
  const nested = path.join(workspace, "guide");
  const main = path.join(nested, "读我.md");
  const nonMarkdown = path.join(workspace, "non-markdown.js");
  const large = path.join(workspace, "large.md");
  const original = "# 原始内容\n\n本文含有 UTF-8 内容。";
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><title>图</title></svg>';
  const pages = Array.from({ length: 256 }, (_, index) => path.join(workspace, "page-" + index + ".md"));
  await fs.mkdir(nested, { recursive: true });
  await fs.mkdir(outside);
  await Promise.all([
    fs.writeFile(main, original), fs.writeFile(nonMarkdown, "// fixture"), fs.writeFile(path.join(workspace, "图.svg"), svg),
    fs.writeFile(path.join(workspace, "photo.png"), Buffer.from([137, 80, 78, 71])),
    fs.writeFile(path.join(workspace, ".env"), "key=value"),
    fs.writeFile(path.join(workspace, "next.markdown"), "# Next"),
    fs.writeFile(path.join(outside, "photo.png"), Buffer.from([137, 80, 78, 71])),
    fs.writeFile(path.join(outside, "outside.md"), "# Outside"),
    fs.symlink(outside, path.join(workspace, "linked"), process.platform === "win32" ? "junction" : "dir"),
    ...pages.map((file) => fs.writeFile(file, "# Entry")),
  ]);
  const oversized = await fs.open(large, "w");
  try { await oversized.truncate(10 * 1024 * 1024 + 1); }
  finally { await oversized.close(); }
  return { workspace, outside, main, nonMarkdown, large, original, svg, pages };
}

async function testBusyPreviewFallback(mode, exe, busyPort) {
  const server = await captureHost(mode, exe, busyPort);
  try {
    const response = await fetch(server.baseUrl + "/health", { signal: AbortSignal.timeout(5000) });
    await response.arrayBuffer();
    assert.equal(response.status, 200);
    assert.notEqual(Number(new URL(server.baseUrl).port), busyPort);
  } finally { await server.close(); }
}

testParser();
await testViewerIntegrity();
const dir = await fs.mkdtemp(path.join(os.tmpdir(), "t3md-test-"));
const busyServer = http.createServer((_req, res) => res.end("busy"));
busyServer.listen(0, "127.0.0.1");
await once(busyServer, "listening");
const busyPort = busyServer.address().port;
try {
  const fixture = await createFixture(dir);
  const node = await startPreviewServer({ rootDir });
  try { await testProtocol("Node server", node, fixture); }
  finally { await node.close(); }
  const watcher = await captureHost("Node");
  try { await testProtocol("Node --watch", watcher, fixture); }
  finally { await watcher.close(); }
  console.log("[test:md] PASS Node --watch · guarded bridge, spoof isolation & natural shutdown");
  await testBusyPreviewFallback("Node", null, busyPort);
  console.log("[test:md] PASS Node --watch · busy previewPort falls back to ephemeral port");
  if (process.platform === "win32") {
    const exe = path.resolve(process.argv[2] || path.join(rootDir, "T3 Plugin Launcher.exe"));
    await fs.access(exe);
    const native = await captureHost("Native", exe);
    try { await testProtocol("Native --host", native, fixture); }
    finally { await native.close(); }
    console.log("[test:md] PASS Native --host · guarded bridge, spoof isolation & natural shutdown");
    await testBusyPreviewFallback("Native", exe, busyPort);
    console.log("[test:md] PASS Native --host · busy previewPort falls back to ephemeral port");
  } else console.log("[test:md] SKIP Native --host · Windows required");
} finally {
  busyServer.close();
  await fs.rm(dir, { recursive: true, force: true });
}
