import { createHash, randomBytes } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, statfs, unlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import mysql from "mysql2/promise";
import { mimeDe, recibosDe, REF_BLOB, validarEstado } from "./validate.mjs";

const comprimir = promisify(gzip);
const descomprimir = promisify(gunzip);

export class ErrorApi extends Error {
  constructor(estatus, codigo, extra = {}) {
    super(codigo);
    Object.assign(this, { estatus, codigo, extra });
  }
}

// JSON con llaves ordenadas: compara contenido sin importar el orden de captura.
const estable = (v) =>
  JSON.stringify(v, (_, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]]))
      : x,
  );
const sinRev = (u) => { const c = { ...u }; delete c._rev; return c; };

async function escribirSeguro(destino, datos) {
  const tmp = `${destino}.${randomBytes(6).toString("hex")}.tmp`;
  const f = await open(tmp, "wx", 0o600);
  try {
    await f.writeFile(datos);
    await f.sync();
  } finally {
    await f.close();
  }
  await rename(tmp, destino);
}

export function poolDesdeEnv(env = process.env) {
  for (const k of ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"]) if (!env[k]) throw new Error(`Falta ${k}`);
  return mysql.createPool({
    host: env.DB_HOST, port: Number(env.DB_PORT || 3306), user: env.DB_USER,
    password: env.DB_PASSWORD, database: env.DB_NAME,
    charset: "utf8mb4", timezone: "Z", jsonStrings: true, // MariaDB marca doc como JSON y mysql2 lo abriría solo
    connectionLimit: 5, connectTimeout: 10000,
  });
}

export async function crearStore({ pool, dataDir, retencionDias = 60, minLibreMb = 1024 }) {
  const dirBlobs = path.join(dataDir, "blobs");
  const dirRespaldos = path.join(dataDir, "backups");
  await mkdir(dirBlobs, { recursive: true, mode: 0o700 });
  await mkdir(dirRespaldos, { recursive: true, mode: 0o700 });

  const rutaBlob = (sha) => path.join(dirBlobs, sha.slice(0, 2), sha);

  async function leerFila(con, bloquear = false) {
    const [[f]] = await con.query(
      `SELECT version, doc, updated_at, updated_by FROM layover_state WHERE id = 1${bloquear ? " FOR UPDATE" : ""}`);
    if (!f) throw new Error("Falta la fila de layover_state; aplica sql/001_init.sql");
    const [[fol]] = await con.query("SELECT ultimo FROM folios WHERE clave = 'recibo'");
    return { version: f.version, updated_at: f.updated_at.toISOString(), updated_by: f.updated_by, rcFolio: fol.ultimo, ...JSON.parse(f.doc) };
  }

  async function respaldar(estado, motivo, cuando = estado.updated_at) {
    const v = String(estado.version).padStart(6, "0");
    if (motivo === "auto") {
      const ya = (await readdir(dirRespaldos)).find((n) => n.endsWith(`_v${v}_auto.json.gz`));
      if (ya) return ya;
    }
    const nombre = `${cuando.replace(/[:.]/g, "-")}_v${v}_${motivo}.json.gz`;
    // "version: 2" es el formato de respaldo de v37.
    const datos = { version: 2, estado_version: estado.version, updated_at: estado.updated_at, updated_by: estado.updated_by,
      rcFolio: estado.rcFolio, unidades: estado.unidades, vendedores: estado.vendedores, bancosExtra: estado.bancosExtra };
    await escribirSeguro(path.join(dirRespaldos, nombre), await comprimir(JSON.stringify(datos)));
    return nombre;
  }

  async function guardar({ version, estado, eliminadas = [], rcFolio = 0, usuario, forzar = false }) {
    const errores = validarEstado(estado);
    if (errores.length) throw new ErrorApi(422, "datos_invalidos", { errores });
    const refs = new Set(estado.unidades.flatMap((u) => [...(u.fotos || []), u.factura?.data]).map((p) => REF_BLOB.exec(p || "")?.[1]).filter(Boolean));
    const faltan = [...refs].filter((sha) => !existsSync(rutaBlob(sha)));
    if (faltan.length) throw new ErrorApi(422, "faltan_archivos", { archivos: faltan });
    if (!Number.isInteger(rcFolio) || rcFolio < 0 || rcFolio >= 1e7) throw new ErrorApi(422, "folio_invalido");

    const con = await pool.getConnection();
    let nuevo;
    try {
      await con.beginTransaction();
      const actual = await leerFila(con, true);
      const meta = { version: actual.version, updated_at: actual.updated_at, updated_by: actual.updated_by };
      if (!forzar && version !== actual.version) throw new ErrorApi(409, "version_conflict", meta);

      const previas = new Map(actual.unidades.map((u) => [u.id, u]));
      const entrantes = new Set(estado.unidades.map((u) => u.id));
      const ausentes = [...previas.keys()].filter((id) => !entrantes.has(id));
      const sinAvisar = ausentes.filter((id) => !eliminadas.includes(id));
      if (!forzar && sinAvisar.length) throw new ErrorApi(422, "unidades_ausentes", { ids: sinAvisar });

      const v = actual.version + 1;
      const bitacora = [];
      const revs = {};
      const unidades = estado.unidades.map((u) => {
        const antes = previas.get(u.id);
        const limpia = sinRev(u);
        if (antes && estable(sinRev(antes)) === estable(limpia)) return antes;
        if (!forzar && antes && u._rev !== antes._rev) throw new ErrorApi(409, "unidad_conflict", { ...meta, id: u.id });
        revs[u.id] = v;
        bitacora.push([antes ? "editar" : "crear", "unidad", u.id, antes ?? null, limpia]);
        return { ...limpia, _rev: v };
      });
      for (const id of ausentes) bitacora.push(["eliminar", "unidad", id, previas.get(id), null]);
      for (const k of ["vendedores", "bancosExtra"])
        if (estable(actual[k]) !== estable(estado[k])) bitacora.push(["editar", k, "", actual[k], estado[k]]);

      const folio = Math.max(actual.rcFolio, rcFolio, ...unidades.flatMap(recibosDe).map((r) => +r.folio || 0));
      if (!bitacora.length && folio === actual.rcFolio && !forzar) {
        await con.rollback();
        return { ...meta, rcFolio: actual.rcFolio, revs };
      }

      await respaldar(actual, "auto"); // sin respaldo previo no se escribe
      const ahora = new Date();
      if (forzar) bitacora.unshift(["restaurar", "estado", "", null, null]);
      nuevo = { version: v, updated_at: ahora.toISOString(), updated_by: usuario, rcFolio: folio,
        unidades, vendedores: estado.vendedores, bancosExtra: estado.bancosExtra };
      await con.query("UPDATE layover_state SET version = ?, doc = ?, updated_at = ?, updated_by = ? WHERE id = 1",
        [v, JSON.stringify({ unidades, vendedores: estado.vendedores, bancosExtra: estado.bancosExtra }), ahora, usuario]);
      await con.query("UPDATE folios SET ultimo = GREATEST(ultimo, ?) WHERE clave = 'recibo'", [folio]);
      for (const [accion, entidad, id, antes, despues] of bitacora)
        await con.query(
          "INSERT INTO audit_log (en, usuario, accion, entidad, entidad_id, state_version, antes, despues) VALUES (?,?,?,?,?,?,?,?)",
          [ahora, usuario, accion, entidad, id, v, antes && JSON.stringify(antes), despues && JSON.stringify(despues)]);
      await con.commit();
      nuevo.revs = revs;
    } catch (err) {
      await con.rollback().catch(() => {});
      throw err;
    } finally {
      con.release();
    }
    let respaldo = null;
    try {
      respaldo = await respaldar(nuevo, "auto");
    } catch (err) {
      console.error("respaldo posterior falló:", err.code || err.message);
    }
    return { version: nuevo.version, updated_at: nuevo.updated_at, updated_by: nuevo.updated_by, rcFolio: nuevo.rcFolio, revs: nuevo.revs, respaldo };
  }

  return {
    leer: () => leerFila(pool),
    guardar,
    ping: () => pool.query("SELECT 1"),

    async siguienteFolio() {
      const [r] = await pool.query("UPDATE folios SET ultimo = LAST_INSERT_ID(ultimo + 1) WHERE clave = 'recibo'");
      if (!r.insertId) throw new Error("No se pudo generar el folio");
      return r.insertId;
    },

    async respaldoManual() {
      const estado = await leerFila(pool);
      return { archivo: await respaldar(estado, "manual", new Date().toISOString()), version: estado.version, unidades: estado.unidades.length };
    },
    async listarRespaldos() {
      return (await readdir(dirRespaldos)).filter((n) => n.endsWith(".json.gz")).sort().reverse();
    },
    async leerRespaldo(nombre) {
      if (path.basename(nombre) !== nombre) throw new Error("Indica solo el nombre del archivo");
      return JSON.parse(await descomprimir(await readFile(path.join(dirRespaldos, nombre))));
    },
    // Conserva todo lo reciente; de lo viejo, el último automático de cada día.
    async depurar() {
      const limite = new Date(Date.now() - retencionDias * 864e5).toISOString().slice(0, 10);
      const viejos = (await readdir(dirRespaldos)).filter((n) => n.endsWith("_auto.json.gz") && n.slice(0, 10) < limite).sort();
      const borrar = viejos.filter((n, i) => viejos[i + 1]?.slice(0, 10) === n.slice(0, 10));
      for (const n of borrar) await unlink(path.join(dirRespaldos, n));
      return borrar.length;
    },

    async guardarBlob(sha, datos) {
      if (createHash("sha256").update(datos).digest("hex") !== sha) throw new ErrorApi(400, "hash_no_coincide");
      const tipo = mimeDe(datos);
      if (!tipo) throw new ErrorApi(415, "tipo_no_permitido");
      const ruta = rutaBlob(sha);
      if (!existsSync(ruta)) {
        const d = await statfs(dirBlobs);
        if (d.bavail * d.bsize < minLibreMb * 1048576) throw new ErrorApi(507, "disco_lleno");
        await mkdir(path.dirname(ruta), { recursive: true, mode: 0o700 });
        await escribirSeguro(ruta, datos);
      }
      return tipo;
    },
    async leerBlob(sha) {
      try {
        const datos = await readFile(rutaBlob(sha));
        return { datos, tipo: mimeDe(datos) };
      } catch (err) {
        if (err.code === "ENOENT") throw new ErrorApi(404, "no_existe");
        throw err;
      }
    },
  };
}
