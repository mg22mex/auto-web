// Necesita una MariaDB desechable en DB_* (ver README). Reinicia las tablas: nunca apuntar a producción.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { crearApp } from "../api/server.mjs";
import { crearStore, poolDesdeEnv } from "../api/store.mjs";

if (process.env.LAYOVER_TEST_DB !== "desechable") throw new Error("Define LAYOVER_TEST_DB=desechable para confirmar que la base se puede borrar");

let pool, store, srv, base, dir;
const unidad = (id, extra = {}) => ({ id, marca: "Kia", modelo: "Rio", tipo: "Propio", estatus: "Disponible", llegada: "2026-12-01", anio: 2022, km: 1000, ...extra });
const api = async (metodo, ruta, cuerpo, headers = {}) => {
  const crudo = Buffer.isBuffer(cuerpo);
  const r = await fetch(base + ruta, { method: metodo, headers: { "X-Layover-User": "ana", ...(cuerpo && !crudo ? { "Content-Type": "application/json" } : {}), ...headers }, body: crudo ? cuerpo : cuerpo && JSON.stringify(cuerpo) });
  return { s: r.status, h: r.headers, b: r.status === 204 ? null : await r.clone().json().catch(() => null), r };
};
const leer = async () => (await api("GET", "/api/state")).b;
const poner = (e, cambios = {}, extra = {}) => api("PUT", "/api/state", { version: e.version, estado: { unidades: e.unidades, vendedores: e.vendedores, bancosExtra: e.bancosExtra, ...cambios }, ...extra });

before(async () => {
  pool = poolDesdeEnv();
  await pool.query(`UPDATE layover_state SET version=1, doc='{"unidades":[],"vendedores":[],"bancosExtra":[]}' WHERE id=1`);
  await pool.query("UPDATE folios SET ultimo=0 WHERE clave='recibo'");
  dir = await mkdtemp(path.join(tmpdir(), "layover-"));
  store = await crearStore({ pool, dataDir: dir, minLibreMb: 1 });
  srv = crearApp(store).listen(0, "127.0.0.1");
  await new Promise((r) => srv.once("listening", r));
  base = `http://127.0.0.1:${srv.address().port}`;
});
after(async () => { srv.close(); await pool.end(); });

test("crea, persiste y respalda antes y después", async () => {
  const e = await leer();
  assert.equal(e.version, 1);
  const r = await poner(e, { unidades: [unidad("a"), unidad("b")] });
  assert.equal(r.s, 200);
  assert.deepEqual(r.b.revs, { a: 2, b: 2 });
  assert.equal((await leer()).unidades.length, 2);
  assert.equal((await leer()).updated_by, "ana");
  const archivos = await store.listarRespaldos();
  assert.ok(archivos.some((n) => n.includes("_v000001_auto")) && archivos.some((n) => n.includes("_v000002_auto")));
});

test("guardar sin cambios no sube la versión; since devuelve 204", async () => {
  const e = await leer();
  assert.equal((await poner(e)).b.version, e.version);
  assert.equal((await api("GET", `/api/state?since=${e.version}`)).s, 204);
});

test("concurrencia: versión vieja, unidad vieja y unidad ausente", async () => {
  const e = await leer();
  const editada = e.unidades.map((u) => (u.id === "a" ? { ...u, km: 2000 } : u));
  assert.equal((await poner(e, { unidades: editada })).s, 200);
  const viejo = await poner(e, { unidades: editada });
  assert.equal(viejo.s, 409);
  assert.equal(viejo.b.error, "version_conflict");
  const e2 = await leer();
  const choque = await poner({ ...e2, unidades: e.unidades });
  assert.equal(choque.b.error, "unidad_conflict");
  const falta = await poner(e2, { unidades: e2.unidades.filter((u) => u.id !== "b") });
  assert.equal(falta.b.error, "unidades_ausentes");
  assert.equal((await poner(e2, { unidades: e2.unidades.filter((u) => u.id !== "b") }, { eliminadas: ["b"] })).s, 200);
  assert.deepEqual((await leer()).unidades.map((u) => u.id), ["a"]);
});

test("dos guardados simultáneos: uno gana y el otro recibe 409", async () => {
  const e = await leer();
  const rs = await Promise.all([1, 2].map((n) => poner(e, { unidades: [...e.unidades, unidad("s" + n)] })));
  assert.deepEqual(rs.map((r) => r.s).sort(), [200, 409]);
});

test("rechaza registros que romperían la pantalla o traen HTML", async () => {
  const e = await leer();
  for (const malo of [unidad("x", { llegada: "" }), unidad("x", { estatus: "Otro" }), unidad("x' onclick"), unidad("x", { color: "<img src=x>" }), unidad("x", { fotos: ["javascript:1"] }), unidad("x", { fotos: ["data:image/png;base64,AA"] })]) {
    const r = await poner(e, { unidades: [...e.unidades, malo] });
    assert.equal(r.s, 422, JSON.stringify(malo));
    assert.equal(r.b.error, "datos_invalidos");
  }
  assert.equal((await poner(e, { unidades: [...e.unidades, unidad("n", { notas: "precio <b> a tratar" })] })).s, 200);
});

test("folios únicos y nunca por debajo de los existentes", async () => {
  const fs = await Promise.all(Array.from({ length: 10 }, () => api("POST", "/api/folios/recibo")));
  assert.equal(new Set(fs.map((f) => f.b.folio)).size, 10);
  const e = await leer();
  await poner(e, {}, { rcFolio: 500 });
  assert.equal((await api("POST", "/api/folios/recibo")).b.folio, 501);
});

test("archivos: tipo, hash y referencia existente", async () => {
  const png = Buffer.from("89504e470d0a1a0a0000", "hex");
  const sha = createHash("sha256").update(png).digest("hex");
  const e = await leer();
  const con = [...e.unidades, unidad("f", { fotos: [`/api/blobs/${sha}`] })];
  assert.equal((await poner(e, { unidades: con })).b.error, "faltan_archivos");
  assert.equal((await api("PUT", `/api/blobs/${"0".repeat(64)}`, png)).s, 400);
  const html = Buffer.from("<html>");
  assert.equal((await api("PUT", `/api/blobs/${createHash("sha256").update(html).digest("hex")}`, html)).s, 415);
  assert.equal((await api("PUT", `/api/blobs/${sha}`, png)).s, 201);
  const g = await api("GET", `/api/blobs/${sha}`);
  assert.equal(g.h.get("content-type"), "image/png");
  assert.equal((await poner(e, { unidades: con })).s, 200);
});

test("bloquea escrituras desde otro sitio y cuerpos inválidos", async () => {
  assert.equal((await api("POST", "/api/backups", null, { "Sec-Fetch-Site": "cross-site" })).s, 403);
  assert.equal((await api("POST", "/api/backups", null, { "Sec-Fetch-Site": "same-site" })).s, 403);
  assert.equal((await api("PUT", "/api/state", {})).s, 400);
  assert.equal((await api("GET", "/api/blobs/..%2f..%2fetc")).s, 404);
});

test("respaldo manual y restauración como versión nueva", async () => {
  const e = await leer();
  const m = await api("POST", "/api/backups");
  assert.equal(m.s, 201);
  await poner(e, { unidades: [] }, { eliminadas: e.unidades.map((u) => u.id) });
  const r = await store.leerRespaldo(m.b.archivo);
  const out = await store.guardar({ forzar: true, usuario: "t", estado: { unidades: r.unidades, vendedores: r.vendedores, bancosExtra: r.bancosExtra } });
  assert.ok(out.version > e.version + 1);
  assert.equal((await leer()).unidades.length, e.unidades.length);
});

test("el respaldo vacío de v37 no contiene nada que importar", async () => {
  const v = JSON.parse(await readFile(new URL("respaldo-vacio.json", import.meta.url), "utf8"));
  assert.deepEqual([v.unidades.length, v.vendedores.length], [0, 0]);
});

test("la cuenta de la API no puede alterar la bitácora", async () => {
  const [[{ n }]] = await pool.query("SELECT COUNT(*) n FROM audit_log");
  assert.ok(n > 5);
  await assert.rejects(pool.query("DELETE FROM audit_log"), /denied/);
});
