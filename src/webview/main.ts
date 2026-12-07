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

// VS Code can swallow clipboard keybindings before a webview handles them, so
// selecting message text and pressing Cmd/Ctrl+C does nothing. Handle the common
// clipboard shortcuts explicitly.
window.addEventListener("keydown", (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (!mod || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key !== "c" && key !== "a" && key !== "x") return;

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

  // Copy/cut: prefer the field's own selection, then the page selection.
  if (field) {
    const start = field.selectionStart ?? 0;
    const end = field.selectionEnd ?? 0;
    if (start === end) return;
    const text = field.value.slice(start, end);
    if (key === "x" && !field.readOnly && !field.disabled) {
      // Cut inside an editable field: keep native editing/undo behavior.
      e.preventDefault();
      document.execCommand("cut");
      return;
    }
    e.preventDefault();
    void navigator.clipboard.writeText(text).catch(() => {
      document.execCommand("copy");
    });
    return;
  }

  if (target instanceof HTMLElement && target.isContentEditable) return;

  const text = window.getSelection()?.toString();
  if (!text) return;
  e.preventDefault();
  void navigator.clipboard.writeText(text).catch(() => {
    document.execCommand("copy");
  });
});

const target = document.getElementById("app");
if (!target) throw new Error("Hermes Studio: #app element missing from the webview HTML");
mount(App, { target });

post({ type: "ready" });
