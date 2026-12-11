#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — medición de la lectura de documentos por texto
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/medir_documentos.js — corre en Node, sobre expedientes INVENTADOS (pruebas/generar_expedientes.js con
 * --por-pagina y --documentos), las dos pasadas gratis del disco: primero el diagnóstico (pierri_disco.js), como lo hace
 * la web, y después la lectura de los documentos por texto (pierri_documentos.js), que vuelve a abrir solo las páginas
 * con texto útil. Mide cuánto tarda cada una, cuántos archivos y páginas vuelve a abrir la segunda, y cuántas páginas
 * quedarían para la IA; compara los tipos, las fechas, sus roles y las coincidencias con la verdad del manifiesto, y
 * muestra el punto 15 del resumen (pasado por su control). Proyecta los tiempos a la entrega de SIPO.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/medir_documentos.js --generar 60 --semilla 1         la arma en una carpeta temporal y la borra al final
 *   node pruebas/medir_documentos.js --carpeta C:\pruebas\docs        una carpeta que armó generar_expedientes.js
 *   además: --ppp 150 (con --generar: imágenes más pesadas, como el escáner) · --callado (sin el resumen)
 * Termina con 0 si los aciertos llegan a lo esperado (ver UMBRALES), y con 1 si no.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const D = require('../pierri_disco.js');
const Docs = require('../pierri_documentos.js');
const T = require('../pierri_tomos.js');
const X = require('../pierri_texto.js');
const S = require('../pierri_sia.js');

// Lo mínimo que tiene que acertar sobre lo inventado (no es la calidad sobre el disco real: esa la dice el piloto).
const UMBRALES = { tipo: 0.9, fecha: 0.85, rol: 0.8, persona: 0.9 };
// La entrega de SIPO (docs/DISENO_embudo_disco.md §1.3).
const SIPO = { expedientes: 35007, archivos: 1492065 };

function recorrer(dir, base, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) recorrer(path.join(dir, e.name), rel, out);
    else if (rel !== 'manifiesto.json') out.push({ ruta: rel, abs: path.join(dir, e.name), tamano: fs.statSync(path.join(dir, e.name)).size });
  }
  return out;
}

/**
 * Lo extraído contra la verdad del manifiesto, de un expediente: por cada documento verdadero, si hay un documento
 * extraído en su página, si es del mismo tipo, si están sus fechas (y con el mismo rol) y si dice que menciona a la persona
 * y la dirección. offset: la página del registro donde empieza este expediente (0).
 * @returns {{ docs, tipo, fechas, fechaOk, rolOk, persona, personaOk, direccion, direccionOk, cuenta, cuentaOk, de_mas, fallas: string[] }}
 */
function evaluar(regDocs, fila) {
  const x = { docs: 0, tipo: 0, fechas: 0, fechaOk: 0, rolOk: 0, persona: 0, personaOk: 0, direccion: 0, direccionOk: 0, cuenta: 0, cuentaOk: 0, de_mas: 0, fallas: [] };
  const docs = (regDocs && regDocs.docs) || [];
  const verdad = fila.documentos || [];
  const enPagina = p => docs.find(d => d.t !== 'SIN_TEXTO' && d.d <= p && p <= d.h);
  for (const v of verdad) {
    x.docs++;
    const d = enPagina(v.pagina - 1);
    if (d && d.t === v.tipo) x.tipo++; else x.fallas.push(`página ${v.pagina}: ${v.tipo}, leído ${d ? d.t : 'nada'}`);
    for (const f of v.fechas || []) {
      x.fechas++;
      const hay = d && (d.f || []).filter(y => y[0] === f.fecha);
      if (hay && hay.length) { x.fechaOk++; if (hay.some(y => y[2] === f.rol)) x.rolOk++; else x.fallas.push(`página ${v.pagina}: la fecha ${f.fecha} con rol ${hay.map(y => y[2]).join('/')}, tendría que ser ${f.rol}`); }
      else x.fallas.push(`página ${v.pagina} (${v.tipo}): no encontró la fecha ${f.fecha} (${f.rol})`);
    }
    if (v.persona) { x.persona++; if (d && d.p === 's') x.personaOk++; else x.fallas.push(`página ${v.pagina}: no reconoció a la persona (${d ? d.p : '—'})`); }
    if (v.direccion) { x.direccion++; if (d && d.i && d.i.d === 's') x.direccionOk++; }
    if (v.cuenta) { x.cuenta++; if (d && d.i && d.i.c === 's') x.cuentaOk++; }
  }
  // Documentos de los que aporta el rogante en páginas donde la verdad no tiene ninguno.
  const paginasVerdad = new Set(verdad.map(v => v.pagina - 1));
  for (const d of docs) if (Docs.esAporte(d.t) && ![...paginasVerdad].some(p => d.d <= p && p <= d.h)) { x.de_mas++; x.fallas.push(`páginas ${d.d + 1} a ${d.h + 1}: leído ${d.t}, y ahí no hay ninguno de esos`); }
  return x;
}
const sumar = (a, b) => { for (const k of Object.keys(b)) if (typeof b[k] === 'number') a[k] = (a[k] || 0) + b[k]; return a; };
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + ' %' : '—');
const percentil = (l, p) => { const v = l.slice().sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, Math.max(0, Math.ceil(p / 100 * v.length) - 1))] : 0; };

/** Las dos pasadas sobre una carpeta. Devuelve { registros, docs, medidas } y escribe lo medido. */
async function medir(carpeta, o) {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const PDFLib = require('pdf-lib');
  const man = JSON.parse(fs.readFileSync(path.join(carpeta, 'manifiesto.json'), 'utf8'));
  const porCarpeta = new Map(man.archivos.filter(x => x.carpeta).map(x => [x.archivo.split('/').pop(), x]));
  const todos = recorrer(carpeta, '', []);
  const unidades = D.unidadesDe(todos).unidades;
  const deps = { pdfjsLib, PDFLib, T, X, S, D, digest: b => new Uint8Array(crypto.createHash('sha1').update(b).digest()), opcionesPdfjs: { useSystemFonts: true } };
  const leerArchivo = abs => async () => { const t = performance.now(); const b = fs.readFileSync(abs); return { bytes: new Uint8Array(b), msLeer: performance.now() - t }; };
  // 1. El diagnóstico, como en la web.
  const registros = [];
  let t0 = Date.now();
  for (const u of unidades) {
    const reg = u.carpeta
      ? await D.diagnosticarCarpeta({ ruta: u.ruta, archivos: u.archivos.map(f => ({ nombre: f.ruta.split('/').pop(), ruta: f.ruta, tamano: f.tamano, leer: leerArchivo(f.abs) })) }, deps)
      : await D.diagnosticarPdf({ bytes: fs.readFileSync(u.archivos[0].abs), ruta: u.archivos[0].ruta, tamano: u.archivos[0].tamano }, deps);
    registros.push({ reg, u });
  }
  const msDiag = Date.now() - t0;
  // 2. Los documentos: solo las páginas con texto útil, de los archivos que las tienen.
  const docs = [], suma = {}, fallas = [];
  let archivosAbiertos = 0, archivosTotales = 0, paginasLeidas = 0, paginasTotales = 0;
  t0 = Date.now();
  for (const { reg, u } of registros) {
    if (reg.estado !== 'ok') continue;
    const fila = u.carpeta ? porCarpeta.get(u.ruta.split('/').pop()) : null;
    const conocido = fila && fila.conocido ? Docs.conocidoDe([fila.conocido]) : null;
    const pags = D.paginasDe(reg), plan = Docs.planLectura(reg, pags);
    archivosTotales += u.archivos.length; paginasTotales += pags.length;
    let rd;
    if (!plan.necesarias.length) rd = Docs.sinAbrir(reg, deps);
    else {
      const archivos = plan.todos ? u.archivos.map(f => ({ leer: leerArchivo(f.abs) }))
        : plan.archivos.map(a => Object.assign({}, a, { leer: leerArchivo(u.archivos[a.k].abs) }));
      rd = await Docs.leerExpediente({ registro: reg, archivos, conocido, plan }, deps);
    }
    archivosAbiertos += rd.archivos_leidos || 0; paginasLeidas += rd.leidas || 0;
    docs.push(rd);
    if (fila) { const e = evaluar(rd, fila); sumar(suma, e); for (const f of e.fallas) fallas.push(`${fila.caso} ${fila.expediente}: ${f}`); }
  }
  const msDocs = Date.now() - t0;
  const n = registros.length, nOk = docs.length;
  const sinTexto = docs.reduce((s, r) => s + (r.sin_texto || 0), 0);
  console.log(`Expedientes inventados: ${n} (${todos.filter(f => /\.pdf$/i.test(f.ruta)).length} PDF, ${paginasTotales} páginas), Node ${process.versions.node}, ${os.cpus().length} núcleos, un proceso.`);
  console.log(`  1. Diagnóstico (lo que Balta ya está corriendo): ${(msDiag / 1000).toFixed(1)} s · ${(msDiag / n).toFixed(0)} ms por expediente`);
  console.log(`  2. Documentos por texto: ${(msDocs / 1000).toFixed(1)} s · ${(msDocs / Math.max(1, nOk)).toFixed(0)} ms por expediente (mediana ${percentil(docs.map(r => r.ms.total), 50)} ms, percentil 90 ${percentil(docs.map(r => r.ms.total), 90)} ms)`
    + ` · vuelve a abrir ${archivosAbiertos} de ${archivosTotales} archivos (${pct(archivosAbiertos, archivosTotales)}) y ${paginasLeidas} de ${paginasTotales} páginas (${pct(paginasLeidas, paginasTotales)})`);
  console.log(`     relación con el diagnóstico: ${(msDocs / Math.max(1, msDiag) * 100).toFixed(0)} % del tiempo`);
  const hDocs = msDocs / Math.max(1, nOk) * SIPO.expedientes / 3.6e6, hDiag = msDiag / n * SIPO.expedientes / 3.6e6;
  console.log(`     proyección a la entrega de SIPO (${SIPO.expedientes} expedientes), con un proceso: diagnóstico ${hDiag.toFixed(1)} h · documentos ${hDocs.toFixed(1)} h (sin la lectura del disco externo)`);
  console.log(`  3. Páginas sin texto útil (irían a la IA si se autoriza): ${sinTexto} de ${paginasTotales} (${pct(sinTexto, paginasTotales)}) · proyectado a ${SIPO.archivos} archivos: unas ${Math.round(sinTexto / Math.max(1, paginasTotales) * SIPO.archivos)}`);
  console.log(`  4. Contra la verdad del manifiesto: ${suma.docs || 0} documentos con texto · tipo ${pct(suma.tipo, suma.docs)} · fecha ${pct(suma.fechaOk, suma.fechas)} · fecha con su rol ${pct(suma.rolOk, suma.fechas)}`
    + ` · persona ${pct(suma.personaOk, suma.persona)} · dirección ${pct(suma.direccionOk, suma.direccion)} · cuenta ${pct(suma.cuentaOk, suma.cuenta)} · de más: ${suma.de_mas || 0}`);
  const medidas = { msDiag, msDocs, n, nOk, archivosAbiertos, archivosTotales, paginasLeidas, paginasTotales, sinTexto, suma, hDocs, hDiag };
  return { registros: registros.map(x => x.reg), docs, medidas, fallas, man };
}

async function main() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) {
    const c = a[k].replace(/^--/, '');
    if (['carpeta', 'generar', 'semilla', 'ppp'].includes(c) && a[k + 1] != null && !a[k + 1].startsWith('--')) o[c] = a[++k]; else o[c] = true;
  }
  let carpeta = o.carpeta, tmp = null;
  if (!carpeta && o.generar) {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-docs-'));
    carpeta = tmp;
    const G = require('./generar_expedientes.js');
    const t = Date.now();
    await G.generar({ salida: carpeta, cantidad: Number(o.generar === true ? 40 : o.generar), semilla: Number(o.semilla || 1), ppp: Number(o.ppp || 40), porPagina: true, documentos: true });
    console.log(`Generados en ${((Date.now() - t) / 1000).toFixed(1)} s.`);
  }
  if (!carpeta) { console.error('Falta la carpeta: node pruebas/medir_documentos.js --generar 60 [--semilla 1] [--ppp 150] | --carpeta <carpeta>'); return 2; }
  try {
    const { docs, medidas, fallas, registros } = await medir(carpeta, o);
    const s = medidas.suma;
    // El punto 15 del resumen, con el corte de fábrica, y su control.
    const lineas = Docs.lineasResumen(docs, { limite: '2006-01-01', mirados: registros.filter(r => r.estado === 'ok').length, totalExpedientes: SIPO.expedientes, precios: D.PRECIOS, tokens: D.TOKENS });
    const texto = '15. Documentos leídos por texto (gratis, sin IA)\n' + lineas.join('\n');
    const control = D.controlResumen(texto);
    if (!o.callado) console.log('\n' + texto + '\n');
    console.log(`Control del resumen: ${control.ok ? 'pasa' : 'NO PASA: ' + control.problemas.join(' · ')}.`);
    const bien = s.docs && s.tipo / s.docs >= UMBRALES.tipo && s.fechaOk / s.fechas >= UMBRALES.fecha && s.rolOk / s.fechas >= UMBRALES.rol && s.personaOk / s.persona >= UMBRALES.persona && control.ok;
    if (fallas.length) console.log(`\nLo que no coincide con la verdad (${fallas.length}${fallas.length > 40 ? ', los primeros 40' : ''}):\n  ` + fallas.slice(0, 40).join('\n  '));
    console.log(bien ? '\nLlega a lo esperado.' : '\nNO LLEGA a lo esperado (' + JSON.stringify(UMBRALES) + ').');
    return bien ? 0 : 1;
  } finally { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); }
}

if (require.main === module) main().then(c => process.exit(c)).catch(e => { console.error('No se pudo medir: ' + (e && e.stack || e)); process.exit(1); });
module.exports = { evaluar, medir, UMBRALES };
