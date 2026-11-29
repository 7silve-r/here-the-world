import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const env = { ...process.env, VITE_API_MODE: "real" };
for (const [file, args] of [
  ["./generate-api.mjs", ["--check"]],
  ["../node_modules/typescript/bin/tsc", ["--noEmit"]],
  ["../node_modules/vite/bin/vite.js", ["build"]],
]) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(file, import.meta.url)), ...args],
    { env, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status || 1);
}
