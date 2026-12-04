#!/usr/bin/env node
/**
 * Automated verification for T3 Code Plugin Launcher:
 * - Syntax checks every JS/MJS file
 * - Validates JSON manifests AND Chromium match-pattern syntax rules strictly
 * - Dry-run compiles the desktop bundle
 * - Ensures zero hardcoded user-specific absolute paths in tracked source files
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildBundle, listPluginFiles } from "../host/host.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const jsFiles = [
  "runtime/manager.js",
  "host/host.mjs",
  "host/preview-server.mjs",
  "preview/md-parser.js",
  "preview/viewer.js",
  "scripts/build-web.mjs",
  "scripts/check.mjs",
  "scripts/smoke-native-host.mjs",
  "scripts/test-md-preview.mjs",
  "web/extension/bundle.js",
  "web/userscript/t3code-plugin-launcher.user.js",
  ...listPluginFiles().map((p) => path.join("plugins", p.name)),
];

for (const rel of jsFiles) {
  const full = path.join(rootDir, rel);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing expected file: ${rel}`);
  }
  execFileSync(process.execPath, ["--check", full], { stdio: "inherit" });
}
const previewAssets = ["preview/viewer.html", "preview/viewer.css", "preview/favicon.svg"];
for (const rel of previewAssets) {
  if (!fs.statSync(path.join(rootDir, rel), { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Missing expected file: ${rel}`);
  }
}

// Validate JSON manifests & version consistency across package.json, extension manifest, and Windows installer
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
const manifest = JSON.parse(
  fs.readFileSync(path.join(rootDir, "web", "extension", "manifest.json"), "utf8")
);
if (manifest.version !== pkg.version) {
  throw new Error(`Version mismatch: package.json (${pkg.version}) != web/extension/manifest.json (${manifest.version})`);
}
const setupCsPath = path.join(rootDir, "installer", "Setup.cs");
if (fs.existsSync(setupCsPath)) {
  const setupCs = fs.readFileSync(setupCsPath, "utf8");
  const verMatch = /public const string AppVersion\s*=\s*"([^"]+)"/.exec(setupCs);
  if (!verMatch || verMatch[1] !== pkg.version) {
    throw new Error(`Version mismatch: package.json (${pkg.version}) != installer/Setup.cs (${verMatch ? verMatch[1] : "missing"})`);
  }
}

/**
 * Validate Chrome/Edge MV3 match pattern grammar strictly:
 * <scheme>://<host>/<path> where host is `*`, `*.domain`, or a literal host with NO wildcards.
 */
function assertValidChromeMatchPattern(pattern) {
  if (pattern === "<all_urls>") return;
  const m = /^(\*|http|https):\/\/([^/]+)(\/.*)$/.exec(pattern);
  if (!m) {
    throw new Error(`Invalid Chrome match pattern syntax: "${pattern}"`);
  }
  const host = m[2];
  if (host.includes(":")) {
    throw new Error(`Chrome match pattern host must not include a port: "${pattern}"`);
  }
  if (host === "*") return;
  if (host.startsWith("*.")) {
    const rest = host.slice(2);
    if (!rest || rest.includes("*")) {
      throw new Error(`Invalid wildcard host in Chrome match pattern: "${pattern}"`);
    }
    return;
  }
  if (host.includes("*")) {
    throw new Error(`Wildcard only allowed as leading "*." in Chrome match pattern: "${pattern}"`);
  }
}

for (const cs of manifest.content_scripts || []) {
  for (const pattern of cs.matches || []) {
    assertValidChromeMatchPattern(pattern);
  }
}

// Dry-run combined desktop bundle compilation
const { source, pluginNames } = buildBundle("desktop");
new Function(source);

// Verify zero hardcoded personal paths in source files
const forbidden = /C:\\Users\\ASUS|C:\/Users\/ASUS/i;
const scanFiles = [
  ...jsFiles,
  ...previewAssets,
  "launcher/Launcher.cs",
  "launcher/build-launcher.ps1",
  "launcher/start.ps1",
  "launcher/create-shortcut.ps1",
  "installer/Setup.cs",
  "installer/build-installer.ps1",
  "README.md",
];
for (const rel of scanFiles) {
  const full = path.join(rootDir, rel);
  if (!fs.existsSync(full)) continue;
  const content = fs.readFileSync(full, "utf8");
  if (forbidden.test(content)) {
    throw new Error(`Hardcoded machine path found in ${rel}`);
  }
}

console.log(
  `[check] OK: ${jsFiles.length} JS/MJS files, valid Chrome MV3 match patterns (${manifest.content_scripts[0].matches.length}), desktop bundle (${pluginNames.join(", ")}) verified cleanly.`
);
