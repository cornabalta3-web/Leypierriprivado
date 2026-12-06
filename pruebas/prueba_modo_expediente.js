#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba del modo expediente
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_modo_expediente.js — comprueba cortarTomo(pags, expediente, {modo: 'expediente'}) contra expedientes
 * inventados (pruebas/generar_expedientes.js), sin datos de nadie: los ocho casos del §10.2 del diseño del disco y los
 * que se agregan. Los PDF se arman en una carpeta temporal, se leen con pdf.js como en el kit y se borran al terminar.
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
const Lector = require('../pierri_lector.js');

const fallas = [];
let bien = 0;
function controlar(cond, que) { if (cond) bien++; else fallas.push(que); return cond; }
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const desde1 = lista => lista.map(u => [u.desde + 1, u.hasta + 1]);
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
    // La declaración jurada: la primera página marcada, en el primer tercio.
    if (a.ddjj && a.ddjj.con_texto) {
      const p = r.marcas.findIndex(m => m & T.MARCAS.DDJJ);
      controlar(p + 1 === a.ddjj.pagina && p < pags.length / 3, `${nombre}: declaración jurada en la página ${p + 1}, se esperaba ${a.ddjj.pagina}`);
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
    const { vistos } = await expedientes(path.join(dir, 'fijos'), {});
    for (const caso of G.OCHO) controlar(vistos.has(caso), `el caso ${caso} (${G.CASOS[caso]}) no pasó`);
    if (op.cantidad) await expedientes(path.join(dir, 'mezcla'), op);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  if (fallas.length) {
    console.log(`MAL: ${fallas.length} de ${fallas.length + bien} controles fallaron:`);
    for (const f of fallas) console.log('  - ' + f);
    process.exit(1);
  }
  console.log(`Bien: ${bien} controles, los ocho casos del diseño incluidos.`);
})().catch(e => { console.error('La prueba no pudo correr: ' + (e.stack || e.message)); process.exit(1); });
