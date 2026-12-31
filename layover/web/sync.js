/* Capa de sincronización del layover: reemplaza IndexedDB/localStorage por /api/state.
   conf = último estado confirmado por el servidor. Cada unidad trae _rev: la versión en que cambió
   por última vez. Si al guardar el _rev ya no coincide, otra persona la modificó y se pregunta. */
(() => {
  'use strict';
  const API = '/api/';
  const REF = /^\/api\/blobs\/[a-f0-9]{64}$/;
  const POLL_MS = 15000;
  let conf = null, porAplicar = null, desfase = 0;
  let cola = Promise.resolve(), pendientes = 0;
  const subidos = new Set();

  const clon = (o) => (o == null ? o : structuredClone(o));
  const sinRev = (u) => { const c = { ...u }; delete c._rev; return c; };
  const estable = (v) => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x);
  const igual = (a, b) => estable(sinRev(a)) === estable(sinRev(b));
  const falla = (mensaje, extra) => Object.assign(new Error(mensaje), { sync: true }, extra);
  const nombre = (u) => `${u.marca || ''} ${u.modelo || ''} ${u.anio || ''}`.trim() || u.id;
  const hayDialogo = () => !!document.querySelector('dialog[open]');

  /* ---------- Indicador ---------- */
  const COLORES = { ok: '#2ECC71', ocupado: '#2B9FEA', aviso: '#F5C518', error: '#E5313A' };
  function pintar(tipo, texto) {
    const el = document.getElementById('syncEstado');
    if (!el) return;
    el.dataset.estado = tipo;
    el.style.borderColor = COLORES[tipo];
    el.textContent = texto;
  }
  function pintarOk() {
    const h = new Date(conf.updated_at).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    pintar('ok', `✔ Guardado en servidor · v${conf.version} · ${h} · ${conf.updated_by}`);
  }

  /* ---------- Red ---------- */
  const MENSAJES = {
    faltan_archivos: 'Faltan fotos o facturas en el servidor. Vuelve a cargarlas.',
    tipo_no_permitido: 'El archivo no es JPG, PNG, WEBP ni PDF.',
    disco_lleno: 'El servidor se quedó sin espacio para archivos. Avisa al administrador.',
    unidades_ausentes: 'El guardado habría borrado unidades sin pedirlo, así que se bloqueó.',
  };
  async function pedir(metodo, ruta, cuerpo) {
    const binario = cuerpo instanceof Uint8Array;
    let r;
    try {
      r = await fetch(API + ruta, {
        method: metodo, cache: 'no-store', signal: AbortSignal.timeout(90000),
        headers: cuerpo ? { 'Content-Type': binario ? 'application/octet-stream' : 'application/json' } : {},
        body: cuerpo ? (binario ? cuerpo : JSON.stringify(cuerpo)) : undefined,
      });
    } catch { throw falla('No hay conexión con el servidor.', { red: true }); }
    if (r.status === 204) return null;
    const datos = await r.json().catch(() => ({}));
    if (r.ok) return datos;
    if (r.status === 401) throw falla('El servidor pidió usuario y contraseña de nuevo. Recarga la página.');
    if (r.status >= 502 && r.status <= 504) throw falla('El servidor no responde.', { red: true });
    const detalle = (datos.errores || []).slice(0, 5).map((e) => `• ${e.id ? e.id + ' — ' : ''}${e.campo}: ${e.mensaje}`).join('\n');
    throw falla(MENSAJES[datos.error] || (detalle ? 'Hay datos no válidos:\n' + detalle : `Error del servidor (${datos.error || r.status}).`), { codigo: datos.error, datos });
  }
  function adoptar(e) {
    if (e.serverTime) desfase = e.serverTime - Date.now();
    conf = { version: e.version, updated_at: e.updated_at, updated_by: e.updated_by, rcFolio: e.rcFolio,
      unidades: e.unidades, vendedores: e.vendedores, bancosExtra: e.bancosExtra };
    porAplicar = null;
  }
  const cargar = async () => adoptar(await pedir('GET', 'state'));

  /* ---------- Fotos y facturas ---------- */
  function bytesDe(dataUri) {
    const m = /^data:[^,]*;base64,(.*)$/s.exec(dataUri);
    if (!m) throw falla('Hay un archivo adjunto con formato no válido.');
    let bin;
    try { bin = atob(m[1]); } catch { throw falla('Hay un archivo adjunto dañado.'); }
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  }
  async function subir(dataUri) {
    const b = bytesDe(dataUri);
    const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
    if (!subidos.has(sha)) { await pedir('PUT', 'blobs/' + sha, b); subidos.add(sha); }
    return '/api/blobs/' + sha;
  }
  async function subirMedios(u) {
    if (Array.isArray(u.fotos)) {
      const fotos = [];
      for (const p of u.fotos) {
        if (/^data:/i.test(p)) fotos.push(await subir(p));
        else if (/^https?:/i.test(p)) fotos.push(new URL(p).href.replace(/['"()\\]/g, (c) => '%' + c.charCodeAt(0).toString(16)));
        else fotos.push(p);
      }
      u.fotos = fotos;
    }
    if (u.factura && /^data:/i.test(u.factura.data)) u.factura = { ...u.factura, data: await subir(u.factura.data) };
  }

  /* ---------- Conflictos ---------- */
  const ETIQUETAS = { marca: 'Marca', modelo: 'Modelo', anio: 'Año', km: 'Kilometraje', color: 'Color', niv: 'Placas / NIV', llegada: 'Llegada',
    estatus: 'Estatus', tipo: 'Tipo', dueno: 'Dueño', duenoTel: 'Tel. dueño', tieneFact: '¿Factura?', tipoFact: 'Tipo de factura', numFact: 'No. factura',
    pContado: 'Precio de contado', pFin: 'Precio financiado', notas: 'Notas', bajaFecha: 'Fecha de baja', fotos: 'Fotos', factura: 'Factura escaneada', recibo: 'Recibo de apartado',
    apartados: 'Apartados', apartadosVencidos: 'Apartados vencidos', venta: 'Venta', contrato: 'Contrato', costos: 'Costos' };
  function preguntarConflicto(mia, suya) {
    return new Promise((res) => {
      const d = document.createElement('dialog');
      d.id = 'dlgConflicto';
      const nodo = (tag, texto, css) => { const n = document.createElement(tag); if (texto != null) n.textContent = texto; if (css) n.style.cssText = css; return n; };
      const cab = nodo('div'); cab.className = 'dh'; cab.append(nodo('h2', '⚠ Otra persona cambió esta unidad'));
      const cuerpo = nodo('div'); cuerpo.className = 'db';
      cuerpo.append(nodo('p', suya
        ? `«${nombre(suya)}» cambió en el servidor después de que la abriste (última modificación general: ${conf.updated_by}). Todavía no se ha guardado nada tuyo.`
        : `«${nombre(mia)}» fue eliminada por otra persona. Si guardas la tuya, se volverá a crear.`, 'margin-top:0'));
      if (suya) {
        const t = nodo('table', null, 'width:100%;border-collapse:collapse;font-size:13px');
        const fila = (celdas, tag) => { const tr = nodo('tr'); celdas.forEach((c) => tr.append(nodo(tag, c, 'text-align:left;padding:6px;border-bottom:1px solid var(--br);overflow-wrap:anywhere'))); t.append(tr); };
        fila(['Dato', 'Lo tuyo', 'En el servidor'], 'th');
        const ver = (v) => v == null || v === '' ? '—' : Array.isArray(v) ? `${v.length} registro(s)` : typeof v === 'object' ? 'con datos' : String(v);
        for (const k of new Set([...Object.keys(suya), ...Object.keys(mia)]))
          if (k !== '_rev' && estable(mia[k] ?? '') !== estable(suya[k] ?? '')) {
            const a = ver(mia[k]), b = ver(suya[k]);
            fila([ETIQUETAS[k] || k, a, a === b ? b + ' (distinto)' : b], 'td');
          }
        cuerpo.append(t);
        if ((suya.venta && !mia.venta) || (suya.recibo && !mia.recibo))
          cuerpo.append(nodo('p', 'Cuidado: el servidor tiene una venta o un apartado que tu versión no incluye. Si guardas la tuya, se pierde de esta unidad.', 'color:#ff7b7f;font-weight:700'));
      }
      const pie = nodo('div'); pie.className = 'df'; pie.style.flexWrap = 'wrap';
      const boton = (texto, valor, clase) => { const b = nodo('button', texto); b.type = 'button'; b.dataset.opcion = valor; if (clase) b.className = clase; b.onclick = () => { d.close(); d.remove(); res(valor); }; pie.append(b); };
      boton('Volver sin guardar', 'cancelar');
      boton('Guardar la mía', 'mia', 'bad');
      boton('Usar la del servidor', 'servidor', 'pri');
      d.addEventListener('cancel', (e) => { e.preventDefault(); d.remove(); res('cancelar'); });
      d.append(cab, cuerpo, pie);
      document.body.append(d);
      d.showModal();
    });
  }
  async function ponerUnidad(sig, u, op) {
    const i = sig.unidades.findIndex((x) => x.id === u.id), suya = sig.unidades[i];
    if (suya && igual(suya, u)) return;
    if (!op.importar && (u._rev ? !suya || suya._rev !== u._rev : !!suya)) {
      if (op.silencioso) throw falla('La unidad cambió en el servidor.', { descartado: true });
      const r = await preguntarConflicto(u, suya);
      if (r === 'cancelar') throw falla('No se guardó. Tus datos siguen en pantalla.');
      if (r === 'servidor') throw falla('Se conservó la versión del servidor; tus cambios a esta unidad no se guardaron.', { descartado: true });
      if (suya) u._rev = suya._rev; else delete u._rev;
    }
    const n = sinRev(u);
    if (suya) { n._rev = suya._rev; sig.unidades[i] = n; } else sig.unidades.push(n);
  }

  /* ---------- Guardado: uno a la vez; si alguien más guardó, se recarga y se vuelve a aplicar ---------- */
  function encolar(fn) {
    pendientes++;
    pintar('ocupado', 'Guardando…');
    const p = cola.then(fn);
    cola = p.catch(() => {});
    return p.then((v) => { if (!--pendientes) pintarOk(); return v; }, (err) => {
      pendientes--;
      if (conf && !err.red) pintarOk(); else pintar('error', '✖ Sin conexión: el último cambio NO se guardó');
      throw err;
    });
  }
  const guardar = (cambio) => encolar(async () => {
    if (!conf) await cargar();
    for (let intento = 0; ; intento++) {
      const sig = clon({ unidades: conf.unidades, vendedores: conf.vendedores, bancosExtra: conf.bancosExtra });
      const extra = (await cambio(sig)) || {};
      try {
        const r = await pedir('PUT', 'state', { version: conf.version, estado: sig, ...extra });
        for (const u of sig.unidades) if (r.revs[u.id]) u._rev = r.revs[u.id];
        conf = { version: r.version, updated_at: r.updated_at, updated_by: r.updated_by, rcFolio: r.rcFolio, ...sig };
        porAplicar = null;
        if (r.respaldo === null) alert('Se guardó, pero el servidor no pudo crear el respaldo automático. Avisa al administrador.');
        return;
      } catch (err) {
        // Tras un corte no se sabe si llegó: se relee; si ya quedó, ponerUnidad lo detecta y no duplica.
        if (intento >= 5 || !(err.red || err.codigo === 'version_conflict' || err.codigo === 'unidad_conflict')) throw err;
        await cargar();
      }
    }
  });
  async function guardarVarias(lista, op = {}, extra) {
    if (!conf) await cargar();
    for (const u of lista) await subirMedios(u);
    await guardar(async (sig) => { for (const u of lista) await ponerUnidad(sig, u, op); return extra && extra(sig); });
    const rev = new Map(conf.unidades.map((u) => [u.id, u._rev]));
    for (const u of lista) u._rev = rev.get(u.id);
  }

  /* ---------- Importar / exportar JSON de v37 ---------- */
  async function importar(raw, sucursales) {
    const lista = Array.isArray(raw) ? raw : raw && Array.isArray(raw.unidades) ? raw.unidades : null;
    if (!lista) throw falla('El archivo no es un respaldo válido.');
    const omitidas = [];
    let unidades = lista.filter((u) => u && typeof u === 'object' && u.id).map((u) => sinRev(clon(u)));
    const vendedores = (raw.vendedores || []).filter((v) => v && v.nombre && sucursales.includes(v.sucursal)).map((v) => ({ nombre: v.nombre, sucursal: v.sucursal }));
    const bancos = (raw.bancosExtra || []).filter((b) => b && b.n);
    const rcFolio = Number.isInteger(+raw.rcFolio) ? +raw.rcFolio : 0;
    if (!unidades.length && !vendedores.length && !bancos.length) return 'El respaldo está vacío (0 unidades y 0 vendedores). No se cambió nada.';
    if (!confirm(`Se importarán ${unidades.length} unidades y ${vendedores.length} vendedores al servidor, para todos los usuarios. Las unidades con el mismo ID se reemplazarán; no se borra ninguna otra. ¿Continuar?`)) return '';
    const listas = [];
    for (const [i, u] of unidades.entries()) {
      pintar('ocupado', `Subiendo archivos ${i + 1}/${unidades.length}…`);
      try { await subirMedios(u); listas.push(u); }
      catch (err) { if (err.red || err.codigo === 'disco_lleno') { pintar('error', '✖ Importación interrumpida: no se guardó nada'); throw err; } omitidas.push(`${nombre(u)}: ${err.message}`); }
    }
    unidades = listas;
    const aplicar = () => guardarVarias(unidades, { importar: true }, (sig) => {
      for (const v of vendedores) {
        const ya = sig.vendedores.find((x) => x.nombre.toLowerCase() === v.nombre.toLowerCase());
        if (ya) ya.sucursal = v.sucursal; else sig.vendedores.push(v);
      }
      for (const b of bancos) if (!sig.bancosExtra.some((x) => x.n.toLowerCase() === b.n.toLowerCase())) sig.bancosExtra.push({ n: b.n, t: +b.t, a: +b.a });
      return { rcFolio };
    });
    try { await aplicar(); }
    catch (err) {
      const malas = new Map((err.datos && err.datos.errores || []).filter((e) => e.id).map((e) => [e.id, `${e.campo}: ${e.mensaje}`]));
      if (err.codigo !== 'datos_invalidos' || !malas.size) throw err;
      const quitar = unidades.filter((u) => malas.has(String(u.id)));
      if (!confirm(`${quitar.length} unidades tienen datos no válidos:\n${quitar.slice(0, 8).map((u) => `• ${nombre(u)} — ${malas.get(String(u.id))}`).join('\n')}\n\n¿Importar las demás?`)) return 'No se importó nada.';
      quitar.forEach((u) => omitidas.push(nombre(u)));
      unidades = unidades.filter((u) => !malas.has(String(u.id)));
      await aplicar();
    }
    return `Respaldo restaurado en el servidor: ${unidades.length} unidades.` + (omitidas.length ? `\nOmitidas (${omitidas.length}):\n${omitidas.slice(0, 10).join('\n')}` : '');
  }
  async function aDataUri(ref) {
    if (!REF.test(ref)) return ref;
    const r = await fetch(ref).catch(() => null);
    if (!r || !r.ok) throw falla('No se pudo descargar una foto o factura; el respaldo se canceló para no dejarlo incompleto.');
    const b = await r.blob();
    return new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = () => rej(f.error); f.readAsDataURL(b); });
  }
  async function exportar() {
    await cargar();
    const e = clon(conf), partes = ['{"version":2,"unidades":['];
    try {
      for (const [i, u] of e.unidades.entries()) {
        pintar('ocupado', `Preparando respaldo ${i + 1}/${e.unidades.length}…`);
        const c = sinRev(u);
        if (c.fotos) c.fotos = await Promise.all(c.fotos.map(aDataUri));
        if (c.factura) c.factura = { ...c.factura, data: await aDataUri(c.factura.data) };
        partes.push(new Blob([(i ? ',' : '') + JSON.stringify(c)]));
      }
    } finally { pintarOk(); }
    partes.push('],' + JSON.stringify({ vendedores: e.vendedores, bancosExtra: e.bancosExtra, rcFolio: e.rcFolio }).slice(1));
    return new Blob(partes, { type: 'application/json' });
  }

  /* ---------- Cambios de otros ---------- */
  async function revisar() {
    if (pendientes) return;
    try {
      const antes = conf && conf.version;
      if (!porAplicar) {
        const e = await pedir('GET', 'state' + (conf ? '?since=' + conf.version : ''));
        if (pendientes || (conf && conf.version !== antes)) return; // se guardó mientras tanto
        if (!e) { pintarOk(); return; }
        porAplicar = e;
      }
      if (hayDialogo()) { pintar('aviso', `● Cambios nuevos de ${porAplicar.updated_by}; se cargan al cerrar esta ventana`); return; }
      adoptar(porAplicar);
      pintarOk();
      if (Sync.alCambiar) await Sync.alCambiar();
    } catch (err) { pintar('error', '✖ ' + err.message); }
  }

  const Sync = window.Sync = {
    alCambiar: null,
    async iniciar() {
      setInterval(revisar, POLL_MS);
      setInterval(() => { if (porAplicar && !hayDialogo()) revisar(); }, 1500);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) revisar(); });
      window.addEventListener('beforeunload', (e) => { if (pendientes) e.preventDefault(); });
      try { await cargar(); pintarOk(); }
      catch (err) { pintar('error', '✖ No se pudo cargar del servidor'); throw err; }
    },
    ahora: () => Date.now() + desfase,
    todas: async () => clon(conf ? conf.unidades : []),
    guardarUnidad: (u, op) => guardarVarias([u], op),
    guardarVarias,
    eliminar: (u) => guardar((sig) => {
      const i = sig.unidades.findIndex((x) => x.id === u.id);
      if (i < 0) return;
      if (sig.unidades[i]._rev !== u._rev) throw falla('Otra persona cambió esta unidad después de que la abriste. Revísala otra vez antes de eliminarla.', { descartado: true });
      sig.unidades.splice(i, 1);
      return { eliminadas: [u.id] };
    }),
    folio: async () => (await pedir('POST', 'folios/recibo')).folio,
    vendedores: () => clon(conf ? conf.vendedores : []),
    guardarVendedores(lista) {
      const base = estable(conf ? conf.vendedores : []);
      return guardar((sig) => {
        if (estable(sig.vendedores) === estable(lista)) return;
        if (estable(sig.vendedores) !== base) throw falla('Otra persona cambió la lista de vendedores. Ya se actualizó: revisa y repite tu cambio.');
        sig.vendedores = clon(lista);
      });
    },
    bancos: () => clon(conf ? conf.bancosExtra : []),
    agregarBanco: (b) => guardar((sig) => { if (!sig.bancosExtra.some((x) => x.n.toLowerCase() === b.n.toLowerCase())) sig.bancosExtra.push(b); }),
    importar, exportar,
    // Ejecuta un guardado desde un botón: evita doble clic y, si falla, avisa y no cierra la ventana.
    async intentar(boton, fn) {
      if (boton.disabled) return false;
      boton.disabled = true;
      try { await fn(); return true; }
      catch (err) {
        if (err.descartado) document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        if (Sync.alCambiar) await Sync.alCambiar();
        alert(err.sync ? err.message : 'No se pudo guardar: ' + err.message);
        return false;
      } finally { boton.disabled = false; }
    },
  };
})();
