#!/usr/bin/env node
/**
 * ETL: Blackbox MariaDB/MySQL (or offline JSON export) → data/vehicles.json
 *
 * Schema aligned to localhost.sql:
 *   bx_s_catalogo (titulo, version, year, folder, cover, img, …)
 *   bx_s_catalogo_categorias (categoria_id, categoria_nombre) → make/brand
 *   bx_s_catalogo_tipos (tipo_id, tipo_nombre) → body type
 *   bx_s_catalogo_archivos (aid, objeto_id, nombre, folder, orden)
 *
 * Usage:
 *   npm run sync:inventory
 *   node scripts/sync-blackbox.mjs --from-json ./exports/blackbox-raw.json
 */

import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import {
  categoryId,
  categoryLabel,
  mapBlackboxCatalog,
  tipoId,
} from "./lib/blackbox-mapper.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const text = readFileSync(filePath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadEnvFile(path.join(ROOT, ".env.local"));
loadEnvFile(path.join(ROOT, ".env"));

function parseArgs(argv) {
  const args = {
    fromJson: null,
    fromSql: null,
    out: process.env.OUTPUT_PATH || path.join(ROOT, "data", "vehicles.json"),
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--from-json") args.fromJson = argv[++i];
    else if (a === "--from-sql") args.fromSql = argv[++i];
    else if (a === "--out") args.out = argv[++i];
    else if (a === "--help" || a === "-h") args.help = true;
  }
  return args;
}

function printHelp() {
  console.log(`Autosell Blackbox → vehicles.json sync

Options:
  --from-json <path>   Offline raw export:
                         { catalogo, archivos, categorias?, tipos? }
                       or normalized { vehicles: [...] } / Vehicle[]
  --from-sql <path>    phpMyAdmin dump (uses scripts/sql-dump-to-json.py)
  --out <path>         Output snapshot (default: data/vehicles.json)

Env DB mode (when no --from-*):
  DB_HOST DB_PORT DB_USER DB_PASSWORD DB_NAME
`);
}

async function writeSnapshotAtomic(outPath, vehicles, source) {
  await mkdir(path.dirname(outPath), { recursive: true });
  const payload = {
    generatedAt: new Date().toISOString(),
    source,
    count: vehicles.length,
    vehicles,
  };
  const tmp = `${outPath}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  await rename(tmp, outPath);
  return outPath;
}

function attachLookups(catalogo, categorias = [], tipos = []) {
  const catMap = new Map(
    categorias.map((c) => [categoryId(c), categoryLabel(c)]),
  );
  const tipoMap = new Map(
    tipos.map((t) => [tipoId(t), categoryLabel(t)]),
  );

  return catalogo.map((row) => ({
    ...row,
    categoria_nombre:
      row.categoria_nombre ||
      catMap.get(String(row.categoria_id ?? "")) ||
      null,
    tipo_nombre:
      row.tipo_nombre || tipoMap.get(String(row.tipo_id ?? "")) || null,
  }));
}

function normalizeArchivos(archivos = []) {
  return archivos.map((a) => ({
    ...a,
    catalogo_id: a.catalogo_id ?? a.objeto_id,
    archivo: a.archivo ?? a.nombre,
  }));
}

function normalizeFromRawExport(data) {
  if (Array.isArray(data)) {
    if (data[0] && data[0].make && data[0].slug) return data;
    return mapBlackboxCatalog(data, []);
  }

  if (data?.vehicles && Array.isArray(data.vehicles)) {
    if (data.vehicles[0]?.make && data.vehicles[0]?.slug) return data.vehicles;
  }

  const catalogo = data.catalogo || data.bx_s_catalogo || data.rows || [];
  const archivos = normalizeArchivos(
    data.archivos || data.bx_s_catalogo_archivos || [],
  );
  const categorias = data.categorias || data.bx_s_catalogo_categorias || [];
  const tipos = data.tipos || data.bx_s_catalogo_tipos || [];

  const enriched = attachLookups(catalogo, categorias, tipos);
  return mapBlackboxCatalog(enriched, archivos);
}

async function loadFromJson(filePath) {
  const raw = await readFile(path.resolve(filePath), "utf8");
  return normalizeFromRawExport(JSON.parse(raw));
}

async function loadFromSqlDump(sqlPath) {
  const absSql = path.resolve(sqlPath);
  const tmpJson = path.join(ROOT, "exports", `.dump-${process.pid}.json`);
  await mkdir(path.dirname(tmpJson), { recursive: true });
  const py = path.join(ROOT, "scripts", "sql-dump-to-json.py");
  const result = spawnSync("python3", [py, absSql, "-o", tmpJson], {
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(
      `sql-dump-to-json failed: ${result.stderr || result.stdout || result.error}`,
    );
  }
  if (result.stdout?.trim()) console.log(result.stdout.trim());
  try {
    return await loadFromJson(tmpJson);
  } finally {
    try {
      const { unlinkSync } = await import("node:fs");
      unlinkSync(tmpJson);
    } catch {
      // ignore
    }
  }
}

async function loadFromDatabase() {
  const host = process.env.DB_HOST;
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD ?? "";
  const database = process.env.DB_NAME;
  const port = Number(process.env.DB_PORT || 3306);

  if (!host || !user || !database) {
    throw new Error(
      "Missing DB_HOST / DB_USER / DB_NAME. Set them in .env or pass --from-json.",
    );
  }

  let mysql;
  try {
    mysql = await import("mysql2/promise");
  } catch {
    throw new Error("mysql2 is required for DB sync. Run: npm install mysql2");
  }

  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    database,
    charset: "utf8mb4",
  });

  const visibilityClause = `LOWER(c.visibilidad) IN ('publico', 'público')`;

  try {
    let catalogRows;
    try {
      const [rows] = await conn.query(`
        SELECT
          c.*,
          cat.categoria_nombre,
          t.tipo_nombre
        FROM bx_s_catalogo c
        LEFT JOIN bx_s_catalogo_categorias cat
          ON cat.categoria_id = c.categoria_id
        LEFT JOIN bx_s_catalogo_tipos t
          ON t.tipo_id = c.tipo_id
        WHERE c.status = 'publicado'
          AND ${visibilityClause}
        ORDER BY c.id DESC
      `);
      catalogRows = rows;
    } catch (err) {
      console.warn(
        `[warn] Primary catalog query failed (${err.message}). Retrying without tipos join.`,
      );
      const [rows] = await conn.query(`
        SELECT
          c.*,
          cat.categoria_nombre
        FROM bx_s_catalogo c
        LEFT JOIN bx_s_catalogo_categorias cat
          ON cat.categoria_id = c.categoria_id
        WHERE c.status = 'publicado'
          AND ${visibilityClause}
        ORDER BY c.id DESC
      `);
      catalogRows = rows;
    }

    let archivoRows = [];
    try {
      const [rows] = await conn.query(`
        SELECT
          aid,
          objeto_id,
          objeto_id AS catalogo_id,
          nombre,
          nombre AS archivo,
          folder,
          orden,
          status,
          tipo
        FROM bx_s_catalogo_archivos
        WHERE status IN ('publish', 'publicado') OR status = '' OR status IS NULL
        ORDER BY orden ASC, aid ASC
      `);
      archivoRows = rows;
    } catch (err) {
      console.warn(
        `[warn] Could not read bx_s_catalogo_archivos: ${err.message}`,
      );
    }

    return mapBlackboxCatalog(catalogRows, normalizeArchivos(archivoRows));
  } finally {
    await conn.end();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  let vehicles;
  let source;

  if (args.fromJson) {
    source = `json:${path.resolve(args.fromJson)}`;
    vehicles = await loadFromJson(args.fromJson);
  } else if (args.fromSql) {
    source = `sql:${path.resolve(args.fromSql)}`;
    vehicles = await loadFromSqlDump(args.fromSql);
  } else {
    source = `mysql:${process.env.DB_HOST}/${process.env.DB_NAME}`;
    vehicles = await loadFromDatabase();
  }

  const dirty = {
    zeroPrice: vehicles.filter((v) => !v.price).map((v) => v.slug),
    zeroYear: vehicles.filter((v) => !v.year).map((v) => v.slug),
    zeroMileage: vehicles.filter((v) => !v.mileage).map((v) => v.slug),
    emptyImages: vehicles.filter((v) => !v.images?.length).map((v) => v.slug),
  };

  const out = path.resolve(args.out);
  await writeSnapshotAtomic(out, vehicles, source);
  console.log(`Wrote ${vehicles.length} vehicles → ${out} (source=${source})`);
  console.log(
    `Edge cases: zeroPrice=${dirty.zeroPrice.length} zeroYear=${dirty.zeroYear.length} zeroMileage=${dirty.zeroMileage.length} emptyImages=${dirty.emptyImages.length}`,
  );
  if (dirty.zeroMileage.length) {
    console.log(
      `  zeroMileage (kept, km unknown): ${dirty.zeroMileage.slice(0, 12).join(", ")}${dirty.zeroMileage.length > 12 ? "…" : ""}`,
    );
  }
  if (dirty.emptyImages.length) {
    console.warn(
      `  emptyImages: ${dirty.emptyImages.slice(0, 12).join(", ")}${dirty.emptyImages.length > 12 ? "…" : ""}`,
    );
  }
  if (dirty.zeroPrice.length || dirty.zeroYear.length) {
    console.warn(
      `  zeroPrice/year: price=${dirty.zeroPrice.join(", ") || "—"} year=${dirty.zeroYear.join(", ") || "—"}`,
    );
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exitCode = 1;
});
