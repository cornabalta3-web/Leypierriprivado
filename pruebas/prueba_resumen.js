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
 *   - el mapa pinta cada departamento con la clase que le toca según un recuento hecho acá (quintiles redondeados de
 *     los elegibles, de claro a oscuro; sin expedientes, gris), con la leyenda de los rangos y el cartel «Capital: N
 *     elegibles de M evaluables (P %)», al pasar y con el foco;
 *   - al tocar un departamento (en el mapa, con Enter o Espacio, o en su fila de «Por departamento») el lienzo dibuja un
 *     punto por expediente con coordenadas, con el color del resultado y la marca de la certeza (lo cuenta un gancho de
 *     prueba y se mira el color de los píxeles); los de ubicación aproximada no se pisan; tocar un punto abre su ficha;
 *     «‹ Toda la provincia» y Esc vuelven; «Abrir en el mapa grande» abre el mapa con ese departamento;
 *   - dibujar 15.000 puntos en un departamento tarda menos de 200 ms;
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
 * Muchos expedientes en Capital, para medir el lienzo: la mitad con la ubicación aproximada de la localidad (todos en
 * el mismo punto, en espiral) y la otra mitad repartidos por la ciudad; de los tres resultados y las tres certezas.
 */
function registrosCapital(n) {
  const L = [], res = ['ELEGIBLE', 'ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'];
  for (let i = 0; i < n; i++) {
    const g = { localidad: 'CORDOBA', dep_nombre: 'CAPITAL' };
    if (i % 2) Object.assign(g, { lat: -31.42, lon: -64.19, ubicacion_aproximada: 'localidad' });
    else Object.assign(g, { lat: -31.42 + (azar() - 0.5) * 0.2, lon: -64.19 + (azar() - 0.5) * 0.24 });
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
async function abrir(nav, { rol, D, ancho, oscuro, quieto }) {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: 1000 }, colorScheme: oscuro ? 'dark' : 'light', reducedMotion: quieto ? 'reduce' : 'no-preference' });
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
/** Por departamento, contado acá con clasificar y certeza: evaluables, resultados y los que tienen coordenadas. */
function recuentoDeps(pg, D) {
  return pg.evaluate(D => {
    const P = window.PierriCore, PP = window.PierriPasos, deps = {};
    const clave = n => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\./g, '').replace(/\s+/g, ' ').trim()
      .replace(/^GRAL /, 'GENERAL ').replace(/^PTE /, 'PRESIDENTE ');
    for (const r of D.registros) {
      const d = r.derivado, c = P.clasificar(d); if (c === 'NO_APLICA' || (d.sigue_estimada && c === 'REVISAR')) continue;
      const g = d.geo || {}; if (!g.dep_nombre) continue;
      const k = clave(g.dep_nombre), x = deps[k] || (deps[k] = { n: 0, e: 0, no: 0, s: 0, puntos: {}, sinCoord: 0 });
      const res = /^ELEGIBLE/.test(c) ? 'ELEGIBLE' : /^NO_ELEGIBLE/.test(c) ? 'NO_ELEGIBLE' : 'SIN_DATO';
      x.n++; x[{ ELEGIBLE: 'e', NO_ELEGIBLE: 'no', SIN_DATO: 's' }[res]]++;
      if (g.lat != null && g.lon != null) x.puntos[r.hash] = { res, cert: PP.certeza(r), aprox: !!g.ubicacion_aproximada, exp: d.expediente, lat: g.lat, lon: g.lon };
      else x.sinCoord++;
    }
    return deps;
  }, D);
}
/** Lo que se ve del mapa: cada departamento (clave, clase, tono, foco, cartel, color), la leyenda, la cabecera y el cartel. */
function leerMapa(pg) {
  return pg.evaluate(() => {
    const q = s => document.querySelector(s), raiz = getComputedStyle(document.documentElement), tok = t => raiz.getPropertyValue(t).trim();
    const rgb = c => { const m = String(c).match(/\d+(\.\d+)?/g) || []; return m.slice(0, 3).map(Number).join(','); };
    const hexrgb = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).join(','); };
    const tip = q('#rsTip');
    return {
      paths: [...document.querySelectorAll('#rsMapaSvg .rs-deps-mapa path')].map(p => { const t = Number((p.getAttribute('class').match(/rs-d(\d)/) || [])[1]);
        return { clave: p.dataset.clave || null, clase: p.dataset.clase ? Number(p.dataset.clase) : 0, tono: t, tab: p.getAttribute('tabindex'), label: p.getAttribute('aria-label'),
          fill: rgb(getComputedStyle(p).fill), token: hexrgb(tok('--dep-' + t)) }; }),
      ley: [...document.querySelectorAll('#rsDondeCab .rs-ley-mapa [data-clase]')].map(x => ({ clase: Number(x.dataset.clase), desde: x.dataset.desde, hasta: x.dataset.hasta, texto: x.textContent })),
      leyTexto: (q('#rsDondeCab .rs-ley-mapa') || {}).textContent || '', cab: (q('#rsDondeCab') || {}).innerText || '', cabTexto: ((q('#rsDondeCab') || {}).textContent || '').replace(/\s+/g, ' '), nota: (q('#rsMapaNota') || {}).textContent || '',
      tip: tip && !tip.classList.contains('oculto') ? tip.innerText : null, resalte: (q('#rsMapaSvg .rs-resalte') || { getAttribute: () => '' }).getAttribute('d'),
      foco: !!q('#rsMapaSvg .rs-resalte.foco'), abierto: !!q('#rsMapaSvg.abierto'), vb: (q('#rsMapaSvg') || { getAttribute: () => '' }).getAttribute('viewBox'),
      activo: document.activeElement ? (document.activeElement.dataset.clave ? 'path:' + document.activeElement.dataset.clave : document.activeElement.dataset.accion || document.activeElement.tagName) : null,
    };
  });
}
const estadoLienzo = pg => pg.evaluate(() => window.PierriMapaResumen.estado());
/** Espera a que termine la animación del acercamiento y a que el lienzo esté dibujado (o vacío, en la provincia). */
async function esperarMapa(pg) {
  await pg.waitForFunction(() => { const e = window.PierriMapaResumen.estado(); return !e.anim && (!e.dep || e.dibujados >= 0); }, null, { timeout: 5000 });
  await pg.waitForTimeout(120);
}
/** El color de un píxel del lienzo, en «r,g,b». */
function pixel(pg, x, y) {
  return pg.evaluate(([x, y]) => { const cv = document.querySelector('#rsMapaCaja canvas'), k = cv.width / cv.getBoundingClientRect().width;
    const d = cv.getContext('2d').getImageData(Math.floor(x * k), Math.floor(y * k), 1, 1).data; return [d[0], d[1], d[2], d[3]]; }, [x, y]);
}
const hexARgb = h => { h = String(h).trim().replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
/** Dónde está la caja del mapa en la pantalla; si no se ve entera, primero la trae a la vista. */
function cajaEnVista(pg) {
  return pg.evaluate(() => { const c = document.getElementById('rsMapaCaja'); let r = c.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) { c.scrollIntoView({ block: 'center' }); r = c.getBoundingClientRect(); } return [r.left, r.top]; });
}
/** Toca un lugar de la caja del mapa (x, y relativos a la caja). */
async function tocarMapa(pg, x, y) { const b = await cajaEnVista(pg); await pg.mouse.click(b[0] + x, b[1] + y); }
async function pasarMapa(pg, x, y) { const b = await cajaEnVista(pg); await pg.mouse.move(b[0] + x, b[1] + y); }
/**
 * El mapa por departamento, de punta a punta, con un perfil: las clases contra el recuento, el cartel, abrir un
 * departamento (en el mapa y con el teclado), los puntos con su color y su marca, tocar un punto, volver y la fila.
 */
async function probarMapa(pg, D, quien, capturas, prefijo) {
  const dep = await recuentoDeps(pg, D), M = await leerMapa(pg);
  const conDatos = M.paths.filter(p => p.clave);
  const nDe = cl => (dep[claveNom(cl)] || { n: 0, e: 0 });
  const cortes = cortesEsperados(M.paths.map(p => p.clave ? nDe(p.clave).e : 0));
  // 1. La clase de cada departamento, contra el recuento hecho acá.
  const malClase = conDatos.filter(p => p.clase !== claseEsperada(nDe(p.clave).e, cortes));
  control(`${quien}: cada departamento tiene la clase que le toca (${cortes.length + 1} clases, cortes ${cortes.join(', ')})`, conDatos.length > 0 && !malClase.length,
    malClase.slice(0, 3).map(p => `${p.clave}: ${p.clase} (${nDe(p.clave).e} elegibles)`).join(' · ') || `${conDatos.length} departamentos con expedientes`);
  const sinNada = M.paths.filter(p => !p.clave);
  control(`${quien}: los departamentos sin expedientes van en gris, sin foco, y el recuento tampoco les da expedientes`,
    sinNada.every(p => p.tono === 0 && p.tab === null && /: sin expedientes$/.test(p.label) && !nDe(p.label.split(':')[0]).n) && Object.keys(dep).every(k => conDatos.some(p => claveNom(p.clave) === k)),
    `${sinNada.length} sin expedientes`);
  control(`${quien}: la leyenda tiene los rangos de los cortes y cada departamento cae en el suyo`,
    M.ley.filter(l => l.clase).length === cortes.length + 1 && M.ley.filter(l => l.clase).every((l, i) => Number(l.desde) === (i ? cortes[i - 1] + 1 : 0) && (i < cortes.length ? Number(l.hasta) === cortes[i] : true))
    && conDatos.every(p => { const l = M.ley.find(x => x.clase === p.clase), e = nDe(p.clave).e; return l && e >= Number(l.desde) && (l.hasta === '' || e <= Number(l.hasta)); })
    && /^Elegibles por departamento/.test(M.leyTexto), M.leyTexto);
  const tonos = [...new Set(conDatos.map(p => p.clase + ':' + p.tono))].map(x => x.split(':').map(Number)).sort((a, b) => a[0] - b[0]);
  control(`${quien}: más elegibles, más oscuro (el tono sube con la clase) y cada uno con el color de su tono`,
    tonos.every((t, i) => !i || t[1] > tonos[i - 1][1]) && M.paths.every(p => p.fill === p.token), JSON.stringify(tonos));
  const malCartel = conDatos.filter(p => { const x = nDe(p.clave), nombre = p.label.split(':')[0];
    return !p.label.startsWith(`${nombre}: ${x.e.toLocaleString('es-AR')} ${x.e === 1 ? 'elegible' : 'elegibles'} de ${x.n.toLocaleString('es-AR')} ${x.n === 1 ? 'evaluable' : 'evaluables'} (${Math.round(x.e / x.n * 100)} %)`); });
  control(`${quien}: cada departamento dice «Nombre: N elegibles de M evaluables (P %)»`, !malCartel.length, (malCartel[0] || conDatos[0]).label);
  // 2. Al pasar, el cartel y el contorno.
  const capital = conDatos.find(p => claveNom(p.clave) === 'CAPITAL');
  const caja = await pg.evaluate(c => { const p = document.querySelector(`#rsMapaSvg path[data-clave="${c}"]`), a = p.getBoundingClientRect(), b = document.getElementById('rsMapaCaja').getBoundingClientRect();
    return [a.left - b.left + a.width / 2, a.top - b.top + a.height / 2]; }, capital.clave);
  await pasarMapa(pg, caja[0], caja[1]); await pg.waitForTimeout(80);
  const H = await leerMapa(pg);
  control(`${quien}: al pasar por Capital, el cartel lo dice y el contorno se marca`, H.tip === capital.label && !!H.resalte, H.tip);
  // 3. Tocar Capital: se acerca y dibuja un punto por expediente con coordenadas.
  await tocarMapa(pg, caja[0], caja[1]); await esperarMapa(pg);
  const L = await estadoLienzo(pg), A = await leerMapa(pg), x = nDe(capital.clave);
  const esperados = x.puntos, nEsp = Object.keys(esperados).length;
  control(`${quien}: tocar Capital lo abre y dibuja un punto por expediente con coordenadas`, A.abierto && L.dep === capital.clave && L.dibujados === nEsp && L.puntos.length === nEsp,
    `${L.dibujados} dibujados / ${nEsp} con coordenadas (${x.sinCoord} sin)`);
  const tok = await pg.evaluate(() => { const r = getComputedStyle(document.getElementById('rsMapaCaja')), t = n => r.getPropertyValue(n).trim(); const o = {};
    for (const k of ['eleg', 'no-eleg', 'sin-fecha']) { o[k] = t('--' + k); o[k + '-osc'] = t(`--${k}-osc`); o[k + '-tinte'] = t(`--${k}-tinte`); } o.blanco = t('--blanco'); return o; });
  const RT = { ELEGIBLE: 'eleg', NO_ELEGIBLE: 'no-eleg', SIN_DATO: 'sin-fecha' };
  const malPunto = L.puntos.filter(p => { const e = esperados[p.hash], k = e && RT[e.res];
    return !e || p.res !== e.res || p.cert !== e.cert || p.aprox !== e.aprox || p.punteado !== (e.cert === 'estimado')
      || p.fill !== (e.cert === 'estimado' ? tok[k + '-tinte'] : e.cert === 'controlado' ? tok[k + '-osc'] : tok[k]) || p.stroke !== (e.cert === 'estimado' ? tok[k] : tok.blanco); });
  control(`${quien}: cada punto con el color de su resultado y la marca de su certeza`, !malPunto.length && new Set(L.puntos.map(p => p.res + p.cert)).size >= 3,
    malPunto.length ? JSON.stringify(malPunto[0]) : [...new Set(L.puntos.map(p => p.res + '/' + p.cert))].join(' '));
  // El color de verdad, en los píxeles: el centro de los puntos sueltos (sin otro cerca).
  // Solo los que se ven (algunas parcelas inventadas caen fuera del recuadro del departamento) y su vecino más cercano.
  const [anchoL, altoL] = L.lienzo, adentro = p => p.x > L.r + 2 && p.y > L.r + 2 && p.x < anchoL - L.r - 2 && p.y < altoL - L.r - 2;
  for (const p of L.puntos) p.nn = adentro(p) ? Math.min(...L.puntos.filter(o => o !== p).map(o => Math.hypot(o.x - p.x, o.y - p.y))) : -1;
  const sueltos = L.puntos.filter(p => p.x > 2 && p.y > 2 && p.nn > 2 * L.r + 1);
  let malPx = 0, vistos = 0; const porTipo = {};
  for (const p of sueltos) { const t = p.res + p.cert; if ((porTipo[t] = (porTipo[t] || 0) + 1) > 2) continue; vistos++;
    const px = await pixel(pg, p.x, p.y), esp = hexARgb(p.fill); if (px[3] < 250 || px.slice(0, 3).some((v, i) => Math.abs(v - esp[i]) > 3)) malPx++; }
  control(`${quien}: en el lienzo, el centro de cada punto tiene su color`, vistos > 0 && !malPx, `${vistos - malPx} de ${vistos} puntos sueltos`);
  // Los de ubicación aproximada caen en el mismo lugar: en espiral, sin pisarse.
  const aprox = L.puntos.filter(p => p.aprox); let pisados = 0;
  for (let i = 0; i < aprox.length; i++) for (let j = i + 1; j < aprox.length; j++) if (Math.hypot(aprox[i].x - aprox[j].x, aprox[i].y - aprox[j].y) < 2 * L.r) pisados++;
  control(`${quien}: los de ubicación aproximada, en espiral alrededor de su localidad, sin pisarse`, aprox.length > 1 && !pisados, `${aprox.length} aproximados, ${pisados} pares pisados`);
  control(`${quien}: arriba dice «‹ Toda la provincia», el nombre, las cifras y los sin ubicar`, /‹ Toda la provincia/.test(A.cab) && /Abrir en el mapa grande/.test(A.cab) && /\nCapital\n/.test('\n' + A.cab + '\n')
    && A.cabTexto.includes(`${x.e.toLocaleString('es-AR')} elegible`) && A.cabTexto.includes(`${x.no.toLocaleString('es-AR')} no elegible`) && A.cabTexto.includes(`${x.s.toLocaleString('es-AR')} sin fecha`)
    && (x.sinCoord ? A.cabTexto.includes(`${x.sinCoord.toLocaleString('es-AR')} sin ubicar`) : !/sin ubicar/.test(A.cabTexto)) && /punteado: estimado|lleno: leído/.test(A.cabTexto), A.cabTexto);
  // Al pasar por un punto, su cartel: aproximado y controlado.
  const pa = sueltos.find(p => p.aprox) || aprox[0];
  await pasarMapa(pg, pa.x, pa.y); await pg.waitForTimeout(60);
  const T1 = (await leerMapa(pg)).tip || '';
  control(`${quien}: el cartel de un punto aproximado dice el expediente y «ubicación aproximada: la localidad»`, T1.includes(esperados[pa.hash].exp) && /ubicación aproximada: la localidad/.test(T1), T1.replace(/\n/g, ' | '));
  const pc = L.puntos.filter(p => p.cert === 'controlado').sort((a, b) => b.nn - a.nn)[0];
  if (pc) { await pasarMapa(pg, pc.x, pc.y); await pg.waitForTimeout(60); const T2 = (await leerMapa(pg)).tip || '';
    control(`${quien}: el cartel de un punto controlado dice «controlado»`, T2.includes(esperados[pc.hash].exp) && /· controlado/.test(T2), `${T2.replace(/\n/g, ' | ')} (${Math.round(pc.x)}, ${Math.round(pc.y)}, vecino a ${pc.nn.toFixed(1)})`); }
  await foto(pg, capturas, prefijo + '_capital');
  // 4. Tocar un punto abre la ficha de ese expediente.
  const pt = L.puntos.filter(p => !p.aprox).sort((a, b) => b.nn - a.nn)[0];
  await tocarMapa(pg, pt.x, pt.y); await pg.waitForTimeout(500);
  const ficha = await pg.evaluate(() => ({ hash: location.hash, det: (document.querySelector('#filas tr.det') || { dataset: {} }).dataset.hash || null }));
  control(`${quien}: tocar un punto abre la ficha de ese expediente`, ficha.hash === '#expedientes' && ficha.det === pt.hash, `${ficha.hash} · ${ficha.det} / ${pt.hash}`);
  // Al volver al Resumen, Capital sigue abierto; «‹ Toda la provincia» vuelve.
  await irA(pg, 'resumen'); await esperarMapa(pg);
  const V2 = await estadoLienzo(pg);
  control(`${quien}: al volver al Resumen, el departamento sigue abierto y dibujado`, V2.dep === capital.clave && V2.dibujados === nEsp, `${V2.dep} · ${V2.dibujados}`);
  await pg.click('#rsDondeCab [data-accion="provincia"]'); await esperarMapa(pg);
  const P1 = await leerMapa(pg), L1 = await estadoLienzo(pg);
  const vb1 = String(P1.vb).split(' ').map(Number);
  control(`${quien}: «‹ Toda la provincia» vuelve: sin puntos y con toda la provincia`, !P1.abierto && !L1.dep && L1.dibujados === 0 && vb1[0] === 0 && vb1[1] === 0 && vb1[2] === 430 && /^Dónde/.test(P1.cab), P1.vb);
  // Esc también vuelve.
  await pg.click(`#rsMapaSvg path[data-clave="${capital.clave}"]`, { force: true }); await esperarMapa(pg);
  await pg.keyboard.press('Escape'); await esperarMapa(pg);
  control(`${quien}: Esc vuelve a toda la provincia`, !(await estadoLienzo(pg)).dep);
  // 5. El teclado: el tabulador llega a los departamentos (en orden alfabético), Enter abre, Esc vuelve al mismo, Espacio abre.
  await pg.focus('#rsDondeCab a[data-ir="mapa"]'); await pg.keyboard.press('Tab'); await pg.waitForTimeout(80);
  const K0 = await leerMapa(pg), primero = conDatos.slice().sort((a, b) => a.label.localeCompare(b.label, 'es'))[0];
  control(`${quien}: con el tabulador se llega al primer departamento (alfabético), con su cartel y su contorno de foco`, K0.activo === 'path:' + primero.clave && K0.tip === primero.label && K0.foco, `${K0.activo} · ${K0.tip}`);
  await pg.keyboard.press('Enter'); await esperarMapa(pg);
  const K1 = await leerMapa(pg), KL1 = await estadoLienzo(pg);
  control(`${quien}: Enter lo abre y el foco pasa a «‹ Toda la provincia»`, KL1.dep === primero.clave && K1.activo === 'provincia', `${KL1.dep} · ${K1.activo}`);
  await pg.keyboard.press('Escape'); await esperarMapa(pg);
  const K2 = await leerMapa(pg);
  control(`${quien}: Esc vuelve y el foco queda en el mismo departamento`, !(await estadoLienzo(pg)).dep && K2.activo === 'path:' + primero.clave, K2.activo);
  await pg.keyboard.press(' '); await esperarMapa(pg);
  control(`${quien}: Espacio también lo abre`, (await estadoLienzo(pg)).dep === primero.clave);
  await pg.keyboard.press('Enter'); await esperarMapa(pg);   // el foco está en «‹ Toda la provincia»
  control(`${quien}: Enter en «‹ Toda la provincia» vuelve`, !(await estadoLienzo(pg)).dep && (await leerMapa(pg)).activo === 'path:' + primero.clave);
  // 6. La fila de «Por departamento» hace lo mismo que el mapa.
  await pg.click(`#rsDeps a.rs-dep[data-dep]`); await esperarMapa(pg); await pg.waitForTimeout(700);
  const filaDep = await pg.evaluate(() => document.querySelector('#rsDeps a.rs-dep[data-dep]').dataset.dep), LF = await estadoLienzo(pg);
  control(`${quien}: tocar la primera fila de «Por departamento» abre ese departamento en el mapa del Resumen`, claveNom(LF.dep) === claveNom(filaDep) && await pg.evaluate(() => location.hash) === '#resumen'
    && LF.dibujados === Object.keys(nDe(LF.dep).puntos || {}).length, `${filaDep} → ${LF.dep} · ${LF.dibujados}`);
  const vista = await pg.evaluate(() => { const b = document.getElementById('rsDonde').getBoundingClientRect(); return { top: b.top, alto: innerHeight, ancho: innerWidth }; });
  if (vista.ancho <= 760) control(`${quien}: en el teléfono, la fila lleva la vista hasta el mapa`, vista.top >= -2 && vista.top < vista.alto / 2, String(Math.round(vista.top)));
  // 7. «Abrir en el mapa grande», con ese departamento.
  await pg.click('#rsDondeCab [data-accion="mapa-dep"]'); await pg.waitForTimeout(500);
  control(`${quien}: «Abrir en el mapa grande» abre el mapa con ese departamento`, await pg.evaluate(() => location.hash) === '#mapa' && claveNom(await pg.inputValue('#fDep')) === claveNom(LF.dep), await pg.inputValue('#fDep'));
  await irA(pg, 'resumen'); await esperarMapa(pg);
  if ((await estadoLienzo(pg)).dep) { await pg.keyboard.press('Escape'); await esperarMapa(pg); }
  return { capital, dep };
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
      await probarMapa(pg, D, 'administrador', o.capturas, 'admin_planilla_1360_claro');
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
        await irA(pg, 'resumen'); await esperarMapa(pg);
        // Consulta también mira el mapa por departamento y abre la ficha.
        await probarMapa(pg, D, 'Consulta a 390', null, '');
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
    // ── 5. Sin coordenadas: no hay mapa, el departamento pasa a la izquierda ──
    {
      const D = datos({ conPlanilla: true, conCoord: false });
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 });
      const V = await leerResumen(pg), dep = await recuentoDeps(pg, D);
      control('sin coordenadas: el mapa pinta los departamentos igual (no hacen falta coordenadas)', V.mapa && V.izquierda === 'rsDonde' && V.deps.length > 0, V.izquierda);
      await pg.click('#rsMapaSvg path[data-clave="CAPITAL"]', { force: true }); await esperarMapa(pg);
      const L = await estadoLienzo(pg), M = await leerMapa(pg);
      control('sin coordenadas: al abrir Capital, ningún punto y todos «sin ubicar»', L.dep === 'CAPITAL' && L.dibujados === 0 && M.cabTexto.includes(`${dep.CAPITAL.n.toLocaleString('es-AR')} sin ubicar`)
        && /Ninguno de estos expedientes tiene ubicación todavía/.test(M.nota), M.cabTexto);
      await foto(pg, o.capturas, 'admin_sin_coordenadas_1360');
      control('sin errores de JavaScript (sin coordenadas)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 5b. Capturas del mapa: la provincia y Capital, claro y oscuro, 1360 y 390, administrador y Consulta ──
    for (const rol of ['admin', 'veedor']) for (const ancho of [1360, 390]) for (const t of ['claro', 'oscuro']) {
      const D = datos({ conPlanilla: true });
      const pg = await abrir(nav, { rol, D, ancho, oscuro: t === 'oscuro' });
      await esperarMapa(pg);
      const nombre = `mapa_${rol === 'admin' ? 'administrador' : 'consulta'}_${ancho}_${t}`;
      await foto(pg, o.capturas, nombre + '_provincia');
      await pg.click('#rsMapaSvg path[data-clave="CAPITAL"]', { force: true }); await esperarMapa(pg);
      const L = await estadoLienzo(pg), W = await leerResumen(pg);
      control(`${ROL[rol]} a ${ancho} en ${t}: Capital abierto, dibujado y sin correrse de costado`, L.dep === 'CAPITAL' && L.dibujados > 0 && W.corrimiento <= 0, `${L.dibujados} · ${W.corrimiento}`);
      if (o.capturas) { await pg.waitForTimeout(150); await (await pg.$('#rsDonde')).screenshot({ path: path.join(o.capturas, nombre + '_capital.png') }); }
      control(`sin errores de JavaScript (mapa, ${ROL[rol]}, ${ancho}, ${t})`, !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 5c. 15.000 expedientes en un departamento: el lienzo los dibuja en menos de 200 ms ──
    {
      const D = datos({ conPlanilla: true });
      D.registros = D.registros.filter(r => (r.derivado.geo || {}).dep_nombre !== 'CAPITAL').concat(registrosCapital(15000));
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360, quieto: true });
      await esperarMapa(pg);
      const dep = await recuentoDeps(pg, D), esperados = Object.keys(dep.CAPITAL.puntos).length;
      const t = await pg.evaluate(() => { const p = document.querySelector('#rsMapaSvg path[data-clave="CAPITAL"]'), t0 = performance.now();
        p.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        const total = performance.now() - t0, e = window.PierriMapaResumen.estado(); return { total, ms: e.ms, n: e.dibujados }; });
      // Una segunda vez, ya con los puntos preparados: lo que tarda al volver a dibujar (otro tamaño, otro tema).
      const t2 = await pg.evaluate(async () => { document.documentElement.setAttribute('data-tema', 'oscuro'); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const e = window.PierriMapaResumen.estado(); return { ms: e.ms, n: e.dibujados }; });
      control(`15.000 en un departamento: se dibujan todos (${esperados.toLocaleString('es-AR')} con coordenadas)`, t.n === esperados && esperados === 15000 && t2.n === esperados, `${t.n} / ${esperados}`);
      control('15.000 en un departamento: el lienzo tarda menos de 200 ms, y el toque entero también', t.ms < 200 && t.total < 200 && t2.ms < 200,
        `dibujo ${t.ms.toFixed(1)} ms · toque entero ${t.total.toFixed(1)} ms · redibujo en oscuro ${t2.ms.toFixed(1)} ms`);
      // El punto más cercano al pasar, con 15.000: tiene que contestar al instante.
      const tp = await pg.evaluate(() => { const c = document.getElementById('rsMapaCaja'), b = c.getBoundingClientRect(), t0 = performance.now();
        for (let i = 0; i < 200; i++) c.querySelector('svg').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: b.left + b.width * (0.3 + i / 500), clientY: b.top + b.height / 2 }));
        return (performance.now() - t0) / 200; });
      control('15.000 en un departamento: buscar el punto al pasar el mouse tarda menos de 5 ms', tp < 5, `${tp.toFixed(2)} ms por movimiento`);
      await foto(pg, o.capturas, 'capital_15000');
      control('sin errores de JavaScript (15.000)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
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
  const tope = setTimeout(() => { console.error('La prueba pasó los 8 minutos: se corta.'); process.exit(1); }, 8 * 60 * 1000);
  tope.unref();
  main().then(c => process.exit(c)).catch(e => { console.error('No se pudo probar: ' + (e && e.stack || e)); process.exit(1); });
}
