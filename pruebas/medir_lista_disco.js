#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — medición de la página con el disco entero
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/medir_lista_disco.js — mide en Chromium, con el sitio que arma armar_web.js y un GitHub falso, cuánto se traba la
 * página del administrador en la computadora del disco: con lo mirado de un disco entero (35.007 expedientes por defecto),
 * una planilla del mismo tamaño y la pasada de los documentos andando, mientras se recorre la lista de Expedientes y se
 * abre una ficha. Todo es inventado: 120 expedientes de pruebas/generar_expedientes.js se miran de verdad y el resto son
 * copias de sus registros con otro número de expediente, cifradas con la llave del disco de esta prueba y puestas en la
 * IndexedDB, como si se hubieran mirado.
 *
 * Mide las tareas largas del hilo principal (PerformanceObserver «longtask»: más de 50 ms sin que la página responda) en
 * cada paso, cuánto tarda cada clic en dibujar, si la lista tiene los íconos de lo que tiene cada expediente y los siete
 * requisitos de cada fila, cuánto tarda el filtro «Requisitos» con los 35.007 (la primera vez, con «calculando…», y las
 * siguientes) y cuánto un filtro rápido por requisito (los botones del encabezado de la lista: uno, dos combinados, otro
 * toque y sacarlos; y, al final, recién ingresado, la primera vez), y (con --perfil) las funciones que más tiempo llevan,
 * con el perfilador de Chromium.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/medir_lista_disco.js [--cantidad 35007] [--reales 120] [--pdf <carpeta>] [--sitio <carpeta>] [--perfil] [--v6] [--ver]
 * --v6: las copias quedan como miradas con disco-6 (las que esas reglas dejan valer), como el disco antes de «Seguir».
 * Necesita Playwright con su Chromium, instalado aparte (ver pruebas/prueba_panel_disco.js).
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const XLSX = require('xlsx');
const G8 = require('./generar_expedientes.js');
const { githubFalso, ganchos, cargarPlaywright, listarLocal } = require('./prueba_panel_disco.js');

const R = path.resolve(__dirname, '..');
const USUARIO = 'admin', CLAVE = 'clave-de-prueba-1';
const GEN = { cantidad: 120, semilla: 1, primero: 900, porPagina: true, documentos: true };

function opciones() {
  const a = process.argv.slice(2), o = { cantidad: 35007 };
  for (let k = 0; k < a.length; k++) {
    const c = a[k].replace(/^--/, '');
    if (['sitio', 'pdf'].includes(c)) o[c] = path.resolve(a[++k]);
    else if (c === 'cantidad') o.cantidad = Number(a[++k]);
    else if (c === 'reales') GEN.cantidad = Number(a[++k]);
    else o[c] = true;
  }
  return o;
}
/** Antes que el sitio: las tareas largas, y las llaves del disco de esta prueba (no extraíbles: solo se usan para cifrar las copias). */
function medicion() {
  window.__lt = [];
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* sin longtask */ }
  const dk = SubtleCrypto.prototype.deriveKey;
  SubtleCrypto.prototype.deriveKey = async function (alg, base, der, ext, usos) {
    const k = await dk.call(this, alg, base, der, ext, usos);
    try { const info = new TextDecoder().decode(alg.info); const m = info.match(/^relevamiento-pierri:disco:(datos|claves)$/); if (m) (window.__llavesDisco = window.__llavesDisco || {})[m[1]] = k; } catch (e) { /* otra */ }
    return k;
  };
  Object.assign(window, { __docsDemora: 0 });
  const W = window.Worker;
  window.Worker = class extends W {
    postMessage(m, t) {
      if (m && m.de === 'pagina' && m.tipo === 'documentos' && window.__docsDemora) { setTimeout(() => super.postMessage(m, t), window.__docsDemora); return undefined; }
      return super.postMessage(m, t);
    }
  };
}
/** En la página: copia los registros mirados (y sus documentos) hasta llegar a n expedientes, cifrados como los guarda el sitio. */
async function copiar({ n, desde, v6 }) {
  const L = window.__llavesDisco, te = new TextEncoder(), td = new TextDecoder();
  const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
  const abrir = (nombre, v) => new Promise((ok, mal) => { const q = indexedDB.open(nombre, v); q.onsuccess = () => ok(q.result); q.onerror = () => mal(q.error); });
  const todo = (db, st) => new Promise((ok, mal) => { const t = db.transaction(st, 'readonly'), k = t.objectStore(st).getAllKeys(), v = t.objectStore(st).getAll(); t.oncomplete = () => ok([k.result, v.result]); t.onerror = () => mal(t.error); });
  const abre = async (al, k, s) => JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.iv, additionalData: te.encode(al + '/' + k) }, L.datos, s.datos)));
  const sella = async (al, k, v) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, datos: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(al + '/' + k) }, L.datos, te.encode(JSON.stringify(v)))) }; };
  const clave = async ruta => hex(await crypto.subtle.sign('HMAC', L.claves, te.encode(ruta)));
  const db = await abrir('pierri_disco', 2), dbd = await abrir('pierri_disco_docs', 1);
  const [ka, va] = await todo(db, 'archivos'), [kd, vd] = await todo(dbd, 'documentos'), [kj, vj] = await todo(db, 'ajustes');
  const regs = await Promise.all(va.map((s, i) => abre('archivos', ka[i], s))), docs = new Map();
  for (let i = 0; i < vd.length; i++) { const d = await abre('documentos', kd[i], vd[i]); docs.set(d.ruta, d); }
  const carpetas = await abre('ajustes', 'carpetas', vj[kj.indexOf('carpetas')]);
  // Las plantillas: los mirados bien que ya tienen sus documentos leídos (así cada copia queda leída entera).
  const plantillas = regs.filter(r => r.estado === 'ok' && docs.has(r.ruta));
  // Con v6, las copias quedan como miradas con disco-6 (las que esas reglas dejan valer con las de ahora): como estaba el
  // disco de la computadora de la Escribanía antes de «Seguir» con disco-7.
  const PD = window.PierriDisco, Dc = window.PierriDocumentos;
  const comoV6 = t => v6 && PD.VERSION_REGLAS !== 'disco-6' && PD.vigente(Object.assign({}, t, { v: 'disco-6' }));
  let v6n = 0;
  const uni = new Map(carpetas.unidades.map(u => [u.ruta, u]));
  const faltan = n - regs.length;
  for (let i = 0; i < faltan; i += 1000) {
    const lote = [];
    for (let j = i; j < Math.min(faltan, i + 1000); j++) {
      const t = plantillas[j % plantillas.length], num = String(desde + j), exp = `0535-${num}-2010`, ruta = t.ruta.replace(/[^/]+$/, exp);
      const r = Object.assign({}, t, { ruta, expediente: `0535-${num}/2010` }), d = Object.assign({}, docs.get(t.ruta), { ruta });
      if (comoV6(t)) { r.v = 'disco-6'; d.base = Dc.baseDe(r); v6n++; }
      const k = await clave(ruta);
      lote.push([k, await sella('archivos', k, r), await sella('documentos', k, d)]);
      carpetas.unidades.push(Object.assign({}, uni.get(t.ruta), { ruta }));
      carpetas.paginas.archivos += uni.get(t.ruta).n;
    }
    await new Promise((ok, mal) => { const t = db.transaction('archivos', 'readwrite'); for (const [k, s] of lote) t.objectStore('archivos').put(s, k); t.oncomplete = ok; t.onerror = () => mal(t.error); });
    await new Promise((ok, mal) => { const t = dbd.transaction('documentos', 'readwrite'); for (const [k, , s] of lote) t.objectStore('documentos').put(s, k); t.oncomplete = ok; t.onerror = () => mal(t.error); });
  }
  // Los de verdad quedan como mirados con reglas viejas: «Seguir» los vuelve a mirar (como el paso a disco-7).
  const viejos = [];
  for (const r of regs) { const k = await clave(r.ruta); viejos.push([k, await sella('archivos', k, Object.assign({}, r, { v: 'disco-0' }))]); }
  await new Promise((ok, mal) => { const t = db.transaction('archivos', 'readwrite'); for (const [k, s] of viejos) t.objectStore('archivos').put(s, k); t.oncomplete = ok; t.onerror = () => mal(t.error); });
  const sc = await sella('ajustes', 'carpetas', carpetas);
  await new Promise((ok, mal) => { const t = db.transaction('ajustes', 'readwrite'); t.objectStore('ajustes').put(sc, 'carpetas'); t.oncomplete = ok; t.onerror = () => mal(t.error); });
  // Un sello nuevo: la pestaña que quede abierta vuelve a leer todo.
  await new Promise((ok, mal) => { const t = db.transaction('carpeta', 'readwrite'); t.objectStore('carpeta').put('copias-' + Date.now(), 'sello'); t.oncomplete = ok; t.onerror = () => mal(t.error); });
  db.close(); dbd.close();
  return { plantillas: plantillas.length, copias: faltan, conDisco6: v6n, unidades: carpetas.unidades.length, bytesRegistro: Math.round(va.reduce((a, s) => a + s.datos.length, 0) / va.length) };
}

async function main() {
  const o = opciones();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: ver el comentario de arriba de pruebas/prueba_panel_disco.js.'); return 2; }
  const temporales = [];
  const tmp = n => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-medir-' + n + '-')); temporales.push(d); return d; };
  try {
    const dirPdf = o.pdf || tmp('pdf'), dirGen = path.join(dirPdf, 'documentos');
    let man = fs.existsSync(path.join(dirGen, 'manifiesto.json')) ? JSON.parse(fs.readFileSync(path.join(dirGen, 'manifiesto.json'), 'utf8')) : null;
    if (!man || !man.documentos || man.semilla !== GEN.semilla || man.primero !== GEN.primero || man.cantidad !== GEN.cantidad) {
      fs.rmSync(dirGen, { recursive: true, force: true });
      man = await G8.generar(Object.assign({ salida: dirGen }, GEN));
    }
    const locales = listarLocal(dirGen, '', []);
    let sitio = o.sitio;
    if (!sitio) { sitio = path.join(tmp('sitio'), 'sitio'); execFileSync(process.execPath, [path.join(R, 'armar_web.js'), '--salida', sitio], { cwd: R, stdio: 'pipe' }); }
    const { owner: OWNER, repo: REPO } = JSON.parse((fs.readFileSync(path.join(sitio, 'index.html'), 'utf8').match(/window\.PIERRI_WEB_REPO = (\{[^<]*?\});/) || [])[1]);
    const BASE = `https://${OWNER}.github.io/${REPO}/`;
    const G = githubFalso(OWNER, REPO);
    // La planilla, del tamaño del disco: los 40 de verdad y las copias, con nombres y fechas inventados.
    const DESDE = 300000, filas = [['NRO EXP SUAC', 'FECHA INGRESO', 'ANTIGUEDAD', 'FECHA RESOLUC', 'NUMERO RESOLUCION', 'ESTADO TRAMITE', 'INICIADOR', 'NRO DOC INICIADOR', 'LOCALIDAD', 'DEPARTAMENTO']];
    const LOC = [['CAPITAL', 'CAPITAL'], ['COSQUIN', 'PUNILLA'], ['VILLA MARIA', 'GENERAL SAN MARTIN'], ['RIO CUARTO', 'RIO CUARTO'], ['JESUS MARIA', 'COLON']];
    const fila = (exp, i) => { const l = LOC[i % LOC.length]; return [exp, `0${1 + (i % 9)}/03/20${10 + (i % 12)}`, 4 + (i % 20), i % 3 ? null : '05/06/2015', i % 3 ? null : String(100 + i), 'EN TRAMITE', `PRUEBA INVENTADO ${i}`, null, l[0], l[1]]; };
    man.archivos.forEach((a, i) => filas.push(fila(a.expediente, i)));
    for (let j = 0; j < o.cantidad - man.archivos.length; j++) filas.push(fila(`0535-${DESDE + j}-2010`, j + 40));
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'SIA');
    const rutaSia = path.join(tmp('xlsx'), 'planilla_inventada.xlsx');
    fs.writeFileSync(rutaSia, XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }));
    console.log(`Medición: ${o.cantidad} expedientes (${man.archivos.length} mirados de verdad, el resto copias) · planilla de ${filas.length - 1} filas`);

    const nav = await pw.chromium.launch({ headless: !o.ver });
    const errores = [];
    const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
    const ctx = await nav.newContext({ viewport: { width: 1360, height: 950 } });
    await ctx.route('**/*', r => r.abort());
    await ctx.route(BASE + '**', route => {
      const u = new URL(route.request().url()), rel = decodeURIComponent(u.pathname.slice(`/${REPO}/`.length)) || 'index.html';
      if (rel.startsWith('datos/')) { const b = G.archivoEn('main', rel); return b == null ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }, body: b }); }
      const [raiz, f] = rel.startsWith('__pdf/') ? [dirGen, path.join(dirGen, rel.slice(6))] : [sitio, path.join(sitio, rel)];
      if (!f.startsWith(raiz + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ status: 200, headers: { 'content-type': TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream' }, body: fs.readFileSync(f) });
    });
    await ctx.route('https://api.github.com/**', G.ruta);
    await ctx.addInitScript(ganchos);
    await ctx.addInitScript(medicion);
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errores.push(e.message));
    pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_ABORTED/.test(m.text())) errores.push(m.text()); });
    pg.on('dialog', d => d.accept());
    const esperar = (fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 300000, polling: 100 });
    const ingresar = async () => {
      await pg.goto(BASE + 'index.html');
      await pg.waitForSelector('#ingForm:not(.oculto)', { timeout: 60000 });
      await pg.fill('#ingUsuario', USUARIO); await pg.fill('#ingClave', CLAVE);
      if (await pg.$('#ingRecordar')) await pg.setChecked('#ingRecordar', false);
      await pg.click('#btnIngresar');
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 120000 });
      await esperar(() => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo'));
    };
    const aCargar = async () => { await pg.evaluate(() => { location.hash = '#cargar'; }); await esperar(() => { const f = window.PIERRI_WEB.disco.foto(); return f.estado !== 'cerrado' && f.estado !== 'abriendo'; }); };

    // 1. La puesta en marcha: la planilla, la carpeta, el diagnóstico de los 40 y los documentos de unos pocos.
    let t = Date.now();
    await pg.goto(BASE + 'index.html');
    await pg.waitForSelector('#ingInicial:not(.oculto)', { timeout: 60000 });
    await pg.fill('#iniUsuario', USUARIO); await pg.fill('#iniNombre', 'Administración de prueba');
    await pg.fill('#iniClave', CLAVE); await pg.fill('#iniClave2', CLAVE); await pg.fill('#iniToken', 'token-falso-de-prueba');
    await pg.click('#btnInicial');
    await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
    await pg.evaluate(() => { location.hash = '#planilla'; });
    await pg.setInputFiles('#fileSIA', rutaSia);
    await esperar(() => window.PIERRI_WEB.disco.foto().conPlanilla === true, null, 300000);
    await pg.evaluate(async lista => {
      const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('disco', { create: true });
      for (const r of lista) {
        const partes = r.split('/'); let dir = d;
        for (const p of partes.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
        const bytes = await (await fetch('__pdf/' + r.split('/').map(encodeURIComponent).join('/'))).arrayBuffer();
        const w = await (await dir.getFileHandle(partes[partes.length - 1], { create: true })).createWritable(); await w.write(bytes); await w.close();
      }
    }, locales);
    await aCargar();
    await pg.evaluate(() => { document.getElementById('discoMas').open = true; });
    await pg.click('#btnDiscoCarpeta');
    await esperar(() => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.expedientes > 0; });
    await pg.click('[data-disco-modo="todo"]'); await pg.click('[data-disco-vel="rapido"]');
    await pg.click('#btnDiscoCorrer');
    await esperar(() => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.total > 0 && f.hechos === f.total && f.resumen && f.resumen.firma === f.firma; });
    await pg.click('[data-docs-modo="todo"]');
    await pg.evaluate(() => { window.__docsDemora = 400; });
    await pg.click('#btnDocsCorrer');
    await esperar(() => { const f = window.PIERRI_WEB.disco.foto(); return f.que === 'docs' && f.documentos.hechos >= 6; });
    await pg.click('#btnDocsPausar');
    await esperar(() => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && !f.que; });
    await esperar(() => { const s = window.PIERRI_WEB.disco.foto().sistema; return s.estado === 'listo' && s.expedientes === 0 && s.documentos === 0; });
    console.log(`  puesta en marcha: ${((Date.now() - t) / 1000).toFixed(0)} s`);

    // 2. Las copias, hasta el disco entero.
    t = Date.now();
    const cp = await pg.evaluate(copiar, { n: o.cantidad, desde: DESDE, v6: !!o.v6 });
    console.log(`  copias: ${JSON.stringify(cp)} · ${((Date.now() - t) / 1000).toFixed(0)} s`);

    // 3. Como la persona: entra de nuevo, abre el disco y sigue con los documentos; mientras, recorre la lista y abre una ficha.
    const marca = () => pg.evaluate(() => performance.now());
    const largas = (a, b) => pg.evaluate(([a, b]) => { const l = window.__lt.filter(([s]) => s >= a && s < b); return { n: l.length, ms: Math.round(l.reduce((x, [, d]) => x + d, 0)), max: Math.round(Math.max(0, ...l.map(([, d]) => d))) }; }, [a, b]);
    const tabla = [];
    const paso = async (nombre, fn) => {
      const a = await marca(), t0 = Date.now();
      const extra = await fn();
      const reloj = Date.now() - t0, b = await marca(), l = await largas(a, b);
      tabla.push(Object.assign({ paso: nombre, reloj_ms: reloj }, l, extra || {}));
      console.log(`  ${nombre}: ${reloj} ms · tareas largas ${l.n}, ${l.ms} ms en total, la mayor ${l.max} ms${extra ? ' · ' + JSON.stringify(extra) : ''}`);
    };
    const cdp = o.perfil ? await ctx.newCDPSession(pg) : null;
    const perfiles = {};
    const perfilar = async (nombre, fn) => {
      if (!cdp) return fn();
      await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start');
      try { return await fn(); } finally {
        const { profile } = await cdp.send('Profiler.stop');
        const dt = {}, ids = new Map(profile.nodes.map(n => [n.id, n]));
        const deltas = profile.timeDeltas || [];
        profile.samples.forEach((id, i) => { const n = ids.get(id), f = n.callFrame, k = `${f.functionName || '(anónima)'} ${(f.url || '').split('/').pop()}:${f.lineNumber + 1}`; dt[k] = (dt[k] || 0) + (deltas[i + 1] || 0) / 1000; });
        perfiles[nombre] = Object.entries(dt).filter(([k]) => !/^\((idle|program|garbage collector)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${v.toFixed(0).padStart(6)} ms  ${k}`);
      }
    };
    const iconos = () => pg.evaluate(() => { const c = [...document.querySelectorAll('#filas tr.fila .fila-tiene')]; return { corre: window.PIERRI_WEB.disco.foto().que, filas: c.length, conDisco: c.filter(e => e.querySelector('use[href="#ic-ddjj"], use[href="#ic-recibo"], use[href="#ic-cedula"], use[href="#ic-boleto"]')).length,
      conReq: document.querySelectorAll('#filas tr.fila .fila-req .rq-pts:not([aria-label="Requisitos: calculando"])').length }; });
    // El filtro «Requisitos»: lo pone como la persona (el desplegable de «Filtros») y espera a que deje de decir «calculando…».
    const filtrarReq = async v => {
      const t1 = Date.now();
      await pg.evaluate(x => { const s = document.getElementById('fReq'); s.value = x; s.dispatchEvent(new Event('change')); }, v);
      const vio = await pg.evaluate(() => /calculando/.test(document.getElementById('subTabla').textContent));
      await esperar(() => !/calculando/.test(document.getElementById('subTabla').textContent) && !document.querySelector('#filas tr.fila-calc'));
      return { filtro_ms: Date.now() - t1, calculando: vio, cuantos: await pg.evaluate(() => document.querySelector('#subTabla .lt-n').textContent) };
    };
    // Un filtro rápido: toca el botón de ese requisito en el encabezado de la lista, como la persona, y espera a que deje de
    // decir «calculando…». (Con un sitio de antes de los filtros rápidos no hay botones: el paso lo dice y sigue.)
    const tocarRapido = async k => {
      const t1 = Date.now();
      const hay = await pg.evaluate(x => { const b = document.querySelector(`#rqRapidos button[data-rq="${x}"]`); if (b) b.click(); return !!b; }, k);
      if (!hay) return { sin_filtros_rapidos: true };
      const vio = await pg.evaluate(() => /calculando/.test(document.getElementById('subTabla').textContent));
      await esperar(() => !/calculando/.test(document.getElementById('subTabla').textContent) && !document.querySelector('#filas tr.fila-calc'));
      return { filtro_ms: Date.now() - t1, calculando: vio, cuantos: await pg.evaluate(() => document.querySelector('#subTabla .lt-n').textContent), rq: await pg.evaluate(() => decodeURIComponent((location.hash.match(/[?&]rq=([^&]*)/) || [])[1] || '')) };
    };
    const limpiar = async () => {
      const t1 = Date.now();
      await pg.evaluate(() => { const b = document.getElementById('fLimpiar'); if (b && b.offsetParent) b.click(); });
      await esperar(() => !/calculando/.test(document.getElementById('subTabla').textContent) && document.querySelectorAll('#filas tr.fila').length > 0);
      return { filtro_ms: Date.now() - t1, cuantos: await pg.evaluate(() => document.querySelector('#subTabla .lt-n').textContent) };
    };
    // Los filtros rápidos de cada tramo: uno, dos combinados, otro toque del segundo, la página siguiente y sacarlos.
    const rapidos = async (cuando, quieta) => {
      await paso(`filtro rápido «Causa lícita: a favor», ${cuando}`, async () => Object.assign(await tocarRapido('CAUSA_LICITA'), await iconos()));
      await paso(`dos filtros rápidos (más «Casa habitación: a favor»), ${cuando}`, async () => Object.assign(await tocarRapido('CASA_HABITACION'), await iconos()));
      await paso(`otro toque («Casa habitación: a revisar»), ${cuando}`, async () => Object.assign(await tocarRapido('CASA_HABITACION'), await iconos()));
      await paso(`otro toque («Casa habitación: falta»), ${cuando}`, async () => Object.assign(await tocarRapido('CASA_HABITACION'), await iconos()));
      if (quieta) await paso(`5 s quieta con los filtros rápidos, ${cuando}`, async () => { await pg.waitForTimeout(5000); return iconos(); });
      else await paso(`página siguiente con los filtros rápidos, ${cuando}`, async () => { await aPagina(1); await pg.waitForTimeout(1500); return iconos(); });
      await paso(`sacar los filtros rápidos («Limpiar»), ${cuando}`, async () => Object.assign(await limpiar(), await iconos()));
    };
    const aPagina = async n => {
      await pg.evaluate(() => { const b = document.querySelector('#pagNums [aria-label="Página siguiente"]'); if (b && !b.disabled) b.click(); else throw new Error('sin la página siguiente'); });
      await esperar(() => document.querySelectorAll('#filas tr.fila').length > 0);
    };

    await paso('entrar de nuevo (la lista, con la planilla)', async () => { await ingresar(); });
    await pg.evaluate(() => { location.hash = '#expedientes'; });
    await esperar(() => document.querySelectorAll('#filas tr.fila').length > 0);
    await perfilar('al abrir el disco', async () => {
      await paso('abrir el disco (en «Cargar y cruzar»)', async () => { await aCargar(); });
      await paso('los 8 s después de abrirlo', async () => { await pg.waitForTimeout(8000); });
    });
    await paso('volver a la lista, sin corrida', async () => {
      await pg.evaluate(() => { location.hash = '#expedientes'; });
      await esperar(() => document.querySelectorAll('#filas tr.fila').length > 0);
      await pg.waitForTimeout(2500);
      return iconos();
    });
    await perfilar('sin corrida', async () => {
      for (const n of [1, 2, 3]) await paso(`página siguiente (${n}) de la lista, sin corrida`, async () => { await aPagina(n); await pg.waitForTimeout(1500); return iconos(); });
      await paso('buscar y abrir una ficha, sin corrida', async () => {
        await pg.fill('#buscar', `0535-${DESDE + 4321}`); await pg.waitForTimeout(400);
        const t1 = Date.now();
        await pg.click('#filas tr.fila >> nth=0');
        await pg.waitForSelector('#filas tr.det', { timeout: 60000 });
        return { abrir_ms: Date.now() - t1 };
      });
      await paso('cerrar la ficha y borrar la búsqueda, sin corrida', async () => { await pg.click('#btnVolver'); await pg.fill('#buscar', ''); await pg.waitForTimeout(1500); return iconos(); });
    });
    await perfilar('el filtro «Requisitos», sin corrida', async () => {
      await paso('filtro «Requisitos: con algo para revisar», la primera vez, sin corrida', async () => Object.assign(await filtrarReq('REVISAR'), await iconos()));
      await paso('filtro «Requisitos: sin datos de requisitos», sin corrida', async () => Object.assign(await filtrarReq('SIN_DATOS'), await iconos()));
      await paso('página siguiente del filtro, sin corrida', async () => { await aPagina(1); await pg.waitForTimeout(1500); return iconos(); });
      await paso('sacar el filtro, sin corrida', async () => Object.assign(await filtrarReq(''), await iconos()));
    });
    await perfilar('los filtros rápidos, sin corrida', async () => { await rapidos('sin corrida', false); });
    // La pasada de los documentos, como la deja andando la persona.
    await aCargar();
    await pg.evaluate(() => { window.__docsDemora = 0; });
    await pg.click('#btnDocsCorrer');
    await esperar(() => window.PIERRI_WEB.disco.foto().que === 'docs');
    await pg.evaluate(() => { location.hash = '#expedientes'; });
    await esperar(() => document.querySelectorAll('#filas tr.fila').length > 0);
    await perfilar('con la pasada de los documentos', async () => {
      await paso('5 s quieta en la lista, con la pasada de los documentos', async () => { await pg.waitForTimeout(5000); return iconos(); });
      for (const n of [1, 2, 3]) await paso(`página siguiente (${n}) de la lista, con la pasada`, async () => { await aPagina(n); await pg.waitForTimeout(1500); return iconos(); });
      await paso('buscar y abrir una ficha, con la pasada', async () => {
        await pg.fill('#buscar', `0535-${DESDE + 1234}`); await pg.waitForTimeout(400);
        const t1 = Date.now();
        await pg.click('#filas tr.fila >> nth=0');
        await pg.waitForSelector('#filas tr.det', { timeout: 60000 });
        const abrir = Date.now() - t1;
        return { abrir_ms: abrir, corre: await pg.evaluate(() => window.PIERRI_WEB.disco.foto().que) };
      });
      await paso('cerrar la ficha y borrar la búsqueda, con la pasada', async () => { await pg.click('#btnVolver'); await pg.fill('#buscar', ''); await pg.waitForTimeout(1500); return iconos(); });
      await paso('filtro «Requisitos: con algo para revisar», con la pasada', async () => Object.assign(await filtrarReq('REVISAR'), await iconos()));
      await paso('5 s quieta con el filtro, con la pasada', async () => { await pg.waitForTimeout(5000); return iconos(); });
      await paso('sacar el filtro, con la pasada', async () => Object.assign(await filtrarReq(''), await iconos()));
      await rapidos('con la pasada', true);
    });
    let fin = await pg.evaluate(() => { const f = window.PIERRI_WEB.disco.foto(); return { hechos: f.documentos.hechos, total: f.documentos.total, que: f.que }; });
    console.log(`  la pasada de los documentos: ${JSON.stringify(fin)}`);
    // «Seguir» del diagnóstico: vuelve a mirar los que quedaron con reglas viejas.
    await aCargar();
    if (await pg.evaluate(() => !!window.PIERRI_WEB.disco.foto().que)) { await pg.click('#btnDocsPausar'); await esperar(() => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && !f.que; }); }
    await pg.evaluate(() => { window.__demora = 0; });
    await pg.click('#btnDiscoCorrer');
    await esperar(() => window.PIERRI_WEB.disco.foto().que === 'diag');
    await pg.evaluate(() => { location.hash = '#expedientes'; });
    await esperar(() => document.querySelectorAll('#filas tr.fila').length > 0);
    await perfilar('con «Seguir» del diagnóstico', async () => {
      await paso('5 s quieta en la lista, con «Seguir»', async () => { await pg.waitForTimeout(5000); return iconos(); });
      for (const n of [1, 2, 3]) await paso(`página siguiente (${n}) de la lista, con «Seguir»`, async () => { await aPagina(n); await pg.waitForTimeout(1500); return iconos(); });
      await paso('buscar y abrir una ficha, con «Seguir»', async () => {
        await pg.fill('#buscar', `0535-${DESDE + 2345}`); await pg.waitForTimeout(400);
        const t1 = Date.now();
        await pg.click('#filas tr.fila >> nth=0');
        await pg.waitForSelector('#filas tr.det', { timeout: 60000 });
        return { abrir_ms: Date.now() - t1, corre: await pg.evaluate(() => window.PIERRI_WEB.disco.foto().que) };
      });
      await paso('cerrar la ficha y borrar la búsqueda, con «Seguir»', async () => { await pg.click('#btnVolver'); await pg.fill('#buscar', ''); await pg.waitForTimeout(1500); return iconos(); });
      await paso('filtro «Requisitos: con algo para revisar», con «Seguir»', async () => Object.assign(await filtrarReq('REVISAR'), await iconos()));
      await paso('5 s quieta con el filtro, con «Seguir»', async () => { await pg.waitForTimeout(5000); return iconos(); });
      await paso('sacar el filtro, con «Seguir»', async () => Object.assign(await filtrarReq(''), await iconos()));
      await rapidos('con «Seguir»', true);
    });
    fin = await pg.evaluate(() => { const f = window.PIERRI_WEB.disco.foto(); return { hechos: f.hechos, total: f.total, que: f.que }; });
    console.log(`  «Seguir»: ${JSON.stringify(fin)}`);
    // Un filtro rápido la primera vez: recién ingresado, con el disco abierto y sin que se haya contado nada todavía (los
    // estados de los 35.007 se calculan con el primer toque, con «calculando…»), y el filtro general después.
    await aCargar();
    if (await pg.evaluate(() => !!window.PIERRI_WEB.disco.foto().que)) { await pg.click(await pg.evaluate(() => window.PIERRI_WEB.disco.foto().que === 'docs' ? '#btnDocsPausar' : '#btnDiscoPausar')); await esperar(() => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && !f.que; }); }
    await esperar(() => { const s = window.PIERRI_WEB.disco.foto().sistema; return !s || s.estado === 'listo'; }, null, 120000).catch(() => {});
    await ingresar();
    await aCargar();
    await pg.waitForTimeout(8000);
    await pg.evaluate(() => { location.hash = '#expedientes'; });
    await esperar(() => document.querySelectorAll('#filas tr.fila').length > 0);
    await pg.waitForTimeout(2500);
    await perfilar('un filtro rápido, la primera vez', async () => {
      await paso('filtro rápido «Causa lícita: a favor», la primera vez (recién ingresado), sin corrida', async () => Object.assign(await tocarRapido('CAUSA_LICITA'), await iconos()));
      await paso('otro filtro rápido («Otros inmuebles: a favor»), después de la primera vez', async () => Object.assign(await tocarRapido('OTROS_INMUEBLES'), await iconos()));
      await paso('filtro «Requisitos: con algo para revisar», con los rápidos puestos', async () => Object.assign(await filtrarReq('REVISAR'), await iconos()));
      await paso('sacar todo («Limpiar»)', async () => Object.assign(await limpiar(), await iconos()));
    });
    for (const [k, v] of Object.entries(perfiles)) console.log(`\n  Perfil, ${k}:\n    ` + v.join('\n    '));
    console.log(`\n  errores de JavaScript: ${errores.length ? errores.slice(0, 5).join(' | ') : 'ninguno'}`);
    console.log(JSON.stringify(tabla));
    await nav.close();
    return 0;
  } finally { for (const d of temporales) fs.rmSync(d, { recursive: true, force: true }); }
}

if (require.main === module) main().then(c => process.exit(c)).catch(e => { console.error('No se pudo medir: ' + (e && e.stack || e)); process.exit(1); });
