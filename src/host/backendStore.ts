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

export async function saveBackend(storageDir: string, data: SavedBackend): Promise<void> {
  await fs.mkdir(storageDir, { recursive: true });
  await fs.writeFile(fileFor(storageDir), JSON.stringify(data, null, 2), "utf8");
}

export async function loadBackend(storageDir: string): Promise<SavedBackend | undefined> {
  try {
    const raw = await fs.readFile(fileFor(storageDir), "utf8");
    const parsed = JSON.parse(raw) as SavedBackend;
    if (!parsed || typeof parsed.socketPath !== "string" || typeof parsed.cwd !== "string") return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

export async function clearBackend(storageDir: string): Promise<void> {
  try {
    await fs.unlink(fileFor(storageDir));
  } catch {
    // missing is fine
  }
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
      try { s.destroy(); } catch {}
      resolve(ok);
    };
    s.once("connect", () => done(true));
    s.once("error", () => done(false));
    setTimeout(() => done(false), 500);
  });
}
