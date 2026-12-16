#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de los trámites suspendidos
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_suspendidos.js — el trámite suspendido (y anulado o archivado), de punta a punta, con datos inventados
 * (ningún expediente, nombre ni número es de nadie). Desde el 15/12/2026 el estado en la UEST es contexto, nunca exclusión:
 *   - en Node: la resolución que suspende el trámite (pierri_texto.js) no fija la posesión (clasificar: NO_APLICA, el
 *     documento) y es «suspendido» en la UEST (estadoUEST), en pierri_core.js y en su copia del Tablero; la planilla con
 *     ESTADO TRAMITE que empieza con SUSPEND (sin importar mayúsculas ni tildes) lleva el estado y se evalúa igual; la que
 *     fija la posesión manda sobre la que suspende, sea antes o después (marcarRepetidos), y la que suspende después queda
 *     como estado en la UEST;
 *   - en Chromium, con el Tablero servido como el kit (/api falso): las tres tarjetas del Resumen suman todos los
 *     expedientes (ningún estado de la UEST saca a nadie: la cuenta aparte, hecha acá), la base del porcentaje lo dice, el
 *     encabezado no habla de «no se cuentan» y «Estado en la UEST» trae suspendidos, anulados y archivados como contexto;
 *     en Expedientes, el resultado de siempre y debajo la línea gris «En la UEST: suspendido» con su fuente, el filtro
 *     «Trámite en la UEST» (también en la dirección: tram=) que filtra por el estado, sin el paso «Anulado o archivado», y
 *     la ficha con su renglón «Trámite en la UEST»; sin planilla, igual. Claro y oscuro, 1360 y 390, sin errores.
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
  control('la resolución que suspende: se lee entera, no fija la posesión y en la UEST es «suspendido»',
    lect.suficiente && d.tipo_documento === 'RESOLUCION_SUSPENDE' && P.clasificar(d) === 'NO_APLICA' && P.estadoUEST(d) === 'SUSPENDIDO', `${d.tipo_documento} · ${P.clasificar(d)}`);
  // La copia de pierri_core.js que va adentro del Tablero: la misma respuesta.
  const html = fs.readFileSync(path.join(R, 'tablero_pierri.html'), 'utf8');
  const i = html.indexOf('(function (root, factory)', html.indexOf('pierri_core.js — lógica compartida'));
  const j = html.indexOf('</script>', i);
  const caja = { self: {} }; vm.runInNewContext(html.slice(i, j).replace(/typeof self !== 'undefined' \? self : this/, 'self'), caja);
  const PT = caja.self.PierriCore;
  control('la copia del Tablero: lo mismo, y no hay estadoCerrado', PT && PT.clasificar(d) === 'NO_APLICA' && PT.estadoUEST(d) === 'SUSPENDIDO' && PT.estadoUEST({ tramite_cerrado: 'ANULADO' }) === 'ANULADO'
    && PT.estadoUEST({ tipo_documento: 'RESOLUCION_INSCRIPCION' }) === null && PT.estadoUEST({ tipo_documento: 'RESOLUCION_DESESTIMA' }) === 'DESESTIMADO' && !PT.estadoCerrado && !P.estadoCerrado);
  // Ningún estado de la UEST saca al expediente de la evaluación: la planilla anulada, archivada o suspendida se evalúa igual.
  const ev = estado => P.clasificar({ tipo_documento: 'PLANILLA_UEST', tramite_cerrado: estado, elegibilidad: { estado: 'ELEGIBLE', borde: false } });
  control('ningún estado de la UEST cambia el resultado: anulado, archivado, suspendido y emplazado siguen elegibles',
    ['ANULADO', 'ARCHIVADO', 'SUSPENDIDO'].every(x => ev(x) === 'ELEGIBLE') && P.clasificar({ tipo_documento: 'PLANILLA_UEST', emplazado: { global: 3 }, elegibilidad: { estado: 'NO_ELEGIBLE' } }) === 'NO_ELEGIBLE');
  // La planilla: ESTADO TRAMITE que empieza con SUSPEND, sin importar mayúsculas ni tildes.
  control('la planilla: «Suspendido», «SUSPENDIDO - falta plano» y «suspendído» dan SUSPENDIDO; los demás estados, lo de siempre',
    ['Suspendido', 'SUSPENDIDO - falta plano', 'suspendído', ' Suspendida'].every(x => S.tramiteCerrado(x) === 'SUSPENDIDO') && S.tramiteCerrado('Anulado') === 'ANULADO'
      && S.tramiteCerrado('ARCHIVADO') === 'ARCHIVADO' && S.tramiteCerrado('INC-Incompleto') === null && S.tramiteCerrado('') === null);
  const f = { expediente: '0999-400002/2005', fecha_ingreso: '2012-03-14', antiguedad: 25, estado: 'SUSPENDIDO', cuenta: null };
  const rp = S.registroDePlanilla(f, { regla: 'CORTE_FIJO', fechaCorte: '2006-01-01' }, null, {});
  control('la planilla: el registro lleva el estado SUSPENDIDO y se evalúa con su estimación (elegible: 1987)', rp.derivado.tramite_cerrado === 'SUSPENDIDO'
    && P.estadoUEST(rp.derivado) === 'SUSPENDIDO' && P.clasificar(rp.derivado) === 'ELEGIBLE', P.clasificar(rp.derivado));
  // La que fija la posesión manda, antes o después de la que suspende; la que suspende después queda como estado en la UEST.
  const leida = (tipo, fecha, h) => ({ hash: h, archivo: h + '.pdf', cargado_en: '2026-11-01T10:00:00Z', derivado: { expediente: E, tipo_documento: tipo, resolucion_fecha: fecha } });
  const regs = [leida('RESOLUCION_SUSPENDE', '2010-05-04', 'a'), leida('RESOLUCION_INSCRIPCION', '2015-05-04', 'b')];
  B.marcarRepetidos(regs);
  control('con la que ordena la inscripción después, manda esa, sin estado en la UEST', !regs[1].repetido_de && regs[0].repetido_de === 'b.pdf' && P.estadoUEST(regs[1].derivado) === null);
  const regs2 = [leida('RESOLUCION_INSCRIPCION', '2010-05-04', 'c'), leida('RESOLUCION_SUSPENDE', '2015-05-04', 'e')];
  B.marcarRepetidos(regs2);
  control('con la que ordena la inscripción antes, manda igual esa, y la que suspende después es el estado en la UEST',
    !regs2[0].repetido_de && regs2[1].repetido_de === 'c.pdf' && P.estadoUEST(regs2[0].derivado) === 'SUSPENDIDO' && regs2[0].derivado.uest_res.hash === 'e', JSON.stringify(regs2[0].derivado.uest_res));
  B.marcarRepetidos(regs2.reverse());
  control('al volver a marcar, el estado no se duplica ni queda en la repetida', !regs2.find(r => r.repetido_de).derivado.uest_tipo);
  // La web (planillaEnVista de pierri_web.js, tomada del archivo): la leída que suspende no reemplaza a la estimación; va
  // con ella, que lleva el estado en la UEST. La que ordena la inscripción, sí. Un archivado de la planilla se evalúa igual.
  const w = fs.readFileSync(path.join(R, 'web', 'pierri_web.js'), 'utf8'), a = w.indexOf('  function planillaEnVista('), b = w.indexOf('\n  }\n', a) + 4;
  const planillaEnVista = new Function('window', 'ubicarPorLocalidadRapido', w.slice(a, b) + '\nreturn planillaEnVista;')({ PierriCore: P, PierriSIA: S }, () => false);
  const cfg = { regla: 'CORTE_FIJO', fechaCorte: '2006-01-01', margenBordeMeses: 12 }, ex = ['0999-400011/2005', '0999-400012/2005', '0999-400013/2005'].map(S.canonExpediente);
  const filasW = ex.map((e, k) => ({ expediente: e, fecha_ingreso: '2012-03-14', antiguedad: 25, estado: k === 2 ? 'ARCHIVADO' : 'EN TRAMITE', resolucion_numero: String(70 + k) }));
  const lw = (e, tipo, h) => ({ hash: h, archivo: h + '.pdf', fuente: 'texto', tomo: { archivo: h + '.pdf', desde: 2, hasta: 3 }, derivado: { expediente: e, tipo_documento: tipo, resolucion_numero: '99', resolucion_fecha: '2016-02-01',
    elegibilidad: tipo === 'RESOLUCION_INSCRIPCION' ? { estado: 'NO_ELEGIBLE', borde: false } : { estado: 'SIN_DATO' }, posee_desde: tipo === 'RESOLUCION_INSCRIPCION' ? '2010-01-01' : null } });
  const todosW = [lw(ex[0], 'RESOLUCION_SUSPENDE', 'w1'), lw(ex[1], 'RESOLUCION_INSCRIPCION', 'w2')];
  const vw = planillaEnVista(todosW, { filas: filasW, archivo: 'planilla_inventada.xlsx' }, cfg, null, {}, null), por = e => vw.registros.find(r => r.derivado.expediente === e);
  const e1 = por(ex[0]), e3 = por(ex[2]);
  control('la web: la que suspende va con la estimación (que sigue, elegible y con «suspendido» por esa resolución, pág. 3); la que ordena la inscripción reemplaza a la suya',
    vw.registros.length === 2 && !por(ex[1]) && todosW[0].derivado.sigue_estimada === true && !todosW[1].derivado.sigue_estimada && e1 && P.clasificar(e1.derivado) === 'ELEGIBLE'
      && P.estadoUEST(e1.derivado) === 'SUSPENDIDO' && e1.derivado.uest_res.hash === 'w1' && e1.derivado.uest_res.desde === 2 && e1.leida_aparte.tipo === 'RESOLUCION_SUSPENDE'
      && e3 && P.estadoUEST(e3.derivado) === 'ARCHIVADO' && P.clasificar(e3.derivado) === 'ELEGIBLE' && vw.resumen.con_lectura === 1, JSON.stringify(vw.registros.map(r => [r.derivado.expediente, P.clasificar(r.derivado), P.estadoUEST(r.derivado)])));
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

/** La cuenta aparte, sin el Tablero: el resultado de cada expediente (lo que no fija la posesión, sin fecha) y su estado en la UEST. */
function cuentaAparte(regs) {
  const o = { ELEGIBLE: 0, NO_ELEGIBLE: 0, SIN_DATO: 0, uest: {}, suspElegibles: 0 };
  for (const r of regs) {
    const c = P.clasificar(r.derivado), g = c === 'NO_APLICA' ? 'SIN_DATO' : c.startsWith('ELEGIBLE') ? 'ELEGIBLE' : c.startsWith('NO_ELEGIBLE') ? 'NO_ELEGIBLE' : 'SIN_DATO';
    o[g]++; const e = P.estadoUEST(r.derivado); if (e) { o.uest[e] = (o.uest[e] || 0) + 1; if (e === 'SUSPENDIDO' && g === 'ELEGIBLE') o.suspElegibles++; }
  }
  return o;
}
async function recorrido(nav, { rol, ancho, oscuro, conPlanilla }) {
  const et = `${conPlanilla ? 'con planilla' : 'sin planilla'} · ${rol} · ${ancho}${oscuro ? ' · oscuro' : ''}`;
  const regs = registros(conPlanilla), D = datos(regs), A = cuentaAparte(regs);
  const nSusp = conPlanilla ? 5 : 3, nCerr = conPlanilla ? 3 : 0, total = regs.length;
  let pg = await abrir(nav, { rol, D, ancho, oscuro });
  // ── El Resumen: todos en las tres tarjetas; el estado en la UEST, aparte y como contexto ──
  const r = await pg.evaluate(() => { const q = s => document.querySelector(s), num = t => Number(String(t || '').replace(/\D/g, ''));
    const tarj = k => { const a = q(`#protagonista [data-lista="${k}"]`); return a ? { n: num(a.querySelector('.rs-n').textContent), pct: a.querySelector('.rs-pct').textContent, t: a.title } : null; };
    return { aviso: document.getElementById('avisoCorte').textContent, E: tarj('ELEGIBLE'), N: tarj('NO_ELEGIBLE'), S: tarj('SIN_DATO'),
      uestTxt: (q('#rsUEST') || {}).innerText || '', noCuentan: !!q('#rsNoCuentan'),
      uest: [...document.querySelectorAll('#rsUEST .rs-nc-f')].map(f => ({ n: num(f.querySelector('b').textContent), t: f.querySelector('.rs-nc-t').textContent, lista: f.dataset.lista, ico: (f.querySelector('use') || { getAttribute: () => '' }).getAttribute('href') })) }; });
  const esperado = `${total} expedientes · 13 resoluciones leídas · corte: posesión anterior al 01/01/2006`;
  control(`${et}: el encabezado dice todos los expedientes, sin «no se cuentan»`, r.aviso === esperado, r.aviso);
  control(`${et}: las tres tarjetas suman todos los expedientes (ningún estado de la UEST saca a nadie), con la cuenta aparte`,
    r.E && r.N && r.S && r.E.n === A.ELEGIBLE && r.N.n === A.NO_ELEGIBLE && r.S.n === A.SIN_DATO && r.E.n + r.N.n + r.S.n === total, `${r.E && r.E.n}/${r.N && r.N.n}/${r.S && r.S.n} · aparte ${A.ELEGIBLE}/${A.NO_ELEGIBLE}/${A.SIN_DATO} · ${total}`);
  control(`${et}: la base del porcentaje son todos los expedientes, y el cartel lo dice`, r.E && r.E.pct === `${Math.round(A.ELEGIBLE / total * 100)} % de ${total} expedientes`
    && [r.E, r.N, r.S].every(x => /La base del porcentaje: todos los expedientes \(elegibles, no elegibles y sin fecha\), también los que tienen un estado en la UEST/.test(x.t)), r.E && [r.E.pct, r.E.t].join(' | '));
  const uSusp = r.uest.find(f => f.lista === 'TRAM:SUSPENDIDO');
  control(`${et}: «Estado en la UEST» (no «No se cuentan»), como contexto, con los suspendidos y su ícono, que abren el filtro`, !r.noCuentan && /^Estado en la UEST/.test(r.uestTxt) && /Contexto/.test(r.uestTxt)
    && !!uSusp && uSusp.n === nSusp && uSusp.t === 'Suspendidos' && uSusp.ico === '#ic-suspendido', JSON.stringify(r.uest));
  if (conPlanilla) control(`${et}: «Estado en la UEST» trae los anulados y los archivados por separado`, (r.uest.find(f => f.lista === 'TRAM:ANULADO') || {}).n === 2 && (r.uest.find(f => f.lista === 'TRAM:ARCHIVADO') || {}).n === 1, JSON.stringify(r.uest));
  await pg.click('#rsUEST a.rs-nc-f[data-lista="TRAM:SUSPENDIDO"]'); await pg.waitForTimeout(500);
  const ns = await pg.evaluate(() => [location.hash, document.getElementById('fTram').value]);
  control(`${et}: tocar Suspendidos abre Expedientes con «Trámite en la UEST: Suspendido»`, /^#expedientes\?.*tram=SUSPENDIDO/.test(ns[0]) && ns[1] === 'SUSPENDIDO' && await totalLista(pg) === nSusp, ns.join(' · '));
  await pg.evaluate(() => document.getElementById('fLimpiar').click()); await pg.waitForTimeout(300);
  await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(400);
  // ── Expedientes: el filtro «Trámite en la UEST» ──
  await pg.evaluate(() => { location.hash = '#expedientes'; }); await pg.waitForTimeout(500);
  const visible = await pg.evaluate(() => { const g = document.getElementById('fTram').closest('.grupo'); return !g.classList.contains('oculto') && g.querySelector('label').textContent; });
  control(`${et}: el filtro «Trámite en la UEST» está, porque hay suspendidos`, visible === 'Trámite en la UEST', String(visible));
  await elegirTramite(pg, 'SUSPENDIDO'); await pg.waitForTimeout(500);
  const f1 = await filas(pg), n1 = await totalLista(pg);
  const uestLineas = await pg.evaluate(() => [...document.querySelectorAll('#filas tr.fila')].map(tr => { const u = tr.querySelector('.fila-uest'), t = tr.querySelector('td.res .tag');
    return { u: u ? u.textContent : '', titulo: u ? u.title : '', tag: t ? t.textContent : '', rojo: u ? getComputedStyle(u).color : '' }; }));
  const etiq = await pg.evaluate(() => document.getElementById('etiquetasF').textContent);
  control(`${et}: «Trámite en la UEST: Suspendido» trae los ${nSusp}, con su resultado y, debajo, «En la UEST: suspendido» con la fuente en el cartel (nunca «no se cuenta»)`,
    n1 === nSusp && f1.length === nSusp && uestLineas.every(x => x.u === 'En la UEST: suspendido' && /Fuente: (planilla SIA|resolución)/.test(x.titulo) && /^(Elegible|No elegible|Sin fecha)/.test(x.tag))
      && f1.every(t => !/no se cuenta|No ordena|No aplica|Trámite suspendido/.test(t)), `${n1} · ${JSON.stringify(uestLineas.slice(0, 2))}`);
  if (rol === 'admin' && ancho > 700 && !oscuro) {
    // El Excel y el .kml suman «Estado en la UEST», con su fuente.
    const [baja] = await Promise.all([pg.waitForEvent('download'), pg.click('#expCsv')]);
    const csv = fs.readFileSync(await baja.path(), 'utf8').replace(/^\ufeff/, '').split('\r\n').filter(Boolean), cab = csv[0].split(';'), iu = cab.indexOf('Estado en la UEST'), ir = cab.indexOf('Resultado');
    const vals = csv.slice(1).map(l => l.split(';'));
    control(`${et}: el Excel suma la columna «Estado en la UEST», con su fuente, al lado del resultado de siempre`, iu === ir + 1 && vals.length === nSusp
      && vals.every(c => /^Suspendido \((planilla SIA|resolución)/.test(c[iu]) && /^(Elegible|No elegible|Sin fecha)/.test(c[ir])), `${cab.slice(0, 5).join(';')} · ${vals.map(c => c[iu] + ' / ' + c[ir]).slice(0, 3).join(' | ')}`);
    await pg.evaluate(() => { location.hash = '#mapa' + location.hash.slice(location.hash.indexOf('?')); }); await pg.waitForTimeout(700);
    const [bk] = await Promise.all([pg.waitForEvent('download'), pg.evaluate(() => document.getElementById('expKml').click())]);
    const kml = fs.readFileSync(await bk.path(), 'utf8');
    control(`${et}: el .kml dice el estado en la UEST de cada uno, con su fuente`, (kml.match(/Estado en la UEST: suspendido \((planilla SIA|resolución)/g) || []).length === nSusp, (kml.match(/<description>[^<]{0,200}/) || [''])[0]);
    await pg.evaluate(() => { location.hash = '#expedientes' + location.hash.slice(location.hash.indexOf('?')); }); await pg.waitForTimeout(500);
  }
  control(`${et}: el filtro puesto se ve como etiqueta y va en la dirección`, /En la UEST: suspendido/.test(etiq) && /[?&]tram=SUSPENDIDO/.test(await pg.evaluate(() => location.hash)), etiq);
  // El estado no es un paso: no hay «Anulado o archivado» en Próximo paso.
  control(`${et}: el paso «Anulado o archivado» ya no existe`, await pg.evaluate(() => !document.querySelector('[data-f="PASO_CERRADO"]') && !window.PierriPasos.PASOS.includes('CERRADO')));
  if (conPlanilla) {
    control(`${et}: los suspendidos por la planilla cuentan en Elegibles: con Resultado «Elegibles» quedan ${A.suspElegibles}`,
      await pg.evaluate(() => { document.querySelector('#filtros .chips-res .chip[data-f="ELEGIBLE"]').click(); return true; }) && (await pg.waitForTimeout(300), (await totalLista(pg)) === A.suspElegibles));
    await pg.evaluate(() => document.querySelector('#filtros .chips-res .chip[data-f="ELEGIBLE"]').click()); await pg.waitForTimeout(200);
    // El paso de un suspendido por la planilla es el de su certeza: conseguir el PDF de su resolución.
    // (El próximo paso ya no está en la lista: se lee en «Lo que sigue» de la ficha de cada uno.)
    const pasos = [];
    for (let i = 0, n = await pg.$$eval('#filas tr.fila', x => x.length); i < n; i++) {
      await pg.click(`#filas tr.fila >> nth=${i}`); await pg.waitForTimeout(250);
      pasos.push(await pg.evaluate(() => { const e = document.querySelector('#filas tr.det .lo-que-sigue b'); return e ? e.textContent.trim() : ''; }));
      await pg.click(`#filas tr.fila >> nth=${i}`); await pg.waitForTimeout(250);
    }
    control(`${et}: el paso de los estimados suspendidos es el de su certeza («Conseguir el PDF», en «Lo que sigue» de la ficha); el de las leídas que suspenden, «Sin pendientes»`,
      pasos.filter(x => /conseguir el PDF|Falta el PDF/.test(x)).length === 2 && pasos.filter(x => /Sin pendientes/.test(x)).length === 3, pasos.join(' | '));
    await elegirTramite(pg, 'ANULADO'); await pg.waitForTimeout(400);
    const nA = await totalLista(pg);
    await elegirTramite(pg, 'ARCHIVADO'); await pg.waitForTimeout(400);
    control(`${et}: «Anulado» trae los 2 y «Archivado» el 1, sin los suspendidos`, nA === 2 && (await totalLista(pg)) === 1);
  }
  // La ficha de una leída que suspende: sin fecha (no fija la posesión), y el renglón «Trámite en la UEST» con su fuente.
  await elegirTramite(pg, 'SUSPENDIDO'); await pg.waitForTimeout(300);
  const e = SUSP_LEIDAS(conPlanilla)[0];
  await pg.fill('#buscar', e); await pg.waitForTimeout(450);
  await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(300);
  const fi = await pg.evaluate(() => { const d = document.querySelector('#filas tr.det'); if(!d) return null;
    const q = s => (d.querySelector(s) || {}).textContent || '';
    const dt = [...d.querySelectorAll('dl.ficha-datos dt')].find(x => x.textContent.trim() === 'Trámite en la UEST'), dd = dt && dt.nextElementSibling;
    return { txt: d.textContent.replace(/\s+/g, ' '), res: q('.res-caja .rc-res'), i: q('.res-caja .fi-i-t'), fecha: q('.res-caja .fm-nota'), sigue: q('.lo-que-sigue'),
      uest: dd ? dd.querySelector('button.df').textContent : null, fuente: dd ? dd.querySelector('.df-ic').getAttribute('aria-label') : null }; });
  control(`${et}: la ficha de la que suspende: «Sin fecha» (no fija la posesión), «Trámite en la UEST: suspendido» con la resolución como fuente`,
    fi && fi.res === 'Sin fecha' && fi.i === 'solo la antigüedad de la posesión' && /no fija la posesión \(suspende el trámite\)/.test(fi.fecha) && fi.uest === 'suspendido' && /^Fuente: resolución/.test(fi.fuente)
      && /Sin pendientes/.test(fi.sigue) && !/no se cuenta|No ordena la inscripción/.test(fi.txt), fi ? JSON.stringify(fi).slice(0, 500) : 'sin ficha');
  if (conPlanilla) {
    // La ficha de un suspendido por la planilla: el resultado estimado y el estado con la planilla como fuente.
    await pg.fill('#buscar', exp(24)); await pg.waitForTimeout(450);
    await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(300);
    const fp = await pg.evaluate(() => { const d = document.querySelector('#filas tr.det'); if(!d) return null;
      const dt = [...d.querySelectorAll('dl.ficha-datos dt')].find(x => x.textContent.trim() === 'Trámite en la UEST'), dd = dt && dt.nextElementSibling;
      return { res: (d.querySelector('.res-caja .rc-res') || {}).textContent, uest: dd ? dd.querySelector('button.df').textContent : null, fuente: dd ? dd.querySelector('.df-ic').getAttribute('aria-label') : null }; });
    control(`${et}: la ficha de un suspendido por la planilla: «No elegible» estimado, y el estado con la planilla como fuente`,
      fp && fp.res === 'No elegible' && fp.uest === 'suspendido' && /^Fuente: planilla SIA: estado del trámite: SUSPENDIDO/.test(fp.fuente), JSON.stringify(fp));
  }
  // La dirección trae el filtro de vuelta (un enlace pasado, o recargar); el de antes, «anulado o archivado», también.
  await pg.context().close();
  pg = await abrir(nav, { rol, D, ancho, oscuro, hash: '#expedientes?tram=SUSPENDIDO' });
  control(`${et}: con #expedientes?tram=SUSPENDIDO, la lista abre con el filtro`, (await totalLista(pg)) === nSusp && (await pg.evaluate(() => document.getElementById('fTram').value)) === 'SUSPENDIDO');
  control(`${et}: no se corre de costado`, (await corrido(pg)) <= 0);
  control(`${et}: sin errores de JavaScript`, !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
  await pg.context().close();
  if (conPlanilla && ancho > 700) {
    pg = await abrir(nav, { rol, D, ancho, oscuro, hash: '#expedientes?tram=ANULADO_ARCHIVADO' });
    control(`${et}: un enlace de antes, tram=ANULADO_ARCHIVADO, trae los ${nCerr} juntos`, (await totalLista(pg)) === nCerr && (await pg.evaluate(() => document.getElementById('fTram').value)) === 'ANULADO_ARCHIVADO');
    await pg.context().close();
  }
}
/** Sin ningún suspendido ni anulado: el filtro «Trámite en la UEST» y la tarjeta «Estado en la UEST» no aparecen. */
async function sinSuspendidos(nav) {
  const regs = registros(false).filter(r => r.derivado.tipo_documento !== 'RESOLUCION_SUSPENDE');
  const pg = await abrir(nav, { rol: 'admin', D: datos(regs), ancho: 1360, oscuro: false, hash: '#expedientes' });
  const x = await pg.evaluate(() => ({ oculto: document.getElementById('fTram').closest('.grupo').classList.contains('oculto'), aviso: document.getElementById('avisoCorte').textContent,
    uest: document.getElementById('rsUEST').classList.contains('oculto') }));
  control('sin suspendidos: el filtro «Trámite en la UEST» y «Estado en la UEST» no aparecen, y el encabezado no los nombra', x.oculto && x.uest && !/suspendid|anulad/.test(x.aviso), x.aviso);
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
