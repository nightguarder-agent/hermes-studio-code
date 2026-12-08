import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { cutEventAction, keyAction, type ClipboardTarget } from "../src/shared/clipboard";

const field: ClipboardTarget = "editable-field";
const readOnly: ClipboardTarget = "read-only-field";
const contentEditable: ClipboardTarget = "contenteditable";
const page: ClipboardTarget = "page";

describe("keyboard shortcuts (Cmd/Ctrl + key)", () => {
  it("selects the focused field for select-all", () => {
    expect(keyAction("a", field, false)).toBe("select-field");
    expect(keyAction("a", readOnly, false)).toBe("select-field");
  });

  it("leaves select-all to the browser inside contenteditable", () => {
    expect(keyAction("a", contentEditable, false)).toBe("ignore");
  });

  it("uses the document select-all everywhere else", () => {
    expect(keyAction("a", page, false)).toBe("select-all");
  });

  it("does nothing for copy or cut without a selection", () => {
    expect(keyAction("c", page, false)).toBe("ignore");
    expect(keyAction("x", field, false)).toBe("ignore");
  });

  // Regression: cutting a field by hand (preventDefault + setRangeText) throws
  // away the browser's undo entry. Editable cuts must stay native.
  it("cuts an editable field with the browser's native command", () => {
    expect(keyAction("x", field, true)).toBe("cut");
  });

  it("treats cut in a read-only field or rendered text as copy", () => {
    expect(keyAction("x", readOnly, true)).toBe("copy");
    expect(keyAction("x", contentEditable, true)).toBe("copy");
    expect(keyAction("x", page, true)).toBe("copy");
  });

  it("copies the selection for Cmd/Ctrl+C", () => {
    expect(keyAction("c", field, true)).toBe("copy");
    expect(keyAction("c", page, true)).toBe("copy");
  });
});

describe("cut events", () => {
  // The browser's default cut both writes the clipboard and deletes the text,
  // and it is the only path that records an undo entry.
  it("leaves an editable field's cut to the browser", () => {
    expect(cutEventAction(field, true)).toBe("native");
    expect(cutEventAction(field, false)).toBe("native");
  });

  it("turns a cut on rendered text into a copy", () => {
    expect(cutEventAction(page, true)).toBe("copy");
    expect(cutEventAction(contentEditable, true)).toBe("copy");
    expect(cutEventAction(readOnly, true)).toBe("copy");
  });

  it("does nothing when there is no selection", () => {
    expect(cutEventAction(page, false)).toBe("native");
  });
});

describe("webview wiring", () => {
  // Guard for the regression: the webview must not delete a field's selection
  // itself. Doing so bypasses the undo stack; only the browser's cut may edit.
  it("never edits an editable field by hand on cut", () => {
    const main = readFileSync(join(__dirname, "../src/webview/main.ts"), "utf8");
    expect(main).not.toContain("setRangeText");
    expect(main).not.toContain('new Event("input"');
  });
});
