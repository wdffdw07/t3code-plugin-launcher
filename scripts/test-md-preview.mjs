import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import http from "node:http";
import { createConnection } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { promisify } from "node:util";
import { startPreviewServer } from "../host/preview-server.mjs";
import { attachWsFrameParser, completeWsHandshake, sendWsText } from "./smoke-native-host.mjs";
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

async function captureHost(mode, exe) {
  const sockets = new Set();
  const pageUrl = origin + "/workspace/threads/test";
  let captureSource;
  const captured = new Promise((resolve) => { captureSource = resolve; });
  const cdp = http.createServer((req, res) => {
    const port = cdp.address().port;
    const endpoint = "ws://127.0.0.1:" + port + "/devtools/page/test";
    if (req.url === "/json/version") {
      res.end(JSON.stringify({ Browser: "T3 Code/1.0", "Protocol-Version": "1.3", "User-Agent": "Electron", webSocketDebuggerUrl: endpoint }));
    } else if (req.url === "/json/list") {
      res.end(JSON.stringify([{ id: "test", type: "page", title: "T3 Code Test", url: pageUrl, webSocketDebuggerUrl: endpoint }]));
    } else { res.writeHead(404).end(); }
  });
  cdp.on("upgrade", (req, socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    completeWsHandshake(req, socket);
    attachWsFrameParser(socket, (message) => {
      let result = {};
      if (message.method === "Page.addScriptToEvaluateOnNewDocument") {
        result = { identifier: "test-preview-injection" };
      } else if (message.method === "Runtime.evaluate") {
        const expression = message.params.expression;
        if (expression.startsWith("JSON.stringify(")) {
          result = { result: { value: JSON.stringify({ title: "T3 Code Test", url: pageUrl }) } };
        } else {
          captureSource(expression);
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
    env: { ...process.env, T3_PREVIEW_PORT: "0" }, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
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
    for (const socket of sockets) socket.destroy();
  };
  try {
    const source = await deadline(Promise.race([
      captured,
      exit.then(([code]) => { throw new Error(mode + " host exited early (" + code + ")\n" + log); }),
    ]), mode + " host bridge");
    new vm.Script(source);
    const bridgeAssignment = /window\.__t3pmHostBridge = Object\.freeze\(\{[^\n]+\}\);/.exec(source);
    assert.ok(bridgeAssignment, mode + " host injected the bridge");
    const isolated = new vm.Script(source.slice(0, bridgeAssignment.index + bridgeAssignment[0].length) + "\n})();");
    function execute(protocol, hostname, topLevel) {
      const window = {};
      window.self = window;
      window.top = topLevel ? window : {};
      isolated.runInNewContext({ window, location: { protocol, host: hostname } });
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
    return {
      baseUrl: bridge.previewBaseUrl,
      token: bridge.token,
      async close() {
        closeCdp();
        try {
          const [code] = await deadline(exit, mode + " host shutdown");
          assert.equal(code, 0, log);
          await assert.rejects(fetch(bridge.previewBaseUrl + "/health", { signal: AbortSignal.timeout(2000) }));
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
  const get = (resource, options) => fetch(base + resource, { signal: AbortSignal.timeout(10000), ...options });
  const standard = { Origin: origin, "X-T3PM-Token": server.token, "Content-Type": "application/json" };
  const registration = { filePath: fixture.main, workspaceRoot: fixture.workspace, theme: "dark" };
  const post = (resource, data, headers = standard) => get(resource, { method: "POST", headers, body: JSON.stringify(data) });
  const open = (data = registration, headers) => post("/api/md/open", data, headers);
  async function expectStatus(response, code, { keepBody = false } = {}) {
    assert.equal(response.status, code, mode + " " + response.url + " · " + (response.status === code ? "" : await response.text()));
    assert.equal(response.headers.get("connection"), "close");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    if (!keepBody) await response.arrayBuffer();
    return response;
  }
  async function json(response, code = 200) {
    await expectStatus(response, code, { keepBody: true });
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
  const viewer = await expectStatus(await get("/view/" + docId + "/"), 200, { keepBody: true });
  assert.match(viewer.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.match(await viewer.text(), /\/__t3md\/md-parser\.js/);
  const redirect = await expectStatus(await get("/view/" + docId + "?theme=dark", { redirect: "manual" }), 302);
  assert.equal(redirect.headers.get("location"), "/view/" + docId + "/?theme=dark");
  await expectStatus(await get("/api/doc/" + "0".repeat(24) + "/content"), 404);
  for (const file of ["viewer.css", "viewer.js", "md-parser.js", "favicon.svg"]) await expectStatus(await get("/__t3md/" + file), 200);
  await expectStatus(await get("/__t3md/%2e%2e%2fpackage.json"), 404);
  await expectStatus(await get("/__t3md/vendor/missing.js"), 404);
  await expectStatus(await get("/__t3md/vendor/missing.html"), 404);

  const asset = (value) => get(doc + "/asset?p=" + encodeURIComponent(value));
  const svg = await expectStatus(await asset("../图.svg"), 200, { keepBody: true });
  assert.equal(svg.headers.get("content-type"), "image/svg+xml");
  assert.match(svg.headers.get("content-security-policy"), /default-src 'none'; style-src 'unsafe-inline'; sandbox/);
  assert.equal(await svg.text(), fixture.svg);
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
  if (mode === "Native --host" && process.env.T3_TEST_BROWSER) {
    const profile = await fs.mkdtemp(path.join(os.tmpdir(), "t3md-browser-"));
    try {
      const { stdout } = await promisify(execFile)(process.env.T3_TEST_BROWSER, [
        "--headless", "--disable-gpu", "--no-first-run", "--disable-extensions",
        "--user-data-dir=" + profile, "--virtual-time-budget=5000", "--dump-dom", dest.url,
      ], { timeout: 45000, windowsHide: true });
      assert.match(stdout, /<title>next\.markdown<\/title>/i);
      assert.match(stdout, /<article\b[^>]*id="md-content"[^>]*>\s*<h1\b[^>]*>Next<\/h1>/);
      console.log("[test:md] PASS installed native host → browser rendered Markdown heading");
    } finally {
      await fs.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    }
  }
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

testParser();
const dir = await fs.mkdtemp(path.join(os.tmpdir(), "t3md-test-"));
try {
  const fixture = await createFixture(dir);
  const node = await startPreviewServer({ rootDir });
  try { await testProtocol("Node server", node, fixture); }
  finally { await node.close(); }
  const watcher = await captureHost("Node");
  try { await testProtocol("Node --watch", watcher, fixture); }
  finally { await watcher.close(); }
  console.log("[test:md] PASS Node --watch · guarded bridge and natural shutdown");
  if (process.platform === "win32") {
    const exe = path.resolve(process.argv[2] || path.join(rootDir, "T3 Plugin Launcher.exe"));
    await fs.access(exe);
    const native = await captureHost("Native", exe);
    try { await testProtocol("Native --host", native, fixture); }
    finally { await native.close(); }
    console.log("[test:md] PASS Native --host · guarded bridge and natural shutdown");
  } else console.log("[test:md] SKIP Native --host · Windows required");
} finally {
  await fs.rm(dir, { recursive: true, force: true });
}
