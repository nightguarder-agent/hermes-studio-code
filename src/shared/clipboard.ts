// Clipboard shortcut policy for the webview. Pure decisions only: the webview
// wires these to DOM events and the clipboard.
//
// VS Code webviews can swallow Cmd/Ctrl+C/X, so the webview handles them
// explicitly. The rule that must never bend: a cut inside an editable field is
// left to the browser. Cancelling that cut and editing the value by hand drops
// the edit from the native undo stack.

export type ClipboardTarget = "editable-field" | "read-only-field" | "contenteditable" | "page";

export type ClipboardKey = "a" | "c" | "x";

export type KeyAction =
  | "ignore" // leave the shortcut to the browser
  | "select-field" // select the focused field's contents
  | "select-all" // select the page's text
  | "copy" // put the selection on the clipboard
  | "cut"; // run the browser's native cut (editable fields only)

export function keyAction(
  key: ClipboardKey,
  target: ClipboardTarget,
  hasSelection: boolean,
): KeyAction {
  if (key === "a") {
    if (target === "editable-field" || target === "read-only-field") return "select-field";
    if (target === "contenteditable") return "ignore";
    return "select-all";
  }
  if (!hasSelection) return "ignore";
  // A cut in an editable field stays native so it remains undoable. Anywhere
  // else (rendered chat text, a read-only field) it is just a copy.
  if (key === "x" && target === "editable-field") return "cut";
  return "copy";
}

export type CutAction = "native" | "copy";

/**
 * What a `cut` event should do. The browser's default cut both writes the
 * clipboard and deletes the text, and it is the only path that records an undo
 * entry — so editable fields must keep it.
 */
export function cutEventAction(target: ClipboardTarget, hasSelection: boolean): CutAction {
  if (!hasSelection) return "native";
  return target === "editable-field" ? "native" : "copy";
}
