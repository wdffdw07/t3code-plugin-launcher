import http from "node:http";
import { constants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes, timingSafeEqual } from "node:crypto";

const maxBody = 64 * 1024;
const maxDocument = 10 * 1024 * 1024;
const markdown = /\.(md|markdown|mdx|mdown|mkd|mkdn)$/i;
const media = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".ico": "image/x-icon", ".bmp": "image/bmp", ".avif": "image/avif",
  ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg",
  ".wav": "audio/wav", ".ogg": "audio/ogg", ".pdf": "application/pdf",
};
const viewerFiles = new Set(["viewer.html", "viewer.css", "viewer.js", "md-parser.js", "favicon.svg"]);
const staticTypes = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".svg": media[".svg"],
};
const viewerCsp = "default-src 'none'; script-src 'self' https://cdn.jsdelivr.net https://unpkg.com; " +
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com; " +
  "font-src 'self' https://cdn.jsdelivr.net https://unpkg.com; img-src 'self' https: http: data: blob:; " +
  "media-src 'self' https: http:; connect-src 'self' https://cdn.jsdelivr.net https://unpkg.com; " +
  "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const svgCsp = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
const securityHeaders = {
  Connection: "close",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cache-Control": "no-store",
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validateDuplicateHeaders(req) {
  const seen = new Set();
  const raw = Array.isArray(req.rawHeaders) ? req.rawHeaders : [];
  for (let i = 0; i < raw.length; i += 2) {
    const lower = String(raw[i] || "").toLowerCase();
    if (seen.has(lower) && lower !== "access-control-request-headers") {
      throw new HttpError(400, "Invalid request header");
    }
    seen.add(lower);
  }
}

function validateRequestFraming(req) {
  if (req.headers.expect !== undefined) throw new HttpError(417, "Expect is not supported");
  if (req.headers["transfer-encoding"] !== undefined) throw new HttpError(400, "Content-Length required");
  const declared = req.headers["content-length"];
  if (declared !== undefined) {
    if (!/^[0-9]+$/.test(String(declared))) throw new HttpError(400, "Invalid Content-Length");
    if (Number(declared) > maxBody) throw new HttpError(413, "Request body too large");
  }
}

function validStrippedPreflight(req) {
  if (String(req.headers["access-control-request-method"] || "").toUpperCase() !== "POST") return false;
  const requested = String(req.headers["access-control-request-headers"] || "");
  return requested.split(",").some((item) => item.trim().toLowerCase() === "x-t3pm-token");
}

function eligibleOrigin(origin = "") {
  if (/^t3code(?:-dev)?:\/\/app$/.test(origin)) return true;
  const match = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::([0-9]{1,5}))?$/.exec(origin);
  return Boolean(match && (!match[1] || Number(match[1]) > 0 && Number(match[1]) <= 65535));
}

function within(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative);
}

function pathParts(value) {
  if (typeof value !== "string" || !value || /[\x00-\x1f\x7f]/.test(value)) return null;
  const parts = value.split(/[\\/]/);
  if (process.platform === "win32" && parts.some((segment, index) => {
    if (index === 0 && /^[a-z]:$/i.test(segment)) return false;
    return /[:*?"<>|]/.test(segment) || (segment !== "." && segment !== ".." && /[. ]$/.test(segment)) ||
      /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(segment);
  })) return null;
  return parts;
}

function absoluteLocalPath(value) {
  if (!pathParts(value)) return false;
  return process.platform === "win32" ? /^[a-z]:[\\/]/i.test(value) : path.isAbsolute(value);
}

function relativePath(value) {
  return pathParts(value) && !/^(?:[\\/]|[a-z][\w+.-]*:)/i.test(value);
}

async function canonicalFile(candidate, root, missingStatus = 404) {
  if (root && !within(root, candidate)) throw new HttpError(403, "Path is outside the preview root");
  try {
    const resolved = await fs.realpath(candidate);
    if (root && !within(root, resolved)) throw new HttpError(403, "Path is outside the preview root");
    if (process.platform === "win32" && path.relative(candidate, resolved)) {
      throw new HttpError(403, "Linked paths are not supported");
    }
    const stat = await fs.stat(resolved);
    if (!stat.isFile()) throw new HttpError(missingStatus, "File not found");
    return { resolved, stat };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if (err.code === "EACCES" || err.code === "EPERM" || err.code === "ELOOP") {
      throw new HttpError(403, "File is unavailable");
    }
    if (err.code === "ENOENT" || err.code === "ENOTDIR") throw new HttpError(missingStatus, "File not found");
    throw err;
  }
}

async function openChecked(candidate, root) {
  const { resolved } = await canonicalFile(candidate, root);
  let file;
  try {
    file = await fs.open(resolved, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const stat = await file.stat();
    const current = await canonicalFile(candidate, root);
    if (!stat.isFile() || current.resolved !== resolved || stat.dev !== current.stat.dev || stat.ino !== current.stat.ino) {
      throw new HttpError(403, "File changed while opening");
    }
    return { file, stat, resolved };
  } catch (err) {
    await file?.close();
    if (err.code === "ENOENT" || err.code === "ENOTDIR") throw new HttpError(404, "File not found");
    if (err.code === "ELOOP" || err.code === "EACCES" || err.code === "EPERM") throw new HttpError(403, "File is unavailable");
    throw err;
  }
}

function checkDocumentSize(stat) {
  if (stat.size > maxDocument) throw new HttpError(413, "Markdown file exceeds 10 MB");
}

function metadata(doc, stat) {
  return { ok: true, exists: true, filePath: doc.filePath, fileName: path.basename(doc.filePath),
    size: stat.size, etag: `${Math.floor(stat.mtimeMs)}-${stat.size}` };
}

async function readJson(req) {
  let size = 0;
  const declared = req.headers["content-length"];
  if (req.headers["transfer-encoding"] || !Number(declared)) throw new HttpError(400, "Content-Length required");
  if (Number(declared) > maxBody) throw new HttpError(413, "Request body too large");
  const chunks = [];
  const stream = req.iterator({ destroyOnReturn: false });
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > maxBody) throw new HttpError(413, "Request body too large");
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
}

function sendJson(res, status, data) {
  const body = Buffer.from(JSON.stringify(data));
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": body.length });
  res.end(body);
}

async function sendFile(res, candidate, root, type, csp) {
  const { file, stat } = await openChecked(candidate, root);
  if (csp) res.setHeader("Content-Security-Policy", csp);
  res.writeHead(200, { "Content-Type": type, "Content-Length": stat.size });
  if (!stat.size) {
    await file.close();
    res.end();
    return;
  }
  const stream = file.createReadStream({ end: stat.size - 1 });
  res.once("close", () => stream.destroy());
  stream.on("error", () => res.destroy());
  stream.pipe(res);
}

export async function startPreviewServer({ rootDir, port = 0 }) {
  const staticRoot = await fs.realpath(path.join(rootDir, "preview"));
  const token = randomBytes(32).toString("hex");
  const tokenBytes = Buffer.from(token);
  const documents = new Map();
  const keys = new Map();
  let baseUrl;
  let localHost;

  function touch(doc) {
    if (!keys.has(doc.key) || keys.get(doc.key) !== doc) return;
    documents.delete(doc.id);
    documents.set(doc.id, doc);
  }

  async function registerFile(filePath, workspaceRoot) {
    if (!absoluteLocalPath(filePath) || !markdown.test(filePath) ||
        (workspaceRoot != null && workspaceRoot !== "" && !absoluteLocalPath(workspaceRoot))) {
      throw new HttpError(400, "Expected an absolute Markdown file path and optional workspace root");
    }
    const candidate = path.resolve(filePath);
    const requestedRoot = path.resolve(workspaceRoot || path.dirname(candidate));
    if (!within(requestedRoot, candidate)) throw new HttpError(403, "Path is outside the preview root");
    let root;
    try {
      root = await fs.realpath(requestedRoot);
      if (!(await fs.stat(root)).isDirectory()) throw new Error();
    } catch {
      throw new HttpError(400, "Invalid workspace root");
    }
    if (process.platform === "win32" && path.relative(requestedRoot, root)) {
      throw new HttpError(403, "Linked paths are not supported");
    }
    const { resolved, stat } = await canonicalFile(path.join(root, path.relative(requestedRoot, candidate)), root, 400);
    if (!markdown.test(resolved)) throw new HttpError(403, "Linked file is not Markdown");
    checkDocumentSize(stat);
    // Keep the confinement boundary in the key so a second registration cannot widen an existing preview.
    const keyPath = JSON.stringify([resolved, root]);
    const key = process.platform === "win32" ? keyPath.toLowerCase() : keyPath;
    const existing = keys.get(key);
    if (existing) {
      touch(existing);
      return existing.id;
    }
    const doc = { id: randomBytes(12).toString("hex"), key, filePath: resolved, root };
    keys.set(key, doc);
    touch(doc);
    if (documents.size > 256) {
      const oldest = documents.values().next().value;
      documents.delete(oldest.id);
      keys.delete(oldest.key);
    }
    return doc.id;
  }

  function sendRegistered(res, docId, theme) {
    const themeQuery = theme === "dark" || theme === "light" ? `?theme=${theme}` : "";
    sendJson(res, 200, { ok: true, docId, url: `${baseUrl}/view/${docId}/${themeQuery}` });
  }

  async function route(req, res) {
    validateDuplicateHeaders(req);
    validateRequestFraming(req);
    if (req.headers.host !== localHost) throw new HttpError(403, "Invalid Host header");
    const [, routePath, query = ""] = /^(\/[^?]*)(\?.*)?$/.exec(req.url) || [];
    if (!routePath || routePath.startsWith("//") || /[\\#]/.test(req.url)) throw new HttpError(400, "Invalid request target");
    const method = req.method;
    if (method === "GET" && routePath === "/health") return sendJson(res, 200, { ok: true, version: 1 });
    if (routePath === "/api/md/open" && (method === "OPTIONS" || method === "POST")) {
      const origin = req.headers.origin;
      res.setHeader("Vary", "Origin");
      const originStripped = origin === undefined;
      if (!originStripped && !eligibleOrigin(origin)) throw new HttpError(403, "Origin is not allowed");
      if (method === "OPTIONS") {
        if (originStripped && !validStrippedPreflight(req)) throw new HttpError(403, "Origin is not allowed");
        res.setHeader("Access-Control-Allow-Origin", originStripped ? "*" : origin);
        res.setHeader("Access-Control-Allow-Private-Network", "true");
        res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-T3PM-Token");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.writeHead(204);
        return res.end();
      }
      const provided = Buffer.from(req.headers["x-t3pm-token"] || "");
      if (provided.length !== tokenBytes.length || !timingSafeEqual(provided, tokenBytes)) {
        throw new HttpError(403, "Invalid preview token");
      }
      res.setHeader("Access-Control-Allow-Origin", originStripped ? "*" : origin);
      res.setHeader("Access-Control-Allow-Private-Network", "true");
      res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-T3PM-Token");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      const { filePath, workspaceRoot, theme } = await readJson(req);
      return sendRegistered(res, await registerFile(filePath, workspaceRoot), theme);
    }
    if (method === "GET" && routePath.startsWith("/__t3md/")) {
      const relative = routePath.slice("/__t3md/".length);
      const type = staticTypes[path.extname(relative).toLowerCase()];
      const vendor = /^vendor\/(?:[\w@.-]+\/)*[\w@.-]+$/.test(relative) &&
        !relative.split("/").some((part) => part === "." || part === "..") && !/\.html$/i.test(relative);
      if (!type || (!viewerFiles.has(relative) && !vendor)) throw new HttpError(404, "Preview asset not found");
      const csp = /\.svg$/i.test(relative) ? svgCsp : relative === "viewer.html" ? viewerCsp : undefined;
      return sendFile(res, path.join(staticRoot, relative), staticRoot, type, csp);
    }
    const view = /^\/view\/([a-f0-9]{24})(\/?)$/.exec(routePath);
    const api = /^\/api\/doc\/([a-f0-9]{24})\/(meta|content|asset|follow-link)$/.exec(routePath);
    const doc = documents.get((view || api)?.[1]);
    if (!doc) throw new HttpError(404, "Preview not found");
    if (view && method === "GET") {
      touch(doc);
      if (!view[2]) {
        res.writeHead(302, { Location: `${routePath}/${query}`, "Content-Length": 0 });
        return res.end();
      }
      return sendFile(res, path.join(staticRoot, "viewer.html"), staticRoot, staticTypes[".html"], viewerCsp);
    }
    if (!api) throw new HttpError(404, "Preview not found");
    const action = api[2];
    if (method === "GET" && action === "meta") {
      try {
        const { resolved, stat } = await canonicalFile(doc.filePath, doc.root);
        if (resolved !== doc.filePath) throw new HttpError(403, "Document path changed");
        touch(doc);
        return sendJson(res, 200, metadata(doc, stat));
      } catch (err) {
        if (err.status !== 404) throw err;
        return sendJson(res, 200, { ok: true, exists: false, etag: null });
      }
    }
    if (method === "GET" && action === "content") {
      const { file, stat, resolved } = await openChecked(doc.filePath, doc.root);
      try {
        if (resolved !== doc.filePath) throw new HttpError(403, "Document path changed");
        checkDocumentSize(stat);
        const data = Buffer.alloc(stat.size + 1);
        let offset = 0;
        while (offset < data.length) {
          const { bytesRead } = await file.read(data, offset, data.length - offset, offset);
          if (!bytesRead) break;
          offset += bytesRead;
        }
        if (offset > maxDocument) throw new HttpError(413, "Markdown file exceeds 10 MB");
        touch(doc);
        // Report the stat from the start of the read so a concurrent save is seen on the next poll.
        return sendJson(res, 200, { ...metadata(doc, stat), content: new TextDecoder().decode(data.subarray(0, offset)) });
      } finally {
        await file.close();
      }
    }
    if (method === "GET" && action === "asset") {
      const value = new URLSearchParams(query).get("p");
      if (!relativePath(value)) throw new HttpError(403, "Invalid relative path");
      const ext = path.extname(value).toLowerCase();
      if (!media[ext]) throw new HttpError(403, "Asset type is not allowed");
      const { resolved } = await canonicalFile(path.resolve(path.dirname(doc.filePath), value.replaceAll("\\", "/")), doc.root);
      if (path.extname(resolved).toLowerCase() !== ext) throw new HttpError(403, "Asset type is not allowed");
      touch(doc);
      return sendFile(res, resolved, doc.root, media[ext], ext === ".svg" ? svgCsp : undefined);
    }
    if (method === "POST" && action === "follow-link") {
      if (req.headers.origin && req.headers.origin !== baseUrl) throw new HttpError(403, "Origin is not allowed");
      const { path: value, theme } = await readJson(req);
      if (!relativePath(value) || !markdown.test(value)) throw new HttpError(403, "Invalid Markdown link");
      touch(doc);
      return sendRegistered(res, await registerFile(path.resolve(path.dirname(doc.filePath), value.replaceAll("\\", "/")), doc.root), theme);
    }
    throw new HttpError(404, "Preview route not found");
  }

  const server = http.createServer({ maxHeaderSize: 16 * 1024, requestTimeout: 10000,
    headersTimeout: 5000, connectionsCheckingInterval: 1000 }, (req, res) => {
    for (const [header, value] of Object.entries(securityHeaders)) res.setHeader(header, value);
    route(req, res).catch((err) => {
      if (res.headersSent) return res.destroy();
      sendJson(res, err.status || 500, { ok: false, error: err.status ? err.message : "Preview request failed" });
    });
  });
  // This server property disables the parser's count limit; maxHeaderSize still caps bytes.
  server.maxHeadersCount = 0;
  const rejectExpectation = (req, res) => {
    for (const [header, value] of Object.entries(securityHeaders)) res.setHeader(header, value);
    try {
      validateDuplicateHeaders(req);
    } catch (err) {
      return sendJson(res, err.status, { ok: false, error: err.message });
    }
    sendJson(res, 417, { ok: false, error: "Expect is not supported" });
  };
  server.on("checkContinue", rejectExpectation);
  server.on("checkExpectation", rejectExpectation);
  server.on("clientError", (err, socket) => {
    if (!socket.writable) return;
    const status = err.code === "HPE_HEADER_OVERFLOW" ? 431 : err.code === "ERR_HTTP_REQUEST_TIMEOUT" ? 408 : 400;
    socket.end(`HTTP/1.1 ${status} ${http.STATUS_CODES[status]}\r\n` +
      Object.entries(securityHeaders).map(([name, value]) => `${name}: ${value}\r\n`).join("") +
      "Content-Length: 0\r\n\r\n");
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  const address = server.address();
  localHost = `127.0.0.1:${address.port}`;
  baseUrl = `http://${localHost}`;
  return {
    port: address.port, baseUrl, token, registerFile,
    close() {
      return new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      });
    },
  };
}
