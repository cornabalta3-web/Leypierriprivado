#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba del diagnóstico del disco
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_diagnostico.js — las piezas sueltas de pierri_disco.js, sin carpeta de expedientes: el control del
 * resumen (que deje pasar un resumen grande y frene lo que tiene forma de expediente, documento o fecha), el listado de
 * SIPO con un Excel inventado, la muestra rápida, las máscaras de los nombres, las páginas empaquetadas, la huella y el
 * perfil de pdf-lib con PDF armados acá. Todo inventado. La corrida sobre expedientes enteros es medir_diagnostico.js.
 *
 * Uso:  node pruebas/prueba_diagnostico.js
 * Termina con código 0 si todo dio bien, y con 1 si algo falló (dice qué).
 */
'use strict';
const crypto = require('crypto');
const D = require('../pierri_disco.js');
const T = require('../pierri_tomos.js');
const X = require('../pierri_texto.js');
const S = require('../pierri_sia.js');
const Lector = require('../pierri_lector.js');
const XLSX = require('xlsx');
const L = require('pdf-lib');

const fallas = [];
let bien = 0;
function controlar(cond, que) { if (cond) bien++; else fallas.push(que); return cond; }
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const md5 = s => crypto.createHash('md5').update(String(s)).digest('hex');

// ───────────────────────────── El control del resumen ─────────────────────────────
/** Registros inventados, sin PDF: 3.000 archivos de unas 40 páginas, con nombres como los de la UEST. */
function registrosInventados(n) {
  const regs = [];
  for (let i = 0; i < n; i++) {
    const anio = 2000 + (i % 20), exp = `0535-1${String(i).padStart(5, '0')}/${anio}`;
    const paginas = 30 + (i % 25);
    const pags = Array.from({ length: paginas }, (_, p) => ({ ancho: 595, alto: 842, rotacion: 0, calidad: i % 9 === 0 ? 0 : 2,
      clase: i % 9 === 0 ? 'IMAGEN' : 'IMAGEN_OCR', caracteres: i % 9 === 0 ? 0 : 1200 + p, imagenes: 1, filtro: p % 5 ? 'JBIG2Decode' : 'DCTDecode',
      color: 'gris', bpc: 1, imgAncho: 2480, imgAlto: 3508, imgBytes: p === 7 ? 900 : 60000 + p, ppp: 300, enBlanco: p === 7, marcas: 0 }));
    const r = { v: D.VERSION_REGLAS, ruta: `${anio}/documento_${exp.replace('/', '-')}_${md5(i)}.pdf`, nombre: null, tamano: 180000 * paginas / 40,
      huella: md5('h' + i).slice(0, 16), estado: i % 97 === 0 ? 'danado' : 'ok', ms: { leer: 30, total: 900 + (i % 400) },
      expediente: exp, exp_de: 'nombre', en_muestra: S.enMuestra(exp), paginas, version_pdf: '1.4',
      productor: i % 3 ? 'ABBYY' : i % 2 ? 'Kofax' : (i % 61 ? 'otro' : 'iText'), con_titulo: i % 4 === 0, con_autor: false, con_asunto: false,
      clase: i % 9 === 0 ? 'SIN_TEXTO' : 'CON_TEXTO', pp: Buffer.from(D.empaquetarPaginas(pags)).toString('base64') };
    r.nombre = r.ruta.split('/').pop();
    if (i % 9 && i % 5 < 3) r.resolucion = { desde: paginas - 3, hasta: paginas - 2, ordena: true, fin: 1, k: 3, lectura: i % 11 ? 'completa' : 'incompleta', coincide: i % 13 !== 0 };
    if (i % 9) r.ddjj = { pagina: 1, k: 2 };
    if (i % 4 === 0) r.doc_fecha = 2;
    r.planilla = { grupo: i % 5 < 3 ? 'con_resolucion' : 'sin_resolucion', borde: i % 6 === 0, sin_fecha: i % 31 === 0 };
    regs.push(r);
  }
  return regs;
}
function control() {
  const regs = registrosInventados(3000);
  const planilla = new Map();
  for (let i = 0; i < 35007; i++) planilla.set(`0535-1${String(i).padStart(5, '0')}/${2000 + (i % 20)}`, { grupo: i % 5 < 3 ? 'con_resolucion' : i % 50 === 7 ? 'cerrado' : 'sin_resolucion' });
  const archivos = regs.map(r => ({ ruta: r.ruta, tamano: r.tamano })).concat([{ ruta: 'leeme.txt', tamano: 90 }, { ruta: 'hashes.md5', tamano: 9000 }]);
  const resumen = D.resumenDiagnostico(regs, { modo: 'muestra', totalArchivos: 35007, archivos, planilla, mbps: [80, 95, 120],
    equipo: { navegador: 'Chrome', version: '131.0.6778.86', nucleos: 8, memoriaGB: 16, raiz: true, wakeLock: true, procesos: 3 } });
  const c = D.controlResumen(resumen);
  controlar(c.ok, 'un resumen grande e inventado pasa el control: ' + c.problemas.join(' | '));
  controlar(!resumen.includes('no están en el disco') && resumen.includes('8. Cruce (solo lo mirado'), 'con la muestra, el cruce no da por ausente lo que no se miró');
  controlar(resumen.includes('35.007') && /Total: \d{3}\.\d{3} en/.test(resumen), 'el resumen lleva las cifras grandes con punto de miles');
  controlar(resumen.includes('####/aaaaaaaaa_####-######-####_[hex 32].aaa: 3.000'), 'la máscara de los nombres de la UEST, con 50 o más');
  controlar(/ABBYY 1\.9\d\d · Kofax \d+ · otro \d+ · otros \(\d\)/.test(resumen), 'las familias de programas, con 50 o más, y el resto en «otros»');
  controlar(/Chrome 131 ·/.test(resumen) && !resumen.includes('6778'), 'del navegador, solo la versión mayor');
  controlar(!regs.some(r => resumen.includes(r.expediente) || resumen.includes(r.nombre) || resumen.includes(r.huella)), 'el resumen no lleva expedientes, nombres ni huellas');
  for (let k = 1; k <= 13; k++) controlar(resumen.includes(`\n${k}. `), `el resumen tiene el punto ${k}`);
  // Pocos archivos: ni las máscaras ni las familias se muestran.
  const chico = D.resumenDiagnostico(regs.slice(0, 40), {});
  controlar(/otros \(40\)/.test(chico) && !chico.includes('[hex 32]') && !/ABBYY \d/.test(chico), 'con menos de 50, las máscaras y las familias van a «otros»');
  controlar(D.controlResumen(chico).ok, 'el resumen chico también pasa el control');

  const frenan = ['Expediente 0535-123456/2020', 'el 0535-123456-2020 quedó afuera', 'expte 535-1234', 'DNI 12345678', 'CUIL 20-12345678-3',
    'cuenta 110123456789', 'el 05/12/2026', 'del 5/12', 'el 2026-12-05', 'el 5 de diciembre', 'sellado el 5 DIC 2026', 'el 05.12.2026',
    'un total de 1492065', 'resolución del 12-3', 'nació el 3 de mar. de 1950', 'matrícula 1234567'];
  for (const t of frenan) {
    const r = D.controlResumen('- Total: 1.234\n' + t + '\n- Otra: 5');
    controlar(!r.ok, `el control frena «${t.replace(/\d/g, '#')}»`);
    controlar(r.problemas.every(p => /^renglón 2: /.test(p) && !/\d/.test(p.slice(p.indexOf('(')))), `el aviso no repite los dígitos de «${t.replace(/\d/g, '#')}»`);
  }
  const pasan = ['- Total: 1.492.065 · PDF: 35.007', '- Calidad: bueno 79,2 % · percentil 90: 1.234 ms', '- 0 a 2: 7 · 3 a 5: 1 · 16 o más (en el medio): 1',
    '- Con Haiku 5.5, según la planilla', '- entre US$ 1.234,56 y US$ 2.345,67', '- Más de 36 páginas: 14 · más de 100: 0 · más de 600: 0',
    '- ####/aaaaaaaaa_####-######-####_[hex 32].aaa: 31.000', '- 10. Declaración jurada por texto', '- 3 marcas, 2 junto, 1 dicho, 5 mayores'];
  for (const t of pasan) controlar(D.controlResumen(t).ok, `el control deja pasar «${t}»`);
  controlar(/16 o más: \d+ \(en la primera mitad del expediente: \d+\)/.test(resumen) && /por expediente: mediana [\d.]+ ms/.test(resumen), 'los tramos del final y el tiempo por expediente');
  const reg = regs[1];
  controlar(D.yaMirado(reg, { tamano: reg.tamano, fechaMod: undefined }) && !D.yaMirado(reg, { tamano: reg.tamano + 1 }) && !D.yaMirado(Object.assign({}, reg, { v: 'disco-0' }), reg)
    && !D.yaMirado(Object.assign({}, reg, { estado: 'falla' }), reg) && !D.yaMirado(Object.assign({}, reg, { fechaMod: 5 }), { tamano: reg.tamano, fechaMod: 6 }) && !D.yaMirado(null, reg),
    'al retomar: mismo tamaño, misma fecha y mismas reglas; lo que falló se vuelve a mirar');
  controlar(D.miles(1492065) === '1.492.065' && D.miles(35007) === '35.007' && D.miles(999) === '999' && D.dec(131.42, 1) === '131,4' && D.dec(1234.5, 2) === '1.234,50', 'miles y decimales');
}

// ───────────────────────────── El listado de SIPO ─────────────────────────────
function listado() {
  const filas = [['Listado de digitalizados — INVENTADO'], [],
    ['N° Expediente', 'Nro Documento', 'Nombre de archivo', 'Cant. Páginas', 'Resolución / Fallo', 'Iniciador', 'Observaciones'],
    ['0535-123456/2020', 20123456, 'documento_0535-123456-2020_aa.pdf', 43, '617/2021', 'PRUEBA, ANA', 'secreto de prueba'],
    ['535-12345-2019', 21123456, 'carpeta\\Expte 0535-012345-2019 (1).pdf', '1.204', null, 'INVENTADO, JUAN', null],
    ['0535 - 123457 / 2020', 22123456, 'escaneo_00001.pdf', 'sin dato', 'SI', null, null],
    ['sin número', 23123456, 'otro.pdf', 12, null, null, null],
    ['UE01-123456789-123', null, 'digital.pdf', null, null, null, null],
    [null, null, null, null, null, null, null],
    ['0535-123458/2021', null, null, 40, 'x', null, null]];
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet([['Carátula del kit (inventada)'], ['nada más']]), 'Carátula');
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'Hoja de datos');
  const bytes = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' });
  const l = D.leerListadoSipo(new Uint8Array(bytes), XLSX);
  controlar(l.hoja === 'Hoja de datos', 'el listado: la hoja con más filas');
  controlar(l.total === 6 && l.filas.length === 5 && l.sin_expediente === 1, `el listado: 6 filas con dato, 5 con expediente (${l.total}, ${l.filas.length}, ${l.sin_expediente})`);
  controlar(igual(l.filas.map(f => f.expediente), ['0535-123456/2020', '0535-012345/2019', '0535-123457/2020', 'UE01-123456789-123', '0535-123458/2021']), 'el listado: los expedientes, como canonExpediente');
  controlar(l.filas.every((f, k) => f.expediente === S.canonExpediente([filas[3], filas[4], filas[5], filas[7], filas[9]][k][0])), 'el listado lee el expediente igual que canonExpediente');
  controlar(igual(l.filas.map(f => f.archivo), ['documento_0535-123456-2020_aa.pdf', 'carpeta\\Expte 0535-012345-2019 (1).pdf', 'escaneo_00001.pdf', 'digital.pdf', null]), 'el listado: el nombre del archivo');
  controlar(igual(l.filas.map(f => f.paginas), [43, 1204, null, null, 40]), 'el listado: las páginas («1.204» con punto, «sin dato» queda vacío)');
  controlar(igual(l.filas.map(f => f.con_resolucion), [true, false, true, false, true]) && l.con_resolucion === 3, 'el listado: de la resolución, solo si hay dato');
  controlar(igual(l.usadas, { expediente: 'N° Expediente', archivo: 'Nombre de archivo', paginas: 'Cant. Páginas', resolucion: 'Resolución / Fallo' }), 'el listado: qué columna es cada cosa (no «Nro Documento»)');
  controlar(igual(l.columnas.map(c => c.con_dato), [6, 4, 5, 5, 3, 2, 1]) && l.columnas[5].nombre === 'Iniciador', 'el listado: los nombres de las columnas y cuántas filas tienen dato');
  const json = JSON.stringify(l);
  controlar(!/PRUEBA|INVENTADO|secreto|20123456|617/.test(json), 'el listado no guarda nada de las otras columnas');
  const b = D.buscadorListado(l);
  controlar(b('ESCANEO_00001.PDF') === '0535-123457/2020' && b('Expte 0535-012345-2019 (1).pdf') === '0535-012345/2019' && b('otro.pdf') === null, 'el buscador del listado, por nombre sin mayúsculas ni carpetas');
  controlar(b.tiene('0535-123458/2021') && !b.tiene('0535-999999/2021'), 'el buscador sabe qué expedientes están');
  // Sin un título que diga «expediente»: la columna que más expedientes trae.
  const sinTitulo = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(sinTitulo, XLSX.utils.aoa_to_sheet([['Número', 'Archivo'], ['0535-100001/2010', 'a.pdf'], ['0535-100002/2010', 'b.pdf']]), 'H');
  const l2 = D.leerListadoSipo(XLSX.write(sinTitulo, { type: 'buffer', bookType: 'xlsx' }), XLSX);
  controlar(l2.filas.length === 2 && l2.usadas.expediente === 'Número', 'el listado sin un título «expediente» encuentra la columna por el contenido');
  // canonListado (copiada en pierri_disco.js) y canonExpediente dicen lo mismo con distintas escrituras.
  const escrituras = ['0535-123456/2020', '535-123456/2020', '0535-123456-2020', '0535 - 123456 / 2020', '0535-123456*2020', '0535--123456/2020',
    '0535-1234/2020', '1234-1234567/2020', 'Expte. 0535-123456/2020', 'UE01-123456789-123', 'ue01-123456789-123', '0535-123456/20201', '535123456', ''];
  const libro3 = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro3, XLSX.utils.aoa_to_sheet([['Expediente', 'Archivo']].concat(escrituras.map((e, k) => [e, `f${k}.pdf`]))), 'H');
  const l3 = D.leerListadoSipo(XLSX.write(libro3, { type: 'buffer', bookType: 'xlsx' }), XLSX);
  const porArchivo = new Map(l3.filas.map(f => [f.archivo, f.expediente]));
  controlar(escrituras.every((e, k) => (porArchivo.get(`f${k}.pdf`) || null) === S.canonExpediente(e)), 'canonListado y canonExpediente coinciden en todas las escrituras');
}

// ───────────────────────────── Lo que encontró la revisión del 06/12 ─────────────────────────────
function revision() {
  const libro = aoa => { const b = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(b, XLSX.utils.aoa_to_sheet(aoa), 'H'); return XLSX.write(b, { type: 'buffer', bookType: 'xlsx' }); };
  const exps = n => Array.from({ length: n }, (_, i) => `0535-${190001 + i}/2006`);
  // Una fila de datos nunca es la fila de títulos, y el resumen no lleva ningún texto del Excel.
  const casos = [
    [['Nro. trámite', 'Iniciador', 'Documento', 'Archivo'], ['s/n', 'PRUEBA INVENTADA, Ana María', '20.123.456', 'x.pdf'], ...exps(3).map(e => [e, 'OTRO INVENTADO, Luis', '21.000.111', e.replace('/', '-') + '.pdf'])],
    [[null, 'PRUEBAPELLIDO, NOMBREINVENTADO', 'Calle Falsa 123', 40], ...exps(5).map(e => [e, 'OTROINVENTADO, PERSONA', 'Calle Inventada 45', 41])],
    [...exps(3).map(e => [e, 'OTROINVENTADO, PERSONA', 'VER EXP ANTERIOR', 41])],
  ];
  for (const [k, aoa] of casos.entries()) {
    const l = D.leerListadoSipo(libro(aoa), XLSX);
    const res = D.resumenDiagnostico([], { modo: 'todo', listado: l });
    controlar(!l.columnas.some(c => /INVENTAD|Falsa|20\.123|s\/n|ANTERIOR/.test(c.nombre)), `listado ${k + 1}: una fila de datos no se toma como títulos (${JSON.stringify(l.columnas.map(c => c.nombre))})`);
    controlar(!/INVENTAD|Falsa|Iniciador|Documento\b|trámite|ANTERIOR|20\.123/.test(res) && /Columnas del listado: \d+ · expediente: sí/.test(res), `listado ${k + 1}: el resumen no lleva los títulos ni datos del Excel`);
  }
  // La fila de títulos de verdad le gana a un título suelto que dice «Expediente»; el archivo sin extensión se reconoce.
  const filas = n => exps(n).map((e, i) => [e, `documento_${e.replace('/', '-')}_ab.pdf`, 40 + i]);
  const l1 = D.leerListadoSipo(libro([['Reporte de Expediente digitalizado (inventado)', 'Fecha: 2026'], ['Expediente', 'Archivo', 'Páginas'], ...filas(5)]), XLSX);
  controlar(l1.total === 5 && l1.usadas.archivo === 'Archivo' && l1.usadas.paginas === 'Páginas' && D.buscadorListado(l1)(`documento_0535-190002-2006_ab.pdf`) === '0535-190002/2006', 'el listado: la fila de títulos con más columnas conocidas');
  const l2 = D.leerListadoSipo(libro([['Expediente', 'Nombre de archivo', 'Páginas'], ...filas(5).map(f => [f[0], f[1].replace('.pdf', ''), f[2]])]), XLSX);
  controlar(l2.usadas.archivo === 'Nombre de archivo' && D.buscadorListado(l2)('documento_0535-190002-2006_ab.pdf') === '0535-190002/2006', 'el listado: el nombre de archivo sin extensión, y el buscador sin la extensión');
  // Las horas: con el promedio, no con la mediana (180 archivos de 40 ms y 20 de 2.000 ms).
  const regs = Array.from({ length: 200 }, (_, i) => ({ v: D.VERSION_REGLAS, ruta: `a/${i}.pdf`, nombre: `${i}.pdf`, tamano: 1000, estado: 'ok', ms: { total: i < 20 ? 2000 : 40 }, paginas: 1 }));
  const h = D.resumenDiagnostico(regs, { modo: 'muestra', totalArchivos: 35000 });
  controlar(/Horas proyectadas para 35\.000 archivos: 2,3 h/.test(h), 'las horas proyectadas salen del promedio');
  // La planilla cargada después de mirar: el resumen la cruza igual.
  const sinPl = registrosInventados(30).map(r => { const x = Object.assign({}, r); delete x.planilla; return x; });
  const pl = new Map(sinPl.map((r, i) => [r.expediente, { grupo: i % 2 ? 'con_resolucion' : 'sin_resolucion', borde: false, sin_fecha: false }]));
  const conPl = D.resumenDiagnostico(sinPl, { modo: 'todo', planilla: pl });
  controlar(/- con resolución: con texto/.test(conPl) && /- sin resolución: con texto/.test(conPl) && !conPl.includes('sin planilla cargada'), 'la planilla cargada después de mirar se cruza al armar el resumen');
  controlar(sinPl.every(r => r.planilla === undefined), 'cruzar al armar no cambia los registros');
}

// ───────────────────────────── Muestra, máscaras, empaquetado, huella ─────────────────────────────
async function piezas() {
  const rutas = Array.from({ length: 1000 }, (_, i) => `${2000 + (i % 20)}/documento_${i}.pdf`);
  const m1 = D.elegirMuestra(rutas, 50), m2 = D.elegirMuestra(rutas.slice().reverse(), 50);
  controlar(m1.length === 50 && igual(m1, m2), 'la muestra rápida no depende del orden del recorrido');
  controlar(igual(D.elegirMuestra(rutas.map(r => r.replace('/', '\\')), 50).map(r => r.replace('\\', '/')), m1), 'la muestra con «\\» es la misma que con «/»');
  const mas = D.elegirMuestra(rutas.concat(['2030/nuevo.pdf']), 50);
  controlar(m1.filter(r => !mas.includes(r)).length <= 1, 'sumar un archivo cambia a lo sumo uno de la muestra');
  controlar(D.elegirMuestra(rutas.slice(0, 10), 50).length === 10 && D.elegirMuestra([], 5).length === 0, 'con menos archivos que la muestra, van todos');
  controlar(igual(m1, m1.slice().sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))), 'la muestra sale en el orden de las rutas');
  let enM = 0, iguales = 0;
  for (let i = 0; i < 20000; i++) {
    const e = `0535-${String(100000 + i)}/2015`, m = S.enMuestra(e);
    if (m) enM++;
    if (m === (D.fnv1a(e) % 200 === 0)) iguales++;
  }
  controlar(iguales === 20000, 'fnv1a hace la misma cuenta que enMuestra');
  controlar(enM > 60 && enM < 140, `enMuestra elige cerca de 1 de cada 200 (${enM} de 20.000)`);

  controlar(D.mascaraNombre('2006/documento_0535-190000-2009_e1ea950c3ae46fd2c185213682f50735.pdf') === '####/aaaaaaaaa_####-######-####_[hex 32].aaa', 'máscara del nombre de la UEST');
  controlar(D.mascaraNombre('Expte 0535-190004-2006 (1).pdf') === 'aaaaa ####-######-#### (#).aaa', 'máscara con espacios y paréntesis');
  controlar(D.mascaraNombre('Córdoba\\Año 2010\\ÑANDÚ_12.PDF') === 'aaaaaaa/aaa ####/aaaaa_##.aaa', 'máscara con tildes, eñes y «\\»');
  controlar(D.mascaraNombre('DOCUMENTO_6E8CAADBCD24BAFD8F54D8D3514BC8D2.PDF') === 'aaaaaaaaa_[hex 32].aaa' && D.mascaraNombre('abcdefabcdef.pdf') === 'aaaaaaaaaaaa.aaa', 'una tira hexadecimal solo se junta si tiene letras y dígitos');

  const pags = [
    { ancho: 595, alto: 842, rotacion: 270, calidad: 2, clase: 'IMAGEN_OCR', enBlanco: false, sinPerfil: false, caracteres: 65535, imagenes: 255,
      filtro: 'sin filtro', color: 'color', bpc: 16, imgAncho: 9921, imgAlto: 14031, imgBytes: 3000000000, ppp: 1200, marcas: 127, error: true },
    { ancho: 612, alto: 1008, rotacion: 0, calidad: 0, clase: 'VACIA', enBlanco: true, sinPerfil: true, caracteres: 0, imagenes: 0,
      filtro: null, color: null, bpc: null, imgAncho: 0, imgAlto: 0, imgBytes: 0, ppp: 0, marcas: 0, error: false },
    { ancho: 595, alto: 842, rotacion: 90, calidad: 1, clase: 'IMAGEN', enBlanco: false, sinPerfil: false, caracteres: 12, imagenes: 1,
      filtro: 'JBIG2Decode', color: 'gris', bpc: 1, imgAncho: 2480, imgAlto: 3508, imgBytes: 51234, ppp: 300, marcas: T.MARCAS.DDJJ | T.MARCAS.DOC_FECHA, error: false },
    { ancho: 595, alto: 842, rotacion: 180, calidad: 2, clase: 'TEXTO', enBlanco: false, sinPerfil: true, caracteres: 3000, imagenes: 0,
      filtro: null, color: null, bpc: null, imgAncho: 0, imgAlto: 0, imgBytes: 0, ppp: 0, marcas: T.MARCAS.INICIO, error: false }];
  const u8 = D.empaquetarPaginas(pags);
  controlar(u8.length === 4 * D.BYTES_POR_PAGINA && igual(D.desempaquetarPaginas(u8), pags), 'las páginas empaquetadas vuelven iguales');
  controlar(igual(D.paginasDe({ pp: Buffer.from(u8).toString('base64') }), pags) && igual(D.paginasDe({}), []), 'paginasDe desde el base64 del registro');

  const bytes = crypto.randomBytes(5000);
  const conNode = await D.huellaDe(bytes, b => new Uint8Array(crypto.createHash('sha1').update(b).digest()));
  const conSubtle = await D.huellaDe(new Uint8Array(bytes));
  controlar(conNode === Lector.hash(bytes) && conSubtle === conNode && conNode.length === 16, 'la huella es la del kit, con node:crypto y con crypto.subtle');
  controlar(await D.huellaDe(new Uint8Array(0)) === 'da39a3ee5e6b4b0d', 'la huella de un archivo vacío');
  controlar(D.familiaDe('ABBYY FineReader 15', null) === 'ABBYY' && D.familiaDe(null, 'Kodak Capture Pro') === 'Kofax' && D.familiaDe('iText 5.5.13 ©2000', 'Acrobat') === 'iText'
    && D.familiaDe('Adobe PDF Library 17', null) === 'Adobe' && D.familiaDe('Mi escáner', null) === 'otro' && D.familiaDe(' ', '') === 'ninguno', 'la familia del programa');
  const t = 'CÓRDOBA, 5 MAR 2010. RESOLUCIÓN N° 0617. Dada el cinco de marzo; el 05/03/2010 y el 5 de marzo de 2010.';
  controlar(D.fechaEnTexto('CÓRDOBA, 5 MAR 2010', '05/03/2010') && D.fechaEnTexto('el 5-3-2010', '05/03/2010') && D.fechaEnTexto('el 5 de marzo del año 2010', '2010-03-05')
    && !D.fechaEnTexto(t, '15/03/2010') && !D.fechaEnTexto(t, '05/03/2011') && !D.fechaEnTexto('el 25/03/2010', '5/3/2010'), 'la fecha de la planilla en el texto, de varias maneras');
}

// ───────────────────────────── perfilarPdf y diagnosticarPdf con PDF armados acá ─────────────────────────────
async function pdfs() {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const deps = { pdfjsLib, PDFLib: L, T, X, S, opcionesPdfjs: { useSystemFonts: true } };
  const doc = await L.PDFDocument.create({ updateMetadata: false });
  doc.setTitle('Expediente 0535-999999/2020 de PRUEBA, ANA'); doc.setAuthor('Operador inventado'); doc.setSubject('Asunto inventado');
  doc.setProducer('ABBYY FineReader 15'); doc.setCreator('Escáner inventado');
  const ctx = doc.context;
  // Página 1: una imagen CCITT (sin BitsPerComponent) dentro de un Form XObject, en una página rotada 270°.
  const ccitt = ctx.register(L.PDFRawStream.of(ctx.obj({ Type: 'XObject', Subtype: 'Image', Width: 1700, Height: 2200, Filter: 'CCITTFaxDecode' }), new Uint8Array(4000)));
  const forma = ctx.register(L.PDFRawStream.of(ctx.obj({ Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 1, 1], Resources: { XObject: { I0: ccitt } } }), new Uint8Array(0)));
  const p1 = doc.addPage([612, 792]); p1.setRotation(L.degrees(270)); p1.node.newXObject('F', forma);
  // Página 2: una imagen JPEG en color (ICC de 3 componentes) y una chica más pesada; con texto visible.
  const icc = ctx.register(L.PDFRawStream.of(ctx.obj({ N: 3 }), new Uint8Array(10)));
  const jpg = ctx.register(L.PDFRawStream.of(ctx.obj({ Type: 'XObject', Subtype: 'Image', Width: 1240, Height: 1754, BitsPerComponent: 8, ColorSpace: ['ICCBased', icc], Filter: ['FlateDecode', 'DCTDecode'] }), new Uint8Array(70000)));
  const chica = ctx.register(L.PDFRawStream.of(ctx.obj({ Type: 'XObject', Subtype: 'Image', Width: 100, Height: 100, BitsPerComponent: 8, ColorSpace: 'DeviceGray' }), new Uint8Array(90000)));
  const p2 = doc.addPage([595.28, 841.89]); p2.node.newXObject('J', jpg); p2.node.newXObject('C', chica);
  const fuente = await doc.embedFont(L.StandardFonts.Helvetica);
  const linea = 'Expediente N° 0535-123456/2020 — CARÁTULA de prueba con texto suficiente para que sea útil. '.normalize('NFC');
  for (let k = 0; k < 8; k++) p2.drawText(linea.replace('—', '-').replace(/[ÁÉÍÓÚ]/g, 'A'), { x: 20, y: 800 - k * 14, size: 8, font: fuente });
  // Página 3: vacía.
  doc.addPage([595.28, 841.89]);
  const bytes = await doc.save();
  const pf = await D.perfilarPdf(bytes, deps);
  controlar(pf.paginas.length === 3 && pf.familia === 'ABBYY' && pf.con_titulo && pf.con_autor && pf.con_asunto && !pf.cifrado, 'perfil: páginas, familia y metadatos presentes');
  controlar(!/PRUEBA|inventado|Operador|0535|Escáner/i.test(JSON.stringify(pf)), 'perfil: del título, el autor y el asunto, nada');
  const [a, b, c] = pf.paginas;
  controlar(a.rotacion === 270 && a.ancho === 612 && a.alto === 792 && a.imagenes === 1 && a.filtro === 'CCITTFaxDecode' && a.bpc === 1 && a.color === 'gris' && a.ppp === Math.round(72 * Math.sqrt(1700 * 2200 / (612 * 792))),
    `perfil: la imagen CCITT adentro de un Form XObject, rotada (${JSON.stringify(a)})`);
  controlar(b.imagenes === 2 && b.filtro === 'DCTDecode' && b.color === 'color' && b.imgAncho === 1240 && b.imgBytes === 70000 && b.ppp === 150, `perfil: la mayor es la de más píxeles, no la que más pesa (${JSON.stringify(b)})`);
  controlar(c.imagenes === 0 && c.filtro === null && c.ppp === 0, 'perfil: la página sin imágenes');

  const reg = await D.diagnosticarPdf({ bytes, ruta: 'Cajas/caja 3/escaneo_00001.pdf' }, deps);
  const ps = D.paginasDe(reg);
  controlar(reg.estado === 'ok' && reg.expediente === '0535-123456/2020' && reg.exp_de === 'texto', `el expediente de la carátula (${reg.estado}, ${reg.expediente}, ${reg.exp_de})`);
  controlar(ps[0].clase === 'IMAGEN' && ps[1].clase === 'IMAGEN_OCR' && ps[1].calidad === 2 && ps[2].clase === 'VACIA', 'las clases de página: imagen, imagen con texto y vacía');
  controlar(reg.clase === 'PARCIAL' && reg.productor === 'ABBYY' && reg.con_titulo === true, 'la clase del archivo y los metadatos');
  controlar(!JSON.stringify(reg).includes('CAR') && !JSON.stringify(reg).includes('suficiente'), 'el registro no lleva el texto del PDF');
  const conRuta = await D.diagnosticarPdf({ bytes, ruta: '0535-777777-2020/escaneo.pdf' }, deps);
  controlar(conRuta.expediente === '0535-777777/2020' && conRuta.exp_de === 'ruta' && conRuta.exp_texto_distinto === true, 'el expediente de la carpeta, y el aviso de que la carátula dice otro');
  const conGuion = await D.diagnosticarPdf({ bytes, ruta: '0535_123456_2020.pdf' }, deps);
  controlar(conGuion.exp_de === 'nombre' && conGuion.expediente === '0535-123456/2020' && !conGuion.exp_texto_distinto, 'el nombre con guiones bajos');
  for (const n of ['IMG_2012_1105_1430.pdf', 'Scan_2012_0305_0001.pdf']) {
    const r = await D.diagnosticarPdf({ bytes, ruta: n }, deps);
    controlar(r.exp_de === 'texto' && r.expediente === '0535-123456/2020', `el nombre de un escáner (${n}) no es un expediente (${r.exp_de}, ${r.expediente})`);
  }
  // pdf-lib no puede con el archivo: las páginas sin texto no se dan por vacías (pueden ser imágenes sin OCR).
  const sinPerfil = await D.diagnosticarPdf({ bytes, ruta: 'escaneo.pdf' }, Object.assign({}, deps, { PDFLib: { PDFDocument: { load: async () => { throw new TypeError('roto'); } } } }));
  const g = D.porExpediente([sinPerfil])[0];
  controlar(sinPerfil.perfil_error === 'TypeError' && sinPerfil.clase === 'PARCIAL' && g.paginas_sin_texto && D.paginasDe(sinPerfil).every(p => p.sinPerfil),
    `sin el perfil de pdf-lib, las páginas sin texto cuentan como sin texto y no como vacías (${sinPerfil.clase})`);
  const lento = await D.diagnosticarPdf({ bytes, ruta: 'a.pdf' }, Object.assign({}, deps, { limiteMs: 0 }));
  controlar(lento.estado === 'lento' && lento.paginas_leidas === 1 && !lento.pp, 'un archivo que pasa el límite queda «lento»');
  const noPdf = await D.diagnosticarPdf({ bytes: Buffer.from('\x89PNG\r\n\x1a\n esto es una imagen'), ruta: 'foto.pdf' }, deps);
  controlar(noPdf.estado === 'no_pdf' && noPdf.huella && noPdf.huella.length === 16, 'lo que no es un PDF');
  const roto = Buffer.from(bytes).subarray(0, 400);
  const r2 = await D.diagnosticarPdf({ bytes: roto, ruta: 'roto.pdf' }, deps);
  controlar(r2.estado === 'danado' && /^[A-Za-z]+$/.test(r2.error || ''), `un PDF roto queda dañado, con el nombre del error y nada más (${r2.estado} ${r2.error})`);
  let tiro = false;
  try { await D.diagnosticarPdf({ bytes, ruta: 'a.pdf' }, { pdfjsLib }); } catch (e) { tiro = true; }
  controlar(tiro, 'sin las reglas, diagnosticarPdf avisa en lugar de seguir');
  // Con la planilla y el listado: el grupo, el borde y si está en el listado.
  const listado = Object.assign(() => null, { tiene: e => e === '0535-123456/2020' });
  const conPl = await D.diagnosticarPdf({ bytes, ruta: 'escaneo.pdf' }, Object.assign({}, deps, { listado,
    planilla: e => (e === '0535-123456/2020' ? { grupo: 'sin_resolucion', borde: true, numero_res: null, fecha_res: null, iniciador: 'no va' } : null) }));
  controlar(igual(conPl.planilla, { grupo: 'sin_resolucion', borde: true, sin_fecha: false }) && conPl.en_listado === true, 'de la planilla quedan el grupo y el borde; del listado, si está');
}

(async () => {
  control();
  listado();
  revision();
  await piezas();
  await pdfs();
  if (fallas.length) { console.log(`FALLARON ${fallas.length} de ${bien + fallas.length}:\n  ` + fallas.join('\n  ')); process.exit(1); }
  console.log(`Bien: ${bien} comprobaciones del diagnóstico del disco.`);
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
