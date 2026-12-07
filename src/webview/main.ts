// Webview entry. Order matters:
//   1. listen — the host answers `ready` with `init`, and a message posted
//      before a listener exists is simply lost;
//   2. mount the app;
//   3. announce `ready`. The host then discards any ops it queued and sends one
//      `init` snapshot (plan §8), so a reloaded webview never shows text twice.

import { mount } from "svelte";
import App from "./App.svelte";
import { chat } from "$lib/chat.svelte";
import { onHostMessage, post } from "$lib/vscode";
import "./app.css";

onHostMessage((msg) => chat.apply(msg));

// VS Code webviews can swallow clipboard keybindings or fail to copy the DOM
// selection. Handle both the keydown (shortcut) and the copy/cut events so
// selecting message text and pressing Cmd/Ctrl+C works reliably.
function selectedText(target: EventTarget | null): string {
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
    const start = target.selectionStart ?? 0;
    const end = target.selectionEnd ?? 0;
    return start === end ? "" : target.value.slice(start, end);
  }
  return window.getSelection()?.toString() ?? "";
}

document.addEventListener("copy", (e) => {
  if (!e.clipboardData || e.defaultPrevented) return;
  const text = selectedText(e.target);
  if (!text) return;
  e.preventDefault();
  e.clipboardData.setData("text/plain", text);
});

document.addEventListener("cut", (e) => {
  if (!e.clipboardData || e.defaultPrevented) return;
  const target = e.target;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
    const start = target.selectionStart ?? 0;
    const end = target.selectionEnd ?? 0;
    if (start === end || target.readOnly || target.disabled) return;
    const text = target.value.slice(start, end);
    e.preventDefault();
    e.clipboardData.setData("text/plain", text);
    // Preserve native undo behavior for editable fields.
    target.setRangeText("", start, end, "end");
    target.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  const text = window.getSelection()?.toString();
  if (!text) return;
  e.preventDefault();
  e.clipboardData.setData("text/plain", text);
});

window.addEventListener("keydown", (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (!mod || e.altKey) return;
  const key = (typeof e.key === "string" ? e.key : "").toLowerCase();
  if (key !== "a" && key !== "c" && key !== "x") return;

  const target = e.target;
  const field =
    target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement ? target : null;

  if (key === "a") {
    if (field) {
      e.preventDefault();
      field.select();
      return;
    }
    if (target instanceof HTMLElement && target.isContentEditable) return;
    e.preventDefault();
    document.execCommand("selectAll");
    return;
  }

  // Fallback for environments where the keydown arrives but the copy/cut
  // command is not executed by default.
  const text = selectedText(target);
  if (!text) return;
  if (key === "x" && (field ? field.readOnly || field.disabled : true)) {
    // Read-only content: treat cut as copy.
    e.preventDefault();
    if (!document.execCommand("copy")) {
      void navigator.clipboard?.writeText(text);
    }
    return;
  }
  e.preventDefault();
  const cmd = key === "x" ? "cut" : "copy";
  if (!document.execCommand(cmd)) {
    void navigator.clipboard?.writeText(text);
  }
});

const target = document.getElementById("app");
if (!target) throw new Error("Hermes Studio: #app element missing from the webview HTML");
mount(App, { target });

post({ type: "ready" });
