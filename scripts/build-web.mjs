#!/usr/bin/env node
/**
 * Bundles runtime/manager.js + plugins/*.js into:
 *   - web/extension/bundle.js             (Chrome / Edge Manifest V3 extension)
 *   - web/userscript/t3code-plugin-launcher.user.js (Tampermonkey / Violentmonkey)
 *
 * Uses strict T3 Code DOM markers so the bundle stays completely inert on non-T3 pages,
 * and keeps a lightweight observer active across delayed login / SPA transitions.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildBundle } from "../host/host.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));

const { source, pluginNames } = buildBundle("web");

const webGuardedSource = `(() => {
  "use strict";
  function looksLikeT3Code() {
    if (
      document.querySelector(
        '[data-chat-composer-form], [data-workspace-area="conversation"], [data-right-panel-surface-content]'
      )
    ) {
      return true;
    }
    return Boolean(
      document.querySelector('[data-slot="sidebar"]') &&
        document.querySelector('[data-chat-header], .messages-timeline-scroll, [data-settings-page-scroll]')
    );
  }
  function boot() {
    if (window.__t3CodePlusWebBooted) return;
    window.__t3CodePlusWebBooted = true;
${source
  .split("\n")
  .map((line) => line ? "    " + line : line)
  .join("\n")}
  }
  if (looksLikeT3Code()) {
    boot();
  } else {
    let checkScheduled = false;
    const obs = new MutationObserver(() => {
      if (checkScheduled) return;
      checkScheduled = true;
      requestAnimationFrame(() => {
        checkScheduled = false;
        if (looksLikeT3Code()) {
          obs.disconnect();
          boot();
        }
      });
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
  }
})();
`;

const extOut = path.join(rootDir, "web", "extension", "bundle.js");
fs.mkdirSync(path.dirname(extOut), { recursive: true });
fs.writeFileSync(extOut, webGuardedSource, "utf8");

const userscriptHeader = `// ==UserScript==
// @name         T3 Code Plugin Launcher
// @namespace    https://github.com/wdffdw07/t3code-plugin-launcher
// @version      ${pkg.version}
// @description  Plugin manager for T3 Code with Markdown browser previews, Side Chat Ask, and a frosted launch animation.
// @match        http://localhost:*/*
// @match        http://127.0.0.1:*/*
// @match        https://localhost:*/*
// @match        https://127.0.0.1:*/*
// @match        https://*.t3.gg/*
// @match        https://*.t3code.dev/*
// @match        https://*.ts.net/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

`;

const userOut = path.join(rootDir, "web", "userscript", "t3code-plugin-launcher.user.js");
fs.mkdirSync(path.dirname(userOut), { recursive: true });
fs.writeFileSync(userOut, userscriptHeader + webGuardedSource, "utf8");

console.log(
  `Built web bundles with ${pluginNames.length} plugin(s) (${pluginNames.join(", ")}):\n` +
    `  - web/extension/bundle.js\n` +
    `  - web/userscript/t3code-plugin-launcher.user.js`
);
