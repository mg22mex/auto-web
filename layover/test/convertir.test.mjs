import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const JPG = Buffer.from("ffd8ffe000104a464946", "hex");
const fila = (id, extra = {}) => ({ id_original: id, marca: "Kia", modelo: "Rio", anio: 2022, km: 10, color: "", niv_placas: "", fecha_llegada: "2026-12-07",
  estatus: "Disponible", tipo: "Propio", dueno_consigna: "", telefono_dueno: "", tiene_factura: "No", tipo_factura: "", numero_factura: "",
  precio_contado: 100, precio_financiado: 110, notas: "", fotos_guardadas: "", fotos_url: "", factura_archivo: "", ...extra });

function convertir(filas, archivos = {}, vendedores = "\uFEFFnombre,sucursal\r\nANA,San Felipe\r\nLUIS,Periférico\r\n") {
  const d = mkdtempSync(path.join(tmpdir(), "conv-"));
  writeFileSync(path.join(d, "unidades.json"), JSON.stringify(filas));
  writeFileSync(path.join(d, "vendedores.csv"), vendedores);
  for (const [ruta, datos] of Object.entries(archivos)) {
    const f = path.join(d, "copiar_a_storage/importados", ruta);
    mkdirSync(path.dirname(f), { recursive: true });
    writeFileSync(f, datos);
  }
  const correr = (n) => {
    execFileSync(process.execPath, [new URL("../convertir-paquete.mjs", import.meta.url).pathname, d, path.join(d, n)], { stdio: "pipe" });
    return readFileSync(path.join(d, n), "utf8");
  };
  const a = correr("a.json");
  assert.equal(a, correr("b.json"), "misma entrada, misma salida");
  return JSON.parse(a);
}

test("año como texto o número, km vacío y km 0", () => {
  const { unidades: u } = convertir([fila("a", { anio: "2024", km: "" }), fila("b", { anio: 2024, km: 0 }), fila("c", { km: "0" }), fila("d", { km: " " })]);
  assert.deepEqual(u.map((x) => x.anio), [2024, 2024, 2022, 2022]);
  assert.deepEqual(u.map((x) => x.km), ["", 0, 0, ""]);
});

test("vendedores con BOM, CRLF y acentos", () => {
  assert.deepEqual(convertir([fila("a")]).vendedores, [{ nombre: "ANA", sucursal: "San Felipe" }, { nombre: "LUIS", sucursal: "Periférico" }]);
});

test("fotos: archivo, enlace, ninguna; el archivo gana al enlace", () => {
  const url = "https://www.autosell.mx/public/x.jpeg";
  const { unidades: u } = convertir(
    [fila("a", { fotos_url: url }), fila("b", { fotos_url: url }), fila("c"), fila("d", { fotos_url: undefined, factura_archivo: "d_factura.jpg" })],
    { "a/a_foto1.jpg": JPG, "d/d_factura.jpg": JPG });
  assert.match(u[0].fotos[0], /^data:image\/jpeg;base64,/);
  assert.deepEqual(u[1].fotos, [url]);
  assert.deepEqual([u[2].fotos, u[3].fotos], [[], []]);
  assert.equal(u[3].factura.type, "image/jpeg");
});

test("se detiene en lugar de perder datos", () => {
  assert.throws(() => convertir([fila("a", { fotos_guardadas: "a_foto1.jpg" })]), /Falta el archivo/);
  assert.throws(() => convertir([fila("a", { factura_archivo: "a_factura.jpg" })]), /ENOENT/);
  assert.throws(() => convertir([fila("a", { anio: "dos mil" })]), /anio/);
  assert.throws(() => convertir([fila("a"), fila("a")]), /repetidos/);
  assert.throws(() => convertir([fila("../x")]), /ID no válido/);
  assert.throws(() => convertir([fila("a")], { "a/a_foto1.jpg": "<html>" }), /no permitido/);
});
