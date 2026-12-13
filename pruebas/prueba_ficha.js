#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de los filtros, la ficha y el globo del mapa en el navegador
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_ficha.js — prueba en Chromium la barra de filtros de Expedientes, la ficha de un expediente y el globo
 * del mapa grande. El Tablero se sirve como el kit, con /api falso y datos inventados (como pruebas/prueba_mapa_grande.js):
 * ningún expediente, nombre ni número es de nadie, y nada sale de la computadora.
 *
 * Qué controla, con Administración y Consulta:
 *   - los filtros: cada botón de Resultado con su cantidad (contada acá); «Mirando:», una línea con cada filtro puesto, el
 *     total que pasa (contado acá) y «Limpiar»; la × saca el filtro; los botones de Próximo paso que dan 0 no aparecen;
 *     lo plegado, en tres recuadros separados, sin títulos de pregunta;
 *   - la ficha: el resultado con su color y su marca de certeza (punteado estimado, lleno leído, tilde controlado), su
 *     etiqueta, «Posee desde … · corte …», la distancia al corte y la fuente de la fecha; la aclaración del criterio, una
 *     vez; al lado, el Registro en palabras llanas para cada estado (inscripta, provisoria, ambigua, no figura, sin
 *     resolución, no se cuenta), con su fuente y nunca en rojo; «Lo que sigue» con una sola acción; los datos a la vista,
 *     cada uno con su fuente al lado y la etiqueta dorada cuando dos fuentes no coinciden; sin pasos ni nada plegado;
 *   - la regla del inventario contra la planilla: un estimado que la planilla da sin resolución y el inventario con una
 *     pasa a «Conseguir el PDF», entra en «Pedir los PDF» (el grupo 2, después del borde con la resolución escaneada), no
 *     cuenta como «Sin resolución», y la ficha avisa que una de las dos está mal; los pasos siguen sumando el total;
 *   - el globo del mapa grande: el resultado con su marca, el nombre, el expediente con la localidad y la manzana, lo que
 *     falta y «Abrir la ficha» (que la abre); con varios en el mismo punto, la misma tarjeta en una lista; sin códigos;
 *   - claro y oscuro, 1360 y 390 px: sin errores de JavaScript y sin correrse de costado.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_ficha.js
 *   además: --capturas <carpeta>   deja ahí las capturas
 * Necesita Playwright con su Chromium, instalado aparte y fuera de package.json (ver pruebas/prueba_panel_disco.js).
 * Termina con 0 si pasan todos los controles; con 1 si alguno falla (los nombra); con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const path = require('path');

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
  for (let k = 0; k < a.length; k++) { const c = a[k].replace(/^--/, ''); if (c === 'capturas') o[c] = path.resolve(a[++k]); else o[c] = true; }
  return o;
}
const resultados = [];
function control(nombre, ok, detalle) {
  resultados.push({ nombre, ok: !!ok, detalle });
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${detalle ? ' — ' + detalle : ''}`);
  return !!ok;
}

// ───────────────────────────── Los datos inventados ─────────────────────────────
// Corte fijo al 01/01/2006 con 12 meses de margen: el borde va del 01/01/2005 al 01/01/2007.
const CORTE = '2006-01-01';
function eleg(d) {
  const f = d.posee_desde;
  d.elegibilidad = f ? { estado: f < CORTE ? 'ELEGIBLE' : 'NO_ELEGIBLE', borde: f >= '2005-01-01' && f <= '2007-01-01', fechaLimite: CORTE } : { estado: 'SIN_DATO', borde: false, fechaLimite: CORTE };
  return d;
}
const RIO = ['RIO CUARTO', 'RIO CUARTO', -33.123, -64.349], VM = ['VILLA MARIA', 'GENERAL SAN MARTIN', -32.41, -63.24];
const geo = (L, n, o) => { o = o || {};
  return Object.assign({ lat: L[2] + n * 0.002, lon: L[3] - n * 0.002, localidad: L[0], dep_nombre: L[1], cuenta_normalizada: '24-05-' + String(n).padStart(7, '0') + '/1' }, o,
    { catastro: Object.assign({ encontrada: true, localidad: L[0], circunscripcion: '05', seccion: '01', manzana: '122', estado: 'EDIFICADO', sup_tierra: 588, sup_mejoras: 33 }, o.catastro || {}) }); };
const exp = n => `0535-99${String(n).padStart(4, '0')}/2005`;
function estimado(n, o) {
  const d = Object.assign({ expediente: exp(n), tipo_documento: 'PLANILLA_UEST', resolucion_numero: String(200 + n), resolucion_fecha: '2015-05-04', resolucion_anio: 2015, posee_desde: '1995-01-01', posee_desde_precision: 'anio',
    posesion_criterio: 'PLANILLA_UEST', rogante_principal: `PERSONA ${n} (INVENTADA)`, cantidad_rogantes: 1, senales: [], motivos_revision: [], geo: geo(VM, n) }, o.d || {});
  return Object.assign({ hash: 'f' + n, fuente: 'planilla', derivado: eleg(d), planilla: { fecha_ingreso: '2005-03-14', antiguedad: 10, estado: 'EN TRAMITE', con_resolucion: !!d.resolucion_numero } }, o.r || {});
}
function leido(n, o) {
  const d = Object.assign({ expediente: exp(n), tipo_documento: 'RESOLUCION_INSCRIPCION', resolucion_numero: String(300 + n), resolucion_fecha: '2020-08-14', resolucion_anio: 2020, posee_desde: '1990-03-01', posee_desde_precision: 'mes',
    posesion_criterio: 'DECLARADA_ROGANTE', rogante_principal: `PERSONA ${n} (INVENTADA)`, cantidad_rogantes: 1, senales: [], motivos_revision: [], geo: geo(VM, n) }, o.d || {});
  return Object.assign({ hash: 'f' + n, fuente: 'texto', archivo: `inventado_${n}.pdf`, cargado_en: '2026-11-01T10:00:00Z', derivado: eleg(d) }, o.r || {});
}
function registros() {
  const L = [
    // 1: la planilla dice que no hay resolución; el inventario tiene la N° 152, escaneada. Posee desde 2003 (estimado).
    // Dónde queda: el domicilio de la parcela que trae la planilla y la designación oficial de Catastro (inventados).
    estimado(1, { d: { resolucion_numero: null, resolucion_fecha: null, resolucion_anio: null, posee_desde: '2003-01-01', rogante_principal: 'GÓMEZ, LUCÍA (INVENTADA)',
      geo: geo(RIO, 1, { calle: 'SAN MARTIN 123', catastro: { designacion: 'MZ 12 LT 5' } }) },
      r: { planilla: { fecha_ingreso: '2005-03-14', antiguedad: 2, estado: 'INCOMPLETO', con_resolucion: false }, inventario: { nro_resolucion: '152', estado_digitalizacion: 'Solo resolución', cuenta: '240500000011' } } }),
    // 2: sin resolución según la planilla y sin nada en el inventario.
    //    El nombre figura inscripto en el Padrón, pero sin resolución no hay nada que inscribir (puede ser un homónimo).
    estimado(2, { d: { resolucion_numero: null, resolucion_fecha: null, resolucion_anio: null, inscripcion: { estado: 'INSCRIPTA', diario: '9001' } } }),
    // 3: estimado con resolución según la planilla; en el Padrón, ambigua (el nombre aparece dos veces).
    estimado(3, { d: { inscripcion: { estado: 'AMBIGUO', candidatas: [{ diario: '9002', estado: 'INSCRIPTA' }, { diario: '9003', estado: 'PROVISORIA' }] } } }),
    // 4: leída, en el borde (siete meses antes del corte), sin controlar.
    // Dónde queda: el inmueble como lo describe la resolución (calle, número, barrio, manzana y lote; inventados).
    //    En el Padrón no figura (el cruce es por nombre).
    leido(4, { d: { posee_desde: '2005-06-01', posee_desde_precision: 'mes', geo: geo(VM, 4, { calle: 'BELGRANO', numero: '450', barrio: 'ALBERDI', manzana: '75', lote: '3' }), inscripcion: { estado: 'NO_FIGURA_EN_PADRON' } },
      r: { tomo: { archivo: 'tomo_inventado.pdf', desde: 2, hasta: 4 } } }),
    // 5: leída y controlada a mano; inscripta en el Padrón (diario 9004).
    leido(5, { d: { revision: { revisado: true, revisor: 'auxiliar de prueba', en: '2026-11-02T10:00:00Z' }, matriculas: ['765432'], inscripcion: { estado: 'INSCRIPTA', diario: '9004' } } }),
    // 6: el texto del PDF no alcanzó.
    Object.assign(leido(6, { d: { posee_desde: null, tipo_documento: null } }), { fuente: 'texto_incompleto' }),
    // 7: trámite archivado según la planilla.
    estimado(7, { d: { tramite_cerrado: 'ARCHIVADO', inscripcion: { estado: 'NO_FIGURA_EN_PADRON' } }, r: { planilla: { fecha_ingreso: '2012-01-10', antiguedad: 22, estado: 'ARCHIVADO' } } }),
    // 8 a 10: tres en la misma parcela (el globo con varios).
    estimado(8, { d: { geo: geo(RIO, 8, { lat: -33.11, lon: -64.33 }) } }),
    leido(9, { d: { geo: geo(RIO, 9, { lat: -33.11, lon: -64.33 }), posee_desde: '2012-01-01', inscripcion: { estado: 'PROVISORIA', diario: '9005' } } }),
    leido(10, { d: { geo: geo(RIO, 10, { lat: -33.11, lon: -64.33 }), revision: { revisado: true } } }),
  ];
  // Más, para que los botones tengan cantidades: estimados con y sin resolución, leídos elegibles y no elegibles.
  for (let n = 11; n < 60; n++) {
    const anio = 1975 + (n * 7) % 45, f = n % 13 === 0 ? null : `${anio}-01-01`;
    L.push(n % 3 ? estimado(n, { d: { posee_desde: f, resolucion_numero: n % 4 ? String(200 + n) : null, resolucion_fecha: null } }) : leido(n, { d: { posee_desde: f, posee_desde_precision: 'anio' } }));
  }
  return L;
}
const datos = regs => ({ registros: regs, resumen: { padron: { archivo: 'padron_inventado.xls', filas: 20 }, inventario: { cargado: true, archivo: 'inventario_inventado.xlsx', total: 1 }, planilla: { cargada: true } },
  config: { regla: 'CORTE_FIJO', fechaCorte: CORTE, margenBordeMeses: 12, fijado: '2026-11-01' } });
const PERM = { admin: { ver: true, revisar: true, cargar: true, administrar: true }, veedor: { ver: true, revisar: false, cargar: false, administrar: false } };
const ROL = { admin: 'Administración', veedor: 'Consulta' };
const TESELA = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#ECEBE6"/></svg>';

// ───────────────────────────── El navegador ─────────────────────────────
async function abrir(nav, { rol, D, ancho, oscuro }) {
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
  await pg.goto(BASE + '#expedientes');
  await pg.waitForFunction(() => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo'), null, { timeout: 60000 });
  await pg.waitForTimeout(300);
  return pg;
}
async function foto(pg, o, nombre) { if (o.capturas) { await pg.waitForTimeout(150); await pg.screenshot({ path: path.join(o.capturas, nombre + '.png') }); } }
/** «Ver en el mapa» de un expediente, sin filtros puestos (como el enlace de su fila o de su ficha). */
async function verEnMapa(pg, hash) {
  await pg.evaluate(h => { const a = document.createElement('a'); a.href = '#'; a.dataset.verMapa = h; document.body.append(a); a.click(); a.remove(); }, hash);
  await pg.waitForTimeout(1500);
}
/** Los controles del mapa grande que se ven y pisan el globo abierto (tienen que ser ninguno). */
const tapanGlobo = pg => pg.evaluate(() => { const g = document.querySelector('#mapa .leaflet-popup'); if (!g) return null; const b = g.getBoundingClientRect();
  return [...document.querySelectorAll('#mapa .leaflet-control-container .leaflet-control')].filter(x => { const r = x.getBoundingClientRect(), cs = getComputedStyle(x);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && r.width > 0 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; }).map(x => x.className.replace(/\s+/g, ' ')); });
/**
 * El botón «Abrir la ficha» número i del globo: lo trae a la vista corriendo la página (no con scrollIntoView, que correría
 * también la caja del mapa y Leaflet la vuelve a su lugar) y dice dónde está y si en su centro está él (nada lo tapa).
 */
async function botonGlobo(pg, i) {
  await pg.evaluate(i => { const b = document.querySelectorAll('#mapa .leaflet-popup .gl-abrir')[i]; if (!b) return; const r = b.getBoundingClientRect();
    if (r.top < 80 || r.bottom > innerHeight - 90) window.scrollBy(0, r.top - innerHeight / 2); }, i);
  await pg.waitForTimeout(250);
  return pg.evaluate(i => { const b = document.querySelectorAll('#mapa .leaflet-popup .gl-abrir')[i]; if (!b) return null;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, e = document.elementFromPoint(x, y);
    return { x, y, libre: !!(e && e.closest('.gl-abrir') === b), arriba: e ? (typeof e.className === 'string' ? e.className : e.tagName) : '' }; }, i);
}
/** Toca (o hace clic, en lo ancho) en un punto de la pantalla, como la persona. */
const tocar = (pg, movil, x, y) => movil ? pg.touchscreen.tap(x, y) : pg.mouse.click(x, y);
const fichaAbiertaDe = pg => pg.evaluate(() => { const d = document.querySelector('#filas tr.det'); return { hash: location.hash.split('?')[0], exp: d ? d.querySelector('.fq-exp').textContent : '' }; });
const corrido = pg => pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** Abre la ficha de un expediente (lo busca por su número y toca la fila) y devuelve lo que dice. */
async function ficha(pg, numero) {
  await pg.fill('#buscar', numero); await pg.waitForTimeout(450);
  await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(250);
  return pg.evaluate(() => {
    const d = document.querySelector('#filas tr.det'); if (!d) return null;
    const q = s => d.querySelector(s), t = s => (q(s) || {}).textContent || '';
    // El texto de un elemento sin sus fuentes ni sus etiquetas doradas (que se devuelven aparte).
    const limpio = e => { if (!e) return ''; const c = e.cloneNode(true); c.querySelectorAll('.de-fuente, .tag-nc, .dice').forEach(x => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
    const fuentes = e => e ? [...e.querySelectorAll('.de-fuente')].map(x => x.textContent) : [];
    const caja = q('.res-caja'), reg = q('.reg-caja'), dl = q('dl.ficha-datos');
    // El rojo del sistema (no elegible y los errores): el Registro nunca va en rojo.
    const rojos = ['--no-eleg', '--rojo'].map(v => { const x = document.createElement('i'); x.style.color = `var(${v})`; d.append(x); const c = getComputedStyle(x).color; x.remove(); return c; });
    return { exp: t('.fq-exp'), nombre: t('.ficha-quien h3'), mapa: !!q('.ficha-top [data-ver-mapa]'), quien: limpio(q('.ficha-quien')),
      caja: caja ? caja.className : '', res: t('.rc-res'), cert: t('.rc-cert'), marca: t('.rc-marca'), fecha: t('.fecha-manda .fm-fecha'), nota: limpio(q('.fecha-manda .mini')),
      notaFuente: fuentes(q('.fecha-manda')), notaTitulo: (q('.fecha-manda .de-fuente') || {}).title || '', aclara: t('.rc-aclara'), cajaTitulo: caja ? caja.title : '',
      reg: reg ? { est: t('.reg-caja .rg-est'), det: limpio(q('.reg-caja .rg-det')), fuente: fuentes(reg), cls: reg.className, rojo: rojos.includes(getComputedStyle(q('.reg-caja .rg-est')).color),
        lado: (() => { const a = caja.getBoundingClientRect(), b = reg.getBoundingClientRect(); return b.left >= a.right - 1 ? 'al lado' : b.top >= a.bottom - 1 ? 'debajo' : 'encima'; })() } : null,
      datos: dl ? [...dl.querySelectorAll('dt')].map(dt => { const dd = dt.nextElementSibling; return { dt: dt.textContent, v: limpio(dd), fuentes: fuentes(dd), tags: [...dd.querySelectorAll('.tag-nc')].map(x => x.textContent), dice: (dd.querySelector('.dice') || {}).textContent || '' }; }) : [],
      escalera: !!q('.escalera'), plegado: [...d.querySelectorAll('details')].filter(x => !x.classList.contains('ficha-docs')).map(x => x.querySelector('summary').textContent),
      sigue: t('.lo-que-sigue .ls-txt b'), sigueNota: t('.lo-que-sigue .ls-txt .mini'), sigueCls: (q('.lo-que-sigue') || {}).className || '',
      botones: [...d.querySelectorAll('.lo-que-sigue .ficha-pdf > *')].map(b => b.textContent.trim()),
      control: !!q('.revision') };
  });
}
/** El renglón de un dato de la ficha: { v, fuentes, tags } (o vacío, si no está). */
const dato = (f, dt) => (f && f.datos.find(x => x.dt === dt)) || { v: '', fuentes: [], tags: [] };

// ───────────────────────────── Los recorridos ─────────────────────────────
async function recorrido(nav, o, { rol, ancho, oscuro }) {
  const et = `${ROL[rol]} ${ancho}${oscuro ? ' oscuro' : ' claro'}`, admin = rol === 'admin', ancha = ancho > 700;
  const D = datos(registros());
  const pg = await abrir(nav, { rol, D, ancho, oscuro });
  // Lo que se espera, contado acá con clasificar (de PierriCore, el mismo motor del kit).
  const E = await pg.evaluate(D => { const P = window.PierriCore, o = { ELEGIBLE: 0, BORDE: 0, NO_ELEGIBLE: 0, SIN_DATO: 0, total: D.registros.length };
    for (const r of D.registros) { const c = P.clasificar(r.derivado); if (/^ELEGIBLE/.test(c)) o.ELEGIBLE++; if (/_BORDE$/.test(c)) o.BORDE++; if (/^NO_ELEGIBLE/.test(c)) o.NO_ELEGIBLE++; if (c === 'SIN_DATO' || c === 'REVISAR') o.SIN_DATO++; }
    return o; }, D);
  const num = t => Number(String(t).replace(/\D/g, '')) || 0;

  // ── A. Los filtros ──
  if (ancha || !oscuro) {
    let F = await pg.evaluate(() => ({ mirando: !document.getElementById('gfOtros').classList.contains('oculto'),
      res: Object.fromEntries([...document.querySelectorAll('#filtros .chips-res .chip')].map(b => [b.dataset.f, (b.querySelector('.n') || {}).textContent || ''])) }));
    control(`${et}: sin filtros, no hay línea «Mirando:»`, !F.mirando);
    control(`${et}: cada botón de Resultado dice cuántos hay (contado acá)`, ['ELEGIBLE', 'BORDE', 'NO_ELEGIBLE', 'SIN_DATO'].every(k => num(F.res[k]) === E[k]) && F.res.TODOS === '', JSON.stringify(F.res) + ' / ' + JSON.stringify(E));
    await pg.click('#filtros .chip[data-f="ELEGIBLE"]'); await pg.waitForTimeout(250);
    F = await pg.evaluate(() => { const g = document.getElementById('gfOtros'); return { mirando: !g.classList.contains('oculto') && !!g.offsetParent, fondo: getComputedStyle(g).backgroundColor,
      et: [...document.querySelectorAll('#etiquetasF .etiqueta-f')].map(e => e.dataset.quitar + '=' + e.textContent.replace('×', '').trim()), total: document.getElementById('mirTotal').textContent,
      limpiar: !!document.getElementById('fLimpiar').offsetParent, filas: Number((document.getElementById('subTabla').textContent.match(/^([\d.]+)/) || [, '0'])[1].replace(/\./g, '')) }; });
    control(`${et}: con Elegibles, «Mirando:» en una línea azul con «Elegibles ×», el total en negrita y «Limpiar»`, F.mirando && F.et.join() === 'elig=Elegibles' && F.limpiar && F.fondo !== 'rgba(0, 0, 0, 0)', JSON.stringify(F));
    control(`${et}: el total de «Mirando:» es lo que pasa los filtros (contado acá: ${E.ELEGIBLE})`, num(F.total) === E.ELEGIBLE && F.filas === E.ELEGIBLE && /expedientes$/.test(F.total), F.total);
    // Lo plegado: tres recuadros, sin títulos de pregunta; los pasos que dan 0, escondidos.
    await pg.click('#btnFiltros'); await pg.waitForTimeout(200);
    F = await pg.evaluate(() => { const c = document.getElementById('filtrosCuerpo');
      return { cajas: [...c.querySelectorAll(':scope > .caja-f')].map(x => ({ borde: getComputedStyle(x).borderTopStyle, campos: [...x.querySelectorAll('label, .rotulo')].map(l => l.textContent.trim()) })),
        preguntas: /¿/.test(c.textContent),
        pasos: [...document.querySelectorAll('#chipsPaso .chip')].map(b => ({ f: b.dataset.f, n: (b.querySelector('.n') || {}).textContent, ve: !!b.offsetParent })) }; });
    control(`${et}: lo plegado va en tres recuadros separados (Lugar · Próximo paso · Resolución y Registro), con los rótulos de sus campos y sin preguntas`,
      F.cajas.length === 3 && F.cajas.every(x => x.borde === 'solid') && /Departamento/.test(F.cajas[0].campos.join()) && /no están en el mapa/.test(F.cajas[0].campos.join()) && F.cajas[1].campos[0] === 'Próximo paso'
        && /Resolución/.test(F.cajas[2].campos.join()) && /Registro/.test(F.cajas[2].campos.join()) && !F.preguntas, JSON.stringify(F.cajas.map(x => x.campos)));
    control(`${et}: los botones de Próximo paso que dan 0 no aparecen; los demás dicen cuántos`, F.pasos.every(p => p.ve === (num(p.n) > 0)) && F.pasos.some(p => !p.ve) && F.pasos.some(p => p.ve),
      F.pasos.map(p => `${p.f.slice(5)}:${p.n}${p.ve ? '' : ' (escondido)'}`).join(' '));
    if (ancha && !oscuro) await foto(pg, o, `filtros_${rol}_${ancho}`);
    else if (!ancha) await foto(pg, o, `filtros_${rol}_${ancho}`);
    await pg.click('#chipsPaso .chip[data-f="PASO_PDF"]'); await pg.waitForTimeout(250);
    F = await pg.evaluate(() => ({ et: [...document.querySelectorAll('#etiquetasF .etiqueta-f')].map(e => e.dataset.quitar), n: document.getElementById('nFiltros').textContent, total: document.getElementById('mirTotal').textContent,
      pdf: (document.querySelector('#chipsPaso .chip[data-f="PASO_PDF"] .n') || {}).textContent }));
    control(`${et}: con un paso, «Mirando:» suma su etiqueta, «Filtros» dice 1 y el total es el del paso`, F.et.join() === 'elig,paso' && F.n === '1' && num(F.total) === num(F.pdf), JSON.stringify(F));
    await pg.click('#etiquetasF [data-quitar="paso"]'); await pg.waitForTimeout(200);
    await pg.click('#etiquetasF [data-quitar="elig"]'); await pg.waitForTimeout(200);
    F = await pg.evaluate(() => ({ mirando: !document.getElementById('gfOtros').classList.contains('oculto'), todos: document.querySelector('#filtros .chip[data-f="TODOS"]').classList.contains('on'), paso: !!document.querySelector('#chipsPaso .chip.on') }));
    control(`${et}: la × saca cada filtro; sin ninguno, «Mirando:» se va y vuelve «Todos»`, !F.mirando && F.todos && !F.paso, JSON.stringify(F));
    await pg.click('#btnFiltros'); await pg.waitForTimeout(150);
    control(`${et}: la barra no se corre de costado`, (await corrido(pg)) <= 0);
  }

  // ── D. La regla nueva: el inventario contra la planilla ──
  if (ancha && !oscuro) {
    const G = await pg.evaluate(() => { const g = window.PierriPasos.paraPedir(); return g.map(x => x.map(r => r.hash)); });
    control(`${et}: «Pedir los PDF» tiene cuatro grupos y el que la planilla da sin resolución y el inventario con la N° 152 va en el segundo (después del borde escaneado)`,
      G.length === 4 && G[1].includes('f1') && !G[0].includes('f1') && !G.flat().includes('f2'), JSON.stringify(G));
    // El filtro Resolución: «Sin resolución» trae el 2 y no el 1; «Con resolución», el 1.
    await pg.click('#btnFiltros'); await pg.waitForTimeout(150);
    await pg.selectOption('#fRes', 'SIN_RESOLUCION'); await pg.waitForTimeout(250);
    const sinRes = await pg.$$eval('#filas tr.fila td.exp .nro', x => x.map(e => e.textContent));
    await pg.selectOption('#fRes', 'CON_RESOLUCION'); await pg.waitForTimeout(250);
    await pg.fill('#buscar', exp(1)); await pg.waitForTimeout(450);
    const conRes = await pg.$$eval('#filas tr.fila td.exp .nro', x => x.map(e => e.textContent));
    control(`${et}: el filtro Resolución: el 1 (sin según la planilla, con según el inventario) está en «Con resolución» y no en «Sin resolución»`, !sinRes.includes(exp(1)) && sinRes.includes(exp(2)) && conRes.includes(exp(1)), `sin: ${sinRes.length} (${sinRes.slice(0, 4).join(', ')}) · con: ${conRes.join(', ')}`);
    const pild = await pg.$eval('#filas tr.fila .pildora', e => e.textContent);
    control(`${et}: en la lista, su próximo paso es «${admin ? 'Conseguir el PDF' : 'Falta el PDF'}»`, pild === (admin ? 'Conseguir el PDF' : 'Falta el PDF'), pild);
    await pg.selectOption('#fRes', ''); await pg.fill('#buscar', ''); await pg.waitForTimeout(400); await pg.click('#btnFiltros');
    // Los pasos siguen sumando el total.
    const S = await pg.evaluate(() => [...document.querySelectorAll('#chipsPaso .chip')].reduce((a, b) => a + (Number(((b.querySelector('.n') || {}).textContent || '0').replace(/\D/g, '')) || 0), 0));
    control(`${et}: los botones de Próximo paso suman el total (${E.total})`, S === E.total, String(S));
  }

  // ── B. La ficha ──
  // Arriba: quién es; el resultado con su fuente y, al lado, el Registro; «Lo que sigue»; los datos a la vista, cada uno
  // con su fuente al lado. Sin pasos numerados ni «De dónde sale cada dato» plegado.
  let f = await ficha(pg, exp(1));
  control(`${et}: la cabecera: el expediente chico, el nombre grande y «Ver en el mapa» (dónde queda va con los datos)`, f && f.exp === 'Expediente ' + exp(1) && f.nombre === 'GÓMEZ, LUCÍA (INVENTADA)'
    && f.quien === `Expediente ${exp(1)}GÓMEZ, LUCÍA (INVENTADA)` && f.mapa, f && f.quien);
  control(`${et}: el resultado de un estimado: «Elegible», punteado, con «estimado», posee desde (año aproximado) y el corte`, f.res === 'Elegible' && /\brc-e\b/.test(f.caja) && /\brc-estimado\b/.test(f.caja) && f.cert === 'estimado' && f.fecha === 'Posee desde 2003 (año aproximado) · corte 01/01/2006', `${f.res} · ${f.caja} · ${f.cert} · ${f.fecha}`);
  control(`${et}: debajo, la distancia al corte y la fuente («planilla SIA»), que en el cartel dice que la resolución puede fijar otra fecha`,
    f.nota === '3 años antes del corte' && f.notaFuente.join() === 'planilla SIA' && /ingresó el 14\/03\/2005 declarando 2 años de posesión: la resolución puede fijar otra fecha/.test(f.notaTitulo), `${f.nota} · ${f.notaFuente} · ${f.notaTitulo}`);
  control(`${et}: la aclaración del criterio va una vez, en una línea corta, y entera en el cartel del resultado`,
    f.aclara === 'Solo la antigüedad de la posesión, según el criterio configurado.' && /requisito de antigüedad de la posesión según el criterio configurado/.test(f.cajaTitulo), f.aclara);
  control(`${et}: sin los pasos numerados y sin nada plegado («De dónde sale cada dato» quedó a la vista, en los datos)`, !f.escalera && !f.plegado.length, JSON.stringify(f.plegado));
  control(`${et}: «Lo que sigue» con una sola acción: el PDF de la N° 152, y que planilla e inventario no coinciden`,
    f.sigue === (admin ? 'Lo que sigue: conseguir el PDF de la resolución N° 152' : 'Falta el PDF de la resolución N° 152')
      && f.sigueNota === 'La planilla no registra resolución; el inventario tiene la N° 152.' && (admin ? f.botones.join() === 'Subir el PDF' : !f.botones.length), `${f.sigue} / ${f.sigueNota} / ${f.botones.join()}`);
  control(`${et}: los datos a la vista, cada uno con su fuente al lado: resolución (inventario), cuenta y trámite (planilla SIA), dónde queda (planilla SIA y Catastro), parcela (Catastro)`,
    f.datos.map(x => x.dt).join() === 'Resolución,Cuenta,Dónde queda,Parcela,Trámite,Inventario'
      && dato(f, 'Resolución').v === 'N° 152 escaneada · sin leer' && dato(f, 'Resolución').fuentes.join() === 'inventario'
      && dato(f, 'Cuenta').v === '24-05-0000001/1' && dato(f, 'Cuenta').fuentes.join() === 'planilla SIA'
      && dato(f, 'Dónde queda').v === 'SAN MARTIN 123 · Mz 12, Lote 5 · Río Cuarto · Departamento Río Cuarto' && dato(f, 'Dónde queda').fuentes.join() === 'planilla SIA,Catastro'
      && /^RIO CUARTO · edificada/.test(dato(f, 'Parcela').v) && dato(f, 'Parcela').fuentes.join() === 'Catastro'
      && dato(f, 'Trámite').v === 'ingresó el 14/03/2005, declaró 2 años · INCOMPLETO' && dato(f, 'Trámite').fuentes.join() === 'planilla SIA'
      && dato(f, 'Inventario').v === 'Solo resolución · cuenta 240500000011' && dato(f, 'Inventario').fuentes.join() === 'inventario', JSON.stringify(f.datos));
  control(`${et}: la etiqueta dorada, en la resolución que la planilla no registra y el inventario sí`, JSON.stringify(f.datos.filter(x => x.tags.length).map(x => [x.dt, x.tags])) === JSON.stringify([['Resolución', ['no coincide con la planilla']]]), JSON.stringify(f.datos.map(x => [x.dt, x.tags])));
  control(`${et}: el Registro al lado del resultado: sin cruzar (el Padrón está cargado), con su fuente`, f.reg && f.reg.est === 'Sin cruzar' && f.reg.fuente.join() === 'Padrón del Registro' && f.reg.lado === (ancha ? 'al lado' : 'debajo') && !f.reg.rojo, JSON.stringify(f.reg));
  if (!oscuro || ancha) await pg.$eval('#filas tr.det', e => e.scrollIntoView({ block: 'start' }));
  await foto(pg, o, `ficha_inventario_${rol}_${ancho}${oscuro ? '_oscuro' : ''}`);
  control(`${et}: la ficha no se corre de costado`, (await corrido(pg)) <= 0);
  // Nada de la ficha se sale de su caja (los datos largos se parten).
  const sale = await pg.evaluate(() => { const d = document.querySelector('#filas tr.det td'); const b = d.getBoundingClientRect();
    return [...d.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > b.right + 1 || r.left < b.left - 1); }).map(e => e.className || e.tagName).slice(0, 5); });
  control(`${et}: nada de la ficha se sale de su recuadro`, !sale.length, JSON.stringify(sale));

  f = await ficha(pg, exp(4));
  control(`${et}: «Dónde queda» de una leída: el domicilio, el barrio, la manzana y el lote, la localidad y el departamento, de la resolución`,
    /^BELGRANO 450 · B° ALBERDI · Mz 75, Lote 3 · Villa Maria · Departamento General San Mart/.test(dato(f, 'Dónde queda').v) && dato(f, 'Dónde queda').fuentes.join() === 'resolución, págs. 3 a 5', JSON.stringify(dato(f, 'Dónde queda')));
  control(`${et}: una leída en el borde: «Elegible, en el borde» en dorado, lleno, «leído», «A 7 meses del corte» y la resolución con sus páginas como fuente`,
    f.res === 'Elegible, en el borde' && /\brc-b\b/.test(f.caja) && /\brc-leido\b/.test(f.caja) && f.cert === 'leído' && f.fecha === 'Posee desde 06/2005 · corte 01/01/2006'
      && f.nota === 'A 7 meses del corte' && f.notaFuente.join() === 'resolución, págs. 3 a 5' && /tomo_inventado\.pdf/.test(f.notaTitulo), `${f.res} · ${f.caja} · ${f.fecha} · ${f.nota} · ${f.notaFuente} · ${f.notaTitulo}`);
  control(`${et}: … su resolución y su cuenta, con la resolución como fuente`, dato(f, 'Resolución').v === 'N° 304 del 14/08/2020 · ordena la inscripción' && dato(f, 'Resolución').fuentes.join() === 'resolución, págs. 3 a 5'
    && dato(f, 'Cuenta').fuentes.join() === 'resolución, págs. 3 a 5', JSON.stringify([dato(f, 'Resolución'), dato(f, 'Cuenta')]));
  control(`${et}: … en el Registro, «No figura en el Padrón», sin decir «no inscripta»: el cruce es por nombre`, f.reg.est === 'No figura en el Padrón' && f.reg.det === 'el cruce es por nombre: no prueba que no esté inscripta'
    && f.reg.fuente.join() === 'Padrón del Registro' && !f.reg.rojo, JSON.stringify(f.reg));
  control(`${et}: … y lo que sigue es controlarla contra el PDF, con su botón${admin ? ' (con borde: el lleno es «Guardar»)' : ''}`,
    f.sigue === (admin ? 'Lo que sigue: controlarla contra el PDF' : 'Falta controlarla contra el documento') && f.botones.join() === 'Ver la resolución original' && f.control === admin, `${f.sigue} / ${f.botones.join()}`);
  if (ancha && !oscuro) { await pg.$eval('#filas tr.det', e => e.scrollIntoView({ block: 'start' })); await foto(pg, o, `ficha_leida_${rol}_${ancho}`); }
  f = await ficha(pg, exp(5));
  control(`${et}: una controlada: la tilde en la marca, «controlado», «Controlada a mano» en la resolución y «Sin pendientes»`,
    /\brc-controlado\b/.test(f.caja) && f.marca === '✓' && f.cert === 'controlado' && /· controlada a mano$/.test(dato(f, 'Resolución').v) && f.sigue === 'Sin pendientes' && /\bls-nada\b/.test(f.sigueCls), `${f.caja} · ${f.marca} · ${dato(f, 'Resolución').v} · ${f.sigue}`);
  control(`${et}: … la matrícula con su fuente, y el Registro: «Inscripta», con el diario y que el cruce es por nombre`, dato(f, 'Matrícula').v === '765432' && dato(f, 'Matrícula').fuentes.join() === 'resolución'
    && f.reg.est === 'Inscripta' && f.reg.det === 'diario 9004 · cruce por nombre' && f.reg.fuente.join() === 'Padrón del Registro' && !f.reg.rojo, JSON.stringify([dato(f, 'Matrícula'), f.reg]));
  if (!oscuro || ancha) { await pg.$eval('#filas tr.det', e => e.scrollIntoView({ block: 'start' })); await foto(pg, o, `ficha_controlada_${rol}_${ancho}${oscuro ? '_oscuro' : ''}`); }
  f = await ficha(pg, exp(9));
  control(`${et}: el Registro de una provisoria: «Provisoria», con el diario`, f.reg.est === 'Provisoria' && f.reg.det === 'diario 9005 · cruce por nombre' && !f.reg.rojo, JSON.stringify(f.reg));
  f = await ficha(pg, exp(3));
  control(`${et}: el Registro de una ambigua: «Ambigua», por qué y las candidatas; la resolución que registra la planilla, sin leer`, f.reg.est === 'Ambigua' && f.reg.det === 'el nombre aparece más de una vez · diario 9002 (inscripta), diario 9003 (provisoria)'
    && !f.reg.rojo && dato(f, 'Resolución').v === 'N° 203 del 04/05/2015 · sin leer' && dato(f, 'Resolución').fuentes.join() === 'planilla SIA', JSON.stringify([f.reg, dato(f, 'Resolución')]));
  f = await ficha(pg, exp(6));
  control(`${et}: el PDF sin leer: «Sin fecha», hueco, «PDF sin leer» y lo que sigue es leerla`, f.res === 'Sin fecha' && /\brc-sinLeer\b/.test(f.caja) && f.cert === 'PDF sin leer' && f.sigue === (admin ? 'Lo que sigue: leer la resolución' : 'Falta leer la resolución')
    && f.nota === 'el texto del PDF no alcanzó', `${f.res} · ${f.caja} · ${f.sigue} · ${f.nota}`);
  f = await ficha(pg, exp(2));
  control(`${et}: sin resolución en la planilla ni en el inventario: «Nada por ahora», sin botón`, f.sigue === 'Nada por ahora: todavía no hay resolución' && !f.botones.length && dato(f, 'Resolución').v === 'todavía no hay', f.sigue);
  control(`${et}: … y el Registro dice que no hay nada que inscribir, aunque el nombre figure (puede ser un homónimo)`, f.reg.est === 'Sin resolución' && /nada que inscribir; el nombre figura en el Padrón \(puede ser un homónimo\)/.test(f.reg.det) && f.reg.fuente.join() === 'planilla SIA', JSON.stringify(f.reg));
  f = await ficha(pg, exp(7));
  control(`${et}: un archivado: «Trámite archivado», hueco, «no se cuenta» y no se evalúa`, f.res === 'Trámite archivado' && /\brc-x\b/.test(f.caja) && f.nota === 'no se evalúa' && f.notaFuente.join() === 'planilla SIA' && !f.aclara, `${f.res} · ${f.nota}`);
  control(`${et}: … y en el Registro, «No se cuenta» (no «no figura»)`, f.reg.est === 'No se cuenta' && f.reg.det === 'trámite archivado' && !f.reg.rojo, JSON.stringify(f.reg));
  // Ninguna ficha dice "aplicable", "posesión acreditada" ni da lo estimado por firme.
  const textos = await pg.evaluate(() => document.getElementById('filas').textContent);
  control(`${et}: la ficha no dice «aplicable» ni «posesión acreditada»`, !/(?<!no )aplicable|posesión acreditada/i.test(textos));
  await pg.fill('#buscar', ''); await pg.waitForTimeout(400);

  // ── Dónde queda: en la lista, en el buscador y en el Excel; en el .kml no (va a Google: lo decide Balta) ──
  if (!oscuro) {
    const filasDonde = () => pg.evaluate(() => [...document.querySelectorAll('#filas tr.fila')].map(tr => ({ exp: tr.querySelector('td.exp .nro').textContent,
      donde: [...tr.querySelectorAll('.donde')].filter(e => e.offsetParent || e.getClientRects().length).map(e => e.textContent) })));
    await pg.fill('#buscar', 'belgrano'); await pg.waitForTimeout(450);
    let L = await filasDonde();
    control(`${et}: el buscador encuentra por la calle de la parcela, y la fila dice dónde queda en una línea chica`, L.length === 1 && L[0].exp === exp(4) && L[0].donde.join() === 'BELGRANO 450 · B° ALBERDI · Mz 75, Lote 3', JSON.stringify(L));
    await pg.fill('#buscar', 'san martin 123'); await pg.waitForTimeout(450);
    L = await filasDonde();
    control(`${et}: … también por el domicilio que trae la planilla, con la manzana y el lote de Catastro`, L.length === 1 && L[0].exp === exp(1) && L[0].donde.join() === 'SAN MARTIN 123 · Mz 12, Lote 5', JSON.stringify(L));
    await pg.fill('#buscar', ''); await pg.waitForTimeout(450);
    if (ancha) {
      const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#expCsv')]);
      // Una línea del CSV en sus campos (lo que lleva ; o comillas va entre comillas).
      const campos = l => { const o = []; let c = '', q = false; for (let k = 0; k < l.length; k++) { const ch = l[k];
        if (q) { if (ch === '"' && l[k + 1] === '"') { c += '"'; k++; } else if (ch === '"') q = false; else c += ch; } else if (ch === '"') q = true; else if (ch === ';') { o.push(c); c = ''; } else c += ch; }
        o.push(c); return o; };
      const csv = fs.readFileSync(await dl.path(), 'utf8').replace(/^\ufeff/, '').split('\r\n'), cab = campos(csv[0]), fila = n => campos(csv.find(l => l.includes(';' + exp(n) + ';')) || '');
      const col = t => cab.indexOf(t), de = n => ['Domicilio de la parcela', 'Barrio', 'Manzana', 'Lote'].map(t => fila(n)[col(t)]);
      control(`${et}: el Excel trae Domicilio de la parcela, Barrio, Manzana y Lote, después de las localidades`, csv[0].includes('Localidad según la resolución o la planilla;Domicilio de la parcela;Barrio;Manzana;Lote;')
        && de(1).join('|') === 'SAN MARTIN 123||12|5' && de(4).join('|') === 'BELGRANO 450|ALBERDI|75|3' && de(2).join('|') === '|||', `${de(1).join('|')} · ${de(4).join('|')} · ${de(2).join('|')}`);
      await pg.evaluate(() => { location.hash = 'mapa'; }); await pg.waitForTimeout(1200);
      const [dk] = await Promise.all([pg.waitForEvent('download'), pg.click('#expKml')]);
      const kml = fs.readFileSync(await dk.path(), 'utf8');
      control(`${et}: el .kml no lleva el domicilio de la parcela ni la designación`, kml.includes(exp(1)) && !/SAN MARTIN|BELGRANO|ALBERDI|Lote 5|Mz 12/.test(kml), `${kml.length} caracteres`);
      await pg.evaluate(() => { location.hash = 'expedientes'; }); await pg.waitForTimeout(500);
    }
  }

  // ── C. El globo del mapa grande ──
  if (ancha || !oscuro) {
    await verEnMapa(pg, 'f1');
    let g = await pg.evaluate(() => { const c = document.querySelector('#v-mapa .leaflet-popup-content'); if (!c) return null;
      return { tarjetas: [...c.querySelectorAll('.gl-exp')].map(x => ({ cls: x.className, res: x.querySelector('.gl-res b').textContent, cert: x.querySelector('.rc-cert').textContent,
        nom: (x.querySelector('.gl-nom') || {}).textContent, datos: [...x.querySelectorAll('.gl-dato')].map(e => e.textContent), boton: (x.querySelector('.gl-abrir') || {}).textContent })), texto: c.textContent }; });
    control(`${et}: el globo de uno: el resultado con su marca, el nombre, el expediente, dónde queda, lo que falta y «Abrir la ficha»`,
      g && g.tarjetas.length === 1 && g.tarjetas[0].res === 'Elegible' && /rc-estimado/.test(g.tarjetas[0].cls) && g.tarjetas[0].cert === 'estimado' && g.tarjetas[0].nom === 'GÓMEZ, LUCÍA (INVENTADA)'
        && g.tarjetas[0].datos.join(' | ') === `${exp(1)} | SAN MARTIN 123 · Mz 12, Lote 5 · Río Cuarto | Falta: conseguir el PDF` && g.tarjetas[0].boton === 'Abrir la ficha', JSON.stringify(g && g.tarjetas));
    control(`${et}: el globo no tiene códigos ni frases técnicas`, g && !/\d{2}-\d{2}-\d{3}|[A-Z]+_[A-Z]+|Tocá el número|Padrón:|Inventario:/.test(g.texto), g && g.texto);
    await foto(pg, o, `globo_uno_${rol}_${ancho}${oscuro ? '_oscuro' : ''}`);
    control(`${et}: el mapa con el globo no se corre de costado`, (await corrido(pg)) <= 0);
    // El globo no queda tapado: ningún control del mapa lo pisa, y en el centro de «Abrir la ficha» está el botón.
    let tapan = await tapanGlobo(pg), bt = await botonGlobo(pg, 0);
    control(`${et}: al abrirse, el globo no queda debajo de «‹ Toda la provincia» ni de otro control del mapa, y «Abrir la ficha» se puede tocar`, tapan && !tapan.length && bt && bt.libre, `${JSON.stringify(tapan)} · ${JSON.stringify(bt)}`);
    await tocar(pg, !ancha, bt.x, bt.y); await pg.waitForTimeout(800);
    f = await fichaAbiertaDe(pg);
    control(`${et}: ${ancha ? 'hacer clic en' : 'tocar con el dedo'} «Abrir la ficha» abre la ficha de ese expediente`, f.hash === '#expedientes' && f.exp === 'Expediente ' + exp(1), JSON.stringify(f));
    if (!ancha) {
      // Aunque la persona corra el mapa y el globo quede donde está «‹ Toda la provincia», nada lo tapa: la barra se esconde
      // mientras tanto, y vuelve al cerrar el globo.
      await pg.fill('#buscar', ''); await pg.waitForTimeout(450);
      await verEnMapa(pg, 'f1');
      await pg.evaluate(() => window.PierriMapaGrande.correr(0, 170)); await pg.waitForTimeout(300);
      const E2 = await pg.evaluate(() => ({ barra: document.getElementById('mgCtl').classList.contains('tapa-globo'), visible: getComputedStyle(document.getElementById('mgCtl')).visibility }));
      tapan = await tapanGlobo(pg);
      control(`${et}: con el mapa corrido, el globo sigue sin tapar: «‹ Toda la provincia» se esconde mientras lo pisaría`, E2.barra && E2.visible === 'hidden' && tapan && !tapan.length, `${JSON.stringify(E2)} · ${JSON.stringify(tapan)}`);
      await pg.evaluate(() => window.PierriMapaGrande.correr(0, -170)); await pg.waitForTimeout(300);
      await pg.click('#mapa .leaflet-popup-close-button'); await pg.waitForTimeout(300);
      const E3 = await pg.evaluate(() => ({ escondidos: document.querySelectorAll('#mapa .tapa-globo').length, barra: getComputedStyle(document.getElementById('mgCtl')).visibility }));
      control(`${et}: al cerrar el globo, la barra vuelve`, E3.escondidos === 0 && E3.barra === 'visible', JSON.stringify(E3));
    }
    // Tres en la misma parcela: la misma tarjeta, en lista.
    await pg.fill('#buscar', ''); await pg.waitForTimeout(450);
    await verEnMapa(pg, 'f8');
    g = await pg.evaluate(() => { const c = document.querySelector('#v-mapa .leaflet-popup-content'); if (!c) return null;
      return { cab: (c.querySelector('.gl-cab') || {}).textContent, n: c.querySelectorAll('.gl-exp.gl-chica').length, botones: c.querySelectorAll('.gl-exp .gl-abrir').length,
        res: [...c.querySelectorAll('.gl-res b')].map(e => e.textContent), certs: [...c.querySelectorAll('.rc-cert')].map(e => e.textContent), falta: [...c.querySelectorAll('.gl-exp')].map(x => [...x.querySelectorAll('.gl-dato')].pop().textContent) }; });
    control(`${et}: el globo de varios: «3 expedientes en este punto» y la misma tarjeta para cada uno, con su botón`,
      g && g.cab === '3 expedientes en este punto' && g.n === 3 && g.botones === 3 && g.certs.join() === 'estimado,leído,controlado' && g.falta.join(' | ') === 'Falta: conseguir el PDF | Falta: controlarla contra el PDF | Sin pendientes', JSON.stringify(g));
    await foto(pg, o, `globo_varios_${rol}_${ancho}${oscuro ? '_oscuro' : ''}`);
    // El primer expediente del globo no cae debajo de «‹ Toda la provincia»: tocar su «Abrir la ficha» abre su ficha.
    tapan = await tapanGlobo(pg); bt = await botonGlobo(pg, 0);
    control(`${et}: el globo de varios tampoco queda tapado, y el «Abrir la ficha» del primero se puede tocar`, tapan && !tapan.length && bt && bt.libre, `${JSON.stringify(tapan)} · ${JSON.stringify(bt)}`);
    await tocar(pg, !ancha, bt.x, bt.y); await pg.waitForTimeout(800);
    f = await fichaAbiertaDe(pg);
    control(`${et}: ${ancha ? 'hacer clic en' : 'tocar con el dedo'} el «Abrir la ficha» del primero abre su ficha (no va a la provincia)`, f.hash === '#expedientes' && f.exp === 'Expediente ' + exp(8), JSON.stringify(f));
  }
  control(`${et}: sin errores de JavaScript`, !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
  await pg.context().close();
}

(async () => {
  const o = opciones();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright (ver pruebas/prueba_panel_disco.js).'); process.exit(2); }
  if (o.capturas) fs.mkdirSync(o.capturas, { recursive: true });
  const nav = await pw.chromium.launch({ headless: !o.ver });
  try {
    for (const rol of ['admin', 'veedor']) for (const [ancho, oscuro] of [[1360, false], [1360, true], [390, false], [390, true]]) {
      if (rol === 'veedor' && (ancho === 390 && oscuro)) continue;
      await recorrido(nav, o, { rol, ancho, oscuro });
    }
  } catch (e) { control('la prueba terminó sin un error inesperado', false, e.stack); }
  finally { await nav.close(); }
  const mal = resultados.filter(r => !r.ok);
  console.log(mal.length ? `${mal.length} de ${resultados.length} controles fallaron` : `los ${resultados.length} controles dieron bien`);
  process.exit(mal.length ? 1 : 0);
})();
