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
import { cutEventAction, keyAction, type ClipboardTarget } from "$shared/clipboard";
import "./app.css";

onHostMessage((msg) => chat.apply(msg));

// VS Code webviews can swallow clipboard keybindings or fail to copy the DOM
// selection. Handle both the keydown (shortcut) and the copy/cut events so
// selecting message text and pressing Cmd/Ctrl+C works reliably.
function targetKind(target: EventTarget | null): ClipboardTarget {
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
    return target.readOnly || target.disabled ? "read-only-field" : "editable-field";
  }
  if (target instanceof HTMLElement && target.isContentEditable) return "contenteditable";
  return "page";
}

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
  const text = selectedText(e.target);
  // Never cancel a cut in an editable field: the browser's default both writes
  // the clipboard and deletes the text, and it keeps the edit undoable.
  if (cutEventAction(targetKind(e.target), text !== "") === "native") return;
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
  const text = selectedText(target);

  switch (keyAction(key, targetKind(target), text !== "")) {
    case "ignore":
      return;
    case "select-field":
      e.preventDefault();
      field?.select();
      return;
    case "select-all":
      e.preventDefault();
      document.execCommand("selectAll");
      return;
    case "copy":
      e.preventDefault();
      if (!document.execCommand("copy")) {
        void navigator.clipboard?.writeText(text).catch(() => undefined);
      }
      return;
    case "cut":
      // Native cut command: the browser records the edit on its undo stack.
      e.preventDefault();
      if (!document.execCommand("cut")) {
        void navigator.clipboard?.writeText(text).catch(() => undefined);
      }
      return;
  }
});

const target = document.getElementById("app");
if (!target) throw new Error("Hermes Studio: #app element missing from the webview HTML");
mount(App, { target });

post({ type: "ready" });
