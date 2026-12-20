#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de los emplazados sin respuesta en el navegador
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_emplazados.js — prueba en Chromium, con el sitio que arma armar_web.js y un GitHub falso, el expediente
 * cuyo último acto con contenido es un emplazamiento bajo apercibimiento de archivo, sin respuesta (reglas disco-7). Todo
 * inventado: PDF de texto armados acá (ningún expediente, nombre ni número es de nadie) y una planilla que los da a todos
 * por elegibles.
 *
 * Qué controla:
 *   - el diagnóstico marca solo la cédula del emplazamiento al final y la providencia suelta al final; no el emplazamiento
 *     seguido de una presentación ni el seguido de la resolución que ordena la inscripción, ni el expediente sin emplazamiento;
 *   - el Resumen: el estado en la UEST es contexto, no exclusión (desde el 15/12/2026): los dos siguen en Elegibles (los
 *     cinco, el 100 %), el encabezado no los saca, y «Estado en la UEST» los nombra («Emplazados, sin respuesta»), con la
 *     fila que abre Expedientes con «Trámite en la UEST: Emplazado, sin respuesta» (tram=EMPLAZADO);
 *   - Expedientes: el resultado de siempre y debajo «En la UEST: emplazado, sin respuesta» con su fuente (nunca «archivado»,
 *     «no acreditó» ni «no se cuenta»), y el paso de su certeza; la ficha, el renglón «Trámite en la UEST» con la página y
 *     la fuente, y el indicio para la antigüedad, a revisar; el índice, el salto «Último acto: emplazamiento»;
 *   - al recargar, tram=EMPLAZADO vuelve de la dirección cuando llega lo del disco;
 *   - «Revisar a ojo», el grupo K con la página del emplazamiento; el resumen, la cifra en el punto 9 y K en el 14;
 *   - Consulta (sin el disco) no tiene la marca, sin errores;
 *   - claro y oscuro, 1360 y 390 px, sin salirse de la pantalla, y sin errores de JavaScript.
 *
 * Uso (en la carpeta del sistema):  node pruebas/prueba_emplazados.js [--sitio <carpeta>] [--capturas <carpeta>] [--ver]
 * Necesita Playwright con su Chromium, instalado aparte (ver pruebas/prueba_panel_disco.js). Termina con 0 si pasan todos
 * los controles, con 1 si alguno falla, con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const XLSX = require('xlsx');
const { PDFDocument, StandardFonts } = require('pdf-lib');
const D = require('../pierri_disco.js');
const { githubFalso, ganchos, cargarPlaywright, listarLocal } = require('./prueba_panel_disco.js');

const R = path.resolve(__dirname, '..');
const USUARIO = 'admin', CLAVE = 'clave-de-prueba-1';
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

// ───────────────────────────── Los expedientes inventados ─────────────────────────────
const REL = 'Atento a lo solicitado y a las constancias de autos, se incorpora a las presentes la documentacion que antecede. '
  + 'Remitase a la dependencia que corresponda para la continuidad del procedimiento administrativo en curso. ';
const foja = (E, k) => `Expte. N° ${E} - foja ${k} - ` + REL + REL;
const cedula = E => `CEDULA DE NOTIFICACION - UNIDAD EJECUTORA DE SANEAMIENTO DE TITULOS - SEÑOR/RA: PRUEBA ANA - DOMICILIO: Pasaje Falso 2 - Se hace saber a Ud. `
  + `Que en el expediente caratulado: Nro. ${E} PRUEBA ANA SOLICITA INSCRIPCION EN EL REGISTRO DE POSESION. Se ha dictado la siguiente resolucion: Cordoba, `
  + '30 de Abril de 2014. Advirtiendo el proveyente que no se acredito la antiguedad del ejercicio de la posesion, previo a proseguir el presente tramite se EMPLAZA '
  + 'al rogante para que en el termino de 20 dias corridos acompañe documentacion que acredite la posesion declarada. Todo bajo apercibimiento de archivo de las '
  + 'actuaciones. Notifiquese. Fdo. Jefa de Area.';
const providencia = E => `Ref. Expte. N° ${E}. Cordoba, 3 de junio de 2013. Advirtiendo el proveyente que no se acompaño la documentacion requerida, previo a `
  + 'proseguir el tramite EMPLACESE al rogante para que en el plazo de 15 dias acompañe el plano de mensura, bajo apercibimiento de archivo de las actuaciones. '
  + 'Notifiquese. ' + REL;
const presentacion = E => `Sr. Jefe de Area: quien suscribe, en el expediente ${E}, se presenta y acompaña la documentacion requerida: boleto de compraventa, `
  + 'recibos de luz y la declaracion de los testigos. Saluda atentamente. ' + REL;
const visto = E => `RESOLUCION Nro. 4321 CORDOBA, 3 MAR 2016 VISTO: El expediente N° ${E}, por el cual el Sr. PEDRO INVENTADO solicita la inscripcion de la `
  + 'posesion. Que la antiguedad de la posesion declarada por el rogante es de 25 años al 18/07/2015. ' + REL;
const inscribe = E => `EL PRESIDENTE DE LA UNIDAD EJECUTORA RESUELVE: ARTICULO 1°.- ORDENAR la inscripcion en el Registro Personal de Poseedores del inmueble, `
  + `expediente N° ${E}. ARTICULO 2°.- PROTOCOLICESE. ` + REL;
// Los expedientes: [número, fojas]. Los dos primeros quedan emplazados; los demás, no.
const EXPS = [
  ['0999-440001/2004', E => [1, 2, 3, 4, 5].map(k => foja(E, k)).concat(cedula(E))],
  ['0999-440002/2004', E => [1, 2, 3, 4, 5].map(k => foja(E, k)).concat(providencia(E))],
  ['0999-440003/2004', E => [1, 2, 3, 4].map(k => foja(E, k)).concat(cedula(E), presentacion(E))],
  ['0999-440004/2004', E => [1, 2, 3].map(k => foja(E, k)).concat(providencia(E), visto(E), inscribe(E))],
  ['0999-440005/2004', E => [1, 2, 3, 4, 5, 6].map(k => foja(E, k))],
];
const EMPLAZADOS = { '0999-440001/2004': 6, '0999-440002/2004': 6 };   // la página del emplazamiento, desde 1
const linea = (t, n) => { const out = []; let l = ''; for (const w of t.split(' ')) { if (l && (l + ' ' + w).length > n) { out.push(l); l = w; } else l = l ? l + ' ' + w : w; } if (l) out.push(l); return out; };
async function pdf(fojas) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const f = await doc.embedFont(StandardFonts.Helvetica);
  for (const t of fojas) {
    const p = doc.addPage([595.28, 841.89]);
    linea(t.replace(/[^\x20-\x7E -ÿ]/g, ' '), 95).forEach((l, i) => p.drawText(l, { x: 40, y: 790 - i * 12, size: 9, font: f }));
  }
  return Buffer.from(await doc.save());
}

async function main() {
  const o = opciones();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: ver el comentario de arriba de pruebas/prueba_panel_disco.js.'); return 2; }
  const temporales = [];
  const tmp = n => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-emp-' + n + '-')); temporales.push(d); return d; };
  const t0 = Date.now();
  try {
    const dirPdf = tmp('pdf');
    for (const [E, fn] of EXPS) fs.writeFileSync(path.join(dirPdf, `documento_${E.replace('/', '-')}_inventado.pdf`), await pdf(fn(E)));
    const locales = listarLocal(dirPdf, '', []);
    let sitio = o.sitio;
    if (!sitio) { sitio = path.join(tmp('sitio'), 'sitio'); execFileSync(process.execPath, [path.join(R, 'armar_web.js'), '--salida', sitio], { cwd: R, stdio: 'pipe' }); }
    const { owner: OWNER, repo: REPO } = JSON.parse((fs.readFileSync(path.join(sitio, 'index.html'), 'utf8').match(/window\.PIERRI_WEB_REPO = (\{[^<]*?\});/) || [])[1]);
    const BASE = `https://${OWNER}.github.io/${REPO}/`;
    const G = githubFalso(OWNER, REPO);
    // La planilla: todos elegibles por la estimación (ingreso 2012, 25 años); el primero, con la resolución registrada.
    const filas = [['NRO EXP SUAC', 'FECHA INGRESO', 'ANTIGUEDAD', 'ESTADO TRAMITE', 'INICIADOR', 'NRO RESOLUCION']];
    EXPS.forEach(([E], i) => filas.push([E, '01/03/2012', 25, 'EN TRAMITE', 'PRUEBA INVENTADO', i === 0 ? '123' : '']));
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'SIA');
    const rutaSia = path.join(tmp('xlsx'), 'planilla_inventada.xlsx');
    fs.writeFileSync(rutaSia, XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }));
    console.log(`Prueba de los emplazados sin respuesta: ${EXPS.length} expedientes inventados · ${BASE}`);

    const nav = await pw.chromium.launch({ headless: !o.ver });
    const red = [], errores = [];
    const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
    async function contexto(oscuro) {
      const ctx = await nav.newContext({ viewport: { width: 1360, height: 950 }, colorScheme: oscuro ? 'dark' : 'light', reducedMotion: 'reduce' });
      ctx.on('request', q => { if (/^https?:/.test(q.url())) red.push(new URL(q.url()).host); });
      await ctx.route('**/*', r => r.abort());
      await ctx.route(BASE + '**', route => {
        const u = new URL(route.request().url()), rel = decodeURIComponent(u.pathname.slice(`/${REPO}/`.length)) || 'index.html';
        if (rel.startsWith('datos/')) { const b = G.archivoEn('main', rel); return b == null ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }, body: b }); }
        const [raiz, f] = rel.startsWith('__pdf/') ? [dirPdf, path.join(dirPdf, rel.slice(6))] : [sitio, path.join(sitio, rel)];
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
    async function ingresar(pg, usuario, clave, hash) {
      await pg.goto(BASE + 'index.html' + (hash || ''));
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
    const corrido = pg => pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const resumen = pg => pg.evaluate(() => {
      const f = document.querySelector('#rsUEST .rs-nc-f:has(use[href="#ic-emplazado"])');
      const tarjeta = [...document.querySelectorAll('#protagonista *')].map(x => x.textContent).join(' ');
      return { aviso: document.getElementById('avisoCorte').textContent, fila: f ? { n: f.querySelector('b').textContent, t: f.querySelector('.rs-nc-t').textContent, lista: f.dataset.lista } : null,
        elegibles: (document.querySelector('#protagonista') || { textContent: '' }).textContent.replace(/\s+/g, ' ').slice(0, 200), tarjeta: tarjeta.length };
    });
    const filasTxt = pg => pg.evaluate(() => [...document.querySelectorAll('#filas tr.fila')].map(tr => tr.textContent.replace(/\s+/g, ' ')));

    const ctx = await contexto(false);
    const pg = await ctx.newPage(); vigilar(pg, 'administración');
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
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(600);
      const antes = await resumen(pg);
      control('antes de mirar el disco: ningún emplazado', !antes.fila && !/emplazad/i.test(antes.aviso), antes.aviso);
      await pg.evaluate(async lista => {
        const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('disco', { create: true });
        for (const r of lista) {
          const bytes = await (await fetch('__pdf/' + encodeURIComponent(r))).arrayBuffer();
          const w = await (await d.getFileHandle(r, { create: true })).createWritable(); await w.write(bytes); await w.close();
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
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.total > 0 && f.hechos === f.total; }, null, 300000);
      const regs = Object.values(await pg.evaluate(() => window.__registros));
      const lista = D.emplazadosDe(regs);
      control('el diagnóstico (disco-7) marca solo los dos emplazados sin respuesta, con la página del emplazamiento',
        regs.every(r => r.v === D.VERSION_REGLAS) && JSON.stringify(lista.map(x => [x.expediente, x.global + 1])) === JSON.stringify(Object.entries(EMPLAZADOS)), JSON.stringify(lista.map(x => [x.expediente, x.global + 1])));
      const deLaWeb = await pg.evaluate(() => window.PIERRI_WEB.disco.emplazados());
      control('la web los da al Tablero sin volver al disco, y sin texto', JSON.stringify(deLaWeb.map(x => x.expediente)) === JSON.stringify(Object.keys(EMPLAZADOS)) && !/EMPLAZ|PRUEBA/.test(JSON.stringify(deLaWeb)), JSON.stringify(deLaWeb));

      // 3. El Resumen: el estado en la UEST, como contexto; los emplazados siguen en su resultado.
      await pg.evaluate(() => { location.hash = '#resumen'; });
      await esperar(pg, () => !!document.querySelector('#rsUEST use[href="#ic-emplazado"]'), null, 60000).catch(() => {});
      const r1 = await resumen(pg);
      control('el encabezado del Resumen no saca a los emplazados', /^5 expedientes · /.test(r1.aviso) && !/no se cuenta/.test(r1.aviso), r1.aviso);
      control('«Estado en la UEST»: «Emplazados, sin respuesta», con su ícono y su cifra, que abre el filtro «Trámite en la UEST»', r1.fila && r1.fila.n === '2' && r1.fila.t === 'Emplazados, sin respuesta' && r1.fila.lista === 'TRAM:EMPLAZADO', JSON.stringify(r1.fila));
      const nEleg = await pg.evaluate(() => { const t = [...document.querySelectorAll('#protagonista [data-lista], #protagonista a, #protagonista button')].find(x => /Elegibles/.test(x.textContent)); return t ? t.textContent.replace(/\s+/g, ' ') : document.getElementById('protagonista').textContent.replace(/\s+/g, ' '); });
      control('los emplazados siguen en Elegibles (estimados): son 5, el 100 % de 5', /5\s*100 % de 5 expedientes/.test(nEleg), nEleg.slice(0, 160));
      for (const [ancho, oscuro] of [[1360, false], [390, true]]) {
        await pg.setViewportSize({ width: ancho, height: 900 }); await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' }); await pg.waitForTimeout(300);
        control(`el Resumen a ${ancho} px${oscuro ? ' y en oscuro' : ''} no se corre de costado`, (await corrido(pg)) <= 0);
        await captura(pg, `resumen_${ancho}_${oscuro ? 'oscuro' : 'claro'}`);
      }
      await pg.setViewportSize({ width: 1360, height: 950 }); await pg.emulateMedia({ colorScheme: 'light' });

      // 4. Expedientes: el filtro, la etiqueta y la ficha.
      await pg.click('#rsUEST a.rs-nc-f:has(use[href="#ic-emplazado"])'); await pg.waitForTimeout(600);
      const ex = await pg.evaluate(() => ({ hash: location.hash, tram: document.getElementById('fTram').value, etiq: document.getElementById('etiquetasF').textContent,
        opcion: !document.querySelector('#fTram option[value="EMPLAZADO"]').hidden }));
      const fs1 = await filasTxt(pg);
      control('la fila abre Expedientes con «Trámite en la UEST: Emplazado, sin respuesta» (tram=EMPLAZADO), con los dos', /^#expedientes\?.*tram=EMPLAZADO/.test(ex.hash) && ex.tram === 'EMPLAZADO' && ex.opcion && fs1.length === 2
        && /En la UEST: emplazado, sin respuesta/i.test(ex.etiq) && !/0999/.test(ex.hash), `${ex.hash} · ${fs1.length} · ${ex.etiq}`);
      const lin = await pg.evaluate(() => [...document.querySelectorAll('#filas tr.fila')].map(tr => ({ tag: (tr.querySelector('td.res .tag') || {}).textContent, u: (tr.querySelector('.fila-uest') || {}).textContent,
        t: (tr.querySelector('.fila-uest') || {}).title })));
      // (El próximo paso ya no está en la lista: se lee en «Lo que sigue» de la ficha de cada uno.)
      for (let i = 0; i < lin.length; i++) {
        await pg.click(`#filas tr.fila >> nth=${i}`); await pg.waitForTimeout(400);
        lin[i].paso = await pg.evaluate(() => { const e = document.querySelector('#filas tr.det .lo-que-sigue b'); return e ? e.textContent.trim() : ''; });
        await pg.click(`#filas tr.fila >> nth=${i}`); await pg.waitForTimeout(400);
      }
      control('cada uno: su resultado (Elegible, estimado) y debajo «En la UEST: emplazado, sin respuesta» con el disco como fuente; nunca «archivado», «no acreditó» ni «no se cuenta»',
        lin.every(x => x.tag === 'Elegible (estimado)' && x.u === 'En la UEST: emplazado, sin respuesta' && /Fuente: disco de SIPO: pág\. 6/.test(x.t)) && fs1.every(t => !/archivad|acredit|no se cuenta/i.test(t)), JSON.stringify(lin).slice(0, 400));
      control('el paso es el de su certeza: el que tiene la resolución en la planilla está en el disco, así que no se pide el PDF («Está en el disco; …»); el otro, «todavía no hay resolución»',
        lin.length === 2 && lin.some(x => /^Está en el disco; la resolución no apareció$|^La resolución está en el disco, pág\. \d+$/.test(x.paso)) && lin.some(x => x.paso === 'Nada por ahora: todavía no hay resolución') && !lin.some(x => /conseguir el PDF/i.test(x.paso)), lin.map(x => x.paso).join(' | '));
      await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(500);
      const fi = await pg.evaluate(() => { const d = document.querySelector('#filas tr.det'); if(!d) return null; const q = s => ((d.querySelector(s) || {}).textContent || '').replace(/\s+/g, ' ').trim();
        const dt = [...d.querySelectorAll('dl.ficha-datos dt')].find(x => x.textContent.trim() === 'Trámite en la UEST'), dd = dt && dt.nextElementSibling;
        return { exp: d.dataset.hash, res: q('.res-caja .rc-res'), i: q('.res-caja .fi-i-t'), reg: q('.reg-chip'), uest: dd ? dd.querySelector('button.df').textContent : null,
          fuente: dd ? dd.querySelector('.df-ic').getAttribute('aria-label') : null, ind: dd ? ((dd.querySelector('.uest-ind') || {}).textContent || '') : '', txt: d.textContent.replace(/\s+/g, ' ') }; });
      const pag1 = EMPLAZADOS['0999-440001/2004'];
      control('la ficha: el resultado (Elegible), «Trámite en la UEST: emplazado, sin respuesta · pág. 6» con el disco como fuente, y el indicio para la antigüedad, a revisar',
        fi && fi.res === 'Elegible' && fi.i === 'solo la antigüedad de la posesión' && fi.uest === `emplazado, sin respuesta · pág. ${pag1}` && fi.fuente === `Fuente: disco de SIPO: pág. ${pag1}`
        && fi.ind === `Indicio para la antigüedad, a revisar: la UEST emplazó por falta de documentación de la posesión (pág. ${pag1}).` && !/no se cuenta/.test(fi.reg + fi.txt) && !/archivad|acredit/i.test(fi.res + fi.reg + fi.uest),
        fi ? JSON.stringify(fi).slice(0, 500) : 'sin ficha');
      await pg.click('#filas tr.det [data-pest="indice"]').catch(() => {});
      await esperar(pg, () => /Último acto: emplazamiento/.test((document.querySelector('#filas tr.det .ix-saltos') || {}).textContent || ''), null, 30000).catch(() => {});
      const ix = await pg.evaluate(() => { const s = [...document.querySelectorAll('#filas tr.det .ix-salto')].find(x => /Último acto/.test(x.textContent)); const b = s && s.querySelector('[data-doc-ver]');
        return s ? { t: s.textContent.replace(/\s+/g, ' '), n: b && Number(b.dataset.n), ico: !!s.querySelector('use[href="#ic-emplazado"]') } : null; });
      control('el índice del expediente: el salto «Último acto: emplazamiento», con «Ver la página» en esa página', ix && ix.n === pag1 - 1 && ix.ico && new RegExp(`pág\\. ${pag1}`).test(ix.t), JSON.stringify(ix));
      for (const [ancho, oscuro] of [[1360, true], [390, false]]) {
        await pg.setViewportSize({ width: ancho, height: 900 }); await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' }); await pg.waitForTimeout(300);
        control(`Expedientes con la ficha abierta, a ${ancho} px${oscuro ? ' y en oscuro' : ''}, no se corre de costado`, (await corrido(pg)) <= 0);
        await captura(pg, `ficha_${ancho}_${oscuro ? 'oscuro' : 'claro'}`);
      }
      await pg.setViewportSize({ width: 1360, height: 950 }); await pg.emulateMedia({ colorScheme: 'light' });

      // 5. Al recargar, el filtro vuelve de la dirección cuando llega lo del disco.
      await ingresar(pg, USUARIO, CLAVE, '#expedientes?tram=EMPLAZADO');
      await esperar(pg, () => document.querySelectorAll('#filas tr.fila').length === 2 && document.getElementById('fTram').value === 'EMPLAZADO', null, 60000).catch(() => {});
      control('al recargar con tram=EMPLAZADO en la dirección, la lista abre con el filtro y los dos', (await filasTxt(pg)).length === 2 && (await pg.evaluate(() => document.getElementById('fTram').value)) === 'EMPLAZADO');

      // 6. «Revisar a ojo» y el resumen para el chat.
      const k = await pg.evaluate(async () => (await window.PIERRI_WEB.disco.revision()).casos.filter(c => c.g === 'K').map(c => ({ e: c.expediente, d: c.desde, q: c.pregunta })));
      control('«Revisar a ojo»: el grupo K, con la página del emplazamiento y su pregunta', JSON.stringify(k.map(c => [c.e, c.d + 1])) === JSON.stringify(Object.entries(EMPLAZADOS))
        && k.every(c => c.q === '¿El último acto es un emplazamiento sin respuesta?'), JSON.stringify(k));
      // Una respuesta de K (el punto 14 va con alguna respuesta).
      await pg.evaluate(id => window.PIERRI_WEB.disco.responder(id, { r: 'si' }), 'K|' + Object.keys(EMPLAZADOS)[0]);
      await pg.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().estado === 'listo');
      await pg.click('#btnDiscoResumen');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.resumen && f.resumen.firma === f.firma && !(f.avance && f.avance.que === 'resumen'); }, null, 120000);
      const res = (await pg.evaluate(() => window.PIERRI_WEB.disco.foto().resumen)) || {}, txt = String(res.texto || '');
      control('el resumen: los emplazados en el punto 9 (de ellos, con resolución según la planilla) y K en el 14, y pasa su control', res.ok && D.controlResumen(txt).ok
        && /- Emplazados sin respuesta \(el último acto con contenido es un emplazamiento bajo apercibimiento de archivo, sin nada después; contexto, se evalúan igual\): 2 · de ellos, con resolución según la planilla: 1/.test(txt)
        && /- K\. Emplazado, sin respuesta: el último acto es un emplazamiento bajo apercibimiento de archivo: 2 casos \(de 2\) · sí 1 · no 0 · no sé 0 · sin responder 1/.test(txt) && !/0999/.test(txt), `${res.ok} · ${D.controlResumen(txt).problemas.join(' | ')} · ${(txt.match(/- K\.[^\n]*/) || [''])[0]}`);

      // 7. Consulta: sin el disco, no tiene la marca (es del administrador en la computadora del disco), y sin errores.
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: 'consulta', nombre: 'Consulta de prueba', rol: 'veedor', clave: 'clave-de-consulta-1' }) }));
      const ctxC = await contexto(true), pgC = await ctxC.newPage(); vigilar(pgC, 'Consulta');
      await ingresar(pgC, 'consulta', 'clave-de-consulta-1', '#resumen');
      await pgC.waitForTimeout(800);
      const rc = await resumen(pgC);
      control('Consulta: sin la marca del disco, sin errores', !rc.fila && !/emplazad/i.test(rc.aviso), rc.aviso);
      await ctxC.close();
    } catch (e) {
      control('la prueba terminó sin excepciones', false, e.stack || String(e));
      if (o.capturas) { try { fs.mkdirSync(o.capturas, { recursive: true }); await pg.screenshot({ path: path.join(o.capturas, 'falla.png'), fullPage: true }); } catch (x) { /* sin captura */ } }
    }
    control('ningún pedido a la IA, y fuera del sitio solo GitHub (y las letras y el mapa)', !red.includes('api.anthropic.com') && red.every(h => [new URL(BASE).host, 'api.github.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'wms.ign.gob.ar', 'server.arcgisonline.com', 'cdnjs.cloudflare.com'].includes(h)), [...new Set(red)].join(', '));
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
