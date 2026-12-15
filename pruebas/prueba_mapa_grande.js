#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba del mapa grande en el navegador
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_mapa_grande.js — prueba en Chromium el mapa grande del Tablero (la vista #mapa, «Mapa» en el menú),
 * que se porta como el mapa del Resumen. El Tablero se sirve como el kit, con /api falso y datos inventados (como
 * pruebas/prueba_resumen.js): ningún expediente, nombre ni número es de nadie, y nada sale de la computadora.
 *
 * Qué controla, con Administración y Consulta, en claro y oscuro, a 1360 y 390 px:
 *   - al entrar, la provincia con los 26 departamentos pintados según un recuento hecho acá (con «Todos», los evaluables;
 *     con «Elegibles», los elegibles; con «No elegibles», esos), con la misma escala del Resumen (quintiles redondeados),
 *     la leyenda que lo dice, y ningún punto; el fondo que viene puesto es el gris;
 *   - tocar un departamento vuela hasta él y pone sus expedientes con los filtros puestos: un punto por cada uno con la
 *     parcela, y una burbuja por localidad para los que no la tienen, con «exp.» adentro y la composición en el cartel;
 *     «‹ Toda la provincia» y el «atrás» vuelven a la provincia (sin dejar un «atrás» muerto); acercarse lo suficiente
 *     también lo abre;
 *   - se conserva lo de antes: la línea de arriba con las cifras, «Por lugar» (tocar un departamento lo abre), el .kml con
 *     cuántos baja, la pantalla completa, el globo de un punto y su ficha, y «Ver en el mapa» desde la lista;
 *   - «Bajar en Excel lo que se ve (N)», en el pie del mapa: N coincide con un recuento hecho acá de los que caen en el
 *     recuadro (en la provincia, por la parcela o el punto de la localidad; con un departamento abierto, sus puntos y las
 *     burbujas en pantalla o con su localidad adentro), cambia al acercar y al correr el mapa, con 0 se apaga; el .csv trae
 *     exactamente esos expedientes, en el orden de la lista (el de «Bajar en Excel»), con el nombre que dice el
 *     departamento abierto, y nunca los que no tienen coordenadas (el cartel del botón dice cuántos quedan afuera);
 *   - con 50.000 expedientes inventados (30.000 con parcela, 15.000 en Capital): entrar al mapa no traba la página y
 *     Capital se abre en menos de 1 s;
 *   - sin errores de JavaScript y sin correrse de costado.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_mapa_grande.js
 *   además: --capturas <carpeta>   deja ahí las capturas
 *           --ver                  muestra el navegador mientras corre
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
const LUGARES = [['CORDOBA', 'CAPITAL', -31.42, -64.19], ['RIO CUARTO', 'RIO CUARTO', -33.13, -64.35], ['VILLA MARIA', 'GRAL SAN MARTIN', -32.41, -63.24],
  ['ARROYITO', 'SAN JUSTO', -31.42, -63.05], ['VILLA CARLOS PAZ', 'PUNILLA', -31.42, -64.5], ['JESUS MARIA', 'COLON', -30.98, -64.09],
  ['BELL VILLE', 'UNION', -32.63, -62.69], ['DEAN FUNES', 'ISCHILIN', -30.42, -64.35], ['RIO TERCERO', 'TERCERO ARRIBA', -32.17, -64.11], ['CRUZ DEL EJE', 'CRUZ DEL EJE', -30.72, -64.8]];
const POSEE = { ELEGIBLE: '1995-01-01', NO_ELEGIBLE: '2012-01-01', SIN_DATO: null };
function registro(i, estado, geo, o) {
  o = o || {};
  const d = { expediente: `EXP-INVENTADO-${String(i + 1).padStart(6, '0')}`, tipo_documento: o.planilla ? 'PLANILLA_UEST' : 'RESOLUCION_INSCRIPCION', resolucion_numero: String(100 + i), resolucion_anio: 2021,
    posee_desde: POSEE[estado], posee_desde_precision: 'anio', elegibilidad: { estado, borde: false, fechaLimite: '2006-01-01' }, geo, senales: [], motivos_revision: [] };
  if (o.cerrado) d.tramite_cerrado = o.cerrado;
  if (o.controlado) d.revision = { revisado: true, revisor: 'prueba' };
  return { hash: 'mg' + String(i).padStart(6, '0'), fuente: o.planilla ? 'planilla' : 'texto', archivo: o.planilla ? undefined : `inventado_${i}.pdf`, cargado_en: '2026-11-01T10:00:00Z', derivado: d };
}
/** n expedientes por la provincia: con parcela (alrededor de su localidad), solo con la localidad, y sin coordenadas. */
function registrosInventados(n, semilla) {
  let s = semilla || 5; const az = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const L = [];
  for (let i = 0; i < n; i++) {
    const [localidad, dep_nombre, lat, lon] = LUGARES[Math.floor(Math.pow(az(), 1.4) * LUGARES.length)];
    const x = az(), estado = x < 0.55 ? 'ELEGIBLE' : x < 0.8 ? 'NO_ELEGIBLE' : 'SIN_DATO';
    const y = az(), geo = { localidad, dep_nombre };
    if (y < 0.3) Object.assign(geo, { lat, lon, ubicacion_aproximada: 'localidad' });
    else if (y < 0.9) Object.assign(geo, { lat: lat + (az() - 0.5) * 0.08, lon: lon + (az() - 0.5) * 0.08 });
    const z = az();
    L.push(registro(i, estado, geo, { planilla: z < 0.4, cerrado: z < 0.04 ? 'ANULADO' : null, controlado: z > 0.93 }));
  }
  return L;
}
const datos = regs => ({ registros: regs, resumen: { padron: { archivo: 'padron_inventado.xls', filas: 20 } }, config: { regla: 'CORTE_FIJO', fechaCorte: '2006-01-01', margenBordeMeses: 12, fijado: '2026-11-01' } });
/** 50.000: 15.000 en Capital (la mitad con la parcela) y el resto por la provincia, 30.000 con parcela en total. */
function registros50mil() {
  let s = 9; const az = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const L = [], RES = ['ELEGIBLE', 'ELEGIBLE', 'NO_ELEGIBLE', 'SIN_DATO'];
  for (let i = 0; i < 15000; i++) {
    const geo = { localidad: 'CORDOBA', dep_nombre: 'CAPITAL' };
    if (i % 2) Object.assign(geo, { lat: -31.42, lon: -64.19, ubicacion_aproximada: 'localidad' });
    else Object.assign(geo, { lat: -31.416 + (az() - 0.5) * 0.19, lon: -64.184 + (az() - 0.5) * 0.22 });
    L.push(registro(i, RES[i % 4], geo, { planilla: i % 10 < 7 }));
  }
  // El resto: 22.500 con parcela y 12.500 solo con la localidad o sin coordenadas.
  for (let i = 15000; i < 50000; i++) {
    const [localidad, dep_nombre, lat, lon] = LUGARES[1 + Math.floor(az() * (LUGARES.length - 1))], geo = { localidad, dep_nombre };
    if (i < 37500) Object.assign(geo, { lat: lat + (az() - 0.5) * 0.08, lon: lon + (az() - 0.5) * 0.08 });
    else if (i < 45000) Object.assign(geo, { lat, lon, ubicacion_aproximada: 'localidad' });
    L.push(registro(i, RES[i % 4], geo, { planilla: i % 10 < 7 }));
  }
  return L;
}
const PERM = { admin: { ver: true, revisar: true, cargar: true, administrar: true }, veedor: { ver: true, revisar: false, cargar: false, administrar: false } };
const ROL = { admin: 'Administración', veedor: 'Consulta' };
const TESELA = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#ECEBE6"/></svg>';

// ───────────────────────────── El navegador ─────────────────────────────
/** El contraste entre dos colores rgb(…) de getComputedStyle. */
function contrasteRGB(a, b) {
  const lum = c => { const [r, g, bb] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * bb; };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05);
}
async function abrir(nav, { rol, D, ancho, oscuro, quieto }) {
  const movil = ancho < 700;
  const ctx = await nav.newContext(Object.assign({ viewport: { width: ancho, height: movil ? 800 : 950 }, colorScheme: oscuro ? 'dark' : 'light', reducedMotion: quieto ? 'reduce' : 'no-preference' }, movil ? { hasTouch: true, isMobile: true } : {}));
  const pg = await ctx.newPage(); pg.errores = []; pg.teselas = new Set();
  pg.on('pageerror', e => pg.errores.push(e.message));
  pg.on('dialog', d => d.dismiss());
  await ctx.route(/^https?:\/\//, r => r.abort());
  await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.js/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(LEAF, 'leaflet.js'), 'utf8') }));
  await ctx.route(/cdnjs\.cloudflare\.com\/.*leaflet.*\.css/, r => r.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(LEAF, 'leaflet.css')) }));
  // El fondo lo contesta la prueba, y anota cuál se pidió (el gris, el de colores o el satélite).
  await ctx.route(/^https:\/\/(wms\.ign\.gob\.ar|server\.arcgisonline\.com|idecor-ws\.mapascordoba\.gob\.ar)\//, r => { const u = r.request().url(); pg.teselas.add(/mapabase_gris/.test(u) ? 'gris' : /capabaseargenmap/.test(u) ? 'colores' : /arcgis/.test(u) ? 'satelite' : 'otra');
    return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: TESELA }); });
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
  await pg.goto(BASE + '#resumen');
  await pg.waitForFunction(() => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo'), null, { timeout: 60000 });
  await pg.waitForTimeout(300);
  return pg;
}
async function listo(pg, ms) {
  await pg.waitForFunction(() => window.PierriMapaGrande && window.PierriMapaGrande.listo(), null, { timeout: ms || 10000, polling: 50 }).catch(() => {});
  await pg.waitForTimeout(120);
}
const estado = pg => pg.evaluate(() => window.PierriMapaGrande.estado());
async function alMapa(pg) { await pg.click('nav a.item[data-vista="mapa"]'); await pg.waitForTimeout(250); await listo(pg); }
async function tocarLugar(pg, lat, lon) {
  // El lugar, a la mitad de la pantalla (si no, en el teléfono puede quedar debajo de las pestañas).
  const p = await pg.evaluate(([a, o]) => { const m = document.getElementById('mapa'), q = window.PierriMapaGrande.aPantalla(a, o);
    let c = m.getBoundingClientRect(); window.scrollBy(0, c.top + q[1] - innerHeight / 2); c = m.getBoundingClientRect(); return [c.left + q[0], c.top + q[1]]; }, [lat, lon]);
  await pg.mouse.click(p[0], p[1]);
}
async function foto(pg, o, nombre) { if (o.capturas) { await pg.waitForTimeout(150); await pg.screenshot({ path: path.join(o.capturas, nombre + '.png') }); } }
/** El nombre de un departamento, comparable (como claveDep del Tablero). */
const claveNom = n => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\./g, '').replace(/\s+/g, ' ').trim().replace(/^GRAL /, 'GENERAL ').replace(/^PTE /, 'PRESIDENTE ');
/** Los cortes de la escala, como los del Resumen (pruebas/prueba_resumen.js): quintiles redondeados, sin repetir, sin clases vacías. */
function lindo(x) { if (x < 10) return Math.max(1, Math.round(x)); const p = 10 ** (Math.floor(Math.log10(x)) - 1), m = x / p, k = m >= 20 ? 5 : 1; return Math.round(m / k) * k * p; }
function cortesEsperados(valores) {
  const v = valores.filter(x => x > 0).sort((a, b) => a - b); if (!v.length) return [];
  const q = p => { const i = (v.length - 1) * p, a = Math.floor(i), b = Math.ceil(i); return v[a] + (v[b] - v[a]) * (i - a); }, out = [];
  for (const p of [0.2, 0.4, 0.6, 0.8]) { const c = lindo(q(p)); const piso = out.length ? out[out.length - 1] : 0;
    if (c < v[v.length - 1] && c > piso && v.filter(x => x > piso && x <= c).length) out.push(c); }
  return out;
}
const claseEsperada = (e, cortes) => { let i = 0; while (i < cortes.length && e > cortes[i]) i++; return i + 1; };
/** Por departamento, contado acá con clasificar: lo que se cuenta con este filtro de Resultado, y los que tienen parcela o solo la localidad. */
function recuento(pg, D, filtro) {
  return pg.evaluate(([D, filtro]) => {
    const P = window.PierriCore, deps = {};
    const clave = n => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\./g, '').replace(/\s+/g, ' ').trim().replace(/^GRAL /, 'GENERAL ').replace(/^PTE /, 'PRESIDENTE ');
    for (const r of D.registros) {
      const d = r.derivado, c = P.clasificar(d), g = c === 'NO_APLICA' ? 'NO_APLICA' : /^ELEGIBLE/.test(c) ? 'ELEGIBLE' : /^NO_ELEGIBLE/.test(c) ? 'NO_ELEGIBLE' : 'SIN_DATO';
      if (filtro && g !== filtro) continue;
      const geo = d.geo || {}; if (!geo.dep_nombre) continue;
      const k = clave(geo.dep_nombre), x = deps[k] || (deps[k] = { c: 0, n: 0, parcela: [], aprox: 0 });
      x.n++; if (g !== 'NO_APLICA') x.c++;
      if (geo.lat != null && geo.lon != null) { if (geo.ubicacion_aproximada) x.aprox++; else x.parcela.push([r.hash, Number(geo.lat), Number(geo.lon)]); }
    }
    return deps;
  }, [D, filtro]);
}
/** De los que tienen parcela en un departamento, los que caen adentro de su contorno (los que caen afuera no se dibujan: se cuentan aparte). */
function adentro(pg, lista, clave) { return pg.evaluate(([l, k]) => l.filter(([, la, lo]) => window.PierriMapaGrande.depEn(la, lo) === k).map(x => x[0]), [lista, clave]); }
function malClases(E, deps) {
  const vals = E.deps.map(d => (deps[claveNom(d.nombre)] || deps[d.clave] || {}).c || 0), cortes = cortesEsperados(vals);
  const mal = E.deps.filter((d, i) => { const c = vals[i], cl = c ? claseEsperada(c, cortes) : 0; return d.c !== c || d.clase !== cl; });
  return { mal, cortes, ok: JSON.stringify(cortes) === JSON.stringify(E.cortes) };
}

// ───────────────────────────── Los recorridos ─────────────────────────────
async function recorrido(nav, o, { rol, ancho, oscuro }) {
  const et = `${ROL[rol]} ${ancho}${oscuro ? ' oscuro' : ' claro'}`;
  const D = datos(registrosInventados(900));
  const pg = await abrir(nav, { rol, D, ancho, oscuro });
  // 1. Al entrar: la provincia, sin puntos, con el fondo gris y los departamentos según los evaluables.
  await alMapa(pg);
  let E = await estado(pg), dep = await recuento(pg, D, null);
  let c = malClases(E, dep);
  control(`${et}: al entrar, la provincia sin puntos (ningún departamento abierto)`, !E.dep && E.puntos.length === 0 && E.burbujas.length === 0 && E.leyendaProv, `dep ${E.dep} · ${E.puntos.length} puntos`);
  control(`${et}: los 26 departamentos pintados según los evaluables de cada uno, con la escala del Resumen`, E.deps.length === 26 && !c.mal.length && c.ok && E.deps.every(d => d.cls.startsWith(`rs-pd rs-d${d.tono}`)),
    c.mal.length ? JSON.stringify(c.mal[0]) : `cortes ${E.cortes.join(', ')}`);
  control(`${et}: la leyenda dice qué se cuenta y tiene una muestra por clase`, /^Expedientes evaluables por dpto\.:/.test(E.leyenda) && (await pg.$$eval('#leyendaDep [data-clase]', x => x.filter(e => e.dataset.clase !== '0').length)) === E.cortes.length + 1, E.leyenda);
  control(`${et}: el fondo que viene puesto es el gris (no el de colores)`, E.base.find(b => b.si).nombre === 'Gris' && pg.teselas.has('gris') && !pg.teselas.has('colores'), [...pg.teselas].join(', '));
  const sub = await pg.textContent('#subMapa'), kml = (await pg.textContent('#expKml')).trim();
  const nMapa = Object.values(dep).reduce((a, x) => a + x.parcela.length, 0) + D.registros.filter(r => r.derivado.geo && r.derivado.geo.lat != null && !r.derivado.geo.ubicacion_aproximada && !r.derivado.geo.dep_nombre).length;
  // Hay anulados (el 4 %): el estado en la UEST es contexto y no saca a nadie, así que la línea no dice «no se cuentan».
  control(`${et}: la línea de arriba con las cifras (los anulados adentro, sin «no se cuentan») y el .kml con cuántos baja`, /^[\d.]+ expedientes \([\d.]+ estimados con la planilla\) · [\d.]+ en el mapa · [\d.]+ sin parcela, cuentan en «Por lugar»$/.test(sub) && D.registros.some(r => r.derivado.tramite_cerrado) && kml === `Bajar para Google Maps (${nMapa.toLocaleString('es-AR')})` && sub.includes(`${nMapa.toLocaleString('es-AR')} en el mapa`), `${sub} · ${kml}`);
  await foto(pg, o, `${et}_provincia`);
  // 1b. El interruptor Lista | Mapa: dos pestañas grandes (alto ≥ 44 px, íconos de 20 px y la palabra), la elegida llena
  // del azul de la marca con letra blanca; con las flechas se pasa a la otra; en el teléfono, a todo el ancho.
  const inter = () => pg.evaluate(() => { const g = document.querySelector('#v-expedientes .interruptor');
    return { rol: g.getAttribute('role'), ancho: g.getBoundingClientRect().width, cab: document.querySelector('#v-expedientes .cab').getBoundingClientRect().width, foco: document.activeElement && document.activeElement.id,
      hash: location.hash.split('?')[0], lista: !document.getElementById('v-lista').classList.contains('oculto'), mapa: !document.getElementById('v-mapa').classList.contains('oculto'),
      tabs: [...g.querySelectorAll('a')].map(a => { const r = a.getBoundingClientRect(), cs = getComputedStyle(a), i = a.querySelector('svg').getBoundingClientRect();
        return { t: a.textContent.trim(), rol: a.getAttribute('role'), sel: a.getAttribute('aria-selected'), tab: a.tabIndex, h: r.height, w: r.width, top: r.top, ico: Math.round(i.width), fondo: cs.backgroundColor, letra: cs.color, borde: cs.borderTopWidth }; }) }; });
  let I = await inter();
  const [tL, tM] = I.tabs;
  control(`${et}: el interruptor son dos pestañas (tablist), Lista y Mapa, de 44 px o más de alto, con íconos de 20 px`, I.rol === 'tablist' && I.tabs.length === 2 && tL.t === 'Lista' && tM.t === 'Mapa' && I.tabs.every(t => t.rol === 'tab' && t.h >= 44 && t.ico === 20), JSON.stringify(I.tabs.map(t => [t.t, t.h, t.ico])));
  control(`${et}: en el mapa, «Mapa» elegida (llena, letra blanca, en el orden del Tab) y «Lista» clara con borde`, tM.sel === 'true' && tM.tab === 0 && tL.sel === 'false' && tL.tab === -1 && tM.letra === 'rgb(255, 255, 255)' && contrasteRGB(tM.fondo, tM.letra) >= 4.5 && tL.fondo !== tM.fondo && parseFloat(tL.borde) >= 1, JSON.stringify([tL, tM]));
  if (ancho < 700) control(`${et}: en el teléfono, el interruptor va a todo el ancho`, I.ancho >= I.cab - 2 && Math.abs(tL.top - tM.top) < 1, `${I.ancho} de ${I.cab}`);
  await pg.focus('#tabMapa'); await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(350);
  I = await inter();
  control(`${et}: con la flecha a la izquierda se pasa a la Lista y el foco queda en «Lista»`, I.hash === '#expedientes' && I.lista && !I.mapa && I.foco === 'tabLista' && I.tabs[0].sel === 'true' && I.tabs[1].sel === 'false', JSON.stringify(I).slice(0, 200));
  await pg.keyboard.press('ArrowRight'); await listo(pg);
  I = await inter();
  control(`${et}: con la flecha a la derecha se vuelve al Mapa y el foco queda en «Mapa»`, I.hash === '#mapa' && I.mapa && !I.lista && I.foco === 'tabMapa' && I.tabs[1].sel === 'true', JSON.stringify(I).slice(0, 200));
  // 2. Con «Elegibles», los departamentos cuentan los elegibles; sigue sin puntos.
  await pg.click('#filtros .chip[data-f="ELEGIBLE"]'); await listo(pg);
  E = await estado(pg); const depE = await recuento(pg, D, 'ELEGIBLE'); c = malClases(E, depE);
  control(`${et}: con «Elegibles», los departamentos se pintan por sus elegibles y la leyenda lo dice`, !c.mal.length && c.ok && /^Elegibles por dpto\.:/.test(E.leyenda) && !E.dep && !E.puntos.length, c.mal.length ? JSON.stringify(c.mal[0]) : E.leyenda);
  // (Resultado se marca de a varios: para pasar de uno al otro se apaga uno y se prende el otro.)
  await pg.click('#filtros .chip[data-f="ELEGIBLE"]'); await pg.click('#filtros .chip[data-f="NO_ELEGIBLE"]'); await listo(pg);
  E = await estado(pg); c = malClases(E, await recuento(pg, D, 'NO_ELEGIBLE'));
  control(`${et}: con «No elegibles», por sus no elegibles (y el cartel de la leyenda lo dice)`, !c.mal.length && /^No elegibles por dpto\.:/.test(E.leyenda) && /no elegibles/.test(await pg.getAttribute('#leyendaDep', 'title')), E.leyenda);
  await pg.click('#filtros .chip[data-f="NO_ELEGIBLE"]'); await pg.click('#filtros .chip[data-f="ELEGIBLE"]'); await listo(pg);
  // 3. Tocar Capital: vuela, pone sus elegibles con parcela y una burbuja por localidad para los que no la tienen.
  await tocarLugar(pg, -31.42, -64.19); await listo(pg, 6000);
  E = await estado(pg); const cap = depE.CAPITAL, capP = await adentro(pg, cap.parcela, 'CAPITAL');
  control(`${et}: tocar Capital lo abre con sus elegibles: un punto por cada uno con parcela, ninguno de otro`, E.dep === 'CAPITAL' && E.puntos.length === capP.length && E.puntos.every(p => capP.includes(p.hash) && p.res === 'ELEGIBLE'), `${E.puntos.length} / ${capP.length}`);
  const B = E.burbujas;
  control(`${et}: los que solo tienen la localidad van en burbujas, con «exp.» adentro y la composición en el cartel`, B.length > 0 && B.reduce((a, b) => a + b.n, 0) === cap.aprox && B.every(b => b.adentro === b.n.toLocaleString('es-AR') && b.unidad === 'exp.'
    && b.lineas[1] === `${b.n.toLocaleString('es-AR')} ${b.n === 1 ? 'expediente ubicado' : 'expedientes ubicados'} solo por la localidad: ${b.n.toLocaleString('es-AR')} ${b.n === 1 ? 'elegible' : 'elegibles'}` && b.aria.startsWith(b.lineas[0] + '. ' + b.lineas[1])),
    B.map(b => `${b.adentro} ${b.unidad} · ${b.lineas[1]}`).join(' | '));
  control(`${et}: arriba del mapa, «‹ Toda la provincia» y el departamento con su cantidad`, E.ctl && /‹ Toda la provincia/.test(E.ctlTexto) && /Capital · [\d.]+ expedientes?/.test(E.ctlTexto) && !E.leyendaProv && await pg.isVisible('#leyBurbMG'), E.ctlTexto);
  control(`${et}: el botón «‹ Volver» dice «Volver a toda la provincia»`, await pg.getAttribute('#btnVolver', 'title') === 'Volver a toda la provincia' && await pg.isVisible('#btnVolver'));
  await foto(pg, o, `${et}_capital`);
  // 4. El globo de un punto y su ficha.
  const p0 = (await estado(pg)).puntos[0] || {};
  const xy = await pg.evaluate(h => { const c = window.PierriMapaGrande.punto(h); if (!c) return null; let m = document.getElementById('mapa').getBoundingClientRect(); window.scrollBy(0, m.top + c[1] - innerHeight / 2); m = document.getElementById('mapa').getBoundingClientRect(); return [m.left + c[0], m.top + c[1]]; }, p0.hash);
  if (xy) { await pg.mouse.click(xy[0], xy[1]); await pg.waitForTimeout(400); }
  const globo = await pg.isVisible('.leaflet-popup') && await pg.$('.leaflet-popup [data-abrir]');
  control(`${et}: tocar un punto abre su globo con el expediente`, !!globo, String(!!xy));
  if (globo) { await pg.click('.leaflet-popup [data-abrir]'); await pg.waitForTimeout(600);
    control(`${et}: desde el globo se abre la ficha (y «atrás» vuelve al mapa con Capital)`, await pg.evaluate(() => location.hash.split('?')[0] === '#expedientes' && !!document.querySelector('#filas tr.det')), '');
    await pg.goBack({ waitUntil: 'commit' }).catch(() => {}); await pg.waitForTimeout(500); await listo(pg);
    E = await estado(pg);
    control(`${et}: … y al volver, el mapa con Capital y sus puntos`, await pg.evaluate(() => location.hash.split('?')[0]) === '#mapa' && E.dep === 'CAPITAL' && E.puntos.length === capP.length, `${E.dep} · ${E.puntos.length}`); }
  // 5. Atrás vuelve a la provincia; «‹ Toda la provincia» también, y saca su entrada.
  await pg.goBack({ waitUntil: 'commit' }).catch(() => {}); await pg.waitForTimeout(700); await listo(pg);
  E = await estado(pg); let nav1 = await pg.evaluate(() => window.PierriNav.estado());
  control(`${et}: «atrás» vuelve a toda la provincia, sin puntos`, !E.dep && !E.puntos.length && !E.ctl, `${E.dep} · ${JSON.stringify(nav1.pasos.map(p => p.tipo))}`);
  await tocarLugar(pg, -31.42, -64.19); await listo(pg, 6000);
  await pg.click('#mgProv'); await pg.waitForTimeout(800); await listo(pg);
  E = await estado(pg); nav1 = await pg.evaluate(() => window.PierriNav.estado());
  control(`${et}: «‹ Toda la provincia» vuelve y no deja un «atrás» muerto`, !E.dep && !E.puntos.length && nav1.pasos.every(p => p.vivo) && nav1.pasos.every(p => p.tipo !== 'depMG'), JSON.stringify(nav1.pasos));
  // 6. Acercarse lo suficiente abre el departamento del centro.
  await pg.evaluate(() => { const M = window.PierriMapaGrande; M.acercar(-33.13, -64.35, 11); }); await pg.waitForTimeout(900); await listo(pg, 6000);
  E = await estado(pg);
  const rcP = await adentro(pg, depE['RIO CUARTO'].parcela, 'RIO CUARTO');
  control(`${et}: acercarse lo suficiente a Río Cuarto lo abre`, E.dep === 'RIO CUARTO' && E.puntos.length === rcP.length, `${E.dep} · ${E.puntos.length} / ${rcP.length}`);
  await pg.click('#mgProv'); await pg.waitForTimeout(800); await listo(pg);
  // 7. Por lugar: tocar un departamento lo pone en el filtro y lo abre.
  await pg.click('#agrupar2 .chip[data-g="departamento"]'); await pg.waitForTimeout(300);
  await pg.click('#ranking2 .item[data-lugar="SAN JUSTO"]'); await pg.waitForTimeout(400); await listo(pg, 6000);
  E = await estado(pg);
  const eleg = await pg.getAttribute('#filtros .chip[data-f="ELEGIBLE"]', 'aria-pressed') === 'true', esp = (await adentro(pg, (eleg ? depE : dep)['SAN JUSTO'].parcela, 'SAN JUSTO')).length;
  control(`${et}: en «Por lugar», tocar un departamento lo abre en el mapa`, E.dep === 'SAN JUSTO' && E.puntos.length === esp && await pg.inputValue('#fDep') === 'SAN JUSTO', `${E.dep} · ${E.puntos.length} / ${esp} (${eleg ? 'elegibles' : 'todos'})`);
  await pg.click('#fLimpiar'); await pg.waitForTimeout(400); await listo(pg);
  // 8. Pantalla completa, con el departamento abierto.
  await tocarLugar(pg, -31.42, -64.19); await listo(pg, 6000);
  await pg.click('#btnMapaCompleto'); await pg.waitForTimeout(600);
  const comp = await pg.evaluate(() => ({ si: document.fullscreenElement === document.getElementById('panelMapa') || document.getElementById('panelMapa').classList.contains('completo'), ctl: !document.getElementById('mgCtl').classList.contains('oculto') }));
  control(`${et}: la pantalla completa sigue andando, con «‹ Toda la provincia» a la vista`, comp.si && comp.ctl, JSON.stringify(comp));
  await foto(pg, o, `${et}_completa`);
  await pg.goBack({ waitUntil: 'commit' }).catch(() => {}); await pg.waitForTimeout(600);
  // 9. «Ver en el mapa» desde la lista: abre su departamento y su globo.
  await pg.click('nav a.item[data-vista="expedientes"]'); await pg.waitForTimeout(400);
  await pg.click('#filtros .chip[data-f="TODOS"]'); await pg.waitForTimeout(300);
  const conMapa = await pg.$eval('#filas .ver-mapa:not(.sin-ubicar)', a => a.dataset.verMapa);
  await pg.evaluate(h => document.querySelector(`#filas .ver-mapa[data-ver-mapa="${h}"]`).click(), conMapa); await pg.waitForTimeout(900); await listo(pg);
  E = await estado(pg);
  control(`${et}: «Ver en el mapa» desde la lista abre su departamento y su globo`, await pg.evaluate(() => location.hash.split('?')[0]) === '#mapa' && !!E.dep && await pg.isVisible('.leaflet-popup'), String(E.dep));
  control(`${et}: no se corre de costado`, await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0);
  control(`${et}: sin errores de JavaScript`, !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
  await pg.context().close();
}

/** Las filas de un .csv del Tablero (con «;» y comillas), sin el BOM. */
function filasCsv(t) {
  const out = []; let fila = [], campo = '', q = false;
  t = t.replace(/^\ufeff/, '');
  for (let i = 0; i < t.length; i++) { const ch = t[i];
    if (q) { if (ch === '"' && t[i + 1] === '"') { campo += '"'; i++; } else if (ch === '"') q = false; else campo += ch; continue; }
    if (ch === '"') q = true; else if (ch === ';') { fila.push(campo); campo = ''; } else if (ch === '\r' && t[i + 1] === '\n') { fila.push(campo); out.push(fila); fila = []; campo = ''; i++; } else campo += ch; }
  fila.push(campo); out.push(fila); return out;
}
async function bajar(pg, sel) {
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click(sel)]);
  const F = filasCsv(fs.readFileSync(await dl.path(), 'utf8')), i = F[0].indexOf('Expediente');
  return { nombre: dl.suggestedFilename(), cab: F[0], exps: F.slice(1).map(f => f[i]) };
}
/**
 * Lo que se ve, contado acá con los datos inventados y el recuadro del mapa: en la provincia, cada uno con coordenadas por
 * su parcela o por el punto de su localidad; con un departamento abierto, los de ese departamento con la parcela adentro de
 * su contorno y del recuadro, y los de una burbuja si la burbuja está en la caja del mapa o el punto de su localidad en el
 * recuadro. filtro: el Resultado puesto (o nada).
 */
async function esperadoVisible(pg, D, filtro) {
  const E = await estado(pg), [S, W, N, Es] = E.vista, dentro = (la, lo) => la >= S && la <= N && lo >= W && lo <= Es;
  const res = await pg.evaluate(([D]) => D.registros.map(r => { const c = window.PierriCore.clasificar(r.derivado); return [r.hash, c === 'NO_APLICA' ? 'NO_APLICA' : /^ELEGIBLE/.test(c) ? 'ELEGIBLE' : /^NO_ELEGIBLE/.test(c) ? 'NO_ELEGIBLE' : 'SIN_DATO']; }), [D]);
  const grupo = new Map(res), pasa = r => !filtro || grupo.get(r.hash) === filtro;
  const regs = D.registros.filter(pasa), conCoord = regs.filter(r => r.derivado.geo.lat != null), sin = regs.length - conCoord.length, sel = new Set();
  if (!E.dep) { for (const r of conCoord) if (dentro(r.derivado.geo.lat, r.derivado.geo.lon)) sel.add(r.hash); return { sel, sin, E }; }
  const delDep = conCoord.filter(r => claveNom(r.derivado.geo.dep_nombre) === E.dep);
  const parcela = delDep.filter(r => !r.derivado.geo.ubicacion_aproximada && dentro(r.derivado.geo.lat, r.derivado.geo.lon)).map(r => [r.hash, r.derivado.geo.lat, r.derivado.geo.lon]);
  for (const h of await adentro(pg, parcela, E.dep)) sel.add(h);
  const caja = await pg.evaluate(() => { const r = document.getElementById('mapa').getBoundingClientRect(); return [r.width, r.height]; });
  const aprox = new Set(delDep.filter(r => r.derivado.geo.ubicacion_aproximada).map(r => r.hash));
  for (const B of await pg.evaluate(() => window.PierriMapaGrande.burbujasPos())) {
    if (B.x >= 0 && B.y >= 0 && B.x <= caja[0] && B.y <= caja[1]) B.hashes.forEach(h => sel.add(h));
    else for (const p of B.partes) if (dentro(p.la, p.lo)) p.hashes.forEach(h => sel.add(h)); }
  // Las burbujas tienen que ser justo los de la localidad del departamento (si no, el recuento de arriba no prueba nada).
  const enBurb = new Set((await pg.evaluate(() => window.PierriMapaGrande.burbujasPos())).flatMap(B => B.hashes));
  return { sel, sin, E, burbOk: enBurb.size === aprox.size && [...aprox].every(h => enBurb.has(h)) };
}
const numBoton = t => { const m = /\(([\d.]+)\)\s*$/.exec(t.trim()); return m ? Number(m[1].replace(/\./g, '')) : NaN; };
async function contarBoton(pg) { await listo(pg); await pg.evaluate(() => window.PierriMapaGrande.contarVisible()); return { n: numBoton(await pg.textContent('#expCsvMapa')), apagado: await pg.isDisabled('#expCsvMapa'), title: await pg.getAttribute('#expCsvMapa', 'title') }; }

/** «Bajar en Excel lo que se ve» en el pie del mapa grande. */
async function excelVisible(nav, o, { rol, ancho, oscuro }) {
  const et = `${ROL[rol]} ${ancho}${oscuro ? ' oscuro' : ' claro'} · Excel de lo que se ve`;
  const D = datos(registrosInventados(900, 11)), porHash = new Map(D.registros.map(r => [r.hash, r.derivado.expediente]));
  const pg = await abrir(nav, { rol, D, ancho, oscuro });
  await alMapa(pg);
  const hoy = (() => { const h = new Date(), dd = n => String(n).padStart(2, '0'); return `${dd(h.getDate())}-${dd(h.getMonth() + 1)}-${h.getFullYear()}`; })();
  // 1. El botón, en el pie del mapa, junto a «Bajar para Google Maps», a la vista y sin salirse de la pantalla.
  const lugar = await pg.evaluate(() => { const b = document.getElementById('expCsvMapa'), k = document.getElementById('expKml'), r = b.getBoundingClientRect();
    return { pie: !!b.closest('#v-mapa .panel-lugar .pie-panel'), junto: b.previousElementSibling === k, clases: b.className === k.className, icono: b.querySelector('svg').outerHTML === k.querySelector('svg').outerHTML, der: r.right, ancho: innerWidth, alto: r.height }; });
  control(`${et}: el botón está en el pie, debajo de «Por lugar», al lado de «Bajar para Google Maps», con su estilo y su ícono`, lugar.pie && lugar.junto && lugar.clases && lugar.icono && lugar.alto > 0 && lugar.der <= lugar.ancho, JSON.stringify(lugar));
  // 2. Toda la provincia: lo que cae en el recuadro (con «Todos»).
  let B = await contarBoton(pg), X = await esperadoVisible(pg, D, null);
  control(`${et}: en la provincia, N es lo que cae en el recuadro (contado aparte)`, !X.E.dep && B.n === X.sel.size && B.n > 0 && !B.apagado, `${B.n} / ${X.sel.size}`);
  control(`${et}: el cartel dice cuántos sin ubicar no entran`, X.sin > 0 && B.title.includes(`No entran los ${X.sin.toLocaleString('es-AR')} sin ubicar`), B.title);
  let C = await bajar(pg, '#expCsvMapa');
  const lista = await bajar(pg, '#expCsv');
  const esperados = new Set([...X.sel].map(h => porHash.get(h))), sinCoord = new Set(D.registros.filter(r => r.derivado.geo.lat == null).map(r => r.derivado.expediente));
  control(`${et}: el .csv trae exactamente esos expedientes, ninguno sin ubicar`, C.exps.length === esperados.size && C.exps.every(e => esperados.has(e)) && !C.exps.some(e => sinCoord.has(e)), `${C.exps.length} / ${esperados.size}`);
  control(`${et}: … en el orden de la lista y con las columnas de «Bajar en Excel»`, JSON.stringify(C.exps) === JSON.stringify(lista.exps.filter(e => esperados.has(e))) && JSON.stringify(C.cab) === JSON.stringify(lista.cab), C.cab.slice(0, 3).join(';'));
  control(`${et}: el nombre del archivo, sin departamento abierto`, C.nombre === `expedientes_mapa_${hoy}.csv`, C.nombre);
  const nProv = B.n;
  // 3. Acercarse a Capital (se abre): N cambia, y es lo que el mapa dibuja de Capital en pantalla.
  await pg.evaluate(() => window.PierriMapaGrande.acercar(-31.40, -64.20, 12)); await pg.waitForTimeout(900); await listo(pg, 6000);
  B = await contarBoton(pg); X = await esperadoVisible(pg, D, null);
  control(`${et}: al acercarse a Capital, N cambia y es lo de Capital en pantalla (puntos y burbujas)`, X.E.dep === 'CAPITAL' && X.burbOk && B.n === X.sel.size && B.n !== nProv && B.n > 0, `${X.E.dep} · ${B.n} / ${X.sel.size} (provincia ${nProv})`);
  // 4. Con «Elegibles», y corriendo el mapa: cuenta de nuevo, sin llamar a nada (el retardo al terminar de mover).
  await pg.click('#filtros .chip[data-f="ELEGIBLE"]'); await pg.waitForTimeout(400); await listo(pg, 6000);
  if ((await estado(pg)).dep !== 'CAPITAL') { await pg.evaluate(() => window.PierriMapaGrande.acercar(-31.40, -64.20, 12)); await pg.waitForTimeout(900); await listo(pg, 6000); }
  B = await contarBoton(pg); X = await esperadoVisible(pg, D, 'ELEGIBLE');
  control(`${et}: con «Elegibles», N es lo de Capital elegible en pantalla`, X.E.dep === 'CAPITAL' && B.n === X.sel.size && B.n > 0, `${B.n} / ${X.sel.size}`);
  C = await bajar(pg, '#expCsvMapa');
  control(`${et}: el .csv con «Elegibles» trae esos, y el nombre dice el resultado y el departamento abierto`, C.exps.length === X.sel.size && C.exps.every(e => [...X.sel].some(h => porHash.get(h) === e)) && C.nombre === `expedientes_mapa_elegibles_capital_${hoy}.csv`, C.nombre);
  const antes = B.n;
  await pg.evaluate(() => window.PierriMapaGrande.correr(Math.round(document.getElementById('mapa').clientWidth * 0.45), 0)); await pg.waitForTimeout(500); await listo(pg);
  const sinLlamar = numBoton(await pg.textContent('#expCsvMapa'));
  X = await esperadoVisible(pg, D, 'ELEGIBLE');
  control(`${et}: al correr el mapa, N se actualiza solo y coincide con el recuento`, sinLlamar === X.sel.size && sinLlamar !== antes, `${antes} → ${sinLlamar} / ${X.sel.size}`);
  await foto(pg, o, `${et.replace(/ · .*/, '')}_excel_visible`);
  // 5. Fuera de la provincia, nada: 0 y apagado.
  await pg.evaluate(() => window.PierriMapaGrande.correr(6000, 0)); await pg.waitForTimeout(500);
  B = await contarBoton(pg);
  control(`${et}: con nada en pantalla, «(0)» y apagado`, B.n === 0 && B.apagado, `${B.n} · ${B.apagado}`);
  control(`${et}: sin errores de JavaScript`, !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
  await pg.context().close();
}

async function rendimiento(nav, o) {
  const D = datos(registros50mil());
  const conParcela = D.registros.filter(r => r.derivado.geo.lat != null && !r.derivado.geo.ubicacion_aproximada).length;
  control('50.000: los datos inventados tienen 30.000 con parcela, 15.000 en Capital', D.registros.length === 50000 && conParcela === 30000, `${D.registros.length} · ${conParcela}`);
  const pg = await abrir(nav, { rol: 'admin', D, ancho: 1360, quieto: true });
  await pg.evaluate(() => { window.__largas = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__largas.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); });
  const t0 = Date.now(); await pg.click('nav a.item[data-vista="mapa"]');
  await pg.waitForFunction(() => window.PierriMapaGrande && window.PierriMapaGrande.listo() && document.getElementById('mapa').querySelector('.rs-pd'), null, { timeout: 15000, polling: 'raf' });
  const tEntrar = Date.now() - t0; await pg.waitForTimeout(300);
  let E = await estado(pg), largas = await pg.evaluate(() => window.__largas.splice(0));
  control('50.000: entrar al mapa no traba (sin puntos en la provincia, sin tareas largas de más de 600 ms)', !E.puntos.length && largas.every(x => x < 600) && tEntrar < 2500, `${tEntrar} ms · tareas largas: ${largas.join(', ') || 'ninguna'}`);
  const tc = Date.now(); await tocarLugar(pg, -31.42, -64.19);
  await pg.waitForFunction(() => { const M = window.PierriMapaGrande; return M.estado().dep === 'CAPITAL' && M.listo(); }, null, { timeout: 10000, polling: 'raf' });
  const tAbrir = Date.now() - tc; await pg.waitForTimeout(300);
  E = await estado(pg); largas = await pg.evaluate(() => window.__largas.splice(0));
  control('50.000: Capital se abre en menos de 1 s (7.500 puntos y una burbuja de 7.500), sin trabar', tAbrir < 1000 && E.puntos.length === 7500 && E.burbujas.length === 1 && E.burbujas[0].n === 7500 && largas.every(x => x < 300),
    `${tAbrir} ms del clic a los puntos · ponerlos ${Math.round(E.ms)} ms · ${E.puntos.length} puntos · tareas largas: ${largas.join(', ') || 'ninguna'}`);
  await foto(pg, o, '50mil_capital');
  control('50.000: sin errores de JavaScript', !pg.errores.length, pg.errores.slice(0, 3).join(' | '));
  await pg.context().close();
}

async function main() {
  const o = opciones();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: instalalo aparte (no va en package.json). Ver el comentario de arriba de pruebas/prueba_panel_disco.js.'); return 2; }
  if (o.capturas) fs.mkdirSync(o.capturas, { recursive: true });
  const t0 = Date.now();
  const nav = await pw.chromium.launch({ headless: !o.ver });
  try {
    for (const [rol, ancho, oscuro] of [['admin', 1360, false], ['admin', 390, true], ['veedor', 1360, true], ['veedor', 390, false]]) await recorrido(nav, o, { rol, ancho, oscuro });
    for (const [rol, ancho, oscuro] of [['admin', 1360, false], ['admin', 390, true], ['veedor', 1360, true], ['veedor', 390, false]]) await excelVisible(nav, o, { rol, ancho, oscuro });
    await rendimiento(nav, o);
    const mal = resultados.filter(r => !r.ok);
    console.log(`\n${resultados.length - mal.length} de ${resultados.length} controles bien · Chromium ${nav.version()} · ${Math.round((Date.now() - t0) / 1000)} s`);
    if (mal.length) console.log('Fallaron:\n  ' + mal.map(r => r.nombre).join('\n  '));
    return mal.length ? 1 : 0;
  } finally { await nav.close(); }
}
if (require.main === module) {
  const tope = setTimeout(() => { console.error('La prueba pasó los 10 minutos: se corta.'); process.exit(1); }, 10 * 60 * 1000);
  tope.unref();
  main().then(c => process.exit(c)).catch(e => { console.error('No se pudo probar: ' + (e && e.stack || e)); process.exit(1); });
}
module.exports = { abrir, datos, registrosInventados, estado, listo, alMapa, tocarLugar, cargarPlaywright };
