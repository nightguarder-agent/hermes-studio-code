import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

// A tiny in-memory filesystem lets us make one write deliberately slow. The
// slow write models the fire-and-forget "forget the resume id" save racing the
// save of the fresh session id.
const fake = vi.hoisted(() => ({
  files: new Map<string, string>(),
  slowSavedAt: "",
}));

vi.mock("node:fs/promises", () => ({
  async mkdir() {},
  async writeFile(file: string, data: string) {
    const parsed = JSON.parse(String(data)) as { savedAt?: string };
    if (parsed.savedAt === fake.slowSavedAt) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    fake.files.set(String(file), String(data));
  },
  async readFile(file: string) {
    const data = fake.files.get(String(file));
    if (data === undefined) {
      const error = new Error(`ENOENT: ${file}`) as NodeJS.ErrnoException;
      error.code = "ENOENT";
      throw error;
    }
    return data;
  },
  async unlink(file: string) {
    fake.files.delete(String(file));
  },
}));

import { loadBackend, saveBackend, type SavedBackend } from "../src/host/backendStore";

const dir = join("/virtual", "hermes-studio");

const saved = (savedAt: string): SavedBackend => ({
  socketPath: "/tmp/hermes.sock",
  cwd: "/work",
  folderPath: "/work",
  savedAt,
});

afterEach(() => {
  fake.files.clear();
  fake.slowSavedAt = "";
});

describe("saveBackend", () => {
  // New chat / Restart first clears the stored session id and then saves the
  // new session. Both saves are fire-and-forget; if the slower first write
  // lands last, a reload resumes nothing even though a fresh session exists.
  it("keeps the newest session id even when an older save finishes last", async () => {
    fake.slowSavedAt = "forget";

    const clear = saveBackend(dir, saved("forget"));
    const fresh = saveBackend(dir, { ...saved("fresh"), sessionId: "ses_fresh" });
    await Promise.all([clear, fresh]);

    expect((await loadBackend(dir))?.sessionId).toBe("ses_fresh");
  });

  it("writes saves in call order", async () => {
    fake.slowSavedAt = "first";

    const first = saveBackend(dir, { ...saved("first"), sessionId: "ses_first" });
    const second = saveBackend(dir, { ...saved("second"), sessionId: "ses_second" });
    const third = saveBackend(dir, { ...saved("third"), sessionId: "ses_third" });
    await Promise.all([first, second, third]);

    expect((await loadBackend(dir))?.sessionId).toBe("ses_third");
  });
});
