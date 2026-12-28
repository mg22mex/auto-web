#!/usr/bin/env node
/**
 * Validate data/vehicles.json after ETL. Prints count only — never row dumps.
 *
 * Env:
 *   MIN_VEHICLE_COUNT  default 20
 *   MAX_VEHICLE_COUNT  default 500
 */
import { readFileSync, statSync } from "node:fs";
import path from "node:path";

const file = path.resolve(process.argv[2] || "data/vehicles.json");
const min = Number(process.env.MIN_VEHICLE_COUNT || 20);
const max = Number(process.env.MAX_VEHICLE_COUNT || 500);

function fail(message) {
  console.error(`snapshot invalid: ${message}`);
  process.exit(1);
}

let size = 0;
try {
  size = statSync(file).size;
} catch {
  fail(`${file} is missing`);
}

if (size < 3) fail(`${file} is empty`);

let parsed;
try {
  parsed = JSON.parse(readFileSync(file, "utf8"));
} catch (err) {
  fail(`${file} is not valid JSON (${err.message})`);
}

const vehicles = Array.isArray(parsed)
  ? parsed
  : parsed && Array.isArray(parsed.vehicles)
    ? parsed.vehicles
    : null;

if (!vehicles) fail("expected { vehicles: [...] } or a Vehicle array");
if (vehicles.length < min) {
  fail(`vehicle count ${vehicles.length} is below MIN_VEHICLE_COUNT=${min}`);
}
if (vehicles.length > max) {
  fail(`vehicle count ${vehicles.length} is above MAX_VEHICLE_COUNT=${max}`);
}

if (!Array.isArray(parsed) && parsed.count != null && Number(parsed.count) !== vehicles.length) {
  fail(`count field ${parsed.count} does not match vehicles.length ${vehicles.length}`);
}

const required = ["id", "slug", "make", "model", "year", "price", "images"];
for (let i = 0; i < vehicles.length; i++) {
  const row = vehicles[i];
  if (!row || typeof row !== "object") fail(`vehicles[${i}] is not an object`);
  for (const key of required) {
    if (row[key] == null || row[key] === "") fail(`vehicles[${i}] missing ${key}`);
  }
  if (!Array.isArray(row.images) || row.images.length === 0) {
    fail(`vehicles[${i}] has no images`);
  }
}

console.log(`snapshot ok: ${vehicles.length} vehicles (${size} bytes) → ${file}`);
