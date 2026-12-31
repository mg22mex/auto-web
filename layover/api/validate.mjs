// Reglas mínimas para que un registro malo no rompa la pantalla de todos (B1)
// ni inyecte HTML en los navegadores de los demás (S1).
export const REF_BLOB = /^\/api\/blobs\/([a-f0-9]{64})$/;
const ID = /^[A-Za-z0-9._-]{1,80}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const URL_FOTO = /^https?:\/\/[^\s'"()<>\\]+$/i;
const HTML = /<[a-z!/?]/i;
const MIME_FACTURA = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

const esObjeto = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const esNumero = (v) => v === "" || v == null || (["number", "string"].includes(typeof v) && Number.isFinite(+v));

function tieneHtml(v, clave = "") {
  if (typeof v === "string") return clave !== "notas" && HTML.test(v);
  if (Array.isArray(v)) return v.some((x) => tieneHtml(x));
  if (esObjeto(v)) return Object.entries(v).some(([k, x]) => HTML.test(k) || tieneHtml(x, k));
  return false;
}

export function recibosDe(u) {
  return [u.recibo, ...(u.apartados || []), ...(u.apartadosVencidos || [])].filter(Boolean);
}

function validarUnidad(u) {
  const e = [];
  const falla = (campo, mensaje) => e.push({ id: String(u?.id ?? ""), campo, mensaje });
  if (!esObjeto(u)) return [{ id: "", campo: "unidad", mensaje: "no es un objeto" }];
  if (typeof u.id !== "string" || !ID.test(u.id)) falla("id", "ID no válido");
  for (const k of ["marca", "modelo"]) if (typeof u[k] !== "string" || !u[k].trim()) falla(k, "falta");
  if (!["Propio", "Consigna"].includes(u.tipo)) falla("tipo", "debe ser Propio o Consigna");
  if (!["Disponible", "Apartado", "Vendido", "Baja"].includes(u.estatus)) falla("estatus", "no reconocido");
  if (u.bajaFecha != null && u.bajaFecha !== "") {
    if (typeof u.bajaFecha !== "string" || !FECHA.test(u.bajaFecha) || Number.isNaN(Date.parse(u.bajaFecha)))
      falla("bajaFecha", "falta la fecha de baja (AAAA-MM-DD)");
    else if (u.estatus !== "Baja") falla("bajaFecha", "solo aplica cuando el estatus es Baja");
  }
  if (typeof u.llegada !== "string" || !FECHA.test(u.llegada) || Number.isNaN(Date.parse(u.llegada)))
    falla("llegada", "falta la fecha de llegada (AAAA-MM-DD)");
  for (const k of ["anio", "km", "pContado", "pFin"]) if (!esNumero(u[k])) falla(k, "debe ser un número");
  if (u.fotos != null) {
    if (!Array.isArray(u.fotos)) falla("fotos", "debe ser una lista");
    else if (!u.fotos.every((p) => typeof p === "string" && (REF_BLOB.test(p) || URL_FOTO.test(p))))
      falla("fotos", "hay una foto con formato no permitido");
  }
  if (u.factura != null) {
    const f = u.factura;
    if (!esObjeto(f) || typeof f.name !== "string" || !MIME_FACTURA.includes(f.type) || !REF_BLOB.test(f.data))
      falla("factura", "archivo de factura no permitido");
  }
  for (const k of ["recibo", "venta", "contrato", "costos"])
    if (u[k] != null && !esObjeto(u[k])) falla(k, "formato no válido");
  for (const k of ["apartados", "apartadosVencidos"])
    if (u[k] != null && !(Array.isArray(u[k]) && u[k].every(esObjeto))) falla(k, "formato no válido");
  const gastos = u.costos?.gastos;
  if (gastos != null && !(Array.isArray(gastos) && gastos.every(esObjeto))) falla("costos", "gastos no válidos");
  if (!e.length) {
    for (const r of recibosDe(u))
      if (r.folio != null && !(Number.isInteger(+r.folio) && +r.folio > 0 && +r.folio < 1e7)) falla("recibo", "folio no válido");
    if (tieneHtml(u)) falla("contenido", "contiene etiquetas HTML");
  }
  return e;
}

export function validarEstado(estado) {
  if (!esObjeto(estado) || !["unidades", "vendedores", "bancosExtra"].every((k) => Array.isArray(estado[k])))
    return [{ id: "", campo: "estado", mensaje: "se esperan las listas unidades, vendedores y bancosExtra" }];
  const errores = estado.unidades.flatMap(validarUnidad);
  const ids = estado.unidades.map((u) => u?.id);
  if (new Set(ids).size !== ids.length) errores.push({ id: "", campo: "id", mensaje: "hay IDs repetidos" });
  if (!estado.vendedores.every((v) => esObjeto(v) && typeof v.nombre === "string" && v.nombre.trim() && typeof v.sucursal === "string") || tieneHtml(estado.vendedores))
    errores.push({ id: "", campo: "vendedores", mensaje: "lista de vendedores no válida" });
  if (!estado.bancosExtra.every((b) => esObjeto(b) && typeof b.n === "string" && b.n.trim() && Number.isFinite(b.t) && Number.isFinite(b.a)) || tieneHtml(estado.bancosExtra))
    errores.push({ id: "", campo: "bancosExtra", mensaje: "lista de bancos no válida" });
  return errores;
}

export function mimeDe(b) {
  const s = b.subarray(0, 12).toString("latin1");
  if (s.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (s.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") return "image/webp";
  if (s.startsWith("%PDF-")) return "application/pdf";
  return null;
}
