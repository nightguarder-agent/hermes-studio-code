// Bundles:
//   host    → esbuild → dist/extension.js (CommonJS, Node 22, `vscode` external)
//   relay   → esbuild → dist/acpRelay.js  (standalone detached ACP stdio relay)
//   webview → Vite    → dist/webview/webview.{js,css}
import * as esbuild from "esbuild";
import { build as viteBuild } from "vite";

const watch = process.argv.includes("--watch");
const production = process.argv.includes("--production");

/** @type {import('esbuild').BuildOptions} */
const host = {
  entryPoints: ["src/extension.ts"],
  bundle: true,
  format: "cjs",
  platform: "node",
  // VS Code 1.106 (the engine floor) runs Electron 37 → Node 22.
  target: "node22",
  outfile: "dist/extension.js",
  external: ["vscode"],
  sourcemap: !production,
  minify: production,
  logLevel: "info",
};

/** @type {import('esbuild').BuildOptions} */
const relay = {
  entryPoints: ["src/host/acpRelay.ts"],
  bundle: true,
  format: "cjs",
  platform: "node",
  target: "node22",
  outfile: "dist/acpRelay.js",
  sourcemap: !production,
  minify: production,
  logLevel: "info",
};

if (watch) {
  const ctx = await esbuild.context(host);
  const relayCtx = await esbuild.context(relay);
  await Promise.all([ctx.watch(), relayCtx.watch()]);
  await viteBuild({ mode: "development", build: { watch: {}, minify: false } });
} else {
  await Promise.all([
    esbuild.build(host),
    esbuild.build(relay),
    viteBuild({ mode: production ? "production" : "development" }),
  ]);
}
