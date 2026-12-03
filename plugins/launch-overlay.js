(() => {
  "use strict";

  const OVERLAY_ID = "t3pm-launch-overlay";
  const STYLE_ID = "t3pm-launch-overlay-style";

  // Exact clean geometric paths matching the borderless white T3+ icon.
  const PATH_T =
    "M 42,144 L 352,144 Q 360,144 360,152 L 360,194 Q 360,202 352,202 L 172,202 L 172,402 Q 172,410 164,410 L 122,410 Q 114,410 114,402 L 114,202 L 42,202 Q 34,202 34,194 L 34,152 Q 34,144 42,144 Z";
  const PATH_3 =
    "M 204,218 L 342,218 C 386,218 408,240 408,268 C 408,290 394,304 374,312 C 398,320 412,338 412,364 C 412,396 386,410 342,410 L 204,410 Q 196,410 196,402 L 196,364 Q 196,356 204,356 L 332,356 C 346,356 352,350 352,340 C 352,330 346,324 332,324 L 244,324 Q 236,324 236,316 L 236,286 Q 236,278 244,278 L 330,278 C 342,278 348,272 348,264 C 348,256 342,250 330,250 L 204,250 Q 196,250 196,242 L 196,226 Q 196,218 204,218 Z";
  const PATH_PLUS =
    "M 412,92 L 438,92 Q 444,92 444,98 L 444,126 L 472,126 Q 478,126 478,132 L 478,158 Q 478,164 472,164 L 444,164 L 444,192 Q 444,198 438,198 L 412,198 Q 406,198 406,192 L 406,164 L 378,164 Q 372,164 372,158 L 372,132 Q 372,126 378,126 L 406,126 L 406,98 Q 406,92 412,92 Z";

  const STYLES = `
#${OVERLAY_ID} {
  position: fixed;
  inset: 0;
  z-index: 2147483640;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  user-select: none;
  background: rgba(10, 11, 15, 0.80);
  backdrop-filter: blur(22px);
  -webkit-backdrop-filter: blur(22px);
  opacity: 1;
  transition:
    opacity 0.58s cubic-bezier(0.16, 1, 0.3, 1),
    backdrop-filter 0.58s cubic-bezier(0.16, 1, 0.3, 1),
    -webkit-backdrop-filter 0.58s cubic-bezier(0.16, 1, 0.3, 1);
}

:root:not(.dark) #${OVERLAY_ID} {
  background: rgba(245, 247, 251, 0.82);
}

#${OVERLAY_ID}.t3lo-leaving {
  opacity: 0;
  backdrop-filter: blur(0px);
  -webkit-backdrop-filter: blur(0px);
  pointer-events: none;
}

.t3lo-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  transition:
    transform 0.54s cubic-bezier(0.16, 1, 0.3, 1),
    opacity 0.42s ease;
}

#${OVERLAY_ID}.t3lo-leaving .t3lo-center {
  transform: scale(1.06);
  opacity: 0;
}

.t3lo-svg {
  width: 96px;
  height: 96px;
  overflow: visible;
  filter: drop-shadow(0 12px 30px rgba(0, 0, 0, 0.32));
}

:root:not(.dark) .t3lo-svg {
  filter: drop-shadow(0 10px 24px rgba(15, 23, 42, 0.14));
}

.t3lo-stroke {
  fill: transparent;
  stroke: rgba(255, 255, 255, 0.96);
  stroke-width: 10;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1200;
  stroke-dashoffset: 1080;
  animation: t3lo-draw 0.84s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

:root:not(.dark) .t3lo-stroke {
  stroke: rgba(24, 28, 38, 0.88);
}

.t3lo-stroke.s2 { animation-delay: 0.12s; }
.t3lo-stroke.s3 { animation-delay: 0.28s; stroke: rgba(203, 213, 225, 0.92); }
:root:not(.dark) .t3lo-stroke.s3 { stroke: rgba(71, 85, 105, 0.85); }

@keyframes t3lo-draw {
  to { stroke-dashoffset: 0; }
}

.t3lo-fill {
  opacity: 0;
  animation: t3lo-fill-in 0.52s cubic-bezier(0.16, 1, 0.3, 1) 0.50s forwards;
}

@keyframes t3lo-fill-in {
  to { opacity: 1; }
}

.t3lo-sheen {
  opacity: 0;
  animation: t3lo-sheen-sweep 0.72s cubic-bezier(0.25, 0.1, 0.25, 1) 0.92s forwards;
}

@keyframes t3lo-sheen-sweep {
  0% { opacity: 0; transform: translateX(-260px); }
  30% { opacity: 0.9; }
  100% { opacity: 0; transform: translateX(320px); }
}

.t3lo-label {
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Consolas, monospace);
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(244, 245, 248, 0.52);
  opacity: 0;
  transform: translateY(6px);
  animation: t3lo-label-in 0.45s cubic-bezier(0.16, 1, 0.3, 1) 0.44s forwards;
}

:root:not(.dark) .t3lo-label {
  color: rgba(30, 41, 59, 0.56);
}

@keyframes t3lo-label-in {
  to { opacity: 1; transform: translateY(0); }
}

.t3lo-skip {
  position: absolute;
  right: 18px;
  bottom: 16px;
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Consolas, monospace);
  font-size: 11px;
  color: rgba(255, 255, 255, 0.34);
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.03);
  cursor: pointer;
  transition: color 0.14s ease, border-color 0.14s ease;
}

.t3lo-skip:hover {
  color: rgba(255, 255, 255, 0.82);
  border-color: rgba(255, 255, 255, 0.24);
}

:root:not(.dark) .t3lo-skip {
  color: rgba(30, 41, 59, 0.42);
  border-color: rgba(15, 23, 42, 0.1);
  background: rgba(15, 23, 42, 0.03);
}
:root:not(.dark) .t3lo-skip:hover {
  color: rgba(15, 23, 42, 0.85);
}
`;

  let playOverlayFn = null;

  function ensureStyle() {
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = STYLES;
      (document.head || document.documentElement).appendChild(style);
    }
  }

  function isAppReady() {
    return Boolean(
      document.querySelector(
        '[data-slot="sidebar"], [data-chat-composer-form], .messages-timeline-scroll, [data-settings-page-scroll]'
      )
    );
  }

  function playLaunchOverlay({ force = false } = {}) {
    if (!force && window.__t3pmLaunchOverlayPlayed) return;
    window.__t3pmLaunchOverlayPlayed = true;

    // Remove any existing overlay cleanly first.
    document.getElementById(OVERLAY_ID)?.remove();
    ensureStyle();

    // Single unified theme signal matching CSS (:root.dark vs :root:not(.dark))
    const isLight = !document.documentElement.classList.contains("dark");
    const fillMain = isLight ? "url(#t3lo-light-1)" : "url(#t3lo-dark-1)";
    const fillPlus = isLight ? "url(#t3lo-light-2)" : "url(#t3lo-dark-2)";

    const overlay = document.createElement("div");
    overlay.id = OVERLAY_ID;
    overlay.setAttribute("role", "presentation");
    overlay.innerHTML = `
      <div class="t3lo-center">
        <svg class="t3lo-svg" viewBox="0 0 512 512" aria-hidden="true">
          <defs>
            <linearGradient id="t3lo-dark-1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#ffffff"/>
              <stop offset="100%" stop-color="#dfe5ef"/>
            </linearGradient>
            <linearGradient id="t3lo-dark-2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#eef2f9"/>
              <stop offset="100%" stop-color="#cbd5e1"/>
            </linearGradient>
            <linearGradient id="t3lo-light-1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#1e293b"/>
              <stop offset="100%" stop-color="#0f172a"/>
            </linearGradient>
            <linearGradient id="t3lo-light-2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#475569"/>
              <stop offset="100%" stop-color="#334155"/>
            </linearGradient>
            <linearGradient id="t3lo-sheen" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="rgba(255,255,255,0)"/>
              <stop offset="50%" stop-color="rgba(255,255,255,0.92)"/>
              <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
            </linearGradient>
            <clipPath id="t3lo-clip">
              <path d="${PATH_T}"/><path d="${PATH_3}"/><path d="${PATH_PLUS}"/>
            </clipPath>
          </defs>
          <g class="t3lo-fill">
            <path d="${PATH_T}" fill="${fillMain}"/>
            <path d="${PATH_3}" fill="${fillMain}"/>
            <path d="${PATH_PLUS}" fill="${fillPlus}"/>
            <g clip-path="url(#t3lo-clip)">
              <rect class="t3lo-sheen" x="0" y="0" width="160" height="512" fill="url(#t3lo-sheen)" transform="skewX(-22)"/>
            </g>
          </g>
          <path class="t3lo-stroke" d="${PATH_T}"/>
          <path class="t3lo-stroke s2" d="${PATH_3}"/>
          <path class="t3lo-stroke s3" d="${PATH_PLUS}"/>
        </svg>
        <span class="t3lo-label">T3 Code Workspace</span>
      </div>
      <button type="button" class="t3lo-skip" aria-label="跳过启动动画">ESC 跳过</button>
    `;

    const host = document.body || document.documentElement;
    host.appendChild(overlay);

    let dismissed = false;
    let pollTimer = null;
    let hardTimeout = null;
    let removeTimer = null;

    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      if (pollTimer) clearInterval(pollTimer);
      if (hardTimeout) clearTimeout(hardTimeout);
      document.removeEventListener("keydown", onEsc, true);
      overlay.classList.add("t3lo-leaving");
      removeTimer = setTimeout(() => {
        overlay.remove();
      }, 620);
    };

    const onEsc = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
      }
    };

    overlay.addEventListener("click", dismiss);
    document.addEventListener("keydown", onEsc, true);

    const startTime = Date.now();
    const minDisplayMs = 1580; // Let trace + fill + sheen finish cleanly
    const maxDisplayMs = 3600; // Never hang even on an unexpected route

    pollTimer = setInterval(() => {
      const elapsed = Date.now() - startTime;
      if (elapsed >= minDisplayMs && isAppReady()) {
        dismiss();
      }
    }, 80);

    hardTimeout = setTimeout(dismiss, maxDisplayMs);

    return () => {
      if (pollTimer) clearInterval(pollTimer);
      if (hardTimeout) clearTimeout(hardTimeout);
      if (removeTimer) clearTimeout(removeTimer);
      document.removeEventListener("keydown", onEsc, true);
      overlay.remove();
    };
  }

  function mount() {
    let activeCleanup = null;
    let pendingReadyHandler = null;
    playOverlayFn = () => {
      activeCleanup?.();
      activeCleanup = playLaunchOverlay({ force: true });
    };

    const reducedMotion = Boolean(
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
    const isWebMode = window.__t3CodePlusMode === "web";

    // Auto-play once on real desktop boot / reload. Skip auto-play on Web builds (already rendered)
    // or when the OS prefers reduced motion; users can still replay anytime via the Plugin Manager.
    if (!isWebMode && !reducedMotion && !window.__t3pmLaunchOverlayPlayed) {
      if (document.body) {
        activeCleanup = playLaunchOverlay({ force: false });
      } else {
        pendingReadyHandler = () => {
          pendingReadyHandler = null;
          activeCleanup = playLaunchOverlay({ force: false });
        };
        document.addEventListener("DOMContentLoaded", pendingReadyHandler, { once: true });
      }
    }

    return () => {
      playOverlayFn = null;
      if (pendingReadyHandler) {
        document.removeEventListener("DOMContentLoaded", pendingReadyHandler);
        pendingReadyHandler = null;
      }
      activeCleanup?.();
      document.getElementById(OVERLAY_ID)?.remove();
      document.getElementById(STYLE_ID)?.remove();
    };
  }

  window.T3PM?.register({
    id: "launch-overlay",
    name: "开屏雾化蒙版动画",
    version: "1.0.0",
    description:
      "在 T3 Code 窗口内直接覆盖磨砂玻璃蒙版并播放白色 T3+ 矢量笔迹显影与高光扫过，界面就绪后自动退雾淡出（随时可点击或按 Esc 跳过）。",
    file: "plugins/launch-overlay.js",
    shortcut: "启动/刷新自动播放 · ESC 跳过",
    defaultEnabled: true,
    actions: [
      {
        label: "重播开屏动画",
        onClick: () => playOverlayFn?.(),
      },
    ],
    mount,
  });
})();
