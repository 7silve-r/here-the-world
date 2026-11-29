import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const read = (url) => JSON.parse(readFileSync(url, "utf8"));
const spec = read(new URL("../../docs/api/openapi.json", import.meta.url));
const packaged = read(new URL("../../backend/business/src/main/resources/openapi.json", import.meta.url));
if (JSON.stringify(spec) !== JSON.stringify(packaged)) throw new Error("OpenAPI copies differ");
const input = process.argv[2] || fileURLToPath(new URL("../../backend/app/target/contract-responses.json", import.meta.url));
const samples = JSON.parse(readFileSync(input, "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addFormat("int64", { type: "number", validate: Number.isSafeInteger });
ajv.addSchema({ ...spec, $id: "htw-contract" }, "htw-contract");
const escape = (part) => part.replaceAll("~", "~0").replaceAll("/", "~1");
const operations = [];
for (const [path, item] of Object.entries(spec.paths)) {
  for (const [method, operation] of Object.entries(item)) {
    if (!operation.operationId) continue;
    const success = Object.entries(operation.responses).filter(([code, value]) =>
      /^2/.test(code) && value.content?.["application/json"]);
    if (success.length) operations.push({ path, method, operation,
      pattern: new RegExp(`^/api/v1${path.replace(/\{[^}]+\}/g, "[^/]+")}$`) });
  }
}
const covered = new Set();
for (const sample of samples) {
  const op = operations.find((op) => op.method.toUpperCase() === sample.method && op.pattern.test(sample.path));
  if (!op) throw new Error(`Unknown JSON endpoint ${sample.method} ${sample.path}`);
  const statusKey = op.operation.responses[String(sample.status)] ? String(sample.status) : "default";
  const response = op.operation.responses[statusKey];
  if (!response?.content?.["application/json"]) throw new Error(`Undeclared status ${op.operation.operationId} ${sample.status}`);
  const pointer = `htw-contract#/paths/${escape(op.path)}/${op.method}/responses/${statusKey}/content/application~1json/schema`;
  const validate = ajv.compile({ $ref: pointer });
  if (!validate(sample.body)) throw new Error(`${op.operation.operationId} ${sample.status}: ${ajv.errorsText(validate.errors)}`);
  if (sample.etag && sample.body.data?.version !== undefined && sample.etag !== `"v${sample.body.data.version}"`) {
    throw new Error(`ETag/version mismatch: ${op.operation.operationId}`);
  }
  if (sample.status >= 200 && sample.status < 300) covered.add(op.operation.operationId);
}
const missing = operations.filter((op) => !covered.has(op.operation.operationId)).map((op) => op.operation.operationId);
if (missing.length) throw new Error(`Missing real success responses: ${missing.join(", ")}`);
console.log(`Validated ${samples.length} real responses covering ${covered.size} JSON operations.`);
