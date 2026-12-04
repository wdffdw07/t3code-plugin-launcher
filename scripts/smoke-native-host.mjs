#!/usr/bin/env node
/**
 * End-to-end mock CDP server smoke suite for BOTH:
 *   - Windows native .NET CDP host (`T3 Plugin Launcher.exe --host --port <port>`)
 *   - Cross-platform Node 22+ CDP host (`node host/host.mjs --port <port>`)
 *
 * Verifies:
 *   1. Native host rejects unrelated Electron listener via TCP listener PID ownership check
 *   2. Native host rejects loopback HTTP 302 redirects (AllowAutoRedirect = false)
 *   3. Native host mixed target isolation, pinned-origin + top-frame guard,
 *      eligible -> unrelated localhost navigation cleanup, and external -> eligible attachment
 *   4. Node host rejects generic Electron endpoint with non-T3 pages (zero WS connects)
 *   5. Node host mixed target isolation & pinned-origin runtime guard
 */
import http from "node:http";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const exePath = path.resolve(process.argv[2] || path.join(rootDir, "T3 Plugin Launcher.exe"));
const nodeHostPath = path.join(rootDir, "host", "host.mjs");

export function sendWsText(socket, text) {
  const data = Buffer.from(text, "utf8");
  let header;
  if (data.length < 126) {
    header = Buffer.from([0x81, data.length]);
  } else if (data.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(data.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(data.length), 2);
  }
  socket.write(Buffer.concat([header, data]));
}

export function attachWsFrameParser(socket, onMessage) {
  let buf = Buffer.alloc(0);
  socket.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const opcode = buf[0] & 0x0f;
      const masked = (buf[1] & 0x80) !== 0;
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2));
        off = 10;
      }
      const maskOff = off;
      if (masked) off += 4;
      if (buf.length < off + len) return;

      const payload = Buffer.alloc(len);
      for (let i = 0; i < len; i++) {
        payload[i] = masked ? buf[off + i] ^ buf[maskOff + (i % 4)] : buf[off + i];
      }
      buf = buf.subarray(off + len);
      if (opcode === 8) {
        try {
          socket.end();
        } catch {}
        return;
      }
      if (opcode === 1) {
        onMessage(JSON.parse(payload.toString("utf8")));
      }
    }
  });
}

export function completeWsHandshake(req, socket) {
  const key = req.headers["sec-websocket-key"];
  const accept = crypto
    .createHash("sha1")
    .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
    .digest("base64");
  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
}

export function replyToCdpMetadata(socket, message, frame, contexts = [
  { id: 1, origin: frame.securityOrigin, auxData: { frameId: frame.id, isDefault: true } },
]) {
  let result;
  if (message.method === "Runtime.enable") {
    for (const context of contexts) {
      sendWsText(socket, JSON.stringify({ method: "Runtime.executionContextCreated", params: { context } }));
    }
    result = {};
  } else if (message.method === "Page.getFrameTree") {
    result = { frameTree: { frame } };
  } else {
    return false;
  }
  sendWsText(socket, JSON.stringify({ id: message.id, result }));
  return true;
}

function mockMainFrame(targetId, url) {
  const { protocol, host } = new URL(url);
  return { id: targetId + "_FRAME", url, securityOrigin: protocol + "//" + host };
}

function runProcExpectExit(command, args, cwd, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: "ignore" });
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      reject(new Error(`Timeout waiting for exit (${command} ${args.join(" ")})`));
    }, timeoutMs);
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

// --- Test 1: Native host rejects unrelated Electron listener via TCP PID check ---
async function testNativeUnrelatedElectronRejected() {
  let wsConnected = false;
  const server = http.createServer((req, res) => {
    const port = server.address().port;
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/json/version") {
      res.end(
        JSON.stringify({
          Browser: "OtherElectronApp/1.0",
          "Protocol-Version": "1.3",
          "User-Agent": "Electron/35.0",
          webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/browser/other`,
        })
      );
    } else if (req.url === "/json/list") {
      res.end(
        JSON.stringify([
          {
            id: "OTHER_1",
            type: "page",
            title: "Other Local App",
            url: "http://127.0.0.1:5173/",
            webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/OTHER_1`,
          },
        ])
      );
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  server.on("upgrade", () => {
    wsConnected = true;
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  try {
    const code = await runProcExpectExit(
      exePath,
      ["--host", "--port", String(port), "--t3-exe", path.join(os.tmpdir(), `t3-missing-${process.pid}`, "T3 Code (Beta).exe")],
      path.dirname(exePath)
    );
    if (code !== 2) {
      throw new Error(`Expected exit code 2 (PORT_CONFLICT) for unrelated Electron app, got ${code}`);
    }
    if (wsConnected) {
      throw new Error("Native host must not open WebSocket to unrelated Electron listener");
    }
    console.log("[smoke-hosts] PASS 1/6: Native host rejected unrelated Electron listener (exit 2, 0 WS)");
  } finally {
    server.close();
  }
}

// --- Test 2: Native host rejects HTTP 302 redirect ---
async function testNativeRedirectRejected() {
  const server = http.createServer((req, res) => {
    res.statusCode = 302;
    res.setHeader("Location", "http://example.com/evil");
    res.end();
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  try {
    const code = await runProcExpectExit(
      exePath,
      ["--host", "--port", String(port), "--expected-pid", String(process.pid)],
      path.dirname(exePath)
    );
    if (code !== 2) {
      throw new Error(`Expected exit code 2 (PORT_CONFLICT) on HTTP 302 redirect, got ${code}`);
    }
    console.log("[smoke-hosts] PASS 2/6: Native host rejected loopback HTTP 302 redirect (exit 2)");
  } finally {
    server.close();
  }
}

// --- Test 3: Native host mixed targets, pinned-origin guard, eligible->other-localhost & external->eligible navigation ---
async function testNativeMixedTargetsAndNavigation() {
  const socketsByTarget = new Map();
  const connectedTargetIds = new Set();
  const injectedByTarget = new Map();
  let removedScriptCount = 0;
  let capturedSource = "";

  let targetsState = [
    { id: "T3_MAIN", title: "My Active Thread", url: "t3code://app/threads/abc123" },
    { id: "T3_PAIR", title: "Pair Helper", url: "t3code://pair/abc" },
    { id: "EXT_DOCS", title: "External Docs", url: "https://example.com/docs" },
    { id: "OTHER_LOCAL", title: "Vite Dev Server", url: "http://127.0.0.1:5173/" },
    { id: "OTHER_APP", title: "Other Electron App", url: "app://other-app/" },
    { id: "NAV_TAB", title: "Sign In", url: "https://accounts.example.com/login" },
  ];

  let onPhase1Done;
  const phase1Done = new Promise((r) => (onPhase1Done = r));
  let onPhase2Done;
  const phase2Done = new Promise((r) => (onPhase2Done = r));
  let onPhase3Done;
  const phase3Done = new Promise((r) => (onPhase3Done = r));

  const server = http.createServer((req, res) => {
    const port = server.address().port;
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/json/version") {
      res.end(
        JSON.stringify({
          Browser: "T3 Code/0.1.13",
          "Protocol-Version": "1.3",
          "User-Agent": "Electron/35.0",
          webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/browser/t3`,
        })
      );
    } else if (req.url === "/json/list") {
      res.end(
        JSON.stringify(
          targetsState.map((t) => ({
            id: t.id,
            type: "page",
            title: t.title,
            url: t.url,
            webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/${t.id}`,
          }))
        )
      );
    } else {
      res.statusCode = 404;
      res.end();
    }
  });

  server.on("upgrade", (req, socket) => {
    socket.on("error", () => {});
    const targetId = req.url.split("/").pop();
    connectedTargetIds.add(targetId);
    socketsByTarget.set(targetId, socket);
    completeWsHandshake(req, socket);

    attachWsFrameParser(socket, (msg) => {
      const target = targetsState.find((t) => t.id === targetId);
      if (replyToCdpMetadata(socket, msg, mockMainFrame(targetId, target.url))) return;
      if (msg.method === "Page.addScriptToEvaluateOnNewDocument") {
        capturedSource = msg.params.source || "";
        sendWsText(socket, JSON.stringify({ id: msg.id, result: { identifier: `script_${targetId}` } }));
      } else if (msg.method === "Page.removeScriptToEvaluateOnNewDocument") {
        removedScriptCount += 1;
        sendWsText(socket, JSON.stringify({ id: msg.id, result: {} }));
        if (targetId === "T3_MAIN") onPhase2Done();
      } else if (msg.method === "Runtime.evaluate") {
        injectedByTarget.set(targetId, (injectedByTarget.get(targetId) || 0) + 1);
        sendWsText(socket, JSON.stringify({ id: msg.id, result: { result: { type: "undefined" } } }));
        if (targetId === "T3_MAIN") onPhase1Done();
        if (targetId === "NAV_TAB") onPhase3Done();
      } else {
        sendWsText(socket, JSON.stringify({ id: msg.id, result: {} }));
      }
    });
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const child = spawn(
    exePath,
    ["--host", "--port", String(port), "--expected-pid", String(process.pid)],
    { cwd: path.dirname(exePath), stdio: "ignore" }
  );

  const waitWithTimeout = async (promise, label, ms = 7000) => {
    let timer;
    try {
      return await Promise.race([
        promise,
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`Timeout waiting for ${label}`)), ms); }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    await waitWithTimeout(phase1Done, "Phase 1 (mixed target injection on real t3code://app/ scheme)");
    if (
      connectedTargetIds.has("T3_PAIR") ||
      connectedTargetIds.has("EXT_DOCS") ||
      connectedTargetIds.has("OTHER_LOCAL") ||
      connectedTargetIds.has("OTHER_APP") ||
      connectedTargetIds.has("NAV_TAB")
    ) {
      throw new Error(`Native host attached to ineligible targets: ${JSON.stringify([...connectedTargetIds])}`);
    }
    // Verify emitted bundle is valid JS and guards t3code://app using protocol+host
    new Function(capturedSource);
    if (
      !capturedSource.includes("window.top !== window.self") ||
      !capturedSource.includes("location.protocol") ||
      !capturedSource.includes("location.host") ||
      !capturedSource.includes('"t3code://app"')
    ) {
      throw new Error("Injected t3code://app bundle is missing pinned protocol+host / top-frame runtime guard");
    }

    // Phase 2: Eligible t3code://app/ page navigates to ANOTHER LOCALHOST app (http://127.0.0.1:5173/)
    targetsState[0] = { id: "T3_MAIN", title: "Other Local Dev App", url: "http://127.0.0.1:5173/" };
    const mainSocket = socketsByTarget.get("T3_MAIN");
    sendWsText(
      mainSocket,
      JSON.stringify({
        method: "Page.frameNavigated",
        params: { frame: mockMainFrame("T3_MAIN", targetsState[0].url) },
      })
    );
    await waitWithTimeout(phase2Done, "Phase 2 (t3code://app -> unrelated localhost script removal)");
    if (removedScriptCount < 1) {
      throw new Error("Expected Page.removeScriptToEvaluateOnNewDocument after navigating to unrelated localhost origin");
    }

    // Phase 3: External -> Eligible navigation on NAV_TAB (using http://127.0.0.1:3773/ T3 Code page)
    targetsState[5] = { id: "NAV_TAB", title: "T3 Code (Beta)", url: "http://127.0.0.1:3773/chat" };
    await waitWithTimeout(phase3Done, "Phase 3 (external -> eligible loopback T3 injection)");
    if ((injectedByTarget.get("NAV_TAB") || 0) < 1) {
      throw new Error("Expected NAV_TAB to be injected after navigating from external to eligible loopback T3 URL");
    }
    new Function(capturedSource);
    if (!capturedSource.includes('"http://127.0.0.1:3773"')) {
      throw new Error("Loopback target bundle must pin exact origin http://127.0.0.1:3773");
    }
    console.log(
      `[smoke-hosts] PASS 3/6: Native host real t3code://app/ target, mixed target isolation, navigation cleanup & external->T3 attachment verified`
    );
  } finally {
    try {
      child.kill();
    } catch {}
    for (const s of socketsByTarget.values()) {
      try {
        s.destroy();
      } catch {}
    }
    server.close();
  }
}

// --- Test 4: Node host rejects generic Electron endpoint with non-T3 pages ---
async function testNodeHostRejectsGenericElectron() {
  let wsConnected = false;
  const server = http.createServer((req, res) => {
    const port = server.address().port;
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/json/version") {
      res.end(
        JSON.stringify({
          Browser: "OtherElectronApp/1.0",
          "Protocol-Version": "1.3",
          "User-Agent": "Electron/35.0",
          webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/browser/other`,
        })
      );
    } else if (req.url === "/json/list") {
      res.end(
        JSON.stringify([
          {
            id: "OTHER_LOCAL_1",
            type: "page",
            title: "Other Local App",
            url: "http://127.0.0.1:5173/",
            webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/OTHER_LOCAL_1`,
          },
          {
            id: "OTHER_APP_1",
            type: "page",
            title: "Other Electron App",
            url: "app://other-app/",
            webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/OTHER_APP_1`,
          },
        ])
      );
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  server.on("upgrade", () => {
    wsConnected = true;
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  try {
    const code = await runProcExpectExit(
      process.execPath,
      [nodeHostPath, "--port", String(port), "--timeout", "4000"],
      rootDir
    );
    if (code === 0) {
      throw new Error("Node host must reject generic Electron endpoint with non-T3 pages");
    }
    if (wsConnected) {
      throw new Error("Node host must not open WebSocket to generic non-T3 Electron endpoint");
    }
    console.log("[smoke-hosts] PASS 4/6: Node host rejected generic Electron listener (0 WS)");
  } finally {
    server.close();
  }
}

// --- Test 5: Node host mixed target isolation & pinned-origin runtime guard ---
async function testNodeHostMixedTargets() {
  const connectedIds = new Set();
  const sockets = [];
  let capturedSource = "";

  const targets = [
    { id: "T3_MAIN", title: "My Active Thread", url: "t3code://app/threads/xyz" },
    { id: "T3_PAIR", title: "Pair Helper", url: "t3code://pair/xyz" },
    { id: "OTHER_LOCAL", title: "Vite Dev Server", url: "http://127.0.0.1:5173/" },
    { id: "OTHER_APP", title: "Other Electron App", url: "app://other-app/" },
    { id: "EXT_PAGE", title: "External", url: "https://example.com/" },
  ];

  const server = http.createServer((req, res) => {
    const port = server.address().port;
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/json/version") {
      res.end(
        JSON.stringify({
          Browser: "T3 Code/0.1.13",
          "Protocol-Version": "1.3",
          "User-Agent": "Electron/35.0",
          webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/browser/t3`,
        })
      );
    } else if (req.url === "/json/list") {
      res.end(
        JSON.stringify(
          targets.map((t) => ({
            id: t.id,
            type: "page",
            title: t.title,
            url: t.url,
            webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/${t.id}`,
          }))
        )
      );
    } else {
      res.statusCode = 404;
      res.end();
    }
  });

  server.on("upgrade", (req, socket) => {
    socket.on("error", () => {});
    sockets.push(socket);
    const targetId = req.url.split("/").pop();
    connectedIds.add(targetId);
    completeWsHandshake(req, socket);

    attachWsFrameParser(socket, (msg) => {
      const target = targets.find((t) => t.id === targetId);
      if (replyToCdpMetadata(socket, msg, mockMainFrame(targetId, target.url))) return;
      if (msg.method === "Page.addScriptToEvaluateOnNewDocument") {
        capturedSource = msg.params.source || "";
        sendWsText(socket, JSON.stringify({ id: msg.id, result: { identifier: `node_${targetId}` } }));
      } else if (msg.method === "Runtime.evaluate") {
        sendWsText(socket, JSON.stringify({ id: msg.id, result: { result: { type: "undefined" } } }));
      } else {
        sendWsText(socket, JSON.stringify({ id: msg.id, result: {} }));
      }
    });
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  try {
    const code = await runProcExpectExit(
      process.execPath,
      [nodeHostPath, "--port", String(port), "--timeout", "5000"],
      rootDir
    );
    if (code !== 0) {
      throw new Error(`Node host exited with ${code} on valid mixed targets`);
    }
    if (connectedIds.size !== 1 || !connectedIds.has("T3_MAIN")) {
      throw new Error(`Node host connected to unexpected targets: ${JSON.stringify([...connectedIds])}`);
    }
    new Function(capturedSource);
    if (
      !capturedSource.includes("window.top !== window.self") ||
      !capturedSource.includes("location.protocol") ||
      !capturedSource.includes("location.host") ||
      !capturedSource.includes('"t3code://app"')
    ) {
      throw new Error("Node host t3code://app bundle missing protocol+host / top-frame runtime guard");
    }
    if (capturedSource.includes("window.__t3pmHostBridge =")) {
      throw new Error("One-shot Node host must exit without starting a preview listener");
    }
    console.log("[smoke-hosts] PASS 5/6: Node host real t3code://app/ target isolation, protocol+host guard & one-shot exit verified");
  } finally {
    for (const s of sockets) {
      try {
        s.destroy();
      } catch {}
    }
    server.close();
  }
}

// --- Test 6: HTML SPA fallback on /json/version (like T3 Code web server on port 3773) is rejected ---
async function testHtmlSpaRejected() {
  const server = http.createServer((req, res) => {
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end("<!doctype html><html><head><title>T3 Code</title></head><body></body></html>");
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  try {
    const code = await runProcExpectExit(
      exePath,
      ["--host", "--port", String(port), "--expected-pid", String(process.pid)],
      path.dirname(exePath),
      5000
    );
    if (code === 0) {
      throw new Error("Native host must not treat HTML SPA server (like T3 port 3773) as valid CDP");
    }
    console.log(`[smoke-hosts] PASS 6/6: HTML SPA server returning '<title>T3 Code</title>' rejected (exit ${code})`);
  } finally {
    server.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await testNativeUnrelatedElectronRejected();
  await testNativeRedirectRejected();
  await testNativeMixedTargetsAndNavigation();
  await testNodeHostRejectsGenericElectron();
  await testNodeHostMixedTargets();
  await testHtmlSpaRejected();
  console.log("[smoke-hosts] ALL NATIVE & NODE CDP HOST SECURITY TESTS PASSED.");
}
