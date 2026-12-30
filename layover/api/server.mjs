import { pathToFileURL } from "node:url";
import express from "express";
import { crearStore, ErrorApi, poolDesdeEnv } from "./store.mjs";

export function crearApp(store) {
  const app = express();
  app.disable("x-powered-by");
  app.set("etag", false);

  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    // Basic Auth viaja solo; sin esto otro sitio podría escribir con la sesión del empleado.
    const sitio = req.get("Sec-Fetch-Site");
    if (req.method !== "GET" && sitio && sitio !== "same-origin") throw new ErrorApi(403, "origen_no_permitido");
    // Nginx siempre sobrescribe este encabezado con el usuario autenticado.
    req.usuario = (req.get("X-Layover-User") || "local").slice(0, 80);
    next();
  });

  app.get("/api/health", async (_req, res) => {
    await store.ping();
    res.json({ ok: true });
  });

  app.get("/api/state", async (req, res) => {
    const estado = await store.leer();
    if (Number(req.query.since) === estado.version) return res.status(204).end();
    res.json({ ...estado, usuario: req.usuario, serverTime: Date.now() });
  });

  app.put("/api/state", express.json({ limit: "12mb" }), async (req, res) => {
    const { version, estado, eliminadas, rcFolio } = req.body ?? {};
    if (!Number.isInteger(version)) throw new ErrorApi(400, "falta_version");
    if (eliminadas != null && !Array.isArray(eliminadas)) throw new ErrorApi(400, "eliminadas_invalido");
    res.json(await store.guardar({ version, estado, eliminadas, rcFolio, usuario: req.usuario }));
  });

  app.post("/api/folios/recibo", async (_req, res) => {
    res.status(201).json({ folio: await store.siguienteFolio() });
  });

  app.get("/api/backups", async (_req, res) => {
    res.json({ respaldos: await store.listarRespaldos() });
  });
  app.post("/api/backups", async (_req, res) => {
    res.status(201).json(await store.respaldoManual());
  });

  const SHA = /^[a-f0-9]{64}$/;
  app.param("sha", (_req, _res, next, sha) => next(SHA.test(sha) ? undefined : new ErrorApi(404, "no_existe")));
  app.put("/api/blobs/:sha", express.raw({ type: () => true, limit: "17mb" }), async (req, res) => {
    if (!Buffer.isBuffer(req.body)) throw new ErrorApi(400, "sin_contenido");
    const tipo = await store.guardarBlob(req.params.sha, req.body);
    res.status(201).json({ url: `/api/blobs/${req.params.sha}`, tipo });
  });
  app.get("/api/blobs/:sha", async (req, res) => {
    const { datos, tipo } = await store.leerBlob(req.params.sha);
    res.set({ "Content-Type": tipo, "Cache-Control": "private, max-age=31536000, immutable" }).end(datos);
  });

  app.use((_req, _res, next) => next(new ErrorApi(404, "no_existe")));
  app.use((err, req, res, _next) => {
    const estatus = err.estatus || err.status || 500;
    if (estatus >= 500) console.error(req.method, req.path, err.code || err.message);
    res.status(estatus).json({ error: err.codigo || (estatus >= 500 ? "error_interno" : "peticion_invalida"), ...err.extra });
  });
  return app;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = poolDesdeEnv();
  const store = await crearStore({
    pool,
    dataDir: process.env.LAYOVER_DATA_DIR || "/var/lib/autosell-layover",
    retencionDias: Number(process.env.LAYOVER_BACKUP_DAYS || 60),
  });
  await store.ping();
  const depurar = () => store.depurar().catch((err) => console.error("depurar:", err.message));
  await depurar();
  setInterval(depurar, 864e5).unref();
  const puerto = Number(process.env.PORT || 3020);
  const servidor = crearApp(store).listen(puerto, "127.0.0.1", (err) => {
    if (err) throw err;
    console.log(`layover API en 127.0.0.1:${puerto}`);
  });
  for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => servidor.close(() => pool.end().then(() => process.exit(0))));
}
