// Genera dist/ a partir del HTML original de v37. Cada parche debe aparecer exactamente una vez;
// si una versión nueva cambia esas líneas, el build falla en lugar de publicar algo a medias.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const aqui = (p) => new URL(p, import.meta.url);
let html = await readFile(aqui("source/Control_de_Unidades37.html"), "utf8");
const sync = await readFile(aqui("web/sync.js"), "utf8");
const hash = createHash("sha256").update(sync).digest("hex").slice(0, 12);

function parche(nombre, antes, despues) {
  const n = html.split(antes).length - 1;
  if (n !== 1) throw new Error(`Parche «${nombre}»: se esperaba 1 coincidencia y hay ${n}`);
  html = html.replace(antes, () => despues);
}
function bloque(nombre, inicio, fin, despues) {
  const a = html.indexOf(inicio), b = html.indexOf(fin, a);
  if (a < 0 || b < 0 || html.indexOf(inicio, a + 1) >= 0) throw new Error(`Bloque «${nombre}» no encontrado o repetido`);
  html = html.slice(0, a) + despues + html.slice(b + fin.length);
}

// --- Página
parche("noindex", "<head>", '<head>\n<meta name="robots" content="noindex,nofollow">');
parche("script", "<script>\nconst $=id=>", `<script src="/sync.js?v=${hash}"></script>\n<script>\nconst $=id=>`);
parche("indicador", '  <div class="btns">\n    <button class="pri" id="btnNew">',
  '  <span id="syncEstado" role="status" style="font-size:12.5px;font-weight:600;border:2px solid #2B9FEA;border-radius:999px;padding:6px 14px">Conectando…</span>\n  <div class="btns">\n    <button class="pri" id="btnNew">');

// --- Persistencia de unidades
bloque("IndexedDB", "let db;\nfunction openDB()", "const dbDel=id=>new Promise((res,rej)=>{const r=tx('readwrite').delete(id);r.onsuccess=()=>res();r.onerror=()=>rej(r.error)});",
  `const dbAll=()=>Sync.todas();
const dbPut=(u,op)=>Sync.guardarUnidad(u,op);
const dbPutVarias=l=>Sync.guardarVarias(l);
const dbDel=u=>Sync.eliminar(u);`);
parche("arranque", "try{db=await openDB();units=await dbAll();if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();}\n  catch(err){alert('Tu navegador no permite guardar datos locales en este modo: '+err.message);}",
  "Sync.alCambiar=async()=>{units=await dbAll();render();};\n  try{await Sync.iniciar();units=await dbAll();}\n  catch(err){alert('No se pudieron cargar las unidades del servidor. No captures nada hasta que el indicador diga «Guardado en servidor».\\n'+err.message);}");
parche("sin datos", "'Aún no hay unidades. Presiona “+ Nueva unidad” para registrar la primera.'",
  "$('syncEstado').dataset.estado==='error'?'No se pudieron cargar las unidades del servidor.':'Aún no hay unidades. Presiona “+ Nueva unidad” para registrar la primera.'");
parche("eliminar", "  await dbDel(viewing.id);units=units.filter(x=>x.id!==viewing.id);$('dlgView').close();render();",
  "  if(await Sync.intentar($('vDel'),()=>dbDel(viewing))){units=await dbAll();$('dlgView').close();render();}");

// --- Formulario: ID estable (un reintento no duplica) y sin doble envío
parche("id estable", "editing=u||null;$('formTitle')", "editing=u||null;formId=crypto.randomUUID();$('formTitle')");
parche("id estable 2", "{id:crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random()}", "{id:formId}");
parche("variables", "async function guardarForm(){", "let formId='',guardandoForm=false;\nasync function guardarForm(){\n  if(guardandoForm)return;");
parche("guardar unidad", "  try{await dbPut(u);}catch(err){alert('No se pudo guardar: '+err.message);return;}\n  const i=",
  `  guardandoForm=true;
  try{await dbPut(u);}
  catch(err){if(err.descartado)$('dlgForm').close();units=await dbAll();render();alert(err.sync?err.message:'No se pudo guardar: '+err.message);return;}
  finally{guardandoForm=false;}
  units=await dbAll();
  const i=`);

// --- Portadas, completar y respaldo: un solo guardado, todo o nada
parche("portadas", "let ok=0,fail=0;\n  for(let i=0;i<pend.length;i++){", "let ok=0,fail=0;const cambiadas=[];\n  for(let i=0;i<pend.length;i++){");
parche("portadas 2", "if(cambio){await dbPut(u);ok++;}else fail++;", "if(cambio){cambiadas.push(u);ok++;}else fail++;");
parche("portadas 3", "  b.textContent='Traer portadas';units=await dbAll();render();",
  "  b.textContent='Traer portadas';\n  const bien=!cambiadas.length||await Sync.intentar(b,()=>dbPutVarias(cambiadas));\n  units=await dbAll();render();if(!bien)return;");
parche("completar", "const usados=new Set();let tocadas=0", "const usados=new Set(),cambiadas=[];let tocadas=0");
parche("completar 2", "if(cambio){await dbPut(u);tocadas++;if(nueva)nuevas++;}", "if(cambio){cambiadas.push(u);tocadas++;if(nueva)nuevas++;}");
parche("completar 3", "    units=await dbAll();render();\n    alert(`Listo. Unidades actualizadas:", "    if(cambiadas.length)await dbPutVarias(cambiadas);\n    units=await dbAll();render();\n    alert(`Listo. Unidades actualizadas:");
parche("completar 4", "}catch(err){alert('El archivo no es válido.');}", "}catch(err){units=await dbAll();render();alert(err&&err.sync?'No se guardó ningún cambio. '+err.message:'El archivo no es válido.');}");
parche("exportar", "$('btnBackup').onclick=()=>download('Respaldo_Unidades_'+new Date().toLocaleDateString('en-CA')+'.json',JSON.stringify({version:2,unidades:units,vendedores:vendedoresLista()}),'application/json');",
  "$('btnBackup').onclick=()=>Sync.intentar($('btnBackup'),async()=>download('Respaldo_Unidades_'+new Date().toLocaleDateString('en-CA')+'.json',await Sync.exportar(),'application/json'));");
bloque("restaurar", "  try{const raw=JSON.parse(await f.text());\n", "}catch{alert('El archivo no es un respaldo válido.');}",
  `  let raw;try{raw=JSON.parse(await f.text());}catch{alert('El archivo no es un respaldo válido.');e.target.value='';return;}
  try{const msg=await Sync.importar(raw,SUCURSALES);units=await dbAll();render();if(msg)alert(msg);}
  catch(err){units=await dbAll();render();alert('No se importó nada. '+err.message);}`);

// --- Archivos servidos por la API
parche("ver factura", "  if(!f)return;\n  const url=URL.createObjectURL(dataURLtoBlob(f.data));", "  if(!f)return;\n  if(f.data.startsWith('/api/blobs/')){if(!window.open(f.data,'_blank'))location.href=f.data;return;}\n  const url=URL.createObjectURL(dataURLtoBlob(f.data));");
parche("imprimir", "  setTimeout(()=>window.print(),300);",
  "  const listas=Promise.all([...$('printArea').querySelectorAll('img')].map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r;})));\n  Promise.race([listas,new Promise(r=>setTimeout(r,20000))]).then(()=>setTimeout(()=>window.print(),300));");

// --- Apartados: folio del servidor, hora del servidor, sin perder errores (A2, A12)
bloque("folio", "const rcFolioActual=()=>", "const rcFolioSiguiente=()=>{const n=rcFolioActual()+1;try{localStorage.setItem('rcFolio',n);}catch{}return n;};", "const rcFolioSiguiente=()=>Sync.folio();");
parche("hora apartado", "function apartadoEstado(u,ahora=Date.now()){", "function apartadoEstado(u,ahora=Sync.ahora()){");
parche("guardar recibo", "function rcGuardar(r){", "async function rcGuardar(r){");
parche("guardar recibo 2", "r.folio=rcFolioSiguiente();r.emitidoTs=Date.now();", "r.folio=await rcFolioSiguiente();r.emitidoTs=Sync.ahora();");
parche("guardar recibo 3", "  rcCtx.guardar(r);}", "  await rcCtx.guardar(r);}");
parche("boton recibo", "$('rcSave').onclick=()=>{const r=rcValidar();if(!r)return;rcGuardar(r);d.close();", "$('rcSave').onclick=async()=>{const r=rcValidar();if(!r)return;if(!await Sync.intentar($('rcSave'),()=>rcGuardar(r)))return;d.close();");
parche("boton imprimir recibo", "$('rcPrint').onclick=()=>{const r=rcValidar();if(!r)return;rcGuardar(r);", "$('rcPrint').onclick=async()=>{const r=rcValidar();if(!r)return;if(!await Sync.intentar($('rcPrint'),()=>rcGuardar(r)))return;");
parche("recibo desde ficha", "guardar:async r=>{u.recibo=r;u.apartados=rcMezclar(u.apartados||[],r);await dbPut(u);units=await dbAll();render();}", "guardar:async r=>{await dbPut({...u,recibo:r,apartados:rcMezclar(u.apartados||[],r)});units=await dbAll();render();}");
parche("vencimiento", "async function revisarApartados(ahora=Date.now()){", "async function revisarApartados(ahora=Sync.ahora()){");
parche("vencimiento 2", "  for(const u of units){\n    if(u.estatus!=='Apartado')continue;", "  for(const orig of units){\n    if(orig.estatus!=='Apartado')continue;\n    const u={...orig};");
parche("vencimiento 3", "u.recibo=null;await dbPut(u);liberadas.push(u);}\n  }", "u.recibo=null;\n      // Si otro navegador ya la liberó o renovó, gana el servidor.\n      try{await dbPut(u,{silencioso:true});liberadas.push(u);}catch{}}\n  }\n  units=await dbAll();");

// --- Vendedores y bancos compartidos
bloque("vendedores", "const vendedoresLista=()=>{", "catch{alert('No se pudo guardar la lista de vendedores en este navegador.');}};",
  "const vendedoresLista=()=>Sync.vendedores();\nconst vendedoresSave=l=>Sync.guardarVendedores(l);");
parche("borrar vendedor", "b.onclick=()=>{const i=+b.dataset.del", "b.onclick=async()=>{const i=+b.dataset.del");
parche("borrar vendedor 2", "n.splice(i,1);vendedoresSave(n);if(editando===i)limpiar();render();});", "n.splice(i,1);if(await Sync.intentar(b,()=>vendedoresSave(n)))limpiar();render();});");
parche("guardar vendedor", "$('vdSave').onclick=()=>{", "$('vdSave').onclick=async()=>{");
parche("guardar vendedor 2", "    vendedoresSave(l);limpiar();render();", "    if(await Sync.intentar($('vdSave'),()=>vendedoresSave(l)))limpiar();render();");
parche("bancos", "const bancosLista=()=>{let x=[];try{x=JSON.parse(localStorage.getItem('bancosExtra')||'[]');}catch{}return [...BANCOS_BASE,...x];};", "const bancosLista=()=>[...BANCOS_BASE,...Sync.bancos()];");

// --- Ventas y pagarés: la ventana se cierra solo si el servidor confirmó
bloque("guardar venta", "$('vnSave').onclick=()=>{const r=vnValidar();", "vnCtx.guardar(r);d.close();",
  `$('vnSave').onclick=async()=>{const r=vnValidar();if(!r)return;let banco=null;if(r.credito&&r.credito.nuevo){delete r.credito.nuevo;if($('vnOtroG').checked&&!bancosLista().some(b=>b.n.toLowerCase()===r.credito.banco.toLowerCase()))banco={n:r.credito.banco,t:r.credito.pctTotal,a:r.credito.pctAgencia};}
    if(!await Sync.intentar($('vnSave'),async()=>{if(banco)await Sync.agregarBanco(banco);await vnCtx.guardar(r);}))return;d.close();`);
parche("venta desde ficha", "viewing.venta=r;await dbPut(viewing);units=await dbAll();render();", "const n={...viewing,venta:r};await dbPut(n);viewing=n;units=await dbAll();render();");
parche("pagaré", "    catch(err){alert('No se pudo guardar: '+err.message);}\n  };", "    catch(err){d.close();units=await dbAll();render();alert('El pago NO se registró. '+err.message);}\n  };");

const resto = html.match(/indexedDB|localStorage\.\w+\('(?!perfilExport)[^']*'/g);
if (resto) throw new Error("Queda persistencia local: " + resto.join(", "));

await mkdir(aqui("dist/"), { recursive: true });
await writeFile(aqui("dist/index.html"), html);
await writeFile(aqui("dist/sync.js"), sync);
console.log(`dist/ listo · sync.js ${hash}`);
