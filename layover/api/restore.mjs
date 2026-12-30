// Uso (ver README): restore.mjs            lista los respaldos
//                   restore.mjs <archivo>  vuelve a ese estado como versión nueva
import { crearStore, poolDesdeEnv } from "./store.mjs";

const archivo = process.argv[2];
const pool = poolDesdeEnv();
try {
  const store = await crearStore({ pool, dataDir: process.env.LAYOVER_DATA_DIR || "/var/lib/autosell-layover" });
  if (!archivo) console.log((await store.listarRespaldos()).join("\n"));
  else {
    const r = await store.leerRespaldo(archivo);
    const out = await store.guardar({
      forzar: true, usuario: "restauracion", rcFolio: r.rcFolio || 0,
      estado: { unidades: r.unidades, vendedores: r.vendedores, bancosExtra: r.bancosExtra || [] },
    });
    console.log(`Restaurado ${archivo}: ${r.unidades.length} unidades. Versión nueva: ${out.version}`);
  }
} catch (err) {
  console.error("No se restauró:", err.message, JSON.stringify(err.extra ?? {}));
  process.exitCode = 1;
} finally {
  await pool.end();
}
