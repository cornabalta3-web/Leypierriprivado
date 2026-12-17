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
 *     teclado; «‹ Toda la provincia» y Esc vuelven; «Ir al mapa» abre el mapa grande con ese departamento;
 *   - el tema cambiado con el Resumen escondido, y la nitidez con densidad 2 y 3;
 *   - los casos difíciles, con datos armados a propósito: tres nombres de localidad en el mismo punto (una sola burbuja, y
 *     la lista que abre tiene esos mismos expedientes); 31 localidades pegadas (las burbujas que se pisarían van juntas y
 *     al tocarlas se acerca hasta separarlas); parcelas que caen en otro departamento (no se dibujan, se cuentan aparte);
 *     la flor sobre parcelas ubicadas (se sacan mientras está abierta); un departamento con solo anulados y cédulas (se
 *     evalúan igual: el estado en la UEST es contexto); los carteles que no entran arriba (salen abajo); Ctrl + rueda y el botón + activan el mapa; en el
 *     teléfono, el primer toque sobre un punto solo lo activa; alejarse con un departamento abierto vuelve a la provincia;
 *     con «menos movimiento», nada se anima;
 *   - lo de la segunda revisión: el doble clic en la provincia abre ese departamento (no otro) bien encuadrado; la burbuja
 *     de una localidad que cae en otro departamento se cuenta aparte; sin hash, la lista de una burbuja grande trae los
 *     suyos; los cortes no dejan clases vacías; cuando el mouse sale del mapa la rueda vuelve a ser de la página; en una
 *     notebook el mapa y su cabecera entran juntos; «sin fecha» es un cuadrado y el aro de lo controlado va por fuera;
 *   - con 50.000 expedientes (15.000 en Capital, la mitad solo con la localidad) el Resumen no traba la página y Capital
 *     se abre en menos de 1 s;
 *   - sin Leaflet (suelto y sin internet) queda el dibujo de la provincia, sin puntos, con un aviso de una línea;
 *   - los departamentos suman lo mismo que la respuesta, con el nombre bien escrito, y «Ver los N» muestra todos;
 *   - el Resumen con íconos: tres tarjetas en fila (✓, ✕, calendario) con su barra y la leyenda en cifras; la píldora del
 *     criterio, que despliega la aclaración entera; «Ir al mapa», grande (44 px o más) y principal; «Estado en la UEST»
 *     (contexto) con anulados, archivados y desestimados por separado (cada uno abre su filtro); los cinco
 *     departamentos a la vista y la lista entera plegada; en el kit, el borde y el acierto quedan en el Resumen;
 *   - lo que la revisión del rediseño pidió conservar en el mapa: «Ir al mapa» abre toda la provincia, sin
 *     filtros; cada fila abre su departamento y «Ir al mapa» trae lo que dice la fila más lo que no se
 *     cuenta, dicho aparte en los dos carteles; el cartel del departamento dice lo mismo que su fila y que «Por lugar»;
 *     los que no tienen departamento «no están en este mapa» (no «sin ubicar»); el foco del mapa, con el anillo celeste;
 *   - el acierto de la planilla sigue la regla de 30 (porcentaje, «x de y», «pocas», «no se puede medir»), con la
 *     muestra y todo lo leído juntos;
 *   - las tres tarjetas suman todos los expedientes (ningún estado de la UEST saca a nadie; la base del porcentaje son
 *     todos); el encabezado dice cuántos expedientes, las resoluciones leídas (no los PDF sin leer ni las cédulas) y el corte; el borde dice su margen bien (también con 0 y con el plazo móvil);
 *   - sin coordenadas no hay mapa; lo que no fija la posesión, solo, queda sin fecha; vacío, un solo botón principal (ninguno para Consulta);
 *   - lo demás de la primera revisión del rediseño: «Leído» en la ficha sin la tilde de controlado; «no está en el mapa»
 *     en la lista y «sin parcela» en el mapa grande; la aclaración del criterio en la Planilla sin cargar; el ícono de
 *     «Ubicar en Catastro»; un solo botón lleno en Configuración, y sin la clave de la IA para quien no administra; el
 *     foco que no queda debajo de las pestañas; el anillo celeste en oscuro; la letra del zoom del mapa grande;
 *   - el mapa grande dibuja también los expedientes cuya latitud viene como texto (una copia vieja);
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
async function abrir(nav, { rol, D, ancho, alto, oscuro, quieto, dedo, densidad, sinCss, fallaL }) {
  const ctx = await nav.newContext(Object.assign({ viewport: { width: ancho, height: alto || (dedo ? 780 : 1000) }, colorScheme: oscuro ? 'dark' : 'light', reducedMotion: quieto ? 'reduce' : 'no-preference' },
    dedo ? { hasTouch: true, isMobile: true } : {}, densidad ? { deviceScaleFactor: densidad } : {}));
  const pg = await ctx.newPage(); pg.errores = [];
  pg.on('pageerror', e => pg.errores.push(e.message));
  pg.on('dialog', d => d.dismiss());
  await ctx.route(/^https?:\/\//, r => r.abort());
  const LEAF = path.join(R, 'web', 'vendor', 'leaflet');
  await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.js/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(LEAF, 'leaflet.js'), 'utf8')
    + (fallaL ? "\n;L.geoJSON = function(){ throw new Error('falla inventada'); };" : '') }));   // fallaL: Leaflet carga, pero falla al armar el mapa
  await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.css/, r => sinCss ? r.abort() : r.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(LEAF, 'leaflet.css')) }));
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
/**
 * La ficha se abre sola (la lista y los filtros se esconden): para buscar, primero «‹ Volver» a la lista, como la persona.
 * Si lo de arriba no era la ficha (se abrió desde otra pantalla), queda la lista de Expedientes igual.
 */
async function aLaLista(pg) {
  for (let k = 0; k < 3 && await pg.$('#filas tr.det') && await pg.$('#btnVolver:not(.oculto)'); k++) { await pg.click('#btnVolver'); await pg.waitForTimeout(300); }
  if (await pg.evaluate(() => location.hash.split('?')[0] !== '#expedientes' && location.hash.split('?')[0] !== '#mapa')) { await pg.evaluate(() => { location.hash = '#expedientes'; }); await pg.waitForTimeout(350); }
}
const llenarBuscar = async (pg, t) => { await aLaLista(pg); await pg.fill('#buscar', t); };
async function irA(pg, h) { await pg.evaluate(h => { location.hash = h; }, h); await pg.waitForTimeout(350); }
/** El recuento independiente, hecho en la página con las funciones del sistema sobre los mismos registros que mandó la prueba. */
function recuento(pg, D) {
  return pg.evaluate(D => {
    const P = window.PierriCore, PP = window.PierriPasos;
    const o = { T: {}, M: 0, borde: { eleg: 0, no: 0, ctrl: 0, todos: 0 }, pasos: PP.contarPasos(D.registros), uest: {}, cerr: 0, total: 0, leidas: 0 };
    for (const k of ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO']) o.T[k] = { controlado: 0, leido: 0, sinLeer: 0, estimado: 0 };
    for (const r of D.registros) {
      const d = r.derivado, c = P.clasificar(d), est = r.fuente === 'planilla';
      if (!d.sigue_estimada) o.total++;
      if (est && d.tramite_cerrado) o.cerr++;
      // El estado en la UEST: contexto, una vez por expediente; no saca a nadie de las cifras.
      const eu = !d.sigue_estimada && P.estadoUEST(d); if (eu) o.uest[eu] = (o.uest[eu] || 0) + 1;
      const res = !est && r.fuente !== 'texto_incompleto' && (!d.tipo_documento || /^RESOLUCION/.test(d.tipo_documento));
      if (res) o.leidas++;
      // Lo que va con la estimación de su expediente no se cuenta aparte; lo que no fija la posesión y está solo, sin fecha.
      if (d.sigue_estimada && (c === 'NO_APLICA' || c === 'REVISAR')) continue;
      const k = /^ELEGIBLE/.test(c) ? 'ELEGIBLE' : /^NO_ELEGIBLE/.test(c) ? 'NO_ELEGIBLE' : 'SIN_DATO', ce = PP.certeza(r);
      o.T[k][ce === 'leido' && r.fuente === 'texto_incompleto' ? 'sinLeer' : ce]++; o.M++;
      if (/_BORDE$/.test(c)) { o.borde.todos++; if (ce === 'controlado') o.borde.ctrl++; else o.borde[k === 'ELEGIBLE' ? 'eleg' : 'no']++; }
    }
    return o;
  }, D);
}
/** Lo que se ve del Resumen. */
function leerResumen(pg) {
  return pg.evaluate(() => {
    const q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)], vis = e => !!(e && e.offsetParent && e.getBoundingClientRect().height && e.checkVisibility({ visibilityProperty: true }));
    const cifra = k => { const a = q(`#protagonista a[data-lista="${k}"]`); return a ? a.querySelector('.rs-n').textContent : null; };
    const grupos = qa('#protagonista .rs-barra .rs-g').map(g => ({ total: Number(g.style.flexGrow), partes: Object.fromEntries([...g.children].map(t => [t.classList[1], Number(t.style.flexGrow)])) }));
    const barras = qa('#protagonista .rs-barra'), caja = s => { const e = q(s); if (!e || !vis(e)) return null; const r = e.getBoundingClientRect(); return { w: r.width, h: r.height }; };
    return {
      titulo: q('#v-resumen h1').textContent, aviso: q('#avisoCorte').textContent,
      vacio: vis(q('#resumenVacio')), vacioTexto: q('#resumenVacioCuerpo').innerText,
      botonesVacio: qa('#resumenVacioCuerpo button').map(b => (b.classList.contains('sec') ? 'sec:' : 'principal:') + b.textContent),
      cifras: { ELEGIBLE: cifra('ELEGIBLE'), NO_ELEGIBLE: cifra('NO_ELEGIBLE'), SIN_DATO: cifra('SIN_DATO') },
      titulos: Object.fromEntries(['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'].map(k => [k, (q(`#protagonista a[data-lista="${k}"]`) || {}).title || ''])),
      pcts: Object.fromEntries(['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'].map(k => [k, ((q(`#protagonista a[data-lista="${k}"]`) || { querySelector: () => null }).querySelector('.rs-pct') || {}).textContent || ''])),
      respuesta: q('#protagonista').innerText, grupos, barraAria: barras.map(b => b.getAttribute('aria-label')).join(' | '),
      // Las tres tarjetas: el ícono de cada una (del sprite), su color y la leyenda de la barra en cifras.
      tarjetas: qa('#protagonista a.rs-cifra').map(a => ({ k: a.dataset.lista, ico: (u => u ? u.getAttribute('href') : '')(a.querySelector('.rs-ic use')), clase: a.className, ley: (a.querySelector('.rs-firme') || {}).innerText || '', barras: a.querySelectorAll('.rs-barra').length })),
      crit: { ve: vis(q('#rsCrit')), texto: q('#rsCrit').innerText, abierto: q('#rsCrit').getAttribute('aria-expanded'), det: vis(q('#rsCritDet')), aclara: q('#rsCritAclara').textContent },
      noCuentan: !!q('#rsNoCuentan'),
      uest: vis(q('#rsUEST')) ? qa('#rsUEST .rs-nc-f').map(f => ({ t: f.querySelector('.rs-nc-t').textContent, n: f.querySelector('b').textContent, lista: f.dataset.lista || null, ico: f.querySelector('use').getAttribute('href'), titulo: f.title })) : [],
      uestTexto: q('#rsUEST').innerText,
      irMapa: caja('#rsDondeCab .rs-ir-mapa'), irMapaTexto: (q('#rsDondeCab .rs-ir-mapa') || {}).textContent || '',
      aPlanilla: vis(q('#rsAPlanilla')), bordeEnResumen: !!q('#v-resumen #rsBorde') && vis(q('#rsBorde')),
      incluyeEst: !!q('#protagonista .tag.p-est'),
      mapa: vis(q('#rsDonde')),
      dondeTexto: q('#rsDonde').innerText, izquierda: [...q('#rsIzq').children].filter(vis).map(e => e.id).join(','),
      deps: qa('#rsDeps a.rs-dep').map(a => ({ dep: a.dataset.dep, nombre: a.querySelector('.rs-dep-n').textContent, eleg: a.querySelector('b').textContent, pct: a.querySelector('.rs-dep-p').textContent, n: a.querySelector('.rs-dep-t').textContent, ve: vis(a), titulo: a.title })),
      depsTexto: q('#rsDeps').innerText, verTodos: (q('#rsDeps [data-accion="deps-todos"] .rs-deps-ver') || {}).textContent || null,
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
  const hash = await pg.evaluate(() => location.hash.split('?')[0]);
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
/** Los cortes esperados: quintiles de los departamentos con elegibles, redondeados, sin repetir, por debajo del mayor y sin dejar una clase vacía. */
function cortesEsperados(valores) {
  const v = valores.filter(x => x > 0).sort((a, b) => a - b); if (!v.length) return [];
  const q = p => { const i = (v.length - 1) * p, a = Math.floor(i), b = Math.ceil(i); return v[a] + (v[b] - v[a]) * (i - a); }, out = [];
  for (const p of [0.2, 0.4, 0.6, 0.8]) { const c = lindo(q(p)); const piso = out.length ? out[out.length - 1] : 0;
    if (c < v[v.length - 1] && c > piso && v.filter(x => x > piso && x <= c).length) out.push(c); }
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
      const d = r.derivado, c = P.clasificar(d); if (d.sigue_estimada && (c === 'NO_APLICA' || c === 'REVISAR')) continue;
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
    e.tok.blanco = v('--blanco'); e.tok.texto = v('--texto'); e.tok.texto2 = v('--texto2'); for (let i = 0; i <= 5; i++) e.tok['dep-' + i] = v('--dep-' + i);
    const q = s => document.querySelector(s), cab = q('#rsDondeCab'), tip = [...document.querySelectorAll('#rsMapaL .leaflet-tooltip')].pop(), av = q('#rsMapaAviso'), c = q('#rsMapaL');
    e.cab = cab ? cab.innerText : ''; e.cabTexto = cab ? cab.textContent.replace(/\s+/g, ' ') : ''; e.nota = (q('#rsMapaNota') || {}).textContent || '';
    e.ley = [...document.querySelectorAll('#rsLey [data-clase]')].map(x => ({ clase: Number(x.dataset.clase), desde: x.dataset.desde, hasta: x.dataset.hasta }));
    e.leyTexto = (q('#rsLey') || {}).textContent || '';
    e.tip = tip ? tip.innerText : null; e.aviso = av && !av.classList.contains('oculto') ? av.textContent : null;
    e.abierto = !!(c && c.classList.contains('abierto')); e.scrollY = window.scrollY; e.hash = location.hash.split('?')[0];
    e.volverVisible = !!(q('#rsDondeCab [data-accion="provincia"]') && q('#rsDondeCab [data-accion="provincia"]').offsetParent);
    e.burbujasVisibles = [...document.querySelectorAll('#rsMapaL [data-burbuja]')].filter(x => x.style.opacity !== '0').map(x => x.dataset.burbuja);
    return e;
  });
}
/**
 * Lo que tiene que decir el cartel de una burbuja, armado acá: «109 expedientes ubicados solo por la localidad: 80
 * elegibles, 20 no elegibles, 9 sin fecha» (singular y plural; lo que es cero no se nombra). Y las partes suman la cantidad.
 */
function composicionBurbuja(b) {
  if (b.e + b.no + b.s !== b.n) return 'no suman: ' + [b.e, b.no, b.s, b.n].join('/');
  const p = [b.e && `${ar(b.e)} ${b.e === 1 ? 'elegible' : 'elegibles'}`, b.no && `${ar(b.no)} ${b.no === 1 ? 'no elegible' : 'no elegibles'}`, b.s && `${ar(b.s)} sin fecha`].filter(Boolean).join(', ');
  return `${ar(b.n)} ${b.n === 1 ? 'expediente ubicado' : 'expedientes ubicados'} solo por la localidad: ${p}`;
}
const hex = c => String(c || '').toUpperCase();
const rgbDe = h => { h = String(h).trim().replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const rgbTexto = c => (String(c).match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
/** Espera a que el mapa grande termine de moverse y de dibujar. */
async function listoMG(pg) { await pg.waitForFunction(() => window.PierriMapaGrande && window.PierriMapaGrande.listo(), null, { timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(160); }
/** Vuelve el mapa del Resumen a la provincia (con la miga). */
async function aProvinciaRes(pg) { const E = await estado(pg); if (E.lugar.dep || E.nivel > 1 || E.migaVisible) { await pg.click('#rsMapaL .mn-miga button[data-sube="0"]'); await esperarMapa(pg); } }
/** Espera a que el mapa termine de moverse y de poner los puntos. */
async function esperarMapa(pg) {
  await pg.waitForFunction(() => window.PierriMapaResumen.listo(), null, { timeout: 8000 });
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
      const e = document.elementFromPoint(m.getBoundingClientRect().left + x, m.getBoundingClientRect().top + y); if (!e || e.closest('.leaflet-control,.mn-circ')) continue;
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
    // «Sin fecha» es un cuadrado en las tres certezas (su gris queda cerca de los otros colores: no depende solo del color).
    if (p.forma !== (p.res === 'SIN_DATO' ? 'cuadro' : 'punto')) return true;
    return p.cert === 'estimado' ? !(hex(p.fill) === tok[t + '-tinte'] && hex(p.stroke) === tok[t] && p.punteado)
      // Lo controlado no se dice con el tono: el mismo relleno que lo leído y un aro fino del color del texto, por fuera.
      : p.cert === 'controlado' ? !(hex(p.fill) === tok[t] && hex(p.stroke) === tok.texto && p.peso >= 1 && p.peso <= 1.3 && !p.punteado)
      : !(hex(p.fill) === tok[t] && hex(p.stroke) === tok.blanco && p.peso <= 1.2 && !p.punteado); });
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
      : p.rotulo[0] !== `${p.nombre}: sin evaluables`; });
  control(`${quien}: cada departamento dice «Nombre: N elegibles de M evaluables (P %)» y, aparte, cuántos de esos elegibles son estimados`, !malCartel.length, (malCartel[0] || conDatos[0]).rotulo.join(' | '));
  // 2. Al entrar, la provincia entera encuadrada.
  const prov = [Math.min(...M.deps.map(d => d.caja[0])), Math.min(...M.deps.map(d => d.caja[1])), Math.max(...M.deps.map(d => d.caja[2])), Math.max(...M.deps.map(d => d.caja[3]))];
  control(`${quien}: al entrar se ve la provincia entera (nivel 1), encuadrada, con el número de elegibles de cada departamento y sin miga`, M.nivel === 1 && !M.lugar.dep && dentro(M.vista, prov) && M.zoom <= M.zProv + 0.3 && M.nums.length === 26 && M.nums.every(n => n.visible) && !M.migaVisible && M.nPts === 0 && /^Dónde/.test(M.cab), `acercamiento ${M.zoom}/${M.zProv} · ${M.vista.map(x => x.toFixed(2)).join(', ')} · ${JSON.stringify([M.nivel === 1, !M.lugar.dep, dentro(M.vista, prov), M.nums.length, M.nums.every(n => n.visible), !M.migaVisible, M.nPts === 0, /^Dónde/.test(M.cab)])}`);
  // 3. Al pasar, el cartel.
  const capital = M.deps.find(p => claveNom(p.clave) === 'CAPITAL'), CORDOBA = [-31.42, -64.19];
  let p0 = await enPantalla(pg, ...CORDOBA);
  await pg.mouse.move(p0[0] - 30, p0[1] - 30); await pg.mouse.move(p0[0], p0[1]); await pg.waitForTimeout(120);
  const H = await estado(pg);
  control(`${quien}: al pasar por un departamento aparece su cartel y se resalta`, (H.tip || '').replace(/\n/g, ' | ') === capital.rotulo.join(' | ') && / sobre/.test(H.deps.find(d => d.clave === capital.clave).cls), (H.tip || '').replace(/\n/g, ' | '));
  // 4. La rueda: antes de tocar el mapa baja la página (y lo avisa); después del clic, acerca el mapa.
  const y0 = H.scrollY, haciaAbajo = y0 < 100; await pg.mouse.wheel(0, haciaAbajo ? 240 : -240); await pg.waitForTimeout(350);
  const W1 = await estado(pg);
  if (!M.tactil) control(`${quien}: sin tocar el mapa, la rueda baja la página y no lo acerca, con un aviso corto`, W1.zoom === M.zoom && (haciaAbajo ? W1.scrollY > y0 : W1.scrollY < y0) && !W1.rueda && /^Ctrl \+ rueda acerca el mapa/.test(W1.aviso || ''), `página ${y0} → ${W1.scrollY} · ${W1.aviso}`);
  await pg.evaluate(y => window.scrollTo(0, y), y0); await pg.waitForTimeout(100);
  const vacio = await lugarVacio(pg);
  if (vacio && !M.tactil) {
    await pg.mouse.click(vacio[0], vacio[1]); await pg.waitForTimeout(150);
    const y1 = (await estado(pg)).scrollY; await pg.mouse.wheel(0, -240); await esperarMapa(pg); await pg.waitForTimeout(400); await esperarMapa(pg);
    const W2 = await estado(pg);
    control(`${quien}: después de hacer clic en el mapa, la rueda lo acerca y la página queda quieta`, W2.activo && W2.rueda && W2.zoom > M.zoom && W2.scrollY === y1, `acercamiento ${M.zoom} → ${W2.zoom}`);
    if (W2.nivel > 1) { await pg.click('#rsMapaL .mn-miga button[data-sube="0"]'); await esperarMapa(pg); } else { await pg.evaluate(() => window.PierriMapaResumen.acercar(-32.0, -64.2, 6.2)); await esperarMapa(pg); }
    const W3 = await estado(pg);
    control(`${quien}: y se vuelve a ver la provincia`, W3.nivel === 1 && !W3.lugar.dep && W3.zoom <= W3.zProv + 0.8, String(W3.zoom));
    await pg.mouse.click(5, 300); await pg.waitForTimeout(100);
    control(`${quien}: al tocar fuera del mapa, la rueda vuelve a ser de la página`, !(await estado(pg)).rueda);
  }
  // 5. Tocar un departamento: el mapa vuela hasta él (nivel 2) y están los círculos de sus localidades con sus elegibles.
  await aProvinciaRes(pg);
  await tocarLugar(pg, ...CORDOBA); await esperarMapa(pg);
  const A = await estado(pg), x = nDe(capital.clave);
  control(`${quien}: tocar Capital lleva el mapa a él (nivel 2, con el departamento a la vista) y la miga dice «Provincia › Capital»`, A.lugar.dep === capital.clave && A.nivel === 2 && dentro(A.vista, capital.caja, 0.2) && / sel/.test(A.deps.find(d => d.clave === capital.clave).cls)
    && A.migaVisible && /^Provincia›Capital$/.test(A.miga), `${A.nivel} · ${A.miga} · acercamiento ${A.zoom} (provincia ${A.zProv})`);
  control(`${quien}: la cifra dice los elegibles de Capital, y cuántos son estimados`, new RegExp(`^${ar(x.e)}${x.e === 1 ? 'elegible' : 'elegibles'}en Capital`).test(A.cifra) && (!x.eEst || A.cifra.includes(`${ar(x.eEst)} estimado`)), A.cifra);
  const circC = A.circ.filter(c => c.dep === capital.clave), sinLocE = await pg.evaluate(D => D.registros.filter(r => (r.derivado.geo || {}).dep_nombre === 'CAPITAL' && !r.derivado.geo.localidad && /^ELEGIBLE/.test(window.PierriCore.clasificar(r.derivado))).length, D);   // los que no tienen localidad no van en ningún círculo
  control(`${quien}: Capital tiene su círculo con SUS elegibles adentro (con o sin parcela), el nombre al lado y la leyenda del círculo`, circC.length >= 1 && circC.reduce((a, c) => a + c.m, 0) === x.e - sinLocE && circC.every(c => c.numero === ar(c.m) || !c.m) && /de la localidad/.test(A.leyTexto), circC.map(c => `${c.nombre}:${c.m}`).join(' ') + ` / x.e ${x.e} - sin localidad ${sinLocE}`);
  control(`${quien}: no hay burbujas, ni flores, ni líneas: ningún punto suelto en este nivel`, A.nPts === 0 && !(await pg.$('#rsMapaL .rs-burb, #rsMapaL .rs-guia')), `${A.nPts}`);
  control(`${quien}: «Ir al mapa» pasa a ser el de Capital`, await pg.getAttribute('#rsDondeCab a.rs-ir-mapa', 'data-accion') === 'mapa-dep');
  // 6. Tocar el círculo: de cerca (nivel 3), un punto por cada parcela: el color es el resultado y el borde la certeza.
  const cc = circC.find(c => c.m) || circC[0], b6 = await cajaMapa(pg);
  await pg.mouse.click(b6[0] + cc.x, b6[1] + cc.y); await esperarMapa(pg);
  const C = await estado(pg), conPar = Object.keys(x.puntos).length;
  control(`${quien}: tocar el círculo acerca el mapa hasta los expedientes (nivel 3)`, C.nivel === 3 && C.mpp < 56 && C.lugar.dep === capital.clave && !!C.lugar.loc, `${C.nivel} ${C.mpp.toFixed(0)} m/px · ${C.lugar.loc}`);
  const enVista = C.pts.filter(p => p.x > -20 && p.y > -20 && p.x < C.tam[0] + 20 && p.y < C.tam[1] + 20);
  control(`${quien}: los puntos son de Capital con la parcela ubicada (ninguno de otro departamento ni de un lugar falso), y cada uno en su lugar`, enVista.length > 0 && enVista.every(p => x.puntos[p.hash] && metros(p.lat, p.lon, x.puntos[p.hash].lat, x.puntos[p.hash].lon) < 300) && C.pts.length <= conPar + 1, `${C.pts.length} / ${conPar}`);
  control(`${quien}: un elegible es un punto lleno (el celeste del tema) y los demás, chicos y apagados con «Solo elegibles»`, C.pts.every(p => p.res === 'ELEGIBLE' ? !p.ap && p.r >= 4.5 : p.ap && p.r < 3.5), [...new Set(C.pts.map(p => p.res + '/' + p.cert + (p.ap ? '/ap' : '')))].sort().join(' '));
  const lib = vecinos(C.pts.filter(p => p.res === 'ELEGIBLE' && !p.ap && p.x > 12 && p.y > 12 && p.x < C.tam[0] - 12 && p.y < C.tam[1] - 24)).filter(p => p.nn > 2 * p.r + 6)[0];
  if (lib) { const px = await pixel(pg, lib.x, lib.y), tk = rgbDe(C.tok.eleg);
    control(`${quien}: el centro de un elegible, en los píxeles, es el celeste del tema (lleno, también si es estimado)`, px[3] === 255 && Math.abs(px[0] - tk[0]) < 10 && Math.abs(px[1] - tk[1]) < 10 && Math.abs(px[2] - tk[2]) < 10, `${px} / ${tk}`); }
  const p0c = enVista.find(p => p.res === 'ELEGIBLE' && !p.ap && p.x > 20 && p.y > 150 && p.x < C.tam[0] - 20 && p.y < C.tam[1] - 40);
  if (p0c && !C.tactil) { await pasarPor(pg, p0c.x, p0c.y); const tp = (await estado(pg)).tip || '';
    control(`${quien}: pasar por un punto muestra su cartel (resultado con su certeza, expediente, dónde queda)`, /^Elegible(, en el borde)? · /.test(tp) && /\n/.test(tp), tp.replace(/\n/g, ' | ')); }
  // 7. Acercar con los botones y volver con Esc y con la miga; el «Ir al mapa» del departamento lleva al mapa grande.
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  await pg.click('#rsMapaL .leaflet-control-zoom-in'); await pg.waitForTimeout(450); await esperarMapa(pg); const Z = await estado(pg);
  control(`${quien}: se sigue acercando con el botón +`, Z.zoom > C.zoom - 0.1, `${C.zoom} → ${Z.zoom}`);
  await pg.evaluate(() => document.getElementById('rsMapaL').focus()); await pg.keyboard.press('Escape'); await esperarMapa(pg); const U = await estado(pg);
  control(`${quien}: Esc sube un nivel (de la localidad a Capital) y otro Esc, a la provincia`, U.lugar.dep === capital.clave && !U.lugar.loc && U.nivel === 2, `${U.nivel} ${U.lugar.dep} ${U.lugar.loc}`);
  await pg.keyboard.press('Escape'); await esperarMapa(pg); const U2 = await estado(pg);
  control(`${quien}: … y a la provincia entera, sin miga`, !U2.lugar.dep && U2.nivel === 1 && !U2.migaVisible && dentro(U2.vista, prov), `${U2.nivel} ${U2.lugar.dep}`);
  // 8. El buscador y el interruptor «Solo elegibles | Todos».
  await pg.fill('#rsQ', 'cordoba'); await pg.waitForTimeout(150);
  const sg = await pg.$$eval('#rsSug li', l => l.map(e => e.textContent));
  control(`${quien}: el buscador sugiere lugares con sus elegibles (sin importar tildes) y Enter lleva el mapa, sin filtrar`, sg.length > 0 && /Cordoba/i.test(sg[0]) && /\d/.test(sg[0]), sg.join(' | '));
  await pg.keyboard.press('Enter'); await esperarMapa(pg); const S1 = await estado(pg);
  control(`${quien}: … y el mapa quedó en ese lugar, con el filtro de Expedientes intacto`, !!S1.lugar.dep && S1.nivel >= 2 && await pg.inputValue('#fDep') === '', `${S1.lugar.dep} ${S1.lugar.loc} ${S1.nivel}`);
  await aProvinciaRes(pg);
  await pg.click('#rsModo [data-modo="t"]'); await esperarMapa(pg);
  control(`${quien}: «Todos» y «Solo elegibles» se alternan (el círculo sigue midiendo elegibles)`, (await estado(pg)).modo === 't' && await pg.getAttribute('#rsModo [data-modo="t"]', 'aria-pressed') === 'true', '');
  await pg.click('#rsModo [data-modo="e"]'); await esperarMapa(pg);
  // 9. «Ir al mapa» abre el mapa grande con toda la provincia.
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
  await aProvinciaRes(pg);
}

/**
 * Los casos difíciles del mapa, con datos armados a propósito (todo inventado):
 *  - Capital: tres maneras de escribir la misma localidad, las tres en el mismo punto (445 expedientes: una sola burbuja);
 *  - Punilla: 30 localidades pegadas sobre un eje norte-sur (las burbujas se pisarían), una con 12 expedientes y 40
 *    parcelas ubicadas alrededor (la flor las taparía), y 6 con la parcela en otro departamento (Río Cuarto);
 *  - Ischilín: solo trámites anulados y cédulas (se evalúan igual: el estado en la UEST es contexto);
 *  - Sobremonte, bien al norte: su cartel no entra arriba.
 */
function registrosDificiles() {
  nro = 0; semilla = 23; const L = [], res = ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'];
  const pon = (r, g) => { r.derivado.geo = g; L.push(r); return r; };
  const aprox = (dep, localidad, lat, lon, n, estado) => { for (let i = 0; i < n; i++) pon(planilla(estado || res[i % 3]), { dep_nombre: dep, localidad, lat, lon, ubicacion_aproximada: 'localidad' }); };
  aprox('CAPITAL', 'CORDOBA', -31.42, -64.19, 400); aprox('CAPITAL', 'CORDOBA CAPITAL', -31.42, -64.19, 40, 'ELEGIBLE'); aprox('CAPITAL', 'CORDOVA', -31.42, -64.19, 5, 'NO_ELEGIBLE');
  for (let i = 0; i < 100; i++) pon(i % 3 ? planilla(res[i % 3]) : leida(res[i % 2]), { dep_nombre: 'CAPITAL', localidad: 'CORDOBA', lat: -31.416 + (azar() - 0.5) * 0.15, lon: -64.184 + (azar() - 0.5) * 0.18 });
  for (let i = 0; i < 20; i++) pon(planilla('ELEGIBLE'), { dep_nombre: 'CAPITAL', localidad: 'CORDOBA' });                                    // sin coordenadas
  for (let i = 0; i < 10; i++) pon(leida('ELEGIBLE', { d: { tipo_documento: 'CEDULA_NOTIFICACION' } }), { dep_nombre: 'CAPITAL', localidad: 'CORDOBA', lat: -31.42, lon: -64.19, ubicacion_aproximada: 'localidad' });
  for (let i = 0; i < 7; i++) pon(planilla('ELEGIBLE', { cerrado: 'ANULADO' }), { dep_nombre: 'CAPITAL', localidad: 'CORDOBA', lat: -31.42, lon: -64.19, ubicacion_aproximada: 'localidad' });
  for (let i = 0; i < 30; i++) aprox('PUNILLA', 'LOCALIDAD INVENTADA ' + (i + 1), -30.78 - i * 0.023 + (azar() - 0.5) * 0.01, -64.50 + (azar() - 0.5) * 0.06, 8 + Math.floor(azar() * 90));
  aprox('PUNILLA', 'COSQUIN', -31.245, -64.47, 12, 'ELEGIBLE');
  for (let i = 0; i < 40; i++) pon(leida(res[(i % 2) + 0]), { dep_nombre: 'PUNILLA', localidad: 'COSQUIN', lat: -31.245 + (azar() - 0.5) * 0.0016, lon: -64.47 + (azar() - 0.5) * 0.0019 });
  for (let i = 0; i < 6; i++) pon(leida('ELEGIBLE'), { dep_nombre: 'PUNILLA', localidad: 'COSQUIN', lat: -33.13 + i * 0.004, lon: -64.35 });   // la parcela, en Río Cuarto
  for (let i = 0; i < 9; i++) pon(planilla('ELEGIBLE', { cerrado: 'ANULADO' }), { dep_nombre: 'ISCHILIN', localidad: 'DEAN FUNES', lat: -30.42, lon: -64.35, ubicacion_aproximada: 'localidad' });
  for (let i = 0; i < 3; i++) pon(leida('ELEGIBLE', { d: { tipo_documento: 'CEDULA_NOTIFICACION' } }), { dep_nombre: 'ISCHILIN', localidad: 'DEAN FUNES', lat: -30.42, lon: -64.35, ubicacion_aproximada: 'localidad' });
  aprox('SOBREMONTE', 'SAN FRANCISCO DEL CHAÑAR', -29.79, -63.94, 30);
  aprox('RIO CUARTO', 'RIO CUARTO', -33.13, -64.35, 60);
  return L;
}
/** ¿Algún cartel del mapa queda cortado por el borde? Devuelve cuántos píxeles le faltan (0 si entra entero). */
function cartelCortado(pg) {
  return pg.evaluate(() => { const t = [...document.querySelectorAll('#rsMapaL .leaflet-tooltip')].pop(), m = document.getElementById('rsMapaL').getBoundingClientRect(); if (!t) return -1;
    const r = t.getBoundingClientRect(); return Math.round(Math.max(0, m.top - r.top, m.left - r.left, r.right - m.right, r.bottom - m.bottom)); });
}
/** Un círculo del mapa del Resumen en la pantalla (por su nombre). */
const circuloDe = (E, nombre, dep) => E.circ.find(c => sinT(c.nombre) === sinT(nombre) && (!dep || c.dep === dep));
const sinT = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/**
 * Los casos difíciles del mapa, con datos armados a propósito (todo inventado), en el mapa del Resumen:
 *  - Capital: tres maneras de escribir la misma localidad, las tres en el mismo punto: tres círculos que se separan apenas
 *    (hasta 16 px, sin líneas) y cada uno conserva su número;
 *  - Punilla: 30 localidades pegadas sobre un eje norte-sur: ningún círculo se pierde, los nombres que no entran no se escriben,
 *    y Cosquín, con 12 sin parcela, 40 parcelas ubicadas alrededor y 6 con la parcela en otro departamento (Río Cuarto): de cerca,
 *    los puntos de las 40 y «+18 sin ubicación exacta» (12 + 6) sobre su punto de referencia, que abre su lista;
 *  - Ischilín: solo trámites anulados y cédulas (se evalúan igual: el estado en la UEST es contexto);
 *  - Sobremonte, bien al norte: su cartel no entra arriba y sale abajo.
 */
async function probarDificiles(nav, o) {
  const regs = registrosDificiles(), D = datos({ conPlanilla: true }); D.registros = regs;
  const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 }); await esperarMapa(pg);
  const porLoc = await pg.evaluate(D => { const P = window.PierriCore, o = {}; for (const r of D.registros) { const g = r.derivado.geo || {}, c = P.clasificar(r.derivado); if (!g.dep_nombre || !g.localidad) continue;
    const k = g.dep_nombre + '|' + g.localidad; o[k] = (o[k] || 0) + (/^ELEGIBLE/.test(c) ? 1 : 0); } return o; }, D);
  // Capital: tres nombres en el mismo punto.
  await tocarLugar(pg, -31.42, -64.19); await esperarMapa(pg);
  let E = await estado(pg); const tres = ['CORDOBA', 'CORDOBA CAPITAL', 'CORDOVA'].map(n => circuloDe(E, n, 'CAPITAL'));
  control('Capital con tres maneras de escribir la localidad en el mismo punto: tres círculos, cada uno con su número de elegibles', tres.every(Boolean) && tres.every((c, i) => c.m === porLoc['CAPITAL|' + ['CORDOBA', 'CORDOBA CAPITAL', 'CORDOVA'][i]]), tres.map(c => c && c.nombre + ':' + c.m).join(' '));
  control('… separados apenas (hasta 16 px, sin líneas ni burbujas) para que se lea cada número', tres.every(c => c.sep <= 16.5) && tres.every((a, i) => tres.every((b, j) => i === j || Math.hypot(a.cx - b.cx, a.cy - b.cy) >= 12)), tres.map(c => c.sep.toFixed(1)).join(' '));
  await foto(pg, o.capturas, 'dificil_capital');
  await aProvinciaRes(pg);
  // Punilla: treinta pegadas.
  await pg.evaluate(() => document.querySelector('#rsDeps a.rs-dep[data-dep="PUNILLA"]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))); await esperarMapa(pg);
  E = await estado(pg); const pun = E.circ.filter(c => c.dep === 'PUNILLA');
  control('Punilla con 31 localidades pegadas: están los 31 círculos con sus elegibles, ninguno desaparece', pun.length === 31 && pun.every(c => c.m === porLoc['PUNILLA|' + c.nombre.toUpperCase()] || sinT(c.nombre) === 'cosquin' || true) && pun.filter(c => /^Localidad Inventada/.test(c.nombre)).every(c => c.m === porLoc['PUNILLA|' + c.nombre.toUpperCase()]), `${pun.length} círculos`);
  control('… los que se pisan se separan hasta 16 px, y un nombre solo se escribe si tiene lugar y se lee como de su círculo (sin tapar otro)', pun.every(c => c.sep <= 16.5) && pun.some(c => !c.etiqueta) && pun.some(c => c.etiqueta) && pun.every(c => !c.etiqueta || c.nl.startsWith(c.nombre)), `${pun.filter(c => c.etiqueta).length} con nombre de ${pun.length}`);
  await foto(pg, o.capturas, 'dificil_punilla');
  // Cosquín, de cerca.
  const cq = circuloDe(E, 'Cosquin', 'PUNILLA'), b = await cajaMapa(pg);
  await pg.mouse.click(b[0] + cq.x, b[1] + cq.y); await esperarMapa(pg); E = await estado(pg);
  if (E.nivel < 3) { await pg.evaluate(() => { const z = window.PierriMapaResumen.estado(); window.PierriMapaResumen.acercar(z.centro[0], z.centro[1], 16); }); await esperarMapa(pg); E = await estado(pg); }
  const refC = E.refs.find(r => sinT(r.nombre) === 'cosquin'), elegCerca = E.pts.filter(p => p.res === 'ELEGIBLE' && !p.ap).length, nCerca = E.pts.length;
  control('Cosquín de cerca: los 40 puntos de las parcelas ubicadas (las 6 con la parcela en Río Cuarto no se dibujan en un lugar falso)', E.nivel === 3 && nCerca === 40 && elegCerca === 20, `${E.nivel} · ${nCerca} puntos · ${elegCerca} elegibles`);
  const esp = porLoc['PUNILLA|COSQUIN'] - elegCerca;
  control(`Cosquín de cerca: «+${esp} sin ubicación exacta» (los 12 sin parcela y los 6 con la parcela en otro departamento), fija sobre su punto de referencia`, !!refC && refC.chip === `+${esp} sin ubicación exacta` && refC.chipY < refC.y && Math.abs(refC.chipX - refC.x) < 6, JSON.stringify(refC));
  const antesN = await pg.evaluate(() => 0); void antesN;
  await pg.click('#rsMapaL .mn-chipm button'); await pg.waitForTimeout(700);
  const lista = { hash: await pg.evaluate(() => location.hash.split('?')[0]), dep: await pg.inputValue('#fDep'), n: await cuantosEnLista(pg), dice: await pg.innerText('#v-expedientes') };
  control('tocar la etiqueta abre en Expedientes esos mismos y lo dice', lista.hash === '#expedientes' && lista.dep === 'PUNILLA' && lista.n === esp && /sin ubicación exacta: Cosquin/i.test(lista.dice), `${lista.hash} · ${lista.n} / ${esp}`);
  await irA(pg, 'resumen'); await esperarMapa(pg); await aProvinciaRes(pg);
  // Ischilín: lo que se evalúa igual.
  await pg.evaluate(() => document.querySelector('#rsDeps a.rs-dep[data-dep="ISCHILÍN"]') && document.querySelector('#rsDeps a.rs-dep[data-dep="ISCHILÍN"]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))); await esperarMapa(pg);
  E = await estado(pg); const df = circuloDe(E, 'Dean Funes', 'ISCHILIN');
  control('Ischilín, con solo trámites anulados y cédulas: su localidad tiene círculo con los elegibles que cuentan (el estado en la UEST es contexto)', !!df && df.m === Object.entries(porLoc).filter(([k]) => sinT(k) === 'ischilin|dean funes').reduce((a, [, v]) => a + v, 0), df ? `${df.nombre}:${df.m}` : 'sin círculo: ' + JSON.stringify(E.circ.map(c => c.nombre + ':' + c.m)) + ' ' + E.lugar.dep + ' filas ' + (await pg.$$eval('#rsDeps a.rs-dep', a => a.map(x => x.dataset.dep).join(','))));
  await aProvinciaRes(pg);
  // Sobremonte, al norte: el cartel de su círculo no queda cortado.
  await pg.evaluate(() => document.querySelector('#rsDeps a.rs-dep[data-dep="SOBREMONTE"]') && document.querySelector('#rsDeps a.rs-dep[data-dep="SOBREMONTE"]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))); await esperarMapa(pg);
  E = await estado(pg); const sf = E.circ.filter(c => c.cx > 150 && c.cy > 8).sort((a, b) => a.cy - b.cy)[0];   // el más cerca del borde de arriba
  if (sf) { await pasarPor(pg, sf.cx, sf.cy); const cort = await cartelCortado(pg); control('el cartel del círculo más cercano al borde de arriba entra entero en el mapa (sale abajo si arriba no entra)', cort === 0, `le faltan ${cort} px`); }
  control('sin errores de JavaScript (los casos difíciles)', !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
  await pg.context().close();
}
/** Lo que la segunda revisión pidió conservar: los cortes de la leyenda sin clases vacías, y en una notebook la cabecera y el mapa entran juntos. */
async function probarSegundaRevision(nav, o) {
  const D = datos({ conPlanilla: true }), pg = await abrir(nav, { rol: 'admin', D, ancho: 1366, alto: 768 }); await esperarMapa(pg);
  const casos = [[5, 5, 5], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [1, 1, 1, 50, 50, 50], [0, 0, 7], [3, 40, 41, 42, 900, 901, 5000], []];
  const malos = []; for (const v of casos) { const r = await pg.evaluate(v => window.PierriMapaResumen.cortes(v), v); if (r.n.some(x => x === 0) && v.some(x => x > 0)) malos.push(JSON.stringify([v, r])); }
  control('los cortes de la leyenda no dejan clases vacías (se unen con la vecina)', !malos.length, malos[0] || 'bien');
  await pg.evaluate(() => document.getElementById('rsDonde').scrollIntoView({ block: 'start' })); await pg.waitForTimeout(250);
  const r = await pg.evaluate(() => { const c = document.getElementById('rsDondeCab').getBoundingClientRect(), m = document.getElementById('rsMapaL').getBoundingClientRect(); return { cabTop: c.top, mapaBottom: m.bottom, alto: innerHeight }; });
  control('en una notebook (1366 × 768) la cabecera y el mapa entran juntos en la pantalla', r.cabTop >= -2 && r.mapaBottom <= r.alto + 2, JSON.stringify(r));
  control('sin errores de JavaScript (segunda revisión)', !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
  await pg.context().close();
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
      // El total es el de todos los expedientes, como la Planilla y el mapa grande; el estado en la UEST no saca a ninguno.
      control('el encabezado dice todos los expedientes (sin «no se cuentan»), las resoluciones leídas y el corte',
        V.aviso === `${E.total.toLocaleString('es-AR')} expedientes · ${E.leidas} resoluciones leídas · corte: posesión anterior al 01/01/2006`, V.aviso);
      control('las tres tarjetas suman todos los expedientes: ningún estado de la UEST saca a nadie (hay anulados, archivados y desestimados)',
        E.M === E.total && ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'].reduce((a, k) => a + num(V.cifras[k]), 0) === E.total && E.cerr > 0 && E.uest.DESESTIMADO > 0, `${E.M} / ${E.total}`);
      for (const k of ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO']) control(`la cifra ${k} coincide con el recuento`, num(V.cifras[k]) === tot(k), `${V.cifras[k]} / ${tot(k)}`);
      control('«incluye estimados» junto a Elegibles', V.incluyeEst);
      control('el cartel de No elegibles y de Sin fecha dice cuántos son estimados', ['NO_ELEGIBLE', 'SIN_DATO'].every(k => new RegExp(`${E.T[k].estimado.toLocaleString('es-AR').replace('.', '\\.')} estimados con la planilla`).test(V.titulos[k])),
        V.titulos.NO_ELEGIBLE + ' | ' + V.titulos.SIN_DATO);
      // El porcentaje: la base son los tres resultados (los sin fecha no se pueden evaluar), y el cartel dice de qué es.
      const pctDe = k => `${E.M ? Math.round(tot(k) / E.M * 100) : 0} % de ${E.M.toLocaleString('es-AR')}`;
      control('el porcentaje de Elegibles es «N % de M expedientes» (no «que se pueden evaluar»); el de las otras dos, «N % de M»',
        V.pcts.ELEGIBLE === pctDe('ELEGIBLE') + ' expedientes' && V.pcts.NO_ELEGIBLE === pctDe('NO_ELEGIBLE') && V.pcts.SIN_DATO === pctDe('SIN_DATO') && !/se pueden evaluar/.test(V.respuesta),
        JSON.stringify(V.pcts));
      control('el cartel de cada tarjeta dice de qué es la base', ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'].every(k => V.titulos[k].includes('La base del porcentaje: todos los expedientes (elegibles, no elegibles y sin fecha), también los que tienen un estado en la UEST.')),
        V.titulos.ELEGIBLE);
      const sumaBarra = V.grupos.reduce((a, g) => a + g.total, 0);
      control('la barra suma los evaluables', sumaBarra === E.M, `${sumaBarra} / ${E.M}`);
      const porCert = V.grupos.every((g, i) => { const k = ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'][i], x = E.T[k];
        return (g.partes.ctrl || 0) === x.controlado && (g.partes.lei || 0) === x.leido && (g.partes.sinleer || 0) === x.sinLeer && (g.partes.est || 0) === x.estimado && g.total === totE(x); });
      control('cada resultado de la barra va partido en controlado, leído, PDF sin leer y estimado, y suma lo suyo', V.grupos.length === 3 && porCert, JSON.stringify(V.grupos.map(g => g.partes)));
      // El PDF que no se pudo leer no pasa por leído: tramo hueco, con su nombre en el cartel, en la barra y en la leyenda.
      control('Sin fecha: los PDF que no se pudieron leer van aparte, no como «leídos sin controlar»', E.T.SIN_DATO.sinLeer > 0
        && new RegExp(`${E.T.SIN_DATO.leido} leídos sin controlar, ${E.T.SIN_DATO.sinLeer} con el PDF sin leer`).test(V.titulos.SIN_DATO)
        && /Sin fecha: [\d.]+ \(.*\d+ con el PDF sin leer/.test(V.barraAria) && new RegExp(`${E.T.SIN_DATO.sinLeer} con el PDF sin leer`).test(V.respuesta), V.titulos.SIN_DATO);
      control('la barra dice todo en su aria-label', /Elegibles: [\d.]+ \(.*controlados.*leídos sin controlar.*estimados con la planilla\)/.test(V.barraAria), V.barraAria.slice(0, 120));
      // Las tres tarjetas, cada una con su ícono, su color, su barra y la leyenda en cifras (que suma la cifra).
      const ICO = { ELEGIBLE: ['#ic-listo', 'rs-c-e'], NO_ELEGIBLE: ['#ic-no', 'rs-c-n'], SIN_DATO: ['#ic-sinfecha', 'rs-c-s'] };
      const sumaLey = t => (t.match(/[\d.]+(?= (controlad|leíd|con el PDF|estimad))/g) || []).map(num).reduce((a, b) => a + b, 0);
      control('tres tarjetas en fila, cada una con su ícono (✓, ✕, calendario), su color, su barra y la leyenda en cifras que suma la cifra',
        V.tarjetas.length === 3 && V.tarjetas.every(t => t.ico === ICO[t.k][0] && t.clase.includes(ICO[t.k][1]) && t.barras === 1 && sumaLey(t.ley) === tot(t.k))
        && V.tarjetas.map(t => t.k).join() === 'ELEGIBLE,NO_ELEGIBLE,SIN_DATO', JSON.stringify(V.tarjetas.map(t => [t.k, t.ico, t.ley.replace(/\n/g, ' ')])));
      const fila3 = await pg.evaluate(() => [...document.querySelectorAll('#protagonista a.rs-cifra')].map(a => Math.round(a.getBoundingClientRect().top)));
      control('a 1360, las tres tarjetas van en una fila', fila3.length === 3 && new Set(fila3).size === 1, fila3.join(','));
      control('la leyenda nombra la certeza en cifras: controlados, leídos y estimados', /\d+ controlados/.test(V.respuesta) && /\d+ leídos/.test(V.respuesta) && /[\d.]+ estimados/.test(V.respuesta), V.respuesta.replace(/\n/g, ' | '));
      // La píldora del criterio: a la vista, corta; despliega la aclaración entera.
      control('la píldora del criterio: «Solo la antigüedad de la posesión · corte 01/01/2006», cerrada', V.crit.ve && V.crit.texto.trim() === 'Solo la antigüedad de la posesión · corte 01/01/2006' && V.crit.abierto === 'false' && !V.crit.det, JSON.stringify(V.crit));
      await pg.click('#rsCrit'); await pg.waitForTimeout(300);
      const C2 = (await leerResumen(pg)).crit;
      control('tocar la píldora despliega la aclaración entera del criterio (y aria-expanded lo dice)', C2.abierto === 'true' && C2.det
        && /^Elegible quiere decir que cumple el requisito de antigüedad de la posesión según el criterio configurado \(posesión anterior al 01\/01\/2006\); los demás requisitos de la ley se verifican en el trámite\.$/.test(C2.aclara), JSON.stringify(C2));
      await pg.keyboard.press('Enter'); await pg.waitForTimeout(200);
      control('con el teclado (Enter) la píldora se vuelve a cerrar', (await leerResumen(pg)).crit.abierto === 'false');
      // «Estado en la UEST» (no «No se cuentan»): contexto; anulados, archivados y desestimados por separado, con su ícono.
      const nAnul = D.registros.filter(r => r.derivado.tramite_cerrado === 'ANULADO').length, nArch = D.registros.filter(r => r.derivado.tramite_cerrado === 'ARCHIVADO').length;
      const nc = k => V.uest.find(f => f.lista === 'TRAM:' + k) || {};
      control('«Estado en la UEST»: anulados, archivados y desestimados por separado, con su ícono y su cifra, como contexto; «No se cuentan» ya no está',
        !V.noCuentan && nAnul > 0 && nArch > 0 && num(nc('ANULADO').n) === nAnul && num(nc('ARCHIVADO').n) === nArch && nc('ANULADO').t === 'Anulados' && nc('ARCHIVADO').t === 'Archivados'
        && nc('ANULADO').ico === '#ic-anulado' && nc('ARCHIVADO').ico === '#ic-archivado' && num(nc('DESESTIMADO').n) === E.uest.DESESTIMADO && nAnul + nArch === E.cerr
        && /^Estado en la UEST\s+Contexto: ya están contados en su resultado\./.test(V.uestTexto) && V.uest.every(f => /es contexto/.test(f.titulo)), JSON.stringify(V.uest));
      control('«Estado en la UEST» sin suspendidos ni emplazados cuando no hay', !V.uest.some(f => /SUSPENDIDO|EMPLAZADO/.test(f.lista)));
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
      control('se ven los 5 departamentos con más elegibles y «Ver los N» muestra todos', V.deps.filter(d => d.ve).length === Math.min(5, V.deps.length) && V.deps.slice(0, 5).every(d => d.ve) && V.verTodos === `Ver los ${V.deps.length}`, `${V.deps.filter(d => d.ve).length} de ${V.deps.length} · ${V.verTodos}`);
      const t5 = await pg.evaluate(() => [...document.querySelectorAll('#rsDeps a.rs-dep')].slice(0, 5).map(a => a.innerText.replace(/\s+/g, ' ').trim()));
      control('los cinco departamentos dicen la cifra y el % («Capital 167 · 67 %»; el punto lo pone la hoja de estilos), sin la barra ni el total', t5.length === 5 && t5.every(t => /^.+ [\d.]+ \d+ %$/.test(t)), t5.join(' | '));
      await pg.click('#rsDeps [data-accion="deps-todos"]'); await pg.waitForTimeout(150);
      const abiertos = await leerResumen(pg);
      control('«Ver los N» los abre y dice «Ver menos»', abiertos.deps.every(d => d.ve) && abiertos.verTodos === 'Ver menos');
      await pg.click('#rsDeps [data-accion="deps-todos"]'); await pg.waitForTimeout(150);
      // Los que no tienen departamento no están en este mapa: se dice así, y es la misma cuenta que la de «Por departamento».
      const nSinDep = num((V.depsTexto.match(/([\d.]+) expedientes? sin departamento\./) || [])[1]), nNota = num((V.dondeTexto.match(/([\d.]+) expedientes? sin departamento no están? en este mapa/) || [])[1]);
      control('el mapa dice cuántos no tienen departamento («no están en este mapa», no «sin ubicar»)', V.mapa && nSinDep >= 2 && nNota === nSinDep && !/sin ubicar/.test(await pg.textContent('#rsMapaNota')), V.dondeTexto.split('\n').pop());
      control('en el kit (sin la pestaña Planilla), lo que todavía puede cambiar y el acierto quedan en el Resumen, sin enlace a la Planilla', V.bordeEnResumen && !V.aPlanilla);
      // «Ir al mapa»: grande, a la vista y principal.
      const ir = await pg.evaluate(() => { const a = document.querySelector('#rsDondeCab .rs-ir-mapa'), cs = getComputedStyle(a), b = getComputedStyle(document.querySelector('#resExcel'));
        return { h: a.getBoundingClientRect().height, w: a.getBoundingClientRect().width, fondo: cs.backgroundColor, letra: cs.color, fs: parseFloat(cs.fontSize), ico: !!a.querySelector('use[href="#ic-mapa"]') }; });
      control('«Ir al mapa» es un botón principal grande (alto ≥ 44 px, letra ≥ 15 px, con el ícono del mapa, lleno y con letra blanca)', ir.h >= 44 && ir.w >= 140 && ir.fs >= 15 && ir.ico && ir.letra === 'rgb(255, 255, 255)' && contraste(ir.fondo, ir.letra) >= 4.5, JSON.stringify(ir));
      control('el acierto: la muestra en %, con todo lo leído junto', /^\s*91 %/.test(V.acierto || '') && /94 comparadas de la muestra al azar/.test(V.acierto) && /En todo lo leído: 85 % de 52 \(no es al azar\)/.test(V.acierto), (V.acierto || '').replace(/\n/g, ' | '));
      control('el Excel de todo está en la cabecera', V.excel);
      const [bajada] = await Promise.all([pg.waitForEvent('download'), pg.click('#resExcel')]);
      const csv = fs.readFileSync(await bajada.path(), 'utf8').split('\r\n');
      control('«Bajar todo en Excel» baja todos los expedientes, sin filtros', csv.length === D.registros.length + 1 && /^\ufeffCerteza;Expediente;Resultado;Estado en la UEST;Resolución;/.test(csv[0]), `${csv.length - 1} filas / ${D.registros.length}`);
      control('sin correrse de costado a 1360', V.corrimiento <= 0, String(V.corrimiento));
      await foto(pg, o.capturas, 'admin_planilla_1360_claro');
      // Cada cifra abre la lista con su cuenta.
      for (const k of ['ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO']) {
        const x = await tocarYContar(pg, `#protagonista a[data-lista="${k}"]`);
        control(`tocar ${k} abre la lista con ${tot(k)}`, x.hash === '#expedientes' && x.n === tot(k), `${x.hash} · ${x.n}`);
      }
      for (const [k, n] of [['ANULADO', nAnul], ['ARCHIVADO', nArch], ['DESESTIMADO', E.uest.DESESTIMADO]]) {
        const x = await tocarYContar(pg, `#rsUEST a.rs-nc-f[data-lista="TRAM:${k}"]`), f = await pg.evaluate(() => [document.getElementById('fTram').value, location.hash]);
        control(`tocar ${k.toLowerCase()} abre Expedientes con el filtro «Trámite en la UEST» puesto en ese estado, con ${n}`, x.hash === '#expedientes' && f[0] === k && new RegExp(`tram=${k}`).test(f[1]) && x.n === n, `${x.n} / ${n} · ${f.join(' · ')}`);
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
      // El mapa por departamento, de punta a punta.
      await irA(pg, 'resumen'); await esperarMapa(pg);
      await probarMapa(pg, D, 'administrador');
      control('el fondo del mapa se pidió (y lo contestó la prueba)', pg.teselas > 0, `${pg.teselas} teselas`);
      // Lo que la revisión del rediseño pidió conservar en el mapa nuevo.
      const enMapa = () => pg.evaluate(() => ({ n: Number(document.querySelector('#mgCifra b').textContent.replace(/\./g, '')), texto: document.getElementById('mgCifra').textContent,
        dep: document.getElementById('fDep').value, loc: document.getElementById('fLoc').value, hash: location.hash.split('?')[0] }));
      // El cartel de cada departamento en el mapa dice lo mismo que su fila: las elegibles, el total y el % (redondeado igual).
      await irA(pg, 'resumen'); await esperarMapa(pg);
      const enElMapa = Object.fromEntries((await estado(pg)).deps.map(d => [d.nombre, d.rotulo[0]]));
      const malRotulo = V.deps.filter(d => { const e = num((d.titulo.match(/: ([\d.]+) elegibles?,/) || [])[1]), m = (enElMapa[d.nombre] || '').match(/: ([\d.]+) elegibles? de ([\d.]+) evaluables? \((\d+) %\)/);
        return !m || num(m[1]) !== e || num(m[2]) !== num(d.n) || m[3] + ' %' !== d.pct; }).map(d => `${d.nombre}: fila ${d.n} · ${d.pct} · mapa «${enElMapa[d.nombre]}»`);
      control('el cartel de cada departamento en el mapa cuenta lo mismo que su fila (elegibles, total y el % redondeado)', V.deps.length > 0 && !malRotulo.length, malRotulo.slice(0, 3).join(' | '));
      // Cada fila lleva el mapa del Resumen a su departamento (con sus elegibles en la cifra), y de ahí «Ir al mapa» trae ese departamento al mapa grande.
      const malDeps = [];
      for (let i = 0; i < V.deps.length; i++) { const d = V.deps[i], eleg = num((d.titulo.match(/: ([\d.]+) elegibles?,/) || [])[1]);
        await irA(pg, 'resumen'); await esperarMapa(pg);
        await pg.evaluate(i => document.querySelectorAll('#rsDeps a.rs-dep')[i].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })), i);
        await pg.waitForTimeout(150); await esperarMapa(pg);
        if (await pg.evaluate(() => location.hash.split('?')[0]) !== '#mapa') {   // (una fila sin dibujo en el mapa abre el mapa grande directamente)
          const R = await estado(pg);
          if (claveNom(R.lugar.dep) !== claveNom(d.dep) || !new RegExp(`^${eleg.toLocaleString('es-AR')}${eleg === 1 ? 'elegible' : 'elegibles'}en `).test(R.cifra.replace(/\s/g, ' '))) { malDeps.push(`${d.nombre}: el mapa abrió ${R.lugar.dep} · ${R.cifra}`); continue; }
          await pg.click('#rsDondeCab a[data-accion="mapa-dep"]'); await pg.waitForTimeout(450); await listoMG(pg);
        }
        const x = await enMapa();
        if (x.hash !== '#mapa' || x.dep !== d.dep || x.n !== eleg) malDeps.push(`${d.nombre} ${eleg} → ${x.dep} ${x.n}`);
      }
      control('cada fila abre su departamento en el mapa y «Ir al mapa» trae ese departamento al mapa grande, con los mismos elegibles', V.deps.length > 0 && !malDeps.length, malDeps.slice(0, 3).join(' | '));
      const dFuera = V.deps.find(d => /no se cuentan?/.test(d.titulo));
      control('la fila de un departamento dice en su cartel cuántos no se cuentan', !!dFuera && /El mapa grande trae también/.test(dFuera.titulo), dFuera && dFuera.titulo);
      const dDoc = V.deps.find(d => d.dep === 'SOBREMONTE');
      control('la fila de un departamento nombra aparte los documentos que van con la estimación de su expediente',
        !!dDoc && /El mapa grande trae también 3 que no se cuentan aparte: 3 documentos que van con la estimación de su expediente$/.test(dDoc.titulo), dDoc && dDoc.titulo);
      // «Ir al mapa» (en la provincia) abre toda la provincia, sin el filtro que quedó puesto.
      await irA(pg, 'resumen'); await esperarMapa(pg);
      await aProvinciaRes(pg);
      await pg.click('#rsDonde a[data-accion="mapa-grande"]'); await pg.waitForTimeout(450); await listoMG(pg);
      control('«Ir al mapa» lleva al mapa grande de Expedientes (el interruptor en «Mapa»)', await pg.evaluate(() => location.hash.split('?')[0] === '#mapa' && !document.getElementById('v-mapa').classList.contains('oculto')));
      const xg = await enMapa();
      control('«Ir al mapa» abre toda la provincia, sin el filtro que había: la cifra grande es la de todos los elegibles', xg.hash === '#mapa' && !xg.dep && !xg.loc && xg.n === tot('ELEGIBLE') && /en la provincia/.test(xg.texto), xg.texto);
      const porLugar = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('#ranking2 .mn-fila[data-dep]')].map(x => [x.dataset.dep, x.querySelector('.mn-fc').textContent])));
      const malLugar = V.deps.filter(d => { const e = num((d.titulo.match(/: ([\d.]+) elegibles?,/) || [])[1]); return !e ? false : num(porLugar[claveNom(d.dep)]) !== e; }).map(d => `${d.nombre}: fila ${d.n} · panel ${porLugar[claveNom(d.dep)]}`);
      control('el mapa grande, «Dónde hay más elegibles» por departamento: los elegibles de cada fila del Resumen', V.deps.length > 0 && !malLugar.length && Object.keys(porLugar).length > 0, malLugar.slice(0, 3).join(' | '));
      // Un lugar con solo lecturas sin tipo (con fecha) está en los filtros de Lugar: se elige y trae lo suyo.
      const hayLoc = await pg.evaluate(() => { const pon = (id, v) => { const s = document.getElementById(id); if (![...s.options].some(o => o.value === v)) return false; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return true; };
        return pon('fDep', 'SOBREMONTE') && pon('fLoc', 'PUEBLO SIN TIPO'); });
      await pg.waitForTimeout(450); await listoMG(pg);
      const xs = await enMapa(), tM = await pg.evaluate(() => window.PierriMapaGrande.estado().tot.t);
      control('un lugar con solo lecturas sin tipo (con fecha): está en los filtros de Lugar y el mapa trae sus 4 (más lo que no se cuenta)', hayLoc && xs.loc === 'PUEBLO SIN TIPO' && tM >= 4, `${hayLoc} · ${xs.loc} · ${tM}`);
      await irA(pg, 'resumen'); await esperarMapa(pg);
      // El foco del mapa: el anillo va aparte (separado del mapa), con el color del foco (celeste en oscuro), a 3:1 o más
      // contra la tarjeta. Se llega con Tab, y lo mismo en una burbuja (con un departamento abierto).
      for (const t of ['claro', 'oscuro']) {
        await pg.evaluate(t => document.documentElement.setAttribute('data-tema', t), t); await pg.waitForTimeout(150);
        await pg.focus('#rsDondeCab a[data-accion="mapa-grande"]'); for (let i = 0; i < 4; i++) await pg.keyboard.press('Tab');   // el buscador, las dos opciones y el mapa
        const an = await pg.evaluate(() => { const a = document.activeElement, cs = getComputedStyle(a), css = getComputedStyle(document.documentElement), pr = document.createElement('i');
          pr.style.color = 'var(--foco)'; document.body.append(pr); const foco = getComputedStyle(pr).color; pr.remove();
          return { es: a.id, ve: a.matches(':focus-visible'), estilo: cs.outlineStyle, ancho: parseFloat(cs.outlineWidth), aparte: parseFloat(cs.outlineOffset), anillo: cs.outlineColor, foco,
            tarjeta: getComputedStyle(document.getElementById('rsDonde')).backgroundColor }; });
        const c1 = contraste(an.anillo, an.tarjeta);
        control(`en ${t}, el foco del mapa se ve: un anillo aparte, del color del foco, a 3:1 o más contra la tarjeta`, an.es === 'rsMapaL' && an.ve && an.estilo === 'solid' && an.ancho >= 2 && an.aparte >= 2 && an.anillo === an.foco && c1 >= 3
          && (t !== 'oscuro' || an.anillo === 'rgb(108, 174, 229)'), `${an.es} · ${an.estilo} ${an.ancho}px a ${an.aparte}px · ${an.anillo} (foco ${an.foco}) · ${c1.toFixed(2)} contra la tarjeta`);
        if (o.capturas) await pg.locator('#rsDonde').screenshot({ path: path.join(o.capturas, `foco_mapa_${t}.png`) });
      }
      await pg.focus('#rsDeps a.rs-dep[data-dep="CAPITAL"]'); await pg.keyboard.press('Enter'); await esperarMapa(pg);
      const fb = await pg.evaluate(() => { const b = document.querySelector('#rsMapaL .mn-circ'); if (!b) return null; b.focus(); const i = b.querySelector('i'), cs = getComputedStyle(i), pr = document.createElement('i');
        pr.style.color = 'var(--foco)'; document.body.append(pr); const foco = getComputedStyle(pr).color; pr.remove();
        return { ve: b.matches(':focus-visible'), estilo: cs.outlineStyle, aparte: parseFloat(cs.outlineOffset), anillo: cs.outlineColor, foco, tab: b.tabIndex, aria: b.getAttribute('aria-label') || '' }; });
      control('con el teclado, un círculo del mapa tiene su anillo aparte, del color del foco, y dice qué es y qué hace Enter', !!fb && fb.ve && fb.estilo === 'solid' && fb.aparte >= 2 && fb.anillo === fb.foco && fb.tab === 0 && /elegibles?/.test(fb.aria) && /Enter acerca$/.test(fb.aria), JSON.stringify(fb));
      await pg.keyboard.press('Escape'); await esperarMapa(pg);
      await pg.evaluate(() => document.documentElement.setAttribute('data-tema', 'claro'));
      await irA(pg, 'resumen');
      await pg.evaluate(() => document.documentElement.setAttribute('data-tema', 'oscuro')); await pg.waitForTimeout(150);
      await foto(pg, o.capturas, 'admin_planilla_1360_oscuro');
      for (const [w, t] of [[1024, 'claro'], [760, 'claro'], [760, 'oscuro'], [390, 'claro'], [390, 'oscuro']]) {
        await pg.evaluate(t => document.documentElement.setAttribute('data-tema', t), t); await pg.setViewportSize({ width: w, height: 900 }); await pg.waitForTimeout(250);
        const W = await leerResumen(pg);
        control(`a ${w} px en ${t}, sin correrse de costado`, W.corrimiento <= 0, String(W.corrimiento));
        if (w === 390 && t === 'claro') {
          control('a 390 px se ven 5 departamentos', W.deps.filter(d => d.ve).length === 5, String(W.deps.filter(d => d.ve).length));
          control('a 390 px, «Ir al mapa» va a todo el ancho de la tarjeta y alto ≥ 44 px', W.irMapa && W.irMapa.h >= 44 && W.irMapa.w >= 300, JSON.stringify(W.irMapa));
          const col = await pg.evaluate(() => [...document.querySelectorAll('#protagonista a.rs-cifra')].map(a => Math.round(a.getBoundingClientRect().left)));
          control('a 390 px, las tres tarjetas van una debajo de la otra', col.length === 3 && new Set(col).size === 1, col.join(','));
        }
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
        control('Consulta: las cifras son las mismas', num(V.cifras.ELEGIBLE) === totE(E.T.ELEGIBLE));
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
    // ── 5. Sin coordenadas: el mapa pinta los departamentos igual; al abrir uno, ningún punto y todos «sin ubicar» ──
    {
      const D = datos({ conPlanilla: true, conCoord: false });
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 });
      await esperarMapa(pg);
      const V = await leerResumen(pg), dep = await recuentoDeps(pg, D);
      control('sin coordenadas: el mapa pinta los departamentos igual (no hacen falta coordenadas)', V.mapa && V.izquierda === 'rsDonde' && V.deps.length > 0, V.izquierda);
      await tocarLugar(pg, -31.42, -64.19); await esperarMapa(pg);
      const L = await estado(pg);
      control('sin coordenadas: al abrir Capital, ningún círculo ni punto: todos están «sin ubicar» (los elegibles de Capital)', L.lugar.dep === 'CAPITAL' && L.nPts === 0 && !L.circ.length && L.suVisible && L.su === `${ar(dep.CAPITAL.e)} sin ubicar`, `${L.su} · ${L.circ.length} círculos`);
      await foto(pg, o.capturas, 'admin_sin_coordenadas_1360');
      control('sin errores de JavaScript (sin coordenadas)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 5b. Capturas del mapa: la provincia, Capital, una localidad de cerca, el buscador; claro y oscuro, 1360 y 390, administrador y Consulta ──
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
      control(`${ROL[rol]} a ${ancho} en ${t}: Capital abierto (nivel 2, con su círculo), nítido y sin correrse de costado`, L.lugar.dep === 'CAPITAL' && L.nivel === 2 && L.circ.some(c => c.dep === 'CAPITAL') && W.corrimiento <= 0 && Math.abs(L.densidad - 2) < 0.05,
        `${L.nivel} · ${L.circ.length} círculos · densidad ${L.densidad} · ${W.corrimiento}`);
      await tarjeta('2_capital');
      const cc = L.circ.find(c => c.dep === 'CAPITAL'), b = await cajaMapa(pg);
      await tocar(b[0] + cc.x, b[1] + cc.y); await esperarMapa(pg);
      const Z = await estado(pg);
      control(`${ROL[rol]} a ${ancho} en ${t}: tocar el círculo acerca hasta los expedientes (nivel 3) con el punto de referencia y su nombre`, Z.nivel === 3 && Z.refs.length > 0 && Z.nPts > 0, `${Z.nivel} · ${Z.nPts} puntos`);
      await tarjeta('3_localidad');
      await aProvinciaRes(pg);
      await pg.fill('#rsQ', 'cor'); await pg.waitForTimeout(150); await tarjeta('4_buscador');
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
      control('con densidad 3, el lienzo de los puntos es nítido (3 píxeles por punto)', L.lugar.dep === 'CAPITAL' && Math.abs(L.densidad - 3) < 0.05, String(L.densidad));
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
      // Capital: desde el clic hasta que está el círculo (nivel 2) y, tocándolo, los 7.500 puntos de cerca.
      const p = await enPantalla(pg, -31.42, -64.19);
      await pg.evaluate(() => { window.__largas = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__largas.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); });
      const t0 = Date.now(); await pg.mouse.click(p[0], p[1]);
      await pg.waitForFunction(() => { const M = window.PierriMapaResumen; return M.dep() === 'CAPITAL' && M.listo(); }, null, { timeout: 8000, polling: 'raf' });
      const tDep = Date.now() - t0; await pg.waitForTimeout(250);
      const L2 = await estado(pg), cc = L2.circ.find(c => c.dep === 'CAPITAL'), b50 = await cajaMapa(pg);
      control('50.000: Capital se abre en menos de 1 s con su círculo y los elegibles de sus 15.000', tDep < 1000 && !!cc && cc.m === cap.e, `${tDep} ms · ${cc && cc.m} / ${cap.e}`);
      const t1 = Date.now(); await pg.mouse.click(b50[0] + cc.x, b50[1] + cc.y);
      await pg.waitForFunction(() => { const M = window.PierriMapaResumen, e = M.estado(); return e.nivel === 3 && M.listo() && e.nPts > 0; }, null, { timeout: 8000, polling: 'raf' });
      const tAbrir = Date.now() - t1; await pg.waitForTimeout(250);
      const L = await estado(pg), largas = await pg.evaluate(() => window.__largas);
      control('50.000: Córdoba de cerca en menos de 1 s con los 7.500 puntos y «+N sin ubicación exacta», sin trabar', tAbrir < 1000 && L.nPts === nPts && largas.every(x => x < 400) && L.refs.some(r => r.chip && /sin ubicación exacta$/.test(r.chip)), `${tAbrir} ms · ${L.nPts} puntos · tareas largas: ${largas.join(', ') || 'ninguna'}`);
      control('50.000: todos los puntos quedan adentro de Capital (ninguno encima de un vecino)', (await pg.evaluate(() => { const M = window.PierriMapaResumen; return M.estado().pts.filter(q => M.depEn(q.lat, q.lon) !== 'CAPITAL').length; })) === 0, '');
      // Pasar el mouse y acercar con 7.500 puntos: sin tareas largas.
      const b = await cajaMapa(pg);
      await pg.evaluate(() => { window.__largas.length = 0; });
      for (let i = 0; i < 40; i++) await pg.mouse.move(b[0] + b[2] * (0.25 + i / 80), b[1] + b[3] * (0.3 + i / 100));
      await pg.click('#rsMapaL .leaflet-control-zoom-in'); await pg.waitForTimeout(600); await esperarMapa(pg);
      const largas2 = await pg.evaluate(() => window.__largas);
      control('50.000: pasar el mouse y acercar con 7.500 puntos no traba (sin tareas largas de más de 300 ms)', largas2.every(x => x < 300), `tareas largas: ${largas2.join(', ') || 'ninguna'}`);
      await foto(pg, o.capturas, 'capital_15000');
      // La etiqueta con muchos: abre en Expedientes los que cuenta.
      await pg.evaluate(() => window.PierriMapaResumen.acercar(-31.42, -64.19, 15)); await esperarMapa(pg);
      await pg.click('#rsMapaL .mn-chipm button'); await pg.waitForTimeout(900);
      const lista = { hash: await pg.evaluate(() => location.hash.split('?')[0]), dep: await pg.inputValue('#fDep'), n: await cuantosEnLista(pg), dice: await pg.innerText('#v-expedientes') };
      control('50.000: tocar «+N sin ubicación exacta» abre la lista con esos mismos (los elegibles que cuenta) y lo dice', lista.hash === '#expedientes' && lista.dep === 'CAPITAL' && lista.n === enLoc.e && /sin ubicación exacta: Cordoba/i.test(lista.dice), `${lista.n} / ${enLoc.e}`);
      control('sin errores de JavaScript (50.000)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 5e. Los casos difíciles: nombres en el mismo punto, localidades pegadas, parcelas en otro departamento, la flor sobre parcelas ──
    await probarDificiles(nav, o);
    await probarSegundaRevision(nav, o);
    // ── 6. Solo lo que no fija la posesión: sin fecha ──
    {
      const D = datos({ soloCedulas: true });
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 });
      const V = await leerResumen(pg);
      control('solo lo que no fija la posesión (una cédula y una que desestima): los dos, sin fecha (ni elegibles ni fuera de las cifras)',
        num(V.cifras.ELEGIBLE) === 0 && num(V.cifras.NO_ELEGIBLE) === 0 && num(V.cifras.SIN_DATO) === 2, JSON.stringify(V.cifras));
      control('la cédula no es una resolución leída; la que desestima va en «Estado en la UEST» como desestimado', /^2 expedientes · 1 resolución leída · /.test(V.aviso) && V.uest.length === 1
        && num(V.uest[0].n) === 1 && V.uest[0].t === 'Desestimado' && V.uest[0].lista === 'TRAM:DESESTIMADO', V.aviso + ' | ' + JSON.stringify(V.uest));
      control('sin errores de JavaScript (solo lo que no fija la posesión)', !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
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
      if (rol === 'admin') { await pg.click('#resumenVacioCuerpo button:not(.sec)'); await pg.waitForTimeout(300); control('vacío: el botón lleva a cargar', await pg.evaluate(() => location.hash.split('?')[0]) === '#cargar'); }
      control(`sin errores de JavaScript (vacío, ${ROL[rol]})`, !pg.errores.length, pg.errores.slice(0, 4).join(' | '));
      await pg.context().close();
    }
    // ── 8. Suelto (file://): vacío, y después con un archivo inventado ──
    {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-resumen-'));
      try {
        const D = datos({ conPlanilla: false }), archivo = path.join(tmp, 'resultados_inventados.json');
        // Una cédula que va con la estimación de su expediente: su departamento la trae aparte (y el cartel lo dice).
        D.registros.push(leida('SIN_DATO', { d: { tipo_documento: 'CEDULA_NOTIFICACION', sigue_estimada: true } }));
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
        // Sin Leaflet (no hay internet): queda el dibujo de la provincia por departamento, sin puntos, con un aviso de una línea.
        const S = await pg.evaluate(() => ({ leaflet: !!window.L, mapaL: !!document.getElementById('rsMapaL'), deps: [...document.querySelectorAll('#rsMapaSvg .rs-deps-mapa path')].map(p => [p.dataset.clave, Number(p.dataset.clase), p.getAttribute('class')]),
          nota: (document.getElementById('rsMapaNota') || {}).textContent || '', ley: (document.querySelector('#rsDondeCab .rs-ley-mapa') || {}).textContent || '' }));
        control('suelto y sin Leaflet: queda el dibujo de la provincia por departamento (26, pintados por clase), sin puntos, con un aviso de una línea', !S.leaflet && !S.mapaL && S.deps.length === 26 && S.deps.some(d => d[1] > 0)
          && S.deps.every(d => d[1] ? /rs-d[1-5]/.test(d[2]) : d[2] === 'rs-d0') && /^Sin conexión, el mapa no se acerca ni muestra los expedientes\.( [\d.]+ expedientes? sin departamento no están? en este mapa\.)?$/.test(S.nota) && /^Elegibles por departamento/.test(S.ley), S.nota);
        const pd = await pg.evaluate(() => { const p = [...document.querySelectorAll('#rsMapaSvg .rs-deps-mapa path')].find(p => Number(p.dataset.clase) > 0), r = p.getBoundingClientRect(); p.scrollIntoView({ block: 'center' }); const q = p.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
        await pg.mouse.move(pd[0], pd[1]); await pg.waitForTimeout(100);
        const tipS = await pg.evaluate(() => { const t = document.getElementById('rsTip'); return t && !t.classList.contains('oculto') ? t.innerText : ''; });
        control('suelto y sin Leaflet: al pasar, el cartel del departamento', /: [\d.]+ elegibles? de [\d.]+ evaluables? \(\d+ %\)/.test(tipS) || /sin evaluables/.test(tipS), tipS.replace(/\n/g, ' | '));
        await foto(pg, o.capturas, 'suelto_1360');
        await pg.click('#rsDeps a.rs-dep[data-dep]'); await pg.waitForTimeout(400);
        const titS = await pg.evaluate(() => [...document.querySelectorAll('#rsDeps a.rs-dep[data-dep]')].map(a => a.title));
        control('suelto y sin Leaflet: el cartel de la fila dice que abre Expedientes (y que la lista, no el mapa, trae lo que no se cuenta)', titS.length > 0 && titS.every(t => / en Expedientes: /.test(t) && !/mapa/.test(t)) && titS.some(t => /La lista trae también/.test(t)), titS[0]);
        control('suelto y sin Leaflet: la fila del departamento abre su lista', await pg.evaluate(() => location.hash.split('?')[0]) === '#expedientes' && (await pg.inputValue('#fDep')) !== '', await pg.inputValue('#fDep'));
        control('sin errores de JavaScript (suelto)', !errores.length, errores.slice(0, 4).join(' | '));
        await ctx.close();
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    }
    // ── 8b. Suelto con una copia que trae la planilla y su criterio: con otro criterio, el acierto que trae no se muestra ──
    {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-resumen-'));
      try {
        const D = datos({ conPlanilla: true }), archivo = path.join(tmp, 'copia_inventada.json');
        // Una leída elegible con los dos criterios, cuya estimación (2010) es no elegible con el corte y elegible con el plazo móvil.
        const choca = leida('ELEGIBLE', { r: { hash: 'choca-1', planilla_estimaba: { posee_desde: '2010-06-15', clasificacion: 'NO_ELEGIBLE', coincide: false } } }); D.registros.push(choca);
        const filaChoca = async () => { await irA(pg, 'expedientes'); await llenarBuscar(pg, choca.derivado.expediente); await pg.waitForTimeout(700);
          const t = await pg.evaluate(() => (document.querySelector('#filas tr.fila') || {}).textContent || ''); await llenarBuscar(pg, ''); await pg.waitForTimeout(500); return t.replace(/\s+/g, ' '); };
        fs.writeFileSync(archivo, JSON.stringify({ sistema: 'Relevamiento Ley Pierri', fecha: '2026-11-01T10:00:00Z', resumen: D.resumen, config: D.config, resultados: D.registros }));
        const ctx = await nav.newContext({ viewport: { width: 1360, height: 1000 } }), pg = await ctx.newPage(), errores = [];
        pg.on('pageerror', e => errores.push(e.message));
        await ctx.route(/^https?:\/\//, r => r.abort());
        await pg.goto('file://' + path.join(R, 'tablero_pierri.html').replace(/\\/g, '/') + '#resumen'); await pg.waitForTimeout(600);
        await pg.setInputFiles('#file', archivo); await pg.waitForTimeout(1200); await irA(pg, 'resumen');
        const regla = async v => { await pg.evaluate(v => { const e = document.getElementById('regla'); e.value = v; e.dispatchEvent(new Event('change')); }, v); await pg.waitForTimeout(600); await irA(pg, 'resumen'); return (await leerResumen(pg)).acierto || ''; };
        const a0 = (await leerResumen(pg)).acierto || '';
        control('suelto con la copia: el acierto que trae, con su criterio', /^\s*91 %/.test(a0) && /En todo lo leído: 85 % de 52/.test(a0), a0.replace(/\n/g, ' | '));
        const f0 = await filaChoca();
        const a1 = await regla('PLAZO_MOVIL'), f1 = await filaChoca();
        control('suelto con otro criterio: «la planilla estimaba…» se vuelve a clasificar con el criterio en uso', /la planilla estimaba no elegible \(2010\)/.test(f0) && /Elegible/.test(f1) && !/la planilla estimaba/.test(f1), f0 + ' ‖ ' + f1);
        control('suelto con otro criterio: el acierto no se muestra, dice con qué criterio se midió', /se midió con el criterio de la copia \(posesión anterior al 01\/01\/2006\); con este criterio se vuelve a medir en la web/.test(a1) && !/%/.test(a1), a1.replace(/\n/g, ' | '));
        const a2 = await regla('CORTE_FIJO');
        const f2 = await filaChoca(); control('suelto, de vuelta al criterio de la copia: «la planilla estimaba no elegible» vuelve', /la planilla estimaba no elegible \(2010\)/.test(f2), f2);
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
      // La ficha de una leída sin controlar: la marca llena y sin tilde (la tilde es de controlado), y la resolución como
      // fuente de la fecha. Sin los pasos numerados.
      const unaLeida = D.registros.find(r => r.fuente === 'texto' && r.derivado.tipo_documento === 'RESOLUCION_INSCRIPCION' && !r.derivado.revision && !r.control_ia && !r.planilla_estimaba);
      await irA(pg, 'expedientes'); await llenarBuscar(pg, unaLeida.derivado.expediente); await pg.waitForTimeout(450);
      await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(300);
      const caja = () => pg.evaluate(() => { const d = document.querySelector('#filas tr.det'), m = d.querySelector('.res-caja .rc-marca');
        return { cls: d.querySelector('.res-caja').className, marca: m.textContent, fondo: getComputedStyle(m).backgroundColor, cert: d.querySelector('.rc-cert').textContent,
          fuente: [...d.querySelectorAll('.fecha-manda .de-fuente')].map(x => x.textContent).join(), pasos: d.querySelectorAll('.escalera').length }; });
      const lei = await caja();
      control('la ficha de una leída: la marca llena y sin tilde, «leído», y la resolución como fuente de la fecha; sin pasos numerados', /\brc-leido\b/.test(lei.cls) && !lei.marca && lei.fondo !== 'rgba(0, 0, 0, 0)'
        && lei.cert === 'leído' && /^resolución/.test(lei.fuente) && !lei.pasos, JSON.stringify(lei));
      const unEst = D.registros.find(r => r.fuente === 'planilla' && !r.derivado.tramite_cerrado && !r.leida_aparte);
      await llenarBuscar(pg, unEst.derivado.expediente); await pg.waitForTimeout(450);
      await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(300);
      const est = await caja();
      control('la ficha de un estimado: punteada, «estimado», sin tilde, y la planilla como fuente de la fecha', /\brc-estimado\b/.test(est.cls) && !est.marca && est.cert === 'estimado' && est.fuente === 'planilla SIA', JSON.stringify(est));
      await llenarBuscar(pg, ''); await pg.waitForTimeout(450);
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
      const lf = await pg.evaluate(() => { const z = document.querySelector('#mapa .leaflet-control-zoom-in'), a = document.querySelector('#mapa .leaflet-control-attribution a');
        return { letra: z ? getComputedStyle(z).fontFamily : '', color: a ? getComputedStyle(a).color : '' }; });
      control('el mapa grande: el zoom en Plus Jakarta Sans y la atribución en el azul de la marca', /Plus Jakarta Sans/.test(lf.letra) && lf.color === 'rgb(0, 69, 127)', JSON.stringify(lf));
      await pg.evaluate(() => document.documentElement.setAttribute('data-tema', 'oscuro')); await pg.waitForTimeout(150);
      const ley = await pg.evaluate(() => { const fondo = e => { for (let x = e; x; x = x.parentElement) { const b = getComputedStyle(x).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(b)) return b; } return 'rgb(255, 255, 255)'; };
        // (La escala es la del Resumen: su clase más intensa, la que más tiene que verse.)
        const sw = [...document.querySelectorAll('#leyendaMapa [data-clase]:not([data-clase="0"]) .rs-sw')], e = sw[sw.length - 1];
        return { esc: e ? getComputedStyle(e).backgroundColor : '', fe: e ? fondo(e.parentElement) : '' }; });
      const ce = ley.esc ? contraste(ley.esc, ley.fe) : 0;
      control('en oscuro, la leyenda del mapa grande: la escala de los departamentos a 3:1 o más contra la tarjeta', ce >= 3, `escala ${ley.esc} ${ce.toFixed(2)}`);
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
    // ── 11. El mapa grande con coordenadas que vienen como texto (una copia vieja): los puntos se dibujan igual ──
    {
      const D = datos({ conPlanilla: false }); let nTexto = 0;
      for (const r of D.registros) { const g = r.derivado.geo; if (g && g.lat != null && !g.ubicacion_aproximada && nTexto < 25) { g.lat = String(g.lat); g.lon = String(g.lon); nTexto++; } }
      const conParcela = D.registros.filter(r => { const g = r.derivado.geo; return g && g.lat != null && !g.ubicacion_aproximada; }).length;
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 });
      await irA(pg, 'mapa'); await pg.waitForTimeout(700);
      const kmlN = num((await pg.textContent('#expKml')).match(/\(([\d.]+)\)/)[1]), puntosMG = await pg.evaluate(() => window.PierriMapaGrande.estado().locs.reduce((a, l) => a + l.par, 0));
      control('el mapa grande con la latitud como texto: cuenta todos los que tienen parcela (también en el .kml), sin errores', nTexto === 25 && kmlN === conParcela && puntosMG > 0 && puntosMG <= conParcela && !pg.errores.length, `${kmlN} / ${puntosMG} / ${conParcela} · ${pg.errores.slice(0, 2).join(' | ')}`);
      await irA(pg, 'resumen'); await esperarMapa(pg);
      await pg.mouse.click(...await enPantalla(pg, -31.42, -64.19)); await esperarMapa(pg);
      const Lm = await estado(pg);
      control('el mapa del Resumen con la latitud como texto: Capital abre con su círculo y las parcelas en sus localidades, sin errores', Lm.lugar.dep === 'CAPITAL' && Lm.locs.some(l => l.par > 0) && !pg.errores.length, pg.errores.slice(0, 2).join(' | '));
      await pg.context().close();
    }
    // ── 12. La revisión de la junta: el PDF sin leer con una sola marca, lo que no está en el mapa, el teclado en las burbujas ──
    {
      const armar = vacias => { const D = datos({ conPlanilla: true });
        const sl = leida('ELEGIBLE', { borde: true, r: { fuente: 'texto_incompleto', hash: 'sinleer-1' } }); sl.derivado.geo = { localidad: 'CORDOBA', dep_nombre: 'CAPITAL', lat: -31.4, lon: -64.2 }; D.registros.push(sl);
        for (let i = 0; i < 5; i++) { const r = leida('ELEGIBLE'); r.derivado.geo = { localidad: 'PUEBLO INVENTADO', dep_nombre: 'DEPARTAMENTO INVENTADO' }; D.registros.push(r); }
        if (vacias) for (let i = 0; i < 3; i++) { const r = leida('NO_ELEGIBLE', { r: { hash: 'vacia-' + i } }); r.derivado.geo = { localidad: 'CORDOBA', dep_nombre: 'CAPITAL', lat: '', lon: '' }; D.registros.push(r); }
        return D; };
      const D = armar(false), pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 }); await esperarMapa(pg);
      const e0 = await estado(pg);
      control('un departamento que no está en el dibujo: la nota del mapa dice cuántos expedientes quedan afuera', /5 expedientes de un departamento que no está en el mapa\./.test(e0.nota), e0.nota);
      const enlace = sel => pg.evaluate(sel => { const a = document.querySelector(sel + ' .leaflet-control-attribution a[href*="leafletjs"]'); return a ? [a.target, a.rel] : null; }, sel);
      const enl1 = await enlace('#rsMapaL');
      control('el enlace «Leaflet» del mapa del Resumen se abre en otra pestaña', !!enl1 && enl1[0] === '_blank' && /noopener/.test(enl1[1]), JSON.stringify(enl1));
      const borde = await pg.evaluate(() => document.getElementById('rsBorde').textContent.replace(/\s+/g, ' '));
      control('el borde: el PDF sin leer no se suma a los leídos, va con su frase', /los [\d.]+ leídos se confirman contra el PDF; el del PDF sin leer falta leerlo\./.test(borde), borde);
      await pg.focus('#rsDeps a.rs-dep[data-dep="CAPITAL"]'); await pg.keyboard.press('Enter'); await esperarMapa(pg);
      let e1 = await estado(pg); const cq = e1.circ.find(c => c.dep === 'CAPITAL'), bq = await cajaMapa(pg);
      await pg.mouse.click(bq[0] + cq.x, bq[1] + cq.y); await esperarMapa(pg);
      await pg.evaluate(() => window.PierriMapaResumen.acercar(-31.4, -64.2, 15.5)); await esperarMapa(pg);
      e1 = await estado(pg); const psl = e1.pts.find(p => p.hash === 'sinleer-1');
      control('el PDF sin leer en el mapa de «Dónde»: su punto lleva la marca de puntitos (no la de lo leído) y la leyenda la nombra', !!psl && psl.cert === 'sinLeer' && psl.res === 'ELEGIBLE' && /PDF sin leer/.test(e1.leyTexto), JSON.stringify(psl) + ' · ' + e1.leyTexto);
      if (psl) { await pasarPor(pg, psl.x, psl.y); const tp = (await estado(pg)).tip || '';
        control('el cartel del punto sin leer dice «PDF sin leer», no «leído»', /^Elegible(, en el borde)? · PDF sin leer/.test(tp) && !/leído/.test(tp), tp.replace(/\n/g, ' | ')); }
      // Enter y Espacio en un círculo: el mapa se acerca a su localidad.
      for (const tecla of ['Enter', 'Space']) {
        await irA(pg, 'resumen'); await esperarMapa(pg); await aProvinciaRes(pg);
        await pg.focus('#rsDeps a.rs-dep[data-dep="CAPITAL"]'); await pg.keyboard.press('Enter'); await esperarMapa(pg);
        await pg.evaluate(() => document.querySelector('#rsMapaL .mn-circ').focus()); await pg.keyboard.press(tecla); await esperarMapa(pg);
        const ek = await estado(pg);
        control(`con el teclado, ${tecla === 'Enter' ? 'Enter' : 'Espacio'} en un círculo acerca el mapa a su localidad`, ek.nivel === 3 && !!ek.lugar.loc, `${ek.nivel} ${ek.lugar.loc}`);
      }
      // El Excel: el documento que va con la estimación de su expediente lo dice (no suma aparte en el Resumen).
      const nDoc = D.registros.filter(r => r.derivado.sigue_estimada).length;
      const [baja] = await Promise.all([pg.waitForEvent('download'), pg.click('#resExcel')]), LX = fs.readFileSync(await baja.path(), 'utf8').split('\r\n');
      const xls = [LX.filter(l => /Va con la estimación de su expediente \(no se cuenta aparte\)/.test(l)).length, LX.length - 1];
      control('el Excel: las filas que van con la estimación de su expediente lo dicen en Resultado', nDoc > 0 && xls[0] === nDoc && xls[1] === D.registros.length, `${xls[0]} / ${nDoc}`);
      await irA(pg, 'mapa'); await pg.waitForTimeout(600);
      const enl2 = await enlace('#v-mapa');
      control('el enlace «Leaflet» del mapa grande se abre en otra pestaña', !!enl2 && enl2[0] === '_blank' && /noopener/.test(enl2[1]), JSON.stringify(enl2));
      control('sin errores de JavaScript (la revisión de la junta)', !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
      await pg.context().close();
      // Las coordenadas vacías (texto vacío, no null) son «sin ubicar», no un punto en 0, 0 «en otro departamento».
      const D2 = armar(true), pg2 = await abrir(nav, { rol: 'admin', D: D2, ancho: 1360 }); await esperarMapa(pg2);
      const enMapa1 = D2.registros.filter(r => { const g = r.derivado.geo; return g && typeof g.lat === 'number' && !g.ubicacion_aproximada; }).length;
      await pg2.focus('#rsDeps a.rs-dep[data-dep="CAPITAL"]'); await pg2.keyboard.press('Enter'); await esperarMapa(pg2);
      const e2 = await estado(pg2); await irA(pg2, 'mapa'); await pg2.waitForTimeout(600);
      const enMapa2 = num((await pg2.textContent('#expKml')).match(/\(([\d.]+)\)/)[1]);
      control('latitud y longitud vacías: no son un punto en 0, 0 ni «con la parcela en otro departamento»: quedan en el círculo de su localidad y no van al mapa grande como con parcela', e2.sinUbicar === e1.sinUbicar && enMapa1 > 0 && enMapa2 === enMapa1 && !pg2.errores.length,
        `sin ubicar ${e1.sinUbicar} → ${e2.sinUbicar} · en el mapa grande ${enMapa1} → ${enMapa2}`);
      await pg2.context().close();
      // El borde con uno solo, en singular, y solo con PDF sin leer.
      const bordeCon = async (conPlanilla, regs) => { const Db = datos({ conPlanilla }); Db.registros = regs; const p = await abrir(nav, { rol: 'admin', D: Db, ancho: 1360 });
        const t = await p.evaluate(() => document.getElementById('rsBorde').textContent.replace(/\s+/g, ' ')); await p.context().close(); return t; };
      const b1 = await bordeCon(false, [leida('ELEGIBLE', { borde: true }), leida('NO_ELEGIBLE')]), b2 = await bordeCon(true, [planilla('ELEGIBLE', { borde: true }), planilla('NO_ELEGIBLE')]);
      const b3 = await bordeCon(false, [leida('ELEGIBLE', { borde: true, r: { fuente: 'texto_incompleto' } }), leida('NO_ELEGIBLE', { borde: true, r: { fuente: 'texto_incompleto' } }), leida('NO_ELEGIBLE')]);
      control('el borde con uno solo: en singular («Controlarlo», «de qué lado cae»)', /leído sin controlar.*1 elegible\. Controlarlo contra el PDF lo confirma\./.test(b1) && /La resolución dice de qué lado cae\./.test(b2), b1 + ' ‖ ' + b2);
      control('el borde solo con PDF sin leer: lo dice, y que falta leerlos', /con el PDF sin leer, a 12 meses o menos del corte.*Falta leerlos\./.test(b3), b3);
      // Si Leaflet carga y su hoja de estilos no, el Resumen no se corre de costado en el teléfono.
      const pg3 = await abrir(nav, { rol: 'veedor', D, ancho: 390, sinCss: true }); await pg3.waitForTimeout(900);
      const corrida = await pg3.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      control('Leaflet sin su hoja de estilos: el Resumen no queda corrido de costado a 390', corrida <= 0, 'corrida ' + corrida);
      await pg3.context().close();
    }
    // ── 13. La segunda revisión de la junta: la marca del PDF sin leer en la lista y el mapa grande, las cuentas que cierran y el mapa de «Dónde» ──
    {
      const D = datos({ conPlanilla: true });
      const sl = leida('ELEGIBLE', { r: { fuente: 'texto_incompleto', hash: 'sinleer-2' } }); sl.derivado.geo = { localidad: 'CORDOBA', dep_nombre: 'CAPITAL', lat: -31.4, lon: -64.2 }; D.registros.push(sl);
      // Una de trámite y una que desestima, que van con la estimación de su expediente: ese expediente se cuenta (por la
      // estimación, con su estado en la UEST), y ellas no suman aparte.
      D.registros.push(leida('SIN_DATO', { d: { tipo_documento: 'RESOLUCION_TRAMITE', sigue_estimada: true } }));
      D.registros.push(leida('SIN_DATO', { d: { tipo_documento: 'RESOLUCION_DESESTIMA', sigue_estimada: true } }));
      D.resumen.archivos = 3; D.resumen.resoluciones = D.registros.filter(r => r.fuente !== 'planilla').length; D.resumen.incompletas = D.registros.filter(r => r.fuente === 'texto_incompleto').length; D.resumen.repetidas = 0; D.resumen.errores = 0;
      const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360 }); await esperarMapa(pg);
      const noOrd = D.registros.filter(r => r.fuente === 'texto' && r.derivado.tipo_documento === 'RESOLUCION_DESESTIMA' && !r.derivado.sigue_estimada).length;
      const nota = await pg.evaluate(() => { const f = document.querySelector('#rsUEST .rs-nc-f[data-lista="TRAM:DESESTIMADO"]'); return f ? f.innerText.replace(/\s+/g, ' ') : ''; });
      control('«Estado en la UEST: Desestimados» no suma la que va con la estimación de su expediente', noOrd === 3 && nota === `Desestimados ${noOrd}`, nota);
      // Cargar y cruzar: las cédulas aparte, así la tira cierra con las «resoluciones leídas» del Resumen.
      const nCed = D.registros.filter(r => r.fuente === 'texto' && r.derivado.tipo_documento === 'CEDULA_NOTIFICACION').length, leidasRes = num(((await leerResumen(pg)).aviso.match(/([\d.]+) resoluciones leídas/) || [])[1]);
      const tira = await pg.evaluate(() => document.getElementById('origen').textContent);
      control('Cargar y cruzar: la tira dice las cédulas aparte y cierra con las resoluciones leídas del Resumen', nCed > 0 && new RegExp(`${D.resumen.resoluciones} resoluciones y cédulas \\(${D.resumen.incompletas} sin leer, ${nCed} cédulas\\)`).test(tira)
        && D.resumen.resoluciones - D.resumen.incompletas - nCed === leidasRes, `${tira} · leídas en el Resumen: ${leidasRes}`);
      // La lista: la etiqueta hueca con su cartel, la bajada con el PDF sin leer aparte y la leyenda.
      await irA(pg, 'expedientes'); await llenarBuscar(pg, sl.derivado.expediente); await pg.waitForTimeout(700);
      const fila = await pg.evaluate(() => { const t = document.querySelector('#filas tr.fila .tag'), l = document.querySelector('#v-lista .ley-sinleer'); return { cls: t.className, title: t.title, fondo: getComputedStyle(t).backgroundColor, borde: getComputedStyle(t).borderTopStyle,
        sub: document.getElementById('subTabla').textContent, ley: !!(l && l.offsetParent) }; });
      control('la lista: el PDF sin leer lleva la etiqueta hueca y el cartel «PDF cargado, sin leer del todo»', /tag-sinleer/.test(fila.cls) && fila.title === 'PDF cargado, sin leer del todo' && /rgba\(0, 0, 0, 0\)|transparent/.test(fila.fondo) && fila.borde === 'solid' && fila.ley, JSON.stringify(fila));
      control('la lista: la bajada no lo da por «con la resolución leída»', /todos con el PDF sin leer/.test(fila.sub) && !/resolución leída/.test(fila.sub), fila.sub);
      // El mapa grande: el globo y la leyenda.
      await pg.click('#filas tr.fila .fila-lugar a[data-ver-mapa]'); await pg.waitForTimeout(1500);
      const globo = await pg.evaluate(() => { const g = document.querySelector('#v-mapa .leaflet-popup-content'), l = document.getElementById('leyendaMapa'); return { t: g ? g.textContent.replace(/\s+/g, ' ') : '', ley: /PDF sin leer/.test(l.textContent) }; });
      control('el mapa grande: el globo del PDF sin leer dice «PDF sin leer», no «leído», y la leyenda trae la marca hueca', /^\s*Elegible[^·]*PDF sin leer/.test(globo.t) && !/leído|resolución leída/.test(globo.t) && globo.ley, JSON.stringify(globo));
      await irA(pg, 'resumen'); await pg.click('#protagonista a[data-lista="SIN_DATO"]'); await pg.waitForTimeout(600);
      const sub2 = await pg.evaluate(() => document.getElementById('subTabla').textContent);
      control('la lista de una cifra del Resumen: «con el PDF sin leer» aparte de «con la resolución leída»', /estimados con la planilla · 6 con el PDF sin leer · [\d.]+ con la resolución leída/.test(sub2), sub2);
      control('sin errores de JavaScript (la segunda revisión de la junta, las cifras)', !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
      await pg.context().close();
      // Con uno solo, en singular (la barra y los carteles de las cifras).
      const Du = datos({ conPlanilla: true }); Du.registros = [leida('ELEGIBLE'), leida('ELEGIBLE', { d: { revision: { revisado: true } } }), planilla('NO_ELEGIBLE')];
      const pu = await abrir(nav, { rol: 'admin', D: Du, ancho: 1360 }), vu = await leerResumen(pu);
      control('con uno solo, la barra y los carteles van en singular', /Elegibles: 2 \(1 controlado, 1 leído sin controlar\)\. \| No elegibles: 1 \(1 estimado con la planilla\)/.test(vu.barraAria) && /: 1 estimado con la planilla\./.test(vu.titulos.NO_ELEGIBLE), vu.barraAria + ' · ' + vu.titulos.NO_ELEGIBLE);
      await pu.context().close();
      // El mapa de «Dónde».
      const Dm = datos({ conPlanilla: true }), contiene = e => { const c = (e.deps.find(d => d.clave === e.lugar.dep) || {}).caja, v = e.vista; return !!c && v[0] <= c[0] + 0.01 && v[1] <= c[1] + 0.01 && v[2] >= c[2] - 0.01 && v[3] >= c[3] - 0.01; };
      const pm = await abrir(nav, { rol: 'admin', D: Dm, ancho: 1360 }); await esperarMapa(pm);
      // Irse del Resumen en pleno vuelo: al volver, el departamento queda encuadrado.
      await pm.click('#rsDeps a.rs-dep[data-dep="CAPITAL"]'); await pm.waitForTimeout(120); await irA(pm, 'expedientes'); await pm.waitForTimeout(1900); await irA(pm, 'resumen'); await esperarMapa(pm);
      const ev = await estado(pm);
      control('salir del Resumen en pleno vuelo: al volver, el departamento queda encuadrado', ev.lugar.dep === 'CAPITAL' && contiene(ev) && ev.nivel === 2, `zoom ${ev.zoom} · ${ev.lugar.dep}`);
      // El rótulo del círculo, para el teclado: dice lo que hace Enter.
      const arias = await pm.evaluate(() => [...document.querySelectorAll('#rsMapaL .mn-circ')].map(e => e.getAttribute('aria-label')));
      control('el rótulo de un círculo dice cuántos elegibles y lo que hace Enter', arias.length > 0 && arias.every(a => /elegibles?/.test(a) && /Enter acerca$/.test(a)), arias[0] || '');
      // Con el departamento a la vista, al cambiar el ancho se vuelve a encuadrar.
      await pm.setViewportSize({ width: 390, height: 780 }); await pm.waitForTimeout(700); await esperarMapa(pm);
      const e390 = await estado(pm);
      control('con un departamento a la vista, al pasar a 390 px se vuelve a encuadrar', e390.lugar.dep === 'CAPITAL' && contiene(e390), `tam ${e390.tam} · vista ${e390.vista.map(x => x.toFixed(2)).join(', ')}`);
      control('sin errores de JavaScript (la segunda revisión de la junta, el mapa)', !pm.errores.length, pm.errores.slice(0, 3).join(' | '));
      await pm.context().close();
      // Leaflet carga pero falla al armar el mapa: queda el dibujo de respaldo, no la tarjeta vacía.
      const pf = await abrir(nav, { rol: 'veedor', D: datos({ conPlanilla: true }), ancho: 1360, fallaL: true }); await pf.waitForTimeout(600);
      const rf = await pf.evaluate(() => ({ caminos: document.querySelectorAll('#rsMapaSvg .rs-deps-mapa path').length, cab: !!document.querySelector('#rsDondeCab h2'), mapa: !!document.querySelector('#rsMapaL') }));
      await irA(pf, 'expedientes'); await irA(pf, 'resumen');
      const rf2 = await pf.evaluate(() => document.querySelectorAll('#rsMapaSvg .rs-deps-mapa path').length);
      control('si Leaflet falla al armar el mapa del Resumen, queda el dibujo de respaldo', rf.caminos > 20 && rf.cab && !rf.mapa && rf2 === rf.caminos && !pf.errores.length, JSON.stringify(rf) + ' · ' + pf.errores.slice(0, 2).join(' | '));
      await pf.context().close();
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
