#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de los controles del motor
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_motor.js — los controles que salieron de la revisión del motor del 20/12/2026, con resoluciones y filas
 * de planilla INVENTADAS (ningún nombre, DNI, CUIL, expediente, matrícula ni cuenta es de nadie). Solo Node, segundos:
 *   - A03: la IA no se controla consigo misma: fusionar deja aparte la posesión que leyó el texto y procesarRegistro la
 *     cruza con la de la IA cuando no tiene la capa de texto (la web, «Completar» del kit): más de 120 días, con dudas;
 *   - A04: las fechas imposibles leídas por texto (posesión posterior al año del expediente, año anterior a 1900, la fecha
 *     a la que se cuenta la antigüedad posterior a la resolución) marcan para revisar sin cambiar lo que falta leer (no van
 *     a la IA); la fecha de la resolución se lee también «14 de abril de 2016» y «14/04/2016»;
 *   - A05: el tipo se lee en la parte que resuelve: «0RDENAR» con «rechazar la oposición» en los considerandos es de
 *     inscripción, «no corresponde ordenar la inscripción» en una que desestima no lo es; lo mismo en el corte de tomos;
 *   - A08: el tipo leído contra el estado de la planilla, a revisar, sin cambiar el resultado.
 * Todo contra pierri_core.js y su copia del Tablero.
 *
 * Uso:  node pruebas/prueba_motor.js      Termina con 0 si pasan todos los controles; con 1 si alguno falla.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const R = path.resolve(__dirname, '..');
const P = require('../pierri_core.js');
const X = require('../pierri_texto.js');
const T = require('../pierri_tomos.js');
const S = require('../pierri_sia.js');
const TABLA = require('../codigos_departamentos_pedanias_cordoba.json');
const CFG = Object.assign({}, P.CONFIG_DEFAULT);

const resultados = [];
function control(nombre, ok, detalle) {
  resultados.push({ nombre, ok: !!ok, detalle });
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${detalle ? ' — ' + detalle : ''}`);
  return !!ok;
}
// La copia de pierri_core.js que va adentro del Tablero (como prueba_suspendidos.js).
const html = fs.readFileSync(path.join(R, 'tablero_pierri.html'), 'utf8');
const i0 = html.indexOf('(function (root, factory)', html.indexOf('pierri_core.js — lógica compartida'));
const caja = { self: {} }; vm.runInNewContext(html.slice(i0, html.indexOf('</script>', i0)).replace(/typeof self !== 'undefined' \? self : this/, 'self'), caja);
const PT = caja.self.PierriCore;

/** Una resolución inventada con la forma de las de la UEST. */
function resolucion(o) {
  o = o || {};
  const exp = o.exp || '0999-012345/2008', nombre = 'INVENTADA, Persona Uno', cuil = '27-99000001-0', dni = '99.000.001';
  const antig = o.antig != null ? o.antig : 'Que la antigüedad de la posesión declarada por la rogante es de 25 años al 18/07/2008.';
  return `RESOLUCIÓN N° 412 ${o.sello != null ? o.sello : 'CÓRDOBA, 14 ABR 2011'} VISTO: El expediente N° ${exp} en el que se tramita la inscripción de la posesión que la Sra. ${nombre}, D.N.I. ${dni}, C.U.I.L. ${cuil}, dice detentar sobre el inmueble ubicado en calle Inventada N° 245, Localidad de Cosquín, Pedanía Rosario, Departamento Punilla, inscripto en la Matrícula 999001, cuenta 23-03-1234567/8, que afecta en forma total. Y CONSIDERANDO: Que se agregó la declaración jurada de posesión. ${antig} ${o.consid || ''} Por ello, EL DIRECTOR DE LA UNIDAD EJECUTORA RESUELVE: ARTÍCULO 1°.- ${o.art1 || 'ORDENAR la inscripción en el Registro Personal de Poseedores a favor de la Sra. ' + nombre + ', respecto del inmueble inscripto en la Matrícula 999001'}. ARTÍCULO 2°.- PROTOCOLÍCESE, notifíquese y archívese.`;
}
const NOMBRE = 'documento_0999-012345-2008_ab12.pdf';
const leer = (t, core) => { const l = X.extraerDeTexto(t, NOMBRE); return { l, d: (core || P).procesarRegistro(l.extraido, CFG, TABLA, null, { nombreArchivo: NOMBRE, textoCapaPDF: t }) }; };
const motivo = (d, k) => (d.motivos_revision || []).some(m => m.startsWith(k + ':'));

// ───────────────────────────── A03 ─────────────────────────────
{
  // El texto lee la posesión (25 años al 18/07/2008 → 1983) pero no la cuenta: va a la IA, que lee «3 años» y copia su frase.
  const t = resolucion({ antig: 'Que la antigüedad de la posesión declarada por la rogante es de 25 años al 18/07/2008.' }).replace('23-03-1234567/8', '23-O3-12345G7/8');
  const lect = X.extraerDeTexto(t, NOMBRE);
  const ia = { tipo_documento: 'RESOLUCION_INSCRIPCION', expediente: '0999-012345/2008', resolucion: { numero: '412', fecha: '2011-04-14' },
    rogantes: [{ apellido_nombre: 'INVENTADA PERSONA UNO', dni: '99000001', cuil: '27-99000001-0' }],
    dominio: { afectados: [{ matricula: '999001', cuenta: '23-03-1234567/8', afectacion: 'total' }] }, inmueble: { departamento: 'Punilla', localidad: 'Cosquín', superficie_m2: 300 },
    posesion: { antiguedad_anios: 3, antiguedad_meses: 0, fecha_referencia: '2008-07-18', texto_original: 'es de 3 años al 18/07/2008', criterio: 'DECLARADA_ROGANTE' },
    calidad: { legibilidad: 'buena', campos_dudosos: [] }, _fuente: 'modelo' };
  const fus = T.fusionar(lect.extraido, ia);
  const web = P.procesarRegistro(fus, CFG, TABLA, new Set(), { nombreArchivo: NOMBRE }), webT = PT.procesarRegistro(fus, CFG, TABLA, new Set(), { nombreArchivo: NOMBRE });
  control('A03: la IA (3 años) contra lo que había leído el texto (25 años), sin la capa de texto: con dudas, en el núcleo y en el Tablero',
    !lect.suficiente && fus._posesion_texto && fus._posesion_texto.antiguedad_anios === 25 && web.posee_desde === '2005-07-18' && web.revisar && motivo(web, 'posesion_cruce_texto')
      && webT.revisar && motivo(webT, 'posesion_cruce_texto'), web.motivos_revision.join(' | '));
  const ia2 = JSON.parse(JSON.stringify(ia)); ia2.posesion = { antiguedad_anios: 25, antiguedad_meses: 0, fecha_referencia: '2008-07-18', texto_original: 'es de 25 años al 18/07/2008' };
  const igual = P.procesarRegistro(T.fusionar(lect.extraido, ia2), CFG, TABLA, new Set(), { nombreArchivo: NOMBRE });
  control('A03: si la IA dice lo mismo que el texto, no queda con dudas', !igual.revisar, igual.motivos_revision.join(' | '));
  const sinPos = T.fusionar({ dominio: {} }, ia);
  control('A03: sin posesión leída por texto, fusionar no deja nada aparte (se cruza como antes)', !sinPos._posesion_texto);
}

// ───────────────────────────── A04 ─────────────────────────────
{
  const casos = [
    ['posesión posterior al año del expediente («data del 05/05/2009», expediente de 2008)', 'Que la antigüedad de la posesión surge del expediente y data del 05/05/2009.', 'posesion_vs_expediente'],
    ['un año anterior a 1900 («data del año 1087»)', 'Que la antigüedad de la posesión declarada data del año 1087.', 'posesion_anio_minimo'],
    ['la antigüedad contada a una fecha posterior a la resolución («25 años al 18/07/2018», resolución de 2011)', 'Que la antigüedad de la posesión declarada por la rogante es de 25 años al 18/07/2018.', 'fecha_referencia_vs_resolucion'],
  ];
  for (const [n, antig, k] of casos) {
    const { l, d } = leer(resolucion({ antig })), dt = leer(resolucion({ antig }), PT).d;
    control('A04: ' + n + ': para revisar, en el núcleo y en el Tablero, sin mandarla a la IA',
      l.suficiente && !l.faltan.length && d.revisar && motivo(d, k) && dt.revisar && motivo(dt, k), d.motivos_revision.join(' | '));
  }
  const { d } = leer(resolucion({}));
  control('A04: la misma resolución con fechas posibles, sin dudas', !d.revisar && d.posee_desde === '1983-07-18', d.motivos_revision.join(' | '));
  const fe = s => X.extraerDeTexto(resolucion({ sello: s }), null).extraido.resolucion.fecha;
  control('A04: la fecha de la resolución, también «Córdoba, 14 de abril de 2011» y «CÓRDOBA, 14/04/2011»; no una calle «5 de Mayo 1234»',
    fe('CÓRDOBA, 14 ABR 2011') === '2011-04-14' && fe('Córdoba, 14 de abril de 2011') === '2011-04-14' && fe('CÓRDOBA, 14/04/2011') === '2011-04-14' && fe('Córdoba, 5 de Mayo 1234') == null,
    [fe('Córdoba, 14 de abril de 2011'), fe('CÓRDOBA, 14/04/2011')].join(' '));
  const lg = leer(resolucion({ sello: 'Córdoba, 14 de abril de 2011', antig: 'Que la antigüedad de la posesión declarada por la rogante es de 25 años al 18/07/2018.' })).d;
  control('A04: con la fecha escrita en letras, el control de la referencia sigue andando', motivo(lg, 'fecha_referencia_vs_resolucion'), lg.motivos_revision.join(' | '));
}

// ───────────────────────────── A05 ─────────────────────────────
{
  const tipo = o => X.extraerDeTexto(resolucion(o), NOMBRE).extraido.tipo_documento;
  const casos = [
    ['«0RDENAR» (O por cero) con «rechazar la oposición» en los considerandos', { consid: 'Que corresponde rechazar la oposición formulada por el colindante por extemporánea.',
      art1: '0RDENAR la inscripción en el Registro Personal de Poseedores a favor de la Sra. INVENTADA, Persona Uno' }, 'RESOLUCION_INSCRIPCION'],
    ['«OROENAR» (D por O) con «no corresponde archivar»', { consid: 'Que no corresponde archivar las actuaciones, toda vez que la rogante cumplió el emplazamiento.',
      art1: 'OROENAR la inscripción en el Registro Personal de Poseedores a favor de la Sra. INVENTADA, Persona Uno' }, 'RESOLUCION_INSCRIPCION'],
    ['ORDENAR con un artículo 1° largo (más de 400 letras hasta el Registro)', { consid: 'Que corresponde rechazar la oposición formulada por el colindante por extemporánea.',
      art1: 'ORDENAR, en los términos del artículo 14 de la Ley 9150 y su reglamentación, y previa verificación del cumplimiento de la totalidad de los recaudos formales exigidos por la normativa vigente, que por el área correspondiente de esta Unidad Ejecutora se proceda a anotar la posesión invocada por la Sra. INVENTADA, Persona Uno, argentina, mayor de edad, de estado civil casada, con domicilio real en calle Inventada N° 245 de la Localidad de Cosquín, Departamento Punilla, Provincia de Córdoba, sobre el inmueble descripto en el Visto, en el Registro Personal de Poseedores' }, 'RESOLUCION_INSCRIPCION'],
    ['desestima, con «no corresponde ordenar la inscripción en el Registro…» en los considerandos', { consid: 'Que la rogante no acompañó el plano de mensura, por lo que no corresponde ordenar la inscripción en el Registro Personal de Poseedores.',
      art1: 'DESESTIMAR la solicitud formulada por la Sra. INVENTADA, Persona Uno, por no haberse acreditado los requisitos' }, 'RESOLUCION_DESESTIMA'],
    ['suspende, con «… previo a ordenar la inscripción en el Registro…» en los considerandos', { consid: 'Que el titular registral formuló oposición, la que debe resolverse previo a ordenar la inscripción en el Registro Personal de Poseedores.',
      art1: 'SUSPÉNDASE el trámite del Expediente N° 0999-012345/2008 hasta tanto se resuelva la oposición' }, 'RESOLUCION_SUSPENDE'],
    ['la de siempre, ORDENAR en el artículo 1°', {}, 'RESOLUCION_INSCRIPCION'],
    ['«Artículo 1°.- Ordenar la inscripción…» sin mayúsculas, después de RESUELVE', { art1: 'Ordenar la inscripción en el Registro Personal de Poseedores a favor de la Sra. INVENTADA, Persona Uno' }, 'RESOLUCION_INSCRIPCION'],
  ];
  for (const [n, o, t] of casos) { const v = tipo(o); control('A05: ' + n + ': ' + t.replace('RESOLUCION_', '').toLowerCase(), v === t, v); }
  const sinResuelve = X.extraerDeTexto(resolucion({ consid: 'Que corresponde rechazar la oposición formulada.' }).replace('RESUELVE:', 'RESUELV:'), NOMBRE).extraido.tipo_documento;
  control('A05: sin RESUELVE legible, ORDENAR en mayúsculas en el artículo sigue dando la inscripción', sinResuelve === 'RESOLUCION_INSCRIPCION', sinResuelve);
}

// ───────────────────────────── A08 ─────────────────────────────
{
  const tc = S.tipoContraEstado;
  control('A08: el tipo contra el estado de la planilla: desestima con «INSCRIPTO» o «EN TRAMITE», inscripción con «DESESTIMADO» o «Suspendido», a revisar; lo que coincide, nada',
    /^tipo_vs_planilla:/.test(tc('RESOLUCION_DESESTIMA', 'INSCRIPTO')) && tc('DESESTIMA', 'En trámite') && tc('RESOLUCION_INSCRIPCION', 'DESESTIMADO') && tc('INSCRIPCION', 'Suspendido')
      && !tc('RESOLUCION_INSCRIPCION', 'INSCRIPTO') && !tc('RESOLUCION_DESESTIMA', 'DESESTIMADO') && !tc('RESOLUCION_INSCRIPCION', 'OK') && !tc('RESOLUCION_INSCRIPCION', null) && !tc(null, 'INSCRIPTO'));
  const f = { expediente: S.canonExpediente('0999-012345/2008'), fecha_ingreso: '2008-07-18', antiguedad: 25, estado: 'DESESTIMADO', dni: '99000001', localidad: 'COSQUIN' };
  const rd = S.registroDelDisco(f, { f: '1983-07-18', p: 'fecha', o: 'antiguedad_y_referencia', t: 'INSCRIPCION' }, CFG, TABLA, {});
  const ok = S.registroDelDisco(Object.assign({}, f, { estado: 'OK' }), { f: '1983-07-18', p: 'fecha', o: 'antiguedad_y_referencia', t: 'INSCRIPCION' }, CFG, TABLA, {});
  control('A08: el resultado del disco que ordena la inscripción con la planilla «DESESTIMADO»: con dudas, el mismo resultado',
    rd.derivado.revisar && rd.derivado.motivos_revision.some(m => /^tipo_vs_planilla:/.test(m)) && P.clasificar(rd.derivado) === 'ELEGIBLE' && !ok.derivado.revisar && P.clasificar(ok.derivado) === 'ELEGIBLE',
    rd.derivado.motivos_revision.join(' | '));
  // planillaEnVista (pierri_web.js, tomada del archivo como en prueba_resultado_disco.js): la resolución cargada que desestima con la planilla «INSCRIPTO».
  const B = require('../pierri_base.js');
  const w = fs.readFileSync(path.join(R, 'web', 'pierri_web.js'), 'utf8'), i = w.indexOf('  function planillaEnVista('), j = w.indexOf('\n  }\n', i) + 4;
  const planillaEnVista = new Function('window', 'ubicarPorLocalidadRapido', w.slice(i, j) + '\nreturn planillaEnVista;')({ PierriCore: P, PierriSIA: S, PierriBase: B }, () => false);
  const ex = ['0999-600001/2008', '0999-600002/2008', '0999-600003/2008'].map(S.canonExpediente);
  const filas = [{ expediente: ex[0], fecha_ingreso: '2008-07-18', antiguedad: 25, estado: 'INSCRIPTO' }, { expediente: ex[1], fecha_ingreso: '2008-07-18', antiguedad: 25, estado: 'INSCRIPTO' },
    { expediente: ex[2], fecha_ingreso: '2008-07-18', antiguedad: 25, estado: 'INSCRIPTO' }];
  const lw = (e, tipo, h, rev) => ({ hash: h, fuente: 'texto', derivado: { expediente: e, tipo_documento: tipo, resolucion_fecha: '2011-04-14', posee_desde: tipo === 'RESOLUCION_INSCRIPCION' ? '1983-07-18' : null,
    elegibilidad: tipo === 'RESOLUCION_INSCRIPCION' ? P.evaluarElegibilidad(P.parseFecha('1983-07-18'), CFG) : { estado: 'SIN_DATO' }, motivos_revision: [], revisar: false, revision: rev || null } });
  const todos = [lw(ex[0], 'RESOLUCION_DESESTIMA', 'm1'), lw(ex[1], 'RESOLUCION_INSCRIPCION', 'm2'), lw(ex[2], 'RESOLUCION_DESESTIMA', 'm3', { revisado: true })];
  const clases = todos.map(r => P.clasificar(r.derivado)).join();
  const v = planillaEnVista(todos, { filas, archivo: 'planilla_inventada.xlsx' }, CFG, null, {}, null, null, {});
  control('A08: la cargada que desestima con la planilla «INSCRIPTO», a revisar; la que coincide y la revisada a mano, no; ningún resultado cambia',
    todos[0].derivado.revisar && /^tipo_vs_planilla:/.test(todos[0].derivado.motivos_revision[0]) && !todos[1].derivado.revisar && !todos[2].derivado.revisar
      && todos.map(r => P.clasificar(r.derivado)).join() === clases && v.registros.length === 2, JSON.stringify(todos.map(r => r.derivado.motivos_revision)));
}

const mal = resultados.filter(r => !r.ok);
console.log(`\n${resultados.length - mal.length} de ${resultados.length} controles bien`);
if (mal.length) { console.log('Fallan:\n' + mal.map(r => '  - ' + r.nombre).join('\n')); process.exit(1); }
