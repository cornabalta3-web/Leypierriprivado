#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de la declaración jurada leída por texto en el disco de SIPO
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_ddjj_texto.js — desde el 21/12/2026 (Balta: «que todos los datos se lean de los archivos») la declaración
 * jurada de cada expediente del disco se lee por texto, sin IA y sin costo, y lo DECLARADO da el resultado del expediente
 * que no tiene la resolución leída, en lugar de la estimación de la planilla. Todo inventado: la entrega en caras de
 * pruebas/generar_expedientes.js (los casos fijos) y una planilla armada para que unos cambien de lado del corte.
 *
 * Qué controla, en Chromium con el sitio de armar_web.js y un GitHub falso:
 *   - lo mirado antes (simulado: el registro le llega a la página sin ddjj_leida): el panel dice cuántas declaraciones faltan
 *     leer; «Seguir» no vuelve a mirar ningún expediente entero: al proceso van solo los archivos de la página de la
 *     declaración y la siguiente, y lo leído es lo mismo que al mirar;
 *   - la computadora del disco publica datos/disco_ddjj.enc (cifrado: nada a la vista); la línea del panel (cuántos pasaron
 *     de estimado a declarado y cuántos cambiaron de lado del corte, contra una cuenta aparte);
 *   - la prioridad: la resolución del disco manda sobre la declaración; la declaración sobre la estimación; el expediente sin
 *     declaración con texto sigue estimado; la resolución cargada manda sobre todo;
 *   - el Resumen contra la cuenta aparte, con «declarados (DJ)» en la leyenda; la lista (el ícono de la declaración, su
 *     cartel y su página; «(declarado)»), la ficha («declarado (DJ)», la fuente con su página, «Ver la página N del disco»
 *     que la dibuja, Requisitos con el ojo), el Excel; «Revisar a ojo» con el grupo L y el punto 20 del resumen;
 *   - al recargar, lo mismo; Consulta (otra computadora, sin el disco) y otra computadora de administración ven lo mismo, y
 *     esta no vuelve a publicar; 1360 y 390 px, claro y oscuro, sin errores de JavaScript ni pedidos a la IA.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_ddjj_texto.js [--sitio <carpeta>] [--capturas <carpeta>] [--ver]
 * Necesita Playwright con su Chromium, instalado aparte (ver pruebas/prueba_panel_disco.js). Termina con 0 si pasan todos
 * los controles, con 1 si alguno falla, con 2 si falta Playwright. Las reglas, en Node: pruebas/prueba_ddjj_reglas.js.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const XLSX = require('xlsx');
const D = require('../pierri_disco.js');
const G8 = require('./generar_expedientes.js');
const { githubFalso, ganchos, cargarPlaywright, listarLocal } = require('./prueba_panel_disco.js');

const R = path.resolve(__dirname, '..');
const USUARIO = 'admin', CLAVE = 'clave-de-prueba-1';
const GEN = { semilla: 5, primero: 2700, porPagina: true };
const CORTE = '2006-01-01';
const INGRESO = '01/03/2012', ANTIGUEDAD = 4;   // la planilla estima 2008 para todos: no elegible con el corte de 2006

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
const ESTIMA = restar(INGRESO, ANTIGUEDAD);
// Los casos cuya resolución se lee entera por texto con la fecha (prueba_resultado_disco.js): esos dan el resultado del disco.
const LEIDOS = ['RES_FINAL', 'RES_MEDIO', 'CEDULA', 'SOLO_RES_OCR', 'CON_TRAMITE', 'RES_TRES_PAGINAS', 'RES_DORSO', 'RES_CORTA', 'RES_CORTA_SIN_DJ', 'CARA_DANADA'];

/**
 * Una pieza más sobre los ganchos de prueba_panel_disco.js: con window.__sinDdjj, el registro le llega a la página sin
 * ddjj_leida (como lo mirado antes de esta regla) y lo leído queda aparte; y qué se le manda al proceso para leerla.
 */
function ganchosDdjj() {
  Object.assign(window, { __sinDdjj: false, __ddjjOriginal: {}, __ddjjMandados: [] });
  const W = window.Worker;
  if (!W) return;
  window.Worker = class extends W {
    constructor(u, o) {
      super(u, o);
      this.addEventListener('message', e => {
        const m = e.data;
        if (!m || m.de !== 'disco' || m.tipo !== 'registro' || !window.__sinDdjj || !m.registro) return;
        window.__ddjjOriginal[m.registro.ruta] = m.registro.ddjj_leida || null;
        delete m.registro.ddjj_leida;
      });
    }
    postMessage(m, t) {
      if (m && m.de === 'pagina' && m.tipo === 'ddjj') window.__ddjjMandados.push({ ruta: m.ruta, archivos: (m.archivos || []).map(a => a.archivo && a.archivo.name), todos: !!(m.plan && m.plan.todos), necesarias: m.plan ? m.plan.necesarias : [] });
      return super.postMessage(m, t);
    }
  };
}

async function main() {
  const o = opciones();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: ver el comentario de arriba de pruebas/prueba_panel_disco.js.'); return 2; }
  const temporales = [];
  const tmp = n => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-ddjj-' + n + '-')); temporales.push(d); return d; };
  const t0 = Date.now();
  try {
    const dirGen = path.join(tmp('pdf'), 'caras');
    const man = await G8.generar(Object.assign({ salida: dirGen }, GEN));
    const locales = listarLocal(dirGen, '', []);
    const exps = [...new Set(man.archivos.map(a => a.expediente).filter(Boolean))];
    let sitio = o.sitio;
    if (!sitio) { sitio = path.join(tmp('sitio'), 'sitio'); execFileSync(process.execPath, [path.join(R, 'armar_web.js'), '--salida', sitio], { cwd: R, stdio: 'pipe' }); }
    const { owner: OWNER, repo: REPO } = JSON.parse((fs.readFileSync(path.join(sitio, 'index.html'), 'utf8').match(/window\.PIERRI_WEB_REPO = (\{[^<]*?\});/) || [])[1]);
    const BASE = `https://${OWNER}.github.io/${REPO}/`;
    const G = githubFalso(OWNER, REPO);
    const filas = [['NRO EXP SUAC', 'FECHA INGRESO', 'ANTIGUEDAD', 'ESTADO TRAMITE', 'INICIADOR', 'LOCALIDAD', 'DEPARTAMENTO']];
    for (const e of exps) filas.push([e, INGRESO, ANTIGUEDAD, 'EN TRAMITE', 'PRUEBA INVENTADO', 'COSQUIN', 'PUNILLA']);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'SIA');
    const rutaSia = path.join(tmp('xlsx'), 'planilla_inventada.xlsx');
    fs.writeFileSync(rutaSia, XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }));
    console.log(`Prueba de la declaración jurada leída por texto: ${man.archivos.length} expedientes inventados en caras · ${BASE}`);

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
      await ctx.addInitScript(ganchosDdjj);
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
      await pg.goto(BASE + 'index.html');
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
    const porExpediente = pg => pg.evaluate(async () => {
      const d = await window.PIERRI_WEB.api('/api/datos'), Pp = window.PierriPasos, o = {};
      for (const r of d.registros || []) { if (!r.derivado || r.repetido_de || r.derivado.sigue_estimada) continue;
        o[r.derivado.expediente] = { fuente: r.fuente, crit: r.derivado.posesion_criterio, posee: r.derivado.posee_desde, cert: Pp.certeza(r), paso: Pp.proximoPaso(r),
          g: r.ddjj ? r.ddjj.global : null, cambia: !!(r.ddjj && r.ddjj.estimaba && r.ddjj.estimaba.coincide === false) }; }
      return o;
    });
    const resumen = pg => pg.evaluate(async () => {
      location.hash = '#resumen'; await new Promise(r => setTimeout(r, 400));
      return [...document.querySelectorAll('#protagonista a.rs-cifra')].map(a => ({ k: a.dataset.lista, n: a.querySelector('.rs-n').textContent.trim(), ley: ((a.querySelector('.rs-firme') || {}).textContent || '').replace(/\s+/g, ' ').trim() }));
    });
    const cifra = (T, k) => { const t = T.find(x => x.k === k); return t ? Number(t.n.replace(/\./g, '')) : null; };
    async function abrirFicha(pg, e) {
      await pg.evaluate(() => { location.hash = '#expedientes'; });
      await esperar(pg, () => document.querySelectorAll('#filas tr.fila').length > 0, null, 30000);
      await pg.fill('#buscar', e); await pg.waitForTimeout(500);
      await pg.click('#filas tr.fila >> nth=0');
      await pg.waitForSelector('#filas tr.det', { timeout: 30000 });
    }
    const ficha = pg => pg.evaluate(() => {
      const det = document.querySelector('#filas tr.det'), t = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim();
      return { cert: t(det.querySelector('.rc-cert')), fecha: t(det.querySelector('.fm-src')), sigue: t(det.querySelector('.lo-que-sigue')), boton: t(det.querySelector('[data-ver-disco]')),
        tl: t(det.querySelector('.fi-tl .ev-pos')), ancho: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    async function fila(pg, e) {
      await pg.evaluate(() => { location.hash = '#expedientes'; });
      await esperar(pg, () => document.querySelectorAll('#filas tr.fila').length > 0, null, 30000);
      await pg.fill('#buscar', e); await pg.waitForTimeout(500);
      const x = await pg.evaluate(() => {
        const f = document.querySelector('#filas tr.fila'), l = f && f.querySelector('.fila-desde'), i = l && l.querySelector('.ico-r'), tag = f && f.querySelector('td.res .tag');
        return l ? { ico: i ? i.querySelector('use').getAttribute('href') : null, title: i ? i.title : '', aria: i ? i.getAttribute('aria-label') : '', texto: l.textContent.replace(/\s+/g, ' ').trim(),
          tag: tag ? tag.textContent.trim() : '', tagDec: !!(tag && tag.classList.contains('tag-dec')), ancho: document.documentElement.scrollWidth <= innerWidth + 1 } : null;
      });
      await pg.fill('#buscar', ''); await pg.waitForTimeout(300);
      return x;
    }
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
      await pg.evaluate(async lista => {
        const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('disco', { create: true });
        for (const r of lista) {
          const partes = r.split('/'); let dir = d;
          for (const p of partes.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
          const bytes = await (await fetch('__pdf/' + r.split('/').map(encodeURIComponent).join('/'))).arrayBuffer();
          const w = await (await dir.getFileHandle(partes[partes.length - 1], { create: true })).createWritable(); await w.write(bytes); await w.close();
        }
      }, locales);
      // 2. El diagnóstico, como lo mirado antes de esta regla: sin la declaración leída.
      await pg.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado !== 'cerrado' && f.estado !== 'abriendo'; });
      await pg.evaluate(() => { document.getElementById('discoMas').open = true; window.__sinDdjj = true; });
      await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.expedientes > 0; });
      await pg.click('[data-disco-modo="todo"]'); await pg.click('[data-disco-vel="despacio"]');
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.total > 0 && f.hechos === f.total && !f.dominioFaltan && f.resumen && f.resumen.firma === f.firma; }, null, 300000);
      await esperar(pg, () => { const x = window.PIERRI_WEB.disco.foto().resultados; return x && x.alDia === true && x.estado === 'listo'; }, null, 120000).catch(() => {});
      const orig = await pg.evaluate(() => window.__ddjjOriginal), conLeida = Object.entries(orig).filter(([, l]) => l && l.f);
      let f = await pg.evaluate(() => window.PIERRI_WEB.disco.foto());
      const est = await pg.evaluate(() => ({ boton: document.getElementById('btnDiscoCorrer').textContent, linea: (document.getElementById('discoDdjjFalta') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim() }));
      const ubicadas = Object.values(orig).filter(Boolean).length;
      control('lo mirado sin la declaración leída: el panel dice cuántas faltan leer («solo su página») y el botón dice «Seguir»',
        ubicadas >= 6 && conLeida.length >= 5 && f.ddjjFaltan === ubicadas && est.boton === 'Seguir' && est.linea === `· ${ubicadas} declaraciones juradas para leer por texto (solo su página)` && !G.archivoEn('main', 'datos/disco_ddjj.enc'),
        `${ubicadas} ubicadas · ${conLeida.length} con fecha · faltan ${f.ddjjFaltan} · ${est.boton} · ${est.linea}`);
      await captura(pg, 'caja_disco_faltan_1360_claro');
      // 3. «Seguir»: solo la página de la declaración y la siguiente.
      const mandadosAntes = await pg.evaluate(() => window.__mandados);
      await pg.evaluate(() => { window.__sinDdjj = false; });
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && !f.ddjjFaltan && f.resumen && f.resumen.firma === f.firma; }, null, 180000);
      const dm = await pg.evaluate(() => window.__ddjjMandados), despues = await pg.evaluate(() => ({ mandados: window.__mandados, regs: window.__registros }));
      // La carpeta con una cara dañada va entera (como el dominio: sin todas sus caras no se sabe qué archivo es cada página).
      const danada = new Set(man.archivos.filter(a => a.archivos_mal).map(a => a.archivo));
      const malArch = dm.filter(x => (x.todos && !danada.has(x.ruta)) || !x.archivos.length || (!x.todos && x.archivos.length > 2) || x.archivos.some(n => !/\.pdf$/i.test(n)) || x.necesarias.length > 2);
      const total = man.archivos.filter(a => orig[a.archivo] !== undefined).reduce((n, a) => n + (a.archivos ? a.archivos.length : 1), 0), enviados = dm.reduce((n, x) => n + x.archivos.length, 0);
      control('«Seguir»: ningún expediente se vuelve a mirar entero; al proceso van solo los archivos de la página de la declaración y la siguiente',
        despues.mandados === mandadosAntes && dm.length === ubicadas && new Set(dm.map(x => x.ruta)).size === dm.length && !malArch.length && enviados < total / 5,
        `${dm.length} de ${ubicadas} · ${enviados} archivos de ${total} (la dañada, entera: ${dm.filter(x => x.todos).length}) · enteros: ${despues.mandados - mandadosAntes} · mal: ${JSON.stringify(malArch.slice(0, 2))}`);
      const distintas = Object.entries(orig).filter(([, l]) => l).filter(([ruta, l]) => { const n = despues.regs[ruta]; return !n || JSON.stringify(n.ddjj_leida) !== JSON.stringify(l) || n.v !== D.VERSION_REGLAS; });
      control('lo leído abriendo solo esas páginas es lo mismo que al mirar, y el registro conserva su versión', !distintas.length, JSON.stringify(distintas.slice(0, 2)));
      const manPor = new Map(man.archivos.map(a => [a.archivo, a]));
      const contraManifiesto = conLeida.filter(([ruta, l]) => { const a = manPor.get(ruta); return !a || l.f !== a.ddjj_declara; });
      control('la fecha leída es la declarada en el manifiesto', !contraManifiesto.length, JSON.stringify(contraManifiesto.slice(0, 2)));
      await esperar(pg, n => { const x = window.PIERRI_WEB.disco.foto().ddjj; return x && x.n === n && x.alDia === true && x.estado === 'listo'; }, conLeida.length, 120000)
        .catch(async e => { console.log('      publicación: ' + JSON.stringify(await pg.evaluate(() => { const f = window.PIERRI_WEB.disco.foto(); return { d: f.ddjj, s: f.sistema, estado: f.estado }; }))); throw e; });
      const cifrado = G.archivoEn('main', 'datos/disco_ddjj.enc'), txtCif = cifrado ? Buffer.from(cifrado).toString('utf8') : '';
      control('la computadora del disco publica datos/disco_ddjj.enc, cifrado: ni un expediente, ni un nombre, ni una fecha a la vista',
        !!cifrado && !/0535|PRUEBA|INVENTADO|\d{4}-\d{2}-\d{2}|desde_|ddjj-\d/.test(txtCif) && /"iv"/.test(txtCif), `${txtCif.length} bytes`);

      // 4. El resultado: la cuenta aparte.
      await esperar(pg, n => window.PIERRI_WEB.api('/api/datos').then(d => d.registros.filter(r => r.derivado && r.derivado.posesion_criterio === 'DDJJ_DISCO').length > 0), null, 60000).catch(() => {});
      const A = await porExpediente(pg);
      const disco = new Set(Object.entries(A).filter(([, x]) => x.fuente === 'disco').map(([e]) => e));
      const dj = new Map(conLeida.map(([ruta, l]) => [manPor.get(ruta).expediente, l]));
      const E = { elegibles: 0, noElegibles: 0, declarados: 0, cambian: 0, estimados: 0 }, malos = [];
      for (const e of exps) {
        const a = A[e]; if (!a) { malos.push([e, 'falta']); continue; }
        if (disco.has(e)) { if (a.cert !== 'leido') malos.push([e, a]); if (a.posee < CORTE) E.elegibles++; else E.noElegibles++; continue; }
        const l = dj.get(e);
        if (l) {
          E.declarados++; if ((l.f < CORTE) !== (ESTIMA < CORTE)) E.cambian++;
          if (a.fuente !== 'planilla' || a.crit !== 'DDJJ_DISCO' || a.cert !== 'declarado' || a.posee !== l.f || a.g == null) malos.push([e, a, l.f]);
          if (l.f < CORTE) E.elegibles++; else E.noElegibles++;
        } else { E.estimados++; if (a.cert !== 'estimado' || a.posee !== ESTIMA) malos.push([e, a]); E.noElegibles++; }
      }
      control(`la prioridad: la resolución del disco (${disco.size}) > la declaración leída (${E.declarados}) > la estimación (${E.estimados}); cada uno con su fecha y su certeza`,
        !malos.length && disco.size > 0 && E.declarados > 0 && E.estimados > 0, JSON.stringify(malos).slice(0, 400));
      const fueraDj = [...disco].filter(e => dj.has(e));
      control('con la resolución del disco y la declaración, manda la resolución', fueraDj.length > 0 && fueraDj.every(e => A[e].fuente === 'disco'), `${fueraDj.length} con las dos`);
      // 5. El panel y el Resumen.
      await pg.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pg, n => document.getElementById('discoDdjjT').textContent.includes(`${n} pasaron`), E.declarados, 30000).catch(() => {});
      const linea = await pg.evaluate(() => document.getElementById('discoDdjjT').textContent);
      control('el panel lo dice en una línea: cuántos pasaron de estimado a declarado y cuántos cambiaron de lado del corte (la cuenta aparte), y cuándo se publicó',
        linea.includes(`${E.declarados} pasaron de estimado a declarado (DJ)`) && linea.includes(`${E.cambian} ${E.cambian === 1 ? 'cambió' : 'cambiaron'} de lado del corte`) && /publicado hace/.test(linea), linea);
      const T1 = await resumen(pg);
      control('el Resumen: las tarjetas contra la cuenta aparte, con «declarados (DJ)» en la leyenda', cifra(T1, 'ELEGIBLE') === E.elegibles && cifra(T1, 'NO_ELEGIBLE') === E.noElegibles
        && T1.some(t => /declarados? \(DJ\)/.test(t.ley)), JSON.stringify(T1));
      await captura(pg, 'resumen_ddjj_1360_claro');
      // 6. La lista.
      const eDj = [...dj.keys()].find(e => !disco.has(e) && A[e].g != null), eEst = exps.find(e => !disco.has(e) && !dj.has(e)), pagDj = A[eDj].g + 1;
      const fD = await fila(pg, eDj), fE = await fila(pg, eEst);
      control('la lista: lo declarado lleva el ícono de la declaración, «Fuente: declaración jurada, pág. N» en el cartel y para el lector, la página a la vista y «(declarado)»',
        fD && fD.ico === '#ic-ddjj' && fD.title.startsWith(`Fuente: declaración jurada, pág. ${pagDj} `) && fD.aria === fD.title && fD.texto.endsWith(` · pág. ${pagDj}`) && /\(declarado\)$/.test(fD.tag) && fD.tagDec, JSON.stringify(fD));
      control('la lista: el estimado sigue con el ícono de la planilla y «(estimado)»', fE && fE.ico === '#ic-planilla' && fE.title === 'Fuente: planilla de trámites (estimado)' && /\(estimado\)$/.test(fE.tag), JSON.stringify(fE));
      const ley = await pg.evaluate(() => [...document.querySelectorAll('#v-lista .pag .leyenda-cert > span:not(.oculto)')].map(x => x.textContent.trim()));
      control('la leyenda de la lista suma «declarado (DJ)» y «declaración jurada»', ley.includes('declarado (DJ)') && ley.includes('declaración jurada'), JSON.stringify(ley));
      // 7. La ficha.
      await abrirFicha(pg, eDj);
      const fi = await ficha(pg);
      control('la ficha: «declarado (DJ)», la fuente de la fecha con su página, la línea de tiempo y «Ver la página N del disco»',
        fi.cert === 'declarado (DJ)' && fi.fecha.includes(`declaración jurada, pág. ${pagDj}`) && /declarado/.test(fi.tl) && fi.boton === `Ver la página ${pagDj} del disco` && /declarada en la declaración jurada, pág\. \d+, leída por texto y sin controlar/.test(fi.sigue), JSON.stringify(fi));
      await pg.click('#filas tr.det [data-ver-disco]');
      await esperar(pg, () => !!document.querySelector('#filas tr.det .ficha-ctl canvas'), null, 60000).catch(() => {});
      const vista = await pg.evaluate(() => { const c = document.querySelector('#filas tr.det .ficha-ctl canvas'); return c ? { pagina: c.dataset.pagina, w: c.width } : (document.querySelector('#filas tr.det .ficha-ctl') || {}).textContent; });
      control('«Ver la página» dibuja la página de la declaración en la ficha', vista && vista.pagina === String(pagDj) && vista.w > 100, JSON.stringify(vista));
      await captura(pg, 'ficha_ddjj_1360_claro');
      await pg.click('#filas tr.det [data-pest="requisitos"]');
      await esperar(pg, () => !!document.querySelector('#filas tr.det .ficha-req li.rq[data-req="ANTIGUEDAD"] .rq-f'), null, 30000);
      const rq = await pg.evaluate(() => { const li = document.querySelector('#filas tr.det .ficha-req li.rq[data-req="ANTIGUEDAD"]'); return { f: [...li.querySelectorAll('.rq-f')].map(x => x.title), t: li.textContent.replace(/\s+/g, ' '), ver: !!li.querySelector('[data-doc-ver]'), aviso: (document.querySelector('#filas tr.det .rq-aviso') || {}).textContent || '' }; });
      control('Requisitos: la antigüedad dice lo declarado, con la fuente «declaración jurada, pág. N» y el ojo', rq.f.includes(`declaración jurada, pág. ${pagDj}`) && /declara poseer desde/.test(rq.t) && rq.ver && /la fecha declarada en la declaración jurada/.test(rq.aviso), JSON.stringify(rq).slice(0, 300));
      await pg.click('#filas tr.det [data-pest="datos"]');
      // 8. El Excel.
      const xl = await excel(pg), fx = e => xl.find(r => r.Expediente === e);
      control('el Excel: «Declarado en la declaración jurada, pág. N…», el resultado «(declarado)» y cómo se fijó',
        fx(eDj) && fx(eDj).Certeza.startsWith(`Declarado en la declaración jurada, pág. ${pagDj} (leída por texto`) && /\(declarado\)$/.test(fx(eDj).Resultado)
          && fx(eDj)['Cómo se fijó la antigüedad'] === 'declarada en la declaración jurada, leída por texto en el disco de SIPO' && /^Estimado/.test(fx(eEst).Certeza), JSON.stringify(fx(eDj)).slice(0, 400));
      // 9. «Revisar a ojo» (el grupo L) y el punto 20 del resumen.
      const rv = await pg.evaluate(() => window.PIERRI_WEB.disco.revision());
      const L = rv.casos.filter(c => c.g === 'L');
      control('«Revisar a ojo»: el grupo L pregunta por la fecha leída, en la página de la frase', L.length > 0 && L.every(c => /^¿La fecha desde la que declara poseer, según el texto, \d/.test(c.pregunta) && Number.isInteger(c.desde)), JSON.stringify(L[0]).slice(0, 300));
      f = await pg.evaluate(() => window.PIERRI_WEB.disco.foto());
      const t20 = f.resumen && f.resumen.ok ? f.resumen.texto.slice(f.resumen.texto.indexOf('20. Declaración')) : '';
      control('el punto 20 del resumen: solo cifras, con la planilla y la resolución, y pasa el control', /^20\. Declaración jurada leída por texto/.test(t20) && t20.includes(`leídas con fecha: ${conLeida.length}`)
        && /Contra la estimación de la planilla: comparadas \d/.test(t20) && /Contra la resolución leída por texto/.test(t20) && D.controlResumen(f.resumen.texto).ok, t20.slice(0, 500));
      // 10. La resolución cargada manda sobre la declaración.
      const eC = [...dj.keys()].find(e => !disco.has(e) && e !== eDj);
      const reg = { hash: 'cargada-inventada', archivo: 'resolucion_inventada.pdf', fuente: 'texto', cargado_en: '2026-12-21T09:00:00Z', tomo: { archivo: 'resolucion_inventada.pdf', desde: 0, hasta: 1 },
        derivado: { expediente: eC, tipo_documento: 'RESOLUCION_INSCRIPCION', resolucion_numero: '901', resolucion_fecha: '2015-06-01', resolucion_anio: 2015, posee_desde: '1975-05-01', posee_desde_precision: 'fecha',
          posesion_criterio: 'DECLARADA_ROGANTE', rogante_principal: 'PRUEBA INVENTADO', cantidad_rogantes: 1, senales: [], motivos_revision: [], geo: { localidad: 'COSQUIN', dep_nombre: 'PUNILLA' } } };
      await pg.evaluate(async t => { await window.PIERRI_WEB.api('/api/web/importar?nombre=relevamiento_inventado.json', { method: 'POST', body: t }); }, JSON.stringify({ sistema: 'Relevamiento Ley Pierri', fecha: '2026-12-21T09:00:00Z', resumen: {}, resultados: [reg] }));
      const A2 = await porExpediente(pg);
      control('la resolución cargada manda sobre la declaración leída', A2[eC] && A2[eC].fuente === 'texto' && A2[eC].posee === '1975-05-01'
        && Object.values(A2).filter(x => x.cert === 'declarado').length === E.declarados - 1, JSON.stringify(A2[eC]));
      // 11. Recargar.
      await ingresar(pg, USUARIO, CLAVE);
      const A3 = await porExpediente(pg), T3 = await resumen(pg);
      control('al recargar: lo mismo', JSON.stringify(A3) === JSON.stringify(A2), '');
      for (const [ancho, oscuro] of [[390, false], [390, true], [1360, true]]) {
        await pg.setViewportSize({ width: ancho, height: 950 }); await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' }); await pg.waitForTimeout(250);
        const fx2 = await fila(pg, eDj);
        await pg.evaluate(() => { location.hash = '#cargar'; }); await pg.waitForTimeout(300);
        control(`a ${ancho} px${oscuro ? ' y en oscuro' : ''}: la fila declarada y la caja del disco no se salen de la pantalla`, fx2 && fx2.ancho && fx2.ico === '#ic-ddjj' && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await captura(pg, `caja_disco_${ancho}_${oscuro ? 'oscuro' : 'claro'}`);
      }
      await pg.setViewportSize({ width: 1360, height: 950 }); await pg.emulateMedia({ colorScheme: 'light' });

      // 12. Consulta, en otra computadora: lo mismo, sin «Ver la página».
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: 'consulta', nombre: 'Consulta de prueba', rol: 'veedor', clave: 'clave-de-consulta-1' }) }));
      const pubAntes = Buffer.from(G.archivoEn('main', 'datos/disco_ddjj.enc')).toString('base64');
      ctxC = await contexto(true, 390);
      const pgC = await ctxC.newPage(); vigilar(pgC, 'Consulta');
      await ingresar(pgC, 'consulta', 'clave-de-consulta-1');
      const TC = await resumen(pgC), AC = await porExpediente(pgC);
      const vista3 = x => JSON.stringify(Object.entries(x).map(([k, v]) => [k, v.fuente, v.posee, v.cert]));
      control('Consulta, en otra computadora sin el disco: las mismas cifras del Resumen y el mismo resultado de cada expediente', JSON.stringify(TC) === JSON.stringify(T3) && vista3(AC) === vista3(A3), JSON.stringify(TC));
      const cD = await fila(pgC, eDj);
      control('Consulta, a 390 px y en oscuro: la misma fuente en la fila, sin salirse', cD && cD.ico === '#ic-ddjj' && cD.title === fD.title && cD.ancho, JSON.stringify(cD));
      await abrirFicha(pgC, eDj);
      const fc = await ficha(pgC);
      control('Consulta: la ficha dice lo declarado con su fuente, sin «Ver la página»', fc.cert === 'declarado (DJ)' && fc.fecha.includes(`declaración jurada, pág. ${pagDj}`) && !fc.boton && fc.ancho, JSON.stringify(fc));
      await captura(pgC, 'ficha_ddjj_consulta_390_oscuro');
      // 13. Otra computadora de administración, sin el disco: lo mismo, y no vuelve a publicar.
      ctxB = await contexto(true);
      const pgB = await ctxB.newPage(); vigilar(pgB, 'computadora B');
      await ingresar(pgB, USUARIO, CLAVE);
      await pgB.evaluate(() => window.PIERRI_WEB.api('/api/web/token', { method: 'POST', body: JSON.stringify({ token: 'token-falso-de-prueba' }) }));
      await pgB.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pgB, () => { const f = window.PIERRI_WEB.disco.foto(); return f.mirados > 0 && f.sistema.estado === 'listo' && f.ddjj && f.ddjj.alDia === true; }, null, 120000).catch(() => {});
      const TB = await resumen(pgB), fB = await pgB.evaluate(() => window.PIERRI_WEB.disco.foto().ddjj);
      control('otra computadora de administración, sin el disco: las mismas cifras; lo de su sistema da lo mismo que lo publicado, y no lo vuelve a escribir',
        JSON.stringify(TB) === JSON.stringify(T3) && fB && fB.alDia === true && Buffer.from(G.archivoEn('main', 'datos/disco_ddjj.enc')).toString('base64') === pubAntes, JSON.stringify(fB));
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
