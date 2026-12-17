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
 *     total que pasa (contado acá) y «Limpiar»; la × saca el filtro; el próximo paso ya no está en la lista (ni la
 *     columna, ni «Filtros», ni el orden: lo reemplazan los requisitos) y un enlace viejo con paso= se ignora sin error;
 *     lo plegado, en dos recuadros separados, sin títulos de pregunta;
 *   - la ficha: el nombre como título, resaltado en su franja (también en la lista, con el número chico debajo); el
 *     resultado con su color y su marca de certeza (punteado estimado, lleno leído, tilde controlado) y, a la vista, «solo
 *     la antigüedad de la posesión», el ⓘ que despliega «Posee desde … · corte …», la distancia, la fuente de la fecha y la
 *     aclaración del criterio entera; al lado, el Registro en palabras llanas para cada estado (inscripta, provisoria,
 *     ambigua, no figura, sin resolución, sin cruzar), que al tocarlo dice su fuente, y nunca en rojo; el estado en la UEST
 *     (un archivado se evalúa igual, con su renglón «Trámite en la UEST»); la
 *     línea de tiempo con los eventos que correspondan; los datos a la vista, cada uno con su fuente al tocarlo (también con
 *     el teclado) y la etiqueta dorada cuando dos fuentes no coinciden; «Más datos» plegado; «Lo que sigue» al pie;
 *   - la afectación (total o parcial) de la resolución leída: el renglón «Afectación» con su fuente, el filtro (afe= en la
 *     dirección), la columna del Excel y el .kml;
 *   - el movimiento: la ficha entra y lo plegado abre suave; con «menos movimiento» pedido, nada se anima;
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
 *           --sola                 solo la ficha en el lugar (abrir de la fila 40 y bajar hasta ella, cerrarla, el teclado)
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
    // 5: leída y controlada a mano; dos rogantes; inscripta en el Padrón (diario 9004, de 2021).
    leido(5, { d: { rogante_principal: 'PÉREZ, JUAN (INVENTADO)', cantidad_rogantes: 2, revision: { revisado: true, revisor: 'auxiliar de prueba', en: '2026-11-02T10:00:00Z' }, matriculas: ['765432'],
      inscripcion: { estado: 'INSCRIPTA', diario: '9004', anio_diario: 2021 } },
      r: { extraido: { rogantes: [{ apellido_nombre: 'PÉREZ, JUAN (INVENTADO)', dni: '99000001', cuil: '20-99000001-3', estado_civil: 'soltero' }, { apellido_nombre: 'ROMERO, ANA MARÍA DEL CARMEN (INVENTADA)', dni: null }],
        // La afectación que leyó la resolución (inventada): parcial.
        dominio: { afectados: [{ matricula: '765432', cuenta: null, titular_registral: null, afectacion: 'parcial' }], nomenclatura: null } } } }),
    // 6: el texto del PDF no alcanzó.
    Object.assign(leido(6, { d: { posee_desde: null, tipo_documento: null } }), { fuente: 'texto_incompleto' }),
    // 7: trámite archivado según la planilla.
    estimado(7, { d: { tramite_cerrado: 'ARCHIVADO', inscripcion: { estado: 'NO_FIGURA_EN_PADRON' } }, r: { planilla: { fecha_ingreso: '2012-01-10', antiguedad: 22, estado: 'ARCHIVADO' } } }),
    // 8 a 10: tres en la misma parcela (el globo con varios).
    estimado(8, { d: { geo: geo(RIO, 8, { lat: -33.11, lon: -64.33 }) } }),
    leido(9, { d: { geo: geo(RIO, 9, { lat: -33.11, lon: -64.33 }), posee_desde: '2012-01-01', inscripcion: { estado: 'PROVISORIA', diario: '9005' } } }),
    leido(10, { d: { geo: geo(RIO, 10, { lat: -33.11, lon: -64.33 }), revision: { revisado: true } } }),
  ];
  // 60: la resolución leída en el disco de SIPO: su número y su fecha son los de la planilla (02/05/2019), y la página, la del disco.
  // 61: leída, con número pero sin fecha en el texto (el evento dice «sin fecha», no desaparece).
  { const e = estimado(80, { d: { resolucion_numero: '88', resolucion_fecha: '2019-05-02', resolucion_anio: 2019, tipo_documento: 'RESOLUCION_INSCRIPCION', posee_desde: '1996-04-01', posee_desde_precision: 'fecha', posesion_criterio: 'DISCO_SIPO' } });
    e.hash = 'disco:' + exp(80); e.fuente = 'disco'; e.disco = { global: 4, desde: 4, hasta: 6, v: 'disco-8' }; e.en_planilla = e.planilla; delete e.planilla; L.push(e); }
  L.push(leido(81, { d: { resolucion_numero: '77', resolucion_fecha: null, resolucion_anio: null } }));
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
async function abrir(nav, { rol, D, ancho, oscuro, movimiento }) {
  const movil = ancho < 700;
  const ctx = await nav.newContext(Object.assign({ viewport: { width: ancho, height: movil ? 844 : 950 }, colorScheme: oscuro ? 'dark' : 'light', reducedMotion: movimiento ? 'no-preference' : 'reduce' }, movil ? { hasTouch: true, isMobile: true } : {}));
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
/**
 * Para buscar otro: cierra la ficha abierta con «‹ Volver», como la persona. Si lo de arriba no es la ficha (se abrió desde
 * el mapa, por ejemplo), vuelve igual hasta que no quede ficha, y queda en la lista de Expedientes.
 */
async function aLaLista(pg) {
  for (let k = 0; k < 3 && await pg.$('#filas tr.det'); k++) {
    if (!(await pg.$('#btnVolver:not(.oculto)'))) break;
    await pg.click('#btnVolver'); await pg.waitForTimeout(250);
  }
  if (await pg.evaluate(() => location.hash.split('?')[0] !== '#expedientes')) { await pg.evaluate(() => { location.hash = '#expedientes'; }); await pg.waitForTimeout(300); }
}
const buscar = async (pg, t) => { await aLaLista(pg); await pg.fill('#buscar', t); };
/** Abre la ficha de un expediente (lo busca por su número y toca la fila) y devuelve lo que dice. */
async function ficha(pg, numero) {
  await buscar(pg, numero); await pg.waitForTimeout(450);
  await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(250);
  return leerFicha(pg);
}
/**
 * Lo que dice la ficha abierta. Las fuentes se leen de su caja plegada (están aunque no se vean): que se vean al tocar el
 * dato lo controla tocarFuentes.
 */
const leerFicha = pg => pg.evaluate(() => {
  const d = document.querySelector('#filas tr.det'); if (!d) return null;
  const q = s => d.querySelector(s), tx = e => ((e || {}).textContent || '').replace(/\s+/g, ' ').trim(), t = s => tx(q(s));
  // El texto de un elemento sin lo plegado (las fuentes), sin sus etiquetas doradas y sin la cita (que se devuelven aparte).
  const limpio = e => { if (!e) return ''; const c = e.cloneNode(true); c.querySelectorAll('.plg, .tag-nc, .dice').forEach(x => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
  const fuentes = e => e ? [...e.querySelectorAll('.de-fuente')].map(x => x.textContent) : [];
  const caja = id => id ? document.getElementById(id) : null, de = b => b ? caja(b.getAttribute('aria-controls')) : null;
  const vis = e => !!(e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().height > 0);
  const css = (e, p) => e ? getComputedStyle(e)[p] : '';
  const valor = (v, p) => { const x = document.createElement('i'); x.style[p] = `var(${v})`; d.append(x); const c = getComputedStyle(x)[p]; x.remove(); return c; };
  // El rojo del sistema (no elegible y los errores): el Registro nunca va en rojo.
  const rojos = ['--no-eleg', '--rojo', '--no-eleg-texto'].map(v => valor(v, 'color')).concat(['--no-eleg-tinte', '--rojo2'].map(v => valor(v, 'backgroundColor')));
  const nm = q('.fi-nm'), chip = q('.reg-chip'), ib = q('.fi-i'), rc = q('.rc-res');
  const filas = dl => dl ? [...dl.querySelectorAll(':scope > dt')].map(dt => { const dd = dt.nextElementSibling;
    return { dt: dt.textContent, v: limpio(dd), fuentes: fuentes(dd), boton: !!dd.querySelector(':scope > button.df'), tags: [...dd.querySelectorAll('.tag-nc')].map(x => x.textContent), dice: tx(dd.querySelector('.dice')) }; }) : [];
  return { exp: t('.fq-exp'), nombre: tx(nm), mapa: !!q('.fi-sub [data-ver-mapa]'),
    nom: nm ? { color: css(nm, 'color') === valor('--nom', 'color'), tam: parseFloat(css(nm, 'fontSize')), peso: css(nm, 'fontWeight'), franja: css(q('.fi-nombre'), 'backgroundColor') === valor('--nom-fondo', 'backgroundColor'),
      linea: css(q('.fi-nombre'), 'borderBottomWidth'), celeste: css(nm, 'color') === valor('--eleg-texto', 'color') || css(nm, 'color') === valor('--eleg', 'color') } : null,
    caja: (q('.res-caja') || {}).className || '', res: t('.rc-res'), cert: t('.rc-cert'), marca: t('.rc-marca'), resTam: parseFloat(css(rc, 'fontSize')),
    i: ib ? { texto: tx(ib), ve: vis(ib), abierto: vis(de(ib)), boton: ib.tagName === 'BUTTON' } : null,
    fecha: t('.fecha-manda .fm-fecha'), nota: t('.fecha-manda .fm-nota'), notaFuente: fuentes(q('.fecha-manda')), notaDet: t('.fecha-manda .df-det'), aclara: t('.rc-aclara'),
    reg: chip ? { est: tx(chip.querySelector('.rg-est')), chip: tx(chip), boton: chip.tagName === 'BUTTON', det: tx(de(chip)), fuente: fuentes(de(chip)), abierto: vis(de(chip)),
      rojo: rojos.includes(css(chip, 'color')) || rojos.includes(css(chip, 'backgroundColor')) || rojos.includes(css(chip.querySelector('.rg-est'), 'color')),
      lado: (() => { const a = rc.getBoundingClientRect(), b = chip.getBoundingClientRect(); return b.left >= a.right - 1 && Math.abs((b.top + b.bottom) / 2 - (a.top + a.bottom) / 2) < 20 ? 'al lado' : b.top >= a.bottom - 4 ? 'debajo' : 'encima'; })() } : null,
    tl: [...d.querySelectorAll('.fi-tl > .ev')].map(li => ({ cls: [...li.classList].filter(c => c !== 'ev').join(' '), f: tx(li.querySelector('.ev-f')), t: tx(li.querySelector('.ev-t')), fuente: fuentes(li).join(), boton: !!li.querySelector('.ev-f button.df') })),
    datos: filas(q('dl.ficha-datos:not(.ficha-mas)')), mas: filas(q('dl.ficha-mas')), masAbierto: vis(de(q('.fi-mas-b'))),
    escalera: !!q('.escalera'), plegado: [...d.querySelectorAll('details')].filter(x => !x.classList.contains('ficha-docs')).map(x => x.querySelector('summary').textContent),
    sigue: t('.lo-que-sigue .ls-txt b'), sigueNota: t('.lo-que-sigue .ls-txt .mini'), sigueCls: (q('.lo-que-sigue') || {}).className || '',
    botones: [...d.querySelectorAll('.lo-que-sigue .ficha-pdf > *')].map(b => ({ t: b.textContent.trim(), sec: b.classList.contains('sec') })),
    // Lo que sigue y el control van al pie: después de los datos.
    alPie: (() => { const l = q('.lo-que-sigue'), dl = q('dl.ficha-datos'); return !!(l && dl && (dl.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING)); })(),
    control: !!q('.revision'), controlAlPie: (() => { const c = q('.revision'), l = q('.lo-que-sigue'); return !c || !!(l && (l.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)); })() };
});
/**
 * Toca cada dato de la ficha que tiene fuente (los de la lista, los de «Más datos» si está abierto, y las fechas de la línea
 * de tiempo): al tocarlo se tiene que ver debajo «Fuente: …», y al tocarlo otra vez, cerrarse. Devuelve lo que falló.
 */
async function tocarFuentes(pg) {
  const n = await pg.$$eval('#filas tr.det button.df', x => x.length), mal = [];
  for (let k = 0; k < n; k++) {
    const b = (await pg.$$('#filas tr.det button.df'))[k];
    if (!(await b.isVisible())) continue;
    await b.click(); await pg.waitForTimeout(60);
    const r = await b.evaluate(e => { const c = document.getElementById(e.getAttribute('aria-controls')); const v = !!(c && c.getBoundingClientRect().height > 0 && getComputedStyle(c).visibility !== 'hidden');
      return { v, t: c ? c.textContent.replace(/\s+/g, ' ').trim() : '', ex: e.getAttribute('aria-expanded'), titulo: e.title, dato: e.textContent.trim() }; });
    if (!r.v || !/^Fuente: \S/.test(r.t) || r.ex !== 'true' || !/^Fuente: \S/.test(r.titulo)) mal.push(r);
    await b.click(); await pg.waitForTimeout(60);
    const cerr = await b.evaluate(e => { const c = document.getElementById(e.getAttribute('aria-controls')); return e.getAttribute('aria-expanded') === 'false' && !(c.getBoundingClientRect().height > 0 && getComputedStyle(c).visibility !== 'hidden'); });
    if (!cerr) mal.push({ noCierra: r.dato });
  }
  return { n, mal };
}
/** Toca el ⓘ o la etiqueta del Registro (sel) y dice si su caja se ve. */
const tocarPlg = async (pg, sel) => { await pg.click(`#filas tr.det ${sel}`); await pg.waitForTimeout(80);
  return pg.$eval(`#filas tr.det ${sel}`, e => { const c = document.getElementById(e.getAttribute('aria-controls')); return { ex: e.getAttribute('aria-expanded'), ve: !!(c && c.getBoundingClientRect().height > 0 && getComputedStyle(c).visibility !== 'hidden'), t: c ? c.textContent.replace(/\s+/g, ' ').trim() : '' }; }); };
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
    // Lo plegado: dos recuadros, sin títulos de pregunta; el próximo paso ya no está.
    await pg.click('#btnFiltros'); await pg.waitForTimeout(200);
    F = await pg.evaluate(() => { const c = document.getElementById('filtrosCuerpo');
      return { cajas: [...c.querySelectorAll(':scope > .caja-f')].map(x => ({ borde: getComputedStyle(x).borderTopStyle, campos: [...x.querySelectorAll('label, .rotulo')].map(l => l.textContent.trim()) })),
        preguntas: /¿/.test(c.textContent),
        pasos: document.querySelectorAll('#chipsPaso, #filtrosCuerpo [data-f^="PASO_"]').length, orden: [...document.querySelectorAll('#ordenPor option')].map(o => o.value),
        th: [...document.querySelectorAll('#v-lista thead th')].filter(t => t.offsetParent).map(t => t.textContent.trim()) }; });
    control(`${et}: lo plegado va en dos recuadros separados (Lugar · Resolución y Registro), con los rótulos de sus campos y sin preguntas`,
      F.cajas.length === 2 && F.cajas.every(x => x.borde === 'solid') && /Departamento/.test(F.cajas[0].campos.join()) && /no están en el mapa/.test(F.cajas[0].campos.join())
        && /Resolución/.test(F.cajas[1].campos.join()) && /Registro/.test(F.cajas[1].campos.join()) && !F.preguntas, JSON.stringify(F.cajas.map(x => x.campos)));
    control(`${et}: el próximo paso ya no está en la lista: ni en «Filtros», ni en «Ordenar por», ni como columna`,
      !F.pasos && !F.orden.some(v => /^paso/.test(v)) && !F.th.some(t => /paso/i.test(t)) && !(await pg.$('#filas .pildora.paso-ic, #filas td.paso')), JSON.stringify([F.pasos, F.th]));
    if (ancha && !oscuro) await foto(pg, o, `filtros_${rol}_${ancho}`);
    else if (!ancha) await foto(pg, o, `filtros_${rol}_${ancho}`);
    await pg.selectOption('#fInsc', 'NO_FIGURA_EN_PADRON'); await pg.waitForTimeout(250);
    F = await pg.evaluate(() => ({ et: [...document.querySelectorAll('#etiquetasF .etiqueta-f')].map(e => e.dataset.quitar), n: document.getElementById('nFiltros').textContent, total: document.getElementById('mirTotal').textContent,
      filas: Number((document.getElementById('subTabla').textContent.match(/^([\d.]+)/) || [, '0'])[1].replace(/\./g, '')) }));
    control(`${et}: con otro filtro de «Filtros» (Registro), «Mirando:» suma su etiqueta, «Filtros» dice 1 y el total es el de la lista`, F.et.join() === 'elig,fInsc' && F.n === '1' && num(F.total) === F.filas, JSON.stringify(F));
    await pg.click('#etiquetasF [data-quitar="fInsc"]'); await pg.waitForTimeout(200);
    await pg.click('#etiquetasF [data-quitar="elig"]'); await pg.waitForTimeout(200);
    F = await pg.evaluate(() => ({ mirando: !document.getElementById('gfOtros').classList.contains('oculto'), todos: document.querySelector('#filtros .chip[data-f="TODOS"]').classList.contains('on'), insc: document.getElementById('fInsc').value }));
    control(`${et}: la × saca cada filtro; sin ninguno, «Mirando:» se va y vuelve «Todos»`, !F.mirando && F.todos && !F.insc, JSON.stringify(F));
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
    await buscar(pg, exp(1)); await pg.waitForTimeout(450);
    const conRes = await pg.$$eval('#filas tr.fila td.exp .nro', x => x.map(e => e.textContent));
    control(`${et}: el filtro Resolución: el 1 (sin según la planilla, con según el inventario) está en «Con resolución» y no en «Sin resolución»`, !sinRes.includes(exp(1)) && sinRes.includes(exp(2)) && conRes.includes(exp(1)), `sin: ${sinRes.length} (${sinRes.slice(0, 4).join(', ')}) · con: ${conRes.join(', ')}`);
    // Su próximo paso sigue siendo «Conseguir el PDF» (fuera de la lista: «Lo que sigue» de la ficha).
    await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(300);
    const ls = await pg.evaluate(() => { const e = document.querySelector('#filas tr.det .lo-que-sigue'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; });
    control(`${et}: «Lo que sigue» de su ficha: ${admin ? 'conseguir el PDF' : 'falta el PDF'}`, admin ? /^Lo que sigue: conseguir el PDF/.test(ls) : /^Falta el PDF/.test(ls), ls);
    await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(300);
    await pg.selectOption('#fRes', ''); await buscar(pg, ''); await pg.waitForTimeout(400); await pg.click('#btnFiltros');
    // Un enlace viejo con paso= (el próximo paso, que ya no es un filtro de la lista): se ignora, sin error; lo demás vale.
    await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(300);
    await pg.evaluate(() => { location.hash = '#expedientes?res=ELEGIBLE&paso=PDF'; }); await pg.waitForTimeout(600);
    const viejo = await pg.evaluate(() => ({ et: [...document.querySelectorAll('#etiquetasF .etiqueta-f')].map(e => e.dataset.quitar), hash: location.hash, n: document.querySelectorAll('#filas tr.fila').length }));
    control(`${et}: un enlace viejo con paso= se ignora sin error (queda el Resultado, sin filtro de paso, y la dirección ya no lo lleva)`, viejo.et.join() === 'elig' && !/paso=/.test(viejo.hash) && viejo.n > 0, JSON.stringify(viejo));
    // Los filtros rápidos por requisito son del administrador en la web: acá (el kit) no hay botones, ni chip, ni leyenda, ni
    // cuadraditos, y un rq= en la dirección se ignora sin error.
    await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(300);
    await pg.evaluate(() => { location.hash = '#expedientes?res=ELEGIBLE&rq=CAUSA_LICITA:F,ANTIGUEDAD:R'; }); await pg.waitForTimeout(600);
    const sinRq = await pg.evaluate(() => { const ve = id => { const e = document.getElementById(id); return !!(e && e.offsetParent); };
      return { et: [...document.querySelectorAll('#etiquetasF .etiqueta-f')].map(e => e.dataset.quitar), hash: location.hash, n: document.querySelectorAll('#filas tr.fila').length,
        botones: ve('rqRapidos'), chip: ve('btnReqRev'), ley: ve('leyReq'), cuadros: document.querySelectorAll('#filas .rq-pt').length }; });
    control(`${et}: en el kit no hay filtros rápidos por requisito (ni botones, ni chip, ni leyenda, ni cuadraditos) y un rq= en la dirección se ignora sin error`,
      sinRq.et.join() === 'elig' && !/rq=/.test(sinRq.hash) && sinRq.n === viejo.n && !sinRq.botones && !sinRq.chip && !sinRq.ley && !sinRq.cuadros, JSON.stringify(sinRq));
    await pg.click('#etiquetasF [data-quitar="elig"]'); await pg.waitForTimeout(300);
  }

  // ── B. La ficha ──
  // Arriba el nombre, resaltado; el resultado con «solo la antigüedad de la posesión» (ⓘ: el detalle y la aclaración
  // entera) y el Registro; la línea de tiempo; los datos, cada uno con su fuente al tocarlo; al pie, «Lo que sigue».
  // En la lista: el nombre resaltado arriba y el número de expediente, chico, debajo.
  await buscar(pg, exp(1)); await pg.waitForTimeout(450);
  const LN = await pg.evaluate(() => { const tr = document.querySelector('#filas tr.fila'), n = tr.querySelector('.fila-nombre'), b = tr.querySelector('.nro');
    const x = document.createElement('i'); x.style.color = 'var(--nom)'; tr.append(x); const nom = getComputedStyle(x).color; x.remove();
    return { t: n.textContent, color: getComputedStyle(n).color === nom, peso: Number(getComputedStyle(n).fontWeight), tam: parseFloat(getComputedStyle(n).fontSize), tamNro: parseFloat(getComputedStyle(b).fontSize),
      antes: !!(n.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING), nro: b.textContent, boton: b.tagName === 'BUTTON' }; });
  control(`${et}: en la lista, el nombre resaltado (más grande, en negrita y en el azul oscuro) y el número de expediente, chico, debajo y botón`,
    LN.t === 'Lucía GÓMEZ (INVENTADA)' && LN.color && LN.peso >= 700 && LN.tam > LN.tamNro && LN.antes && LN.nro === exp(1) && LN.boton, JSON.stringify(LN));
  let f = await ficha(pg, exp(1));
  control(`${et}: el nombre es el título: «Nombre APELLIDO», grande, en su franja azul oscura con la línea de abajo, y no en el celeste de Elegible`,
    f && f.nombre === 'Lucía GÓMEZ (INVENTADA)' && f.nom.color && f.nom.franja && f.nom.linea === '3px' && !f.nom.celeste && f.nom.tam >= (ancha ? 25 : 21) && Number(f.nom.peso) >= 700, f && JSON.stringify([f.nombre, f.nom]));
  control(`${et}: debajo del nombre, chico, el expediente y «Ver en el mapa»`, f.exp === 'Expediente ' + exp(1) && f.mapa, f.exp);
  control(`${et}: el resultado de un estimado: «Elegible» grande, punteado y con «estimado»`, f.res === 'Elegible' && /\brc-e\b/.test(f.caja) && /\brc-estimado\b/.test(f.caja) && f.cert === 'estimado' && f.resTam >= 24, `${f.res} · ${f.caja} · ${f.cert} · ${f.resTam}`);
  control(`${et}: al lado del resultado, a la vista, «solo la antigüedad de la posesión» (el botón ⓘ), con el detalle plegado`, f.i && f.i.boton && f.i.ve && /solo la antigüedad de la posesión$/.test(f.i.texto) && !f.i.abierto, JSON.stringify(f.i));
  let P = await tocarPlg(pg, '.fi-i');
  control(`${et}: el ⓘ despliega desde cuándo posee y el corte, la distancia, de dónde sale la fecha y la aclaración del criterio entera`,
    P.ex === 'true' && P.ve && f.fecha === 'Posee desde 2003 (año aproximado) · corte 01/01/2006' && f.nota === '3 años antes del corte.' && f.notaFuente.join() === 'planilla SIA'
      && /ingresó el 14\/03\/2005 declarando 2 años de posesión: la resolución puede fijar otra fecha/.test(f.notaDet)
      && f.aclara === 'Elegible quiere decir que cumple el requisito de antigüedad de la posesión según el criterio configurado (posesión anterior al 01/01/2006); los demás requisitos de la ley se verifican en el trámite.'
      && P.t.includes(f.aclara) && P.t.includes('Fuente de la fecha: planilla SIA'), `${P.ex} ${P.ve} · ${P.t}`);
  P = await tocarPlg(pg, '.fi-i');
  control(`${et}: … y tocarlo otra vez lo pliega`, P.ex === 'false' && !P.ve, JSON.stringify(P));
  control(`${et}: la línea de tiempo de un estimado: la posesión punteada (estimada con la planilla), el trámite con lo que declaró y el corte`,
    JSON.stringify(f.tl.map(x => [x.cls, x.f, x.t, x.fuente])) === JSON.stringify([['ev-pos ev-est', '2003', 'Empieza la posesión · estimado con la planilla', 'planilla SIA'],
      ['ev-tram', '2005', 'Inicia el trámite · 14/03/2005, declaró 2 años', 'planilla SIA'], ['ev-corte', '2006', 'Corte del criterio · 01/01/2006', ''],
      ['ev-res ev-sinf', '—', 'Resolución N° 152 · sin fecha · sin leer', 'inventario']]) && f.tl[0].boton && !f.tl[2].boton, JSON.stringify(f.tl));
  control(`${et}: sin los pasos numerados y sin «details» plegados`, !f.escalera && !f.plegado.length, JSON.stringify(f.plegado));
  control(`${et}: los datos a la vista: Resolución, Inmueble, Cuenta, Matrícula y Parcela, cada uno con su fuente; lo que no hay, «sin dato» en gris`,
    f.datos.map(x => x.dt).join() === 'Resolución,Inmueble,Cuenta,Matrícula,Parcela'
      && dato(f, 'Resolución').v === 'N° 152 escaneada · sin leer' && dato(f, 'Resolución').fuentes.join() === 'inventario'
      && dato(f, 'Inmueble').v === 'SAN MARTIN 123 · Mz 12, Lote 5 · Río Cuarto · Departamento Río Cuarto' && dato(f, 'Inmueble').fuentes.join() === 'planilla SIA,Catastro'
      && dato(f, 'Cuenta').v === '24-05-0000001/1' && dato(f, 'Cuenta').fuentes.join() === 'planilla SIA'
      && dato(f, 'Matrícula').v === 'sin dato' && !dato(f, 'Matrícula').boton && !dato(f, 'Matrícula').fuentes.length
      && /^RIO CUARTO · edificada/.test(dato(f, 'Parcela').v) && dato(f, 'Parcela').fuentes.join() === 'Catastro'
      && f.datos.filter(x => x.v !== 'sin dato').every(x => x.boton), JSON.stringify(f.datos));
  control(`${et}: la etiqueta dorada, a la vista, en la resolución que la planilla no registra y el inventario sí`, JSON.stringify(f.datos.filter(x => x.tags.length).map(x => [x.dt, x.tags])) === JSON.stringify([['Resolución', ['no coincide con la planilla']]]), JSON.stringify(f.datos.map(x => [x.dt, x.tags])));
  control(`${et}: «Más datos», plegado: el trámite y el inventario, con su fuente`, !f.masAbierto && f.mas.map(x => x.dt).join() === 'Trámite,Inventario'
    && dato({ datos: f.mas }, 'Trámite').v === 'ingresó el 14/03/2005, declaró 2 años · INCOMPLETO' && dato({ datos: f.mas }, 'Trámite').fuentes.join() === 'planilla SIA'
    && dato({ datos: f.mas }, 'Inventario').v === 'Solo resolución · cuenta 240500000011' && dato({ datos: f.mas }, 'Inventario').fuentes.join() === 'inventario', JSON.stringify(f.mas));
  let T = await tocarFuentes(pg);
  control(`${et}: cada dato con fuente la muestra al tocarlo («Fuente: …» debajo, y en el cartel) y la pliega al tocarlo otra vez`, T.n >= 6 && !T.mal.length, `${T.n} datos · ${JSON.stringify(T.mal)}`);
  await pg.click('#filas tr.det .fi-mas-b'); await pg.waitForTimeout(80);
  T = await tocarFuentes(pg);
  control(`${et}: … también los de «Más datos», abierto`, (await leerFicha(pg)).masAbierto && T.n >= 8 && !T.mal.length, `${T.n} · ${JSON.stringify(T.mal)}`);
  await pg.click('#filas tr.det .fi-mas-b'); await pg.waitForTimeout(80);
  control(`${et}: el Registro, una etiqueta al lado del resultado: «Sin cruzar» (el Padrón está cargado), sin rojo`, f.reg && f.reg.est === 'Sin cruzar' && f.reg.chip === 'Registro: Sin cruzar' && f.reg.boton && !f.reg.abierto && f.reg.lado === (ancha ? 'al lado' : f.reg.lado) && !f.reg.rojo, JSON.stringify(f.reg));
  P = await tocarPlg(pg, '.reg-chip');
  control(`${et}: … que al tocarla muestra su fuente`, P.ve && P.t === 'Fuente: Padrón del Registro.', JSON.stringify(P));
  control(`${et}: «Lo que sigue» al pie, chico, con una sola acción y su botón con borde: el PDF de la N° 152`, f.alPie
    && f.sigue === (admin ? 'Lo que sigue: conseguir el PDF de la resolución N° 152' : 'Falta el PDF de la resolución N° 152')
    && f.sigueNota === 'La planilla no registra resolución; el inventario tiene la N° 152.' && (admin ? JSON.stringify(f.botones) === JSON.stringify([{ t: 'Subir el PDF', sec: true }]) : !f.botones.length), `${f.sigue} / ${f.sigueNota} / ${JSON.stringify(f.botones)}`);
  // Sin movimiento (la prueba pide «reduce»): la ficha no entra con animación y lo plegado no tiene transición.
  const MOV = await pg.evaluate(() => { const fi = document.querySelector('#filas tr.det .ficha'), pl = document.querySelector('#filas tr.det .plg');
    return { anim: getComputedStyle(fi).animationName, trans: getComputedStyle(pl).transitionDuration, alto: getComputedStyle(fi).transitionDuration }; });
  control(`${et}: con «menos movimiento» pedido, la ficha no se anima y lo plegado abre sin transición`, MOV.anim === 'none' && /^0s(, 0s)*$/.test(MOV.trans) && /^0s(, 0s)*$/.test(MOV.alto), JSON.stringify(MOV));
  await pg.click('#filas tr.det .fi-i'); await pg.waitForTimeout(80);
  await pg.click('#filas tr.det .df >> nth=0'); await pg.waitForTimeout(80);
  if (!oscuro || ancha) await pg.$eval('#filas tr.det', e => e.scrollIntoView({ block: 'start' }));
  await foto(pg, o, `ficha_estimado_${rol}_${ancho}${oscuro ? '_oscuro' : ''}`);
  control(`${et}: la ficha no se corre de costado`, (await corrido(pg)) <= 0);
  // Nada de la ficha se sale de su caja (los datos largos se parten), con lo plegado abierto.
  const sale = () => pg.evaluate(() => { const d = document.querySelector('#filas tr.det td'); const b = d.getBoundingClientRect();
    return [...d.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > b.right + 1 || r.left < b.left - 1); }).map(e => e.className || e.tagName).slice(0, 5); });
  let S = await sale();
  control(`${et}: nada de la ficha se sale de su recuadro`, !S.length, JSON.stringify(S));

  f = await ficha(pg, exp(4));
  control(`${et}: «Inmueble» de una leída: el domicilio, el barrio, la manzana y el lote, la localidad y el departamento, de la resolución`,
    /^BELGRANO 450 · B° ALBERDI · Mz 75, Lote 3 · Villa Maria · Departamento General San Mart/.test(dato(f, 'Inmueble').v) && dato(f, 'Inmueble').fuentes.join() === 'resolución, págs. 3 a 5', JSON.stringify(dato(f, 'Inmueble')));
  control(`${et}: una leída en el borde: «Elegible, en el borde» en dorado, lleno, «leído»; en el ⓘ, «A 7 meses del corte» y la resolución con sus páginas como fuente`,
    f.res === 'Elegible, en el borde' && /\brc-b\b/.test(f.caja) && /\brc-leido\b/.test(f.caja) && f.cert === 'leído' && f.fecha === 'Posee desde 06/2005 · corte 01/01/2006'
      && f.nota === 'A 7 meses del corte.' && f.notaFuente.join() === 'resolución, págs. 3 a 5' && /tomo_inventado\.pdf/.test(f.notaDet) && /solo la antigüedad de la posesión$/.test(f.i.texto), `${f.res} · ${f.caja} · ${f.fecha} · ${f.nota} · ${f.notaFuente} · ${f.notaDet}`);
  control(`${et}: … su línea de tiempo: la posesión (06/2005, según la resolución), el corte y la resolución que ordena la inscripción`,
    JSON.stringify(f.tl.map(x => [x.cls, x.f, x.t, x.fuente])) === JSON.stringify([['ev-pos', '2005', 'Empieza la posesión · 06/2005 · según la resolución', 'resolución, págs. 3 a 5'],
      ['ev-corte', '2006', 'Corte del criterio · 01/01/2006', ''], ['ev-res', '2020', 'Resolución N° 304 · 14/08/2020 · ordena la inscripción', 'resolución, págs. 3 a 5']]), JSON.stringify(f.tl));
  control(`${et}: … su resolución y su cuenta, con la resolución como fuente`, dato(f, 'Resolución').v === 'N° 304 del 14/08/2020 · ordena la inscripción' && dato(f, 'Resolución').fuentes.join() === 'resolución, págs. 3 a 5'
    && dato(f, 'Cuenta').fuentes.join() === 'resolución, págs. 3 a 5', JSON.stringify([dato(f, 'Resolución'), dato(f, 'Cuenta')]));
  control(`${et}: … en el Registro, «No figura», y al tocarlo, que el cruce es por nombre (no dice «no inscripta»), sin rojo`, f.reg.est === 'No figura'
    && f.reg.det === 'El nombre no aparece en el Padrón; el cruce es por nombre: no prueba que no esté inscripta. Fuente: Padrón del Registro.' && !f.reg.rojo, JSON.stringify(f.reg));
  control(`${et}: … lo que sigue, al pie, es controlarla contra el PDF, con su botón con borde (el lleno es «Guardar»)${admin ? '; el control, debajo' : ''}`,
    f.sigue === (admin ? 'Lo que sigue: controlarla contra el PDF' : 'Falta controlarla contra el documento') && JSON.stringify(f.botones) === JSON.stringify([{ t: 'Ver la resolución original', sec: true }]) && f.control === admin && f.controlAlPie && f.alPie, `${f.sigue} / ${JSON.stringify(f.botones)}`);
  if (ancha) {
    // Con el teclado: Tab llega a la fuente de un dato y Enter la despliega; la etiqueta del Registro se abre con Espacio.
    await pg.focus('#filas tr.det dl.ficha-datos button.df'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(80);
    const k1 = await pg.$eval('#filas tr.det dl.ficha-datos button.df', e => e.getAttribute('aria-expanded'));
    await pg.focus('#filas tr.det .reg-chip'); await pg.keyboard.press(' '); await pg.waitForTimeout(80);
    const k2 = await pg.$eval('#filas tr.det .reg-chip', e => e.getAttribute('aria-expanded'));
    control(`${et}: con el teclado, Enter despliega la fuente de un dato y Espacio el Registro`, k1 === 'true' && k2 === 'true', `${k1} · ${k2}`);
    if (!oscuro) { await pg.$eval('#filas tr.det', e => e.scrollIntoView({ block: 'start' })); await foto(pg, o, `ficha_leida_borde_${rol}_${ancho}`); }
  }
  if (!ancha) { await pg.click('#filas tr.det .fi-i'); await pg.click('#filas tr.det .reg-chip'); await pg.waitForTimeout(80); await pg.$eval('#filas tr.det', e => e.scrollIntoView({ block: 'start' })); await foto(pg, o, `ficha_leida_borde_${rol}_${ancho}${oscuro ? '_oscuro' : ''}`); }
  S = await sale();
  control(`${et}: la ficha de la leída tampoco se sale de su recuadro`, !S.length && (await corrido(pg)) <= 0, JSON.stringify(S));
  f = await ficha(pg, exp(5));
  control(`${et}: varios rogantes: todos en la franja del nombre`, f.nombre === 'Juan PÉREZ (INVENTADO) y Ana María del Carmen ROMERO (INVENTADA)', f.nombre);
  control(`${et}: una controlada: la tilde en la marca, «controlado», «controlada a mano» en la resolución y «Sin pendientes»`,
    /\brc-controlado\b/.test(f.caja) && f.marca === '✓' && f.cert === 'controlado' && /· controlada a mano$/.test(dato(f, 'Resolución').v) && f.sigue === 'Sin pendientes' && /\bls-nada\b/.test(f.sigueCls), `${f.caja} · ${f.marca} · ${dato(f, 'Resolución').v} · ${f.sigue}`);
  control(`${et}: … la matrícula con su fuente, y el Registro: «Inscripta», con el diario y que el cruce es por nombre`, dato(f, 'Matrícula').v === '765432' && dato(f, 'Matrícula').fuentes.join() === 'resolución'
    && f.reg.est === 'Inscripta' && f.reg.det === 'Diario 9004 · cruce por nombre. Fuente: Padrón del Registro.' && !f.reg.rojo, JSON.stringify([dato(f, 'Matrícula'), f.reg]));
  control(`${et}: … su línea de tiempo termina con la inscripción (2021, diario 9004, del Padrón)`, f.tl.map(x => x.cls).join() === 'ev-pos,ev-corte,ev-res,ev-insc' && f.tl[0].t === 'Empieza la posesión · 03/1990 · según la resolución'
    && JSON.stringify([f.tl[3].f, f.tl[3].t, f.tl[3].fuente]) === JSON.stringify(['2021', 'Inscripta · diario 9004', 'Padrón del Registro']), JSON.stringify(f.tl));
  control(`${et}: … la afectación de la resolución leída, «Parcial», con su fuente (sin concluir nada)`, dato(f, 'Afectación').v === 'Parcial' && dato(f, 'Afectación').fuentes.join() === 'resolución', JSON.stringify(dato(f, 'Afectación')));
  control(`${et}: los iniciadores a la vista, con lo leído de cada uno (DNI, CUIL o CUIT, estado civil) y su fuente, y no repetidos en «Más datos»`, dato(f, 'Iniciadores').v === 'PÉREZ, JUAN (INVENTADO): DNI 99.000.001 · CUIL/CUIT 20-99000001-3 · soltero · ROMERO, ANA MARÍA DEL CARMEN (INVENTADA): sin DNI ni CUIL' && dato(f, 'Iniciadores').fuentes.join() === 'resolución' && !(f.mas || []).some(x => x.dt === 'Rogantes'), JSON.stringify(dato(f, 'Iniciadores')));
  if (!oscuro || ancha) { await pg.click('#filas tr.det .reg-chip'); await pg.waitForTimeout(80); await pg.$eval('#filas tr.det', e => e.scrollIntoView({ block: 'start' })); await foto(pg, o, `ficha_controlada_${rol}_${ancho}${oscuro ? '_oscuro' : ''}`); }
  f = await ficha(pg, exp(9));
  control(`${et}: el Registro de una provisoria: «Provisoria», con el diario`, f.reg.est === 'Provisoria' && f.reg.det === 'Diario 9005 · cruce por nombre. Fuente: Padrón del Registro.' && !f.reg.rojo, JSON.stringify(f.reg));
  f = await ficha(pg, exp(3));
  control(`${et}: el Registro de una ambigua: «Ambigua», por qué y las candidatas; la resolución que registra la planilla, sin leer, también en la línea de tiempo`,
    f.reg.est === 'Ambigua' && f.reg.det === 'El nombre aparece más de una vez · diario 9002 (inscripta), diario 9003 (provisoria). Fuente: Padrón del Registro.' && !f.reg.rojo
      && dato(f, 'Resolución').v === 'N° 203 del 04/05/2015 · sin leer' && dato(f, 'Resolución').fuentes.join() === 'planilla SIA'
      && f.tl.some(x => x.cls === 'ev-res' && x.f === '2015' && x.t === 'Resolución N° 203 · 04/05/2015 · sin leer' && x.fuente === 'planilla SIA'), JSON.stringify([f.reg, dato(f, 'Resolución'), f.tl]));
  // La línea de tiempo dice la fecha de la resolución completa, su número y de dónde sale; sin fecha, lo dice (no desaparece).
  f = await ficha(pg, exp(80));
  const rd = f.tl.find(x => x.cls === 'ev-res');
  control(`${et}: la línea de tiempo de la resolución leída en el disco: «Resolución N° 88 · 02/05/2019 · …», con la planilla (número y fecha) y el disco de SIPO con su página como fuentes`,
    !!rd && rd.f === '2019' && rd.t === 'Resolución N° 88 · 02/05/2019 · ordena la inscripción' && /planilla SIA/.test(rd.fuente) && /disco de SIPO, resolución, pág\. 5/.test(rd.fuente), JSON.stringify(f.tl));
  f = await ficha(pg, exp(81));
  const r61 = f.tl.find(x => /ev-res/.test(x.cls));
  control(`${et}: la resolución leída sin fecha en su texto sigue en la línea de tiempo: «Resolución N° 77 · sin fecha · …», después de lo que tiene fecha, con la resolución como fuente`,
    !!r61 && r61.f === '—' && /^Resolución N° 77 · sin fecha/.test(r61.t) && /resolución/.test(r61.fuente) && f.tl[f.tl.length - 1] === r61, JSON.stringify(f.tl));
  // «Otro inmueble» es de la web: el kit (que es lo que sirve esta prueba) no lo tiene, ni en la ficha ni en «Filtros».
  control(`${et}: el kit no tiene «Otro inmueble»: ni el renglón en la ficha, ni el filtro, ni la columna del Excel`,
    !f.datos.some(x => x.dt === 'Otro inmueble') && await pg.evaluate(() => document.getElementById('grupoOi').classList.contains('oculto')), JSON.stringify(f.datos.map(x => x.dt)));
  const cron = f.tl.filter(x => /^\d{4}$/.test(x.f)).map(x => x.f);
  control(`${et}: … y lo que tiene fecha va en orden cronológico`, cron.join() === cron.slice().sort().join(), cron.join());
  f = await ficha(pg, exp(6));
  control(`${et}: el PDF sin leer: «Sin fecha», hueco, «PDF sin leer» y lo que sigue es leerla`, f.res === 'Sin fecha' && /\brc-sinLeer\b/.test(f.caja) && f.cert === 'PDF sin leer' && f.sigue === (admin ? 'Lo que sigue: leer la resolución' : 'Falta leer la resolución')
    && f.nota === 'El texto del PDF no alcanzó.', `${f.res} · ${f.caja} · ${f.sigue} · ${f.nota}`);
  control(`${et}: … y la línea de tiempo lo dice en un renglón: sin fecha de posesión`, f.tl[0].cls === 'ev-sin' && f.tl[0].t === 'Sin fecha de posesión · el texto del PDF no alcanzó' && f.tl.map(x => x.cls).join() === 'ev-sin,ev-corte,ev-res', JSON.stringify(f.tl));
  if (!oscuro || ancha) { await pg.click('#filas tr.det .fi-i'); await pg.waitForTimeout(80); await pg.$eval('#filas tr.det', e => e.scrollIntoView({ block: 'start' })); await foto(pg, o, `ficha_sin_fecha_${rol}_${ancho}${oscuro ? '_oscuro' : ''}`); }
  f = await ficha(pg, exp(2));
  control(`${et}: sin resolución en la planilla ni en el inventario: «Nada por ahora», sin botón`, f.sigue === 'Nada por ahora: todavía no hay resolución' && !f.botones.length && dato(f, 'Resolución').v === 'todavía no hay', f.sigue);
  control(`${et}: … y el Registro dice que no hay nada que inscribir, aunque el nombre figure (puede ser un homónimo); sin la inscripción en la línea de tiempo`,
    f.reg.est === 'Sin resolución' && f.reg.det === 'Nada que inscribir; el nombre figura en el Padrón (puede ser un homónimo). Fuente: planilla SIA.' && !f.reg.rojo && !f.tl.some(x => x.cls === 'ev-insc'), JSON.stringify(f.reg));
  f = await ficha(pg, exp(7));
  // El estado en la UEST es contexto, no exclusión (15/12/2026): el archivado se evalúa con su estimación, como cualquiera.
  control(`${et}: un archivado en la UEST: se evalúa igual («Elegible», estimado, con el ⓘ del criterio) y el renglón «Trámite en la UEST: archivado» con la planilla como fuente`,
    f.res === 'Elegible' && /\brc-e\b/.test(f.caja) && /\brc-estimado\b/.test(f.caja) && /solo la antigüedad de la posesión$/.test(f.i.texto) && dato(f, 'Trámite en la UEST').v === 'archivado'
    && dato(f, 'Trámite en la UEST').fuentes.join() === 'planilla SIA' && f.datos.map(x => x.dt).join() === 'Resolución,Trámite en la UEST,Inmueble,Cuenta,Matrícula,Parcela' && !/no se cuenta/.test(f.aclara),
    `${f.res} · ${f.caja} · ${f.i.texto} · ${JSON.stringify(dato(f, 'Trámite en la UEST'))}`);
  control(`${et}: … en el Registro, lo que dice el Padrón («No figura», nunca en rojo), y en la línea de tiempo, el corte`, f.reg.est === 'No figura' && !f.reg.rojo
    && f.tl.map(x => x.cls).join() === 'ev-pos ev-est,ev-corte,ev-tram,ev-res', JSON.stringify([f.reg, f.tl]));
  // Ninguna ficha dice "aplicable", "posesión acreditada" ni da lo estimado por firme.
  const textos = await pg.evaluate(() => document.getElementById('filas').textContent);
  control(`${et}: la ficha no dice «aplicable» ni «posesión acreditada»`, !/(?<!no )aplicable|posesión acreditada/i.test(textos));
  await buscar(pg, ''); await pg.waitForTimeout(400);

  // ── Dónde queda: en la lista, en el buscador y en el Excel; en el .kml no (va a Google: lo decide Balta) ──
  if (!oscuro) {
    const filasDonde = () => pg.evaluate(() => [...document.querySelectorAll('#filas tr.fila')].map(tr => ({ exp: tr.querySelector('td.exp .nro').textContent,
      donde: [...tr.querySelectorAll('.donde')].filter(e => e.offsetParent || e.getClientRects().length).map(e => e.textContent) })));
    await buscar(pg, 'belgrano'); await pg.waitForTimeout(450);
    let L = await filasDonde();
    control(`${et}: el buscador encuentra por la calle de la parcela, y la fila dice dónde queda en una línea chica`, L.length === 1 && L[0].exp === exp(4) && L[0].donde.join() === 'BELGRANO 450 · B° ALBERDI · Mz 75, Lote 3', JSON.stringify(L));
    await buscar(pg, 'san martin 123'); await pg.waitForTimeout(450);
    L = await filasDonde();
    control(`${et}: … también por el domicilio que trae la planilla, con la manzana y el lote de Catastro`, L.length === 1 && L[0].exp === exp(1) && L[0].donde.join() === 'SAN MARTIN 123 · Mz 12, Lote 5', JSON.stringify(L));
    await buscar(pg, ''); await pg.waitForTimeout(450);
    if (ancha) {
      const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#expCsv')]);
      // Una línea del CSV en sus campos (lo que lleva ; o comillas va entre comillas).
      const campos = l => { const o = []; let c = '', q = false; for (let k = 0; k < l.length; k++) { const ch = l[k];
        if (q) { if (ch === '"' && l[k + 1] === '"') { c += '"'; k++; } else if (ch === '"') q = false; else c += ch; } else if (ch === '"') q = true; else if (ch === ';') { o.push(c); c = ''; } else c += ch; }
        o.push(c); return o; };
      const csv = fs.readFileSync(await dl.path(), 'utf8').replace(/^\ufeff/, '').split('\r\n'), cab = campos(csv[0]), fila = n => campos(csv.find(l => l.includes(';' + exp(n) + ';')) || '');
      const col = t => cab.indexOf(t), de = n => ['Domicilio de la parcela', 'Barrio', 'Manzana', 'Lote'].map(t => fila(n)[col(t)]);
      control(`${et}: el Excel suma «Afectación», con su fuente (solo la que la resolución dice)`, col('Afectación') === col('Titulares registrales') + 1 && fila(5)[col('Afectación')] === 'Parcial (resolución)' && fila(4)[col('Afectación')] === '' && fila(1)[col('Afectación')] === '',
        `${fila(5)[col('Afectación')]} · ${fila(4)[col('Afectación')]}`);
      control(`${et}: el Excel trae Domicilio de la parcela, Barrio, Manzana y Lote, después de las localidades`, csv[0].includes('Localidad según la resolución o la planilla;Domicilio de la parcela;Barrio;Manzana;Lote;')
        && de(1).join('|') === 'SAN MARTIN 123||12|5' && de(4).join('|') === 'BELGRANO 450|ALBERDI|75|3' && de(2).join('|') === '|||', `${de(1).join('|')} · ${de(4).join('|')} · ${de(2).join('|')}`);
      await pg.evaluate(() => { location.hash = 'mapa'; }); await pg.waitForTimeout(1200);
      const [dk] = await Promise.all([pg.waitForEvent('download'), pg.click('#expKml')]);
      const kml = fs.readFileSync(await dk.path(), 'utf8');
      control(`${et}: el .kml dice la afectación, con su fuente, solo donde la resolución la dice`, (kml.match(/Afectación: parcial \(resolución\)/g) || []).length === 1 && !/Afectación: total/.test(kml), (kml.match(/[^\n]{0,40}Afectación[^\n<]{0,40}/) || [''])[0]);
      control(`${et}: el .kml no lleva el domicilio de la parcela ni la designación`, kml.includes(exp(1)) && !/SAN MARTIN|BELGRANO|ALBERDI|Lote 5|Mz 12/.test(kml), `${kml.length} caracteres`);
      await pg.evaluate(() => { location.hash = 'expedientes'; }); await pg.waitForTimeout(500);
      // El filtro «Afectación», en «Filtros» y en la dirección (afe=): parcial, solo la 5; con su etiqueta, que lo saca.
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(400);
      await pg.evaluate(() => { location.hash = '#expedientes?afe=PARCIAL'; }); await pg.waitForTimeout(700);
      const af = await pg.evaluate(() => ({ filas: [...document.querySelectorAll('#filas tr.fila')].map(f => f.textContent), et: [...document.querySelectorAll('#etiquetasF .etiqueta-f')].map(e => e.textContent.replace('×', '').trim()),
        grupo: !document.getElementById('grupoAfe').classList.contains('oculto'), hash: location.hash }));
      await pg.click('#etiquetasF [data-quitar="fAfe"]'); await pg.waitForTimeout(400);
      const sin = await pg.evaluate(() => ({ hash: location.hash, valor: document.getElementById('fAfe').value }));
      control(`${et}: el filtro «Afectación» (afe= en la dirección): parcial, solo la que la resolución dice parcial; la × lo saca`,
        af.grupo && af.filas.length === 1 && af.filas[0].includes(exp(5)) && af.et.includes('Afectación: parcial') && !/afe=/.test(sin.hash) && sin.valor === '', JSON.stringify({ n: af.filas.length, et: af.et, sin }));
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
      await buscar(pg, ''); await pg.waitForTimeout(450);
      await verEnMapa(pg, 'f1');
      await pg.evaluate(() => window.PierriMapaGrande.correr(0, 170)); await pg.waitForTimeout(300);
      const E2 = await pg.evaluate(() => ({ barra: document.querySelector('#mapa .mn-miga').classList.contains('tapa-globo'), visible: getComputedStyle(document.querySelector('#mapa .mn-miga')).visibility }));
      tapan = await tapanGlobo(pg);
      control(`${et}: con el mapa corrido, el globo sigue sin tapar: «‹ Toda la provincia» se esconde mientras lo pisaría`, E2.barra && E2.visible === 'hidden' && tapan && !tapan.length, `${JSON.stringify(E2)} · ${JSON.stringify(tapan)}`);
      await pg.evaluate(() => window.PierriMapaGrande.correr(0, -170)); await pg.waitForTimeout(300);
      await pg.click('#mapa .leaflet-popup-close-button'); await pg.waitForTimeout(300);
      const E3 = await pg.evaluate(() => ({ escondidos: document.querySelectorAll('#mapa .tapa-globo').length, barra: getComputedStyle(document.querySelector('#mapa .mn-miga')).visibility }));
      control(`${et}: al cerrar el globo, la barra vuelve`, E3.escondidos === 0 && E3.barra === 'visible', JSON.stringify(E3));
    }
    // Tres en la misma parcela: la misma tarjeta, en lista.
    await buscar(pg, ''); await pg.waitForTimeout(450);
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

/**
 * Con movimiento (lo común): la ficha entra de a poco (opacidad y 6 px) y se abre sin salto, y lo plegado abre y cierra
 * suave: a mitad de camino tiene un alto intermedio. Mide en el navegador, con los tiempos del CSS (.2 s y .26 s).
 */
async function movimiento(nav) {
  const pg = await abrir(nav, { rol: 'admin', D: datos(registros()), ancho: 1360, oscuro: false, movimiento: true });
  await buscar(pg, exp(4)); await pg.waitForTimeout(450);
  const M = await pg.evaluate(async () => {
    const espera = ms => new Promise(res => setTimeout(res, ms));
    document.querySelector('#filas tr.fila').click();
    const fi = document.querySelector('#filas tr.det .ficha'), cs = getComputedStyle(fi);
    const r = { anim: cs.animationName, dur: cs.animationDuration, interp: CSS.supports('interpolate-size', 'allow-keywords') };
    await espera(80); r.medio = fi.getBoundingClientRect().height;
    await espera(450); r.final = fi.getBoundingClientRect().height;
    const b = document.querySelector('#filas tr.det .fi-i'), c = document.getElementById(b.getAttribute('aria-controls'));
    b.click(); await espera(110); r.abreMedio = c.getBoundingClientRect().height;
    await espera(400); r.abierto = c.getBoundingClientRect().height; r.trans = getComputedStyle(c).transitionDuration;
    b.click(); await espera(110); r.cierraMedio = c.getBoundingClientRect().height; r.cierraVis = getComputedStyle(c).visibility;
    await espera(400); r.cerrado = c.getBoundingClientRect().height; r.cerradoVis = getComputedStyle(c).visibility;
    return r;
  });
  control('con movimiento: la ficha entra de a poco (opacidad y 6 px, .2 s)', M.anim === 'fichaEntra' && M.dur === '0.2s', JSON.stringify(M));
  control('con movimiento: la ficha se abre sin salto (a mitad de camino tiene un alto intermedio)', M.interp && M.medio > 0 && M.medio < M.final - 20, `${M.medio} de ${M.final}`);
  control('con movimiento: el ⓘ abre suave y cierra suave (.26 s), y cerrado no se ve', /^0\.26s/.test(M.trans) && M.abreMedio > 0 && M.abreMedio < M.abierto - 5 && M.cierraMedio > 0 && M.cierraMedio < M.abierto && M.cierraVis === 'visible'
    && M.cerrado === 0 && M.cerradoVis === 'hidden', JSON.stringify(M));
  control('con movimiento: sin errores de JavaScript', !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
  await pg.context().close();
}

/**
 * La ficha en el lugar (pedido de Balta: «cuando aprieto en uno que está más abajo no me baja la ventana», y después: «no
 * era que se abra sola; que la pantalla scrollee justo al lugar donde está»): abrir uno de la fila 40 lo abre debajo de su
 * fila, con la lista, los filtros y la paginación a la vista, y la página baja sola hasta que la franja del nombre queda a
 * 80 px o menos del borde de arriba (suave con movimiento; en el acto con «menos movimiento»); el foco, en el nombre. Una
 * sola abierta: abrir otra cierra la anterior, sin que la fila tocada salte, y baja a la nueva. Cerrarla («‹ Volver», el
 * atrás del navegador, «Cerrar», Esc) deja la fila a la vista, con el mismo orden, la misma página y los mismos filtros;
 * recargar con la ficha abierta deja la lista (la dirección no lleva el expediente). El nombre en la lista: 18 a 19 px, en
 * negrita y en el azul oscuro de la franja. Con el teclado, Enter en el número la abre. En el kit (sin disco) la ficha no
 * tiene pestañas. Deja las capturas de la lista y de las fichas (lo que se ve en la pantalla).
 */
async function fichaSola(nav, o, { rol, ancho, oscuro, conMovimiento }) {
  const et = `ficha en el lugar · ${ROL[rol]} ${ancho}${oscuro ? ' oscuro' : ''}${conMovimiento ? ' · con movimiento' : ''}`, movil = ancho < 700, suf = `${rol}_${ancho}_${oscuro ? 'oscuro' : 'claro'}`;
  // Los de siempre y uno que la resolución suspende (para la captura): no cambia los demás controles.
  const regs = registros().concat([leido(60, { d: { tipo_documento: 'RESOLUCION_SUSPENDE', posee_desde: null, posee_desde_precision: null, posesion_criterio: null, rogante_principal: 'SUÁREZ, MARTA (INVENTADA)' } }),
    leido(61, { d: { geo: { localidad: 'VILLA MARIA', dep_nombre: 'GENERAL SAN MARTIN' } } }),   // sin coordenadas: «no está en el mapa»
    // La fecha corregida a mano y la elegida de la IA: para los íconos de esas dos fuentes.
    leido(62, { d: { posee_desde: '1999-01-01', revision: { revisado: true, posee_desde: '1999-01-01', revisor: 'auxiliar de prueba', en: '2026-11-02T10:00:00Z' } } }),
    leido(63, { d: { posee_desde: '1998-01-01', revision: { revisado: true, posee_desde: '1998-01-01', vale: 'ia', en: '2026-11-02T10:00:00Z' } } })]);
  const pg = await abrir(nav, { rol, D: datos(regs), ancho, oscuro, movimiento: conMovimiento });
  // Lo que se ve: la ficha (dónde queda en la pantalla y de qué fila es), la lista, los filtros, la página, el foco.
  const estado = i => pg.evaluate(i => {
    const vis = e => !!(e && e.getClientRects().length && getComputedStyle(e).display !== 'none');
    const det = document.querySelector('#filas tr.det'), filas = [...document.querySelectorAll('#filas tr.fila')], fila = i != null ? document.querySelector(`#filas tr.fila[data-i="${i}"]`) : null;
    const fr = fila && fila.getBoundingClientRect();
    return { y: Math.round(scrollY), det: !!det, dets: document.querySelectorAll('#filas tr.det').length, exp: det ? det.querySelector('.fq-exp').textContent : '', detArriba: det ? Math.round(det.getBoundingClientRect().top) : null,
      deFila: det && det.previousElementSibling ? det.previousElementSibling.dataset.i : null, filaVista: fr ? fr.top >= 0 && fr.bottom <= innerHeight : null, filaArriba: fr ? Math.round(fr.top) : null,
      alFondo: Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 2,
      filasVis: filas.filter(vis).length, filtros: vis(document.querySelector('#v-expedientes .barra-f')), pag: vis(document.querySelector('#v-lista .pag')), orden: vis(document.getElementById('ordenPor')),
      foco: document.activeElement ? (document.activeElement.className || document.activeElement.tagName) + '|' + (document.activeElement.textContent || '').slice(0, 40) : '',
      hash: location.hash, pagInfo: document.getElementById('pagInfo').textContent, ordenV: document.getElementById('ordenPor').value, volver: (document.getElementById('btnVolver') || {}).title || '',
      tabs: det ? det.querySelectorAll('[role="tab"]').length : 0, corrido: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  }, i);
  const LISTO = conMovimiento ? 1000 : 250;   // la ficha entra y la página baja (.38 s, más lo que tarda en crecer)
  // El nombre resaltado en la lista: tamaño, peso y el azul oscuro de la franja (#0B3D6E claro, #A9D3F5 oscuro).
  const N = await pg.evaluate(() => { const n = document.querySelector('#filas tr.fila .fila-nombre'), c = getComputedStyle(n), tr = n.closest('tr').getBoundingClientRect();
    return { tam: parseFloat(c.fontSize), peso: Number(c.fontWeight), color: c.color, alto: Math.round(tr.height) }; });
  const azul = oscuro ? 'rgb(169, 211, 245)' : 'rgb(11, 61, 110)';
  control(`${et}: en la lista, el nombre resaltado: 18 a 19 px, en negrita y en ${oscuro ? '#A9D3F5' : '#0B3D6E'}, con aire entre filas`, N.tam >= 18 && N.tam <= 19 && N.peso >= 700 && N.color === azul && N.alto >= (movil ? 100 : 70), JSON.stringify(N));
  await foto(pg, o, `lista_nombres_${suf}`);
  // Orden distinto del de siempre: así se ve que queda igual.
  await pg.selectOption('#ordenPor', 'expediente:0'); await pg.waitForTimeout(300);
  // La fila 40: Playwright baja hasta ella (como la persona con la ruedita, que la deja por la mitad de la pantalla) y la toca.
  await pg.$eval('#filas tr.fila:nth-child(40)', e => e.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(150);
  const i40 = await pg.$eval('#filas tr.fila:nth-child(40)', e => e.dataset.i);
  const antes = await estado(i40), exp40 = await pg.$eval('#filas tr.fila:nth-child(40) .nro', e => e.textContent);
  await pg.click('#filas tr.fila:nth-child(40) .nro');
  // A mitad de camino: con movimiento la página va bajando (ni quieta ni ya llegó); con «menos movimiento», ya llegó.
  await pg.waitForTimeout(conMovimiento ? 110 : 60);
  const medio = await estado(i40);
  await pg.waitForTimeout(LISTO);
  let e = await estado(i40);
  control(`${et}: abrir uno de la fila 40 lo abre en el lugar, debajo de su fila, con la lista, los filtros y la paginación a la vista`, e.det && e.dets === 1 && e.deFila === i40 && e.exp === 'Expediente ' + exp40 && e.filasVis === 50 && e.filtros && e.pag && e.orden,
    `${JSON.stringify(e)}`);
  control(`${et}: … y la página baja sola hasta la ficha: la franja del nombre a ${e.detArriba} px del borde de arriba (0 a 80)`, antes.y > 300 && e.detArriba >= 0 && e.detArriba <= 80 && e.y > antes.y, `antes ${antes.y} → ${e.y}`);
  control(conMovimiento ? `${et}: baja suave (a los 110 ms va por la mitad del camino)` : `${et}: con «menos movimiento», en el acto (a los 60 ms ya llegó)`,
    conMovimiento ? medio.y > antes.y + 5 && medio.y < e.y - 5 : Math.abs(medio.y - e.y) <= 2, `${antes.y} → ${medio.y} → ${e.y}`);
  control(`${et}: el foco queda en el nombre de la ficha, y «‹ Volver» dice «Cerrar la ficha»`, /fi-nm/.test(e.foco) && e.volver === 'Cerrar la ficha', `${e.foco} · ${e.volver}`);
  control(`${et}: la dirección no lleva el expediente`, !e.hash.includes(exp40.split('/')[0]) && !/0535-/.test(e.hash), e.hash);
  control(`${et}: en el kit (sin el disco) la ficha no tiene pestañas`, e.tabs === 0, String(e.tabs));
  control(`${et}: con la ficha abierta no se corre de costado`, e.corrido <= 0, String(e.corrido));
  if (!oscuro) await foto(pg, o, `ficha_fila40_${suf}`);
  // Otra con esta abierta (la de 4 filas más abajo): la anterior se cierra sin que la fila tocada salte, y baja a la nueva.
  const i44 = await pg.$eval('#filas tr.fila:nth-child(45)', e => e.dataset.i);   // la fila 44 (la ficha abierta ocupa un renglón de la tabla)
  await pg.$eval(`#filas tr.fila[data-i="${i44}"]`, e => e.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(150);
  // Con movimiento, lo que hace el cierre se ve antes de que la página empiece a bajar (en el cuadro siguiente): la fila tocada
  // no se mueve. Con «menos movimiento» la página va derecho a la nueva, en el acto.
  const salto = await pg.evaluate(i => { const tr = document.querySelector(`#filas tr.fila[data-i="${i}"]`), a = tr.getBoundingClientRect().top; tr.querySelector('.nro').click(); return Math.round(tr.getBoundingClientRect().top - a); }, i44);
  await pg.waitForTimeout(LISTO);
  e = await estado(i44);
  control(`${et}: abrir otra con una abierta: queda una sola, ${conMovimiento ? `la fila tocada no salta (${salto} px) ` : ''}y la página baja a la nueva`, e.dets === 1 && e.deFila === i44 && (!conMovimiento || Math.abs(salto) <= 2) && e.detArriba >= 0 && e.detArriba <= 80, `${salto} · ${JSON.stringify(e)}`);
  await pg.click(`#filas tr.fila[data-i="${i44}"] .nro`); await pg.waitForTimeout(LISTO);   // tocar de nuevo la fila la cierra
  e = await estado(i44);
  control(`${et}: tocar de nuevo la fila la cierra y la fila queda a la vista`, !e.det && e.filaVista, JSON.stringify(e));
  // «‹ Volver» (arriba de todo: Playwright sube hasta él): la ficha se cierra y la página baja hasta su fila.
  await pg.click('#filas tr.fila:nth-child(40) .nro'); await pg.waitForTimeout(LISTO);
  await pg.click('#btnVolver'); await pg.waitForTimeout(LISTO);
  e = await estado(i40);
  control(`${et}: «‹ Volver» cierra la ficha y deja la fila 40 a la vista, con el mismo orden, la misma página y la misma dirección`, !e.det && e.filaVista && e.ordenV === antes.ordenV && e.pagInfo === antes.pagInfo && e.filasVis === 50 && e.filtros && e.hash === antes.hash,
    `${antes.y} → ${e.y} · fila a ${e.filaArriba} · ${e.ordenV} · ${e.pagInfo} · ${e.hash}`);
  control(`${et}: … y el foco en el número del expediente que se miraba`, e.foco.startsWith('nro|' + exp40), e.foco);
  // El «atrás» del navegador, «Cerrar» y Esc, leyendo la ficha más abajo: la fila vuelve a la vista.
  for (const [como, hacer] of [['el «atrás» del navegador', () => pg.goBack()], ['«Cerrar»', () => pg.click('#filas tr.det .fi-cerrar')], ['Esc', () => pg.keyboard.press('Escape')]]) {
    await pg.click('#filas tr.fila:nth-child(40) .nro'); await pg.waitForTimeout(LISTO);
    await pg.mouse.wheel(0, 500); await pg.waitForTimeout(300);
    const lejos = await estado(i40);
    await hacer(); await pg.waitForTimeout(LISTO);
    e = await estado(i40);
    control(`${et}: leyendo la ficha más abajo, ${como} la cierra y la fila queda a la vista (sin saltar al principio)`, !e.det && e.filaVista && e.y > 300 && !lejos.filaVista, `fila a ${lejos.filaArriba} → ${e.filaArriba} · y ${e.y}`);
  }
  // La página 2 y un filtro (Resultado: Elegibles): la última fila de la página baja lo más que se puede.
  await pg.click('#v-expedientes .chips-res [data-f="ELEGIBLE"]'); await pg.waitForTimeout(300);
  const nPag = await pg.$$eval('#pagNums .pag-n[data-p]', b => b.length);
  if (nPag > 3) { await pg.click('#pagNums .pag-n[data-p="1"]'); await pg.waitForTimeout(300); }
  await pg.$eval('#filas tr.fila:last-child', x => x.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(150);
  const iU = await pg.$eval('#filas tr.fila:last-child', x => x.dataset.i), antes2 = await estado(iU);
  await pg.click('#filas tr.fila:last-child .nro'); await pg.waitForTimeout(LISTO);
  e = await estado(iU);
  control(`${et}: con un filtro puesto, la última fila de la página también abre en el lugar y la página baja hasta la ficha (o hasta el final)`, e.det && e.deFila === iU && e.filasVis > 1 && e.detArriba >= 0 && (e.detArriba <= 80 || e.alFondo), JSON.stringify(e));
  await pg.click('#btnVolver'); await pg.waitForTimeout(LISTO);
  e = await estado(iU);
  control(`${et}: … y «‹ Volver» deja el filtro, la página y la fila a la vista`, !e.det && e.filaVista && e.pagInfo === antes2.pagInfo && /res=ELEGIBLE/.test(e.hash) && e.hash === antes2.hash, `${e.filaArriba} · ${e.pagInfo} · ${e.hash}`);
  // Recargar con la ficha abierta: vuelve la lista (con los filtros de la dirección), sin ficha.
  await pg.click('#filas tr.fila:nth-child(1) .nro'); await pg.waitForTimeout(LISTO);
  await pg.reload(); await pg.waitForFunction(() => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo'), null, { timeout: 60000 }); await pg.waitForTimeout(400);
  e = await estado();
  control(`${et}: recargar con la ficha abierta vuelve a la lista, con los filtros de la dirección`, !e.det && e.filasVis > 0 && /res=ELEGIBLE/.test(e.hash), JSON.stringify(e));
  // Con el teclado: Tab hasta el número y Enter abre la ficha, con el foco en el nombre.
  await pg.click('#v-expedientes .chips-res [data-f="TODOS"]'); await pg.waitForTimeout(300);
  await pg.focus('#filas tr.fila:nth-child(3) .nro'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(LISTO);
  e = await estado();
  control(`${et}: con el teclado, Enter en el número abre la ficha en el lugar, con el foco en el nombre`, e.det && /fi-nm/.test(e.foco) && e.filasVis > 1, e.foco);
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(LISTO);
  // «no está en el mapa», en su fila: abre la ficha (como un paso) y «‹ Volver» la cierra.
  await aLaLista(pg); await pg.fill('#buscar', exp(61)); await pg.waitForTimeout(450);
  await pg.click('#filas tr.fila .ver-mapa.sin-ubicar'); await pg.waitForTimeout(LISTO);
  e = await estado();
  const ok61 = e.det && e.exp === 'Expediente ' + exp(61) && e.filasVis === 1 && e.volver === 'Cerrar la ficha';
  await pg.click('#btnVolver'); await pg.waitForTimeout(LISTO);
  const e61 = await estado();
  control(`${et}: «no está en el mapa» abre la ficha en el lugar, y «‹ Volver» la cierra`, ok61 && !e61.det && e61.filasVis === 1, `${JSON.stringify(e)} · ${e61.det} ${e61.filasVis}`);
  // ── Los íconos ──
  // El Registro en la lista: cada estado con su ícono y su palabra («Registro: …»), nunca en rojo.
  await aLaLista(pg); await pg.fill('#buscar', ''); await pg.waitForTimeout(400);
  await pg.selectOption('#ordenPor', 'expediente:1'); await pg.waitForTimeout(300);
  const IC = await pg.evaluate(() => {
    const uso = e => { const u = e && e.querySelector('svg use'); return u ? u.getAttribute('href').replace('#ic-', '') : ''; };
    const reg = [...document.querySelectorAll('#filas .fila-reg')].map(e => ({ t: e.textContent.trim(), i: uso(e), oculto: (e.querySelector('svg') || {}).getAttribute ? e.querySelector('svg').getAttribute('aria-hidden') : '' }));
    const sprite = [...document.querySelectorAll('svg symbol[id^="ic-"]')].length;
    const usos = [...document.querySelectorAll('use')].map(u => u.getAttribute('href')).filter(h => !document.querySelector(h)).slice(0, 5);
    return { reg, sprite, rotos: usos };
  });
  const REG_ICO = { inscripta: 'inscripta', provisoria: 'provisoria', ambigua: 'ambigua', 'no figura': 'nofigura', observada: 'ambigua' };
  const regOk = IC.reg.length >= 3 && IC.reg.every(x => { const m = x.t.match(/^Registro: (.+)$/); return m && REG_ICO[m[1]] === x.i && x.oculto === 'true'; }) && new Set(IC.reg.map(x => x.i)).size >= 3;
  control(`${et}: en la lista, cada estado del Registro con su ícono y su palabra («Registro: …»)`, regOk, JSON.stringify([...new Map(IC.reg.map(x => [x.t, x])).values()]));
  control(`${et}: el sprite tiene los 51 íconos (los 49 de las maquetas: 30 de la ficha, 9 del Resumen y 10 de Requisitos, con el de la afectación; el del emplazado sin respuesta y el del iniciador) y ningún ícono apunta a uno que no está`, IC.sprite === 51 && !IC.rotos.length, `${IC.sprite} · ${IC.rotos.join(', ')}`);
  // Las fuentes en la ficha: cada una con su ícono, que con el mouse o el teclado despliega «Fuente: …».
  const FUENTE_ICO = t => /^planilla/i.test(t) ? 'planilla' : /^resoluci/i.test(t) ? 'resol' : /^catastro/i.test(t) ? 'catastro' : /^padr/i.test(t) ? 'padron' : /^inventario/i.test(t) ? 'inventario' : /^a mano/i.test(t) ? 'mano' : /^IA\b/.test(t) ? 'ia' : '?';
  const vistas = new Set(), malas = [];
  for (const n of [1, 5, 62, 63]) {
    await aLaLista(pg); await pg.fill('#buscar', exp(n)); await pg.waitForTimeout(450);
    await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(300);
    const F = await pg.evaluate(() => [...document.querySelectorAll('#filas tr.det .df-ic')].map(b => { const c = document.getElementById(b.getAttribute('aria-controls'));
      return { aria: b.getAttribute('aria-label'), title: b.title, ics: [...b.querySelectorAll('use')].map(u => u.getAttribute('href').replace('#ic-', '')), fuentes: c ? [...c.querySelectorAll('.de-fuente')].map(x => x.textContent) : [] }; }));
    for (const x of F) { x.fuentes.forEach(f => vistas.add(FUENTE_ICO(f)));
      const esp = [...new Set(x.fuentes.map(FUENTE_ICO))];
      if (!/^Fuente: /.test(x.aria) || x.aria !== x.title || JSON.stringify(x.ics) !== JSON.stringify(esp)) malas.push(x); }
  }
  control(`${et}: cada fuente tiene su ícono (planilla, resolución, Catastro, Padrón, inventario, a mano, IA), con «Fuente: …» en el cartel y para el lector`, !malas.length && ['planilla', 'resol', 'catastro', 'padron', 'inventario', 'mano', 'ia'].every(k => vistas.has(k)),
    `${[...vistas].join(', ')} · ${JSON.stringify(malas.slice(0, 2))}`);
  // Tocar el ícono (o Enter sobre él) despliega la fuente, y el dato dice que está abierta.
  await pg.focus('#filas tr.det dl.ficha-datos .df-ic'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(120);
  const K = await pg.$eval('#filas tr.det dl.ficha-datos .df-ic', b => { const c = document.getElementById(b.getAttribute('aria-controls')), v = document.querySelector(`#filas tr.det button.df[aria-controls="${c.id}"]`);
    return { ic: b.getAttribute('aria-expanded'), dato: v && v.getAttribute('aria-expanded'), ve: c.getBoundingClientRect().height > 0 && getComputedStyle(c).visibility !== 'hidden', t: c.textContent.trim() }; });
  control(`${et}: con el teclado, el ícono de la fuente despliega «Fuente: …» (y el dato también dice que está abierta)`, K.ic === 'true' && K.dato === 'true' && K.ve && /^Fuente: /.test(K.t), JSON.stringify(K));
  // La línea de tiempo con un ícono por evento, y la leyenda que se despliega con el «?».
  const L2 = await pg.evaluate(() => ({ ev: [...document.querySelectorAll('#filas tr.det .fi-tl .ev')].map(li => [li.classList[1], (li.querySelector('.ev-ic use') || { getAttribute: () => '' }).getAttribute('href')]),
    ley: (b => b && { aria: b.getAttribute('aria-label'), id: b.getAttribute('aria-controls') })(document.querySelector('#filas tr.det .fi-ley-b')) }));
  await pg.click('#filas tr.det .fi-ley-b'); await pg.waitForTimeout(150);
  const L3 = await pg.$eval('#filas tr.det .fi-ley', e => ({ grupos: [...e.querySelectorAll('h4')].map(h => h.textContent), ve: e.getBoundingClientRect().height > 0, iconos: e.querySelectorAll('svg').length }));
  const EV = { 'ev-pos': '#ic-casa', 'ev-tram': '#ic-tramite', 'ev-corte': '#ic-corte', 'ev-res': '#ic-resol', 'ev-insc': '#ic-padron', 'ev-sin': '#ic-casa' };
  control(`${et}: la línea de tiempo lleva un ícono por evento (casa, carpeta, bandera, resolución, Padrón)`, L2.ev.length >= 2 && L2.ev.every(([c, h]) => EV[c] === h), JSON.stringify(L2.ev));
  control(`${et}: el «?» de la ficha despliega la leyenda de los íconos, en cuatro grupos (el próximo paso ya no está en la lista; los requisitos, solo el administrador en la web)`, L2.ley && L2.ley.aria === 'Qué quiere decir cada ícono' && L3.ve && L3.grupos.join('|') === 'De dónde sale el dato|Qué hay en el expediente|Registro|En la UEST (contexto)' && L3.iconos >= 20, JSON.stringify(L3));
  await foto(pg, o, `ficha_leyenda_${suf}`);
  // Las capturas: estimado, leído y suspendido, cada uno solo.
  if (o.capturas) for (const [n, k] of [[1, 'estimado'], [4, 'leido'], [60, 'suspendido']]) {
    await aLaLista(pg); await pg.fill('#buscar', exp(n)); await pg.waitForTimeout(450);
    await pg.click('#filas tr.fila >> nth=0'); await pg.waitForTimeout(350);
    await foto(pg, o, `ficha_${k}_${suf}`);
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
    if (!o.sola) {
      for (const rol of ['admin', 'veedor']) for (const [ancho, oscuro] of [[1360, false], [1360, true], [390, false], [390, true]]) {
        if (rol === 'veedor' && (ancho === 390 && oscuro)) continue;
        await recorrido(nav, o, { rol, ancho, oscuro });
      }
      await movimiento(nav);
    }
    for (const [ancho, oscuro] of [[1360, false], [1360, true], [390, false], [390, true]]) await fichaSola(nav, o, { rol: 'admin', ancho, oscuro, conMovimiento: !oscuro });
    await fichaSola(nav, o, { rol: 'veedor', ancho: 390, oscuro: false });
  } catch (e) { control('la prueba terminó sin un error inesperado', false, e.stack); }
  finally { await nav.close(); }
  const mal = resultados.filter(r => !r.ok);
  console.log(mal.length ? `${mal.length} de ${resultados.length} controles fallaron` : `los ${resultados.length} controles dieron bien`);
  process.exit(mal.length ? 1 : 0);
})();
