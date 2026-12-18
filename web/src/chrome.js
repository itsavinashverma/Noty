// Compact Noty title strip. Keep the editor and native popup-menu commands.
import * as host from "./host.js";
import { app } from "./app.js";
import { el, $ } from "./util.js";
import { contextMenu, anyModalOpen } from "./ui-base.js";

const labelText = (s) => s.replace(/&&/g, "\0").replace(/&/g, "").replace(/\0/g, "&");
let definition, execute, menuOpen = false, maxButton;
const icons = {
  minimize: '<svg viewBox="0 0 16 16"><path d="M3 8h10"/></svg>',
  maximize: '<svg viewBox="0 0 16 16"><rect x="3.5" y="3.5" width="9" height="9"/></svg>',
  restore: '<svg viewBox="0 0 16 16"><path d="M5.5 3H13v7.5M3 5.5h7.5V13H3z"/></svg>',
  close: '<svg viewBox="0 0 16 16"><path d="m4 4 8 8m0-8-8 8"/></svg>',
};
function updateMax(maximized) {
  if (!maxButton) return;
  maxButton.innerHTML = icons[maximized ? "restore" : "maximize"];
  maxButton.title = maximized ? "Restore window" : "Maximize window";
  maxButton.setAttribute("aria-label", maxButton.title);
}

async function windowCommand(cmd) {
  if (cmd === "close" && !host.isNative) return execute("file.quit");
  const r = await host.call("native", { cmd });
  if (typeof r.maximized === "boolean") updateMax(r.maximized);
}

function fallbackMenu(items, x, y) {
  contextMenu(items.map((d) => d.sep ? "-" : {
    label: (d.checked ? "✓ " : "") + labelText(d.label || "") + (d.items ? "  ›" : ""),
    accel: d.accel, disabled: d.enabled === false,
    action: () => d.items ? fallbackMenu(d.items, x + 20, y + 20) : dispatch(d.cmd),
  }), x, y);
}
function dispatch(cmd) {
  if (!cmd) return;
  app.active?.editor?.focus();
  if (cmd.startsWith("key:")) host.call("sendKeys", { keys: cmd.slice(4) });
  else execute(cmd);
}

async function openMenu(index) {
  if (menuOpen || anyModalOpen() || document.body.classList.contains("fullscreen")) return;
  const items = definition();
  const btn = $("#menubar").children[index];
  if (!items[index] || !btn) return;
  const r = btn.getBoundingClientRect();
  if (!host.isNative) return fallbackMenu(items[index].items, r.left, r.bottom);
  menuOpen = true;
  btn.classList.add("open");
  btn.setAttribute("aria-expanded", "true");
  try {
    // CSS pixels -> physical client pixels (includes WebView2 zoom and DPI).
    const result = await host.call("openMenu", {
      menu: items, index, x: Math.round(r.left * devicePixelRatio), y: Math.round(r.bottom * devicePixelRatio),
    });
    dispatch(result.cmd);
  } finally {
    menuOpen = false;
    btn.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
  }
}

export function initChrome(menuDefinition, run, info) {
  definition = menuDefinition;
  execute = run;
  const bar = $("#menubar");
  // Top-level names never depend on dirty state; populate the native popup
  // lazily using the current command model each time it is opened.
  definition().forEach((group, i) => {
    const btn = el("button", { class: "menu-button", text: labelText(group.label),
      role: "menuitem", "aria-haspopup": "menu", "aria-expanded": "false",
      onclick: () => openMenu(i) });
    btn.addEventListener("mousedown", (e) => e.preventDefault()); // retain selection
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        bar.children[(i + (e.key === "ArrowRight" ? 1 : bar.children.length - 1)) % bar.children.length].focus();
      } else if (e.key === "ArrowDown") { e.preventDefault(); openMenu(i); }
      else if (e.key === "Escape") app.active?.editor?.focus();
    });
    bar.append(btn);
  });
  host.on("menuKey", ({ key }) => {
    const ch = String.fromCharCode(key || 0).toLowerCase();
    if (!key) { bar.firstElementChild?.focus(); return; }
    const idx = definition().findIndex((g) => /&([^&])/.exec(g.label)?.[1]?.toLowerCase() === ch);
    if (idx >= 0) openMenu(idx);
  });

  const controls = $("#window-controls");
  for (const [cmd, title] of [["minimize", "Minimize"], ["maximize", "Maximize window"], ["close", "Close window"]]) {
    const btn = el("button", { class: "window-action " + cmd, title, "aria-label": title, html: icons[cmd],
      onclick: () => windowCommand(cmd) });
    btn.addEventListener("mousedown", (e) => e.preventDefault());
    controls.append(btn);
    if (cmd === "maximize") maxButton = btn;
  }
  updateMax(!!info.maximized);
  host.on("windowState", ({ maximized }) => updateMax(maximized));

  const grip = $("#window-drag");
  // Start system dragging only after pointer movement, leaving double-clicks
  // to toggle maximize/restore. Single clicks do not steal editor focus.
  grip.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !host.isNative) return;
    const x = e.screenX, y = e.screenY;
    grip.setPointerCapture(e.pointerId);
    const clear = () => {
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", clear);
      grip.removeEventListener("pointercancel", clear);
    };
    const move = (m) => {
      if (!m.buttons) return clear();
      if (Math.abs(m.screenX - x) + Math.abs(m.screenY - y) < 5) return;
      clear();
      if (grip.hasPointerCapture(e.pointerId)) grip.releasePointerCapture(e.pointerId);
      windowCommand("dragWindow");
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", clear, { once: true });
    grip.addEventListener("pointercancel", clear, { once: true });
  });
  grip.addEventListener("dblclick", () => windowCommand("maximize"));
}
