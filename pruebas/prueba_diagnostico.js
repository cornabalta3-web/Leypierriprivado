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
 * perfil de pdf-lib con PDF armados acá. El dominio de la resolución (disco-8): lo que se guarda, lo que se vuelve a abrir
 * de lo mirado con disco-7, el punto 18 y que el control frene un nombre. Y la entrega de SIPO (un PDF por cara, en una carpeta por expediente): el orden de
 * las páginas, las unidades, y que el mismo expediente en un solo PDF y partido en páginas da el mismo diagnóstico. Todo
 * inventado. La corrida sobre expedientes enteros es medir_diagnostico.js.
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
/** Cambia las marcas de una página de un registro (las páginas van empaquetadas en pp). */
function marcar(r, pagina, bits) {
  const pags = D.paginasDe(r);
  pags[pagina].marcas = bits;
  r.pp = Buffer.from(D.empaquetarPaginas(pags)).toString('base64');
}

// ───────────────────────────── El control del resumen ─────────────────────────────
/** Registros inventados, sin PDF: 3.000 archivos de unas 40 páginas, con nombres como los de la UEST. */
function registrosInventados(n) {
  const regs = [];
  for (let i = 0; i < n; i++) {
    const anio = 2000 + (i % 20), exp = `0535-1${String(i).padStart(5, '0')}/${anio}`;
    const paginas = 30 + (i % 25);
    const pags = Array.from({ length: paginas }, (_, p) => ({ ancho: 595, alto: 842, rotacion: 0, calidad: i % 9 === 0 ? 0 : 2,
      clase: i % 9 === 0 ? 'IMAGEN' : 'IMAGEN_OCR', caracteres: i % 9 === 0 ? 0 : 1200 + p, imagenes: 1, filtro: p % 5 ? 'JBIG2Decode' : 'DCTDecode',
      color: 'gris', bpc: 1, imgAncho: 2480, imgAlto: 3508, imgBytes: p === 7 ? 900 : 60000 + p, ppp: 300, enBlanco: p === 7,
      marcas: p === 1 && i % 9 ? T.MARCAS.DDJJ : 0 }));
    const r = { v: D.VERSION_REGLAS, ruta: `${anio}/documento_${exp.replace('/', '-')}_${md5(i)}.pdf`, nombre: null, tamano: 180000 * paginas / 40,
      huella: md5('h' + i).slice(0, 16), estado: i % 97 === 0 ? 'danado' : 'ok', ms: { leer: 30, total: 900 + (i % 400) },
      expediente: exp, exp_de: 'nombre', en_muestra: S.enMuestra(exp), paginas, version_pdf: '1.4',
      productor: i % 3 ? 'ABBYY' : i % 2 ? 'Kofax' : (i % 61 ? 'otro' : 'iText'), con_titulo: i % 4 === 0, con_autor: false, con_asunto: false,
      clase: i % 9 === 0 ? 'SIN_TEXTO' : 'CON_TEXTO', pp: Buffer.from(D.empaquetarPaginas(pags)).toString('base64') };
    r.nombre = r.ruta.split('/').pop();
    if (i % 9 && i % 5 < 3) r.resolucion = { desde: paginas - 3, hasta: paginas - 2, ordena: true, fin: 1, k: 3, lectura: i % 11 ? 'completa' : 'incompleta', coincide: i % 13 !== 0 };
    // El tipo que leyó el texto (disco-5): unas que suspenden el trámite y unas que desestiman, sin fecha de posesión.
    if (r.resolucion) Object.assign(r.resolucion, i % 37 === 3 ? { tipo: 'SUSPENDE', ordena: false, con_fecha: false }
      : i % 41 === 2 ? { tipo: 'DESESTIMA', ordena: false, con_fecha: false } : { tipo: 'INSCRIPCION', con_fecha: i % 43 !== 1 });
    // La declaración jurada en la página 2 (la marca); `ddjj`, como lo guardaban las reglas disco-4 (lo mirado antes).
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
  const enc = regs.filter(r => r.resolucion && r.estado === 'ok'), deTipo = t => enc.filter(r => r.resolucion.tipo === t).length;
  controlar(resumen.includes(`- De las encontradas, por el tipo que leyó el texto: suspenden ${D.miles(deTipo('SUSPENDE'))} · desestiman ${D.miles(deTipo('DESESTIMA'))} · cancelan 0 · aprueban o emplazan 0\n`) && deTipo('SUSPENDE') > 0,
    'el punto 9 separa de las encontradas las que suspenden y las que desestiman, con su cifra');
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
  controlar(/16 o más: \d+ \(en la primera mitad del expediente: \d+\)/.test(resumen) && /Por expediente: mediana [\d.]+ ms/.test(resumen) && /por página: [\d.,]+ ms/.test(resumen), 'los tramos del final y el tiempo por expediente');
  const reg = regs[1];
  controlar(D.yaMirado(reg, { tamano: reg.tamano, fechaMod: undefined }) && !D.yaMirado(reg, { tamano: reg.tamano + 1 }) && !D.yaMirado(Object.assign({}, reg, { v: 'disco-0' }), reg)
    && !D.yaMirado(Object.assign({}, reg, { estado: 'falla' }), reg) && !D.yaMirado(Object.assign({}, reg, { fechaMod: 5 }), { tamano: reg.tamano, fechaMod: 6 }) && !D.yaMirado(null, reg),
    'al retomar: mismo tamaño, misma fecha y mismas reglas; lo que falló se vuelve a mirar');
  // De disco-4 y de disco-5 sigue valiendo lo que no tiene resolución encontrada y termina en una página sin texto útil
  // (no puede quedar emplazado). Todo lo que tiene una se vuelve a mirar una vez (puede ser una cédula; si no, puede tener
  // la fecha), y lo que termina con texto (puede ser un emplazamiento). De disco-6: lo que puede quedar emplazado (sin la
  // que ordena y con texto al final) y la resolución que no ordena la inscripción (puede ser una cédula, y el tipo cuenta).
  const sinTexto = regs.find(r => r.estado === 'ok' && !r.resolucion && !D.puedeSerEmplazado(r));
  const deV = (v, res, r) => Object.assign({}, r || reg, { v, resolucion: res });
  const r5 = Object.assign({}, reg.resolucion); delete r5.posesion;
  const ordenan = [r5, Object.assign({}, r5, { lectura: 'incompleta' }), Object.assign({}, r5, { con_fecha: false }), Object.assign({}, r5, { dudosa: true })];
  const noOrdenan = [Object.assign({}, r5, { tipo: 'SUSPENDE', ordena: false }), Object.assign({}, r5, { tipo: 'DESESTIMA', ordena: false })];
  controlar(sinTexto && ['disco-4', 'disco-5', 'disco-6'].every(v => D.yaMirado(deV(v, null, sinTexto), sinTexto) && D.vigente(deV(v, null, sinTexto)) && !D.vigente(deV(v, null)))
    && ['disco-4', 'disco-5'].every(v => ordenan.concat(noOrdenan).every(x => !D.yaMirado(deV(v, x), reg)))
    && ordenan.every(x => D.yaMirado(deV('disco-6', x), reg)) && noOrdenan.every(x => !D.yaMirado(deV('disco-6', x), reg))
    && !D.vigente(Object.assign({}, reg, { v: 'disco-3', resolucion: null })),
    'de disco-4 y disco-5 se vuelve a mirar lo que tiene una resolución o termina con texto; de disco-6, lo que puede quedar emplazado y la que no ordena; lo demás sigue valiendo');
  controlar(D.miles(1492065) === '1.492.065' && D.miles(35007) === '35.007' && D.miles(999) === '999' && D.dec(131.42, 1) === '131,4' && D.dec(1234.5, 2) === '1.234,50', 'miles y decimales');
}

// ───────────────────────────── Revisión a ojo ─────────────────────────────
function revisionAOjo() {
  // Los registros inventados, con lo que hace falta para cada grupo: sin declaración jurada (E), y con la planilla que
  // registra la resolución y no apareció, con todo con texto (F). La planilla, la de los registros.
  const regs = registrosInventados(3000);
  regs.forEach((r, i) => {
    if (i % 7 === 0) { delete r.ddjj; if (i % 9) marcar(r, 1, 0); }
    if (i % 9 && r.planilla.grupo === 'con_resolucion' && i % 17 === 0) delete r.resolucion;
    if (r.resolucion && i % 3 === 0) delete r.resolucion.coincide;
    if (r.resolucion && i % 11 === 5) r.planilla = Object.assign({}, r.planilla, { grupo: 'sin_resolucion' });
  });
  // Unos pocos, fuera de la planilla.
  const planilla = new Map(regs.filter((r, i) => i % 23 !== 4).map(r => [r.expediente, r.planilla]));
  const extra = { planilla };
  const m = D.muestraRevision(regs, extra, {});
  const porG = g => m.casos.filter(c => c.g === g);
  // G (los documentos leídos por texto) no tiene casos sin esa pasada: lo prueba pruebas/prueba_documentos.js. J (lo leído
  // con IA en el piloto), tampoco sin el piloto: lo prueba pruebas/prueba_piloto_ia.js. K (los emplazados), tampoco: estos
  // registros no tienen la marca; lo prueba emplazamientos(), más abajo. L (la declaración leída por texto), tampoco: estos
  // registros no la leyeron; lo prueba pruebas/prueba_ddjj_reglas.js.
  controlar(Object.entries(D.CUPOS_REVISION).every(([g, n]) => porG(g).length === Math.min(n, m.grupos.find(x => x.g === g).elegibles)) && m.grupos.every(x => x.elegibles > 0 || x.g === 'G' || x.g === 'J' || x.g === 'K' || x.g === 'L'),
    'revisión: cada grupo con su cupo (' + m.grupos.map(x => `${x.g} ${x.casos} de ${x.elegibles}`).join(', ') + ')');
  const R = new Map(regs.map(r => [r.ruta, r]));
  const de = c => R.get(c.rutas[0]);
  controlar(porG('A').every(c => de(c).resolucion && (planilla.get(c.expediente) || {}).grupo !== 'con_resolucion' && c.desde === de(c).resolucion.desde && c.hasta === de(c).resolucion.hasta && c.tipo === 'pagina')
    && porG('B').every(c => de(c).resolucion.coincide === false) && porG('C').every(c => de(c).resolucion.coincide === true)
    && porG('D').every(c => D.ddjjDe(de(c)) && c.desde === D.ddjjDe(de(c)).pagina && c.id === `D|${c.expediente}|${c.desde}` && c.alias === undefined && c.pregunta === '¿Esta página es la declaración jurada?')
    && porG('E').every(c => !D.ddjjDe(de(c)) && c.desde == null && c.tipo === 'expediente' && c.pregunta === '¿Hay una declaración jurada en el expediente?')
    && porG('H').every(c => de(c).resolucion.lectura === 'completa' && c.desde === de(c).resolucion.desde && c.hasta === de(c).resolucion.hasta && c.tipo === 'pagina'
      && c.pregunta === '¿La fecha de posesión que leyó es la que dice la resolución?' && de(c).resolucion.tipo === 'INSCRIPCION' && de(c).resolucion.con_fecha)
    && porG('I').every(c => de(c).resolucion.tipo === 'SUSPENDE' && c.desde === de(c).resolucion.desde && c.hasta === de(c).resolucion.hasta && c.tipo === 'pagina'
      && c.pregunta === (c.hasta > c.desde ? '¿Estas páginas son una resolución que suspende el trámite?' : '¿Esta página es una resolución que suspende el trámite?'))
    && regs.every(r => !r.resolucion || r.estado !== 'ok' || !D.gruposDeRevision({ resolucion: r.resolucion, planilla: null }).includes('H') || D.hEvaluable(r.resolucion))
    && porG('F').every(c => !de(c).resolucion && planilla.get(c.expediente).grupo === 'con_resolucion' && c.pregunta === '¿Está la resolución en el expediente?'),
    'revisión: cada caso cumple la condición de su grupo, con las páginas marcadas');
  controlar(porG('A').concat(porG('B')).every(c => c.pregunta === (c.hasta > c.desde ? '¿Estas páginas son la resolución?' : '¿Esta página es la resolución?')),
    'revisión: la pregunta de la resolución, en singular o plural');
  const ids = m.casos.map(c => c.id);
  controlar(new Set(ids).size === ids.length && m.casos.some(c => c.g === 'D' && m.casos.some(x => x.g !== 'D' && x.expediente === c.expediente)),
    'revisión: un expediente puede caer en un grupo de la resolución y en uno de la declaración (dos preguntas)');
  // La misma muestra, en cualquier orden de lectura, y la de la cuenta más baja sobre el número de expediente.
  const al = regs.slice().sort((a, b) => (D.fnv1a(a.ruta) - D.fnv1a(b.ruta)));
  controlar(igual(D.muestraRevision(al, extra, {}).casos.map(c => c.id), ids) && igual(D.muestraRevision(regs.slice().reverse(), extra, {}).casos.map(c => c.id), ids),
    'revisión: la muestra no depende del orden en que se miró');
  const hA = regs.filter(r => r.resolucion && (planilla.get(r.expediente) || {}).grupo !== 'con_resolucion').map(r => [D.fnv1a('revision|' + r.expediente), r.expediente]).sort((a, b) => a[0] - b[0]).slice(0, 15).map(x => x[1]).sort();
  controlar(igual(porG('A').map(c => c.expediente).sort(), hA), 'revisión: la cuenta fija sobre el número de expediente');
  // Lo contestado se queda en la muestra aunque se mire más (y aparezcan otros con la cuenta más baja).
  const chica = D.muestraRevision(regs.slice(0, 600), extra, {});
  const resp = {};
  chica.casos.filter(c => c.g === 'A').slice(0, 3).forEach((c, i) => { resp[c.id] = { r: ['si', 'no', 'nose'][i] }; });
  const e1 = chica.casos.filter(c => c.g === 'E'), f1 = chica.casos.filter(c => c.g === 'F');
  resp[e1[0].id] = { r: 'si', p: 3 }; resp[e1[1].id] = { r: 'si', p: e1[1].total }; resp[e1[2].id] = { r: 'si' }; resp[e1[3].id] = { r: 'no' };
  if (f1.length) resp[f1[0].id] = { r: 'si', p: f1[0].total - 1 };
  const grande = D.muestraRevision(regs, extra, resp);
  controlar(Object.keys(resp).every(id => grande.casos.some(c => c.id === id)) && grande.casos.filter(c => c.g === 'A').length === 15,
    'revisión: lo contestado sigue en la muestra al mirar más, y el cupo se respeta');
  const rec = D.recuentoRevision(grande, resp), rA = rec.find(x => x.g === 'A'), rE = rec.find(x => x.g === 'E');
  controlar(rA.si === 1 && rA.no === 1 && rA.nose === 1 && rA.falta === 12 && rE.si === 3 && rE.no === 1 && rE.sin_pagina === 1
    && igual(rE.tramos.map(t => t[3]), [1, 0, 0, 1]) && rE.primer_tercio === 1,
    'revisión: el recuento por grupo y los tramos de «Sí, está en la página»');
  // El resumen: el punto 14 solo con respuestas, sin ningún expediente ni la página de un caso, y pasa el control.
  const sin = D.resumenDiagnostico(regs, { modo: 'todo', planilla, revision: {} });
  const con = D.resumenDiagnostico(regs, { modo: 'todo', planilla, revision: resp });
  const p14 = con.slice(con.indexOf('\n14. '));
  controlar(!sin.includes('14. Revisión a ojo') && con.includes('\n14. Revisión a ojo') && D.controlResumen(con).ok
    && /- A\. Resolución encontrada, y la planilla no la registra: 15 casos \(de [\d.]+\) · sí 1 · no 1 · no sé 1 · sin responder 12/.test(p14)
    && /- E\. Con texto, y sin declaración jurada encontrada: 10 casos \(de [\d.]+\) · sí, está 3 · no está 1 · no sé 0 · sin responder 6 · dónde estaba, contando desde el principio: 1 a 6: 1 · 7 a 12: 0 · 13 a 36: 0 · 37 o más: 1 · sin decir dónde: 1 · en el primer tercio del expediente: 1/.test(p14)
    && !regs.some(r => p14.includes(r.expediente) || p14.includes(r.expediente.replace('/', '-'))),
    'revisión: el punto 14 del resumen, solo cifras, y pasa el control');
  const hasta16 = t => t.split('\n\n16. ')[0];
  controlar(hasta16(con).startsWith(hasta16(sin) + '\n\n14. Revisión a ojo') && con.endsWith(sin.slice(sin.indexOf('\n\n16. '))), 'revisión: lo demás del resumen no cambia');
  // El control: en la revisión no puede ir la página de un caso; fuera de ella, el control es el de siempre.
  const t = '13. Costo\n- por página 12 ms\n\n14. Revisión a ojo (cifras)\n- E. x: 1 caso';
  controlar(D.controlResumen(t).ok && !D.controlResumen(t + ' · estaba en la página 12').ok && !D.controlResumen(t + ' · pág. 4').ok
    && !D.controlResumen(t + '\n- p. 7').ok && !D.controlResumen(t + '\n- 0535-190001/2010').ok && D.controlResumen(t + '\n- 1 a 6: 2 · 37 o más: 0').ok,
    'revisión: el control frena la página de un caso en el punto 14');
  // Sin la planilla: la resolución encontrada va a A; B, C y F quedan vacíos.
  const sp = D.muestraRevision(regs.map(r => Object.assign({}, r, { planilla: undefined })).map(r => { const x = Object.assign({}, r); delete x.planilla; if (x.resolucion) x.resolucion = Object.assign({}, x.resolucion, { coincide: undefined }); return x; }), {}, {});
  controlar(sp.casos.some(c => c.g === 'A') && !sp.casos.some(c => 'BCF'.includes(c.g)), 'revisión: sin la planilla, solo A, D y E');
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
  controlar(/Horas proyectadas para 35\.000 expedientes: 2,3 h/.test(h), 'las horas proyectadas salen del promedio');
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
      filtro: 'sin filtro', color: 'color', bpc: 16, imgAncho: 9921, imgAlto: 14031, imgBytes: 3000000000, ppp: 1200, marcas: 127, error: true, lado: 'frente', primera: true },
    { ancho: 612, alto: 1008, rotacion: 0, calidad: 0, clase: 'VACIA', enBlanco: true, sinPerfil: true, caracteres: 0, imagenes: 0,
      filtro: null, color: null, bpc: null, imgAncho: 0, imgAlto: 0, imgBytes: 0, ppp: 0, marcas: 0, error: false, lado: 'dorso', primera: true },
    { ancho: 595, alto: 842, rotacion: 90, calidad: 1, clase: 'IMAGEN', enBlanco: false, sinPerfil: false, caracteres: 12, imagenes: 1,
      filtro: 'JBIG2Decode', color: 'gris', bpc: 1, imgAncho: 2480, imgAlto: 3508, imgBytes: 51234, ppp: 300, marcas: T.MARCAS.DDJJ | T.MARCAS.DOC_FECHA, error: false, lado: null, primera: false },
    { ancho: 595, alto: 842, rotacion: 180, calidad: 2, clase: 'TEXTO', enBlanco: false, sinPerfil: true, caracteres: 3000, imagenes: 0,
      filtro: null, color: null, bpc: null, imgAncho: 0, imgAlto: 0, imgBytes: 0, ppp: 0, marcas: T.MARCAS.INICIO, error: false, lado: null, primera: false }];
  const u8 = D.empaquetarPaginas(pags);
  controlar(u8.length === 4 * D.BYTES_POR_PAGINA && igual(D.desempaquetarPaginas(u8), pags), 'las páginas empaquetadas vuelven iguales');
  controlar(igual(D.paginasDe({ pp: Buffer.from(u8).toString('base64') }), pags) && igual(D.paginasDe({}), []), 'paginasDe desde el base64 del registro');
  // Lo mirado con las reglas viejas (20 bytes por página, sin la cara) se sigue leyendo.
  const viejo = Buffer.concat(Array.from({ length: 4 }, (_, i) => Buffer.from(u8.subarray(i * 21, i * 21 + 20))));
  controlar(igual(D.paginasDe({ v: 'disco-3', pp: viejo.toString('base64') }), pags.map(p => Object.assign({}, p, { lado: null, primera: false }))), 'paginasDe lee lo empaquetado con las reglas viejas, de 20 bytes');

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
  // (H9: un documento seguido de un año y un escáner con fecha y hora tampoco.)
  for (const n of ['IMG_2012_1105_1430.pdf', 'Scan_2012_0305_0001.pdf', 'INVENTADO PEDRO 11222333-2009.pdf', 'Scan 20120305-1430.pdf']) {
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

// ───────────────────────────── Segunda revisión ─────────────────────────────
/** Un pdf.js de mentira: cada página devuelve el texto que se le da. Sin pdf-lib. */
function pdfjsFalso(paginas, abrir) {
  return { getDocument: () => ({ promise: abrir ? abrir() : Promise.resolve({ numPages: paginas.length,
    getMetadata: async () => ({ info: {} }),
    getPage: async i => ({ view: [0, 0, 595, 842], rotate: 0, cleanup() {},
      getTextContent: async () => ({ items: paginas[i - 1] ? [{ str: paginas[i - 1] }] : [] }) }),
    destroy: async () => {} }) }) };
}
async function segundaRevision() {
  const E = '0535-207782/2008';
  const REL = 'Atento a lo solicitado y a las constancias de autos, se incorpora a las presentes la documentación que antecede. '
    + 'Remítase a la dependencia que corresponda para la continuidad del procedimiento administrativo en curso. ';
  const pags = Array.from({ length: 43 }, (_, k) => `Expte. ${E} — foja ${k + 1} — ` + REL + REL);
  // H7: el título sin leer (un sello) y el VISTO roto por el OCR: el bloque «dudoso» (la foja de RESUELVE y la anterior)
  // lo dice el registro.
  pags[39] = `4321 Córdoba, 3 de junio de 2012. VlSTO: El expediente N° ${E}, por el cual el Sr. PEDRO INVENTADO solicita la inscripción. ` + REL;
  pags[40] = 'Que el informe técnico da cuenta de la ocupación y de las mejoras, y que el área legal no formuló objeciones. ' + REL;
  pags[41] = 'Por ello, EL DIRECTOR RESUELVE: ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores a favor del Sr. PEDRO INVENTADO. ARTÍCULO 2°.- PROTOCOLÍCESE. ' + REL;
  const bytes = Buffer.from('%PDF-1.4\n% inventado\n');
  const deps = { pdfjsLib: pdfjsFalso(pags), PDFLib: null, T, X, S };
  const dud = await D.diagnosticarPdf({ bytes, ruta: `documento_${E.replace('/', '-')}_ab.pdf` }, deps);
  controlar(dud.resolucion && dud.resolucion.desde === 40 && dud.resolucion.dudosa === true, `H7: la resolución armada con la foja de RESUELVE y la anterior queda marcada «dudosa» en el registro (${JSON.stringify(dud.resolucion)})`);
  // H11: si pdf.js no se pudo preparar (un Error a secas, no uno del PDF), el archivo queda como falla, que se vuelve a mirar.
  const sinPdfjs = await D.diagnosticarPdf({ bytes, ruta: 'a.pdf' }, Object.assign({}, deps, { pdfjsLib: pdfjsFalso([], () => Promise.reject(new Error('Setting up fake worker failed'))) }));
  controlar(sinPdfjs.estado === 'falla' && !D.yaMirado(sinPdfjs, { tamano: sinPdfjs.tamano }), `H11: sin pdf.js preparado, el archivo queda como falla y no como dañado (${sinPdfjs.estado})`);
  const invalido = Object.assign(new Error('x'), { name: 'InvalidPDFException' });
  const danado = await D.diagnosticarPdf({ bytes, ruta: 'b.pdf' }, Object.assign({}, deps, { pdfjsLib: pdfjsFalso([], () => Promise.reject(invalido)) }));
  controlar(danado.estado === 'danado', 'H11: un PDF que pdf.js no reconoce sigue quedando dañado');

  // H8: el listado repite el nombre en cada lote: se busca por la ruta; un nombre repetido sin carpetas no se usa.
  const ls = { total: 3, sin_expediente: 0, columnas: [], filas: ['A', 'B', 'C'].map((l, i) => ({ expediente: `0535-30000${i + 1}/2009`, archivo: `LOTE_${l}\\img0001.pdf`, paginas: null })) };
  const b = D.buscadorListado(ls);
  controlar(b('img0001.pdf', 'LOTE_B/img0001.pdf') === '0535-300002/2009' && b('img0001.pdf', 'E/SIPO/lote_c/IMG0001.PDF') === '0535-300003/2009',
    'H8: con el nombre repetido en cada lote, el listado se busca por la carpeta');
  const solos = { total: 2, sin_expediente: 0, columnas: [], filas: [{ expediente: '0535-300001/2009', archivo: 'scan0001.pdf' }, { expediente: '0535-300002/2009', archivo: 'scan0001.pdf' }] };
  const b2 = D.buscadorListado(solos);
  controlar(b2('scan0001.pdf', 'x/scan0001.pdf') === null && b2.ambiguo && b2.ambiguo('scan0001.pdf', 'x/scan0001.pdf'), 'H8: un nombre que el listado repite con expedientes distintos no se usa');
  const regLote = l => ({ v: D.VERSION_REGLAS, ruta: `LOTE_${l}/img0001.pdf`, nombre: 'img0001.pdf', tamano: 1000, estado: 'ok', ms: { total: 10 }, paginas: 3, expediente: null, exp_de: null });
  const resLote = D.resumenDiagnostico(['A', 'B', 'C'].map(regLote), { modo: 'todo', listado: ls });
  controlar(/Expedientes con 1 archivo: 3 · con 2: 0 · con 3 o más: 0/.test(resLote) && /en el disco 3 · no están en el disco 0/.test(resLote), 'H8: tres lotes con el mismo nombre son tres expedientes en el resumen');
  const resAmb = D.resumenDiagnostico([Object.assign(regLote('A'), { ruta: 'x/scan0001.pdf', nombre: 'scan0001.pdf' })], { modo: 'todo', listado: solos });
  controlar(/no se usó el listado\): 1/.test(resAmb), 'H8: el resumen cuenta los nombres que el listado repite');

  // H10 y H20: una parte de «Todo el disco» en el orden de las carpetas no es la muestra rápida: no se proyecta.
  const rutas = ['a', 'b', 'c', 'd', 'e'], m = new Set(['a', 'c']);
  const modo = s => (typeof D.modoResumen === 'function' ? D.modoResumen(rutas, r => s.includes(r), m) : null);
  controlar(modo('abcde') === 'todo' && modo('ac') === 'muestra' && modo('a') === 'parcial' && modo('ab') === 'parcial' && modo('acb') === 'parcial', 'H10: el modo del resumen: todo, la muestra entera o una parte del disco');
  const parte = Array.from({ length: 200 }, (_, i) => ({ v: D.VERSION_REGLAS, ruta: `2005/${i}.pdf`, nombre: `${i}.pdf`, tamano: 1000, estado: 'ok', ms: { total: 40 }, paginas: 10, clase: 'SIN_TEXTO' }));
  const rp = D.resumenDiagnostico(parte, { modo: 'parcial', totalArchivos: 35000 });
  controlar(rp.includes('una parte del disco, en el orden de las carpetas (no es una muestra al azar): 200 expedientes de 35.000') && !rp.includes('muestra rápida')
    && !rp.includes('proyectado a') && rp.includes('Sin proyectar al disco entero') && rp.includes('8. Cruce (solo lo mirado') && /a la IA: 200 \(/.test(rp) && D.controlResumen(rp).ok,
    'H20: una parte del disco se dice así, no se proyecta al total y pasa el control');

  // H16: lo que la página anotó sola (lento, caída, falla, no se pudo leer) toma el expediente del nombre o de la carpeta.
  const minimos = [{ ruta: '0535_190002_2009.pdf' }, { ruta: 'caja7/0535-190009-2009/escaneo.pdf' }, { ruta: 'caja7/sin numero.pdf' }]
    .map(x => ({ v: D.VERSION_REGLAS, ruta: x.ruta, nombre: x.ruta.split('/').pop(), tamano: 10, estado: 'falla', lectura: true, expediente: null, exp_de: null, ms: {} }));
  const rm = D.resumenDiagnostico(minimos, { modo: 'todo' });
  controlar(/Archivos sin expediente en el nombre: 2 · el expediente salió de la ruta: 1, del listado: 0, de la carátula: 0, de ningún lado: 1/.test(rm),
    'H16: los archivos que no se pudieron mirar toman el expediente del nombre o de la carpeta en el resumen');
  const pl16 = new Map([['0535-190002/2009', { grupo: 'con_resolucion' }], ['0535-190009/2009', { grupo: 'con_resolucion' }]]);
  controlar(/Planilla, con resolución: en el disco 2 · no están en el disco 0/.test(D.resumenDiagnostico(minimos, { modo: 'todo', planilla: pl16 })), 'H16: y el cruce con la planilla los cuenta en el disco');

  // H21: con «Rápido», cada archivo se midió mientras otros 6 leían: la velocidad del disco es la de los 7 juntos.
  const MB = 7.4e6, disco = 30e6, n = 7, msLeer = MB / (disco / n) * 1000;
  // Los siete de cada tanda leen a la vez (ms.desde igual): el disco se reparte entre los siete.
  const rapido = Array.from({ length: 70 }, (_, i) => ({ v: D.VERSION_REGLAS, ruta: `r/${i}.pdf`, nombre: `${i}.pdf`, tamano: MB, estado: 'ok', procesos: n,
    ms: { leer: Math.round(msLeer), total: Math.round(msLeer + 500), desde: 1.7e12 + Math.floor(i / n) * 10000 }, paginas: 40 }));
  const r21 = D.resumenDiagnostico(rapido, { modo: 'muestra', totalArchivos: 35000, equipo: { procesos: 1 } });
  const hProc = 35000 * Math.round(msLeer + 500) / n / 3.6e6;
  controlar(/Lectura del disco: mediana 30,0 MB\/s/.test(r21) && /procesos a la vez: 7\b/.test(r21) && r21.includes(`Horas proyectadas para 35.000 expedientes: ${D.dec(hProc, 1)} h`),
    `H21: la velocidad del disco y las horas, con los procesos con que se midió (${(r21.match(/Lectura del disco[^\n]*/) || [''])[0]} · ${(r21.match(/Horas proyectadas[^\n]*/) || [''])[0]})`);
  const mezcla = rapido.slice(0, 30).concat(rapido.slice(0, 10).map(r => Object.assign({}, r, { procesos: 1, ms: { total: 100 } })));
  const tpa = typeof D.tiempoPorArchivo === 'function' ? D.tiempoPorArchivo(mezcla, 1) : {};
  controlar(tpa.procesos === 7 && tpa.cuantos === 30 && tpa.ms === Math.round(msLeer + 500), 'H21: el tiempo por archivo, con el número de procesos más usado');
}

// ───────────────────────────── La tercera revisión ─────────────────────────────
function terceraRevision() {
  // P10: la muestra rápida pausada a mitad de camino se miró en el orden de las carpetas: no es la muestra, es una parte.
  const rutas = [];
  for (let a = 2000; a < 2020; a++) for (let k = 0; k < 50; k++) rutas.push(`${a}/0535-${String(a * 100 + k).padStart(6, '0')}-${a}.pdf`);
  const muestra = new Set(D.elegirMuestra(rutas, 200)), enOrden = rutas.filter(r => muestra.has(r));
  const primeros = new Set(enOrden.slice(0, 61));
  controlar(D.modoResumen(rutas, r => primeros.has(r), muestra) === 'parcial' && D.modoResumen(rutas, r => muestra.has(r), muestra) === 'muestra',
    'P10: la muestra cortada a la mitad es una parte del disco; entera, es la muestra');

  // P5: con una parte del disco, el punto 1 no proyecta las horas al disco entero (lo dice el punto 13).
  const parte = Array.from({ length: 60 }, (_, i) => ({ v: D.VERSION_REGLAS, ruta: `200${5 + (i >= 30)}/${i}.pdf`, nombre: `${i}.pdf`, tamano: 30e6, estado: 'ok',
    ms: { leer: 300, total: 9000 }, paginas: 120, clase: 'SIN_TEXTO' }));
  const rp = D.resumenDiagnostico(parte, { modo: 'parcial', totalArchivos: 330 });
  const rm = D.resumenDiagnostico(parte, { modo: 'muestra', totalArchivos: 330 });
  controlar(!/Horas proyectadas/.test(rp) && /Horas de lo mirado, 60 expedientes \(sin proyectar al disco entero[^)]*\): 0,2 h/.test(rp) && D.controlResumen(rp).ok
    && /Horas proyectadas para 330 expedientes: 0,8 h/.test(rm),
    `P5: una parte del disco da las horas de lo mirado, no las del disco entero (${(rp.match(/- Horas[^\n]*/) || [''])[0]})`);

  // P6: siete procesos que casi nunca leen a la vez: el disco va a 100 MB/s y no a 700. Un disco que se reparte entre las
  // lecturas en curso, archivos de 7 MB y pdf.js que tarda entre 0,45 y 2,55 s por archivo (como la simulación de la revisión).
  let semilla = 7; const rnd = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
  const simular = (nProc, P, archivos) => {
    const porMs = 100e6 / 1000, regs = [];
    const w = Array.from({ length: nProc }, () => ({ fase: 'leer', resta: 7e6, ini: 0 }));
    let hechos = 0, iniciados = nProc;
    for (let t = 0; hechos < archivos; t++) {
      const leyendo = w.filter(x => x.fase === 'leer').length;
      for (const x of w) {
        if (x.fase === 'leer') { x.resta -= porMs / leyendo; if (x.resta <= 0) { x.leer = t + 1 - x.ini; x.fase = 'cpu'; x.P = P * (0.3 + 1.4 * rnd()); x.fin = t + 1 + x.P; } }
        else if (x.fase === 'cpu' && t + 1 >= x.fin) {
          regs.push({ leer: x.leer, total: x.leer + x.P, desde: x.ini }); hechos++;
          if (iniciados < archivos) { iniciados++; Object.assign(x, { fase: 'leer', resta: 7e6, ini: t + 1 }); } else x.fase = 'fin';
        }
      }
    }
    return regs.map((x, i) => ({ v: D.VERSION_REGLAS, ruta: `r/${i}.pdf`, nombre: `${i}.pdf`, tamano: 7e6, estado: 'ok', procesos: nProc, paginas: 43,
      ms: { leer: Math.round(x.leer), total: Math.round(x.total), desde: 1.7e12 + x.desde } }));
  };
  for (const P of [300, 1500]) {
    const r6 = D.resumenDiagnostico(simular(7, P, 300), { modo: 'muestra', totalArchivos: 35007, equipo: { procesos: 7 } });
    const v = Number(((r6.match(/Lectura del disco: mediana ([\d.,]+) MB\/s/) || [])[1] || 'NaN').replace(/\./g, '').replace(',', '.'));
    controlar(v >= 90 && v <= 115, `P6: con 7 procesos que no siempre leen a la vez, la velocidad es la del disco (100 MB/s; P=${P} ms: ${(r6.match(/Lectura del disco[^\n]*/) || [''])[0]})`);
  }

  // P7: el listado trae carpetas, pero no todas las del disco: un archivo de una carpeta que no figura no toma el
  // expediente de la otra carpeta por el nombre solo, y el resumen lo cuenta.
  const lsP7 = { total: 2, sin_expediente: 0, columnas: [], filas: [
    { expediente: '0535-300001/2009', archivo: 'LOTE_01\\scan0001.pdf', paginas: 43 },
    { expediente: '0535-300002/2009', archivo: 'LOTE_01\\scan0002.pdf', paginas: 43 }] };
  const b7 = D.buscadorListado(lsP7);
  controlar(b7('scan0001.pdf', 'LOTE_01/scan0001.pdf') === '0535-300001/2009' && b7('scan0001.pdf', 'SIPO/LOTE_01/scan0001.pdf') === '0535-300001/2009'
    && b7('scan0001.pdf', 'scan0001.pdf') === '0535-300001/2009'
    && b7('scan0001.pdf', 'LOTE_03/scan0001.pdf') === null && b7('scan0002.pdf', 'RE-ESCANEOS/scan0002.pdf') === null
    && !!b7.otraCarpeta && b7.otraCarpeta('scan0001.pdf', 'LOTE_03/scan0001.pdf') && !b7.otraCarpeta('scan0001.pdf', 'LOTE_01/scan0001.pdf'),
    'P7: el nombre de un archivo de otra carpeta no toma el expediente del listado');
  const sinsolos = { total: 1, sin_expediente: 0, columnas: [], filas: [{ expediente: '0535-300001/2009', archivo: 'scan0001.pdf' }] };
  controlar(D.buscadorListado(sinsolos)('scan0001.pdf', 'x/scan0001.pdf') === '0535-300001/2009', 'P7: un listado sin carpetas se sigue buscando por el nombre');
  const reg7 = r => ({ v: D.VERSION_REGLAS, ruta: r, nombre: r.split('/').pop(), tamano: 1000, estado: 'ok', ms: { total: 10 }, paginas: 43, expediente: null, exp_de: null });
  const res7 = D.resumenDiagnostico(['LOTE_01/scan0001.pdf', 'LOTE_01/scan0002.pdf', 'LOTE_03/scan0001.pdf', 'RE-ESCANEOS/scan0002.pdf'].map(reg7), { modo: 'todo', listado: lsP7 });
  controlar(/Expedientes con 1 archivo: 2 · con 2: 0/.test(res7) && /pero en otra carpeta \(no se usó el listado\): 2/.test(res7) && D.controlResumen(res7).ok,
    'P7: el resumen no junta los dos lotes y cuenta los de otra carpeta');
}

// ───────────────────────────── La cuarta revisión ─────────────────────────────
function cuartaRevision() {
  // P7: la muestra rápida mirada entera y después «Todo el disco» cortado: las horas y el costo se proyectan con la
  // muestra, que es al azar, y no con lo mirado en el orden de las carpetas (los años viejos tardan menos que los nuevos).
  const rutas = [];
  for (let a = 2000; a < 2020; a++) for (let k = 0; k < 50; k++) rutas.push(`${a}/${String(k).padStart(5, '0')}.pdf`);
  const muestra = new Set(D.elegirMuestra(rutas, 200));
  const primeros = new Set(rutas.slice(0, 300));
  const reg = r => ({ v: D.VERSION_REGLAS, ruta: r, nombre: r.split('/').pop(), tamano: 1e6, estado: 'ok', paginas: 10, clase: 'SIN_TEXTO',
    ms: { total: Number(r.slice(0, 4)) < 2006 ? 1000 : 9000 } });
  const mirados = rutas.filter(r => primeros.has(r) || muestra.has(r)).map(reg);
  const enM = mirados.filter(r => muestra.has(r.ruta));
  const hEsperadas = 1000 * enM.reduce((s, r) => s + r.ms.total, 0) / enM.length / 3.6e6;
  const modo = D.modoResumen(rutas, r => primeros.has(r) || muestra.has(r), muestra);
  const rp = D.resumenDiagnostico(mirados, { modo, muestra: [...muestra], totalArchivos: 1000, equipo: { procesos: 1 } });
  const rm = D.resumenDiagnostico(enM, { modo: 'muestra', totalArchivos: 1000, equipo: { procesos: 1 } });
  const costo = t => (t.match(/- Costo de la IA[^\n]*/) || [''])[0];
  controlar(modo === 'parcial' && rp.includes(`expedientes de 1.000 · las proyecciones salen de la muestra rápida, mirada entera: ${enM.length} expedientes al azar`)
    && rp.includes(`Horas proyectadas para 1.000 expedientes (con la muestra rápida): ${D.dec(hEsperadas, 1)} h`) && !/Sin proyectar al disco entero/.test(rp)
    && rp.includes('Proyectado con la muestra rápida') && /proyectado a/.test(rp) && costo(rp) !== '' && costo(rp) === costo(rm) && D.controlResumen(rp).ok,
    `P7: una parte de «Todo el disco» con la muestra entera se proyecta con la muestra (${(rp.match(/- Horas[^\n]*/) || [''])[0]} · ${costo(rp)} · la muestra sola: ${costo(rm)})`);
  // Sin la muestra entera, como antes: no se proyecta.
  const rs = D.resumenDiagnostico(mirados, { modo, muestra: null, totalArchivos: 1000, equipo: { procesos: 1 } });
  controlar(/Horas de lo mirado/.test(rs) && /Sin proyectar al disco entero/.test(rs) && !/Proyectado con la muestra/.test(rs), 'P7: sin la muestra entera, una parte del disco no se proyecta');

  // R1: el disco entero mirado, una parte con reglas anteriores, es «todo el disco» y no «una parte del disco»: dice
  // cuántos hay que volver a mirar con las reglas nuevas. Lo que falta mirar por primera vez sigue siendo una parte.
  const viejos = registrosInventados(120).map((r, i) => (i % 3 === 0 ? Object.assign({}, r, { v: 'disco-5' }) : r));
  // Uno que no se pudo mirar con disco-4 (se vuelve a probar) y uno de disco-5 sin resolución (sigue valiendo).
  viejos[1] = Object.assign({}, viejos[1], { v: 'disco-4', estado: 'falla', lectura: true });
  const sinRes = viejos.findIndex((r, i) => i % 3 === 0 && !r.resolucion && !D.puedeSerEmplazado(r));
  const unid = viejos.map(r => ({ ruta: r.ruta, tamano: r.tamano, fechaMod: r.fechaMod }));
  const porRuta = new Map(viejos.map(r => [r.ruta, r]));
  const esperados = viejos.filter(r => r.v === 'disco-4' || (r.v === 'disco-5' && (r.resolucion || D.puedeSerEmplazado(r)))).length;
  const mR = new Set(D.elegirMuestra(unid.map(x => x.ruta), 20));
  const dTodo = D.modoDelResumen(unid, ruta => porRuta.get(ruta), mR);
  const dParte = D.modoDelResumen(unid, ruta => (ruta === viejos[5].ruta ? null : porRuta.get(ruta)), mR);
  const rTodo = D.resumenDiagnostico(viejos, { modo: dTodo.modo, porVolver: dTodo.porVolver, totalExpedientes: unid.length });
  const enc = rTodo.split('\n')[1] || '';
  controlar(sinRes >= 0 && esperados > 1 && dTodo.modo === 'todo' && dTodo.porVolver === esperados && dParte.modo === 'parcial'
    && enc === `Reglas: ${D.VERSION_REGLAS} · todo el disco: 120 expedientes · ${esperados} por volver a mirar con las reglas nuevas`
    && !/una parte del disco/.test(rTodo) && !/sin proyectar|Sin proyectar|solo lo mirado/.test(rTodo) && D.controlResumen(rTodo).ok,
    `R1: todo mirado con reglas anteriores es «todo el disco», con cuántos volver a mirar (${dTodo.modo} · ${dTodo.porVolver} de ${esperados} · ${dParte.modo} · ${enc})`);
  // Sin nada por volver a mirar, el encabezado es el de siempre.
  controlar(D.resumenDiagnostico(viejos, { modo: 'todo', porVolver: 0, totalExpedientes: 120 }).split('\n')[1] === `Reglas: ${D.VERSION_REGLAS} · todo el disco: 120 expedientes`,
    'R1: sin nada por volver a mirar, el encabezado no cambia');
}

// ───────────────────────────── La entrega de SIPO: un PDF por cara, en una carpeta por expediente ─────────────────────────────
/** Los nombres, el orden de las páginas y las unidades: sin PDF. */
function nombresEntrega() {
  // El orden: por el número de orden si está; si no, por hoja, el frente antes que el dorso. Con el orden alfabético (el de
  // las rutas), los nombres crudos pondrían todos los dorsos primero.
  const crudos = ['FrenteColor-1-1.pdf', 'DorsoColor-1-1.pdf', 'FrenteColor-2-1.pdf', 'DorsoColor-2-1.pdf', 'FrenteColor-10-1.pdf', 'DorsoColor-10-1.pdf', 'Frente-11-1.pdf', 'Dorso-11-1.pdf'];
  const revueltos = [5, 2, 7, 0, 3, 6, 1, 4].map(i => crudos[i]);
  controlar(igual(D.ordenarPaginas(revueltos), crudos), `sin el número de orden: por hoja, frente antes que dorso (${D.ordenarPaginas(revueltos).join(' ')})`);
  const alfabetico = revueltos.slice().sort((a, b) => a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' }));
  controlar(/^Dorso/.test(alfabetico[0]) && !igual(alfabetico, crudos), 'con el orden de las rutas, los dorsos quedarían primero (por eso hace falta el propio)');
  const conPrefijo = crudos.map((n, i) => `${String(i + 1).padStart(4, '0')}_${n}`);
  controlar(igual(D.ordenarPaginas([...conPrefijo].reverse()), conPrefijo), 'con el número de orden: por ese número');
  // El número de orden manda aunque el nombre diga otra cosa (el script de descarga lo pone en el orden de las fojas).
  controlar(igual(D.ordenarPaginas(['0002_FrenteColor-1-1.pdf', '0001_DorsoColor-9-1.pdf', '0010_x.pdf', '0003_y.pdf']), ['0001_DorsoColor-9-1.pdf', '0002_FrenteColor-1-1.pdf', '0003_y.pdf', '0010_x.pdf']), 'el número de orden manda, y en número (no 0010 antes que 0003)');
  controlar(igual(D.ordenarPaginas(['FrenteColor-2-1.pdf', 'DorsoColor-1-1 -1-.pdf', 'FrenteColor.pdf', 'FrenteColor-1-1 -1-.pdf']), ['FrenteColor.pdf', 'FrenteColor-1-1 -1-.pdf', 'DorsoColor-1-1 -1-.pdf', 'FrenteColor-2-1.pdf'])
    && D.caraDe('FrenteColor.pdf').lado === 'frente' && D.caraDe('DorsoColor-3-1.pdf').hoja === 3 && D.caraDe('leeme.pdf').lado === null,
    'los nombres raros (sin números, con un número de más) no rompen el orden');
  for (const [n, es] of [['0001_FrenteColor-1-1.pdf', true], ['0002_DorsoColor-1-1.pdf', true], ['FrenteColor-1-1.pdf', true], ['Dorso-3-2.pdf', true],
    ['0001_0535-190001-2010.pdf', true], ['0001_123.pdf', true], ['0535_190001_2010.pdf', false], ['documento_0535-190001-2010_ab.pdf', false],
    ['0535-190001-2010.pdf', false], ['config.ini', false], ['0001_FrenteColor-1-1.txt', false], ['escaneo_Frente.pdf', false]]) {
    controlar(D.esArchivoDeCarpeta(n) === es, `«${n}» ${es ? 'es' : 'no es'} una parte de un expediente en carpeta`);
  }
  // Las unidades: una carpeta de páginas es un expediente; lo demás, uno por archivo; lo que no es PDF no se mira.
  const listado = ['config.ini', 'LEEME.txt', 'checksums_uejecutora.txt', 'Expedientes_inventado.xlsx',
    'EXPEDIENTES/0535-190001-2010/0002_DorsoColor-1-1.pdf', 'EXPEDIENTES/0535-190001-2010/0001_FrenteColor-1-1.pdf', 'EXPEDIENTES/0535-190001-2010/0003_FrenteColor-2-1.pdf',
    'EXPEDIENTES/0535-190002-2011-1/0001_0535-190002-2011.pdf', 'sueltos/0535_190003_2012.pdf', 'sueltos/documento_0535-190004-2009_ab.pdf'].map(ruta => ({ ruta }));
  const u = D.unidadesDe(listado);
  controlar(igual(u.unidades.map(x => [x.ruta, x.carpeta, x.archivos.map(a => a.ruta.split('/').pop())]), [
    ['EXPEDIENTES/0535-190001-2010', true, ['0001_FrenteColor-1-1.pdf', '0002_DorsoColor-1-1.pdf', '0003_FrenteColor-2-1.pdf']],
    ['EXPEDIENTES/0535-190002-2011-1', true, ['0001_0535-190002-2011.pdf']],
    ['sueltos/0535_190003_2012.pdf', false, ['0535_190003_2012.pdf']],
    ['sueltos/documento_0535-190004-2009_ab.pdf', false, ['documento_0535-190004-2009_ab.pdf']]]) && u.otros.length === 4,
    `las unidades de lo listado (${JSON.stringify(u.unidades.map(x => x.ruta))})`);
  // Elegida la subcarpeta EXPEDIENTES, las mismas carpetas (con la ruta más corta); elegida una carpeta de expediente, «.».
  const sub = D.unidadesDe(listado.filter(x => x.ruta.startsWith('EXPEDIENTES/')).map(x => ({ ruta: x.ruta.slice(12) })));
  controlar(igual(sub.unidades.map(x => x.ruta), ['0535-190001-2010', '0535-190002-2011-1']), 'elegida la subcarpeta EXPEDIENTES, las mismas carpetas');
  controlar(D.unidadesDe([{ ruta: '0001_FrenteColor-1-1.pdf' }, { ruta: '0002_DorsoColor-1-1.pdf' }]).unidades[0].ruta === '.', 'elegida la carpeta de un expediente, es «.»');
  // La firma: los nombres, en cualquier orden; cambia si cambia un nombre o la cantidad.
  const nombres = ['0001_FrenteColor-1-1.pdf', '0002_DorsoColor-1-1.pdf'];
  controlar(D.firmaCarpeta(nombres) === D.firmaCarpeta(nombres.slice().reverse()) && D.firmaCarpeta(nombres) !== D.firmaCarpeta(nombres.concat('0003_FrenteColor-2-1.pdf'))
    && D.firmaCarpeta(nombres) !== D.firmaCarpeta(['0001_FrenteColor-1-1.pdf', '0002_DorsoColor-1-2.pdf']) && !/\d{7}|\d{3,4}-\d{4}/.test(D.firmaCarpeta(nombres)), 'la firma de la carpeta');
  const reg = { v: D.VERSION_REGLAS, estado: 'ok', carpeta: true, firma: D.firmaCarpeta(nombres) };
  controlar(D.yaMirado(reg, { firma: D.firmaCarpeta(nombres) }) && !D.yaMirado(reg, { firma: D.firmaCarpeta(nombres.slice(0, 1)) }) && !D.yaMirado(Object.assign({}, reg, { v: 'disco-3' }), { firma: reg.firma }),
    'al retomar, una carpeta ya mirada se reconoce por la firma de sus nombres (y por las reglas)');
  const info = D.infoPaginas(listado.filter(x => D.esArchivoDeCarpeta(x.ruta)).map(x => x.ruta));
  controlar(info.archivos === 4 && info.frentes === 2 && info.dorsos === 1 && info.sin_cara === 1 && info.con_prefijo === 4 && D.infoPaginas(['FrenteColor-1-1.pdf'], info).archivos === 5,
    `las cifras de las carpetas de páginas (${JSON.stringify(info)})`);
}

/**
 * El mismo expediente en un solo PDF y partido en un PDF por cara (con el número de orden y sin él, listado en desorden)
 * da el mismo diagnóstico: páginas, en blanco, la resolución, la declaración jurada, las cédulas, el trámite, los
 * documentos con fecha y la clase.
 */
async function mismoDiagnostico() {
  const fs = require('fs'), os = require('os'), path = require('path');
  const G = require('./generar_expedientes.js');
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const deps = { pdfjsLib, PDFLib: L, T, X, S, opcionesPdfjs: { useSystemFonts: true } };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-caras-'));
  try {
    const r = G.azar(7), I = G.armarImagenes(G.azar(8), 40), regs = [];
    const casos = ['RES_FINAL', 'RES_TRES_PAGINAS', 'RES_DORSO', 'CEDULA', 'CON_TRAMITE', 'SIN_RES', 'RES_MEDIO', 'SOLO_CEDULA'];
    let i = 900;
    for (const caso of casos) {
      const filas = await G.escribirEnCaras(dir, 'EXPEDIENTES', caso, i++, r, I, true, ['paginas', 'crudo', 'un_pdf'], { subcarpeta: true, carpeta: 'normal' });
      const [pag, crudo, uno] = filas;
      // Partido, en carpeta: los archivos llegan en el orden del disco (revuelto) y se ordenan con ordenarPaginas.
      const enCarpeta = async fila => {
        const nombres = fs.readdirSync(path.join(dir, fila.archivo)).sort(() => r() - 0.5);
        const orden = D.ordenarPaginas(nombres);
        controlar(igual(orden, fila.archivos), `${caso} (${fila.forma}): el orden de las páginas es el de las fojas`);
        return D.diagnosticarCarpeta({ ruta: fila.archivo, archivos: orden.map(n => ({ nombre: n, ruta: fila.archivo + '/' + n, leer: async () => ({ bytes: fs.readFileSync(path.join(dir, fila.archivo, n)) }) })) }, deps);
      };
      const a = await enCarpeta(pag), b = await enCarpeta(crudo);
      const unoNombre = uno.archivos[0];
      const c = await D.diagnosticarPdf({ bytes: fs.readFileSync(path.join(dir, uno.archivo, unoNombre)), ruta: uno.archivo + '/' + unoNombre }, deps);
      regs.push(a, b);
      const vista = x => ({ estado: x.estado, expediente: x.expediente, paginas: x.paginas, clase: x.clase, resolucion: x.resolucion, ddjj: D.ddjjDe(x), cedulas: x.cedulas,
        tramite: x.tramite, doc_fecha: x.doc_fecha, version_pdf: x.version_pdf, productor: x.productor,
        pags: D.paginasDe(x).map(p => [p.clase, p.calidad, p.enBlanco, p.marcas, p.caracteres, p.imgBytes]) });
      const [va, vb, vc] = [a, b, c].map(vista);
      controlar(a.estado === 'ok' && igual(va, vb) && igual(va, vc),
        `${caso}: el mismo diagnóstico en un PDF y partido en páginas (${['resolucion', 'ddjj', 'cedulas', 'tramite', 'paginas', 'clase', 'pags'].filter(k => !igual(va[k], vc[k]) || !igual(va[k], vb[k])).join(', ') || 'igual'})`);
      // Las caras: del nombre de cada archivo en la carpeta; en el PDF solo, ninguna.
      const pa = D.paginasDe(a);
      controlar(pa.every((p, k) => p.lado === (/Frente/.test(pag.archivos[k]) ? 'frente' : 'dorso') && p.primera) && D.paginasDe(c).every(p => p.lado === null),
        `${caso}: cada página con su cara, del nombre del archivo`);
      // Los dorsos en blanco del manifiesto, en blanco; ninguno cuenta para la ventana final.
      const blancas = pa.map((p, k) => (p.enBlanco ? k + 1 : 0)).filter(Boolean);
      controlar(igual(blancas, pag.en_blanco), `${caso}: las páginas en blanco son las del manifiesto (${JSON.stringify(blancas)} · ${JSON.stringify(pag.en_blanco)})`);
      if (pag.esperado.unidades.length) {
        const [d0, h0] = pag.esperado.unidades[0];
        controlar(a.resolucion && a.resolucion.desde + 1 === d0 && a.resolucion.hasta + 1 === h0 && a.resolucion.lectura === 'completa',
          `${caso}: la resolución entre archivos (${a.resolucion ? `${a.resolucion.desde + 1} a ${a.resolucion.hasta + 1}` : 'no'}, tendría que ser ${d0} a ${h0})`);
        // La ventana final no cuenta los dorsos en blanco: «fin» son las páginas con contenido después de la resolución.
        const llenasDespues = pa.slice(h0).filter(p => !p.enBlanco && (p.clase !== 'VACIA' || p.sinPerfil)).length;
        controlar(a.resolucion && a.resolucion.fin === llenasDespues && a.resolucion.fin < pa.length - h0, `${caso}: la ventana final salta los dorsos en blanco (fin ${a.resolucion && a.resolucion.fin})`);
      } else controlar(!a.resolucion, `${caso}: sin resolución, ninguna`);
      controlar(a.carpeta === true && a.archivos === pag.archivos.length && a.exp_de === 'ruta' && b.firma === D.firmaCarpeta(crudo.archivos) && !JSON.stringify(a).includes('RESOLUCI'),
        `${caso}: el registro de la carpeta (sin una letra del texto)`);
    }
    // Una cara dañada en la carpeta: se mira igual, sin esa página, y se cuenta.
    const roto = path.join(dir, 'roto');
    fs.mkdirSync(roto);
    const fila = (await G.escribirEnCaras(roto, '', 'RES_FINAL', 950, r, I, true, ['paginas'], { carpeta: 'normal' }))[0];
    const nombres = fila.archivos;
    fs.writeFileSync(path.join(roto, fila.archivo, nombres[3]), Buffer.from('%PDF-1.5\nbasura'));
    fs.writeFileSync(path.join(roto, fila.archivo, nombres[4]), Buffer.alloc(0));
    const conRoto = await D.diagnosticarCarpeta({ ruta: fila.archivo, archivos: nombres.map(n => ({ nombre: n, leer: async () => ({ bytes: fs.readFileSync(path.join(roto, fila.archivo, n)) }) })) }, deps);
    controlar(conRoto.estado === 'ok' && conRoto.paginas === nombres.length - 2 && igual(conRoto.archivos_mal, { danado: 1, vacio: 1 }) && !!conRoto.resolucion,
      `una cara dañada y una vacía: el expediente se mira sin ellas (${conRoto.estado}, ${conRoto.paginas} de ${nombres.length}, ${JSON.stringify(conRoto.archivos_mal)})`);
    // Un error al leer del disco sale tal cual (lo decide quien llama: el proceso lo manda como «lectura»).
    let tiro = null;
    try { await D.diagnosticarCarpeta({ ruta: 'x', archivos: [{ nombre: '0001_FrenteColor-1-1.pdf', leer: async () => { const e = new Error('no'); e.name = 'NotFoundError'; throw e; } }] }, deps); }
    catch (e) { tiro = e.name; }
    controlar(tiro === 'NotFoundError', `un error al leer del disco sale como tal (${tiro})`);
    // El resumen con carpetas de páginas: las cifras nuevas, y pasa el control.
    const archivosListados = [];
    for (const g of regs) for (const n of fs.readdirSync(path.join(dir, g.ruta))) archivosListados.push({ ruta: g.ruta + '/' + n, tamano: fs.statSync(path.join(dir, g.ruta, n)).size });
    archivosListados.push({ ruta: 'config.ini', tamano: 50 });
    const res = D.resumenDiagnostico(regs, { modo: 'todo', archivos: archivosListados, equipo: { procesos: 1 } });
    controlar(D.controlResumen(res).ok && /Expedientes: 16 · en un solo PDF: 0 · en carpeta de páginas: 16 \(archivos por expediente: mediana \d+/.test(res)
      && /Caras, por el nombre del archivo: frentes [\d.]+ · dorsos [\d.]+ · sin cara 0 · con el número de orden adelante: [\d.]+ de [\d.]+/.test(res)
      && /Caras miradas: frentes [\d.]+ \(en blanco probables: \d+\) · dorsos [\d.]+ \(en blanco probables: [\d.]+, [\d,]+ %\)/.test(res)
      && /Archivos de las carpetas de páginas \(todo lo listado\): /.test(res) && /todo el disco: 16 expedientes \([\d.]+ archivos PDF\)/.test(res) && /otros: ini 1/.test(res),
      'el resumen con carpetas de páginas: expedientes en un PDF o en carpeta, caras y dorsos en blanco, y pasa el control');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/**
 * La declaración jurada fuera de la resolución (ddjjDe), de lo guardado: con marcas inventadas, con los expedientes cortos
 * del generador (la resolución en el primer tercio nombra la declaración) en un PDF y en caras, y con un registro de antes
 * (disco-4, con la `ddjj` de la regla anterior) que no se vuelve a mirar. Las respuestas de D de antes: la de la misma
 * página sigue valiendo, la de otra no se muestra como de ningún caso y se cuenta aparte. Y el grupo H: la fecha de
 * posesión que leen las reglas en la resolución, la página donde aparece, y al resumen solo el recuento.
 */
/**
 * La resolución que SUSPENDE el trámite (y el emplazamiento que la precede) no es una leída entera con fecha: va a I, no a
 * H; el registro guarda el tipo y si se leyó la fecha; el punto 9 la separa de las encontradas; las respuestas de H de
 * antes que ya no son de H se cuentan aparte, y de lo mirado con disco-4 se vuelve a mirar solo lo que puede cambiar.
 * Expedientes inventados de 43 fojas, con el OCR sucio (sin tildes, «VlSTO», «N°0535»).
 */
async function suspensiones() {
  const REL = 'Atento a lo solicitado y a las constancias de autos, se incorpora a las presentes la documentacion que antecede. '
    + 'Remitase a la dependencia que corresponda para la continuidad del procedimiento administrativo en curso. ';
  const base = E => Array.from({ length: 43 }, (_, k) => `Expte. ${E} - foja ${k + 1} - ` + REL + REL);
  const visto = E => `RESOLUCION Nro. 4321 CORDOBA, 3 MAR 2016 VlSTO: El expediente N° ${E}, por el cual el Sr. PEDRO INVENTADO solicita la inscripcion de la posesion. ` + REL;
  const suspende = E => 'Que el rogante no dio cumplimiento a lo requerido. Por ello, EL PRESIDENTE DE LA UNIDAD EJECUTORA RESUELVE: 1°.- SUSPENDASE el tramite del Expediente '
    + `N°${E}, sin perjuicio que el rogante pueda solicitar la continuidad del mismo previo a dar cumplimiento a lo establecido por los articulos 9 y 10 de la Ley N° 9.150, `
    + 'en cuyo caso se ordenara la reanudacion de las actuaciones. 2°.- PROTOCOLICESE y archivese. RESOLUCION Nro. 4321 ' + REL;
  const E = ['0535-400001/2005', '0535-400002/2005', '0535-400003/2005', '0535-400004/2005', '0535-400005/2005'];
  const exps = E.map(base);
  // 1: la suspensión de siempre (VISTO y RESUELVE en dos fojas).
  exps[0][39] = visto(E[0]); exps[0][40] = suspende(E[0]);
  // 2: el emplazamiento de Dictámenes y, en la foja siguiente, la parte dispositiva sin su primera foja: la «dudosa» no se
  // arma con el emplazamiento.
  exps[1][38] = `Ref. Expte. N° ${E[1]}.- Cordoba, 26 de Mayo de 2016. Previo a emitir Dictamen, ante lo observado por la Direccion de Catastro a fs. 13, `
    + 'previo a la prosecucion del tramite, Emplacese al rogante para que dentro del plazo de 60 dias acompañe un plano de mensura, bajo apercibimiento de proceder al archivo de las actuaciones.- NOTIFIQUESE. ' + REL;
  exps[1][39] = suspende(E[1]);
  // 3: la otra redacción, sin RESUELVE legible: «proceder a suspender el curso del trámite».
  exps[2][39] = visto(E[2]);
  exps[2][40] = 'Que corresponde proceder a suspender el curso del tramite de inscripcion posesoria formulado por el Sr. INVENTADO, PEDRO, D.N.I. N° 99.999.999, sin perjuicio que el rogante '
    + 'pueda solicitar la continuidad del mismo previo a dar cumplimiento a lo establecido por los articulos 9 y 10 de la Ley N° 9.150, en cuyo caso se podra reanudar el curso ordinario de las actuaciones. PROTOCOLICESE. ' + REL;
  // 4: la que ordena la inscripción y cuenta que antes se suspendió el trámite: manda la inscripción.
  exps[3][39] = visto(E[3]) + ' Que por Resolucion N° 12 se dispuso SUSPENDER el tramite, y el rogante cumplio lo requerido. Que la antiguedad de la posesion declarada por el rogante es de 25 años al 18/07/2015.';
  exps[3][40] = `EL PRESIDENTE RESUELVE: ARTICULO 1°.- ORDENAR la inscripcion en el Registro Personal de Poseedores del inmueble empadronado en la cuenta N° 1101-1234567/8, expediente N° ${E[3]}. `
    + 'ARTICULO 2°.- PROTOCOLICESE. ' + REL;
  // 5: la que deja sin efecto la que había suspendido el trámite: no suspende nada.
  exps[4][39] = visto(E[4]);
  exps[4][40] = 'EL PRESIDENTE RESUELVE: ARTICULO 1°.- DEJAR SIN EFECTO la Resolucion N° 12 que dispuso SUSPENDER el tramite del expediente. ARTICULO 2°.- PROTOCOLICESE. ' + REL;
  const bytes = Buffer.from('%PDF-1.4\n% inventado\n');
  const regs = [];
  for (let i = 0; i < E.length; i++) regs.push(await D.diagnosticarPdf({ bytes, ruta: `documento_${E[i].replace('/', '-')}_ab.pdf` }, { pdfjsLib: pdfjsFalso(exps[i]), PDFLib: null, T, X, S }));
  const [r1, r2, r3, r4, r5] = regs.map(r => r.resolucion || {});
  controlar(r1.desde === 39 && r1.tipo === 'SUSPENDE' && r1.con_fecha === false && r1.lectura === 'completa' && !r1.ordena,
    `la suspensión: el registro guarda el tipo y que no hay fecha (${JSON.stringify(r1)})`);
  controlar(r2.desde === 39 && r2.hasta === 39 && r2.dudosa === true && r2.tipo === 'SUSPENDE', `el emplazamiento no se toma por la primera foja de la resolución (${JSON.stringify(r2)})`);
  controlar(r3.tipo === 'SUSPENDE' && r4.tipo === 'INSCRIPCION' && r4.con_fecha === true && r4.ordena && r4.lectura === 'completa' && r5.tipo === 'CANCELA',
    `«proceder a suspender» suspende; si ordena la inscripción manda la inscripción; la que deja sin efecto la suspensión no suspende (${[r3, r4, r5].map(r => r.tipo).join(', ')})`);
  controlar(!/SUSPEND|RESOLUCI|INVENTADO/.test(JSON.stringify(regs).replace(/"tipo":"SUSPENDE"/g, '')), 'el registro no lleva el texto (solo el tipo, corto)');
  const grupos = D.porExpediente(regs), gDe = e => grupos.find(g => g.expediente === e);
  controlar(E.slice(0, 3).every(e => D.gruposDeRevision(gDe(e)).includes('I') && !D.gruposDeRevision(gDe(e)).includes('H'))
    && D.gruposDeRevision(gDe(E[3])).includes('H') && !D.gruposDeRevision(gDe(E[3])).includes('I') && !D.gruposDeRevision(gDe(E[4])).some(x => x === 'H' || x === 'I'),
    'las que suspenden van a I y no a H; H, solo la que evalúa la posesión con la fecha leída');
  // Las respuestas de H de antes: la de la suspensión ya no es de H, queda guardada y se cuenta aparte.
  const resp = { ['H|' + E[0]]: { r: 'no', f: '1990-01-01' }, ['H|' + E[4]]: { r: 'no' }, ['H|' + E[3]]: { r: 'si', f: '1990-07-18' } };
  const mu = D.muestraRevision(regs, {}, resp), casos = g => mu.casos.filter(c => c.g === g);
  controlar(igual(casos('I').map(c => c.expediente), E.slice(0, 3)) && igual(casos('H').map(c => c.expediente), [E[3]]) && igual(mu.anterioresH, { si: 0, no: 2, nose: 0 })
    && D.respuestaDe(resp, casos('H')[0]).r === 'si', `I con las tres suspensiones; las respuestas de H que ya no son de H, aparte (${JSON.stringify(mu.anterioresH)})`);
  const res = D.resumenDiagnostico(regs, { modo: 'todo', revision: resp }), p14 = res.slice(res.indexOf('\n14. '));
  controlar(D.controlResumen(res).ok && /- De las encontradas, por el tipo que leyó el texto: suspenden 3 · desestiman 0 · cancelan 1 · aprueban o emplazan 0/.test(res)
    && /- H\. La fecha de posesión que leyó el texto, en la resolución leída entera: 1 caso \(de 1\) · sí 1 · no 0/.test(p14)
    && /- I\. Resolución de suspensión, según el texto: 3 casos \(de 3\) · sí 0 · no 0 · no sé 0 · sin responder 3/.test(p14)
    && /- H, contestadas con la regla anterior \(que tomaba también las resoluciones que no evalúan la posesión, como la de suspensión\) en expedientes que ya no son de H: 2 · sí 0 · no 2 · no sé 0/.test(p14),
    'el resumen: el punto 9 con las suspensiones aparte, I y las de H de antes en el 14, y pasa el control');
  // Lo mirado con disco-4: se vuelven a mirar las que no ordenan la inscripción y la «dudosa»; la que ordena, no.
  const de4 = r => { const o = JSON.parse(JSON.stringify(r)); o.v = 'disco-4'; if (o.resolucion) { delete o.resolucion.tipo; delete o.resolucion.con_fecha; } return o; };
  const viejos = regs.map(de4), x = r => ({ tamano: r.tamano, fechaMod: r.fechaMod });
  controlar(viejos.map((r, i) => D.yaMirado(r, x(regs[i]))).join() === 'false,false,false,false,false',
    'de disco-4 vuelven a mirarse todas las que tienen una resolución encontrada');
  const de5 = r => { const o = JSON.parse(JSON.stringify(r)); o.v = 'disco-5'; if (o.resolucion) delete o.resolucion.posesion; return o; };
  controlar(regs.map(r => D.yaMirado(de5(r), x(r))).join() === 'false,false,false,false,false' && regs.map(r => D.yaMirado(r, x(r))).every(Boolean),
    'de disco-5 también; lo de disco-6, nada');
  // Hasta volver a mirarlas, la suspensión de disco-4 no está en H (no ordena) y la de inscripción sí.
  const gv = D.porExpediente(viejos);
  controlar(!D.gruposDeRevision(gv.find(g => g.expediente === E[0])).includes('H') && D.gruposDeRevision(gv.find(g => g.expediente === E[3])).includes('H'),
    'lo de disco-4: H por la que ordena la inscripción, hasta volver a mirar');
}

/**
 * La planilla contra la resolución leída por texto en el disco (disco-6): de cada expediente, la resolución que vale si
 * entra en H y tiene la fecha guardada (posesionesLeidas), contra la estimación de la planilla (compararConDisco de
 * pierri_sia.js), en la muestra al azar fija y en todo lo leído; y el punto 16 del resumen, solo cifras. Registros y
 * planilla inventados, con el resultado de cada uno elegido de antemano: los números esperados se cuentan al armarlos.
 */
function contraPlanilla() {
  const P = require('../pierri_core.js');
  // Cuatro maneras, más el borde: [año de la resolución, antigüedad que declara la planilla (ingreso 2012-03-01), qué pasa].
  const MODOS = [
    [1990, 20, 'coincide', 'nueva', '1 a 2'],                         // las dos elegibles; la planilla, dos años después
    [2008, 12, 'planilla_elegible', 'vieja', '6 a 10'],              // la planilla dice elegible y la resolución no
    [1995, 3, 'planilla_no_elegible', 'nueva', 'más de 10'],         // la planilla dice no elegible y la resolución sí
    [2010, 2, 'coincide', 'igual', 'igual año'],                      // las dos no elegibles, el mismo año
  ];
  const BORDE = [2005, 6, 'planilla_no_elegible', 'nueva', '1 a 2']; // 15/06/2005 y 01/03/2006: las dos en el borde
  // Expedientes inventados: 600 fuera de la muestra al azar y 6 adentro (1 de cada 200 por su número).
  const fuera = [], dentro = [];
  for (let k = 0; fuera.length < 600 || dentro.length < 6; k++) {
    const e = `0535-2${String(k).padStart(5, '0')}/2010`;
    if (S.enMuestra(e)) { if (dentro.length < 6) dentro.push(e); } else if (fuera.length < 600) fuera.push(e);
  }
  const exps = fuera.concat(dentro), regs = [], porExp = new Map();
  const vacia = () => ({ comparadas: 0, coinciden: 0, borde: 0, bordeSi: 0, pe: 0, pn: 0, tramos: {}, difs: [] });
  const esperado = { todo: vacia(), muestra: vacia() };
  const pagsDe = n => Buffer.from(D.empaquetarPaginas(Array.from({ length: n }, () => ({ calidad: 2, clase: 'TEXTO', caracteres: 900 })))).toString('base64');
  const reg = (e, i, res) => ({ v: D.VERSION_REGLAS, ruta: `exp/${e.replace('/', '-')}/${i}.pdf`, nombre: `${i}.pdf`, estado: 'ok', expediente: e, exp_de: 'ruta', paginas: 12, pp: pagsDe(12),
    ms: { total: 500 }, en_muestra: S.enMuestra(e), resolucion: res });
  exps.forEach((e, i) => {
    const m = i % 25 === 24 ? BORDE : MODOS[i % 4], [anioRes, ant, que, lado, tramo] = m;
    const res = { desde: 9, hasta: 10, ordena: true, fin: 1, k: 11, lectura: 'completa', tipo: 'INSCRIPCION', con_fecha: true,
      posesion: { fecha_inicio_declarada: `${anioRes}-06-15`, pagina: 10 } };
    // Uno de cada 50, partido: antes, otra resolución que no ordena la inscripción (manda la que ordena).
    if (i % 50 === 7) regs.push(reg(e, 0, { desde: 2, hasta: 3, ordena: false, fin: 8, k: 4, lectura: 'completa', tipo: 'TRAMITE', con_fecha: false }));
    regs.push(reg(e, 1, res));
    porExp.set(e, { expediente: e, fecha_ingreso: '2012-03-01', antiguedad: ant });
    for (const M of S.enMuestra(e) ? [esperado.todo, esperado.muestra] : [esperado.todo]) {
      M.comparadas++; if (que === 'coincide') M.coinciden++; else if (que === 'planilla_elegible') M.pe++; else M.pn++;
      if (m === BORDE) { M.borde++; if (que === 'coincide') M.bordeSi++; }
      M.tramos[lado + '|' + tramo] = (M.tramos[lado + '|' + tramo] || 0) + 1;
      M.difs.push(2012 - ant - anioRes);
    }
  });
  // Lo que no se compara: sin la fila de la planilla, una fila sin antigüedad, una incompleta, una que suspende, una sin
  // fecha, y una mirada con disco-5 (sin la fecha guardada: «Seguir» la vuelve a mirar).
  const extra = k => `0535-3${String(k).padStart(5, '0')}/2011`;
  regs.push(reg(extra(1), 1, { desde: 9, hasta: 10, ordena: true, lectura: 'completa', tipo: 'INSCRIPCION', con_fecha: true, posesion: { fecha_referencia: '2011-04-01', antiguedad_anios: 30, antiguedad_meses: 0 } }));
  regs.push(reg(extra(2), 1, { desde: 9, hasta: 10, ordena: true, lectura: 'completa', tipo: 'INSCRIPCION', con_fecha: true, posesion: { fecha_inicio_declarada: '1980-01-01', pagina: 9 } }));
  porExp.set(extra(2), { expediente: extra(2), fecha_ingreso: '2012-03-01', antiguedad: null });
  regs.push(reg(extra(3), 1, { desde: 9, hasta: 10, ordena: true, lectura: 'incompleta', tipo: 'INSCRIPCION', con_fecha: true }));
  regs.push(reg(extra(4), 1, { desde: 9, hasta: 10, ordena: false, lectura: 'completa', tipo: 'SUSPENDE', con_fecha: false }));
  regs.push(reg(extra(5), 1, { desde: 9, hasta: 10, ordena: true, lectura: 'completa', tipo: 'INSCRIPCION', con_fecha: false }));
  regs.push(Object.assign(reg(extra(6), 1, { desde: 9, hasta: 10, ordena: true, lectura: 'completa', tipo: 'INSCRIPCION', con_fecha: true }), { v: 'disco-5' }));
  for (const k of [3, 4, 5, 6]) porExp.set(extra(k), { expediente: extra(k), fecha_ingreso: '2012-03-01', antiguedad: 10 });

  const pl = D.posesionesLeidas(regs);
  controlar(pl.lecturas.length === exps.length + 2 && pl.sinGuardar === 1 && pl.lecturas.every(l => !('pagina' in l.posesion) && l.tipo === 'INSCRIPCION'),
    `posesionesLeidas: la que entra en H con la fecha guardada; la de disco-5, aparte (${pl.lecturas.length}, sin guardar ${pl.sinGuardar})`);
  const x = S.compararConDisco(pl.lecturas, porExp, {}, null);
  const mediana = l => { const a = l.slice().sort((p, q) => p - q); return a.length ? a[Math.floor(a.length / 2)] : null; };
  const igualA = (M, E) => M.comparadas === E.comparadas && M.coinciden === E.coinciden && M.borde.comparadas === E.borde && M.borde.coinciden === E.bordeSi
    && M.cambia.planilla_elegible === E.pe && M.cambia.planilla_no_elegible === E.pn && M.mediana === mediana(E.difs)
    && M.tramos.every(t => t.n === (E.tramos[t.lado + '|' + t.t] || 0)) && M.tramos.reduce((a, t) => a + t.n, 0) === E.comparadas;
  controlar(igualA(x.todo, esperado.todo) && x.lecturas === exps.length + 2 && x.sin_planilla === 1 && x.sin_estimar === 1 && x.margen === 12,
    `compararConDisco, todo lo leído: coincide, borde, cambian de lado, mediana y tramos (${JSON.stringify({ c: x.todo.comparadas, si: x.todo.coinciden, cambia: x.todo.cambia, mediana: x.todo.mediana })})`);
  controlar(esperado.muestra.comparadas === 6 && igualA(x.muestra, esperado.muestra) && x.muestra.expedientes === [...porExp.keys()].filter(S.enMuestra).length && x.muestra.leidas === 6,
    `compararConDisco, la muestra al azar: lo mismo, solo con los 6 de la muestra (${JSON.stringify({ c: x.muestra.comparadas, si: x.muestra.coinciden, cambia: x.muestra.cambia })})`);
  const cambianE = exps.filter((e, i) => (i % 25 === 24 ? BORDE : MODOS[i % 4])[2] !== 'coincide');
  controlar(igual(x.cambian.map(c => c.expediente), cambianE) && x.cambian.every((c, k) => c.de === (exps.indexOf(cambianE[k]) % 25 === 24 ? BORDE : MODOS[exps.indexOf(cambianE[k]) % 4])[2]),
    `los que cambian de lado, cada uno con lo que decía la planilla (${x.cambian.length})`);
  // Con margen 0, el borde no cuenta; con otro corte, cambia lo que coincide (el resultado es con el criterio configurado).
  const x0 = S.compararConDisco(pl.lecturas, porExp, { margenBordeMeses: 0 }, null), x2 = S.compararConDisco(pl.lecturas, porExp, { fechaCorte: '2011-01-01' }, null);
  controlar(x0.margen === 0 && x0.todo.borde.comparadas === 0 && x2.todo.coinciden !== x.todo.coinciden, 'el borde, solo con margen; el resultado, con el criterio configurado');
  // compararConLeidas sigue igual: la diferencia sin signo.
  const leidas = [{ hash: 'a', derivado: { expediente: exps[1], tipo_documento: 'RESOLUCION_INSCRIPCION', posee_desde: '2008-06-15', elegibilidad: P.evaluarElegibilidad(P.parseFecha('2008-06-15'), {}) } }];
  const v = S.compararConLeidas(leidas, porExp, {}, null);
  controlar(v.comparadas === 1 && v.coinciden === 0 && v.diferencia_mediana_anios === 8 && leidas[0].planilla_estimaba.clasificacion === 'ELEGIBLE', `compararConLeidas no cambia (${JSON.stringify(v)})`);

  // El punto 16 del resumen: solo cifras, en dos números juntos, y pasa el control.
  const res = D.resumenDiagnostico(regs, { modo: 'todo', contraPlanilla: Object.assign({}, x, { cambian: undefined }) }), p16 = res.slice(res.indexOf('\n16. '));
  const pct = (a, b) => `${D.dec(a / b * 100, 0)} %`;
  controlar(D.controlResumen(res).ok && res.includes('\n16. La planilla contra la resolución leída por texto (sin controlar')
    && p16.includes(`- Resoluciones leídas enteras por texto que evalúan la posesión, con la fecha leída: ${D.miles(exps.length + 3)} · todavía sin la fecha guardada (miradas con las reglas anteriores: «Seguir» las vuelve a mirar una vez): 1`)
    && p16.includes(`- En la muestra al azar (1 de cada 200 por el número de expediente; ${x.muestra.expedientes} de la planilla, 6 con la resolución leída en el disco): coincide el resultado en ${esperado.muestra.coinciden} de 6 (${pct(esperado.muestra.coinciden, 6)})`)
    && p16.includes(`- En todo lo leído por texto (no es al azar): coincide el resultado en ${esperado.todo.coinciden} de ${esperado.todo.comparadas} (${pct(esperado.todo.coinciden, esperado.todo.comparadas)})`)
    && p16.includes(`· la planilla decía no elegible y la resolución sí: muestra ${esperado.muestra.pn} · todo ${esperado.todo.pn}`)
    && /- La diferencia en años, en todo lo leído: la planilla más vieja, más de 10: 0 · 6 a 10: \d+ · 3 a 5: 0 · 1 a 2: 0 · igual año: \d+ · la planilla más nueva, 1 a 2: \d+ · 3 a 5: 0 · 6 a 10: 0 · más de 10: \d+/.test(p16)
    && !exps.some(e => res.includes(e) || res.includes(e.replace('/', '-'))) && !/\d{4}-\d{2}-\d{2}|1990|2008/.test(p16),
    'el punto 16: cuántas hay, la muestra al azar y todo lo leído juntos, el borde, los que cambian, los tramos; sin expedientes ni fechas, y pasa el control');
  const sinPl = D.resumenDiagnostico(regs, { modo: 'todo' });
  controlar(/\n16\. [^\n]*\n- Resoluciones[^\n]*\n- Sin la planilla de trámites: no hay con qué comparar\.(?:\n\n18\. |$)/.test(sinPl) && D.controlResumen(sinPl).ok, 'sin la planilla, el punto 16 lo dice');
  controlar(!D.resumenDiagnostico(regs.map(r => Object.assign({}, r, { resolucion: null })), {}).includes('\n16. '), 'sin resoluciones con la fecha, no hay punto 16');
  // El control frena un punto 16 con una fecha o un expediente.
  controlar(!D.controlResumen('16. La planilla contra la resolución\n- desde el 15/06/1990').ok && !D.controlResumen('16. x\n- ' + exps[0]).ok, 'el control frena una fecha o un expediente en el punto 16');
}

/**
 * El emplazamiento sin respuesta (disco-7). Textos inventados, con el OCR sucio: la cédula que transcribe un emplazamiento
 * bajo apercibimiento de archivo («Se hace saber a Ud.», como la del disco, con otros datos), la providencia suelta, el
 * emplazamiento seguido de una presentación (no se marca), seguido de la resolución que ordena la inscripción (manda la
 * resolución), con las páginas del final sin texto (no se sabe: no se marca), y partido entre dos fojas.
 */
async function emplazamientos() {
  const REL = 'Atento a lo solicitado y a las constancias de autos, se incorpora a las presentes la documentacion que antecede. '
    + 'Remitase a la dependencia que corresponda para la continuidad del procedimiento administrativo en curso. ';
  const base = E => Array.from({ length: 30 }, (_, k) => `Expte. ${E} - foja ${k + 1} - ` + REL + REL);
  const cedula = E => `CEDULA DE NOTIFlCACI0N — UNIDAD EJECUTORA DE SANEAMIENTO DE TITULOS – DOMICILIO Calle Inventada 100 SEÑOR/RA: PRUEBA ANA — DOMICILIO: Pasaje Falso 2 — `
    + `Se hace saber a Ud. Que en el expediente caratulado: Nro. ${E} PRUEBA ANA SOLICITA INSCRIPCION EN EL REGISTRO DE POSESION" Se ha dictado la siguiente resolucion: `
    + 'Cordoba, 30 de Abril de 2014. Advirtiendo el proveyente que el Sr/a PRUEBA ANA, no ha acreditado lo dispuesto en el art. 10 inc. c en cuanto dispone: "c) de la Antiguedad del '
    + 'Ejercicio de la Posesion", de las constancias de autos no se justifica con documentacion alguna lo dispuesto supra asi como copias de DNI de poseedor y testigos, es por ello '
    + 'que previo a proseguir el presente tramite se EMPLAZA al rogante para que en el termino de 20 dias corridos acompañe documentacion fehaciente que acredite la posesion '
    + 'declarada (Art. 10 y 6 ley 9150). Asimismo se emplaza para que el mismo plazo complete la Declaracion Jurada. Todo bajo apercibimlento de archivo de las actuaciones. '
    + 'Notifiquese. Fdo. Jefa de Area.-';
  const providencia = E => `Ref. Expte. N° ${E}. Cordoba, 3 de junio de 2013. Advirtiendo el proveyente que no se acompaño la documentacion requerida, previo a proseguir el `
    + 'tramite EMPLACESE al rogante para que en el plazo de 15 dias acompañe el plano de mensura, bajo apercibimiento de archivo de las actuaciones. Notifiquese. ' + REL;
  const presentacion = E => `Sr. Jefe de Area: quien suscribe, en el expediente ${E}, se presenta y acompaña la documentacion requerida: boleto de compraventa, recibos de luz `
    + 'y la declaracion de los testigos. Saluda atentamente. ' + REL;
  const visto = E => `RESOLUCION Nro. 4321 CORDOBA, 3 MAR 2016 VlSTO: El expediente N° ${E}, por el cual el Sr. PEDRO INVENTADO solicita la inscripcion de la posesion. `
    + 'Que la antiguedad de la posesion declarada por el rogante es de 25 años al 18/07/2015. ' + REL;
  const inscribe = E => `EL PRESIDENTE DE LA UNIDAD EJECUTORA RESUELVE: ARTICULO 1°.- ORDENAR la inscripcion en el Registro Personal de Poseedores del inmueble, expediente N° ${E}. `
    + 'ARTICULO 2°.- PROTOCOLICESE. ' + REL;
  const E = ['0999-420001/2004', '0999-420002/2004', '0999-420003/2004', '0999-420004/2004', '0999-420005/2004', '0999-420006/2004', '0999-420007/2004'];
  const exps = E.map(base);
  // 1: la cédula del emplazamiento es lo último; 2: la providencia suelta y, después, su cédula sin título («Se hace saber a Ud.»).
  exps[0][29] = cedula(E[0]);
  exps[1][28] = providencia(E[1]); exps[1][29] = `Sr. PRUEBA ANA Domicilio: Pasaje Falso 2. Se hace saber a Ud. lo dispuesto en el expediente ${E[1]}. En el dia de la fecha me constitui en el domicilio. Recibi copia. ` + REL;
  // 3: el emplazamiento y, después, la presentación del rogante: no se marca.
  exps[2][27] = cedula(E[2]); exps[2][28] = presentacion(E[2]); exps[2] = exps[2].slice(0, 29);
  // 4: el emplazamiento y, después, la resolución que ordena la inscripción: manda la resolución.
  exps[3][25] = providencia(E[3]); exps[3][28] = visto(E[3]); exps[3][29] = inscribe(E[3]);
  // 5: el emplazamiento y, después, dos páginas sin texto (una imagen sin OCR: no se sabe qué es): no se marca.
  exps[4][27] = cedula(E[4]); exps[4][28] = ''; exps[4][29] = '';
  // 6: partido entre dos fojas («EMPLACESE…» en una y «…bajo apercibimiento de archivo» en la otra).
  exps[5][28] = `Ref. Expte. N° ${E[5]}. Advirtiendo el proveyente que falta el plano, previo a proseguir EMPLACESE al rogante para que acompañe el plano de mensura. ` + REL;
  exps[5][29] = 'dentro del plazo de diez dias, todo bajo apercibimiento de archivo de las actuaciones. Notifiquese. ' + REL;
  // 7: sin emplazamiento (la carátula y pases): no se marca.
  const bytes = Buffer.from('%PDF-1.4\n% inventado\n');
  const regs = [];
  for (let i = 0; i < E.length; i++) regs.push(await D.diagnosticarPdf({ bytes, ruta: `documento_${E[i].replace('/', '-')}_em.pdf` }, { pdfjsLib: pdfjsFalso(exps[i]), PDFLib: null, T, X, S }));
  const em = regs.map(r => D.emplazadoEn([r]));
  const M = T.MARCAS, mk = (r, p) => D.paginasDe(r)[p].marcas;
  controlar(regs.every(r => r.v === 'disco-9') && D.VERSION_REGLAS === 'disco-9', 'las reglas son disco-9');
  controlar(em[0] && em[0].pagina === 29 && em[0].global === 29 && mk(regs[0], 29) & M.EMPLAZA && mk(regs[0], 29) & M.CEDULA,
    `la cédula del emplazamiento («Se hace saber a Ud.»), lo último: emplazado, en su página (${JSON.stringify(em[0])})`);
  controlar(em[1] && em[1].pagina === 28 && mk(regs[1], 29) & M.CEDULA && !(mk(regs[1], 29) & M.EMPLAZA),
    `la providencia suelta y su cédula sin título: emplazado, en la página de la providencia (${JSON.stringify(em[1])})`);
  controlar(em[2] === null && mk(regs[2], 27) & M.EMPLAZA, 'el emplazamiento seguido de una presentación: no se marca');
  controlar(em[3] === null && regs[3].resolucion && regs[3].resolucion.ordena && mk(regs[3], 25) & M.EMPLAZA, 'seguido de la resolución que ordena la inscripción: manda la resolución');
  controlar(em[4] === null && mk(regs[4], 27) & M.EMPLAZA, 'con las páginas del final sin texto: no se sabe, no se marca');
  controlar(em[5] && em[5].pagina === 29 && !(mk(regs[5], 28) & M.EMPLAZA) && mk(regs[5], 29) & M.EMPLAZA, 'partido entre dos fojas: se marca la segunda');
  controlar(em[6] === null && !D.paginasDe(regs[6]).some(p => p.marcas & M.EMPLAZA), 'sin emplazamiento: nada');
  controlar(!/EMPLAZ|apercib|PRUEBA ANA/i.test(JSON.stringify(regs)), 'el registro no lleva el texto (la marca va en los bits de la página)');
  // La marca se guarda empaquetada y vuelve igual (en el byte de la cara, que tenía bits libres).
  const pg = D.paginasDe(regs[0]);
  controlar(igual(D.desempaquetarPaginas(D.empaquetarPaginas(pg)).map(p => p.marcas), pg.map(p => p.marcas)) && pg[29].marcas > 127, 'la marca EMPLAZA se guarda y se lee igual');
  // El tipo del emplazamiento leído solo: de trámite (no queda sin tipo); la cédula, cédula.
  controlar(X.extraerDeTexto(providencia(E[1])).extraido.tipo_documento === 'RESOLUCION_TRAMITE' && X.extraerDeTexto(cedula(E[0])).extraido.tipo_documento === 'CEDULA_NOTIFICACION',
    'leído solo: la providencia es de trámite; la cédula, cédula');
  // Las marcas una por una: hacen falta el apercibimiento de archivo y otra.
  const casos = [
    ['solo el apercibimiento', 'Todo bajo apercibimiento de archivo de las actuaciones.', false],
    ['solo el verbo', 'Se emplaza al rogante para que acompañe el plano.', false],
    ['el verbo y el apercibimiento, con el OCR sucio', 'EMPLACESE al rogante, bajo apercibimlento de archivo.', true],
    ['«previo a proseguir» y el apercibimiento', 'previo a proseguir, acompañe el plano bajo apercibimiento de disponer el archivo.', true],
    ['«el proveyente» y el apercibimiento', 'Advirtiendo el proveyente la falta del plano, bajo apercibimiento de archivo.', true],
    ['la que hace efectivo el apercibimiento', 'Vencido el plazo, hacer efectivo el apercibimiento de archivo: ARCHIVENSE las actuaciones.', false],
    ['la que ordena la inscripción y cuenta el emplazamiento', 'Que se emplazo al rogante bajo apercibimiento de archivo y cumplio. RESUELVE: ARTICULO 1°.- ORDENAR la inscripcion en el Registro Personal de Poseedores.', false],
  ];
  for (const [que, t, espera] of casos) controlar(!!X.marcasEmplazamiento(t) === espera, `emplazamiento: ${que} → ${espera ? 'sí' : 'no'}`);
  controlar(X.esCedulaTexto('Se hace saber a Ud. lo resuelto: VISTO: El expediente') && !X.esCedulaTexto('Se hace saber que el plazo vence el lunes.'), 'cédula: «Se hace saber a Ud.» sí; «se hace saber» sin a quién, no');
  // Por expediente, la revisión a ojo (K) y el punto 9.
  const planilla = new Map(E.map((e, i) => [e, { grupo: i < 2 ? 'con_resolucion' : 'sin_resolucion' }]));
  const grupos = D.porExpediente(regs), gDe = e => grupos.find(g => g.expediente === e);
  controlar(D.gruposDeRevision(gDe(E[0])).includes('K') && D.gruposDeRevision(gDe(E[1])).includes('K') && !D.gruposDeRevision(gDe(E[2])).includes('K') && !D.gruposDeRevision(gDe(E[3])).includes('K'),
    'K: los emplazados sin respuesta, nada más');
  const mu = D.muestraRevision(regs, {}, { ['K|' + E[0]]: { r: 'si' } }), k = mu.casos.filter(c => c.g === 'K');
  controlar(k.length === 3 && k[0].desde === 29 && k[0].hasta === 29 && k[0].pregunta === '¿El último acto es un emplazamiento sin respuesta?' && k.every(c => c.id === 'K|' + c.expediente),
    `K: el caso con la página del emplazamiento y su pregunta (${JSON.stringify(k.map(c => [c.expediente, c.desde]))})`);
  const res = D.resumenDiagnostico(regs, { modo: 'todo', planilla, revision: { ['K|' + E[0]]: { r: 'si' } } }), p14 = res.slice(res.indexOf('\n14. '));
  controlar(D.controlResumen(res).ok && /- Emplazados sin respuesta \(el último acto con contenido es un emplazamiento bajo apercibimiento de archivo, sin nada después; contexto, se evalúan igual\): 3 · de ellos, con resolución según la planilla: 2\n/.test(res)
    && /- K\. Emplazado, sin respuesta: el último acto es un emplazamiento bajo apercibimiento de archivo: 3 casos \(de 3\) · sí 1 · no 0 · no sé 0 · sin responder 2/.test(p14),
    'el resumen: los emplazados en el punto 9 (con los que la planilla da con resolución) y K en el 14, y pasa el control');
  const lista = D.emplazadosDe(regs);
  controlar(igual(lista.map(x => [x.expediente, x.global]), [[E[0], 29], [E[1], 28], [E[5], 29]]), 'para el Tablero: los emplazados con su página, sin texto');
  // Un expediente partido en dos archivos: el último acto es el del último archivo; si uno no se pudo abrir, no se sabe.
  const parte1 = Object.assign({}, regs[0], { ruta: 'a/1_' + regs[0].ruta }), parte2 = Object.assign({}, regs[6], { ruta: 'a/2_x.pdf', expediente: E[0] });
  controlar(D.emplazadoEn([parte2, parte1]) === null && D.emplazadoEn([parte1, Object.assign({}, parte2, { ruta: 'a/0_x.pdf' })]).global === 59
    && D.emplazadoEn([parte1, Object.assign({}, parte2, { ruta: 'a/0_x.pdf', estado: 'danado' })]) === null,
    'partido en archivos: cuenta el orden de las rutas; con uno que no abre, no se marca');
  // Lo que se vuelve a mirar de disco-6: lo que puede quedar emplazado (sin la que ordena y con texto en la última página
  // con contenido) y la resolución que no ordena; lo demás sigue valiendo.
  const de6 = r => { const o = JSON.parse(JSON.stringify(r)); o.v = 'disco-6'; const pg = D.paginasDe(o).map(p => Object.assign(p, { marcas: p.marcas & 127 })); o.pp = Buffer.from(D.empaquetarPaginas(pg)).toString('base64'); return o; };
  const x = r => ({ tamano: r.tamano, fechaMod: r.fechaMod });
  controlar(regs.map(r => D.yaMirado(de6(r), x(r))).join() === 'false,false,false,true,true,false,false',
    `de disco-6 se vuelve a mirar lo que puede quedar emplazado; la que ordena y lo que termina sin texto, no (${regs.map(r => D.yaMirado(de6(r), x(r))).join()})`);
  controlar(D.puedeSerEmplazado(de6(regs[6])) && !D.puedeSerEmplazado(de6(regs[3])) && !D.puedeSerEmplazado(de6(regs[4])), 'puedeSerEmplazado: con texto al final y sin la que ordena');
}

/**
 * La cédula que transcribe una resolución (disco-6): no es la resolución ni lleva su tipo. Textos inventados con el OCR
 * sucio (sin tildes, «VlSTO», «notlfica», «NOTIFlCACI0N»): cédulas que transcriben una de inscripción, una de suspensión
 * y una de desestimación (con y sin título, con las fórmulas de quien notifica); una resolución original que dice
 * «notifíquese» y «en el día de la fecha» (no es una cédula); un expediente con la cédula y la original (manda la
 * original, esté la cédula antes o después); y solo la cédula («solo una cédula que la transcribe»).
 */
async function cedulas() {
  const REL = 'Atento a lo solicitado y a las constancias de autos, se incorpora a las presentes la documentacion que antecede. '
    + 'Remitase a la dependencia que corresponda para la continuidad del procedimiento administrativo en curso. ';
  const base = E => Array.from({ length: 43 }, (_, k) => `Expte. ${E} - foja ${k + 1} - ` + REL + REL);
  const visto = E => `RESOLUCION Nro. 4321 CORDOBA, 3 MAR 2016 VlSTO: El expediente N° ${E}, por el cual el Sr. PEDRO INVENTADO solicita la inscripcion de la posesion. `
    + 'Que la antiguedad de la posesion declarada por el rogante es de 25 años al 18/07/2015. ' + REL;
  const inscribe = E => `EL PRESIDENTE DE LA UNIDAD EJECUTORA RESUELVE: ARTICULO 1°.- ORDENAR la inscripcion en el Registro Personal de Poseedores del inmueble, expediente N° ${E}. `
    + 'ARTICULO 2°.- PROTOCOLICESE, notifiquese al rogante y archivese. ' + REL;
  const suspende = E => `RESUELVE: 1°.- SUSPENDASE el tramite del Expediente N°${E}, sin perjuicio que el rogante pueda solicitar la continuidad del mismo. 2°.- PROTOCOLICESE y archivese. ` + REL;
  const desestima = E => `RESUELVE: ARTICULO 1°.- DESESTIMAR la solicitud de inscripcion del expediente N° ${E}. ARTICULO 2°.- PROTOCOLICESE. ` + REL;
  // Las cabeceras de quien notifica, cada una con otras marcas.
  const CAB = [
    E => `CEDULA DE NOTIFlCACI0N Sr. PEDRO INVENTADO Domicilio: Calle Falsa 123, Cordoba. Se notlfica a Ud. que en el Expediente N° ${E} se ha dictado la siguiente Resolucion: `,
    E => `Cordoba, 12 de mayo de 2015. Sra. MARIA PRUEBA Domicilio: Pasaje Inventado 45. Hagole saber que en las actuaciones ${E} ha recaido la siguiente Resolucion: `,
    E => `GOBIERNO DE LA PROVINCIA DE CORDOBA - UNIDAD EJECUTORA LEY 9150 - Sr. JUAN DE PRUEBA Domicilio: Ruta 9 km 5. Por la presente se le notifica lo resuelto en el Expediente ${E}: `,
  ];
  const PIE = 'Queda Ud. debidamente notificado. En el dia de la fecha me constitui en el domicilio y deje copia. Recibi copia. Oficial Notificador. ' + REL;
  const E = ['0535-410001/2006', '0535-410002/2006', '0535-410003/2006', '0535-410004/2006', '0535-410005/2006', '0535-410006/2006', '0535-410007/2006'];
  const exps = E.map(base);
  // 1, 2 y 3: solo la cédula, que transcribe una de inscripción, una de suspensión y una de desestimación (en dos fojas).
  exps[0][40] = CAB[0](E[0]) + visto(E[0]); exps[0][41] = inscribe(E[0]) + PIE;
  exps[1][40] = CAB[1](E[1]) + visto(E[1]); exps[1][41] = suspende(E[1]) + PIE;
  exps[2][40] = CAB[2](E[2]) + visto(E[2]); exps[2][41] = desestima(E[2]) + PIE;
  // 4: la original, que dice «notifíquese» y «en el día de la fecha»: no es una cédula.
  exps[3][39] = visto(E[3]); exps[3][40] = inscribe(E[3]) + ' Notifiquese al rogante en el dia de la fecha por cedula de notificacion.';
  // 5: la original y, después, la cédula que la transcribe: manda la original.
  exps[4][36] = visto(E[4]); exps[4][37] = inscribe(E[4]); exps[4][40] = CAB[0](E[4]) + visto(E[4]); exps[4][41] = inscribe(E[4]) + PIE;
  // 6: la cédula antes y la original después (el legajo cosido al revés): manda la original.
  exps[5][30] = CAB[1](E[5]) + visto(E[5]); exps[5][31] = inscribe(E[5]) + PIE; exps[5][39] = visto(E[5]); exps[5][40] = inscribe(E[5]);
  // 7: la cédula de la suspensión y la original de la suspensión: manda la original (y es de suspensión).
  exps[6][30] = CAB[2](E[6]) + visto(E[6]); exps[6][31] = suspende(E[6]) + PIE; exps[6][39] = visto(E[6]); exps[6][40] = suspende(E[6]);
  const bytes = Buffer.from('%PDF-1.4\n% inventado\n');
  const regs = [];
  for (let i = 0; i < E.length; i++) regs.push(await D.diagnosticarPdf({ bytes, ruta: `documento_${E[i].replace('/', '-')}_cd.pdf` }, { pdfjsLib: pdfjsFalso(exps[i]), PDFLib: null, T, X, S }));
  const g = D.porExpediente(regs), gDe = e => g.find(x => x.expediente === e);
  controlar([0, 1, 2].every(i => !regs[i].resolucion && (regs[i].cedulas || []).some(c => c[0] === 40 && c[2] === 1) && gDe(E[i]).situacion === 'solo_transcripcion'),
    `solo la cédula (de inscripción, de suspensión, de desestimación): no es la resolución, es «solo una cédula que la transcribe» (${regs.slice(0, 3).map(r => JSON.stringify({ res: r.resolucion && [r.resolucion.desde, r.resolucion.tipo], ced: r.cedulas })).join(' | ')})`);
  controlar(!D.gruposDeRevision(gDe(E[1])).includes('I') && !regs.slice(0, 3).some(r => r.resolucion && r.resolucion.tipo === 'SUSPENDE'), 'la suspensión transcripta en una cédula no cuenta como resolución de suspensión');
  const r4 = regs[3].resolucion || {};
  controlar(r4.desde === 39 && r4.tipo === 'INSCRIPCION' && r4.ordena && !(regs[3].cedulas || []).length, `la original que dice «notifíquese» y «en el día de la fecha» no es una cédula (${JSON.stringify(r4)})`);
  const r5 = regs[4].resolucion || {}, r6 = regs[5].resolucion || {}, r7 = regs[6].resolucion || {};
  controlar(r5.desde === 36 && r5.tipo === 'INSCRIPCION' && (regs[4].cedulas || []).some(c => c[0] === 40) && r6.desde === 39 && r6.tipo === 'INSCRIPCION' && (regs[5].cedulas || []).some(c => c[0] === 30)
    && r7.desde === 39 && r7.tipo === 'SUSPENDE' && (regs[6].cedulas || []).some(c => c[0] === 30),
    `con la cédula y la original, manda la original, esté la cédula después o antes (${[r5, r6, r7].map(r => `${r.desde} ${r.tipo}`).join(', ')})`);
  controlar(regs.every(r => !r.resolucion || !!r.resolucion.posesion === D.hEvaluable(r.resolucion)) && [0, 1, 2].every(i => !regs[i].resolucion),
    'la fecha se guarda solo de una original que entra en H, nunca de la cédula');
  // Las páginas: la cédula marcada CÉDULA, la original no.
  const mk = (r, p) => D.paginasDe(r)[p].marcas, M = T.MARCAS;
  controlar([0, 1, 2].every(i => mk(regs[i], 40) & M.CEDULA && !(mk(regs[i], 40) & M.INICIO)) && !(mk(regs[3], 39) & M.CEDULA) && mk(regs[3], 39) & M.INICIO, 'las marcas: la página de la cédula es CÉDULA y no INICIO; la original, INICIO');
  // El tipo del documento leído solo (el kit y la web leen la resolución así): la cédula no es la resolución.
  const tipo = t => X.extraerDeTexto(t, null).extraido.tipo_documento;
  controlar(tipo(CAB[0](E[0]) + visto(E[0]) + inscribe(E[0]) + PIE) === 'CEDULA_NOTIFICACION' && tipo(CAB[1](E[1]) + visto(E[1]) + suspende(E[1]) + PIE) === 'CEDULA_NOTIFICACION'
    && tipo(CAB[2](E[2]) + visto(E[2]) + desestima(E[2])) === 'CEDULA_NOTIFICACION' && tipo(visto(E[1]) + suspende(E[1])) === 'RESOLUCION_SUSPENDE'
    && tipo(visto(E[3]) + inscribe(E[3]) + ' Notifiquese al rogante en el dia de la fecha por cedula de notificacion.') === 'RESOLUCION_INSCRIPCION',
    'el tipo leído por texto: la cédula que transcribe (inscripción, suspensión, desestimación) es cédula; las originales, lo suyo');
  // Las marcas una por una: una sola de las comunes no alcanza; dos de quien notifica, o una con una común, sí.
  const N = t => X.esCedulaTexto(t);
  const casos = [
    ['«Se notifica a Ud.»', 'Se notifica a Ud. lo resuelto: VISTO: El expediente', true],
    ['«Hágole saber», sin tildes', 'Hagole saber lo dispuesto. VISTO: El expediente', true],
    ['«Le hago saber»', 'Por la presente le hago saber que VISTO: El expediente', true],
    ['«Queda Ud. notificado», con el OCR sucio', 'Queda Ud. notlficado de lo resuelto: VISTO: El expediente', true],
    ['«se ha dictado la siguiente Resolución N°»', 'en el expediente de referencia se ha dictado la siguiente Resolucion N° 12: VISTO: El expediente', true],
    ['el título, con el OCR sucio', 'C E D U L A DE NOTIFICACl0N Expte 0535-1/2000', true],
    ['«Sr. … Domicilio:» y «Oficial notificador»', 'Sr. PEDRO PRUEBA Domicilio: calle 1. Oficial Notificador.', true],
    ['«me constituí en el domicilio» y «en el día de la fecha»', 'En el dia de la fecha me constitui en el domicilio de calle 1.', true],
    ['«Recibí copia» y «cédula»', 'Recibi copia de la cedula. Firma.', true],
    ['solo «notifíquese a»', 'PROTOCOLICESE y notifiquese al rogante.', false],
    ['«notifíquese a» y «en el día de la fecha» (de una resolución)', 'Notifiquese al rogante en el dia de la fecha.', false],
    ['solo «cédula de notificación» en el medio', REL + REL + REL + 'Notifiquese por cedula de notificacion al interesado.', false],
    ['las marcas después del VISTO (la original)', 'RESOLUCION N° 12 VISTO: El expediente. Que se le hizo saber y queda Ud. notificado.', false],
    ['solo «Oficial notificador»', 'Informe del Oficial Notificador sobre la diligencia.', false],
  ];
  for (const [que, t, espera] of casos) controlar(N(t) === espera, `cédula: ${que} → ${espera ? 'sí' : 'no'}`);
}

async function declaracionJurada() {
  const fs = require('fs'), os = require('os'), path = require('path');
  const G = require('./generar_expedientes.js');
  const P = require('../pierri_core.js');
  const M = T.MARCAS;
  controlar(Object.entries(D.MARCAS_DDJJ).every(([k, v]) => M[k] === v), 'las marcas que usa ddjjDe son las de pierri_tomos.js');
  // Con marcas inventadas: 15 páginas (el primer tercio, hasta la 5).
  const m = (pares, n) => { const a = new Array(n || 15).fill(0); for (const [p, b] of pares) a[p] = b; return a; };
  const casos = [
    ['la resolución guardada, en el primer tercio, nombra la declaración', m([[1, M.INICIO | M.DDJJ], [2, M.DISPOSITIVA | M.ORDENA], [4, M.DDJJ]]), [[1, 2]], 4],
    ['la resolución sin otra declaración: ninguna', m([[1, M.INICIO | M.DDJJ], [2, M.DDJJ], [3, M.DISPOSITIVA | M.ORDENA]]), [[1, 3]], -1],
    ['una resolución que no quedó guardada (de trámite): se arma con las marcas', m([[0, M.INICIO], [1, M.DDJJ], [2, M.DISPOSITIVA], [3, M.DDJJ]]), [], 3],
    ['un VISTO sin parte dispositiva no tapa nada', m([[0, M.INICIO], [1, M.DDJJ]]), [], 1],
    ['una cédula guardada que la nombra', m([[1, M.CEDULA | M.DDJJ], [2, M.DDJJ], [4, M.DDJJ]]), [[1, 2]], 4],
    ['una página marcada INICIO, DISPOSITIVA, ORDENA o CÉDULA no es la declaración', m([[0, M.DISPOSITIVA | M.DDJJ], [1, M.ORDENA | M.DDJJ], [2, M.CEDULA | M.DDJJ], [3, M.DDJJ]]), [], 3],
    ['fuera del primer tercio, no', m([[1, M.INICIO | M.DDJJ], [2, M.DISPOSITIVA], [5, M.DDJJ]]), [[1, 2]], -1],
    ['sin resolución, la primera marcada', m([[2, M.DDJJ], [3, M.DDJJ]]), [], 2],
  ];
  for (const [que, marcas, rangos, esperada] of casos) controlar(D.paginaDdjj(marcas, rangos) === esperada, `declaración jurada: ${que} (${D.paginaDdjj(marcas, rangos)}, se esperaba ${esperada})`);

  // Los cortos del generador, en un PDF y en caras: el registro nuevo no guarda la declaración; ddjjDe la da fuera de la
  // resolución. Un registro de antes (con la de la regla anterior) da lo mismo sin volver a mirarlo.
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const deps = { pdfjsLib, PDFLib: L, T, X, S, opcionesPdfjs: { useSystemFonts: true } };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-ddjj-'));
  try {
    const man = await G.generar({ salida: path.join(dir, 'fijos'), semilla: 1, primero: 300 });
    const fila = caso => man.archivos.find(a => a.caso === caso);
    const leer = async a => { const bytes = fs.readFileSync(path.join(dir, 'fijos', a.archivo)); return { bytes, reg: await D.diagnosticarPdf({ bytes, ruta: a.archivo, tamano: bytes.length }, deps) }; };
    const corta = fila('RES_CORTA'), sinDj = fila('RES_CORTA_SIN_DJ'), final = fila('RES_FINAL');
    const [rc, rs, rf] = [await leer(corta), await leer(sinDj), await leer(final)];
    const vieja = reg => { const p = D.paginasDe(reg).findIndex(x => x.marcas & M.DDJJ); return p >= 0 && p < reg.paginas / 3 ? p : -1; };
    controlar(corta.resolucion.desde <= corta.paginas / 3 && vieja(rc.reg) + 1 === corta.resolucion.desde && vieja(rs.reg) + 1 === sinDj.resolucion.desde,
      `los cortos: la regla anterior tomaba la resolución por la declaración (${vieja(rc.reg) + 1}, ${vieja(rs.reg) + 1})`);
    controlar(rc.reg.ddjj === undefined && rs.reg.ddjj === undefined && D.ddjjDe(rc.reg) && D.ddjjDe(rc.reg).pagina + 1 === corta.ddjj.pagina && D.ddjjDe(rs.reg) === null,
      `los cortos: ddjjDe da la declaración de verdad (${JSON.stringify(D.ddjjDe(rc.reg))}) o ninguna, y el registro no la guarda`);
    controlar(D.ddjjDe(rf.reg) && D.ddjjDe(rf.reg).pagina + 1 === final.ddjj.pagina, 'con la resolución al final, la declaración de siempre');
    const enCaras = await G.escribirEnCaras(path.join(dir, 'caras'), '', 'RES_CORTA', 310, G.azar(3), G.armarImagenes(G.azar(4), 40), true, ['paginas'], { carpeta: 'normal' });
    const fc = enCaras[0];
    const regC = await D.diagnosticarCarpeta({ ruta: fc.archivo, archivos: fc.archivos.map(n => ({ nombre: n, leer: async () => ({ bytes: fs.readFileSync(path.join(dir, 'caras', fc.archivo, n)) }) })) }, deps);
    controlar(D.ddjjDe(regC) && D.ddjjDe(regC).pagina + 1 === fc.ddjj.pagina && vieja(regC) + 1 === fc.resolucion.desde,
      `el corto en caras: la declaración fuera de la resolución (${JSON.stringify(D.ddjjDe(regC))}, se esperaba ${fc.ddjj.pagina})`);
    // Lo mirado antes: las reglas disco-4 guardaban `ddjj` con la regla anterior. No se vuelve a mirar y da lo de ahora.
    const deAntes = (x, conDdjj) => { const r = JSON.parse(JSON.stringify(x.reg)); const p = vieja(r); if (conDdjj && p >= 0) r.ddjj = { pagina: p, k: p + 1 };
      r.v = 'disco-4'; if (r.resolucion) { delete r.resolucion.tipo; delete r.resolucion.con_fecha; delete r.resolucion.posesion; } return r; };
    const oc = deAntes(rc, true), os_ = deAntes(rs, true), of = deAntes(rf, true);
    controlar(oc.v === 'disco-4' && oc.resolucion.ordena && !D.yaMirado(oc, { tamano: rc.bytes.length }) && D.ddjjDe(oc).pagina === D.ddjjDe(rc.reg).pagina && D.ddjjDe(os_) === null,
      'un registro de antes (disco-4, con la que ordena la inscripción leída entera): se vuelve a mirar por la fecha, y hasta entonces la declaración sale corregida de lo guardado');
    const grupos = D.porExpediente([oc, os_, of]), gDe = a => grupos.find(g => g.expediente === a.expediente);
    controlar(gDe(corta).ddjj.pagina + 1 === corta.ddjj.pagina && gDe(corta).ddjj_anterior.pagina + 1 === corta.resolucion.desde && !gDe(sinDj).ddjj
      && D.gruposDeRevision(gDe(corta)).includes('D') && D.gruposDeRevision(gDe(sinDj)).includes('E') && !D.gruposDeRevision(gDe(sinDj)).includes('D'),
      'por expediente: la declaración de ahora y la de la regla anterior; el corto sin declaración con texto pasa a E');
    // Las respuestas de antes, con el id sin la página: la del de siempre (misma página) sigue; las de los cortos (que
    // contestaron sobre la resolución) no se muestran como de ningún caso, no se borran y se cuentan aparte.
    const resp = { ['D|' + final.expediente]: { r: 'si' }, ['D|' + corta.expediente]: { r: 'no' }, ['D|' + sinDj.expediente]: { r: 'no' } };
    const mu = D.muestraRevision([oc, os_, of], {}, resp), caso = (g, a) => mu.casos.find(c => c.g === g && c.expediente === a.expediente);
    const dF = caso('D', final), dC = caso('D', corta);
    controlar(dF && dF.alias === 'D|' + final.expediente && dF.id === `D|${final.expediente}|${final.ddjj.pagina - 1}` && D.respuestaDe(resp, dF).r === 'si'
      && dC && !dC.alias && dC.desde + 1 === corta.ddjj.pagina && D.respuestaDe(resp, dC) === null && caso('E', sinDj) && D.respuestaDe(resp, caso('E', sinDj)) === null
      && igual(mu.anteriores, { si: 0, no: 2, nose: 0 }),
      `revisión: la respuesta de antes sobre la misma página sigue; las de la resolución se cuentan aparte (${JSON.stringify(mu.anteriores)})`);
    const rec = D.recuentoRevision(mu, resp).find(x => x.g === 'D');
    controlar(rec.si === 1 && rec.no === 0 && rec.falta === 1, `revisión: el recuento de D cuenta la de antes sobre la misma página (${JSON.stringify(rec)})`);
    // Contestar el caso nuevo (con la página en el id) no pisa la de antes.
    const resp2 = Object.assign({}, resp, { [dC.id]: { r: 'si' } });
    const mu2 = D.muestraRevision([oc, os_, of], {}, resp2);
    controlar(D.respuestaDe(resp2, mu2.casos.find(c => c.id === dC.id)).r === 'si' && igual(mu2.anteriores, { si: 0, no: 2, nose: 0 }) && resp2['D|' + corta.expediente].r === 'no',
      'revisión: la respuesta nueva va con la página; la de antes queda guardada aparte');

    // H: la fecha de posesión que leen las reglas, en la página donde aparece; con la respuesta va solo la fecha.
    const textos = async (x, u) => (await Lector.textoPorPagina(x.bytes)).slice(u.desde - 1, u.hasta);
    const esperada = a => P.fmtFecha(P.calcularPoseeDesde({ antiguedad_anios: a.posesion.anios, fecha_referencia: a.posesion.al.split('/').reverse().join('-') }).fecha);
    for (const [x, a] of [[rc, corta], [rf, final]]) {
      const tx = await textos(x, a.resolucion), f = D.fechaPosesion(tx, { X, P });
      const [aa, mm, dd] = esperada(a).split('-');
      controlar(f && f.fecha === esperada(a) && f.mostrar === `${dd}/${mm}/${aa}` && f.pagina === 0 && D.preguntaFecha(f.mostrar) === `¿La fecha de posesión que leyó, ${dd}/${mm}/${aa}, es la que dice la resolución?`,
        `H, ${a.caso}: la fecha que leen las reglas y la página donde aparece (${JSON.stringify(f && { fecha: f.fecha, pagina: f.pagina })}, se esperaba ${esperada(a)})`);
      // La fecha en la segunda página: se la encuentra ahí.
      const f2 = D.fechaPosesion(['RESOLUCIÓN N° 1 VISTO: el expediente de prueba.', tx.join(' ')], { X, P });
      controlar(f2 && f2.fecha === esperada(a) && f2.pagina === 1, `H, ${a.caso}: la fecha en la segunda página (${f2 && f2.pagina})`);
      // disco-6: el registro guarda lo que leyeron las reglas de la posesión, y da la misma fecha y la misma página sin el disco.
      const g = D.fechaDeRegistro(x.reg.resolucion, P), pos = x.reg.resolucion.posesion || {};
      controlar(x.reg.v === D.VERSION_REGLAS && g && g.fecha === f.fecha && g.mostrar === f.mostrar && g.pagina === a.resolucion.desde - 1 + f.pagina
        && Object.keys(pos).every(k => ['fecha_inicio_declarada', 'fecha_referencia', 'antiguedad_anios', 'antiguedad_meses', 'pagina'].includes(k)) && !/[A-Za-z]{4,}/.test(Object.values(pos).join(' ')),
        `H, ${a.caso}: disco-6 guarda la fecha que leen las reglas, con su página, sin texto (${JSON.stringify(pos)})`);
    }
    // El caso de H lleva la posesión guardada: el panel no vuelve al disco por la fecha.
    const muN = D.muestraRevision([rc.reg, rs.reg, rf.reg], {}, {}), hN = muN.casos.filter(c => c.g === 'H');
    controlar(hN.length === 3 && hN.every(c => c.posesion && Number.isInteger(c.paginaFecha) && c.paginaFecha >= c.desde && c.paginaFecha <= c.hasta)
      && D.fechaDeLectura(hN.find(c => c.expediente === corta.expediente).posesion, P).fecha === esperada(corta),
      `H: el caso lleva la posesión guardada y la página de la fecha (${hN.map(c => c.paginaFecha).join(', ')})`);
    controlar(D.fechaPosesion(['RESOLUCIÓN N° 1 VISTO: el expediente de prueba, sin antigüedad.'], { X, P }) === null, 'H: sin fecha de posesión, nada');
    controlar(D.fechaPosesion(['Que la antigüedad de la posesión declarada data del año 1990, en forma pública.'], { X, P }).mostrar === '1990', 'H: «desde el año …», solo el año');
    const casosH = mu.casos.filter(c => c.g === 'H');
    controlar(casosH.length === 3 && casosH.every(c => c.id === 'H|' + c.expediente && c.pregunta === D.preguntaFecha(null)), 'H: los de lectura completa, con la pregunta sin la fecha hasta leerla');
    const fH = D.fechaPosesion(await textos(rc, corta.resolucion), { X, P });
    const resp3 = Object.assign({}, resp2, { ['H|' + corta.expediente]: { r: 'no', f: fH.fecha } });
    const res = D.resumenDiagnostico([oc, os_, of], { modo: 'todo', revision: resp3 });
    const p14 = res.slice(res.indexOf('\n14. '));
    controlar(D.controlResumen(res).ok && /- H\. La fecha de posesión que leyó el texto, en la resolución leída entera: 3 casos \(de 3\) · sí 0 · no 1 · no sé 0 · sin responder 2/.test(p14)
      && /- D, contestadas con la regla anterior \(que tomaba también la resolución por la declaración\) sobre una página que ya no es la marcada: 2 · sí 0 · no 2 · no sé 0/.test(p14)
      && /Corregidas sin volver a mirar \(la regla anterior tomaba una página de la resolución o de una cédula\): 2 · ahora en otra página: 1 · ahora sin declaración encontrada: 1/.test(res)
      && !res.includes(fH.fecha) && !res.includes(fH.mostrar) && !res.includes(fH.fecha.slice(0, 4) + '-'),
      'el resumen: el recuento de H sin la fecha, las respuestas de antes aparte, las corregidas sin volver a mirar, y pasa el control');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// ───────────────────────────── El dominio de la resolución (disco-8) ─────────────────────────────
/**
 * El dominio de la resolución leída entera por texto (disco-8): la matrícula, la cuenta, el titular registral y la
 * afectación, con su página. Lo mirado con disco-7 no se vuelve a mirar entero: se vuelven a abrir solo las páginas de la
 * resolución (en una carpeta de páginas, solo esos archivos). El punto 18 del resumen lleva solo cifras, y el control frena
 * un nombre. Todo inventado.
 */
/** Un pdf.js de mentira que da las páginas según los bytes del archivo («%PDF-1.4 % clave») y cuenta las que se leen. */
function pdfjsPorBytes(porClave, leidas) {
  return { getDocument: o => ({ promise: (async () => {
    const clave = Buffer.from(o.data).toString('latin1').split('% ')[1].trim(), paginas = porClave[clave];
    if (!paginas) { const e = new Error('roto'); e.name = 'InvalidPDFException'; throw e; }
    return { numPages: paginas.length, getMetadata: async () => ({ info: {} }),
      getPage: async i => { leidas.push(clave + ':' + i); return { view: [0, 0, 595, 842], rotate: 0, cleanup() {},
        getTextContent: async () => ({ items: paginas[i - 1] ? [{ str: paginas[i - 1] }] : [] }) }; },
      destroy: async () => {} };
  })() }) };
}
async function dominio() {
  const REL = 'Atento a lo solicitado y a las constancias de autos, se incorpora a las presentes la documentacion que antecede. '
    + 'Remitase a la dependencia que corresponda para la continuidad del procedimiento administrativo en curso. ';
  const TIT = 'ANSELMO FICTICIO PRUEBA';
  const visto = (E, mas) => `RESOLUCION Nro. 4321 CORDOBA, 3 MAR 2016 VISTO: El expediente N° ${E}, en el que se tramita la inscripcion de la posesion que el Sr. PEDRO INVENTADO, `
    + `D.N.I. 20.111.222, C.U.I.L. 20-20111222-3, dice detentar sobre el inmueble ubicado en calle Falsa 123, Localidad de Prueba, Departamento Capital, empadronado en la cuenta 11-01-0123456/7. `
    + `Que la antiguedad de la posesion declarada por el rogante es de 25 años al 18/07/2015. ${mas || ''}`;
  const resuelve = (E, af, tit) => `EL PRESIDENTE DE LA UNIDAD EJECUTORA RESUELVE: ARTICULO 1°.- ORDENAR la inscripcion en el Registro Personal de Poseedores a favor del Sr. PEDRO INVENTADO, `
    + `D.N.I. 20.111.222, del inmueble que afecta en forma ${af} el inmueble inscripto en la MATRICULA 1234567${tit ? `, Titular Registral: ${tit};` : ','} expediente N° ${E}. ARTICULO 2°.- PROTOCOLICESE.`;
  const base = E => Array.from({ length: 12 }, (_, k) => `Expte. ${E} - foja ${k + 1} - ` + REL + REL);
  const E = ['0999-430001/2006', '0999-430002/2006', '0999-430003/2006', '0999-430004/2006'];
  const exps = E.map(base);
  exps[0][9] = visto(E[0]); exps[0][10] = resuelve(E[0], 'parcial', TIT);                          // parcial, con titular
  exps[1][9] = visto(E[1]); exps[1][10] = resuelve(E[1], 'total', null);                           // total, sin titular
  exps[2][9] = visto(E[2]).replace('cuenta 11-01-0123456/7', 'cuenta'); exps[2][10] = resuelve(E[2], 'total', TIT);   // sin cuenta: incompleta
  // 4: sin resolución
  const regs = [], leidas = [], porClave = {};
  E.forEach((e, i) => { porClave['e' + i] = exps[i]; });
  const deps = leidas2 => ({ pdfjsLib: pdfjsPorBytes(porClave, leidas2), PDFLib: null, T, X, S });
  for (let i = 0; i < E.length; i++) regs.push(await D.diagnosticarPdf({ bytes: Buffer.from(`%PDF-1.4\n% e${i}\n`), ruta: `documento_${E[i].replace('/', '-')}_dm.pdf` }, deps(leidas)));
  const r0 = regs[0].resolucion, r1 = regs[1].resolucion;
  controlar(regs.every(r => r.v === D.VERSION_REGLAS) && r0 && r0.lectura === 'completa' && igual(r0.dominio, { matriculas: ['1234567'], cuentas: ['11-01-0123456/7'], titulares: [TIT], afectacion: 'parcial', pagina: 10 }),
    `disco-8: la resolución leída entera guarda la matrícula, la cuenta, el titular registral y la afectación, con su página (${JSON.stringify(r0 && r0.dominio)})`);
  controlar(r1 && r1.dominio && r1.dominio.afectacion === 'total' && !r1.dominio.titulares.length && r1.dominio.matriculas[0] === '1234567', 'total y sin titular: la afectación y la matrícula, sin titular');
  controlar(regs[2].resolucion && regs[2].resolucion.lectura === 'incompleta' && regs[2].resolucion.dominio === undefined && !regs[3].resolucion, 'la leída incompleta y el expediente sin resolución no guardan el dominio');
  const json = JSON.stringify(regs);
  controlar(!/PEDRO|INVENTADO|20\.?111\.?222|Falsa|PROTOCOL/i.test(json) && json.split(TIT).length === 2, 'del texto, solo el titular registral (en el dominio): ni el rogante, ni su documento, ni otra frase');

  // Lo mirado con disco-7: no se vuelve a mirar entero; se vuelven a abrir solo las páginas de la resolución.
  const de7 = r => { const o = JSON.parse(JSON.stringify(r)); o.v = 'disco-7'; if (o.resolucion) { delete o.resolucion.dominio; delete o.resolucion.releida; } return o; };
  const v7 = regs.map(de7), x = r => ({ tamano: r.tamano, fechaMod: r.fechaMod });
  controlar(v7.every((r, i) => D.yaMirado(r, x(regs[i])) && D.vigente(r)) && v7.map(D.faltaDominio).join() === 'true,true,true,false' && !regs.some(D.faltaDominio),
    `de disco-7 no se vuelve a mirar nada entero; se vuelven a leer (solo sus páginas) las que tienen resolución, también la incompleta (${v7.map(D.faltaDominio).join()})`);
  const plan0 = D.planDominio(v7[0]);
  controlar(igual(plan0, { necesarias: [9, 10], archivos: [{ k: 0, desde: 0, locales: [9, 10] }], todos: false }), `el plan: las páginas de la resolución (${JSON.stringify(plan0)})`);
  const leidas7 = [], un = i => [{ leer: async () => ({ bytes: Buffer.from(`%PDF-1.4\n% e${i}\n`) }), desde: 0, locales: D.planDominio(v7[i]).archivos[0].locales }];
  const c0 = await D.completarDominio({ registro: v7[0], archivos: un(0) }, deps(leidas7)), c1 = await D.completarDominio({ registro: v7[1], archivos: un(1) }, deps(leidas7));
  controlar(igual(c0.resolucion.dominio, r0.dominio) && igual(c1.resolucion.dominio, r1.dominio) && c0.v === 'disco-7' && c0.pp === v7[0].pp && c0.huella === v7[0].huella && !D.faltaDominio(c0),
    'completarDominio: el mismo dominio que mirándolo de nuevo, sin cambiar la versión ni lo medido');
  controlar(igual(leidas7, ['e0:10', 'e0:11', 'e1:10', 'e1:11']), `abre solo las páginas de la resolución (${leidas7.join(' ')})`);
  // Si el archivo ya no es el que se miró, no se inventa nada: dominio null y por qué.
  porClave.cambiado = base(E[0]);
  const cc = await D.completarDominio({ registro: v7[0], archivos: [{ leer: async () => ({ bytes: Buffer.from('%PDF-1.4\n% cambiado\n') }), desde: 0, locales: [9, 10] }] }, deps([]));
  const cr = await D.completarDominio({ registro: v7[0], archivos: [{ leer: async () => ({ bytes: Buffer.from('%PDF-1.4\n% roto\n') }), desde: 0, locales: [9, 10] }] }, deps([]));
  controlar(cc.resolucion.dominio === null && cc.resolucion.dominio_falla === 'distinto' && cr.resolucion.dominio === null && cr.resolucion.dominio_falla === 'abrir' && !D.faltaDominio(cc)
    && D.faltaDominio(D.sinDominio(v7[0], 'lectura')) && !D.faltaDominio(D.sinDominio(v7[0], 'lento')),
    'el archivo cambiado o que no abre: dominio null, con el porqué; lo que no se pudo leer del disco se vuelve a probar');
  let tiro = null;
  try { await D.completarDominio({ registro: v7[0], archivos: [{ leer: async () => { const e = new Error('no'); e.name = 'NotFoundError'; throw e; } }] }, deps([])); } catch (e) { tiro = e.name; }
  controlar(tiro === 'NotFoundError', 'un error al leer el disco sale tal cual (lo decide quien llama)');

  // Una carpeta de páginas: un PDF por cara; se abren solo los archivos con las páginas de la resolución.
  const nombres = Array.from({ length: 12 }, (_, k) => `${String(k + 1).padStart(4, '0')}_${k % 2 ? 'Dorso' : 'Frente'}Color-${Math.floor(k / 2) + 1}-1.pdf`);
  nombres.forEach((n, k) => { porClave['c' + k] = [exps[0][k]]; });
  const lc = [], archivosC = nombres.map((n, k) => ({ nombre: n, leer: async () => ({ bytes: Buffer.from(`%PDF-1.4\n% c${k}\n`) }) }));
  const regC = await D.diagnosticarCarpeta({ ruta: E[0], archivos: archivosC }, deps(lc));
  const c7 = de7(regC), planC = D.planDominio(c7);
  controlar(igual(regC.resolucion.dominio, r0.dominio) && igual(planC, { necesarias: [9, 10], archivos: [{ k: 9, desde: 9, locales: [0] }, { k: 10, desde: 10, locales: [0] }], todos: false }),
    `carpeta de páginas: el mismo dominio; el plan, solo dos archivos (${JSON.stringify(planC)})`);
  const lc7 = [], cC = await D.completarDominio({ registro: c7, archivos: planC.archivos.map(a => Object.assign({ leer: archivosC[a.k].leer }, a)), plan: planC }, deps(lc7));
  controlar(igual(cC.resolucion.dominio, r0.dominio) && igual(lc7, ['c9:1', 'c10:1']), `carpeta: abre solo esos dos archivos, una página cada uno (${lc7.join(' ')})`);
  const malC = Object.assign({}, c7, { archivos_mal: { danado: 1 } }), planM = D.planDominio(malC);
  controlar(planM.todos && planM.archivos === null, 'carpeta con un archivo que no abrió: no se sabe qué archivo es cada página, se abren todos');

  // Para el Tablero: el dominio de cada expediente con su página en el expediente entero.
  const lista = D.dominiosDe(regs);
  controlar(igual(lista.map(x => [x.expediente, x.afectacion, x.global, x.titulares.length]), [[E[0], 'parcial', 10, 1], [E[1], 'total', 10, 0]]) && lista[0].cuentas[0] === '11-01-0123456/7',
    `dominiosDe: el de cada expediente, con su página (${JSON.stringify(lista.map(x => [x.expediente, x.global]))})`);
  const parte1 = Object.assign({}, regs[3], { ruta: 'z/1.pdf', expediente: E[0] }), parte2 = Object.assign({}, regs[0], { ruta: 'z/2.pdf' });
  controlar(D.dominiosDe([parte2, parte1])[0].global === 22, 'partido en archivos: la página cuenta las del archivo de antes');

  // El punto 18: solo cifras; el control frena un nombre (el titular, o cualquiera con la forma «APELLIDO, NOMBRE»).
  const mezcla = regs.concat(v7.slice(1, 2).map(r => Object.assign(r, { ruta: 'otro/' + r.ruta, expediente: '0999-430009/2006' })));
  const res = D.resumenDiagnostico(mezcla, { modo: 'todo' }), p18 = res.slice(res.indexOf('\n18. ')), tit = D.titularesDe(mezcla);
  controlar(p18.startsWith('\n18. Dominio en la resolución leída por texto') && p18.includes('- Resoluciones leídas enteras por texto: 3 · con el dominio leído: 2 · todavía sin leer (miradas con las reglas anteriores: «Seguir» vuelve a abrir solo las páginas de la resolución): 1')
    && p18.includes('- Con matrícula: 2 (con más de una: 0) · con cuenta: 2 · con titular registral: 1 · sin ninguno de los tres: 0') && p18.includes('- Afectación: total 1 · parcial 1 · sin decir 0')
    && igual(tit, [TIT]) && D.controlResumen(res, tit).ok && !res.includes('1234567') && !/ANSELMO|FICTICIO/i.test(res),
    `el punto 18: cuántas con matrícula, con titular, total y parcial; sin matrículas ni nombres, y pasa el control (${p18.split('\n').slice(2, 5).join(' | ')})`);
  const conNombre = D.controlResumen(res + '\n- Anselmo Ficticio Prueba: 1', tit), conComa = D.controlResumen(res + '\n- QUINTERO, ROSA: 1');
  controlar(!conNombre.ok && !conComa.ok && !conNombre.problemas.join(' ').includes('Anselmo') && !conComa.problemas.join(' ').includes('QUINTERO')
    && D.controlResumen('18. Dominio\n- Afectación: total 1 · parcial 1', tit).ok,
    `el control frena un titular registral escrito de otra manera y un «APELLIDO, NOMBRE», sin copiar el nombre en el problema (${conNombre.problemas.concat(conComa.problemas).join(' | ')})`);
}

// ───────────────────────────── El tipo y las fechas leídos de nuevo (disco-9) ─────────────────────────────
/**
 * disco-9 (la revisión del motor del 20/12/2026): el tipo se lee en la parte que resuelve («0RDENAR» con «rechazar la
 * oposición» en los considerandos es de inscripción; «no corresponde ordenar la inscripción» en una que desestima no lo es)
 * y la antigüedad contada a una fecha posterior a la resolución queda marcada (ref_posterior). Lo mirado con disco-8 no se
 * vuelve a mirar entero: de lo que tiene resolución se vuelven a abrir solo sus páginas y se la vuelve a leer por texto.
 */
async function relectura() {
  const P = require('../pierri_core.js');
  const REL = 'Atento a lo solicitado y a las constancias de autos, se incorpora a las presentes la documentacion que antecede. '
    + 'Remitase a la dependencia que corresponda para la continuidad del procedimiento administrativo en curso. ';
  const visto = (E, sello, ref, consid) => `RESOLUCION Nro. 4321 CORDOBA, ${sello} VISTO: El expediente N° ${E}, en el que se tramita la inscripcion de la posesion que el Sr. PEDRO INVENTADO, `
    + `D.N.I. 20.111.222, C.U.I.L. 20-20111222-3, dice detentar sobre el inmueble ubicado en calle Falsa 123, Localidad de Prueba, Departamento Capital, empadronado en la cuenta 11-01-0123456/7. `
    + `Y CONSIDERANDO: Que la antiguedad de la posesion declarada por el rogante es de 25 años al ${ref}. ${consid}`;
  const art = (E, a1) => `EL PRESIDENTE DE LA UNIDAD EJECUTORA RESUELVE: ARTICULO 1°.- ${a1} del inmueble inscripto en la MATRICULA 1234567, expediente N° ${E}. ARTICULO 2°.- PROTOCOLICESE.`;
  const base = E => Array.from({ length: 10 }, (_, k) => `Expte. ${E} - foja ${k + 1} - ` + REL + REL);
  const E = ['0999-440001/2006', '0999-440002/2006', '0999-440003/2006'];
  const exps = E.map(base);
  exps[0][7] = visto(E[0], '3 MAR 2016', '18/07/2015', 'Que corresponde rechazar la oposicion formulada por el colindante por extemporanea.');
  exps[0][8] = art(E[0], '0RDENAR la inscripcion en el Registro Personal de Poseedores a favor del Sr. PEDRO INVENTADO, D.N.I. 20.111.222,');
  exps[1][7] = visto(E[1], '3 MAR 2016', '18/07/2015', 'Que el rogante no acompaño el plano, por lo que no corresponde ordenar la inscripcion en el Registro Personal de Poseedores.');
  exps[1][8] = art(E[1], 'DESESTIMAR la solicitud formulada por el Sr. PEDRO INVENTADO, D.N.I. 20.111.222, respecto');
  exps[2][7] = visto(E[2], '3 MAR 2015', '18/07/2016', '');
  exps[2][8] = art(E[2], 'ORDENAR la inscripcion en el Registro Personal de Poseedores a favor del Sr. PEDRO INVENTADO, D.N.I. 20.111.222,');
  const porClave = {}; E.forEach((e, i) => { porClave['r' + i] = exps[i]; });
  const deps = l => ({ pdfjsLib: pdfjsPorBytes(porClave, l), PDFLib: null, T, X, S });
  const regs = [];
  for (let i = 0; i < E.length; i++) regs.push(await D.diagnosticarPdf({ bytes: Buffer.from(`%PDF-1.4\n% r${i}\n`), ruta: `documento_${E[i].replace('/', '-')}_rl.pdf` }, deps([])));
  const rs = regs.map(r => r.resolucion);
  controlar(D.VERSION_REGLAS === 'disco-9' && rs[0].tipo === 'INSCRIPCION' && rs[0].posesion && rs[1].tipo === 'DESESTIMA' && !rs[1].posesion && rs[2].tipo === 'INSCRIPCION' && rs[2].ref_posterior === true
    && !rs[0].ref_posterior && rs.every(r => r.lectura === 'completa' && r.releida === 'disco-9'),
    `disco-9: «0RDENAR» con «rechazar la oposición» es de inscripción; «no corresponde ordenar la inscripción» en una que desestima, no; la antigüedad contada después de la resolución, marcada (${JSON.stringify(rs.map(r => [r.tipo, !!r.posesion, !!r.ref_posterior]))})`);
  // Lo mismo mirado con disco-8, con lo que leían las reglas de antes.
  const de8 = (r, cambio) => { const o = JSON.parse(JSON.stringify(r)); o.v = 'disco-8'; delete o.resolucion.releida; delete o.resolucion.ref_posterior; Object.assign(o.resolucion, cambio); return o; };
  const v8 = [de8(regs[0], { tipo: 'DESESTIMA', posesion: undefined }), de8(regs[1], { tipo: 'INSCRIPCION', posesion: rs[0].posesion }), de8(regs[2], {})];
  v8.forEach(o => { if (o.resolucion.posesion === undefined) delete o.resolucion.posesion; });
  const x = r => ({ tamano: r.tamano, fechaMod: r.fechaMod });
  controlar(v8.every((r, i) => D.yaMirado(r, x(regs[i])) && D.vigente(r) && D.faltaDominio(r)) && !regs.some(D.faltaDominio),
    'lo de disco-8 no se vuelve a mirar entero; lo que tiene resolución se vuelve a leer (solo sus páginas)');
  const antes = D.resultadosLeidos(v8, P).map(y => y.expediente).join();
  const leidas = [], c = [];
  for (let i = 0; i < 3; i++) { const plan = D.planDominio(v8[i]); c.push(await D.completarDominio({ registro: v8[i], archivos: [{ leer: async () => ({ bytes: Buffer.from(`%PDF-1.4\n% r${i}\n`) }), desde: 0, locales: plan.archivos[0].locales }] }, deps(leidas))); }
  const cr = c.map(r => r.resolucion);
  controlar(cr[0].tipo === 'INSCRIPCION' && igual(cr[0].posesion, rs[0].posesion) && cr[1].tipo === 'DESESTIMA' && !cr[1].posesion && cr[2].ref_posterior === true
    && c.every(r => r.v === 'disco-8' && !D.faltaDominio(r)) && igual(cr.map(r => r.dominio), rs.map(r => r.dominio)),
    `completarDominio con disco-9: el tipo, la fecha y la marca, los mismos que mirándolo de nuevo, sin cambiar la versión (${JSON.stringify(cr.map(r => [r.tipo, !!r.posesion, !!r.ref_posterior]))})`);
  controlar(igual(leidas, ['r0:8', 'r0:9', 'r1:8', 'r1:9', 'r2:8', 'r2:9']), `abre solo las páginas de la resolución (${leidas.join(' ')})`);
  const despues = D.resultadosLeidos(c, P);
  controlar(antes === [E[1], E[2]].join() && igual(despues.map(y => [y.expediente, y.ref_posterior]), [[E[0], false], [E[2], true]]),
    `el resultado del disco: antes daba la que desestima; ahora, la de «0RDENAR», y la de la antigüedad posterior, marcada (${antes} → ${JSON.stringify(despues.map(y => y.expediente))})`);
}

(async () => {
  control();
  revisionAOjo();
  await declaracionJurada();
  await suspensiones();
  contraPlanilla();
  await cedulas();
  await emplazamientos();
  await dominio();
  await relectura();
  nombresEntrega();
  await mismoDiagnostico();
  listado();
  revision();
  await piezas();
  await pdfs();
  await segundaRevision();
  terceraRevision();
  cuartaRevision();
  if (fallas.length) { console.log(`FALLARON ${fallas.length} de ${bien + fallas.length}:\n  ` + fallas.join('\n  ')); process.exit(1); }
  console.log(`Bien: ${bien} comprobaciones del diagnóstico del disco.`);
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
