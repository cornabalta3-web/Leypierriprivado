#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de «la planilla contra el disco» en el navegador
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_planilla_disco.js — prueba en Chromium, con el sitio que arma armar_web.js y un GitHub falso, cuánto
 * acierta la planilla de trámites contra la resolución leída por texto en el disco (reglas disco-6: el registro guarda la
 * fecha de posesión que leen las reglas). Todo inventado: los expedientes de pruebas/generar_expedientes.js (los casos
 * fijos, con el número corrido para que dos caigan en la muestra al azar) y una planilla armada para que unos coincidan y
 * otros cambien de lado del corte, en cada dirección.
 *
 * Qué controla:
 *   - el diagnóstico mira con disco-6 y guarda la fecha solo en la resolución leída entera que evalúa la posesión;
 *   - la pestaña Planilla de trámites, debajo del acierto de los PDF cargados, muestra «Contra el disco (leído por texto,
 *     sin controlar)»: la muestra al azar y todo lo mirado, juntos; los que cambian de lado del corte en cada dirección; la
 *     diferencia en años en barras y su mediana. Las cifras, contra una cuenta aparte hecha con el manifiesto;
 *   - cada «cambian de lado» abre Expedientes con esos expedientes (el filtro «Planilla contra el disco» en «Filtros»),
 *     con pvd= en la dirección y nunca un expediente; al recargar e ingresar de nuevo, el filtro vuelve;
 *   - el punto 16 del resumen, con las mismas cifras, y pasa su control;
 *   - otra computadora de administración, sin el disco, trae lo mirado del sistema y ve las mismas cifras; la fecha de un
 *     caso de H sale de lo guardado, sin el disco;
 *   - Consulta no ve el bloque ni el filtro;
 *   - claro y oscuro, 1360 y 390 px (con --capturas), sin salirse de la pantalla, y sin errores de JavaScript.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_planilla_disco.js [--sitio <carpeta>] [--capturas <carpeta>] [--ver]
 * Necesita Playwright con su Chromium, instalado aparte (ver pruebas/prueba_panel_disco.js). Termina con 0 si pasan todos
 * los controles, con 1 si alguno falla, con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const XLSX = require('xlsx');
const D = require('../pierri_disco.js');
const S = require('../pierri_sia.js');
const G8 = require('./generar_expedientes.js');
const { githubFalso, ganchos, cargarPlaywright, listarLocal } = require('./prueba_panel_disco.js');

const R = path.resolve(__dirname, '..');
const USUARIO = 'admin', CLAVE = 'clave-de-prueba-1';
// Los casos fijos del generador, con el número corrido: así RES_MEDIO y RES_DORSO caen en la muestra al azar (1 de cada 200).
const GEN = { semilla: 1, primero: 2504 };
// Los casos cuya resolución se lee entera por texto, con la fecha (los demás: sin resolución, sin OCR, desestima, dañados).
const LEIDOS = ['RES_FINAL', 'RES_MEDIO', 'CEDULA', 'SOLO_RES_OCR', 'CON_TRAMITE', 'RES_TRES_PAGINAS', 'RES_DORSO', 'PARTIDO', 'RES_CORTA', 'RES_CORTA_SIN_DJ'];
// La antigüedad que declara la planilla (ingreso: 01/03/2012), elegida para que unos coincidan y otros cambien de lado.
const ANTIGUEDAD = { RES_FINAL: 25, RES_MEDIO: 30, CEDULA: 21, SOLO_RES_OCR: 4, CON_TRAMITE: 10, RES_TRES_PAGINAS: 22, RES_DORSO: 3, PARTIDO: 2, RES_CORTA: 5, RES_CORTA_SIN_DJ: 15 };
const CORTE = '2006-01-01';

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
/** «08/08/2009» menos n años, como aaaa-mm-dd. */
const restar = (dma, n) => { const [d, m, a] = dma.split('/'); return `${Number(a) - n}-${m}-${d}`; };

/** La cuenta aparte, con el manifiesto: qué dice la resolución, qué estima la planilla, y en qué caen. */
function esperado(man) {
  const out = { todo: { c: 0, si: 0, pe: 0, pn: 0, difs: [] }, muestra: { c: 0, si: 0, pe: 0, pn: 0 }, cambian: { pe: [], pn: [] }, enMuestra: [] };
  const vistos = new Set();
  for (const a of man.archivos) {
    if (!LEIDOS.includes(a.caso) || !a.posesion || vistos.has(a.expediente)) continue;
    vistos.add(a.expediente);
    const res = restar(a.posesion.al, a.posesion.anios), pla = restar('01/03/2012', ANTIGUEDAD[a.caso]);
    const eRes = res < CORTE, ePla = pla < CORTE, m = S.enMuestra(a.expediente);
    if (m) out.enMuestra.push(a.caso);
    for (const M of m ? [out.todo, out.muestra] : [out.todo]) {
      M.c++; if (eRes === ePla) M.si++; else if (ePla) M.pe++; else M.pn++;
    }
    out.todo.difs.push(Number(pla.slice(0, 4)) - Number(res.slice(0, 4)));
    if (eRes !== ePla) out.cambian[ePla ? 'pe' : 'pn'].push(a.expediente);
  }
  out.todo.difs.sort((x, y) => x - y);
  out.todo.mediana = out.todo.difs[Math.floor(out.todo.difs.length / 2)];
  return out;
}

async function main() {
  const o = opciones();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: ver el comentario de arriba de pruebas/prueba_panel_disco.js.'); return 2; }
  const temporales = [];
  const tmp = n => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-pvd-' + n + '-')); temporales.push(d); return d; };
  const t0 = Date.now();
  try {
    // ── Los PDF inventados, el sitio y la planilla ──
    const dirGen = path.join(tmp('pdf'), 'fijos');
    const man = await G8.generar(Object.assign({ salida: dirGen }, GEN));
    const locales = listarLocal(dirGen, '', []);
    const E = esperado(man);
    control('la cuenta aparte: dos de los leídos caen en la muestra al azar, y hay de todo (coinciden y cambian en cada dirección)',
      E.muestra.c === 2 && E.todo.c === LEIDOS.length && E.todo.si > 0 && E.cambian.pe.length > 0 && E.cambian.pn.length > 0, `muestra: ${E.enMuestra.join(', ')} · ${JSON.stringify({ c: E.todo.c, si: E.todo.si, pe: E.cambian.pe.length, pn: E.cambian.pn.length })}`);
    let sitio = o.sitio;
    if (!sitio) { sitio = path.join(tmp('sitio'), 'sitio'); execFileSync(process.execPath, [path.join(R, 'armar_web.js'), '--salida', sitio], { cwd: R, stdio: 'pipe' }); }
    const { owner: OWNER, repo: REPO } = JSON.parse((fs.readFileSync(path.join(sitio, 'index.html'), 'utf8').match(/window\.PIERRI_WEB_REPO = (\{[^<]*?\});/) || [])[1]);
    const BASE = `https://${OWNER}.github.io/${REPO}/`;
    const G = githubFalso(OWNER, REPO);
    const filas = [['NRO EXP SUAC', 'FECHA INGRESO', 'ANTIGUEDAD', 'ESTADO TRAMITE', 'INICIADOR']];
    for (const e of new Set(man.archivos.map(a => a.expediente).filter(Boolean))) {
      const a = man.archivos.find(x => x.expediente === e && LEIDOS.includes(x.caso)) || man.archivos.find(x => x.expediente === e);
      filas.push([e, '01/03/2012', ANTIGUEDAD[a.caso] || 10, 'EN TRAMITE', 'PRUEBA INVENTADO']);
    }
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'SIA');
    const rutaSia = path.join(tmp('xlsx'), 'planilla_inventada.xlsx');
    fs.writeFileSync(rutaSia, XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }));
    console.log(`Prueba de la planilla contra el disco: ${man.archivos.length} archivos inventados, ${filas.length - 1} expedientes en la planilla · ${BASE}`);

    // ── El navegador ──
    const nav = await pw.chromium.launch({ headless: !o.ver });
    const red = [], errores = [];
    const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
    async function contexto(oscuro) {
      const ctx = await nav.newContext({ viewport: { width: 1360, height: 950 }, colorScheme: oscuro ? 'dark' : 'light' });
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
      // La sesión puede seguir abierta en esta computadora («Mantener la sesión abierta»): entonces no pide la clave.
      await pg.waitForSelector('#ingForm:not(.oculto), #pieUsuario:not(.oculto)', { timeout: 60000 });
      if (await pg.$('#ingForm:not(.oculto)')) {
        await pg.fill('#ingUsuario', usuario); await pg.fill('#ingClave', clave);
        if (await pg.$('#ingRecordar')) await pg.setChecked('#ingRecordar', false);
        await pg.click('#btnIngresar');
      }
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
      await esperar(pg, () => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo'));
    }
    async function captura(pg, nombre, sel) {
      if (!o.capturas) return;
      fs.mkdirSync(o.capturas, { recursive: true });
      const ruta = path.join(o.capturas, nombre + '.png');
      if (sel) { const e = await pg.$(sel); if (e) { await e.scrollIntoViewIfNeeded(); await e.screenshot({ path: ruta }); return; } }
      await pg.screenshot({ path: ruta, fullPage: false });
    }
    /** El bloque «Contra el disco», como se ve. */
    const bloque = pg => pg.evaluate(() => {
      const c = document.getElementById('siaDisco'), t = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim();
      if (!c || c.classList.contains('oculto') || !c.offsetParent) return null;
      return { titulo: t(c.querySelector('h3')), cifras: [...c.querySelectorAll('.sp-dc')].map(x => ({ n: t(x.querySelector('.sp-dn')), rot: t(x.querySelector('span b')) })),
        cambian: [...c.querySelectorAll('[data-pvd]')].map(a => ({ v: a.dataset.pvd, n: t(a.querySelector('b')) })), texto: t(c),
        barras: [...c.querySelectorAll('.sp-db')].map(b => Number(t(b.querySelector('b')) || 0)), aria: (c.querySelector('.sp-dif') || { getAttribute: () => '' }).getAttribute('aria-label'),
        iconos: c.querySelectorAll('svg use').length, ancho: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    /** Lo que se ve en Expedientes: los números de expediente de la lista, la etiqueta del filtro y la dirección. */
    const lista = pg => pg.evaluate(() => ({ exps: [...document.querySelectorAll('#filas tr.fila')].map(tr => { const b = tr.querySelector('.exp-n, .fila-exp, button'); return (b ? b.textContent : tr.textContent).match(/0535-\d{6}\/\d{4}/)?.[0] || ''; }),
      etiquetas: [...document.querySelectorAll('#etiquetasF .etiqueta-f')].map(b => b.textContent.replace('×', '').trim()), hash: location.hash,
      grupo: !document.getElementById('grupoPvd').classList.contains('oculto'), valor: document.getElementById('fPvd').value }));

    const ctx = await contexto(false);
    const pg = await ctx.newPage(); vigilar(pg, 'computadora A');
    let ctxB = null;
    try {
      // 1. Puesta en marcha, la planilla y la carpeta del disco en el almacenamiento privado del navegador.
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
      control('sin nada mirado del disco, la Planilla no muestra el bloque «Contra el disco»', !(await bloque(pg)));
      await pg.evaluate(async lista => {
        const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('disco', { create: true });
        for (const r of lista) {
          const partes = r.split('/'); let dir = d;
          for (const p of partes.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
          const bytes = await (await fetch('__pdf/' + r.split('/').map(encodeURIComponent).join('/'))).arrayBuffer();
          const w = await (await dir.getFileHandle(partes[partes.length - 1], { create: true })).createWritable(); await w.write(bytes); await w.close();
        }
      }, locales);

      // 2. El diagnóstico, de todo el disco.
      await pg.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado !== 'cerrado' && f.estado !== 'abriendo'; });
      await pg.evaluate(() => { document.getElementById('discoMas').open = true; });
      await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.expedientes > 0; });
      await pg.click('[data-disco-modo="todo"]'); await pg.click('[data-disco-vel="despacio"]');
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.total > 0 && f.hechos === f.total && f.resumen && f.resumen.firma === f.firma; }, null, 300000);
      const regs = Object.values(await pg.evaluate(() => window.__registros));
      const conPos = regs.filter(r => r.resolucion && r.resolucion.posesion), reglas = [...new Set(regs.map(r => r.v))];
      control(`el diagnóstico mira con ${D.VERSION_REGLAS} y guarda la fecha solo en la resolución leída entera que evalúa la posesión`,
        reglas.join() === D.VERSION_REGLAS && conPos.length === LEIDOS.length && conPos.every(r => D.hEvaluable(r.resolucion)) && regs.filter(r => r.resolucion && !r.resolucion.posesion).every(r => !D.hEvaluable(r.resolucion)),
        `${conPos.length} con la fecha guardada · reglas ${reglas.join(', ')}`);

      // 3. La Planilla: el bloque, contra la cuenta aparte.
      await pg.evaluate(() => { location.hash = '#planilla'; });
      await esperar(pg, () => { const c = document.getElementById('siaDisco'); return c && !c.classList.contains('oculto') && /de/.test(c.textContent); }, null, 60000);
      const b = await bloque(pg);
      const cifra = M => (M.c > 30 ? `${Math.round(M.si / M.c * 100)} %` : `${M.si} de ${M.c}`);
      control('en la Planilla, debajo del acierto, «Contra el disco», rotulado «leído por texto, sin controlar», con su ícono', b && b.titulo === 'Contra el disco leído por texto, sin controlar' && b.iconos >= 2
        && await pg.evaluate(() => { const c = document.getElementById('siaCreerCuerpo'), d = document.getElementById('siaDisco'); return !!(c.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING) && c.parentElement === d.parentElement; }), b && b.titulo);
      control('la muestra al azar y todo lo mirado, juntos, con las cifras de la cuenta aparte', b && b.cifras.length === 2 && b.cifras[0].n === cifra(E.muestra) && /muestra al azar/.test(b.cifras[0].rot)
        && b.cifras[1].n === cifra(E.todo) && /todo lo mirado/.test(b.cifras[1].rot) && /No es al azar/.test(b.texto), b && JSON.stringify(b.cifras));
      control('los que cambian de lado del corte, en cada dirección, con su cifra', b && b.cambian.length === 2 && b.cambian.find(x => x.v === 'PL_ELEGIBLE').n === String(E.cambian.pe.length)
        && b.cambian.find(x => x.v === 'PL_NO_ELEGIBLE').n === String(E.cambian.pn.length) && /la planilla decía elegible y la resolución no/.test(b.texto), b && JSON.stringify(b.cambian));
      const tramos = S.TRAMOS_DIFERENCIA.map(([lado, desde, hasta]) => E.todo.difs.filter(d => (lado === 'igual' ? d === 0 : lado === 'vieja' ? -d >= desde && -d <= hasta : d >= desde && d <= hasta)).length);
      const signo = n => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
      control('la diferencia en años en nueve barras (la planilla más vieja, el mismo año, más nueva) y su mediana, con el texto para el lector', b && JSON.stringify(b.barras) === JSON.stringify(tramos)
        && b.texto.includes(`mediana ${signo(E.todo.mediana)}`) && /^Diferencia en años, la planilla menos la resolución/.test(b.aria) && !/0535/.test(b.texto), b && `${JSON.stringify(b.barras)} · esperaba ${JSON.stringify(tramos)}`);
      for (const [ancho, oscuro] of [[1360, false], [390, false]]) {
        await pg.setViewportSize({ width: ancho, height: 950 }); await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' }); await pg.waitForTimeout(250);
        if (ancho === 390) control('a 390 px, la Planilla no se sale de la pantalla', (await bloque(pg)).ancho);
        await captura(pg, `planilla_disco_${ancho}_${oscuro ? 'oscuro' : 'claro'}`, '#siaCreer');
      }
      await pg.setViewportSize({ width: 1360, height: 950 });

      // 4. «Cambian de lado» abre Expedientes con esos expedientes; la dirección lleva el filtro, nunca un expediente.
      for (const [v, exps] of [['PL_NO_ELEGIBLE', E.cambian.pn], ['PL_ELEGIBLE', E.cambian.pe]]) {
        await pg.evaluate(() => { location.hash = '#planilla'; }); await pg.waitForTimeout(300);
        await pg.click(`#siaDisco [data-pvd="${v}"]`);
        await esperar(pg, n => document.querySelectorAll('#filas tr.fila').length === n && location.hash.startsWith('#expedientes'), exps.length, 30000).catch(() => {});
        const l = await lista(pg);
        control(`«${v === 'PL_ELEGIBLE' ? 'la planilla decía elegible' : 'decía no elegible'}» abre Expedientes con esos ${exps.length}, con su etiqueta y pvd= en la dirección (sin expedientes)`,
          JSON.stringify(l.exps.slice().sort()) === JSON.stringify(exps.slice().sort()) && l.grupo && l.valor === v && l.hash.includes('pvd=' + v) && !/0535|\d{6}/.test(l.hash)
          && l.etiquetas.some(t => /^Planilla contra el disco: /.test(t)), JSON.stringify(l));
      }
      await captura(pg, 'expedientes_filtro_pvd_1360_claro');
      // Al recargar el filtro vuelve, cuando llega lo del disco.
      pg.__hash = await pg.evaluate(() => location.hash);
      await ingresar(pg, USUARIO, CLAVE);
      await esperar(pg, n => document.querySelectorAll('#filas tr.fila').length === n && document.getElementById('fPvd').value === 'PL_ELEGIBLE', E.cambian.pe.length, 60000).catch(() => {});
      const l2 = await lista(pg);
      control('al recargar, el filtro «Planilla contra el disco» vuelve de la dirección y la lista es la misma', JSON.stringify(l2.exps.slice().sort()) === JSON.stringify(E.cambian.pe.slice().sort()) && l2.valor === 'PL_ELEGIBLE', JSON.stringify(l2));
      // Sacar la etiqueta saca el filtro.
      await pg.click('#etiquetasF [data-quitar="fPvd"]'); await pg.waitForTimeout(400);
      const l3 = await lista(pg);
      control('la × de la etiqueta saca el filtro (y de la dirección)', l3.valor === '' && !l3.hash.includes('pvd=') && l3.exps.length > E.cambian.pe.length, `${l3.exps.length} expedientes · ${l3.hash}`);
      pg.__hash = '';

      // 5. El punto 16 del resumen.
      await pg.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo'; });
      await pg.click('#btnDiscoResumen');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.resumen && f.resumen.firma === f.firma && !(f.avance && f.avance.que === 'resumen'); }, null, 120000);
      const res = (await pg.evaluate(() => window.PIERRI_WEB.disco.foto().resumen)) || {}, p16 = String(res.texto || '').split('\n16. ')[1] || '';
      control('el resumen suma el punto 16, con las mismas cifras, y pasa su control', res.ok && D.controlResumen(res.texto).ok && /^La planilla contra la resolución leída por texto \(sin controlar/.test(p16)
        && p16.includes(`coincide el resultado en ${E.muestra.si} de ${E.muestra.c}`) && p16.includes(`- En todo lo leído por texto (no es al azar): coincide el resultado en ${E.todo.si} de ${E.todo.c}`)
        && p16.includes(`la planilla decía elegible y la resolución no: muestra ${E.muestra.pe} · todo ${E.cambian.pe.length}`) && !/0535/.test(p16), p16.split('\n').slice(0, 4).join(' | ').slice(0, 400));

      // 6. Consulta no ve el bloque ni el filtro.
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: 'consulta', nombre: 'Consulta de prueba', rol: 'veedor', clave: 'clave-de-consulta-1' }) }));
      const ctxC = await contexto(false), pgC = await ctxC.newPage(); vigilar(pgC, 'Consulta');
      await ingresar(pgC, 'consulta', 'clave-de-consulta-1');
      await pgC.evaluate(() => { location.hash = '#planilla'; }); await pgC.waitForTimeout(1500);
      const vc = await pgC.evaluate(() => ({ bloque: !document.getElementById('siaDisco').classList.contains('oculto'), acierto: !!document.getElementById('siaCreerCuerpo').textContent,
        filtro: !document.getElementById('grupoPvd').classList.contains('oculto') }));
      control('Consulta ve el acierto de la planilla, y no el bloque «Contra el disco» ni el filtro', vc.acierto && !vc.bloque && !vc.filtro, JSON.stringify(vc));
      await ctxC.close();

      // 7. Otra computadora de administración, sin el disco y en oscuro: trae lo mirado del sistema y ve las mismas cifras.
      ctxB = await contexto(true);
      const pgB = await ctxB.newPage(); vigilar(pgB, 'computadora B');
      await ingresar(pgB, USUARIO, CLAVE);
      await pgB.evaluate(() => window.PIERRI_WEB.api('/api/web/token', { method: 'POST', body: JSON.stringify({ token: 'token-falso-de-prueba' }) }));
      await pgB.evaluate(() => { location.hash = '#planilla'; });
      await esperar(pgB, () => { const c = document.getElementById('siaDisco'); return c && !c.classList.contains('oculto') && c.querySelectorAll('.sp-dc').length === 2; }, null, 120000)
        .catch(async e => { console.log('      computadora B: ' + JSON.stringify(await pgB.evaluate(() => { const f = window.PIERRI_WEB.disco.foto(); return { estado: f.estado, mirados: f.mirados, sistema: f.sistema }; }))); throw e; });
      const bB = await bloque(pgB);
      control('otra computadora, sin el disco, trae lo mirado del sistema y ve las mismas cifras (se recalcula sola al traerlo)', bB && JSON.stringify(bB.cifras) === JSON.stringify(b.cifras) && JSON.stringify(bB.cambian) === JSON.stringify(b.cambian)
        && JSON.stringify(bB.barras) === JSON.stringify(b.barras) && (await pgB.evaluate(() => window.PIERRI_WEB.disco.foto().sinDiscoAca)), bB && JSON.stringify(bB.cifras));
      // H: la fecha sale de lo guardado, sin el disco.
      const h = await pgB.evaluate(async () => { const m = await window.PIERRI_WEB.disco.revision(), c = m.casos.find(x => x.g === 'H'); return c ? Object.assign({ id: c.id, desde: c.desde, hasta: c.hasta }, await window.PIERRI_WEB.disco.fecha(c.id)) : null; });
      const aH = h && man.archivos.find(a => a.expediente === h.id.split('|')[1] && a.posesion);
      control('un caso de H, en la computadora sin el disco: la fecha sale de lo guardado, con su página', h && h.guardada && aH && h.fecha === restar(aH.posesion.al, aH.posesion.anios) && h.ubicada && h.pagina >= h.desde && h.pagina <= h.hasta,
        JSON.stringify(h && Object.assign({}, h, { id: undefined })));
      for (const [ancho, oscuro] of [[1360, true], [390, true]]) {
        await pgB.setViewportSize({ width: ancho, height: 950 }); await pgB.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' }); await pgB.waitForTimeout(250);
        if (ancho === 390) control('a 390 px y en oscuro, la Planilla no se sale de la pantalla', (await bloque(pgB)).ancho);
        await captura(pgB, `planilla_disco_${ancho}_${oscuro ? 'oscuro' : 'claro'}`, '#siaCreer');
      }
    } catch (e) {
      control('la prueba terminó sin excepciones', false, e.stack || String(e));
      if (o.capturas) { try { fs.mkdirSync(o.capturas, { recursive: true }); await pg.screenshot({ path: path.join(o.capturas, 'falla.png'), fullPage: true }); } catch (x) { /* sin captura */ } }
    }
    if (ctxB) await ctxB.close().catch(() => {});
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
