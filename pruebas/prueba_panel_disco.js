#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba del panel «Disco» en el navegador
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_panel_disco.js — prueba el panel «Disco» (el diagnóstico gratis del disco de SIPO, docs/DISENO_embudo_disco.md
 * §6) en Chromium, con el sitio que arma armar_web.js, como lo vería el administrador en la computadora del disco.
 *
 * Todo es inventado y nada sale de la computadora:
 *   - los PDF los arma pruebas/generar_expedientes.js: 200 mezclados (semilla 1) en la raíz de la carpeta y los casos
 *     fijos en fijos/ (con otros números de expediente), más dos copias en aparte/ para el archivo «lento»;
 *   - el sitio se sirve desde la dirección de GitHub Pages, pero lo contesta esta prueba (las rutas de Playwright): no se
 *     baja nada de internet;
 *   - GitHub es uno falso, en memoria, que guarda los commits para ver qué se escribió;
 *   - la carpeta del disco es una carpeta del almacenamiento privado del navegador (OPFS), que el panel recibe por el
 *     gancho de prueba window.__discoCarpetaDePrueba en lugar del cuadro de Windows;
 *   - la planilla de trámites y el listado de SIPO se arman del manifiesto (pruebas/medir_diagnostico.js).
 *   Cualquier otro pedido (api.anthropic.com incluido) se corta y queda anotado.
 *
 * Qué controla: la caja se ve solo con el administrador (no con Consulta ni en el kit); la llave del disco (LLD) se crea
 * una sola vez, en un commit que cambia solo la bóveda, y sobrevive a altas, bajas y cambios de contraseña; la muestra
 * rápida y todo el disco terminan y cada archivo coincide con el manifiesto; el resumen pasa su control y se puede copiar;
 * pausar y seguir no repite nada; una desconexión (getFile tira NotFoundError) pausa sin marcar fallas; una segunda pestaña
 * avisa; un archivo que no contesta o que tarda queda «lento»; recargar a mitad de camino no pierde lo mirado y «Seguir»
 * retoma; en IndexedDB no hay nada sin cifrar salvo la referencia a la carpeta (y las claves HMAC de lo que falta subir);
 * a la rama principal de GitHub solo va la escritura de la bóveda, y lo mirado va cifrado a la rama «disco»; no hay
 * errores de JavaScript; y la pantalla se lee en claro, en oscuro, ancha y a 390 px. Y los cortes de la noche: un
 * proceso que no arranca porque no bajó pdf.js (o su worker) no cuelga la corrida ni deja todo «dañado»; con otros
 * procesos andando, uno que no arranca no la para; lo que estaba abierto cuando se cayó la página se vuelve a probar
 * de a uno; un archivo que Chrome no entrega nunca no la traba; un disco que se cuelga mientras se lista la carpeta (al
 * medir los archivos o al recorrer las subcarpetas) se corta a los 20 s, y un plazo vencido suelto al listar dice que tardó; la carpeta elegida de la otra manera no da «se
 * desconectó» por tres archivos ilegibles, tampoco en la primera corrida; dos toques seguidos no dicen «otra pestaña»; y
 * una parte de «Todo el disco» no se resume ni se proyecta como si fuera la muestra. Y «Revisar a ojo»: la muestra es la
 * de pierri_disco.js y no cambia al recargar; «Ver la página» muestra la página que marcó el texto, en un PDF suelto y en
 * una carpeta de páginas (también con un archivo dañado, y con la carpeta guardada después de recargar); las respuestas
 * quedan cifradas y siguen al recargar; el resumen suma el recuento y pasa el control; y a la red va solo el guardado en
 * el sistema; un disco que no contesta a tiempo (ocupado o dormido) dice que tardó, no que no está, y mientras la pestaña
 * lista la carpeta «Ver la página» no vuelve a sondearla. Y «En el sistema» (punto 25): dos computadoras (dos contextos
 * de Chromium, cada uno con su IndexedDB) contra el mismo GitHub falso. A mira y contesta; B abre sin haber mirado nada y ve las mismas cifras, la misma muestra, las mismas
 * respuestas y el mismo resumen (también armado de nuevo en B, sin el disco); lo subido está cifrado; con GitHub caído
 * queda pendiente, el panel lo dice y al volver sube; con GitHub lento, mirar no se frena; las dos mirando y contestando a
 * la vez no pierden nada; las partes se vuelven a armar; y borrar solo acá o también en el sistema.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_panel_disco.js
 *   además: --sitio <carpeta>     un sitio ya armado con «node armar_web.js --salida <carpeta>» (sin esto, lo arma en una
 *                                 carpeta temporal y lo borra al final)
 *           --pdf <carpeta>       dónde dejar los PDF inventados (sin esto, en una carpeta temporal que se borra al final).
 *                                 Si ya están generados con los mismos parámetros, no los vuelve a generar
 *           --capturas <carpeta>  deja ahí las capturas del panel (claro y oscuro, ancho y a 390 px)
 *           --ver                 muestra el navegador mientras corre
 * Necesita Playwright con su Chromium, instalado aparte y fuera de package.json: es una herramienta de prueba, no una
 * dependencia del sistema. Lo busca en la variable PLAYWRIGHT (la carpeta del paquete), en los módulos de Node y en
 * /opt/node-tools/node_modules. Por ejemplo:
 *   npm install --prefix C:\herramientas playwright
 *   npx --prefix C:\herramientas playwright install chromium
 *   set PLAYWRIGHT=C:\herramientas\node_modules\playwright
 * Termina con 0 si pasan todos los controles; con 1 si alguno falla (los nombra); con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const R = path.resolve(__dirname, '..');
const XLSX = require('xlsx');
const D = require('../pierri_disco.js');
const { hash } = require('../pierri_lector.js');
const G8 = require('./generar_expedientes.js');
const { planillaInventada, listadoInventado, comparar, situacionEsperada, claseEsperada } = require('./medir_diagnostico.js');

const USUARIO = 'admin', CLAVE = 'clave-de-prueba-1', CLAVE2 = 'clave-de-prueba-2';
const MEZCLA = { cantidad: 200, semilla: 1 }, FIJOS = { semilla: 1, primero: 500 };
const MUESTRA = 200;

function cargarPlaywright() {
  const candidatos = [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'];
  for (const c of candidatos.filter(Boolean)) { try { return require(c); } catch (e) { /* el siguiente */ } }
  return null;
}
function opciones() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) {
    const c = a[k].replace(/^--/, '');
    if (['sitio', 'pdf', 'capturas'].includes(c)) o[c] = path.resolve(a[++k]); else o[c] = true;
  }
  return o;
}

// ───────────────────────────── Los controles ─────────────────────────────
const resultados = [];
function control(nombre, ok, detalle) {
  resultados.push({ nombre, ok: !!ok, detalle });
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${detalle ? ' — ' + detalle : ''}`);
  return !!ok;
}

// ───────────────────────────── Los PDF inventados ─────────────────────────────
function listarLocal(dir, base, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) listarLocal(path.join(dir, e.name), rel, out);
    else if (rel !== 'manifiesto.json') out.push(rel);
  }
  return out;
}
/** Genera (o reusa, si ya están con los mismos parámetros) la mezcla de 200 y los casos fijos. */
async function prepararPdf(dir) {
  const hecho = (sub, o) => {
    const p = path.join(dir, sub, 'manifiesto.json');
    if (!fs.existsSync(p)) return null;
    const m = JSON.parse(fs.readFileSync(p, 'utf8'));
    // Los fijos, con los cortos (agregados después): si no están, se vuelven a generar.
    return m.semilla === o.semilla && (m.primero || 0) === (o.primero || 0) && (o.cantidad ? m.cantidad === o.cantidad : m.archivos.some(a => a.caso === 'RES_CORTA')) ? m : null;
  };
  let mezcla = hecho('mezcla', MEZCLA), fijos = hecho('fijos', FIJOS);
  if (!mezcla) { fs.rmSync(path.join(dir, 'mezcla'), { recursive: true, force: true }); mezcla = await G8.generar(Object.assign({ salida: path.join(dir, 'mezcla') }, MEZCLA)); }
  if (!fijos) { fs.rmSync(path.join(dir, 'fijos'), { recursive: true, force: true }); fijos = await G8.generar(Object.assign({ salida: path.join(dir, 'fijos') }, FIJOS)); }
  // En el disco: la mezcla en la raíz, los fijos en fijos/. El manifiesto, con las rutas del disco.
  const man = { ppp: mezcla.ppp, archivos: mezcla.archivos.map(a => Object.assign({}, a, { local: 'mezcla/' + a.archivo }))
    .concat(fijos.archivos.map(a => Object.assign({}, a, { archivo: 'fijos/' + a.archivo, local: 'fijos/' + a.archivo }))) };
  const disco = listarLocal(path.join(dir, 'mezcla'), '', []).map(r => ({ src: 'mezcla/' + r, dst: r }))
    .concat(listarLocal(path.join(dir, 'fijos'), '', []).map(r => ({ src: 'fijos/' + r, dst: 'fijos/' + r })));
  return { man, disco };
}

// ───────────────────────────── GitHub falso, en memoria ─────────────────────────────
function githubFalso(OWNER, REPO) {
  const G = { blobs: new Map(), trees: new Map(), commits: new Map(), refs: new Map(), mensajes: [], pedidos: [] };
  const sha1 = s => crypto.createHash('sha1').update(s).digest('hex');
  let n = 0;
  const arbol = mapa => { const id = sha1('t' + (++n)); G.trees.set(id, mapa); return id; };
  const commit = (tree, parents, message) => { const id = sha1('c' + (++n)); G.commits.set(id, { tree, parents, message }); return id; };
  G.refs.set('main', commit(arbol(new Map()), [], 'Repositorio vacío'));
  G.archivoEn = (ref, ruta) => {
    const c = G.commits.get(G.refs.has(ref) ? G.refs.get(ref) : ref);
    const b = c ? G.trees.get(c.tree).get(ruta) : null;
    return b ? G.blobs.get(b) : null;
  };
  /** Qué rutas cambió un commit respecto de su padre. */
  G.cambios = id => {
    const c = G.commits.get(id), p = G.commits.get(c.parents[0]);
    const a = G.trees.get(c.tree), b = p ? G.trees.get(p.tree) : new Map();
    return [...new Set([...a.keys(), ...b.keys()])].filter(k => a.get(k) !== b.get(k)).sort();
  };
  /** Los commits de una rama, del último al primero (por el primer padre). */
  G.historia = rama => { const out = []; for (let id = G.refs.get(rama); id; id = (G.commits.get(id).parents || [])[0]) out.push(id); return out; };
  /** El árbol de la punta de una rama: ruta → contenido. */
  G.arbolDe = rama => { const id = G.refs.get(rama); const t = id ? G.trees.get(G.commits.get(id).tree) : new Map(); return new Map([...t].map(([r, b]) => [r, G.blobs.get(b)])); };
  G.caido = false;   // GitHub no contesta (se corta la conexión): cada pedido falla enseguida
  G.lento = 0;       // ms de espera antes de contestar cada pedido
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS', 'access-control-expose-headers': '*' };
  G.ruta = async route => {
    const q = route.request(), url = new URL(q.url()), metodo = q.method();
    const json = (status, cuerpo) => route.fulfill({ status, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify(cuerpo) });
    if (metodo === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' });
    if (G.caido) { G.cortados = (G.cortados || 0) + 1; return route.abort('internetdisconnected'); }
    if (G.lento) await new Promise(ok => setTimeout(ok, G.lento));
    const pre = `/repos/${OWNER}/${REPO}`;
    G.pedidos.push({ metodo, ruta: url.pathname.replace(pre, '') });
    if (!url.pathname.startsWith(pre)) return json(404, { message: 'Not Found' });
    const p = url.pathname.slice(pre.length), c = q.postData() ? JSON.parse(q.postData()) : null;
    let m;
    if (p === '' && metodo === 'GET') return json(200, { full_name: `${OWNER}/${REPO}`, permissions: { push: true } });
    if ((m = p.match(/^\/git\/ref\/heads\/(.+)$/)) && metodo === 'GET') {
      const r = G.refs.get(decodeURIComponent(m[1]));
      return r ? json(200, { object: { sha: r } }) : json(404, { message: 'Not Found' });
    }
    if ((m = p.match(/^\/git\/commits\/([0-9a-f]+)$/)) && metodo === 'GET') {
      const k = G.commits.get(m[1]);
      return k ? json(200, { sha: m[1], tree: { sha: k.tree }, parents: k.parents.map(s => ({ sha: s })) }) : json(404, { message: 'Not Found' });
    }
    if (p === '/git/blobs' && metodo === 'POST') {
      const b = Buffer.from(c.content, c.encoding === 'base64' ? 'base64' : 'utf8'), id = sha1(b);
      G.blobs.set(id, b); return json(201, { sha: id });
    }
    if (p === '/git/trees' && metodo === 'POST') {
      const base = c.base_tree ? new Map(G.trees.get(c.base_tree)) : new Map();
      for (const e of c.tree) { if (e.sha == null) base.delete(e.path); else base.set(e.path, e.sha); }
      return json(201, { sha: arbol(base) });
    }
    if (p === '/git/commits' && metodo === 'POST') return json(201, { sha: commit(c.tree, c.parents || [], c.message) });
    if ((m = p.match(/^\/git\/refs\/heads\/(.+)$/)) && metodo === 'PATCH') {
      const rama = decodeURIComponent(m[1]), actual = G.refs.get(rama), k = G.commits.get(c.sha);
      if (!k || (actual && k.parents[0] !== actual && !c.force)) { G.rechazos = (G.rechazos || 0) + 1; return json(422, { message: 'Update is not a fast forward' }); }
      G.refs.set(rama, c.sha); G.mensajes.push(k.message); return json(200, { object: { sha: c.sha } });
    }
    if (p === '/git/refs' && metodo === 'POST') {
      const rama = c.ref.replace('refs/heads/', '');
      if (G.refs.has(rama)) return json(422, { message: 'Reference already exists' });
      G.refs.set(rama, c.sha); return json(201, { object: { sha: c.sha } });
    }
    if ((m = p.match(/^\/contents\/(.+)$/)) && metodo === 'GET') {
      const b = G.archivoEn(url.searchParams.get('ref') || 'main', decodeURIComponent(m[1]));
      if (b == null) return json(404, { message: 'Not Found' });
      return route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'text/plain; charset=utf-8' }, CORS), body: b });
    }
    return json(404, { message: 'Not Found (GitHub falso)' });
  };
  return G;
}
const escribe = p => !['GET', 'HEAD', 'OPTIONS'].includes(p.metodo);

// ───────────────────────────── Lo que se instala en cada página antes que el sitio ─────────────────────────────
/*
 * Ganchos de prueba, todos por afuera del código del sitio salvo __discoCarpetaDePrueba:
 *   - los procesos (Worker) se envuelven para contar y anotar lo que la página les manda y lo que devuelven;
 *   - __demora: espera antes de pasarle cada archivo al proceso (para tener tiempo de pausar a mitad de camino);
 *   - __retener: los archivos siguientes no le llegan al proceso (la corrida queda quieta, para recargar en un punto fijo);
 *   - __tragar: una expresión de rutas que el proceso lee («leido») y después «no contesta» (para el archivo lento);
 *   - __desconectarTras: después de tantos registros, getFile tira NotFoundError hasta que se apague __desconectado;
 *   - __demoraGetFile: espera antes de cada getFile (para ver el panel mientras mide la carpeta);
 *   - __colgar: el nombre de un archivo cuyo getFile no vuelve nunca, una sola vez (un disco que no contesta);
 *   - __caer: el próximo archivo no le llega al proceso, que «se cae» (el evento error del Worker), una sola vez;
 *   - __ilegibles: rutas que el proceso «no puede leer del disco» (contesta { tipo: 'lectura', error: 'NotReadableError' });
 *   - __comoDisco7: el registro le llega a la página como lo dejaban las reglas disco-7, sin el dominio de la resolución
 *     (el de disco-8 queda en __registros y su dominio en __dominioOriginal); __dominioMandados: lo que se le pasa a un
 *     proceso para leer el dominio de lo mirado antes (la ruta, los archivos y el plan);
 *   - __abiertos y __alMandar: cuántos archivos tienen los procesos ahora, y cuántos otros había abiertos al mandar cada uno;
 *   - __raizDisco: la raíz de la carpeta («disco»), al recorrerla de nuevo, 'colgada' (no contesta nunca: un disco ocupado o
 *     dormido) o 'no_esta' (NotFoundError: el disco desconectado). Con __plazoDiscoPrueba, que sí lee el sitio, el plazo
 *     de 20 s se achica.
 */
function ganchos() {
  Object.assign(window, { __mandados: 0, __rutas: [], __registros: {}, __planillaDisco: null, __procesosCreados: 0, __tragados: 0, __tragadas: [],
    __demora: 0, __retener: false, __tragar: null, __desconectarTras: null, __desconectado: false, __fallasGetFile: 0, __registrosCorrida: 0,
    __demoraGetFile: 0, __colgar: null, __colgados: 0, __caer: false, __caidas: 0, __ilegibles: null, __abiertos: 0, __alMandar: {}, __listos: 0,
    __colgarListado: false, __colgarCarpetas: false, __enviados: [], __leidosEnPagina: [], __comoDisco7: false, __dominioOriginal: {}, __dominioMandados: [] });
  // Lo que la página lee de un archivo (no solo lo que pide a Chrome): el nombre de cada File que se lee en la página.
  for (const k of ['arrayBuffer', 'text', 'stream', 'slice']) {
    const orig = Blob.prototype[k];
    Blob.prototype[k] = function (...a) { if (this instanceof File) window.__leidosEnPagina.push(this.name); return orig.apply(this, a); };
  }
  const W = window.Worker;
  if (W) {
    window.Worker = class extends W {
      constructor(u, o) {
        super(u, o);
        window.__procesosCreados++;
        // Antes que el onmessage de la página: el registro queda anotado y, si toca, el disco se «desconecta» antes de pedir el siguiente.
        this.addEventListener('message', e => {
          const m = e.data;
          if (!m || m.de !== 'disco') return;
          if (m.tipo === 'listo') window.__listos++;
          if (typeof m.id === 'number' && ['registro', 'lectura', 'error'].includes(m.tipo)) window.__abiertos = Math.max(0, window.__abiertos - 1);
          if (m.tipo !== 'registro') return;
          // __comoDisco7: el registro le llega a la página como lo dejaban las reglas disco-7 (sin el dominio de la resolución),
          // para ver qué hace «Seguir» con lo mirado antes (disco-8 y disco-9). El de ahora queda en __registros y su dominio aparte.
          if (window.__comoDisco7 && m.registro.v === (window.PierriDisco && window.PierriDisco.VERSION_REGLAS)) {
            window.__registros[m.registro.ruta] = structuredClone(m.registro);
            window.__dominioOriginal[m.registro.ruta] = m.registro.resolucion ? m.registro.resolucion.dominio : undefined;
            m.registro.v = 'disco-7';
            if (m.registro.resolucion) { delete m.registro.resolucion.dominio; delete m.registro.resolucion.releida; }
          } else window.__registros[m.registro.ruta] = m.registro;
          window.__registrosCorrida++;
          if (window.__desconectarTras != null && window.__registrosCorrida >= window.__desconectarTras) { window.__desconectado = true; window.__desconectarTras = null; }
        });
      }
      postMessage(m, t) {
        if (m && m.de === 'pagina' && m.tipo === 'preparar') window.__planillaDisco = m.planilla ? Array.from(m.planilla) : null;
        // Los nombres de todo lo que se le pasa a un proceso (para ver que no reciba nunca lo que no es PDF).
        if (m && m.de === 'pagina' && m.tipo === 'archivo') window.__enviados.push(m.archivo && m.archivo.name);
        if (m && m.de === 'pagina' && m.tipo === 'carpeta') for (const a of m.archivos || []) window.__enviados.push(a.archivo && a.archivo.name);
        // El dominio de la resolución (disco-8) de lo mirado antes: qué archivos se le pasan al proceso.
        if (m && m.de === 'pagina' && m.tipo === 'dominio') window.__dominioMandados.push({ ruta: m.ruta, archivos: (m.archivos || []).map(a => a.archivo && a.archivo.name),
          todos: !!(m.plan && m.plan.todos), necesarias: m.plan ? m.plan.necesarias.length : 0 });
        if (m && m.de === 'pagina' && (m.tipo === 'archivo' || m.tipo === 'carpeta')) {
          window.__mandados++; window.__rutas.push(m.ruta);
          if (window.__caer) {
            window.__caer = false; window.__caidas++;
            setTimeout(() => this.dispatchEvent(new Event('error')), 0);
            return undefined;
          }
          window.__alMandar[m.ruta] = Math.max(window.__alMandar[m.ruta] || 0, window.__abiertos);
          window.__abiertos++;
          if (window.__ilegibles && window.__ilegibles.includes(m.ruta)) {
            setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: { de: 'disco', tipo: 'lectura', id: m.id, error: 'NotReadableError' } })), 0);
            return undefined;
          }
          if (window.__retener || (window.__tragar && window.__tragar.test(m.ruta))) {
            window.__tragados++; window.__tragadas.push(m.ruta);
            // El que se traba en pdf.js ya leyó el archivo del disco: avisa «leido», como el proceso de verdad.
            if (!window.__retener) setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: { de: 'disco', tipo: 'leido', id: m.id } })), 0);
            return undefined;
          }
          if (window.__demora) { setTimeout(() => super.postMessage(m, t), window.__demora); return undefined; }
        }
        return super.postMessage(m, t);
      }
    };
  }
  if (window.FileSystemFileHandle) {
    const gf = FileSystemFileHandle.prototype.getFile;
    FileSystemFileHandle.prototype.getFile = function () {
      if (window.__desconectado) { window.__fallasGetFile++; return Promise.reject(new DOMException('El disco no está (prueba).', 'NotFoundError')); }
      // Solo mientras mira (no al listar ni con los testigos): el archivo que le toca a un proceso.
      if (window.__colgar && window.__colgar === this.name && window.PIERRI_WEB.disco.foto().estado === 'trabajando') { window.__colgar = null; window.__colgados++; return new Promise(() => {}); }
      // El disco colgado mientras se lista la carpeta: ningún archivo vuelve.
      if (window.__colgarListado && window.PIERRI_WEB.disco.foto().estado === 'listando') return new Promise(() => {});
      if (window.__demoraGetFile) return new Promise(ok => setTimeout(ok, window.__demoraGetFile)).then(() => gf.call(this));
      return gf.call(this);
    };
  }
  // Las subcarpetas colgadas mientras se lista: la raíz contesta (la carpeta se reconoce), las de adentro no vuelven nunca.
  if (window.FileSystemDirectoryHandle) {
    const valores = FileSystemDirectoryHandle.prototype.values;
    FileSystemDirectoryHandle.prototype.values = function () {
      // Un plazo vencido suelto: la raíz contesta la primera entrada y se demora en la segunda, una sola vez (el disco ocupado).
      // (El sondeo de la carpeta pide solo la primera: la que se demora es la segunda del recorrido.)
      if (window.__raizSegundaColgada && this.name === 'disco') {
        const it = valores.call(this);
        let k = 0;
        return { next: () => (++k === 2 && window.__raizSegundaColgada ? (window.__raizSegundaColgada = false, new Promise(() => {})) : it.next()),
          return: async () => ({ done: true }), [Symbol.asyncIterator]() { return this; } };
      }
      if (window.__raizDisco && this.name === 'disco') {
        const next = window.__raizDisco === 'colgada' ? () => new Promise(() => {}) : () => Promise.reject(new DOMException('El disco no está (prueba).', 'NotFoundError'));
        return { next, return: async () => ({ done: true }), [Symbol.asyncIterator]() { return this; } };
      }
      if (window.__colgarCarpetas && this.name !== 'disco' && window.PIERRI_WEB.disco.foto().estado === 'listando') {
        return { next: () => new Promise(() => {}), return: async () => ({ done: true }), [Symbol.asyncIterator]() { return this; } };
      }
      return valores.call(this);
    };
    // La raíz también al pedirle algo por su nombre (los testigos van derecho a sus archivos, sin recorrerla):
    // __raizDiscoNombres, como __raizDisco.
    const hijoDir = FileSystemDirectoryHandle.prototype.getDirectoryHandle, hijoArch = FileSystemDirectoryHandle.prototype.getFileHandle;
    const raiz = (orig) => function (...a) {
      if (window.__raizDiscoNombres && this.name === 'disco') return window.__raizDiscoNombres === 'colgada' ? new Promise(() => {}) : Promise.reject(new DOMException('El disco no está (prueba).', 'NotFoundError'));
      return orig.apply(this, a);
    };
    FileSystemDirectoryHandle.prototype.getDirectoryHandle = raiz(hijoDir);
    FileSystemDirectoryHandle.prototype.getFileHandle = raiz(hijoArch);
  }
  window.__discoCarpetaDePrueba = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('disco');
  // El guardado en el sistema, con los tiempos achicados: cada 40 expedientes (o cada minuto), las respuestas a los 4 s, y
  // los reintentos enseguida.
  // Con 6 partes o más se vuelven a armar (de verdad, 60): pasa varias veces en la prueba.
  window.__discoSistemaPrueba = { cadaExpedientes: 40, cadaMs: 60000, respuestasMs: 4000, ajustesMs: 300, reintentosMs: [1500, 3000], juntarPartes: 6 };
}

// ───────────────────────────── En la página ─────────────────────────────
/** IndexedDB del disco, mirado desde afuera: la forma de cada valor y si aparece algo legible. */
function mirarIndexedDB() {
  return new Promise((ok, mal) => {
    const r = indexedDB.open('pierri_disco');
    r.onerror = () => mal(r.error);
    r.onsuccess = async () => {
      const db = r.result, out = { almacenes: [...db.objectStoreNames].sort(), bases: [], archivos: {}, ajustes: {}, carpeta: {} };
      try { out.bases = (await indexedDB.databases()).map(d => d.name).sort(); } catch (e) { out.bases = ['?']; }
      const legible = /\.pdf|documento|escaneo|0535|"ruta"|fijos\/|aparte\//i;
      const t = db.transaction(out.almacenes, 'readonly');
      const pedidos = out.almacenes.map(n => [n, t.objectStore(n).getAllKeys(), t.objectStore(n).getAll()]);
      t.oncomplete = () => {
        for (const [n, k, v] of pedidos) {
          const o = out[n] || (out[n] = {});
          o.claves = k.result.map(String);
          o.formas = [...new Set(v.result.map(x => (x && typeof x === 'object' ? (x.constructor && x.constructor.name) + ':' + Object.keys(x).sort().join(',') : typeof x)))];
          o.sobres = v.result.filter(x => x && x.iv instanceof Uint8Array && x.datos instanceof Uint8Array && x.iv.length === 12 && Object.keys(x).length === 2).length;
          o.legibles = v.result.filter(x => x && x.datos instanceof Uint8Array && legible.test(Array.from(x.datos, b => String.fromCharCode(b)).join(''))).length;
          o.cuantos = v.result.length;
          o.textos = v.result.filter(x => typeof x === 'string');
          o.handles = v.result.filter(x => typeof FileSystemDirectoryHandle !== 'undefined' && x instanceof FileSystemDirectoryHandle).map(x => x.kind + ':' + x.name);
        }
        db.close();
        // Lo demás del navegador: ninguna ruta del disco en localStorage ni en sessionStorage.
        const todo = [];
        for (const s of [localStorage, sessionStorage]) for (let i = 0; i < s.length; i++) todo.push(s.key(i) + '=' + s.getItem(s.key(i)));
        out.storage = todo.filter(x => legible.test(x)).length;
        ok(out);
      };
      t.onerror = () => mal(t.error);
    };
  });
}

async function main() {
  const o = opciones();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: instalalo aparte (no va en package.json) y decí dónde con la variable PLAYWRIGHT. Ver el comentario de arriba de este archivo.'); return 2; }
  const temporales = [];
  const tmp = nombre => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-panel-' + nombre + '-')); temporales.push(d); return d; };
  const t0 = Date.now();
  try {
    // ── Lo que se arma en Node: los PDF, el sitio, la planilla y el listado ──
    const dirPdf = o.pdf || tmp('pdf');
    fs.mkdirSync(dirPdf, { recursive: true });
    const { man: MAN, disco: DISCO } = await prepararPdf(dirPdf);
    let sitio = o.sitio;
    if (!sitio) {
      sitio = path.join(tmp('sitio'), 'sitio');
      execFileSync(process.execPath, [path.join(R, 'armar_web.js'), '--salida', sitio], { cwd: R, stdio: 'pipe' });
    }
    const repoTxt = (fs.readFileSync(path.join(sitio, 'index.html'), 'utf8').match(/window\.PIERRI_WEB_REPO = (\{[^<]*?\});/) || [])[1];
    if (!repoTxt) throw new Error('no encuentro window.PIERRI_WEB_REPO en el index.html del sitio: ¿lo armó armar_web.js?');
    const { owner: OWNER, repo: REPO } = JSON.parse(repoTxt);
    const BASE = `https://${OWNER}.github.io/${REPO}/`;
    const G = githubFalso(OWNER, REPO);
    const esPdf = r => /\.pdf$/i.test(r);
    const PDFS = DISCO.filter(x => esPdf(x.dst)).map(x => x.dst);
    const porRuta = new Map(MAN.archivos.map(a => [a.archivo, a]));
    console.log(`Prueba del panel «Disco»: ${DISCO.length} archivos inventados (${PDFS.length} PDF) · sitio ${sitio} · ${BASE}`);

    // La planilla de trámites (SIA) inventada: con resolución, sin resolución, archivados, y fuera de la planilla.
    const PLAN = planillaInventada(MAN);
    const filasSia = [['NRO EXP SUAC', 'FECHA INGRESO', 'ANTIGUEDAD', 'FECHA RESOLUC', 'NUMERO RESOLUCION', 'ESTADO TRAMITE']];
    for (const [e, f] of PLAN) filasSia.push([e, '01/03/2016', f.sin_fecha ? null : f.borde ? 10 : 25, f.fecha_res || null, f.numero_res || null, f.grupo === 'cerrado' ? 'ARCHIVADO' : 'EN TRAMITE']);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filasSia), 'SIA');
    const dirTrabajo = tmp('xlsx');
    const rutaSia = path.join(dirTrabajo, 'planilla_inventada.xlsx'), rutaListado = path.join(dirTrabajo, 'listado_inventado.xlsx');
    fs.writeFileSync(rutaSia, XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }));
    const bytesListado = listadoInventado(MAN, XLSX);
    fs.writeFileSync(rutaListado, bytesListado);
    const LISTADO = D.leerListadoSipo(bytesListado, XLSX), BUSCADOR = D.buscadorListado(LISTADO);

    // ── El navegador ──
    const nav = await pw.chromium.launch({ headless: !o.ver });
    const ctx = await nav.newContext({ viewport: { width: 1360, height: 950 }, colorScheme: 'light' });
    const red = [];
    let anotarRed = true;
    ctx.on('request', q => { if (anotarRed && /^https?:/.test(q.url())) { const u = new URL(q.url()); red.push({ host: u.host, ruta: u.pathname, metodo: q.method() }); } });
    // Playwright usa la ÚLTIMA ruta que coincide: primero la que corta todo, después lo permitido.
    await ctx.route('**/*', r => r.abort());
    const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.txt': 'text/plain' };
    const rutaSitio = route => {
      const u = new URL(route.request().url());
      const rel = decodeURIComponent(u.pathname.slice(`/${REPO}/`.length)) || 'index.html';
      if (rel.startsWith('datos/')) {   // lo publicado: la rama principal del GitHub falso
        const b = G.archivoEn('main', rel);
        return b == null ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }, body: b });
      }
      // Solo para que la prueba copie los PDF inventados a la carpeta del navegador: no es parte del sitio.
      const [raiz, f] = rel.startsWith('__pdf/') ? [dirPdf, path.join(dirPdf, rel.slice(6))] : [sitio, path.join(sitio, rel)];
      if (!f.startsWith(raiz + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ status: 200, headers: { 'content-type': TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream' }, body: fs.readFileSync(f) });
    };
    await ctx.route(BASE + '**', rutaSitio);
    // Un corte de red al abrir un proceso: el script del proceso (mientras CORTAR.worker), o los próximos pedidos de pdf.js
    // o de su worker (CORTAR.pdf, CORTAR.pdfWorker: cuántos). Lo demás pasa a la ruta del sitio.
    const CORTAR = { worker: false, pdf: 0, pdfWorker: 0, cortados: 0 };
    await ctx.route(/\/(pierri_disco_worker\.js|vendor\/pdfjs\/pdf\.min\.js|vendor\/pdfjs\/pdf\.worker\.min\.js)(\?.*)?$/, route => {
      const p = new URL(route.request().url()).pathname;
      const k = /pierri_disco_worker\.js$/.test(p) ? 'worker' : /pdf\.worker\.min\.js$/.test(p) ? 'pdfWorker' : 'pdf';
      if (k === 'worker' ? CORTAR.worker : CORTAR[k] > 0) {
        if (k !== 'worker') CORTAR[k]--;
        CORTAR.cortados++;
        return route.abort('internetdisconnected');
      }
      return route.fallback();
    });
    await ctx.route('https://api.github.com/**', G.ruta);
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
    await ctx.addInitScript(ganchos);

    const errores = [];
    const vigilar = (pg, quien) => {
      pg.on('pageerror', e => errores.push(`${quien}, página: ${e.message}`));
      // Los cortes de red que arma la prueba (CORTAR) dejan su renglón en la consola: no son errores del sitio.
      pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_ABORTED|ERR_INTERNET_DISCONNECTED/.test(m.text())) errores.push(`${quien}, consola: ${m.text()}`); });
      pg.on('worker', w => w.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errores.push(`${quien}, proceso: ${m.text()}`); }));
      pg.on('dialog', d => d.accept());   // «¿Borrar…?» y el aviso de salir con el disco trabajando
    };
    const foto = pg => pg.evaluate(() => window.PIERRI_WEB.disco.foto());
    const esperar = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 120000, polling: 100 });
    const capturados = pg => pg.evaluate(() => ({ registros: window.__registros, rutas: window.__rutas, planilla: window.__planillaDisco, mandados: window.__mandados }));
    const textoEstado = pg => pg.$eval('#discoEstado', e => e.textContent);
    // «Elegir la carpeta otra vez» y «Borrar» van plegados en «Más opciones» (hasta elegir la carpeta, el botón está en el paso 1).
    const abrirMas = pg => pg.evaluate(() => { document.getElementById('discoMas').open = true; });
    // «Borrar el diagnóstico…»: la pregunta se abre en «Más opciones», con las dos opciones. Sin decir nada, en el sistema
    // también (cada parte de la prueba empieza de cero).
    async function borrarDiagnostico(pg, soloAca) {
      await abrirMas(pg);
      if (await pg.$eval('#discoBorrarCaja', e => e.classList.contains('oculto'))) await pg.click('#btnDiscoBorrar');
      await pg.click(soloAca ? '#btnDiscoBorrarAca' : '#btnDiscoBorrarSistema');
    }
    const aviso = pg => pg.$eval('#aviso', e => e.textContent.trim());
    async function ingresar(pg, usuario, clave, navegar) {
      if (navegar !== false) await pg.goto(BASE + 'index.html');
      await pg.waitForSelector('#ingForm:not(.oculto)', { timeout: 60000 });
      await pg.fill('#ingUsuario', usuario); await pg.fill('#ingClave', clave);
      if (await pg.$('#ingRecordar')) await pg.setChecked('#ingRecordar', false);   // la sesión solo en la página, como antes de «Mantener la sesión abierta» (eso lo prueba prueba_sesion.js)
      await pg.click('#btnIngresar');
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
      await esperar(pg, () => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo'));
    }
    async function aCargar(pg) {
      await pg.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado !== 'cerrado' && f.estado !== 'abriendo'; });
    }
    async function copiarAOpfs(pg, lista, raiz) {
      return pg.evaluate(async ([lista, raiz]) => {
        let d = await navigator.storage.getDirectory();
        for (const p of (raiz || 'disco').split('/')) d = await d.getDirectoryHandle(p, { create: true });
        for (const x of lista) {
          const partes = x.dst.split('/');
          let dir = d;
          for (const p of partes.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
          const bytes = await (await fetch('__pdf/' + x.src.split('/').map(encodeURIComponent).join('/'))).arrayBuffer();
          const w = await (await dir.getFileHandle(partes[partes.length - 1], { create: true })).createWritable();
          await w.write(bytes); await w.close();
        }
        return lista.length;
      }, [lista, raiz]);
    }
    // Lo que el navegador devolvió de cada archivo, juntado entre visitas (al recargar, la página nueva empieza de cero).
    const REG = new Map();
    let PLANILLA_PAGINA = null;
    async function juntar(pg) {
      const c = await capturados(pg);
      for (const [r, reg] of Object.entries(c.registros)) REG.set(r, reg);
      if (c.planilla) PLANILLA_PAGINA = new Map(c.planilla);
      return c;
    }

    // Revisar a ojo: abrir la caja y esperar los casos; y el texto de una página tal como la entrega el motor (los bytes
    // del archivo del disco y qué página es), leído con pdf.js en la misma página.
    const abrirOjo = async p => {
      await p.evaluate(() => { document.getElementById('discoOjo').open = true; });
      await esperar(p, () => document.querySelectorAll('#ojoGrupos .ojo-caso').length > 0, null, 120000);
    };
    const textoDePagina = (p, id, n) => p.evaluate(async ([id, n]) => {
      const r = await window.PIERRI_WEB.disco.pagina(id, n);
      const lib = await window.PIERRI_WEB.pdfjs();
      const doc = await lib.getDocument({ data: r.bytes, isEvalSupported: false, verbosity: 0 }).promise;
      try { const tc = await (await doc.getPage(r.enArchivo)).getTextContent(); return { texto: tc.items.map(i => i.str).join(' '), nombre: r.nombre, enArchivo: r.enArchivo, pagina: r.pagina, paginasArchivo: doc.numPages }; }
      finally { await doc.destroy(); }
    }, [id, n]);
    const selOjo = id => `#ojoGrupos [data-ojo-id="${id.replace(/"/g, '\\"')}"]`;
    const hojaOjo = p => p.$eval('#ojoHoja', e => { const c = e.querySelector('canvas'); return c ? { pagina: Number(c.dataset.pagina), enArchivo: Number(c.dataset.enArchivo), archivo: c.dataset.archivo, ancho: c.width } : null; }).catch(() => null);
    const esperarHoja = (p, n) => esperar(p, n => { const c = document.querySelector('#ojoHoja canvas'); return c && Number(c.dataset.pagina) === n; }, n, 60000);
    const estadoOjo = (p, id, texto) => esperar(p, ([s, t]) => (document.querySelector(s + ' .ojo-est') || {}).textContent === t, [selOjo(id), texto]);
    const liOjoAbiertos = p => p.$$eval('#ojoGrupos .ojo-caso.abierto', l => l.map(e => e.dataset.ojoId));
    const DJ = /DECLARACI[ÓO]N\s+JURADA/i, RES = /RESUELVE/;

    const pg = await ctx.newPage(); vigilar(pg, 'pestaña 1');
    let pg2 = null;
    let ultimoResumen = null;
    try {
      // 1. Puesta en marcha: el administrador, sobre el repositorio vacío.
      await pg.goto(BASE + 'index.html');
      await pg.waitForSelector('#ingInicial:not(.oculto)', { timeout: 60000 });
      await pg.fill('#iniUsuario', USUARIO); await pg.fill('#iniNombre', 'Administración de prueba');
      await pg.fill('#iniClave', CLAVE); await pg.fill('#iniClave2', CLAVE); await pg.fill('#iniToken', 'token-falso-de-prueba');
      await pg.click('#btnInicial');
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
      control('puesta en marcha en el GitHub falso', G.mensajes.includes('Puesta en marcha'));

      // 2. La planilla de trámites inventada, para el cruce.
      await pg.evaluate(() => { location.hash = '#planilla'; });
      await pg.setInputFiles('#fileSIA', rutaSia);
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().conPlanilla === true, null, 60000);
      control('planilla de trámites inventada cargada', true, `${PLAN.size} expedientes`);

      // 3. La carpeta del disco, en el almacenamiento privado del navegador.
      await pg.evaluate(async () => { try { await (await navigator.storage.getDirectory()).removeEntry('disco', { recursive: true }); } catch (e) { /* no estaba */ } });
      await copiarAOpfs(pg, DISCO);

      // 4. La caja: el administrador la ve, sin llave todavía.
      await aCargar(pg);
      let f = await foto(pg);
      control('la caja «Disco» se ve con el administrador', await pg.$eval('#cajaDisco', e => !e.classList.contains('oculto') && e.offsetHeight > 0));
      control('la caja dice que se use solo en el perfil de Chrome «Relevamiento», sin otras páginas de github.io',
        await pg.$eval('#cajaDisco', e => /perfil de Chrome «Relevamiento»/.test(e.textContent) && /otras páginas de github\.io/.test(e.textContent)));
      control('antes de usarlo, sin llave del disco y sin escribir nada', f.estado === 'sin_llave' && !G.mensajes.includes('Llave del disco'), f.estado);

      // 5. Elegir la carpeta: crea la LLD (una escritura en GitHub, solo la bóveda) y lista.
      const ghDisco = G.pedidos.length, msjDisco = G.mensajes.length;
      await abrirMas(pg); await pg.click('#btnDiscoCarpeta');
      await esperar(pg, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.archivos === n; }, DISCO.length);
      f = await foto(pg);
      const nuevos = G.mensajes.slice(msjDisco).filter(m => !/^Diagnóstico del disco/.test(m));   // lo listado va al sistema (punto 25)
      const idLld = [...G.commits.entries()].filter(([, c]) => c.message === 'Llave del disco').map(([id]) => id);
      control('la LLD se guarda con un solo commit, que cambia solo la bóveda',
        nuevos.length === 1 && nuevos[0] === 'Llave del disco' && idLld.length === 1 && JSON.stringify(G.cambios(idLld[0])) === '["datos/admin.enc"]',
        `${JSON.stringify(nuevos)} · cambia ${idLld.length ? JSON.stringify(G.cambios(idLld[0])) : '—'}`);
      const aud = await pg.evaluate(() => window.PIERRI_WEB.api('/api/auditoria'));
      control('la auditoría dice «se creó la llave del disco»', aud.registros.some(r => r.accion === 'llave_disco' && r.detalle === 'se creó la llave del disco'));
      control('lista la carpeta entera', f.archivos === DISCO.length && f.pdfs === PDFS.length && f.total === MUESTRA, `${f.archivos} archivos, ${f.pdfs} PDF, muestra de ${f.total}`);

      // 6. El listado de SIPO inventado (antes de mirar: se cruza con lo que se mire después).
      await pg.setInputFiles('#discoListadoInput', rutaListado);
      await esperar(pg, () => !!window.PIERRI_WEB.disco.foto().listado);
      f = await foto(pg);
      control('listado de SIPO leído y guardado', f.listado && f.listado.filas === LISTADO.filas.length, `${f.listado && f.listado.filas} expedientes (en Node: ${LISTADO.filas.length})`);

      // 7. La segunda pestaña entra antes de empezar, para probar el candado durante la corrida.
      pg2 = await ctx.newPage(); vigilar(pg2, 'pestaña 2');
      await ingresar(pg2, USUARIO, CLAVE);
      await aCargar(pg2);

      // 8. Muestra rápida, despacio: el candado, la pausa, seguir y recargar a mitad de camino.
      await pg.click('[data-disco-modo="muestra"]'); await pg.click('[data-disco-vel="despacio"]');
      await pg.evaluate(() => { window.__demora = 40; });
      control('antes de empezar, el botón dice «Empezar»', (await pg.$eval('#btnDiscoCorrer', b => b.textContent)) === 'Empezar');
      // Dos toques seguidos (el disco tarda en despertar): el segundo no dice «otra pestaña», y la corrida arranca igual.
      await pg.evaluate(() => { document.getElementById('aviso').innerHTML = ''; const b = document.getElementById('btnDiscoCorrer'); b.click(); b.click(); });
      await esperar(pg, () => /Esperá un momento|otra pestaña/.test(document.getElementById('aviso').textContent), null, 15000).catch(() => {});
      const avisoDoble = await aviso(pg);
      control('dos toques seguidos en «Empezar»: el segundo dice que espere, no que hay otra pestaña', /Esperá un momento/.test(avisoDoble) && !/otra pestaña/.test(avisoDoble), avisoDoble);
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().hechos >= 5);
      await pg2.click('#btnDiscoCorrer');
      await esperar(pg2, () => /otra pestaña trabajando con el disco/.test(document.getElementById('aviso').textContent), null, 20000).catch(() => {});
      control('dos pestañas: la segunda avisa y no empieza', /Ya hay otra pestaña trabajando con el disco/.test(await aviso(pg2)) && (await foto(pg2)).estado === 'listo', await aviso(pg2));
      await pg2.close(); pg2 = null;
      const lineaCorriendo = await textoEstado(pg);
      control('la línea de avance mientras mira', /^\d+ de 200 de la muestra rápida · [\d.]+ páginas · (faltan?|calculando)/.test(lineaCorriendo), lineaCorriendo);
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().hechos >= 25);
      await pg.click('#btnDiscoPausar');
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'listo');
      f = await foto(pg);
      let c = await juntar(pg);
      const h1 = f.hechos, antesDePausa = new Set(c.rutas);
      control('pausar termina lo abierto y para', /En pausa/.test(f.mensaje) && h1 > 0 && h1 < MUESTRA && c.mandados === h1 && antesDePausa.size === h1,
        `${h1} hechos, ${c.mandados} mandados al proceso`);
      control('en pausa, el botón dice «Seguir»', (await pg.$eval('#btnDiscoCorrer', b => b.textContent)) === 'Seguir');
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, n => window.PIERRI_WEB.disco.foto().hechos >= n, h1 + 30);
      // La corrida se queda quieta en un punto fijo (el archivo siguiente no le llega al proceso) y se recarga la página.
      await pg.evaluate(() => { window.__retener = true; });
      await esperar(pg, () => window.__tragados >= 1);
      c = await juntar(pg);
      const despuesDeSeguir = c.rutas.slice(h1, c.rutas.length - 1);   // sin el último, que quedó sin mandar
      control('seguir no repite lo hecho antes de la pausa', despuesDeSeguir.length > 0 && despuesDeSeguir.every(r => !antesDePausa.has(r)) && new Set(despuesDeSeguir).size === despuesDeSeguir.length,
        `${despuesDeSeguir.length} mandados después de seguir, ninguno repetido`);
      const guardadosAntes = new Set(Object.keys(c.registros));
      const retenido = c.rutas[c.rutas.length - 1];   // estaba abierto cuando se recargó: como si la página se hubiera caído con él
      f = await foto(pg);
      const hechosAntes = f.hechos;
      await pg.reload();
      await ingresar(pg, USUARIO, CLAVE, false);
      await aCargar(pg);
      f = await foto(pg);
      control('al recargar y volver a entrar, lo mirado sigue ahí (descifrado con la LLD)',
        f.estado === 'listo' && f.mirados === guardadosAntes.size && f.hechos === hechosAntes && f.carpeta && f.guardada && !f.enEstaVisita && !f.resumen,
        `${f.mirados} mirados (antes ${guardadosAntes.size}) · ${f.hechos} de ${f.total} · carpeta ${f.carpeta && f.carpeta.nombre}`);
      control('al volver, el botón dice «Seguir»', (await pg.$eval('#btnDiscoCorrer', b => b.textContent)) === 'Seguir');
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.hechos === 200 && f.resumen && f.resumen.modo === 'muestra'; }, null, 300000);
      c = await juntar(pg);
      const muestraEsperada = new Set(D.elegirMuestra(PDFS, MUESTRA));
      const vistas = new Set([...guardadosAntes, ...c.rutas]);
      control('«Seguir» retoma: solo lo que faltaba, sin repetir nada',
        c.rutas.length === MUESTRA - guardadosAntes.size && c.rutas.every(r => !guardadosAntes.has(r)) && new Set(c.rutas).size === c.rutas.length,
        `${c.rutas.length} mandados al seguir (faltaban ${MUESTRA - guardadosAntes.size})`);
      control('la muestra rápida es la de la cuenta fija sobre la ruta', vistas.size === MUESTRA && [...vistas].every(r => muestraEsperada.has(r)));
      control('el archivo que estaba abierto al recargar se vuelve a probar al final', c.rutas[c.rutas.length - 1] === retenido && REG.get(retenido) && REG.get(retenido).estado,
        `último mandado: ${c.rutas[c.rutas.length - 1] === retenido ? 'el que estaba abierto' : 'otro'}`);
      control('con la muestra completa, el botón dice «Mirar lo que cambió»', (await pg.$eval('#btnDiscoCorrer', b => b.textContent)) === 'Mirar lo que cambió');
      f = await foto(pg);
      control('al terminar la muestra, el resumen pasa el control', f.resumen.ok && D.controlResumen(f.resumen.texto).ok && new RegExp(`muestra rápida: 200 expedientes de ${PDFS.length}`).test(f.resumen.texto),
        f.resumen.ok ? f.resumen.texto.split('\n')[1] : JSON.stringify(f.resumen.problemas));
      control('el resumen se muestra con «Copiar»', await pg.$eval('#discoResumen', e => !!e.querySelector('#btnDiscoCopiar') && !!e.querySelector('pre')));
      await pg.click('#btnDiscoCopiar');
      control('«Copiar» copia el resumen entero', (await pg.evaluate(() => navigator.clipboard.readText())) === f.resumen.texto);
      const problemasMuestra = f.problemas;

      // 9. Todo el disco, despacio: a los tres archivos se desconecta el disco.
      await pg.click('[data-disco-modo="todo"]'); await pg.click('[data-disco-vel="despacio"]');
      await pg.evaluate(() => Object.assign(window, { __registrosCorrida: 0, __desconectarTras: 3, __fallasGetFile: 0, __demora: 0 }));
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && !!f.error; });
      f = await foto(pg);
      c = await juntar(pg);
      const [fallasGetFile, regsCorrida] = await pg.evaluate(() => [window.__fallasGetFile, window.__registrosCorrida]);
      // Cuatro lecturas fallidas: los tres archivos y la prueba de si el disco contesta (vuelve a leer uno ya leído).
      control('desconexión: pausa sola con el aviso', /^Se desconectó el disco: conectalo y tocá «Seguir»\.$/.test(f.error) && fallasGetFile === 4 && f.hechos === MUESTRA + 3,
        `${f.error} · ${fallasGetFile} lecturas fallidas · ${f.hechos} de ${f.total}`);
      control('desconexión: no marca ningún archivo como fallado', f.problemas === problemasMuestra && ![...REG.values()].some(r => r.estado === 'falla') && !f.listaProblemas.some(p => /leer del disco/.test(p.que)) && regsCorrida === 3,
        `${f.problemas} con problemas (antes ${problemasMuestra}) · ${regsCorrida} archivos guardados en esta corrida`);
      control('en pausa, el resumen de la muestra queda marcado como de antes', await pg.$eval('#discoResumen', e => !!e.querySelector('#discoResumenViejo')));
      // El resumen de una parte de «Todo el disco» (la muestra más los primeros en el orden de las carpetas): no es la
      // muestra rápida ni se proyecta como si lo fuera.
      await pg.click('#btnDiscoResumen');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.resumen && f.resumen.firma === f.firma; }, null, 60000).catch(() => {});
      f = await foto(pg);
      const Tparcial = (f.resumen && f.resumen.texto) || '';
      // Lo mirado es la muestra entera y 3 más: las horas y el costo salen de la muestra, que es al azar (P7 de la cuarta revisión).
      control('pausado «Todo el disco», el resumen dice «una parte del disco», no «muestra rápida», y proyecta solo con la muestra entera',
        f.resumen && f.resumen.ok && f.resumen.modo === 'parcial' && f.resumen.conMuestra === true
          && Tparcial.includes(`una parte del disco, en el orden de las carpetas (no es una muestra al azar): ${MUESTRA + 3} expedientes de ${PDFS.length} · las proyecciones salen de la muestra rápida, mirada entera: ${MUESTRA} expedientes al azar`)
          && !/muestra rápida: /.test(Tparcial) && !/Sin proyectar al disco entero/.test(Tparcial) && !/Horas de lo mirado/.test(Tparcial)
          && Tparcial.includes(`Horas proyectadas para ${PDFS.length} expedientes (con la muestra rápida)`) && /Proyectado con la muestra rápida/.test(Tparcial)
          && await pg.$eval('#discoResumen', e => /una parte del disco; las horas y el costo salen de la muestra rápida/.test(e.textContent)),
        f.resumen ? `${f.resumen.modo} · ${Tparcial.split('\n')[1] || ''} · ${(Tparcial.match(/- Horas[^\n]*/) || [''])[0]}` : 'sin resumen');
      // El tiempo de «Todo el disco» en el panel: con la muestra entera, el de la muestra; si no, lo dice. La función del
      // Tablero no es global: la del sitio se prueba en Node con los dos casos, y la pantalla, con el de ahora.
      const html = fs.readFileSync(path.join(sitio, 'index.html'), 'utf8'), iT = html.indexOf('function tiempoTodoDisco(');
      const tiempoTodo = iT < 0 ? () => '' : new Function('return ' + html.slice(iT, html.indexOf('\n}\n', iT) + 2))();
      const ayudas = [false, true].map(alAzar => tiempoTodo({ total: 1000, hechos: 100, msArchivo: 9000, procesosMedidos: 1, alAzar }));
      const ayudaAhora = await pg.$eval('#discoAyuda', e => e.textContent);
      control('el tiempo de todo el disco sale de la muestra entera; si no, dice que lo mirado no es una muestra al azar',
        f.alAzar === true && /no es una muestra al azar/.test(ayudas[0]) && /midió la muestra rápida/.test(ayudas[1]) && !/no es una muestra/.test(ayudas[1])
          && /^Todo el disco: a la velocidad que midió la muestra rápida, lo que falta lleva/.test(ayudaAhora),
        `alAzar ${f.alAzar} · ${ayudaAhora.split('.')[0]} · sin la muestra: ${ayudas[0].split('.')[0]}`);
      // Se vuelve a conectar: «Seguir», rápido, hasta el final.
      await pg.evaluate(() => { window.__desconectado = false; });
      await pg.click('[data-disco-vel="rapido"]');
      f = await foto(pg);
      const procesos = f.procesosRapido;
      const mandadosAntes = (await capturados(pg)).rutas.length;
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.hechos === n && f.resumen && f.resumen.modo === 'todo'; }, PDFS.length, 300000);
      f = await foto(pg);
      c = await juntar(pg);
      control('reconectado, todo el disco en rápido termina', f.hechos === PDFS.length && !f.error, `${f.hechos} de ${PDFS.length} · ${procesos} procesos`);
      // Cada registro dice con cuántos procesos a la vez se midió; el resumen toma los más (los de la muestra, en Despacio).
      const enRapido = c.rutas.slice(mandadosAntes).filter(r => REG.has(r));
      control('los mirados en «Rápido» guardan cuántos procesos miraban a la vez, y el resumen mide con los más usados',
        enRapido.length > 0 && enRapido.every(r => REG.get(r).procesos === procesos) && /procesos a la vez: 1\b/.test(f.resumen.texto || ''),
        `${enRapido.filter(r => REG.get(r).procesos === procesos).length} de ${enRapido.length} con procesos ${procesos} · ${((f.resumen.texto || '').match(/procesos a la vez: \d+/) || [''])[0]}`);

      // 10. Cada archivo contra el manifiesto, y cada expediente.
      const PLANCMP = new Map();
      for (const [e, x] of PLANILLA_PAGINA || []) PLANCMP.set(e, Object.assign({}, x, { alterada: !!(PLAN.get(e) || {}).alterada }));
      // La web guarda la fecha de la resolución como aaaa-mm-dd (pierri_sia.js); la inventada está en dd/mm/aaaa.
      const iso = t => (t ? String(t).replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1') : null);
      const malPlanilla = [...PLAN].filter(([e, x]) => { const p = PLANILLA_PAGINA && PLANILLA_PAGINA.get(e); return !p || p.grupo !== x.grupo || p.sin_fecha !== x.sin_fecha || (p.numero_res || null) !== (x.numero_res || null) || iso(p.fecha_res) !== iso(x.fecha_res); });
      control('la planilla que usa el panel es la inventada (grupo, sin fecha, número y fecha de la resolución)', PLANILLA_PAGINA && !malPlanilla.length && PLANILLA_PAGINA.size === PLAN.size,
        `${PLANILLA_PAGINA ? PLANILLA_PAGINA.size : 0} expedientes · distintos: ${malPlanilla.length}${malPlanilla.length ? ' · por ejemplo ' + malPlanilla.slice(0, 2).map(([e, x]) => `${e}: inventada ${JSON.stringify(x)}, en el panel ${JSON.stringify(PLANILLA_PAGINA && PLANILLA_PAGINA.get(e))}`).join(' | ') : ''}`);
      const difs = [];
      for (const r of PDFS) {
        const reg = REG.get(r), fila = porRuta.get(r);
        if (!reg) { difs.push(`${r}: sin registro`); continue; }
        if (!fila) { difs.push(`${r}: no está en el manifiesto`); continue; }
        const bytes = fs.readFileSync(path.join(dirPdf, fila.local));
        for (const d of comparar(reg, fila, { hash, bytes, listado: BUSCADOR, planilla: PLANCMP, ppp: MAN.ppp || 40 })) difs.push(`${fila.caso} (${r}): ${d}`);
      }
      const regs = PDFS.map(r => REG.get(r)).filter(Boolean);
      for (const g of D.porExpediente(regs)) {
        if (!g.expediente) continue;
        const filas = MAN.archivos.filter(x => x.expediente === g.expediente && REG.has(x.archivo));
        const esperada = situacionEsperada(filas);
        if (g.situacion !== esperada) difs.push(`expediente de ${filas.map(x => x.caso).join(', ')}: situación ${g.situacion}, tendría que ser ${esperada}`);
      }
      control('cada archivo y cada expediente coinciden con el manifiesto', !difs.length, difs.length ? `${difs.length} diferencias: ${difs.slice(0, 6).join(' | ')}` : `${regs.length} archivos`);

      // 11. Los números del resumen contra el manifiesto.
      const T = f.resumen.texto;
      const pdfMan = MAN.archivos.filter(a => esPdf(a.archivo));
      const cuenta = fn => pdfMan.filter(fn).length;
      const ap = { ok: cuenta(a => a.apertura === 'ok'), danado: cuenta(a => a.apertura === 'danado' || a.apertura === 'truncado'), clave: cuenta(a => a.apertura === 'con_clave'),
        vacio: cuenta(a => a.apertura === 'vacio'), nopdf: cuenta(a => a.apertura === 'no_pdf') };
      const lineaAp = `- Abren bien: ${ap.ok} · dañados: ${ap.danado} · con contraseña: ${ap.clave} · vacíos: ${ap.vacio} · lentos: 0 · no son PDF: ${ap.nopdf}`;
      control('resumen, apertura: abren, dañados, con contraseña, vacíos, no PDF', T.includes(lineaAp), lineaAp);
      const clases = { CON_TEXTO: 0, PARCIAL: 0, SIN_TEXTO: 0 };
      for (const a of pdfMan) if (a.apertura === 'ok') clases[claseEsperada(a)]++;
      const sec6 = (T.split('\n6. Texto')[1] || '').split('\n7. ')[0];
      const suma = { CON_TEXTO: 0, PARCIAL: 0, SIN_TEXTO: 0 };
      for (const m of sec6.matchAll(/con texto ([\d.]+) · parcial ([\d.]+) · sin texto ([\d.]+)/g)) { suma.CON_TEXTO += +m[1].replace(/\./g, ''); suma.PARCIAL += +m[2].replace(/\./g, ''); suma.SIN_TEXTO += +m[3].replace(/\./g, ''); }
      control('resumen, texto: con texto, parcial y sin texto', JSON.stringify(suma) === JSON.stringify(clases), `resumen ${JSON.stringify(suma)} · manifiesto ${JSON.stringify(clases)}`);
      const conRes = new Set(pdfMan.filter(a => a.apertura === 'ok' && (a.esperado.unidades || []).length).map(a => a.expediente)).size;
      const mEnc = T.match(/encontradas: ([\d.]+)/);
      control('resumen, resolución por texto encontrada', mEnc && +mEnc[1].replace(/\./g, '') === conRes, `resumen ${mEnc && mEnc[1]} · manifiesto ${conRes} expedientes`);
      // El resumen armado con lo guardado (descifrado de IndexedDB) es el mismo que el armado acá con lo que devolvió cada proceso.
      const enNode = D.resumenDiagnostico(regs, { modo: 'todo', totalArchivos: PDFS.length, archivos: DISCO.map(x => ({ ruta: x.dst, tamano: fs.statSync(path.join(dirPdf, x.src)).size })),
        equipo: {}, planilla: PLANILLA_PAGINA, listado: LISTADO });
      const secciones = t => { const out = {}; let k = null; for (const l of t.split('\n')) { const m = l.match(/^(\d+)\. /); if (m) k = +m[1]; if (k != null && k >= 2) (out[k] = out[k] || []).push(l); } return out; };
      const sP = secciones(T), sN = secciones(enNode);
      // (El 16, la planilla contra el disco, lo cuenta la página con la planilla entera y el criterio: acá, solo cuántas. Lo
      // mismo el 20, la declaración jurada contra la planilla y la resolución.)
      const distintas = Object.keys(sN).filter(k => k !== '16' && k !== '20' && JSON.stringify(sN[k]) !== JSON.stringify(sP[k]));
      control('el resumen sale igual de lo guardado que de lo devuelto por cada proceso (puntos 2 a 15)', !distintas.length && Object.keys(sP).length >= 12,
        distintas.length ? `distintos: ${distintas.join(', ')} · ${distintas.slice(0, 1).map(k => JSON.stringify(sP[k]) + ' ≠ ' + JSON.stringify(sN[k])).join('')}` : '');
      const pl16 = D.posesionesLeidas(regs);
      control('el punto 16 cuenta las resoluciones leídas enteras con la fecha que guarda disco-6, y pasa el control', (sP[16] || [])[1] === (sN[16] || [])[1]
        && (sP[16] || [])[1] === `- Resoluciones leídas enteras por texto que evalúan la posesión, con la fecha leída: ${D.miles(pl16.lecturas.length)}` && !pl16.sinGuardar && /coincide el resultado en/.test((sP[16] || []).join(' ')),
        JSON.stringify((sP[16] || []).slice(1, 4)));
      // Los problemas: exactamente los PDF que el manifiesto da por no abribles, en castellano llano.
      const textos = { danado: 'está dañado', truncado: 'está dañado', con_clave: 'tiene contraseña', vacio: 'está vacío', no_pdf: 'no es un PDF' };
      const malos = pdfMan.filter(a => a.apertura !== 'ok');
      const deLaLista = new Map(f.listaProblemas.map(p => [p.ruta, p.que]));
      const faltan = malos.filter(a => !(deLaLista.get(a.archivo) || '').startsWith(textos[a.apertura]));
      const sobran = f.listaProblemas.filter(p => !malos.some(a => a.archivo === p.ruta));
      control('los problemas son los que tienen que ser, en castellano llano', !faltan.length && !sobran.length && f.problemas === malos.length,
        `${f.problemas} problemas · faltan ${faltan.map(a => a.archivo).join(', ') || 'ninguno'} · sobran ${sobran.map(p => p.ruta).join(', ') || 'ninguno'}`);
      const linea = await textoEstado(pg);
      const ml = n => n.toLocaleString('es-AR');
      const lineaProb = await pg.$eval('#discoProbLinea', e => e.classList.contains('oculto') ? '' : e.textContent);
      control('la línea al terminar: la cifra completa y, aparte, los problemas con «ver»', new RegExp(`^${ml(PDFS.length)} de ${ml(PDFS.length)} · [\\d.]+ páginas · completo$`).test(linea) && lineaProb === `${malos.length} expedientes con problemas · ver`, `${linea} | ${lineaProb}`);
      await pg.click('#discoVer');
      control('«(ver)» abre la lista de problemas, con la ruta', await pg.$eval('#discoProblemasLista', e => e.querySelectorAll('tr').length) === malos.length);
      await pg.click('#discoVer');

      // 12. Un archivo lento: uno que el proceso no contesta (la página lo corta) y otro que pasa del límite en el proceso.
      const largo = pdfMan.filter(a => a.apertura === 'ok').sort((a, b) => b.paginas - a.paginas)[0];
      const comun = pdfMan.find(a => a.apertura === 'ok' && a.paginas < 50);
      await copiarAOpfs(pg, [{ src: largo.local, dst: 'aparte/largo.pdf' }, { src: comun.local, dst: 'aparte/trabado.pdf' }]);
      await abrirMas(pg); await pg.click('#btnDiscoCarpeta');   // «Elegir la carpeta otra vez»: lista lo nuevo
      await esperar(pg, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.pdfs === n; }, PDFS.length + 2);
      await pg.click('[data-disco-vel="despacio"]');
      // El límite de 60 s, bajado a 1 ms por la prueba: el proceso corta el largo después de la primera página, y la página
      // corta al que no contesta a los 15 s de margen.
      await pg.evaluate(() => { window.PierriDisco.LIMITE_MS = 1; window.__tragar = /^aparte\/trabado\.pdf$/; window.__procesosCreados = 0; });
      const tLento = Date.now();
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.hechos === n; }, PDFS.length + 2, 90000);
      await pg.evaluate(() => { window.PierriDisco.LIMITE_MS = 60000; window.__tragar = null; });
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.resumen && /lentos: 2/.test(f.resumen.texto || ''); }, null, 60000).catch(() => {});
      f = await foto(pg);
      c = await juntar(pg);
      const lentos = f.listaProblemas.filter(p => /^aparte\//.test(p.ruta) && /tardó más de un minuto/.test(p.que)).map(p => p.ruta).sort();
      const procesosNuevos = await pg.evaluate(() => window.__procesosCreados);
      control('lento: el que no contesta se corta y se abre otro proceso', lentos.includes('aparte/trabado.pdf') && procesosNuevos >= 2 && Date.now() - tLento >= 14000,
        `${procesosNuevos} procesos abiertos · ${Math.round((Date.now() - tLento) / 1000)} s`);
      const rl = REG.get('aparte/largo.pdf');
      control('lento: el que pasa del límite queda «lento», sin mirarlo entero', lentos.includes('aparte/largo.pdf') && rl && rl.estado === 'lento' && rl.paginas_leidas < largo.paginas,
        rl ? `${rl.estado}, ${rl.paginas_leidas} de ${largo.paginas} páginas` : 'sin registro');
      control('lento: el resumen los cuenta', f.resumen && f.resumen.ok && /lentos: 2/.test(f.resumen.texto), f.resumen && f.resumen.ok ? (f.resumen.texto.match(/- Abren bien.*/) || [''])[0] : '');
      ultimoResumen = f.resumen;

      // 13. La otra manera (<input webkitdirectory>): el aviso, y el testigo frena otra carpeta.
      await pg.evaluate(() => { window.__discoCarpetaDePrueba = null; window.showDirectoryPicker = undefined; });
      await abrirMas(pg); await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().alternativa === true);
      control('sin el cuadro de Windows, el aviso de la otra manera', await pg.$eval('#discoAlternativa', e => !e.classList.contains('oculto') && /«Cargar»/.test(e.textContent) && /No se sube nada/.test(e.textContent)));
      await pg.setInputFiles('#discoInput', path.join(dirPdf, 'fijos'));
      await esperar(pg, () => /Elegiste otra carpeta/.test(document.getElementById('aviso').textContent), null, 60000).catch(() => {});
      control('el testigo frena otra carpeta', /Elegiste otra carpeta: tiene que ser «disco»/.test(await aviso(pg)), (await aviso(pg)).slice(0, 80));
      f = await foto(pg);
      control('lo mirado no cambia al rechazar otra carpeta', f.mirados === PDFS.length + 2 && f.archivos === DISCO.length + 2, `${f.mirados} mirados`);
      const ghFinDisco = G.pedidos.length;

      // 14. Usuarios: Consulta no ve el panel; un alta, una baja (rota la DEK) y el cambio de contraseña (rota la AK) no pierden la LLD.
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: 'consulta', nombre: 'Consulta de prueba', clave: 'clave-consulta-1', rol: 'veedor' }) }));
      const pg3 = await ctx.newPage(); vigilar(pg3, 'consulta');
      await ingresar(pg3, 'consulta', 'clave-consulta-1');
      await pg3.evaluate(() => { location.hash = '#cargar'; });
      await pg3.waitForTimeout(500);
      const deConsulta = await pg3.evaluate(() => window.PIERRI_WEB.disco.abrir().then(() => 'abrió', e => e.message));
      control('con Consulta no aparece la caja y el motor no abre', await pg3.$eval('#cajaDisco', e => e.classList.contains('oculto') && e.offsetHeight === 0) && /no puede hacer esta operación/.test(deConsulta), deConsulta);
      await pg3.close();
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'activo', usuario: 'consulta', activo: false }) }));
      await pg.evaluate(cl => window.PIERRI_WEB.api('/api/clave', { method: 'POST', body: JSON.stringify(cl) }), { actual: CLAVE, nueva: CLAVE2 });
      control('el alta, la baja y el cambio de contraseña quedaron guardados', G.mensajes.filter(m => m === 'Actualización de usuarios').length === 3);
      const ghRotado = G.pedidos.length;
      await ingresar(pg, USUARIO, CLAVE2);
      await aCargar(pg);
      f = await foto(pg);
      control('con la DEK y la AK rotadas, la LLD sigue: lo mirado y el resumen abren',
        f.estado === 'listo' && f.mirados === PDFS.length + 2 && f.resumen && f.resumen.ok && f.resumen.texto === ultimoResumen.texto,
        `${f.estado}, ${f.mirados} mirados`);

      // 15. IndexedDB, mirado desde afuera: nada sin cifrar salvo la referencia a la carpeta.
      const idb = await pg.evaluate(mirarIndexedDB);
      const ajustesOk = idb.ajustes.claves.every(k => /^(control|carpeta|archivos|carpetas|listado|resumen|preferencias|ultima|en_curso|revision|sistema)$/.test(k));
      control('IndexedDB: cada archivo es un sobre cifrado con una clave HMAC, sin la ruta',
        idb.archivos.cuantos === PDFS.length + 2 && idb.archivos.sobres === idb.archivos.cuantos && idb.archivos.claves.every(k => /^[0-9a-f]{64}$/.test(k)) && idb.archivos.legibles === 0,
        `${idb.archivos.cuantos} sobres · formas ${JSON.stringify(idb.archivos.formas)} · legibles ${idb.archivos.legibles}`);
      control('IndexedDB: los ajustes, cifrados', ajustesOk && idb.ajustes.sobres === idb.ajustes.cuantos && idb.ajustes.legibles === 0, `${JSON.stringify(idb.ajustes.claves)}`);
      // «subir»: lo que falta guardar en el sistema, con la misma clave HMAC que el registro y sin nada adentro (un 1).
      control('IndexedDB: lo que falta subir al sistema, solo con la clave HMAC', idb.subir.claves.every(k => /^[0-9a-f]{64}$/.test(k) && idb.archivos.claves.includes(k)) && JSON.stringify(idb.subir.formas).replace('[]', '["number"]') === '["number"]',
        `${idb.subir.cuantos} marcas · ${JSON.stringify(idb.subir.formas)}`);
      // pierri_disco_docs: los documentos leídos por texto, cifrados (lo controla pruebas/prueba_documentos_panel.js).
      control('IndexedDB: sin cifrar solo la referencia a la carpeta y el sello (un número al azar)', JSON.stringify(idb.almacenes) === '["ajustes","archivos","carpeta","subir"]' && JSON.stringify(idb.carpeta.claves) === '["carpeta","sello"]'
        && idb.carpeta.textos.length === 1 && /^(en_curso:)?[0-9a-f]{16}$/.test(idb.carpeta.textos[0])
        && JSON.stringify(idb.carpeta.handles) === '["directory:disco"]' && JSON.stringify(idb.bases) === '["pierri_disco","pierri_disco_docs"]' && idb.storage === 0,
        `almacenes ${JSON.stringify(idb.almacenes)} · carpeta ${JSON.stringify(idb.carpeta.handles)} · bases ${JSON.stringify(idb.bases)}`);

      // 16. La pantalla: claro y oscuro, ancha y a 390 px, con los problemas, el texto del resumen y «Más opciones» abiertos.
      // Nada se corre de costado ni se encima.
      await pg.click('#discoVer');
      await pg.evaluate(() => { document.getElementById('discoMas').open = true; const v = document.getElementById('discoResumenVer'); if (v) v.open = true; });
      await pg.click('#btnDiscoBorrar');   // la pregunta de borrar, abierta: también se mide (y sale en las capturas)
      const medir = () => pg.evaluate(() => {
        const caja = document.getElementById('cajaDisco'), w = document.documentElement.clientWidth, fuera = [], encimados = [];
        const enScroll = e => !!e.closest('pre, .tabla-scroll');
        for (const e of caja.querySelectorAll('*')) {
          const r = e.getBoundingClientRect();
          if (!r.width || !r.height || enScroll(e)) continue;
          if (r.right > w + 1 || r.left < -1) fuera.push(e.id || e.tagName.toLowerCase());
        }
        for (const a of caja.querySelectorAll('.acciones')) {
          const hijos = [...a.children].filter(x => x.getBoundingClientRect().width > 0).map(x => [x, x.getBoundingClientRect()]);
          for (let i = 0; i < hijos.length; i++) for (let j = i + 1; j < hijos.length; j++) {
            const [p, q] = [hijos[i][1], hijos[j][1]];
            if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) encimados.push((hijos[i][0].id || hijos[i][0].textContent.slice(0, 15)) + ' / ' + (hijos[j][0].id || hijos[j][0].textContent.slice(0, 15)));
          }
        }
        return { ancho: document.documentElement.scrollWidth, w, fuera: [...new Set(fuera)], encimados };
      });
      const vistasPantalla = [];
      for (const [ancho, alto] of [[1360, 950], [390, 900]]) {
        await pg.setViewportSize({ width: ancho, height: alto });
        for (const tema of ['claro', 'oscuro']) {
          await pg.evaluate(t => document.documentElement.setAttribute('data-tema', t), tema);
          await pg.waitForTimeout(150);
          const m = await medir();
          vistasPantalla.push(`${tema} ${ancho}: ${m.ancho} px, fuera ${m.fuera.length}, encimados ${m.encimados.length}`);
          control(`pantalla ${tema} a ${ancho} px: no se corre de costado ni se encima nada`, m.ancho <= m.w + 1 && !m.fuera.length && !m.encimados.length,
            `ancho ${m.ancho} de ${m.w} px${m.fuera.length ? ' · fuera: ' + m.fuera.slice(0, 5).join(', ') : ''}${m.encimados.length ? ' · encimados: ' + m.encimados.slice(0, 3).join(', ') : ''}`);
          if (o.capturas) {
            fs.mkdirSync(o.capturas, { recursive: true });
            await pg.locator('#cajaDisco').screenshot({ path: path.join(o.capturas, `disco_${tema}_${ancho === 390 ? '390' : 'ancho'}.png`) });
            await pg.evaluate(() => scrollTo(0, 0));
            await pg.screenshot({ path: path.join(o.capturas, `cargar_${tema}_${ancho === 390 ? '390' : 'ancho'}.png`), fullPage: true });
          }
        }
      }
      await pg.evaluate(() => document.documentElement.setAttribute('data-tema', 'claro'));
      await pg.setViewportSize({ width: 1360, height: 950 });
      await pg.click('#discoVer');
      await pg.click('#btnDiscoBorrarNo');
      control('«Cancelar» cierra la pregunta de borrar sin borrar nada', await pg.$eval('#discoBorrarCaja', e => e.classList.contains('oculto')) && (await foto(pg)).mirados === PDFS.length + 2);

      // 16b. Revisar a ojo, con PDF sueltos y la planilla: la muestra fija (la de pierri_disco.js sobre lo mismo), «Ver la
      // página» con la página que marcó el texto, pasar páginas, las respuestas (cifradas, y siguen al recargar) y el
      // recuento en el resumen, que pasa el control. A GitHub van solo al sistema (la rama «disco»), cifradas.
      const ghOjo = G.pedidos.length, redOjo = red.length, cOjo = G.commits.size, mainOjo = G.refs.get('main');
      control('«Revisar a ojo» se ve con lo mirado, plegado, y dice que las páginas se ven solo acá, que las respuestas van cifradas y al resumen solo el recuento',
        await pg.$eval('#discoOjo', e => !e.classList.contains('oculto') && !e.open && /solo en esta computadora/.test(e.textContent) && /respuestas se guardan cifradas; al resumen, solo el recuento/.test(e.textContent)));
      await abrirOjo(pg);
      const ojo1 = await pg.evaluate(() => window.PIERRI_WEB.disco.revision());
      const esperadaOjo = D.muestraRevision([...REG.values()], { planilla: PLANILLA_PAGINA, listado: LISTADO }, {});
      const idsOjo = ojo1.casos.map(c => c.id);
      const gruposVistos = await pg.$$eval('#ojoGrupos .ojo-grupo', l => l.map(e => e.dataset.ojoG + ':' + e.querySelectorAll('.ojo-caso').length).join(' '));
      control('revisar a ojo: la muestra es la de la cuenta fija, por grupo y con su cupo, y en pantalla van los grupos con casos',
        JSON.stringify(idsOjo) === JSON.stringify(esperadaOjo.casos.map(c => c.id)) && ojo1.grupos.every(g => g.casos === Math.min(g.cupo, g.elegibles))
          && gruposVistos === ojo1.grupos.filter(g => g.casos).map(g => g.g + ':' + g.casos).join(' ') && ['A', 'B', 'C', 'D', 'E'].every(g => ojo1.grupos.find(x => x.g === g).casos > 0),
        gruposVistos + ' · en Node: ' + esperadaOjo.grupos.map(g => g.g + ':' + g.casos).join(' '));
      const casoDe = (g, cond) => ojo1.casos.find(c => c.g === g && (!cond || cond(c)));
      const cD = casoDe('D', c => porRuta.get(c.rutas[0]) && porRuta.get(c.rutas[0]).ddjj), cA = casoDe('A', c => c.hasta > c.desde) || casoDe('A'), cB = casoDe('B'), cE = casoDe('E', c => c.total >= 3);
      // La declaración jurada: la página que marcó el texto es la del manifiesto, y es la declaración.
      await pg.click(selOjo(cD.id) + ' [data-ojo-ver]');
      await esperarHoja(pg, cD.desde + 1);
      const hoja = await hojaOjo(pg), tx = await textoDePagina(pg, cD.id, cD.desde);
      control('revisar a ojo, PDF suelto: «Ver la página» muestra la declaración jurada que marcó el texto',
        hoja && hoja.pagina === cD.desde + 1 && hoja.enArchivo === cD.desde + 1 && hoja.archivo === cD.rutas[0].split('/').pop() && porRuta.get(cD.rutas[0]).ddjj.pagina === cD.desde + 1
          && DJ.test(tx.texto) && tx.texto.includes(cD.expediente.split(/[-/]/)[1]) && /marcada por el texto como la declaración jurada/.test(await pg.$eval('#ojoArch', e => e.textContent)),
        `${cD.rutas[0]} · página ${hoja && hoja.pagina} · ${tx.texto.slice(0, 40).replace(/\d/g, '#')}`);
      await pg.click(selOjo(cD.id) + ' [data-ojo-r="si"]');
      await estadoOjo(pg, cD.id, 'Sí');
      // La resolución: de «desde» a «hasta», con «Siguiente».
      await pg.click(selOjo(cA.id) + ' [data-ojo-ver]');
      await esperarHoja(pg, cA.desde + 1);
      const mA = porRuta.get(cA.rutas[0]) || {};
      const txA = [];
      for (let n = cA.desde; n <= cA.hasta; n++) txA.push((await textoDePagina(pg, cA.id, n)).texto);
      await pg.click('#ojoVisor [data-ojo-nav="1"]');
      await esperarHoja(pg, cA.desde + 2);
      control('revisar a ojo, PDF suelto: la resolución, de «desde» a «hasta», y «Siguiente» pasa de página; se abre un caso por vez',
        (!mA.resolucion || mA.resolucion.desde === cA.desde + 1) && RES.test(txA.join(' ')) && (await pg.$eval('#ojoPag', e => e.textContent)) === `Página ${cA.desde + 2} de ${cA.total}`
          && JSON.stringify(await liOjoAbiertos(pg)) === JSON.stringify([cA.id]), `${cA.rutas[0]} · ${cA.desde + 1} a ${cA.hasta + 1}`);
      await pg.click(selOjo(cA.id) + ' [data-ojo-r="no"]');
      await estadoOjo(pg, cA.id, 'No');
      await pg.click(selOjo(cB.id) + ' [data-ojo-ver]');
      await esperarHoja(pg, cB.desde + 1);
      await pg.click(selOjo(cB.id) + ' [data-ojo-r="nose"]');
      await estadoOjo(pg, cB.id, 'No sé');
      // Con texto y sin declaración encontrada: «Ir a la página» y «Sí, está en la página …».
      await pg.click(selOjo(cE.id) + ' [data-ojo-ver]');
      await esperarHoja(pg, 1);
      await pg.fill('#ojoIr', '3'); await pg.click('#ojoVisor [data-ojo-ir]');
      await esperarHoja(pg, 3);
      control('revisar a ojo: en «¿Hay una declaración jurada en el expediente?» se pasa a cualquier página', (await pg.$eval('#ojoP', e => e.value)) === '3'
        && (await hojaOjo(pg)).enArchivo === 3);
      await pg.click(selOjo(cE.id) + ' [data-ojo-r="si"]');
      await estadoOjo(pg, cE.id, 'Sí, en la página 3');
      const resp1 = await pg.evaluate(() => window.PIERRI_WEB.disco.revision());
      const respDe = (x, c) => (x.casos.find(y => y.id === c.id) || {}).respuesta || {};
      control('revisar a ojo: las respuestas quedan en cada caso (sí, no, no sé y «sí, está en la página 3»)',
        respDe(resp1, cD).r === 'si' && respDe(resp1, cA).r === 'no' && respDe(resp1, cB).r === 'nose' && respDe(resp1, cE).r === 'si' && respDe(resp1, cE).p === 3 && resp1.respuestas === 4
          && /4 respuestas guardadas/.test(await pg.$eval('#discoOjoSub', e => e.textContent)));
      // Una página que no existe: el motor no la busca ni la guarda.
      const fuera = await pg.evaluate(id => window.PIERRI_WEB.disco.pagina(id, 99999).then(() => 'la buscó', e => e.message), cE.id);
      const malP = await pg.evaluate(id => window.PIERRI_WEB.disco.responder(id, { r: 'si', p: 99999 }).then(() => 'la guardó', e => e.message), cE.id);
      control('revisar a ojo: una página fuera del expediente no se busca ni se guarda', /tiene [\d.]+ páginas/.test(fuera) && /tiene que ser un número del 1 al/.test(malP), `${fuera} · ${malP}`);
      // H: la fecha de posesión de una resolución leída entera. Sin abrir el caso no se contesta (la fecha se lee del disco
      // al abrirlo); «Ver la página» lee la fecha, muestra la página donde aparece y la pregunta la dice; la respuesta va con
      // la fecha (cifrada, como las demás) y al resumen solo el recuento.
      const cH = casoDe('H', c => (porRuta.get(c.rutas[0]) || {}).posesion);
      const sinVer = await pg.evaluate(id => window.PIERRI_WEB.disco.responder(id, { r: 'si' }).then(() => 'la guardó', e => e.message), cH.id);
      const mH = porRuta.get(cH.rutas[0]);
      const fechaH = (() => { const [d, m, a] = mH.posesion.al.split('/'); const f = new Date(Date.UTC(Number(a) - mH.posesion.anios, Number(m) - 1, Number(d))); return f.toISOString().slice(0, 10); })();
      const dmaH = fechaH.split('-').reverse().join('/');
      await pg.click(selOjo(cH.id) + ' [data-ojo-ver]');
      await esperarHoja(pg, cH.desde + 1);
      const preguntaH = await pg.$eval('#ojoVisor .ojo-preg b', e => e.textContent), txH = await textoDePagina(pg, cH.id, cH.desde);
      control('revisar a ojo, H: sin abrir el caso no se contesta; «Ver la página» lee la fecha del disco y muestra la página de la resolución donde aparece, con la fecha en la pregunta',
        /Primero tocá «Ver la página»/.test(sinVer) && preguntaH === `¿La fecha de posesión que leyó, ${dmaH}, es la que dice la resolución?` && /antig[üu]edad de la posesi[óo]n/i.test(txH.texto)
          && /acá leyó la fecha de posesión/.test(await pg.$eval('#ojoArch', e => e.textContent)) && (await pg.$eval(selOjo(cH.id) + ' .ojo-q', e => e.textContent)).includes(dmaH),
        `${sinVer} · ${preguntaH.replace(/\d/g, '#')}`);
      await pg.click(selOjo(cH.id) + ' [data-ojo-r="si"]');
      await estadoOjo(pg, cH.id, `Sí (${dmaH})`);
      const respH = respDe(await pg.evaluate(() => window.PIERRI_WEB.disco.revision()), cH);
      control('revisar a ojo, H: la respuesta guarda la fecha sobre la que se preguntó, y nada más del texto', respH.r === 'si' && respH.f === fechaH && Object.keys(respH).sort().join(',') === 'en,f,r', JSON.stringify(Object.keys(respH)));
      // Las capturas: con la resolución abierta, claro y oscuro, ancho y a 390 px. Nada se corre de costado.
      await pg.click(selOjo(cA.id) + ' [data-ojo-ver]');
      await esperarHoja(pg, cA.desde + 1);
      for (const [ancho, alto] of [[1360, 950], [390, 900]]) {
        await pg.setViewportSize({ width: ancho, height: alto });
        for (const tema of ['claro', 'oscuro']) {
          await pg.evaluate(t => document.documentElement.setAttribute('data-tema', t), tema);
          await pg.waitForTimeout(200);
          const m = await medir();
          control(`revisar a ojo, pantalla ${tema} a ${ancho} px: no se corre de costado ni se encima nada`, m.ancho <= m.w + 1 && !m.fuera.length && !m.encimados.length,
            `ancho ${m.ancho} de ${m.w} px${m.fuera.length ? ' · fuera: ' + m.fuera.slice(0, 5).join(', ') : ''}${m.encimados.length ? ' · encimados: ' + m.encimados.slice(0, 3).join(', ') : ''}`);
          if (o.capturas) {
            fs.mkdirSync(o.capturas, { recursive: true });
            await pg.locator('#discoOjo').screenshot({ path: path.join(o.capturas, `ojo_${tema}_${ancho === 390 ? '390' : 'ancho'}.png`) });
            await pg.locator(selOjo(cA.id)).screenshot({ path: path.join(o.capturas, `ojo_caso_${tema}_${ancho === 390 ? '390' : 'ancho'}.png`) });
          }
        }
      }
      await pg.evaluate(() => document.documentElement.setAttribute('data-tema', 'claro'));
      await pg.setViewportSize({ width: 1360, height: 950 });
      // Cifradas en IndexedDB, como lo demás: el ajuste «revision» es un sobre y no se lee ningún expediente.
      const idbOjo = await pg.evaluate(mirarIndexedDB);
      control('revisar a ojo: las respuestas se guardan cifradas en esta computadora (IndexedDB), y en ningún otro lado del navegador',
        idbOjo.ajustes.claves.includes('revision') && idbOjo.ajustes.sobres === idbOjo.ajustes.cuantos && idbOjo.ajustes.legibles === 0 && idbOjo.storage === 0
          && await pg.evaluate(() => { for (const s of [localStorage, sessionStorage]) for (let i = 0; i < s.length; i++) if (/revision|ojo/i.test(s.key(i))) return false; return true; }),
        JSON.stringify(idbOjo.ajustes.claves));
      // Recargar: la misma muestra y las mismas respuestas; «Ver la página» con la carpeta guardada (sin elegirla de nuevo).
      await pg.reload();
      await ingresar(pg, USUARIO, CLAVE2, false);
      await aCargar(pg);
      await abrirOjo(pg);
      const ojo2 = await pg.evaluate(() => window.PIERRI_WEB.disco.revision());
      control('revisar a ojo: al recargar, la misma muestra y las respuestas siguen ahí',
        JSON.stringify(ojo2.casos.map(c => c.id)) === JSON.stringify(idsOjo) && respDe(ojo2, cA).r === 'no' && respDe(ojo2, cE).p === 3
          && (await pg.$eval(selOjo(cA.id) + ' .ojo-est', e => e.textContent)) === 'No');
      // El disco conectado pero que no contesta a tiempo (ocupado con otra tarea, o dormido) no es «No encuentro la
      // carpeta»: lo dice y pide esperar; el que de verdad no está, sí. (El plazo, achicado a 1,5 s.)
      const verCon = (raiz, nombres = raiz) => pg.evaluate(async ([id, n, raiz, nombres]) => {
        window.__plazoDiscoPrueba = 1500; window.__raizDisco = raiz; window.__raizDiscoNombres = nombres;
        try { await window.PIERRI_WEB.disco.pagina(id, n); return 'la leyó'; } catch (e) { return e.message; }
        finally { window.__plazoDiscoPrueba = 0; window.__raizDisco = null; window.__raizDiscoNombres = null; }
      }, [cD.id, cD.desde, raiz, nombres]);
      const tardo = await verCon('colgada'), noEsta = await verCon('no_esta');
      // Lo que pasó de verdad: con 35.007 carpetas en un disco externo, recorrer la raíz pasa del plazo aunque el disco
      // esté bien; los archivos pedidos por su nombre (los testigos, la página) vuelven enseguida.
      const raizLenta = await verCon('colgada', null);
      control('«Ver la página» con una raíz enorme que tarda en recorrerse: va derecho a los testigos y a la página, y la lee', raizLenta === 'la leyó', raizLenta);
      control('«Ver la página» con el disco que no contesta a tiempo dice que tardó (ocupado o dormido), no que no está; desconectado, que no lo encuentra',
        /^El disco tardó en contestar: puede estar ocupado con otra tarea \(por ejemplo, «Mirar lo que cambió»/.test(tardo) && !/No encuentro/.test(tardo)
          && /^No encuentro la carpeta «disco»: conectá el disco/.test(noEsta), `${tardo} · ${noEsta}`);
      await pg.click(selOjo(cD.id) + ' [data-ojo-ver]');
      await esperarHoja(pg, cD.desde + 1);
      control('revisar a ojo: después de recargar, «Ver la página» lee de la carpeta guardada', (await hojaOjo(pg)).archivo === cD.rutas[0].split('/').pop());
      // El resumen: el punto 14 con las respuestas contadas, sin expedientes ni páginas; pasa el control.
      control('revisar a ojo: el resumen armado antes queda marcado como de antes', await pg.$eval('#discoResumen', e => !!e.querySelector('#discoResumenViejo')));
      await pg.click('#btnDiscoResumen');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.resumen && f.resumen.firma === f.firma && /\n14\. Revisión a ojo/.test(f.resumen.texto || ''); }, null, 120000);
      f = await foto(pg);
      const p14 = f.resumen.texto.slice(f.resumen.texto.indexOf('\n14. '));
      const expsOjo = [...new Set(ojo1.casos.map(c => c.expediente).filter(Boolean))];
      control('revisar a ojo: el resumen suma el recuento por grupo y pasa el control, sin un expediente ni una página de un caso',
        f.resumen.ok && D.controlResumen(f.resumen.texto).ok && /- A\. [^\n]*· sí 0 · no 1 · no sé 0 · sin responder \d+/.test(p14) && /- B\. [^\n]*· sí 0 · no 0 · no sé 1/.test(p14)
          && /- D\. [^\n]*· sí 1 · no 0/.test(p14) && /- E\. [^\n]*· sí, está 1 · no está 0 · no sé 0 · sin responder \d+ · dónde estaba, contando desde el principio: 1 a 6: 1 · 7 a 12: 0/.test(p14)
          && /- H\. La fecha de posesión que leyó el texto[^\n]*· sí 1 · no 0/.test(p14) && !/\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2}/.test(p14)
          && !expsOjo.some(e => p14.includes(e) || p14.includes(e.split(/[-/]/)[1])) && !/p[áa]gina \d/.test(p14),
        p14.split('\n').slice(0, 8).join(' | ').slice(0, 500));
      // A la red: solo GitHub. Las respuestas (y el resumen nuevo) van al sistema: commits en la rama «disco», que tocan solo
      // datos/disco/, y la rama principal no cambia.
      await esperar(pg, () => { const s = window.PIERRI_WEB.disco.foto().sistema; return s.estado === 'listo' && !s.respuestas && !s.otros.length && !s.expedientes; }, null, 60000);
      const redDelOjo = red.slice(redOjo).filter(q => q.host !== new URL(BASE).host && !/fonts\./.test(q.host));
      const commitsOjo = [...G.commits.keys()].slice(cOjo), enDisco = new Set(G.historia('disco'));
      const patchOjo = G.pedidos.slice(ghOjo).filter(p => p.metodo === 'PATCH').map(p => p.ruta);
      control('revisar a ojo: a la red, solo GitHub; las respuestas van al sistema (la rama «disco», solo datos/disco/), y la rama principal no cambia',
        redDelOjo.every(q => q.host === 'api.github.com') && commitsOjo.length >= 1 && commitsOjo.every(id => enDisco.has(id) && G.commits.get(id).message === 'Diagnóstico del disco' && G.cambios(id).every(r => /^datos\/disco\/(\d{6}|indice|archivos|carpetas|listado)\.enc$/.test(r)))
          && patchOjo.every(r => r === '/git/refs/heads/disco') && G.refs.get('main') === mainOjo,
        `${commitsOjo.length} commits · ${[...new Set(commitsOjo.flatMap(id => G.cambios(id)))].join(', ')} · ${[...new Set(redDelOjo.map(q => q.metodo + ' ' + q.host))].join(', ')}`);
      await pg.evaluate(() => { document.getElementById('discoOjo').open = false; });
      // «Ver la página» mientras esta pestaña lista la carpeta en otra visita (como «Mirar lo que cambió»): el disco está
      // ocupado con el listado y la carpeta ya se comprobó al empezar, así que no se la vuelve a sondear (el sondeo haría fila
      // y vencería el plazo). Aunque la raíz no conteste, la página se lee.
      await pg.reload();
      await ingresar(pg, USUARIO, CLAVE2, false);
      await aCargar(pg);
      await abrirOjo(pg);
      await pg.evaluate(() => { window.__demoraGetFile = 300; document.getElementById('aviso').innerHTML = ''; });
      await abrirMas(pg); await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listando' && f.avance && f.avance.que === 'midiendo'; }, null, 30000).catch(() => {});
      const verListando = await pg.evaluate(async ([id, n]) => {
        const antes = window.PIERRI_WEB.disco.foto().estado;
        window.__plazoDiscoPrueba = 3000; window.__raizDisco = 'colgada';
        try { const r = await window.PIERRI_WEB.disco.pagina(id, n); return antes + ' · ' + (r.bytes && r.bytes.length ? 'la leyó' : 'sin bytes') + ' · ' + window.PIERRI_WEB.disco.foto().estado; }
        catch (e) { return antes + ' · ' + e.message; }
        finally { window.__plazoDiscoPrueba = 0; window.__raizDisco = null; window.__raizDiscoNombres = null; }
      }, [cD.id, cD.desde]);
      await pg.evaluate(() => { window.__demoraGetFile = 0; });
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'listo', null, 60000);
      control('«Ver la página» mientras la pestaña lista la carpeta: no vuelve a sondear el disco ocupado, usa la carpeta ya comprobada y lee la página',
        verListando === 'listando · la leyó · listando' && !(await foto(pg)).error, verListando);
      await pg.evaluate(() => { document.getElementById('discoOjo').open = false; });

      // 17. Borrar el diagnóstico de esta computadora y del sistema. La LLD queda: al volver a elegir la carpeta no se crea otra.
      await borrarDiagnostico(pg);
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.mirados === 0 && !f.carpeta; });
      const quedan = await pg.evaluate(() => new Promise(ok => { const r = indexedDB.open('pierri_disco'); r.onsuccess = () => { const t = r.result.transaction('archivos'); const k = t.objectStore('archivos').count(); t.oncomplete = () => { ok(k.result); r.result.close(); }; }; }));
      control('borrar: no queda nada mirado, ni acá ni en el sistema (en la rama «disco» queda solo el índice, vacío)', quedan === 0 && /Se borró el diagnóstico de esta computadora y del sistema/.test((await foto(pg)).mensaje)
        && JSON.stringify([...G.arbolDe('disco').keys()]) === '["datos/disco/indice.enc"]', [...G.arbolDe('disco').keys()].join(', '));
      control('borrar: el resumen de antes ya no se ve', await pg.$eval('#discoResumen', e => e.innerHTML.trim() === '' && !e.querySelector('#btnDiscoCopiar')));
      // Mientras mide la carpeta no hay «Pausar»: «Salir» dice que espere, no que pause. (Cada archivo tarda un poco en medirse.)
      await pg.evaluate(() => { window.__demoraGetFile = 300; document.getElementById('aviso').innerHTML = ''; });
      await abrirMas(pg); await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'listando', null, 30000).catch(() => {});
      const salirListando = await pg.evaluate(() => { const e = window.PIERRI_WEB.disco.foto().estado; document.getElementById('btnSalir').click(); return e; });
      const avisoSalir = await aviso(pg);
      control('mientras mide la carpeta, «Salir» dice que espere a que termine, no que pause', salirListando === 'listando' && /Esperá a que termine de medir la carpeta del disco/.test(avisoSalir)
        && await pg.$eval('#btnDiscoPausar', b => b.classList.contains('oculto') || b.offsetHeight === 0), `${salirListando} · ${avisoSalir}`);
      await pg.evaluate(() => { window.__demoraGetFile = 0; });
      await esperar(pg, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.archivos === n; }, DISCO.length + 2);
      // El disco se cuelga mientras se lista la carpeta: Chrome no entrega ningún archivo (getFile no vuelve), o no deja
      // recorrer las subcarpetas. Se corta enseguida con el aviso, sin esperar el plazo de cada archivo (serían horas).
      for (const [cual, gancho] of [['al medir los archivos', '__colgarListado'], ['al recorrer las subcarpetas', '__colgarCarpetas']]) {
        await pg.evaluate(g => { window[g] = true; document.getElementById('aviso').innerHTML = ''; }, gancho);
        const t8 = Date.now();
        await abrirMas(pg); await pg.click('#btnDiscoCarpeta');
        await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'listando', null, 30000).catch(() => {});
        await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'listo', null, 95000).catch(() => {});
        const f8 = await foto(pg), aviso8 = await aviso(pg), s8 = Math.round((Date.now() - t8) / 1000);
        control(`si el disco se cuelga ${cual}, se corta con el aviso (una subcarpeta se vuelve a pedir hasta 3 veces)`, f8.estado === 'listo' && /^Se cortó la lectura de la carpeta: ¿se desconectó el disco\?/.test(aviso8)
          && f8.archivos === DISCO.length + 2 && s8 < 95, `${f8.estado} · ${s8} s · ${aviso8 || 'sin aviso'}`);
        await pg.evaluate(g => { window[g] = false; }, gancho);
      }
      // Un plazo vencido suelto al listar (el disco ocupado o dormido, no cortado): dice que tardó, no que se desconectó.
      await pg.evaluate(() => { window.__plazoDiscoPrueba = 1500; window.__raizSegundaColgada = true; document.getElementById('aviso').innerHTML = ''; });
      await abrirMas(pg); await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'listando', null, 30000).catch(() => {});
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'listo', null, 60000).catch(() => {});
      const f9 = await foto(pg), aviso9 = await aviso(pg);
      await pg.evaluate(() => { window.__plazoDiscoPrueba = 0; window.__raizSegundaColgada = false; });
      control('un plazo vencido suelto al listar la carpeta dice que el disco tardó, no que se desconectó', f9.estado === 'listo'
        && /^El disco tardó en contestar al leer la carpeta: puede estar ocupado/.test(aviso9) && !/desconect/.test(aviso9) && f9.archivos === DISCO.length + 2,
        `${f9.estado} · ${aviso9 || 'sin aviso'}`);
      control('la LLD se creó una sola vez en toda la prueba', G.mensajes.filter(m => m === 'Llave del disco').length === 1 && [...G.commits.values()].filter(x => x.message === 'Llave del disco').length === 1);

      // 18. A la rama principal (la que se publica) solo fue la escritura de la bóveda; lo mirado, a la rama «disco», que no
      // se publica, y ahí solo archivos de datos/disco/ con nombres sin datos.
      const escrituras = G.pedidos.slice(ghDisco, ghFinDisco).filter(escribe).concat(G.pedidos.slice(ghRotado).filter(escribe));
      const deMain = G.historia('main').map(id => G.commits.get(id).message), deDisco = G.historia('disco');
      // La declaración jurada leída por texto (y el resultado del disco) se publican cifrados en datos/, como lo demás de la
      // rama principal: son esas escrituras de más, y nada de lo mirado.
      const publicados = G.historia('main').filter(id => G.cambios(id).some(r => /^datos\/disco_(ddjj|resultados)\.enc$/.test(r))
        && G.cambios(id).every(r => /^datos\/(disco_(ddjj|resultados)|admin)\.enc$/.test(r))).length;
      control('a la rama principal solo va la escritura de la bóveda; lo mirado, a la rama «disco»',
        !deMain.some(m => /Diagnóstico del disco/.test(m)) && deMain.filter(m => m === 'Llave del disco').length === 1
          && escrituras.filter(p => p.metodo === 'PATCH').every(p => /^\/git\/refs\/heads\/(main|disco)$/.test(p.ruta))
          && escrituras.filter(p => p.ruta === '/git/refs/heads/main').length <= 1 + publicados
          && deDisco.length > 0 && deDisco.every(id => /^Diagnóstico del disco(: borrado)?$/.test(G.commits.get(id).message) && G.cambios(id).every(r => /^datos\/disco\/(\d{6}|indice|archivos|carpetas|listado)\.enc$/.test(r))),
        `main: ${deMain.length} commits · disco: ${deDisco.length} commits · ${[...new Set(escrituras.map(p => p.metodo + ' ' + p.ruta.replace(/\/[0-9a-f]{40}$/, '')))].join(', ')}`);

      // 21. La noche en «Rápido», sobre la carpeta recién elegida: la página se cae con varios archivos abiertos (los
      // procesos se quedan con uno cada uno, sin contestar, y se recarga).
      const ordenRutas = new Intl.Collator('es', { numeric: true, sensitivity: 'base' }).compare;
      await pg.click('[data-disco-modo="muestra"]'); await pg.click('[data-disco-vel="rapido"]');
      const nRapido = (await foto(pg)).procesosRapido;
      await pg.evaluate(() => Object.assign(window, { __demora: 0, __retener: false, __tragados: 0, __tragadas: [], __rutas: [], __mandados: 0 }));
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().hechos >= 30);
      await pg.evaluate(() => { window.__retener = true; });
      await esperar(pg, n => window.__tragados >= n, nRapido);
      const caidaA = await pg.evaluate(() => ({ retenidos: window.__tragadas.slice(), mandados: window.__rutas.slice() }));
      await pg.reload();
      await ingresar(pg, USUARIO, CLAVE2, false);
      await aCargar(pg);
      // 22. «Seguir»: mientras corre, un proceso se cae y los que lo reemplazan no arrancan (se cortó la red: el script
      // del proceso no baja).
      await pg.evaluate(() => Object.assign(window, { __abiertos: 0, __alMandar: {}, __rutas: [], __registros: {}, __mandados: 0, __listos: 0, __caidas: 0 }));
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'trabajando', null, 60000);
      // Con todos los procesos ya arrancados: el que se cae se reemplaza, y el reemplazo no baja.
      await esperar(pg, n => window.__listos >= n, nRapido, 60000);
      CORTAR.worker = true;
      await pg.evaluate(() => { window.__caer = true; });
      await esperar(pg, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado !== 'trabajando' || (window.__caidas >= 1 && f.procesos === n); }, nRapido - 1, 60000).catch(() => {});
      const procesosTrasCorte = (await foto(pg)).procesos;
      CORTAR.worker = false;
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo'; }, null, 150000).catch(() => {});
      f = await foto(pg);
      c = await juntar(pg);
      // Los registros de esta corrida (REG junta los de toda la prueba).
      const regB = c.registros, alMandar = await pg.evaluate(() => Object.assign({}, window.__alMandar));
      if (nRapido >= 2) {
        control('un proceso que no arranca, con otros andando, no para la corrida: sigue con uno menos y termina',
          procesosTrasCorte === nRapido - 1 && f.estado === 'listo' && !f.error && f.hechos === MUESTRA,
          `${procesosTrasCorte} procesos después del corte (eran ${nRapido}) · ${f.hechos} de ${MUESTRA}${f.error ? ' · ' + f.error : ''}`);
        control('lo que estaba abierto cuando se cayó la página se vuelve a probar de a uno, sin otro archivo abierto',
          caidaA.retenidos.length === nRapido && caidaA.retenidos.every(r => alMandar[r] === 0 && regB[r] && regB[r].estado === 'ok'),
          caidaA.retenidos.map(r => `${alMandar[r] == null ? 'sin mandar' : alMandar[r] + ' abiertos al mandarlo'}, ${regB[r] ? regB[r].estado : 'sin registro'}`).join(' · '));
      } else control(`con ${nRapido} proceso en «Rápido» no se puede probar el corte con otros andando ni la caída con varios abiertos`, true);
      // Lo que falta del disco, Despacio: Chrome no entrega nunca el primero (getFile no vuelve, como un disco colgado).
      const listadosAhora = PDFS.concat(['aparte/largo.pdf', 'aparte/trabado.pdf']);
      const enMuestra = new Set(D.elegirMuestra(listadosAhora, MUESTRA));
      const colgada = listadosAhora.filter(r => !enMuestra.has(r)).sort(ordenRutas)[0];
      await pg.click('[data-disco-modo="todo"]'); await pg.click('[data-disco-vel="despacio"]');
      await pg.evaluate(nombre => Object.assign(window, { __colgar: nombre, __colgados: 0, __mandados: 0, __registros: {} }), colgada.split('/').pop());
      const tColgada = Date.now();
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => window.__mandados > 0, null, 60000).catch(() => {});
      await esperar(pg, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && (f.hechos === n || !!f.error); }, listadosAhora.length, 90000).catch(() => {});
      f = await foto(pg);
      c = await juntar(pg);
      control('un archivo que Chrome no entrega nunca no traba la corrida: a los 20 s cuenta como no leído y se vuelve a probar al final',
        (await pg.evaluate(() => window.__colgados)) === 1 && c.registros[colgada] && c.registros[colgada].estado === 'ok' && f.estado === 'listo' && !f.error && f.hechos === listadosAhora.length
          && Date.now() - tColgada >= 20000,
        `${colgada}: ${c.registros[colgada] ? c.registros[colgada].estado : 'sin registro en esta corrida'} · ${f.estado}, ${f.hechos} de ${listadosAhora.length} · ${Math.round((Date.now() - tColgada) / 1000)} s${f.error ? ' · ' + f.error : ''}`);
      if (f.estado !== 'listo') { await pg.click('#btnDiscoPausar').catch(() => {}); await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'listo', null, 30000).catch(() => {}); }

      // 23. La carpeta de los casos fijos, elegida de la otra manera, Todo el disco, Despacio. Al empezar no baja pdf.js
      // tres veces: no arranca y se pausa con el aviso de la red.
      await borrarDiagnostico(pg);
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.mirados === 0 && !f.carpeta; });
      await pg.evaluate(() => { window.__discoCarpetaDePrueba = null; window.showDirectoryPicker = undefined; });
      await abrirMas(pg); await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().alternativa === true);
      const fijosLocal = listarLocal(path.join(dirPdf, 'fijos'), '', []);
      const fijosPdf = fijosLocal.filter(esPdf).sort(ordenRutas);
      await pg.setInputFiles('#discoInput', path.join(dirPdf, 'fijos'));
      await esperar(pg, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.carpeta && f.carpeta.tipo === 'lista' && f.pdfs === n; }, fijosPdf.length, 60000);
      await pg.click('[data-disco-modo="todo"]'); await pg.click('[data-disco-vel="despacio"]');
      await pg.evaluate(() => Object.assign(window, { __registros: {}, __rutas: [], __mandados: 0, __abiertos: 0 }));
      CORTAR.pdf = 3;
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && !!f.error; }, null, 30000).catch(() => {});
      f = await foto(pg);
      control('si el proceso no puede bajar pdf.js, no se cuelga: a la tercera se pausa y nombra la red',
        f.estado === 'listo' && /^No arrancó el proceso que mira los PDF: ¿se cortó internet/.test(f.error) && f.hechos === 0 && CORTAR.pdf === 0,
        `${f.estado} · ${f.hechos} de ${f.total} · ${f.error || 'sin aviso'}`);
      if (f.estado !== 'listo') { await pg.click('#btnDiscoPausar').catch(() => {}); await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'listo', null, 30000).catch(() => {}); }
      CORTAR.pdf = 0;
      // La primera corrida con la carpeta elegida de la otra manera, sin nada mirado bien todavía: los tres primeros PDF no
      // se dejan leer (el antivirus los está revisando). El disco contesta (los demás se leen): no es «Se desconectó».
      await pg.evaluate(l => { window.__ilegibles = l; window.__mandados = 0; document.getElementById('aviso').innerHTML = ''; }, fijosPdf.slice(0, 3));
      await pg.click('#btnDiscoCorrer');
      // Con algo mandado, la corrida ya empezó y el aviso de antes (el de pdf.js) se borró.
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return window.__mandados >= 4 || (window.__mandados > 0 && f.estado === 'listo' && !!f.error); }, null, 60000).catch(() => {});
      f = await foto(pg);
      const mandados9 = await pg.evaluate(() => window.__mandados);
      control('elegida de la otra manera, en la primera corrida, tres archivos ilegibles al empezar no dan «Se desconectó el disco»',
        !f.error && mandados9 >= 4 && f.enEstaVisita && f.carpeta && f.carpeta.tipo === 'lista', `${f.estado} · ${mandados9} mandados · ${f.error || f.mensaje}`);
      await pg.click('#btnDiscoPausar').catch(() => {});
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'listo', null, 60000).catch(() => {});
      // «Seguir»: el primer proceso no baja el worker de pdf.js (el que pdf.js cargaría al abrir el primer PDF), y los tres
      // últimos no se dejan leer del disco.
      const ilegibles = fijosPdf.slice(-3);
      await pg.evaluate(l => { window.__ilegibles = l; }, ilegibles);
      CORTAR.pdfWorker = 1;
      await pg.evaluate(() => { window.__mandados = 0; });
      await pg.click('#btnDiscoCorrer');
      // Con algo mandado, la corrida ya empezó y el aviso de antes se borró.
      await esperar(pg, n => { const f = window.PIERRI_WEB.disco.foto(); return window.__mandados > 0 && f.estado === 'listo' && (f.hechos === n || !!f.error); }, fijosPdf.length - 3, 90000).catch(() => {});
      f = await foto(pg);
      const regFijos = await pg.evaluate(() => window.__registros);
      const fijosOk = MAN.archivos.filter(a => a.archivo.startsWith('fijos/') && a.apertura === 'ok').map(a => a.archivo.slice(6)).filter(r => !ilegibles.includes(r));
      const noOk = fijosOk.filter(r => !regFijos[r] || regFijos[r].estado !== 'ok');
      control('si el worker de pdf.js no baja, el proceso no arranca: los PDF que abren bien no quedan «dañados»',
        CORTAR.pdfWorker === 0 && f.estado === 'listo' && !f.error && f.hechos === fijosPdf.length - 3 && fijosOk.length > 0 && !noOk.length,
        `${f.hechos} de ${f.total} · ${noOk.length} de ${fijosOk.length} que abren bien sin «ok»${noOk.length ? ': ' + noOk.slice(0, 3).map(r => `${r} ${regFijos[r] ? regFijos[r].estado : 'sin registro'}`).join(', ') : ''}${f.error ? ' · ' + f.error : ''}`);
      CORTAR.pdfWorker = 0;
      // «Seguir» otra vez: solo quedan los tres que no se dejan leer. Que no se lea ninguno en esta corrida no es una
      // desconexión: el disco contesta con uno ya mirado bien.
      await pg.evaluate(() => { document.getElementById('aviso').innerHTML = ''; window.__mandados = 0; });
      await pg.click('#btnDiscoCorrer');
      // Termina con los tres probados dos veces (seis mandados), o se para antes con un aviso.
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && (!!f.error || window.__mandados >= 6); }, null, 60000).catch(() => {});
      f = await foto(pg);
      control('elegida de la otra manera, tres archivos que no se dejan leer no dan «Se desconectó el disco»',
        f.estado === 'listo' && !f.error && f.carpeta && f.carpeta.tipo === 'lista' && f.enEstaVisita && f.hechos === fijosPdf.length - 3,
        `${f.estado} · ${f.hechos} de ${f.total} · ${f.error || f.mensaje}`);
      await pg.evaluate(() => { window.__ilegibles = null; });
      // Otro día: elegida de la otra manera, «Seguir» no puede; el recuadro de la otra manera se ve solo.
      await pg.reload();
      await ingresar(pg, USUARIO, CLAVE2, false);
      await aCargar(pg);
      f = await foto(pg);
      control('al volver otro día con la carpeta elegida de la otra manera, se ve el recuadro para elegirla así',
        f.carpeta && f.carpeta.tipo === 'lista' && !f.enEstaVisita && await pg.$eval('#discoAlternativa', e => !e.classList.contains('oculto') && e.offsetHeight > 0)
          && await pg.$eval('#btnDiscoCorrer', b => b.disabled),
        `${f.carpeta && f.carpeta.tipo} · alternativa ${f.alternativa}`);

      // 24. La entrega de SIPO, como viene: en la raíz el kit de descarga (config.ini con una clave, el Excel, los .txt, el
      // .bat) y en EXPEDIENTES\<expediente>\ un PDF por cara de hoja. Se elige primero la carpeta de arriba y después la
      // subcarpeta EXPEDIENTES: las dos dan los mismos expedientes, y lo que no es PDF no se abre nunca.
      const ENT = { porPagina: true, semilla: 1, primero: 800 };
      const pEnt = path.join(dirPdf, 'entrega', 'manifiesto.json');
      let manEnt = fs.existsSync(pEnt) ? JSON.parse(fs.readFileSync(pEnt, 'utf8')) : null;
      if (!manEnt || !manEnt.por_pagina || manEnt.primero !== ENT.primero || manEnt.semilla !== ENT.semilla || !manEnt.archivos.some(a => a.caso === 'RES_CORTA')) {
        fs.rmSync(path.join(dirPdf, 'entrega'), { recursive: true, force: true });
        manEnt = await G8.generar(Object.assign({ salida: path.join(dirPdf, 'entrega') }, ENT));
      }
      const entLocal = listarLocal(path.join(dirPdf, 'entrega'), '', []);
      await pg.evaluate(async () => { try { await (await navigator.storage.getDirectory()).removeEntry('entrega', { recursive: true }); } catch (e) { /* no estaba */ } });
      await copiarAOpfs(pg, entLocal.map(r => ({ src: 'entrega/' + r, dst: r })), 'entrega');
      const entPdf = entLocal.filter(esPdf), nExp = manEnt.archivos.length;
      const kit = Object.keys(G8.KIT);
      const REGENT = {};
      for (const [cual, raizOpfs, prefijo] of [['la carpeta de arriba (E:\\Expedientes)', 'entrega', 'EXPEDIENTES/'], ['la subcarpeta EXPEDIENTES', 'entrega/EXPEDIENTES', '']]) {
        await borrarDiagnostico(pg);
        await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.mirados === 0 && !f.carpeta; });
        await pg.evaluate(r => {
          window.__discoCarpetaDePrueba = async () => { let d = await navigator.storage.getDirectory(); for (const p of r.split('/')) d = await d.getDirectoryHandle(p); return d; };
          Object.assign(window, { __enviados: [], __leidosEnPagina: [], __registros: {}, __rutas: [], __mandados: 0, __ilegibles: null, __abiertos: 0 });
        }, raizOpfs);
        await pg.click('#btnDiscoCarpeta');
        await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.carpeta && f.expedientes != null; }, null, 120000);
        f = await foto(pg);
        const nArch = prefijo ? entLocal.length : entPdf.length;
        control(`la entrega, ${cual}: cada carpeta de páginas es un expediente`, f.expedientes === nExp && f.pdfs === entPdf.length && f.archivos === nArch && f.total === nExp && f.enCarpetas === nExp,
          `${f.expedientes} expedientes (${nExp} en el manifiesto) · ${f.pdfs} PDF · ${f.archivos} archivos`);
        const textoCarpeta = await pg.$eval('#discoCarpeta', e => e.textContent);
        control(`la entrega, ${cual}: el paso 1 dice expedientes, PDF y archivos`, textoCarpeta.includes(`${nExp} expedientes (${entPdf.length.toLocaleString('es-AR')} PDF${prefijo ? `, ${nArch.toLocaleString('es-AR')} archivos` : ''})`), textoCarpeta);
        control(`la entrega, ${cual}: la muestra es de expedientes`, await pg.$eval('[data-disco-modo="muestra"]', b => b.textContent) === 'Muestra rápida (200 expedientes)'
          && /200 expedientes al azar/.test(await pg.$eval('#discoPaso2', e => e.textContent)));
        // La de arriba, «Despacio»; la subcarpeta, «Rápido»: las dos velocidades, medidas en el navegador.
        const vel24 = prefijo ? 'despacio' : 'rapido';
        await pg.click('[data-disco-modo="muestra"]'); await pg.click(`[data-disco-vel="${vel24}"]`);
        const t24 = Date.now();
        await pg.click('#btnDiscoCorrer');
        // Con menos de 200 expedientes, la muestra es el disco entero: el resumen dice «todo el disco».
        await esperar(pg, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.hechos === n && f.resumen && f.resumen.firma === f.firma; }, nExp, 300000);
        const reloj24 = Date.now() - t24;
        f = await foto(pg);
        const c24 = await pg.evaluate(() => ({ registros: window.__registros, rutas: window.__rutas, enviados: window.__enviados, leidos: window.__leidosEnPagina }));
        control(`la entrega, ${cual}: cada expediente se le pasa a un proceso una sola vez, con todos sus archivos`,
          c24.rutas.length === nExp && new Set(c24.rutas).size === nExp && c24.enviados.length === entPdf.length,
          `${c24.rutas.length} expedientes mandados · ${c24.enviados.length} archivos (${entPdf.length} PDF)`);
        control(`la entrega, ${cual}: config.ini, el Excel, los .txt y el .bat no se abren nunca`,
          !c24.enviados.some(n => !/\.pdf$/i.test(n || '')) && !c24.leidos.some(n => kit.includes(n)) && !kit.some(n => c24.enviados.includes(n)),
          `a los procesos: ${c24.enviados.filter(n => !/\.pdf$/i.test(n || '')).join(', ') || 'solo PDF'} · leídos en la página: ${c24.leidos.filter(n => kit.includes(n)).join(', ') || 'ninguno del kit'}`);
        const difs24 = [];
        for (const a of manEnt.archivos) {
          const ruta = prefijo ? a.archivo : a.archivo.replace(/^EXPEDIENTES\//, '');
          const reg = c24.registros[ruta];
          if (!reg) { difs24.push(`${ruta}: sin registro`); continue; }
          REGENT[cual] = REGENT[cual] || {};
          REGENT[cual][a.archivo.split('/').pop()] = reg;
          for (const d of comparar(reg, Object.assign({}, a, { archivo: ruta }), { hash, bytes: null, listado: null, planilla: PLANCMP, ppp: manEnt.ppp || 40 })) difs24.push(`${a.caso} (${ruta}): ${d}`);
        }
        control(`la entrega, ${cual}: cada expediente coincide con el manifiesto (la resolución entre archivos, las caras, los dorsos en blanco)`, !difs24.length,
          difs24.slice(0, 6).join(' | '));
        // Lo que tardó cada archivo en el navegador (con los procesos de «Rápido»): sale en la salida de la prueba, para el diseño (§5.5).
        const regs24 = Object.values(c24.registros).filter(r => r.estado === 'ok' && r.ms && r.ms.total);
        const ms24 = regs24.reduce((t, r) => t + r.ms.total, 0), ar24 = regs24.reduce((t, r) => t + (r.archivos || 1), 0);
        const proc24 = vel24 === 'rapido' ? (await foto(pg)).procesosRapido : 1;
        console.log(`      (medido en Chromium, ${cual}, «${vel24 === 'rapido' ? 'Rápido' : 'Despacio'}», ${proc24} ${proc24 === 1 ? 'proceso' : 'procesos'}: ${ar24} archivos en ${regs24.length} expedientes · `
          + `${(ms24 / Math.max(1, ar24)).toFixed(1)} ms por archivo en cada proceso · ${(reloj24 / Math.max(1, ar24)).toFixed(1)} ms por archivo de reloj, con el listado y el resumen)`);
        const linea24 = await textoEstado(pg);
        control(`la entrega, ${cual}: la línea dice expedientes y páginas`, new RegExp(`^${nExp} de ${nExp} de la muestra rápida · [\\d.]+ páginas · completo$`).test(linea24)
          && (await pg.$eval('#discoRot', e => e.textContent)) === 'Expedientes mirados de la muestra rápida', linea24);
        const T24 = f.resumen.texto || '';
        control(`la entrega, ${cual}: el resumen pasa el control y dice cómo viene la entrega`,
          f.resumen.ok && D.controlResumen(T24).ok && T24.includes(`todo el disco: ${nExp} expedientes (${entPdf.length.toLocaleString('es-AR')} archivos PDF)`)
            && /Mirado: 100 % del disco/.test(await pg.$eval('#discoPaso3', e => e.textContent))
            && f.problemas === 1 && /un archivo no se pudo abrir/.test(f.listaProblemas[0].que)
            && /en carpeta de páginas: \d+/.test(T24) && /Caras, por el nombre del archivo: frentes [\d.]+ · dorsos [\d.]+/.test(T24) && /dorsos [\d.]+ \(en blanco probables: [\d.]+/.test(T24)
            && (prefijo ? /otros: [^\n]*ini 1/.test(T24) : !/ ini \d/.test(T24.split('\n3. ')[0])),
          (T24.match(/- Expedientes:[^\n]*/) || [''])[0] + ' · ' + (T24.match(/- Caras miradas[^\n]*/) || [''])[0]);
      }
      // 24b. Revisar a ojo con la entrega (carpetas de páginas, sin la planilla para estos expedientes): «Ver la página» da la
      // página que marcó el texto, en el archivo que le toca según el orden de las caras, también en la carpeta con un archivo
      // dañado (ahí se cuentan las páginas de cada archivo); y lo mismo después de recargar, con la carpeta guardada.
      await abrirOjo(pg);
      const ojoEnt = await pg.evaluate(() => window.PIERRI_WEB.disco.revision());
      const porExp = new Map(manEnt.archivos.map(a => [a.archivo.split('/').pop(), a]));
      const casosEnt = ojoEnt.casos.filter(c => c.tipo === 'pagina');
      const revisarEnt = async (lista, cual) => {
        const malos = [];
        for (const c of lista) {
          const m = porExp.get(c.rutas[0].split('/').pop()) || {};
          const marca = c.g === 'D' || c.g === 'L' ? DJ : RES;
          const tx = [];
          for (let n = c.desde; n <= c.hasta; n++) tx.push(await textoDePagina(pg, c.id, n));
          const esperado = c.g === 'D' || c.g === 'L' ? m.ddjj && m.ddjj.pagina === c.desde + 1 : m.resolucion && m.resolucion.desde === c.desde + 1;
          if (!esperado || !marca.test(tx.map(t => t.texto).join(' ')) || !tx.every(t => /\.pdf$/i.test(t.nombre) && t.enArchivo <= t.paginasArchivo)) malos.push(`${c.g} ${m.caso} ${c.desde + 1}: ${tx.map(t => t.nombre + '#' + t.enArchivo).join(',')}`);
        }
        control(`revisar a ojo, la entrega ${cual}: la página que se ve es la que marcó el texto, en el archivo de esa cara`, lista.length >= 5 && !malos.length,
          `${lista.length} casos (${[...new Set(lista.map(c => c.g))].join(', ')})${malos.length ? ' · ' + malos.slice(0, 3).join(' | ') : ''}`);
      };
      const dan = casosEnt.find(c => c.g === 'D' && /DANADA/.test((porExp.get(c.rutas[0].split('/').pop()) || {}).caso || ''));
      control('revisar a ojo, la entrega: en la muestra hay casos en carpetas de páginas, también en la del archivo dañado', casosEnt.length >= 10 && !!dan && ojoEnt.casos.every(c => c.rutas.length === 1),
        `${casosEnt.length} casos de página`);
      await revisarEnt(casosEnt, 'en esta visita');
      if (dan) {
        await pg.click(selOjo(dan.id) + ' [data-ojo-ver]');
        await esperarHoja(pg, dan.desde + 1);
        const h = await hojaOjo(pg);
        control('revisar a ojo, la entrega: en pantalla, la declaración de la carpeta con un archivo dañado', h && /\.pdf$/.test(h.archivo) && h.enArchivo === 1
          && /^Archivo /.test(await pg.$eval('#ojoArch', e => e.textContent)), h && h.archivo);
        if (o.capturas) await pg.locator(selOjo(dan.id)).screenshot({ path: path.join(o.capturas, 'ojo_caso_carpeta_claro_ancho.png') });
      }
      await pg.reload();
      await ingresar(pg, USUARIO, CLAVE2, false);
      await aCargar(pg);
      await abrirOjo(pg);
      const ojoEnt2 = await pg.evaluate(() => window.PIERRI_WEB.disco.revision());
      control('revisar a ojo, la entrega: al recargar, la misma muestra', JSON.stringify(ojoEnt2.casos.map(c => c.id)) === JSON.stringify(ojoEnt.casos.map(c => c.id)));
      await revisarEnt(casosEnt.filter((c, i) => c === dan || i % 3 === 0), 'con la carpeta guardada (después de recargar)');

      const [r1, r2] = Object.values(REGENT);
      const quitar = r => { const x = Object.assign({}, r); for (const k of ['ruta', 'ms', 'procesos', 'nombre']) delete x[k]; return JSON.stringify(x); };
      const distintas24 = r1 && r2 ? Object.keys(r1).filter(k => !r2[k] || quitar(r1[k]) !== quitar(r2[k])) : ['sin registros'];
      control('la entrega: elegir E:\\Expedientes o E:\\Expedientes\\EXPEDIENTES da el mismo diagnóstico de cada expediente', !distintas24.length, distintas24.slice(0, 4).join(', '));

      // 25. En el sistema: dos computadoras (dos contextos del navegador, cada uno con su IndexedDB y su carpeta) contra el
      // mismo GitHub falso. A (esta pestaña) mira la muestra rápida: mientras mira se guarda cada tanto; a mitad de camino
      // GitHub se cae (queda pendiente, el panel lo dice y mirar no se frena) y vuelve (sube solo); con GitHub lento, mirar
      // tampoco se frena. A contesta casos de la revisión (varios seguidos son un solo guardado) y arma el resumen. B abre
      // sin haber mirado nada y ve las mismas cifras, la misma muestra, las mismas respuestas y el mismo resumen; sin el
      // disco, lo dice. Lo subido está cifrado. Las dos miran y contestan a la vez y nada se pierde. Borrar solo en B lo
      // vuelve a traer; borrar en el sistema desde A lo borra también en B.
      const cap = nombre => (o.capturas ? path.join(o.capturas, nombre) : null);
      const sis = pg => pg.evaluate(() => window.PIERRI_WEB.disco.foto().sistema);
      const lineaSis = pg => pg.$eval('#discoSistema', e => (e.classList.contains('oculto') ? '' : e.textContent.trim()));
      const sisAlDia = (pg, ms) => esperar(pg, () => { const s = window.PIERRI_WEB.disco.foto().sistema; return s.estado === 'listo' && !s.expedientes && !s.respuestas && !s.otros.length && !!s.ok; }, null, ms || 90000);
      await pg.evaluate(() => Object.assign(window, { __tragar: null, __retener: false, __demora: 0, __ilegibles: null, __desconectado: false, __desconectarTras: null, __colgar: null, __caer: false, __registros: {}, __rutas: [], __mandados: 0 }));
      await pg.evaluate(() => { document.getElementById('discoOjo').open = false; });
      await borrarDiagnostico(pg);
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.mirados === 0 && !f.carpeta; });
      const SIS_A = DISCO.filter(x => !x.dst.startsWith('aparte/'));
      await pg.evaluate(async () => { try { await (await navigator.storage.getDirectory()).removeEntry('sis', { recursive: true }); } catch (e) { /* no estaba */ } });
      await copiarAOpfs(pg, SIS_A, 'sis');
      await pg.evaluate(() => { window.__discoCarpetaDePrueba = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('sis'); });
      await abrirMas(pg); await pg.click('#btnDiscoCarpeta');
      await esperar(pg, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.archivos === n; }, SIS_A.length);
      await pg.click('[data-disco-modo="muestra"]'); await pg.click('[data-disco-vel="despacio"]');
      await pg.evaluate(() => { window.__demora = 30; });
      const commits0 = G.historia('disco').length;
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.hechos >= 45 && !!f.sistema.ok && f.sistema.estado === 'listo'; }, null, 120000);
      f = await foto(pg);
      control('sistema: mientras mira, lo mirado se guarda en el sistema cada tanto (cada 40 en la prueba), sin esperar al final',
        f.estado === 'trabajando' && G.historia('disco').length > commits0 && f.sistema.expedientes < 45, `${f.hechos} mirados · ${f.sistema.expedientes} sin guardar · ${G.historia('disco').length - commits0} commits`);
      // GitHub se cae: lo que se mira queda pendiente, el panel lo dice y mirar sigue.
      G.caido = true;
      const hCaido = (await foto(pg)).hechos;
      await esperar(pg, h => { const f = window.PIERRI_WEB.disco.foto(); return f.sistema.estado === 'error' && f.hechos >= h + 45; }, hCaido, 120000);
      f = await foto(pg);
      const lineaCaido = await lineaSis(pg);
      control('sistema: con GitHub caído, mirar sigue y lo mirado queda pendiente; el panel lo dice en una línea',
        f.estado === 'trabajando' && f.hechos >= hCaido + 45 && f.sistema.expedientes >= 40 && /^Sin guardar en el sistema: [\d.]+ expedientes, se reintenta solo\.$/.test(lineaCaido)
          && await pg.$eval('#discoSistema', e => e.classList.contains('ds-mal')),
        `${f.hechos} mirados · «${lineaCaido}»`);
      if (o.capturas) {
        for (const tema of ['claro', 'oscuro']) {
          await pg.evaluate(t => document.documentElement.setAttribute('data-tema', t), tema);
          await pg.locator('#cajaDisco .disco-avance').screenshot({ path: cap(`sistema_sin_guardar_${tema}_ancho.png`) });
        }
        await pg.evaluate(() => document.documentElement.setAttribute('data-tema', 'claro'));
      }
      // Vuelve GitHub: lo pendiente sube solo (el reintento), sin tocar nada.
      G.caido = false;
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.sistema.estado === 'listo' && f.sistema.expedientes < 40; }, null, 60000);
      f = await foto(pg);
      control('sistema: cuando GitHub vuelve, lo pendiente sube solo', f.sistema.estado === 'listo' && f.sistema.expedientes < 40 && /^Guardado en el sistema hace un momento/.test(await lineaSis(pg)),
        `${f.sistema.expedientes} sin guardar · «${await lineaSis(pg)}» · ${G.cortados || 0} pedidos cortados mientras estuvo caído`);
      // GitHub lento: mientras sube, mirar sigue.
      G.lento = 1500;
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().sistema.estado === 'subiendo', null, 120000);
      const hSube = (await foto(pg)).hechos;
      await pg.waitForTimeout(4000);
      const fSube = await foto(pg);
      control('sistema: con GitHub lento, mirar no espera a la subida', fSube.sistema.estado === 'subiendo' && fSube.hechos >= hSube + 5, `${fSube.hechos - hSube} mirados en 4 s mientras subía`);
      G.lento = 0;
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.hechos === f.total && f.resumen && f.resumen.modo === 'muestra'; }, null, 300000);
      await sisAlDia(pg);
      // La revisión: seis respuestas seguidas no son seis guardados (la espera corta las junta; como mucho se cruza el
      // guardado de cada tanto); después, el resumen con el recuento.
      await abrirOjo(pg);
      const ojoA = await pg.evaluate(() => window.PIERRI_WEB.disco.revision());
      const casosA = ojoA.casos.filter(c => c.tipo === 'pagina' && c.g !== 'H').slice(0, 6);
      const cResp = G.historia('disco').length;
      for (const [i, c] of casosA.entries()) await pg.evaluate(([id, r]) => window.PIERRI_WEB.disco.responder(id, { r }), [c.id, ['si', 'no', 'nose'][i % 3]]);
      await sisAlDia(pg);
      control('sistema: seis respuestas seguidas de la revisión no son seis guardados (uno, o dos si se cruza el de cada tanto)', casosA.length === 6 && G.historia('disco').length - cResp >= 1 && G.historia('disco').length - cResp <= 2,
        `${G.historia('disco').length - cResp} commits`);
      await pg.evaluate(() => { document.getElementById('discoOjo').open = false; });
      await pg.click('#btnDiscoResumen');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.resumen && f.resumen.firma === f.firma && /\n14\. Revisión a ojo/.test(f.resumen.texto || ''); }, null, 120000);
      await sisAlDia(pg);
      const fA = await foto(pg), revA = await pg.evaluate(() => window.PIERRI_WEB.disco.revision()), lineaA = await textoEstado(pg);
      if (o.capturas) {
        for (const [ancho, alto] of [[1360, 950], [390, 900]]) {
          await pg.setViewportSize({ width: ancho, height: alto });
          for (const tema of ['claro', 'oscuro']) {
            await pg.evaluate(t => document.documentElement.setAttribute('data-tema', t), tema);
            await pg.waitForTimeout(100);
            await pg.locator('#cajaDisco .disco-avance').screenshot({ path: cap(`sistema_guardado_${tema}_${ancho === 390 ? '390' : 'ancho'}.png`) });
          }
        }
        await pg.evaluate(() => document.documentElement.setAttribute('data-tema', 'claro'));
        await pg.setViewportSize({ width: 1360, height: 950 });
      }

      // B: otra computadora, sin nada mirado. Entra, carga el permiso de GitHub de esa computadora y abre la caja.
      const ctxB = await nav.newContext({ viewport: { width: 1360, height: 950 }, colorScheme: 'light' });
      ctxB.on('request', q => { if (anotarRed && /^https?:/.test(q.url())) { const u = new URL(q.url()); red.push({ host: u.host, ruta: u.pathname, metodo: q.method() }); } });
      await ctxB.route('**/*', r => r.abort());
      await ctxB.route(BASE + '**', rutaSitio);
      await ctxB.route('https://api.github.com/**', G.ruta);
      await ctxB.addInitScript(ganchos);
      const pgB = await ctxB.newPage(); vigilar(pgB, 'computadora B');
      try {
        await ingresar(pgB, USUARIO, CLAVE2);
        await pgB.evaluate(() => window.PIERRI_WEB.api('/api/web/token', { method: 'POST', body: JSON.stringify({ token: 'token-falso-de-prueba' }) }));
        await aCargar(pgB);
        await esperar(pgB, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.mirados === n && f.sistema.estado === 'listo'; }, fA.mirados, 120000);
        const fB = await foto(pgB);
        const cifras = x => JSON.stringify({ mirados: x.mirados, hechos: x.hechos, total: x.total, paginas: x.paginas, problemas: x.problemas, lista: x.listaProblemas, expedientes: x.expedientes,
          archivos: x.archivos, pdfs: x.pdfs, modo: x.modo, firma: x.firma, revisadas: x.revisadas, msArchivo: x.msArchivo, alAzar: x.alAzar, carpeta: x.carpeta, listado: x.listado });
        control('sistema: B, sin haber mirado nada, ve las mismas cifras que A', cifras(fB) === cifras(fA) && (await textoEstado(pgB)) === lineaA,
          `A ${fA.mirados} mirados, ${fA.paginas} páginas · B ${fB.mirados}, ${fB.paginas} · «${await textoEstado(pgB)}»`);
        const revB = await pgB.evaluate(() => window.PIERRI_WEB.disco.revision());
        control('sistema: B ve la misma muestra de la revisión y las mismas respuestas', JSON.stringify(revB.casos.map(c => [c.id, c.respuesta])) === JSON.stringify(revA.casos.map(c => [c.id, c.respuesta])) && revB.respuestas === 6,
          `${revB.casos.length} casos, ${revB.respuestas} respuestas`);
        control('sistema: B ve el mismo resumen (texto idéntico) y no está «de antes»', fB.resumen && fA.resumen && fB.resumen.texto === fA.resumen.texto && fB.resumen.firma === fB.firma
          && (await pgB.$eval('#discoResumenTexto', e => e.textContent)) === fA.resumen.texto && !(await pgB.$('#discoResumenViejo')));
        await pgB.click('#btnDiscoResumen');
        await esperar(pgB, en => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.resumen && f.resumen.en !== en; }, fB.resumen.en, 120000);
        const reB = (await foto(pgB)).resumen;
        control('sistema: armado de nuevo en B (sin el disco), el resumen sale con el mismo texto', reB.ok && reB.texto === fA.resumen.texto,
          reB.ok ? (reB.texto.split('\n').find((l, i) => l !== fA.resumen.texto.split('\n')[i]) || 'igual') : JSON.stringify(reB.problemas));
        const verB = await pgB.evaluate(id => window.PIERRI_WEB.disco.pagina(id, 0).then(() => 'la leyó', e => e.message), revB.casos[0].id);
        control('sistema: B sin el disco lo dice: el paso 1, «Seguir» apagado y «Ver la página» con el aviso',
          fB.sinDiscoAca && /el disco está en otra computadora/.test(await pgB.$eval('#discoCarpeta', e => e.textContent)) && await pgB.$eval('#btnDiscoCorrer', b => b.disabled)
            && /^El disco está enchufado en otra computadora: acá se ve lo guardado en el sistema\. Para ver la página, enchufalo en esta/.test(verB),
          verB);
        if (o.capturas) await pgB.locator('#cajaDisco').screenshot({ path: cap('sistema_computadora_B_claro_ancho.png') });

        // Lo subido: cifrado. Ni un expediente, ni una ruta, ni un nombre de archivo en los cuerpos ni en los nombres.
        const exps = new Set(MAN.archivos.map(a => a.expediente).filter(Boolean).concat(manEnt.archivos.map(a => a.expediente).filter(Boolean)));
        const subidos = new Map(), nombres = new Set(), mensajes = new Set();
        for (const id of G.historia('disco')) {
          mensajes.add(G.commits.get(id).message);
          for (const [r, b] of G.trees.get(G.commits.get(id).tree)) { nombres.add(r); subidos.set(b, G.blobs.get(b).toString('utf8')); }
        }
        const legibles = [...subidos.values()].filter(t => {
          let j = null; try { j = JSON.parse(t); } catch (e) { return true; }
          if (!j || JSON.stringify(Object.keys(j).sort()) !== '["datos","iv","v"]') return true;
          return /\.pdf|EXPEDIENTES|"ruta"|documento|fijos\//i.test(t) || [...exps].some(e => t.includes(e) || t.includes(e.replace(/-/g, '')));
        });
        control('sistema: lo subido está cifrado (sobres con iv y datos), sin un expediente, una ruta ni un nombre de archivo, tampoco en los nombres ni en los commits',
          subidos.size > 5 && !legibles.length && [...nombres].every(r => /^datos\/disco\/(\d{6}|indice|archivos|carpetas|listado)\.enc$/.test(r))
            && [...mensajes].every(m => /^Diagnóstico del disco(: borrado)?$/.test(m)),
          `${subidos.size} archivos subidos · ${legibles.length} legibles · nombres ${[...nombres].map(r => r.replace(/\d{6}/, 'NNNNNN')).filter((x, i, a) => a.indexOf(x) === i).join(', ')}`);

        // Las dos miran a la vez (B con su copia del mismo disco) y contestan a la vez: nada se pierde.
        await pgB.evaluate(async () => { try { await (await navigator.storage.getDirectory()).removeEntry('sis', { recursive: true }); } catch (e) { /* no estaba */ } });
        await copiarAOpfs(pgB, SIS_A, 'sis');
        await pgB.evaluate(() => { window.__discoCarpetaDePrueba = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('sis'); });
        await pgB.click('#btnDiscoCarpeta');
        await esperar(pgB, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.archivos === n && !f.sinDiscoAca; }, SIS_A.length);
        G.lento = 300; G.rechazos = 0;
        for (const p of [pg, pgB]) { await p.click('[data-disco-modo="todo"]'); await p.click('[data-disco-vel="despacio"]'); await p.evaluate(() => { window.__demora = 20; }); }
        await Promise.all([pg.click('#btnDiscoCorrer'), pgB.click('#btnDiscoCorrer')]);
        const todos = (await foto(pg)).expedientes;
        for (const p of [pg, pgB]) await esperar(p, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.hechos === n; }, todos, 300000);
        // Contestan a la vez casos distintos.
        const casosAB = revA.casos.filter(c => !c.respuesta && c.g !== 'H').slice(0, 2);
        await Promise.all([pg.evaluate(id => window.PIERRI_WEB.disco.responder(id, { r: 'si' }), casosAB[0].id), pgB.evaluate(id => window.PIERRI_WEB.disco.responder(id, { r: 'no' }), casosAB[1].id)]);
        for (let i = 0; i < 3; i++) for (const p of [pg, pgB]) { await sisAlDia(p, 120000); await p.evaluate(() => window.PIERRI_WEB.disco.sincronizar()); }
        G.lento = 0;
        const [fA2, fB2] = [await foto(pg), await foto(pgB)];
        const [rA2, rB2] = [await pg.evaluate(() => window.PIERRI_WEB.disco.revision()), await pgB.evaluate(() => window.PIERRI_WEB.disco.revision())];
        const respuestas = r => JSON.stringify(r.casos.filter(c => c.respuesta).map(c => [c.id, c.respuesta.r]));
        control('sistema: las dos mirando y contestando a la vez, nada se pierde (las dos terminan con todo y con las ocho respuestas)',
          fA2.mirados === todos && fB2.mirados === todos && cifras(fA2) === cifras(fB2) && rA2.respuestas === 8 && respuestas(rA2) === respuestas(rB2),
          `A ${fA2.mirados}, B ${fB2.mirados} de ${todos} · respuestas A ${rA2.respuestas}, B ${rB2.respuestas} · ${G.rechazos} veces GitHub rechazó un guardado por otro en el medio`);
        control('sistema: hubo guardados cruzados (GitHub rechazó uno porque el otro guardó en el medio) y se volvieron a armar', G.rechazos >= 1, `${G.rechazos} rechazos`);
        // Con muchas partes, una computadora que tiene todo (sin corrida) las vuelve a armar y borra las viejas; las dos siguen igual.
        await pg.evaluate(() => window.PIERRI_WEB.disco.sincronizar()); await pgB.evaluate(() => window.PIERRI_WEB.disco.sincronizar());
        const juntadas = G.historia('disco').filter(id => G.commits.get(id).message === 'Diagnóstico del disco' && G.cambios(id).some(r => /\/\d{6}\.enc$/.test(r) && !G.trees.get(G.commits.get(id).tree).has(r)));
        const partesHoy = [...G.arbolDe('disco').keys()].filter(r => /\/\d{6}\.enc$/.test(r)).length;
        const [fA2b, fB2b] = [await foto(pg), await foto(pgB)];
        control('sistema: con muchas partes, se vuelven a armar (y se borran las viejas) sin perder nada', juntadas.length >= 1 && partesHoy < 6 && cifras(fA2b) === cifras(fA2) && cifras(fB2b) === cifras(fA2),
          `${juntadas.length} veces · hoy ${partesHoy} partes`);

        // Borrar: la pregunta, en claro y oscuro, ancha y a 390 px.
        await abrirMas(pgB); await pgB.click('#btnDiscoBorrar');
        control('borrar: la pregunta ofrece «Solo en esta computadora» y «En esta computadora y en el sistema»',
          await pgB.$eval('#discoBorrarCaja', e => !e.classList.contains('oculto') && /Solo en esta computadora/.test(e.textContent) && /En esta computadora y en el sistema/.test(e.textContent) && /se vuelve a traer/.test(e.textContent)));
        if (o.capturas) {
          for (const [ancho, alto] of [[1360, 950], [390, 900]]) {
            await pgB.setViewportSize({ width: ancho, height: alto });
            for (const tema of ['claro', 'oscuro']) {
              await pgB.evaluate(t => document.documentElement.setAttribute('data-tema', t), tema);
              await pgB.waitForTimeout(100);
              await pgB.locator('#discoMas').screenshot({ path: cap(`borrar_${tema}_${ancho === 390 ? '390' : 'ancho'}.png`) });
            }
          }
          await pgB.evaluate(() => document.documentElement.setAttribute('data-tema', 'claro'));
          await pgB.setViewportSize({ width: 1360, height: 950 });
        }
        // Solo en B: lo guardado en el sistema queda y vuelve.
        const arbolAntes = JSON.stringify([...G.arbolDe('disco').keys()]);
        await pgB.click('#btnDiscoBorrarAca');
        await esperar(pgB, () => /^Se borró el diagnóstico de esta computadora\./.test(window.PIERRI_WEB.disco.foto().mensaje), null, 60000);
        const traidoDeNuevo = await pgB.evaluate(() => window.__registrosCorrida);   // ningún proceso miró nada: vino del sistema
        await esperar(pgB, n => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.mirados === n && f.sistema.estado === 'listo'; }, todos, 120000);
        const fB3 = await foto(pgB);
        control('borrar solo en esta computadora: en el sistema no se toca nada y se vuelve a traer', JSON.stringify([...G.arbolDe('disco').keys()]) === arbolAntes && cifras(fB3).replace(/"carpeta":[^}]*}/, '') === cifras(fA2).replace(/"carpeta":[^}]*}/, '')
          && /Lo guardado en el sistema se vuelve a traer/.test(fB3.mensaje) && (await pgB.evaluate(() => window.__registrosCorrida)) === traidoDeNuevo && fB3.sinDiscoAca, fB3.mensaje);
        // En el sistema, desde A: B lo borra cuando vuelve a abrir.
        await borrarDiagnostico(pg);
        await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.mirados === 0 && !f.carpeta; });
        await pgB.evaluate(() => window.PIERRI_WEB.disco.sincronizar());
        await esperar(pgB, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.mirados === 0; }, null, 60000);
        const fB4 = await foto(pgB);
        control('borrar en el sistema desde A: B lo borra también al volver a abrir, y lo dice', fB4.mirados === 0 && !fB4.carpeta && /desde otra computadora: también se borró de esta/.test(fB4.mensaje)
          && JSON.stringify([...G.arbolDe('disco').keys()]) === '["datos/disco/indice.enc"]', fB4.mensaje);
      } finally { await ctxB.close().catch(() => {}); }
    } catch (e) {
      control('la prueba terminó sin excepciones', false, e.stack || String(e));
      if (o.capturas) { try { fs.mkdirSync(o.capturas, { recursive: true }); await pg.screenshot({ path: path.join(o.capturas, 'falla.png'), fullPage: true }); } catch (x) { /* sin captura */ } }
    }
    anotarRed = false;
    if (pg2) await pg2.close().catch(() => {});

    // 19. El kit, abierto suelto (sin la web): la caja no aparece. En otro contexto, porque la ruta que corta todo corta
    // también las direcciones file://; acá se corta solo lo que va a internet.
    try {
      const ctxKit = await nav.newContext({ viewport: { width: 1360, height: 950 } });
      await ctxKit.route(/^https?:\/\//, r => r.abort());
      const pk = await ctxKit.newPage();
      const erroresKit = [];
      pk.on('pageerror', e => erroresKit.push(e.message));
      await pk.goto('file://' + path.join(R, 'tablero_pierri.html').replace(/\\/g, '/'));
      await pk.waitForSelector('#cajaDisco', { state: 'attached' });
      await pk.waitForTimeout(500);
      control('en el kit (el Tablero abierto suelto) la caja no aparece', await pk.$eval('#cajaDisco', e => e.classList.contains('oculto') && e.offsetHeight === 0) && await pk.evaluate(() => !window.PIERRI_WEB && !window.PierriDisco),
        erroresKit.length ? 'errores del kit: ' + erroresKit.join(' | ') : '');
      await ctxKit.close();
    } catch (e) { control('el kit abre', false, e.message); }

    // 20. La red: nada a la IA, y fuera del sitio solo GitHub (y las letras de Google Fonts, que el Tablero pide siempre y
    // la CSP permite; acá se cortan).
    const hosts = {};
    for (const q of red) hosts[q.host] = (hosts[q.host] || 0) + 1;
    control('ningún pedido a api.anthropic.com', !hosts['api.anthropic.com'], JSON.stringify(hosts));
    const otros = Object.keys(hosts).filter(h => ![new URL(BASE).host, 'api.github.com', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(h));
    control('fuera del sitio, solo GitHub (y las letras)', !otros.length, otros.join(', '));
    control('sin errores de JavaScript', !errores.length, errores.slice(0, 8).join(' | '));

    const mal = resultados.filter(r => !r.ok);
    console.log(`\n${resultados.length - mal.length} de ${resultados.length} controles bien · Chromium ${nav.version()} · ${Math.round((Date.now() - t0) / 1000)} s`);
    if (mal.length) console.log('Fallaron:\n  ' + mal.map(r => r.nombre).join('\n  '));
    await nav.close();
    return mal.length ? 1 : 0;
  } finally {
    for (const d of temporales) fs.rmSync(d, { recursive: true, force: true });
  }
}

if (require.main === module) {
  // Un tope para que una espera trabada no deje la prueba colgada.
  const tope = setTimeout(() => { console.error('La prueba pasó los 20 minutos: se corta.'); process.exit(1); }, 20 * 60 * 1000);
  tope.unref();
  main().then(c => process.exit(c)).catch(e => { console.error('No se pudo probar: ' + (e && e.stack || e)); process.exit(1); });
}
// Para otras pruebas en Chromium (pruebas/prueba_documentos_panel.js): el GitHub falso, los ganchos y el vistazo a IndexedDB.
module.exports = { githubFalso, ganchos, mirarIndexedDB, cargarPlaywright, listarLocal };
