#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — medición del diagnóstico del disco
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/medir_diagnostico.js — corre el diagnóstico del disco (pierri_disco.js) en Node sobre una carpeta de
 * expedientes INVENTADOS (pruebas/generar_expedientes.js), mide cuánto tarda y cuánta memoria usa, lo compara con el
 * manifiesto del generador (la resolución donde estaba, la declaración jurada, las clases de página…) y muestra el
 * resumen del §6.4 del diseño, después de pasarlo por su control. Sin datos de nadie: la planilla y el listado de SIPO
 * que cruza también son inventados, armados del manifiesto.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/medir_diagnostico.js --carpeta C:\pruebas\disco      una carpeta que armó generar_expedientes.js
 *   node pruebas/medir_diagnostico.js --generar 200 --semilla 1       la arma en una carpeta temporal y la borra al final
 *   además: --listado (cruza un listado de SIPO inventado) · --sin-planilla · --muestra 50 (solo la muestra rápida, de
 *           expedientes) · --callado (sin el resumen, solo los tiempos y las diferencias) · --por-pagina y --sin-prefijo
 *           (con --generar: la entrega de SIPO, un PDF por cara en una carpeta por expediente) · --ppp 150 (con --generar:
 *           imágenes más pesadas) · --procesos 3 (mide además la misma carpeta con 3 procesos a la vez, como «Rápido»)
 * Cada expediente en carpeta de páginas se mira con diagnosticarCarpeta, como en la web; los demás PDF, uno por uno.
 * Termina con código 0 si todo coincide con el manifiesto, y con 1 si algo no coincide (dice qué).
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const D = require('../pierri_disco.js');
const T = require('../pierri_tomos.js');
const X = require('../pierri_texto.js');
const S = require('../pierri_sia.js');

// ───────────────────────────── La planilla y el listado, inventados del manifiesto ─────────────────────────────
/**
 * Una planilla de trámites inventada para los expedientes del manifiesto, siempre igual para el mismo manifiesto (sale
 * de la cuenta FNV del expediente): con resolución si el expediente la tiene; uno de cada veinte, anulado o archivado;
 * uno de cada trece, fuera de la planilla; y a uno de cada diez se le cambian el número y la fecha de la resolución, para
 * que la contraprueba diga que no coinciden. Suma cinco expedientes que no están en el disco.
 * @returns {Map<string, {grupo, borde, sin_fecha, numero_res, fecha_res, alterada}>}
 */
function planillaInventada(man) {
  const mapa = new Map();
  for (const a of man.archivos) {
    if (!a.expediente || mapa.has(a.expediente)) continue;
    const h = D.fnv1a(a.expediente);
    if (h % 13 === 0) continue;
    // La resolución del expediente, aunque esté en otro archivo (el partido).
    const res = (man.archivos.find(b => b.expediente === a.expediente && b.resolucion) || {}).resolucion;
    const fila = { grupo: h % 20 === 0 ? 'cerrado' : res ? 'con_resolucion' : 'sin_resolucion', borde: h % 7 === 0, sin_fecha: false,
      numero_res: null, fecha_res: null, alterada: false };
    if (fila.grupo === 'sin_resolucion') fila.sin_fecha = h % 11 === 0;
    if (fila.grupo === 'con_resolucion') {
      fila.alterada = h % 10 === 3;
      fila.numero_res = h % 10 === 5 ? null : fila.alterada ? String(Number(res.numero) + 1) : res.numero;
      const [dd, mm, aa] = res.fecha.split('/');
      fila.fecha_res = `${dd}/${mm}/${fila.alterada ? Number(aa) + 1 : aa}`;
    }
    mapa.set(a.expediente, fila);
  }
  // Los tres «con resolución» traen número y fecha: en la planilla de verdad (y en el Excel que arma la prueba del panel),
  // con resolución quiere decir eso.
  for (let k = 0; k < 5; k++) {
    mapa.set(`0535-18${String(k).padStart(4, '0')}/2010`, k < 3 ? { grupo: 'con_resolucion', borde: false, sin_fecha: false, numero_res: String(100 + k), fecha_res: '15/06/2012', alterada: false }
      : { grupo: 'sin_resolucion', borde: false, sin_fecha: false, numero_res: null, fecha_res: null, alterada: false });
  }
  return mapa;
}
/**
 * Un listado de SIPO inventado, como Excel (con la librería xlsx): un título suelto arriba, los títulos de las columnas
 * con tildes, el expediente escrito de dos maneras, el nombre del archivo, las páginas, una columna «FALLO» y una de
 * observaciones vacía. Lleva los archivos sin número en el nombre; deja afuera uno de cada diecisiete de los demás, y
 * suma tres expedientes que no están en el disco.
 * @returns {Buffer} el .xlsx
 */
function listadoInventado(man, XLSX) {
  const filas = [['Listado de expedientes digitalizados (INVENTADO para pruebas)'], [],
    ['N° de Expediente', 'Nombre del archivo', 'Cant. Páginas', 'FALLO', 'Observaciones']];
  for (const a of man.archivos) {
    if (!a.expediente) continue;
    if (a.nombre && a.nombre.trae_expediente && D.fnv1a(a.archivo) % 17 === 0) continue;
    const e = D.fnv1a(a.expediente) % 2 ? a.expediente : a.expediente.replace('/', '-');
    // Una carpeta de páginas, con su ruta (como la columna PATH_IMAGENES del listado de SIPO).
    filas.push([e, a.carpeta ? a.archivo + '/' : a.archivo.split('/').pop(), a.paginas || null, a.resolucion ? 'SI' : null, null]);
  }
  for (let k = 0; k < 3; k++) filas.push([`0535-17${String(k).padStart(4, '0')}/2011`, `documento_${k}.pdf`, 40, null, null]);
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet([['Notas'], ['Hoja de prueba']]), 'Notas');
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'Listado');
  return XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' });
}

// ───────────────────────────── Lo que el manifiesto dice que tendría que salir ─────────────────────────────
const CAMPOS = new Set(['v', 'ruta', 'nombre', 'tamano', 'fechaMod', 'huella', 'estado', 'ms', 'expediente', 'exp_de', 'exp_texto_distinto',
  'carpeta', 'firma', 'archivos', 'archivos_mal',
  'planilla', 'en_listado', 'en_muestra', 'version_pdf', 'perfil_error', 'error', 'paginas', 'paginas_error', 'paginas_leidas', 'productor',
  'con_titulo', 'con_autor', 'con_asunto', 'clase', 'pp', 'resolucion', 'tramite', 'cedulas', 'ddjj', 'doc_fecha',
  'ddjj_leida',   // la declaración jurada leída por texto: solo fechas, números y la regla (pierri_disco.js)
  'procesos']);   // procesos: los que miraban a la vez (lo pone la web)
const textosLargos = v => (typeof v === 'string' ? (v.length > 40 ? 1 : 0) : v && typeof v === 'object' ? Object.values(v).reduce((s, x) => s + textosLargos(x), 0) : 0);
const ESTADO_DE_APERTURA = { ok: 'ok', danado: 'danado', con_clave: 'con_contrasena', vacio: 'vacio', no_pdf: 'no_pdf', truncado: 'danado' };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const conjunto = l => JSON.stringify([...l].sort((a, b) => a - b));
/** Las páginas en blanco que el diagnóstico puede ver: con JPEG, la foja en blanco pesa casi lo mismo que una escrita. */
const blancoVisible = a => (a.imagenes === 'png' ? a.en_blanco || [] : []);
/** Las páginas que cuentan para «fin», «k» y la clase del archivo: ni vacías ni en blanco (de las que se pueden ver). */
function llenasDe(a) {
  const fuera = new Set([...(a.vacias || []), ...blancoVisible(a)]);
  return Array.from({ length: a.paginas }, (_, i) => !fuera.has(i + 1));
}
function claseEsperada(a) {
  const llenas = llenasDe(a), sinTexto = new Set(a.sin_texto || []);
  let n = 0, u = 0;
  llenas.forEach((v, i) => { if (v) { n++; if (!sinTexto.has(i + 1)) u++; } });
  if (!n || !u) return 'SIN_TEXTO';
  return u / n >= D.CON_TEXTO_PROPORCION ? 'CON_TEXTO' : 'PARCIAL';
}

/** Compara el registro de un archivo con su fila del manifiesto. Devuelve la lista de diferencias. */
function comparar(reg, a, ctx) {
  const dif = [], mal = (cond, que) => { if (!cond) dif.push(que); };
  mal(reg.estado === ESTADO_DE_APERTURA[a.apertura], `estado ${reg.estado}, tendría que ser ${ESTADO_DE_APERTURA[a.apertura]}`);
  if (a.carpeta) mal(/^[0-9a-f]{16}$/.test(reg.huella || '') && reg.carpeta === true && reg.archivos === a.archivos.length && reg.firma === D.firmaCarpeta(a.archivos),
    'la carpeta: huella, firma o cantidad de archivos');
  else mal(reg.huella === ctx.hash(ctx.bytes), 'la huella no es la del kit (pierri_lector.js)');
  mal(JSON.stringify(reg.archivos_mal || null) === JSON.stringify(a.archivos_mal || null), `archivos que no se pudieron mirar ${JSON.stringify(reg.archivos_mal)}, tendrían que ser ${JSON.stringify(a.archivos_mal)}`);
  // Del PDF, solo cifras y etiquetas: ningún campo fuera de la lista, y ningún texto largo salvo la ruta y las páginas.
  const extra = Object.keys(reg).filter(k => !CAMPOS.has(k));
  mal(!extra.length, `el registro trae campos que no son del diagnóstico: ${extra.join(', ')}`);
  mal(textosLargos(Object.assign({}, reg, { ruta: '', nombre: '', pp: '' })) === 0, 'el registro trae un texto de más de 40 caracteres');
  // El expediente: del nombre, del listado o de la carátula.
  const trae = a.nombre && a.nombre.trae_expediente, deDonde = a.carpeta ? 'ruta' : 'nombre';
  const deListado = !trae && ctx.listado && ctx.listado(reg.nombre, reg.ruta);
  if (trae) mal(reg.expediente === a.expediente && reg.exp_de === deDonde, `expediente ${reg.expediente} (${reg.exp_de}), tendría que salir del ${deDonde === 'ruta' ? 'nombre de la carpeta' : 'nombre'}`);
  else if (deListado) mal(reg.expediente === a.expediente && reg.exp_de === 'listado', `expediente ${reg.expediente} (${reg.exp_de}), tendría que salir del listado`);
  else if (a.apertura === 'ok' && !(a.sin_texto || []).includes(1)) mal(reg.expediente === a.expediente && reg.exp_de === 'texto', `expediente ${reg.expediente} (${reg.exp_de}), tendría que salir de la carátula`);
  else mal(reg.expediente == null || (reg.expediente === a.expediente && reg.exp_de === 'texto'), `expediente ${reg.expediente}, no tendría que haber salido`);
  if (reg.expediente) mal(reg.en_muestra === S.enMuestra(reg.expediente), 'en_muestra no es el de enMuestra');
  if (ctx.planilla) {
    const f = reg.expediente ? ctx.planilla.get(reg.expediente) || null : null;
    mal(igual(reg.planilla, f ? { grupo: f.grupo, borde: f.borde, sin_fecha: f.sin_fecha } : null), 'el grupo de la planilla no es el que corresponde');
  }
  if (a.apertura !== 'ok') return dif;

  mal(reg.paginas === a.paginas, `${reg.paginas} páginas, tendrían que ser ${a.paginas}`);
  mal(reg.version_pdf === a.version_pdf, `versión ${reg.version_pdf}, tendría que ser ${a.version_pdf}`);
  mal(reg.productor === a.productor, `programa ${reg.productor}, tendría que ser ${a.productor}`);
  mal(reg.con_titulo === a.con_titulo && reg.con_autor === false && reg.con_asunto === false, 'título, autor o asunto mal');
  mal(!reg.perfil_error && !reg.paginas_error, `sin perfil o con páginas que no se leen (${reg.perfil_error || ''} ${reg.paginas_error || ''})`);
  const pags = D.paginasDe(reg);
  mal(pags.length === a.paginas, 'las páginas empaquetadas no son tantas como el archivo');
  if (pags.length !== a.paginas) return dif;
  const sinTexto = pags.map((p, i) => (p.calidad < 2 ? i + 1 : 0)).filter(Boolean);
  mal(igual(sinTexto, a.sin_texto || []), `páginas sin texto útil ${JSON.stringify(sinTexto)}, tendrían que ser ${JSON.stringify(a.sin_texto)}`);
  const vacias = pags.map((p, i) => (p.clase === 'VACIA' ? i + 1 : 0)).filter(Boolean);
  mal(igual(vacias, a.vacias || []), `páginas vacías ${JSON.stringify(vacias)}, tendrían que ser ${JSON.stringify(a.vacias)}`);
  const soloTexto = pags.map((p, i) => (p.clase === 'TEXTO' ? i + 1 : 0)).filter(Boolean);
  mal(a.carpeta ? soloTexto.length <= 1 : soloTexto.every(p => p === a.paginas), `páginas solo de texto ${JSON.stringify(soloTexto)}: solo puede ser la constancia de la última foja`);
  // Las caras, del nombre de cada archivo: en una carpeta de páginas, una por archivo.
  if (a.carpeta && a.archivos.length > 1) {
    const lados = pags.map(p => p.lado), esperado = a.archivos.map(n => (/Frente/.test(n) ? 'frente' : 'dorso'));
    if (!a.archivos_mal) mal(igual(lados, esperado) && pags.every(p => p.primera), `las caras ${JSON.stringify(lados.slice(0, 6))}…, tendrían que ser las de los nombres`);
  } else mal(pags.every(p => p.lado === null), 'un PDF solo no tiene caras');
  const blancas = pags.map((p, i) => (p.enBlanco ? i + 1 : 0)).filter(Boolean);
  if (a.imagenes === 'png') mal(igual(blancas, a.en_blanco || []), `en blanco ${JSON.stringify(blancas)}, tendrían que ser ${JSON.stringify(a.en_blanco)}`);
  else mal(blancas.every(p => (a.en_blanco || []).includes(p)), `en blanco ${JSON.stringify(blancas)}: alguna no lo está`);
  const rotadas = pags.map((p, i) => (p.rotacion === 90 ? i + 1 : 0)).filter(Boolean);
  mal(igual(rotadas, a.rotadas || []) && pags.every(p => p.rotacion === 0 || p.rotacion === 90), `rotadas ${JSON.stringify(rotadas)}, tendrían que ser ${JSON.stringify(a.rotadas)}`);
  const oficio = pags.map((p, i) => (p.ancho === 612 && p.alto === 1008 ? i + 1 : 0)).filter(Boolean);
  mal(igual(oficio, a.oficio || []) && pags.every((p, i) => (a.oficio || []).includes(i + 1) || (p.ancho === 595 && p.alto === 842)), `tamaño oficio ${JSON.stringify(oficio)}, tendrían que ser ${JSON.stringify(a.oficio)}`);
  const filtro = a.imagenes === 'png' ? 'FlateDecode' : 'DCTDecode';
  pags.forEach((p, i) => {
    if (p.clase === 'VACIA' || p.clase === 'TEXTO') { mal(p.imagenes === 0, `página ${i + 1}: ${p.clase} con imágenes`); return; }
    mal(p.imagenes === 1 && p.filtro === filtro && p.color === 'gris' && p.bpc === 8, `página ${i + 1}: imagen ${p.imagenes} ${p.filtro} ${p.color} ${p.bpc}, tendría que ser una ${filtro} gris de 8 bits`);
    if (!(a.oficio || []).includes(i + 1)) mal(Math.abs(p.ppp - ctx.ppp) <= 1, `página ${i + 1}: ${p.ppp} ppp, tendrían que ser ${ctx.ppp}`);
  });
  mal(reg.clase === claseEsperada(a), `clase ${reg.clase}, tendría que ser ${claseEsperada(a)}`);

  // La resolución, las cédulas, el trámite, la declaración jurada y los documentos con fecha.
  const llenas = llenasDe(a), contar = (desde, hasta) => llenas.slice(desde, hasta).filter(Boolean).length;
  const u = (a.esperado.unidades || [])[0];
  if (u) {
    const r = reg.resolucion;
    if (mal(!!r, `no encontró la resolución de las páginas ${u[0]} a ${u[1]}`), r) {
      mal(r.desde + 1 === u[0] && r.hasta + 1 === u[1], `resolución en ${r.desde + 1} a ${r.hasta + 1}, tendría que ser ${u[0]} a ${u[1]}`);
      mal(r.ordena === a.resolucion.ordena, `ordena ${r.ordena}, tendría que ser ${a.resolucion.ordena}`);
      mal(r.lectura === 'completa', `la lectura por reglas salió ${r.lectura}`);
      mal(r.fin === contar(u[1], a.paginas), `fin ${r.fin}, tendría que ser ${contar(u[1], a.paginas)}`);
      mal(r.k === contar(u[0] - 1, a.paginas), `k ${r.k}, tendría que ser ${contar(u[0] - 1, a.paginas)}`);
      const f = ctx.planilla && ctx.planilla.get(a.expediente);
      if (f && f.grupo === 'con_resolucion') mal(r.coincide === !f.alterada, `contraprueba con la planilla ${r.coincide}, tendría que ser ${!f.alterada} (número ${r.coincide_numero}, fecha ${r.coincide_fecha})`);
      else mal(r.coincide === undefined, 'contraprueba sin número ni fecha en la planilla');
    }
  } else mal(!reg.resolucion, `encontró una resolución en ${reg.resolucion && reg.resolucion.desde + 1} que no está`);
  const ced = (reg.cedulas || []).map(c => [c[0] + 1, c[1] + 1]);
  mal(igual(ced, a.esperado.cedulas || []), `cédulas ${JSON.stringify(ced)}, tendrían que ser ${JSON.stringify(a.esperado.cedulas)}`);
  mal((reg.cedulas || []).every(c => c[2] === 1), 'una cédula que transcribe la resolución no quedó marcada');
  mal((reg.tramite || 0) === (a.esperado.tramite || []).length, `resoluciones de trámite ${reg.tramite || 0}, tendrían que ser ${(a.esperado.tramite || []).length}`);
  // La declaración jurada sale de lo guardado (ddjjDe); el registro ya no la guarda.
  const dj = D.ddjjDe(reg);
  mal(reg.ddjj === undefined, 'el registro guarda la declaración jurada (tendría que salir de las marcas, con ddjjDe)');
  if (a.ddjj && a.ddjj.con_texto) {
    mal(dj && dj.pagina + 1 === a.ddjj.pagina && dj.k === contar(0, a.ddjj.pagina),
      `declaración jurada ${JSON.stringify(dj)}, tendría que ser la página ${a.ddjj.pagina} (k ${contar(0, a.ddjj.pagina)})`);
  } else mal(!dj, `encontró una declaración jurada en ${dj && dj.pagina + 1} que no está`);
  mal((reg.doc_fecha || 0) === (a.doc_fecha || []).length, `documentos con fecha ${reg.doc_fecha || 0}, tendrían que ser ${(a.doc_fecha || []).length}`);
  return dif;
}

/** Lo que tendría que decir porExpediente de cada expediente, del manifiesto. */
function situacionEsperada(filas) {
  const ok = filas.filter(a => a.apertura === 'ok');
  if (!ok.length) return 'no_abre';
  if (ok.some(a => (a.esperado.unidades || []).length)) return 'leida';
  if (!ok.some(a => (a.sin_texto || []).length < a.paginas)) return 'sin_texto';
  if (ok.some(a => (a.esperado.cedulas || []).length)) return 'solo_transcripcion';
  return ok.some(a => llenasDe(a).some((v, i) => v && (a.sin_texto || []).includes(i + 1))) ? 'no_aparece_con_paginas_sin_texto' : 'no_aparece_todo_con_texto';
}

// ───────────────────────────── La corrida ─────────────────────────────
function recorrer(dir, base, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = path.join(dir, e.name), rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) recorrer(p, rel, out);
    else if (e.isFile() && rel !== 'manifiesto.json') out.push({ ruta: rel, abs: p, tamano: fs.statSync(p).size });
  }
  return out;
}
const percentil = (l, p) => { const v = l.slice().sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, Math.max(0, Math.ceil(p / 100 * v.length) - 1))] : 0; };
const mb = b => (b / 1048576).toFixed(0) + ' MB';

async function main() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) {
    const c = a[k].replace(/^--/, '');
    // --generar sin número: los casos fijos.
    if (['carpeta', 'generar', 'semilla', 'muestra', 'ppp', 'procesos', 'parte'].includes(c) && a[k + 1] != null && !a[k + 1].startsWith('--')) o[c] = a[++k];
    else o[c] = true;
  }
  let carpeta = o.carpeta, temporal = null;
  if (!carpeta && o.generar) {
    temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-diagnostico-'));
    carpeta = temporal;
    const G = require('./generar_expedientes.js');
    const t = Date.now();
    await G.generar({ salida: carpeta, cantidad: o.generar === true ? undefined : Number(o.generar), semilla: o.semilla == null ? 1 : Number(o.semilla),
      porPagina: !!o['por-pagina'], sinPrefijo: !!o['sin-prefijo'], ppp: o.ppp ? Number(o.ppp) : undefined });
    console.log(`Generados en ${((Date.now() - t) / 1000).toFixed(1)} s, en una carpeta temporal.`);
  }
  if (!carpeta) { console.error('Falta la carpeta: node pruebas/medir_diagnostico.js --carpeta <carpeta> | --generar 200 [--semilla 1] [--listado] [--sin-planilla] [--muestra 50]'); process.exit(2); }
  try {
    return await medir(path.resolve(carpeta), o);
  } finally {
    if (temporal) fs.rmSync(temporal, { recursive: true, force: true });
  }
}

async function medir(carpeta, o) {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const PDFLib = require('pdf-lib');
  const { hash } = require('../pierri_lector.js');
  const rutaMan = path.join(carpeta, 'manifiesto.json');
  const man = fs.existsSync(rutaMan) ? JSON.parse(fs.readFileSync(rutaMan, 'utf8')) : null;
  const porArchivo = new Map(man ? man.archivos.map(x => [x.archivo, x]) : []);
  const todos = recorrer(carpeta, '', []);
  // Lo que se mira: cada expediente en carpeta de páginas, junto; cada otro PDF, solo (como la web).
  let unidades = D.unidadesDe(todos).unidades;
  const totalUnidades = unidades.length;
  if (o.muestra) { const elegidas = new Set(D.elegirMuestra(unidades.map(u => u.ruta), Number(o.muestra))); unidades = unidades.filter(u => elegidas.has(u.ruta)); }
  if (o.parte) { const [k, n] = String(o.parte).split('/').map(Number); unidades = unidades.filter((u, i) => i % n === k); }
  // El manifiesto de una carpeta de páginas, también si se eligió la subcarpeta EXPEDIENTES y no la de arriba.
  const porCarpeta = new Map(man ? man.archivos.filter(x => x.carpeta).map(x => [x.archivo.split('/').pop(), x]) : []);
  const filaDe = u => porArchivo.get(u.ruta) || (u.carpeta ? porCarpeta.get(u.ruta.split('/').pop()) : null);

  const planilla = man && !o['sin-planilla'] ? planillaInventada(man) : null;
  let listado = null, buscador = null;
  if (man && o.listado) {
    const XLSX = require('xlsx');
    listado = D.leerListadoSipo(listadoInventado(man, XLSX), XLSX);
    buscador = D.buscadorListado(listado);
  }
  const deps = { pdfjsLib, PDFLib, T, X, S, digest: b => new Uint8Array(crypto.createHash('sha1').update(b).digest()),
    opcionesPdfjs: { useSystemFonts: true } };
  if (planilla) deps.planilla = e => planilla.get(e) || null;
  if (buscador) deps.listado = buscador;

  const registros = [], fallas = [];
  let picoHeap = 0;
  const t0 = Date.now();
  for (const u of unidades) {
    let reg, bytes = null;
    if (u.carpeta) {
      reg = await D.diagnosticarCarpeta({ ruta: u.ruta, archivos: u.archivos.map(f => ({ nombre: f.ruta.split('/').pop(), ruta: f.ruta, tamano: f.tamano,
        fechaMod: Math.round(fs.statSync(f.abs).mtimeMs),
        leer: async () => { const t = performance.now(); const b = fs.readFileSync(f.abs); return { bytes: b, msLeer: performance.now() - t, leerDesde: performance.timeOrigin + t }; } })) }, deps);
    } else {
      const f = u.archivos[0], t = performance.now();
      bytes = fs.readFileSync(f.abs);
      const msLeer = performance.now() - t;
      reg = await D.diagnosticarPdf({ bytes, ruta: f.ruta, tamano: f.tamano, fechaMod: Math.round(fs.statSync(f.abs).mtimeMs), msLeer, leerDesde: performance.timeOrigin + t }, deps);
    }
    registros.push(reg);
    picoHeap = Math.max(picoHeap, process.memoryUsage().heapUsed);
    const fila = filaDe(u);
    if (man && !fila) fallas.push(`${u.ruta}: no está en el manifiesto`);
    if (fila) for (const d of comparar(reg, fila, { hash, bytes, listado: buscador, planilla, ppp: man.ppp || 40 })) fallas.push(`${fila.caso} (${u.ruta}): ${d}`);
  }
  const msTotal = Date.now() - t0;
  if (o.parte) { process.stdout.write(JSON.stringify({ unidades: registros.length, ms: msTotal, paginas: registros.reduce((t, r) => t + (r.paginas || 0), 0) }) + '\n'); return 0; }

  // Por expediente: el partido es uno solo, y la situación de la resolución es la que dice el manifiesto.
  if (man) {
    const grupos = D.porExpediente(registros);
    const vistas = new Set(registros.map(r => r.ruta));
    for (const g of grupos) {
      if (!g.expediente) continue;
      const filas = man.archivos.filter(x => x.expediente === g.expediente && (vistas.has(x.archivo) || (x.carpeta && g.archivos.some(r => r.carpeta && r.ruta.split('/').pop() === x.archivo.split('/').pop()))));
      const esperada = situacionEsperada(filas);
      if (g.situacion !== esperada) fallas.push(`expediente de ${filas.map(x => x.caso).join(', ')}: situación ${g.situacion}, tendría que ser ${esperada}`);
      if (filas.length > 1 && g.archivos.length !== filas.length) fallas.push(`el expediente partido no quedó junto (${g.archivos.length} de ${filas.length} archivos)`);
      if (filas.some(x => x.caso === 'PARTIDO') && g.resolucion) {
        if (g.resolucion.archivo !== 1) fallas.push('el expediente partido: la resolución no quedó en el segundo archivo');
        const p1 = filas.find(x => x.parte && x.parte.n === 1);
        if (!g.ddjj || g.ddjj.archivo !== 0 || g.ddjj.pagina + 1 !== p1.ddjj.pagina) fallas.push('el expediente partido: la declaración jurada no quedó en el primer archivo');
      }
    }
  }

  // Los tiempos y la memoria.
  const ms = registros.filter(r => r.estado !== 'no_pdf' && r.estado !== 'vacio').map(r => r.ms.total);
  const parte = k => registros.filter(r => r.ms[k] != null).map(r => r.ms[k]);
  const pags = registros.reduce((s, r) => s + (r.estado === 'ok' ? r.paginas : 0), 0);
  const nArch = registros.reduce((s, r) => s + (r.carpeta ? r.archivos : 1), 0);
  const ru = process.resourceUsage();
  console.log(`Diagnóstico de ${registros.length} expedientes (${nArch} archivos PDF, ${pags} páginas) en ${(msTotal / 1000).toFixed(1)} s, un proceso, Node ${process.versions.node}.`);
  console.log(`  por expediente: mediana ${percentil(ms, 50)} ms · percentil 90: ${percentil(ms, 90)} ms · máximo ${Math.max(0, ...ms)} ms · por archivo: ${(msTotal / Math.max(1, nArch)).toFixed(1)} ms · por página: ${(msTotal / Math.max(1, pags)).toFixed(1)} ms`);
  console.log(`  mediana por parte (por expediente): leer ${percentil(parte('leer'), 50)} ms · huella ${percentil(parte('huella'), 50)} · imágenes (pdf-lib) ${percentil(parte('imagenes'), 50)} · abrir (pdf.js) ${percentil(parte('abrir'), 50)} · texto ${percentil(parte('texto'), 50)}`);
  console.log(`  memoria: pico de RSS ${mb(ru.maxRSS * 1024)} · pico del heap ${mb(picoHeap)} · al final: RSS ${mb(process.memoryUsage().rss)}`);
  const bytesReg = registros.map(r => JSON.stringify(r).length);
  console.log(`  registro: ${(bytesReg.reduce((a, b) => a + b, 0) / registros.length).toFixed(0)} bytes por expediente en JSON, ${(bytesReg.reduce((a, b) => a + b, 0) / Math.max(1, pags)).toFixed(0)} por página`);
  // La proyección a la entrega de SIPO: 1.492.065 archivos en 35.007 carpetas. Lo que pesa es la cantidad de archivos (abrir
  // cada uno con pdf-lib y pdf.js), así que se proyecta con el promedio por archivo: la suma de los tiempos, no la mediana.
  const msArch = ms.reduce((a, b) => a + b, 0) / Math.max(1, nArch);
  console.log(`  a este ritmo, la entrega de SIPO (1.492.065 archivos, 35.007 expedientes): ${(1492065 * msArch / 3.6e6).toFixed(1)} h con un proceso («Despacio»), sin contar la lectura del disco externo`);
  if (o.procesos > 1) {
    // «Rápido»: la misma carpeta, repartida entre N procesos a la vez; el tiempo de pared.
    const { spawn } = require('child_process');
    const N = Number(o.procesos), t = Date.now();
    const partes = await Promise.all(Array.from({ length: N }, (_, k) => new Promise((ok, mal) => {
      const hijo = spawn(process.execPath, [__filename, '--carpeta', carpeta, '--parte', `${k}/${N}`, '--sin-planilla'], { stdio: ['ignore', 'pipe', 'ignore'] });
      let sal = ''; hijo.stdout.on('data', b => { sal += b; });
      hijo.on('close', c => { try { ok(JSON.parse(sal.trim().split('\n').pop())); } catch (e) { mal(new Error('un proceso no contestó (' + c + ')')); } });
    })));
    const pared = Date.now() - t, n = partes.reduce((a, x) => a + x.unidades, 0);
    const msArchN = pared / Math.max(1, nArch);
    console.log(`  con ${N} procesos a la vez («Rápido»): ${n} expedientes en ${(pared / 1000).toFixed(1)} s de reloj (con lo que tarda arrancar cada proceso) · ${msArchN.toFixed(1)} ms por archivo`
      + ` · la entrega de SIPO: ${(1492065 * msArchN / 3.6e6).toFixed(1)} h · ${os.cpus().length} núcleos en esta máquina`);
  }

  const resumen = D.resumenDiagnostico(registros, { modo: o.muestra ? 'muestra' : 'todo', totalExpedientes: totalUnidades,
    archivos: todos.map(f => ({ ruta: f.ruta, tamano: f.tamano })),
    equipo: { navegador: 'Node', version: process.versions.node, nucleos: os.cpus().length, memoriaGB: os.totalmem() / 1e9, procesos: 1 },
    planilla, listado });
  const control = D.controlResumen(resumen);
  if (!control.ok) fallas.push(...control.problemas.map(p => 'el control frenó el resumen: ' + p));
  if (!o.callado) { console.log('\n' + resumen + '\n'); }
  console.log(`Control del resumen: ${control.ok ? 'pasa' : 'NO PASA'}.`);
  if (man) console.log(fallas.length ? `\nNO COINCIDE con el manifiesto (${fallas.length}):\n  ` + fallas.join('\n  ') : `Todo coincide con el manifiesto (${registros.length} expedientes).`);
  return fallas.length ? 1 : 0;
}

if (require.main === module) {
  main().then(c => process.exit(c)).catch(e => { console.error('No se pudo medir: ' + (e && e.stack || e)); process.exit(1); });
}
module.exports = { planillaInventada, listadoInventado, comparar, claseEsperada, situacionEsperada };
