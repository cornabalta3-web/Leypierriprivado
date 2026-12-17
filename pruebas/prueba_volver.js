#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba del «atrás» y del botón «‹ Volver» en el navegador
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_volver.js — prueba en Chromium que el «atrás» del navegador (y el gesto de volver del teléfono) y el
 * botón «‹ Volver» del Tablero deshacen el último paso, y que «adelante» lo rehace. Todo con datos inventados.
 *
 * Se corre de tres maneras:
 *   - el Tablero servido como el kit, con /api falso (como pruebas/prueba_resumen.js), con Administración y con Consulta,
 *     a 1360 y 390 px, en claro y oscuro;
 *   - abierto suelto con doble clic (file://), con un archivo inventado; y también con un navegador que no deja tocar el
 *     historial (pushState tira un error): el botón anda igual, con su pila propia;
 *   - la web armada por armar_web.js, con un GitHub falso (como pruebas/prueba_panel_disco.js), con Administración y con
 *     Consulta: ahí está además el visor del PDF (un PDF inventado, guardado cifrado en el GitHub falso).
 *
 * Los recorridos, cada uno con page.goBack()/goForward() y también con el botón:
 *   - Resumen → un departamento del mapa → atrás vuelve a la provincia (y adelante lo vuelve a abrir);
 *   - Resumen → la cifra Elegibles → la lista con su filtro → atrás vuelve al Resumen;
 *   - el menú: Resumen → Expedientes → Configuración (Mapa, para Consulta) → atrás, atrás;
 *   - la lista → una ficha (en el lugar, con la lista a la vista) → atrás cierra la ficha; otra ficha con una abierta
 *     queda sola y no suma otro «atrás»;
 *   - la ficha → el PDF → atrás cierra el visor (en la web);
 *   - el Mapa → pantalla completa → atrás sale;
 *   - un departamento → «Abrir en el mapa grande» → atrás vuelve al Resumen con el departamento abierto.
 * Y las secuencias del «‹ Volver» trabado (secuencias()), con el botón y con el atrás: otra pantalla → Expedientes → ficha →
 * Volver (cierra la ficha y queda Expedientes) → Volver (la otra pantalla); la trampa (ficha → otra pantalla por el menú →
 * Expedientes por el menú: la lista, sin la ficha de antes); dos fichas seguidas; Resumen → Elegibles → ficha; Mapa →
 * Lista → ficha; «Cerrar» y Esc; recargar con una ficha abierta. Ninguna queda trabada: de ahí, Volver una y otra vez
 * llega a la primera pantalla, y cada vez cambia algo de lo que se ve.
 * Además: en la primera pantalla no hay «‹ Volver»; una dirección escrita a mano (#mapa, #expedientes) sigue andando y
 * deja su «atrás»; lo que se cierra con su propio botón (el «Cerrar el PDF», «‹ Toda la provincia», tocar de nuevo la
 * fila, Esc en la pantalla completa) saca su entrada: nunca queda un «atrás» que no hace nada; el botón dice a dónde
 * vuelve; se ve y se toca a 390 px sin tapar nada; en la pantalla de ingreso el «atrás» no rompe nada; sin errores de JS.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_volver.js
 *   además: --sitio <carpeta>     un sitio ya armado con «node armar_web.js --salida <carpeta>» (sin esto lo arma en una
 *                                 carpeta temporal)
 *           --capturas <carpeta>  deja ahí las capturas
 *           --sin-web             no prueba la web armada
 *           --solo-web            prueba solo la web armada
 *           --sin-suelto, --solo-suelto   sin el suelto (file://), o solo el suelto
 *           --rol admin|veedor, --ancho 1360|390   solo ese perfil o ese ancho (el kit y la web; con --sin-web o --solo-web, ninguna corrida pasa
 *                                 de los 10 minutos: el kit entero son ocho pasadas de unos 3 minutos)
 *           --una                 una sola pasada del kit y de la web (Administración, 1360, claro)
 *           --ver                 muestra el navegador mientras corre
 * Necesita Playwright con su Chromium, instalado aparte y fuera de package.json (ver pruebas/prueba_panel_disco.js).
 * Termina con 0 si pasan todos los controles; con 1 si alguno falla (los nombra); con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const R = path.resolve(__dirname, '..');
const BASE = 'http://pierri.test/';
const LEAF = path.join(R, 'web', 'vendor', 'leaflet');

function cargarPlaywright() {
  const candidatos = [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'];
  for (const c of candidatos.filter(Boolean)) { try { return require(c); } catch (e) { /* el siguiente */ } }
  return null;
}
function opciones() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) { const c = a[k].replace(/^--/, ''); if (c === 'capturas' || c === 'sitio') o[c] = path.resolve(a[++k]); else if (c === 'rol' || c === 'ancho') o[c] = a[++k]; else o[c] = true; }
  return o;
}
const resultados = [];
function control(nombre, ok, detalle) {
  resultados.push({ nombre, ok: !!ok, detalle });
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${detalle ? ' — ' + detalle : ''}`);
  return !!ok;
}

// ───────────────────────────── Los datos inventados ─────────────────────────────
// Localidades con un punto aproximado (geografía pública, no datos de nadie).
const LUGARES = [['CORDOBA', 'CAPITAL', -31.42, -64.19], ['RIO CUARTO', 'RIO CUARTO', -33.13, -64.35], ['VILLA MARIA', 'GRAL SAN MARTIN', -32.41, -63.24],
  ['SAN FRANCISCO', 'SAN JUSTO', -31.43, -62.08], ['VILLA CARLOS PAZ', 'PUNILLA', -31.42, -64.5], ['JESUS MARIA', 'COLON', -30.98, -64.09]];
function registrosInventados(n) {
  let s = 7; const az = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const L = [];
  for (let i = 0; i < n; i++) {
    const [localidad, dep_nombre, lat, lon] = LUGARES[Math.floor(Math.pow(az(), 1.5) * LUGARES.length)];
    const x = az(), estado = x < 0.6 ? 'ELEGIBLE' : x < 0.85 ? 'NO_ELEGIBLE' : 'SIN_DATO';
    const y = az(), geo = { localidad, dep_nombre };
    if (y < 0.3) Object.assign(geo, { lat, lon, ubicacion_aproximada: 'localidad' });
    else if (y < 0.9) Object.assign(geo, { lat: lat + (az() - 0.5) * 0.1, lon: lon + (az() - 0.5) * 0.1 });
    L.push({ hash: 'inv' + String(i).padStart(4, '0'), fuente: 'texto', archivo: `inventado_${i}.pdf`, cargado_en: '2026-11-01T10:00:00Z',
      derivado: { expediente: `EXP-INVENTADO-${String(i + 1).padStart(5, '0')}`, tipo_documento: 'RESOLUCION_INSCRIPCION', resolucion_numero: String(100 + i), resolucion_anio: 2021,
        posee_desde: { ELEGIBLE: '1995-01-01', NO_ELEGIBLE: '2012-01-01', SIN_DATO: null }[estado], posee_desde_precision: 'anio',
        elegibilidad: { estado, borde: false, fechaLimite: '2006-01-01' }, geo, senales: [], motivos_revision: [], revision: i % 11 === 0 ? { revisado: true, revisor: 'prueba' } : undefined } });
  }
  return L;
}
const DATOS = { registros: registrosInventados(260), resumen: { padron: { archivo: 'padron_inventado.xls', filas: 20 } }, config: { regla: 'CORTE_FIJO', fechaCorte: '2006-01-01', margenBordeMeses: 12, fijado: '2026-11-01' } };
const PERM = { admin: { ver: true, revisar: true, cargar: true, administrar: true }, veedor: { ver: true, revisar: false, cargar: false, administrar: false } };
const ROL = { admin: 'Administración', veedor: 'Consulta' };
const TESELA = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#ECEBE6"/></svg>';

// ───────────────────────────── El navegador ─────────────────────────────
async function rutasComunes(ctx) {
  await ctx.route(/^https?:\/\//, r => r.abort());
  await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.js/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(LEAF, 'leaflet.js'), 'utf8') }));
  await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.css/, r => r.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(LEAF, 'leaflet.css')) }));
  await ctx.route(/^https:\/\/(wms\.ign\.gob\.ar|server\.arcgisonline\.com|idecor-ws\.mapascordoba\.gob\.ar)\//, r => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: TESELA }));
}
function vigilar(pg) {
  pg.errores = [];
  pg.on('pageerror', e => pg.errores.push(e.message));
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_ABORTED|net::/.test(m.text())) pg.errores.push('consola: ' + m.text()); });
  // En el celular, «Cerrar sesión» pregunta antes: se acepta (y se anota); lo demás se cancela, como siempre.
  pg.on('dialog', d => { if (/¿Cerrar la sesión\?/.test(d.message())) { pg.preguntoSalir = true; d.accept(); } else d.dismiss(); });
}
async function contexto(nav, { ancho, oscuro }) {
  const movil = ancho < 700;
  return nav.newContext(Object.assign({ viewport: { width: ancho, height: movil ? 780 : 950 }, colorScheme: oscuro ? 'dark' : 'light' }, movil ? { hasTouch: true, isMobile: true } : {}));
}
/** El Tablero servido como el kit, con este usuario y los datos inventados. Se entra sin hash: la primera pantalla. */
async function abrirKit(nav, { rol, ancho, oscuro }) {
  const ctx = await contexto(nav, { ancho, oscuro });
  await rutasComunes(ctx);
  const tablero = fs.readFileSync(path.join(R, 'tablero_pierri.html'));
  await ctx.route(BASE + '**', r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/' || u.pathname.endsWith('.html')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: tablero });
    const json = x => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
    if (u.pathname === '/api/yo') return json({ usuario: rol, nombre: 'Persona de prueba', rol, rol_nombre: ROL[rol], permisos: PERM[rol] });
    if (u.pathname === '/api/datos') return json(DATOS);
    if (u.pathname === '/api/usuarios') return json({ usuarios: [] });
    if (u.pathname === '/api/auditoria') return json({ eventos: [] });
    return json({});
  });
  const pg = await ctx.newPage(); vigilar(pg);
  await pg.goto(BASE);
  await listo(pg);
  return pg;
}
async function listo(pg) {
  await pg.waitForFunction(() => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo') && window.PierriNav, null, { timeout: 60000 });
  await pg.waitForTimeout(400); await esperarMapa(pg);
}
async function esperarMapa(pg) {
  await pg.waitForFunction(() => !window.PierriMapaResumen || window.PierriMapaResumen.listo(), null, { timeout: 10000 }).catch(() => {});
  await pg.waitForTimeout(150);
}
/** Lo que se ve: la pantalla, el departamento del Resumen, la ficha, el visor, la pantalla completa, el botón y los pasos. */
function ver(pg) {
  return pg.evaluate(() => {
    const q = s => document.querySelector(s), b = q('#btnVolver');
    const vistas = [...document.querySelectorAll('main section.vista')].filter(s => !s.classList.contains('oculto')).map(s => s.id.slice(2));
    const r = b && b.getBoundingClientRect(), centro = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      hash: location.hash.split('?')[0], vistas, mapa: !q('#v-mapa').classList.contains('oculto') && !q('#v-expedientes').classList.contains('oculto'),
      dep: window.PierriMapaResumen ? window.PierriMapaResumen.dep() : null,
      ficha: !!q('#filas tr.det'), fichas: document.querySelectorAll('#filas tr.det').length, filasVis: [...document.querySelectorAll('#filas tr.fila')].filter(e => e.getClientRects().length).length, visor: !q('#visor').classList.contains('oculto'),
      fichaI: (d => d && d.previousElementSibling ? d.previousElementSibling.dataset.i : null)(q('#filas tr.det')),
      completa: document.fullscreenElement === q('#panelMapa') || q('#panelMapa').classList.contains('completo'),
      elegibles: (q('#filtros .chip[data-f="ELEGIBLE"]') || {}).getAttribute ? q('#filtros .chip[data-f="ELEGIBLE"]').getAttribute('aria-pressed') === 'true' : false,
      fDep: q('#fDep').value,
      volver: b && !b.classList.contains('oculto') && !!b.offsetParent ? { texto: b.textContent, titulo: b.title, aria: b.getAttribute('aria-label'), w: r.width, h: r.height, x: r.left, y: r.top, tocable: !!centro && (centro === b || b.contains(centro)),
        enCab: !!b.closest('.cab'), antesDelTitulo: !!(b.nextElementSibling && b.nextElementSibling.tagName === 'H1') } : null,
      nav: window.PierriNav.estado(), corrimiento: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
}
const vistaDe = v => v.mapa ? 'mapa' : v.vistas[0];
async function quieto(pg, ms) { await pg.waitForTimeout(ms || 450); await esperarMapa(pg); }
/** «Atrás» de una de las dos maneras: el navegador (page.goBack) o el botón «‹ Volver». */
async function atras(pg, modo) {
  if (modo === 'boton') await pg.click('#btnVolver');
  else await pg.goBack({ waitUntil: 'commit', timeout: 5000 }).catch(() => pg.evaluate(() => history.back()));
  await quieto(pg);
}
async function adelante(pg) { await pg.goForward({ waitUntil: 'commit', timeout: 5000 }).catch(() => pg.evaluate(() => history.forward())); await quieto(pg); }
/** Ningún paso dado quedó sin verse: el próximo «atrás» siempre hace algo. Y la entrada del historial es la del último paso. */
const sinMuertos = v => v.nav.pasos.every(p => p.vivo) && (v.nav.sinHistoria || v.nav.i === v.nav.prof);
const tieneBoton = (v, titulo) => !!v.volver && v.volver.texto === '‹ Volver' && v.volver.titulo === titulo && v.volver.aria === titulo;
async function foto(pg, o, nombre) { if (o.capturas) { await pg.waitForTimeout(150); await pg.screenshot({ path: path.join(o.capturas, nombre + '.png') }); } }
async function irA(pg, h) { await pg.evaluate(h => { location.hash = h; }, h); await quieto(pg); }
/** Vuelve al Resumen sin departamento y sin pasos: recargar la página deja todo como al entrar. */
async function deNuevo(pg) { await pg.evaluate(() => { location.hash = ''; }); await pg.reload(); await listo(pg); }

// ───────────────────────────── Los recorridos ─────────────────────────────
/**
 * Los recorridos de la lista de arriba, en una página ya abierta en el Resumen. et: el nombre del caso. web: hay visor.
 * conDep: hay mapa de Leaflet en el Resumen (suelto y sin internet no hay).
 */
async function recorridos(pg, et, o, { rol, web, conDep = true, conPantallaCompleta = true, recargar = null }) {
  const admin = rol === 'admin';
  // La primera pantalla: el Resumen, sin «‹ Volver».
  let v = await ver(pg);
  control(`${et}: en la primera pantalla (${vistaDe(v)}) no hay «‹ Volver»`, vistaDe(v) === 'resumen' && !v.volver && v.nav.prof === 0, JSON.stringify(v.nav));
  for (const modo of ['nav', 'boton']) {
    const M = modo === 'nav' ? 'atrás del navegador' : 'botón «‹ Volver»';
    // 1. Resumen → departamento del mapa → atrás vuelve a la provincia.
    if (conDep) {
      await pg.click('#rsDeps a.rs-dep[data-dep="CAPITAL"]'); await quieto(pg, 900);
      v = await ver(pg);
      control(`${et} · ${M}: abrir Capital deja «‹ Volver» que dice «Volver a toda la provincia»`, v.dep === 'CAPITAL' && tieneBoton(v, 'Volver a toda la provincia') && v.hash === '#resumen', JSON.stringify(v.volver));
      if (modo === 'nav') await foto(pg, o, `${et}_departamento`);
      await atras(pg, modo); await quieto(pg, 700); v = await ver(pg);
      control(`${et} · ${M}: vuelve a toda la provincia, sin «‹ Volver»`, !v.dep && vistaDe(v) === 'resumen' && !v.volver && v.nav.prof === 0, `dep ${v.dep} · ${JSON.stringify(v.nav)}`);
      if (modo === 'nav') {
        await adelante(pg); await quieto(pg, 900); v = await ver(pg);
        control(`${et}: adelante vuelve a abrir Capital`, v.dep === 'CAPITAL' && v.nav.prof === 1, `dep ${v.dep}`);
        // «‹ Toda la provincia» hace lo mismo que atrás: no deja un «atrás» que no hace nada.
        await pg.click('#rsMapaL .mn-miga button[data-sube="0"]'); await quieto(pg, 700); v = await ver(pg);
        control(`${et}: «‹ Toda la provincia» vuelve y saca su entrada (no queda un «atrás» muerto)`, !v.dep && v.nav.prof === 0 && sinMuertos(v) && !v.volver, JSON.stringify(v.nav));
      }
    }
    // 2. Resumen → cifra Elegibles → la lista con su filtro → atrás vuelve al Resumen.
    await pg.click('#protagonista a[data-lista="ELEGIBLE"]'); await quieto(pg);
    v = await ver(pg);
    control(`${et} · ${M}: la cifra Elegibles abre la lista con su filtro y «‹ Volver» dice «Volver al Resumen»`, vistaDe(v) === 'expedientes' && v.elegibles && tieneBoton(v, 'Volver al Resumen') && v.volver.enCab && v.volver.antesDelTitulo && v.volver.tocable,
      JSON.stringify(v.volver));
    if (modo === 'nav') await foto(pg, o, `${et}_lista_elegibles`);
    await atras(pg, modo); v = await ver(pg);
    control(`${et} · ${M}: atrás vuelve al Resumen`, vistaDe(v) === 'resumen' && v.hash === '#resumen' && !v.volver && v.nav.prof === 0, `${v.hash} · ${vistaDe(v)}`);
    if (modo === 'nav') {
      await adelante(pg); v = await ver(pg);
      control(`${et}: adelante vuelve a la lista con Elegibles`, vistaDe(v) === 'expedientes' && v.elegibles && v.hash === '#expedientes', `${v.hash} · ${v.elegibles}`);
      await atras(pg, modo);
    }
    // 2b. El interruptor Lista | Mapa, con el teclado: la flecha pasa al Mapa (deja su «atrás») y el foco queda en «Mapa».
    if (modo === 'nav') {
      await pg.click('nav a.item[data-vista="expedientes"]'); await quieto(pg);
      const alto = await pg.evaluate(() => [...document.querySelectorAll('#v-expedientes .interruptor [role="tab"]')].map(a => Math.round(a.getBoundingClientRect().height)));
      await pg.focus('#tabLista'); await pg.keyboard.press('ArrowRight'); await quieto(pg, 700);
      v = await ver(pg);
      const foco = await pg.evaluate(() => document.activeElement && document.activeElement.id);
      control(`${et}: el interruptor (pestañas de ${alto.join(' y ')} px): la flecha abre el Mapa, el foco queda en «Mapa» y «‹ Volver» vuelve a la lista`, alto.length === 2 && alto.every(h => h >= 44) && vistaDe(v) === 'mapa' && foco === 'tabMapa' && tieneBoton(v, 'Volver a la lista de Expedientes'), `${vistaDe(v)} · ${foco} · ${JSON.stringify(v.volver)}`);
      await atras(pg, modo); v = await ver(pg);
      control(`${et}: atrás desde el Mapa vuelve a la Lista`, vistaDe(v) === 'expedientes' && await pg.evaluate(() => document.getElementById('tabLista').getAttribute('aria-selected') === 'true'), vistaDe(v));
      await atras(pg, modo); v = await ver(pg);
      control(`${et}: y atrás otra vez, al Resumen`, vistaDe(v) === 'resumen' && v.nav.prof === 0, `${vistaDe(v)} · ${JSON.stringify(v.nav)}`);
    }
    // 3. El menú: Resumen → Expedientes → Configuración (Mapa, para Consulta) → atrás, atrás.
    const tercera = admin ? 'config' : 'mapa', nombreTercera = admin ? 'Configuración' : 'Mapa';
    await pg.click('nav a.item[data-vista="expedientes"]'); await quieto(pg);
    await pg.click(`nav a.item[data-vista="${tercera}"]`); await quieto(pg);
    v = await ver(pg);
    control(`${et} · ${M}: por el menú Resumen → Expedientes → ${nombreTercera}: dos pasos y «Volver a la lista de Expedientes»`, vistaDe(v) === tercera && v.nav.prof === 2 && tieneBoton(v, 'Volver a la lista de Expedientes') && v.volver.tocable, JSON.stringify(v.volver));
    if (modo === 'nav') await foto(pg, o, `${et}_menu_${tercera}`);
    await atras(pg, modo); v = await ver(pg);
    const ok1 = vistaDe(v) === 'expedientes' && v.hash === '#expedientes' && tieneBoton(v, 'Volver al Resumen');
    await atras(pg, modo); const v2 = await ver(pg);
    control(`${et} · ${M}: atrás, atrás: Expedientes y el Resumen`, ok1 && vistaDe(v2) === 'resumen' && !v2.volver && v2.nav.prof === 0, `${vistaDe(v)} · ${vistaDe(v2)}`);
    if (modo === 'nav') {
      await adelante(pg); await adelante(pg); v = await ver(pg);
      control(`${et}: adelante, adelante rehace las dos pantallas`, vistaDe(v) === tercera && v.nav.prof === 2, vistaDe(v));
      await atras(pg); await atras(pg);
    }
    // 4. La lista → una ficha → atrás cierra la ficha.
    await pg.click('nav a.item[data-vista="expedientes"]'); await quieto(pg);
    await pg.click('#filas tr.fila:nth-child(1) td:first-child'); await quieto(pg, 300);
    v = await ver(pg);
    control(`${et} · ${M}: abrir una ficha la abre en el lugar (la lista sigue) y «‹ Volver» dice «Cerrar la ficha»`, v.ficha && v.filasVis > 1 && tieneBoton(v, 'Cerrar la ficha') && v.nav.prof === 2, JSON.stringify(v.volver));
    // Abrir otra con una abierta: queda una sola, y no suma otro «atrás».
    await pg.click('#filas tr.fila:nth-child(3) td:first-child'); await quieto(pg, 300);
    v = await ver(pg);
    control(`${et} · ${M}: abrir otra ficha cierra la anterior y no suma otro «atrás»`, v.fichas === 1 && v.nav.prof === 2 && sinMuertos(v), JSON.stringify(v.nav));
    if (modo === 'nav') await foto(pg, o, `${et}_ficha`);
    // 5. La ficha → el PDF → atrás cierra el visor (en la web).
    if (web) {
      const conPdf = await pg.$('#filas tr.det [data-verpdf]');
      if (!conPdf) { await pg.click('#btnVolver'); await quieto(pg, 300); await pg.fill('#buscar', 'EXP-INVENTADO-00001'); await pg.press('#buscar', 'Enter'); await quieto(pg); await pg.click('#filas tr.fila td:first-child'); await quieto(pg, 300); }
      v = await ver(pg); const pasosAntes = v.nav.prof;
      await pg.click('#filas tr.det [data-verpdf]'); await pg.waitForFunction(() => document.querySelector('#visorPaginas canvas'), null, { timeout: 30000 }).catch(() => {}); await quieto(pg, 300);
      v = await ver(pg);
      const pagina = await pg.evaluate(() => document.querySelectorAll('#visorPaginas canvas').length), sub = await pg.textContent('#visorSub');
      control(`${et} · ${M}: el PDF abre en el visor (un paso más)`, v.visor && v.ficha && v.nav.prof === pasosAntes + 1 && pagina > 0, `${pagina} páginas (${sub}) · ${JSON.stringify(v.nav)}`);
      if (modo === 'nav') await foto(pg, o, `${et}_visor`);
      if (modo === 'nav') await atras(pg, 'nav'); else await pg.click('#visorCerrar');
      await quieto(pg); v = await ver(pg);
      control(`${et} · ${modo === 'nav' ? M : '«Cerrar el PDF»'}: cierra el visor y la ficha sigue abierta${modo === 'nav' ? '' : ', y saca su entrada'}`, !v.visor && v.ficha && v.nav.prof === pasosAntes && sinMuertos(v) && tieneBoton(v, 'Cerrar la ficha'), JSON.stringify(v.nav));
      if (modo === 'nav') {
        await adelante(pg); await pg.waitForTimeout(600); v = await ver(pg);
        control(`${et}: adelante vuelve a abrir el PDF`, v.visor, JSON.stringify(v.nav));
        await atras(pg, 'nav');
      }
    }
    v = await ver(pg); const conFicha = v.nav.prof;
    await atras(pg, modo); v = await ver(pg);
    control(`${et} · ${M}: atrás cierra la ficha y queda la lista`, !v.ficha && vistaDe(v) === 'expedientes' && v.nav.prof === conFicha - 1 && tieneBoton(v, 'Volver al Resumen'), JSON.stringify(v.nav));
    if (modo === 'nav') {
      await adelante(pg); v = await ver(pg);
      control(`${et}: adelante vuelve a abrir la ficha, en el lugar (con su fila)`, v.ficha && v.filasVis >= 1, '');
      await atras(pg, 'nav'); v = await ver(pg);
      control(`${et}: y atrás la vuelve a cerrar, sin pasos muertos`, !v.ficha && v.nav.prof === conFicha - 1 && sinMuertos(v), JSON.stringify(v.nav));
    }
    await atras(pg, modo); v = await ver(pg);
    control(`${et} · ${M}: y otro atrás, al Resumen`, vistaDe(v) === 'resumen' && v.nav.prof === 0 && !v.volver, vistaDe(v));
    // 6. El Mapa → pantalla completa → atrás sale.
    if (conPantallaCompleta) {
      await pg.click('nav a.item[data-vista="mapa"]'); await quieto(pg, 700);
      await pg.click('#btnMapaCompleto'); await quieto(pg, 600);
      v = await ver(pg);
      control(`${et} · ${M}: pantalla completa es un paso`, v.completa && v.nav.prof === 2, JSON.stringify(v.nav));
      if (modo === 'nav') await foto(pg, o, `${et}_pantalla_completa`);
      // En pantalla completa la cabecera no se ve: el «atrás» del botón se prueba con el del navegador; el botón propio del mapa sale.
      if (modo === 'nav') await atras(pg, 'nav'); else { await pg.click('#btnMapaCompleto'); await quieto(pg, 500); }
      await quieto(pg, 500); v = await ver(pg);
      control(`${et} · ${modo === 'nav' ? M : 'el botón de pantalla completa'}: sale de pantalla completa y queda el mapa${modo === 'nav' ? '' : ' (y saca su entrada)'}`, !v.completa && vistaDe(v) === 'mapa' && v.nav.prof === 1 && sinMuertos(v) && tieneBoton(v, 'Volver al Resumen'), JSON.stringify(v.nav));
      if (modo === 'nav') {
        // Esc también sale, y saca la entrada.
        await pg.click('#btnMapaCompleto'); await quieto(pg, 600); await pg.keyboard.press('Escape');
        // Con la pantalla completa del navegador, Esc la cierra el navegador mismo (Playwright no lo hace): se hace lo mismo que él.
        await pg.evaluate(() => { if (document.fullscreenElement) return document.exitFullscreen(); }); await quieto(pg, 700); v = await ver(pg);
        control(`${et}: Esc sale de pantalla completa y saca su entrada`, !v.completa && v.nav.prof === 1 && sinMuertos(v), JSON.stringify(v.nav));
      }
      await atras(pg, modo); v = await ver(pg);
      control(`${et} · ${M}: del mapa, atrás vuelve al Resumen`, vistaDe(v) === 'resumen' && v.nav.prof === 0, vistaDe(v));
    }
    // 7. Departamento → «Abrir en el mapa grande» → atrás vuelve al Resumen con el departamento.
    if (conDep) {
      await pg.click('#rsDeps a.rs-dep[data-dep="CAPITAL"]'); await quieto(pg, 900);
      await pg.click('#rsDondeCab [data-accion="mapa-dep"]'); await quieto(pg, 700);
      v = await ver(pg);
      control(`${et} · ${M}: «Abrir en el mapa grande» abre el mapa con Capital y «Volver al Resumen»`, vistaDe(v) === 'mapa' && /CAPITAL/i.test(v.fDep) && v.nav.prof === 2 && tieneBoton(v, 'Volver al Resumen'), `${v.fDep} · ${JSON.stringify(v.volver)}`);
      if (modo === 'nav') await foto(pg, o, `${et}_mapa_grande_dep`);
      await atras(pg, modo); await quieto(pg, 700); v = await ver(pg);
      control(`${et} · ${M}: atrás vuelve al Resumen con Capital abierto`, vistaDe(v) === 'resumen' && v.dep === 'CAPITAL' && tieneBoton(v, 'Volver a toda la provincia'), `${vistaDe(v)} · ${v.dep}`);
      await atras(pg, modo); await quieto(pg, 700); v = await ver(pg);
      control(`${et} · ${M}: y otro atrás, a toda la provincia`, !v.dep && v.nav.prof === 0 && !v.volver, `${v.dep} · ${JSON.stringify(v.nav)}`);
    }
  }
  // La dirección escrita a mano: #mapa y #expedientes andan y dejan su «atrás».
  await irA(pg, 'mapa'); v = await ver(pg);
  const a1 = vistaDe(v) === 'mapa' && tieneBoton(v, 'Volver al Resumen');
  await irA(pg, 'expedientes'); v = await ver(pg);
  const a2 = vistaDe(v) === 'expedientes' && tieneBoton(v, 'Volver al mapa') && v.nav.prof === 2;
  await atras(pg, 'nav'); v = await ver(pg); const a3 = vistaDe(v) === 'mapa' && v.hash === '#mapa';
  await atras(pg, 'nav'); v = await ver(pg); const a4 = vistaDe(v) === 'resumen' && v.nav.prof === 0 && !v.volver;
  control(`${et}: el hash escrito a mano (#mapa, #expedientes) anda y atrás vuelve por donde vino`, a1 && a2 && a3 && a4, [a1, a2, a3, a4].join(' '));
  await secuencias(pg, et, { otra: web ? 'planilla' : admin ? 'config' : 'mapa', recargar });
  v = await ver(pg);
  control(`${et}: no se corre de costado`, v.corrimiento <= 0, String(v.corrimiento));
  control(`${et}: sin errores de JavaScript`, !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
}

// ───────────────────────────── Las secuencias del «‹ Volver» trabado ─────────────────────────────
const NOMBRE = { resumen: 'al Resumen', expedientes: 'a la lista de Expedientes', mapa: 'al mapa', planilla: 'a la Planilla de trámites', config: 'a Configuración' };
const queSeVe = v => vistaDe(v) + (v.ficha ? '+ficha' : '') + (v.dep ? '+' + v.dep : '');
/**
 * Vuelve (con el botón o con el «atrás») hasta la primera pantalla. Cada vez tiene que cambiar algo de lo que se ve (nunca
 * un «‹ Volver» que no hace nada) y tiene que llegar en pocas veces (nunca dos pantallas que se mandan una a la otra).
 */
async function hastaElPrincipio(pg, modo, max) {
  const vistos = [];
  for (let k = 0; k < (max || 10); k++) {
    const v = await ver(pg); vistos.push(queSeVe(v));
    if (!v.nav.prof && !v.volver) return { ok: true, vistos, v };
    if (modo === 'boton' && !v.volver) return { ok: false, vistos: vistos.concat('(sin «‹ Volver» y con pasos)'), v };
    await atras(pg, modo); const v2 = await ver(pg);
    if (queSeVe(v2) === queSeVe(v) && v2.nav.prof === v.nav.prof && JSON.stringify(v2.volver) === JSON.stringify(v.volver)) return { ok: false, vistos: vistos.concat('(no hizo nada)'), v: v2 };
  }
  return { ok: false, vistos: vistos.concat('(no llegó)') };
}
/**
 * Las secuencias reales del pedido de Balta («estoy en Expedientes y antes estaba en la Planilla, me vuelve a la Planilla,
 * no a los Expedientes; me quedo trabado en uno»), con el botón y con el «atrás»: cada paso de la persona es una entrada,
 * Volver deshace exactamente el último, abrir y cerrar la ficha son un paso, y después de N Volver se llega a la primera
 * pantalla. otra: la pantalla del menú que no es Expedientes (la Planilla en la web; Configuración o el Mapa en el kit).
 * recargar: recarga la página y deja todo listo (en la web, ingresa de nuevo).
 */
async function secuencias(pg, et, { otra, recargar }) {
  const primera = vistaDe(await ver(pg));
  // La fila n de la lista (contando solo las filas: la ficha abierta es otra fila de la tabla).
  const fila = n => pg.click(`#filas tr.fila >> nth=${n - 1}`, { position: { x: 24, y: 14 } }).then(() => quieto(pg, 300));
  const menu = x => pg.click(`nav a.item[data-vista="${x}"]`).then(() => quieto(pg, x === 'mapa' ? 700 : 450));
  for (const modo of ['boton', 'nav']) {
    const M = modo === 'nav' ? 'atrás del navegador' : 'botón «‹ Volver»';
    let v, r;
    // 1. Otra pantalla → Expedientes → ficha → Volver (cierra la ficha, queda Expedientes) → Volver (la otra pantalla).
    await menu(otra); await menu('expedientes'); await fila(5);
    v = await ver(pg); const ok1 = v.ficha && tieneBoton(v, 'Cerrar la ficha');
    await atras(pg, modo); v = await ver(pg);
    const ok2 = vistaDe(v) === 'expedientes' && !v.ficha && tieneBoton(v, 'Volver ' + NOMBRE[otra]);
    await atras(pg, modo); v = await ver(pg);
    const ok3 = vistaDe(v) === otra && !v.ficha;
    r = await hastaElPrincipio(pg, modo);
    control(`${et} · ${M}: ${otra} → Expedientes → ficha → Volver cierra la ficha y queda en Expedientes → Volver, ${otra} → … la primera pantalla`, ok1 && ok2 && ok3 && r.ok && vistaDe(r.v) === primera, `${ok1} ${ok2} ${ok3} · ${r.vistos.join(' › ')}`);
    // 2. La trampa: con la ficha abierta, ir a otra pantalla por el menú y volver a Expedientes por el menú. La ficha se cerró
    // al salir (es de la lista): se ve la lista, y Volver vuelve a la otra pantalla; de ahí, a la lista con la ficha como estaba.
    await menu('expedientes'); await fila(5); await menu(otra); await menu('expedientes');
    v = await ver(pg); const t1 = vistaDe(v) === 'expedientes' && !v.ficha && v.filasVis > 1 && tieneBoton(v, 'Volver ' + NOMBRE[otra]);
    r = await hastaElPrincipio(pg, modo);
    control(`${et} · ${M}: ficha → ${otra} por el menú → Expedientes por el menú: la lista, sin la ficha de antes; Volver desanda todo y llega a la primera pantalla`, t1 && r.ok
      && r.vistos.join(' › ') === ['expedientes', otra, 'expedientes+ficha', 'expedientes', primera].join(' › '), `${t1} · ${r.vistos.join(' › ')}`);
    // 3. Dos fichas seguidas: queda una sola, y un Volver la cierra (no vuelve a la anterior); la fila, a la vista.
    await menu('expedientes'); await fila(2); await fila(6);
    v = await ver(pg); const d1 = v.fichas === 1 && v.nav.prof === 2, cual = v.fichaI;
    await atras(pg, modo); await quieto(pg, 300); v = await ver(pg);
    const filaVista = await pg.evaluate(i => { const f = document.querySelector(`#filas tr.fila[data-i="${i}"]`).getBoundingClientRect(); return f.top >= 0 && f.bottom <= innerHeight; }, cual);
    const d2 = !v.ficha && vistaDe(v) === 'expedientes' && v.nav.prof === 1 && filaVista;
    r = await hastaElPrincipio(pg, modo);
    control(`${et} · ${M}: dos fichas seguidas: queda una, Volver la cierra con su fila a la vista, y otro Volver a la primera pantalla`, d1 && d2 && r.ok && r.vistos.length === 2, `${d1} ${d2} ${filaVista} · ${r.vistos.join(' › ')}`);
    // 4. Resumen → la cifra Elegibles → ficha → Volver → Volver.
    if (primera === 'resumen') {
      await pg.click('#protagonista a[data-lista="ELEGIBLE"]'); await quieto(pg); await fila(1);
      await atras(pg, modo); v = await ver(pg); const e1 = vistaDe(v) === 'expedientes' && !v.ficha && v.elegibles && tieneBoton(v, 'Volver al Resumen');
      await atras(pg, modo); v = await ver(pg); const e2 = vistaDe(v) === 'resumen' && v.nav.prof === 0 && !v.volver;
      control(`${et} · ${M}: Resumen → Elegibles → ficha → Volver (la lista con Elegibles) → Volver (el Resumen)`, e1 && e2, `${e1} ${e2}`);
    }
    // 5. Mapa → Lista → ficha → Volver (la lista) → Volver (el mapa) → Volver (la primera).
    await menu('mapa'); await pg.click('#tabLista'); await quieto(pg); await fila(4);
    await atras(pg, modo); v = await ver(pg); const m1 = vistaDe(v) === 'expedientes' && !v.ficha && tieneBoton(v, 'Volver al mapa');
    await atras(pg, modo); v = await ver(pg); const m2 = vistaDe(v) === 'mapa';
    r = await hastaElPrincipio(pg, modo);
    control(`${et} · ${M}: Mapa → Lista → ficha → Volver (la lista) → Volver (el mapa) → la primera pantalla`, m1 && m2 && r.ok && vistaDe(r.v) === primera, `${m1} ${m2} · ${r.vistos.join(' › ')}`);
    // 6. La ficha se cierra con su botón y con Esc: saca su entrada (el próximo Volver va a la pantalla de antes).
    if (modo === 'boton') {
      await menu('expedientes'); await fila(3);
      await pg.click('#filas tr.det .fi-cerrar'); await quieto(pg, 400); v = await ver(pg);
      const c1 = !v.ficha && v.nav.prof === 1 && sinMuertos(v) && tieneBoton(v, 'Volver ' + NOMBRE[primera]);
      await fila(3); await pg.keyboard.press('Escape'); await quieto(pg, 400); v = await ver(pg);
      const c2 = !v.ficha && v.nav.prof === 1 && sinMuertos(v);
      r = await hastaElPrincipio(pg, modo);
      control(`${et}: «Cerrar» y Esc cierran la ficha y sacan su entrada`, c1 && c2 && r.ok && r.vistos.length === 2, `${c1} ${c2} · ${r.vistos.join(' › ')}`);
    }
    // 7. Recargar con una ficha abierta: vuelve la lista (la dirección no lleva el expediente) y Volver sigue andando por las
    // pantallas de antes de recargar, sin una entrada que no hace nada (la de la ficha tiene la misma dirección que la lista).
    if (recargar) {
      await menu(otra); await menu('expedientes'); await fila(3);
      await recargar(); v = await ver(pg);
      const g1 = vistaDe(v) === 'expedientes' && !v.ficha && tieneBoton(v, 'Volver a la pantalla anterior');
      await atras(pg, modo); await quieto(pg, 400); v = await ver(pg);
      const g2 = vistaDe(v) === otra;
      r = await hastaElPrincipio(pg, modo);
      control(`${et} · ${M}: recargar con la ficha abierta deja la lista; Volver va a ${otra} (salta la entrada de la ficha) y llega a la primera pantalla`, g1 && g2 && r.ok && vistaDe(r.v) === primera, `${g1} ${g2} · ${r.vistos.join(' › ')}`);
    }
  }
  control(`${et}: las secuencias sin errores de JavaScript`, !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
}

// ───────────────────────────── El suelto (file://) ─────────────────────────────
async function suelto(nav, o, { sinHistoria }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-volver-'));
  const et = sinHistoria ? 'suelto sin historial' : 'suelto';
  try {
    const archivo = path.join(tmp, 'resultados_inventados.json');
    fs.writeFileSync(archivo, JSON.stringify({ sistema: 'Relevamiento Ley Pierri', fecha: '2026-11-01T10:00:00Z', resumen: {}, resultados: DATOS.registros }));
    const ctx = await contexto(nav, { ancho: 1360 });
    await rutasComunes(ctx);
    // Un navegador que no deja tocar el historial: pushState y replaceState tiran un error (como algunos con file://).
    if (sinHistoria) await ctx.addInitScript(() => { const no = () => { throw new DOMException('no se puede tocar el historial', 'SecurityError'); }; history.pushState = no; history.replaceState = no; });
    const pg = await ctx.newPage(); vigilar(pg);
    await pg.goto('file://' + path.join(R, 'tablero_pierri.html').replace(/\\/g, '/')); await pg.waitForTimeout(700);
    let v = await ver(pg);
    control(`${et}: abierto sin hash, primera pantalla sin «‹ Volver»`, !v.volver, vistaDe(v));
    await pg.setInputFiles('#file', archivo); await pg.waitForTimeout(1200);
    // Cargar el archivo lleva al Resumen: no es un paso de la persona que deba deshacerse con «atrás».
    v = await ver(pg);
    control(`${et}: al cargar el archivo, el Resumen sin «‹ Volver»`, vistaDe(v) === 'resumen' && !v.volver, `${vistaDe(v)} · ${JSON.stringify(v.nav)}`);
    if (sinHistoria) {
      // Solo el botón: el menú, la cifra, el departamento y la ficha, con la pila propia.
      await pg.click('#protagonista a[data-lista="ELEGIBLE"]'); await quieto(pg);
      await pg.click('#filas tr.fila td:first-child'); await quieto(pg, 300);
      v = await ver(pg);
      control(`${et}: los pasos se cuentan igual (lista y ficha)`, v.nav.sinHistoria && v.nav.prof === 2 && v.ficha && tieneBoton(v, 'Cerrar la ficha'), JSON.stringify(v.nav));
      await pg.click('#btnVolver'); await quieto(pg); v = await ver(pg);
      const b1 = !v.ficha && vistaDe(v) === 'expedientes';
      await pg.click('#btnVolver'); await quieto(pg); v = await ver(pg);
      control(`${et}: el botón cierra la ficha y vuelve al Resumen con la pila propia`, b1 && vistaDe(v) === 'resumen' && !v.volver, vistaDe(v));
      await pg.click('#rsDeps a.rs-dep[data-dep="CAPITAL"]'); await quieto(pg, 900);
      await pg.click('#btnVolver'); await quieto(pg, 700); v = await ver(pg);
      control(`${et}: el botón vuelve a toda la provincia`, !v.dep && !v.volver, String(v.dep));
      // La trampa, con la pila propia: ficha → Configuración → Expedientes por el menú; el botón desanda todo.
      await pg.click('nav a.item[data-vista="expedientes"]'); await quieto(pg); await pg.click('#filas tr.fila:nth-child(5) td:first-child'); await quieto(pg, 300);
      await pg.click('nav a.item[data-vista="config"]'); await quieto(pg); await pg.click('nav a.item[data-vista="expedientes"]'); await quieto(pg);
      v = await ver(pg); const t1 = !v.ficha && tieneBoton(v, 'Volver a Configuración');
      const r = await hastaElPrincipio(pg, 'boton');
      control(`${et}: ficha → Configuración → Expedientes: la lista sin la ficha, y el botón desanda todo hasta el Resumen`, t1 && r.ok && r.vistos.join(' › ') === 'expedientes › config › expedientes+ficha › expedientes › resumen', `${t1} · ${r.vistos.join(' › ')}`);
      control(`${et}: sin errores de JavaScript`, !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
    } else {
      await recorridos(pg, et, o, { rol: 'admin', web: false });
    }
    await ctx.close();
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// ───────────────────────────── La web armada, con GitHub falso ─────────────────────────────
function githubFalso(OWNER, REPO) {
  // El mismo de pruebas/prueba_panel_disco.js, tomado de su fuente (no se exporta: ese archivo es un programa).
  const fuente = fs.readFileSync(path.join(__dirname, 'prueba_panel_disco.js'), 'utf8');
  const ini = fuente.indexOf('function githubFalso('), fin = fuente.indexOf('const escribe =');
  return new Function('crypto', fuente.slice(ini, fin) + '; return githubFalso;')(crypto)(OWNER, REPO);
}
/** Un PDF inventado de una página, con texto. */
async function pdfInventado() {
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const doc = await PDFDocument.create(), pag = doc.addPage([420, 595]), f = await doc.embedFont(StandardFonts.Helvetica);
  pag.drawText('RESOLUCION INVENTADA PARA LA PRUEBA', { x: 40, y: 540, size: 14, font: f });
  pag.drawText('Expediente EXP-INVENTADO-00001. Nada de esto es de nadie.', { x: 40, y: 510, size: 10, font: f });
  return Buffer.from(await doc.save());
}
async function web(nav, o) {
  const temporales = [];
  try {
    let sitio = o.sitio;
    if (!sitio) { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-volver-sitio-')); temporales.push(d); sitio = path.join(d, 'sitio'); execFileSync(process.execPath, [path.join(R, 'armar_web.js'), '--salida', sitio], { cwd: R, stdio: 'pipe' }); }
    const repoTxt = (fs.readFileSync(path.join(sitio, 'index.html'), 'utf8').match(/window\.PIERRI_WEB_REPO = (\{[^<]*?\});/) || [])[1];
    const { owner: OWNER, repo: REPO } = JSON.parse(repoTxt);
    const WBASE = `https://${OWNER}.github.io/${REPO}/`, G = githubFalso(OWNER, REPO);
    const PDF = await pdfInventado(), { hash } = require('../pierri_lector.js'), hPdf = hash(PDF);
    // El relevamiento inventado, con el primer expediente atado al PDF inventado (ya leído: la web solo lo guarda para verlo).
    const regs = JSON.parse(JSON.stringify(DATOS.registros)); regs[0].hash = hPdf; regs[0].archivo = 'resolucion_inventada.pdf';
    const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.txt': 'text/plain' };
    async function ctxWeb(ancho, oscuro) {
      const ctx = await contexto(nav, { ancho, oscuro });
      await ctx.route('**/*', r => r.abort());
      await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.js/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(LEAF, 'leaflet.js'), 'utf8') }));
      await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.css/, r => r.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(LEAF, 'leaflet.css')) }));
      await ctx.route(/^https:\/\/(wms\.ign\.gob\.ar|server\.arcgisonline\.com|idecor-ws\.mapascordoba\.gob\.ar)\//, r => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: TESELA }));
      await ctx.route(WBASE + '**', route => {
        const u = new URL(route.request().url()), rel = decodeURIComponent(u.pathname.slice(`/${REPO}/`.length)) || 'index.html';
        if (rel.startsWith('datos/')) { const b = G.archivoEn('main', rel); return b == null ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }, body: b }); }
        const f = path.join(sitio, rel);
        if (!f.startsWith(sitio + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, headers: { 'content-type': TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream' }, body: fs.readFileSync(f) });
      });
      await ctx.route('https://api.github.com/**', G.ruta);
      // Los PDF guardados (cifrados, en paquetes) se traen de raw.githubusercontent.com por el commit: el GitHub falso los da enteros.
      await ctx.route('https://raw.githubusercontent.com/**', route => {
        const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*' };
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' });
        const partes = new URL(route.request().url()).pathname.split('/').slice(3).map(decodeURIComponent), b = G.archivoEn(partes[0], partes.slice(1).join('/'));
        return b == null ? route.fulfill({ status: 404, headers: CORS, body: '' }) : route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'application/octet-stream' }, CORS), body: b });
      });
      return ctx;
    }
    async function ingresar(pg, usuario, clave) {
      await pg.goto(WBASE + 'index.html');
      await pg.waitForSelector('#ingForm:not(.oculto)', { timeout: 60000 });
      // Antes de ingresar, «atrás» y una dirección escrita a mano no rompen nada.
      await pg.evaluate(() => { location.hash = 'mapa'; }); await pg.waitForTimeout(200);
      await pg.goBack({ waitUntil: 'commit', timeout: 3000 }).catch(() => {}); await pg.waitForTimeout(200);
      const antes = await pg.evaluate(() => ({ ingreso: !document.getElementById('ingreso').classList.contains('oculto'), volver: (b => !!(b && !b.classList.contains('oculto') && b.offsetParent))(document.getElementById('btnVolver')) }));
      await pg.fill('#ingUsuario', usuario); await pg.fill('#ingClave', clave);
      if (await pg.$('#ingRecordar')) await pg.setChecked('#ingRecordar', false);   // la sesión solo en la página, como antes de «Mantener la sesión abierta» (eso lo prueba prueba_sesion.js)
      await pg.click('#btnIngresar');
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
      await listo(pg);
      return antes;
    }
    // La puesta en marcha, la carga del relevamiento inventado y del PDF, y un usuario de Consulta.
    {
      const ctx = await ctxWeb(1360), pg = await ctx.newPage(); vigilar(pg);
      await pg.goto(WBASE + 'index.html');
      await pg.waitForSelector('#ingInicial:not(.oculto)', { timeout: 60000 });
      await pg.fill('#iniUsuario', 'admin'); await pg.fill('#iniNombre', 'Administración de prueba');
      await pg.fill('#iniClave', 'clave-de-prueba-1'); await pg.fill('#iniClave2', 'clave-de-prueba-1'); await pg.fill('#iniToken', 'token-falso-de-prueba');
      await pg.click('#btnInicial');
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
      const r = await pg.evaluate(async ([texto, pdf]) => {
        const W = window.PIERRI_WEB, a = await W.api('/api/web/importar?nombre=relevamiento_inventado.json', { method: 'POST', body: texto });
        const b = await W.api('/api/pdf?nombre=resolucion_inventada.pdf', { method: 'POST', body: new Blob([Uint8Array.from(atob(pdf), c => c.charCodeAt(0))], { type: 'application/pdf' }) });
        const c = await W.api('/api/web/guardar', { method: 'POST' }).catch(e => ({ error: e.message }));
        await W.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: 'consulta', nombre: 'Consulta de prueba', clave: 'clave-consulta-1', rol: 'veedor' }) });
        return { a, b, c };
      }, [JSON.stringify({ sistema: 'Relevamiento Ley Pierri', fecha: '2026-11-01T10:00:00Z', resumen: {}, resultados: regs }), PDF.toString('base64')]);
      control('web: el relevamiento inventado y el PDF quedan guardados en el GitHub falso', r.a && r.a.ok && r.b && r.b.estado !== 'error', JSON.stringify(r).slice(0, 200));
      await ctx.close();
    }
    for (const [rol, usuario, clave] of [['admin', 'admin', 'clave-de-prueba-1'], ['veedor', 'consulta', 'clave-consulta-1']].slice(0, o.una ? 1 : 2)) {
      for (const [ancho, oscuro] of [[1360, false], [390, true]].slice(0, o.una ? 1 : 2)) {
        if ((o.rol && o.rol !== rol) || (o.ancho && Number(o.ancho) !== ancho)) continue;
        const et = `web ${ROL[rol]} ${ancho}${oscuro ? ' oscuro' : ''}`;
        const ctx = await ctxWeb(ancho, oscuro), pg = await ctx.newPage(); vigilar(pg);
        const antes = await ingresar(pg, usuario, clave);
        control(`${et}: antes de ingresar, «atrás» y #mapa no rompen nada (sigue el ingreso, sin «‹ Volver»)`, antes.ingreso && !antes.volver, JSON.stringify(antes));
        await recorridosWeb(pg, et, o, rol, async () => {
          await pg.reload(); await pg.waitForSelector('#ingForm:not(.oculto)', { timeout: 60000 });
          await pg.fill('#ingUsuario', usuario); await pg.fill('#ingClave', clave);
          if (await pg.$('#ingRecordar')) await pg.setChecked('#ingRecordar', false);
          await pg.click('#btnIngresar'); await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 }); await listo(pg);
        });
        // Cerrar sesión: la página vuelve al ingreso; «atrás» no rompe nada.
        pg.preguntoSalir = false;
        await pg.click('#btnSalir'); await pg.waitForSelector('#ingForm:not(.oculto)', { timeout: 30000 });
        control(`${et}: «Cerrar sesión» ${ancho < 700 ? 'pregunta antes en el celular' : 'no pregunta en la computadora'}`, pg.preguntoSalir === (ancho < 700));
        await pg.evaluate(() => { location.hash = 'expedientes'; }); await pg.waitForTimeout(200);
        await pg.goBack({ waitUntil: 'commit', timeout: 3000 }).catch(() => {}); await pg.waitForTimeout(400);
        const despues = await pg.evaluate(() => ({ ingreso: !document.getElementById('ingreso').classList.contains('oculto'), volver: (b => !!(b && !b.classList.contains('oculto') && b.offsetParent))(document.getElementById('btnVolver')) }));
        control(`${et}: después de cerrar sesión, «atrás» deja el ingreso como está`, despues.ingreso && !despues.volver, JSON.stringify(despues));
        control(`${et}: sin errores de JavaScript (también al salir)`, !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
        await ctx.close();
      }
    }
  } finally { for (const d of temporales) fs.rmSync(d, { recursive: true, force: true }); }
}
/** En la web, la primera pantalla es la que se ve al ingresar; los recorridos empiezan con la cuenta en cero. */
async function recorridosWeb(pg, et, o, rol, recargar) {
  const v = await ver(pg);
  if (v.nav.prof) { await atras(pg, 'nav'); }
  await recorridos(pg, et, o, { rol, web: true, recargar });
}

// ───────────────────────────── Todo ─────────────────────────────
async function main() {
  const o = opciones();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: instalalo aparte (no va en package.json). Ver el comentario de arriba de pruebas/prueba_panel_disco.js.'); return 2; }
  if (o.capturas) fs.mkdirSync(o.capturas, { recursive: true });
  const t0 = Date.now();
  const nav = await pw.chromium.launch({ headless: !o.ver });
  try {
    // ── El kit: Administración y Consulta, 1360 y 390, claro y oscuro ──
    if (!o['solo-web']) for (const rol of ['admin', 'veedor']) for (const ancho of [1360, 390]) for (const oscuro of [false, true]) {
      if (o.una && (rol !== 'admin' || ancho !== 1360 || oscuro)) continue;
      if ((o.rol && o.rol !== rol) || (o.ancho && Number(o.ancho) !== ancho) || o['solo-suelto']) continue;
      const et = `kit ${ROL[rol]} ${ancho}${oscuro ? ' oscuro' : ' claro'}`;
      const pg = await abrirKit(nav, { rol, ancho, oscuro });
      await recorridos(pg, et.replace(/ /g, '_').replace(/_/g, ' '), Object.assign({}, o, { capturas: o.capturas && (rol === 'admin' || ancho === 390) ? o.capturas : null }), { rol, recargar: async () => { await pg.reload(); await listo(pg); } });
      // Recargar no deja un «atrás» de antes que no ande: las entradas viejas muestran su pantalla.
      // Resumen → Expedientes → la ficha de la fila 5 → recargar (F5): la lista, con «‹ Volver»; un solo «atrás» llega al
      // Resumen (la entrada de la ficha tiene la misma dirección que la lista: se salta).
      await pg.click('nav a.item[data-vista="expedientes"]'); await quieto(pg);
      await pg.click('#filas tr.fila >> nth=4', { position: { x: 24, y: 14 } }); await quieto(pg, 300);
      await pg.reload(); await listo(pg);
      let v = await ver(pg);
      const r1 = vistaDe(v) === 'expedientes' && !v.ficha && tieneBoton(v, 'Volver a la pantalla anterior');
      await atras(pg, 'nav'); await quieto(pg, 300); v = await ver(pg);
      control(`${et}: Resumen → Expedientes → ficha → recargar: la lista con «‹ Volver», y un solo «atrás» muestra el Resumen`, r1 && vistaDe(v) === 'resumen' && !v.volver && !pg.errores.length, `${r1} · ${vistaDe(v)} · ${pg.errores.slice(0, 2).join(' | ')}`);
      await pg.context().close();
    }
    // ── Suelto (file://), con y sin historial ──
    if (!o['solo-web'] && !o['sin-suelto'] && !o.rol && !o.ancho) { await suelto(nav, o, { sinHistoria: false }); await suelto(nav, o, { sinHistoria: true }); }
    // ── La web armada ──
    if (!o['sin-web'] && !o['solo-suelto']) await web(nav, o);
    const mal = resultados.filter(r => !r.ok);
    console.log(`\n${resultados.length - mal.length} de ${resultados.length} controles bien · Chromium ${nav.version()} · ${Math.round((Date.now() - t0) / 1000)} s`);
    if (mal.length) console.log('Fallaron:\n  ' + mal.map(r => r.nombre).join('\n  '));
    return mal.length ? 1 : 0;
  } finally { await nav.close(); }
}
if (require.main === module) {
  const tope = setTimeout(() => { console.error('La prueba pasó los 15 minutos: se corta.'); process.exit(1); }, 15 * 60 * 1000);
  tope.unref();
  main().then(c => process.exit(c)).catch(e => { console.error('No se pudo probar: ' + (e && e.stack || e)); process.exit(1); });
}
module.exports = { abrirKit, ver, quieto, atras, adelante, cargarPlaywright, listo };
