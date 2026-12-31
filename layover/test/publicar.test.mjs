import assert from "node:assert/strict";
import { test } from "node:test";
import { armarCatalogo, filaPublica, resumen } from "../publicar-catalogo.mjs";

const sha = "a".repeat(64);
const base = {
  id: "xl-1", marca: "Kia", modelo: "Rio", anio: 2022, km: 1000, color: "Rojo",
  pContado: 200000, estatus: "Disponible", fotos: [`/api/blobs/${sha}`],
  dueno: "Nombre privado", duenoTel: "6140000000", notas: "nota interna larga",
  costos: { compra: 1 }, factura: { name: "f.jpg", type: "image/jpeg", data: `/api/blobs/${"b".repeat(64)}` },
  niv: "ABC123456", numFact: "F-99",
};

test("publica solo campos de catálogo y una URL pública", () => {
  const r = filaPublica(base, "https://autosell.mx/media/layover");
  assert.equal(r.vehicle.status, "Available");
  assert.deepEqual(r.vehicle.images, [`https://autosell.mx/media/layover/${sha}.jpg`]);
  const texto = JSON.stringify(r.vehicle);
  for (const privado of ["Nombre privado", "6140000000", "nota interna", "ABC123456", "F-99", "/api/blobs/", "costos"])
    assert.equal(texto.includes(privado), false, privado);
});

test("omite vendidas, bajas, km vacío y fotos que no son del layover", () => {
  const armado = armarCatalogo([
    base,
    { ...base, id: "v", estatus: "Vendido" },
    { ...base, id: "b", estatus: "Baja", bajaFecha: "2026-12-31" },
    { ...base, id: "k", km: "" },
    { ...base, id: "u", fotos: ["https://autosell.mx/public/x.jpg"] },
    { ...base, id: "a", estatus: "Apartado" },
  ], "https://autosell.mx/media/layover");
  assert.deepEqual(armado.vehicles.map((v) => v.id), ["a", "xl-1"]);
  assert.equal(armado.vehicles.find((v) => v.id === "a").status, "Sold");
  const info = resumen([base, { estatus: "Vendido" }, { estatus: "Baja" }], armado, [{ make: "Kia", model: "Rio", year: 2022 }]);
  assert.equal(info.vendidas, 1);
  assert.equal(info.bajas, 1);
  assert.equal(info.coincidenMarcaModeloAnio, 1);
  assert.deepEqual(info.omitidasKmVacio, ["k"]);
});

test("marca km en cero sin omitir la unidad", () => {
  const armado = armarCatalogo([{ ...base, km: 0 }], "https://autosell.mx/media/layover");
  assert.equal(armado.vehicles[0].mileage, 0);
  assert.deepEqual(resumen([{ ...base, km: 0 }], armado, []).kmCero, ["xl-1"]);
});
