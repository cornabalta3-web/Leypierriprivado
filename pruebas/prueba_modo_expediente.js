#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba del modo expediente
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_modo_expediente.js — comprueba cortarTomo(pags, expediente, {modo: 'expediente'}) contra expedientes
 * inventados (pruebas/generar_expedientes.js), sin datos de nadie: los ocho casos del §10.2 del diseño del disco y los
 * que se agregan, también en caras (un dorso sin texto después de cada foja, como la entrega de SIPO). Los PDF se arman
 * en una carpeta temporal, se leen con pdf.js como en el kit y se borran al terminar.
 *
 * Uso:  node pruebas/prueba_modo_expediente.js              los casos fijos
 *       node pruebas/prueba_modo_expediente.js --cantidad 200 --semilla 3   además, una mezcla al azar
 * Termina con código 0 si todo dio bien, y con 1 si algo falló (dice qué).
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const G = require('./generar_expedientes.js');
const T = require('../pierri_tomos.js');
const X = require('../pierri_texto.js');
const D = require('../pierri_disco.js');
const Lector = require('../pierri_lector.js');

const fallas = [];
let bien = 0;
function controlar(cond, que) { if (cond) bien++; else fallas.push(que); return cond; }
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const desde1 = lista => lista.map(u => [u.desde + 1, u.hasta + 1]);
/** La declaración jurada del corte, con la regla de pierri_disco.js (fuera de la resolución, las de trámite y las cédulas). */
const ddjjDelCorte = r => D.paginaDdjj(r.marcas, r.unidades.concat(r.tramite, r.cedulas).map(u => [u.desde, u.hasta]));
const isoDe = f => { const [d, m, a] = f.split('/'); return `${a}-${m}-${d}`; };

// ───────────────────────────── Reglas sueltas, sin PDF ─────────────────────────────
function reglas() {
  const relleno = ' Se agrega a las presentes actuaciones la documentación acompañada por el interesado.'.repeat(4);
  const D = T.esDispositiva;
  controlar(!D('solicito los beneficios previstos en el artículo 1° de la Ley 24.374'), 'una nota que cita el artículo 1° de la Ley no es dispositiva');
  controlar(!D('conforme el art. 1, inciso a), de la Ley Provincial 8932'), '«art. 1, inciso a), de la Ley» no es dispositiva');
  controlar(!D('según el Artículo 1° del Decreto 100/2020'), '«Artículo 1° del Decreto» no es dispositiva');
  controlar(D('ARTÍCULO 1°.- RECHAZAR la oposición deducida'), 'ARTÍCULO 1 seguido de RECHAZAR es dispositiva');
  controlar(D('ARTÍCULO 1°.- HACER LUGAR a lo solicitado'), 'ARTÍCULO 1 seguido de HACER LUGAR es dispositiva');
  controlar(D('RESUELVE ARTÍCULO 1°.- Apruébase lo actuado'), 'ARTÍCULO 1 después de RESUELVE es dispositiva');
  controlar(!D('ARTÍCULO 1°.- Apruébase lo actuado'), 'ARTÍCULO 1 sin verbo dispositivo ni RESUELVE no es dispositiva');
  controlar(!D('ARTÍCULO 12.- DISPONER'), 'ARTÍCULO 12 no es ARTÍCULO 1');
  controlar(D('RESUELVE: ARTÍCULO 1°.- ORDENAR la inscripción') && D('PROTOCOLICESE, notifíquese'), 'RESUELVE: y PROTOCOLÍCESE siguen siendo dispositivas');
  controlar(T.RE_RESOLUTIVA.test('el artículo 1° de la Ley 24.374'), 'la regla de siempre (RE_RESOLUTIVA) no cambió');
  const M = T.MARCAS, mk = t => T.marcasPagina(t);
  controlar(mk('RESOLUCIÓN N° 123 CÓRDOBA, 2 MAR 2010 Y VISTOS: estas actuaciones' + relleno) & M.INICIO, 'INICIO con «RESOLUCIÓN N°» arriba');
  controlar(!(mk(relleno.repeat(2) + ' RESOLUCIÓN N° 123') & M.INICIO), 'sin INICIO si «RESOLUCIÓN N°» está después de los 400 caracteres');
  controlar(!(mk('Se notifica la Resolución N° 123 al interesado.' + relleno) & M.INICIO), 'sin INICIO por «la Resolución N°» en minúsculas');
  controlar(mk('VISTO: El expediente N° 0535-123456/2020' + relleno) & M.INICIO, 'INICIO con «VISTO: El expediente»');
  controlar(mk('CEDULA DE NOTIFICACION Expte. N° 0535-123456/2020' + relleno) & M.CEDULA, 'CÉDULA sin tildes');
  controlar(!(mk(relleno + ' ARTÍCULO 2°.- Notifíquese por cédula de notificación al interesado.' + relleno) & M.CEDULA), 'una resolución que manda notificar por cédula no es una cédula');
  controlar(mk('DECLARACION JURADA. Declaro bajo juramento que poseo el inmueble.' + relleno) & M.DDJJ, 'DDJJ cerca de «poseo»');
  controlar(!(mk('DECLARACIÓN JURADA de bienes del agente.' + relleno.repeat(3)) & M.DDJJ), 'DDJJ sin posesión cerca no marca');
  controlar(mk('RECIBO — Fecha: 03/04/1999. Recibí la suma de pesos cien.' + relleno) & M.DOC_FECHA, 'DOC_FECHA: recibo con fecha');
  controlar(!(mk('Se acompaña copia del boleto de compraventa.' + relleno.repeat(2)) & M.DOC_FECHA), 'DOC_FECHA: boleto sin fecha cerca no marca');
  controlar(mk('ARTÍCULO 2°.- PROTOCOLÍCESE, notifíquese y archívese.' + relleno) & M.FIN, 'FIN con PROTOCOLÍCESE');
  controlar(igual(T.nombresMarcas(M.INICIO | M.ORDENA), ['INICIO', 'ORDENA']), 'nombresMarcas');
  const u199 = 'palabra '.repeat(24) + 'palabra', u200 = 'palabra '.repeat(24) + 'palabras';   // 199 y 200 caracteres
  controlar(!T.esTextoUtil(u199) && T.esTextoUtil(u200), `texto útil: el umbral es de ${T.TEXTO_UTIL_MIN_CARACTERES} caracteres`);
  controlar(!T.esTextoUtil('l i . I , ; 1 ~ l I i j '.repeat(30)), 'el OCR basura no es texto útil');
  controlar(T.calidadTexto('') === 0 && T.calidadTexto('Foja 12') === 1 && T.calidadTexto(relleno) === 2, 'calidadTexto 0, 1 y 2');
  // Sin la opción, cortarTomo sigue igual: un expediente con texto y sin resolución devuelve todos los bloques.
  const pags = Array.from({ length: 6 }, (_, k) => `Expte. N° 0535-123456/2020 — INFORME — Foja ${k + 1}.` + relleno);
  controlar(T.cortarTomo(pags, '0535-123456/2020').unidades.length === 6, 'sin la opción, cortarTomo hace lo de siempre');
  controlar(T.cortarTomo(pags, '0535-123456/2020', { modo: 'expediente' }).unidades.length === 0, 'en modo expediente, sin resolución no hay unidades');
  casosDeLaRevision();
  suspensiones();
  emplazamientos();
}
/**
 * La resolución que SUSPENDE el trámite y el emplazamiento (12/12): textos inventados, con el OCR sucio (sin tildes,
 * «tramite», «N°0535», «Expte.»). El tipo de pierri_texto.js y el corte del modo expediente.
 */
function suspensiones() {
  const tipo = t => X.extraerDeTexto(t).extraido.tipo_documento, E = '0535-099999/2005';
  const fin = '2°.- PROTOCOLICESE y archivese. RESOLUCION Nro. 999';
  const resto = ', sin perjuicio que el rogante pueda solicitar la continuidad del mismo previo a dar cumplimiento a lo establecido por los articulos 9 y 10 de la Ley N° 9.150, en cuyo caso se ordenara la reanudacion de las actuaciones. ';
  const susp = [
    [`RESOLUCION Nro. 999 VISTO: El expediente N° ${E}. EL PRESIDENTE DE LA UNIDAD EJECUTORA RESUELVE: 1°.- SUSPENDASE el tramite del Expediente N°${E}${resto}${fin}`, 'sin tildes, «N°0535»'],
    [`VISTO: El Expte. N° ${E}. RESUELVE: Artículo 1°.- SUSPÉNDASE el trámite del Expte. N° ${E}. Artículo 2°.- Protocolícese.`, 'con tildes y «Expte.»'],
    [`VISTO: El expediente N° ${E}. RESUELVE: ARTICULO 1°.- SUSPENDER el presente tramite${resto}ARTICULO 2°.- PROTOCOLICESE.`, 'SUSPENDER el presente trámite'],
    [`VISTO: El expediente N° ${E}. Y CONSIDERANDO: Que corresponde proceder a suspender el curso del trámite de inscripción posesoria formulado por el Sr. INVENTADO, PEDRO, D.N.I. N° 99.999.999, sin perjuicio que el rogante pueda solicitar la continuidad del mismo previo a dar cumplimiento a lo establecido por los artículos 9 y 10 de la Ley N° 9.150, en cuyo caso se podrá reanudar el curso ordinario de las actuaciones.`, '«proceder a suspender el curso del trámite», sin RESUELVE'],
  ];
  for (const [t, que] of susp) controlar(tipo(t) === 'RESOLUCION_SUSPENDE' && X.extraerDeTexto(t).suficiente, `suspende el trámite: ${que} (${tipo(t)})`);
  const otros = [
    [`VISTO: El expediente N° ${E}. CONSIDERANDO: Que por Resolución N° 12 se dispuso SUSPENDER el trámite. RESUELVE: ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores. PROTOCOLÍCESE.`, 'RESOLUCION_INSCRIPCION', 'la que ordena la inscripción y cita una suspensión es de inscripción'],
    [`VISTO: El expediente N° ${E}. CONSIDERANDO: Que se dispuso SUSPENDER el trámite y el rogante no cumplió. RESUELVE: ARTÍCULO 1°.- DESESTIMAR la solicitud. ARTÍCULO 2°.- PROTOCOLÍCESE.`, 'RESOLUCION_DESESTIMA', 'la suspensión en los considerandos no manda: desestima'],
    [`VISTO: El expediente N° ${E}. RESUELVE: ARTÍCULO 1°.- DEJAR SIN EFECTO la Resolución N° 12 que dispuso SUSPENDER el trámite del expediente. ARTÍCULO 2°.- PROTOCOLÍCESE.`, 'RESOLUCION_CANCELA', 'la que deja sin efecto la suspensión no suspende'],
    [`VISTO: El expediente N° ${E}. RESUELVE: ARTÍCULO 1°.- LEVANTESE la medida y SUSPENDASE el plazo. ARTÍCULO 2°.- PROTOCOLÍCESE.`, 'RESOLUCION_TRAMITE', 'suspender un plazo no es suspender el trámite'],
    [`CEDULA DE NOTIFICACION Expte. N° ${E}. Hago saber a Ud. que se dicto: SUSPENDASE el tramite del Expediente.`, 'CEDULA_NOTIFICACION', 'la cédula que la notifica sigue siendo cédula'],
    [`Ref. Expte. N° ${E}.- Cordoba, 26 de Mayo de 2016. Previo a emitir Dictamen, ante lo observado por la Direccion de Catastro a fs. 13, previo a la prosecucion del tramite, Emplacese al rogante para que dentro del plazo de 60 dias acompañe un plano de mensura, bajo apercibimiento de proceder al archivo de las actuaciones.- NOTIFIQUESE.`, 'RESOLUCION_TRAMITE', 'el emplazamiento no suspende'],
  ];
  for (const [t, esperado, que] of otros) controlar(tipo(t) === esperado, `${que} (${tipo(t)})`);
  // El emplazamiento es una providencia: no arma la «dudosa» con la foja de RESUELVE que sigue, ni es candidata.
  const R = 'Relleno de un expediente inventado con palabras comunes que se repiten para que la foja tenga texto util. ';
  const rel = k => R.repeat(k), fojas = n => Array.from({ length: n }, (_, i) => `Foja ${i}. Expte. N° ${E}. Informe del area tecnica sobre el estado del tramite. ` + rel(3));
  const empl = `Ref. Expte. N° ${E}.- Cordoba, 26 de Mayo de 2016. Previo a emitir Dictamen, ante lo observado por la Direccion de Catastro a fs. 13 ${rel(1)} previo a la prosecucion del tramite, Emplacese al rogante para que dentro del plazo de 60 dias acompañe un plano de mensura ${rel(1)} bajo apercibimiento de DESESTIMAR el pedido.- NOTIFIQUESE.`;
  const dispositiva = `Que el rogante no dio cumplimiento. ${rel(1)} Por ello, EL PRESIDENTE DE LA UNIDAD EJECUTORA RESUELVE: 1°.- SUSPENDASE el tramite del Expediente N°${E}${resto}${fin}`;
  controlar(T.esProvidencia(empl) && !T.esProvidencia(dispositiva) && !T.esProvidencia(`RESOLUCIÓN N° 1 VISTO: El expediente N° ${E}. RESUELVE: EMPLÁCESE al rogante. PROTOCOLÍCESE.`),
    'providencia: el emplazamiento sí; la parte dispositiva y la resolución que emplaza, no');
  let p = fojas(20); p[12] = empl; p[13] = dispositiva;
  let c = T.cortarTomo(p, E, { modo: 'expediente' });
  controlar(igual(desde1(c.unidades), [[14, 14]]) && c.unidades[0].dudosa === true, `la «dudosa» no se arma con el emplazamiento de la foja anterior (${JSON.stringify(desde1(c.unidades))})`);
  p = fojas(20); p[12] = empl;
  c = T.cortarTomo(p, E, { modo: 'expediente' });
  controlar(c.unidades.length === 0 && c.tramite.length === 0, `un emplazamiento que dice DESESTIMAR no es una resolución (${JSON.stringify(desde1(c.unidades))})`);
  p = fojas(20); p[12] = 'VISTO: El expediente de referencia. ' + empl;
  c = T.cortarTomo(p, E, { modo: 'expediente' });
  controlar(c.unidades.length === 0, `tampoco con un VISTO arriba (${JSON.stringify(desde1(c.unidades))})`);
}
/**
 * El emplazamiento bajo apercibimiento de archivo (la marca EMPLAZA, disco-7): en una cédula que lo transcribe, suelto (la
 * providencia), en una resolución de trámite que emplaza, y partido entre dos fojas. La que ordena la inscripción y cuenta
 * en los considerandos que hubo un emplazamiento no lo es. Textos inventados, con el OCR sucio.
 */
function emplazamientos() {
  const E = '0999-430001/2004', M = T.MARCAS;
  const R = 'Relleno de un expediente inventado con palabras comunes que se repiten para que la foja tenga texto util. ';
  const fojas = n => Array.from({ length: n }, (_, i) => `Foja ${i}. Expte. N° ${E}. Informe del area tecnica sobre el estado del tramite. ` + R.repeat(3));
  const ced = `CEDULA DE NOTlFICACION — UNIDAD EJECUTORA — SEÑOR/RA: PRUEBA ANA — DOMICILIO: Pasaje Falso 2 — Se hace saber a Ud. Que en el expediente caratulado: Nro. ${E} `
    + 'Se ha dictado la siguiente resolucion: Cordoba, 30 de Abril de 2014. Advirtiendo el proveyente que no se acredito la antiguedad, previo a proseguir el presente tramite se '
    + 'EMPLAZA al rogante para que en el termino de 20 dias acompañe documentacion. Todo bajo apercibimiento de archivo de las actuaciones. Notifiquese. ' + R;
  const prov = `Ref. Expte. N° ${E}. Advirtiendo el proveyente que falta el plano, EMPLACESE al rogante para que en diez dias lo acompañe, bajo apercibimiento de archivo. Notifiquese. ` + R;
  const deTramite = `RESOLUCION N° 77 VISTO: El expediente N° ${E}. RESUELVE: 1°.- APROBAR formalmente la presentacion. 2°.- EMPLACESE al rogante para que acompañe el plano, `
    + 'bajo apercibimiento de archivo de las actuaciones. 3°.- PROTOCOLICESE. ' + R;
  const ordena = `RESOLUCION N° 78 VISTO: El expediente N° ${E}. Que oportunamente se emplazo al rogante bajo apercibimiento de archivo y cumplio. RESUELVE: ARTICULO 1°.- `
    + 'ORDENAR la inscripcion en el Registro Personal de Poseedores. ARTICULO 2°.- PROTOCOLICESE. ' + R;
  let p = fojas(20); p[19] = ced;
  let c = T.cortarTomo(p, E, { modo: 'expediente' });
  controlar(c.marcas[19] & M.EMPLAZA && c.marcas[19] & M.CEDULA && c.unidades.length === 0 && c.cedulas.some(u => u.desde === 19) && !c.marcas.slice(0, 19).some(m => m & M.EMPLAZA),
    `la cédula del emplazamiento («Se hace saber a Ud.»): cédula y EMPLAZA, no una resolución (${JSON.stringify(c.marcas.slice(17))})`);
  p = fojas(20); p[18] = prov;
  c = T.cortarTomo(p, E, { modo: 'expediente' });
  controlar(c.marcas[18] & M.EMPLAZA && c.unidades.length === 0 && c.tramite.length === 0, 'la providencia suelta: EMPLAZA, no es una resolución');
  p = fojas(20); p[15] = deTramite;
  c = T.cortarTomo(p, E, { modo: 'expediente' });
  controlar(c.marcas[15] & M.EMPLAZA && c.unidades.length === 1 && !c.unidades[0].ordena, 'la resolución de trámite que emplaza: EMPLAZA, y es una resolución que no ordena la inscripción');
  p = fojas(20); p[15] = ordena;
  c = T.cortarTomo(p, E, { modo: 'expediente' });
  controlar(!(c.marcas[15] & M.EMPLAZA) && c.marcas[15] & M.ORDENA && c.unidades[0].ordena, 'la que ordena la inscripción y cuenta el emplazamiento: no es un emplazamiento');
  p = fojas(20); p[17] = `Ref. Expte. N° ${E}. Previo a proseguir, EMPLACESE al rogante para que acompañe el plano. ` + R; p[18] = ''; p[19] = 'Dentro de los diez dias, bajo apercibimiento de archivo. Notifiquese. ' + R.repeat(3);
  c = T.cortarTomo(p, E, { modo: 'expediente' });
  controlar(!(c.marcas[17] & M.EMPLAZA) && c.marcas[19] & M.EMPLAZA, 'partido entre dos fojas, con un dorso en blanco en el medio: se marca la segunda');
  controlar(igual(T.nombresMarcas(M.EMPLAZA | M.CEDULA), ['CEDULA', 'EMPLAZA']) && D.MARCAS_DDJJ.EMPLAZA === M.EMPLAZA, 'la marca EMPLAZA, con su nombre, la misma en pierri_disco.js');
}
/**
 * Lo que encontró la revisión del 06/12: páginas de un expediente sin resolución que se volvían una, y resoluciones que
 * se perdían como cédulas. Expedientes de 20 a 25 fojas inventadas, con el texto armado acá.
 */
function casosDeLaRevision() {
  const R = 'Relleno de un expediente inventado con palabras comunes que se repiten para que la foja tenga texto útil. ';
  const rel = k => R.repeat(k), exp = '0535-190001/2010';
  const fojas = n => Array.from({ length: n }, (_, i) => `Foja ${i}. Expte. N° ${exp}. Informe del área técnica sobre el estado del trámite. ` + rel(3));
  const corte = p => T.cortarTomo(p, exp, { modo: 'expediente' });
  const resumen = c => JSON.stringify({ u: desde1(c.unidades), o: c.unidades.map(u => u.ordena), c: desde1(c.cedulas) });
  const espera = (p, u, o, c, que) => { const r = corte(p); controlar(igual(desde1(r.unidades), u) && igual(r.unidades.map(x => x.ordena), o) && igual(desde1(r.cedulas), c), `${que}: dio ${resumen(r)}`); };
  let p = fojas(20);
  p[5] = 'Señor Director de la Unidad Ejecutora: el que suscribe solicita se sirva ordenar la inscripción de la posesión en el Registro Personal de Poseedores, conforme la Ley 9150. ' + rel(2);
  espera(p, [], [], [], 'una nota que pide «ordenar la inscripción» no es una resolución');
  p = fojas(20);
  p[12] = 'DICTAMEN N° 45. Asesoría Letrada. Visto el expediente de referencia, esta asesoría entiende que corresponde ordenar la inscripción en el Registro Personal de Poseedores. ' + rel(2);
  espera(p, [], [], [], 'un dictamen «Visto el expediente… corresponde ordenar» no es una resolución');
  p = fojas(20);
  p[8] = 'Providencia. Atento lo solicitado y no correspondiendo desestimar la presentación, pase al área técnica para su informe. ' + rel(2);
  espera(p, [], [], [], 'una providencia «no correspondiendo desestimar» no es una resolución');
  p = fojas(25);
  p[14] = 'DICTAMEN N° 45. Visto el expediente N° ' + exp + ', esta asesoría entiende que corresponde ordenar la inscripción en el Registro Personal de Poseedores. ' + rel(2);
  p[18] = `RESOLUCIÓN N° 123 CÓRDOBA VISTO: El expediente N° ${exp} en el que se tramita. Y CONSIDERANDO: Que el rogante pidió ordenar la inscripción en el Registro. ` + rel(2) + ' RESUELVE: ARTÍCULO 1°.- DESESTIMAR la solicitud. ARTÍCULO 2°.- PROTOCOLÍCESE.';
  espera(p, [[19, 19]], [false], [], 'la resolución que DESESTIMA le gana al dictamen, y no ordena aunque el considerando diga «ordenar»');
  p = fojas(20);
  p[16] = `RESOLUCIÓN N° 123 CÓRDOBA, 5 MAR 2012 VISTO: El expediente N° ${exp}, la cédula de notificación de fs. 30 y el informe de Catastro. Y CONSIDERANDO: ` + rel(2);
  p[17] = 'Que no se presentaron oposiciones. Por ello, EL DIRECTOR RESUELVE: ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores a favor del rogante. ' + rel(1);
  p[18] = 'ARTÍCULO 2°.- PROTOCOLÍCESE, notifíquese y archívese. ' + rel(2);
  espera(p, [[17, 19]], [true], [], 'una resolución que nombra «la cédula de notificación» en el VISTO sigue siendo la resolución');
  p = fojas(25);
  p[19] = `RESOLUCIÓN N° 200 CÓRDOBA VISTO: El expediente N° ${exp} en el que se tramita la rectificación. Y CONSIDERANDO: Que la Resolución N° 150/2012, en su parte resolutiva dispone la inscripción con un error en la matrícula. ` + rel(2);
  p[20] = 'Por ello EL DIRECTOR RESUELVE: ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores con la matrícula corregida. ARTÍCULO 2°.- PROTOCOLÍCESE. ' + rel(1);
  espera(p, [[20, 21]], [true], [], 'una resolución que rectifica («en su parte resolutiva dispone») no es una cédula');
  p[19] = `RESOLUCIÓN N° 200 CÓRDOBA VISTO: El expediente N° ${exp} en el que se tramita la inscripción. Y CONSIDERANDO: Que el rogante compareció y queda notificado de la fecha de constatación. ` + rel(2);
  espera(p, [[20, 21]], [true], [], 'una resolución con «queda notificado» en los considerandos no es una cédula');
  p = fojas(25);
  p[19] = `RESOLUCIÓN N° 200 CÓRDOBA VISTO: El expediente N° ${exp} en el que se tramita la inscripción. Y CONSIDERANDO: ` + rel(2);
  p[20] = 'Que la Resolución N° 150/2012, en su parte pertinente dice lo que corresponde. ' + rel(2);
  p[21] = 'Por ello EL DIRECTOR RESUELVE: ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores. ARTÍCULO 2°.- PROTOCOLÍCESE. ' + rel(1);
  espera(p, [[20, 22]], [true], [], 'la fórmula de cédula en la segunda foja de una resolución no la corta');
  // La que sí es cédula: con el título arriba, antes de la resolución que transcribe.
  p = fojas(25);
  p[21] = `CÉDULA DE NOTIFICACIÓN — Expte. N° ${exp}. Hago saber a Ud. que se ha dictado la RESOLUCIÓN N° 123, que en su parte pertinente dice: «ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores. PROTOCOLÍCESE». Queda Ud. notificado.`;
  espera(p, [], [], [[22, 22]], 'una cédula con el título arriba sigue siendo cédula');
  // La primera foja de la resolución sin el título (el OCR no lo leyó): la suelta y la anterior, si trae RESUELVE.
  p = fojas(25);
  p[17] = 'Y CONSIDERANDO: Que se agregó la declaración jurada de posesión. ' + rel(2);
  p[18] = 'Por ello, EL DIRECTOR RESUELVE: ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores. ARTÍCULO 2°.- PROTOCOLÍCESE. ' + rel(1);
  espera(p, [[18, 19]], [true], [], 'una resolución sin el título arriba se encuentra igual (suelta con RESUELVE:)');

  // Segunda revisión. Las fojas de una resolución inventada: la primera con el VISTO, considerandos y la parte dispositiva.
  const P1 = (titulo, visto) => `${titulo} 4321 Córdoba, 3 de junio de 2012. ${visto} N° ${exp}, por el cual el Sr. PEDRO INVENTADO solicita la inscripción de la posesión. Y CONSIDERANDO: Que el peticionante declaró poseer el inmueble desde el 15/08/1990. ` + rel(2);
  const CONS = 'Que el informe técnico da cuenta de la ocupación y de las mejoras, y que el área legal no formuló objeciones. ' + rel(2);
  const FIN = art => `Por ello, EL DIRECTOR DE LA UNIDAD EJECUTORA RESUELVE: ARTÍCULO 1°.- ${art} ARTÍCULO 2°.- PROTOCOLÍCESE, notifíquese y archívese. ` + rel(1);
  const ORDENA = FIN('ORDENAR la inscripción en el Registro Personal de Poseedores a favor del Sr. PEDRO INVENTADO.');
  const INICIO = P1('RESOLUCIÓN N°', 'VISTO: El expediente');
  // H4: una resolución de 5 fojas, y una de 3 escaneada a dos caras (dorsos en blanco), no se pierden.
  p = fojas(45); p[37] = INICIO; p[38] = CONS; p[39] = CONS; p[40] = CONS; p[41] = ORDENA;
  espera(p, [[38, 42]], [true], [], 'una resolución de cinco fojas se encuentra entera');
  p = fojas(45); p[37] = INICIO; p[38] = ''; p[39] = CONS; p[40] = ''; p[41] = ORDENA; p[42] = '';
  espera(p, [[38, 42]], [true], [], 'una resolución de tres fojas con los dorsos en blanco se encuentra entera');
  // H5: una resolución de trámite que ORDENA una constatación no le gana a la final que DESESTIMA.
  p = fojas(45); p[13] = P1('RESOLUCIÓN N°', 'VISTO: El expediente'); p[14] = FIN('ORDENAR la constatación del inmueble por personal técnico de esta Unidad.');
  p[39] = INICIO; p[40] = FIN('DESESTIMAR la solicitud formulada por el Sr. PEDRO INVENTADO.');
  espera(p, [[40, 41]], [false], [], 'la final que DESESTIMA le gana a la de trámite que ORDENA una constatación');
  // …y una final con ORDENAR que no se reconoce como inscripción (el OCR rompió «Registro») sigue ganándole a la rectificatoria.
  p = fojas(45); p[35] = INICIO; p[36] = FIN('ORDENAR la inscripción a favor del Sr. PEDRO INVENTADO en el Reg1stro de la Provincia.');
  p[39] = INICIO; p[40] = FIN('RECTIFICAR el domicilio consignado en la Resolución N° 4321.');
  espera(p, [[36, 37]], [false], [], 'la final con ORDENAR le gana a la rectificatoria posterior');
  // H6: la hoja 2 que repite «RESOLUCIÓN N° …» arriba no parte la resolución.
  p = fojas(45); p[39] = INICIO; p[40] = 'RESOLUCIÓN N° 4321 — HOJA 2 — ' + ORDENA;
  espera(p, [[40, 41]], [true], [], 'la hoja 2 con «RESOLUCIÓN N° 4321 — HOJA 2» sigue la misma resolución');
  p = fojas(45); p[38] = INICIO; p[39] = 'RESOLUCIÓN N° 4321 — HOJA 2 — ' + CONS; p[40] = 'RESOLUCIÓN N° 4321 — HOJA 3 — ' + ORDENA;
  espera(p, [[39, 41]], [true], [], 'tres hojas con el encabezado repetido en la 2.ª y la 3.ª son una sola resolución');
  // H7: «Y VISTOS:» y «VISTO: El Expte.» abren la resolución aunque el OCR rompa el título.
  const dudosa = q => { const r = corte(q); return r.unidades.map(u => !!u.dudosa); };
  p = fojas(45); p[38] = P1('RES0LUCIÓN N°', 'Y VISTOS: Estas actuaciones, expediente'); p[39] = CONS; p[40] = ORDENA;
  espera(p, [[39, 41]], [true], [], '«Y VISTOS:» con el título roto abre la resolución en la primera foja');
  controlar(igual(dudosa(p), [false]), '«Y VISTOS:» con el título roto no tendría que quedar dudosa');
  p = fojas(45); p[38] = P1('RESOLUCIÓN N”', 'VISTO: El Expte.'); p[39] = CONS; p[40] = ORDENA;
  espera(p, [[39, 41]], [true], [], '«VISTO: El Expte.» abre la resolución en la primera foja');

  // Tercera revisión. La primera foja de la final, sin INICIO: el título no salió (un sello) y el OCR rompió el VISTO.
  const ROTA = P1('', 'VlSTO: El expediente');
  const TRAMITE = `RESOLUCIÓN N° 100 Córdoba, 2 de febrero de 2010. VISTO: El expediente N° ${exp}. Y CONSIDERANDO: Que hace falta verificar la ocupación. Por ello, EL DIRECTOR RESUELVE: ARTÍCULO 1°.- ORDENAR la constatación del inmueble por personal técnico. ARTÍCULO 2°.- Comuníquese y archívese. ` + rel(1);
  const DICTAMEN = `ASESORÍA LETRADA — DICTAMEN N° 45/2012. Córdoba, 2 de mayo de 2012. VISTO: El expediente N° ${exp}. Esta Asesoría entiende que se reúnen los requisitos y aconseja ORDENAR la inscripción en el Registro Personal de Poseedores. Es nuestro dictamen. ` + rel(1);
  const PROVIDENCIA = `PROVIDENCIA. Córdoba, 2 de mayo de 2012. VISTO: El expediente N° ${exp} y el estado de las actuaciones, pase al Señor Director para resolver. ` + rel(2);
  // P1: un bloque con parte dispositiva desde la primera foja (una de trámite de una foja sin PROTOCOLÍCESE, un dictamen
  // que «aconseja ORDENAR») se cierra a las 4 fojas, como siempre: no se traga a la final que viene después.
  p = fojas(45); p[30] = TRAMITE; p[34] = ROTA; p[35] = ORDENA;
  espera(p, [[35, 36]], [true], [], 'una de trámite de una foja no se traga a la final que empieza 4 fojas después');
  controlar(igual(dudosa(p), [true]), 'la final sin INICIO después de una de trámite queda dudosa');
  p = fojas(45); p[34] = DICTAMEN; p[38] = ROTA; p[39] = ORDENA;
  espera(p, [[39, 40]], [true], [], 'un dictamen que «aconseja ORDENAR» no se traga a la final que empieza 4 fojas después');
  // P2: la ventana larga es solo de un bloque que abrió el título «RESOLUCIÓN N°». Cerrado por largo, su última foja
  // queda suelta: la foja con RESUELVE que sigue arma la dudosa con ella. Y el dorso en blanco no corta la cola.
  p = fojas(45); p[35] = INICIO; for (let k = 36; k <= 40; k++) p[k] = CONS; p[41] = ORDENA;
  espera(p, [[41, 42]], [true], [], 'una resolución de siete fojas con texto se encuentra (dudosa, con la foja anterior al RESUELVE)');
  p = fojas(45); p[37] = INICIO; p[38] = ''; p[39] = CONS + ' Por ello, EL DIRECTOR DE LA UNIDAD EJECUTORA RESUELVE:'; p[40] = '';
  p[41] = 'ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores a favor del Sr. PEDRO INVENTADO. ARTÍCULO 2°.- PROTOCOLÍCESE, notifíquese y archívese. ' + rel(1);
  espera(p, [[38, 42]], [true], [], 'con RESUELVE: al pie y el dorso en blanco, los artículos de la foja siguiente son de la misma');
  p = fojas(45); p[36] = PROVIDENCIA; p[39] = ROTA; p[40] = ORDENA;
  espera(p, [[40, 41]], [true], [], 'una providencia con VISTO 3 fojas antes no tapa a la final sin INICIO');
  p = fojas(45); p[30] = PROVIDENCIA;
  p[34] = `Sr. PEDRO INVENTADO. Expte. ${exp}. Hago saber a Ud. que se ha dictado la Resolución N° 4321, que en su parte resolutiva dice: «ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores. ARTÍCULO 2°.- PROTOCOLÍCESE.» Queda Ud. debidamente notificado. ` + rel(1);
  espera(p, [], [], [[35, 35]], 'una cédula sin título 4 fojas después de una providencia es una cédula, no la resolución');
  // P3: el título «RESOLUCIÓN N°» abre la resolución aunque haya un bloque abierto por el VISTO de una providencia.
  p = fojas(45); p[36] = PROVIDENCIA; p[38] = P1('RESOLUCIÓN N°', 'VlSTO: El expediente'); p[39] = ORDENA;
  espera(p, [[39, 40]], [true], [], 'la resolución con el VISTO roto no se pega a la providencia de 2 fojas antes');
  p = fojas(45); p[33] = PROVIDENCIA; p[36] = P1('RESOLUCIÓN N°', 'VISTO: Las actuaciones del expediente'); p[37] = CONS; p[38] = CONS; p[39] = ORDENA;
  espera(p, [[37, 40]], [true], [], 'la resolución de cuatro fojas después de una providencia se encuentra entera');
  // P4: la final que ordena la inscripción con otra fórmula, o con el verbo en minúsculas, le gana a la de trámite y al recurso.
  const RECURSO = P1('RESOLUCIÓN N° 5100 —', 'VISTO: El expediente');
  const DESESTIMA_RECURSO = FIN('DESESTIMAR el recurso de reconsideración interpuesto por la Sra. ANA INVENTADA contra la Resolución N° 4321.');
  p = fojas(45); p[29] = INICIO; p[30] = FIN('ORDENAR la inscripción a favor del Sr. PEDRO INVENTADO en el R.P.P.'); p[39] = RECURSO; p[40] = DESESTIMA_RECURSO;
  espera(p, [[30, 31]], [true], [], '«ORDENAR la inscripción… en el R.P.P.» le gana al recurso desestimado después');
  p[30] = FIN('ORDENAR que se tome razón en el Registro de la posesión del Sr. PEDRO INVENTADO, en los términos de la Ley 9150, mediante la anotación correspondiente.');
  espera(p, [[30, 31]], [true], [], '«ORDENAR que se tome razón en el Registro de la posesión» le gana al recurso desestimado después');
  const FIN_MINUSCULAS = art => `Por ello, EL DIRECTOR DE LA UNIDAD EJECUTORA RESUELVE: Artículo 1°.- ${art} Artículo 2°.- Protocolícese, notifíquese y archívese. ` + rel(1);
  p = fojas(45); p[13] = TRAMITE.replace(' ARTÍCULO 2°.- Comuníquese', ' ARTÍCULO 2°.- PROTOCOLÍCESE'); p[39] = INICIO;
  p[40] = FIN_MINUSCULAS('Ordenar la inscripción en el Registro Personal de Poseedores a favor del Sr. PEDRO INVENTADO.');
  espera(p, [[40, 41]], [true], [], 'la final con «Artículo 1°.- Ordenar la inscripción» le gana a la de trámite que ORDENA una constatación');
  p[40] = FIN_MINUSCULAS('Desestimar la solicitud formulada por el Sr. PEDRO INVENTADO.');
  espera(p, [[40, 41]], [false], [], 'la final con «Artículo 1°.- Desestimar» le gana a la de trámite que ORDENA una constatación');
  const M = T.MARCAS, mk = t => T.marcasPagina(t);
  controlar(!(mk('Por ello, EL DIRECTOR RESUELVE: ARTÍCULO 1°.- DESESTIMAR el pedido de ordenar la inscripción en el Registro Personal de Poseedores. ' + rel(2)) & M.ORDENA),
    '«DESESTIMAR el pedido de ordenar la inscripción» no ordena la inscripción');
  controlar(!(mk('Y CONSIDERANDO: Que por Resolución N° 100 se dispuso: «Artículo 1°.- Ordenar la inscripción en el Registro Personal de Poseedores». ' + rel(2)) & M.ORDENA),
    '«Artículo 1°.- Ordenar la inscripción» citado en un considerando, sin RESUELVE: antes, no ordena');

  // Cuarta revisión.
  const HOJA = k => `RESOLUCIÓN N° 4321 — HOJA ${k} — `;
  const AL_PIE = ' Por ello, EL DIRECTOR DE LA UNIDAD EJECUTORA RESUELVE:';
  const ARTS = 'ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores a favor del Sr. PEDRO INVENTADO. ARTÍCULO 2°.- PROTOCOLÍCESE, notifíquese y archívese. ' + rel(1);
  // P1: el encabezado repetido sigue la misma resolución también después de RESUELVE: al pie de una hoja.
  p = fojas(45); p[39] = INICIO + AL_PIE; p[40] = HOJA(2) + ARTS;
  espera(p, [[40, 41]], [true], [], 'RESUELVE: al pie de la hoja 1 y la hoja 2 con el encabezado repetido son una sola resolución');
  p = fojas(45); p[38] = INICIO; p[39] = HOJA(2) + CONS + AL_PIE; p[40] = HOJA(3) + ARTS;
  espera(p, [[39, 41]], [true], [], 'RESUELVE: al pie de la hoja 2 y la hoja 3 con el encabezado repetido son una sola resolución');
  p = fojas(45); p[37] = INICIO + AL_PIE; p[38] = ''; p[39] = HOJA(2) + ARTS; p[40] = '';
  espera(p, [[38, 40]], [true], [], 'RESUELVE: al pie, el dorso en blanco y la hoja 2 con el encabezado son una sola resolución');
  p = fojas(45); p[37] = INICIO + AL_PIE;
  p[38] = HOJA(2) + 'ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores a favor del Sr. PEDRO INVENTADO. ' + rel(2);
  p[39] = HOJA(3) + 'ARTÍCULO 2°.- PROTOCOLÍCESE, notifíquese y archívese. ' + rel(2);
  espera(p, [[38, 40]], [true], [], 'los artículos en dos hojas con el encabezado repetido siguen la misma resolución');
  // P2: que tome razón el área técnica o el Área de Registro «de la posesión» no es la inscripción.
  p = fojas(45); p[13] = P1('RESOLUCIÓN N° 100 —', 'VISTO: El expediente');
  p[14] = FIN('ORDENAR la constatación del inmueble por personal técnico, y que tome razón el Área Técnica de la posesión invocada.');
  p[39] = INICIO; p[40] = FIN('DESESTIMAR la solicitud formulada por el Sr. PEDRO INVENTADO.');
  espera(p, [[40, 41]], [false], [], 'la de trámite con «tome razón el Área Técnica de la posesión» no le gana a la final que DESESTIMA');
  p = fojas(45); p[39] = INICIO;
  p[40] = FIN('DESESTIMAR la solicitud formulada por el Sr. PEDRO INVENTADO, y ORDENAR que el Área de Registro tome razón de lo resuelto en el legajo de la posesión.');
  espera(p, [[40, 41]], [false], [], 'la que DESESTIMA y ordena que el Área de Registro «tome razón de lo resuelto» no ordena la inscripción');
  // P3: un dictamen que «aconseja ORDENAR» 3 fojas antes de la final sin INICIO no se lleva la primera foja de la final.
  p = fojas(45); p[35] = DICTAMEN; p[38] = ROTA; p[39] = ORDENA;
  espera(p, [[39, 40]], [true], [], 'un dictamen que «aconseja ORDENAR» 3 fojas antes no se traga la primera foja de la final');
  // P4: el título con el número sin leer (sellado) o roto por el OCR es el de una resolución, también para el largo.
  const SELLO = P1('RESOLUCIÓN N°', 'VISTO: El expediente').replace(' 4321 ', ' ');
  p = fojas(45); p[36] = SELLO; for (let k = 37; k <= 39; k++) p[k] = CONS; p[40] = ORDENA;
  espera(p, [[37, 41]], [true], [], 'una resolución de cinco fojas con el número del título sin leer se encuentra entera');
  p = fojas(45); p[35] = SELLO; for (let k = 36; k <= 39; k++) p[k] = CONS; p[40] = ORDENA;
  espera(p, [[36, 41]], [true], [], 'una resolución de seis fojas con el número del título sin leer se encuentra entera');
  p = fojas(45); p[38] = P1('RES0LUCIÓN N°', 'VISTO: El expediente'); p[39] = HOJA(2) + CONS; p[40] = HOJA(3) + ORDENA;
  espera(p, [[39, 41]], [true], [], 'con el título roto en la primera foja, las hojas con el encabezado repetido son de la misma');
  // P5: el título y el VISTO en minúsculas, y los dos rotos por el OCR, abren la resolución en su primera foja.
  p = fojas(45); p[38] = P1('Resolución N°', 'Visto el Expediente'); p[39] = CONS; p[40] = ORDENA;
  espera(p, [[39, 41]], [true], [], '«Resolución N° 4321» en minúsculas abre la resolución en la primera foja');
  controlar(igual(dudosa(p), [false]), '«Resolución N° 4321» en minúsculas no tendría que quedar dudosa');
  p[38] = P1('', 'Visto el Expediente');
  espera(p, [[39, 41]], [true], [], '«Visto el Expediente N° …» sin los dos puntos abre la resolución en la primera foja');
  p[38] = P1('RES0LUCIÓN N°', 'VlSTO: El expediente');
  espera(p, [[39, 41]], [true], [], 'con el título y el VISTO rotos por el OCR, el título abre la resolución en la primera foja');
  controlar(!(mk('Atento a lo dispuesto por Resolución N° 100, pase al área técnica para su informe. ' + rel(2)) & M.INICIO),
    '«por Resolución N° 100» en minúsculas no abre una resolución');
  // P6: una cédula sin título que empieza con la fórmula de notificación y transcribe el VISTO es una cédula.
  const NOTIFICA = `Queda Ud. debidamente notificado de lo resuelto: VISTO: El Expte. N° ${exp}, y CONSIDERANDO: … RESUELVE: ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores a favor del Sr. PEDRO INVENTADO. ARTÍCULO 2°.- PROTOCOLÍCESE. ` + rel(1);
  p = fojas(45); p[38] = INICIO; p[39] = ORDENA; p[42] = NOTIFICA;
  espera(p, [[39, 40]], [true], [[43, 43]], 'una cédula «Queda Ud. notificado de lo resuelto: VISTO: El Expte. …» no le gana a la resolución');
  p = fojas(45);
  p[42] = `Señor PEDRO INVENTADO. Expte. ${exp}. Por la presente se le hace saber que la Unidad Ejecutora ha dictado la resolución que se transcribe: «Y VISTOS: estas actuaciones, expediente N° ${exp}, … RESUELVE: ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores. ARTÍCULO 2°.- PROTOCOLÍCESE.» Queda Ud. debidamente notificado. ` + rel(1);
  espera(p, [], [], [[43, 43]], 'sin resolución, una cédula sin título «se le hace saber… Y VISTOS:» es una cédula');
}

// ───────────────────────────── Los expedientes inventados ─────────────────────────────
async function expedientes(dir, opciones) {
  const man = await G.generar(Object.assign({ salida: dir }, opciones));
  const vistos = new Set();
  for (const a of man.archivos) {
    const ruta = path.join(dir, a.archivo), nombre = `${a.caso} (${a.archivo})`;
    if (a.apertura !== 'ok') {
      let abrio = true;
      try { await Lector.textoPorPagina(fs.readFileSync(ruta)); } catch (e) { abrio = false; }
      controlar(!abrio, `${nombre}: tendría que no poder abrirse (${a.apertura})`);
      continue;
    }
    const pags = await Lector.textoPorPagina(fs.readFileSync(ruta));
    controlar(pags.length === a.paginas, `${nombre}: ${pags.length} páginas en vez de ${a.paginas}`);
    const r = T.cortarTomo(pags, a.expediente, { modo: 'expediente' });
    const e = a.esperado;
    const ok0 = fallas.length;
    controlar(r.modo === 'expediente', `${nombre}: no devolvió el modo`);
    controlar(igual(desde1(r.unidades), e.unidades), `${nombre}: resolución ${JSON.stringify(desde1(r.unidades))}, se esperaba ${JSON.stringify(e.unidades)}`);
    controlar(igual(desde1(r.cedulas), e.cedulas) && r.cedulas.every(c => c.transcribe), `${nombre}: cédulas ${JSON.stringify(desde1(r.cedulas))}, se esperaba ${JSON.stringify(e.cedulas)}`);
    controlar(igual(desde1(r.tramite), e.tramite), `${nombre}: de trámite ${JSON.stringify(desde1(r.tramite))}, se esperaba ${JSON.stringify(e.tramite)}`);
    controlar(igual(r.sinTexto.map(p => p + 1), a.sin_texto), `${nombre}: sin texto útil ${JSON.stringify(r.sinTexto.map(p => p + 1))}, se esperaba ${JSON.stringify(a.sin_texto)}`);
    const enUnidad = new Set(); for (const u of r.unidades) for (let p = u.desde; p <= u.hasta; p++) enUnidad.add(p);
    controlar(r.resto.length + enUnidad.size === pags.length && r.resto.every(p => !enUnidad.has(p)), `${nombre}: el resto no cuadra con la resolución`);
    controlar(r.marcas.length === pags.length, `${nombre}: faltan marcas`);
    // La declaración jurada: la primera página marcada en el primer tercio que no es de la resolución ni de una cédula.
    const pdj = ddjjDelCorte(r);
    if (a.ddjj && a.ddjj.con_texto) controlar(pdj + 1 === a.ddjj.pagina && pdj < pags.length / 3, `${nombre}: declaración jurada en la página ${pdj + 1}, se esperaba ${a.ddjj.pagina}`);
    else controlar(pdj < 0, `${nombre}: encontró una declaración jurada en la página ${pdj + 1} que no está (o no tiene texto)`);
    // En los cortos, la resolución cae en el primer tercio y nombra la declaración: la regla anterior la tomaba por ella.
    if (G.CORTAS.includes(a.caso)) {
      const vieja = r.marcas.findIndex(m => m & T.MARCAS.DDJJ);
      controlar(vieja + 1 === a.resolucion.desde && vieja < pags.length / 3, `${nombre}: la resolución tendría que tener la marca de la declaración (${vieja + 1})`);
    }
    const docs = r.marcas.map((m, p) => m & T.MARCAS.DOC_FECHA ? p + 1 : -1).filter(p => p > 0);
    controlar(igual(docs, a.doc_fecha), `${nombre}: documentos con fecha ${JSON.stringify(docs)}, se esperaba ${JSON.stringify(a.doc_fecha)}`);
    // La resolución elegida se lee entera con las reglas de hoy, y dice lo que se inventó.
    if (r.unidades.length === 1 && a.resolucion) {
      const u = r.unidades[0], lect = X.extraerDeTexto(pags.slice(u.desde, u.hasta + 1).join(' '), `documento_${a.expediente.replace('/', '-')}_x.pdf`);
      controlar(u.ordena === a.resolucion.ordena, `${nombre}: ordena=${u.ordena}, se esperaba ${a.resolucion.ordena}`);
      controlar(u.expediente === a.expediente, `${nombre}: expediente ${u.expediente}`);
      controlar(lect.suficiente, `${nombre}: el texto de la resolución no alcanzó (faltan ${lect.faltan.join(', ')})`);
      if (a.posesion) {
        const pos = lect.extraido.posesion;
        controlar(pos.antiguedad_anios === a.posesion.anios && pos.fecha_referencia === isoDe(a.posesion.al),
          `${nombre}: posesión ${pos.antiguedad_anios} años al ${pos.fecha_referencia}, se esperaba ${a.posesion.anios} al ${a.posesion.al}`);
        const cta = (lect.extraido.dominio.afectados.find(x => x.cuenta) || {}).cuenta;
        controlar(cta === a.cuenta.replace(/\D/g, ''), `${nombre}: cuenta ${cta}`);
      }
    }
    // Sin el expediente del cruce, un archivo de un solo expediente da lo mismo.
    const sinExp = T.cortarTomo(pags, null, { modo: 'expediente' });
    controlar(igual(desde1(sinExp.unidades), e.unidades), `${nombre}: sin el expediente da ${JSON.stringify(desde1(sinExp.unidades))}`);
    if (fallas.length === ok0) vistos.add(a.caso);
  }
  return { man, vistos };
}

// ───────────────────────────── En caras: un dorso después de cada foja ─────────────────────────────
/**
 * La entrega de SIPO trae un PDF por cara de hoja, con el dorso (casi siempre en blanco) después de cada frente. Juntadas
 * en orden, las páginas de un expediente son las de antes con una página sin texto después de cada una: el corte tiene que
 * dar lo mismo, con las posiciones corridas (la foja p es la página 2p).
 */
async function enCaras(dir, man) {
  let n = 0;
  for (const a of man.archivos) {
    if (a.apertura !== 'ok') continue;
    const nombre = `${a.caso} (${a.archivo}) en caras`;
    const pags = await Lector.textoPorPagina(fs.readFileSync(path.join(dir, a.archivo)));
    const caras = [];
    for (const t of pags) caras.push(t, '');
    const r = T.cortarTomo(caras, a.expediente, { modo: 'expediente' }), e = a.esperado;
    const doble = l => l.map(([x, y]) => [2 * x - 1, 2 * y - 1]);
    controlar(igual(desde1(r.unidades), doble(e.unidades)), `${nombre}: resolución ${JSON.stringify(desde1(r.unidades))}, se esperaba ${JSON.stringify(doble(e.unidades))}`);
    controlar(igual(desde1(r.cedulas), doble(e.cedulas)), `${nombre}: cédulas ${JSON.stringify(desde1(r.cedulas))}, se esperaba ${JSON.stringify(doble(e.cedulas))}`);
    controlar(igual(desde1(r.tramite), doble(e.tramite)), `${nombre}: de trámite ${JSON.stringify(desde1(r.tramite))}, se esperaba ${JSON.stringify(doble(e.tramite))}`);
    const pdj = ddjjDelCorte(r);
    if (a.ddjj && a.ddjj.con_texto) controlar(pdj + 1 === 2 * a.ddjj.pagina - 1 && pdj < caras.length / 3, `${nombre}: declaración jurada en la página ${pdj + 1}`);
    else controlar(pdj < 0, `${nombre}: encontró una declaración jurada en la página ${pdj + 1} que no está`);
    const docs = r.marcas.map((m, p) => m & T.MARCAS.DOC_FECHA ? p + 1 : -1).filter(p => p > 0);
    controlar(igual(docs, a.doc_fecha.map(p => 2 * p - 1)), `${nombre}: documentos con fecha ${JSON.stringify(docs)}`);
    n++;
  }
  controlar(n >= 15, `en caras: se probaron ${n} expedientes`);
}

// ───────────────────────────── El arreglo de motivoModelo ─────────────────────────────
function limiteDeGasto() {
  // Los errores como los arman el kit (pierri_lector.js) y la web (web/pierri_web.js): «la API respondió N: <cuerpo>».
  const err = (st, cuerpo) => new Error('la API respondió ' + st + (cuerpo ? ': ' + JSON.stringify(cuerpo).slice(0, 300) : ''));
  const LIMITE = 'se llegó al límite de gasto de la cuenta de Anthropic';
  const casos = [
    [err(400, { type: 'error', error: { type: 'invalid_request_error', message: 'You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.' }, request_id: 'req_prueba' }), LIMITE, true],
    [err(400, { type: 'error', error: { type: 'invalid_request_error', message: 'You have reached your specified workspace API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.' } }), LIMITE, true],
    [err(429, { type: 'error', error: { type: 'rate_limit_error', message: "You have reached your API usage limits: your organization has crossed its monthly API usage threshold, set based on your organization's API tier.", details: { error_code: 'enforced_spend_limit_reached' } } }), LIMITE, true],
    [err(429, { type: 'error', error: { type: 'rate_limit_error', message: 'x', details: { error_code: 'enforced_spend_limit_reached' } } }), LIMITE, true],
    [new Error('You have reached your specified API usage limits.'), LIMITE, true],
    // Lo que ya estaba, igual que antes.
    [err(429), 'demasiados pedidos seguidos; reintentar en unos minutos', false],
    [err(400, { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }), 'la cuenta de Anthropic no tiene crédito', true],
    [err(400, { type: 'error', error: { type: 'invalid_request_error', message: 'The PDF specified was not valid.' } }), 'la API rechazó el PDF de esa resolución: puede estar dañado o ser demasiado grande', false],
    [err(401), 'la clave de API no es válida', true],
  ];
  for (const [e, texto, grave] of casos) {
    const m = T.motivoModelo(e);
    controlar(m.texto === texto && m.grave === grave, `motivoModelo(«${e.message.slice(0, 70)}…») dio ${JSON.stringify(m)}`);
    // La web corta la cola con lo que no es del documento; el kit deja de usar la IA con lo grave.
    if (texto === LIMITE) controlar(!m.documento, 'el límite de gasto no puede saltear el expediente como si fuera del PDF');
  }
}

(async () => {
  const a = process.argv.slice(2), op = {};
  for (let k = 0; k < a.length; k++) { const c = a[k].replace(/^--/, ''); if (['cantidad', 'semilla', 'ppp'].includes(c)) op[c] = Number(a[++k]); }
  reglas();
  limiteDeGasto();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-expedientes-'));
  try {
    const { man: manFijos, vistos } = await expedientes(path.join(dir, 'fijos'), {});
    await enCaras(path.join(dir, 'fijos'), manFijos);
    for (const caso of G.OCHO.concat(G.CORTAS)) controlar(vistos.has(caso), `el caso ${caso} (${G.CASOS[caso]}) no pasó`);
    if (op.cantidad) await expedientes(path.join(dir, 'mezcla'), op);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  if (fallas.length) {
    console.log(`MAL: ${fallas.length} de ${fallas.length + bien} controles fallaron:`);
    for (const f of fallas) console.log('  - ' + f);
    process.exit(1);
  }
  console.log(`Bien: ${bien} controles, los ocho casos del diseño incluidos.`);
})().catch(e => { console.error('La prueba no pudo correr: ' + (e.stack || e.message)); process.exit(1); });
