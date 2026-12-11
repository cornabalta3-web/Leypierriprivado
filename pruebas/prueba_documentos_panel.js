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
 *   - el diagnóstico de siempre corre igual y no cambia de reglas (disco-4);
 *   - el recuadro «Los documentos de cada expediente, leídos por texto» aparece con algo mirado; «Leer los documentos»
 *     corre, se pausa y sigue sin repetir ningún expediente; al proceso le llegan solo los archivos con páginas de texto
 *     (nunca los dorsos en blanco, nunca lo que no es PDF), y a la IA nada;
 *   - lo leído coincide con la verdad del manifiesto (tipo, fechas, rol, persona) y mide cuánto tarda en Chromium;
 *   - queda cifrado en IndexedDB («pierri_disco_docs») y en el sistema (rama «disco», datos/disco/documentos/), sin nada
 *     legible; el resumen suma el punto 15 y pasa su control;
 *   - «Revisar a ojo» suma el grupo G: «Ver la página» muestra la página del documento, la respuesta queda al recargar y
 *     se cuenta en el punto 14;
 *   - en la ficha de Expedientes, el administrador ve «Documentos del expediente (leídos por texto)» con la aclaración, el
 *     resumen de indicios y «Ver la página»; Consulta no la ve;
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
  Object.assign(window, { __docsMandados: {}, __docsArchivos: [], __docsArchivosPor: {}, __docsDemora: 0 });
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
    async function ingresar(pg, usuario, clave) {
      await pg.goto(BASE + 'index.html');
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
    async function abrirFicha(pg, exp) {
      await pg.evaluate(() => { location.hash = '#expedientes'; });
      await pg.waitForSelector('#buscar', { state: 'visible' });
      await pg.fill('#buscar', exp); await pg.waitForTimeout(500);
      await pg.click('#filas tr.fila >> nth=0');
      await pg.waitForSelector('#filas tr.det details.ficha-docs, #filas tr.det', { timeout: 30000 });
    }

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

      // 2. El diagnóstico de siempre, de todo el disco, despacio.
      await pg.evaluate(() => { document.getElementById('discoMas').open = true; });
      await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.expedientes > 0; });
      await pg.click('[data-disco-modo="todo"]'); await pg.click('[data-disco-vel="despacio"]');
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
      await pg.evaluate(() => { window.__docsDemora = 0; });
      const t2 = Date.now();
      await pg.click('#btnDocsCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && !f.que && f.documentos.hechos === f.documentos.total && f.resumen && f.resumen.firma === f.firma; }, null, 300000);
      const relojDocs = Date.now() - t2;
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

      // 8. La ficha de Expedientes: la sección, la aclaración, los indicios y «Ver la página».
      const conDocs = man.archivos.find(a => (a.documentos || []).some(d => d.tipo === 'BOLETO_COMPRAVENTA') && (a.documentos || []).length >= 3) || man.archivos.find(a => (a.documentos || []).length);
      await abrirFicha(pg, conDocs.expediente);
      await esperar(pg, () => !!document.querySelector('#filas tr.det details.ficha-docs table tbody tr'), null, 60000);
      const fd = await pg.$eval('#filas tr.det details.ficha-docs', e => ({ texto: e.textContent, filas: e.querySelectorAll(':scope tbody tr').length, ver: e.querySelectorAll('[data-doc-ver]').length,
        sinBoton: [...e.querySelectorAll(':scope tbody tr')].filter(tr => !tr.querySelector('[data-doc-ver]')).map(tr => tr.outerHTML.slice(0, 300)) }));
      if (fd.sinBoton.length) console.log('      filas sin «Ver la página»: ' + fd.sinBoton.join(' | '));
      control('en la ficha, el administrador ve los documentos del expediente, con la aclaración y los indicios propuestos',
        /Documentos del expediente \(leídos por texto\)/.test(fd.texto) && /propuesta para revisar/.test(fd.texto) && /El resultado sigue siendo el de la estimación de la planilla/.test(fd.texto)
        && /El documento con la fecha más antigua/.test(fd.texto) && fd.filas >= (conDocs.documentos || []).length && fd.ver === fd.filas, `${fd.filas} filas · ${fd.ver} con «Ver la página»`);
      const v = (conDocs.documentos || [])[0];
      const boton = await pg.evaluateHandle(p => [...document.querySelectorAll('#filas tr.det details.ficha-docs [data-doc-ver]')].find(b => Number(b.dataset.n) === p - 1), v.pagina);
      await boton.asElement().click();
      await esperar(pg, n => { const c = document.querySelector('#filas tr.det .fd-visor canvas'); return c && Number(c.dataset.pagina) === n; }, v.pagina, 60000);
      control('«Ver la página» de la ficha dibuja la página del documento, leída del disco', /es de este documento/.test(await pg.$eval('#filas tr.det .fd-visor .ojo-arch', e => e.textContent)));
      for (const [ancho, oscuro] of [[1360, false], [1360, true], [390, false], [390, true]]) {
        await pg.setViewportSize({ width: ancho, height: 950 });
        await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' });
        await pg.waitForTimeout(250);
        const ancha = await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
        if (ancho === 390) control(`a 390 px${oscuro ? ', en oscuro' : ''}, la ficha no se sale de la pantalla`, ancha);
        await captura(pg, `ficha_documentos_${ancho}_${oscuro ? 'oscuro' : 'claro'}`, '#filas tr.det details.ficha-docs');
      }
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
      control('Consulta no ve la sección de los documentos en la ficha', await pgC.$('#filas tr.det') && !(await pgC.$('#filas tr.det details.ficha-docs')));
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
      await esperar(pgB, () => !!document.querySelector('#filas tr.det details.ficha-docs table tbody tr'), null, 60000);
      const fdB = await pgB.$eval('#filas tr.det details.ficha-docs', e => ({ filas: e.querySelectorAll(':scope tbody tr').length, ver: e.querySelectorAll('[data-doc-ver]').length, texto: e.textContent }));
      control('en la otra computadora la ficha muestra los mismos documentos, sin «Ver la página» y diciendo por qué', fdB.filas === fd.filas && fdB.ver === 0 && /el disco tiene que estar enchufado en esta computadora/.test(fdB.texto), `${fdB.filas} filas`);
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
