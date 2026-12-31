// Publicador de una vía: layover → archivo de catálogo.
// Por omisión solo simula. --live escribe únicamente si LAYOVER_PUBLISH=1.
// Nunca escribe autosell_blackbox, web.env ni /opt/auto-web/data/vehicles.json.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { poolDesdeEnv } from "./api/store.mjs";

const PUBLICOS = new Set(["Disponible", "Apartado"]);
const OCULTOS = ["dueno", "duenoTel", "costos", "notas", "factura", "contrato", "venta", "recibo", "apartados", "apartadosVencidos", "niv", "numFact", "tipoFact", "tieneFact", "bajaFecha"];

const slugParte = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function huella(make, model, year) {
  return `${slugParte(make)}|${slugParte(model)}|${year}`;
}

function blobSha(ref) {
  const m = /^\/api\/blobs\/([a-f0-9]{64})$/.exec(ref || "");
  return m ? m[1] : null;
}

export function filaPublica(u, mediaBase) {
  const year = Number(u.anio);
  const price = Number(u.pContado);
  const kmBlank = u.km === "" || u.km == null;
  const sha = blobSha((u.fotos || [])[0]);
  const faltan = [];
  if (!PUBLICOS.has(u.estatus)) faltan.push("estatus");
  if (!Number.isFinite(year) || year < 1950) faltan.push("anio");
  if (!Number.isFinite(price) || price <= 0) faltan.push("pContado");
  if (kmBlank) faltan.push("km");
  if (!sha) faltan.push("foto");
  if (faltan.length) return { skip: faltan, id: u.id, estatus: u.estatus };
  const make = String(u.marca).trim();
  const model = String(u.modelo).trim();
  const id = String(u.id);
  return {
    vehicle: {
      id,
      externalId: id,
      slug: `${slugParte(make)}-${slugParte(model)}-${year}-${slugParte(id)}`,
      make,
      model,
      year,
      price,
      mileage: Number(u.km),
      transmission: "—",
      exteriorColor: String(u.color || "").trim() || "—",
      bodyType: "—",
      guaranteed: false,
      // El catálogo actual solo lista Available. Apartado queda en el archivo como Sold.
      status: u.estatus === "Disponible" ? "Available" : "Sold",
      images: [`${mediaBase.replace(/\/+$/, "")}/${sha}.jpg`],
      description: `${make} ${model} ${year}`,
    },
    sha,
  };
}

export function armarCatalogo(unidades, mediaBase) {
  const vehicles = [];
  const skipped = [];
  const shas = [];
  for (const u of unidades) {
    const r = filaPublica(u, mediaBase);
    if (r.skip) skipped.push(r);
    else { vehicles.push(r.vehicle); shas.push(r.sha); }
  }
  vehicles.sort((a, b) => a.id.localeCompare(b.id));
  return { vehicles, skipped, shas };
}

export function resumen(unidades, armado, catalogoActual) {
  const skipEstatus = armado.skipped.filter((s) => s.skip.includes("estatus"));
  const actuales = new Map((catalogoActual || []).map((v) => [huella(v.make, v.model, v.year), v]));
  const publicados = new Set(armado.vehicles.map((v) => huella(v.make, v.model, v.year)));
  let coinciden = 0;
  for (const k of publicados) if (actuales.has(k)) coinciden++;
  return {
    leidas: unidades.length,
    publicables: armado.vehicles.length,
    disponibles: armado.vehicles.filter((v) => v.status === "Available").length,
    apartadas: armado.vehicles.filter((v) => v.status === "Sold").length,
    omitidas: armado.skipped.length,
    omitidasPorEstatus: skipEstatus.length,
    vendidas: unidades.filter((u) => u.estatus === "Vendido").length,
    bajas: unidades.filter((u) => u.estatus === "Baja").length,
    omitidasKmVacio: armado.skipped.filter((s) => s.skip.includes("km")).map((s) => s.id),
    kmCero: armado.vehicles.filter((v) => v.mileage === 0).map((v) => v.id),
    detalleOmitidas: armado.skipped.map((s) => ({ id: s.id, estatus: s.estatus, faltan: s.skip })),
    camposRetirados: OCULTOS,
    catalogoActual: (catalogoActual || []).length,
    coincidenMarcaModeloAnio: coinciden,
    soloEnLayover: armado.vehicles.length - coinciden,
    soloEnCatalogoActual: (catalogoActual || []).filter((v) => !publicados.has(huella(v.make, v.model, v.year))).length,
  };
}

function contieneOculto(texto, unidades) {
  for (const u of unidades) {
    for (const k of ["duenoTel", "niv", "numFact"]) {
      const v = String(u[k] || "").trim();
      if (v.length >= 5 && texto.includes(v)) return k;
    }
    const notas = String(u.notas || "").trim();
    if (notas.length >= 12 && texto.includes(notas)) return "notas";
  }
  return null;
}

async function leerEstado(env) {
  if (env.LAYOVER_STATE_JSON) return JSON.parse(await readFile(env.LAYOVER_STATE_JSON, "utf8"));
  const pool = poolDesdeEnv(env);
  try {
    const [[row]] = await pool.query("SELECT version, doc FROM layover_state WHERE id = 1");
    if (!row) throw new Error("layover_state vacío");
    return { version: row.version, ...JSON.parse(row.doc) };
  } finally {
    await pool.end();
  }
}

async function main() {
  const live = process.argv.includes("--live");
  const env = process.env;
  const outDir = path.resolve(env.LAYOVER_PUBLISH_DIR || "/var/lib/autosell-publish");
  const mediaBase = env.LAYOVER_PUBLISH_MEDIA_BASE || "https://autosell.mx/media/layover";
  const blobDir = path.join(env.LAYOVER_DATA_DIR || "/var/lib/autosell-layover", "blobs");
  if (live && env.LAYOVER_PUBLISH !== "1") {
    console.error("Publicación apagada. Para escribir el archivo de salida: LAYOVER_PUBLISH=1");
    process.exit(2);
  }
  if (outDir === "/opt/auto-web" || outDir.startsWith("/opt/auto-web/") || outDir.includes("autosell_blackbox")) {
    console.error("El destino de publicación no puede ser el sitio ni Blackbox.");
    process.exit(2);
  }
  const estado = await leerEstado(env);
  const unidades = estado.unidades || [];
  const armado = armarCatalogo(unidades, mediaBase);
  let actual = [];
  if (env.LAYOVER_CATALOG_JSON) {
    const snap = JSON.parse(await readFile(env.LAYOVER_CATALOG_JSON, "utf8"));
    actual = Array.isArray(snap) ? snap : snap.vehicles || [];
  }
  const info = resumen(unidades, armado, actual);
  const cuerpo = { source: "layover", stateVersion: estado.version || null, count: armado.vehicles.length, vehicles: armado.vehicles };
  const texto = JSON.stringify(cuerpo);
  const filtrado = contieneOculto(texto, unidades);
  if (filtrado) {
    console.error("La salida todavía contiene un dato interno:", filtrado);
    process.exit(3);
  }
  if ([...texto.matchAll(/https?:\/\/[^"]+/g)].some((m) => m[0].includes(":8443") || m[0].includes("/api/blobs/"))) {
    console.error("La salida apunta a un archivo privado del layover.");
    process.exit(3);
  }
  console.log(JSON.stringify({ modo: live ? "live" : "dry-run", destino: live ? outDir : null, ...info }, null, 2));
  if (!live) return;

  await mkdir(outDir, { recursive: true, mode: 0o755 });
  const mediaDir = path.join(outDir, "media");
  await mkdir(mediaDir, { recursive: true, mode: 0o755 });
  for (const sha of new Set(armado.shas)) {
    const origen = path.join(blobDir, sha.slice(0, 2), sha);
    await copyFile(origen, path.join(mediaDir, `${sha}.jpg`));
  }
  const destino = path.join(outDir, "catalog.json");
  const previo = await readFile(destino, "utf8").catch(() => "");
  const hash = createHash("sha256").update(texto).digest("hex");
  if (previo) {
    const antes = JSON.parse(previo);
    const mismo = JSON.stringify(antes.vehicles) === JSON.stringify(cuerpo.vehicles)
      && antes.stateVersion === cuerpo.stateVersion
      && antes.count === cuerpo.count;
    if (mismo) {
      console.log(JSON.stringify({ escrito: false, motivo: "sin cambios", sha256: hash }));
      return;
    }
  }
  const salida = JSON.stringify({ generatedAt: new Date().toISOString(), ...cuerpo });
  const tmp = `${destino}.tmp`;
  await writeFile(tmp, salida, { mode: 0o644 });
  await rename(tmp, destino);
  await writeFile(path.join(outDir, "audit.jsonl"), `${JSON.stringify({ en: new Date().toISOString(), stateVersion: estado.version || null, publicables: armado.vehicles.length, omitidas: armado.skipped.length, sha256: hash })}\n`, { flag: "a", mode: 0o600 });
  console.log(JSON.stringify({ escrito: true, archivo: destino, sha256: hash }));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
