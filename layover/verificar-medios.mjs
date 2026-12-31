// Comprueba que las 156 fotos/facturas del archivo ya están en el layover.
// No escribe en la base ni publica nada. Uso:
//   node verificar-medios.mjs <manifiesto.csv> <carpeta-blobs> <estado.json>
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const [manifiesto, blobs, estadoPath] = process.argv.slice(2);
if (!manifiesto || !blobs || !estadoPath) {
  console.error("Uso: node verificar-medios.mjs <manifiesto.csv> <carpeta-blobs> <estado.json>");
  process.exit(1);
}

const filas = (await readFile(manifiesto, "utf8")).trim().split(/\r?\n/).slice(1).map((l) => {
  const c = l.split(",");
  return { id: c[1], sha: c[8], archivo: c[6] };
});
const enDisco = new Set();
async function walk(dir) {
  for (const n of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, n.name);
    if (n.isDirectory()) await walk(p);
    else if (/^[a-f0-9]{64}$/.test(n.name)) enDisco.add(n.name);
  }
}
await walk(blobs);

const estado = JSON.parse(await readFile(estadoPath, "utf8"));
const refs = new Set();
for (const u of estado.unidades || []) {
  for (const f of u.fotos || []) if (f.startsWith("/api/blobs/")) refs.add(f.slice(11));
  if (u.factura?.data?.startsWith("/api/blobs/")) refs.add(u.factura.data.slice(11));
}

const faltanBlob = filas.filter((f) => !enDisco.has(f.sha));
const faltanRef = filas.filter((f) => !refs.has(f.sha));
const urls = (estado.unidades || []).flatMap((u) => (u.fotos || []).filter((f) => /^https?:/i.test(f)));
console.log(JSON.stringify({
  manifiesto: filas.length,
  blobs: enDisco.size,
  refs: refs.size,
  faltanBlob: faltanBlob.map((f) => f.id),
  faltanRef: faltanRef.map((f) => f.id),
  fotosUrl: urls.length,
  unidades: (estado.unidades || []).length,
}));
if (filas.length !== 156 || faltanBlob.length || faltanRef.length || urls.length) process.exit(2);
