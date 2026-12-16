#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de la lectura de documentos por texto
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_documentos.js — prueba en Node pierri_documentos.js (docs/DISENO_lector_expedientes.md §14) con textos
 * INVENTADOS, también con el OCR sucio: el tipo de cada página (la lista de trabajo del §3, rotulada «referencia»), las
 * fechas con su rol (sin decidir cuál vale), las coincidencias con lo que se sabe del expediente (sí, no, no se sabe), el
 * corte en documentos, qué páginas se vuelven a abrir, el resumen de indicios propuesto, el punto 15 del resumen con su
 * control, el grupo G de «Revisar a ojo», y de punta a punta sobre expedientes inventados (generar_expedientes.js con
 * --por-pagina y --documentos). Que el diagnóstico no cambió de reglas.
 *
 * Uso: node pruebas/prueba_documentos.js    Termina con 0 si todo está bien y con 1 si algo falla (lo nombra).
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const Docs = require('../pierri_documentos.js');
const D = require('../pierri_disco.js');
const T = require('../pierri_tomos.js');

let bien = 0;
const mal = [];
function controlar(ok, que, detalle) { if (ok) bien++; else { mal.push(que + (detalle ? ' — ' + detalle : '')); console.log('MAL  ' + que + (detalle ? ' — ' + detalle : '')); } }
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tipo = t => Docs.clasificarPagina(t).tipo;
const fechas = (t, k) => Docs.fechasEnTexto(t, k).map(f => [f.fecha, f.precision[0], f.rol]);

// ── 1. El tipo de cada página ──
const CASOS_TIPO = [
  ['BOLETO DE COMPRAVENTA. En la localidad de Villa Ejemplo, a los 5 días del mes de marzo de 1998, entre JUAN PRUEBA, en adelante el vendedor', 'BOLETO_COMPRAVENTA'],
  ['CESION DE DERECHOS POSESORIOS. El cedente cede y transfiere al cesionario', 'CESION_POSESORIA'],
  ['Cesión de derechos y acciones hereditarios que realiza ANA EJEMPLO', 'DOC_SUCESORIO'],
  ['DECLARATORIA DE HEREDEROS. Auto número inventado', 'DOC_SUCESORIO'],
  ['ESCRITURA NUMERO CIENTO DOS. Primer testimonio de prueba', 'TITULO_ANTECEDENTE'],
  ['ACTA DE CONSTATACIÓN. En la localidad de San Prueba me constituí en el inmueble', 'ACTA_CONSTATACION'],
  ['MUNICIPALIDAD DE PRUEBA — TASA POR SERVICIOS A LA PROPIEDAD — Contribuyente: ANA EJEMPLO', 'BOLETA_TRIBUTO'],
  ['BOLETA DE PAGO — Vencimiento: 10/03/1999 — IMPUESTO INMOBILIARIO PROVINCIAL', 'BOLETA_TRIBUTO'],
  ['FACTURA B — COOPERATIVA DE SERVICIOS PÚBLICOS DE PRUEBA — Energía eléctrica — Titular del suministro', 'SERVICIO'],
  ['RECIBO N° 12 — Fecha: 05/05/2001. Recibí de ANA EJEMPLO la suma de pesos 300', 'RECIBO'],
  ['CERTIFICADO DE DOMICILIO — Policía de la Provincia — Se certifica que', 'DNI_DOMICILIO'],
  ['CERTIFICADO MÉDICO de prueba: el paciente presenta', 'DOC_SENSIBLE'],
  ['Expte. N° 0535-123456/2020 — DECLARACIÓN JURADA DE POSESIÓN (Ley 9150). El que suscribe declara', 'DDJJ_POSESION'],
  ['Expte. N° 0535-123456/2020 — PLANO DE MENSURA — Foja 3. El agrimensor actuante', 'PLANO_CROQUIS'],
  ['Expte. N° 0535-123456/2020 — INFORME DE CATASTRO — Foja 4.', 'INFORME_CATASTRO'],
  ['Expte. N° 0535-123456/2020 — INFORME DE DOMINIO — Foja 5. Se adjunta el informe', 'INFORME_CATASTRO'],
  ['GOBIERNO DE LA PROVINCIA DE CÓRDOBA — CARÁTULA — Expediente N° 0535-123456/2020 — Fecha de ingreso: 01/02/2008', 'TRAMITE_INTERNO'],
  // Una mención no es el documento: «se acompaña copia del boleto» en un oficio es un oficio.
  ['Expte. N° 0535-123456/2020 — OFICIO — Foja 6. Se acompaña copia del boleto de compraventa sin certificación de firmas.', 'TRAMITE_INTERNO'],
  ['Se acompaña copia del boleto de compraventa y de la boleta del impuesto que obran en autos.', 'NO_IDENTIFICADO'],
  ['NOTA — Al Señor Director de la Unidad Ejecutora. De mi mayor consideración', 'NO_IDENTIFICADO'],
  // El OCR sin tildes, en mayúsculas o minúsculas.
  ['boleto de compra-venta celebrado entre las partes, el vendedor y el comprador', 'BOLETO_COMPRAVENTA'],
  ['CEDULA DE NOTIFICACION — Señor: JUAN PRUEBA', 'REQUERIMIENTO'],
];
for (const [t, k] of CASOS_TIPO) controlar(tipo(t) === k, `tipo de «${t.slice(0, 50)}…»`, `${tipo(t)}, tendría que ser ${k}`);
controlar(Docs.TIPOS.some(t => t.k === 'NO_IDENTIFICADO' && t.nombre === 'No se sabe') && Docs.TIPOS.some(t => t.k === 'SIN_TEXTO' && t.nombre === 'Página sin texto útil'), 'la lista trae «No se sabe» y «Página sin texto útil»');
controlar(Docs.TIPOS.filter(t => t.agregado).map(t => t.k).join() === 'RECIBO', 'el único tipo que no está en el §3 es RECIBO, rotulado como agregado');

// ── 2. Las fechas, con su rol ──
const CASOS_FECHA = [
  ['Vencimiento: 10/03/1999', [['1999-03-10', 'D', 'VENCIMIENTO']]],
  ['Vto. 05/04/98', [['1998-04-05', 'D', 'VENCIMIENTO']]],
  ['Período facturado: desde 01/02/2001 hasta 31/03/2001', [['2001-02-01', 'D', 'PERIODO'], ['2001-03-31', 'D', 'PERIODO']]],
  ['Período fiscal 2003 — Cuota 3', [['2003-01-01', 'A', 'PERIODO']]],
  ['Cuota 03/1998 del inmueble', [['1998-03-01', 'M', 'PERIODO']]],
  ['Certifico que las firmas que anteceden fueron puestas en mi presencia el 10/04/1998.', [['1998-04-10', 'D', 'CERTIFICACION']]],
  ['el cedente declara poseer desde el año 1985.', [['1985-01-01', 'A', 'DECLARADA_EN_DOC']]],
  ['declara bajo juramento que posee el inmueble desde el 15/06/1990, y que lo habita', [['1990-06-15', 'D', 'DECLARADA_EN_DOC']]],
  ['Fecha: 05/05/2001. Recibí de ANA EJEMPLO', [['2001-05-01', 'X', 'X']].slice(0, 0).concat([['2001-05-05', 'D', 'EMISION']])],
  ['Villa Ejemplo, 12 de agosto de 2003.', [['2003-08-12', 'D', 'EMISION']]],
  ['Expedido el 01/09/2004, a pedido del interesado', [['2004-09-01', 'D', 'EMISION']]],
  ['Importe pagado el 03/03/2002 en la caja', [['2002-03-03', 'D', 'PAGO']]],
  ['sello 5 MAR 2004 de la oficina', [['2004-03-05', 'D', 'SIN_ROL']]],
  ['fue en abril de 2001 el mes', [['2001-04-01', 'M', 'SIN_ROL']]],
];
for (const [t, esperado] of CASOS_FECHA) { const x = fechas(t); controlar(igual(x, esperado), `fechas de «${t}»`, JSON.stringify(x)); }
// En letras, como las escrituras y las cesiones: el acto, con el tipo del documento.
controlar(igual(fechas('En la ciudad de San Prueba, a los cinco días del mes de marzo del año mil novecientos noventa y ocho, el cedente', 'CESION_POSESORIA'), [['1998-03-05', 'D', 'ACTO']]), 'fecha en letras en una cesión: del acto');
controlar(igual(fechas('a los veintiún días del mes de diciembre de dos mil tres, entre', 'BOLETO_COMPRAVENTA').map(x => x[0]), ['2003-12-21'])
  || igual(fechas('a los veintiuno días del mes de diciembre de dos mil tres, entre', 'BOLETO_COMPRAVENTA').map(x => x[0]), ['2003-12-21']), 'día y año en letras');
controlar(igual(fechas('a los 22 días del mes de abril de 1991, entre', 'BOLETO_COMPRAVENTA'), [['1991-04-22', 'D', 'ACTO']]), 'a los 22 días del mes de abril de 1991: del acto en un boleto');
controlar(igual(fechas('a los 22 días del mes de abril de 1991, entre', 'NO_IDENTIFICADO'), [['1991-04-22', 'D', 'EMISION']]), 'lo mismo fuera de un boleto: del documento');
// El OCR sucio: O por 0, l por 1, rn por m, sin tildes.
controlar(igual(fechas('Periodo facturado: desde Ol/O9/l993 hasta 28/1O/1993').map(x => x[0]), ['1993-09-01', '1993-10-28']), 'OCR sucio: Ol/O9/l993');
controlar(igual(fechas('Villa Ejemplo, 5 de rnarzo de 1998').map(x => x[0]), ['1998-03-05']), 'OCR sucio: rnarzo');
controlar(igual(fechas('VENCIMIENTO: 1O/O3/1999').map(x => [x[0], x[2]]), [['1999-03-10', 'VENCIMIENTO']]), 'OCR sucio en mayúsculas');
// No son fechas: una cuenta, un DNI, una ley, un expediente, un número de nota, una fecha imposible o futura.
for (const t of ['cuenta 11-01-1234567/8', 'D.N.I. 12.345.678', 'Ley 24.374 y Ley 9150', 'Expte. 0535-123456/2020', 'N° 12 de la nota', '31/02/2001', '05/05/2999', 'Ley 8932 art. 1'])
  controlar(!fechas(t).length, `«${t}» no es una fecha`, JSON.stringify(fechas(t)));
// La fecha de nacimiento no se guarda: es un dato de la persona, no del documento.
controlar(!fechas('Fecha de nacimiento: 01/01/1970').length && !fechas('nacido el 02/02/1960 en San Prueba').length, 'la fecha de nacimiento no se devuelve');
controlar(Docs.numeroEnLetras('MIL NOVECIENTOS NOVENTA Y OCHO') === 1998 && Docs.numeroEnLetras('DOS MIL TRES') === 2003 && Docs.numeroEnLetras('TREINTA Y UNO') === 31 && Docs.numeroEnLetras('MIL NOVECIENTOS') === 1900, 'números en letras');

// ── 3. Coincidencias con lo que se sabe del expediente ──
const conocido = Docs.conocidoDe([{ nombre: 'ANA EJEMPLO', dni: '23456789', cuenta: '110112345678', calle: 'calle Falsa', numero: 123 }, { nombre: 'Juan Prueba', matriculas: ['654321'] }]);
let co = Docs.coincidencias('Recibí de EJEMPLO, Ana, D.N.I. 23.456.789, la suma', conocido);
controlar(co.p === 's', 'la persona, por el documento con puntos', JSON.stringify(co));
co = Docs.coincidencias('Contribuyente: ANA EJEMPLO — Cuenta N° 11-01-1234567/8 — Inmueble: calle Falsa 123', conocido);
controlar(co.p === 's' && co.c === 's' && co.d === 's', 'la persona por el nombre, la cuenta con separadores y la dirección', JSON.stringify(co));
co = Docs.coincidencias('entre PEDRO OTRO, D.N.I. 30.111.222, y MARIO DISTINTO, D.N.I. 31.222.333 — cuenta 11-01-9999999/9 — matrícula 111.222', conocido);
controlar(co.p === 'n' && co.c === 'n' && co.m === 'n' && co.d === '?', 'otra persona, otra cuenta y otra matrícula: no (la dirección, no se sabe)', JSON.stringify(co));
co = Docs.coincidencias('Matrícula N° 654.321 del Registro', conocido);
controlar(co.m === 's', 'la matrícula, con punto', JSON.stringify(co));
co = Docs.coincidencias('Recibí de ANA EJEMPLO la suma', null);
controlar(igual(co, { p: '?', c: '?', m: '?', d: '?' }), 'sin nada conocido, todo «no se sabe»');

// ── 4. Cortar un expediente en documentos ──
// Las páginas como las deja el diagnóstico (paginasDe): calidad 2 con texto útil, 1 con poco texto, 0 sin texto.
const pag = (calidad, extra) => Object.assign({ calidad, clase: calidad ? 'IMAGEN_OCR' : 'IMAGEN', enBlanco: false, sinPerfil: false, error: false, primera: true, imagenes: 1 }, extra || {});
const relleno = ' Se agrega a las presentes actuaciones la documentación acompañada por el interesado. Pase a la Unidad Ejecutora para su conocimiento y prosecución del trámite. Cumplido, vuelva a la oficina de origen.';
const EXP = '0535-190000/2004';
const RES1 = `RESOLUCIÓN N° 1234 CÓRDOBA, 5 MAR 2012 VISTO: El expediente N° ${EXP} en el que se tramita la inscripción de la posesión que la Sra. ANA EJEMPLO, D.N.I. 23.456.789, dice detentar. Y CONSIDERANDO: Que se agregó la declaración jurada.${relleno}`;
const RES2 = `Por ello, EL DIRECTOR DE LA UNIDAD EJECUTORA RESUELVE: ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores a favor de la Sra. ANA EJEMPLO, D.N.I. 23.456.789. ARTÍCULO 2°.- PROTOCOLÍCESE, notifíquese y archívese.${relleno}`;
const textos = [
  `GOBIERNO DE LA PROVINCIA DE CÓRDOBA — CARÁTULA — Expediente N° ${EXP} — Fecha de ingreso: 01/02/2004 — Iniciador: ANA EJEMPLO.${relleno}`,
  `Expte. N° ${EXP} — DECLARACIÓN JURADA DE POSESIÓN (Ley 9150). La que suscribe, ANA EJEMPLO, D.N.I. 23.456.789, declara bajo juramento que posee el inmueble de calle Falsa N° 123 desde el año 1990.${relleno}`,
  '',   // dorso en blanco: no corta la declaración
  `y que lo habita con su grupo familiar. Testigos: dos vecinos que manifiestan conocer la posesión. Lugar y fecha: Villa Ejemplo, 05/06/2004.${relleno}`,
  `BOLETO DE COMPRAVENTA. En la localidad de Villa Ejemplo, a los 5 días del mes de marzo de 1995, entre PEDRO OTRO, D.N.I. 30.111.222, en adelante el vendedor, y ANA EJEMPLO, D.N.I. 23.456.789, en adelante el comprador.${relleno}`,
  'BOLETA DE PAGO — IMPUESTO INMOBILIARIO — Contribuyente: ANA EJEMPLO — Período fiscal 1999 — Vto. 10/03/1999',   // corta: calidad 1
  '',   // una foja sin OCR: sin texto útil
  'l i . I \' , ; l. I, ii',   // OCR basura: calidad 1, no dice qué es
  `Expte. N° ${EXP} — OFICIO — Foja 9. Se acompaña copia del boleto de compraventa sin certificación de firmas.${relleno}`,
  RES1, RES2,
];
const paginas = [pag(2), pag(2), pag(0, { enBlanco: true, imagenes: 1 }), pag(2), pag(2), pag(1), pag(0), pag(1), pag(2), pag(2), pag(2)];
const leido = Docs.leerDocumentos({ textos: textos.slice(), paginas, expediente: EXP, conocido: Docs.conocidoDe([{ nombre: 'ANA EJEMPLO', dni: '23456789', calle: 'calle Falsa', numero: 123 }]) }, { T });
const corto = leido.docs.map(x => [x.t, x.d, x.h]);
controlar(igual(corto, [['TRAMITE_INTERNO', 0, 0], ['DDJJ_POSESION', 1, 3], ['BOLETO_COMPRAVENTA', 4, 4], ['BOLETA_TRIBUTO', 5, 5], ['SIN_TEXTO', 6, 7], ['TRAMITE_INTERNO', 8, 8], ['RESOLUCION', 9, 10]]),
  'el expediente en documentos: la declaración sigue después del dorso en blanco, la boleta corta es un documento, la basura y la foja sin OCR van juntas como sin texto útil, la resolución sale del modo expediente', JSON.stringify(corto));
const ddjj = leido.docs.find(x => x.t === 'DDJJ_POSESION'), boleto = leido.docs.find(x => x.t === 'BOLETO_COMPRAVENTA'), boleta = leido.docs.find(x => x.t === 'BOLETA_TRIBUTO');
controlar(ddjj && igual(ddjj.f, [['1990-01-01', 'A', 'DECLARADA_EN_DOC'], ['2004-06-05', 'D', 'EMISION']]) && ddjj.p === 's' && ddjj.i.d === 's', 'la declaración: la fecha que declara, la del documento, y menciona a la persona y la dirección', JSON.stringify(ddjj));
controlar(boleto && igual(boleto.f, [['1995-03-05', 'D', 'ACTO']]) && boleto.p === 's', 'el boleto: la fecha del acto y la persona', JSON.stringify(boleto));
controlar(boleta && igual(boleta.f.map(x => x[2]).sort(), ['PERIODO', 'VENCIMIENTO']), 'la boleta corta: período y vencimiento', JSON.stringify(boleta));
controlar(leido.sin_texto === 2 && leido.en_blanco === 1 && leido.docs.find(x => x.t === 'SIN_TEXTO').n === 2, 'cuántas páginas sin texto útil y en blanco', JSON.stringify({ s: leido.sin_texto, b: leido.en_blanco }));
// Del texto no queda nada: ningún campo con más de 40 caracteres, ni un nombre.
const largos = JSON.stringify(leido).match(/"[^"]{41,}"/g);
controlar(!largos && !/EJEMPLO|PRUEBA|OTRO|Falsa/i.test(JSON.stringify(leido)), 'el registro no lleva texto de las páginas ni nombres', largos ? largos[0].slice(0, 60) : '');

// La cédula que transcribe una resolución es «Requerimiento, emplazamiento o cédula», no «Resolución», también con el OCR
// sucio; la original sigue siendo la resolución, y lo que dice «notifíquese» no la vuelve cédula.
const CED1 = `CEDULA DE NOTlFlCACI0N Sr. PEDRO PRUEBA Domicilio: calle Falsa 123. Se notlfica a Ud. que en el Expediente N° ${EXP} se ha dictado la siguiente Resolucion: RESOLUCION N° 1234 VlSTO: El expediente N° ${EXP}.${relleno}`;
const CED2 = `RESUELVE: ARTICULO 1°.- SUSPENDASE el tramite del Expediente N° ${EXP}. ARTICULO 2°.- PROTOCOLICESE. Queda Ud. debidamente notificado. Recibi copia. Oficial Notificador.${relleno}`;
const conCed = Docs.leerDocumentos({ textos: [textos[0], CED1, CED2, RES1, RES2], paginas: [pag(2), pag(2), pag(2), pag(2), pag(2)], expediente: EXP }, { T });
controlar(igual(conCed.docs.map(x => [x.t, x.d, x.h]), [['TRAMITE_INTERNO', 0, 0], ['REQUERIMIENTO', 1, 2], ['RESOLUCION', 3, 4]]),
  'la cédula que transcribe (de suspensión) es una cédula, y la original, la resolución', JSON.stringify(conCed.docs.map(x => [x.t, x.d, x.h])));
const soloCed = Docs.leerDocumentos({ textos: [textos[0], CED1, CED2], paginas: [pag(2), pag(2), pag(2)], expediente: EXP }, { T });
controlar(igual(soloCed.docs.map(x => x.t), ['TRAMITE_INTERNO', 'REQUERIMIENTO']), 'solo la cédula: una cédula, no una resolución', JSON.stringify(soloCed.docs.map(x => x.t)));
// Las reglas nuevas de la página suelta: solo con lo que dice el tipo sin dudas; lo dudoso sigue «No se sabe».
for (const [t, esp, que] of [
  [`Por la presente se le notifica lo dispuesto en autos.${relleno}`, 'REQUERIMIENTO', 'se le notifica'],
  [`Hagole saber que debe comparecer.${relleno}`, 'REQUERIMIENTO', 'hágole saber, sin tildes'],
  [`En el dia de la fecha queda Ud. notlficado de lo resuelto. Oficial Notificador`, 'REQUERIMIENTO', 'queda notificado, con el OCR sucio'],
  ['Cordoba, 3 de marzo de 2015. Remitase a la Direccion de Catastro a sus efectos.', 'TRAMITE_INTERNO', 'remítase'],
  ['Atento lo informado, pasen las presentes actuaciones a la Asesoria Letrada.', 'TRAMITE_INTERNO', 'pasen a la Asesoría'],
  ['Tomese conocimiento y gírese.', 'TRAMITE_INTERNO', 'tómese conocimiento'],
  ['Notifiquese al interesado.', 'NO_IDENTIFICADO', 'solo «notifíquese»: no se sabe'],
  ['El interesado manifiesta que se encuentra en el inmueble desde hace muchos años.', 'NO_IDENTIFICADO', 'sin marca: no se sabe'],
]) controlar(tipo(t) === esp, `página suelta: ${que} → ${Docs.nombreTipo(esp)}`, tipo(t));

// El emplazamiento bajo apercibimiento de archivo (la marca EMPLAZA del corte) es «Requerimiento, emplazamiento o cédula»,
// también si pide completar la declaración jurada (antes salía «Declaración jurada de posesión») o empieza «Providencia»; la
// cédula sin título que empieza «Se hace saber a Ud.», también. Un emplazamiento y después una presentación: dos documentos.
const PROV = `PROVIDENCIA. Expte. N° ${EXP}. Advirtiendo el proveyente que no se acredito la antiguedad de la posesion, previo a proseguir el tramite se EMPLAZA al rogante para que `
  + `en el termino de 20 dias acompañe documentacion y complete la Declaracion Jurada de posesion, bajo apercibimlento de archivo de las actuaciones. Notifiquese.${relleno}`;
const PRES = `Sr. Jefe de Area: la que suscribe, ANA EJEMPLO, en el expediente ${EXP}, acompaña la documentacion requerida y el recibo de la luz. Saluda atentamente.${relleno}`;
const conEmp = Docs.leerDocumentos({ textos: [textos[0], PROV, PRES], paginas: [pag(2), pag(2), pag(2)], expediente: EXP }, { T });
const cE = conEmp.docs.map(x => [x.t, x.d, x.h]);
controlar(cE.length === 3 && igual(cE[1], ['REQUERIMIENTO', 1, 1]) && cE[2][1] === 2 && cE[2][0] !== 'REQUERIMIENTO',
  'el emplazamiento (que nombra la declaración jurada y empieza «Providencia») es un requerimiento; la presentación que sigue, otro documento', JSON.stringify(conEmp.docs.map(x => [x.t, x.d, x.h])));
controlar(T.MARCAS.EMPLAZA === 128 && T.marcasPagina(PROV) & T.MARCAS.EMPLAZA && !(T.marcasPagina(PRES) & T.MARCAS.EMPLAZA), 'la marca EMPLAZA de la página');
controlar(tipo(`Se hace saber a Ud. lo dispuesto en el expediente de referencia.${relleno}`) === 'REQUERIMIENTO', 'página suelta: «Se hace saber a Ud.» → Requerimiento, emplazamiento o cédula');

// ── 5. Qué páginas se vuelven a abrir ──
let plan = Docs.planLectura({ carpeta: false }, paginas);
controlar(igual(plan.archivos, [{ k: 0, desde: 0, locales: [0, 1, 3, 4, 5, 7, 8, 9, 10] }]) && !plan.todos, 'un PDF suelto: solo las páginas con algo de texto (no el dorso en blanco ni la foja sin OCR)', JSON.stringify(plan));
const caras = [pag(2), pag(0, { enBlanco: true }), pag(2), pag(0), pag(1), pag(0, { enBlanco: true })];
plan = Docs.planLectura({ carpeta: true, archivos: 6 }, caras);
controlar(igual(plan.archivos.map(a => a.k), [0, 2, 4]) && !plan.todos, 'una carpeta de caras: solo los archivos con texto (ningún dorso en blanco, ninguna cara sin OCR)', JSON.stringify(plan.archivos));
plan = Docs.planLectura({ carpeta: true, archivos: 6, archivos_mal: { danado: 1 } }, caras);
controlar(plan.todos && plan.archivos === null, 'con una cara dañada no se sabe qué archivo es cada página: se abren todos');
plan = Docs.planLectura({ carpeta: true, archivos: 6 }, caras.map(p => Object.assign({}, p, { primera: false })));
controlar(plan.todos, 'con reglas viejas (sin la primera página de cada archivo), se abren todos');
plan = Docs.planLectura({ carpeta: true, archivos: 2 }, [pag(0), pag(0, { enBlanco: true })]);
controlar(!plan.necesarias.length && !plan.archivos.length, 'sin ninguna página con texto no se abre nada');

// ── 6. Al día: las reglas de esta pasada y lo que miró el diagnóstico ──
const regDiag = { v: D.VERSION_REGLAS, ruta: 'EXPEDIENTES/x', huella: 'abc', paginas: 11, firma: '11:x' };
const regDocs = { v: Docs.VERSION_DOCS, base: Docs.baseDe(regDiag), estado: 'ok' };
controlar(Docs.yaLeido(regDocs, regDiag), 'al día con las mismas reglas y lo mismo mirado');
controlar(!Docs.yaLeido(regDocs, Object.assign({}, regDiag, { huella: 'otra' })) && !Docs.yaLeido(Object.assign({}, regDocs, { v: 'docs-0' }), regDiag)
  && !Docs.yaLeido(Object.assign({}, regDocs, { estado: 'falla' }), regDiag) && !Docs.yaLeido(Object.assign({}, regDocs, { estado: 'lectura' }), regDiag),
  'se vuelve a leer si el diagnóstico miró otra cosa, si cambian estas reglas o si falló');
controlar(D.VERSION_REGLAS === 'disco-8', 'el diagnóstico sigue con sus reglas (disco-8): esta pasada no obliga a volver a mirar el disco');
// docs-2 (la cédula que transcribe y los pases): lo leído con docs-1 sigue al día si no tiene ninguna página que pueda
// cambiar («No se sabe», «Carátula, pase…», «Resolución», «Resolución de trámite»); si el diagnóstico volvió a mirar el
// expediente (disco-6, otra base), se vuelve a leer.
const d1 = docs => ({ v: 'docs-1', base: Docs.baseDe(regDiag), estado: 'ok', docs });
controlar(Docs.VERSION_DOCS === 'docs-3' && Docs.yaLeido(d1([{ t: 'BOLETO_COMPRAVENTA' }, { t: 'SIN_TEXTO' }, { t: 'DDJJ_POSESION' }]), regDiag)
  && ['NO_IDENTIFICADO', 'TRAMITE_INTERNO', 'RESOLUCION', 'RESOLUCION_TRAMITE'].every(t => !Docs.yaLeido(d1([{ t: 'BOLETO_COMPRAVENTA' }, { t }]), regDiag))
  && !Docs.yaLeido({ v: 'docs-1', base: Docs.baseDe(Object.assign({}, regDiag, { v: 'disco-5' })), estado: 'ok', docs: [] }, regDiag),
  'docs-1 sigue al día solo sin páginas que puedan cambiar y sobre lo mismo mirado; lo demás se vuelve a leer');
// docs-3 (el emplazamiento y «Se hace saber a Ud.»): lo de docs-2 sigue al día sobre lo mismo mirado; si el diagnóstico
// vuelve a mirar el expediente (disco-7: el que puede quedar emplazado), cambia la base y se vuelve a leer.
const d2 = docs => ({ v: 'docs-2', base: Docs.baseDe(regDiag), estado: 'ok', docs });
controlar(Docs.yaLeido(d2([{ t: 'DDJJ_POSESION', c: 'm' }, { t: 'NO_IDENTIFICADO' }]), regDiag)
  && !Docs.yaLeido({ v: 'docs-2', base: Docs.baseDe(Object.assign({}, regDiag, { v: 'disco-6' })), estado: 'ok', docs: [] }, regDiag),
  'docs-2 sigue al día sobre lo mismo mirado; con el diagnóstico vuelto a mirar, se vuelve a leer');

// ── 7. El resumen de indicios de un expediente (propuesto) ──
const ind = Docs.indiciosDe(leido.docs, { limite: '2006-01-01', posee: '2001-01-01', poseeDe: 'la estimación' });
controlar(ind.masAntiguo && ind.masAntiguo.tipo === 'BOLETO_COMPRAVENTA' && ind.masAntiguo.fecha === '1995-03-05' && ind.masAntiguo.antesDelCorte && ind.masAntiguo.vinculo,
  'el documento con la fecha más antigua: el boleto (la boleta es posterior; la declaración no entra: es del trámite)', JSON.stringify(ind.masAntiguo));
controlar(ind.antesDelCorte === 2 && ind.antesConVinculo === 2 && ind.conFecha === 2, 'cuántos antes del corte, y con la persona o el inmueble', JSON.stringify(ind));
controlar(ind.hueco && ind.hueco.desde === 1995 && ind.hueco.hasta === 1999 && ind.hueco.anios === 4, 'el mayor hueco, sin umbral', JSON.stringify(ind.hueco));
controlar(ind.ddjj && ind.ddjj.fecha === '1990-01-01' && igual(ind.contrastes.map(c => [c.con, c.anios]), [['ddjj', -5], ['la estimación', 6]]), 'la diferencia con la declaración jurada y con la estimación, en años', JSON.stringify(ind.contrastes));
controlar(ind.sinTexto === 2, 'las páginas sin texto útil del expediente');
// Una fecha que el documento declara («poseía desde…») no es la fecha del documento (§6.3).
const soloDeclara = Docs.indiciosDe([{ t: 'CESION_POSESORIA', d: 0, h: 0, f: [['1980-01-01', 'A', 'DECLARADA_EN_DOC'], ['2004-05-05', 'D', 'ACTO']], p: 's', i: {} }], { limite: '2006-01-01' });
controlar(soloDeclara.masAntiguo.fecha === '2004-05-05', 'la fecha que declara una cesión no cuenta como la del documento');

// ── 8. El punto 15 del resumen: solo cifras, y pasa el control ──
const regsResumen = [Object.assign({ v: Docs.VERSION_DOCS, ruta: 'EXPEDIENTES/0535-190000-2004', expediente: EXP, estado: 'ok', ms: { total: 80 }, leidas: 9 }, leido),
  Object.assign({ v: Docs.VERSION_DOCS, ruta: 'EXPEDIENTES/0535-190001-2008', expediente: '0535-190001/2008', estado: 'ok', ms: { total: 120 }, leidas: 3 }, { docs: [{ t: 'SIN_TEXTO', d: 0, h: 9, n: 10 }], sin_texto: 10 }),
  { v: Docs.VERSION_DOCS, ruta: 'EXPEDIENTES/0535-190002-2008', expediente: '0535-190002/2008', estado: 'lento', ms: { total: 70000 } }];
const lineas = Docs.lineasResumen(regsResumen, { limite: '2006-01-01', mirados: 3, totalExpedientes: 35007, posee: new Map([[EXP, '2001-01-01']]), precios: D.PRECIOS, tokens: D.TOKENS });
const texto15 = '15. Documentos leídos por texto\n' + lineas.join('\n');
const ctrl = D.controlResumen(texto15);
controlar(ctrl.ok, 'el punto 15 pasa el control del resumen', ctrl.problemas.join(' · '));
controlar(/Expedientes leídos por texto: 2 de 3 mirados · no se pudieron leer: 1/.test(texto15) && /fechado antes del corte del criterio configurado \(año 2006\): 1/.test(texto15)
  && /Boleto de compraventa 1/.test(texto15) && /de 1990 a 1999: 1/.test(texto15) && /Páginas sin texto útil .*: 12 en 2 expedientes/.test(texto15) && /costaría/.test(texto15),
  'el punto 15 dice lo que tiene que decir', texto15.slice(0, 400));
controlar(!/0535|EJEMPLO|190000|\d{1,2}\/\d{1,2}/.test(texto15), 'el punto 15 no lleva expedientes, nombres ni fechas con día y mes');
// Con el resumen entero del diagnóstico, también pasa.
const regsDiag = [{ v: D.VERSION_REGLAS, ruta: 'EXPEDIENTES/0535-190000-2004', nombre: '0535-190000-2004', estado: 'ok', expediente: EXP, paginas: 11, carpeta: true, archivos: 11, ms: { total: 100 } }];
const resumen = D.resumenDiagnostico(regsDiag, { modo: 'todo', totalExpedientes: 1, documentos: regsResumen.slice(0, 1), Docs, limite: '2006-01-01' });
controlar(/\n15\. Documentos leídos por texto/.test(resumen) && D.controlResumen(resumen).ok, 'el resumen del diagnóstico suma el punto 15 y pasa el control', D.controlResumen(resumen).problemas.join(' · '));
controlar(!/\n15\. /.test(D.resumenDiagnostico(regsDiag, { modo: 'todo', totalExpedientes: 1 })), 'sin documentos leídos, el resumen es el de siempre (sin el punto 15)');

// ── 9. «Revisar a ojo»: el grupo G ──
const docsDe = (ruta, exp, k) => ({ v: Docs.VERSION_DOCS, ruta, expediente: exp, estado: 'ok', docs: [
  { t: 'TRAMITE_INTERNO', d: 0, h: 0, f: [['2004-02-01', 'D', 'EMISION']] },
  { t: 'BOLETA_TRIBUTO', d: 2 + (k % 3), h: 2 + (k % 3), f: [['1999-03-10', 'D', 'VENCIMIENTO']], p: 's', i: {} },
  { t: 'RECIBO', d: 6, h: 6, f: [['2001-05-05', 'D', 'EMISION']], p: 's', i: {} },
  { t: 'SIN_TEXTO', d: 7, h: 9, n: 3 }] });
const regs9 = [], docs9 = [];
for (let k = 0; k < 30; k++) {
  const e = `0535-${190100 + k}/2008`, ruta = `EXPEDIENTES/0535-${190100 + k}-2008`;
  regs9.push({ v: D.VERSION_REGLAS, ruta, nombre: ruta.split('/').pop(), estado: 'ok', expediente: e, paginas: 10, carpeta: true, archivos: 10 });
  docs9.push(docsDe(ruta, e, k));
}
const m9 = D.muestraRevision(regs9, { documentos: docs9, Docs }, {});
const g9 = m9.casos.filter(c => c.g === 'G');
controlar(g9.length === D.CUPOS_REVISION.G && m9.grupos.find(x => x.g === 'G').elegibles === 30 && new Set(g9.map(c => c.expediente)).size === g9.length,
  'el grupo G: hasta su cupo, uno por expediente', `${g9.length} de ${m9.grupos.find(x => x.g === 'G').elegibles}`);
controlar(g9.every(c => ['BOLETA_TRIBUTO', 'RECIBO'].includes(c.doc.tipo) && c.id === `G|${c.expediente}|${c.desde}` && c.tema === 'documento' && c.tipo === 'pagina' && /^¿Es (una boleta de impuesto o tasa|un recibo), de \d\d\/\d\d\/\d{4} \((vencimiento|del documento)\)\?$/.test(c.pregunta)),
  'cada caso G: un documento que aporta el rogante, con fecha, y la pregunta por el tipo y la fecha', g9[0] && g9[0].pregunta);
const m9b = D.muestraRevision(regs9.slice().reverse(), { documentos: docs9.slice().reverse(), Docs }, {});
controlar(igual(m9b.casos.filter(c => c.g === 'G').map(c => c.id), g9.map(c => c.id)), 'la muestra G es la misma en cualquier orden');
const resp9 = { [g9[0].id]: { r: 'si' }, [g9[1].id]: { r: 'no' } };
const rec9 = D.recuentoRevision(D.muestraRevision(regs9, { documentos: docs9, Docs }, resp9), resp9).find(x => x.g === 'G');
controlar(rec9 && rec9.si === 1 && rec9.no === 1 && rec9.falta === D.CUPOS_REVISION.G - 2, 'el recuento del grupo G', JSON.stringify(rec9));
const lin14 = D.lineasRevision([rec9]).join('\n');
controlar(D.controlResumen('14. Revisión a ojo\n' + lin14).ok, 'la línea del grupo G pasa el control del punto 14', lin14);
controlar(!D.muestraRevision(regs9, {}, {}).casos.some(c => c.g === 'G'), 'sin documentos leídos, el grupo G no tiene casos');

// ── 10. De punta a punta, sobre expedientes inventados ──
(async () => {
  const { medir, UMBRALES } = require('./medir_documentos.js');
  const G8 = require('./generar_expedientes.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-prueba-docs-'));
  try {
    await G8.generar({ salida: dir, cantidad: 10, semilla: 5, porPagina: true, documentos: true });
    const log = console.log; console.log = () => {};
    let r;
    try { r = await medir(dir, {}); } finally { console.log = log; }
    const s = r.medidas.suma;
    controlar(s.docs > 0 && s.tipo / s.docs >= UMBRALES.tipo && s.fechaOk / s.fechas >= UMBRALES.fecha && s.rolOk / s.fechas >= UMBRALES.rol && s.personaOk / s.persona >= UMBRALES.persona,
      'de punta a punta sobre expedientes inventados: tipo, fechas, rol y persona como la verdad del manifiesto', JSON.stringify(s) + ' · ' + r.fallas.slice(0, 3).join(' | '));
    controlar(r.medidas.archivosAbiertos < r.medidas.archivosTotales * 0.7, 'vuelve a abrir solo una parte de los archivos', `${r.medidas.archivosAbiertos} de ${r.medidas.archivosTotales}`);
    const largos = r.docs.map(x => JSON.stringify(x)).join('').match(/"[^"]{41,}"/g) || [];
    controlar(!largos.filter(x => !/^"EXPEDIENTES\//.test(x)).length, 'ningún registro lleva texto de las páginas', largos[0]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(mal.length ? `\nFALLARON ${mal.length} de ${bien + mal.length}:\n  ` + mal.join('\n  ') : `Bien: ${bien} comprobaciones de la lectura de documentos por texto.`);
  process.exit(mal.length ? 1 : 0);
})().catch(e => { console.error('No se pudo probar: ' + (e && e.stack || e)); process.exit(1); });
