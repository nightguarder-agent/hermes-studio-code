/**
 * Detached stdio<->Unix-socket relay for a Hermes ACP process.
 *
 * The extension spawns this relay as a detached process, then connects to its
 * Unix socket and speaks ACP over it. When the extension reloads, it disconnects
 * from the socket but the relay (and the Hermes process) keep running. On the
 * next activation the extension reconnects and receives any buffered output that
 * arrived while it was away, so an in-progress turn is not interrupted.
 *
 * Usage:
 *   node acpRelay.js --socket <path> -- <command> [args...]
 *
 * The relay exits when the Hermes process exits, or when no client has been
 * connected for IDLE_EXIT_MS after Hermes becomes idle.
 */
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as net from "node:net";

const args = process.argv.slice(2);
const socketIdx = args.indexOf("--socket");
const sepIdx = args.indexOf("--");
const logIdx = args.indexOf("--log");
if (socketIdx < 0 || !args[socketIdx + 1] || sepIdx < 0 || !args[sepIdx + 1]) {
  console.error("usage: acpRelay --socket <path> [--log <path>] -- <command> [args...]");
  process.exit(2);
}
const socketPath = args[socketIdx + 1]!;
const logPath = logIdx >= 0 ? args[logIdx + 1] : undefined;
const command = args[sepIdx + 1]!;
const commandArgs = args.slice(sepIdx + 2);
const cwd = process.cwd();

function log(msg: string): void {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    if (logPath) fs.appendFileSync(logPath, line);
  } catch {
    // best-effort
  }
}

log(`relay starting pid=${process.pid} socket=${socketPath} cmd=${command} args=${JSON.stringify(commandArgs)}`);
log(`execPath=${process.execPath} ELECTRON_RUN_AS_NODE=${process.env.ELECTRON_RUN_AS_NODE ?? ""}`);

const MAX_BUFFER_BYTES = 2 * 1024 * 1024;
const IDLE_EXIT_MS = 6 * 60 * 60 * 1000; // 6 h with no client; long tasks can run in the background

let client: net.Socket | undefined;
let buffer: Buffer[] = [];
let bufferBytes = 0;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

function clearIdle(): void {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = undefined;
  }
}

function armIdle(): void {
  clearIdle();
  idleTimer = setTimeout(() => {
    // Only exit if there is no client and hermes is not mid-flight from our view.
    // We can't know for sure, but this prevents orphan relays living forever.
    if (!client) {
      try { fs.unlinkSync(socketPath); } catch {}
      process.exit(0);
    }
  }, IDLE_EXIT_MS);
}

function pushBuffer(chunk: Buffer): void {
  buffer.push(chunk);
  bufferBytes += chunk.length;
  while (bufferBytes > MAX_BUFFER_BYTES && buffer.length > 1) {
    const dropped = buffer.shift()!;
    bufferBytes -= dropped.length;
  }
}

try { fs.unlinkSync(socketPath); } catch {}

// Do not leak ELECTRON_RUN_AS_NODE into the Hermes process.
const childEnv = { ...process.env };
delete childEnv.ELECTRON_RUN_AS_NODE;

const child = spawn(command, commandArgs, {
  cwd,
  env: childEnv,
  stdio: ["pipe", "pipe", "pipe"],
  shell: false,
});

child.on("error", (err) => {
  log(`child spawn error: ${err.message}`);
  try { fs.unlinkSync(socketPath); } catch {}
  process.exit(1);
});

child.stdout?.on("data", (chunk: Buffer) => {
  clearIdle();
  if (client && !client.destroyed) {
    client.write(chunk);
  } else {
    pushBuffer(chunk);
  }
});

child.stderr?.on("data", (chunk: Buffer) => {
  // stderr is not part of ACP; keep a small tail for diagnostics.
  try {
    const msg = chunk.toString("utf8").trim();
    if (msg) log(`hermes stderr: ${msg.slice(0, 500)}`);
  } catch {}
});

child.on("exit", (code, signal) => {
  log(`child exited code=${code ?? "null"} signal=${signal ?? "null"}`);
  try { client?.destroy(); } catch {}
  try { fs.unlinkSync(socketPath); } catch {}
  process.exit(0);
});

const server = net.createServer((socket) => {
  // Single client at a time: the extension is the ACP client.
  if (client && !client.destroyed) {
    try { client.destroy(); } catch {}
  }
  client = socket;
  clearIdle();

  // Flush buffered output first.
  if (buffer.length > 0) {
    for (const chunk of buffer) {
      if (!socket.destroyed) socket.write(chunk);
    }
    buffer = [];
    bufferBytes = 0;
  }

  socket.on("data", (chunk: Buffer) => {
    if (child.stdin && !child.stdin.destroyed) {
      child.stdin.write(chunk);
    }
  });

  const onGone = () => {
    if (client === socket) {
      client = undefined;
      armIdle();
    }
  };
  socket.on("close", onGone);
  socket.on("error", onGone);
});

server.on("error", (err) => {
  log(`server error: ${err.message}`);
  try { child.kill(); } catch {}
  try { fs.unlinkSync(socketPath); } catch {}
  process.exit(1);
});

server.listen(socketPath, () => {
  log(`listening on ${socketPath}`);
  // The socket file existing is the readiness signal for the extension.
  armIdle();
});

const cleanup = () => {
  try { child.kill(); } catch {}
  try { fs.unlinkSync(socketPath); } catch {}
  process.exit(0);
};
process.on("SIGTERM", cleanup);
process.on("SIGINT", cleanup);
