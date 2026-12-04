#!/usr/bin/env node
/**
 * T3 Code Plugin Launcher — Non-invasive CDP Plugin Host & Hot-Reload Watcher.
 * Keeps persistent per-target CDP sessions so Page.addScriptToEvaluateOnNewDocument
 * survives page reloads (Ctrl+R), enforces a per-port single-instance lock, verifies
 * T3 Code target identity on loopback only, and serializes hot reloads cleanly.
 *
 * Requires Node.js >= 22 (native fetch + native WebSocket, zero npm dependencies).
 *
 * Usage:
 *   node host/host.mjs [--port 9229] [--watch] [--timeout 25000]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startPreviewServer } from "./preview-server.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const runtimePath = path.join(rootDir, "runtime", "manager.js");
const pluginsDir = path.join(rootDir, "plugins");
const configPath = path.join(rootDir, "t3-plugin-launcher.config.json");

function validatePort(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 65535) {
    throw new Error(`Invalid port "${value}". Expected an integer between 1 and 65535.`);
  }
  return num;
}

function readConfigPort() {
  if (!fs.existsSync(configPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));
    if (parsed && parsed.port !== undefined && parsed.port !== null) {
      return validatePort(parsed.port);
    }
  } catch (err) {
    throw new Error(`Invalid t3-plugin-launcher.config.json: ${err.message}`);
  }
  return null;
}

function resolvePreviewPort() {
  const config = fs.existsSync(configPath) ? JSON.parse(fs.readFileSync(configPath, "utf8")) : {};
  const value = process.env.T3_PREVIEW_PORT || (config?.previewPort ?? 0);
  if ((typeof value === "string" || typeof value === "number") &&
      /^\d+$/.test(String(value).trim()) && Number(value) <= 65535) return Number(value);
  console.error("[T3 Plugin Launcher] Invalid preview port. Using an ephemeral port.");
  return 0;
}

function parseArgs(argv) {
  let cliPort = null;
  let watch = false;
  let timeoutMs = 25000;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--port" && argv[i + 1]) cliPort = validatePort(argv[++i]);
    else if (a === "--watch") watch = true;
    else if (a === "--timeout" && argv[i + 1]) timeoutMs = Number(argv[++i]);
  }
  const envPort = process.env.T3_PLUGIN_PORT
    ? validatePort(process.env.T3_PLUGIN_PORT)
    : process.env.T3_PLUS_PORT
      ? validatePort(process.env.T3_PLUS_PORT)
      : null;
  const cfgPort = readConfigPort();
  const port = cliPort ?? envPort ?? cfgPort ?? 9229;
  return { port, watch, timeoutMs };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function listPluginFiles() {
  if (!fs.existsSync(pluginsDir)) return [];
  return fs
    .readdirSync(pluginsDir)
    .filter((name) => name.endsWith(".js") && !name.startsWith("_"))
    .sort()
    .map((name) => ({ name, fullPath: path.join(pluginsDir, name) }));
}

export function buildBundle(mode = "desktop") {
  const managerCode = fs.readFileSync(runtimePath, "utf8");
  const plugins = listPluginFiles();
  const chunks = [
    `window.__t3CodePlusMode = ${JSON.stringify(mode)};`,
    `/* === T3 Code Plugin Launcher Runtime === */`,
    managerCode,
  ];

  for (const plugin of plugins) {
    const code = fs.readFileSync(plugin.fullPath, "utf8");
    const safeName = JSON.stringify(plugin.name);
    chunks.push(
      `\n/* === Plugin: ${plugin.name} === */\n` +
        `try {\n${code}\n} catch (err) { console.error("[T3PM] Failed loading " + ${safeName}, err); }\n`
    );
  }

  return {
    pluginNames: plugins.map((p) => p.name),
    source: chunks.join("\n"),
  };
}

// --- Per-port atomic single-instance lock ---
function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
}

function acquirePortLock(port) {
  const lockPath = path.join(os.tmpdir(), `t3code-plugin-launcher-host-${port}.lock`);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const fd = fs.openSync(lockPath, "wx");
      fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, port, startedAt: Date.now() }));
      fs.closeSync(fd);
      return () => {
        try {
          const content = JSON.parse(fs.readFileSync(lockPath, "utf8"));
          if (content.pid === process.pid) fs.unlinkSync(lockPath);
        } catch {
          // ignore
        }
      };
    } catch (err) {
      if (err?.code !== "EEXIST") throw err;
      try {
        const existing = JSON.parse(fs.readFileSync(lockPath, "utf8"));
        if (isPidAlive(existing?.pid)) {
          return null; // Another live host already owns this port
        }
      } catch {
        // Corrupt or unreadable lock file; treat as stale
      }
      try {
        fs.unlinkSync(lockPath);
      } catch {
        return null;
      }
    }
  }
  return null;
}

// --- Bounded loopback CDP helpers & identity checks ---
async function fetchJson(url, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, redirect: "error" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function isSafeLoopbackWsUrl(wsUrl, expectedPort) {
  try {
    const u = new URL(wsUrl);
    if (u.protocol !== "ws:") return false;
    if (u.hostname !== "127.0.0.1" && u.hostname !== "localhost") return false;
    return Number(u.port) === Number(expectedPort);
  } catch {
    return false;
  }
}

function isT3CustomScheme(protocol) {
  const p = String(protocol || "").toLowerCase();
  return p === "t3code:" || p === "t3code-dev:";
}

function isEligiblePageUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ""));
    if (isT3CustomScheme(u.protocol)) return u.host.toLowerCase() === "app";
    if (u.protocol === "file:" || u.protocol === "app:") return true;
    if (u.protocol === "http:" || u.protocol === "https:") {
      return u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "::1" || u.hostname === "[::1]";
    }
    return false;
  } catch {
    return false;
  }
}

function isTrustedPreviewBridgeUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ""));
    return isT3CustomScheme(u.protocol) && u.host.toLowerCase() === "app";
  } catch {
    return false;
  }
}

function isEligibleT3Target(title, rawUrl) {
  if (!isEligiblePageUrl(rawUrl)) return false;
  try {
    const u = new URL(String(rawUrl || ""));
    if (isT3CustomScheme(u.protocol)) {
      return u.host.toLowerCase() === "app";
    }
  } catch {
    return false;
  }
  const safeTitle = String(title || "");
  const safeUrl = String(rawUrl || "");
  if (/t3\s*code/i.test(safeTitle)) return true;
  if (/t3code/i.test(safeUrl)) return true;
  return false;
}

function computePinnedOriginKey(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ""));
    if (u.protocol === "http:" || u.protocol === "https:") {
      if (!isEligiblePageUrl(rawUrl)) return "";
      return u.origin.toLowerCase();
    }
    if (isT3CustomScheme(u.protocol) || u.protocol === "app:") {
      if (!u.host) return "";
      return `${u.protocol.toLowerCase()}//${u.host.toLowerCase()}`;
    }
    if (u.protocol === "file:") {
      const clean = u.href.split(/[?#]/)[0];
      const slash = clean.lastIndexOf("/");
      return (slash >= 8 ? clean.slice(0, slash + 1) : "file:///").toLowerCase();
    }
    return "";
  } catch {
    return "";
  }
}

function matchesPinnedOrigin(rawUrl, pinnedOriginKey) {
  if (!pinnedOriginKey || !rawUrl) return false;
  if (pinnedOriginKey.startsWith("file:")) {
    try {
      const u = new URL(String(rawUrl));
      return u.protocol === "file:" && u.href.toLowerCase().startsWith(pinnedOriginKey);
    } catch {
      return false;
    }
  }
  return computePinnedOriginKey(rawUrl) === pinnedOriginKey;
}

function wrapWithPinnedOriginGuard(rawSource, pinnedOriginKey) {
  const pinnedJson = JSON.stringify(pinnedOriginKey);
  let check;
  if (pinnedOriginKey.startsWith("file:")) {
    check = `if (window.location.protocol !== "file:" || !window.location.href.toLowerCase().startsWith(__pinnedOrigin)) return;`;
  } else if (
    pinnedOriginKey.startsWith("t3code://") ||
    pinnedOriginKey.startsWith("t3code-dev://") ||
    pinnedOriginKey.startsWith("app://")
  ) {
    check = `if (window.location.protocol + "//" + window.location.host !== __pinnedOrigin) return;`;
  } else {
    check = `if (window.location.origin !== __pinnedOrigin) return;`;
  }
  return `(() => {\n  if (window.top !== window.self) return;\n  const __pinnedOrigin = ${pinnedJson};\n  ${check}\n${rawSource}\n})();\n`;
}

async function fetchT3Targets(port) {
  const [versionInfo, rawTargets] = await Promise.all([
    fetchJson(`http://127.0.0.1:${port}/json/version`),
    fetchJson(`http://127.0.0.1:${port}/json/list`),
  ]);

  const ua = String(versionInfo?.["User-Agent"] || "");
  const browser = String(versionInfo?.Browser || "");
  const protoVer = String(versionInfo?.["Protocol-Version"] || "");
  const looksElectron =
    Boolean(browser && protoVer) &&
    (/Electron/i.test(ua) || /T3\s*Code/i.test(ua) || /T3\s*Code/i.test(browser));
  const explicitlyT3 =
    Boolean(browser && protoVer) && (/T3\s*Code/i.test(ua) || /T3\s*Code/i.test(browser));

  const pageTargets = (Array.isArray(rawTargets) ? rawTargets : []).filter(
    (t) =>
      t.type === "page" &&
      typeof t.webSocketDebuggerUrl === "string" &&
      isSafeLoopbackWsUrl(t.webSocketDebuggerUrl, port) &&
      !String(t.url || "").startsWith("devtools://") &&
      !String(t.url || "").startsWith("chrome-extension://")
  );

  const eligibleTargets = pageTargets.filter((t) => isEligibleT3Target(t.title, t.url));

  // Reject non-Electron listeners AND generic Electron listeners whose pages are not T3 Code.
  if (!looksElectron || (pageTargets.length > 0 && eligibleTargets.length === 0 && !explicitlyT3)) {
    const err = new Error(
      `Port ${port} is occupied by a non-T3 browser/app (${versionInfo?.Browser || "unknown"}). ` +
        `Refusing to inject. Choose a free port via T3_PLUGIN_PORT or t3-plugin-launcher.config.json.`
    );
    err.code = "PORT_CONFLICT";
    throw err;
  }

  return eligibleTargets;
}

/**
 * Persistent CDP session per Electron page target.
 * Keeping the session open ensures Chromium retains Page.addScriptToEvaluateOnNewDocument
 * across full page reloads (Ctrl+R) while detaching immediately if the page leaves its pinned T3 origin.
 */
class TargetSession {
  constructor(target, onClosed, onMainFrameNavigated) {
    this.target = target;
    this.onClosed = onClosed;
    this.onMainFrameNavigated = onMainFrameNavigated;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.newDocScriptId = null;
    this.pinnedOriginKey = "";
    this.mainFrameId = "";
    this.contexts = new Map();
    this.contextRevision = 0;
    this.appliedContextRevision = 0;
    this.bridgeDelivered = false;
    this.lastTargetUrl = "";
    this.closed = false;
  }

  needsReapply(target, hasBridge) {
    const targetUrl = String(target.url || "");
    return this.contextRevision !== this.appliedContextRevision ||
      (hasBridge && !this.bridgeDelivered && this.lastTargetUrl !== targetUrl && isTrustedPreviewBridgeUrl(targetUrl));
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.target.webSocketDebuggerUrl);
      this.ws = ws;
      const openTimer = setTimeout(() => {
        try {
          ws.close();
        } catch {
          // ignore
        }
        reject(new Error(`CDP connect timeout on target ${this.target.id}`));
      }, 6000);

      ws.addEventListener("message", (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.id && this.pending.has(msg.id)) {
            const { res, rej, timer } = this.pending.get(msg.id);
            clearTimeout(timer);
            this.pending.delete(msg.id);
            if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
            else res(msg.result);
          } else if (msg.method === "Page.frameNavigated") {
            const frame = msg.params?.frame;
            if (frame && !frame.parentId) {
              this.mainFrameId = frame.id;
              this.contextRevision++;
              this.onMainFrameNavigated?.(this.target.id, String(frame.url || ""), this.pinnedOriginKey);
            }
          } else if (msg.method === "Runtime.executionContextCreated") {
            const context = msg.params?.context;
            if (Number.isInteger(context?.id) && context.auxData?.isDefault === true) {
              const frameId = context.auxData.frameId;
              this.contexts.set(context.id, {
                id: context.id, frameId, origin: context.origin, isDefault: true, uniqueId: context.uniqueId,
              });
              if (frameId === this.mainFrameId) this.contextRevision++;
            }
          } else if (msg.method === "Runtime.executionContextDestroyed") {
            const id = msg.params?.executionContextId;
            if (this.contexts.get(id)?.frameId === this.mainFrameId) this.contextRevision++;
            this.contexts.delete(id);
          } else if (msg.method === "Runtime.executionContextsCleared") {
            this.contexts.clear();
            this.contextRevision++;
          }
        } catch {
          // ignore non-JSON frames
        }
      });

      ws.addEventListener("open", async () => {
        clearTimeout(openTimer);
        try {
          await this.send("Page.enable");
          await this.send("Runtime.enable");
          resolve();
        } catch (err) {
          this.close();
          reject(err);
        }
      });

      ws.addEventListener("error", () => {
        clearTimeout(openTimer);
        if (!this.closed) {
          reject(new Error(`CDP WebSocket error on target ${this.target.id}`));
        }
      });

      ws.addEventListener("close", () => {
        clearTimeout(openTimer);
        this._rejectPending(new Error("CDP session closed"));
        if (!this.closed) {
          this.closed = true;
          this.onClosed?.(this.target.id);
        }
      });
    });
  }

  send(method, params = {}) {
    return new Promise((res, rej) => {
      if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
        rej(new Error("CDP session is not open"));
        return;
      }
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        rej(new Error(`CDP timeout calling ${method}`));
      }, 8000);
      this.pending.set(id, { res, rej, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async clearRegisteredScript() {
    if (!this.newDocScriptId) return;
    const id = this.newDocScriptId;
    this.newDocScriptId = null;
    try {
      await this.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: id });
    } catch {
      // ignore if already removed or closed
    }
  }

  async applyBundle(source, target, hostBridge = null) {
    // Keep context events during this apply visible to the next sync.
    this.appliedContextRevision = this.contextRevision;
    const targetUrl = String(target.url || "");
    this.lastTargetUrl = targetUrl;
    const { frameTree } = await this.send("Page.getFrameTree");
    const mainFrame = frameTree?.frame;
    const liveUrl = mainFrame?.url;
    const pinnedOrigin = computePinnedOriginKey(liveUrl);
    if (!mainFrame?.id || !pinnedOrigin || !isEligibleT3Target(target.title, liveUrl)) {
      this.bridgeDelivered = false;
      this.pinnedOriginKey = "";
      await this.clearRegisteredScript();
      return false;
    }

    this.mainFrameId = mainFrame.id;
    this.pinnedOriginKey = pinnedOrigin;
    const guardedSource = wrapWithPinnedOriginGuard(source, pinnedOrigin);
    await this.clearRegisteredScript();

    // Future documents receive the bundle only. The bridge requires a verified live context.
    const added = await this.send("Page.addScriptToEvaluateOnNewDocument", { source: guardedSource });
    if (added?.identifier) {
      this.newDocScriptId = added.identifier;
    }

    const mainContexts = [...this.contexts.values()].filter(({ frameId, isDefault }) => isDefault && frameId === mainFrame.id);
    const context = mainContexts.length === 1 ? mainContexts[0] : null;
    const hasUniqueContextId = typeof context?.uniqueId === "string" && context.uniqueId.length > 0;
    const canSendBridge = hostBridge && hasUniqueContextId && context.origin === pinnedOrigin &&
      isTrustedPreviewBridgeUrl(liveUrl) && isTrustedPreviewBridgeUrl(targetUrl) &&
      computePinnedOriginKey(targetUrl) === pinnedOrigin &&
      (!mainFrame.securityOrigin || mainFrame.securityOrigin === pinnedOrigin);
    const expression = canSendBridge
      ? wrapWithPinnedOriginGuard(`window.__t3pmHostBridge = Object.freeze(${JSON.stringify(hostBridge)});\n${source}`, pinnedOrigin)
      : guardedSource;
    const evalRes = await this.send("Runtime.evaluate", {
      expression,
      // Chromium's unique ID cannot be recycled across processes during navigation.
      ...(hasUniqueContextId ? { uniqueContextId: context.uniqueId } : context ? { contextId: context.id } : {}),
      awaitPromise: false,
      returnByValue: true,
    });
    if (evalRes?.exceptionDetails) {
      throw new Error(evalRes.exceptionDetails.text || "Runtime evaluation error");
    }
    this.bridgeDelivered = Boolean(canSendBridge);
    return true;
  }

  _rejectPending(err) {
    for (const { rej, timer } of this.pending.values()) {
      clearTimeout(timer);
      rej(err);
    }
    this.pending.clear();
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this._rejectPending(new Error("CDP session closed"));
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

async function main() {
  const { port, watch, timeoutMs } = parseArgs(process.argv.slice(2));

  const releaseLock = acquirePortLock(port);
  if (!releaseLock) {
    console.log(`[T3 Plugin Launcher] Another host instance is already managing port ${port}; exiting.`);
    return;
  }

  const sessions = new Map();
  const watchers = [];
  let reloadTimer = null;
  let stopping = false;
  let syncChain = Promise.resolve();
  let previewServer;
  let hostBridge = null;

  const shutdown = (code = 0) => {
    if (stopping) return;
    stopping = true;
    if (reloadTimer) clearTimeout(reloadTimer);
    for (const w of watchers) {
      try {
        w.close();
      } catch {
        // ignore
      }
    }
    for (const s of sessions.values()) {
      s.close();
    }
    sessions.clear();
    void previewServer?.close();
    releaseLock();
    if (code !== 0) process.exit(code);
  };

  process.on("SIGINT", () => {
    shutdown(0);
    process.exit(0);
  });
  process.on("SIGTERM", () => {
    shutdown(0);
    process.exit(0);
  });

  if (watch) {
    const requestedPreviewPort = resolvePreviewPort();
    try {
      previewServer = await startPreviewServer({ rootDir, port: requestedPreviewPort });
    } catch (err) {
      console.warn(
        `[T3 Plugin Launcher] Preview port ${requestedPreviewPort} unavailable (${err.message}); retrying ephemeral port.`
      );
      if (requestedPreviewPort !== 0) {
        try {
          previewServer = await startPreviewServer({ rootDir, port: 0 });
        } catch (retryErr) {
          console.error(
            "[T3 Plugin Launcher] Markdown preview disabled; continuing with CDP plugins:",
            retryErr.message
          );
        }
      } else {
        console.error("[T3 Plugin Launcher] Markdown preview disabled; continuing with CDP plugins:", err.message);
      }
    }
    if (previewServer) {
      hostBridge = { previewBaseUrl: previewServer.baseUrl, token: previewServer.token, version: 1 };
    }
  }

  const onMainFrameNavigated = (targetId, frameUrl, pinnedOriginKey) => {
    if (stopping) return;
    if (!pinnedOriginKey || !matchesPinnedOrigin(frameUrl, pinnedOriginKey)) {
      const session = sessions.get(targetId);
      if (session) {
        sessions.delete(targetId);
        void session.clearRegisteredScript().finally(() => session.close());
      }
    } else {
      void enqueueSync("Navigation check", false).catch(() => {});
    }
  };

  const syncTargets = async (reason, forceReapplyExisting = false) => {
    if (stopping) return 0;
    const { source, pluginNames } = buildBundle("desktop");
    // Validate bundle syntax before touching live sessions so a half-saved edit doesn't crash the host.
    new Function(source);

    const targets = await fetchT3Targets(port);
    const eligibleIds = new Set(targets.map((t) => t.id));

    for (const [id, existing] of [...sessions.entries()]) {
      if (!eligibleIds.has(id) || existing.closed) {
        sessions.delete(id);
        await existing.clearRegisteredScript();
        existing.close();
      }
    }

    let injectedCount = 0;

    for (const target of targets) {
      let session = sessions.get(target.id);
      const isNew = !session || session.closed;
      if (isNew) {
        session = new TargetSession(target, (id) => sessions.delete(id), onMainFrameNavigated);
        try {
          await session.connect();
          sessions.set(target.id, session);
        } catch (err) {
          console.error(`[T3 Plugin Launcher] Skipped target ${target.id}: ${err.message}`);
          continue;
        }
      }

      if (isNew || forceReapplyExisting || session.needsReapply(target, Boolean(hostBridge))) {
        try {
          const ok = await session.applyBundle(source, target, hostBridge);
          if (ok) {
            injectedCount += 1;
          } else {
            // Never cache a skipped session so external -> eligible navigation attaches later.
            sessions.delete(target.id);
            session.close();
          }
        } catch (err) {
          console.error(`[T3 Plugin Launcher] Inject failed on ${target.title || target.id}: ${err.message}`);
          session.close();
          sessions.delete(target.id);
        }
      }
    }

    if (injectedCount > 0) {
      console.log(
        `[T3 Plugin Launcher] ${reason}: active on ${injectedCount} window(s) (${pluginNames.join(", ") || "no plugins"}).`
      );
    }
    return injectedCount;
  };

  const enqueueSync = (reason, forceReapplyExisting = false) => {
    const run = syncChain.then(() => syncTargets(reason, forceReapplyExisting));
    syncChain = run.catch((err) => {
      console.error(`[T3 Plugin Launcher] ${reason} error:`, err.message || err);
    });
    return run;
  };

  // Wait for T3 Code CDP endpoint and perform initial injection.
  const deadline = Date.now() + timeoutMs;
  let initialInjected = 0;

  while (!stopping && Date.now() < deadline) {
    try {
      initialInjected = await enqueueSync("Initial load", true);
      if (initialInjected > 0) break;
    } catch (err) {
      if (err?.code === "PORT_CONFLICT") {
        console.error(`[T3 Plugin Launcher] ${err.message}`);
        shutdown(1);
        return;
      }
    }
    await sleep(80);
  }

  if (initialInjected === 0) {
    console.error(
      `[T3 Plugin Launcher] Could not attach to T3 Code on http://127.0.0.1:${port}. ` +
        `Ensure any existing T3 Code window (including tray icon) is closed, then launch with --remote-debugging-port=${port}.`
    );
    shutdown(1);
    return;
  }

  if (!watch) {
    // One-shot mode injects into current open windows and exits cleanly.
    // Note: reload persistence (Ctrl+R) requires --watch so the CDP session stays attached.
    shutdown(0);
    setTimeout(() => process.exit(0), 50);
    return;
  }

  console.log(`[T3 Plugin Launcher] Watching plugins/ and runtime/ on port ${port} (persistent reload-safe sessions).`);

  const scheduleHotReload = (changedFile) => {
    if (stopping) return;
    if (reloadTimer) clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      void enqueueSync(`Hot reload (${changedFile || "plugins"})`, true).catch(() => {});
    }, 260);
  };

  for (const dir of [pluginsDir, path.dirname(runtimePath)]) {
    if (!fs.existsSync(dir)) continue;
    try {
      watchers.push(
        fs.watch(dir, (_eventType, filename) => {
          if (filename && (filename.endsWith(".js") || filename.endsWith(".disabled"))) {
            scheduleHotReload(filename);
          }
        })
      );
    } catch {
      // ignore watcher setup error
    }
  }

  let consecutiveFailures = 0;
  while (!stopping) {
    await sleep(2500);
    try {
      await enqueueSync("Window sync", false);
      consecutiveFailures = 0;
    } catch (err) {
      if (err?.code === "PORT_CONFLICT") {
        console.error(`[T3 Plugin Launcher] ${err.message}`);
        shutdown(1);
        return;
      }
      consecutiveFailures += 1;
      // Require 3 consecutive failed polls (~7.5s) before concluding T3 Code exited,
      // preventing transient hiccups from terminating the host prematurely.
      if (consecutiveFailures >= 3 && sessions.size === 0) {
        console.log("[T3 Plugin Launcher] T3 Code closed; host exiting cleanly.");
        shutdown(0);
        setTimeout(() => process.exit(0), 50);
        return;
      }
    }
  }
}

const isEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isEntry) {
  main().catch((err) => {
    console.error("[T3 Plugin Launcher] Fatal:", err.message || err);
    process.exit(1);
  });
}
