#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de las reglas que leen la declaración jurada por texto
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_ddjj_reglas.js — la declaración jurada leída por texto, sin IA (Balta, 21/12/2026: «que todos los datos se
 * lean de los archivos»), solo en Node y con textos y expedientes INVENTADOS:
 *   - posesionDeclarada (pierri_texto.js): las frases que se leen («desde el 12/03/1990», «desde el año 1985», «hace más de
 *     veinte (20) años» contada a la fecha de la declaración, el OCR sucio, el año en letras) y las que NO: la fecha de
 *     nacimiento, la de la firma, la del boleto o la del antecesor, fechas que no coinciden, fechas imposibles;
 *   - en pierri_disco.js: el diagnóstico la lee al mirar (con el texto en la memoria) en los expedientes de
 *     generar_expedientes.js, contra el manifiesto; faltaDdjj, planDdjj (solo la página y la siguiente) y completarDdjj
 *     (lo mismo abriendo solo esas páginas, también en una carpeta de caras); ddjjLeidas con la página en el expediente
 *     entero; el grupo L de «Revisar a ojo» y el punto 20 del resumen, que pasa por controlResumen;
 *   - registroDeDdjj (pierri_sia.js) y planillaEnVista (pierri_web.js): la prioridad (la cargada > la del disco > la
 *     declaración > la estimación), las fechas imposibles y la posterior al ingreso (con dudas).
 * Uso: node pruebas/prueba_ddjj_reglas.js   (segundos; termina con 1 si algo falla)
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../pierri_core.js');
const X = require('../pierri_texto.js');
const T = require('../pierri_tomos.js');
const D = require('../pierri_disco.js');
const S = require('../pierri_sia.js');
const B = require('../pierri_base.js');
const L = require('pdf-lib');
const G = require('./generar_expedientes.js');

const R = path.resolve(__dirname, '..');
let bien = 0, mal = 0;
function control(nombre, ok, detalle) {
  if (ok) bien++; else mal++;
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${!ok && detalle ? ' — ' + detalle : ''}`);
}
const HOY = '2026-12-21';
const leer = (t, op) => X.posesionDeclarada(Array.isArray(t) ? t : [t], Object.assign({ hoy: HOY }, op));

function reglas() {
  const DJ = 'DECLARACIÓN JURADA DE POSESIÓN (Ley 9150). ';
  const casos = [
    // [nombre, texto, esperado: { f, p, regla } o { falla }]
    ['desde una fecha en letras, con la firma después', DJ + 'La que suscribe, Ana PRUEBA, D.N.I. 20.111.222, declara bajo juramento que posee en forma pública, pacífica y continua el inmueble de calle Inventada 12, desde el 12 de marzo de 1990, y que lo habita. Lugar y fecha: Unquillo, 4 de mayo de 2008.', { f: '1990-03-12', p: 'fecha', regla: 'desde_fecha' }],
    ['desde una fecha con barras y puntos', DJ + 'Declaro que ocupo el lote desde el día 03.07.1998 en forma ininterrumpida.', { f: '1998-07-03', p: 'fecha', regla: 'desde_fecha' }],
    ['desde el año, con el OCR sucio («afio l985»)', DJ + 'Declaro que poseo el inmueble desde el afio l985 en forma pacifica. Fecha: 01/02/2007', { f: '1985-01-01', p: 'anio', regla: 'desde_anio' }],
    ['desde el año sin tildes ni «el»', 'DECLARACION JURADA. QUE POSEO EL INMUEBLE DESDE 1979 SIN INTERRUPCION', { f: '1979-01-01', p: 'anio', regla: 'desde_anio' }],
    ['desde el año en letras', DJ + 'Poseo el inmueble desde el año mil novecientos ochenta y cinco hasta hoy.', { f: '1985-01-01', p: 'anio', regla: 'desde_anio' }],
    ['desde fines del año', DJ + 'Habito la vivienda desde fines del año 1993.', { f: '1993-01-01', p: 'anio', regla: 'desde_anio' }],
    ['desde un mes', DJ + 'Posee desde marzo de 1992 el inmueble. Fecha: 05/05/2010', { f: '1992-03-01', p: 'mes', regla: 'desde_mes' }],
    ['hace más de veinte (20) años, contada a la fecha de la declaración («a los doce días del mes de marzo de 2008»)', DJ + 'Nacido el 03/04/1960. Ocupo el lote desde hace más de veinte (20) años. Córdoba, a los doce días del mes de marzo de 2008.', { f: '1988-03-12', p: 'anio', regla: 'hace_anios' }],
    ['años de posesión «al» una fecha', DJ + 'Ejerzo 25 años de posesión al 18/07/2015 sobre el lote.', { f: '1990-07-18', p: 'anio', regla: 'hace_anios' }],
    ['la del antecesor no; la de quien declara, sí', DJ + 'Que adquirí del vendedor, quien lo poseía desde 1970, y poseo desde el año 1995. Lugar y fecha: Cosquín, 10/10/2009', { f: '1995-01-01', p: 'anio', regla: 'desde_anio' }],
    ['del mismo año, la más precisa', DJ + 'Poseo desde el año 1991; concretamente desde el 15/06/1991 vivo allí.', { f: '1991-06-15', p: 'fecha', regla: 'desde_fecha' }],
    ['la frase sigue en la página siguiente', [DJ + 'Declaro bajo juramento que poseo el inmueble descripto en forma pública y pacífica', 'desde el año 1983, junto con mi grupo familiar.'], { f: '1983-01-01', p: 'anio', regla: 'desde_anio', pagina: 1 }],
    // Las que no se leen.
    ['NO: la fecha de nacimiento, la de la firma y la del boleto (sin frase de posesión)', DJ + 'Nacido el 12/05/1950. Fecha de firma 03/03/2009. Boleto de compraventa del 01/01/1999.', { falla: 'sin_frase' }],
    ['NO: «desde» sin palabra de la posesión (el domicilio)', DJ + 'Con domicilio constituido desde el 01/02/2003 en calle Inventada 45.', { falla: 'sin_frase' }],
    ['NO: el nacimiento pegado a la frase', DJ + 'Que posee el inmueble, nacido desde el 11/11/1961 en la ciudad.', { falla: 'sin_frase' }],
    ['NO: los años sin la fecha a la que se cuentan', DJ + 'Que habito el inmueble hace 30 años.', { falla: 'sin_referencia' }],
    ['NO: dos fechas de años distintos', DJ + 'Poseo desde el 01/01/1990 y también desde el año 1995.', { falla: 'distintas' }],
    ['NO: antes de 1900', DJ + 'Poseo desde el año 1850.', { falla: 'imposible' }],
    ['NO: en el futuro', DJ + 'Poseo desde el año 2031.', { falla: 'imposible' }],
    ['NO: posterior a la fecha de la declaración', DJ + 'Posee desde el 05/05/2012. Lugar y fecha: Córdoba, 01/01/2010', { falla: 'imposible' }],
    ['NO: lo del cedente solo', DJ + 'El cedente, Juan INVENTADO, poseía el lote desde el año 1960.', { falla: 'sin_frase' }],
  ];
  for (const [n, t, e] of casos) {
    const x = leer(t);
    const ok = e.falla ? x.falla === e.falla : !x.falla && x.f === e.f && x.p === e.p && x.regla === e.regla && x.pagina === (e.pagina || 0);
    control('reglas: ' + n, ok, JSON.stringify(x));
  }
  const x = leer(casos[0][1]);
  control('reglas: lo que devuelve son fechas y números, sin una letra del texto', !/PRUEBA|Unquillo|Inventada|20\.111/i.test(JSON.stringify(x)) && Object.keys(x).sort().join() === 'f,o,p,pagina,pos,regla', JSON.stringify(x));
}

/** Expedientes inventados (generar_expedientes.js), mirados en Node: la declaración, contra el manifiesto. */
async function conExpedientes() {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const deps = { pdfjsLib, PDFLib: L, T, X, S, opcionesPdfjs: { useSystemFonts: true } };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-ddjj-'));
  try {
    const man = await G.generar({ salida: path.join(dir, 'fijos'), semilla: 3, primero: 7100 });
    const regs = [];
    let conTexto = 0, leidas = 0, fallas = [];
    for (const a of man.archivos) {
      const f = path.join(dir, 'fijos', a.archivo);
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) continue;
      const reg = await D.diagnosticarPdf({ bytes: fs.readFileSync(f), ruta: a.archivo }, deps);
      regs.push(reg);
      if (reg.estado !== 'ok' || !a.ddjj || !a.ddjj.con_texto) continue;
      const dj = D.ddjjDe(reg);
      if (!dj || dj.pagina + 1 !== a.ddjj.pagina) continue;   // la ubicación la prueba prueba_diagnostico.js
      conTexto++;
      const l = reg.ddjj_leida;
      if (l && l.f === a.ddjj_declara && l.dj === dj.pagina && l.v === D.VERSION_DDJJ) leidas++; else fallas.push([a.caso, l, a.ddjj_declara]);
    }
    control(`al mirar, el diagnóstico lee la declaración de cada expediente con la declaración ubicada y con texto (${leidas} de ${conTexto}), con la fecha del manifiesto`,
      conTexto >= 5 && leidas === conTexto, JSON.stringify(fallas).slice(0, 400));
    control('el registro guarda solo ddjj_leida, sin una letra del texto', regs.every(r => !r.ddjj_leida || !/[A-Za-z]{4,}/.test(JSON.stringify(r.ddjj_leida).replace(/"(v|dj|f|p|o|regla|pagina|pos|falla|fecha_inicio_declarada|antiguedad_anios|antiguedad_meses|fecha_referencia)"|"(fecha|mes|anio|fecha_inicio_declarada|antiguedad_y_referencia|desde_fecha|desde_mes|desde_anio|hace_anios|ddjj-\d|sin_frase|sin_referencia|distintas|imposible)"/g, ''))));
    const sinTexto = man.archivos.find(a => a.caso === 'RES_CORTA_SIN_DJ'), rs = sinTexto && regs.find(r => r.ruta === sinTexto.archivo);
    control('la declaración escaneada sin OCR no se ubica ni se lee (queda la estimación)', rs && !D.ddjjDe(rs) && !rs.ddjj_leida);

    // Mirado antes (sin ddjj_leida): faltaDdjj, planDdjj y completarDdjj abren solo la página y la siguiente.
    const uno = regs.find(r => r.ddjj_leida && r.ddjj_leida.f), viejo = Object.assign({}, uno); delete viejo.ddjj_leida;
    const dj = D.ddjjDe(viejo), plan = D.planDdjj(viejo);
    control('faltaDdjj: lo mirado sin leerla, sí; lo ya leído con estas reglas, no', D.faltaDdjj(viejo) && !D.faltaDdjj(uno) && !D.faltaDdjj(Object.assign({}, viejo, { estado: 'falla' })));
    control('planDdjj: solo la página de la declaración y la siguiente', JSON.stringify(plan.necesarias) === JSON.stringify([dj.pagina, dj.pagina + 1]) && plan.archivos.length === 1 && !plan.todos, JSON.stringify(plan));
    const abiertas = [];
    const pdfjsEspia = { getDocument: o => { const t = pdfjsLib.getDocument(o); return { promise: t.promise.then(doc => ({ numPages: doc.numPages, getPage: k => { abiertas.push(k); return doc.getPage(k); }, destroy: () => doc.destroy() })) }; } };
    const bytes = () => new Uint8Array(fs.readFileSync(path.join(dir, 'fijos', uno.ruta)));   // pdf.js en Node no toma un Buffer
    const otra = await D.completarDdjj({ registro: viejo, archivos: plan.archivos.map(a => Object.assign({ leer: async () => ({ bytes: bytes() }) }, a)), plan }, Object.assign({}, deps, { pdfjsLib: pdfjsEspia }));
    control('completarDdjj: abre solo esas dos páginas y da lo mismo que al mirar; lo demás del registro queda igual',
      JSON.stringify(abiertas) === JSON.stringify([dj.pagina + 1, dj.pagina + 2]) && JSON.stringify(otra.ddjj_leida) === JSON.stringify(uno.ddjj_leida)
        && otra.v === uno.v && otra.pp === uno.pp && JSON.stringify(otra.resolucion) === JSON.stringify(uno.resolucion), JSON.stringify([abiertas, otra.ddjj_leida, uno.ddjj_leida]));
    const ajeno = regs.find(r => r !== uno && r.estado === 'ok' && r.expediente && r.expediente !== uno.expediente);
    const distinto = await D.completarDdjj({ registro: Object.assign({}, viejo, { expediente: ajeno.expediente }), archivos: plan.archivos.map(a => Object.assign({ leer: async () => ({ bytes: bytes() }) }, a)), plan }, deps);
    control('completarDdjj: si la página dice otro expediente, no se lee (los archivos no son los mirados)', distinto.ddjj_leida && distinto.ddjj_leida.falla === 'distinto' && !distinto.ddjj_leida.f, JSON.stringify(distinto.ddjj_leida));
    const sinDj = D.sinDdjj(viejo, 'lento');
    control('sinDdjj: lento queda anotado (no se vuelve a probar con estas reglas)', sinDj.ddjj_leida.falla === 'lento' && !D.faltaDdjj(sinDj));

    // En una carpeta de caras: solo los archivos de esas páginas.
    const r7 = G.azar(7), I = G.armarImagenes(G.azar(8), 40);
    const [pag] = await G.escribirEnCaras(path.join(dir, 'caras'), 'EXPEDIENTES', 'RES_FINAL', 7300, r7, I, true, ['paginas'], { subcarpeta: true, carpeta: 'normal' });
    const carp = path.join(dir, 'caras', pag.archivo);
    const nombres = D.ordenarPaginas(fs.readdirSync(carp));
    const regC = await D.diagnosticarCarpeta({ ruta: pag.archivo, archivos: nombres.map(n => ({ nombre: n, ruta: pag.archivo + '/' + n, leer: async () => ({ bytes: fs.readFileSync(path.join(carp, n)) }) })) }, deps);
    const viejoC = Object.assign({}, regC); delete viejoC.ddjj_leida;
    const planC = D.planDdjj(viejoC), pedidos = [];
    const otraC = await D.completarDdjj({ registro: viejoC, archivos: planC.archivos.map(a => Object.assign({ leer: async () => { pedidos.push(a.k); return { bytes: new Uint8Array(fs.readFileSync(path.join(carp, nombres[a.k]))) }; } }, a)), plan: planC }, deps);
    control('en una carpeta de caras: se piden solo los archivos de la declaración y la siguiente, y da lo mismo que al mirar',
      regC.ddjj_leida && regC.ddjj_leida.f && pedidos.length >= 1 && pedidos.length <= 2 && pedidos.length < nombres.length && JSON.stringify(otraC.ddjj_leida) === JSON.stringify(regC.ddjj_leida), JSON.stringify([pedidos, regC.ddjj_leida, otraC.ddjj_leida]));

    // ddjjLeidas: la página en el expediente entero (también partido en dos archivos).
    const lst = D.ddjjLeidas(regs), partido = man.archivos.filter(a => a.caso === 'PARTIDO');
    const lp = partido.length && lst.find(x => x.expediente === S.canonExpediente(partido[0].expediente));
    const una = lst.find(x => x.expediente === uno.expediente);
    control('ddjjLeidas: un renglón por expediente, con la página en el expediente entero', una && una.global === uno.ddjj_leida.pagina && una.dj === dj.pagina && una.f === uno.ddjj_leida.f
      && new Set(lst.map(x => x.expediente)).size === lst.length && (!lp || Number.isInteger(lp.global)), JSON.stringify([una, lp]));

    // El grupo L y el punto 20.
    const m = D.muestraRevision(regs, {}, {}), L = m.casos.filter(c => c.g === 'L');
    control('Revisar a ojo: el grupo L pregunta por la fecha leída en la página de la frase', L.length > 0 && L.every(c => /^¿La fecha desde la que declara poseer, según el texto, \d/.test(c.pregunta) && c.desde === c.hasta && Number.isInteger(c.desde))
      && m.grupos.some(g => g.g === 'L' && g.elegibles === lst.length), JSON.stringify(L[0]));
    const texto = D.resumenDiagnostico(regs, { modo: 'todo', contraDdjj: { planilla: null, resolucion: { comparadas: 3, coinciden: 2, mediana: -1 } } });
    const p19 = texto.slice(texto.indexOf('20. Declaración'));
    control('el punto 20 del resumen: ubicadas, leídas, por frase, contra la resolución; solo cifras, y pasa el control', texto.includes('20. Declaración jurada leída por texto') && /leídas con fecha: \d/.test(p19)
      && /Contra la resolución leída por texto/.test(p19) && D.controlResumen(texto, D.titularesDe(regs)).ok, p19.slice(0, 600));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function enLaWeb() {
  const CFG = { regla: 'CORTE_FIJO', fechaCorte: '2006-01-01', margenBordeMeses: 12 };
  const f = { expediente: S.canonExpediente('0999-600001/2010'), fecha_ingreso: '2012-03-01', antiguedad: 3, estado: 'EN TRAMITE', iniciador: 'PERSONA INVENTADA', dni: '99000001', localidad: 'COSQUIN' };
  const r = S.registroDeDdjj(f, { f: '1990-06-01', p: 'anio', o: 'fecha_inicio_declarada', g: 4, j: 4, k: 'desde_anio', v: D.VERSION_DDJJ }, CFG, null, {});
  control('registroDeDdjj: sigue siendo de la planilla, con la fecha declarada, su página y lo que estimaba la planilla',
    r && r.fuente === 'planilla' && r.hash === 'sia:' + f.expediente && r.derivado.tipo_documento === 'PLANILLA_UEST' && r.derivado.posesion_criterio === 'DDJJ_DISCO' && r.derivado.posee_desde === '1990-06-01'
      && P.clasificar(r.derivado) === 'ELEGIBLE' && r.ddjj.global === 4 && r.ddjj.estimaba.posee_desde === '2009-03-01' && r.ddjj.estimaba.coincide === false && !r.derivado.revisar, JSON.stringify(r && r.ddjj));
  const dd = x => S.registroDeDdjj(f, { f: x, p: 'fecha' }, CFG, null, {});
  const despues = dd('2012-06-01');
  control('registroDeDdjj: antes de 1900 o futura, nada (queda la estimación); posterior al ingreso, con dudas',
    dd('1850-01-01') === null && dd((new Date().getUTCFullYear() + 1) + '-01-01') === null && dd('1990') === null
      && despues && despues.derivado.revisar && /^posesion_vs_ingreso: declara poseer/.test(despues.derivado.motivos_revision[0]));
  const w = fs.readFileSync(path.join(R, 'web', 'pierri_web.js'), 'utf8'), i = w.indexOf('  function planillaEnVista('), j = w.indexOf('\n  }\n', i) + 4;
  const planillaEnVista = new Function('window', 'ubicarPorLocalidadRapido', w.slice(i, j) + '\nreturn planillaEnVista;')({ PierriCore: P, PierriSIA: S, PierriBase: B }, () => false);
  const ex = [1, 2, 3, 4].map(n => S.canonExpediente(`0999-60001${n}/2010`));
  const filas = ex.map(e => ({ expediente: e, fecha_ingreso: '2012-03-01', antiguedad: 3, estado: 'EN TRAMITE', resolucion_numero: '70' }));
  const res = { en: '2026-12-21T10:00:00Z', exp: { [ex[0]]: { f: '1991-04-02', p: 'fecha', o: 'fecha_inicio_declarada', t: 'INSCRIPCION', g: 7, d: 6, h: 7 }, [ex[1]]: { f: '1991-04-02', p: 'fecha', o: 'fecha_inicio_declarada', t: 'INSCRIPCION', g: 7, d: 6, h: 7 } } };
  const dj = { en: '2026-12-21T10:00:00Z', exp: {} };
  for (const e of ex) dj.exp[e] = { f: '1980-01-01', p: 'anio', o: 'fecha_inicio_declarada', g: 2, j: 2, k: 'desde_anio', v: D.VERSION_DDJJ };
  const cargada = { hash: 'w1', archivo: 'w1.pdf', fuente: 'texto', derivado: { expediente: ex[0], tipo_documento: 'RESOLUCION_INSCRIPCION', posee_desde: '2010-01-01', elegibilidad: P.evaluarElegibilidad(P.parseFecha('2010-01-01'), CFG) } };
  const v = planillaEnVista([cargada], { filas, archivo: 'planilla_inventada.xlsx' }, CFG, null, {}, null, res, {}, dj), reg = e => v.registros.find(x => x.derivado.expediente === e);
  control('planillaEnVista: la cargada > la del disco > la declaración > la estimación',
    !reg(ex[0]) && reg(ex[1]).fuente === 'disco' && reg(ex[2]).fuente === 'planilla' && reg(ex[2]).derivado.posesion_criterio === 'DDJJ_DISCO' && reg(ex[2]).derivado.posee_desde === '1980-01-01'
      && v.resumen.con_ddjj === 2 && v.resumen.con_disco === 1 && v.resumen.estimadas === 0 && v.resumen.ddjj_publicado.expedientes === 4, JSON.stringify(v.resumen));
  const sin = planillaEnVista([], { filas, archivo: 'x' }, CFG, null, {}, null, null, {}, null);
  control('planillaEnVista: sin lo publicado de la declaración, todo como antes', sin.registros.every(x => x.derivado.posesion_criterio === 'PLANILLA_UEST') && sin.resumen.con_ddjj === 0);
}

(async () => {
  try {
    reglas();
    enLaWeb();
    await conExpedientes();
  } catch (e) { control('la prueba terminó sin excepciones', false, e.stack || String(e)); }
  console.log(`\n${bien} de ${bien + mal} controles bien`);
  process.exit(mal ? 1 : 0);
})();
