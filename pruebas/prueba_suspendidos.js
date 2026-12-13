#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de los trámites suspendidos
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_suspendidos.js — el trámite suspendido, de punta a punta, con datos inventados (ningún expediente,
 * nombre ni número es de nadie):
 *   - en Node: la resolución que suspende el trámite (pierri_texto.js) no se evalúa (clasificar: NO_APLICA) y es un
 *     «Trámite suspendido» (estadoCerrado), en pierri_core.js y en su copia del Tablero; la planilla con ESTADO TRAMITE
 *     que empieza con SUSPEND (sin importar mayúsculas ni tildes), lo mismo; si el expediente tiene después la que ordena
 *     la inscripción, manda esa (marcarRepetidos, en pierri_base.js);
 *   - en Chromium, con el Tablero servido como el kit (/api falso): el encabezado del Resumen cuenta los suspendidos
 *     aparte de los anulados o archivados; ninguno entra en las cifras (ni como «no ordena la inscripción»); en
 *     Expedientes, «Trámite suspendido» con «no se cuenta», el filtro «Trámite: Suspendido» (también en la dirección), el
 *     paso «Anulado, archivado o suspendido» y la ficha; sin planilla, igual. Claro y oscuro, 1360 y 390, sin errores.
 *
 * Uso:  node pruebas/prueba_suspendidos.js
 * Necesita Playwright con su Chromium, instalado aparte y fuera de package.json (ver pruebas/prueba_panel_disco.js).
 * Termina con 0 si pasan todos los controles; con 1 si alguno falla (los nombra); con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const R = path.resolve(__dirname, '..');
const BASE = 'http://pierri.test/';
const LEAF = path.join(R, 'web', 'vendor', 'leaflet');
const P = require('../pierri_core.js');
const X = require('../pierri_texto.js');
const S = require('../pierri_sia.js');
const B = require('../pierri_base.js');

function cargarPlaywright() {
  const candidatos = [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'];
  for (const c of candidatos.filter(Boolean)) { try { return require(c); } catch (e) { /* el siguiente */ } }
  return null;
}
const resultados = [];
function control(nombre, ok, detalle) {
  resultados.push({ nombre, ok: !!ok, detalle });
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${detalle ? ' — ' + detalle : ''}`);
  return !!ok;
}

// ───────────────────────────── En Node ─────────────────────────────
function enNode() {
  const E = '0999-400001/2005';
  const t = `RESOLUCION Nro. 999 VISTO: El expediente N° ${E}. EL PRESIDENTE DE LA UNIDAD EJECUTORA RESUELVE: 1°.- SUSPENDASE el tramite del Expediente N°${E}, sin perjuicio que el rogante pueda solicitar la continuidad del mismo. 2°.- PROTOCOLICESE.`;
  const lect = X.extraerDeTexto(t);
  const d = P.procesarRegistro(lect.extraido, { regla: 'CORTE_FIJO', fechaCorte: '2006-01-01' }, null, new Set(), {});
  control('la resolución que suspende: se lee entera, no se evalúa y es un trámite suspendido',
    lect.suficiente && d.tipo_documento === 'RESOLUCION_SUSPENDE' && P.clasificar(d) === 'NO_APLICA' && P.estadoCerrado(d) === 'SUSPENDIDO', `${d.tipo_documento} · ${P.clasificar(d)}`);
  // La copia de pierri_core.js que va adentro del Tablero: la misma respuesta.
  const html = fs.readFileSync(path.join(R, 'tablero_pierri.html'), 'utf8');
  const i = html.indexOf('(function (root, factory)', html.indexOf('pierri_core.js — lógica compartida'));
  const j = html.indexOf('</script>', i);
  const caja = { self: {} }; vm.runInNewContext(html.slice(i, j).replace(/typeof self !== 'undefined' \? self : this/, 'self'), caja);
  const PT = caja.self.PierriCore;
  control('la copia del Tablero: lo mismo', PT && PT.clasificar(d) === 'NO_APLICA' && PT.estadoCerrado(d) === 'SUSPENDIDO' && PT.estadoCerrado({ tramite_cerrado: 'ANULADO' }) === 'ANULADO' && PT.estadoCerrado({ tipo_documento: 'RESOLUCION_INSCRIPCION' }) === null);
  // La planilla: ESTADO TRAMITE que empieza con SUSPEND, sin importar mayúsculas ni tildes.
  control('la planilla: «Suspendido», «SUSPENDIDO - falta plano» y «suspendído» dan SUSPENDIDO; los demás estados, lo de siempre',
    ['Suspendido', 'SUSPENDIDO - falta plano', 'suspendído', ' Suspendida'].every(x => S.tramiteCerrado(x) === 'SUSPENDIDO') && S.tramiteCerrado('Anulado') === 'ANULADO'
      && S.tramiteCerrado('ARCHIVADO') === 'ARCHIVADO' && S.tramiteCerrado('INC-Incompleto') === null && S.tramiteCerrado('') === null);
  const f = { expediente: '0999-400002/2005', fecha_ingreso: '2012-03-14', antiguedad: 25, estado: 'SUSPENDIDO', cuenta: null };
  const rp = S.registroDePlanilla(f, { regla: 'CORTE_FIJO', fechaCorte: '2006-01-01' }, null, {});
  control('la planilla: el registro lleva tramite_cerrado SUSPENDIDO y no se evalúa', rp.derivado.tramite_cerrado === 'SUSPENDIDO' && P.clasificar(rp.derivado) === 'NO_APLICA');
  // Si después el expediente tiene la que ordena la inscripción, manda esa.
  const leida = (tipo, fecha, h) => ({ hash: h, archivo: h + '.pdf', cargado_en: '2026-11-01T10:00:00Z', derivado: { expediente: E, tipo_documento: tipo, resolucion_fecha: fecha } });
  const regs = [leida('RESOLUCION_SUSPENDE', '2010-05-04', 'a'), leida('RESOLUCION_INSCRIPCION', '2015-05-04', 'b')];
  B.marcarRepetidos(regs);
  control('con la que ordena la inscripción después, manda esa', !regs[1].repetido_de && regs[0].repetido_de === 'b.pdf');
}

// ───────────────────────────── Los datos inventados ─────────────────────────────
const CORTE = '2006-01-01';
function eleg(d) {
  const f = d.posee_desde;
  d.elegibilidad = f ? { estado: f < CORTE ? 'ELEGIBLE' : 'NO_ELEGIBLE', borde: false, fechaLimite: CORTE } : { estado: 'SIN_DATO', borde: false, fechaLimite: CORTE };
  return d;
}
const exp = n => `0999-${String(800000 + n)}/2011`;
const GEO = { lat: -31.245, lon: -64.466, localidad: 'COSQUIN', dep_nombre: 'PUNILLA', cuenta_normalizada: '23-01-0000001/1' };
function registro(n, o) {
  const est = o.est, d = Object.assign({ expediente: exp(n), tipo_documento: est ? 'PLANILLA_UEST' : 'RESOLUCION_INSCRIPCION', resolucion_numero: String(200 + n),
    resolucion_fecha: '2015-05-04', resolucion_anio: 2015, posee_desde: n % 2 ? '1990-01-01' : '2010-01-01', posee_desde_precision: 'anio',
    posesion_criterio: est ? 'PLANILLA_UEST' : 'DECLARADA_ROGANTE', rogante_principal: `PERSONA ${n} (INVENTADA)`, dni_principal: String(98000000 + n), cantidad_rogantes: 1,
    senales: [], motivos_revision: [], geo: Object.assign({}, GEO, { lat: GEO.lat + n / 5000, lon: GEO.lon + n / 5000, cuenta_normalizada: '23-01-' + String(n).padStart(7, '0') + '/1' }) }, o.d || {});
  const r = { hash: 'h' + n, fuente: est ? 'planilla' : 'texto', derivado: eleg(d) };
  if (est) r.planilla = { fecha_ingreso: '2012-03-14', antiguedad: 20, estado: o.estado || 'EN TRAMITE', con_resolucion: true };
  else Object.assign(r, { archivo: `inventado_${n}.pdf`, cargado_en: '2026-11-01T10:00:00Z' });
  return r;
}
/**
 * conPlanilla: 20 estimados que se cuentan, 3 anulados o archivados y 2 suspendidos por la planilla. Siempre: 10 leídas
 * que ordenan la inscripción y 3 que suspenden el trámite (sin fecha de posesión: la resolución no la dice).
 */
function registros(conPlanilla) {
  const L = [];
  let n = 1;
  if (conPlanilla) {
    for (let i = 0; i < 20; i++) L.push(registro(n++, { est: true }));
    for (const c of ['ANULADO', 'ARCHIVADO', 'ANULADO']) L.push(registro(n++, { est: true, estado: c, d: { tramite_cerrado: c } }));
    for (let i = 0; i < 2; i++) L.push(registro(n++, { est: true, estado: 'SUSPENDIDO', d: { tramite_cerrado: 'SUSPENDIDO' } }));
  }
  for (let i = 0; i < 10; i++) L.push(registro(n++, {}));
  for (let i = 0; i < 3; i++) L.push(registro(n++, { d: { tipo_documento: 'RESOLUCION_SUSPENDE', posee_desde: null, posee_desde_precision: null, posesion_criterio: null } }));
  return L;
}
const SUSP_LEIDAS = conPlanilla => registros(conPlanilla).filter(r => r.derivado.tipo_documento === 'RESOLUCION_SUSPENDE').map(r => r.derivado.expediente);
const datos = regs => ({ registros: regs, resumen: { planilla: { cargada: regs.some(r => r.fuente === 'planilla') } },
  config: { regla: 'CORTE_FIJO', fechaCorte: CORTE, margenBordeMeses: 12, fijado: '2026-11-01' } });
const PERM = { admin: { ver: true, revisar: true, cargar: true, administrar: true }, veedor: { ver: true, revisar: false, cargar: false, administrar: false } };
const ROL = { admin: 'Administración', veedor: 'Consulta' };
const TESELA = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#ECEBE6"/></svg>';

// ───────────────────────────── El navegador ─────────────────────────────
async function abrir(nav, { rol, D, ancho, oscuro, hash }) {
  const movil = ancho < 700;
  const ctx = await nav.newContext(Object.assign({ viewport: { width: ancho, height: movil ? 844 : 950 }, colorScheme: oscuro ? 'dark' : 'light', reducedMotion: 'reduce' }, movil ? { hasTouch: true, isMobile: true } : {}));
  const pg = await ctx.newPage(); pg.errores = [];
  pg.on('pageerror', e => pg.errores.push(e.message));
  pg.on('dialog', d => d.dismiss());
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
  await pg.goto(BASE + (hash || '#resumen'));
  await pg.waitForFunction(() => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo'), null, { timeout: 60000 });
  await pg.waitForTimeout(400);
  return pg;
}
const corrido = pg => pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const totalLista = pg => pg.evaluate(() => Number((document.querySelector('#subTabla .lt-n') || { textContent: '0' }).textContent.replace(/\D/g, '')));
const filas = pg => pg.evaluate(() => [...document.querySelectorAll('#filas tr.fila')].map(tr => tr.textContent.replace(/\s+/g, ' ')));
const elegirTramite = (pg, v) => pg.evaluate(v => { const s = document.getElementById('fTram'); s.value = v; s.dispatchEvent(new Event('change')); }, v);

async function recorrido(nav, { rol, ancho, oscuro, conPlanilla }) {
  const et = `${conPlanilla ? 'con planilla' : 'sin planilla'} · ${rol} · ${ancho}${oscuro ? ' · oscuro' : ''}`;
  const regs = registros(conPlanilla), D = datos(regs);
  const nSusp = conPlanilla ? 5 : 3, nCerr = conPlanilla ? 3 : 0;
  let pg = await abrir(nav, { rol, D, ancho, oscuro });
  // ── El Resumen: los suspendidos aparte, junto a los anulados o archivados ──
  const r = await pg.evaluate(() => ({ aviso: document.getElementById('avisoCorte').textContent, notas: [...document.querySelectorAll('#v-resumen .rs-nota, #rsNoCuentan')].map(x => x.textContent).join(' | '),
    susp: (f => f ? { n: f.querySelector('b').textContent, t: f.querySelector('.rs-nc-t').textContent, lista: f.dataset.lista } : null)(document.querySelector('#rsNoCuentan .rs-nc-f:has(use[href="#ic-suspendido"])')) }));
  const total = regs.length;
  const esperado = `${total} expedientes (${nCerr ? `${nCerr} anulados o archivados y ` : ''}${nSusp} suspendidos no se cuentan) · ${conPlanilla ? 13 : 13} resoluciones leídas · corte: posesión anterior al 01/01/2006`;
  control(`${et}: el encabezado cuenta los suspendidos aparte`, r.aviso === esperado, r.aviso);
  control(`${et}: las que suspenden no se cuentan como «no ordena la inscripción»`, !/no ordena/.test(r.notas), r.notas);
  control(`${et}: «No se cuentan» trae los suspendidos aparte, con su ícono, y abre el filtro «Trámite: Suspendido»`, !!r.susp && Number(r.susp.n) === nSusp && r.susp.t === 'Suspendidos' && r.susp.lista === 'TRAM:SUSPENDIDO', JSON.stringify(r.susp));
  await pg.click('#rsNoCuentan a.rs-nc-f:has(use[href="#ic-suspendido"])'); await pg.waitForTimeout(500);
  const ns = await pg.evaluate(() => [location.hash, document.getElementById('fTram').value]);
  control(`${et}: tocar Suspendidos abre Expedientes con «Trámite: Suspendido»`, /^#expedientes\?.*tram=SUSPENDIDO/.test(ns[0]) && ns[1] === 'SUSPENDIDO' && await totalLista(pg) === nSusp, ns.join(' · '));
  await pg.evaluate(() => document.getElementById('fLimpiar').click()); await pg.waitForTimeout(300);
  await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(400);
  // ── Expedientes: el filtro «Trámite: Suspendido» ──
  await pg.evaluate(() => { location.hash = '#expedientes'; }); await pg.waitForTimeout(500);
  const visible = await pg.evaluate(() => { const g = document.getElementById('fTram').closest('.grupo'); return !g.classList.contains('oculto'); });
  control(`${et}: el filtro «Trámite» está, porque hay suspendidos`, visible);
  await elegirTramite(pg, 'SUSPENDIDO'); await pg.waitForTimeout(500);
  const f1 = await filas(pg), n1 = await totalLista(pg);
  const etiq = await pg.evaluate(() => document.getElementById('etiquetasF').textContent);
  control(`${et}: «Trámite: Suspendido» trae los ${nSusp}, cada uno «Trámite suspendido» y «no se cuenta» (nunca «No ordena la inscripción»)`,
    n1 === nSusp && f1.length === nSusp && f1.every(t => /Trámite suspendido/.test(t) && /no se cuenta/.test(t) && !/No ordena|No aplica/.test(t)), `${n1} · ${f1.slice(0, 2).join(' || ')}`);
  control(`${et}: el filtro puesto se ve como etiqueta y va en la dirección`, /Trámite: suspendido/.test(etiq) && /[?&]tram=SUSPENDIDO/.test(await pg.evaluate(() => location.hash)), etiq);
  // El paso: «Anulado, archivado o suspendido», con todos los que no se cuentan.
  const paso = await pg.evaluate(() => { const b = document.querySelector('#chipsPaso [data-f="PASO_CERRADO"]'); return { t: b.textContent, oculto: b.classList.contains('oculto') }; });
  control(`${et}: el paso «Anulado, archivado o suspendido» está y los cuenta`, !paso.oculto && paso.t.replace(/\s+/g, ' ').startsWith('Anulado, archivado o suspendido'), JSON.stringify(paso));
  if (conPlanilla) {
    await elegirTramite(pg, 'ANULADO_ARCHIVADO'); await pg.waitForTimeout(400);
    control(`${et}: «Trámite: Anulado o archivado» trae los ${nCerr}, sin los suspendidos`, (await totalLista(pg)) === nCerr);
  }
  // La ficha de una leída que suspende: el resultado, el Registro y lo que sigue lo dicen; ni elegible ni «no ordena».
  await elegirTramite(pg, 'SUSPENDIDO'); await pg.waitForTimeout(300);
  const e = SUSP_LEIDAS(conPlanilla)[0];
  await pg.fill('#buscar', e); await pg.waitForTimeout(450);
  await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(300);
  // En la ficha «M»: el ⓘ del resultado dice «no se cuenta» y despliega por qué («La resolución suspende el trámite»); el
  // Registro dice «no se cuenta» con la resolución como fuente; «Lo que sigue», que el trámite está suspendido.
  const fi = await pg.evaluate(() => { const d = document.querySelector('#filas tr.det'); if(!d) return null;
    const q = s => (d.querySelector(s) || {}).textContent || '';
    return { txt: d.textContent.replace(/\s+/g, ' '), res: q('.res-caja .rc-res'), i: q('.res-caja .fi-i-t'), aclara: q('.res-caja .rc-aclara'), reg: q('.reg-chip').replace(/\s+/g, ' '), regDet: q('.rg-det'), sigue: q('.lo-que-sigue') }; });
  control(`${et}: la ficha dice «Trámite suspendido», que no se cuenta y que lo dice la resolución`, fi && /Trámite suspendido/.test(fi.res) && fi.i === 'no se cuenta'
    && /^La resolución suspende el trámite: no se cuenta como elegible ni como no elegible\.$/.test(fi.aclara) && /no se cuenta/.test(fi.reg) && /Trámite suspendido\. Fuente: resolución/.test(fi.regDet)
    && /el trámite está suspendido/.test(fi.sigue) && !/No ordena la inscripción|Elegible|según la planilla/.test(fi.txt), fi ? JSON.stringify(fi).slice(0, 400) : 'sin ficha');
  // La dirección trae el filtro de vuelta (un enlace pasado, o recargar).
  await pg.context().close();
  pg = await abrir(nav, { rol, D, ancho, oscuro, hash: '#expedientes?tram=SUSPENDIDO' });
  control(`${et}: con #expedientes?tram=SUSPENDIDO, la lista abre con el filtro`, (await totalLista(pg)) === nSusp && (await pg.evaluate(() => document.getElementById('fTram').value)) === 'SUSPENDIDO');
  control(`${et}: no se corre de costado`, (await corrido(pg)) <= 0);
  control(`${et}: sin errores de JavaScript`, !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
  await pg.context().close();
}
/** Sin ningún suspendido ni anulado: el filtro «Trámite» no aparece y el encabezado es el de siempre. */
async function sinSuspendidos(nav) {
  const regs = registros(false).filter(r => r.derivado.tipo_documento !== 'RESOLUCION_SUSPENDE');
  const pg = await abrir(nav, { rol: 'admin', D: datos(regs), ancho: 1360, oscuro: false, hash: '#expedientes' });
  const x = await pg.evaluate(() => ({ oculto: document.getElementById('fTram').closest('.grupo').classList.contains('oculto'), aviso: document.getElementById('avisoCorte').textContent }));
  control('sin suspendidos: el filtro «Trámite» no aparece y el encabezado no los nombra', x.oculto && !/suspendid|anulad/.test(x.aviso), x.aviso);
  control('sin suspendidos: sin errores de JavaScript', !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
  await pg.context().close();
}

(async () => {
  try { enNode(); } catch (e) { control('las piezas en Node terminaron sin un error inesperado', false, e.stack); }
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright (ver pruebas/prueba_panel_disco.js).'); process.exit(2); }
  const nav = await pw.chromium.launch({ headless: true });
  try {
    for (const [rol, ancho, oscuro, conPlanilla] of [['admin', 1360, false, true], ['admin', 1360, true, true], ['veedor', 390, false, true], ['admin', 390, true, false], ['admin', 1360, false, false]])
      await recorrido(nav, { rol, ancho, oscuro, conPlanilla });
    await sinSuspendidos(nav);
  } catch (e) { control('la prueba terminó sin un error inesperado', false, e.stack); }
  finally { await nav.close(); }
  const mal = resultados.filter(r => !r.ok);
  console.log(mal.length ? `${mal.length} de ${resultados.length} controles fallaron` : `los ${resultados.length} controles dieron bien`);
  process.exit(mal.length ? 1 : 0);
})();
