import * as fs from "node:fs/promises";
import * as path from "node:path";

export interface SavedBackend {
  socketPath: string;
  relayPid?: number;
  cwd: string;
  folderPath: string;
  sessionId?: string;
  savedAt: string;
}

function fileFor(storageDir: string): string {
  return path.join(storageDir, "backend.json");
}

/**
 * Writes are fire-and-forget in the extension (a live session id changes often).
 * Run them one at a time per file so a slow, older save cannot land after the
 * save that replaced it — New chat clears the resume id, then saves the fresh
 * one, and the fresh one must win.
 */
const writeQueues = new Map<string, Promise<void>>();

function enqueueWrite(file: string, task: () => Promise<void>): Promise<void> {
  const previous = writeQueues.get(file) ?? Promise.resolve();
  const run = previous.then(task);
  // The queue's tail never rejects: one failed write must not block the next.
  const settled = run.catch(() => undefined);
  writeQueues.set(file, settled);
  void settled.then(() => {
    if (writeQueues.get(file) === settled) writeQueues.delete(file);
  });
  return run;
}

export function saveBackend(storageDir: string, data: SavedBackend): Promise<void> {
  const file = fileFor(storageDir);
  return enqueueWrite(file, async () => {
    await fs.mkdir(storageDir, { recursive: true });
    await fs.writeFile(file, JSON.stringify(data, null, 2), "utf8");
  });
}

export async function loadBackend(storageDir: string): Promise<SavedBackend | undefined> {
  const file = fileFor(storageDir);
  // Let a save that is still in flight finish first, so we never read a record
  // that is about to be replaced.
  await writeQueues.get(file);
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw) as SavedBackend;
    if (!parsed || typeof parsed.socketPath !== "string" || typeof parsed.cwd !== "string")
      return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

export function clearBackend(storageDir: string): Promise<void> {
  const file = fileFor(storageDir);
  return enqueueWrite(file, async () => {
    try {
      await fs.unlink(file);
    } catch {
      // missing is fine
    }
  });
}

export async function socketAlive(socketPath: string): Promise<boolean> {
  try {
    await fs.stat(socketPath);
  } catch {
    return false;
  }
  // On Unix, a leftover socket file may exist; a real check is to connect.
  const net = await import("node:net");
  return await new Promise<boolean>((resolve) => {
    const s = net.createConnection(socketPath);
    const done = (ok: boolean) => {
      try {
        s.destroy();
      } catch {}
      resolve(ok);
    };
    s.once("connect", () => done(true));
    s.once("error", () => done(false));
    setTimeout(() => done(false), 500);
  });
}
