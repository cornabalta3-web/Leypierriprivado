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
 *   - el mapa (Leaflet, servido desde web/vendor, con las teselas del fondo contestadas acá) pinta cada departamento con
 *     la clase que le toca según un recuento hecho acá (quintiles redondeados de los elegibles, de claro a oscuro; sin
 *     expedientes, gris), con la leyenda de los rangos y el cartel «Capital: N elegibles de M evaluables (P %)»;
 *   - la rueda acerca el mapa solo después de hacer clic en él (antes, baja la página); en el teléfono, un dedo mueve la
 *     página hasta que se toca el mapa;
 *   - al tocar un departamento (en el mapa o en su fila de «Por departamento») el encuadre llega a él y están todos sus
 *     expedientes con la parcela ubicada, ninguno de otro, con el color del resultado y la marca de la certeza (lo cuenta
 *     un gancho de prueba y se mira el color de los píxeles); los que solo tienen la localidad van en una burbuja por
 *     localidad, con la cantidad y la composición: con pocos se abre como una flor (en metros, con el radio acotado) y con
 *     muchos abre la lista; tocar un punto abre su ficha; se acerca y se mueve con los botones, la rueda, arrastrando y el
 *     teclado; «‹ Toda la provincia» y Esc vuelven; «Abrir en el mapa grande» abre el mapa con ese departamento;
 *   - el tema cambiado con el Resumen escondido, y la nitidez con densidad 2 y 3;
 *   - con 50.000 expedientes (15.000 en Capital, la mitad solo con la localidad) el Resumen no traba la página y Capital
 *     se abre en menos de 1 s;
 *   - sin Leaflet (suelto y sin internet) queda el dibujo de la provincia, sin puntos, con un aviso de una línea;
 *   - los departamentos suman lo mismo que la respuesta, con el nombre bien escrito, y «Ver los N» muestra todos;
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
  else if (y < 0.9) Object.assign(g, { lat: lat + (azar() - 0.5) * 0.14, lon: lon + (azar() - 0.5) * 0.14 });   // la parcela, alrededor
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
/**
 * Muchos expedientes en Capital, para medir el mapa: la mitad con la ubicación aproximada de la localidad (todos en
 * el mismo punto: una burbuja) y la otra mitad repartidos por la ciudad; de los tres resultados y las tres certezas.
 */
function registrosCapital(n) {
  const L = [], res = ['ELEGIBLE', 'ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'];
  for (let i = 0; i < n; i++) {
    const g = { localidad: 'CORDOBA', dep_nombre: 'CAPITAL' };
    if (i % 2) Object.assign(g, { lat: -31.42, lon: -64.19, ubicacion_aproximada: 'localidad' });
    else Object.assign(g, { lat: -31.416 + (azar() - 0.5) * 0.19, lon: -64.184 + (azar() - 0.5) * 0.22 });   // adentro de Capital
    const estado = res[i % 4], k = i % 10;
    if (k < 7) { const r = planilla(estado); r.derivado.geo = g; L.push(r); }
    else { const r = leida(estado, k === 9 ? { d: { revision: { revisado: true } } } : {}); r.derivado.geo = g; L.push(r); }
  }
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
async function abrir(nav, { rol, D, ancho, oscuro, quieto, dedo, densidad }) {
  const ctx = await nav.newContext(Object.assign({ viewport: { width: ancho, height: dedo ? 780 : 1000 }, colorScheme: oscuro ? 'dark' : 'light', reducedMotion: quieto ? 'reduce' : 'no-preference' },
    dedo ? { hasTouch: true, isMobile: true } : {}, densidad ? { deviceScaleFactor: densidad } : {}));
  const pg = await ctx.newPage(); pg.errores = [];
  pg.on('pageerror', e => pg.errores.push(e.message));
  pg.on('dialog', d => d.dismiss());
  await ctx.route(/^https?:\/\//, r => r.abort());
  const LEAF = path.join(R, 'web', 'vendor', 'leaflet');
  await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.js/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(LEAF, 'leaflet.js')) }));
  await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.css/, r => r.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(LEAF, 'leaflet.css')) }));
  // El fondo del mapa (las teselas del IGN) lo contesta la prueba: un cuadrado claro con una grilla. Nada sale a internet.
  pg.teselas = 0;
  await ctx.route(/^https:\/\/wms\.ign\.gob\.ar\//, r => { pg.teselas++; return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: TESELA }); });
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
const TESELA = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#ECEBE6"/><path d="M0 .5H256M.5 0V256" stroke="#C9C7C0"/><path d="M0 128H256M128 0V256M40 0L90 256M0 190L256 150" stroke="#DAD8D2" fill="none"/></svg>';
async function irA(pg, h) { await pg.evaluate(h => { location.hash = h; }, h); await pg.waitForTimeout(350); }
/** El recuento independiente, hecho en la página con las funciones del sistema sobre los mismos registros que mandó la prueba. */
function recuento(pg, D) {
  return pg.evaluate(D => {
    const P = window.PierriCore, PP = window.PierriPasos;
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
      if (/_BORDE$/.test(c)) { o.borde.todos++; if (ce === 'controlado') o.borde.ctrl++; else o.borde[k === 'ELEGIBLE' ? 'eleg' : 'no']++; }
    }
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
      mapa: vis(q('#rsDonde')),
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

// ───────────────────────────── El mapa por departamento ─────────────────────────────
/** El nombre de un departamento, comparable: sin tildes ni puntos, en mayúsculas, «Gral.» y «Pte.» escritos enteros. */
const claveNom = n => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\./g, '').replace(/\s+/g, ' ').trim()
  .replace(/^GRAL /, 'GENERAL ').replace(/^PTE /, 'PRESIDENTE ');
/** Un número redondo, como dice la regla de la leyenda: de 1 a 9 tal cual; más, dos cifras (de 5 en 5 desde 20). */
function lindo(x) { if (x < 10) return Math.max(1, Math.round(x)); const p = 10 ** (Math.floor(Math.log10(x)) - 1), m = x / p, k = m >= 20 ? 5 : 1; return Math.round(m / k) * k * p; }
/** Los cortes esperados: quintiles de los departamentos con elegibles, redondeados, sin repetir y por debajo del mayor. */
function cortesEsperados(valores) {
  const v = valores.filter(x => x > 0).sort((a, b) => a - b); if (!v.length) return [];
  const q = p => { const i = (v.length - 1) * p, a = Math.floor(i), b = Math.ceil(i); return v[a] + (v[b] - v[a]) * (i - a); }, out = [];
  for (const p of [0.2, 0.4, 0.6, 0.8]) { const c = lindo(q(p)); if (c < v[v.length - 1] && (!out.length || c > out[out.length - 1])) out.push(c); }
  return out;
}
const claseEsperada = (e, cortes) => { let i = 0; while (i < cortes.length && e > cortes[i]) i++; return i + 1; };
const ar = n => Number(n).toLocaleString('es-AR');
/**
 * Por departamento, contado acá con clasificar y certeza: evaluables, resultados, los elegibles estimados, los que
 * tienen la parcela ubicada (un punto cada uno), los que solo tienen la localidad (por localidad) y los sin coordenadas.
 */
function recuentoDeps(pg, D) {
  return pg.evaluate(D => {
    const P = window.PierriCore, PP = window.PierriPasos, deps = {};
    const clave = n => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\./g, '').replace(/\s+/g, ' ').trim()
      .replace(/^GRAL /, 'GENERAL ').replace(/^PTE /, 'PRESIDENTE ');
    for (const r of D.registros) {
      const d = r.derivado, c = P.clasificar(d); if (c === 'NO_APLICA' || (d.sigue_estimada && c === 'REVISAR')) continue;
      const g = d.geo || {}; if (!g.dep_nombre) continue;
      const k = clave(g.dep_nombre), x = deps[k] || (deps[k] = { n: 0, e: 0, no: 0, s: 0, eEst: 0, puntos: {}, aprox: {}, sinCoord: 0 });
      const res = /^ELEGIBLE/.test(c) ? 'ELEGIBLE' : /^NO_ELEGIBLE/.test(c) ? 'NO_ELEGIBLE' : 'SIN_DATO';
      x.n++; x[{ ELEGIBLE: 'e', NO_ELEGIBLE: 'no', SIN_DATO: 's' }[res]]++; if (res === 'ELEGIBLE' && r.fuente === 'planilla') x.eEst++;
      const p = { res, cert: PP.certeza(r), exp: d.expediente, lat: g.lat, lon: g.lon };
      if (g.lat == null || g.lon == null) x.sinCoord++;
      else if (g.ubicacion_aproximada) { const a = x.aprox[g.localidad || ''] || (x.aprox[g.localidad || ''] = { n: 0, e: 0, no: 0, s: 0, hashes: {} });
        a.n++; a[{ ELEGIBLE: 'e', NO_ELEGIBLE: 'no', SIN_DATO: 's' }[res]]++; a.hashes[r.hash] = p; }
      else x.puntos[r.hash] = p;
    }
    return deps;
  }, D);
}
/** Lo que hay en el mapa (el gancho de prueba del Tablero) y los colores del tema, para comparar. */
function estado(pg) {
  return pg.evaluate(() => {
    const e = window.PierriMapaResumen.estado(), css = getComputedStyle(document.documentElement), v = t => css.getPropertyValue(t).trim().toUpperCase();
    e.tok = {}; for (const t of ['eleg', 'no-eleg', 'sin-fecha']) for (const s of ['', '-osc', '-tinte']) e.tok[t + s] = v(`--${t}${s}`);
    e.tok.blanco = v('--blanco'); e.tok.texto = v('--texto'); for (let i = 0; i <= 5; i++) e.tok['dep-' + i] = v('--dep-' + i);
    const q = s => document.querySelector(s), cab = q('#rsDondeCab'), tip = [...document.querySelectorAll('#rsMapaL .leaflet-tooltip')].pop(), av = q('#rsMapaAviso'), c = q('#rsMapaL');
    e.cab = cab ? cab.innerText : ''; e.cabTexto = cab ? cab.textContent.replace(/\s+/g, ' ') : ''; e.nota = (q('#rsMapaNota') || {}).textContent || '';
    e.ley = [...document.querySelectorAll('#rsDondeCab .rs-ley-mapa [data-clase]')].map(x => ({ clase: Number(x.dataset.clase), desde: x.dataset.desde, hasta: x.dataset.hasta }));
    e.leyTexto = (q('#rsDondeCab .rs-ley-mapa') || {}).textContent || '';
    e.tip = tip ? tip.innerText : null; e.aviso = av && !av.classList.contains('oculto') ? av.textContent : null;
    e.abierto = !!(c && c.classList.contains('abierto')); e.scrollY = window.scrollY; e.hash = location.hash;
    e.volverVisible = !!(q('#rsDondeCab [data-accion="provincia"]') && q('#rsDondeCab [data-accion="provincia"]').offsetParent);
    e.burbujasVisibles = [...document.querySelectorAll('#rsMapaL [data-burbuja]')].filter(x => x.style.opacity !== '0').map(x => x.dataset.burbuja);
    return e;
  });
}
const hex = c => String(c || '').toUpperCase();
const rgbDe = h => { h = String(h).trim().replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const rgbTexto = c => (String(c).match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
/** Espera a que el mapa termine de moverse y de poner los puntos. */
async function esperarMapa(pg) {
  await pg.waitForFunction(() => { const e = window.PierriMapaResumen.estado(); return !e.leaflet || e.listo; }, null, { timeout: 8000 });
  await pg.waitForTimeout(160);
}
/** Dónde está el mapa en la pantalla; si no se ve entero, primero lo trae a la vista. */
function cajaMapa(pg) {
  return pg.evaluate(() => { const c = document.getElementById('rsMapaL'); let r = c.getBoundingClientRect();
    if (r.top < 60 || r.bottom > innerHeight - 70) { c.scrollIntoView({ block: 'center' }); r = c.getBoundingClientRect(); } return [r.left, r.top, r.width, r.height]; });
}
/** Un lugar (lat, lon) en la pantalla. */
async function enPantalla(pg, lat, lon) { const b = await cajaMapa(pg), p = await pg.evaluate(([a, o]) => window.PierriMapaResumen.aPantalla(a, o), [lat, lon]); return [b[0] + p[0], b[1] + p[1]]; }
async function tocarLugar(pg, lat, lon) { const p = await enPantalla(pg, lat, lon); await pg.mouse.click(p[0], p[1]); }
/** Lleva el mouse a un lugar de la caja del mapa de a poco: Leaflet mira qué punto del lienzo hay debajo cada 32 ms. */
async function pasarPor(pg, x, y) { const b = await cajaMapa(pg); for (const d of [18, 9, 3, 1, 0]) { await pg.mouse.move(b[0] + x + d, b[1] + y + d); await pg.waitForTimeout(45); } await pg.waitForTimeout(80); }
/** Un lugar del mapa donde no hay ningún departamento (fuera de la provincia) ni un control: para tocar sin abrir nada. */
async function lugarVacio(pg) {
  const b = await cajaMapa(pg);
  return pg.evaluate(([w, h]) => { const M = window.PierriMapaResumen, m = document.getElementById('rsMapaL');
    for (const [x, y] of [[w - 24, 24], [24, h - 40], [w - 24, h - 60], [w / 2, 16], [w / 2, h - 40]]) {
      const e = document.elementFromPoint(m.getBoundingClientRect().left + x, m.getBoundingClientRect().top + y); if (!e || e.closest('.leaflet-control,[data-burbuja]')) continue;
      const v = M.estado().vista, la = v[2] - (v[2] - v[0]) * y / h, lo = v[1] + (v[3] - v[1]) * x / w; if (!M.depEn(la, lo)) return [x, y]; }
    return null; }, [b[2], b[3]]).then(p => p && [b[0] + p[0], b[1] + p[1]]);
}
/** El color de un píxel del lienzo de los puntos, en un lugar de la caja del mapa. */
function pixel(pg, x, y) {
  return pg.evaluate(([x, y]) => { const m = document.getElementById('rsMapaL').getBoundingClientRect(), cv = document.querySelector('#rsMapaL canvas'), c = cv.getBoundingClientRect(), k = cv.width / c.width;
    const d = cv.getContext('2d').getImageData(Math.floor((m.left + x - c.left) * k), Math.floor((m.top + y - c.top) * k), 1, 1).data; return [d[0], d[1], d[2], d[3]]; }, [x, y]);
}
/** ¿Cada punto está dibujado como le toca? El relleno y el borde según su resultado y su certeza, con los colores del tema. */
function malDibujados(puntos, esperados, tok) {
  const T = { ELEGIBLE: 'eleg', NO_ELEGIBLE: 'no-eleg', SIN_DATO: 'sin-fecha' };
  return puntos.filter(p => { const e = esperados[p.hash]; if (!e || p.res !== e.res || p.cert !== e.cert) return true; const t = T[p.res];
    return p.cert === 'estimado' ? !(hex(p.fill) === tok[t + '-tinte'] && hex(p.stroke) === tok[t] && p.punteado)
      : !(hex(p.fill) === tok[t + (p.cert === 'controlado' ? '-osc' : '')] && hex(p.stroke) === (p.res === 'SIN_DATO' ? tok.texto : tok.blanco) && !p.punteado); });
}
/** La distancia al punto más cercano de cada uno (en píxeles), con una grilla. */
function vecinos(pts) {
  const C = 24, g = new Map(), k = (a, b) => a * 100003 + b;
  pts.forEach((p, i) => { const c = k(Math.floor(p.x / C), Math.floor(p.y / C)); (g.get(c) || g.set(c, []).get(c)).push(i); });
  pts.forEach((p, i) => { let m = Infinity; const a = Math.floor(p.x / C), b = Math.floor(p.y / C);
    for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (const j of g.get(k(x, y)) || []) if (j !== i) m = Math.min(m, Math.hypot(pts[j].x - p.x, pts[j].y - p.y));
    p.nn = m; });
  return pts;
}
const metros = (a, b, c, d) => { const R = 6371000, x = (d - b) * Math.PI / 180 * Math.cos((a + c) / 2 * Math.PI / 180), y = (c - a) * Math.PI / 180; return R * Math.hypot(x, y); };
const dentro = (v, c, m = 0) => c[0] >= v[0] - m && c[2] <= v[2] + m && c[1] >= v[1] - m && c[3] <= v[3] + m;
/**
 * El mapa por departamento, de punta a punta, con un perfil: las clases contra el recuento, el cartel, la rueda (solo
 * después del clic), abrir un departamento, los puntos con su color y su marca, las burbujas y la flor, tocar un punto,
 * acercar y mover, el tema, volver (el botón y Esc), la fila y el mapa grande.
 */
async function probarMapa(pg, D, quien) {
  const dep = await recuentoDeps(pg, D), M = await estado(pg);
  const nDe = cl => (dep[claveNom(cl)] || { n: 0, e: 0, eEst: 0 });
  const conDatos = M.deps.filter(p => nDe(p.clave).n), cortes = cortesEsperados(M.deps.map(p => nDe(p.clave).e));
  control(`${quien}: el mapa es el de Leaflet, con los 26 departamentos`, M.leaflet && M.deps.length === 26, String(M.deps.length));
  // 1. La clase de cada departamento, contra el recuento hecho acá.
  const malClase = M.deps.filter(p => p.clase !== (nDe(p.clave).n ? claseEsperada(nDe(p.clave).e, cortes) : 0));
  control(`${quien}: cada departamento tiene la clase que le toca (${cortes.length + 1} clases, cortes ${cortes.join(', ')}); sin expedientes, ninguna`, conDatos.length > 0 && !malClase.length
    && Object.keys(dep).every(k => conDatos.some(p => claveNom(p.clave) === k)), malClase.slice(0, 3).map(p => `${p.clave}: ${p.clase} (${nDe(p.clave).e} elegibles)`).join(' · ') || `${conDatos.length} departamentos con expedientes`);
  control(`${quien}: la leyenda tiene los rangos de los cortes y cada departamento cae en el suyo`,
    M.ley.filter(l => l.clase).length === cortes.length + 1 && M.ley.filter(l => l.clase).every((l, i) => Number(l.desde) === (i ? cortes[i - 1] + 1 : 0) && (i < cortes.length ? Number(l.hasta) === cortes[i] : true))
    && conDatos.every(p => { const l = M.ley.find(x => x.clase === p.clase), e = nDe(p.clave).e; return l && e >= Number(l.desde) && (l.hasta === '' || e <= Number(l.hasta)); })
    && /^Elegibles por departamento/.test(M.leyTexto), M.leyTexto);
  const tonos = [...new Set(conDatos.map(p => p.clase + ':' + p.tono))].map(x => x.split(':').map(Number)).sort((a, b) => a[0] - b[0]);
  control(`${quien}: más elegibles, más oscuro (el tono sube con la clase), cada uno con el color de su tono y los vacíos en gris`,
    tonos.every((t, i) => !i || t[1] > tonos[i - 1][1]) && M.deps.every(p => rgbTexto(p.fill).join() === rgbDe(M.tok['dep-' + p.tono]).join() && (nDe(p.clave).n ? p.tono > 0 : p.tono === 0)), JSON.stringify(tonos));
  const malCartel = M.deps.filter(p => { const x = nDe(p.clave);
    return x.n ? p.rotulo[0] !== `${p.nombre}: ${ar(x.e)} ${x.e === 1 ? 'elegible' : 'elegibles'} de ${ar(x.n)} ${x.n === 1 ? 'evaluable' : 'evaluables'} (${Math.round(x.e / x.n * 100)} %)`
      || (x.eEst ? !new RegExp(x.eEst === x.e ? 'elegibles? (es|son) estimados? con la planilla$' : `^de los elegibles, ${x.eEst === 1 ? '1 es estimado' : ar(x.eEst).replace('.', '\\.') + ' son estimados'} con la planilla$`).test(p.rotulo[1] || '') : p.rotulo.length !== 1)
      : p.rotulo[0] !== `${p.nombre}: sin expedientes`; });
  control(`${quien}: cada departamento dice «Nombre: N elegibles de M evaluables (P %)» y, aparte, cuántos de esos elegibles son estimados`, !malCartel.length, (malCartel[0] || conDatos[0]).rotulo.join(' | '));
  // 2. Al entrar, la provincia entera encuadrada.
  const prov = [Math.min(...M.deps.map(d => d.caja[0])), Math.min(...M.deps.map(d => d.caja[1])), Math.max(...M.deps.map(d => d.caja[2])), Math.max(...M.deps.map(d => d.caja[3]))];
  control(`${quien}: al entrar se ve la provincia entera, encuadrada, sin ningún departamento abierto`, !M.dep && dentro(M.vista, prov) && Math.abs(M.zoom - M.zProv) < 0.01 && !M.abierto && !M.puntos.length && !M.volverVisible
    && /^Dónde/.test(M.cab), `acercamiento ${M.zoom} · ${M.vista.map(x => x.toFixed(2)).join(', ')}`);
  // 3. Al pasar, el cartel.
  const capital = M.deps.find(p => claveNom(p.clave) === 'CAPITAL'), CORDOBA = [-31.42, -64.19];
  let p0 = await enPantalla(pg, ...CORDOBA);
  await pg.mouse.move(p0[0] - 30, p0[1] - 30); await pg.mouse.move(p0[0], p0[1]); await pg.waitForTimeout(120);
  const H = await estado(pg);
  control(`${quien}: al pasar por un departamento aparece su cartel y se resalta`, (H.tip || '').replace(/\n/g, ' | ') === capital.rotulo.join(' | ') && / sobre/.test(H.deps.find(d => d.clave === capital.clave).cls), (H.tip || '').replace(/\n/g, ' | '));
  // 4. La rueda: antes de tocar el mapa baja la página (y lo avisa); después del clic, acerca el mapa.
  const y0 = H.scrollY, haciaAbajo = y0 < 100; await pg.mouse.wheel(0, haciaAbajo ? 240 : -240); await pg.waitForTimeout(350);
  const W1 = await estado(pg);
  if (!M.tactil) control(`${quien}: sin tocar el mapa, la rueda baja la página y no lo acerca, con un aviso corto`, W1.zoom === M.zoom && (haciaAbajo ? W1.scrollY > y0 : W1.scrollY < y0) && !W1.rueda && /clic en el mapa/.test(W1.aviso || ''), `página ${y0} → ${W1.scrollY} · ${W1.aviso}`);
  await pg.evaluate(y => window.scrollTo(0, y), y0); await pg.waitForTimeout(100);
  const vacio = await lugarVacio(pg);
  if (vacio && !M.tactil) {
    await pg.mouse.click(vacio[0], vacio[1]); await pg.waitForTimeout(150);
    const y1 = (await estado(pg)).scrollY; await pg.mouse.wheel(0, -240); await esperarMapa(pg); await pg.waitForTimeout(400); await esperarMapa(pg);
    const W2 = await estado(pg);
    control(`${quien}: después de hacer clic en el mapa, la rueda lo acerca y la página queda quieta`, W2.activo && W2.rueda && W2.zoom > M.zoom && W2.scrollY === y1 && !W2.dep, `acercamiento ${M.zoom} → ${W2.zoom}`);
    control(`${quien}: acercado en la provincia, aparece «‹ Toda la provincia»`, W2.volverVisible);
    await pg.click('#rsDondeCab [data-accion="provincia"]'); await esperarMapa(pg);
    const W3 = await estado(pg);
    control(`${quien}: y vuelve a encuadrarla`, Math.abs(W3.zoom - W3.zProv) < 0.01 && dentro(W3.vista, prov) && !W3.volverVisible, String(W3.zoom));
    await pg.mouse.click(5, 300); await pg.waitForTimeout(100);
    control(`${quien}: al tocar fuera del mapa, la rueda vuelve a ser de la página`, !(await estado(pg)).rueda);
  }
  // 5. Tocar un departamento: vuela hasta él, apaga los demás y pone sus expedientes.
  await tocarLugar(pg, ...CORDOBA); await esperarMapa(pg);
  const A = await estado(pg), x = nDe(capital.clave), esperados = x.puntos, nEsp = Object.keys(esperados).length;
  control(`${quien}: tocar Capital lo abre y el encuadre llega a él (más cerca que la provincia, con el departamento entero a la vista)`, A.dep === capital.clave && A.abierto && A.zoom > A.zProv + 1 && Math.abs(A.zoom - A.zDep) < 0.01
    && dentro(A.vista, capital.caja) && / sel/.test(A.deps.find(d => d.clave === capital.clave).cls) && A.deps.filter(d => / sel/.test(d.cls)).length === 1, `acercamiento ${A.zoom} (provincia ${A.zProv})`);
  control(`${quien}: la cabecera tiene «‹ Toda la provincia», el nombre, sus cifras y «Abrir en el mapa grande»`, /‹ Toda la provincia/.test(A.cab) && /Capital/.test(A.cab) && /Abrir en el mapa grande/.test(A.cab)
    && A.cabTexto.includes(`${ar(x.e)} ${x.e === 1 ? 'elegible' : 'elegibles'}`) && A.cabTexto.includes(`${ar(x.no)} ${x.no === 1 ? 'no elegible' : 'no elegibles'}`) && A.cabTexto.includes(`${ar(x.s)} sin fecha`), A.cab.replace(/\n/g, ' | '));
  control(`${quien}: hay un punto por cada expediente de Capital con la parcela ubicada, y ninguno de otro departamento`, A.puntos.length === nEsp && nEsp > 0 && A.puntos.every(p => esperados[p.hash]) && new Set(A.puntos.map(p => p.hash)).size === nEsp, `${A.puntos.length} / ${nEsp}`);
  control(`${quien}: cada punto está en su lugar (a metros de la parcela) y adentro del mapa`, A.puntos.every(p => metros(p.lat, p.lon, esperados[p.hash].lat, esperados[p.hash].lon) < 300), '');
  const mal = malDibujados(A.puntos, esperados, A.tok);
  control(`${quien}: el color es el resultado y la marca, la certeza (estimado: claro con borde punteado; leído: lleno; controlado: más oscuro; «sin fecha», con borde)`, !mal.length,
    mal.length ? JSON.stringify(mal[0]) : [...new Set(A.puntos.map(p => p.res + '/' + p.cert))].sort().join(' · '));
  // Las burbujas: los que solo tienen la localidad, una por localidad, con su cantidad y su composición.
  const aprox = x.aprox, locs = Object.keys(aprox);
  const malB = A.burbujas.filter(b => { const a = aprox[b.loc]; return !a || a.n !== b.n || a.e !== b.e || a.no !== b.no || a.s !== b.s || b.hashes.some(h => !a.hashes[h]) || !b.lineas.includes('ubicación aproximada: la localidad')
    || !b.lineas[0].endsWith(`: ${ar(b.n)} ${b.n === 1 ? 'expediente' : 'expedientes'}`) || !(b.e ? b.lineas[1].includes(`${ar(b.e)} ${b.e === 1 ? 'elegible' : 'elegibles'}`) : true); });
  control(`${quien}: los que solo tienen la localidad van en una burbuja por localidad, con la cantidad, la composición y «ubicación aproximada: la localidad»`, A.burbujas.length === locs.length && locs.length > 0 && !malB.length
    && A.puntos.every(p => !Object.values(aprox).some(a => a.hashes[p.hash])), A.burbujas.map(b => `${b.loc}: ${b.n} (${b.e}/${b.no}/${b.s})`).join(' · '));
  const enBurb = await pg.evaluate(() => [...document.querySelectorAll('#rsMapaL [data-burbuja]')].map(e => e.querySelector('b').textContent));
  control(`${quien}: la burbuja lleva la cantidad adentro`, enBurb.length === A.burbujas.length && A.burbujas.every(b => enBurb.includes(ar(b.n))), enBurb.join(', '));
  control(`${quien}: dice cuántos quedan sin ubicar, y la leyenda nombra las marcas y la burbuja`, A.sinUbicar === x.sinCoord && (x.sinCoord ? A.cabTexto.includes(`${ar(x.sinCoord)} sin ubicar`) : true)
    && /estimado con la planilla/.test(A.cabTexto) === A.puntos.concat(A.burbujas.flatMap(b => b.hashes.map(h => ({ cert: aprox[b.loc].hashes[h].cert })))).some(p => p.cert === 'estimado')
    && /burbuja: ubicación aproximada/.test(A.cabTexto) && !/punteado: estimado$|rayado/.test(A.cabTexto) && /Tocá un punto para abrir su ficha/.test(A.nota), A.cabTexto.slice(-150));
  // El color de verdad, en los píxeles: el centro de los puntos sueltos (sin otro cerca ni una burbuja encima).
  const libres = pts => vecinos(pts.filter(p => p.x > 12 && p.y > 12 && p.x < A.tam[0] - 12 && p.y < A.tam[1] - 24)).filter(p => p.nn > 2 * p.r + 3 && A.burbujas.every(b => Math.hypot(b.x - p.x, b.y - p.y) > 40));
  const sueltos = libres(A.puntos);
  let malPx = 0, vistos = 0; const porTipo = {};
  for (const p of sueltos) { const t = p.res + p.cert; if ((porTipo[t] = (porTipo[t] || 0) + 1) > 2) continue; vistos++;
    const px = await pixel(pg, p.x, p.y), esp = rgbDe(p.fill); if (px[3] < 250 || px.slice(0, 3).some((v, i) => Math.abs(v - esp[i]) > 3)) malPx++; }
  control(`${quien}: en el lienzo, el centro de cada punto tiene su color`, vistos > 0 && !malPx, `${vistos - malPx} de ${vistos} puntos sueltos`);
  control(`${quien}: el lienzo es nítido (tantos píxeles como la pantalla)`, Math.abs(A.densidad - Math.min(3, await pg.evaluate(() => devicePixelRatio))) < 0.05, String(A.densidad));
  // El cartel de un punto: el expediente, el resultado con su certeza y la localidad.
  const pc = sueltos.find(p => p.cert === 'controlado') || sueltos[0];
  if (pc) { await pasarPor(pg, pc.x, pc.y);
    const T = (await estado(pg)).tip || '', N = { ELEGIBLE: 'Elegible', NO_ELEGIBLE: 'No elegible', SIN_DATO: 'Sin fecha' }, C = { estimado: 'estimado con la planilla', leido: 'leído', controlado: 'controlado' };
    control(`${quien}: el cartel de un punto dice el expediente, el resultado, la certeza y la localidad`, T.split('\n')[0] === esperados[pc.hash].exp && T.includes(`${N[pc.res]} · ${C[pc.cert]}`) && /Cordoba/.test(T) && !/aproximada/.test(T), T.replace(/\n/g, ' | ')); }
  // 6. Desde ahí se sigue acercando y moviendo: los botones, la rueda, el doble clic, arrastrar y el teclado.
  if (!M.tactil) {
    const z0 = A.zoom, r0 = A.puntos[0].r;
    await pg.click('#rsMapaL .leaflet-control-zoom-in'); await esperarMapa(pg); await pg.waitForTimeout(350); await esperarMapa(pg);
    const Z1 = await estado(pg);
    control(`${quien}: el botón + acerca, los puntos crecen un poco y siguen todos`, Z1.zoom === z0 + 1 && Z1.puntos[0].r > r0 && Z1.puntos[0].r <= r0 + 1.5 && Z1.puntos.length === nEsp && Z1.dep === capital.clave, `${z0} → ${Z1.zoom} · radio ${r0} → ${Z1.puntos[0].r}`);
    const b = await cajaMapa(pg), cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2;
    await pg.mouse.move(cx, cy); await pg.mouse.wheel(0, -120); await pg.waitForTimeout(500); await esperarMapa(pg);
    const Z2 = await estado(pg);
    control(`${quien}: con un departamento abierto (ya se tocó el mapa), la rueda acerca`, Z2.zoom > Z1.zoom && Z2.rueda, `${Z1.zoom} → ${Z2.zoom}`);
    await pg.mouse.move(cx + 60, cy + 40); await pg.mouse.down(); await pg.mouse.move(cx, cy, { steps: 6 }); await pg.mouse.up(); await pg.waitForTimeout(500); await esperarMapa(pg);
    const Z3 = await estado(pg);
    control(`${quien}: arrastrar mueve el mapa (y no abre nada)`, Z3.centro[1] > Z2.centro[1] && Z3.centro[0] < Z2.centro[0] && Z3.dep === capital.clave && Z3.hash === '#resumen', `${Z2.centro.map(v => v.toFixed(3))} → ${Z3.centro.map(v => v.toFixed(3))}`);
    await pg.focus('#rsMapaL'); await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(500); await pg.keyboard.press('-'); await pg.waitForTimeout(500); await esperarMapa(pg);
    const Z4 = await estado(pg);
    control(`${quien}: con el foco en el mapa, las flechas lo mueven y − lo aleja`, Z4.centro[1] > Z3.centro[1] && Z4.zoom < Z3.zoom, `${Z3.zoom} → ${Z4.zoom}`);
    // El foco con el tabulador no va a nada que no se vea.
    await pg.focus('#rsDondeCab [data-accion="provincia"]');
    const focos = [];
    for (let i = 0; i < 14; i++) { await pg.keyboard.press('Tab'); focos.push(await pg.evaluate(() => { const a = document.activeElement, m = document.getElementById('rsMapaL'); if (!a || !m.contains(a) && a !== m) return null;
      const r = a.getBoundingClientRect(), c = m.getBoundingClientRect(); return { que: a.className.toString().slice(0, 40), ve: r.width > 0 && r.right > c.left && r.left < c.right && r.bottom > c.top && r.top < c.bottom && getComputedStyle(a).opacity !== '0' }; })); }
    const enMapa = focos.filter(Boolean);
    control(`${quien}: con el tabulador, el foco pasa por el mapa y sus controles, y nunca va a algo que no se ve`, enMapa.length >= 3 && enMapa.every(f => f.ve), enMapa.filter(f => !f.ve).map(f => f.que).join(' | ') || `${enMapa.length} paradas`);
    await pg.click('#rsDondeCab [data-accion="provincia"]'); await esperarMapa(pg);
    await tocarLugar(pg, ...CORDOBA); await esperarMapa(pg);
  }
  // 7. La burbuja con pocos: se abre como una flor, en metros y con el radio acotado; cada uno con su punto, tocable.
  const B = (await estado(pg)).burbujas.filter(b => b.n > 1 && b.n <= 300).sort((a, b) => b.n - a.n)[0];
  let hashFlor = null;
  if (B) {
    await pg.hover(`#rsMapaL [data-burbuja="${B.k}"]`); await pg.waitForTimeout(150);
    const TB = (await estado(pg)).tip || '';
    control(`${quien}: el cartel de la burbuja dice la localidad, la cantidad, la composición y que la ubicación es aproximada`, TB.split('\n')[0] === B.lineas[0] && TB.includes('ubicación aproximada: la localidad') && /Tocá para verlos uno por uno/.test(TB), TB.replace(/\n/g, ' | '));
    await pg.click(`#rsMapaL [data-burbuja="${B.k}"]`); await pg.waitForTimeout(250); await esperarMapa(pg);
    const F = await estado(pg), fl = F.flor || { puntos: [] }, a = aprox[B.loc];
    control(`${quien}: tocar una burbuja de ${B.n} los abre como una flor: uno por expediente, los mismos, y la burbuja deja su lugar`, !!F.flor && fl.puntos.length === B.n && fl.puntos.every(p => a.hashes[p.hash]) && new Set(fl.puntos.map(p => p.hash)).size === B.n
      && !F.burbujasVisibles.includes(B.k) && F.hash === '#resumen', `${fl.puntos.length} / ${B.n}`);
    const lejos = Math.max(0, ...fl.puntos.map(p => metros(p.lat, p.lon, B.lat, B.lon)));
    control(`${quien}: la flor es en metros y con el radio acotado (menos de un kilómetro: no sale de la localidad)`, lejos <= fl.radio + 1 && fl.radio < 1000 && lejos > 0, `${Math.round(lejos)} m el más lejano · radio ${Math.round(fl.radio)} m`);
    const vf = vecinos(fl.puntos.map(p => Object.assign({}, p)));
    control(`${quien}: en la flor no se pisan, entran en el mapa y cada uno lleva su color y su marca`, vf.every(p => p.nn > 2 * p.r && p.x > 0 && p.y > 0 && p.x < F.tam[0] && p.y < F.tam[1]) && !malDibujados(fl.puntos, a.hashes, F.tok).length,
      `el más cercano a ${Math.min(...vf.map(p => p.nn)).toFixed(1)} px (diámetro ${2 * vf[0].r})`);
    const pf = vf.sort((a, b) => b.nn - a.nn)[0], bb = await cajaMapa(pg);
    await pasarPor(pg, pf.x, pf.y);
    const TF = (await estado(pg)).tip || '';
    control(`${quien}: el cartel de un punto de la flor dice «ubicación aproximada: la localidad»`, TF.split('\n')[0] === a.hashes[pf.hash].exp && /ubicación aproximada: la localidad/.test(TF), TF.replace(/\n/g, ' | '));
    await pg.mouse.click(bb[0] + pf.x, bb[1] + pf.y); await pg.waitForTimeout(500);
    const ficha = await pg.evaluate(() => ({ hash: location.hash, det: (document.querySelector('#filas tr.det') || { dataset: {} }).dataset.hash || null }));
    control(`${quien}: tocar un punto de la flor abre la ficha de ese expediente`, ficha.hash === '#expedientes' && ficha.det === pf.hash, `${ficha.hash} · ${ficha.det} / ${pf.hash}`);
    hashFlor = pf.hash;
    await irA(pg, 'resumen'); await esperarMapa(pg);
    const F2 = await estado(pg);
    control(`${quien}: al volver al Resumen, el departamento y la flor siguen como estaban`, F2.dep === capital.clave && F2.puntos.length === nEsp && !!F2.flor && F2.flor.puntos.length === B.n, `${F2.dep} · ${F2.puntos.length}`);
    // Al acercar o alejar, la flor se cierra y vuelve la burbuja.
    await pg.click('#rsMapaL .leaflet-control-zoom-out'); await pg.waitForTimeout(500); await esperarMapa(pg);
    const F3 = await estado(pg);
    control(`${quien}: al alejar, la flor se cierra y vuelve la burbuja`, !F3.flor && F3.burbujasVisibles.includes(B.k) && F3.dep === capital.clave);
    // Esc con la flor abierta cierra la flor; otra vez, vuelve a la provincia.
    await pg.click(`#rsMapaL [data-burbuja="${B.k}"]`); await pg.waitForTimeout(250); await esperarMapa(pg);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
    const F4 = await estado(pg);
    control(`${quien}: Esc con la flor abierta cierra la flor y deja el departamento`, !F4.flor && F4.dep === capital.clave);
    await pg.click('#rsDondeCab [data-accion="provincia"]'); await esperarMapa(pg);
    await tocarLugar(pg, ...CORDOBA); await esperarMapa(pg);
  }
  // 8. Tocar un punto abre la ficha de ese expediente.
  const A2 = await estado(pg), pt = libres(A2.puntos).sort((a, b) => b.nn - a.nn)[0], b2 = await cajaMapa(pg);
  await pg.mouse.click(b2[0] + pt.x, b2[1] + pt.y); await pg.waitForTimeout(500);
  const ficha = await pg.evaluate(() => ({ hash: location.hash, det: (document.querySelector('#filas tr.det') || { dataset: {} }).dataset.hash || null }));
  control(`${quien}: tocar un punto abre la ficha de ese expediente`, ficha.hash === '#expedientes' && ficha.det === pt.hash && pt.hash !== hashFlor, `${ficha.hash} · ${ficha.det} / ${pt.hash}`);
  // 9. El tema, cambiado con el Resumen escondido: al volver, los puntos y los departamentos tienen los colores nuevos.
  const tema0 = await pg.evaluate(() => document.documentElement.getAttribute('data-tema')), oscuroAntes = A2.tok.blanco !== '#FFFFFF';
  await pg.evaluate(t => document.documentElement.setAttribute('data-tema', t), oscuroAntes ? 'claro' : 'oscuro'); await pg.waitForTimeout(150);
  await irA(pg, 'resumen'); await esperarMapa(pg);
  const T2 = await estado(pg), malT = malDibujados(T2.puntos, esperados, T2.tok), su2 = libres(T2.puntos).slice(0, 6);
  let malPx2 = 0; for (const p of su2) { const px = await pixel(pg, p.x, p.y), esp = rgbDe(p.fill); if (px[3] < 250 || px.slice(0, 3).some((v, i) => Math.abs(v - esp[i]) > 3)) malPx2++; }
  control(`${quien}: al cambiar el tema con el Resumen escondido, el mapa vuelve con los colores nuevos (los puntos, en el lienzo, y los departamentos)`, T2.tok.blanco !== A2.tok.blanco && T2.puntos.length === nEsp && !malT.length && su2.length > 0 && !malPx2
    && T2.deps.every(p => rgbTexto(p.fill).join() === rgbDe(T2.tok[p.clave === T2.dep ? 'blanco' : 'dep-0']).join()), `${su2.length - malPx2} de ${su2.length} píxeles · ${malT.length} mal`);
  await pg.evaluate(t => { if (t) document.documentElement.setAttribute('data-tema', t); else document.documentElement.removeAttribute('data-tema'); }, tema0); await pg.waitForTimeout(150);
  // 10. «‹ Toda la provincia» y Esc vuelven.
  await pg.click('#rsDondeCab [data-accion="provincia"]'); await esperarMapa(pg);
  const P1 = await estado(pg);
  control(`${quien}: «‹ Toda la provincia» vuelve: sin puntos ni burbujas y con toda la provincia encuadrada`, !P1.dep && !P1.abierto && !P1.puntos.length && !P1.burbujas.length && dentro(P1.vista, prov) && Math.abs(P1.zoom - P1.zProv) < 0.01 && /^Dónde/.test(P1.cab), String(P1.zoom));
  await tocarLugar(pg, ...CORDOBA); await esperarMapa(pg);
  await pg.keyboard.press('Escape'); await esperarMapa(pg);
  const P2 = await estado(pg);
  control(`${quien}: Esc vuelve a toda la provincia`, !P2.dep && dentro(P2.vista, prov) && !P2.puntos.length);
  // 11. La fila de «Por departamento» hace lo mismo que el mapa (y con el teclado, el foco va y vuelve).
  await pg.click(`#rsDeps a.rs-dep[data-dep]`); await esperarMapa(pg); await pg.waitForTimeout(600);
  const filaDep = await pg.evaluate(() => document.querySelector('#rsDeps a.rs-dep[data-dep]').dataset.dep), LF = await estado(pg), cajaF = (LF.deps.find(d => d.clave === LF.dep) || {}).caja;
  control(`${quien}: tocar la primera fila de «Por departamento» vuela a ese departamento en el mapa del Resumen, con sus puntos`, claveNom(LF.dep) === claveNom(filaDep) && LF.hash === '#resumen' && !!cajaF && dentro(LF.vista, cajaF)
    && LF.puntos.length === Object.keys(nDe(LF.dep).puntos || {}).length, `${filaDep} → ${LF.dep} · ${LF.puntos.length}`);
  const vista = await pg.evaluate(() => { const b = document.getElementById('rsDonde').getBoundingClientRect(); return { top: b.top, alto: innerHeight, ancho: innerWidth }; });
  if (vista.ancho <= 760) control(`${quien}: en el teléfono, la fila lleva la vista hasta el mapa`, vista.top >= -2 && vista.top < vista.alto / 2, String(Math.round(vista.top)));
  await pg.keyboard.press('Escape'); await esperarMapa(pg);
  if (!M.tactil) {
    await pg.focus('#rsDeps a.rs-dep[data-dep]'); await pg.keyboard.press('Enter'); await esperarMapa(pg);
    const K1 = await estado(pg), act = () => pg.evaluate(() => { const a = document.activeElement; return a ? (a.dataset.accion || a.dataset.dep || a.tagName) : null; });
    control(`${quien}: con el teclado (Enter en la fila) se abre y el foco pasa a «‹ Toda la provincia»`, claveNom(K1.dep) === claveNom(filaDep) && await act() === 'provincia', await act());
    await pg.keyboard.press('Enter'); await esperarMapa(pg);
    control(`${quien}: Enter en «‹ Toda la provincia» vuelve y el foco queda en la fila`, !(await estado(pg)).dep && await act() === filaDep, await act());
    await pg.click(`#rsDeps a.rs-dep[data-dep]`); await esperarMapa(pg);
  } else { await pg.click(`#rsDeps a.rs-dep[data-dep]`); await esperarMapa(pg); await pg.waitForTimeout(600); }
  // 12. «Abrir en el mapa grande», con ese departamento.
  await pg.click('#rsDondeCab [data-accion="mapa-dep"]'); await pg.waitForTimeout(500);
  control(`${quien}: «Abrir en el mapa grande» abre el mapa con ese departamento`, await pg.evaluate(() => location.hash) === '#mapa' && claveNom(await pg.inputValue('#fDep')) === claveNom(filaDep), await pg.inputValue('#fDep'));
  await irA(pg, 'resumen'); await esperarMapa(pg);
  if ((await estado(pg)).dep) { await pg.keyboard.press('Escape'); await esperarMapa(pg); }
  return { capital, dep };
}
/**
 * En el teléfono (con el dedo): el mapa no atrapa la página. Con un dedo, la página sigue bajando (y un aviso corto dice
 * cómo moverlo); después de tocarlo, el dedo mueve el mapa; al tocar afuera, vuelve a mover la página.
 */
async function probarDedo(pg, quien) {
  const cdp = await pg.context().newCDPSession(pg);
  const deslizar = async (x, y, dy) => { x = Math.round(x); y = Math.round(y); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round(y + dy * i / 10) }] }); await pg.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pg.waitForTimeout(450); };
  await pg.evaluate(() => { document.getElementById('rsMapaL').scrollIntoView({ block: 'center' }); }); await pg.waitForTimeout(200);
  const E0 = await estado(pg), b = await pg.evaluate(() => { const r = document.getElementById('rsMapaL').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  control(`${quien}: en el teléfono el mapa arranca sin atrapar el dedo (se acerca con dos dedos; arrastrar con uno, apagado)`, E0.tactil && !E0.arrastre && !E0.rueda && !E0.activo
    && await pg.evaluate(() => getComputedStyle(document.getElementById('rsMapaL')).touchAction) !== 'none', await pg.evaluate(() => getComputedStyle(document.getElementById('rsMapaL')).touchAction));
  await deslizar(b[0] + b[2] / 2, b[1] + b[3] / 2, -160);
  const E1 = await estado(pg);
  control(`${quien}: con un dedo sobre el mapa, la página sigue bajando y el mapa no se mueve`, E1.scrollY > E0.scrollY + 60 && Math.abs(E1.centro[0] - E0.centro[0]) < 1e-6 && E1.zoom === E0.zoom && !E1.dep, `página ${E0.scrollY} → ${E1.scrollY}`);
  control(`${quien}: y un aviso corto dice cómo moverlo`, /Tocá el mapa para moverlo, o usá dos dedos/.test(E1.aviso || ''), String(E1.aviso));
  await pg.evaluate(() => { document.getElementById('rsMapaL').scrollIntoView({ block: 'center' }); }); await pg.waitForTimeout(200);
  const vacio = await lugarVacio(pg);
  await pg.touchscreen.tap(vacio[0], vacio[1]); await pg.waitForTimeout(200);
  const E2 = await estado(pg), b2 = await pg.evaluate(() => { const r = document.getElementById('rsMapaL').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  await deslizar(b2[0] + b2[2] / 2, b2[1] + b2[3] / 2, -120); await esperarMapa(pg);
  const E3 = await estado(pg);
  control(`${quien}: después de tocar el mapa, el dedo lo mueve y la página queda quieta`, E2.activo && E2.arrastre && Math.abs(E3.scrollY - E2.scrollY) < 2 && E3.centro[0] < E2.centro[0] - 0.01, `centro ${E2.centro[0].toFixed(3)} → ${E3.centro[0].toFixed(3)} · página ${E2.scrollY} → ${E3.scrollY}`);
  await pg.tap('#rsMapaNota'); await pg.waitForTimeout(200);
  const E4 = await estado(pg);
  control(`${quien}: al tocar fuera del mapa, el dedo vuelve a mover la página`, !E4.activo && !E4.arrastre && E4.hash === '#resumen');
  await cdp.detach();
  if ((await estado(pg)).volverVisible) { await pg.click('#rsDondeCab [data-accion="provincia"]'); await esperarMapa(pg); }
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
      // El mapa por departamento, de punta a punta.
      await irA(pg, 'resumen'); await esperarMapa(pg);
      await probarMapa(pg, D, 'administrador');
      control('el fondo del mapa se pidió (y lo contestó la prueba)', pg.teselas > 0, `${pg.teselas} teselas`);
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
      const pg = await abrir(nav, { rol: 'veedor', D, ancho: 390, oscuro: t === 'oscuro', dedo: true });
      const V = await leerResumen(pg), E = await recuento(pg, D);
      if (t === 'claro') {
        control('Consulta: el borde va claro y con enlace, sin botón', /claro/.test(V.borde.clase) && V.borde.enlace && !V.borde.boton);
        control('Consulta: el pie dice «sin leer», «sin controlar» y no lleva «Cargar y cruzar»', /sin leer/.test(V.pie) && /sin controlar/.test(V.pie) && !/para leer|Cargar y cruzar/.test(V.pie), V.pie);
        control('Consulta: las cifras son las mismas', num(V.cifras.ELEGIBLE) === E.T.ELEGIBLE.controlado + E.T.ELEGIBLE.leido + E.T.ELEGIBLE.estimado);
        const x = await tocarYContar(pg, '#rsBorde a[data-lista="BORDE"]');
        control('Consulta: «Ver cuáles» también navega', x.hash === '#expedientes' && x.n === E.borde.todos, String(x.n));
        await irA(pg, 'resumen'); await esperarMapa(pg);
        // Consulta también mira el mapa por departamento y abre la ficha.
        await probarDedo(pg, 'Consulta a 390');
        await probarMapa(pg, D, 'Consulta a 390');
        const W = await leerResumen(pg);
        control('Consulta a 390: con un departamento abierto, sin correrse de costado', W.corrimiento <= 0, String(W.corrimiento));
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
    // ── 5. Sin coordenadas: el mapa pinta los departamentos igual; al abrir uno, ningún punto y todos «sin ubicar» ──
    {
      const D = datos({ conPlanilla: true, conCoord: false });
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 });
      await esperarMapa(pg);
      const V = await leerResumen(pg), dep = await recuentoDeps(pg, D);
      control('sin coordenadas: el mapa pinta los departamentos igual (no hacen falta coordenadas)', V.mapa && V.izquierda === 'rsDonde' && V.deps.length > 0, V.izquierda);
      await tocarLugar(pg, -31.42, -64.19); await esperarMapa(pg);
      const L = await estado(pg);
      control('sin coordenadas: al abrir Capital, ningún punto ni burbuja y todos «sin ubicar»', L.dep === 'CAPITAL' && !L.puntos.length && !L.burbujas.length && L.cabTexto.includes(`${ar(dep.CAPITAL.n)} sin ubicar`)
        && /Ninguno de estos expedientes tiene ubicación todavía/.test(L.nota), L.cabTexto);
      await foto(pg, o.capturas, 'admin_sin_coordenadas_1360');
      control('sin errores de JavaScript (sin coordenadas)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 5b. Capturas del mapa: la provincia, Capital abierto, acercado, la burbuja y la flor; claro y oscuro, 1360 y 390, administrador y Consulta ──
    for (const rol of ['admin', 'veedor']) for (const ancho of [1360, 390]) for (const t of ['claro', 'oscuro']) {
      const D = datos({ conPlanilla: true });
      const pg = await abrir(nav, { rol, D, ancho, oscuro: t === 'oscuro', dedo: ancho === 390, densidad: 2 });
      await esperarMapa(pg);
      const nombre = `mapa_${rol === 'admin' ? 'administrador' : 'consulta'}_${ancho}_${t}`;
      const tarjeta = async cual => { if (!o.capturas) return; await pg.waitForTimeout(200); await (await pg.$('#rsDonde')).screenshot({ path: path.join(o.capturas, `${nombre}_${cual}.png`) }); };
      const tocar = async (x, y) => { if (ancho === 390) await pg.touchscreen.tap(x, y); else await pg.mouse.click(x, y); };
      await tarjeta('1_provincia');
      await tocar(...await enPantalla(pg, -31.42, -64.19)); await esperarMapa(pg);
      const L = await estado(pg), W = await leerResumen(pg);
      control(`${ROL[rol]} a ${ancho} en ${t}: Capital abierto, con sus puntos y su burbuja, nítido y sin correrse de costado`, L.dep === 'CAPITAL' && L.puntos.length > 0 && L.burbujas.length > 0 && W.corrimiento <= 0 && Math.abs(L.densidad - 2) < 0.05,
        `${L.puntos.length} puntos · ${L.burbujas.length} burbujas · densidad ${L.densidad} · ${W.corrimiento}`);
      await tarjeta('2_capital');
      // Más acercado, en la localidad: dos pasos del botón + (se sigue viendo el fondo para orientarse).
      await pg.click('#rsMapaL .leaflet-control-zoom-in'); await pg.waitForTimeout(450); await pg.click('#rsMapaL .leaflet-control-zoom-in'); await pg.waitForTimeout(450); await esperarMapa(pg);
      const Z = await estado(pg);
      control(`${ROL[rol]} a ${ancho} en ${t}: se sigue acercando con el botón +`, Z.zoom === L.zoom + 2 && Z.dep === 'CAPITAL', `${L.zoom} → ${Z.zoom}`);
      await tarjeta('3_acercado');
      await pg.click('#rsDondeCab [data-accion="provincia"]'); await esperarMapa(pg);
      await tocar(...await enPantalla(pg, -31.42, -64.19)); await esperarMapa(pg);
      const B = (await estado(pg)).burbujas[0];
      if (ancho !== 390) { await pg.hover(`#rsMapaL [data-burbuja="${B.k}"]`); await pg.waitForTimeout(200); }
      await tarjeta('4_burbuja');
      await pg.click(`#rsMapaL [data-burbuja="${B.k}"]`); await pg.waitForTimeout(250); await esperarMapa(pg);
      const F = await estado(pg);
      control(`${ROL[rol]} a ${ancho} en ${t}: la flor de la burbuja, con todos`, !!F.flor && F.flor.puntos.length === B.n, `${F.flor ? F.flor.puntos.length : 0} / ${B.n}`);
      if (ancho !== 390) await pg.mouse.move(5, 5);
      await tarjeta('5_flor');
      control(`sin errores de JavaScript (mapa, ${ROL[rol]}, ${ancho}, ${t})`, !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 5c. Densidad 3 (un teléfono actual): el lienzo de los puntos sale con tres píxeles por punto ──
    {
      const D = datos({ conPlanilla: true });
      const pg = await abrir(nav, { rol: 'veedor', D, ancho: 390, dedo: true, densidad: 3 });
      await esperarMapa(pg);
      await pg.touchscreen.tap(...await enPantalla(pg, -31.42, -64.19)); await esperarMapa(pg);
      const L = await estado(pg);
      control('con densidad 3, el lienzo de los puntos es nítido (3 píxeles por punto)', L.dep === 'CAPITAL' && Math.abs(L.densidad - 3) < 0.05, String(L.densidad));
      control('sin errores de JavaScript (densidad 3)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 5d. 50.000 expedientes, 15.000 en Capital (la mitad con la parcela y la mitad solo con la localidad) ──
    {
      const D = datos({ conPlanilla: true });
      D.registros = D.registros.filter(r => (r.derivado.geo || {}).dep_nombre !== 'CAPITAL');
      // Los demás, por toda la provincia: estimados con la planilla, la mayoría solo con la localidad.
      while (D.registros.length < 35000) { const r = planilla(['ELEGIBLE', 'ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'][D.registros.length % 4]); if ((r.derivado.geo || {}).dep_nombre !== 'CAPITAL') D.registros.push(r); }
      D.registros = D.registros.concat(registrosCapital(15000));
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 });
      await esperarMapa(pg);
      const dep = await recuentoDeps(pg, D), cap = dep.CAPITAL, nPts = Object.keys(cap.puntos).length, enLoc = cap.aprox.CORDOBA;
      control('50.000: Capital tiene 15.000, la mitad con la parcela y la mitad solo con la localidad', D.registros.length === 50000 && cap.n === 15000 && nPts === 7500 && enLoc.n === 7500, `${D.registros.length} · ${cap.n} · ${nPts} · ${enLoc.n}`);
      // El Resumen se vuelve a dibujar entero (como al cambiar un dato) sin trabar la página: ninguna tarea larga de más de 200 ms.
      const dib = await pg.evaluate(async () => { const largas = []; const po = new PerformanceObserver(l => l.getEntries().forEach(e => largas.push(e.duration))); po.observe({ entryTypes: ['longtask'] });
        const t0 = performance.now(); document.getElementById('modoOscuro') && 0; window.dispatchEvent(new Event('resize'));
        location.hash = '#expedientes'; await new Promise(r => setTimeout(r, 300)); const t1 = performance.now(); location.hash = '#resumen';
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const ms = performance.now() - t1; await new Promise(r => setTimeout(r, 300)); po.disconnect(); return { ms, largas, t0 }; });
      control('50.000: volver al Resumen no traba la página (menos de 200 ms, sin tareas largas de más de 200 ms)', dib.ms < 200 && dib.largas.every(x => x < 200), `${dib.ms.toFixed(0)} ms · tareas largas: ${dib.largas.map(x => Math.round(x)).join(', ') || 'ninguna'}`);
      // Abrir Capital: desde el clic hasta que están los 7.500 puntos y la burbuja, con el vuelo incluido.
      const p = await enPantalla(pg, -31.42, -64.19);
      await pg.evaluate(() => { window.__largas = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__largas.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); });
      const t0 = Date.now(); await pg.mouse.click(p[0], p[1]);
      await pg.waitForFunction(() => { const e = window.PierriMapaResumen.estado(); return e.dep === 'CAPITAL' && e.listo; }, null, { timeout: 8000, polling: 'raf' });
      const tAbrir = Date.now() - t0; await pg.waitForTimeout(250);
      const L = await estado(pg), largas = await pg.evaluate(() => window.__largas);
      control('50.000: Capital se abre en menos de 1 s (el vuelo y los 7.500 puntos), sin trabar', tAbrir < 1000 && L.ms < 300 && largas.every(x => x < 300), `${tAbrir} ms del clic a los puntos · ponerlos ${L.ms.toFixed(0)} ms · tareas largas: ${largas.join(', ') || 'ninguna'}`);
      control('50.000: están los 7.500 puntos y una sola burbuja con los 7.500 de la localidad (no una espiral)', L.puntos.length === nPts && L.puntos.every(q => cap.puntos[q.hash]) && L.burbujas.length === 1 && L.burbujas[0].n === enLoc.n
        && L.burbujas[0].e === enLoc.e && L.burbujas[0].no === enLoc.no && L.burbujas[0].s === enLoc.s && /Tocá para abrir la lista/.test(L.burbujas[0].lineas.join(' ')), `${L.puntos.length} puntos · burbuja de ${L.burbujas.map(b => b.n).join(', ')}`);
      control('50.000: todos los puntos quedan adentro de Capital (ninguno encima de un vecino)', (await pg.evaluate(() => { const M = window.PierriMapaResumen; return M.estado().puntos.filter(q => M.depEn(q.lat, q.lon) !== 'CAPITAL').length; })) === 0);
      // Pasar el mouse y acercar con 7.500 puntos: sin tareas largas.
      const b = await cajaMapa(pg);
      await pg.evaluate(() => { window.__largas.length = 0; });
      for (let i = 0; i < 40; i++) await pg.mouse.move(b[0] + b[2] * (0.25 + i / 80), b[1] + b[3] * (0.3 + i / 100));
      await pg.click('#rsMapaL .leaflet-control-zoom-in'); await pg.waitForTimeout(600); await esperarMapa(pg);
      const largas2 = await pg.evaluate(() => window.__largas);
      control('50.000: pasar el mouse y acercar con 7.500 puntos no traba (sin tareas largas de más de 200 ms)', largas2.every(x => x < 200), `tareas largas: ${largas2.join(', ') || 'ninguna'}`);
      await foto(pg, o.capturas, 'capital_15000');
      // La burbuja con muchos (más de 300): abre la lista de esa localidad.
      await pg.click('#rsDondeCab [data-accion="provincia"]'); await esperarMapa(pg);
      await pg.mouse.click(...await enPantalla(pg, -31.42, -64.19)); await esperarMapa(pg);
      await pg.click('#rsMapaL [data-burbuja]'); await pg.waitForTimeout(700);
      const enLista = D.registros.filter(r => { const g = r.derivado.geo || {}; return g.dep_nombre === 'CAPITAL' && g.localidad === 'CORDOBA'; }).length;
      const lista = { hash: await pg.evaluate(() => location.hash), dep: await pg.inputValue('#fDep'), loc: await pg.inputValue('#fLoc'), n: await cuantosEnLista(pg) };
      control('50.000: tocar la burbuja de 7.500 abre la lista de esa localidad', lista.hash === '#expedientes' && lista.dep === 'CAPITAL' && lista.loc === 'CORDOBA' && lista.n === enLista, JSON.stringify(lista) + ' / ' + enLista);
      control('sin errores de JavaScript (50.000)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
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
        // Sin Leaflet (no hay internet): queda el dibujo de la provincia por departamento, sin puntos, con un aviso de una línea.
        const S = await pg.evaluate(() => ({ leaflet: !!window.L, mapaL: !!document.getElementById('rsMapaL'), deps: [...document.querySelectorAll('#rsMapaSvg .rs-deps-mapa path')].map(p => [p.dataset.clave, Number(p.dataset.clase), p.getAttribute('class')]),
          nota: (document.getElementById('rsMapaNota') || {}).textContent || '', ley: (document.querySelector('#rsDondeCab .rs-ley-mapa') || {}).textContent || '' }));
        control('suelto y sin Leaflet: queda el dibujo de la provincia por departamento (26, pintados por clase), sin puntos, con un aviso de una línea', !S.leaflet && !S.mapaL && S.deps.length === 26 && S.deps.some(d => d[1] > 0)
          && S.deps.every(d => d[1] ? /rs-d[1-5]/.test(d[2]) : d[2] === 'rs-d0') && S.nota === 'Sin conexión, el mapa no se acerca ni muestra los expedientes.' && /^Elegibles por departamento/.test(S.ley), S.nota);
        const pd = await pg.evaluate(() => { const p = [...document.querySelectorAll('#rsMapaSvg .rs-deps-mapa path')].find(p => Number(p.dataset.clase) > 0), r = p.getBoundingClientRect(); p.scrollIntoView({ block: 'center' }); const q = p.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
        await pg.mouse.move(pd[0], pd[1]); await pg.waitForTimeout(100);
        const tipS = await pg.evaluate(() => { const t = document.getElementById('rsTip'); return t && !t.classList.contains('oculto') ? t.innerText : ''; });
        control('suelto y sin Leaflet: al pasar, el cartel del departamento', /: [\d.]+ elegibles? de [\d.]+ evaluables? \(\d+ %\)/.test(tipS) || /sin expedientes/.test(tipS), tipS.replace(/\n/g, ' | '));
        await foto(pg, o.capturas, 'suelto_1360');
        await pg.click('#rsDeps a.rs-dep[data-dep]'); await pg.waitForTimeout(400);
        control('suelto y sin Leaflet: la fila del departamento abre su lista', await pg.evaluate(() => location.hash) === '#expedientes' && (await pg.inputValue('#fDep')) !== '', await pg.inputValue('#fDep'));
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
  const tope = setTimeout(() => { console.error('La prueba pasó los 8 minutos: se corta.'); process.exit(1); }, 8 * 60 * 1000);
  tope.unref();
  main().then(c => process.exit(c)).catch(e => { console.error('No se pudo probar: ' + (e && e.stack || e)); process.exit(1); });
}
