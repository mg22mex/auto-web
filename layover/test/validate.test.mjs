import assert from "node:assert/strict";
import { test } from "node:test";
import { validarEstado } from "../api/validate.mjs";

const unidad = (extra = {}) => ({
  id: "a", marca: "Kia", modelo: "Rio", tipo: "Propio", estatus: "Disponible",
  llegada: "2026-12-01", anio: 2022, km: 1000, ...extra,
});
const estado = (u) => ({ unidades: [u], vendedores: [], bancosExtra: [] });

test("Baja con fecha se acepta; las unidades actuales sin bajaFecha también", () => {
  assert.deepEqual(validarEstado(estado(unidad())), []);
  assert.deepEqual(validarEstado(estado(unidad({ estatus: "Baja", bajaFecha: "2026-12-31" }))), []);
  assert.deepEqual(validarEstado(estado(unidad({ estatus: "Baja", bajaFecha: null }))), []);
});

test("bajaFecha inválida o fuera de Baja se rechaza", () => {
  assert.equal(validarEstado(estado(unidad({ estatus: "Baja", bajaFecha: "31/12/2026" })))[0].campo, "bajaFecha");
  assert.equal(validarEstado(estado(unidad({ estatus: "Disponible", bajaFecha: "2026-12-31" })))[0].campo, "bajaFecha");
  assert.equal(validarEstado(estado(unidad({ estatus: "Otro" })))[0].campo, "estatus");
});

test("el respaldo v37 sigue siendo {version, unidades, vendedores}", () => {
  const respaldo = { version: 2, unidades: [unidad({ estatus: "Baja", bajaFecha: "2026-12-31" })], vendedores: [] };
  assert.deepEqual(Object.keys(respaldo).sort(), ["unidades", "vendedores", "version"]);
  assert.equal(validarEstado({ unidades: respaldo.unidades, vendedores: respaldo.vendedores, bancosExtra: [] }).length, 0);
});
