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
 *   - el borde sin controlar cuenta lo que dice (elegibles y no elegibles) y dice a la vista que la lista trae también
 *     los ya controlados; el cartel de cada cifra dice cuántos son estimados;
 *   - cada cifra que se toca (las tres, el borde y los pasos del pie) abre Expedientes con esa misma cuenta;
 *   - el mapa tiene un punto por localidad ubicada (uno por departamento si el nombre se repite), con su cartel y el color
 *     del % que dice, y lo demás dice «sin localidad en este mapa»; cada punto abre el mapa grande con las elegibles de
 *     esa localidad y de su departamento, también con el teclado (flechas y Enter); los departamentos suman lo mismo que
 *     la respuesta, con el nombre bien escrito, y «Ver los N» muestra todos; tocar uno abre el mapa con ese departamento
 *     (lo que no se cuenta, dicho aparte); «Abrir el mapa grande» abre toda la provincia;
 *   - el acierto de la planilla sigue la regla de 30 (porcentaje, «x de y», «pocas», «no se puede medir»), con la
 *     muestra y todo lo leído juntos;
 *   - el encabezado dice cuántos expedientes, cuántos anulados o archivados no se cuentan, las resoluciones leídas (no
 *     los PDF sin leer ni las cédulas) y el corte; el borde dice su margen bien (también con 0 y con el plazo móvil);
 *   - sin coordenadas no hay mapa; sin nada que se cuente, «—»; vacío, un solo botón principal (ninguno para Consulta);
 *   - lo demás de la primera revisión del rediseño: «Leído» en la ficha sin la tilde de controlado; «no está en el mapa»
 *     en la lista y «sin parcela» en el mapa grande; la aclaración del criterio en la Planilla sin cargar; el ícono de
 *     «Ubicar en Catastro»; un solo botón lleno en Configuración, y sin la clave de la IA para quien no administra; el
 *     foco que no queda debajo de las pestañas; el anillo celeste en oscuro; la letra del zoom del mapa grande;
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
/** Lo que suma un resultado: controlado, leído, con el PDF sin leer y estimado. */
const totE = x => x.controlado + x.leido + x.sinLeer + x.estimado;
/** El contraste entre dos colores de getComputedStyle: rgb(…) o, lo que da color-mix, color(srgb …) de 0 a 1. */
function contraste(a, b) {
  const lum = c => { const k = /^color\(srgb/.test(c) ? 1 : 255; const [r, g, bb] = c.replace(/^color\(srgb/, '').match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= k; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bb; };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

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
  for (let i = 0; i < 3; i++) L.push(leida('NO_ELEGIBLE', Object.assign({ d: { tipo_documento: 'RESOLUCION_DESESTIMA' } }, c)));
  // Al final, con su lugar fijo (no cambian el azar de lo de arriba): dos localidades inventadas que se llaman igual, en
  // departamentos lejanos, y un pueblo cuyas únicas lecturas no tienen tipo pero sí fecha (el Resumen las cuenta).
  const fijo = (localidad, dep_nombre, lat, lon) => conCoord ? { localidad, dep_nombre, lat, lon, ubicacion_aproximada: 'localidad' } : { localidad, dep_nombre };
  for (let i = 0; i < 10; i++) L.push(leida(i < 7 ? 'ELEGIBLE' : 'NO_ELEGIBLE', { d: { geo: fijo('PUEBLO GEMELO', 'TULUMBA', -30.4, -63.9) } }));
  for (let i = 0; i < 6; i++) L.push(leida(i < 1 ? 'ELEGIBLE' : 'NO_ELEGIBLE', { d: { geo: fijo('PUEBLO GEMELO', 'GENERAL ROCA', -34.6, -64.3) } }));
  // Al lado del de Tulumba, con otro departamento: se juntaría, pero el nombre está también lejos y queda aparte.
  for (let i = 0; i < 2; i++) L.push(leida('ELEGIBLE', { d: { geo: fijo('PUEBLO GEMELO', 'RIO SECO', -30.42, -63.92) } }));
  // Uno solo con ese nombre, que llega con dos departamentos a 1 km: un solo punto, que abre los dos.
  for (let i = 0; i < 5; i++) L.push(leida(i < 4 ? 'ELEGIBLE' : 'NO_ELEGIBLE', { d: { geo: fijo('PUEBLO UNICO', 'TOTORAL', -30.7, -64.0) } }));
  for (let i = 0; i < 2; i++) L.push(leida('ELEGIBLE', { d: { geo: fijo('PUEBLO UNICO', 'COLON', -30.71, -64.01) } }));
  for (let i = 0; i < 4; i++) L.push(leida('ELEGIBLE', { d: { tipo_documento: null, geo: fijo('PUEBLO SIN TIPO', 'SOBREMONTE', -29.75, -64.05) } }));
  // Un pueblo con coordenadas y sin departamento: su punto no lleva paréntesis.
  for (let i = 0; i < 2; i++) L.push(leida('ELEGIBLE', { d: { geo: conCoord ? { localidad: 'PUEBLO SIN DEPTO', lat: -31.3, lon: -63.7 } : { localidad: 'PUEBLO SIN DEPTO' } } }));
  // Con la planilla, documentos que van con la estimación de su expediente (dos cédulas y un PDF sin leer): no se cuentan
  // aparte, y la fila de su departamento los nombra así.
  if (conPlanilla) for (let i = 0; i < 3; i++) L.push(leida('SIN_DATO', { r: i < 2 ? {} : { fuente: 'texto_incompleto' },
    d: { tipo_documento: i < 2 ? 'CEDULA_NOTIFICACION' : null, sigue_estimada: true, geo: fijo('PUEBLO SIN TIPO', 'SOBREMONTE', -29.75, -64.05) } }));
  return L;
}
/** La validación de la planilla (compararConLeidas), con la muestra al azar de tantas comparadas. */
const validacion = (mc, mi) => ({ comparadas: 52, coinciden: 44, sin_comparar: 3, diferencia_mediana_anios: 1, muestra: { expedientes: 9, leidas: mc, comparadas: mc, coinciden: mi } });
function datos(o) {
  if (o.vacio) return { registros: [], resumen: {}, config: { regla: 'CORTE_FIJO', fechaCorte: '2006-01-01', margenBordeMeses: 12 } };
  const regs = o.soloCedulas ? [leida('ELEGIBLE', { d: { tipo_documento: 'CEDULA_NOTIFICACION' } }), leida('ELEGIBLE', { d: { tipo_documento: 'RESOLUCION_DESESTIMA' } })] : registrosInventados(o.conPlanilla, o.conCoord !== false);
  const resumen = { padron: { archivo: 'padron_inventado.xls', filas: 90 } };
  if (o.conPlanilla) resumen.planilla = { cargada: true, archivo: 'planilla_inventada.xlsx', cargado_en: '2026-12-01T10:00:00Z', expedientes: regs.filter(r => r.fuente === 'planilla').length + 20,
    con_lectura: 20, validacion: o.validacion || validacion(94, 86) };
  return { registros: regs, resumen, config: { regla: o.regla || 'CORTE_FIJO', fechaCorte: '2006-01-01', margenBordeMeses: o.margen != null ? o.margen : 12, fijado: '2026-11-01' } };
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
    for (const k of ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO']) o.T[k] = { controlado: 0, leido: 0, sinLeer: 0, estimado: 0 };
    for (const r of D.registros) {
      const d = r.derivado, c = P.clasificar(d), est = r.fuente === 'planilla';
      if (!d.sigue_estimada) o.total++;
      if (est && d.tramite_cerrado) o.cerr++;
      const res = !est && r.fuente !== 'texto_incompleto' && (!d.tipo_documento || /^RESOLUCION/.test(d.tipo_documento));
      if (res) o.leidas++;
      if (c === 'NO_APLICA') { if (res) o.noAplica++; continue; }
      if (d.sigue_estimada && c === 'REVISAR') continue;
      const k = /^ELEGIBLE/.test(c) ? 'ELEGIBLE' : /^NO_ELEGIBLE/.test(c) ? 'NO_ELEGIBLE' : 'SIN_DATO', ce = PP.certeza(r);
      o.T[k][ce === 'leido' && r.fuente === 'texto_incompleto' ? 'sinLeer' : ce]++; o.M++;
      const g = d.geo || {}; if (g.localidad && g.lat != null) ubicadas.add(g.localidad + '|' + g.dep_nombre);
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
      titulos: Object.fromEntries(['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'].map(k => [k, (q(`#protagonista a[data-lista="${k}"]`) || {}).title || ''])),
      respuesta: q('#protagonista').innerText, grupos, barraAria: barra ? barra.getAttribute('aria-label') : '',
      incluyeEst: !!q('#protagonista .tag.p-est'),
      mapa: vis(q('#rsDonde')), svgRol: (q('#rsDonde svg') || { getAttribute: () => null }).getAttribute('role'),
      puntos: qa('#rsDonde circle').map(c => ({ loc: c.dataset.loc, dep: c.dataset.dep, t: c.querySelector('title').textContent, r: Number(c.getAttribute('r')), clase: c.getAttribute('class'),
        tab: c.getAttribute('tabindex'), rol: c.getAttribute('role'), aria: c.getAttribute('aria-label') || '' })),
      dondeTexto: q('#rsDonde').innerText, izquierda: [...q('#rsIzq').children].filter(vis).map(e => e.id).join(','),
      deps: qa('#rsDeps a.rs-dep').map(a => ({ dep: a.dataset.dep, nombre: a.querySelector('.rs-dep-n').textContent, n: a.querySelector('.rs-dep-t').textContent, ve: vis(a), titulo: a.title })),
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
      const tot = k => totE(E.T[k]);
      control('el título es «¿Son elegibles?»', V.titulo === '¿Son elegibles?', V.titulo);
      // El total es el de todos los expedientes, como la Planilla y el mapa grande: los anulados o archivados están adentro.
      control('el encabezado dice todos los expedientes, cuántos de esos son anulados o archivados que no se cuentan, las resoluciones leídas y el corte',
        V.aviso === `${E.total.toLocaleString('es-AR')} expedientes (${E.cerr} anulados o archivados no se cuentan) · ${E.leidas} resoluciones leídas · corte: posesión anterior al 01/01/2006`, V.aviso);
      for (const k of ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO']) control(`la cifra ${k} coincide con el recuento`, num(V.cifras[k]) === tot(k), `${V.cifras[k]} / ${tot(k)}`);
      control('«incluye estimados» junto a Elegibles', V.incluyeEst);
      control('el cartel de No elegibles y de Sin fecha dice cuántos son estimados', ['NO_ELEGIBLE', 'SIN_DATO'].every(k => new RegExp(`${E.T[k].estimado.toLocaleString('es-AR').replace('.', '\\.')} estimados con la planilla`).test(V.titulos[k])),
        V.titulos.NO_ELEGIBLE + ' | ' + V.titulos.SIN_DATO);
      const sumaBarra = V.grupos.reduce((a, g) => a + g.total, 0);
      control('la barra suma los evaluables', sumaBarra === E.M, `${sumaBarra} / ${E.M}`);
      const porCert = V.grupos.every((g, i) => { const k = ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'][i], x = E.T[k];
        return (g.partes.ctrl || 0) === x.controlado && (g.partes.lei || 0) === x.leido && (g.partes.sinleer || 0) === x.sinLeer && (g.partes.est || 0) === x.estimado && g.total === totE(x); });
      control('cada resultado de la barra va partido en controlado, leído, PDF sin leer y estimado, y suma lo suyo', V.grupos.length === 3 && porCert, JSON.stringify(V.grupos.map(g => g.partes)));
      // El PDF que no se pudo leer no pasa por leído: tramo hueco, con su nombre en el cartel, en la barra y en la leyenda.
      control('Sin fecha: los PDF que no se pudieron leer van aparte, no como «leídos sin controlar»', E.T.SIN_DATO.sinLeer > 0
        && new RegExp(`${E.T.SIN_DATO.leido} leídos sin controlar, ${E.T.SIN_DATO.sinLeer} con el PDF sin leer`).test(V.titulos.SIN_DATO)
        && /Sin fecha: [\d.]+ \(.*\d+ con el PDF sin leer/.test(V.barraAria) && /hueco: PDF sin leer/.test(V.respuesta), V.titulos.SIN_DATO);
      control('la barra dice todo en su aria-label', /Elegibles: [\d.]+ \(.*controlados.*leídos sin controlar.*estimados con la planilla\)/.test(V.barraAria), V.barraAria.slice(0, 120));
      control('la leyenda nombra la certeza y la aclaración del criterio', /controlado/.test(V.respuesta) && /lleno: leído/.test(V.respuesta) && /rayado: estimado con la planilla/.test(V.respuesta)
        && /Solo la antigüedad de la posesión, según el criterio; lo demás se verifica en el trámite\./.test(V.respuesta));
      control('dice cuántas leídas no ordenan la inscripción', new RegExp(`${E.noAplica} resoluciones leídas no ordenan la inscripción \\(no se cuentan\\)`).test(V.respuesta), V.respuesta.split('\n').pop());
      control('nunca «aplicable» ni «posesión acreditada» en el Resumen', !/aplicable|posesión acreditada/i.test(await pg.innerText('#v-resumen')));
      // El borde sin controlar
      const nB = E.borde.eleg + E.borde.no;
      control('el borde sin controlar cuenta lo que dice', num(V.borde.cifra) === nB && new RegExp(`${E.borde.eleg} elegibles y ${E.borde.no} no elegibles`).test(V.borde.texto), `${V.borde.cifra} / ${nB} · ${V.borde.texto.replace(/\n/g, ' | ')}`);
      control('el borde: para quien carga, tarjeta llena con botón', /lleno/.test(V.borde.clase) && V.borde.boton && /a 12 meses o menos del corte/.test(V.borde.texto), V.borde.texto.replace(/\n/g, ' | '));
      control('el borde dice a la vista que la lista trae también los controlados', E.borde.ctrl > 0 && new RegExp(`La lista trae también los ${E.borde.ctrl} ya controlados`).test(V.borde.texto), V.borde.texto.replace(/\n/g, ' | '));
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
      control('el mapa tiene un punto por localidad ubicada', V.mapa && V.puntos.length === E.ubicadas - 1, `${V.puntos.length} / ${E.ubicadas} menos PUEBLO UNICO, que va junto`);
      control('los puntos grandes van abajo (de mayor a menor)', V.puntos.every((p, i) => !i || V.puntos[i - 1].r >= p.r));
      control('cada punto dice localidad, departamento, cuántos y el % de elegibles', V.puntos.every(p => /^[A-Z ]+( \([^()]+\))?: [\d.]+ expedientes?, \d+ % elegibles/.test(p.t)), V.puntos[0] && V.puntos[0].t);
      const sinDepto = V.puntos.find(p => p.loc === 'PUEBLO SIN DEPTO');
      control('un punto sin departamento no lleva paréntesis', !!sinDepto && /^PUEBLO SIN DEPTO: 2 expedientes, 100 % elegibles/.test(sinDepto.t), sinDepto && sinDepto.t);
      control('el mapa dice cuántos no tienen localidad en este mapa (no «sin ubicar»)', /[\d.]+ expedientes? sin localidad en este mapa/.test(V.dondeTexto) && !/sin ubicar/.test(V.dondeTexto) && /El tamaño del punto: cuántos expedientes/.test(V.dondeTexto), V.dondeTexto.split('\n').pop());
      control('el color de cada punto es el del % que dice su cartel', V.puntos.every(p => { const q = Number(p.t.match(/(\d+) % elegibles/)[1]); return p.clase === 'rs-p' + (q >= 70 ? 1 : q >= 60 ? 2 : q >= 50 ? 3 : q >= 40 ? 4 : 5); }),
        V.puntos.filter(p => { const q = Number(p.t.match(/(\d+) % elegibles/)[1]); return p.clase !== 'rs-p' + (q >= 70 ? 1 : q >= 60 ? 2 : q >= 50 ? 3 : q >= 40 ? 4 : 5); }).map(p => p.clase + ' ' + p.t).join(' | '));
      control('con el teclado: un solo punto en el orden de Tab, cada uno es un botón con su nombre', V.puntos.filter(p => p.tab === '0').length === 1 && V.puntos.every(p => p.rol === 'button' && /% elegibles/.test(p.aria)) && V.svgRol !== 'img', `${V.puntos.filter(p => p.tab === '0').length} con Tab · svg ${V.svgRol}`);
      control('el acierto: la muestra en %, con todo lo leído junto', /^\s*91 %/.test(V.acierto || '') && /94 comparadas de la muestra al azar/.test(V.acierto) && /En todo lo leído: 85 % de 52 \(no es al azar\)/.test(V.acierto), (V.acierto || '').replace(/\n/g, ' | '));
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
      control('«Ver cuáles» abre «En el borde»: la cifra más los controlados que la tarjeta nombra', xb.hash === '#expedientes' && xb.n === E.borde.todos && xb.n === num(V.borde.cifra) + E.borde.ctrl, `${xb.n} / ${E.borde.todos} (sin controlar ${nB})`);
      const nomPaso = { PDF: 'sin PDF', LEER: 'para leer', CONTROLAR: 'para controlar', PADRON: 'para confirmar en el Padrón' };
      control('el pie nombra los pasos que no son cero', V.pieListas.length === Object.keys(nomPaso).filter(p => E.pasos[p]).length
        && V.pieListas.every(([l, t]) => num(t) === E.pasos[l.slice(5)] && t.endsWith(nomPaso[l.slice(5)])) && /^Para afinar la respuesta: /.test(V.pie) && /Cargar y cruzar$/.test(V.pie), V.pie);
      for (const [l] of V.pieListas) {
        const x = await tocarYContar(pg, `#rsPie a[data-lista="${l}"]`);
        control(`el pie: ${l} abre la lista con ${E.pasos[l.slice(5)]}`, x.hash === '#expedientes' && x.n === E.pasos[l.slice(5)], String(x.n));
      }
      // Cada punto y cada departamento llevan al mapa grande, con su filtro, y abren lo que cuentan.
      const enMapa = () => pg.evaluate(() => { const t = document.getElementById('subMapa').textContent, f = t.match(/· ([\d.]+) no se cuentan?/);
        return { n: Number(document.querySelector('#subMapa b').textContent.replace(/\./g, '')), fuera: f ? Number(f[1].replace(/\./g, '')) : 0, texto: t,
          dep: document.getElementById('fDep').value, loc: document.getElementById('fLoc').value, hash: location.hash }; });
      const tocar = async (sel, i) => { await irA(pg, 'resumen'); await pg.evaluate(([sel, i]) => document.querySelectorAll(sel)[i].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })), [sel, i]); await pg.waitForTimeout(450); return enMapa(); };
      const malPuntos = [];
      for (let i = 0; i < V.puntos.length; i++) {
        const p = V.puntos[i], m = p.t.match(/: ([\d.]+) expedientes?, (\d+) % elegibles/), en = num(m[1]), x = await tocar('#rsDonde circle', i);
        // El % del cartel está redondeado: las elegibles de verdad quedan a menos de medio punto.
        if (x.hash !== '#mapa' || x.loc !== p.loc || x.dep !== p.dep || Math.abs(x.n - en * Number(m[2]) / 100) > en / 200 + 1e-9) malPuntos.push(`${p.t} → ${x.n} (${x.dep}/${x.loc})`);
      }
      control('cada punto abre el mapa grande con las elegibles de esa localidad y de su departamento', V.puntos.length > 0 && !malPuntos.length, malPuntos.slice(0, 3).join(' | '));
      const gemelos = V.puntos.filter(p => p.loc === 'PUEBLO GEMELO');
      control('localidades con el mismo nombre en departamentos distintos: un punto por departamento, cada uno con lo suyo', gemelos.length === 3 && new Set(gemelos.map(p => p.dep)).size === 3
        && gemelos.some(p => /PUEBLO GEMELO \(Tulumba\): 10 expedientes, 70 % elegibles/.test(p.t)) && gemelos.some(p => /PUEBLO GEMELO \(General Roca\): 6 expedientes, 17 % elegibles/.test(p.t))
        && gemelos.some(p => /PUEBLO GEMELO \(Río Seco\): 2 expedientes, 100 % elegibles/.test(p.t)), gemelos.map(p => p.t).join(' | '));
      const unico = V.puntos.filter(p => p.loc === 'PUEBLO UNICO');
      control('una localidad que llega con dos departamentos cercanos: un solo punto, que abre los dos', unico.length === 1 && unico[0].dep === '' && /^PUEBLO UNICO \(Totoral y Colón\): 7 expedientes, 86 % elegibles/.test(unico[0].t), unico.map(p => `${p.t} [${p.dep}]`).join(' | '));
      const iSinTipo = V.puntos.findIndex(p => p.loc === 'PUEBLO SIN TIPO'), xs = iSinTipo < 0 ? null : await tocar('#rsDonde circle', iSinTipo);
      control('un lugar con solo lecturas sin tipo (con fecha): el punto abre el mapa con su filtro puesto', xs && xs.loc === 'PUEBLO SIN TIPO' && xs.n === 4, xs && `${xs.loc} · ${xs.texto}`);
      const malDeps = [];
      for (let i = 0; i < V.deps.length; i++) { const d = V.deps[i], x = await tocar('#rsDeps a.rs-dep', i);
        if (x.hash !== '#mapa' || x.dep !== d.dep || x.n - x.fuera !== num(d.n)) malDeps.push(`${d.nombre} ${d.n} → ${x.texto}`); }
      control('cada departamento abre el mapa con ese departamento: lo que dice la fila más lo que «no se cuenta», a la vista', V.deps.length > 0 && !malDeps.length, malDeps.slice(0, 3).join(' | '));
      const dFuera = V.deps.find(d => /no se cuentan?/.test(d.titulo));
      control('la fila de un departamento dice en su cartel cuántos no se cuentan', !!dFuera, dFuera && dFuera.titulo);
      const dDoc = V.deps.find(d => d.dep === 'SOBREMONTE');
      control('la fila de un departamento nombra aparte los documentos que van con la estimación de su expediente',
        !!dDoc && /El mapa trae también 3 que no se cuentan: 3 documentos que van con la estimación de su expediente$/.test(dDoc.titulo), dDoc && dDoc.titulo);
      await tocar('#rsDeps a.rs-dep', 0);
      await irA(pg, 'resumen');
      await pg.click('#rsDonde a[data-accion="mapa-grande"]'); await pg.waitForTimeout(450);
      const xg = await enMapa();
      control('«Abrir el mapa grande» abre toda la provincia, sin el filtro que había', xg.hash === '#mapa' && !xg.dep && !xg.loc && xg.n === D.registros.length && !/ de /.test(xg.texto.split('·')[0]), xg.texto);
      await pg.click('#agrupar2 .chip[data-g="departamento"]'); await pg.waitForTimeout(400);
      const porLugar = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('#ranking2 .item[data-lugar]')].map(x => [x.dataset.lugar, x.querySelector('.cifra').textContent])));
      const malLugar = V.deps.filter(d => { const m = (porLugar[d.dep] || '').match(/^([\d.]+)\s*elegibles? de ([\d.]+)$/), e = num((d.titulo.match(/: ([\d.]+) elegibles?,/) || [])[1]);
        return !m || num(m[1]) !== e || num(m[2]) !== num(d.n); }).map(d => `${d.nombre}: fila ${d.n} (${(d.titulo.match(/: ([\d.]+) elegibles?,/) || [])[1]} elegibles) · Por lugar ${porLugar[d.dep]}`);
      control('el mapa grande, «Por lugar» por departamento: el total y las elegibles de cada fila del Resumen', V.deps.length > 0 && !malLugar.length, malLugar.slice(0, 3).join(' | '));
      await pg.click('#agrupar2 .chip[data-g="localidad"]'); await pg.waitForTimeout(200);
      control('la línea del mapa dice «sin parcela», no «sin ubicar»', /[\d.]+ sin parcela, cuentan en «Por lugar»/.test(xg.texto) && !/sin ubicar/.test(xg.texto), xg.texto);
      // Con el teclado: Tab entra al mapa una vez, las flechas pasan de un punto a otro y Enter abre.
      await irA(pg, 'resumen');
      await pg.focus('#rsDonde circle[tabindex="0"]'); await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(100);
      const fk = await pg.evaluate(() => { const a = document.activeElement, cs = [...document.querySelectorAll('#rsDonde circle')], f = document.querySelector('#rsDonde .rs-foco');
        return { i: cs.indexOf(a), tabs: cs.filter(c => c.getAttribute('tabindex') === '0').length, loc: a.dataset && a.dataset.loc, foco: f && !f.classList.contains('oculto') ? f.textContent : '' }; });
      await pg.keyboard.press('Enter'); await pg.waitForTimeout(450);
      const xk = await enMapa();
      control('con el teclado: la flecha pasa al punto siguiente, dice cuál es, y Enter lo abre', fk.i === 1 && fk.tabs === 1 && fk.foco.startsWith(V.puntos[1].t) && xk.hash === '#mapa' && xk.loc === fk.loc, JSON.stringify(fk) + ' → ' + xk.loc);
      await irA(pg, 'resumen');
      // El anillo del foco va aparte del punto (separado por su borde) y se ve en los puntos de «70 % o más», que en claro
      // son del mismo azul que el foco: 3:1 o más contra la separación y contra el mapa, en claro y en oscuro.
      const iP1 = V.puntos.findIndex(p => p.clase === 'rs-p1');
      await pg.focus('#rsDonde circle[tabindex="0"]'); await pg.keyboard.press('Home');
      for (let k = 0; k < iP1; k++) await pg.keyboard.press('ArrowRight');
      for (const t of ['claro', 'oscuro']) {
        await pg.evaluate(t => document.documentElement.setAttribute('data-tema', t), t); await pg.waitForTimeout(120);
        const an = await pg.evaluate(() => { const c = document.activeElement, a = document.querySelector('#rsDonde .rs-anillo'); if (!a || !c.matches('circle')) return null; const cs = getComputedStyle(c), as = getComputedStyle(a);
          return { clase: c.getAttribute('class'), ve: !a.classList.contains('oculto') && as.display !== 'none', cx: a.getAttribute('cx') === c.getAttribute('cx') && a.getAttribute('cy') === c.getAttribute('cy'),
            r: Number(c.getAttribute('r')), rc: parseFloat(cs.strokeWidth), ra: Number(a.getAttribute('rx')), ancho: parseFloat(as.strokeWidth), anillo: as.stroke, separa: cs.stroke,
            mapa: getComputedStyle(document.querySelector('#rsDonde .rs-deps-mapa path')).fill }; });
        if (!an) { control(`en ${t}, el anillo del foco de un punto de 70 % o más se ve aparte, a 3:1 o más`, false, 'no hay anillo aparte del punto'); continue; }
        const aparte = an.ra - an.ancho / 2 >= an.r + an.rc / 2 - 0.05, c1 = contraste(an.anillo, an.separa), c2 = contraste(an.anillo, an.mapa);
        control(`en ${t}, el anillo del foco de un punto de 70 % o más se ve aparte, a 3:1 o más`, iP1 >= 0 && an.clase === 'rs-p1' && an.ve && an.cx && aparte && c1 >= 3 && c2 >= 3,
          `${an.clase} · anillo ${an.anillo} r ${an.ra} (punto ${an.r}) · contra el borde ${c1.toFixed(2)}, contra el mapa ${c2.toFixed(2)}`);
        if (t === 'claro' && o.capturas) await pg.locator('#rsDonde').screenshot({ path: path.join(o.capturas, 'foco_anillo_claro.png') });
        if (t === 'oscuro' && o.capturas) await pg.locator('#rsDonde').screenshot({ path: path.join(o.capturas, 'foco_anillo_oscuro.png') });
      }
      await pg.evaluate(() => document.documentElement.setAttribute('data-tema', 'claro'));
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
        control('Consulta: las cifras son las mismas', num(V.cifras.ELEGIBLE) === totE(E.T.ELEGIBLE));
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
      control('sin planilla: el encabezado dice los expedientes, las leídas y el corte, sin anulados', V.aviso === `${E.total} expedientes · ${E.leidas} resoluciones leídas · corte: posesión anterior al 01/01/2006`, V.aviso);
      control('sin planilla: ni «rayado», ni «incluye estimados», ni acierto', !/rayado/.test(V.respuesta) && !V.incluyeEst && V.acierto === null);
      control('sin planilla: las cifras coinciden', ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'].every(k => num(V.cifras[k]) === totE(E.T[k])));
      control('sin planilla: el borde son leídos sin controlar', /leídos sin controlar, a 12 meses o menos del corte/.test(V.borde.texto) && /Controlarlos contra el PDF lo confirma/.test(V.borde.texto), V.borde.texto.replace(/\n/g, ' | '));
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
      control('con el plazo móvil, el borde nombra la fecha límite, no un corte', /a 12 meses o menos de la fecha límite \(\d\d\/\d\d\/\d{4}\)/.test(V.borde.texto) && !/corte/.test(V.borde.texto), V.borde.texto.replace(/\n/g, ' | '));
      await pg.context().close();
    }
    // ── 3c. Con margen 0, el borde es justo la fecha del corte ──
    {
      const pg = await abrir(nav, { rol: 'editor', D: datos({ conPlanilla: false, margen: 0 }), ancho: 1360 });
      const V = await leerResumen(pg);
      control('con margen 0, el borde dice «justo en la fecha del corte»', /justo en la fecha del corte/.test(V.borde.texto) && !/menos de|0 meses/.test(V.borde.texto), V.borde.texto.replace(/\n/g, ' | '));
      await pg.context().close();
    }
    // ── 3d. La Planilla dice el borde con la misma frase que el Resumen ──
    for (const [regla, margen, espera] of [['CORTE_FIJO', 12, /^a 12 meses o menos del corte$/], ['PLAZO_MOVIL', 12, /^a 12 meses o menos de la fecha límite \(\d\d\/\d\d\/\d{4}\)$/],
      ['CORTE_FIJO', 0, /^justo en la fecha del corte$/]]) {
      const pg = await abrir(nav, { rol: 'admin', D: datos({ conPlanilla: true, regla, margen }), ancho: 1360 });
      const V = await leerResumen(pg), aclara = await pg.evaluate(() => document.getElementById('siaAclara').textContent);
      const frase = (aclara.match(/en el borde, (.*?): la resolución puede cambiar el resultado/) || [])[1] || '';
      control(`la Planilla (${regla}, margen ${margen}) dice el borde como el Resumen: «${frase}»`, espera.test(frase) && V.borde.texto.includes(frase), aclara.slice(0, 160));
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
      control('la cédula no es una resolución leída: no se cuenta como leída ni como «no ordena»', /^2 expedientes · 1 resolución leída · /.test(V.aviso) && /1 resolución leída no ordena la inscripción \(no se cuenta\)/.test(V.respuesta), V.aviso + ' | ' + V.respuesta.replace(/\n/g, ' | '));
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
      else control('vacío (Consulta): «Todavía no hay datos», sin botones y sin la planilla de trámites, que el kit no tiene', V.vacio && /Todavía no hay datos/.test(V.vacioTexto) && !V.botonesVacio.length && !/planilla/.test(V.vacioTexto), V.vacioTexto.replace(/\n+/g, ' '));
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
        control('suelto y sin datos: sin «¿Qué quiere decir cada estado?» del Padrón, que no hay', await pg.evaluate(() => document.getElementById('padronQue').classList.contains('oculto')));
        await pg.setInputFiles('#file', archivo); await pg.waitForTimeout(900); await irA(pg, 'resumen');
        const V = await leerResumen(pg);
        control('suelto con un archivo: el encabezado nombra el archivo y las cifras aparecen', /^archivo resultados_inventados\.json · /.test(V.aviso) && num(V.cifras.ELEGIBLE) > 0, V.aviso);
        await foto(pg, o.capturas, 'suelto_1360');
        control('sin errores de JavaScript (suelto)', !errores.length, errores.slice(0, 4).join(' | '));
        await ctx.close();
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    }
    // ── 8b. Suelto con una copia que trae la planilla y su criterio: con otro criterio, el acierto que trae no se muestra ──
    {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-resumen-'));
      try {
        const D = datos({ conPlanilla: true }), archivo = path.join(tmp, 'copia_inventada.json');
        fs.writeFileSync(archivo, JSON.stringify({ sistema: 'Relevamiento Ley Pierri', fecha: '2026-11-01T10:00:00Z', resumen: D.resumen, config: D.config, resultados: D.registros }));
        const ctx = await nav.newContext({ viewport: { width: 1360, height: 1000 } }), pg = await ctx.newPage(), errores = [];
        pg.on('pageerror', e => errores.push(e.message));
        await ctx.route(/^https?:\/\//, r => r.abort());
        await pg.goto('file://' + path.join(R, 'tablero_pierri.html').replace(/\\/g, '/') + '#resumen'); await pg.waitForTimeout(600);
        await pg.setInputFiles('#file', archivo); await pg.waitForTimeout(1200); await irA(pg, 'resumen');
        const regla = async v => { await pg.evaluate(v => { const e = document.getElementById('regla'); e.value = v; e.dispatchEvent(new Event('change')); }, v); await pg.waitForTimeout(600); await irA(pg, 'resumen'); return (await leerResumen(pg)).acierto || ''; };
        const a0 = (await leerResumen(pg)).acierto || '';
        control('suelto con la copia: el acierto que trae, con su criterio', /^\s*91 %/.test(a0) && /En todo lo leído: 85 % de 52/.test(a0), a0.replace(/\n/g, ' | '));
        const a1 = await regla('PLAZO_MOVIL');
        control('suelto con otro criterio: el acierto no se muestra, dice con qué criterio se midió', /se midió con el criterio de la copia \(posesión anterior al 01\/01\/2006\); con este criterio se vuelve a medir en la web/.test(a1) && !/%/.test(a1), a1.replace(/\n/g, ' | '));
        const a2 = await regla('CORTE_FIJO');
        control('suelto, de vuelta al criterio de la copia: el acierto vuelve', /^\s*91 %/.test(a2), a2.replace(/\n/g, ' | '));
        control('sin errores de JavaScript (suelto con la copia)', !errores.length, errores.slice(0, 4).join(' | '));
        await ctx.close();
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    }
    // ── 9. Lo demás de la revisión: la ficha, la lista, la Planilla, Configuración, el foco y el mapa grande ──
    {
      const D = datos({ conPlanilla: true });
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 });
      const vis = sel => pg.evaluate(sel => { const e = document.querySelector(sel); return !!(e && e.offsetParent && e.getBoundingClientRect().height); }, sel);
      // La ficha de una leída sin controlar: «Leído» lleno del color de leído y sin tilde (la tilde y el oscuro son de controlado).
      const unaLeida = D.registros.find(r => r.fuente === 'texto' && r.derivado.tipo_documento === 'RESOLUCION_INSCRIPCION' && !r.derivado.revision && !r.control_ia && !r.planilla_estimaba);
      await irA(pg, 'expedientes'); await pg.fill('#buscar', unaLeida.derivado.expediente); await pg.waitForTimeout(450);
      await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(300);
      const pasos = await pg.evaluate(() => [...document.querySelectorAll('#filas tr.det .escalera .esc')].map(e => ({ cls: e.className, t: e.textContent, fondo: getComputedStyle(e).backgroundColor })));
      const lei = pasos.find(e => /^Leído/.test(e.t));
      control('la ficha: «Leído» va lleno del color de leído y sin tilde, distinto de «controlado»', !!lei && /\blei\b/.test(lei.cls) && !/✓/.test(lei.t) && lei.fondo === 'rgb(85, 101, 122)', JSON.stringify(pasos));
      const unEst = D.registros.find(r => r.fuente === 'planilla' && !r.derivado.tramite_cerrado && !r.leida_aparte);
      await pg.fill('#buscar', unEst.derivado.expediente); await pg.waitForTimeout(450);
      await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(300);
      const pasosEst = await pg.evaluate(() => [...document.querySelectorAll('#filas tr.det .escalera .esc')].map(e => e.textContent));
      control('la ficha de un estimado: «Estimado» sin tilde (la tilde es solo de controlado)', pasosEst[0] === 'Estimado' && !pasosEst.some(t => /✓/.test(t)), pasosEst.join(' → '));
      await pg.fill('#buscar', ''); await pg.waitForTimeout(450);
      const enlaces = await pg.evaluate(() => [...document.querySelectorAll('#filas .ver-mapa')].map(a => a.textContent));
      control('la lista: lo que no está en el mapa lo dice así, nunca «sin ubicar»', enlaces.includes('no está en el mapa') && !enlaces.some(t => /sin ubicar/.test(t)), [...new Set(enlaces)].join(' | '));
      // La Planilla (en el kit no está en el menú, pero se dibuja igual): la aclaración del criterio y la ubicación.
      const pla = await pg.evaluate(() => ({ vacia: document.getElementById('siaVacia').textContent.replace(/\s+/g, ' '), ubic: document.getElementById('siaCatastroCuerpo').textContent }));
      control('la Planilla sin cargar dice que estima solo por la antigüedad de la posesión, según el criterio', /elegible o no elegible por la antigüedad de la posesión, según el criterio en uso/.test(pla.vacia), pla.vacia.slice(0, 200));
      // Las rayas de «elegibles sin resolución» (más claras y ralas que «con resolución») llegan a 3:1 contra la tarjeta.
      const rayas = await pg.evaluate(() => { const t = document.querySelector('#v-planilla .sp-tarjeta'), i = document.createElement('i');
        i.className = 'sp-c-e2'; i.style.cssText = 'background:var(--c);display:block;width:4px;height:4px'; t.append(i); const c = getComputedStyle(i).backgroundColor; i.remove();
        return { c, fondo: getComputedStyle(t).backgroundColor }; });
      control('la Planilla: las rayas de «elegibles sin resolución» a 3:1 o más contra la tarjeta', contraste(rayas.c, rayas.fondo) >= 3, `${rayas.c} sobre ${rayas.fondo}: ${contraste(rayas.c, rayas.fondo).toFixed(2)}`);
      control('la Planilla: lo ubicado por la localidad no se dibuja en el mapa grande (el del Resumen sí)', /por la localidad \(aproximado: el mapa grande no lo dibuja\)/.test(pla.ubic), pla.ubic.replace(/\s+/g, ' ').slice(0, 200));
      // «Ubicar en Catastro lo que falta» no pierde el ícono después de tocarlo.
      await pg.evaluate(() => document.getElementById('btnSIAUbicar').click()); await pg.waitForTimeout(800);
      const ub = await pg.evaluate(() => { const b = document.getElementById('btnSIAUbicar'); return { svg: !!b.querySelector('svg'), t: (b.querySelector('span') || {}).textContent }; });
      control('«Ubicar en Catastro lo que falta» conserva el ícono y el texto después de usarlo', ub.svg && ub.t === 'Ubicar en Catastro lo que falta', JSON.stringify(ub));
      // Configuración: un solo botón principal lleno.
      await irA(pg, 'config');
      const llenos = await pg.evaluate(() => [...document.querySelectorAll('#v-config button')].filter(b => b.offsetParent && b.getBoundingClientRect().height && !b.classList.contains('sec') && !b.classList.contains('chip')).map(b => b.textContent.trim()));
      control('Configuración: un solo botón principal lleno', llenos.length <= 1, llenos.join(' | '));
      const cuidado = await pg.evaluate(() => document.querySelector('#conCuidado summary').textContent);
      control('Configuración (administrador): «Con cuidado» nombra los dos', cuidado === 'Con cuidado: volver a leer todo o empezar de cero', cuidado);
      // El mapa grande: el + y el − con la letra de la página, y el enlace de la atribución en el azul.
      await irA(pg, 'mapa'); await pg.waitForTimeout(500);
      const lf = await pg.evaluate(() => { const z = document.querySelector('.leaflet-control-zoom-in'), a = document.querySelector('.leaflet-control-attribution a');
        return { letra: z ? getComputedStyle(z).fontFamily : '', color: a ? getComputedStyle(a).color : '' }; });
      control('el mapa grande: el zoom en Plus Jakarta Sans y la atribución en el azul de la marca', /Plus Jakarta Sans/.test(lf.letra) && lf.color === 'rgb(0, 69, 127)', JSON.stringify(lf));
      await pg.evaluate(() => document.documentElement.setAttribute('data-tema', 'oscuro')); await pg.waitForTimeout(150);
      const ley = await pg.evaluate(() => { const fondo = e => { for (let x = e; x; x = x.parentElement) { const b = getComputedStyle(x).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(b)) return b; } return 'rgb(255, 255, 255)'; };
        const n = document.querySelector('#leyendaMapa .pm-n'), e = document.querySelector('#leyendaDep .escala-dep');
        return { n: getComputedStyle(n).backgroundColor, fn: fondo(n.parentElement), esc: (getComputedStyle(e).boxShadow.match(/rgba?\([^)]*\)/) || [''])[0], fe: fondo(e.parentElement) }; });
      const cn = contraste(ley.n, ley.fn), ce = ley.esc ? contraste(ley.esc, ley.fe) : 0;
      control('en oscuro, la leyenda del mapa grande: No elegible y la escala de los departamentos a 3:1 o más contra la tarjeta', cn >= 3 && ce >= 3, `No elegible ${ley.n} ${cn.toFixed(2)} · escala ${ley.esc} ${ce.toFixed(2)}`);
      await pg.evaluate(() => document.documentElement.setAttribute('data-tema', 'claro'));
      // Con Tab a 760 px, lo que toma el foco no queda debajo de las pestañas de abajo.
      for (const w of [760, 390]) {
        await pg.setViewportSize({ width: w, height: 1000 }); await irA(pg, 'resumen');
        await pg.evaluate(() => { if (document.activeElement) document.activeElement.blur(); window.scrollTo(0, 0); });
        const tapados = [];
        for (let k = 0; k < 60; k++) {
          await pg.keyboard.press('Tab');
          const x = await pg.evaluate(() => { const a = document.activeElement; if (!a || a === document.body || a.closest('nav')) return null;
            const r = a.getBoundingClientRect(), m = document.querySelector('nav .menu').getBoundingClientRect(); return r.height && r.bottom > m.top + 1 ? (a.id || a.textContent.trim().slice(0, 30)) : null; });
          if (x) tapados.push(x);
        }
        control(`a ${w} px, con Tab ningún foco queda debajo de las pestañas`, !tapados.length, tapados.slice(0, 4).join(' | '));
      }
      // En oscuro, el anillo del foco es el celeste (la marca oscura no llega a 3:1 sobre la tarjeta).
      await pg.setViewportSize({ width: 1360, height: 1000 }); await irA(pg, 'resumen');
      await pg.evaluate(() => { document.documentElement.setAttribute('data-tema', 'oscuro'); document.getElementById('resExcel').focus(); });
      let anillo = '';
      for (let k = 0; k < 6 && !anillo; k++) { await pg.keyboard.press('Tab'); anillo = await pg.evaluate(() => document.activeElement.matches('a.rs-cifra') ? getComputedStyle(document.activeElement).outlineColor : ''); }
      control('en oscuro, el anillo del foco es celeste', anillo === 'rgb(108, 174, 229)', anillo);
      control('sin errores de JavaScript (lo demás de la revisión)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 10. Configuración para quien no administra: sin la clave de la IA; Consulta, sin «Lectura con IA» ──
    for (const rol of ['editor', 'veedor']) {
      const pg = await abrir(nav, { rol, D: datos({ conPlanilla: false }), ancho: 1360 });
      await irA(pg, 'config');
      const c = await pg.evaluate(() => { const v = id => { const e = document.getElementById(id); return !!(e && e.offsetParent && e.getBoundingClientRect().height); };
        return { clave: v('apiKey'), version: v('modelo'), panel: v('panelApp'), leer: v('btnCompletar') }; });
      if (rol === 'editor') control('Configuración (Revisión): sin la clave ni la versión de la IA, con «Leer con IA…»', !c.clave && !c.version && c.leer, JSON.stringify(c));
      if (rol === 'editor') { const cuidado = await pg.evaluate(() => document.querySelector('#conCuidado summary').textContent);
        control('Configuración (Revisión): «Con cuidado» nombra solo lo que puede hacer', cuidado === 'Con cuidado: volver a leer todo', cuidado); }
      else control('Configuración (Consulta): sin el panel de la IA', !c.panel && !c.clave, JSON.stringify(c));
      control(`sin errores de JavaScript (Configuración, ${ROL[rol]})`, !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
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
