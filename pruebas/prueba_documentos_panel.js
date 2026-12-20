#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de «los documentos de cada expediente, leídos por texto» en el navegador
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_documentos_panel.js — prueba en Chromium, con el sitio que arma armar_web.js y un GitHub falso, la pasada
 * gratis de los documentos (pierri_documentos.js; docs/DISENO_embudo_disco.md §6.7), como la vería el administrador en la
 * computadora del disco. Todo es inventado (pruebas/generar_expedientes.js con --por-pagina y --documentos: boletos,
 * cesiones con la fecha en letras, recibos, boletas, tasas, facturas, actas, constancias, uno de cada tres con el OCR sucio)
 * y nada sale de la computadora salvo el guardado cifrado en el GitHub falso.
 *
 * Qué controla:
 *   - el diagnóstico de siempre corre igual y no cambia de reglas;
 *   - lo mirado con disco-7 (simulado: el registro le llega a la página sin el dominio de la resolución): el panel dice
 *     cuántas resoluciones faltan leer el dominio y «Seguir» no vuelve a mirar ningún expediente entero; al proceso van
 *     solo los archivos con las páginas de la resolución leída entera (la carpeta con una cara dañada, entera); el
 *     dominio es el mismo que da mirarlo con disco-8, el registro conserva su versión y el resumen suma el punto 18;
 *   - el recuadro «Los documentos de cada expediente, leídos por texto» aparece con algo mirado; «Leer los documentos»
 *     corre, se pausa y sigue sin repetir ningún expediente; al proceso le llegan solo los archivos con páginas de texto
 *     (nunca los dorsos en blanco, nunca lo que no es PDF), y a la IA nada;
 *   - lo leído coincide con la verdad del manifiesto (tipo, fechas, rol, persona) y mide cuánto tarda en Chromium;
 *   - queda cifrado en IndexedDB («pierri_disco_docs») y en el sistema (rama «disco», datos/disco/documentos/), sin nada
 *     legible; el resumen suma el punto 15 y pasa su control;
 *   - «Revisar a ojo» suma el grupo G: «Ver la página» muestra la página del documento, la respuesta queda al recargar y
 *     se cuenta en el punto 14;
 *   - en la ficha de Expedientes (sola, en su pantalla), el administrador tiene tres pestañas, «Datos», «Requisitos»
 *     (pruebas/prueba_requisitos.js) e «Índice del expediente (N págs.)»; en el índice, a la vista: los saltos a la resolución, la declaración jurada, las cédulas y los
 *     documentos con fecha; la aclaración y los indicios; los tramos en el orden de las páginas, los en blanco juntos en
 *     una línea gris, cada uno con «Ver la página» en la página que corresponde; se cambia con las flechas del teclado; el
 *     próximo expediente abre en la última pestaña elegida; sin mirar, una línea lo dice; Consulta no tiene la pestaña;
 *   - otra computadora de administración, sin el disco, trae lo leído del sistema y lo ve en la ficha, sin «Ver la página»;
 *   - claro y oscuro, 1360 y 390 px (con --capturas), y sin errores de JavaScript.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_documentos_panel.js [--sitio <carpeta>] [--pdf <carpeta>] [--capturas <carpeta>] [--ver]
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
const G8 = require('./generar_expedientes.js');
const { githubFalso, ganchos, mirarIndexedDB, cargarPlaywright, listarLocal } = require('./prueba_panel_disco.js');
const { evaluar, UMBRALES } = require('./medir_documentos.js');

const R = path.resolve(__dirname, '..');
const USUARIO = 'admin', CLAVE = 'clave-de-prueba-1';
const GEN = { cantidad: 40, semilla: 1, primero: 900, porPagina: true, documentos: true };

const resultados = [];
function control(nombre, ok, detalle) {
  resultados.push({ nombre, ok: !!ok, detalle });
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${detalle ? ' — ' + detalle : ''}`);
  return !!ok;
}
function opciones() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) { const c = a[k].replace(/^--/, ''); if (['sitio', 'pdf', 'capturas'].includes(c)) o[c] = path.resolve(a[++k]); else o[c] = true; }
  return o;
}
/** Lo que se le manda al proceso en la pasada de los documentos: cuántas veces cada expediente, qué archivos, y una demora. */
function ganchosDocs() {
  // __parteProcesoPrueba: lo mirado va al proceso del resumen y de la revisión de a 7 (con el disco entero, de a 2.000).
  Object.assign(window, { __docsMandados: {}, __docsArchivos: [], __docsArchivosPor: {}, __docsDemora: 0, __parteProcesoPrueba: 7 });
  // Lo mirado del disco que tarda en abrir (como 35.007 registros): cada registro y cada documento se descifra con esta
  // demora, puesta en sessionStorage antes de entrar (así vale desde que la página abre la base, al traer los datos).
  let demora = 0;
  try { demora = Number(sessionStorage.getItem('__demoraDescifrar') || 0); } catch (e) { /* about:blank */ }
  if (demora > 0) {
    const dec = SubtleCrypto.prototype.decrypt;
    SubtleCrypto.prototype.decrypt = function (alg, k, datos) {
      const aad = alg && alg.additionalData ? new TextDecoder().decode(alg.additionalData) : '';
      const p = dec.call(this, alg, k, datos);
      return /^(archivos|documentos)\//.test(aad) ? p.then(x => new Promise(ok => setTimeout(() => ok(x), demora))) : p;
    };
  }
  const W = window.Worker;
  window.Worker = class extends W {
    postMessage(m, t) {
      if (m && m.de === 'pagina' && m.tipo === 'documentos') {
        window.__docsMandados[m.ruta] = (window.__docsMandados[m.ruta] || 0) + 1;
        for (const a of m.archivos || []) { window.__docsArchivos.push(a.archivo && a.archivo.name); (window.__docsArchivosPor[m.ruta] = window.__docsArchivosPor[m.ruta] || []).push(a.archivo && a.archivo.name); }
        if (window.__docsDemora) { setTimeout(() => super.postMessage(m, t), window.__docsDemora); return undefined; }
      }
      return super.postMessage(m, t);
    }
  };
}

async function main() {
  const o = opciones();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: ver el comentario de arriba de pruebas/prueba_panel_disco.js.'); return 2; }
  const temporales = [];
  const tmp = n => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-docs-' + n + '-')); temporales.push(d); return d; };
  const t0 = Date.now();
  try {
    // ── Los PDF inventados, el sitio y la planilla ──
    const dirPdf = o.pdf || tmp('pdf');
    const dirGen = path.join(dirPdf, 'documentos');
    let man = fs.existsSync(path.join(dirGen, 'manifiesto.json')) ? JSON.parse(fs.readFileSync(path.join(dirGen, 'manifiesto.json'), 'utf8')) : null;
    if (!man || !man.documentos || man.semilla !== GEN.semilla || man.primero !== GEN.primero || man.cantidad !== GEN.cantidad) {
      fs.rmSync(dirGen, { recursive: true, force: true });
      man = await G8.generar(Object.assign({ salida: dirGen }, GEN));
    }
    const locales = listarLocal(dirGen, '', []);
    let sitio = o.sitio;
    if (!sitio) { sitio = path.join(tmp('sitio'), 'sitio'); execFileSync(process.execPath, [path.join(R, 'armar_web.js'), '--salida', sitio], { cwd: R, stdio: 'pipe' }); }
    const { owner: OWNER, repo: REPO } = JSON.parse((fs.readFileSync(path.join(sitio, 'index.html'), 'utf8').match(/window\.PIERRI_WEB_REPO = (\{[^<]*?\});/) || [])[1]);
    const BASE = `https://${OWNER}.github.io/${REPO}/`;
    const G = githubFalso(OWNER, REPO);
    const porExp = new Map(man.archivos.map(a => [a.expediente, a]));
    const docsVerdad = man.archivos.reduce((s, a) => s + (a.documentos || []).length, 0);
    console.log(`Prueba de los documentos leídos por texto: ${man.archivos.length} expedientes inventados, ${locales.filter(r => /\.pdf$/i.test(r)).length} PDF, ${docsVerdad} documentos con su verdad · ${BASE}`);
    // La planilla de trámites inventada, con quien inició el trámite, su documento, la cuenta y el domicilio (para las coincidencias).
    const filas = [['NRO EXP SUAC', 'FECHA INGRESO', 'ANTIGUEDAD', 'FECHA RESOLUC', 'NUMERO RESOLUCION', 'ESTADO TRAMITE', 'INICIADOR', 'NRO DOC INICIADOR', 'CUENTA', 'DOMICILIO PARCELA']];
    for (const a of man.archivos) {
      const k = a.conocido || {};
      filas.push([a.expediente, '01/03/2012', 6 + (D.fnv1a(a.expediente) % 12), a.resolucion ? a.resolucion.fecha : null, a.resolucion ? a.resolucion.numero : null, 'EN TRAMITE',
        k.nombre, k.dni, k.cuenta, k.calle ? `${k.calle} ${k.numero}` : null]);
    }
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'SIA');
    const rutaSia = path.join(tmp('xlsx'), 'planilla_inventada.xlsx');
    fs.writeFileSync(rutaSia, XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }));

    // ── El navegador ──
    const nav = await pw.chromium.launch({ headless: !o.ver });
    const red = [], errores = [];
    const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
    async function contexto(oscuro) {
      const ctx = await nav.newContext({ viewport: { width: 1360, height: 950 }, colorScheme: oscuro ? 'dark' : 'light' });
      ctx.on('request', q => { if (/^https?:/.test(q.url())) { const u = new URL(q.url()); red.push(u.host); } });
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
      await ctx.addInitScript(ganchosDocs);
      return ctx;
    }
    const vigilar = (pg, quien) => {
      pg.on('pageerror', e => errores.push(`${quien}, página: ${e.message}`));
      pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_ABORTED/.test(m.text())) errores.push(`${quien}, consola: ${m.text()}`); });
      pg.on('worker', w => w.on('console', m => { if (m.type() === 'error') errores.push(`${quien}, proceso: ${m.text()}`); }));
      pg.on('dialog', d => d.accept());
    };
    const foto = pg => pg.evaluate(() => window.PIERRI_WEB.disco.foto());
    const esperar = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 180000, polling: 100 });
    async function ingresar(pg, usuario, clave, hash) {
      if (hash) await pg.goto('about:blank');   // con otro #, ir a la misma página no la vuelve a cargar
      await pg.goto(BASE + 'index.html' + (hash || ''));
      await pg.waitForSelector('#ingForm:not(.oculto)', { timeout: 60000 });
      await pg.fill('#ingUsuario', usuario); await pg.fill('#ingClave', clave);
      if (await pg.$('#ingRecordar')) await pg.setChecked('#ingRecordar', false);
      await pg.click('#btnIngresar');
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
      await esperar(pg, () => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo'));
    }
    async function aCargar(pg) {
      await pg.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado !== 'cerrado' && f.estado !== 'abriendo'; });
    }
    async function captura(pg, nombre, sel) {
      if (!o.capturas) return;
      fs.mkdirSync(o.capturas, { recursive: true });
      const ruta = path.join(o.capturas, nombre + '.png');
      if (sel) { const e = await pg.$(sel); if (e) { await e.scrollIntoViewIfNeeded(); await e.screenshot({ path: ruta }); return; } }
      await pg.screenshot({ path: ruta, fullPage: false });
    }
    // Si hay una ficha abierta, primero «‹ Volver» la cierra (como la persona); después, se busca el expediente y se toca su fila.
    async function abrirFicha(pg, exp) {
      for (let k = 0; k < 3 && await pg.$('#filas tr.det') && await pg.$('#btnVolver:not(.oculto)'); k++) { await pg.click('#btnVolver'); await pg.waitForTimeout(300); }
      await pg.evaluate(() => { if (location.hash.split('?')[0] !== '#expedientes') location.hash = '#expedientes'; });
      await pg.waitForSelector('#buscar', { state: 'visible' });
      await pg.fill('#buscar', exp); await pg.waitForTimeout(500);
      await pg.click('#filas tr.fila >> nth=0');
      await pg.waitForSelector('#filas tr.det', { timeout: 30000 });
    }
    // La pestaña elegida y lo que se ve de cada panel.
    const pestanas = pg => pg.evaluate(() => { const d = document.querySelector('#filas tr.det'); if (!d) return null;
      const ts = [...d.querySelectorAll('[role="tablist"] [role="tab"]')], vis = e => !!(e && e.getClientRects().length);
      return { tabs: ts.map(t => t.textContent), sel: ts.filter(t => t.getAttribute('aria-selected') === 'true').map(t => t.dataset.pest), tabindex: ts.map(t => t.tabIndex),
        foco: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.pest || '' : '', iconos: ts.filter(t => t.querySelector('svg use')).length, datos: vis(d.querySelector('.fi-datos')), docs: vis(d.querySelector('.ficha-docs')),
        lista: [...document.querySelectorAll('#filas tr.fila')].filter(vis).length, y: Math.round(scrollY) }; });
    // El índice como está en la ficha: los saltos (cada uno con sus botones), los tramos y lo que dice arriba.
    const indiceEnPagina = pg => pg.$eval('#filas tr.det .ficha-docs', e => {
      const t = x => (x ? x.textContent : '').replace(/\s+/g, ' ').trim(), tabla = e.querySelector('.ix-tabla'), aviso = e.querySelector('.fd-aviso');
      return { texto: e.textContent, plegado: e.querySelectorAll('details, .plg, .plg-flecha, [aria-expanded]').length,
        avisoAntes: !!(aviso && tabla && (aviso.compareDocumentPosition(tabla) & Node.DOCUMENT_POSITION_FOLLOWING)),
        cabecera: !!(tabla && tabla.querySelector('thead') && getComputedStyle(tabla.querySelector('thead')).display !== 'none'),
        saltos: [...e.querySelectorAll('.ix-saltos .ix-salto')].map(s => ({ nombre: t(s.querySelector('b')), botones: [...s.querySelectorAll('button')].map(t), disabled: [...s.querySelectorAll('button')].every(b => b.disabled) })),
        filas: [...e.querySelectorAll('.ix-tabla tbody tr')].map(tr => ({ d: Number(tr.dataset.d), h: Number(tr.dataset.h), blanco: tr.classList.contains('ix-blanco'), texto: t(tr),
          gris: tr.classList.contains('ix-blanco') && getComputedStyle(tr.querySelector('td')).color !== getComputedStyle(e).color,
          que: tr.cells[1] ? t(tr.cells[1]) : '', fechas: tr.cells[2] ? t(tr.cells[2]) : '', ver: !!tr.querySelector('[data-doc-ver], button[disabled]'),
          ico: (tr.querySelector('svg use') || { getAttribute: () => '' }).getAttribute('href').replace('#ic-', ''),
          ojo: (b => !b || (!!b.querySelector('use[href="#ic-ojo"]') && /Ver la página/.test(b.textContent)))(tr.querySelector('button')) })),
        saltosIco: [...e.querySelectorAll('.ix-saltos .ix-salto b')].every(b => b.querySelector('svg use')) }; });

    // Lo que tiene un expediente en la lista (los íconos debajo del número) y lo que tendría que tener, contado del índice.
    const tiraDe = pg => pg.$eval('#filas tr.fila .fila-tiene', e => [...e.children].map(x => ({ t: x.title, v: x.textContent.replace(x.querySelector('.vh').textContent, ''), ico: x.querySelector('use').getAttribute('href').replace('#ic-', '') })));
    const esperaDe = X => {
      const res0 = X.partes.find(p => p.res), dj0 = X.partes.find(p => p.ddjj != null);
      const todos = X.partes.flatMap(p => p.docs || []), cuenta = ks => todos.filter(y => ks.includes(y.t)).length;
      return [res0 && ['Resolución', 'resolución', 'resol'], (dj0 || todos.some(y => y.t === 'DDJJ_POSESION')) && ['Declaración jurada', 'DJ', 'ddjj'],
        cuenta(['RECIBO', 'BOLETA_TRIBUTO', 'SERVICIO']) && ['Recibos, boletas o facturas', String(cuenta(['RECIBO', 'BOLETA_TRIBUTO', 'SERVICIO'])), 'recibo'],
        cuenta(['BOLETO_COMPRAVENTA', 'CESION_POSESORIA']) && ['Boletos o cesiones', String(cuenta(['BOLETO_COMPRAVENTA', 'CESION_POSESORIA'])), 'boleto'],
        X.partes.reduce((a, p) => a + (p.cedulas || []).length, 0) && ['Cédulas', String(X.partes.reduce((a, p) => a + (p.cedulas || []).length, 0)), 'cedula']].filter(Boolean);
    };
    const igualTira = (tira, espera) => JSON.stringify(tira.map(x => [x.t, x.v, x.ico])) === JSON.stringify(espera);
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
      // En la web, con la planilla: «Lo que todavía puede cambiar» y el acierto se mudan del Resumen a la Planilla.
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(800);
      const mu = await pg.evaluate(() => { const ve = e => !!(e && !e.classList.contains('oculto') && e.offsetParent);
        return { enResumen: !!document.querySelector('#v-resumen #rsBorde'), enPlanilla: !!document.querySelector('#siaBorde #rsBorde'), acierto: ve(document.getElementById('rsAcierto')),
          enlace: ve(document.querySelector('#rsAPlanilla a[data-ir="planilla"]')), enlaceTexto: (document.querySelector('#rsAPlanilla a') || {}).textContent || '', texto: document.getElementById('v-resumen').innerText }; });
      control('web con la planilla: lo que todavía puede cambiar y el acierto salen del Resumen, que deja el enlace «Los controles de la planilla, en Planilla»', !mu.enResumen && mu.enPlanilla && !mu.acierto && mu.enlace
        && mu.enlaceTexto === 'Los controles de la planilla, en Planilla' && !/Lo que todavía puede cambiar|acierta la planilla/.test(mu.texto), JSON.stringify(Object.assign({}, mu, { texto: undefined })));
      await pg.click('#rsAPlanilla a'); await pg.waitForTimeout(600);
      const pl = await pg.evaluate(() => ({ hash: location.hash, borde: (e => e && e.offsetParent ? e.innerText : '')(document.querySelector('#siaBorde #rsBorde')), acierto: document.getElementById('siaCreer').innerText }));
      control('el enlace abre la Planilla, que muestra lo que todavía puede cambiar y cuánto acierta la planilla', pl.hash === '#planilla' && /^Lo que todavía puede cambiar/.test(pl.borde) && /¿Cuánto acierta la planilla\?/.test(pl.acierto) && /en la muestra al azar/.test(pl.acierto), JSON.stringify(pl).slice(0, 300));
      await pg.evaluate(async lista => {
        let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('disco', { create: true });
        for (const r of lista) {
          const partes = r.split('/'); let dir = d;
          for (const p of partes.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
          const bytes = await (await fetch('__pdf/' + r.split('/').map(encodeURIComponent).join('/'))).arrayBuffer();
          const w = await (await dir.getFileHandle(partes[partes.length - 1], { create: true })).createWritable(); await w.write(bytes); await w.close();
        }
      }, locales);
      await aCargar(pg);
      control('sin nada mirado, el recuadro de los documentos no se ve', await pg.$eval('#discoDocs', e => e.classList.contains('oculto')));
      // Sin mirar, la ficha: la pestaña dice «Índice del expediente», sin páginas, y adentro una línea dice por qué.
      await abrirFicha(pg, man.archivos[0].expediente);
      await esperar(pg, () => { const e = document.querySelector('#filas tr.det .ficha-docs .fd-cuerpo'); return e && !/Buscando/.test(e.textContent); }, null, 60000);
      const sm = await pg.evaluate(() => ({ tab: document.querySelector('#filas tr.det [data-pest="indice"]').textContent, txt: document.querySelector('#filas tr.det .ficha-docs').textContent.trim() }));
      control('sin mirar el expediente, la pestaña dice «Índice» y adentro, en una línea, que no se miró', sm.tab === 'Documentos' && /^(No está entre lo mirado del disco|Todavía no se miró el disco de SIPO)\.$/.test(sm.txt), JSON.stringify(sm));
      await pg.click('#btnVolver'); await pg.waitForTimeout(300);
      await aCargar(pg);

      // 2. El diagnóstico de siempre, de todo el disco, despacio.
      await pg.evaluate(() => { document.getElementById('discoMas').open = true; });
      await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.expedientes > 0; });
      await pg.click('[data-disco-modo="todo"]'); await pg.click('[data-disco-vel="despacio"]');
      // Lo mirado le llega a la página como con las reglas disco-7 (sin el dominio de la resolución): ver 2b.
      await pg.evaluate(() => { window.__comoDisco7 = true; });
      let t = Date.now();
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.total > 0 && f.hechos === f.total && f.resumen && f.resumen.firma === f.firma; }, null, 300000);
      const relojDiag = Date.now() - t;
      let f = await foto(pg);
      const regs = await pg.evaluate(() => window.__registros);
      const reglas = [...new Set(Object.values(regs).map(r => r.v))];
      control('el diagnóstico de siempre mira todo, con sus reglas de siempre', f.hechos === man.archivos.length && reglas.length === 1 && reglas[0] === D.VERSION_REGLAS, `${f.hechos} de ${man.archivos.length} · reglas ${reglas.join(', ')}`);
      control('con todo mirado aparece el recuadro, con «Leer los documentos»', await pg.$eval('#discoDocs', e => !e.classList.contains('oculto') && e.offsetHeight > 0)
        && (await pg.$eval('#btnDocsCorrer', b => b.textContent)) === 'Leer los documentos' && f.documentos && f.documentos.hechos === 0, f.documentos && JSON.stringify({ base: f.documentos.base, hechos: f.documentos.hechos }));
      await captura(pg, 'caja_disco_antes_1360_claro', '#cajaDisco');

      // 2b. El dominio de la resolución (disco-8) de lo mirado con disco-7: «Seguir» no vuelve a mirar ningún expediente
      // entero; vuelve a abrir solo las páginas de la resolución leída entera (en las carpetas de caras, solo esos archivos).
      // (disco-9: también la leída incompleta se vuelve a leer por texto, solo sus páginas; el dominio, solo la leída entera.)
      const reg7 = Object.values(regs).filter(r => r.estado === 'ok' && r.resolucion), enteras7 = reg7.filter(r => r.resolucion.lectura === 'completa');
      f = await foto(pg);
      const est7 = await pg.evaluate(() => ({ boton: document.getElementById('btnDiscoCorrer').textContent, linea: (document.getElementById('discoDominio') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim() }));
      control('lo mirado con disco-7: nada para volver a mirar entero; el panel dice cuántas resoluciones para volver a leer por texto, y el botón dice «Seguir»',
        reg7.length > 1 && f.hechos === f.total && !f.reglasViejas && f.dominioFaltan === reg7.length && est7.boton === 'Seguir' && est7.linea === `· ${reg7.length} resoluciones para volver a leer por texto (solo sus páginas)`,
        `${reg7.length} con resolución · ${JSON.stringify({ faltan: f.dominioFaltan, viejas: f.reglasViejas })} · ${est7.boton} · ${est7.linea}`);
      const mandadosAntes = await pg.evaluate(() => window.__mandados);
      await pg.evaluate(() => { window.__comoDisco7 = false; });
      t = Date.now();
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && !f.dominioFaltan && f.resumen && f.resumen.firma === f.firma; }, null, 120000);
      const relojDominio = Date.now() - t;
      const dm = await pg.evaluate(() => window.__dominioMandados), d7 = await pg.evaluate(() => ({ mandados: window.__mandados, regs: window.__registros, orig: window.__dominioOriginal }));
      const porRuta7 = new Map(reg7.map(r => [r.ruta, r])), sobran = dm.filter(x => !porRuta7.has(x.ruta));
      // De una carpeta de caras, un archivo por página de la resolución; de un PDF solo (o una carpeta de un archivo), ese.
      const malArch = dm.filter(x => { const r = porRuta7.get(x.ruta); return !r || x.archivos.some(n => !/\.pdf$/i.test(n))
        || (x.todos ? x.archivos.length !== r.archivos : x.archivos.length > Math.min(x.necesarias, r.carpeta ? r.archivos : 1) || !x.archivos.length); });
      const enviados = dm.reduce((n, x) => n + x.archivos.length, 0), deEsas = reg7.reduce((n, r) => n + (r.carpeta ? r.archivos : 1), 0);
      control('«Seguir»: ningún expediente se vuelve a mirar entero; al proceso van solo los archivos con las páginas de la resolución (la carpeta con una cara dañada, entera)',
        d7.mandados === mandadosAntes && dm.length === reg7.length && new Set(dm.map(x => x.ruta)).size === dm.length && !sobran.length && !malArch.length && enviados < deEsas / 3,
        `${dm.length} de ${reg7.length} · ${enviados} archivos de ${deEsas} · enteros: ${d7.mandados - mandadosAntes} · ${relojDominio} ms · mal: ${JSON.stringify(malArch.slice(0, 2).map(x => [x.ruta, x.archivos.length, x.necesarias, x.todos, (porRuta7.get(x.ruta) || {}).archivos]))}`);
      const distintos = reg7.filter(r => { const n = d7.regs[r.ruta]; return !n || n.v !== 'disco-7' || JSON.stringify(n.resolucion.dominio) !== JSON.stringify(d7.orig[r.ruta]); });
      const conMat = reg7.filter(r => d7.orig[r.ruta] && d7.orig[r.ruta].matriculas.length && d7.orig[r.ruta].afectacion).length;
      control('el dominio de cada una es el mismo que da mirarlo de nuevo con disco-8, y el registro conserva su versión (los documentos no se vuelven a leer por eso)',
        !distintos.length && conMat > 0, `distintos: ${distintos.length} · con matrícula y afectación: ${conMat}`);
      f = await foto(pg);
      const t18 = f.resumen && f.resumen.texto ? f.resumen.texto.slice(f.resumen.texto.indexOf('\n18. ')) : '';
      control('el resumen suma el punto 18 (solo cifras, sin nada por leer) y pasa el control con los titulares guardados',
        f.resumen.ok && /^\n18\. Dominio en la resolución leída por texto/.test(t18) && t18.includes(`- Resoluciones leídas enteras por texto: ${enteras7.length} · con el dominio leído: ${enteras7.length}\n`) && D.controlResumen(f.resumen.texto).ok,
        t18.split('\n').slice(2, 5).join(' | '));
      // Antes de leer los documentos, la ficha: el índice ya tiene lo del diagnóstico (la resolución, las páginas en blanco),
      // y una línea dice que los documentos todavía no se leyeron por texto.
      await abrirFicha(pg, man.archivos[0].expediente);
      await esperar(pg, () => !!document.querySelector('#filas tr.det .ficha-docs table tbody tr'), null, 60000);
      await pg.click('#filas tr.det [data-pest="indice"]'); await pg.waitForTimeout(150);
      const X0 = await pg.evaluate(e => window.PIERRI_WEB.disco.documentos(e), man.archivos[0].expediente), sd = await indiceEnPagina(pg);
      const tab0 = await pg.$eval('#filas tr.det [data-pest="indice"]', b => b.textContent);
      control('con el diagnóstico y sin los documentos leídos, el índice tiene lo del diagnóstico y lo dice en una línea', tab0 === `Documentos · ${X0.total} págs.` && /todavía no se leyeron por texto: el índice tiene lo del diagnóstico/.test(sd.texto)
        && sd.filas.length > 0 && sd.filas[sd.filas.length - 1].h >= X0.total - 2 && !/El documento con la fecha más antigua/.test(sd.texto), `${tab0} · ${sd.filas.length} tramos · ${sd.filas.slice(0, 4).map(f => f.texto).join(' | ')}`);
      await pg.click('#filas tr.det [data-pest="datos"]');
      await pg.click('#btnVolver'); await pg.waitForTimeout(300);
      await aCargar(pg);

      // 3. La pasada de los documentos: pausar a mitad de camino y seguir, sin repetir ninguno.
      await pg.click('[data-docs-modo="todo"]');
      await pg.evaluate(() => { window.__docsDemora = 250; });
      t = Date.now();
      await pg.click('#btnDocsCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.que === 'docs' && f.documentos.hechos >= 6; }, null, 120000);
      await captura(pg, 'documentos_leyendo_1360_claro', '#discoDocs');
      await pg.click('#btnDocsPausar');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && !f.que; }, null, 60000);
      f = await foto(pg);
      const enPausa = f.documentos.hechos;
      control('«Pausar» para la pasada a mitad de camino, con lo leído guardado', enPausa >= 6 && enPausa < f.documentos.total && /En pausa/.test(f.mensaje) && (await pg.$eval('#btnDocsCorrer', b => b.textContent)) === 'Seguir',
        `${enPausa} de ${f.documentos.total} · ${f.mensaje}`);
      // Mientras sigue, en la lista: un expediente con recibos o boletos que todavía no se leyó gana sus íconos solo, sin
      // tocar nada (antes quedaban los de antes hasta volver a dibujar la lista).
      const leidosAntes = Object.keys(await pg.evaluate(() => window.__docsMandados));
      const conAportes = man.archivos.filter(a => (a.documentos || []).some(d => ['RECIBO', 'BOLETA_TRIBUTO', 'SERVICIO', 'BOLETO_COMPRAVENTA', 'CESION_POSESORIA'].includes(d.tipo)))
        .filter(a => !leidosAntes.some(r => r.endsWith(a.archivo))).sort((a, b) => (a.archivo < b.archivo ? -1 : 1));
      const vigilado = conAportes[Math.floor(conAportes.length * 2 / 3)];
      await pg.evaluate(() => { window.__docsDemora = 400; });
      const t2 = Date.now();
      await pg.click('#btnDocsCorrer');
      if (vigilado) {
        await pg.evaluate(() => { location.hash = '#expedientes'; });
        await pg.waitForSelector('#buscar', { state: 'visible' });
        await pg.fill('#buscar', vigilado.expediente); await pg.waitForTimeout(500);
        const antesT = await tiraDe(pg), leidoYa = await pg.evaluate(a => Object.keys(window.__docsMandados).some(r => r.endsWith(a)), vigilado.archivo);
        let durante = null;
        await esperar(pg, () => { const e = document.querySelector('#filas tr.fila .fila-tiene'); return e && e.querySelector('use[href="#ic-recibo"], use[href="#ic-boleto"]'); }, null, 120000)
          .then(async () => { durante = await pg.evaluate(() => window.PIERRI_WEB.disco.foto().que); }).catch(() => {});
        const X1 = await pg.evaluate(e => window.PIERRI_WEB.disco.documentos(e), vigilado.expediente);
        const despues = await tiraDe(pg);
        control('durante la pasada, la lista suma sola los íconos de lo que se va leyendo (recibos, boletos), sin tocar nada',
          !leidoYa && !antesT.some(x => ['recibo', 'boleto'].includes(x.ico)) && durante === 'docs' && igualTira(despues, esperaDe(X1)),
          `${vigilado.expediente}: antes ${antesT.map(x => x.ico).join(',') || 'nada'} · después ${despues.map(x => x.ico + (x.v && x.ico !== 'resol' && x.ico !== 'ddjj' ? x.v : '')).join(',')} · la pasada ${durante === 'docs' ? 'seguía' : 'ya había terminado'}`);
      } else control('durante la pasada, la lista suma sola los íconos de lo que se va leyendo (recibos, boletos), sin tocar nada', false, 'no quedó ningún expediente con recibos o boletos sin leer');
      await pg.evaluate(() => { window.__docsDemora = 0; });
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && !f.que && f.documentos.hechos === f.documentos.total && f.resumen && f.resumen.firma === f.firma; }, null, 300000);
      const relojDocs = Date.now() - t2;
      await aCargar(pg);
      f = await foto(pg);
      const mandados = await pg.evaluate(() => window.__docsMandados), archivosDocs = await pg.evaluate(() => window.__docsArchivos);
      const repetidos = Object.entries(mandados).filter(([, n]) => n > 1);
      control('«Seguir» termina sin volver a leer ningún expediente', f.documentos.hechos === man.archivos.length && !repetidos.length && /Terminó de leer los documentos/.test(f.mensaje),
        `${f.documentos.hechos} leídos · ${Object.keys(mandados).length} mandados al proceso · repetidos: ${repetidos.length} · ${f.mensaje}`);
      const conMal = new Set(Object.values(regs).filter(x => x.archivos_mal).map(x => x.ruta));
      const porRutaDocs = await pg.evaluate(() => window.__docsArchivosPor);
      const pdfTotal = locales.filter(r => /\.pdf$/i.test(r)).length;
      const dorsos = Object.entries(porRutaDocs).filter(([ruta]) => !conMal.has(ruta)).reduce((n, [, l]) => n + l.filter(x => /Dorso/.test(x)).length, 0);
      const todosMal = [...conMal].every(ruta => (porRutaDocs[ruta] || []).length === Object.values(regs).find(x => x.ruta === ruta).archivos);
      control('al proceso le llegan solo los archivos con texto: ningún dorso y nada que no sea PDF (salvo la carpeta con una cara dañada, que va entera)',
        archivosDocs.length > 0 && archivosDocs.length < pdfTotal / 1.5 && archivosDocs.every(n => /\.pdf$/i.test(n)) && dorsos === 0 && conMal.size > 0 && todosMal,
        `${archivosDocs.length} de ${pdfTotal} PDF · dorsos: ${dorsos} · con una cara dañada (se abren todos sus archivos): ${conMal.size}`);

      // 4. Lo leído contra la verdad del manifiesto, y lo que tarda en Chromium.
      const leido = await pg.evaluate(async exps => { const out = {}; for (const e of exps) out[e] = await window.PIERRI_WEB.disco.documentos(e); return out; }, [...porExp.keys()]);
      const suma = { docs: 0, tipo: 0, fechas: 0, fechaOk: 0, rolOk: 0, persona: 0, personaOk: 0, de_mas: 0 }, fallas = [];
      for (const [e, x] of Object.entries(leido)) {
        const fila = porExp.get(e), docs = [];
        for (const p of (x && x.partes) || []) for (const y of p.docs || []) docs.push(Object.assign({}, y, { d: p.desde + y.d, h: p.desde + y.h }));
        const ev = evaluar({ docs }, fila);
        for (const k of Object.keys(suma)) suma[k] += ev[k] || 0;
        fallas.push(...ev.fallas.map(t => `${e}: ${t}`));
      }
      const r = (a, b) => (b ? a / b : 1);
      control('lo leído coincide con la verdad del manifiesto (tipo, fecha, rol y persona)',
        r(suma.tipo, suma.docs) >= UMBRALES.tipo && r(suma.fechaOk, suma.fechas) >= UMBRALES.fecha && r(suma.rolOk, suma.fechas) >= UMBRALES.rol && r(suma.personaOk, suma.persona) >= UMBRALES.persona && suma.docs === docsVerdad,
        `${suma.docs} documentos · tipo ${suma.tipo} · fechas ${suma.fechaOk} de ${suma.fechas} (con su rol ${suma.rolOk}) · persona ${suma.personaOk} de ${suma.persona} · de más ${suma.de_mas}${fallas.length ? ' · ' + fallas.slice(0, 3).join(' | ') : ''}`);
      const msD = await pg.evaluate(() => { const D = window.PIERRI_WEB.disco.foto().documentos; return D.msExpediente; });
      const msDiag = Object.values(regs).filter(x => x.estado === 'ok' && x.ms && x.ms.total > 0).map(x => x.ms.total);
      const promDiag = msDiag.reduce((a, b) => a + b, 0) / Math.max(1, msDiag.length);
      console.log(`      medición en Chromium ${nav.version()} (un proceso, «Despacio»): diagnóstico ${Math.round(promDiag)} ms por expediente (reloj ${(relojDiag / 1000).toFixed(1)} s), documentos ${Math.round(msD || 0)} ms por expediente`
        + ` (reloj de la segunda parte ${(relojDocs / 1000).toFixed(1)} s) · para 35.007 expedientes: diagnóstico ${(promDiag * 35007 / 3.6e6).toFixed(1)} h, documentos ${((msD || 0) * 35007 / 3.6e6).toFixed(1)} h`);

      // 5. Cifrado en esta computadora y en el sistema.
      await esperar(pg, () => { const s = window.PIERRI_WEB.disco.foto().sistema; return s.documentos === 0 && s.expedientes === 0 && s.estado === 'listo'; }, null, 120000);
      const base = await pg.evaluate(() => new Promise((ok, mal) => {
        const q = indexedDB.open('pierri_disco_docs');
        q.onerror = () => mal(q.error);
        q.onsuccess = () => {
          const db = q.result, t = db.transaction(['documentos', 'subir'], 'readonly'), v = t.objectStore('documentos').getAll(), k = t.objectStore('documentos').getAllKeys(), s = t.objectStore('subir').count();
          t.oncomplete = () => { const legible = /0535|PRUEBA|BOLETO|\.pdf|"ruta"|EXPEDIENTES/i;
            ok({ n: v.result.length, sobres: v.result.filter(x => x && x.iv instanceof Uint8Array && x.iv.length === 12 && x.datos instanceof Uint8Array && Object.keys(x).length === 2).length,
              legibles: v.result.filter(x => x && x.datos && legible.test(Array.from(x.datos, b => String.fromCharCode(b)).join(''))).length + k.result.filter(x => legible.test(String(x))).length, subir: s.result });
            db.close(); };
        };
      }));
      control('en IndexedDB («pierri_disco_docs») todo cifrado, sin nada legible, y nada pendiente de subir', base.n === man.archivos.length && base.sobres === base.n && !base.legibles && base.subir === 0, JSON.stringify(base));
      const ramaDisco = G.arbolDe('disco'), partesDocs = [...ramaDisco.keys()].filter(k => k.startsWith('datos/disco/documentos/'));
      const legibleSis = [...ramaDisco.values()].filter(b => /0535|PRUEBA|BOLETO|EXPEDIENTES|\.pdf/i.test(b.toString('utf8'))).length;
      const principal = [...G.arbolDe('main').keys()].filter(k => /documentos/.test(k));
      control('en el sistema, las partes de los documentos van cifradas a la rama «disco» y nada a la principal', partesDocs.length >= 1 && !legibleSis && !principal.length
        && G.mensajes.filter(m => /^Diagnóstico del disco/.test(m)).length > 0, `${partesDocs.length} partes · legibles ${legibleSis}`);

      // 6. El resumen: el punto 15, solo cifras, y su control.
      const res = f.resumen;
      control('el resumen suma el punto 15 (documentos leídos por texto) y pasa el control', res && res.ok && /\n15\. Documentos leídos por texto/.test(res.texto) && D.controlResumen(res.texto).ok
        && /Páginas sin texto útil/.test(res.texto) && /antes del corte del criterio configurado \(año 2006\)/.test(res.texto), res && res.ok ? (res.texto.split('\n15. ')[1] || '').split('\n').slice(0, 3).join(' | ').slice(0, 260) : JSON.stringify(res && res.problemas));
      await captura(pg, 'caja_disco_despues_1360_claro', '#cajaDisco');

      // 6b. Al entrar de nuevo, la base del disco tarda en abrir (como con 35.007 expedientes) y la lista se dibuja antes, y
      // se vuelve a dibujar mientras abre: cuando termina de abrir, la lista tiene los íconos de lo que tiene cada expediente.
      {
        const e6 = man.archivos.find(a => (a.documentos || []).some(d => ['RECIBO', 'BOLETO_COMPRAVENTA'].includes(d.tipo))) || man.archivos[0];
        const X6 = await pg.evaluate(e => window.PIERRI_WEB.disco.documentos(e), e6.expediente);
        // Se entra con la lista a la vista (#expedientes, como quien recarga la página ahí): la lista pide lo que tiene cada
        // expediente y empieza a abrir lo mirado; en el medio se vuelve a dibujar (los emplazados, la búsqueda).
        await pg.evaluate(() => sessionStorage.setItem('__demoraDescifrar', '1500'));
        await ingresar(pg, USUARIO, CLAVE, '#expedientes');
        await pg.waitForSelector('#buscar', { state: 'visible' });
        // Con la base a medio abrir (ya abierta en IndexedDB, los registros todavía descifrándose), quien pregunta espera.
        await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'abriendo', null, 60000);
        const abriendo = await pg.evaluate(() => window.PIERRI_WEB.disco.foto().estado);
        const enMedio = pg.evaluate(e => window.PIERRI_WEB.disco.tienen([e]), e6.expediente);
        await pg.fill('#buscar', e6.expediente.slice(0, 8)); await pg.waitForTimeout(200);
        await pg.fill('#buscar', e6.expediente); await pg.waitForTimeout(200);
        const t6 = (await enMedio)[e6.expediente] || null, e6t = esperaDe(X6);
        control('preguntar lo que tiene un expediente mientras se abre lo mirado espera a que termine (no devuelve vacío)',
          !!t6 && !!t6.recibos === e6t.some(x => x[2] === 'recibo') && !!t6.boletos === e6t.some(x => x[2] === 'boleto') && t6.res === e6t.some(x => x[2] === 'resol'), JSON.stringify(t6));
        await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'listo', null, 120000);
        let tira6 = [];
        await esperar(pg, n => { const e = document.querySelector('#filas tr.fila .fila-tiene'); return e && e.children.length >= n; }, esperaDe(X6).length, 15000).catch(() => {});
        tira6 = await tiraDe(pg);
        control('con la lista dibujada antes de que termine de abrir lo mirado, cuando termina de abrir aparecen los íconos de lo que tiene cada expediente',
          abriendo !== 'listo' && igualTira(tira6, esperaDe(X6)), `al dibujar: ${abriendo} · ${JSON.stringify(tira6.map(x => x.ico + (x.v && !['resol', 'ddjj'].includes(x.ico) ? x.v : '')))} · esperaba ${JSON.stringify(esperaDe(X6).map(x => x[2] + (['resol', 'ddjj'].includes(x[2]) ? '' : x[1])))}`);
        await pg.evaluate(() => sessionStorage.removeItem('__demoraDescifrar'));
        await aCargar(pg);
      }

      // 7. Revisar a ojo: el grupo G.
      await pg.evaluate(() => { document.getElementById('discoOjo').open = true; });
      await esperar(pg, () => document.querySelectorAll('#ojoGrupos .ojo-caso').length > 0, null, 120000);
      const g = await pg.evaluate(() => { const s = document.querySelector('#ojoGrupos [data-ojo-g="G"]'); return s ? { casos: [...s.querySelectorAll('[data-ojo-id]')].map(li => li.dataset.ojoId), titulo: s.querySelector('h3').textContent, q: s.querySelector('.ojo-q').textContent } : null; });
      control('«Revisar a ojo» suma el grupo G, con hasta 10 documentos y la pregunta por el tipo y la fecha', g && g.casos.length >= 1 && g.casos.length <= D.CUPOS_REVISION.G && /el tipo y la fecha/.test(g.titulo) && /^¿Es /.test(g.q), g ? `${g.casos.length} casos · ${g.q}` : 'sin el grupo');
      if (g && g.casos.length) {
        const id = g.casos[0], [, exp, desde] = id.split('|');
        await pg.click(`#ojoGrupos [data-ojo-id="${id}"] [data-ojo-ver]`);
        await esperar(pg, n => { const c = document.querySelector('#ojoHoja canvas'); return c && Number(c.dataset.pagina) === n; }, Number(desde) + 1, 60000);
        const verdad = (porExp.get(exp).documentos || []).find(d => d.pagina === Number(desde) + 1);
        control('«Ver la página» de un caso G muestra la página del documento, que en la verdad es de ese tipo', !!verdad && g.q.toLowerCase().includes(require('../pierri_documentos.js').nombreTipo(verdad.tipo).toLowerCase().split(' ')[0]), verdad ? `${verdad.tipo} en la página ${verdad.pagina}` : 'sin verdad en esa página');
        await captura(pg, 'revisar_a_ojo_G_1360_claro', `#ojoGrupos [data-ojo-id="${id}"]`);
        await pg.click('#ojoVisor [data-ojo-r="si"]');
        await esperar(pg, i => (document.querySelector(`#ojoGrupos [data-ojo-id="${i}"] .ojo-est`) || {}).textContent === 'Sí', id);
        // Al recargar, la respuesta sigue.
        await ingresar(pg, USUARIO, CLAVE);
        await aCargar(pg);
        await pg.evaluate(() => { document.getElementById('discoOjo').open = true; });
        await esperar(pg, i => (document.querySelector(`#ojoGrupos [data-ojo-id="${i}"] .ojo-est`) || {}).textContent === 'Sí', id, 120000);
        control('la respuesta del grupo G queda al recargar', true);
        await pg.click('#btnDiscoResumen');
        await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.resumen && f.resumen.firma === f.firma && !(f.avance && f.avance.que === 'resumen'); }, null, 120000);
        const t14 = (await foto(pg)).resumen.texto;
        control('el punto 14 cuenta la respuesta del grupo G, sin expedientes ni páginas', /- G\. Documento leído por texto: ¿el tipo y la fecha están bien\?: [\d.]+ casos? \(de [\d.]+\) · sí 1 /.test(t14) && D.controlResumen(t14).ok, (t14.match(/- G\..*/) || [''])[0]);
      }

      // 8. La ficha de Expedientes, en el lugar: las pestañas «Datos» e «Índice del expediente (N págs.)»; en el índice, a la
      // vista, los saltos, la aclaración, los indicios y cada tramo de páginas en orden, con «Ver la página».
      const conDocs = man.archivos.find(a => (a.documentos || []).some(d => d.tipo === 'BOLETO_COMPRAVENTA') && (a.documentos || []).length >= 3) || man.archivos.find(a => (a.documentos || []).length);
      await abrirFicha(pg, conDocs.expediente);
      await esperar(pg, () => !!document.querySelector('#filas tr.det .ficha-docs table tbody tr'), null, 60000);
      // Lo que el sistema sabe de ese expediente (lo mismo que dibuja la ficha), para contar aparte.
      const X = await pg.evaluate(e => window.PIERRI_WEB.disco.documentos(e), conDocs.expediente);
      let P = await pestanas(pg);
      const fd = await indiceEnPagina(pg);
      control('la ficha abre en el lugar (con su fila), con tres pestañas, con su ícono: «Datos» (elegida), «Requisitos» e «Índice · N págs.», N las páginas del expediente',
        P && P.tabs.length === 3 && P.tabs[0] === 'Datos' && /^Requisitos/.test(P.tabs[1]) && P.tabs[2] === `Documentos · ${X.total} págs.` && X.total > 0 && P.sel.join() === 'datos' && P.tabindex.join() === '0,-1,-1' && P.datos && !P.docs && P.lista === 1 && P.iconos === 3, JSON.stringify(P));
      await captura(pg, 'ficha_pestana_datos_1360_claro');
      // Con el teclado: la flecha a la izquierda pasa (dando la vuelta) al índice (con el foco), Inicio vuelve a «Datos», Fin al índice.
      await pg.focus('#filas tr.det [data-pest="datos"]'); await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(120);
      P = await pestanas(pg);
      const k1 = P.sel.join() === 'indice' && P.foco === 'indice' && P.docs && !P.datos && P.tabindex.join() === '-1,-1,0';
      await pg.keyboard.press('Home'); await pg.waitForTimeout(120); const P2 = await pestanas(pg);
      await pg.keyboard.press('End'); await pg.waitForTimeout(120); const P3 = await pestanas(pg);
      control('las pestañas andan con el teclado (flechas, Inicio y Fin), con el foco en la elegida', k1 && P2.sel.join() === 'datos' && P2.datos && P3.sel.join() === 'indice' && P3.docs && P3.foco === 'indice', JSON.stringify([P, P2, P3]));
      // De dónde sale el resultado de ese expediente: la estimación o, si el disco leyó su resolución, la del disco (17/12/2026).
      const fuenteDocs = await pg.evaluate(e => window.PIERRI_WEB.api('/api/datos').then(d => { const r = d.registros.find(x => x.derivado && x.derivado.expediente === e && !x.derivado.sigue_estimada); return r ? r.fuente : null; }), conDocs.expediente);
      const manda = { planilla: 'la estimación de la planilla', disco: 'la resolución leída en el disco de SIPO' }[fuenteDocs] || 'la resolución';
      control('en el índice, a la vista y sin nada plegado: la aclaración (el resultado sigue siendo el de la estimación o el de la resolución del disco) y los indicios propuestos, arriba de los tramos',
        fd.plegado === 0 && /Propuesta para revisar/.test(fd.texto) && fd.texto.includes(`El resultado sigue siendo el de ${manda}.`) && /El documento con la fecha más antigua/.test(fd.texto) && fd.avisoAntes, `${fd.plegado} plegados`);
      // El orden: los tramos cubren todas las páginas, en orden y sin huecos ni encimarse; en blanco, juntos en una línea gris.
      const blancasX = X.partes.reduce((a, p) => a + [...(p.pags || '')].filter(c => c === 'b').length, 0);
      // Las páginas en blanco sueltas (un dorso entre dos páginas con algo) no llevan renglón: se cuentan en una línea al pie.
      const cs = X.partes.map(p => p.pags || '').join(''), suelta = i => cs[i] === 'b' && cs[i - 1] !== 'b' && cs[i + 1] !== 'b';
      const vistas = new Array(X.total).fill(0); fd.filas.forEach(f => { for (let i = f.d; i <= f.h; i++) vistas[i]++; });
      const huecos = vistas.map((v, i) => v ? null : i).filter(i => i != null), nSueltas = Number((fd.texto.match(/Además, (\d+) páginas? en blanco sueltas?/) || [])[1] || 0);
      const okOrden = fd.filas.length > 0 && fd.filas.every((f, i) => f.h >= f.d && (!i || f.d > fd.filas[i - 1].h)) && vistas.every(v => v <= 1) && huecos.every(suelta) && huecos.length === nSueltas;
      control('el índice va en el orden de las páginas, un renglón por tramo; sin renglón, solo las páginas en blanco sueltas, contadas al pie', okOrden, `${fd.filas.length} tramos · ${X.total} páginas · ${huecos.length} sueltas (al pie: ${nSueltas})`);
      const blancos = fd.filas.filter(f => f.blanco), juntos = fd.filas.every((f, i) => !i || !(f.blanco && fd.filas[i - 1].blanco));
      // Una página en blanco suelta (el dorso de una foja) va con la de antes; dos o más seguidas, en una línea gris aparte.
      const corridas = X.partes.reduce((a, p) => a + ((p.pags || '').match(/bb+/g) || []).length, 0);
      control('los tramos en blanco van juntos, en una sola línea gris («págs. a–b en blanco»), sin dos seguidas', (blancos.length > 0 || !corridas) && juntos
        && blancos.every(f => /^págs\. [\d.]+–[\d.]+ en blanco$/.test(f.texto) && f.gris && f.h > f.d)
        && blancos.reduce((a, f) => a + f.h - f.d + 1, 0) <= blancasX, `${blancos.length} líneas (${corridas} corridas de dos o más) · ${blancos.reduce((a, f) => a + f.h - f.d + 1, 0)} de ${blancasX} páginas en blanco · ${fd.filas.length} tramos de ${X.total} páginas · ${blancos.slice(0, 3).map(f => f.texto).join(' | ')}`);
      const W = await pg.evaluate(() => innerWidth);
      const filaDoc = fd.filas.find(f => !f.blanco && /\d{2}\/\d{4}|\d{4} \(/.test(f.fechas));
      control('cada tramo dice qué es, con el ícono de su tipo, sus fechas y su rol, lo que menciona y el ojo de «Ver la página» (los en blanco, con el ícono punteado)', !!filaDoc && (fd.cabecera || W < 600) && fd.filas.filter(f => !f.blanco).every(f => f.que && f.ver && f.ico && f.ojo) && fd.filas.filter(f => f.blanco).every(f => f.ico === 'blanco') && fd.saltosIco, filaDoc && JSON.stringify(filaDoc));
      // Los saltos: la resolución, la declaración jurada, las cédulas y los aportados con fecha; solo los que hay.
      const res0 = X.partes.find(p => p.res), dj0 = X.partes.find(p => p.ddjj != null), ced = X.partes.some(p => (p.cedulas || []).length);
      const S = fd.saltos, de = n => S.find(s => s.nombre === n);
      const pags = (a, b) => a === b ? `pág. ${a + 1}` : `págs. ${a + 1}–${b + 1}`;
      control('arriba, los saltos a lo más buscado, cada uno con su página: «Resolución · págs. a–b», «Declaración jurada · pág. n» y los documentos con fecha; solo los que hay',
        !!res0 === !!de('Resolución') && (!res0 || de('Resolución').botones[0] === pags(res0.desde + res0.res.desde, res0.desde + res0.res.hasta)) && !!dj0 === !!de('Declaración jurada') && !!ced === !!de('Cédulas')
        && S.length >= 2 && S.every(s => s.botones.length && s.botones.every(b => /^págs?\. /.test(b))) && S.some(s => s.nombre === 'Boleto de compraventa'), JSON.stringify(S));
      // «Ver la página» va a la página correcta: desde el salto de la resolución y desde un renglón del índice.
      if (res0) {
        await pg.click('#filas tr.det .ix-saltos .ix-salto:first-child button');
        const pr = res0.desde + res0.res.desde + 1;
        await esperar(pg, n => { const c = document.querySelector('#filas tr.det .fd-visor canvas'); return c && Number(c.dataset.pagina) === n; }, pr, 60000);
        control('el salto «Resolución» abre «Ver la página» en su primera página', /es de este documento/.test(await pg.$eval('#filas tr.det .fd-visor .ojo-arch', e => e.textContent)), `página ${pr}`);
      }
      const v = (conDocs.documentos || [])[0];
      const fv = fd.filas.find(f => !f.blanco && f.d <= v.pagina - 1 && v.pagina - 1 <= f.h);
      await pg.click(`#filas tr.det .ix-tabla tr[data-d="${fv.d}"] [data-doc-ver]`);
      await esperar(pg, n => { const c = document.querySelector('#filas tr.det .fd-visor canvas'); return c && Number(c.dataset.pagina) === n; }, fv.d + 1, 60000);
      control('«Ver la página» de un renglón dibuja la primera página de ese tramo, leída del disco', /es de este documento/.test(await pg.$eval('#filas tr.det .fd-visor .ojo-arch', e => e.textContent)), `${fv.texto}`);
      await pg.click('#filas tr.det .fd-visor [data-docv="0"]'); await pg.waitForTimeout(150);
      for (const [ancho, oscuro] of [[1360, false], [1360, true], [390, false], [390, true]]) {
        await pg.setViewportSize({ width: ancho, height: 950 });
        await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' });
        await pg.waitForTimeout(250);
        const ancha = await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
        if (ancho === 390) control(`a 390 px${oscuro ? ', en oscuro' : ''}, la ficha no se sale de la pantalla`, ancha);
        for (const k of ['datos', 'indice']) {
          await pg.click(`#filas tr.det [data-pest="${k}"]`); await pg.evaluate(() => window.scrollTo(0, 0)); await pg.waitForTimeout(300);
          await captura(pg, `ficha_pestana_${k}_${ancho}_${oscuro ? 'oscuro' : 'claro'}`);
        }
      }
      await pg.setViewportSize({ width: 1360, height: 950 }); await pg.emulateMedia({ colorScheme: 'light' });
      // En la lista, debajo del número: lo que tiene el expediente, con su cantidad, contado como el índice.
      await pg.click('#btnVolver'); await pg.waitForTimeout(300);
      await esperar(pg, () => { const e = document.querySelector('#filas tr.fila .fila-tiene'); return e && e.children.length > 1; }, null, 30000).catch(() => {});
      const tira = await tiraDe(pg), espera = esperaDe(X);
      control('en la lista, debajo del número, lo que tiene el expediente con su ícono y su cantidad (resolución, DJ, recibos, boletos, cédulas), contado bien',
        igualTira(tira, espera), `${JSON.stringify(tira)} · esperaba ${JSON.stringify(espera)}`);
      await captura(pg, 'lista_tira_1360_claro');
      await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(300);
      // «Desde cada búsqueda»: el próximo expediente abre en la última pestaña elegida (el índice); después, «Datos» de nuevo.
      const otro = man.archivos.find(a => a.expediente !== conDocs.expediente).expediente;
      await abrirFicha(pg, otro); await pg.waitForTimeout(200);
      P = await pestanas(pg);
      await pg.click('#filas tr.det [data-pest="datos"]'); await pg.waitForTimeout(100);
      await abrirFicha(pg, conDocs.expediente); await pg.waitForTimeout(200);
      const P4 = await pestanas(pg);
      control('al abrir otro expediente desde la búsqueda, la ficha abre en la última pestaña elegida (y vuelve a «Datos» si se eligió «Datos»)', P.sel.join() === 'indice' && P.docs && P4.sel.join() === 'datos' && P4.datos, JSON.stringify([P.sel, P4.sel]));
      await pg.setViewportSize({ width: 1360, height: 950 }); await pg.emulateMedia({ colorScheme: 'light' });
      await pg.evaluate(() => { location.hash = '#cargar'; }); await pg.waitForTimeout(300);
      for (const [ancho, oscuro] of [[1360, true], [390, false], [390, true]]) {
        await pg.setViewportSize({ width: ancho, height: 950 }); await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' }); await pg.waitForTimeout(250);
        await captura(pg, `caja_documentos_${ancho}_${oscuro ? 'oscuro' : 'claro'}`, '#discoDocs');
      }
      await pg.setViewportSize({ width: 1360, height: 950 }); await pg.emulateMedia({ colorScheme: 'light' });

      // 9. Consulta no la ve.
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: 'consulta', nombre: 'Consulta de prueba', rol: 'veedor', clave: 'clave-de-consulta-1' }) }));
      const pgC = await ctx.newPage(); vigilar(pgC, 'Consulta');
      await ingresar(pgC, 'consulta', 'clave-de-consulta-1');
      await abrirFicha(pgC, conDocs.expediente);
      await pgC.waitForTimeout(600);
      control('Consulta no tiene la pestaña «Índice del expediente» (ni pestañas: ve los datos)', await pgC.$('#filas tr.det .fi-datos') && !(await pgC.$('#filas tr.det [role="tab"]')) && !(await pgC.$('#filas tr.det .ficha-docs')));
      await pgC.close();

      // 10. Otra computadora de administración, sin el disco: trae lo leído del sistema y lo ve en la ficha.
      ctxB = await contexto(false);
      const pgB = await ctxB.newPage(); vigilar(pgB, 'computadora B');
      await ingresar(pgB, USUARIO, CLAVE);
      // El permiso de GitHub se carga en cada computadora (Configuración).
      await pgB.evaluate(() => window.PIERRI_WEB.api('/api/web/token', { method: 'POST', body: JSON.stringify({ token: 'token-falso-de-prueba' }) }));
      await aCargar(pgB);
      await esperar(pgB, n => { const f = window.PIERRI_WEB.disco.foto(); return f.documentos && f.documentos.leidos === n && f.sistema.estado === 'listo'; }, man.archivos.length, 120000)
        .catch(async e => { const x = await foto(pgB); console.log('      computadora B: ' + JSON.stringify({ estado: x.estado, mirados: x.mirados, documentos: x.documentos, sistema: x.sistema })); throw e; });
      const fB = await foto(pgB);
      control('otra computadora trae lo leído del sistema: las mismas cifras, y sin el disco no puede leer', fB.documentos.docs === f.documentos.docs && fB.sinDiscoAca && await pgB.$eval('#btnDocsCorrer', b => b.disabled),
        `${fB.documentos.leidos} expedientes, ${fB.documentos.docs} documentos (en A: ${f.documentos.docs})`);
      await abrirFicha(pgB, conDocs.expediente);
      await esperar(pgB, () => !!document.querySelector('#filas tr.det .ficha-docs table tbody tr'), null, 60000);
      await pgB.click('#filas tr.det [data-pest="indice"]'); await pgB.waitForTimeout(150);
      const fdB = await indiceEnPagina(pgB), verB = await pgB.$$eval('#filas tr.det .ficha-docs [data-doc-ver]', x => x.length);
      control('en la otra computadora, sin el disco, el mismo índice y los mismos saltos, con las páginas a la vista y el botón diciendo que hace falta el disco',
        JSON.stringify(fdB.filas.map(f => f.texto.replace(/Ver la página/, ''))) === JSON.stringify(fd.filas.map(f => f.texto.replace(/Ver la página/, ''))) && verB === 0 && fdB.saltos.length === fd.saltos.length && fdB.saltos.every(s => s.disabled)
        && /Para ver las páginas hace falta el disco en esta computadora/.test(fdB.texto), `${fdB.filas.length} tramos · ${fdB.saltos.length} saltos`);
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
  const tope = setTimeout(() => { console.error('La prueba pasó los 20 minutos: se corta.'); process.exit(1); }, 20 * 60 * 1000);
  tope.unref();
  main().then(c => process.exit(c)).catch(e => { console.error('No se pudo probar: ' + (e && e.stack || e)); process.exit(1); });
}
