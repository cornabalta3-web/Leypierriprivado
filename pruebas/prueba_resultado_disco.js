#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba del resultado que da la resolución leída del disco de SIPO
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_resultado_disco.js — desde el 17/12/2026 (pedido de Balta) la resolución que el disco de SIPO leyó entera
 * por texto, que fija la posesión y tiene la fecha guardada, da el resultado del expediente en lugar de la estimación de
 * la planilla: leído, sin controlar, con su fuente «disco de SIPO, resolución, pág. N». Todo inventado: los expedientes
 * de pruebas/generar_expedientes.js (los casos fijos) y una planilla armada para que unos coincidan y otros cambien de lado.
 *
 * Qué controla:
 *   - en Node: resultadosLeidos (pierri_disco.js) toma la misma resolución que el punto 16, con su fecha y su página en el
 *     expediente entero (también partido en dos archivos), y deja afuera la que suspende y la mirada sin la fecha guardada;
 *     registroDelDisco (pierri_sia.js); planillaEnVista (pierri_web.js, tomada del archivo): la cargada como PDF manda
 *     sobre la del disco, la del disco sobre la estimación (que queda en planilla_estimaba), la que suspende no da el
 *     resultado y queda como estado en la UEST, y el control a mano vale mientras el disco diga la misma fecha;
 *   - en Chromium, con el sitio de armar_web.js y un GitHub falso: después del diagnóstico, la computadora del disco
 *     publica datos/disco_resultados.enc (cifrado: ni un expediente ni un nombre a la vista) y el panel lo dice en una
 *     línea (cuántos pasaron de estimado a leído y cuántos cambiaron de lado del corte, contra una cuenta aparte); el
 *     Resumen, contra la cuenta aparte; cada expediente con su fecha y su página; la que desestima sigue estimada;
 *   - la ficha: «leído en el disco, sin controlar», la Resolución «leída en el disco de SIPO», la fuente de la fecha,
 *     «Lo que sigue: controlarla contra la página del disco» con «Ver la página N del disco» (la dibuja); Requisitos: la
 *     antigüedad con su fuente y su página; controlarla a mano la deja controlada (también al recargar);
 *   - el Excel y el KML dicen que es del disco y «sin controlar»;
 *   - la resolución cargada después (la copia del kit) manda sobre la del disco;
 *   - al recargar, lo mismo; Consulta (otra computadora, sin el disco) ve exactamente las mismas cifras y la misma fuente,
 *     sin «Ver la página»; otra computadora de administración sin el disco, también, y no vuelve a publicar;
 *   - claro y oscuro, 1360 y 390 px, sin salirse de la pantalla y sin errores de JavaScript.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_resultado_disco.js [--sitio <carpeta>] [--capturas <carpeta>] [--ver]
 * Necesita Playwright con su Chromium, instalado aparte (ver pruebas/prueba_panel_disco.js). Termina con 0 si pasan todos
 * los controles, con 1 si alguno falla, con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const XLSX = require('xlsx');
const P = require('../pierri_core.js');
const D = require('../pierri_disco.js');
const S = require('../pierri_sia.js');
const B = require('../pierri_base.js');
const G8 = require('./generar_expedientes.js');
const { githubFalso, ganchos, cargarPlaywright, listarLocal } = require('./prueba_panel_disco.js');

const R = path.resolve(__dirname, '..');
const USUARIO = 'admin', CLAVE = 'clave-de-prueba-1';
const GEN = { semilla: 1, primero: 2504 };
// Los casos cuya resolución se lee entera por texto, con la fecha (como en prueba_planilla_disco.js).
const LEIDOS = ['RES_FINAL', 'RES_MEDIO', 'CEDULA', 'SOLO_RES_OCR', 'CON_TRAMITE', 'RES_TRES_PAGINAS', 'RES_DORSO', 'PARTIDO', 'RES_CORTA', 'RES_CORTA_SIN_DJ'];
const ANTIGUEDAD = { RES_FINAL: 25, RES_MEDIO: 30, CEDULA: 21, SOLO_RES_OCR: 4, CON_TRAMITE: 10, RES_TRES_PAGINAS: 22, RES_DORSO: 3, PARTIDO: 2, RES_CORTA: 5, RES_CORTA_SIN_DJ: 15 };
const CORTE = '2006-01-01';
const CFG = { regla: 'CORTE_FIJO', fechaCorte: CORTE, margenBordeMeses: 12 };

const resultados = [];
function control(nombre, ok, detalle) {
  resultados.push({ nombre, ok: !!ok, detalle });
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${detalle ? ' — ' + detalle : ''}`);
  return !!ok;
}
function opciones() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) { const c = a[k].replace(/^--/, ''); if (['sitio', 'capturas'].includes(c)) o[c] = path.resolve(a[++k]); else o[c] = true; }
  return o;
}
const restar = (dma, n) => { const [d, m, a] = dma.split('/'); return `${Number(a) - n}-${m}-${d}`; };

// ───────────────────────────── En Node ─────────────────────────────
function enNode() {
  const res = (o) => Object.assign({ lectura: 'completa', tipo: 'INSCRIPCION', con_fecha: true, ordena: true, desde: 3, hasta: 4 }, o);
  const regs = [
    { ruta: 'E/0535-000001-2005', estado: 'ok', expediente: '0535-000001/2005', paginas: 10, v: D.VERSION_REGLAS, resolucion: res({ posesion: { fecha_inicio_declarada: '1995-03-10', pagina: 4 } }) },
    // Partido en dos archivos: la resolución en el segundo, la página se cuenta en el expediente entero.
    { ruta: 'E/0535-000002-2005_1.pdf', estado: 'ok', expediente: '0535-000002/2005', paginas: 7, v: D.VERSION_REGLAS },
    { ruta: 'E/0535-000002-2005_2.pdf', estado: 'ok', expediente: '0535-000002/2005', paginas: 5, v: D.VERSION_REGLAS, resolucion: res({ desde: 1, hasta: 2, posesion: { fecha_referencia: '2012-05-01', antiguedad_anios: 20, pagina: 2 } }) },
    // La que suspende: con la fecha leída, igual no da el resultado.
    { ruta: 'E/0535-000003-2005', estado: 'ok', expediente: '0535-000003/2005', paginas: 9, v: D.VERSION_REGLAS, resolucion: res({ tipo: 'SUSPENDE', ordena: false, posesion: { fecha_inicio_declarada: '1990-01-01', pagina: 3 } }) },
    // Mirada antes de guardar la fecha (disco-5): no entra (el punto 16 la cuenta en «sin guardar»).
    { ruta: 'E/0535-000004-2005', estado: 'ok', expediente: '0535-000004/2005', paginas: 9, v: 'disco-5', resolucion: res({}) },
  ];
  const l = D.resultadosLeidos(regs, P), por = e => l.find(x => x.expediente === e);
  const a = por('0535-000001/2005'), b = por('0535-000002/2005');
  control('resultadosLeidos: la fecha y la página de la resolución (en el expediente entero, también partido); afuera la que suspende y la mirada sin la fecha',
    l.length === 2 && a && a.fecha === '1995-03-10' && a.precision === 'fecha' && a.global === 4 && a.desde === 3 && a.hasta === 4 && a.tipo === 'INSCRIPCION'
      && b && b.fecha === '1992-05-01' && b.origen === 'antiguedad_y_referencia' && b.global === 9 && b.desde === 8 && b.ruta === 'E/0535-000002-2005_2.pdf' && b.pagina === 2
      && D.posesionesLeidas(regs).lecturas.length === 2, JSON.stringify(l.map(x => [x.expediente, x.fecha, x.global])));
  const f = { expediente: S.canonExpediente('0999-500001/2010'), fecha_ingreso: '2012-03-01', antiguedad: 3, estado: 'EN TRAMITE', iniciador: 'PERSONA INVENTADA', dni: '99000001', localidad: 'COSQUIN', resolucion_numero: '77' };
  const rd = S.registroDelDisco(f, { f: '1990-06-01', p: 'anio', o: 'fecha_inicio_declarada', t: 'INSCRIPCION', g: 12, d: 11, h: 12, v: 'disco-8' }, CFG, null, {});
  control('registroDelDisco: fuente disco, el tipo y la fecha de la resolución, con lo demás de la planilla; la que suspende o una fecha mala, nada',
    rd && rd.fuente === 'disco' && rd.hash === 'disco:' + f.expediente && rd.derivado.tipo_documento === 'RESOLUCION_INSCRIPCION' && rd.derivado.posee_desde === '1990-06-01'
      && rd.derivado.posee_desde_precision === 'anio' && P.clasificar(rd.derivado) === 'ELEGIBLE' && rd.derivado.dni_principal === '99000001' && rd.derivado.resolucion_numero === '77'
      && rd.disco.global === 12 && rd.en_planilla.fecha_ingreso === '2012-03-01' && !rd.planilla
      && S.registroDelDisco(f, { f: '1990-06-01', t: 'SUSPENDE' }, CFG, null, {}) === null && S.registroDelDisco(f, { f: '1990' }, CFG, null, {}) === null, rd && JSON.stringify(rd.disco));
  // Las fechas imposibles (A02): antes de 1900 o futura, nada (queda la estimación); posterior al ingreso o a la resolución, con dudas.
  const fr = Object.assign({}, f, { resolucion_fecha: '2013-05-10' }), dd = (x, ff) => S.registroDelDisco(ff || fr, { f: x, p: 'fecha', o: 'fecha_inicio_declarada', t: 'INSCRIPCION' }, CFG, null, {});
  const ing = dd('2012-06-01'), resu = dd('2014-01-01'), bien = dd('1990-06-01');
  control('registroDelDisco: el año 1083 o una fecha futura no dan el resultado; posterior al ingreso o a la resolución de la planilla, con dudas',
    dd('1083-07-18') === null && dd((new Date().getUTCFullYear() + 1) + '-01-01') === null
      && ing && ing.derivado.revisar && ing.derivado.motivos_revision.length === 1 && /posesion_vs_ingreso/.test(ing.derivado.motivos_revision[0])
      && resu && resu.derivado.revisar && resu.derivado.motivos_revision.some(m => /posesion_vs_resolucion/.test(m))
      && bien && !bien.derivado.revisar && bien.derivado.motivos_revision.length === 0, JSON.stringify([ing && ing.derivado.motivos_revision, resu && resu.derivado.motivos_revision]));
  const conR = S.registroDelDisco(f, { f: '1990-06-01', p: 'fecha', o: 'antiguedad_y_referencia', t: 'INSCRIPCION', r: 1 }, CFG, null, {});
  control('registroDelDisco: la antigüedad contada a una fecha posterior a la resolución (disco-9, r: 1), con dudas y con el resultado leído',
    conR && conR.derivado.revisar && conR.derivado.motivos_revision.some(m => /^fecha_referencia_vs_resolucion:/.test(m)) && P.clasificar(conR.derivado) === 'ELEGIBLE');
  // planillaEnVista, tomada de pierri_web.js.
  const w = fs.readFileSync(path.join(R, 'web', 'pierri_web.js'), 'utf8'), i = w.indexOf('  function planillaEnVista('), j = w.indexOf('\n  }\n', i) + 4;
  const planillaEnVista = new Function('window', 'ubicarPorLocalidadRapido', w.slice(i, j) + '\nreturn planillaEnVista;')({ PierriCore: P, PierriSIA: S, PierriBase: B }, () => false);
  const ex = [1, 2, 3, 4, 5, 6].map(n => S.canonExpediente(`0999-50001${n}/2010`));
  const filas = ex.map(e => ({ expediente: e, fecha_ingreso: '2012-03-01', antiguedad: 3, estado: 'EN TRAMITE', resolucion_numero: '70' }));   // estima 2009: no elegible
  const pub = { en: '2026-12-17T10:00:00Z', exp: {} };
  for (const e of ex) pub.exp[e] = { f: '1991-04-02', p: 'fecha', o: 'fecha_inicio_declarada', t: 'INSCRIPCION', g: 7, d: 6, h: 7, v: 'disco-8' };
  pub.exp[ex[2]].t = 'SUSPENDE';
  const lw = (e, tipo, h, pd) => ({ hash: h, archivo: h + '.pdf', fuente: 'texto', tomo: { archivo: h + '.pdf', desde: 2, hasta: 3 }, derivado: { expediente: e, tipo_documento: tipo, resolucion_numero: '99', resolucion_fecha: '2016-02-01',
    elegibilidad: pd ? P.evaluarElegibilidad(P.parseFecha(pd), CFG) : { estado: 'SIN_DATO' }, posee_desde: pd || null } });
  const todos = [lw(ex[0], 'RESOLUCION_INSCRIPCION', 'w1', '2010-01-01'), lw(ex[3], 'RESOLUCION_SUSPENDE', 'w4', null)];
  const revs = { ['disco:' + ex[4]]: { revisado: true, base: '1991-04-02', en: '2026-12-17T11:00:00Z' }, ['disco:' + ex[5]]: { revisado: true, base: '1980-01-01', en: '2026-12-17T11:00:00Z' } };
  const v = planillaEnVista(todos, { filas, archivo: 'planilla_inventada.xlsx' }, CFG, null, {}, null, pub, revs), reg = e => v.registros.find(r => r.derivado.expediente === e);
  const r2 = reg(ex[1]), r3 = reg(ex[2]), r4 = reg(ex[3]), r5 = reg(ex[4]), r6 = reg(ex[5]);
  control('planillaEnVista: la cargada manda sobre la del disco; la del disco sobre la estimación (que queda en planilla_estimaba); la que suspende, no',
    !reg(ex[0]) && r2 && r2.fuente === 'disco' && P.clasificar(r2.derivado) === 'ELEGIBLE' && r2.planilla_estimaba && r2.planilla_estimaba.posee_desde === '2009-03-01' && r2.planilla_estimaba.coincide === false
      && r3 && r3.fuente === 'planilla' && v.resumen.con_disco === 4 && v.resumen.con_lectura === 5 && v.resumen.estimadas === 1 && v.disco.length === 4
      && v.resumen.validacion.comparadas === 5, JSON.stringify(v.registros.map(r => [r.derivado.expediente.slice(-7), r.fuente, P.clasificar(r.derivado)])) + ' ' + JSON.stringify(v.resumen.validacion));
  control('planillaEnVista: la cargada que suspende va con la del disco (que da el resultado y lleva el estado en la UEST)',
    r4 && r4.fuente === 'disco' && P.clasificar(r4.derivado) === 'ELEGIBLE' && P.estadoUEST(r4.derivado) === 'SUSPENDIDO' && todos[1].derivado.sigue_estimada === true && r4.leida_aparte && r4.leida_aparte.hash === 'w4');
  control('planillaEnVista: el control a mano vale mientras el disco diga la misma fecha', r5 && r5.derivado.revision && r5.derivado.revision.revisado && r6 && !r6.derivado.revision);
}

/** La cuenta aparte: de cada expediente de la planilla, el resultado con la resolución del disco o con la estimación. */
function esperado(man, cargada) {
  const out = { exps: [], disco: new Map(), elegibles: 0, noElegibles: 0, leidos: 0, estimados: 0, declarados: 0, cambian: 0, desestima: null };
  for (const e of new Set(man.archivos.map(a => a.expediente).filter(Boolean))) {
    const a = man.archivos.find(x => x.expediente === e && LEIDOS.includes(x.caso) && x.posesion) || man.archivos.find(x => x.expediente === e);
    const est = restar('01/03/2012', ANTIGUEDAD[a.caso] || 10);
    let f = est;
    if (cargada && cargada.expediente === e) { f = cargada.posee_desde; out.leidos++; }
    else if (LEIDOS.includes(a.caso) && a.posesion) { f = restar(a.posesion.al, a.posesion.anios); out.disco.set(e, { caso: a.caso, fecha: f, estimaba: est }); out.leidos++; if ((f < CORTE) !== (est < CORTE)) out.cambian++; }
    else {
      // Sin resolución leída, la declaración jurada leída por texto (21/12/2026) da la fecha declarada en lugar de la estimación.
      const dj = man.archivos.filter(x => x.expediente === e).find(x => x.ddjj && x.ddjj.con_texto);
      if (dj) { f = dj.ddjj_declara; out.declarados++; } else out.estimados++;
    }
    if (a.caso === 'DESESTIMA') out.desestima = e;
    out.exps.push(e);
    if (f < CORTE) out.elegibles++; else out.noElegibles++;
  }
  return out;
}

async function main() {
  const o = opciones();
  enNode();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: ver el comentario de arriba de pruebas/prueba_panel_disco.js.'); return 2; }
  const temporales = [];
  const tmp = n => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-rdisco-' + n + '-')); temporales.push(d); return d; };
  const t0 = Date.now();
  try {
    const dirGen = path.join(tmp('pdf'), 'fijos');
    const man = await G8.generar(Object.assign({ salida: dirGen }, GEN));
    const locales = listarLocal(dirGen, '', []);
    const E = esperado(man);
    control('la cuenta aparte: hay leídos en el disco que coinciden con la planilla y otros que cambian de lado, y uno que desestima',
      E.disco.size === LEIDOS.length && E.cambian > 0 && E.cambian < E.disco.size && !!E.desestima, JSON.stringify({ disco: E.disco.size, cambian: E.cambian, eleg: E.elegibles }));
    let sitio = o.sitio;
    if (!sitio) { sitio = path.join(tmp('sitio'), 'sitio'); execFileSync(process.execPath, [path.join(R, 'armar_web.js'), '--salida', sitio], { cwd: R, stdio: 'pipe' }); }
    const { owner: OWNER, repo: REPO } = JSON.parse((fs.readFileSync(path.join(sitio, 'index.html'), 'utf8').match(/window\.PIERRI_WEB_REPO = (\{[^<]*?\});/) || [])[1]);
    const BASE = `https://${OWNER}.github.io/${REPO}/`;
    const G = githubFalso(OWNER, REPO);
    const filas = [['NRO EXP SUAC', 'FECHA INGRESO', 'ANTIGUEDAD', 'ESTADO TRAMITE', 'INICIADOR', 'LOCALIDAD', 'DEPARTAMENTO']];
    for (const e of E.exps) {
      const a = man.archivos.find(x => x.expediente === e && LEIDOS.includes(x.caso) && x.posesion) || man.archivos.find(x => x.expediente === e);
      filas.push([e, '01/03/2012', ANTIGUEDAD[a.caso] || 10, 'EN TRAMITE', 'PRUEBA INVENTADO', 'COSQUIN', 'PUNILLA']);
    }
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'SIA');
    const rutaSia = path.join(tmp('xlsx'), 'planilla_inventada.xlsx');
    fs.writeFileSync(rutaSia, XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }));
    console.log(`Prueba del resultado del disco: ${man.archivos.length} archivos inventados, ${E.exps.length} expedientes en la planilla · ${BASE}`);

    const nav = await pw.chromium.launch({ headless: !o.ver });
    const red = [], errores = [];
    const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
    async function contexto(oscuro, ancho) {
      const ctx = await nav.newContext({ viewport: { width: ancho || 1360, height: 950 }, colorScheme: oscuro ? 'dark' : 'light', acceptDownloads: true });
      ctx.on('request', q => { if (/^https?:/.test(q.url())) red.push(new URL(q.url()).host); });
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
      return ctx;
    }
    const vigilar = (pg, quien) => {
      pg.on('pageerror', e => errores.push(`${quien}, página: ${e.message}`));
      pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_ABORTED/.test(m.text())) errores.push(`${quien}, consola: ${m.text()}`); });
      pg.on('worker', w => w.on('console', m => { if (m.type() === 'error') errores.push(`${quien}, proceso: ${m.text()}`); }));
      pg.on('dialog', d => d.accept());
    };
    const esperar = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 180000, polling: 100 });
    async function ingresar(pg, usuario, clave) {
      await pg.goto(BASE + 'index.html' + (pg.__hash || ''));
      await pg.waitForSelector('#ingForm:not(.oculto), #pieUsuario:not(.oculto)', { timeout: 60000 });
      if (await pg.$('#ingForm:not(.oculto)')) {
        await pg.fill('#ingUsuario', usuario); await pg.fill('#ingClave', clave);
        if (await pg.$('#ingRecordar')) await pg.setChecked('#ingRecordar', false);
        await pg.click('#btnIngresar');
      }
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
      await esperar(pg, () => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo'));
    }
    async function captura(pg, nombre) {
      if (!o.capturas) return;
      fs.mkdirSync(o.capturas, { recursive: true });
      await pg.screenshot({ path: path.join(o.capturas, nombre + '.png'), fullPage: false });
    }
    /** Lo que da la web de cada expediente: la fuente, la fecha, la certeza, el paso, la página y lo que estimaba la planilla. */
    const porExpediente = pg => pg.evaluate(async () => {
      const d = await window.PIERRI_WEB.api('/api/datos'), Pp = window.PierriPasos, o = {};
      for (const r of d.registros || []) { if (!r.derivado || r.repetido_de || r.derivado.sigue_estimada) continue;
        o[r.derivado.expediente] = { fuente: r.fuente, posee: r.derivado.posee_desde, cert: Pp.certeza(r), paso: Pp.proximoPaso(r), g: r.disco ? r.disco.global : null, estimaba: r.planilla_estimaba ? r.planilla_estimaba.posee_desde : null,
          rev: !!(r.derivado.revision && r.derivado.revision.revisado) }; }
      return o;
    });
    /** Las tres tarjetas del Resumen: la cifra y la leyenda de cada una. */
    const resumen = pg => pg.evaluate(async () => {
      location.hash = '#resumen'; await new Promise(r => setTimeout(r, 400));
      return [...document.querySelectorAll('#protagonista a.rs-cifra')].map(a => ({ k: a.dataset.lista, n: a.querySelector('.rs-n').textContent.trim(), ley: ((a.querySelector('.rs-firme') || {}).textContent || '').replace(/\s+/g, ' ').trim() }));
    });
    const cifra = (T, k) => { const t = T.find(x => x.k === k); return t ? Number(t.n.replace(/\./g, '')) : null; };
    /** Abre la ficha de un expediente desde Expedientes, buscándolo. */
    async function abrirFicha(pg, e) {
      await pg.evaluate(() => { location.hash = '#expedientes'; });
      await esperar(pg, () => document.querySelectorAll('#filas tr.fila').length > 0, null, 30000);
      await pg.fill('#buscar', e); await pg.waitForTimeout(500);
      await pg.click('#filas tr.fila >> nth=0');
      await pg.waitForSelector('#filas tr.det', { timeout: 30000 });
    }
    const ficha = pg => pg.evaluate(() => {
      const det = document.querySelector('#filas tr.det'), t = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim();
      const fila = n => [...det.querySelectorAll('.fi-datos dt')].find(x => t(x) === n);
      const dd = n => { const x = fila(n); return x ? x.nextElementSibling : null; };
      return { cert: t(det.querySelector('.rc-cert')), res: t(dd('Resolución')), resFuente: (dd('Resolución') && dd('Resolución').querySelector('.df') || {}).title || '',
        fecha: t(det.querySelector('.fm-src')), sigue: t(det.querySelector('.lo-que-sigue')), boton: t(det.querySelector('[data-ver-disco]')), control: !!det.querySelector('.revision'),
        ancho: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    /** La línea «Posee desde …» de la fila de un expediente en la lista: el ícono de la fuente, su cartel, su texto para el lector y lo que se lee. */
    async function filaFuente(pg, e) {
      await pg.evaluate(() => { location.hash = '#expedientes'; });
      await esperar(pg, () => document.querySelectorAll('#filas tr.fila').length > 0, null, 30000);
      await pg.fill('#buscar', e); await pg.waitForTimeout(500);
      const x = await pg.evaluate(() => {
        const l = document.querySelector('#filas tr.fila .fila-desde'), i = l && l.querySelector('.ico-r');
        return l ? { ico: i ? i.querySelector('use').getAttribute('href') : null, title: i ? i.title : '', aria: i ? i.getAttribute('aria-label') : '', rol: i ? i.getAttribute('role') : '', texto: l.textContent.replace(/\s+/g, ' ').trim(),
          ancho: document.documentElement.scrollWidth <= innerWidth + 1 } : null;
      });
      await pg.fill('#buscar', ''); await pg.waitForTimeout(300);
      return x;
    }
    /** Baja el Excel de lo que se ve en Expedientes y lo devuelve como objetos por título de columna. */
    async function excel(pg) {
      await pg.evaluate(() => { location.hash = '#expedientes'; }); await pg.fill('#buscar', ''); await pg.waitForTimeout(400);
      const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 30000 }), pg.evaluate(() => document.getElementById('expCsv').click())]);
      const txt = fs.readFileSync(await dl.path(), 'utf8').replace(/^\uFEFF/, '');
      const leer = l => { const out = []; let c = '', q = false; for (let k = 0; k < l.length; k++) { const ch = l[k]; if (q) { if (ch === '"' && l[k + 1] === '"') { c += '"'; k++; } else if (ch === '"') q = false; else c += ch; } else if (ch === '"') q = true; else if (ch === ';') { out.push(c); c = ''; } else c += ch; } out.push(c); return out; };
      const [cab, ...resto] = txt.split(/\r\n/).filter(Boolean).map(leer);
      return resto.map(f => Object.fromEntries(cab.map((h, k) => [h, f[k]])));
    }

    const ctx = await contexto(false);
    const pg = await ctx.newPage(); vigilar(pg, 'computadora A');
    let ctxB = null, ctxC = null;
    try {
      // 1. Puesta en marcha, la planilla y el disco.
      await pg.goto(BASE + 'index.html');
      await pg.waitForSelector('#ingInicial:not(.oculto)', { timeout: 60000 });
      await pg.fill('#iniUsuario', USUARIO); await pg.fill('#iniNombre', 'Administración de prueba');
      await pg.fill('#iniClave', CLAVE); await pg.fill('#iniClave2', CLAVE); await pg.fill('#iniToken', 'token-falso-de-prueba');
      await pg.click('#btnInicial');
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
      await pg.evaluate(() => { location.hash = '#planilla'; });
      await pg.setInputFiles('#fileSIA', rutaSia);
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().conPlanilla === true, null, 60000);
      await pg.waitForTimeout(500);
      const antes = await resumen(pg), datosAntes = await porExpediente(pg);
      control('sin el disco, todo es la estimación de la planilla', Object.values(datosAntes).every(x => x.fuente === 'planilla') && Object.keys(datosAntes).length === E.exps.length && !G.archivoEn('main', 'datos/disco_resultados.enc'), JSON.stringify(antes));
      await pg.evaluate(async lista => {
        const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('disco', { create: true });
        for (const r of lista) {
          const partes = r.split('/'); let dir = d;
          for (const p of partes.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
          const bytes = await (await fetch('__pdf/' + r.split('/').map(encodeURIComponent).join('/'))).arrayBuffer();
          const w = await (await dir.getFileHandle(partes[partes.length - 1], { create: true })).createWritable(); await w.write(bytes); await w.close();
        }
      }, locales);
      // 2. El diagnóstico de todo el disco; después, la publicación para todos.
      await pg.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado !== 'cerrado' && f.estado !== 'abriendo'; });
      await pg.evaluate(() => { document.getElementById('discoMas').open = true; });
      await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.expedientes > 0; });
      await pg.click('[data-disco-modo="todo"]'); await pg.click('[data-disco-vel="despacio"]');
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.total > 0 && f.hechos === f.total && f.resumen && f.resumen.firma === f.firma; }, null, 300000);
      await esperar(pg, n => { const x = window.PIERRI_WEB.disco.foto().resultados; return x && x.n === n && x.alDia === true && x.estado === 'listo'; }, E.disco.size, 120000)
        .catch(async e => { console.log('      publicación: ' + JSON.stringify(await pg.evaluate(() => { const f = window.PIERRI_WEB.disco.foto(); return { r: f.resultados, s: f.sistema, estado: f.estado }; }))); throw e; });
      // (La declaración jurada leída por texto se publica aparte, en la misma sincronización: se la espera también.)
      await esperar(pg, () => { const x = window.PIERRI_WEB.disco.foto().ddjj; return x && x.alDia === true && x.estado === 'listo'; }, null, 120000).catch(() => {});
      const cifrado = G.archivoEn('main', 'datos/disco_resultados.enc');
      const txtCif = cifrado ? Buffer.from(cifrado).toString('utf8') : '';
      control('la computadora del disco publica datos/disco_resultados.enc, cifrado: ni un expediente, ni un nombre, ni una fecha a la vista',
        !!cifrado && !/0535|PRUEBA|INVENTADO|\d{4}-\d{2}-\d{2}|INSCRIPCION|disco-\d/.test(txtCif) && /"iv"/.test(txtCif), `${txtCif.length} bytes`);
      // El Tablero vuelve a pedir los datos solo, al publicar.
      await esperar(pg, n => window.PIERRI_WEB.api('/api/datos').then(d => d.registros.filter(r => r.fuente === 'disco').length === n), E.disco.size, 60000);
      const regsDisco = Object.values(await pg.evaluate(() => window.__registros));
      const lecturas = new Map(D.resultadosLeidos(regsDisco, P).map(x => [x.expediente, x]));
      const A = await porExpediente(pg);
      const malos = [];
      for (const [e, x] of E.disco) {
        const a = A[e], l = lecturas.get(e);
        if (!a || a.fuente !== 'disco' || a.posee !== x.fecha || a.cert !== 'leido' || a.paso !== 'CONTROLAR' || a.estimaba !== x.estimaba || !l || a.g !== l.global) malos.push([x.caso, a, l && l.global]);
      }
      control(`cada uno de los ${E.disco.size} con la resolución leída en el disco pasa de estimado a leído, con la fecha de la resolución, su página, Controlar y lo que estimaba la planilla guardado`, !malos.length, JSON.stringify(malos).slice(0, 400));
      control('la que desestima no da el resultado: ese expediente sigue sin la resolución (con lo declarado en su declaración jurada, leída por texto)', A[E.desestima] && A[E.desestima].fuente === 'planilla' && A[E.desestima].cert === 'declarado', JSON.stringify(A[E.desestima]));
      const unaCarpeta = [...E.disco].find(([e, x]) => x.caso === 'RES_FINAL'), eF = unaCarpeta[0], regF = regsDisco.find(r => r.expediente === eF && r.resolucion && r.resolucion.posesion);
      control('en un expediente de una sola carpeta, la página es la de la fecha que guardó el diagnóstico', regF && A[eF].g === regF.resolucion.posesion.pagina, `${A[eF].g} · ${regF && regF.resolucion.posesion.pagina}`);
      // 3. El panel y el Resumen.
      await pg.evaluate(() => { location.hash = '#cargar'; });
      // (El Tablero vuelve a pedir los datos al publicar; la línea cuenta lo que ve, cuando llegan.)
      await esperar(pg, n => !document.getElementById('discoResultado').classList.contains('oculto') && document.getElementById('discoResultadoT').textContent.includes(`${n} pasaron`), E.disco.size, 30000).catch(() => {});
      const linea = await pg.evaluate(() => document.getElementById('discoResultadoT').textContent);
      control('el panel lo dice en una línea: cuántos pasaron de estimado a leído y cuántos cambiaron de lado del corte (la cuenta aparte), y cuándo se publicó',
        linea.includes(`${E.disco.size} pasaron de estimado a leído`) && linea.includes(`${E.cambian} ${E.cambian === 1 ? 'cambió' : 'cambiaron'} de lado del corte`) && /publicado hace/.test(linea), linea);
      const ya = await resumen(pg);
      control('el Resumen cambia, a propósito: las tarjetas con la resolución del disco (contra la cuenta aparte), con los leídos en su leyenda',
        cifra(ya, 'ELEGIBLE') === E.elegibles && cifra(ya, 'NO_ELEGIBLE') === E.noElegibles && JSON.stringify(ya) !== JSON.stringify(antes)
          && ya.some(t => /leídos?/.test(t.ley)), JSON.stringify(ya));
      await captura(pg, 'resumen_con_el_disco_1360_claro');
      // La lista: de dónde sale el resultado, a la vista en cada fila (el ícono de la planilla o el de la resolución, con su página).
      const pagRF = A[[...E.disco].find(([, x]) => x.caso === 'RES_FINAL')[0]].g + 1;
      const fD = await filaFuente(pg, [...E.disco].find(([, x]) => x.caso === 'RES_FINAL')[0]), fE = await filaFuente(pg, E.desestima);
      control('la lista: la fila leída del disco lleva el ícono de la resolución, «Fuente: disco de SIPO, resolución, pág. N» en el cartel y para el lector, y « · pág. N» a la vista',
        fD && fD.ico === '#ic-resol' && fD.title === `Fuente: disco de SIPO, resolución, pág. ${pagRF}` && fD.aria === fD.title && fD.rol === 'img' && fD.texto.endsWith(` · pág. ${pagRF}`) && /^Posee desde \d{4}/.test(fD.texto), JSON.stringify(fD));
      control('la lista: la fila sin resolución, con la declaración leída, lleva el ícono de la declaración y su página (lo de la planilla lo prueba prueba_ddjj_texto.js)', fE && fE.ico === '#ic-ddjj' && /^Fuente: declaración jurada, pág\. \d+/.test(fE.title)
        && fE.aria === fE.title && /pág\. \d+$/.test(fE.texto), JSON.stringify(fE));
      const ley = await pg.evaluate(() => [...document.querySelectorAll('#v-lista .pag .ley-fuente')].map(x => [x.querySelector('use').getAttribute('href'), x.textContent.trim()]));
      control('la leyenda al pie de la lista, en pocas palabras: planilla, resolución leída y declaración jurada', JSON.stringify(ley) === JSON.stringify([['#ic-planilla', 'planilla'], ['#ic-resol', 'resolución leída'], ['#ic-ddjj', 'declaración jurada']]), JSON.stringify(ley));
      await pg.fill('#buscar', ''); await captura(pg, 'lista_fuente_1360_claro');
      // 4. La ficha de uno de la carpeta: la fuente, «Lo que sigue» y la página del disco.
      await abrirFicha(pg, eF);
      const fi = await ficha(pg), pagF = A[eF].g + 1;
      control('la ficha: «leído en el disco, sin controlar», la Resolución «leída en el disco de SIPO» y la fuente de la fecha con su página',
        fi.cert === 'leído en el disco, sin controlar' && /leída en el disco de SIPO/.test(fi.res) && /disco de SIPO, resolución, pág\. /.test(fi.resFuente)
          && fi.fecha.includes(`disco de SIPO, resolución, pág. ${pagF}`) && /sin controlar/.test(fi.fecha), JSON.stringify(fi));
      control('«Lo que sigue»: controlarla contra la página del disco, con «Ver la página N del disco» y el control', /controlarla contra la página del disco/.test(fi.sigue) && fi.boton === `Ver la página ${pagF} del disco` && fi.control, `${fi.sigue} · ${fi.boton}`);
      await pg.click('#filas tr.det [data-ver-disco]');
      await esperar(pg, () => !!document.querySelector('#filas tr.det .ficha-ctl canvas'), null, 60000).catch(() => {});
      const vista = await pg.evaluate(() => { const c = document.querySelector('#filas tr.det .ficha-ctl canvas'); return c ? { pagina: c.dataset.pagina, w: c.width } : (document.querySelector('#filas tr.det .ficha-ctl') || {}).textContent; });
      control('«Ver la página» dibuja la página del disco en la ficha, arriba del control', vista && vista.pagina === String(pagF) && vista.w > 100, JSON.stringify(vista));
      await captura(pg, 'ficha_disco_1360_claro');
      // Requisitos: la antigüedad dice la resolución del disco, con su página.
      await pg.click('#filas tr.det [data-pest="requisitos"]');
      await esperar(pg, () => !!document.querySelector('#filas tr.det .ficha-req li.rq[data-req="ANTIGUEDAD"] .rq-f'), null, 30000);
      const rq = await pg.evaluate(() => { const li = document.querySelector('#filas tr.det .ficha-req li.rq[data-req="ANTIGUEDAD"]'); return { f: [...li.querySelectorAll('.rq-f')].map(x => x.title), ver: !!li.querySelector('[data-doc-ver]'), aviso: (document.querySelector('#filas tr.det .rq-aviso') || {}).textContent || '' }; });
      control('Requisitos: la antigüedad dice la resolución del disco con su página, y el ojo a esa página', rq.f.includes(`disco de SIPO, resolución, pág. ${pagF}`) && rq.ver && /la resolución leída en el disco de SIPO/.test(rq.aviso), JSON.stringify(rq).slice(0, 300));
      await pg.click('#filas tr.det [data-pest="datos"]');
      // Controlarla a mano: «Coincide» y Guardar.
      await pg.click('#filas tr.det .revision .rv-modo[data-modo="ok"]');
      await pg.click('#filas tr.det .revision .rv-guardar');
      await esperar(pg, e => window.PIERRI_WEB.api('/api/datos').then(d => { const r = d.registros.find(x => x.derivado && x.derivado.expediente === e && x.fuente === 'disco'); return !!(r && r.derivado.revision && r.derivado.revision.revisado); }), eF, 60000);
      await pg.waitForTimeout(800);
      const A2 = await porExpediente(pg);
      control('controlarla a mano la deja controlada (sin paso pendiente)', A2[eF].cert === 'controlado' && A2[eF].rev && A2[eF].paso !== 'CONTROLAR', JSON.stringify(A2[eF]));
      // 5. El Excel y el KML.
      const xl = await excel(pg), fx = ex => xl.find(f => f.Expediente === ex);
      const otro = [...E.disco.keys()].find(e => e !== eF);
      control('el Excel: «Leído por texto en el disco de SIPO, sin controlar», «Con resolución (leída en el disco de SIPO)» y cómo se fijó; el controlado, «Controlado a mano»',
        fx(otro) && fx(otro).Certeza === 'Leído por texto en el disco de SIPO, sin controlar' && fx(otro)['Resolución'] === 'Con resolución (leída en el disco de SIPO)'
          && fx(otro)['Cómo se fijó la antigüedad'] === 'leída por texto en la resolución del disco de SIPO' && fx(eF) && fx(eF).Certeza === 'Controlado a mano'
          && /^Declarado en la declaración jurada/.test(fx(E.desestima).Certeza), JSON.stringify(fx(otro)).slice(0, 300) + ' ' + JSON.stringify(fx(E.desestima)).slice(0, 200));
      const kml = await pg.evaluate(async () => {
        // Los de la planilla quedan ubicados solo por la localidad (no van al mapa): para el KML, los del disco van a un punto,
        // en lo que la web le da al Tablero (como si Catastro los hubiera ubicado).
        const W = window.PIERRI_WEB, api = W.api;
        W.api = async (ruta, op) => { const d = await api(ruta, op); if (ruta === '/api/datos') for (const r of d.registros || []) if (r.fuente === 'disco') { r.derivado.geo.lat = -31.24; r.derivado.geo.lon = -64.47; delete r.derivado.geo.ubicacion_aproximada; } return d; };
        window.dispatchEvent(new CustomEvent('pierri-resultados-disco'));
        await new Promise(r => setTimeout(r, 2500));
        location.hash = '#mapa'; await new Promise(r => setTimeout(r, 600));
        return true;
      });
      const [dk] = await Promise.all([pg.waitForEvent('download', { timeout: 30000 }), pg.evaluate(() => document.getElementById('expKml').click())]);
      const txtKml = fs.readFileSync(await dk.path(), 'utf8');
      control('el KML: la descripción dice «resolución leída por texto en el disco de SIPO, sin controlar»', kml && /resolución leída por texto en el disco de SIPO, sin controlar/.test(txtKml) && /resolución leída y controlada/.test(txtKml), txtKml.length + ' bytes');
      await pg.reload(); pg.__hash = ''; await ingresar(pg, USUARIO, CLAVE);
      // 6. La resolución cargada manda sobre la del disco (la copia del kit, con otra fecha).
      const eC = otro, cargada = { expediente: eC, posee_desde: E.disco.get(eC).fecha < CORTE ? '2010-05-01' : '1985-05-01' };
      const reg = { hash: 'cargada-inventada', archivo: 'resolucion_inventada.pdf', fuente: 'texto', cargado_en: '2026-12-17T09:00:00Z', tomo: { archivo: 'resolucion_inventada.pdf', desde: 0, hasta: 1 },
        derivado: { expediente: eC, tipo_documento: 'RESOLUCION_INSCRIPCION', resolucion_numero: '901', resolucion_fecha: '2015-06-01', resolucion_anio: 2015, posee_desde: cargada.posee_desde, posee_desde_precision: 'fecha',
          posesion_criterio: 'DECLARADA_ROGANTE', rogante_principal: 'PRUEBA INVENTADO', cantidad_rogantes: 1, senales: [], motivos_revision: [], geo: { localidad: 'COSQUIN', dep_nombre: 'PUNILLA' } } };
      await pg.evaluate(async t => { await window.PIERRI_WEB.api('/api/web/importar?nombre=relevamiento_inventado.json', { method: 'POST', body: t }); }, JSON.stringify({ sistema: 'Relevamiento Ley Pierri', fecha: '2026-12-17T09:00:00Z', resumen: {}, resultados: [reg] }));
      const A3 = await porExpediente(pg);
      const E2 = esperado(man, cargada);
      control('la resolución cargada manda sobre la del disco: ese expediente queda con la cargada, y los demás del disco siguen', A3[eC] && A3[eC].fuente === 'texto' && A3[eC].posee === cargada.posee_desde
        && Object.values(A3).filter(x => x.fuente === 'disco').length === E.disco.size - 1, JSON.stringify(A3[eC]));
      // 7. Recargar: lo mismo, y la línea del panel con uno menos.
      pg.__hash = '';
      await ingresar(pg, USUARIO, CLAVE);
      const A4 = await porExpediente(pg), T4 = await resumen(pg);
      control('al recargar: lo mismo (el del disco, el cargado y el controlado), y el Resumen con la cuenta aparte', JSON.stringify(A4) === JSON.stringify(A3) && cifra(T4, 'ELEGIBLE') === E2.elegibles && cifra(T4, 'NO_ELEGIBLE') === E2.noElegibles, JSON.stringify(T4));
      await pg.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pg, n => new RegExp(`^Resultado del disco, para todos: ${n} pasaron`).test(document.getElementById('discoResultadoT').textContent), E.disco.size - 1, 60000).catch(() => {});
      control('la línea del panel cuenta lo que ve el Tablero: uno menos (manda la cargada)', new RegExp(`^Resultado del disco, para todos: ${E.disco.size - 1} pasaron`).test(await pg.evaluate(() => document.getElementById('discoResultadoT').textContent)));
      for (const [ancho, oscuro] of [[390, false], [390, true]]) {
        await pg.setViewportSize({ width: ancho, height: 950 }); await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' }); await pg.waitForTimeout(250);
        control(`a ${ancho} px${oscuro ? ' y en oscuro' : ''}, la caja del disco no se sale de la pantalla`, await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await captura(pg, `caja_disco_${ancho}_${oscuro ? 'oscuro' : 'claro'}`);
      }
      await pg.setViewportSize({ width: 1360, height: 950 }); await pg.emulateMedia({ colorScheme: 'light' });

      // 8. Consulta, en otra computadora: las mismas cifras, la misma fuente, sin «Ver la página».
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: 'consulta', nombre: 'Consulta de prueba', rol: 'veedor', clave: 'clave-de-consulta-1' }) }));
      const pubAntes = Buffer.from(G.archivoEn('main', 'datos/disco_resultados.enc')).toString('base64');
      ctxC = await contexto(true, 390);
      const pgC = await ctxC.newPage(); vigilar(pgC, 'Consulta');
      await ingresar(pgC, 'consulta', 'clave-de-consulta-1');
      const TC = await resumen(pgC), AC = await porExpediente(pgC);
      control('Consulta, en otra computadora sin el disco: exactamente las mismas cifras del Resumen y el mismo resultado de cada expediente',
        JSON.stringify(TC) === JSON.stringify(T4) && JSON.stringify(Object.entries(AC).map(([k, v]) => [k, v.fuente, v.posee, v.cert])) === JSON.stringify(Object.entries(A4).map(([k, v]) => [k, v.fuente, v.posee, v.cert])), JSON.stringify(TC));
      const otro2 = [...E.disco.keys()].find(e => e !== eF && e !== eC);
      const cD = await filaFuente(pgC, otro2), cE = await filaFuente(pgC, E.desestima), aD = await filaFuente(pg, otro2);
      control('Consulta, a 390 px: la misma fuente a la vista en la fila (la del disco con su página, la estimada con la planilla) que el administrador',
        cD && aD && cD.ico === '#ic-resol' && cD.title === aD.title && cD.texto === aD.texto && cE && cE.ico === '#ic-ddjj' && cD.ancho, JSON.stringify([cD, cE]));
      await captura(pgC, 'lista_fuente_consulta_390_oscuro');
      await abrirFicha(pgC, otro2);
      const fc = await ficha(pgC);
      control('Consulta: la ficha dice la misma fuente («disco de SIPO, resolución, pág. N», sin controlar), sin «Ver la página» ni el control, y a 390 px no se sale',
        fc.cert === 'leído en el disco, sin controlar' && /disco de SIPO, resolución, pág\. \d+/.test(fc.fecha) && !fc.boton && !fc.control && /Falta controlarla contra el documento/.test(fc.sigue) && fc.ancho, JSON.stringify(fc));
      await captura(pgC, 'ficha_disco_consulta_390_oscuro');
      // 9. Otra computadora de administración, sin el disco: las mismas cifras, y no vuelve a publicar.
      ctxB = await contexto(true);
      const pgB = await ctxB.newPage(); vigilar(pgB, 'computadora B');
      await ingresar(pgB, USUARIO, CLAVE);
      await pgB.evaluate(() => window.PIERRI_WEB.api('/api/web/token', { method: 'POST', body: JSON.stringify({ token: 'token-falso-de-prueba' }) }));
      await pgB.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pgB, () => { const f = window.PIERRI_WEB.disco.foto(); return f.mirados > 0 && f.sistema.estado === 'listo' && f.resultados && f.resultados.alDia === true; }, null, 120000).catch(() => {});
      const TB = await resumen(pgB), fB = await pgB.evaluate(() => window.PIERRI_WEB.disco.foto().resultados);
      control('otra computadora de administración, sin el disco: las mismas cifras; lo de su sistema da lo mismo que lo publicado, y no lo vuelve a escribir',
        JSON.stringify(TB) === JSON.stringify(T4) && fB && fB.alDia === true && Buffer.from(G.archivoEn('main', 'datos/disco_resultados.enc')).toString('base64') === pubAntes, JSON.stringify(fB));
      await abrirFicha(pgB, otro2);
      // (La ficha puede volver a dibujarse mientras llega lo del sistema: se toca de nuevo si hace falta.)
      for (let k = 0; k < 4; k++) {
        await pgB.click('#filas tr.det [data-ver-disco]', { timeout: 5000 }).catch(() => {});
        if (await esperar(pgB, () => /hace falta el disco/.test((document.querySelector('#filas tr.det .ficha-ctl') || {}).textContent || ''), null, 5000).then(() => true, () => false)) break;
      }
      const sinDisco = await pgB.evaluate(() => (document.querySelector('#filas tr.det .ficha-ctl') || {}).textContent || ('sin la caja: ' + ((document.querySelector('#filas tr.det .lo-que-sigue') || {}).textContent || 'sin ficha')));
      control('en la computadora sin el disco, «Ver la página» dice que hace falta el disco', /hace falta el disco en esta computadora/.test(sinDisco), sinDisco);
    } catch (e) {
      control('la prueba terminó sin excepciones', false, e.stack || String(e));
      if (o.capturas) { try { fs.mkdirSync(o.capturas, { recursive: true }); await pg.screenshot({ path: path.join(o.capturas, 'falla.png'), fullPage: true }); } catch (x) { /* sin captura */ } }
    }
    for (const c of [ctxB, ctxC]) if (c) await c.close().catch(() => {});
    control('ningún pedido a la IA, y fuera del sitio solo GitHub (y las letras)', !red.includes('api.anthropic.com') && red.every(h => [new URL(BASE).host, 'api.github.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'wms.ign.gob.ar', 'server.arcgisonline.com'].includes(h)), [...new Set(red)].join(', '));
    control('sin errores de JavaScript', !errores.length, errores.slice(0, 6).join(' | '));
    const mal = resultados.filter(x => !x.ok);
    console.log(`\n${resultados.length - mal.length} de ${resultados.length} controles bien · Chromium ${nav.version()} · ${Math.round((Date.now() - t0) / 1000)} s`);
    if (mal.length) console.log('Fallaron:\n  ' + mal.map(x => x.nombre).join('\n  '));
    await nav.close();
    return mal.length ? 1 : 0;
  } finally { for (const d of temporales) fs.rmSync(d, { recursive: true, force: true }); }
}

if (require.main === module) {
  const tope = setTimeout(() => { console.error('La prueba pasó los 9 minutos: se corta.'); process.exit(1); }, 9 * 60 * 1000);
  tope.unref();
  main().then(c => process.exit(c)).catch(e => { console.error('No se pudo probar: ' + (e && e.stack || e)); process.exit(1); });
}
