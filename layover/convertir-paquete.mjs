// Convierte el paquete "Autosell_datos_para_servidor" en un respaldo v37 para el botón «Restaurar».
// Uso: node convertir-paquete.mjs <carpeta del paquete> <salida.json>
// No se conecta a ninguna base. La salida tiene datos de dueños: no va en git ni en carpetas web.
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { mimeDe, validarEstado } from "./api/validate.mjs";

const [dir, salida] = process.argv.slice(2);
if (!dir || !salida) { console.error("Uso: node convertir-paquete.mjs <carpeta> <salida.json>"); process.exit(1); }

const filas = JSON.parse(await readFile(path.join(dir, "unidades.json"), "utf8"));
const medios = path.join(dir, "copiar_a_storage", "importados");
const cuenta = { unidades: 0, vendedores: 0, fotosArchivo: 0, fotosEnlace: 0, sinFoto: 0, facturas: 0, sinKm: 0, km0: 0 };

async function incrustar(archivo) {
  const b = await readFile(archivo), tipo = mimeDe(b);
  if (!tipo) throw new Error("Tipo de archivo no permitido: " + archivo);
  return { tipo, data: `data:${tipo};base64,${b.toString("base64")}` };
}

// "2024" y 2024 quedan igual; vacío sigue vacío (dato desconocido) y no se confunde con 0.
// Un texto que no es número da NaN y la validación lo rechaza.
const num = (v) => (v == null || String(v).trim() === "" ? "" : Number(v));
const unidades = [];
for (const f of filas) {
  const id = f.id_original;
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(id) || /^\.+$/.test(id)) throw new Error("ID no válido: " + id);
  const carpeta = path.join(medios, id);
  const archivos = (await readdir(carpeta).catch((e) => { if (e.code === "ENOENT") return []; throw e; })).sort();
  const foto = archivos.find((n) => n.startsWith(`${id}_foto1.`));
  const u = {
    id, marca: f.marca, modelo: f.modelo, anio: num(f.anio), km: num(f.km), color: f.color, niv: f.niv_placas,
    llegada: f.fecha_llegada, estatus: f.estatus, tipo: f.tipo, dueno: f.dueno_consigna, duenoTel: f.telefono_dueno,
    tieneFact: f.tiene_factura, tipoFact: f.tipo_factura, numFact: f.numero_factura,
    pContado: num(f.precio_contado), pFin: num(f.precio_financiado), notas: f.notas, fotos: [], factura: null,
  };
  // Si la foto pendiente ya se descargó se incrusta; si no, queda el enlace, como en el respaldo original.
  if (foto) { u.fotos.push((await incrustar(path.join(carpeta, foto))).data); cuenta.fotosArchivo++; }
  else if (f.fotos_guardadas) throw new Error(`Falta el archivo de la foto de ${id}: ${f.fotos_guardadas}`);
  else if (f.fotos_url) { u.fotos.push(f.fotos_url); cuenta.fotosEnlace++; }
  else cuenta.sinFoto++;
  if (u.km === "") cuenta.sinKm++;
  if (u.km === 0) cuenta.km0++;
  if (f.factura_archivo) {
    const nombre = path.basename(f.factura_archivo);
    const { tipo, data } = await incrustar(path.join(carpeta, nombre));
    u.factura = { name: nombre, type: tipo, data };
    cuenta.facturas++;
  }
  unidades.push(u);
}

const vendedores = (await readFile(path.join(dir, "vendedores.csv"), "utf8")).replace(/^\uFEFF/, "").trim().split(/\r?\n/).slice(1)
  .map((l) => { const p = l.split(","); if (p.length !== 2) throw new Error("Renglón de vendedor no válido: " + l); return { nombre: p[0].trim(), sucursal: p[1].trim() }; });

// Mismas reglas que la API; los archivos incrustados todavía no tienen referencia, así que se sustituyen al revisar.
const REF = "/api/blobs/" + "0".repeat(64);
const errores = validarEstado({ vendedores, bancosExtra: [], unidades: unidades.map((u) => ({
  ...u, fotos: u.fotos.map((p) => (p.startsWith("data:") ? REF : p)), factura: u.factura && { ...u.factura, data: REF } })) });
if (errores.length) { console.error("No se generó:", JSON.stringify(errores.slice(0, 20), null, 1)); process.exit(1); }

cuenta.unidades = unidades.length;
cuenta.vendedores = vendedores.length;
await writeFile(salida, JSON.stringify({ version: 2, unidades, vendedores }), { mode: 0o600, flag: "wx" });
console.log(JSON.stringify(cuenta));
