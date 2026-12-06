#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba del Resumen en el navegador
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_resumen.js — prueba el Resumen del Tablero («¿Son elegibles?») en Chromium, con datos inventados.
 *
 * El Tablero se sirve como el kit, pero el servidor es esta prueba: contesta /api/yo, /api/datos y lo demás con datos
 * armados acá (ningún expediente, nombre ni número es de nadie). También se abre suelto (file://) y se le carga un
 * archivo inventado. Nada sale de la computadora: cualquier pedido a internet se corta (Leaflet sale de web/vendor).
 *
 * Qué controla, con el administrador, Revisión y Consulta; con y sin planilla; vacío; en claro y oscuro; a 1360 y 390 px:
 *   - las tres cifras (elegibles, no elegibles, sin fecha) coinciden con un recuento hecho acá con clasificar y certeza,
 *     y la barra suma lo mismo, partida en controlado, leído y estimado;
 *   - el borde sin controlar cuenta lo que dice (elegibles y no elegibles);
 *   - cada cifra que se toca (las tres, el borde y los pasos del pie) abre Expedientes con esa misma cuenta;
 *   - el mapa tiene un punto por localidad ubicada, con su cartel, y lo demás dice «sin ubicar»; tocar un punto abre el
 *     mapa grande con esa localidad; los departamentos suman lo mismo que la respuesta, con el nombre bien escrito, y
 *     «Ver los N» muestra todos; tocar uno abre el mapa con ese departamento;
 *   - el acierto de la planilla sigue la regla de 30 (porcentaje, «x de y», «pocas», «no se puede medir»), con la
 *     muestra y todo lo leído juntos;
 *   - el encabezado dice cuántos expedientes, cuántos anulados o archivados aparte, las leídas y el corte;
 *   - sin coordenadas no hay mapa; sin nada que se cuente, «—»; vacío, un solo botón principal (ninguno para Consulta);
 *   - sin errores de JavaScript y sin correrse de costado.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_resumen.js
 *   además: --capturas <carpeta>   deja ahí las capturas (claro y oscuro, 1360, 760 y 390 px)
 *           --ver                  muestra el navegador mientras corre
 * Necesita Playwright con su Chromium, instalado aparte y fuera de package.json (ver pruebas/prueba_panel_disco.js): lo
 * busca en la variable PLAYWRIGHT, en los módulos de Node y en /opt/node-tools/node_modules.
 * Termina con 0 si pasan todos los controles; con 1 si alguno falla (los nombra); con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const R = path.resolve(__dirname, '..');
const BASE = 'http://pierri.test/';

function cargarPlaywright() {
  const candidatos = [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'];
  for (const c of candidatos.filter(Boolean)) { try { return require(c); } catch (e) { /* el siguiente */ } }
  return null;
}
function opciones() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) { const c = a[k].replace(/^--/, ''); if (c === 'capturas') o.capturas = path.resolve(a[++k]); else o[c] = true; }
  return o;
}

// ───────────────────────────── Los controles ─────────────────────────────
const resultados = [];
function control(nombre, ok, detalle) {
  resultados.push({ nombre, ok: !!ok, detalle });
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${detalle ? ' — ' + detalle : ''}`);
  return !!ok;
}
const num = t => Number(String(t || '').replace(/[^\d]/g, '')) || 0;

// ───────────────────────────── Los datos inventados ─────────────────────────────
// Localidades con un punto aproximado de su ubicación (geografía pública, no datos de nadie). El departamento va escrito
// como lo traen las fuentes (abreviado, sin tildes): el Tablero lo lleva al nombre de la tabla y el Resumen lo escribe bien.
const LUGARES = [
  ['CORDOBA', 'CAPITAL', -31.42, -64.19], ['RIO CUARTO', 'RIO CUARTO', -33.13, -64.35], ['VILLA MARIA', 'GRAL SAN MARTIN', -32.41, -63.24],
  ['SAN FRANCISCO', 'SAN JUSTO', -31.43, -62.08], ['VILLA CARLOS PAZ', 'PUNILLA', -31.42, -64.5], ['ALTA GRACIA', 'SANTA MARIA', -31.66, -64.43],
  ['JESUS MARIA', 'COLON', -30.98, -64.09], ['BELL VILLE', 'UNION', -32.63, -62.69], ['DEAN FUNES', 'ISCHILIN', -30.42, -64.35],
  ['LABOULAYE', 'PTE ROQUE SAENZ PENA', -34.13, -63.39], ['RIO TERCERO', 'TERCERO ARRIBA', -32.17, -64.11], ['CRUZ DEL EJE', 'CRUZ DEL EJE', -30.72, -64.8],
];
let semilla = 11;
const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
let nro = 0;
const expediente = () => `EXP-INVENTADO-${String(++nro).padStart(5, '0')}`;
/** Un lugar al azar (los primeros, más seguido). Algunos sin coordenadas, otros con la de la parcela, otros sin localidad. */
function lugar(conCoord) {
  const x = azar();
  if (x < 0.03) return { dep_nombre: 'CAPITAL' };   // sin localidad
  if (x < 0.05) return {};                         // sin departamento ni localidad
  const [localidad, dep_nombre, lat, lon] = LUGARES[Math.floor(Math.pow(azar(), 1.6) * LUGARES.length)];
  const g = { localidad, dep_nombre };
  if (!conCoord) return g;
  const y = azar();
  if (y < 0.55) Object.assign(g, { lat, lon, ubicacion_aproximada: 'localidad' });
  else if (y < 0.9) Object.assign(g, { lat: lat + (azar() - 0.5) * 0.04, lon: lon + (azar() - 0.5) * 0.04 });
  return g;
}
const eleg = (estado, borde) => ({ estado, borde: !!borde, fechaLimite: '2006-01-01' });
const POSEE = { ELEGIBLE: '1995-01-01', NO_ELEGIBLE: '2012-01-01', SIN_DATO: null };
function planilla(estado, o) {
  o = o || {};
  const d = { expediente: expediente(), tipo_documento: 'PLANILLA_UEST', posee_desde: POSEE[estado], posee_desde_precision: 'anio',
    resolucion_numero: o.sinRes ? null : '1', resolucion_fecha: o.sinRes ? null : '2021-05-05', elegibilidad: eleg(estado, o.borde), geo: lugar(o.conCoord !== false), senales: [], motivos_revision: [] };
  if (o.cerrado) d.tramite_cerrado = o.cerrado;
  return Object.assign({ hash: 'p' + nro, fuente: 'planilla', derivado: d }, o.r || {});
}
function leida(estado, o) {
  o = o || {};
  const d = Object.assign({ expediente: expediente(), tipo_documento: 'RESOLUCION_INSCRIPCION', posee_desde: POSEE[estado], posee_desde_precision: 'anio',
    resolucion_numero: '9', resolucion_anio: 2021, elegibilidad: eleg(estado, o.borde), geo: lugar(o.conCoord !== false), senales: [], motivos_revision: [] }, o.d || {});
  return Object.assign({ hash: 'l' + nro, fuente: 'texto', cargado_en: '2026-11-01T10:00:00Z', derivado: d }, o.r || {});
}
/**
 * Los registros de una prueba. conPlanilla: estimados con la planilla (con y sin resolución, en el borde, anulados o
 * archivados, con un PDF que no se pudo leer). Siempre: leídas sin controlar, controladas a mano y con IA, en el borde,
 * sin fecha, sin leer, cédulas (no ordenan la inscripción) y con el Padrón ambiguo. conCoord: con o sin ubicación.
 */
function registrosInventados(conPlanilla, conCoord) {
  nro = 0; semilla = 11; const L = [];
  const c = { conCoord };
  if (conPlanilla) {
    for (let i = 0; i < 420; i++) L.push(planilla('ELEGIBLE', Object.assign({ borde: azar() < 0.07 }, c)));
    for (let i = 0; i < 160; i++) L.push(planilla('ELEGIBLE', Object.assign({ sinRes: true }, c)));
    for (let i = 0; i < 230; i++) L.push(planilla('NO_ELEGIBLE', Object.assign({ borde: azar() < 0.1, sinRes: azar() < 0.4 }, c)));
    for (let i = 0; i < 70; i++) L.push(planilla('SIN_DATO', Object.assign({ sinRes: azar() < 0.5 }, c)));
    for (let i = 0; i < 31; i++) L.push(planilla('ELEGIBLE', Object.assign({ cerrado: i % 2 ? 'ANULADO' : 'ARCHIVADO' }, c)));
    for (let i = 0; i < 9; i++) L.push(planilla('ELEGIBLE', Object.assign({ r: { leida_aparte: { hash: 'x' + i, tipo: null } } }, c)));
  }
  for (let i = 0; i < 64; i++) L.push(leida('ELEGIBLE', Object.assign({ borde: i < 6, r: conPlanilla && i % 9 === 0 ? { planilla_estimaba: { coincide: false } } : {} }, c)));
  for (let i = 0; i < 21; i++) L.push(leida('NO_ELEGIBLE', Object.assign({ borde: i < 3 }, c)));
  for (let i = 0; i < 18; i++) L.push(leida('ELEGIBLE', Object.assign({ borde: i < 2, d: { revision: { revisado: true, revisor: 'prueba' } } }, c)));
  for (let i = 0; i < 7; i++) L.push(leida('NO_ELEGIBLE', Object.assign({ r: { control_ia: { coincide: true } } }, c)));
  for (let i = 0; i < 5; i++) L.push(leida('ELEGIBLE', Object.assign({ d: { revision: { revisado: true }, inscripcion: { estado: 'AMBIGUO' } } }, c)));
  for (let i = 0; i < 9; i++) L.push(leida('SIN_DATO', c));
  for (let i = 0; i < 6; i++) L.push(leida('SIN_DATO', Object.assign({ r: { fuente: 'texto_incompleto' }, d: { tipo_documento: null } }, c)));
  for (let i = 0; i < 4; i++) L.push(leida('ELEGIBLE', Object.assign({ d: { tipo_documento: 'CEDULA_NOTIFICACION' } }, c)));
  return L;
}
/** La validación de la planilla (compararConLeidas), con la muestra al azar de tantas comparadas. */
const validacion = (mc, mi) => ({ comparadas: 52, coinciden: 44, sin_comparar: 3, diferencia_mediana_anios: 1, muestra: { expedientes: 9, leidas: mc, comparadas: mc, coinciden: mi } });
function datos(o) {
  if (o.vacio) return { registros: [], resumen: {}, config: { regla: 'CORTE_FIJO', fechaCorte: '2006-01-01', margenBordeMeses: 12 } };
  const regs = o.soloCedulas ? [leida('ELEGIBLE', { d: { tipo_documento: 'CEDULA_NOTIFICACION' } })] : registrosInventados(o.conPlanilla, o.conCoord !== false);
  const resumen = { padron: { archivo: 'padron_inventado.xls', filas: 90 } };
  if (o.conPlanilla) resumen.planilla = { cargada: true, archivo: 'planilla_inventada.xlsx', cargado_en: '2026-12-01T10:00:00Z', expedientes: regs.filter(r => r.fuente === 'planilla').length + 20,
    con_lectura: 20, validacion: o.validacion || validacion(94, 86) };
  return { registros: regs, resumen, config: { regla: o.regla || 'CORTE_FIJO', fechaCorte: '2006-01-01', margenBordeMeses: 12, fijado: '2026-11-01' } };
}
const PERM = { admin: { ver: true, revisar: true, cargar: true, administrar: true }, editor: { ver: true, revisar: true, cargar: true, administrar: false },
  veedor: { ver: true, revisar: false, cargar: false, administrar: false } };
const ROL = { admin: 'Administración', editor: 'Revisión', veedor: 'Consulta' };

// ───────────────────────────── El navegador ─────────────────────────────
/** Una página con el Tablero servido como el kit, con este usuario y estos datos. */
async function abrir(nav, { rol, D, ancho, oscuro }) {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: 1000 }, colorScheme: oscuro ? 'dark' : 'light' });
  const pg = await ctx.newPage(); pg.errores = [];
  pg.on('pageerror', e => pg.errores.push(e.message));
  pg.on('dialog', d => d.dismiss());
  await ctx.route(/^https?:\/\//, r => r.abort());
  const LEAF = path.join(R, 'web', 'vendor', 'leaflet');
  await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.js/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(LEAF, 'leaflet.js')) }));
  await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.css/, r => r.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(LEAF, 'leaflet.css')) }));
  const tablero = fs.readFileSync(path.join(R, 'tablero_pierri.html'));
  await ctx.route(BASE + '**', r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/' || u.pathname.endsWith('.html')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: tablero });
    const json = x => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
    if (u.pathname === '/api/yo') return json({ usuario: rol, nombre: 'Persona de prueba', rol, rol_nombre: ROL[rol], permisos: PERM[rol] });
    if (u.pathname === '/api/datos') return json(D);
    if (u.pathname === '/api/usuarios') return json({ usuarios: [] });
    if (u.pathname === '/api/auditoria') return json({ eventos: [] });
    return json({});
  });
  await pg.goto(BASE + '#resumen');
  await pg.waitForFunction(() => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo'), null, { timeout: 30000 });
  await irA(pg, 'resumen');
  return pg;
}
async function irA(pg, h) { await pg.evaluate(h => { location.hash = h; }, h); await pg.waitForTimeout(350); }
/** El recuento independiente, hecho en la página con las funciones del sistema sobre los mismos registros que mandó la prueba. */
function recuento(pg, D) {
  return pg.evaluate(D => {
    const P = window.PierriCore, PP = window.PierriPasos, ubicadas = new Set();
    const o = { T: {}, M: 0, borde: { eleg: 0, no: 0, ctrl: 0, todos: 0 }, noAplica: 0, pasos: PP.contarPasos(D.registros), cerr: 0, total: 0, leidas: 0 };
    for (const k of ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO']) o.T[k] = { controlado: 0, leido: 0, estimado: 0 };
    for (const r of D.registros) {
      const d = r.derivado, c = P.clasificar(d), est = r.fuente === 'planilla';
      if (!d.sigue_estimada) o.total++;
      if (est && d.tramite_cerrado) o.cerr++;
      if (!est) o.leidas++;
      if (c === 'NO_APLICA') { if (!est) o.noAplica++; continue; }
      if (d.sigue_estimada && c === 'REVISAR') continue;
      const k = /^ELEGIBLE/.test(c) ? 'ELEGIBLE' : /^NO_ELEGIBLE/.test(c) ? 'NO_ELEGIBLE' : 'SIN_DATO', ce = PP.certeza(r);
      o.T[k][ce]++; o.M++;
      const g = d.geo || {}; if (g.localidad && g.lat != null) ubicadas.add(g.localidad);
      if (/_BORDE$/.test(c)) { o.borde.todos++; if (ce === 'controlado') o.borde.ctrl++; else o.borde[k === 'ELEGIBLE' ? 'eleg' : 'no']++; }
    }
    o.ubicadas = ubicadas.size;
    return o;
  }, D);
}
/** Lo que se ve del Resumen. */
function leerResumen(pg) {
  return pg.evaluate(() => {
    const q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)], vis = e => !!(e && e.offsetParent && e.getBoundingClientRect().height);
    const cifra = k => { const a = q(`#protagonista a[data-lista="${k}"]`); return a ? a.querySelector('.rs-n').textContent : null; };
    const grupos = qa('#protagonista .rs-barra .rs-g').map(g => ({ total: Number(g.style.flexGrow), partes: Object.fromEntries([...g.children].map(t => [t.classList[1], Number(t.style.flexGrow)])) }));
    const barra = q('#protagonista .rs-barra');
    return {
      titulo: q('#v-resumen h1').textContent, aviso: q('#avisoCorte').textContent,
      vacio: vis(q('#resumenVacio')), vacioTexto: q('#resumenVacioCuerpo').innerText,
      botonesVacio: qa('#resumenVacioCuerpo button').map(b => (b.classList.contains('sec') ? 'sec:' : 'principal:') + b.textContent),
      cifras: { ELEGIBLE: cifra('ELEGIBLE'), NO_ELEGIBLE: cifra('NO_ELEGIBLE'), SIN_DATO: cifra('SIN_DATO') },
      respuesta: q('#protagonista').innerText, grupos, barraAria: barra ? barra.getAttribute('aria-label') : '',
      incluyeEst: !!q('#protagonista .tag.p-est'),
      mapa: vis(q('#rsDonde')), puntos: qa('#rsDonde circle').map(c => ({ loc: c.dataset.loc, t: c.querySelector('title').textContent, r: Number(c.getAttribute('r')) })),
      dondeTexto: q('#rsDonde').innerText, izquierda: [...q('#rsIzq').children].filter(vis).map(e => e.id).join(','),
      deps: qa('#rsDeps a.rs-dep').map(a => ({ dep: a.dataset.dep, nombre: a.querySelector('.rs-dep-n').textContent, n: a.querySelector('.rs-dep-t').textContent, ve: vis(a) })),
      depsTexto: q('#rsDeps').innerText, verTodos: (q('#rsDeps [data-accion="deps-todos"]') || {}).textContent || null,
      borde: { clase: q('#rsBorde').className, texto: q('#rsBorde').innerText, cifra: (q('#rsBorde .rs-bn') || {}).textContent || null, boton: !!q('#rsBorde button[data-lista="BORDE"]'), enlace: !!q('#rsBorde a[data-lista="BORDE"]') },
      acierto: vis(q('#rsAcierto')) ? q('#rsAcierto').innerText : null,
      pie: q('#rsPie').innerText, pieListas: qa('#rsPie a[data-lista]').map(a => [a.dataset.lista, a.textContent]),
      excel: vis(q('#resExcel')),
      corrimiento: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
}
/** Cuántos expedientes muestra la lista después de tocar algo: el botón del Excel dice «(N)»; si no, la paginación. */
async function cuantosEnLista(pg) {
  return pg.evaluate(() => {
    const b = document.getElementById('expCsv'), m = b && b.textContent.match(/\(([\d.]+)\)/);
    if (m) return Number(m[1].replace(/\./g, ''));
    const p = (document.getElementById('pagInfo') || {}).textContent || '', n = p.match(/de ([\d.]+)\s*$/);
    return n ? Number(n[1].replace(/\./g, '')) : 0;
  });
}
async function tocarYContar(pg, selector) {
  await irA(pg, 'resumen');
  await pg.click(selector);
  await pg.waitForTimeout(400);
  const hash = await pg.evaluate(() => location.hash);
  return { hash, n: await cuantosEnLista(pg) };
}
async function foto(pg, carpeta, nombre) {
  if (!carpeta) return;
  await pg.waitForTimeout(150);
  await pg.screenshot({ path: path.join(carpeta, nombre + '.png'), fullPage: true });
}

async function main() {
  const o = opciones();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: instalalo aparte (no va en package.json) y decí dónde con la variable PLAYWRIGHT. Ver pruebas/prueba_panel_disco.js.'); return 2; }
  if (o.capturas) fs.mkdirSync(o.capturas, { recursive: true });
  const nav = await pw.chromium.launch({ headless: !o.ver });
  const t0 = Date.now();
  try {
    // ── 1. Administrador, con planilla, 1360 px en claro: todas las cuentas ──
    {
      const D = datos({ conPlanilla: true });
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 });
      const E = await recuento(pg, D), V = await leerResumen(pg);
      const tot = k => E.T[k].controlado + E.T[k].leido + E.T[k].estimado;
      control('el título es «¿Son elegibles?»', V.titulo === '¿Son elegibles?', V.titulo);
      control('el encabezado dice expedientes, anulados o archivados aparte, leídas y el corte',
        V.aviso === `${(E.total - E.cerr).toLocaleString('es-AR')} expedientes (${E.cerr} anulados o archivados, aparte) · ${E.leidas} resoluciones leídas · corte: posesión anterior al 01/01/2006`, V.aviso);
      for (const k of ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO']) control(`la cifra ${k} coincide con el recuento`, num(V.cifras[k]) === tot(k), `${V.cifras[k]} / ${tot(k)}`);
      control('«incluye estimados» junto a Elegibles', V.incluyeEst);
      const sumaBarra = V.grupos.reduce((a, g) => a + g.total, 0);
      control('la barra suma los evaluables', sumaBarra === E.M, `${sumaBarra} / ${E.M}`);
      const porCert = V.grupos.every((g, i) => { const k = ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'][i], x = E.T[k];
        return (g.partes.ctrl || 0) === x.controlado && (g.partes.lei || 0) === x.leido && (g.partes.est || 0) === x.estimado && g.total === x.controlado + x.leido + x.estimado; });
      control('cada resultado de la barra va partido en controlado, leído y estimado, y suma lo suyo', V.grupos.length === 3 && porCert, JSON.stringify(V.grupos.map(g => g.partes)));
      control('la barra dice todo en su aria-label', /Elegibles: [\d.]+ \(.*controlados.*leídos sin controlar.*estimados con la planilla\)/.test(V.barraAria), V.barraAria.slice(0, 120));
      control('la leyenda nombra la certeza y la aclaración del criterio', /controlado/.test(V.respuesta) && /lleno: leído/.test(V.respuesta) && /rayado: estimado con la planilla/.test(V.respuesta)
        && /Solo la antigüedad de la posesión, según el criterio; lo demás se verifica en el trámite\./.test(V.respuesta));
      control('dice cuántas leídas no ordenan la inscripción', new RegExp(`${E.noAplica} resoluciones leídas no ordenan la inscripción \\(no se cuentan\\)`).test(V.respuesta), V.respuesta.split('\n').pop());
      control('nunca «aplicable» ni «posesión acreditada» en el Resumen', !/aplicable|posesión acreditada/i.test(await pg.innerText('#v-resumen')));
      // El borde sin controlar
      const nB = E.borde.eleg + E.borde.no;
      control('el borde sin controlar cuenta lo que dice', num(V.borde.cifra) === nB && new RegExp(`${E.borde.eleg} elegibles y ${E.borde.no} no elegibles`).test(V.borde.texto), `${V.borde.cifra} / ${nB} · ${V.borde.texto.replace(/\n/g, ' | ')}`);
      control('el borde: para quien carga, tarjeta llena con botón', /lleno/.test(V.borde.clase) && V.borde.boton && /a menos de 12 meses del corte/.test(V.borde.texto));
      // Los departamentos
      const sumaDeps = V.deps.reduce((a, d) => a + num(d.n), 0), sinDep = num((V.depsTexto.match(/([\d.]+) expedientes? sin departamento/) || [])[1]);
      control('los departamentos suman lo mismo que la respuesta', sumaDeps + sinDep === E.M, `${sumaDeps} + ${sinDep} sin departamento / ${E.M}`);
      control('los departamentos con su nombre bien escrito', V.deps.some(d => d.nombre === 'General San Martín') && V.deps.some(d => d.nombre === 'Presidente Roque Sáenz Peña') && V.deps.some(d => d.nombre === 'Río Cuarto'),
        V.deps.map(d => d.nombre).join(', '));
      control('se ven 8 departamentos y «Ver los N» muestra todos', V.deps.filter(d => d.ve).length === Math.min(8, V.deps.length) && V.verTodos === `Ver los ${V.deps.length}`, `${V.deps.filter(d => d.ve).length} de ${V.deps.length} · ${V.verTodos}`);
      await pg.click('#rsDeps [data-accion="deps-todos"]'); await pg.waitForTimeout(150);
      const abiertos = await leerResumen(pg);
      control('«Ver los N» los abre y dice «Ver menos»', abiertos.deps.every(d => d.ve) && abiertos.verTodos === 'Ver menos');
      await pg.click('#rsDeps [data-accion="deps-todos"]'); await pg.waitForTimeout(150);
      // El mapa
      control('el mapa tiene un punto por localidad ubicada', V.mapa && V.puntos.length === E.ubicadas, `${V.puntos.length} / ${E.ubicadas}`);
      control('los puntos grandes van abajo (de mayor a menor)', V.puntos.every((p, i) => !i || V.puntos[i - 1].r >= p.r));
      control('cada punto dice localidad, departamento, cuántos y el % de elegibles', V.puntos.every(p => /^[A-Z ]+ \([^)]+\): [\d.]+ expedientes?, \d+ % elegibles/.test(p.t)), V.puntos[0] && V.puntos[0].t);
      control('el mapa dice cuántos quedaron sin ubicar', /[\d.]+ expedientes? sin ubicar/.test(V.dondeTexto) && /El tamaño del punto: cuántos expedientes/.test(V.dondeTexto));
      control('el acierto: la muestra en %, con todo lo leído junto', /^\s*91 %/.test(V.acierto || '') && /94 resoluciones leídas de la muestra al azar/.test(V.acierto) && /En todo lo leído: 85 % de 52 \(no es al azar\)/.test(V.acierto), (V.acierto || '').replace(/\n/g, ' | '));
      control('el Excel de todo está en la cabecera', V.excel);
      const [bajada] = await Promise.all([pg.waitForEvent('download'), pg.click('#resExcel')]);
      const csv = fs.readFileSync(await bajada.path(), 'utf8').split('\r\n');
      control('«Bajar todo en Excel» baja todos los expedientes, sin filtros', csv.length === D.registros.length + 1 && /^\ufeffCerteza;Expediente;Resultado;Resolución;/.test(csv[0]), `${csv.length - 1} filas / ${D.registros.length}`);
      control('sin correrse de costado a 1360', V.corrimiento <= 0, String(V.corrimiento));
      await foto(pg, o.capturas, 'admin_planilla_1360_claro');
      // Cada cifra abre la lista con su cuenta.
      for (const k of ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO']) {
        const x = await tocarYContar(pg, `#protagonista a[data-lista="${k}"]`);
        control(`tocar ${k} abre la lista con ${tot(k)}`, x.hash === '#expedientes' && x.n === tot(k), `${x.hash} · ${x.n}`);
      }
      const xb = await tocarYContar(pg, '#rsBorde [data-lista="BORDE"]');
      control('«Ver cuáles» abre «En el borde» (con los ya controlados)', xb.hash === '#expedientes' && xb.n === E.borde.todos, `${xb.n} / ${E.borde.todos} (sin controlar ${nB})`);
      const nomPaso = { PDF: 'sin PDF', LEER: 'para leer', CONTROLAR: 'para controlar', PADRON: 'para confirmar en el Padrón' };
      control('el pie nombra los pasos que no son cero', V.pieListas.length === Object.keys(nomPaso).filter(p => E.pasos[p]).length
        && V.pieListas.every(([l, t]) => num(t) === E.pasos[l.slice(5)] && t.endsWith(nomPaso[l.slice(5)])) && /^Para afinar la respuesta: /.test(V.pie) && /Cargar y cruzar$/.test(V.pie), V.pie);
      for (const [l] of V.pieListas) {
        const x = await tocarYContar(pg, `#rsPie a[data-lista="${l}"]`);
        control(`el pie: ${l} abre la lista con ${E.pasos[l.slice(5)]}`, x.hash === '#expedientes' && x.n === E.pasos[l.slice(5)], String(x.n));
      }
      // Un punto y un departamento llevan al mapa grande, con su filtro.
      await irA(pg, 'resumen');
      const p0 = V.puntos[0];
      await pg.dispatchEvent(`#rsDonde circle[data-loc="${p0.loc}"]`, 'click'); await pg.waitForTimeout(500);
      control('tocar un punto abre el mapa grande con esa localidad', await pg.evaluate(() => location.hash) === '#mapa' && await pg.inputValue('#fLoc') === p0.loc, p0.loc);
      await irA(pg, 'resumen');
      const d0 = V.deps[0];
      await pg.click(`#rsDeps a[data-dep="${d0.dep}"]`); await pg.waitForTimeout(500);
      control('tocar un departamento abre el mapa grande con ese departamento', await pg.evaluate(() => location.hash) === '#mapa' && await pg.inputValue('#fDep') === d0.dep, d0.dep);
      await irA(pg, 'resumen');
      await pg.click('#rsDonde a[data-ir="mapa"]'); await pg.waitForTimeout(400);
      control('«Abrir el mapa grande» abre el mapa', await pg.evaluate(() => location.hash) === '#mapa');
      await irA(pg, 'resumen');
      await pg.evaluate(() => document.documentElement.setAttribute('data-tema', 'oscuro')); await pg.waitForTimeout(150);
      await foto(pg, o.capturas, 'admin_planilla_1360_oscuro');
      for (const [w, t] of [[1024, 'claro'], [760, 'claro'], [760, 'oscuro'], [390, 'claro'], [390, 'oscuro']]) {
        await pg.evaluate(t => document.documentElement.setAttribute('data-tema', t), t); await pg.setViewportSize({ width: w, height: 900 }); await pg.waitForTimeout(250);
        const W = await leerResumen(pg);
        control(`a ${w} px en ${t}, sin correrse de costado`, W.corrimiento <= 0, String(W.corrimiento));
        if (w === 390 && t === 'claro') control('a 390 px se ven 5 departamentos', W.deps.filter(d => d.ve).length === 5, String(W.deps.filter(d => d.ve).length));
        await foto(pg, o.capturas, `admin_planilla_${w}_${t}`);
      }
      control('sin errores de JavaScript (administrador con planilla)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 2. Consulta, con planilla, 390 px: sin tono de orden, borde claro con enlace ──
    for (const t of ['claro', 'oscuro']) {
      const D = datos({ conPlanilla: true });
      const pg = await abrir(nav, { rol: 'veedor', D, ancho: 390, oscuro: t === 'oscuro' });
      const V = await leerResumen(pg), E = await recuento(pg, D);
      if (t === 'claro') {
        control('Consulta: el borde va claro y con enlace, sin botón', /claro/.test(V.borde.clase) && V.borde.enlace && !V.borde.boton);
        control('Consulta: el pie dice «sin leer», «sin controlar» y no lleva «Cargar y cruzar»', /sin leer/.test(V.pie) && /sin controlar/.test(V.pie) && !/para leer|Cargar y cruzar/.test(V.pie), V.pie);
        control('Consulta: las cifras son las mismas', num(V.cifras.ELEGIBLE) === E.T.ELEGIBLE.controlado + E.T.ELEGIBLE.leido + E.T.ELEGIBLE.estimado);
        const x = await tocarYContar(pg, '#rsBorde a[data-lista="BORDE"]');
        control('Consulta: «Ver cuáles» también navega', x.hash === '#expedientes' && x.n === E.borde.todos, String(x.n));
        await irA(pg, 'resumen');
      }
      control(`Consulta a 390 px en ${t}: sin correrse de costado`, V.corrimiento <= 0, String(V.corrimiento));
      await foto(pg, o.capturas, `consulta_planilla_390_${t}`);
      control(`sin errores de JavaScript (Consulta, ${t})`, !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 3. Revisión en el kit, sin planilla ──
    {
      const D = datos({ conPlanilla: false });
      const pg = await abrir(nav, { rol: 'editor', D, ancho: 1360 });
      const V = await leerResumen(pg), E = await recuento(pg, D);
      control('sin planilla: el encabezado dice las leídas y el corte, sin anulados', V.aviso === `${E.leidas} resoluciones leídas · corte: posesión anterior al 01/01/2006`, V.aviso);
      control('sin planilla: ni «rayado», ni «incluye estimados», ni acierto', !/rayado/.test(V.respuesta) && !V.incluyeEst && V.acierto === null);
      control('sin planilla: las cifras coinciden', ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'].every(k => num(V.cifras[k]) === E.T[k].controlado + E.T[k].leido + E.T[k].estimado));
      control('sin planilla: el borde son leídos sin controlar', /leídos sin controlar, a menos de 12 meses del corte/.test(V.borde.texto) && /Controlarlos contra el PDF lo confirma/.test(V.borde.texto), V.borde.texto.replace(/\n/g, ' | '));
      control('sin planilla: el pie no tiene «sin PDF»', !/sin PDF/.test(V.pie), V.pie);
      await foto(pg, o.capturas, 'revision_kit_1360_claro');
      await pg.evaluate(() => document.documentElement.setAttribute('data-tema', 'oscuro')); await foto(pg, o.capturas, 'revision_kit_1360_oscuro');
      control('sin errores de JavaScript (Revisión en el kit)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 3b. Con el plazo móvil, el encabezado dice el criterio ──
    {
      const pg = await abrir(nav, { rol: 'editor', D: datos({ conPlanilla: false, regla: 'PLAZO_MOVIL' }), ancho: 1360 });
      const V = await leerResumen(pg);
      control('con el plazo móvil, el encabezado dice «criterio: diez años de posesión al día de hoy»', / · criterio: diez años de posesión al día de hoy$/.test(V.aviso), V.aviso);
      await pg.context().close();
    }
    // ── 4. La regla de 30 del acierto ──
    for (const [mc, mi, espera, nombre, pocas] of [[0, 0, /^\s*En la muestra al azar todavía no se puede medir/, 'sin comparadas', false], [12, 11, /^\s*11 de 12\s/, 'menos de 30', true],
      [30, 27, /^\s*27 de 30\s/, '30 justas', false], [31, 28, /^\s*90 %\s/, 'más de 30', false]]) {
      const D = datos({ conPlanilla: true, validacion: validacion(mc, mi) });
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 });
      const V = await leerResumen(pg);
      control(`acierto con ${nombre}: ${espera}${pocas ? ' y «todavía son pocas»' : ''}`, espera.test(V.acierto || '') && /todavía son pocas para sacar conclusiones/.test(V.acierto || '') === pocas
        && !/\d+ % de (12|30)\b/.test(V.acierto || '') && /En todo lo leído: 85 % de 52 \(no es al azar\)/.test(V.acierto || ''), (V.acierto || '').replace(/\n/g, ' | '));
      await pg.context().close();
    }
    // ── 5. Sin coordenadas: no hay mapa, el departamento pasa a la izquierda ──
    {
      const D = datos({ conPlanilla: true, conCoord: false });
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 });
      const V = await leerResumen(pg);
      control('sin coordenadas: sin mapa, y los departamentos a la izquierda', !V.mapa && V.izquierda === 'rsDeps' && V.deps.length > 0, V.izquierda);
      await foto(pg, o.capturas, 'admin_sin_mapa_1360');
      control('sin errores de JavaScript (sin coordenadas)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 6. Nada que se cuente: «—» ──
    {
      const D = datos({ soloCedulas: true });
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 });
      const V = await leerResumen(pg);
      control('nada que se cuente: «—» y por qué', /—/.test(V.respuesta) && /Ninguna de las resoluciones leídas ordena la inscripción/.test(V.respuesta) && !V.mapa, V.respuesta.replace(/\n/g, ' | '));
      control('sin errores de JavaScript (nada que se cuente)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 7. Vacío: administrador y Consulta ──
    for (const [rol, ancho] of [['admin', 1360], ['veedor', 390]]) {
      const D = datos({ vacio: true });
      const pg = await abrir(nav, { rol, D, ancho });
      await irA(pg, 'resumen');
      const V = await leerResumen(pg);
      if (rol === 'admin') control('vacío (administrador): «Para empezar» con un solo botón principal', V.vacio && /Para empezar/.test(V.vacioTexto) && V.botonesVacio.filter(b => b.startsWith('principal:')).length === 1 && !V.excel, V.botonesVacio.join(', '));
      else control('vacío (Consulta): «Todavía no hay datos», sin botones', V.vacio && /Todavía no hay datos/.test(V.vacioTexto) && !V.botonesVacio.length);
      control(`vacío (${ROL[rol]}): sin correrse de costado`, V.corrimiento <= 0, String(V.corrimiento));
      await foto(pg, o.capturas, `vacio_${rol}_${ancho}`);
      if (rol === 'admin') { await pg.click('#resumenVacioCuerpo button:not(.sec)'); await pg.waitForTimeout(300); control('vacío: el botón lleva a cargar', await pg.evaluate(() => location.hash) === '#cargar'); }
      control(`sin errores de JavaScript (vacío, ${ROL[rol]})`, !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 8. Suelto (file://): vacío, y después con un archivo inventado ──
    {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-resumen-'));
      try {
        const D = datos({ conPlanilla: false }), archivo = path.join(tmp, 'resultados_inventados.json');
        fs.writeFileSync(archivo, JSON.stringify({ sistema: 'Relevamiento Ley Pierri', fecha: '2026-11-01T10:00:00Z', resumen: {}, resultados: D.registros }));
        const ctx = await nav.newContext({ viewport: { width: 1360, height: 1000 } }), pg = await ctx.newPage(), errores = [];
        pg.on('pageerror', e => errores.push(e.message));
        await ctx.route(/^https?:\/\//, r => r.abort());
        await pg.goto('file://' + path.join(R, 'tablero_pierri.html').replace(/\\/g, '/') + '#resumen'); await pg.waitForTimeout(600);
        const V0 = await leerResumen(pg);
        control('suelto y sin datos: dice por dónde empezar', V0.vacio && /Para empezar/.test(V0.vacioTexto));
        await pg.setInputFiles('#file', archivo); await pg.waitForTimeout(900); await irA(pg, 'resumen');
        const V = await leerResumen(pg);
        control('suelto con un archivo: el encabezado nombra el archivo y las cifras aparecen', /^archivo resultados_inventados\.json · /.test(V.aviso) && num(V.cifras.ELEGIBLE) > 0, V.aviso);
        await foto(pg, o.capturas, 'suelto_1360');
        control('sin errores de JavaScript (suelto)', !errores.length, errores.slice(0, 4).join(' | '));
        await ctx.close();
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    }
    const mal = resultados.filter(r => !r.ok);
    console.log(`\n${resultados.length - mal.length} de ${resultados.length} controles bien · Chromium ${nav.version()} · ${Math.round((Date.now() - t0) / 1000)} s`);
    if (mal.length) console.log('Fallaron:\n  ' + mal.map(r => r.nombre).join('\n  '));
    return mal.length ? 1 : 0;
  } finally {
    await nav.close();
  }
}

if (require.main === module) {
  const tope = setTimeout(() => { console.error('La prueba pasó los 5 minutos: se corta.'); process.exit(1); }, 5 * 60 * 1000);
  tope.unref();
  main().then(c => process.exit(c)).catch(e => { console.error('No se pudo probar: ' + (e && e.stack || e)); process.exit(1); });
}
