#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba del mapa grande en el navegador
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_mapa_grande.js — prueba en Chromium el mapa grande del Tablero (la vista #mapa, «Mapa» en el menú),
 * el mapa en tres niveles (provincia, localidades, expedientes), la misma pieza que el mapa del Resumen. El Tablero se sirve como el kit, con /api falso y datos inventados (como
 * pruebas/prueba_resumen.js): ningún expediente, nombre ni número es de nadie, y nada sale de la computadora.
 *
 * Qué controla, con Administración y Consulta, en claro y oscuro, a 1360 y 390 px:
 *   - al entrar, la provincia (nivel 1): los 26 departamentos pintados según sus ELEGIBLES (contados acá), con la escala del
 *     Resumen, el número de cada uno escrito encima, la cifra grande («N elegibles en la provincia · M estimados»), la leyenda
 *     del nivel y el fondo gris; sin círculos ni puntos y sin miga;
 *   - elegir un departamento en el panel lleva el mapa a él (nivel 2) sin poner ningún filtro: un círculo por localidad con SUS
 *     elegibles (con o sin parcela) y el nombre al lado, que no se pisan más de 16 px; «N sin ubicar» (los sin localidad) y su
 *     lista en el panel, con «‹ Volver»;
 *   - tocar un círculo acerca hasta los expedientes (nivel 3): un punto lleno celeste por cada elegible con parcela, los demás chicos y
 *     apagados (iguales con «Todos»), el punto de referencia con su nombre y la etiqueta fija «+N sin ubicación exacta» justo
 *     arriba, que abre su lista en el panel; Esc cierra la lista y después sube de nivel;
 *   - el buscador sugiere con los elegibles de cada lugar (sin importar tildes) y solo mueve el mapa; «atrás» y la miga
 *     vuelven sin dejar un paso muerto; acercar a mano sobre varios departamentos sigue diciendo «en la provincia»;
 *   - se conserva: el globo de un punto y su ficha, la pantalla completa, «Ver en el mapa» desde la lista, el interruptor
 *     Lista | Mapa y, en el pie del panel, «Bajar en Excel lo que se ve (N)» (los elegibles con «Solo elegibles», todos con
 *     «Todos», lo que cae en el recuadro, en el orden de la lista y sin los sin coordenadas) y el .kml;
 *   - con 50.000 expedientes inventados (30.000 con parcela, 15.000 en Capital): entrar al mapa, los círculos de toda la zona y
 *     Córdoba de cerca (7.500 puntos) en menos de 1 s, y correr el mapa con todos esos puntos, sin trabar;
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

/** Clic en un lugar de la caja del mapa (x, y de la caja), con el mapa a la vista. */
async function tocarXY(pg, x, y) {
  const p = await pg.evaluate(([x, y]) => { let c = document.getElementById('mapa').getBoundingClientRect(); window.scrollBy(0, c.top + y - innerHeight / 2); c = document.getElementById('mapa').getBoundingClientRect(); return [c.left + x, c.top + y]; }, [x, y]);
  await pg.mouse.click(p[0], p[1]);
}
const sinT = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Los elegibles por departamento y por localidad, contados acá con clasificar (los círculos tienen que dar lo mismo). */
function porLugar(pg, D) {
  return pg.evaluate(D => {
    const P = window.PierriCore, deps = {}, locs = {};
    const clave = n => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\./g, '').replace(/\s+/g, ' ').trim().replace(/^GRAL /, 'GENERAL ').replace(/^PTE /, 'PRESIDENTE ');
    for (const r of D.registros) {
      const d = r.derivado, c = P.clasificar(d), geo = d.geo || {}; if (!/^ELEGIBLE/.test(c) || !geo.dep_nombre) continue;
      const k = clave(geo.dep_nombre); deps[k] = (deps[k] || 0) + 1;
      if (geo.localidad) { const kl = k + '|' + geo.localidad; const x = locs[kl] || (locs[kl] = { m: 0, par: [], apr: 0 }); x.m++; if (geo.lat != null && geo.lon != null) { if (geo.ubicacion_aproximada) x.apr++; else x.par.push([r.hash, Number(geo.lat), Number(geo.lon), c]); } }
    }
    return { deps, locs };
  }, D);
}

// ───────────────────────────── Los recorridos ─────────────────────────────
async function recorrido(nav, o, { rol, ancho, oscuro }) {
  const et = `${ROL[rol]} ${ancho}${oscuro ? ' oscuro' : ' claro'}`;
  const regs = registrosInventados(900);
  // Unos pocos sin localidad (y sin coordenadas): son los «sin ubicar».
  for (let i = 0; i < 12; i++) regs.push(registro(900 + i, 'ELEGIBLE', { dep_nombre: 'PUNILLA' }, { planilla: true }));
  const D = datos(regs);
  const pg = await abrir(nav, { rol, D, ancho, oscuro });
  const XL = await porLugar(pg, D), totE = Object.values(XL.deps).reduce((a, b) => a + b, 0);
  // 1. Al entrar: la provincia, con los elegibles de cada departamento escritos encima y el tono de su cantidad.
  await alMapa(pg);
  let E = await estado(pg);
  control(`${et}: al entrar, la provincia (nivel 1): ningún círculo ni punto, sin miga`, E.nivel === 1 && !E.lugar.dep && !E.circ.length && E.nPts === 0 && !E.migaVisible, `nivel ${E.nivel}`);
  const vals = E.deps.map(d => XL.deps[d.clave] || 0), cortes = cortesEsperados(vals);
  control(`${et}: los 26 departamentos pintados según sus ELEGIBLES (no los evaluables), con la escala del Resumen`, E.deps.length === 26 && E.deps.every((d, i) => d.m === vals[i] && d.clase === (vals[i] ? claseEsperada(vals[i], cortes) : 0) && d.cls.startsWith(`rs-pd rs-d${d.tono}`)) && JSON.stringify(cortes) === JSON.stringify(E.cortes), JSON.stringify(E.cortes));
  const nums = E.nums.map(n => n.texto).sort().join(','), esp = vals.map(v => v.toLocaleString('es-AR')).sort().join(',');
  control(`${et}: cada departamento lleva escrito encima su número de elegibles`, E.nums.length === 26 && nums === esp && E.nums.every(n => n.visible), nums.slice(0, 80));
  control(`${et}: la cifra grande dice los elegibles de la provincia y cuántos son estimados`, new RegExp(`^${totE.toLocaleString('es-AR')}elegiblesen la provincia · [\\d.]+ estimados$`).test(E.cifra), E.cifra);
  control(`${et}: la leyenda del nivel 1 es la escala de tonos y termina con «Solo la antigüedad de la posesión.»`, /^Elegibles por departamento:/.test(E.ley) && /Solo la antigüedad de la posesión\.$/.test(E.ley), E.ley.slice(0, 60));
  control(`${et}: el fondo que viene puesto es el gris (no el de colores)`, E.base.find(b => b.si).nombre === 'Gris' && pg.teselas.has('gris') && !pg.teselas.has('colores'), [...pg.teselas].join(', '));
  control(`${et}: arriba del mapa, el buscador, «Solo elegibles | Todos» y la cifra; en el panel, los departamentos con elegibles`, E.barra.busca && E.barra.modoVisible && E.barra.modo === 'e' && E.panel.titulo === 'Dónde hay más elegibles' && E.panel.sub === 'Departamentos' && E.panel.nFilas === E.deps.filter(d => d.t).length, JSON.stringify(E.panel).slice(0, 120));
  await foto(pg, o, `${et}_provincia`);
  // 1b. El interruptor Lista | Mapa.
  const inter = () => pg.evaluate(() => { const g = document.querySelector('#v-expedientes .interruptor');
    return { rol: g.getAttribute('role'), ancho: g.getBoundingClientRect().width, cab: document.querySelector('#v-expedientes .cab').getBoundingClientRect().width, foco: document.activeElement && document.activeElement.id,
      hash: location.hash.split('?')[0], lista: !document.getElementById('v-lista').classList.contains('oculto'), mapa: !document.getElementById('v-mapa').classList.contains('oculto'),
      tabs: [...g.querySelectorAll('a')].map(a => { const r = a.getBoundingClientRect(), cs = getComputedStyle(a), i = a.querySelector('svg').getBoundingClientRect();
        return { t: a.textContent.trim(), rol: a.getAttribute('role'), sel: a.getAttribute('aria-selected'), tab: a.tabIndex, h: r.height, w: r.width, top: r.top, ico: Math.round(i.width), fondo: cs.backgroundColor, letra: cs.color, borde: cs.borderTopWidth }; }) }; });
  let I = await inter(); const [tL, tM] = I.tabs;
  control(`${et}: el interruptor son dos pestañas (tablist), Lista y Mapa, de 44 px o más de alto, con íconos de 20 px`, I.rol === 'tablist' && I.tabs.length === 2 && tL.t === 'Lista' && tM.t === 'Mapa' && I.tabs.every(t => t.rol === 'tab' && t.h >= 44 && t.ico === 20), JSON.stringify(I.tabs.map(t => [t.t, t.h, t.ico])));
  control(`${et}: en el mapa, «Mapa» elegida (llena, letra blanca) y «Lista» clara con borde`, tM.sel === 'true' && tM.tab === 0 && tL.sel === 'false' && tL.tab === -1 && tM.letra === 'rgb(255, 255, 255)' && contrasteRGB(tM.fondo, tM.letra) >= 4.5 && tL.fondo !== tM.fondo && parseFloat(tL.borde) >= 1, JSON.stringify([tL, tM]));
  await pg.focus('#tabMapa'); await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(350); I = await inter();
  control(`${et}: con la flecha a la izquierda se pasa a la Lista y con la derecha se vuelve al Mapa`, I.hash === '#expedientes' && I.lista && !I.mapa && I.foco === 'tabLista', JSON.stringify(I).slice(0, 120));
  await pg.keyboard.press('ArrowRight'); await listo(pg); I = await inter();
  control(`${et}: … y el foco queda en «Mapa»`, I.hash === '#mapa' && I.mapa && I.foco === 'tabMapa', JSON.stringify(I).slice(0, 120));
  // 2. Elegir un departamento en el panel: el mapa vuela a él (nivel 2), sin filtrar nada.
  await pg.click('#ranking2 [data-dep="PUNILLA"]'); await listo(pg, 8000);
  E = await estado(pg);
  control(`${et}: elegir Punilla en el panel lleva el mapa a ese departamento (nivel 2) y NO pone ningún filtro`, E.nivel === 2 && E.lugar.dep === 'PUNILLA' && !E.lugar.loc && await pg.inputValue('#fDep') === '' && E.migaVisible && /^Provincia›Punilla$/.test(E.miga), `${E.nivel} ${E.lugar.dep} ${E.miga}`);
  const esperadas = Object.entries(XL.locs).filter(([k]) => k.startsWith('PUNILLA|')).map(([k, v]) => [k.split('|')[1], v.m]);
  const vistos = E.circ.filter(c => c.dep === 'PUNILLA');
  control(`${et}: un círculo por localidad de Punilla con SUS elegibles adentro (con o sin parcela) y su nombre al lado`, esperadas.length > 0 && esperadas.every(([n, m]) => { const c = vistos.find(c => sinT(c.nombre) === sinT(n)); return c && c.m === m && c.numero === m.toLocaleString('es-AR') && c.d >= 18; }) && vistos.some(c => c.etiqueta && c.nl), esperadas.map(x => x.join(':')).join(' ') + ' / ' + vistos.map(c => c.nombre + ':' + c.m).join(' '));
  control(`${et}: los círculos no se pisan más de lo que dice el diseño (separación de hasta 16 px, sin líneas)`, E.circ.every(c => c.sep <= 16.5) && E.circ.every(a => E.circ.every(b => a === b || Math.hypot(a.cx - b.cx, a.cy - b.cy) >= (a.d + b.d) / 2 - 3)), E.circ.length + ' círculos');
  control(`${et}: la cifra y el panel son los de Punilla; la leyenda es la del círculo`, new RegExp(`^${(XL.deps.PUNILLA || 0).toLocaleString('es-AR')}elegiblesen Punilla`).test(E.cifra) && E.panel.sub === 'Punilla · localidades' && /de la localidad/.test(E.ley), E.cifra + ' | ' + E.panel.sub);
  control(`${et}: los sin localidad se cuentan en el departamento y salen como «N sin ubicar» debajo del mapa, sin círculo`, E.suVisible && /^12 sin ubicar$/.test(E.su), E.su);
  await foto(pg, o, `${et}_departamento`);
  // 2b. «N sin ubicar» abre su lista en el panel, y «‹ Volver» vuelve.
  await pg.click('#mgSu'); await pg.waitForTimeout(250); E = await estado(pg);
  control(`${et}: «12 sin ubicar» abre su lista en el panel, sin salir del mapa`, E.pm === 'sin' && E.panel.titulo === 'Sin ubicar' && E.panel.nFilas === 12 && E.panel.volver && E.nivel === 2, E.panel.titulo + ' ' + E.panel.nFilas);
  await pg.click('#mgVolver [data-vol]'); await pg.waitForTimeout(200); E = await estado(pg);
  control(`${et}: «‹ Volver» deja el panel de las localidades`, E.pm === '' && E.panel.sub === 'Punilla · localidades', E.panel.sub);
  // 3. Tocar un círculo: de cerca (nivel 3): los puntos de sus parcelas, el punto de referencia y «+N sin ubicación exacta».
  const cp = vistos.find(c => /carlos paz/i.test(c.nombre)); await tocarXY(pg, cp.x, cp.y); await listo(pg, 8000);
  E = await estado(pg);
  const loc = XL.locs['PUNILLA|VILLA CARLOS PAZ'], adent = await adentro(pg, loc.par, 'PUNILLA'), fuera = loc.par.length - adent.length;
  const eleg = E.pts.filter(p => !p.ap && p.res === 'ELEGIBLE');
  control(`${et}: tocar el círculo de Villa Carlos Paz acerca el mapa hasta los expedientes (nivel 3) y la miga dice dónde está`, E.nivel === 3 && E.lugar.loc === 'Villa Carlos Paz' && /^Provincia›Punilla›Villa Carlos Paz$/.test(E.miga) && E.mpp < 31, `${E.nivel} ${E.miga} ${Math.round(E.mpp)} m/px`);
  control(`${et}: de cerca, cada elegible con parcela es un punto LLENO celeste: ni uno de más ni de menos, y arriba de los demás`, eleg.length >= adent.length && eleg.length <= loc.par.length && adent.every(h => eleg.some(p => p.hash === h)), `${eleg.length} / ${adent.length}`);
  const lleno = await pg.evaluate(() => { const c = document.querySelector('#mapa canvas.mn-lienzo'); if (!c) return null; const E = window.PierriMapaGrande.estado(); const p = E.pts.find(p => !p.ap && p.res === 'ELEGIBLE'); if (!p) return null; const r = c.getBoundingClientRect(), m = document.getElementById('mapa').getBoundingClientRect(), k = c.width / r.width;
    const px = (x, y) => Array.from(c.getContext('2d').getImageData(Math.round((m.left + x - r.left) * k), Math.round((m.top + y - r.top) * k), 1, 1).data); return px(p.x, p.y); });
  control(`${et}: el relleno de un elegible es celeste (el del tema), y no transparente`, !!lleno && lleno[3] === 255 && lleno[2] > lleno[0] + 40, JSON.stringify(lleno));
  const ref = E.refs.find(r => r.nombre === 'Villa Carlos Paz');
  const n = loc.m - eleg.length;   // los que no tienen parcela adentro del departamento: aproximados, sin coordenadas o con la parcela afuera
  control(`${et}: el punto de referencia de la localidad lleva su nombre y, justo arriba, la etiqueta fija «+${n} sin ubicación exacta»`, !!ref && ref.chip === (ancho < 560 ? `+${n}` : `+${n} sin ubicación exacta`) && ref.chipY < ref.y && Math.abs(ref.chipX - ref.x) < 6, JSON.stringify(ref));
  control(`${et}: con «Solo elegibles», los demás se dibujan chicos y apagados`, E.pts.filter(p => p.res !== 'ELEGIBLE').length > 0 && E.pts.filter(p => p.res !== 'ELEGIBLE').every(p => p.ap && p.r < 3.5) && E.pts.filter(p => p.res === 'ELEGIBLE').every(p => !p.ap && p.r >= 4.5), 'r ' + E.pts.slice(0, 3).map(p => p.r.toFixed(1)));
  control(`${et}: la leyenda de cerca muestra solo lo que se ve (elegible, estimado, no elegible, sin fecha, «+N»)`, /elegible/.test(E.ley) && /estimado con la planilla/.test(E.ley) && /sin ubicación exacta/.test(E.ley), E.ley.slice(0, 120));
  control(`${et}: el panel de la localidad dice «+N sin ubicación exacta» y «N en su parcela»`, E.panel.titulo === 'Villa Carlos Paz' && E.panel.filas[0].includes('sin ubicación exacta') && new RegExp(`^${n}`).test(E.panel.filas[0].replace('+', '')), E.panel.filas.slice(0, 2).join(' | '));
  await foto(pg, o, `${et}_localidad`);
  // 3b. «Todos»: los demás pasan a tamaño normal; el círculo sigue midiendo elegibles.
  await pg.click('#mgModo [data-modo="t"]'); await listo(pg); E = await estado(pg);
  control(`${et}: con «Todos», los no elegibles y sin fecha van al mismo tamaño y sin apagar`, E.pts.every(p => !p.ap) && E.modo === 't', E.pts.filter(p => p.ap).length + ' apagados');
  await pg.click('#mgModo [data-modo="e"]'); await listo(pg);
  // 3c. El chip abre su lista en el panel (y Esc la cierra, y otro Esc sube de nivel).
  await pg.click('#mapa .mn-chipm button'); await pg.waitForTimeout(250); E = await estado(pg);
  control(`${et}: tocar «+${n} sin ubicación exacta» abre su lista en el panel, con tantos renglones como elegibles y sin mover el mapa`, E.pm === 'sx' && E.panel.titulo === 'Sin ubicación exacta' && E.panel.nFilas === n && E.nivel === 3, `${E.pm} ${E.panel.nFilas}/${n}`);
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); E = await estado(pg);
  control(`${et}: Esc cierra la lista; otro Esc sube de la localidad al departamento; otro, a la provincia`, E.pm === '' && E.nivel === 3, `pm ${E.pm}`);
  await pg.keyboard.press('Escape'); await listo(pg, 8000); E = await estado(pg); const e1 = E.lugar.dep === 'PUNILLA' && !E.lugar.loc;
  await pg.keyboard.press('Escape'); await listo(pg, 8000); E = await estado(pg);
  control(`${et}: … y los dos Esc siguientes suben a Punilla y a la provincia`, e1 && !E.lugar.dep && E.nivel === 1, `${E.lugar.dep} ${E.nivel}`);
  // 4. El buscador: sugiere con los elegibles, no filtra; solo mueve el mapa.
  await pg.fill('#mgQ', 'cruz del'); await pg.waitForTimeout(150);
  const sug = await pg.$$eval('#mgSug li', l => l.map(x => x.textContent));
  control(`${et}: el buscador sugiere mientras se escribe (sin importar tildes), con los elegibles de cada lugar`, sug.length >= 1 && sug.every(t => /cruz del/i.test(sinT(t))) && /\d/.test(sug[0]), sug.join(' | '));
  await pg.keyboard.press('Enter'); await listo(pg, 8000); E = await estado(pg);
  control(`${et}: Enter lleva el mapa a Cruz del Eje y no toca los filtros`, E.lugar.dep === 'CRUZ DEL EJE' && await pg.inputValue('#fDep') === '' && await pg.inputValue('#buscar') === '', `${E.lugar.dep} ${E.lugar.loc}`);
  await pg.fill('#mgQ', 'zzzz'); await pg.waitForTimeout(120);
  control(`${et}: sin coincidencias, el buscador lo dice`, /Ningún lugar con ese nombre/.test(await pg.textContent('#mgSug')), '');
  await pg.fill('#mgQ', ''); await pg.keyboard.press('Escape');
  // 5. «atrás» vuelve a lo que se veía, y la miga sube.
  let nav1 = await pg.evaluate(() => window.PierriNav.estado());
  control(`${et}: elegir un lugar deja un paso en el historial (y elegir otro seguido no suma otro)`, nav1.pasos.filter(p => p.tipo === 'mgLugar').length <= 1 && nav1.pasos.every(p => p.vivo), JSON.stringify(nav1.pasos.map(p => p.tipo)));
  await pg.goBack({ waitUntil: 'commit' }).catch(() => {}); await pg.waitForTimeout(900); await listo(pg, 8000);
  E = await estado(pg);
  control(`${et}: «atrás» vuelve a toda la provincia, sin dejar un «atrás» muerto`, !E.lugar.dep && E.nivel === 1 && (await pg.evaluate(() => window.PierriNav.estado())).pasos.every(p => p.vivo), `${E.lugar.dep} ${E.nivel} antes: ${JSON.stringify(nav1.pasos.map(p => p.tipo + (p.vivo ? '+' : '-')))} después: ${JSON.stringify((await pg.evaluate(() => window.PierriNav.estado())).pasos.map(p => p.tipo))}`);
  await pg.click('#ranking2 [data-dep="PUNILLA"]'); await listo(pg, 8000);
  await pg.click('#mgSu').catch(() => {}); 
  await pg.click('#mapa .mn-miga button[data-sube="0"]'); await listo(pg, 8000); E = await estado(pg);
  control(`${et}: la miga («Provincia») vuelve a la provincia`, !E.lugar.dep && E.nivel === 1, `${E.lugar.dep} ${E.nivel}`);
  // 6. Acercar a mano sobre media provincia: sigue diciendo «en la provincia»; cerca de Río Cuarto, pasa a sus círculos y puntos.
  await pg.evaluate(z => window.PierriMapaGrande.acercar(-32.2, -63.8, z), ancho < 700 ? 7.4 : 8.6); await listo(pg, 8000); await pg.waitForTimeout(300); E = await estado(pg);
  control(`${et}: acercar a mano sobre varios departamentos (nivel 2) sigue diciendo «en la provincia»`, E.nivel === 2 && !E.lugar.dep && /en la provincia/.test(E.cifra) && E.circ.length > 3, `${E.nivel} ${E.lugar.dep} ${E.circ.length} círculos`);
  await pg.evaluate(() => window.PierriMapaGrande.acercar(-33.13, -64.35, 14)); await listo(pg, 8000); await pg.waitForTimeout(300); E = await estado(pg);
  control(`${et}: acercar a mano a Río Cuarto (nivel 3) pasa a sus expedientes y a su lugar`, E.nivel === 3 && E.lugar.dep === 'RIO CUARTO' && E.lugar.loc === 'Rio Cuarto' && E.nPts > 0, `${E.nivel} ${E.lugar.dep} ${E.lugar.loc} ${E.nPts}`);
  // 7. El globo de un punto y su ficha.
  const caja = await pg.evaluate(() => { const r = document.getElementById('mapa').getBoundingClientRect(); return [r.width, r.height]; });
  const p0 = E.pts.find(p => !p.ap && p.res === 'ELEGIBLE' && p.x > 90 && p.x < caja[0] - 40 && p.y > 150 && p.y < caja[1] - 150) || E.pts.find(p => p.x > 90 && p.x < caja[0] - 40 && p.y > 150 && p.y < caja[1] - 100) || E.pts[0];
  await tocarXY(pg, p0.x, p0.y); await pg.waitForTimeout(500);
  const globo = await pg.isVisible('.leaflet-popup') && await pg.$('.leaflet-popup [data-abrir]');
  control(`${et}: tocar un punto abre su globo con «Abrir la ficha»`, !!globo, '');
  if (globo) {
    await pg.click('.leaflet-popup [data-abrir]'); await pg.waitForTimeout(600);
    control(`${et}: desde el globo se abre la ficha (y «atrás» vuelve al mapa donde estaba)`, await pg.evaluate(() => location.hash.split('?')[0] === '#expedientes' && !!document.querySelector('#filas tr.det')), '');
    await pg.goBack({ waitUntil: 'commit' }).catch(() => {}); await pg.waitForTimeout(600); await listo(pg, 8000); E = await estado(pg);
    control(`${et}: … y al volver, el mapa sigue de cerca en Río Cuarto`, await pg.evaluate(() => location.hash.split('?')[0]) === '#mapa' && E.nivel === 3 && E.lugar.dep === 'RIO CUARTO', `${E.nivel} ${E.lugar.dep}`);
  }
  // 8. Pantalla completa, con la miga a la vista.
  await pg.click('#btnMapaCompleto'); await pg.waitForTimeout(600);
  const comp = await pg.evaluate(() => ({ si: document.fullscreenElement === document.getElementById('panelMapa') || document.getElementById('panelMapa').classList.contains('completo'), miga: !document.querySelector('#mapa .mn-miga').classList.contains('oculto') }));
  control(`${et}: la pantalla completa sigue andando, con la miga a la vista`, comp.si && comp.miga, JSON.stringify(comp));
  await foto(pg, o, `${et}_completa`);
  await pg.goBack({ waitUntil: 'commit' }).catch(() => {}); await pg.waitForTimeout(600);
  // 9. «Ver en el mapa» desde la lista: de cerca, con su globo.
  await pg.click('nav a.item[data-vista="expedientes"]'); await pg.waitForTimeout(400);
  await pg.click('#filtros .chip[data-f="TODOS"]'); await pg.waitForTimeout(300);
  const conMapa = await pg.$eval('#filas .ver-mapa:not(.sin-ubicar)', a => a.dataset.verMapa);
  await pg.evaluate(h => document.querySelector(`#filas .ver-mapa[data-ver-mapa="${h}"]`).click(), conMapa); await pg.waitForTimeout(900); await listo(pg, 8000);
  E = await estado(pg);
  control(`${et}: «Ver en el mapa» desde la lista lleva a su lugar, de cerca, y abre su globo`, await pg.evaluate(() => location.hash.split('?')[0]) === '#mapa' && E.nivel === 3 && await pg.isVisible('.leaflet-popup'), `${E.nivel} ${E.lugar.dep}`);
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
 * Lo que se ve, contado acá con los datos inventados y el recuadro del mapa: cada uno con coordenadas y departamento, por su
 * parcela o por el punto de su localidad, que cae en el recuadro; con «Solo elegibles» solo los elegibles. filtro: el Resultado puesto.
 */
async function esperadoVisible(pg, D, filtro, todos) {
  const E = await estado(pg), [S, W, N, Es] = E.vista, dentro = (la, lo) => la >= S && la <= N && lo >= W && lo <= Es;
  const res = await pg.evaluate(([D]) => D.registros.map(r => { const c = window.PierriCore.clasificar(r.derivado); return [r.hash, c === 'NO_APLICA' ? 'NO_APLICA' : /^ELEGIBLE/.test(c) ? 'ELEGIBLE' : /^NO_ELEGIBLE/.test(c) ? 'NO_ELEGIBLE' : 'SIN_DATO']; }), [D]);
  const grupo = new Map(res), pasa = r => !filtro || grupo.get(r.hash) === filtro;
  const regs = D.registros.filter(pasa), conCoord = regs.filter(r => r.derivado.geo.lat != null), sin = regs.length - conCoord.length, sel = new Set();
  for (const r of conCoord) if (r.derivado.geo.dep_nombre && (todos || filtro || grupo.get(r.hash) === 'ELEGIBLE') && dentro(r.derivado.geo.lat, r.derivado.geo.lon)) sel.add(r.hash);
  return { sel, sin, E };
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
  const lugar = await pg.evaluate(() => { const b = document.getElementById('expCsvMapa'), k = document.getElementById('expKml'), r = b.getBoundingClientRect();
    return { pie: !!b.closest('#v-mapa .panel-lugar .pie-panel'), junto: b.previousElementSibling === k, clases: b.className === k.className, icono: b.querySelector('svg').outerHTML === k.querySelector('svg').outerHTML, der: r.right, ancho: innerWidth, alto: r.height }; });
  control(`${et}: el botón está en el pie, debajo del panel, al lado de «Bajar para Google Maps», con su estilo y su ícono`, lugar.pie && lugar.junto && lugar.clases && lugar.icono && lugar.alto > 0 && lugar.der <= lugar.ancho, JSON.stringify(lugar));
  // 1. Toda la provincia, con «Solo elegibles»: los elegibles que caen en el recuadro.
  let B = await contarBoton(pg), X = await esperadoVisible(pg, D, null, false);
  control(`${et}: en la provincia, con «Solo elegibles», N es lo que cae en el recuadro (contado aparte)`, B.n === X.sel.size && B.n > 0 && !B.apagado, `${B.n} / ${X.sel.size}`);
  control(`${et}: el cartel dice cuántos sin ubicar no entran`, X.sin > 0 && B.title.includes(`No entran los ${X.sin.toLocaleString('es-AR')} sin ubicar`), B.title);
  let C = await bajar(pg, '#expCsvMapa');
  const lista = await bajar(pg, '#expCsv');
  const esperados = new Set([...X.sel].map(h => porHash.get(h))), sinCoord = new Set(D.registros.filter(r => r.derivado.geo.lat == null).map(r => r.derivado.expediente));
  control(`${et}: el .csv trae exactamente esos expedientes, ninguno sin ubicar`, C.exps.length === esperados.size && C.exps.every(e => esperados.has(e)) && !C.exps.some(e => sinCoord.has(e)), `${C.exps.length} / ${esperados.size}`);
  control(`${et}: … en el orden de la lista y con las columnas de «Bajar en Excel»`, JSON.stringify(C.exps) === JSON.stringify(lista.exps.filter(e => esperados.has(e))) && JSON.stringify(C.cab) === JSON.stringify(lista.cab), C.cab.slice(0, 3).join(';'));
  control(`${et}: el nombre del archivo, sin departamento a la vista`, C.nombre === `expedientes_mapa_${hoy}.csv`, C.nombre);
  const nProv = B.n;
  // 2. «Todos»: suma los demás.
  await pg.click('#mgModo [data-modo="t"]'); await listo(pg); B = await contarBoton(pg); X = await esperadoVisible(pg, D, null, true);
  control(`${et}: con «Todos», N suma también los no elegibles y sin fecha`, B.n === X.sel.size && B.n > nProv, `${B.n} / ${X.sel.size} (elegibles ${nProv})`);
  await pg.click('#mgModo [data-modo="e"]');
  // 3. Acercarse a Capital: N cambia y es lo de la parte que se ve.
  await pg.evaluate(() => window.PierriMapaGrande.acercar(-31.40, -64.20, 12)); await pg.waitForTimeout(900); await listo(pg, 8000);
  B = await contarBoton(pg); X = await esperadoVisible(pg, D, null, false);
  control(`${et}: al acercarse a Capital, N cambia y es lo de la parte que se ve`, B.n === X.sel.size && B.n !== nProv && B.n > 0, `${B.n} / ${X.sel.size} (provincia ${nProv})`);
  // 4. Con «Elegibles» (filtro), y corriendo el mapa: cuenta de nuevo, sin llamar a nada.
  await pg.click('#filtros .chip[data-f="ELEGIBLE"]'); await pg.waitForTimeout(400); await listo(pg, 8000);
  B = await contarBoton(pg); X = await esperadoVisible(pg, D, 'ELEGIBLE', false);
  control(`${et}: con el filtro «Elegibles», N es lo elegible que se ve`, B.n === X.sel.size && B.n > 0, `${B.n} / ${X.sel.size}`);
  const est = await estado(pg), pnom = est.lugar.dep && est.nivel > 1 ? est.lugar.dep.toLowerCase() : '';
  C = await bajar(pg, '#expCsvMapa');
  control(`${et}: el .csv con «Elegibles» trae esos, y el nombre dice el resultado${pnom ? ' y el departamento' : ''}`, C.exps.length === X.sel.size && C.exps.every(e => [...X.sel].some(h => porHash.get(h) === e)) && C.nombre === `expedientes_mapa_elegibles${pnom ? '_' + pnom : ''}_${hoy}.csv`, C.nombre);
  const antes = B.n;
  await pg.evaluate(() => window.PierriMapaGrande.correr(Math.round(document.getElementById('mapa').clientWidth * 0.45), 0)); await pg.waitForTimeout(500); await listo(pg);
  const sinLlamar = numBoton(await pg.textContent('#expCsvMapa')); X = await esperadoVisible(pg, D, 'ELEGIBLE', false);
  control(`${et}: al correr el mapa, N se actualiza solo y coincide con el recuento`, sinLlamar === X.sel.size && sinLlamar !== antes, `${antes} → ${sinLlamar} / ${X.sel.size}`);
  await foto(pg, o, `${et.replace(/ · .*/, '')}_excel_visible`);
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
  await pg.waitForFunction(() => window.PierriMapaGrande && window.PierriMapaGrande.listo() && document.getElementById('mapa').querySelector('.rs-pd') && window.PierriMapaGrande.estado().nums.length === 26, null, { timeout: 15000, polling: 'raf' });
  const tEntrar = Date.now() - t0; await pg.waitForTimeout(300);
  let E = await estado(pg), largas = await pg.evaluate(() => window.__largas.splice(0));
  control('50.000: entrar al mapa no traba (la provincia con los números, sin tareas largas de más de 600 ms)', E.nPts === 0 && E.nivel === 1 && largas.every(x => x < 600) && tEntrar < 2500, `${tEntrar} ms · tareas largas: ${largas.join(', ') || 'ninguna'}`);
  // Los círculos de toda la provincia (nivel 2) y después Córdoba de cerca (7.500 puntos).
  const t1 = Date.now(); await pg.evaluate(() => window.PierriMapaGrande.acercar(-32.2, -64.2, 8.6));
  await pg.waitForFunction(() => window.PierriMapaGrande.listo(), null, { timeout: 10000, polling: 'raf' }); const tCirc = Date.now() - t1; E = await estado(pg);
  control('50.000: los círculos de las localidades de toda la zona aparecen en menos de 1 s', E.nivel === 2 && E.circ.length >= 5 && tCirc < 1000, `${tCirc} ms · ${E.circ.length} círculos`);
  const cc = E.circ.find(c => /cordoba/i.test(c.nombre));
  const tc = Date.now(); await tocarXY(pg, cc.x, cc.y);
  await pg.waitForFunction(() => { const M = window.PierriMapaGrande, e = M.estado(); return e.nivel === 3 && M.listo() && e.nPts > 0; }, null, { timeout: 10000, polling: 'raf' });
  const tAbrir = Date.now() - tc; await pg.waitForTimeout(300);
  E = await estado(pg); largas = await pg.evaluate(() => window.__largas.splice(0));
  control('50.000: Córdoba se abre de cerca en menos de 1 s (7.500 puntos dibujados), sin trabar', tAbrir < 1000 && E.nPts === 7500 && E.refs.some(r => r.chip && /^\+3\.750 sin ubicación exacta$/.test(r.chip)) && largas.every(x => x < 400),
    `${tAbrir} ms del clic a los puntos · ${E.nPts} puntos · tareas largas: ${largas.join(', ') || 'ninguna'} · chip ${(E.refs.find(r => r.chip) || {}).chip}`);
  // Mover el mapa con 7.500 puntos: cada movimiento rehace el dibujo sin trabar.
  const tm = await pg.evaluate(() => { const t = performance.now(); for (let i = 0; i < 5; i++) { window.PierriMapaGrande.correr(120, 40); } return performance.now() - t; });
  control('50.000: correr el mapa con 7.500 puntos a la vista cuesta poco (5 corrimientos en menos de 400 ms)', tm < 400, `${Math.round(tm)} ms`);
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
