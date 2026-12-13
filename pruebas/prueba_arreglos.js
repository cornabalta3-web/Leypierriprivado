#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de los arreglos chicos del chequeo de usabilidad
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_arreglos.js — prueba en Chromium los arreglos chicos del chequeo de usabilidad del 08/12/2026. El
 * Tablero se sirve como el kit, con /api falso y datos inventados (como pruebas/prueba_ficha.js): ningún expediente,
 * nombre, DNI ni número es de nadie, y nada sale de la computadora.
 *
 * Qué controla:
 *   - el buscador por palabras: en cualquier orden, sin importar mayúsculas ni tildes, sobre el nombre, la localidad, el
 *     departamento y la calle («escudero cosquin»); el número de expediente con guión o con barra;
 *   - Resultado de varias opciones: Elegibles y En el borde a la vez es la unión sin repetidos (contada acá), con una
 *     etiqueta por cada una; la × saca una; «Todos» limpia;
 *   - los filtros en la dirección (#expedientes?res=ELEGIBLE,BORDE&loc=COSQUIN): cambiar un filtro no suma un «atrás»;
 *     recargar la página los trae de vuelta; lo escrito en el buscador nunca va a la dirección; el «atrás» sigue andando;
 *   - el Resumen: debajo de cada cifra, qué tan firme es, con palabras y a la vista (que suma la cifra), y el porcentaje
 *     con su base; «Por departamento» con la cifra de elegibles en la fila, ordenado por ella;
 *   - las burbujas de los dos mapas no tapan los puntos con parcela (van corridas al costado, con una línea hasta su
 *     localidad) y su cartel dice el total del lugar; sin la nota «debajo de una burbuja»;
 *   - el mapa grande en oscuro: el fondo se invierte como el del Resumen;
 *   - «Por lugar · secciones»: «circ. 02 · secc. 29», y «Sin sección en Catastro» de dos departamentos dice «varios
 *     departamentos»; el filtro se llama «Sección catastral»;
 *   - el Registro en su línea aparte, rotulado y sin rojo, en la lista y en la ficha; «Ambigua» en los tres lugares;
 *   - el teclado: con Tab se llega a las cabeceras que ordenan y al número de expediente, y Enter abre la ficha;
 *   - el Excel: el nombre dice el filtro y la fecha; latitud y longitud con 6 decimales;
 *   - la hoja para imprimir: todo lo filtrado (no solo la página), sin DNI, con los filtros, la fecha y la aclaración del
 *     criterio, en A4 sin cortar columnas; con más de 500, avisa antes cuántas hojas; deja el PDF en --capturas;
 *   - «año aproximado» con su explicación; en el celular, «Cerrar sesión» pide confirmar;
 *   - claro y oscuro, 1360 y 390 px: sin errores de JavaScript y sin correrse de costado.
 * (Lo de GitHub caído es de la web: lo prueba pruebas/prueba_sesion.js.)
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_arreglos.js
 *   además: --capturas <carpeta>   deja ahí las capturas y el PDF de la hoja impresa
 * Necesita Playwright con su Chromium, instalado aparte y fuera de package.json (ver pruebas/prueba_panel_disco.js).
 * Termina con 0 si pasan todos los controles; con 1 si alguno falla (los nombra); con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const R = path.resolve(__dirname, '..');
const BASE = 'http://pierri.test/';
const LEAF = path.join(R, 'web', 'vendor', 'leaflet');

function cargarPlaywright() {
  const candidatos = [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'];
  for (const c of candidatos.filter(Boolean)) { try { return require(c); } catch (e) { /* el siguiente */ } }
  return null;
}
function opciones() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) { const c = a[k].replace(/^--/, ''); if (c === 'capturas') o[c] = path.resolve(a[++k]); else o[c] = true; }
  return o;
}
const resultados = [];
function control(nombre, ok, detalle) {
  resultados.push({ nombre, ok: !!ok, detalle });
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${detalle ? ' — ' + detalle : ''}`);
  return !!ok;
}

// ───────────────────────────── Los datos inventados ─────────────────────────────
// Corte fijo al 01/01/2006 con 12 meses de margen: el borde va del 01/01/2005 al 01/01/2007.
const CORTE = '2006-01-01';
function eleg(d) {
  const f = d.posee_desde;
  d.elegibilidad = f ? { estado: f < CORTE ? 'ELEGIBLE' : 'NO_ELEGIBLE', borde: f >= '2005-01-01' && f <= '2007-01-01', fechaLimite: CORTE } : { estado: 'SIN_DATO', borde: false, fechaLimite: CORTE };
  return d;
}
// Solo la geografía es real: el punto de cuatro localidades y su departamento.
const LUGARES = { COSQUIN: ['COSQUIN', 'PUNILLA', -31.245, -64.466, '02'], RIO: ['RIO CUARTO', 'RIO CUARTO', -33.123, -64.349, '05'], VM: ['VILLA MARIA', 'GENERAL SAN MARTIN', -32.41, -63.24, '03'], CBA: ['CORDOBA', 'CAPITAL', -31.42, -64.19, '07'] };
// Un número que parece al azar pero es siempre el mismo (así la prueba da igual cada vez).
const azar = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
const exp = n => `0999-${String(700000 + n)}/2011`;
function geo(L, n, o) {
  o = o || {};
  const r = 600 + azar(n) * 2600, t = azar(n + 7) * Math.PI * 2, la = L[2] + r * Math.sin(t) / 111320, lo = L[3] + r * Math.cos(t) / (111320 * Math.cos(L[2] * Math.PI / 180));
  const sinSeccion = n % 10 === 0;
  return Object.assign({ lat: Number(la.toFixed(9)), lon: Number(lo.toFixed(9)), localidad: L[0], dep_nombre: L[1], cuenta_normalizada: '23-01-' + String(n).padStart(7, '0') + '/1',
    calle: n % 5 ? `CALLE LOS ${['ALAMOS', 'OLMOS', 'SAUCES', 'TALAS'][n % 4]} ${100 + n}` : undefined,
    catastro: sinSeccion ? { encontrada: false } : { encontrada: true, localidad: L[0], circunscripcion: L[4], seccion: String(29 + n % 3), manzana: String(100 + n % 40), estado: 'EDIFICADO', designacion: `MZ ${n % 40} LOTE ${n % 25}` } }, o);
}
function registro(n, L, o) {
  o = o || {};
  const est = n % 3 !== 0, anio = 1975 + Math.floor(azar(n + 3) * 42), borde = n % 11 === 0;
  const f = n % 29 === 0 ? null : borde ? (n % 2 ? '2005-06-01' : '2006-07-01') : `${anio}-01-01`;
  const d = Object.assign({ expediente: exp(n), tipo_documento: est ? 'PLANILLA_UEST' : 'RESOLUCION_INSCRIPCION', resolucion_numero: String(200 + n), resolucion_fecha: '2015-05-04', resolucion_anio: 2015,
    posee_desde: f, posee_desde_precision: est || !borde ? 'anio' : 'mes', posesion_criterio: est ? 'PLANILLA_UEST' : 'DECLARADA_ROGANTE', rogante_principal: `PERSONA ${n} (INVENTADA)`,
    dni_principal: String(98000000 + n), cantidad_rogantes: 1, senales: [], motivos_revision: [], geo: geo(L, n) }, o.d || {});
  if (!est && n % 17 === 0) d.inscripcion = { estado: 'NO_FIGURA_EN_PADRON' };
  else if (!est && n % 19 === 0) d.inscripcion = { estado: 'AMBIGUO', confianza: 'homonimos' };
  else if (!est && n % 23 === 0) d.inscripcion = { estado: 'INSCRIPTA', diario: '1234/2019' };
  if (!est && n % 9 === 0) d.revision = { revisado: true, revisor: 'auxiliar de prueba' };
  const r = { hash: 'h' + n, fuente: est ? 'planilla' : 'texto', derivado: eleg(d) };
  if (est) r.planilla = { fecha_ingreso: '2012-03-14', antiguedad: 2012 - anio, estado: 'EN TRAMITE', con_resolucion: true };
  else Object.assign(r, { archivo: `inventado_${n}.pdf`, cargado_en: '2026-11-01T10:00:00Z' });
  return Object.assign(r, o.r || {});
}
function registros() {
  const out = [];
  let n = 1;
  const poner = (L, cuantos, aprox) => { for (let i = 0; i < cuantos; i++, n++) {
    const r = registro(n, L);
    // Los que solo tienen la localidad: en el punto de su localidad, sin parcela (van en la burbuja).
    if (i < aprox) Object.assign(r.derivado.geo, { lat: L[2], lon: L[3], ubicacion_aproximada: true, catastro: { encontrada: false } });
    out.push(r); } };
  poner(LUGARES.COSQUIN, 230, 25); poner(LUGARES.RIO, 120, 12); poner(LUGARES.VM, 110, 0); poner(LUGARES.CBA, 170, 30);
  // Los dos Escudero (inventados): una en Cosquín y otro en Río Cuarto.
  out.push(registro(9001, LUGARES.COSQUIN, { d: { expediente: '0999-705640/2011', rogante_principal: 'ESCUDERO, MARTA (INVENTADA)', dni_principal: '98765432', posee_desde: '1988-01-01' } }));
  out.push(registro(9002, LUGARES.RIO, { d: { expediente: '0999-705641/2011', rogante_principal: 'ESCUDERO, JUAN (INVENTADO)', dni_principal: '98765433' } }));
  return out;
}
const datos = regs => ({ registros: regs, resumen: { padron: { archivo: 'padron_inventado.xls', filas: 20 }, planilla: { cargada: true } },
  config: { regla: 'CORTE_FIJO', fechaCorte: CORTE, margenBordeMeses: 12, fijado: '2026-11-01' } });
const PERM = { admin: { ver: true, revisar: true, cargar: true, administrar: true }, veedor: { ver: true, revisar: false, cargar: false, administrar: false } };
const ROL = { admin: 'Administración', veedor: 'Consulta' };
const TESELA = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#ECEBE6"/></svg>';

// ───────────────────────────── El navegador ─────────────────────────────
async function abrir(nav, { rol, D, ancho, oscuro, hash }) {
  const movil = ancho < 700;
  const ctx = await nav.newContext(Object.assign({ viewport: { width: ancho, height: movil ? 844 : 950 }, colorScheme: oscuro ? 'dark' : 'light', reducedMotion: 'reduce', acceptDownloads: true }, movil ? { hasTouch: true, isMobile: true } : {}));
  const pg = await ctx.newPage(); pg.errores = []; pg.dialogos = [];
  pg.on('pageerror', e => pg.errores.push(e.message));
  pg.on('dialog', d => { pg.dialogos.push(d.message()); d.dismiss(); });
  await ctx.route(/^https?:\/\//, r => r.abort());
  await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.js/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(LEAF, 'leaflet.js'), 'utf8') }));
  await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.css/, r => r.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(LEAF, 'leaflet.css')) }));
  await ctx.route(/^https:\/\/(wms\.ign\.gob\.ar|server\.arcgisonline\.com|idecor-ws\.mapascordoba\.gob\.ar)\//, r => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: TESELA }));
  const tablero = fs.readFileSync(path.join(R, 'tablero_pierri.html'));
  await ctx.route(BASE + '**', r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/' || u.pathname.endsWith('.html')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: tablero });
    const json = x => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
    if (u.pathname === '/api/yo') return json({ usuario: rol, nombre: 'Persona de prueba', rol, rol_nombre: ROL[rol], permisos: PERM[rol] });
    if (u.pathname === '/api/datos') return json(D);
    if (u.pathname === '/api/usuarios') return json({ usuarios: [] });
    return json({});
  });
  await pg.goto(BASE + (hash || '#expedientes'));
  await esperar(pg);
  return pg;
}
async function esperar(pg) {
  await pg.waitForFunction(() => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo') && document.querySelector('#filas tr.fila, #protagonista .rs-cifra'), null, { timeout: 60000 });
  await pg.waitForTimeout(300);
}
async function foto(pg, o, nombre) { if (o.capturas) { await pg.waitForTimeout(150); await pg.screenshot({ path: path.join(o.capturas, nombre + '.png') }); } }
const corrido = pg => pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const num = t => Number(String(t).replace(/\D/g, '')) || 0;
const totalLista = pg => pg.evaluate(() => Number((document.querySelector('#subTabla .lt-n') || { textContent: '0' }).textContent.replace(/\D/g, '')));
const hash = pg => pg.evaluate(() => location.hash);
/**
 * La ficha se abre sola (la lista y los filtros se esconden): para buscar, primero «‹ Volver» a la lista, como la persona.
 * Si lo de arriba no era la ficha (se abrió desde otra pantalla), queda la lista de Expedientes igual.
 */
async function aLaLista(pg) {
  for (let k = 0; k < 3 && await pg.$('#filas tr.det') && await pg.$('#btnVolver:not(.oculto)'); k++) { await pg.click('#btnVolver'); await pg.waitForTimeout(300); }
  if (await pg.evaluate(() => location.hash.split('?')[0] !== '#expedientes' && location.hash.split('?')[0] !== '#mapa')) { await pg.evaluate(() => { location.hash = '#expedientes'; }); await pg.waitForTimeout(350); }
}
async function buscar(pg, t) { await aLaLista(pg); await pg.fill('#buscar', t); await pg.waitForTimeout(450); }
async function limpiar(pg) { await aLaLista(pg); await pg.evaluate(() => { const b = document.getElementById('fLimpiar'); if (b && b.offsetParent) b.click(); }); await pg.fill('#buscar', ''); await pg.waitForTimeout(400); }
/** Lo que se espera, contado acá con clasificar (de PierriCore, el mismo motor del kit). */
const contar = (pg, D, pred) => pg.evaluate(([D, pred]) => { const P = window.PierriCore, f = new Function('c', 'd', 'return ' + pred);
  return D.registros.filter(r => f(P.clasificar(r.derivado), r.derivado)).length; }, [D, pred]);
/** Las burbujas y los puntos de un mapa, en pantalla: cuántos puntos quedan debajo de alguna burbuja (tiene que ser 0). */
async function tapados(pg, caja, puntos) {
  return pg.evaluate(([caja, puntos]) => { const m = document.querySelector(caja).getBoundingClientRect();
    const B = [...document.querySelectorAll(caja + ' [data-burbuja]')].filter(e => e.style.opacity !== '0').map(e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2 - m.left, y: r.top + r.height / 2 - m.top, r: r.width / 2 }; });
    let n = 0; for (const p of puntos) if (B.some(b => Math.hypot(b.x - p[0], b.y - p[1]) < b.r + (p[2] || 3) - 1)) n++;
    return { burbujas: B.length, puntos: puntos.length, tapados: n, guias: document.querySelectorAll(caja + ' [data-burbuja] .rs-guia').length }; }, [caja, puntos]);
}

// ───────────────────────────── Los recorridos ─────────────────────────────
async function recorrido(nav, o, { rol, ancho, oscuro }) {
  const et = `${ROL[rol]} ${ancho}${oscuro ? ' oscuro' : ' claro'}`, ancha = ancho > 700, D = datos(registros());
  const sufijo = `${rol}_${ancho}${oscuro ? '_oscuro' : ''}`;
  let pg = await abrir(nav, { rol, D, ancho, oscuro });

  // ── 1. El buscador por palabras ──
  for (const [t, esperado, que] of [['escudero cosquin', 1, 'el apellido y la localidad'], ['COSQUÍN   Escudero', 1, 'en otro orden, con tilde y mayúsculas'], ['escudero', 2, 'solo el apellido'],
    ['marta punilla', 1, 'el nombre y el departamento'], ['0999-705640/2011', 1, 'el expediente con barra'], ['0999-705640-2011', 1, 'el expediente con guiones'], ['talas cosquin', null, 'la calle y la localidad']]) {
    await buscar(pg, t);
    const n = await totalLista(pg), h = await hash(pg);
    const esp = esperado == null ? D.registros.filter(r => r.derivado.geo.localidad === 'COSQUIN' && /TALAS/.test(r.derivado.geo.calle || '')).length : esperado;
    control(`${et}: buscar «${t}» (${que}) encuentra ${esp}`, n === esp, `${n}`);
    control(`${et}: lo buscado («${t}») no va a la dirección`, !/escud|0999|marta|talas|cosq/i.test(decodeURIComponent(h)), h);
  }
  await limpiar(pg);

  // ── 2. Resultado de varias opciones ──
  const nEleg = await contar(pg, D, "c.startsWith('ELEGIBLE')"), nBorde = await contar(pg, D, "c.endsWith('_BORDE')"), nUnion = await contar(pg, D, "c.startsWith('ELEGIBLE') || c.endsWith('_BORDE')");
  const hist0 = await pg.evaluate(() => history.length);
  await pg.click('#filtros .chip[data-f="ELEGIBLE"]'); await pg.waitForTimeout(250);
  await pg.click('#filtros .chip[data-f="BORDE"]'); await pg.waitForTimeout(250);
  let F = await pg.evaluate(() => ({ on: [...document.querySelectorAll('#filtros .chips-res .chip')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.f),
    et: [...document.querySelectorAll('#etiquetasF .etiqueta-f')].map(e => e.dataset.quitar + ':' + (e.dataset.v || '') + '=' + e.textContent.replace('×', '').trim()), sub: document.getElementById('subTabla').textContent,
    n: { e: document.querySelector('#filtros .chip[data-f="ELEGIBLE"] .n').textContent, b: document.querySelector('#filtros .chip[data-f="BORDE"] .n').textContent } }));
  control(`${et}: Elegibles y En el borde se marcan juntos (y «Todos» se apaga)`, F.on.join() === 'ELEGIBLE,BORDE', F.on.join());
  control(`${et}: la lista es la unión sin repetidos (contada acá: ${nEleg} elegibles + ${nBorde} en el borde = ${nUnion} sin repetir)`, (await totalLista(pg)) === nUnion && nUnion < nEleg + nBorde, F.sub);
  control(`${et}: cada botón sigue diciendo lo suyo, y «Mirando:» lleva una etiqueta por cada uno`, num(F.n.e) === nEleg && num(F.n.b) === nBorde && F.et.join() === 'elig:ELEGIBLE=Elegibles,elig:BORDE=En el borde', F.et.join());
  control(`${et}: arriba de la lista dice «… elegibles o en el borde»`, /elegibles o en el borde/.test(F.sub), F.sub);
  // ── 3. Los filtros en la dirección ──
  await pg.click('#btnFiltros'); await pg.waitForTimeout(200);
  await pg.selectOption('#fLoc', 'COSQUIN'); await pg.waitForTimeout(350);
  const nCosq = await totalLista(pg);
  let h = await hash(pg);
  control(`${et}: la dirección dice la pantalla y los filtros: #expedientes?res=ELEGIBLE,BORDE&loc=COSQUIN`, h === '#expedientes?res=ELEGIBLE,BORDE&loc=COSQUIN', h);
  control(`${et}: tocar filtros no suma entradas al historial (el «atrás» sigue siendo de los pasos)`, (await pg.evaluate(() => history.length)) === hist0, String(await pg.evaluate(() => history.length)) + ' / ' + hist0);
  await buscar(pg, 'ESCUDERO');
  control(`${et}: con algo escrito en el buscador, la dirección no cambia`, (await hash(pg)) === h, await hash(pg));
  await buscar(pg, '');
  // Excel con este filtro: el nombre dice el filtro y la fecha; latitud y longitud con 6 decimales.
  const [bajada] = await Promise.all([pg.waitForEvent('download'), pg.click('#expCsv')]);
  const nombreCsv = bajada.suggestedFilename(), csv = fs.readFileSync(await bajada.path(), 'utf8').replace(/^﻿/, '').split('\r\n');
  const hoy = new Date(), dd = x => String(x).padStart(2, '0'), fecha = `${dd(hoy.getDate())}-${dd(hoy.getMonth() + 1)}-${hoy.getFullYear()}`;
  control(`${et}: el Excel se llama por el filtro y la fecha («expedientes_elegibles-y-borde_cosquin_${fecha}.csv»)`, nombreCsv === `expedientes_elegibles-y-borde_cosquin_${fecha}.csv`, nombreCsv);
  const cab = csv[0].split(';'), iLat = cab.indexOf('Latitud'), iLon = cab.indexOf('Longitud'), coords = csv.slice(1).map(l => l.split(';')).filter(c => c[iLat]);
  control(`${et}: latitud y longitud con 6 decimales, con coma`, coords.length > 10 && coords.every(c => /^-\d+,\d{6}$/.test(c[iLat]) && /^-\d+,\d{6}$/.test(c[iLon])), coords.slice(0, 2).map(c => c[iLat] + ' ' + c[iLon]).join(' | '));
  control(`${et}: el Excel trae lo mismo que la lista (${nCosq} filas)`, csv.length - 1 === nCosq, String(csv.length - 1));
  // Recargar: vuelven los filtros.
  await pg.reload(); await esperar(pg);
  F = await pg.evaluate(() => ({ on: [...document.querySelectorAll('#filtros .chips-res .chip')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.f), loc: document.getElementById('fLoc').value, h: location.hash,
    lista: !document.getElementById('v-lista').classList.contains('oculto') }));
  control(`${et}: al recargar la página vuelven la pantalla y los filtros`, F.lista && F.on.join() === 'ELEGIBLE,BORDE' && F.loc === 'COSQUIN' && (await totalLista(pg)) === nCosq && F.h === h, JSON.stringify(F));
  // El «atrás»: ir al Resumen y volver deja la lista como estaba.
  await pg.evaluate(() => document.querySelector('nav a.item[data-vista="resumen"]').click()); await pg.waitForTimeout(500);
  control(`${et}: en el Resumen la dirección es #resumen (sin filtros)`, (await hash(pg)) === '#resumen', await hash(pg));
  await pg.goBack(); await pg.waitForTimeout(700);
  control(`${et}: «atrás» vuelve a la lista con los mismos filtros y la misma dirección`, (await hash(pg)) === h && (await totalLista(pg)) === nCosq, await hash(pg));
  // La × saca uno solo; «Todos» limpia.
  await pg.click('#etiquetasF [data-quitar="elig"][data-v="BORDE"]'); await pg.waitForTimeout(300);
  F = await pg.evaluate(() => [...document.querySelectorAll('#filtros .chips-res .chip')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.f).join());
  control(`${et}: la × de «En el borde» saca solo ese (queda Elegibles)`, F === 'ELEGIBLE' && (await hash(pg)) === '#expedientes?res=ELEGIBLE&loc=COSQUIN', `${F} · ${await hash(pg)}`);
  await pg.click('#filtros .chip[data-f="BORDE"]'); await pg.click('#filtros .chip[data-f="TODOS"]'); await pg.waitForTimeout(300);
  F = await pg.evaluate(() => [...document.querySelectorAll('#filtros .chips-res .chip')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.f).join());
  control(`${et}: «Todos» los saca a todos`, F === 'TODOS' && (await hash(pg)) === '#expedientes?loc=COSQUIN', `${F} · ${await hash(pg)}`);
  // Una dirección escrita a mano (o un enlace pasado): la lista con esos filtros, y el mapa también.
  await pg.evaluate(() => { location.hash = '#mapa?res=NO_ELEGIBLE&dep=RIO CUARTO'; }); await pg.waitForTimeout(900);
  F = await pg.evaluate(() => ({ mapa: !document.getElementById('v-mapa').classList.contains('oculto'), dep: document.getElementById('fDep').value, on: [...document.querySelectorAll('#filtros .chips-res .chip.on')].map(b => b.dataset.f).join(), loc: document.getElementById('fLoc').value }));
  control(`${et}: una dirección con filtros (#mapa?res=NO_ELEGIBLE&dep=RIO CUARTO) abre el mapa con esos filtros (el departamento escrito sin tilde encuentra «RÍO CUARTO»), y saca los de antes`, F.mapa && F.dep === 'RÍO CUARTO' && F.on === 'NO_ELEGIBLE' && !F.loc, JSON.stringify(F));
  await pg.evaluate(() => { location.hash = '#expedientes'; }); await pg.waitForTimeout(500); await limpiar(pg);

  // ── 9, 10, 14. La lista: el Registro aparte, el teclado y el año aproximado ──
  await buscar(pg, '');
  await pg.selectOption('#ordenPor', 'expediente:1'); await pg.waitForTimeout(300);
  control(`${et}: el orden también va en la dirección`, (await hash(pg)) === '#expedientes?orden=expediente', await hash(pg));
  const regs = await pg.evaluate(async () => { const out = []; const sel = document.getElementById('fInsc');
    for (const v of ['NO_FIGURA_EN_PADRON', 'AMBIGUO', 'INSCRIPTA']) { sel.value = v; sel.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 250));
      const f = document.querySelector('#filas tr.fila'), l = f && f.querySelector('.fila-reg'); out.push({ v, filtro: sel.options[sel.selectedIndex].text, linea: l ? l.textContent : '', color: l ? getComputedStyle(l).color : '', rojo: getComputedStyle(document.documentElement).getPropertyValue('--rojo').trim(),
        etiqueta: f ? [...f.querySelectorAll('.tag')].map(t => t.textContent).join('|') : '' }); }
    sel.value = ''; sel.dispatchEvent(new Event('change')); return out; });
  const rgb = h => { const x = h.replace('#', ''); return `rgb(${parseInt(x.slice(0, 2), 16)}, ${parseInt(x.slice(2, 4), 16)}, ${parseInt(x.slice(4, 6), 16)})`; };
  control(`${et}: el Registro va en su línea, rotulado: «Registro: no figura», «Registro: ambigua», «Registro: inscripta»`, regs.map(x => x.linea).join(' | ') === 'Registro: no figura | Registro: ambigua | Registro: inscripta', regs.map(x => x.linea).join(' | '));
  control(`${et}: la línea del Registro no es roja ni es una etiqueta del resultado; «Ambigua» igual en el filtro y en la lista`, regs.every(x => x.color && x.color !== rgb(x.rojo) && !/Padrón|Ambigu|Inscripta/.test(x.etiqueta)) && regs[1].filtro === 'Ambigua', regs.map(x => `${x.color} [${x.etiqueta}]`).join(' · '));
  await pg.waitForTimeout(300);
  const aprox = await pg.evaluate(() => { const e = document.querySelector('#filas .fila-desde .anio-aprox'); return e ? { t: e.parentElement.textContent, title: e.title } : null; });
  control(`${et}: «año aprox.» de la lista explica en su cartel de dónde sale`, aprox && /año aprox/.test(aprox.t) && /Año aproximado: sale de contar hacia atrás, desde la fecha de ingreso/.test(aprox.title), JSON.stringify(aprox));
  if (ancha) {
    // Con el teclado: desde el buscador, Tab llega a «Ordenar por», a las cabeceras que ordenan y al número de expediente; Enter abre la ficha.
    await pg.focus('#buscar');
    const vistos = [];
    for (let i = 0; i < 80; i++) { await pg.keyboard.press('Tab'); const a = await pg.evaluate(() => { const e = document.activeElement; return e.id || (e.classList.contains('nro') ? 'nro' : e.classList.contains('th-orden') ? 'th:' + e.textContent : e.tagName); }); vistos.push(a); if (a === 'nro') break; }
    control(`${et}: con Tab se llega a «Ordenar por», a las cabeceras que ordenan y al número del primer expediente`, vistos.includes('ordenPor') && vistos.includes('th:Expediente') && vistos.includes('th:Resultado') && vistos[vistos.length - 1] === 'nro', vistos.slice(-8).join(' › '));
    await pg.keyboard.press('Enter'); await pg.waitForTimeout(400);
    const fi = await pg.evaluate(() => { const d = document.querySelector('#filas tr.det'); return d ? d.querySelector('.fq-exp').textContent : null; });
    control(`${et}: Enter sobre el número abre la ficha de ese expediente`, fi === 'Expediente ' + exp(1), String(fi));
    // La ficha abre en el lugar, con el foco en su nombre; Tab llega a «Cerrar», y Enter la cierra con el foco en el número
    // que se miraba. Esc también la cierra.
    const foco1 = await pg.evaluate(() => document.activeElement.className);
    await pg.keyboard.press('Tab'); const foco2 = await pg.evaluate(() => document.activeElement.className);
    await pg.keyboard.press('Enter'); await pg.waitForTimeout(400);
    const foco3 = await pg.evaluate(() => { const e = document.activeElement; return e.classList.contains('nro') ? e.textContent : e.tagName; });
    const cerro1 = !(await pg.$('#filas tr.det'));
    await pg.keyboard.press('Enter'); await pg.waitForTimeout(400); const abrio = !!(await pg.$('#filas tr.det'));
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
    const foco4 = await pg.evaluate(() => { const e = document.activeElement; return e.classList.contains('nro') ? e.textContent : e.tagName; });
    control(`${et}: con la ficha abierta, el foco en su nombre; Tab llega a «Cerrar» y Enter la cierra; Esc también; el foco vuelve al número`,
      /fi-nm/.test(foco1) && /fi-cerrar/.test(foco2) && cerro1 && foco3 === exp(1) && abrio && !(await pg.$('#filas tr.det')) && foco4 === exp(1), `${foco1} › ${foco2} › ${foco3} · ${abrio} › ${foco4}`);
    // Una cabecera con Enter ordena (y lo dice: aria-sort).
    await pg.focus('#v-lista th[data-k="clasif"] .th-orden'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(300);
    control(`${et}: Enter sobre la cabecera «Resultado» ordena por ella`, await pg.evaluate(() => document.querySelector('#v-lista th[data-k="clasif"]').getAttribute('aria-sort') === 'ascending' && location.hash === '#expedientes?orden=clasif'), await hash(pg));
  }
  // La ficha: el Registro al lado del resultado, con palabras llanas y su fuente, sin rojo.
  await pg.selectOption('#ordenPor', 'localidad:1'); await buscar(pg, exp(51));
  await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(300);
  const fr = await pg.evaluate(() => { const e = document.querySelector('#filas tr.det .reg-chip'); if (!e) return null;
    const x = document.createElement('i'); x.style.color = 'var(--no-eleg)'; e.append(x); const rojo = getComputedStyle(x).color; x.remove();
    const c = document.getElementById(e.getAttribute('aria-controls'));
    return { t: e.textContent, det: c ? c.textContent : '', color: getComputedStyle(e.querySelector('.rg-est')).color, rojo }; });
  control(`${et}: la ficha dice el Registro al lado del resultado («Registro: No figura», y al tocarlo, su fuente), sin rojo`,
    fr && /^Registro: No figura$/.test(fr.t) && /Fuente: Padrón del Registro/.test(fr.det) && fr.color !== fr.rojo, JSON.stringify(fr));
  await foto(pg, o, `ficha_registro_${sufijo}`);
  await limpiar(pg);

  // ── 13. La hoja para imprimir ──
  const nTodos = D.registros.length;
  pg.dialogos.length = 0;
  await pg.click('#expImprimir'); await pg.waitForTimeout(300);
  control(`${et}: con más de 500 (${nTodos}), «Imprimir la lista» avisa antes cuántas hojas serán (y con «Cancelar» no imprime)`, pg.dialogos.length === 1 && /Son [\d.]+ expedientes: unas [\d.]+ hojas A4/.test(pg.dialogos[0])
    && !(await pg.evaluate(() => document.body.classList.contains('imprimiendo'))), pg.dialogos.join(' | '));
  await pg.click('#filtros .chip[data-f="ELEGIBLE"]'); await pg.waitForTimeout(250);
  if (!(await pg.evaluate(() => document.getElementById('filtrosCuerpo').classList.contains('abierto')))) await pg.click('#btnFiltros');
  await pg.selectOption('#fLoc', 'COSQUIN'); await pg.waitForTimeout(350);
  const nImp = await totalLista(pg);
  await pg.evaluate(() => { window.__impreso = 0; window.print = () => { window.__impreso++; }; });
  await pg.click('#expImprimir'); await pg.waitForTimeout(300);
  const H = await pg.evaluate(() => { const h = document.getElementById('hojaImpresion'); return h ? { filas: h.querySelectorAll('tbody tr').length, cols: [...h.querySelectorAll('thead th')].map(x => x.textContent),
    cab: h.querySelector('.hi-cab').textContent.replace(/\s+/g, ' '), texto: h.textContent, impreso: window.__impreso, padre: h.parentElement === document.body, casillas: h.querySelectorAll('.hi-notas .hi-casilla').length } : null; });
  control(`${et}: la hoja trae TODO lo filtrado (${nImp}, más que la página de 50), una fila por expediente`, H && H.impreso === 1 && H.filas === nImp && nImp > 50, H && `${H.filas} filas`);
  control(`${et}: columnas: expediente, nombre, dónde queda, localidad, resultado y «Notas» con su casilla`, H && H.cols.join() === 'Expediente,Nombre,Dónde queda,Localidad,Resultado,Notas' && H.casillas === nImp, H && H.cols.join());
  const dniCosq = D.registros.filter(r => r.derivado.geo.localidad === 'COSQUIN').map(r => r.derivado.dni_principal);
  control(`${et}: la hoja no lleva ningún DNI`, H && !dniCosq.some(x => H.texto.includes(x)) && !/DNI/.test(H.texto));
  control(`${et}: arriba, cuántos son, los filtros puestos, la fecha y la aclaración del criterio (y que lo estimado no es firme)`, H && H.cab.includes(`${nImp.toLocaleString('es-AR')} expedientes`) && /Filtros: Elegibles · Localidad: COSQUIN/.test(H.cab)
    && H.cab.includes('Impreso el ' + hoy.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })) && /solo la antigüedad de la posesión, según el criterio configurado \(posesión anterior al 01\/01\/2006\)/.test(H.cab) && /no es firme/.test(H.cab), H && H.cab);
  // En papel: A4, sin el menú ni la barra; ninguna columna se corta y ninguna fila se parte entre hojas.
  await pg.emulateMedia({ media: 'print' });
  const P = await pg.evaluate(() => { const h = document.getElementById('hojaImpresion'), t = h.querySelector('table'), vis = e => !!(e && e.offsetParent);
    return { hoja: vis(h), menu: vis(document.querySelector('nav')), barra: vis(document.getElementById('buscar')), ancho: t.scrollWidth <= t.clientWidth + 1 && t.getBoundingClientRect().right <= document.documentElement.clientWidth + 1,
      parte: getComputedStyle(h.querySelector('tbody tr')).breakInside, cabeza: getComputedStyle(h.querySelector('thead')).display, fondo: getComputedStyle(document.body).backgroundColor, letra: getComputedStyle(h).color }; });
  control(`${et}: impresa, solo la hoja (sin el menú ni los filtros), negro sobre blanco aunque la pantalla esté en oscuro`, P.hoja && !P.menu && !P.barra && P.fondo === 'rgb(255, 255, 255)' && P.letra === 'rgb(0, 0, 0)', JSON.stringify(P));
  control(`${et}: impresa, ninguna columna se corta, las filas no se parten entre hojas y los títulos se repiten`, P.ancho && P.parte === 'avoid' && P.cabeza === 'table-header-group', JSON.stringify(P));
  if (o.capturas && ancha) {
    const pdf = await pg.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
    fs.writeFileSync(path.join(o.capturas, `lista_impresa_${sufijo}.pdf`), pdf);
    const hojas = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    control(`${et}: el PDF de la hoja sale en ${hojas} hojas A4`, hojas >= 2, `${hojas} hojas · ${pdf.length} bytes`);
  }
  await pg.emulateMedia({ media: 'screen' });
  await pg.evaluate(() => window.dispatchEvent(new Event('afterprint'))); await pg.waitForTimeout(150);
  control(`${et}: después de imprimir, la pantalla vuelve a ser la de siempre`, !(await pg.evaluate(() => document.body.classList.contains('imprimiendo'))));
  if (!ancha) control(`${et}: los botones de arriba (Excel e Imprimir) no corren la página de costado`, (await corrido(pg)) <= 0);
  await foto(pg, o, `lista_${sufijo}`);
  await limpiar(pg);

  // ── 7. Por lugar · secciones ──
  await pg.evaluate(() => { location.hash = '#mapa'; }); await pg.waitForTimeout(900);
  await pg.click('#agrupar2 .chip[data-g="seccion"]'); await pg.waitForTimeout(400);
  const S = await pg.evaluate(() => ({ items: [...document.querySelectorAll('#ranking2 .item[data-lugar]')].map(e => ({ lugar: e.dataset.lugar, chico: (e.querySelector('small') || {}).textContent || '' })),
    rotulo: document.querySelector('label[for="fSec"]').textContent }));
  const sinSec = S.items.find(x => x.lugar === 'Sin sección en Catastro');
  control(`${et}: «Sin sección en Catastro», con lugares de varios departamentos, dice «varios departamentos» (no el nombre de uno)`, sinSec && /^varios departamentos/.test(sinSec.chico), JSON.stringify(sinSec));
  control(`${et}: la sección se dice con palabras («COSQUIN · circ. 02 · secc. 29»), sin el código pegado`, S.items.some(x => /^COSQUIN · circ\.\s02 · secc\.\s(29|30|31)$/.test(x.lugar)) && !S.items.some(x => /\d{2}-\d{2}/.test(x.lugar)), S.items.slice(0, 3).map(x => x.lugar).join(' | '));
  control(`${et}: el filtro se llama «Sección catastral»`, S.rotulo === 'Sección catastral', S.rotulo);
  await pg.click('#agrupar2 .chip[data-g="localidad"]');

  // ── 5 y 6. El mapa grande: las burbujas no tapan puntos; el fondo en oscuro ──
  await pg.evaluate(() => { location.hash = '#mapa?dep=PUNILLA'; }); await pg.waitForTimeout(1500);
  await pg.waitForFunction(() => window.PierriMapaGrande && window.PierriMapaGrande.listo() && window.PierriMapaGrande.estado().dep === 'PUNILLA', null, { timeout: 15000 }).catch(() => {});
  let M = await pg.evaluate(() => { const s = window.PierriMapaGrande.estado(); return { dep: s.dep, pts: s.puntos.map(p => window.PierriMapaGrande.punto(p.hash)).filter(Boolean), burb: s.burbujas.map(b => b.lineas) }; });
  let T = await tapados(pg, '#mapa', M.pts);
  control(`${et}: mapa grande, Punilla: la burbuja de Cosquín no tapa ningún punto con parcela (va corrida al costado, con su línea)`, M.dep === 'PUNILLA' && T.burbujas >= 1 && T.puntos > 50 && T.tapados === 0 && T.guias >= 1, JSON.stringify(T));
  const nCosqTodos = D.registros.filter(r => r.derivado.geo.localidad === 'COSQUIN').length;
  control(`${et}: el cartel de la burbuja del mapa grande dice además el total del lugar`, M.burb.some(l => l.includes(`En el lugar: ${nCosqTodos} expedientes en total (${nCosqTodos - 25} con la parcela, cada uno en su punto)`)), JSON.stringify(M.burb));
  const fondo = await pg.evaluate(() => { const t = document.querySelector('#mapa .mg-fondo'); return t ? getComputedStyle(t).filter : 'sin capa'; });
  control(`${et}: el fondo del mapa grande ${oscuro ? 'se invierte en oscuro, como el del Resumen' : 'queda tal cual en claro'}`, oscuro ? /invert/.test(fondo) : fondo === 'none', fondo);
  await pg.evaluate(() => document.getElementById('panelMapa').scrollIntoView({ block: 'start' }));
  await foto(pg, o, `mapa_grande_punilla_${sufijo}`);

  // ── 4, 8 y 5. El Resumen ──
  await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(800);
  const Rs = await pg.evaluate(() => [...document.querySelectorAll('#protagonista a.rs-cifra')].map(a => ({ k: a.dataset.lista, n: a.querySelector('.rs-n').textContent, pct: a.querySelector('.rs-pct').textContent,
    firme: (a.querySelector('.rs-firme') || {}).textContent || '', ve: !!(a.querySelector('.rs-firme') || {}).offsetParent })));
  const suma = t => (t.match(/[\d.]+(?= (controlad|leíd|con el PDF|estimad))/g) || []).map(num).reduce((a, b) => a + b, 0);
  control(`${et}: debajo de cada cifra, qué tan firme es, a la vista y con palabras, y suma la cifra`, Rs.length === 3 && Rs.every(x => x.ve && x.firme && suma(x.firme) === num(x.n)), Rs.map(x => `${x.n}: ${x.firme}`).join(' | '));
  control(`${et}: la leyenda de Elegibles dice los controlados, los leídos y lo estimado, en cifras («N controlados · N leídos · N estimados»)`,
    /^[\d.]+ controlados? ?[\d.]+ leídos?( ?[\d.]+ con el PDF sin leer)? ?[\d.]+ estimados?$/.test(Rs[0].firme.replace(/\s+/g, ' ').trim().replace(/ (?=\d)/g, ' ')), Rs[0].firme);
  const base = Rs.reduce((a, x) => a + num(x.n), 0);
  control(`${et}: el porcentaje dice su base («57 % de ${base.toLocaleString('es-AR')} que se pueden evaluar»)`, new RegExp(`^\\d+ % de ${base.toLocaleString('es-AR').replace('.', '\\.')} que se pueden evaluar$`).test(Rs[0].pct), Rs[0].pct);
  const Dp = await pg.evaluate(() => [...document.querySelectorAll('#rsDeps a.rs-dep[data-dep]')].map(a => ({ dep: a.dataset.dep, e: a.querySelector('b').textContent, p: (a.querySelector('.rs-dep-p') || {}).textContent, t: a.querySelector('.rs-dep-t').textContent })));
  control(`${et}: «Por departamento» lleva la cifra de elegibles en la fila, con el % al lado, ordenado por ella`, Dp.length >= 4 && Dp.every((x, i) => /^\d+ %$/.test(x.p) && (i === 0 || num(Dp[i - 1].e) >= num(x.e))) && num(Dp[0].e) === Math.max(...Dp.map(x => num(x.e))),
    Dp.map(x => `${x.dep} ${x.e} (${x.p}) de ${x.t}`).join(' · '));
  control(`${et}: la cifra de elegibles de Punilla es la que se cuenta acá`, num((Dp.find(x => x.dep === 'PUNILLA') || {}).e) === D.registros.filter(r => r.derivado.geo.dep_nombre === 'PUNILLA' && /^ELEGIBLE/.test(window_clasificar(r.derivado))).length, JSON.stringify(Dp.find(x => x.dep === 'PUNILLA')));
  await foto(pg, o, `resumen_${sufijo}`);
  // El mapa del Resumen, con Punilla abierto: la burbuja tampoco tapa puntos y no queda la nota de «debajo de una burbuja».
  await pg.evaluate(() => { const a = document.querySelector('#rsDeps a.rs-dep[data-dep="PUNILLA"]'); a.click(); }); await pg.waitForTimeout(1200);
  await pg.waitForFunction(() => window.PierriMapaResumen.listo() && window.PierriMapaResumen.dep() === 'PUNILLA', null, { timeout: 15000 }).catch(() => {});
  M = await pg.evaluate(() => { const s = window.PierriMapaResumen.estado(); return { dep: s.dep, pts: s.puntos.map(p => [p.x, p.y, p.r]), burb: s.burbujas.map(b => b.lineas), nota: document.getElementById('rsMapaNota').textContent }; });
  T = await tapados(pg, '#rsMapaL', M.pts);
  control(`${et}: Resumen, Punilla: la burbuja no tapa ningún punto con parcela, y su cartel dice el total del lugar`, M.dep === 'PUNILLA' && T.tapados === 0 && T.puntos > 50 && M.burb.some(l => l.some(x => /en total/.test(x))), JSON.stringify(T) + ' ' + JSON.stringify(M.burb));
  control(`${et}: Resumen: sin la nota «Hay N puntos debajo de una burbuja»`, !/debajo de una burbuja/.test(M.nota), M.nota);
  await pg.evaluate(() => document.getElementById('rsDonde').scrollIntoView({ block: 'start' }));
  await foto(pg, o, `resumen_punilla_${sufijo}`);

  // ── 14. En el celular, «Cerrar sesión» pide confirmar ──
  if (!ancha) {
    pg.dialogos.length = 0;
    await pg.evaluate(() => document.getElementById('btnSalir').click()); await pg.waitForTimeout(400);
    control(`${et}: en el celular, «Cerrar sesión» pregunta antes, y con «Cancelar» no sale`, pg.dialogos.length === 1 && /¿Cerrar la sesión\?/.test(pg.dialogos[0]) && (await pg.evaluate(() => !!document.querySelector('#protagonista .rs-cifra'))), pg.dialogos.join(' | '));
  }
  control(`${et}: no se corre de costado`, (await corrido(pg)) <= 0);
  control(`${et}: sin errores de JavaScript`, !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
  await pg.context().close();
}
// El resultado de un expediente con el motor (corte 01/01/2006): para contar acá sin el navegador.
function window_clasificar(d) { return d.elegibilidad.estado; }

(async () => {
  const o = opciones();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright (ver pruebas/prueba_panel_disco.js).'); process.exit(2); }
  if (o.capturas) fs.mkdirSync(o.capturas, { recursive: true });
  const nav = await pw.chromium.launch({ headless: !o.ver });
  try {
    for (const [rol, ancho, oscuro] of [['admin', 1360, false], ['admin', 1360, true], ['veedor', 390, false], ['veedor', 390, true]]) await recorrido(nav, o, { rol, ancho, oscuro });
  } catch (e) { control('la prueba terminó sin un error inesperado', false, e.stack); }
  finally { await nav.close(); }
  const mal = resultados.filter(r => !r.ok);
  console.log(mal.length ? `${mal.length} de ${resultados.length} controles fallaron` : `los ${resultados.length} controles dieron bien`);
  process.exit(mal.length ? 1 : 0);
})();
