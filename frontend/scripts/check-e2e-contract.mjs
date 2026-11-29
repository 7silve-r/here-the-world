import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = new URL("../test-results/", import.meta.url);
const files = readdirSync(root).filter(name => /^responses-.*\.json$/.test(name));
if (!files.length) throw new Error("Run the real-browser tests before validating their responses.");
const responses = files.flatMap(name => JSON.parse(readFileSync(new URL(name, root), "utf8")));
const baseline = JSON.parse(readFileSync(new URL("../../backend/app/target/contract-responses.json", import.meta.url), "utf8"));
const combined = new URL("combined-contract.json", root);
writeFileSync(combined, JSON.stringify([...baseline, ...responses]));
const result = spawnSync(process.execPath, [fileURLToPath(new URL("check-backend-contract.mjs", import.meta.url)),
  fileURLToPath(combined)], { stdio: "inherit" });
if (result.status !== 0) process.exit(result.status || 1);
console.log(`Included ${responses.length} browser responses from ${files.length} tests.`);
