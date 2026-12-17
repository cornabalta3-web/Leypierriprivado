#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de la pestaña «Requisitos» de la ficha en el navegador
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_requisitos.js — prueba en Chromium, con el sitio que arma armar_web.js, un GitHub falso y la API de
 * Anthropic FALSA, la pestaña «Requisitos» de la ficha de Expedientes (solo el administrador, en la web). Todo inventado:
 * PDF de texto armados acá (ningún expediente, nombre ni número es de nadie), una planilla que los inventa y respuestas
 * inventadas de la IA. Nada sale de la computadora salvo el guardado cifrado en el GitHub falso.
 *
 * Qué controla:
 *   - sin el navegador: requisitosDe (a favor, a revisar con algo en contra o contradictorio, sin dato con nada o solo
 *     datos neutros) e indicioDeDocumento (qué requisito indicia cada tipo de documento y en qué sentido);
 *   - la ficha tiene tres pestañas, «Datos», «Requisitos» e «Índice», con su ícono; se cambian con el teclado y la última
 *     elegida queda para el próximo expediente;
 *   - los tres estados, y cada fuente con su rótulo y su página: el resultado (el de A, desde el 17/12/2026, la resolución
 *     leída en el disco de SIPO, con su página y el ojo; el de los demás, la estimación de la planilla), el
 *     emplazamiento sin respuesta (disco de SIPO), los documentos leídos por texto, lo leído con IA en el piloto (sin la
 *     lectura de Sonnet, que es para comparar), Catastro y el Padrón; «Ver la página» muestra esa página;
 *   - arriba, la fila de siete chips (uno por requisito, con su color y su nombre corto): tocar uno baja hasta ese
 *     requisito, deja el foco ahí y lo resalta un momento (con «menos movimiento», sin resaltado); con el teclado, y el
 *     foco visible; la aclaración; nunca «cumple», «acredita», «aplicable» ni «posesión acreditada»; la pestaña dice
 *     cuántos quedan a revisar;
 *   - las fuentes, cortas: el ícono y «pág. N» (o «Catastro», «Padrón», «Planilla»), la entera en el cartel y para el
 *     lector; Características en una línea, cada dato con su fuente corta y el ojo, y una vez «Sin juzgar si alcanzan»;
 *   - la lista: en cada fila los siete cuadraditos con el color de su estado, el ícono de cada requisito, el cartel que
 *     los dice en palabras y «N a revisar»; el estado de cada uno, igual al de la pestaña en todos los casos inventados (y
 *     la cuenta liviana de pierri_web.js igual a la de la ficha, para todos); el filtro «Requisitos» (con algo para
 *     revisar, sin datos), con «calculando…» mientras cuenta, en la dirección (req=) y al recargar;
 *   - el dominio de la resolución leída en el disco (disco-8), en lo estimado: en «Datos», la cuenta (la planilla no la
 *     trae), la matrícula con el titular registral y la afectación, con «disco de SIPO, resolución, pág. N»; en
 *     Requisitos, la afectación como dato neutro en «Características del inmueble» y arriba «Titular registral: …
 *     (matrícula …)»; el filtro «Afectación» (afe= en la dirección) y la columna del Excel; Consulta no ve nada de eso;
 *   - con el disco, A pasa de estimado a leído (la misma cifra en el Resumen, otra certeza: el resultado del disco); desde
 *     ahí las cifras del Resumen no cambian (tampoco con el filtro); Consulta no tiene la pestaña, ni los cuadraditos, ni el
 *     filtro, y ve el mismo resultado de A, con su fuente;
 *   - «Otro inmueble» (17/12/2026), cargado a mano según el informe de titularidad registral: en «Datos», el renglón con sus tres
 *     estados (sin dato, no tiene, tiene), la nota y la fuente fija; se guarda cifrado (por el expediente canónico: vale en lo
 *     leído, en la planilla y en el disco de SIPO) con quién y cuándo, y entra a la auditoría; alimenta «Otros inmuebles» y los
 *     cuadraditos con la misma cuenta, reemplazando al indicio del Padrón (tiene: a revisar, nunca rojo; no tiene: a favor);
 *     borrar vuelve a como estaba; el filtro (oi= en la dirección, inválidos ignorados), el Excel, que no cambia el Resumen;
 *     otra computadora, y Consulta en solo lectura;
 *   - claro y oscuro, 1360 y 390 px, sin correrse de costado, y sin errores de JavaScript.
 *
 * Uso (en la carpeta del sistema):  node pruebas/prueba_requisitos.js [--sitio <carpeta>] [--capturas <carpeta>] [--ver]
 * Necesita Playwright con su Chromium, instalado aparte (ver pruebas/prueba_panel_disco.js). Termina con 0 si pasan todos
 * los controles, con 1 si alguno falla, con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const XLSX = require('xlsx');
const { PDFDocument, StandardFonts } = require('pdf-lib');
const PP = require('../pierri_piloto.js');
const { githubFalso, ganchos, cargarPlaywright, listarLocal } = require('./prueba_panel_disco.js');

const R = path.resolve(__dirname, '..');
const USUARIO = 'admin', CLAVE = 'clave-de-prueba-1';
const MARCA = 'INSTRUCCIONES-INVENTADAS-DE-PRUEBA';
const PROHIBIDAS = /cumple|acredit|aplicable|posesi[oó]n acreditada/i;
const resultados = [];
function control(nombre, ok, detalle) {
  resultados.push({ nombre, ok: !!ok, detalle });
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${detalle ? ' — ' + detalle : ''}`);
  return !!ok;
}
function opciones() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) { const c = a[k].replace(/^--/, ''); if (['sitio', 'capturas'].includes(c)) o[c] = path.resolve(a[++k]); else o[c] = true; }
  return o;
}

// ───────────────────────────── Sin el navegador ─────────────────────────────
function sinNavegador() {
  const est = l => PP.requisitosDe(l).map(q => q.estado);
  const todos = est([]);
  const A = est([{ requisito: 'ANTIGUEDAD', sentido: 'a_favor' }, { requisito: 'CAUSA_LICITA', sentido: 'a_favor' }, { requisito: 'CAUSA_LICITA', sentido: 'en_contra' },
    { requisito: 'OTROS_INMUEBLES', sentido: 'en_contra' }, { requisito: 'CARACTERISTICAS_INMUEBLE', sentido: 'neutro' }, { requisito: 'INVENTADO', sentido: 'a_favor' }, { requisito: 'URBANO_EDIFICADO', sentido: 'quizas' }]);
  control('requisitosDe: los siete en orden; solo a favor → a favor; a favor y en contra → a revisar; solo en contra → a revisar; solo neutro → con datos; nada → sin dato; lo que no es de las listas no cuenta',
    todos.length === 7 && todos.every(e => e === 'sin_dato') && PP.requisitosDe([]).map(q => q.k).join() === PP.REQUISITOS.map(r => r.k).join()
    && A.join() === 'a_favor,a_revisar,sin_dato,sin_dato,sin_dato,a_revisar,con_datos', A.join());
  const v = (t, p, i) => PP.indicioDeDocumento({ t, p, i: i || {} }) || {};
  const casos = [
    [v('BOLETO_COMPRAVENTA', 's'), 'CAUSA_LICITA', 'a_favor'], [v('CESION_POSESORIA', '?'), 'CAUSA_LICITA', 'neutro'], [v('DOC_SUCESORIO', 'n'), 'CAUSA_LICITA', 'neutro'],
    [v('TITULO_ANTECEDENTE', 's'), 'CAUSA_LICITA', 'a_favor'], [v('SERVICIO', 's', { d: 's' }), 'CASA_HABITACION', 'a_favor'], [v('BOLETA_TRIBUTO', 's', { c: 'n' }), 'CASA_HABITACION', 'neutro'],
    [v('RECIBO', 's'), 'CASA_HABITACION', 'neutro'], [v('DNI_DOMICILIO', 's', { d: 's' }), 'CASA_HABITACION', 'a_favor'], [v('OPOSICION_MEDIACION', '?'), 'PUBLICA_PACIFICA_CONTINUA', 'en_contra'],
    [v('PLANO_CROQUIS', 's', { c: 's' }), 'CARACTERISTICAS_INMUEBLE', 'neutro'], [v('INFORME_CATASTRO', '?'), 'CARACTERISTICAS_INMUEBLE', 'neutro'],
  ];
  const sin = ['DDJJ_POSESION', 'RESOLUCION', 'REQUERIMIENTO', 'ACTA_CONSTATACION', 'DOC_SENSIBLE', 'NO_IDENTIFICADO', 'SIN_TEXTO', 'TRAMITE_INTERNO'].filter(t => PP.indicioDeDocumento({ t }));
  const mal = casos.filter(([x, r, s]) => x.requisito !== r || x.sentido !== s);
  control('indicioDeDocumento: boleto, cesión, sucesorio y título → causa lícita (a favor si menciona a quien inició el trámite); impuesto, servicio, recibo y domicilio → casa habitación (a favor si lo menciona a él y al inmueble); oposición → pública y pacífica, en contra; plano e informe de Catastro → características, neutro; las piezas del trámite, nada',
    !mal.length && !sin.length && Object.values(PP.REQUISITO_DE_TIPO).every(k => PP.REQUISITO[k]), JSON.stringify(mal.concat(sin)));
  control('los estados se dicen «A favor», «A revisar», «Con datos» y «Sin dato», sin «cumple»', JSON.stringify(PP.ESTADOS_REQUISITO) === '{"a_favor":"A favor","a_revisar":"A revisar","con_datos":"Con datos","sin_dato":"Sin dato"}' && !PROHIBIDAS.test(JSON.stringify(PP.ESTADOS_REQUISITO)));
}

// ───────────────────────────── Los expedientes inventados ─────────────────────────────
const REL = 'Atento a lo solicitado y a las constancias de autos, se incorpora a las presentes la documentacion que antecede. '
  + 'Remitase a la dependencia que corresponda para la continuidad del procedimiento administrativo en curso. ';
const foja = (E, k) => `Expte. N° ${E} - foja ${k} - ` + REL + REL;
const NOMBRE = 'ROSALIA PRUEBA INVENTADA', CALLE = 'Pasaje Imaginario', PUERTA = '742';
// El titular registral del inmueble de A (disco-8: el único nombre que guarda el diagnóstico), inventado.
const TITULAR = 'AURELIO SUPUESTO ROBLE';
const boleto = E => `BOLETO DE COMPRAVENTA. En la localidad de Villa Inventada, a los 12 dias del mes de mayo de 1997, entre PEDRO VENDEDOR FICTICIO, en adelante el vendedor, `
  + `y ${NOMBRE}, en adelante el comprador, se celebra el presente boleto de compraventa de los derechos posesorios sobre el inmueble ubicado en ${CALLE} N° ${PUERTA}. `
  + `El precio se fija en la suma de pesos 9000, que el vendedor declara haber percibido en este acto. Expte. ${E}.`;
const factura = () => `FACTURA B - COOPERATIVA DE SERVICIOS PUBLICOS DE PRUEBA LIMITADA - Energia electrica - Titular del suministro: ${NOMBRE} - `
  + `Domicilio del suministro: ${CALLE} ${PUERTA}, Villa Inventada - Periodo facturado: desde el 1 de marzo de 1998 hasta el 28 de abril de 1998 - `
  + 'Fecha de emision: 10 de mayo de 1998 - Consumo: 120 kWh - Total a pagar: $ 35,10.';
const plano = E => `PLANO DE MENSURA Y CROQUIS DEL INMUEBLE - Expte. ${E} - Superficie del terreno: 410 m2 - Superficie cubierta: 62 m2. Agrimensor de prueba. ` + REL;
// La resolución, como las de generar_expedientes.js: documento, matrícula y cuenta inventados (nueves: no son de nadie).
const visto = E => `RESOLUCION N° 4321 CORDOBA, 3 MAR 2015 VISTO: El expediente N° ${E} en el que se tramita la inscripcion de la posesion que la senora ${NOMBRE}, `
  + `D.N.I. 99.999.001, C.U.I.L. 27-99999001-4, dice detentar sobre el inmueble ubicado en ${CALLE} N° ${PUERTA}, Barrio Inventado, Localidad de Villa Inventada, `
  + `Pedania Inventada, Departamento Capital, inscripto en la Matricula 999001, Titular Registral: ${TITULAR}; empadronado en la cuenta 110199999001, que afecta en forma total. `
  + 'Y CONSIDERANDO: Que se agrego la declaracion jurada de posesion prevista por la Ley 9150, con la firma de dos testigos. Que se acompaño el plano de mensura '
  + 'y el informe de dominio. Que la antigüedad de la posesion declarada por la rogante es de 25 años al 18/07/2015.';
const inscribe = () => 'Que no se presentaron oposiciones dentro del plazo previsto. Por ello, EL DIRECTOR DE LA UNIDAD EJECUTORA RESUELVE: '
  + `ARTICULO 1°.- ORDENAR la inscripcion en el Registro Personal de Poseedores a favor de la senora ${NOMBRE}, D.N.I. 99.999.001, C.U.I.L. 27-99999001-4, `
  + 'respecto del inmueble inscripto en la Matricula 999001, cuenta 110199999001. ARTICULO 2°.- PROTOCOLICESE, notifiquese y archivese. Firmado: Director de la Unidad Ejecutora.';
const oposicion = E => `Sr. Jefe de Area: quien suscribe, vecino del inmueble del expediente ${E}, se presenta y FORMULA OPOSICION al tramite de inscripcion, `
  + 'por los motivos que expone. Saluda atentamente. ' + REL;
const cedula = E => `CEDULA DE NOTIFICACION - UNIDAD EJECUTORA DE SANEAMIENTO DE TITULOS - SEÑOR/RA: ${NOMBRE} - DOMICILIO: ${CALLE} ${PUERTA} - Se hace saber a Ud. `
  + `Que en el expediente caratulado: Nro. ${E} SOLICITA INSCRIPCION EN EL REGISTRO DE POSESION. Se ha dictado la siguiente resolucion: Cordoba, `
  + '30 de Abril de 2014. Advirtiendo el proveyente que no se acompaño la documentacion de la posesion, previo a proseguir el presente tramite se EMPLAZA '
  + 'al rogante para que en el termino de 20 dias corridos acompañe documentacion de la posesion declarada. Todo bajo apercibimiento de archivo de las '
  + 'actuaciones. Notifiquese. Fdo. Jefa de Area.';
// A: boleto, factura, plano y la resolución que ordena la inscripción (entra al piloto como «de control»).
// B: una oposición y, al final, el emplazamiento sin respuesta. C: nada que indicie en el disco. D y E: sin PDF (no están en el disco).
// C: además, Catastro (la parcela edificada) y el Padrón (su nombre figura, sin resolución). E: nada de nada.
const A = '0999-550001/2004', B = '0999-550002/2004', C = '0999-550003/2004', Dx = '0999-550004/2004', E5 = '0999-550005/2004';
const NOMBRE_C = 'TOMASA OTRA FICTICIA', CUENTA_C = '110199999003';
const EXPS = [
  [A, E => [foja(E, 1), boleto(E), factura(E), plano(E), visto(E), inscribe(E)]],
  [B, E => [foja(E, 1), oposicion(E), foja(E, 3), cedula(E)]],
  [C, E => [1, 2, 3].map(k => foja(E, k))],
];
const linea = (t, n) => { const out = []; let l = ''; for (const w of t.split(' ')) { if (l && (l + ' ' + w).length > n) { out.push(l); l = w; } else l = l ? l + ' ' + w : w; } if (l) out.push(l); return out; };
async function pdf(fojas) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const f = await doc.embedFont(StandardFonts.Helvetica);
  for (const t of fojas) {
    const p = doc.addPage([595.28, 841.89]);
    linea(t.replace(/[^\x20-\x7E -ÿ]/g, ' '), 95).forEach((l, i) => p.drawText(l, { x: 40, y: 790 - i * 12, size: 9, font: f }));
  }
  return Buffer.from(await doc.save());
}

async function main() {
  const o = opciones();
  sinNavegador();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: ver el comentario de arriba de pruebas/prueba_panel_disco.js.'); return 2; }
  const temporales = [];
  const tmp = n => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-req-' + n + '-')); temporales.push(d); return d; };
  const t0 = Date.now();
  try {
    const dirPdf = tmp('pdf');
    for (const [E, fn] of EXPS) fs.writeFileSync(path.join(dirPdf, `documento_${E.replace('/', '-')}_inventado.pdf`), await pdf(fn(E)));
    const locales = listarLocal(dirPdf, '', []);
    let sitio = o.sitio;
    if (!sitio) { sitio = path.join(tmp('sitio'), 'sitio'); execFileSync(process.execPath, [path.join(R, 'armar_web.js'), '--salida', sitio], { cwd: R, stdio: 'pipe' }); }
    const { owner: OWNER, repo: REPO } = JSON.parse((fs.readFileSync(path.join(sitio, 'index.html'), 'utf8').match(/window\.PIERRI_WEB_REPO = (\{[^<]*?\});/) || [])[1]);
    const BASE = `https://${OWNER}.github.io/${REPO}/`;
    const G = githubFalso(OWNER, REPO);
    // La planilla: A y B elegibles por la estimación (ingreso 2012, 25 años); C y E sin la antigüedad (sin fecha); D, ingreso 2024 y 1 año (no elegible).
    // A, B y D con resolución según la planilla (próximo paso «Conseguir el PDF»): A y B están en el disco, D no.
    const filas = [['NRO EXP SUAC', 'FECHA INGRESO', 'ANTIGUEDAD', 'ESTADO TRAMITE', 'INICIADOR', 'DOMICILIO PARCELA', 'CUENTA', 'NUMERO RESOLUCION']];
    filas.push([A, '01/03/2012', 25, 'EN TRAMITE', NOMBRE, `${CALLE} ${PUERTA}`, null, '9001'], [B, '01/03/2012', 25, 'EN TRAMITE', NOMBRE, `${CALLE} ${PUERTA}`, null, '9002'],
      [C, '01/03/2012', null, 'EN TRAMITE', NOMBRE_C, 'Calle Supuesta 10', CUENTA_C, null], [Dx, '01/03/2024', 1, 'EN TRAMITE', NOMBRE, `${CALLE} ${PUERTA}`, null, '9004'],
      [E5, '01/03/2012', null, 'EN TRAMITE', 'OTRO NOMBRE CUALQUIERA', null, null, null]);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'SIA');
    const rutaSia = path.join(tmp('xlsx'), 'planilla_inventada.xlsx');
    fs.writeFileSync(rutaSia, XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }));
    // El Padrón inventado: el nombre de C, inscripto (C no tiene resolución: puede ser un homónimo u otro inmueble).
    const padron = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(padron, XLSX.utils.aoa_to_sheet([['NROUNICO', 'DIARIO', 'ESTADO_PROCESO', 'NOMBREPERSONA', 'TIPO_PARTICIPACION'], ['900001', '123/2001', 'INSCRIPTA', NOMBRE_C, 'TITULAR']]), 'Padron');
    const rutaPadron = path.join(tmp('xlsx'), 'padron_inventado.xlsx');
    fs.writeFileSync(rutaPadron, XLSX.write(padron, { type: 'buffer', bookType: 'xlsx' }));
    console.log(`Prueba de la pestaña Requisitos: ${EXPS.length + 2} expedientes inventados · ${BASE}`);
    // Catastro, falso: la cuenta de C es una parcela edificada de 410 m² (62 construidos).
    const CAT = { pedidos: 0 };
    async function rutaCatastro(route) {
      CAT.pedidos++;
      const cql = new URL(route.request().url()).searchParams.get('CQL_FILTER') || '';
      const features = cql.includes(CUENTA_C) ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [-64.19, -31.42] },
        properties: { Nro_Cuenta: CUENTA_C, Nomenclatura: '1101010101001001000', departamento: 'CAPITAL', localidad: 'CORDOBA', Estado: 'EDIFICADO', Superficie_Tierra_Urbana: 410, Superficie_Mejoras: 62 } }] : [];
      return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ type: 'FeatureCollection', features }) });
    }

    // ── La API de Anthropic, falsa: la resolución de A, con indicios; Sonnet (solo para comparar), con uno que no se muestra ──
    const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-expose-headers': '*' };
    const API = { pedidos: 0 };
    async function rutaAPI(route) {
      const q = route.request(), u = new URL(q.url());
      const json = (status, cuerpo) => route.fulfill({ status, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify(cuerpo) }).catch(() => {});
      if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' }).catch(() => {});
      if (u.pathname === '/v1/models') return json(200, { data: [] });
      if (u.pathname !== '/v1/messages') return json(404, { type: 'error' });
      const b = JSON.parse(q.postData()); API.pedidos++;
      const sonnet = b.model === 'claude-sonnet-5-5';
      const cuerpo = { tipo_documento: 'RESOLUCION_INSCRIPCION', posesion: { fecha_inicio_declarada: '1990-07-18' }, _hay_resolucion: true, _pagina_posesion: 1,
        indicios: sonnet ? [{ requisito: 'CAUSA_LICITA', sentido: 'en_contra', pagina: 1 }]
          : [{ requisito: 'URBANO_EDIFICADO', sentido: 'a_favor', pagina: 1 }, { requisito: 'OTROS_INMUEBLES', sentido: 'en_contra', fecha: '2003', pagina: 2 }] };
      return json(200, { id: 'msg_prueba', type: 'message', role: 'assistant', model: b.model, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(cuerpo) }],
        usage: { input_tokens: 3000, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } });
    }

    const nav = await pw.chromium.launch({ headless: !o.ver });
    const red = [], errores = [];
    const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
    async function contexto(oscuro) {
      const ctx = await nav.newContext({ viewport: { width: 1360, height: 950 }, colorScheme: oscuro ? 'dark' : 'light', reducedMotion: 'reduce' });
      ctx.on('request', q => { if (/^https?:/.test(q.url())) red.push(new URL(q.url()).host); });
      await ctx.route('**/*', r => r.abort());
      await ctx.route(BASE + '**', route => {
        const u = new URL(route.request().url()), rel = decodeURIComponent(u.pathname.slice(`/${REPO}/`.length)) || 'index.html';
        if (rel.startsWith('datos/')) { const b = G.archivoEn('main', rel); return b == null ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }, body: b }); }
        const [raiz, f] = rel.startsWith('__pdf/') ? [dirPdf, path.join(dirPdf, rel.slice(6))] : [sitio, path.join(sitio, rel)];
        if (!f.startsWith(raiz + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, headers: { 'content-type': TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream' }, body: fs.readFileSync(f) });
      });
      await ctx.route('https://api.github.com/**', G.ruta);
      await ctx.route('https://api.anthropic.com/**', rutaAPI);
      await ctx.route('https://idecor-ws.mapascordoba.gob.ar/**', rutaCatastro);
      await ctx.addInitScript(ganchos);
      await ctx.addInitScript(() => { window.__pilotoPrueba = { cupos: { res: 0, control: 5, ddjj: 0, resto: 0 }, esperas: [60, 60, 60] }; window.__discoSistemaPrueba = { pilotoMs: 1500 }; });
      return ctx;
    }
    const vigilar = (pg, quien) => {
      pg.on('pageerror', e => errores.push(`${quien}, página: ${e.message}`));
      pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_ABORTED/.test(m.text())) errores.push(`${quien}, consola: ${m.text()}`); });
      pg.on('worker', w => w.on('console', m => { if (m.type() === 'error') errores.push(`${quien}, proceso: ${m.text()}`); }));
      pg.on('dialog', d => d.accept());
    };
    const esperar = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 180000, polling: 100 });
    async function ingresar(pg, usuario, clave, hash) {
      await pg.goto(BASE + 'index.html' + (hash || ''));
      await pg.waitForSelector('#ingForm:not(.oculto), #pieUsuario:not(.oculto)', { timeout: 60000 });
      if (await pg.$('#ingForm:not(.oculto)')) {
        await pg.fill('#ingUsuario', usuario); await pg.fill('#ingClave', clave);
        if (await pg.$('#ingRecordar')) await pg.setChecked('#ingRecordar', false);
        await pg.click('#btnIngresar');
      }
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
      await esperar(pg, () => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo'));
    }
    async function captura(pg, nombre) {
      if (!o.capturas) return;
      fs.mkdirSync(o.capturas, { recursive: true });
      await pg.screenshot({ path: path.join(o.capturas, nombre + '.png'), fullPage: false });
    }
    const corrido = pg => pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const tarjetas = pg => pg.evaluate(() => (document.getElementById('protagonista') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim());
    const cifrasN = pg => pg.evaluate(() => [...document.querySelectorAll('#protagonista a.rs-cifra')].map(a => a.dataset.lista + ':' + a.querySelector('.rs-n').textContent.trim()).join());
    async function abrirFicha(pg, exp) {
      for (let k = 0; k < 3 && await pg.$('#filas tr.det') && await pg.$('#btnVolver:not(.oculto)'); k++) { await pg.click('#btnVolver'); await pg.waitForTimeout(300); }
      await pg.evaluate(() => { if (location.hash.split('?')[0] !== '#expedientes') location.hash = '#expedientes'; });
      await pg.waitForSelector('#buscar', { state: 'visible' });
      await pg.fill('#buscar', exp); await pg.waitForTimeout(500);
      await pg.click('#filas tr.fila >> nth=0');
      await pg.waitForSelector('#filas tr.det', { timeout: 30000 });
      await esperar(pg, () => { const s = document.querySelector('#filas tr.det .ficha-req'); return !s || !!s.querySelector('.rq-lista'); }, null, 30000);
    }
    // La pestaña como está en la ficha: las pestañas, las cifras de arriba, la aclaración y cada requisito con sus indicios.
    const requisitos = pg => pg.evaluate(() => {
      const d = document.querySelector('#filas tr.det'); if (!d) return null;
      const t = x => (x ? x.textContent : '').replace(/\s+/g, ' ').trim(), s = d.querySelector('.ficha-req'), ts = [...d.querySelectorAll('[role="tab"]')];
      return { tabs: ts.map(t), sel: ts.filter(x => x.getAttribute('aria-selected') === 'true').map(x => x.dataset.pest), foco: (document.activeElement && document.activeElement.dataset || {}).pest || '',
        iconos: ts.filter(x => x.querySelector('use')).length, visible: !!(s && s.getClientRects().length), texto: t(s), aviso: t(s.querySelector('.rq-aviso')),
        chips: [...s.querySelectorAll('.rq-chips .rq-chip')].map(b => ({ k: b.dataset.irReq, estado: (b.className.match(/rq-(a_favor|a_revisar|con_datos|sin_dato)/) || [])[1], label: b.getAttribute('aria-label'), txt: t(b), ico: !!b.querySelector('use'), boton: b.tagName === 'BUTTON' })),
        nota2: [...s.querySelectorAll('.rq-nota')].map(t), estados: s.dataset.estados || '',
        uest: t(s.querySelector('.rq-uest')), tit: t(s.querySelector('.rq-tit')), nota: t(s.querySelector('.fd-estado')),
        reqs: [...s.querySelectorAll('li.rq')].map(li => ({ k: li.dataset.req, estado: li.dataset.estado, pill: t(li.querySelector('.rq-est')), nombre: t(li.querySelector('h4')),
          ico: (li.querySelector('.rq-ic use') || { getAttribute: () => '' }).getAttribute('href'),
          ev: [...li.querySelectorAll('li.rq-ev')].map(e => ({ s: e.className.replace(/.*rq-ev-/, ''), t: t(e.querySelector('.rq-t')), f: (e.querySelector('.rq-f') || { title: '' }).title, c: t(e.querySelector('.rq-f > span[aria-hidden="true"]')), lector: t(e.querySelector('.rq-f .vh')), icoF: !!e.querySelector('.rq-f use'), linea: !!e.closest('.rq-linea'), marca: (e.querySelector('.ico-r') || { getAttribute: () => '' }).getAttribute('aria-label'),
            ver: (b => b ? { n: Number(b.dataset.n), pag: Number(b.dataset.pag), dis: b.disabled, ojo: !!b.querySelector('use[href="#ic-ojo"]') } : null)(e.querySelector('button')) })) })) };
    });
    const req = (R0, k) => (R0.reqs.find(q => q.k === k) || { ev: [] });
    // Los renglones de «Datos» (los de arriba, sin «Más datos»): el valor y su fuente.
    const datosFicha = pg => pg.evaluate(() => { const out = {}, t = x => (x ? x.textContent : '').replace(/\s+/g, ' ').trim();
      document.querySelectorAll('#filas tr.det .fi-datos dl.ficha-datos:not(.ficha-mas) > dt').forEach(dt => { const dd = dt.nextElementSibling; out[t(dt)] = { v: t(dd.querySelector('.df') || dd), f: t(dd.querySelector('.df-pl')) }; });
      return out; });
    // Los cuadraditos de la fila (la de la ficha abierta, o la primera): el estado de cada uno, sus íconos y el cartel.
    const filaReq = (pg, exp) => pg.evaluate(e => {
      const tr = [...document.querySelectorAll('#filas tr.fila')].find(x => !e || (x.querySelector('.nro') || {}).textContent === e), f = tr && tr.querySelector('.fila-req'), p = f && f.querySelector('.rq-pts');
      return f ? { est: [...f.querySelectorAll('.rq-pt')].map(x => x.dataset.estado || 'pend').join(),
        marcas: [...f.querySelectorAll('.rq-pt')].map(x => x.querySelector('use[href="#ic-listo"]') ? '✓' : x.textContent.trim() || '·').join(''), titulos: [...f.querySelectorAll('.rq-pt')].map(x => x.title),
        role: p.getAttribute('role'), label: p.getAttribute('aria-label'), td: !!f.closest('td.req'), ultima: f.closest('td') === f.closest('tr').lastElementChild, nrev: (f.querySelector('.rq-nrev') || { textContent: '' }).textContent } : null; }, exp || null);
    const loQueSigue = pg => pg.evaluate(() => { const e = document.querySelector('#filas tr.det .lo-que-sigue'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; });
    const listaReq = pg => pg.evaluate(() => ({ filas: [...document.querySelectorAll('#filas tr.fila .nro')].map(b => b.textContent), n: (document.querySelector('#subTabla .lt-n') || { textContent: '' }).textContent,
      et: [...document.querySelectorAll('#etiquetasF .etiqueta-f')].map(e => e.textContent.replace('×', '').trim()), grupo: !document.getElementById('grupoReq').classList.contains('oculto'),
      valor: document.getElementById('fReq').value, hash: location.hash, calc: !!document.querySelector('#filas tr.fila-calc') }));
    const sinCalcular = pg => esperar(pg, () => !/calculando/.test(document.getElementById('subTabla').textContent) && !document.querySelector('#filas tr.fila-calc'), null, 60000);

    const ctx = await contexto(false);
    const pg = await ctx.newPage(); vigilar(pg, 'administración');
    try {
      // 1. Puesta en marcha, la planilla y el disco en el almacenamiento privado del navegador.
      await pg.goto(BASE + 'index.html');
      await pg.waitForSelector('#ingInicial:not(.oculto)', { timeout: 60000 });
      await pg.fill('#iniUsuario', USUARIO); await pg.fill('#iniNombre', 'Administración de prueba');
      await pg.fill('#iniClave', CLAVE); await pg.fill('#iniClave2', CLAVE); await pg.fill('#iniToken', 'token-falso-de-prueba');
      await pg.click('#btnInicial');
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
      await pg.evaluate(() => { location.hash = '#planilla'; });
      await pg.setInputFiles('#fileSIA', rutaSia);
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().conPlanilla === true, null, 60000);
      await pg.waitForTimeout(500);
      await pg.click('#btnSIAUbicar');
      await esperar(pg, () => /Catastro: /.test(document.getElementById('aviso').textContent) && !document.getElementById('btnSIAUbicar').disabled, null, 60000);
      await pg.evaluate(() => { location.hash = '#cargar'; }); await pg.waitForTimeout(300);
      await pg.setInputFiles('#filePadron', rutaPadron);
      await esperar(pg, () => /Padrón cargado/.test(document.getElementById('aviso').textContent), null, 60000);
      control('Catastro (falso) y el Padrón (inventado) cargados como siempre', CAT.pedidos > 0, `${CAT.pedidos} pedidos a Catastro`);
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(700);
      const resumenSinDisco = await tarjetas(pg), cifrasSinDisco = await cifrasN(pg);
      await pg.evaluate(async lista => {
        const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('disco', { create: true });
        for (const r of lista) {
          const bytes = await (await fetch('__pdf/' + encodeURIComponent(r))).arrayBuffer();
          const w = await (await d.getFileHandle(r, { create: true })).createWritable(); await w.write(bytes); await w.close();
        }
      }, locales);

      // 2. El diagnóstico, los documentos por texto y el piloto con la API falsa.
      await pg.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado !== 'cerrado' && f.estado !== 'abriendo'; });
      await pg.evaluate(() => { document.getElementById('discoMas').open = true; });
      await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.expedientes > 0; });
      await pg.click('[data-disco-modo="todo"]'); await pg.click('[data-disco-vel="despacio"]');
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.total > 0 && f.hechos === f.total; }, null, 300000);
      await pg.click('[data-docs-modo="todo"]');
      await pg.click('#btnDocsCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && !f.que && f.documentos.hechos === f.documentos.total; }, null, 300000);
      await pg.evaluate(m => window.PIERRI_WEB.api('/api/web/instrucciones', { method: 'POST', body: JSON.stringify({ prompt_sistema: m + ' Leés una resolución y devolvés JSON. ' + 'Instrucción de relleno. '.repeat(30), prompt_usuario: 'Leé la resolución y contestá con el JSON.' }) }), MARCA);
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/config', { method: 'POST', body: JSON.stringify({ key: 'sk-ant-clave-de-prueba' }) }));
      await esperar(pg, () => { const p = window.PIERRI_WEB.disco.foto().piloto; return p && p.listo && p.conClave; }, null, 60000);
      const muestra = await pg.evaluate(() => window.PIERRI_WEB.disco.pilotoMuestra());
      control('el piloto toma la resolución de A como «de control» (la única de la muestra)', muestra.length === 1 && muestra[0].clase === 'control' && muestra[0].expediente === A, JSON.stringify(muestra.map(x => [x.clase, x.expediente, x.enviar])));
      await pg.click('#btnIACorrer');
      await pg.waitForSelector('#iaDialogo:not(.oculto)', { timeout: 30000 });
      await pg.click('#btnIALeer');
      await esperar(pg, () => { const p = window.PIERRI_WEB.disco.foto().piloto; return p && !p.corriendo && p.hechos >= 1; }, null, 120000);
      control('el piloto leyó A con Haiku y con Sonnet (para comparar), con la API falsa', API.pedidos === 2, `${API.pedidos} pedidos`);
      // Desde el 17/12/2026 la resolución de A leída en el disco da su resultado (la publica esta computadora, para todos): A
      // pasa de estimado a leído. Sigue elegible, así que las cifras son las mismas y cambia la certeza (un leído).
      await esperar(pg, () => { const x = window.PIERRI_WEB.disco.foto().resultados; return x && x.n === 1 && x.alDia === true; }, null, 60000).catch(() => {});
      await esperar(pg, () => window.PIERRI_WEB.api('/api/datos').then(d => d.registros.some(r => r.fuente === 'disco')), null, 30000).catch(() => {});
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(1500);
      const resumenAntes = await tarjetas(pg);
      control('con el disco, A pasa de estimado a leído: las mismas cifras en el Resumen (sigue elegible) y la certeza dice un leído', (await cifrasN(pg)) === cifrasSinDisco && /1 leído/.test(resumenAntes) && !/1 leído/.test(resumenSinDisco),
        `${resumenSinDisco.slice(0, 120)} → ${resumenAntes.slice(0, 120)}`);

      // 3. A: las tres pestañas, los tres estados y cada fuente con su rótulo y su página.
      await abrirFicha(pg, A);
      // El dominio del disco (disco-8) llega a la ficha cuando el disco avisa que terminó (unos segundos después): se espera.
      await esperar(pg, () => [...document.querySelectorAll('#filas tr.det .fi-datos dt')].some(dt => /Afectación/.test(dt.textContent))
        && !!document.querySelector('#filas tr.det .ficha-req .rq-tit') && !!document.querySelector('#filas tr.det .ficha-req .rq-lista'), null, 30000).catch(() => {});
      let Rq = await requisitos(pg);
      control('la ficha tiene tres pestañas con su ícono, «Datos» (elegida), «Requisitos» (con cuántos quedan a revisar) e «Índice · N págs.»',
        Rq.tabs.length === 3 && Rq.tabs[0] === 'Datos' && Rq.tabs[1] === 'Requisitos1, 1 a revisar' && /^Índice · 6 págs\.$/.test(Rq.tabs[2]) && Rq.sel.join() === 'datos' && Rq.iconos === 3 && !Rq.visible, JSON.stringify(Rq.tabs));
      await pg.focus('#filas tr.det [data-pest="datos"]'); await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(150);
      const k1 = await requisitos(pg);
      await pg.keyboard.press('End'); await pg.waitForTimeout(120); const k2 = await requisitos(pg);
      await pg.keyboard.press('Home'); await pg.waitForTimeout(120); const k3 = await requisitos(pg);
      await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(120); const k4 = await requisitos(pg);
      await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(120); Rq = await requisitos(pg);
      control('con el teclado: la flecha a la derecha pasa a Requisitos, Fin al índice, Inicio a Datos, la flecha a la izquierda da la vuelta; el foco en la elegida',
        k1.sel.join() === 'requisitos' && k1.foco === 'requisitos' && k1.visible && k2.sel.join() === 'indice' && k3.sel.join() === 'datos' && k4.sel.join() === 'indice' && Rq.sel.join() === 'requisitos' && Rq.foco === 'requisitos',
        [k1, k2, k3, k4, Rq].map(x => x.sel.join() + '/' + x.foco).join(' · '));
      control('arriba: los siete chips en el orden de la ley, botones con su ícono, su nombre corto y el color de su estado (el del renglón), el estado en palabras para el lector; y la aclaración corta',
        Rq.chips.length === 7 && Rq.chips.every((c, i) => c.boton && c.ico && c.k === Rq.reqs[i].k && c.estado === Rq.reqs[i].estado && c.label === `${Rq.reqs[i].nombre}: ${Rq.reqs[i].pill.toLowerCase()}`)
        && Rq.chips.map(c => c.txt).join('|') === 'Antigüedad|Causa lícita|Pública y pacífica|Urbano y edificado|Casa habitación|Otros inmuebles|Características' && !(await pg.$('#filas tr.det .rq-cnt'))
        && /^Indicios para quien revisa: no deciden nada\. El resultado sigue siendo el de la resolución leída en el disco de SIPO; los demás requisitos se verifican en el trámite\./.test(Rq.aviso),
        JSON.stringify(Rq.chips.map(c => c.txt + ':' + c.estado)) + ' · ' + Rq.aviso);
      control('los siete requisitos en el orden de la ley, cada uno con su ícono y su estado en palabras', Rq.reqs.map(q => q.k).join() === PP.REQUISITOS.map(r => r.k).join() && Rq.reqs.every(q => q.ico && q.pill === PP.ESTADOS_REQUISITO[q.estado])
        && Rq.reqs.map(q => q.estado).join() === 'a_favor,a_favor,sin_dato,a_favor,a_favor,a_revisar,con_datos', Rq.reqs.map(q => q.k + ':' + q.estado).join(' '));
      const ant = req(Rq, 'ANTIGUEDAD').ev, cau = req(Rq, 'CAUSA_LICITA').ev, casa = req(Rq, 'CASA_HABITACION').ev, car = req(Rq, 'CARACTERISTICAS_INMUEBLE').ev, urb = req(Rq, 'URBANO_EDIFICADO').ev, otros = req(Rq, 'OTROS_INMUEBLES').ev;
      control('antigüedad, a favor: el resultado con su fuente (la resolución leída en el disco, «disco de SIPO, resolución, pág. 5», con el ojo), y el documento más antiguo, leído por texto, con su página y el ojo',
        ant[0] && /^Elegible: posee desde 1990, antes (del corte|de la fecha límite) \(\d\d\/\d\d\/\d{4}\)$/.test(ant[0].t) && ant[0].f === 'disco de SIPO, resolución, pág. 5' && ant[0].ver && ant[0].ver.pag === 5 && ant[0].ver.ojo && ant[0].marca === 'a favor'
        && ant.some(e => /^El documento más antiguo: Boleto de compraventa, de 12\/05\/1997, anterior (al corte|a la fecha límite) \(\d\d\/\d\d\/\d{4}\) \(2 de 2 con fecha, antes\)$/.test(e.t) && e.f === 'documento leído por texto, pág. 2' && e.ver && e.ver.pag === 2 && e.ver.ojo && !e.ver.dis),
        JSON.stringify(ant));
      control('causa lícita, a favor: el boleto, que menciona a quien inició el trámite, «documento leído por texto, pág. 2»; la lectura de Sonnet (en contra) no aparece',
        cau.length === 1 && cau[0].s === 'a_favor' && /^Boleto de compraventa, 12\/05\/1997 · menciona a quien inició el trámite; menciona el inmueble$/.test(cau[0].t) && cau[0].f === 'documento leído por texto, pág. 2', JSON.stringify(cau));
      control('casa habitación, a favor: la factura del servicio a su nombre y en el inmueble, pág. 3', casa.length === 1 && casa[0].s === 'a_favor' && /^Factura o certificado de un servicio, \d\d\/\d\d\/1998 · menciona a quien inició el trámite; menciona el inmueble$/.test(casa[0].t)
        && casa[0].f === 'documento leído por texto, pág. 3' && casa[0].ver.pag === 3, JSON.stringify(casa));
      control('características, con datos, en una línea: el plano, neutro, con su fuente corta («pág. 4») y el ojo; y «Sin juzgar si alcanzan: lo fija la reglamentación.» una sola vez, debajo',
        car.length === 2 && car.every(e => e.linea) && car[0].s === 'neutro' && /^Plano o croquis/.test(car[0].t) && !/sin juzgar si alcanza/i.test(car[0].t) && car[0].marca === 'dato, sin juzgar' && car[0].f === 'documento leído por texto, pág. 4' && car[0].c === 'pág. 4' && car[0].ver && car[0].ver.ojo
        && Rq.nota2.length === 1 && Rq.nota2[0] === 'Sin juzgar si alcanzan: lo fija la reglamentación.' && (Rq.texto.match(/sin juzgar si alcanza/gi) || []).length === 1, JSON.stringify(car) + ' · ' + JSON.stringify(Rq.nota2));
      { const enLinea = await pg.evaluate(() => { const l = [...document.querySelectorAll('#filas tr.det li.rq[data-req="CARACTERISTICAS_INMUEBLE"] .rq-linea > li')].map(e => e.getBoundingClientRect()); return l.length && l.every(b => Math.abs(b.top - l[0].top) < 4); });
        control('a 1360 px, los datos de Características van en una sola línea', enLinea); }
      control('las fuentes, cortas: el ícono de la fuente y «pág. N», o el nombre corto («Planilla», «Catastro»); la entera en el cartel y para el lector',
        ant[0].c === 'pág. 5' && ant[0].f === 'disco de SIPO, resolución, pág. 5' && ant[0].lector === 'disco de SIPO, resolución, pág. 5' && ant[0].icoF
        && cau[0].c === 'pág. 2' && cau[0].lector === 'documento leído por texto, pág. 2' && cau[0].icoF && Rq.reqs.every(q => q.ev.every(e => e.c && e.f && e.c.length <= 14)),
        JSON.stringify(Rq.reqs.flatMap(q => q.ev.map(e => e.c + ' ← ' + e.f))));
      // El dominio de la resolución leída en el disco (disco-8): la afectación como dato neutro, y el titular registral arriba.
      control('características: la afectación del disco, neutra, con su fuente y su página («Afectación total», disco de SIPO, pág. 5, con el ojo)',
        car[1] && car[1].s === 'neutro' && car[1].t === 'Afectación total' && car[1].marca === 'dato, sin juzgar' && car[1].f === 'disco de SIPO, resolución, pág. 5' && car[1].c === 'pág. 5' && car[1].ver && car[1].ver.pag === 5, JSON.stringify(car[1]));
      control('arriba de Requisitos, como contexto: «Titular registral: … (matrícula …)» con su fuente; sin decir qué hacer',
        Rq.tit === `Titular registral: ${TITULAR} (matrícula 999001) · disco de SIPO, resolución, pág. 5` && !/citar|anuencia|plano/i.test(Rq.tit), Rq.tit);
      const Dt = await datosFicha(pg);
      control('Datos de A (estimado): la cuenta (la planilla no la trae), la matrícula con el titular y la afectación, del disco, con «disco de SIPO, resolución, pág. 5»',
        Dt['Cuenta'] && Dt['Cuenta'].v === '11-01-9999900/1' && /^Fuente: disco de SIPO, resolución, pág\. 5/.test(Dt['Cuenta'].f)
        && Dt['Matrícula'] && Dt['Matrícula'].v === `999001 · titular ${TITULAR}` && /^Fuente: disco de SIPO, resolución, pág\. 5/.test(Dt['Matrícula'].f)
        && Dt['Afectación'] && Dt['Afectación'].v === 'Total' && /^Fuente: disco de SIPO, resolución, pág\. 5/.test(Dt['Afectación'].f) && !/plano|citar|anuencia/i.test(JSON.stringify(Dt)), JSON.stringify(Dt));
      control('lo leído con IA en el piloto, rotulado «IA (piloto), sin controlar» con su página: urbano a favor (pág. 5) y otros inmuebles a revisar (pág. 6, con su fecha)',
        urb.length === 1 && urb[0].s === 'a_favor' && urb[0].t === 'En la resolución' && urb[0].f === 'IA (piloto), sin controlar, pág. 5' && urb[0].ver.pag === 5
        && otros.length === 1 && otros[0].s === 'en_contra' && otros[0].marca === 'a revisar' && otros[0].t === 'En la resolución, con fecha 2003' && otros[0].f === 'IA (piloto), sin controlar, pág. 6', JSON.stringify(urb.concat(otros)));
      control('nunca «cumple», «acredita», «aplicable» ni «posesión acreditada»', !PROHIBIDAS.test(Rq.texto), (Rq.texto.match(PROHIBIDAS) || [''])[0]);
      // «Ver la página»: el ojo del boleto muestra la página 2 del expediente.
      await pg.evaluate(() => { document.getElementById('aviso').innerHTML = ''; });   // un aviso de antes no tapa el ojo
      await pg.click('#filas tr.det .ficha-req li[data-req="CAUSA_LICITA"] button[data-doc-ver]');
      await esperar(pg, () => !!document.querySelector('#filas tr.det .ficha-req .fd-visor canvas'), null, 60000).catch(() => {});
      const vis = await pg.evaluate(() => { const v = document.querySelector('#filas tr.det .ficha-req .fd-visor'); const c = v && v.querySelector('canvas');
        return { ok: !!c, pag: c && c.dataset.pagina, txt: ((v && v.querySelector('.ojo-pag')) || { textContent: '' }).textContent, oculto: v.classList.contains('oculto') }; });
      control('el ojo («Ver la página») muestra esa página del disco, en la misma pestaña', vis.ok && vis.pag === '2' && vis.txt === 'Página 2' && !vis.oculto, JSON.stringify(vis));
      // «Cerrar» el visor (con un clic del programa: el aviso de la carga del Padrón puede seguir encima del botón).
      await pg.$eval('#filas tr.det .ficha-req [data-docv="0"]', b => b.click()); await pg.waitForTimeout(150);
      control('«Cerrar» cierra el visor', await pg.$eval('#filas tr.det .ficha-req .fd-visor', v => v.classList.contains('oculto') && !v.innerHTML));
      // Los chips llevan a su requisito: con «menos movimiento» (este contexto lo tiene), en el acto y sin resaltado.
      const enFoco = () => pg.evaluate(() => { const li = document.activeElement, b = li.getBoundingClientRect();
        return { k: li.dataset ? li.dataset.req || '' : '', dentro: b.top >= 0 && b.bottom <= innerHeight, flash: li.classList.contains('rq-flash'), y: scrollY }; });
      await pg.evaluate(() => window.scrollTo(0, 0));
      await pg.click('#filas tr.det .ficha-req [data-ir-req="OTROS_INMUEBLES"]'); await pg.waitForTimeout(150);
      const ch1 = await enFoco();
      await pg.emulateMedia({ reducedMotion: 'no-preference' });
      await pg.evaluate(() => window.scrollTo(0, 0));
      await pg.click('#filas tr.det .ficha-req [data-ir-req="CARACTERISTICAS_INMUEBLE"]');
      const ch2a = await enFoco(); await pg.waitForTimeout(1000); const ch2 = await enFoco();
      await pg.emulateMedia({ reducedMotion: 'reduce' });
      control('un chip baja hasta su requisito y deja el foco ahí; con «menos movimiento», en el acto y sin resaltado; si no, baja suave y lo resalta un momento',
        ch1.k === 'OTROS_INMUEBLES' && ch1.dentro && !ch1.flash && ch2a.k === 'CARACTERISTICAS_INMUEBLE' && ch2a.flash && ch2.dentro, JSON.stringify([ch1, ch2a, ch2]));
      await pg.evaluate(() => window.scrollTo(0, 0));
      await pg.focus('#filas tr.det .ficha-req [data-ir-req="ANTIGUEDAD"]'); await pg.keyboard.press('Tab');
      const fv = await pg.evaluate(() => { const b = document.activeElement, cs = getComputedStyle(b); return { k: b.dataset.irReq, ol: cs.outlineStyle, w: cs.outlineWidth }; });
      await pg.keyboard.press('Enter'); await pg.waitForTimeout(150);
      const ch3 = await enFoco();
      const fvLi = await pg.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      control('con el teclado: Tab pasa al chip siguiente, con el foco a la vista; Enter lleva al requisito, con el foco a la vista',
        fv.k === 'CAUSA_LICITA' && fv.ol === 'solid' && fv.w === '3px' && ch3.k === 'CAUSA_LICITA' && ch3.dentro && fvLi === 'solid', JSON.stringify([fv, ch3, fvLi]));

      // 4. B: el emplazamiento sin respuesta (a revisar, con la página) y la oposición; la última pestaña queda elegida.
      await abrirFicha(pg, B);
      Rq = await requisitos(pg);
      const antB = req(Rq, 'ANTIGUEDAD'), pub = req(Rq, 'PUBLICA_PACIFICA_CONTINUA');
      control('el próximo expediente abre en la última pestaña elegida (Requisitos)', Rq.sel.join() === 'requisitos' && Rq.visible, Rq.sel.join());
      control('B: antigüedad a revisar (elegible por la estimación y emplazado sin respuesta: contradictorio), con «disco de SIPO, pág. 4» y el ojo',
        antB.estado === 'a_revisar' && antB.ev[0].s === 'a_favor' && antB.ev.some(e => e.s === 'en_contra' && e.t === 'La UEST emplazó por falta de documentación de la posesión, sin respuesta' && e.f === 'disco de SIPO, pág. 4' && e.ver && e.ver.pag === 4),
        JSON.stringify(antB));
      control('B: pública, pacífica y continua a revisar, por la oposición leída por texto (pág. 2)', pub.estado === 'a_revisar' && pub.ev.some(e => e.s === 'en_contra' && /^Oposición o mediación/.test(e.t) && e.f === 'documento leído por texto, pág. 2'), JSON.stringify(pub));
      control('B: la pestaña dice cuántos a revisar, y dos chips dorados', /^Requisitos2, 2 a revisar$/.test(Rq.tabs[1]) && Rq.chips.filter(c => c.estado === 'a_revisar').length === 2, Rq.tabs[1]);

      // 4b. Los PDF de la UEST son los del disco: «Lo que sigue» no dice «Conseguir el PDF» si está en el disco.
      const lsB = await loQueSigue(pg);
      await abrirFicha(pg, A); const lsA = await loQueSigue(pg);
      await abrirFicha(pg, Dx); const lsD = await loQueSigue(pg);
      control('«Lo que sigue»: A, con la resolución leída en el disco → controlarla contra la página del disco, con «Ver la página 5 del disco»; B, en el disco sin ella → «Está en el disco; la resolución no apareció»; D, fuera del disco → «conseguir el PDF», como siempre',
        /^Lo que sigue: controlarla contra la página del disco ?Ver la página 5 del disco$/.test(lsA || '') && lsB === 'Está en el disco; la resolución no apareció' && /^Lo que sigue: conseguir el PDF de la resolución N° 9004/.test(lsD || ''), JSON.stringify([lsA, lsB, lsD]));
      await pg.evaluate(() => { location.hash = '#planilla'; }); await pg.waitForTimeout(700);
      const ped = await pg.evaluate(() => ({ linea: document.getElementById('siaPedirDisco').textContent, ve: !document.getElementById('siaPedirDisco').classList.contains('oculto'), boton: document.querySelector('#btnSIALista span').textContent }));
      control('«Pedir los PDF» de la Planilla deja afuera el que está en el disco (B: A ya tiene su resultado del disco), y lo dice en una línea', ped.ve && ped.linea === 'No va el que está en el disco de SIPO: el PDF está ahí.', JSON.stringify(ped));
      await pg.evaluate(() => { location.hash = '#expedientes'; }); await pg.waitForTimeout(300);

      // 5. E: nada → los siete sin dato, sin cifra en la pestaña. D: sin PDF, no elegible → antigüedad a revisar.
      await abrirFicha(pg, E5);
      Rq = await requisitos(pg);
      control('E (sin fecha, sin nada en el disco ni en los registros): los siete «Sin dato», sin indicios, y la pestaña sin cifra', Rq.reqs.every(q => q.estado === 'sin_dato' && !q.ev.length) && Rq.chips.every(c => c.estado === 'sin_dato') && Rq.tabs[1] === 'Requisitos', Rq.chips.map(c => c.estado).join() + ' · ' + Rq.tabs[1]);
      await abrirFicha(pg, Dx);
      Rq = await requisitos(pg);
      const antD = req(Rq, 'ANTIGUEDAD');
      control('D (no elegible, sin PDF en el disco): antigüedad a revisar con el resultado y su fuente, y una línea dice que no está entre lo mirado',
        antD.estado === 'a_revisar' && /^No elegible \(estimado\): posee desde 2023, después (del corte|de la fecha límite)/.test(antD.ev[0].t) && antD.ev[0].f === 'planilla SIA (estimado)'
        && Rq.nota === 'No está entre lo mirado del disco: solo lo que está en Datos.' && Rq.reqs.filter(q => q.k !== 'ANTIGUEDAD').every(q => q.estado === 'sin_dato'), JSON.stringify(antD) + ' · ' + Rq.nota);

      // 6. Las cifras del Resumen no cambian.
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(700);
      const resumenDespues = await tarjetas(pg);
      control('las cifras del Resumen son las mismas con el disco y después de la pestaña', resumenAntes && resumenAntes === resumenDespues && /5 expedientes/.test(resumenAntes + await pg.evaluate(() => document.getElementById('avisoCorte').textContent)),
        resumenDespues.slice(0, 160));

      // 7. C: Catastro y el Padrón (lo que ya está en Datos).
      await abrirFicha(pg, C);
      Rq = await requisitos(pg);
      const urbC = req(Rq, 'URBANO_EDIFICADO'), carC = req(Rq, 'CARACTERISTICAS_INMUEBLE'), otC = req(Rq, 'OTROS_INMUEBLES');
      control('Catastro: la parcela edificada → urbano y edificado a favor; la superficie → características, neutro (con datos); el Padrón con el nombre y sin resolución → otros inmuebles a revisar',
        urbC.estado === 'a_favor' && urbC.ev[0].t === 'Parcela edificada (62 m² construidos)' && urbC.ev[0].f === 'Catastro' && carC.estado === 'con_datos' && carC.ev[0].t === '410 m² de tierra'
        && otC.estado === 'a_revisar' && otC.ev[0].f === 'Padrón del Registro' && /puede ser un homónimo u otro inmueble$/.test(otC.ev[0].t)
        && Rq.reqs.filter(q => !['URBANO_EDIFICADO', 'CARACTERISTICAS_INMUEBLE', 'OTROS_INMUEBLES'].includes(q.k)).every(q => q.estado === 'sin_dato'), JSON.stringify([urbC, carC, otC]));

      // 7a. Los cuadraditos de la lista: el estado de cada requisito igual al de la pestaña, en los cinco casos; y la cuenta
      // liviana de pierri_web.js (requisitos) igual a la de la ficha (documentos), para todos los expedientes.
      const tabla = {};
      for (const e of [A, B, C, Dx, E5]) {
        await abrirFicha(pg, e);
        await esperar(pg, x => { const tr = [...document.querySelectorAll('#filas tr.fila')].find(t => (t.querySelector('.nro') || {}).textContent === x); const s = document.querySelector('#filas tr.det .ficha-req');
          return tr && !tr.querySelector('.rq-pt.rq-pend') && s && s.dataset.estados && tr.querySelector('.fila-req').dataset.f === s.dataset.estados; }, e, 30000).catch(() => {});
        const Rq = await requisitos(pg), fr = await filaReq(pg, e);
        tabla[e] = { pestana: Rq.reqs.map(q => q.estado).join(), chips: Rq.chips.map(c => c.estado).join(), lista: fr && fr.est, fr };
      }
      control('en la lista, cada fila con siete cuadraditos: el estado de cada uno es el de la pestaña (y el de sus chips) en los cinco casos inventados',
        Object.values(tabla).every(x => x.lista && x.lista === x.pestana && x.chips === x.pestana) && tabla[A].pestana === 'a_favor,a_favor,sin_dato,a_favor,a_favor,a_revisar,con_datos' && tabla[E5].pestana === Array(7).fill('sin_dato').join(),
        JSON.stringify(Object.entries(tabla).map(([k, x]) => [k, x.pestana, x.lista])));
      const frA = tabla[A].fr;
      control('la columna de la derecha, como lista de control: tilde a favor, «!» a revisar, vacío lo demás; el nombre de cada uno en su cartel; el grupo, una imagen que los dice en palabras; «1 a revisar»',
        frA.td && frA.ultima && frA.marcas === '✓✓·✓✓!·' && frA.titulos.join('|') === 'Antigüedad: a favor|Causa lícita: a favor|Pública y pacífica: sin dato|Urbano y edificado: a favor|Casa habitación: a favor|Otros inmuebles: a revisar|Características: con datos'
        && frA.role === 'img' && frA.label === 'Requisitos: ' + frA.titulos.join(' · ')
        && frA.nrev === '1 a revisar' && tabla[E5].fr.nrev === '' && tabla[E5].fr.marcas === '·······' && tabla[B].fr.nrev === '2 a revisar' && !PROHIBIDAS.test(frA.label), JSON.stringify(frA));
      const iguales = await pg.evaluate(async lista => { const out = [], J = x => JSON.stringify(x ? { m: !!x.mirado, p: (x.partes || []).map(p => [p.desde, p.docs]), ia: x.ia || [] } : { m: false, p: [], ia: [] });
        for (const e of lista) { const L = (await window.PIERRI_WEB.disco.requisitos([e]))[e] || null, Fx = await window.PIERRI_WEB.disco.documentos(e);
          out.push([e, J(L) === J(Fx), !!L, (await window.PIERRI_WEB.disco.requisitos([e]))[e] === L]); }
        return out; }, [A, B, C, Dx, E5]);
      control('la cuenta liviana de pierri_web.js trae lo mismo que la ficha (los documentos por página, lo mirado y lo leído con IA), en todos; y el mismo objeto mientras no cambie',
        iguales.every(x => x[1] && x[3]) && iguales.filter(x => x[2]).length === 3, JSON.stringify(iguales));

      // 7c. El filtro «Requisitos»: con algo para revisar, sin datos; «calculando…» mientras cuenta; en la dirección y al recargar.
      for (let k = 0; k < 3 && await pg.$('#filas tr.det') && await pg.$('#btnVolver:not(.oculto)'); k++) { await pg.click('#btnVolver'); await pg.waitForTimeout(300); }
      await pg.fill('#buscar', ''); await pg.waitForTimeout(400);
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(400);
      await pg.evaluate(() => { window.__subT = []; new MutationObserver(() => window.__subT.push(document.getElementById('subTabla').textContent)).observe(document.getElementById('subTabla'), { childList: true, subtree: true, characterData: true }); });
      await pg.evaluate(() => { location.hash = '#expedientes?req=REVISAR'; });
      await pg.waitForTimeout(200); await sinCalcular(pg);
      const fR = await listaReq(pg), vio = await pg.evaluate(() => window.__subT.some(t => /^calculando…/.test(t)));
      control('el filtro «Requisitos» en «Filtros» (req= en la dirección): «Con algo para revisar» deja A, B, C y D, con su etiqueta y la cifra grande; mientras cuenta, «calculando…»',
        fR.grupo && fR.valor === 'REVISAR' && fR.filas.slice().sort().join() === [A, B, C, Dx].join() && fR.n === '4 expedientes' && fR.et.includes('Requisitos: con algo para revisar') && /req=REVISAR/.test(fR.hash) && vio,
        JSON.stringify(Object.assign({ vio }, fR)));
      await pg.evaluate(() => { const s = document.getElementById('fReq'); s.value = 'SIN_DATOS'; s.dispatchEvent(new Event('change')); });
      await pg.waitForTimeout(300); await sinCalcular(pg);
      const fS2 = await listaReq(pg);
      control('«Sin datos de requisitos»: los que no tienen nada más que la antigüedad (D y E), y la dirección lo dice', fS2.filas.slice().sort().join() === [Dx, E5].join() && fS2.n === '2 expedientes' && /req=SIN_DATOS/.test(fS2.hash) && fS2.et.includes('Requisitos: sin datos de requisitos'), JSON.stringify(fS2));
      await ingresar(pg, USUARIO, CLAVE, '#expedientes?req=SIN_DATOS');
      await esperar(pg, () => document.querySelectorAll('#filas tr.fila, #filas tr.fila-calc').length > 0, null, 60000); await sinCalcular(pg);
      await esperar(pg, () => document.querySelectorAll('#filas tr.fila').length === 2, null, 30000).catch(() => {});
      const fRec = await listaReq(pg);
      control('al recargar con req=SIN_DATOS (y volver a ingresar), el filtro vuelve con los mismos dos', fRec.valor === 'SIN_DATOS' && fRec.filas.slice().sort().join() === [Dx, E5].join() && fRec.n === '2 expedientes', JSON.stringify(fRec));
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(700);
      control('el filtro «Requisitos» no cambia las cifras del Resumen', (await tarjetas(pg)) === resumenAntes);
      await pg.evaluate(() => { location.hash = '#expedientes'; }); await pg.waitForTimeout(400);
      if (await pg.$('#etiquetasF [data-quitar="fReq"]')) { await pg.click('#etiquetasF [data-quitar="fReq"]'); await pg.waitForTimeout(300); }
      control('sacar el filtro vuelve a los cinco', (await listaReq(pg)).filas.length === 5);
      // El interruptor «Requisitos», arriba a la derecha de la lista: oculta la columna (y no la calcula); el filtro sigue andando.
      const col = () => pg.evaluate(() => { const b = document.getElementById('btnReqCol'), th = document.getElementById('thReq');
        let ls = null; try { ls = localStorage.getItem('pierri_col_requisitos'); } catch (e) { /* sin */ }
        return { ve: !!b.offsetParent, rol: b.getAttribute('role'), on: b.getAttribute('aria-checked'), th: !!th.offsetParent, tds: document.querySelectorAll('#filas td.req').length, ls, filas: document.querySelectorAll('#filas tr.fila').length }; });
      const c0 = await col();
      await pg.click('#btnReqCol'); await pg.waitForTimeout(300);
      const c1 = await col();
      await pg.evaluate(() => { const s = document.getElementById('fReq'); s.value = 'REVISAR'; s.dispatchEvent(new Event('change')); });
      await pg.waitForTimeout(300); await sinCalcular(pg);
      const c2 = await col(), l2 = await listaReq(pg);
      await pg.reload(); await ingresar(pg, USUARIO, CLAVE, '#expedientes'); await pg.waitForTimeout(600);
      const c3 = await col();
      await pg.click('#btnReqCol'); await pg.waitForTimeout(300);
      await esperar(pg, () => document.querySelectorAll('#filas .fila-req .rq-pt[data-estado]').length >= 7, null, 30000).catch(() => {});
      const c4 = await col();
      if (await pg.$('#etiquetasF [data-quitar="fReq"]')) { await pg.click('#etiquetasF [data-quitar="fReq"]'); await pg.waitForTimeout(300); }
      control('el interruptor «Requisitos» (un switch, prendido de entrada) oculta la columna en todas las filas y lo recuerda en esta computadora (solo el sí o el no); el filtro sigue andando; prendido de nuevo, vuelve',
        c0.ve && c0.rol === 'switch' && c0.on === 'true' && c0.th && c0.tds === 5 && c1.on === 'false' && !c1.th && c1.tds === 0 && c1.ls === '0'
        && c2.tds === 0 && l2.filas.length === 4 && c3.on === 'false' && c3.tds === 0 && c4.on === 'true' && c4.tds > 0 && c4.ls === '1', JSON.stringify([c0, c1, c2, l2.filas.length, c3, c4]));

      // 7b. El filtro «Afectación» (en la dirección), el Excel y que el Resumen no cambia.
      const lista = pg.evaluate.bind(pg, () => ({ filas: [...document.querySelectorAll('#filas tr.fila')].map(f => f.textContent), et: [...document.querySelectorAll('#etiquetasF .etiqueta-f')].map(e => e.textContent.replace('×', '').trim()),
        grupo: !document.getElementById('grupoAfe').classList.contains('oculto'), valor: document.getElementById('fAfe').value }));
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(400);
      await pg.evaluate(() => { location.hash = '#expedientes?afe=TOTAL'; }); await pg.waitForTimeout(800);
      const fT = await lista();
      const [baja] = await Promise.all([pg.waitForEvent('download'), pg.click('#expCsv')]);
      const csv = fs.readFileSync(await baja.path(), 'utf8').replace(/^\ufeff/, '');
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(400);
      await pg.evaluate(() => { location.hash = '#expedientes?afe=SIN_DATO'; }); await pg.waitForTimeout(800);
      const fS = await lista();
      control('el filtro «Afectación» en «Filtros», también en la dirección (afe=): total, solo A; sin dato, los otros cuatro; con su etiqueta',
        fT.grupo && fT.valor === 'TOTAL' && fT.filas.length === 1 && fT.filas[0].includes(A) && fT.et.includes('Afectación: total') && fS.valor === 'SIN_DATO' && fS.filas.length === 4 && !fS.filas.some(f => f.includes(A)),
        JSON.stringify({ t: fT.filas.length, s: fS.filas.length, et: fT.et }));
      const cab = csv.split('\r\n')[0].split(';'), filaA = (csv.split('\r\n')[1] || '').split(';');
      control('el Excel suma la columna «Afectación», con su fuente', cab.includes('Afectación') && filaA[cab.indexOf('Afectación')] === 'Total (disco de SIPO, resolución, pág. 5)', filaA[cab.indexOf('Afectación')]);
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(700);
      control('el filtro no cambia las cifras del Resumen', (await tarjetas(pg)) === resumenAntes);
      await pg.evaluate(() => { location.hash = '#expedientes'; }); await pg.waitForTimeout(400);
      if (await pg.$('#etiquetasF [data-quitar="fAfe"]')) { await pg.click('#etiquetasF [data-quitar="fAfe"]'); await pg.waitForTimeout(300); }

      // 7d. «Otro inmueble», a mano según el informe de titularidad registral (17/12/2026): el renglón de «Datos» con sus tres estados,
      // la nota y la fuente fija; se guarda cifrado (por el expediente canónico), alimenta el requisito «Otros inmuebles» y los
      // cuadraditos con la misma cuenta, reemplaza al indicio del Padrón, el filtro oi=, el Excel; no cambia el Resumen.
      const OIF = 'informe de titularidad registral (a mano)';
      const oiFicha = p => p.evaluate(() => { const d = document.querySelector('#filas tr.det'), t = x => (x ? x.textContent : '').replace(/\s+/g, ' ').trim();
        const dt = d && [...d.querySelectorAll('.fi-datos dl.ficha-datos:not(.ficha-mas) > dt')].find(x => /Otro inmueble/.test(x.textContent)); if (!dt) return null;
        const dd = dt.nextElementSibling, ctl = dd.querySelector('.oi-ctl');
        return { ico: (dt.querySelector('use') || { getAttribute: () => '' }).getAttribute('href'), valor: t(dd.querySelector('.df')), sinDato: dd.classList.contains('no-hay') && !dd.querySelector('.df'), fuente: t(dd.querySelector('.df-pl')),
          ctl: !!ctl, ops: ctl ? [...ctl.querySelectorAll('.oi-op')].map(b => b.textContent + ':' + b.getAttribute('aria-pressed')).join('|') : '', nota: ctl ? ctl.querySelector('.oi-nota').value : null,
          fijo: ctl ? t(ctl.querySelector('.oi-fuente')) : '', botones: dd.querySelectorAll('button.oi-op, button.oi-guardar').length, rojo: !!dd.querySelector('.rq-rojo'), corrido: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
      const guardarOi = async (p, v, nota) => {
        const n0 = await p.evaluate(() => ((document.querySelector('#aviso .msg') || { dataset: {} }).dataset.n) || '0');
        await p.click(`#filas tr.det .oi-op[data-v="${v}"]`); await p.fill('#filas tr.det .oi-nota', nota || ''); await p.click('#filas tr.det .oi-guardar');
        await esperar(p, n => { const m = document.querySelector('#aviso .msg'); return !!m && m.dataset.n !== n && /^Guardado ·/.test(m.textContent); }, n0, 30000);
        await p.waitForTimeout(300); };
      const verRequisitos = async p => { await p.click('#filas tr.det [data-pest="requisitos"]'); await esperar(p, () => !!document.querySelector('#filas tr.det .ficha-req .rq-lista'), null, 30000); return requisitos(p); };
      const verDatos = async p => { await p.click('#filas tr.det [data-pest="datos"]'); await p.waitForTimeout(150); };
      const estLista = async p => { for (let k = 0; k < 3 && await p.$('#filas tr.det') && await p.$('#btnVolver:not(.oculto)'); k++) { await p.click('#btnVolver'); await p.waitForTimeout(300); }
        await p.fill('#buscar', ''); await p.waitForTimeout(500);
        await esperar(p, () => document.querySelectorAll('#filas .fila-req .rq-pt[data-estado]').length >= 35, null, 30000).catch(() => {});
        return p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#filas tr.fila')].map(tr => [tr.querySelector('.nro').textContent, [...tr.querySelectorAll('.fila-req .rq-pt')].map(x => x.dataset.estado || 'pend').join()]))); };
      const lista0 = await estLista(pg);
      await abrirFicha(pg, C);
      const oi0 = await oiFicha(pg), fila0 = await filaReq(pg, C), filaA0 = { est: lista0[A] };
      const rq0 = await verRequisitos(pg); await verDatos(pg);
      control('C, «Datos»: el renglón «Otro inmueble» con su ícono, «sin dato» por defecto, los tres estados (Sin dato elegido), la nota vacía y la fuente fija a la vista',
        !!oi0 && oi0.ico === '#ic-otros' && oi0.sinDato && oi0.ctl && oi0.ops === 'Sin dato:true|No tiene otro inmueble:false|Tiene otro inmueble:false' && oi0.nota === '' && oi0.fijo === 'Fuente: ' + OIF && oi0.botones === 4, JSON.stringify(oi0));
      control('C, sin dato a mano: «Otros inmuebles» sale del Padrón («a revisar», «Padrón del Registro»), como siempre',
        req(rq0, 'OTROS_INMUEBLES').estado === 'a_revisar' && req(rq0, 'OTROS_INMUEBLES').ev.length === 1 && req(rq0, 'OTROS_INMUEBLES').ev[0].f === 'Padrón del Registro', JSON.stringify(req(rq0, 'OTROS_INMUEBLES')));
      await guardarOi(pg, 'no', 'Informe de titularidad del 10/12/2026 (inventado)');
      const oi1 = await oiFicha(pg), rq1 = await verRequisitos(pg), fila1 = await filaReq(pg, C); await verDatos(pg);
      const lista1 = await estLista(pg), filaA1 = { est: lista1[A] };
      control('«No tiene otro inmueble» + nota: el renglón lo dice con su fuente («informe de titularidad registral (a mano)», quién y cuándo), sin rojo, y el control queda en ese estado',
        oi1.valor === 'No tiene otro inmueble · Informe de titularidad del 10/12/2026 (inventado)' && oi1.fuente.startsWith('Fuente: ' + OIF + ': cargado por Administración de prueba · ') && oi1.ops === 'Sin dato:false|No tiene otro inmueble:true|Tiene otro inmueble:false'
          && oi1.nota === 'Informe de titularidad del 10/12/2026 (inventado)' && !oi1.rojo && !PROHIBIDAS.test(oi1.valor), JSON.stringify(oi1));
      const otro1 = req(rq1, 'OTROS_INMUEBLES');
      control('el requisito «Otros inmuebles» pasa a «A favor» con un solo indicio (el manual, con su fuente) que REEMPLAZA al del Padrón; los otros seis, igual',
        otro1.estado === 'a_favor' && otro1.ev.length === 1 && otro1.ev[0].s === 'a_favor' && /^No tiene otro inmueble · Informe/.test(otro1.ev[0].t) && otro1.ev[0].f === OIF && otro1.ev[0].c === 'Informe de titularidad registral' && !otro1.ev[0].ver
          && rq1.reqs.filter(q => q.k !== 'OTROS_INMUEBLES').map(q => q.estado).join() === rq0.reqs.filter(q => q.k !== 'OTROS_INMUEBLES').map(q => q.estado).join() && !PROHIBIDAS.test(rq1.texto), JSON.stringify(otro1));
      control('los cuadraditos de la fila de C dicen lo mismo que la pestaña (misma cuenta) y cambió solo «Otros inmuebles»; la fila de A, intacta',
        fila1.est === rq1.reqs.map(q => q.estado).join() && fila1.est.split(',')[5] === 'a_favor' && fila0.est.split(',')[5] === 'a_revisar'
          && fila1.est.split(',').filter((e, i) => i !== 5).join() === fila0.est.split(',').filter((e, i) => i !== 5).join() && filaA1.est === filaA0.est && [B, Dx, E5].every(e => lista1[e] === lista0[e]), JSON.stringify([fila0.est, fila1.est, filaA0.est, filaA1.est]));
      await abrirFicha(pg, C);
      await guardarOi(pg, 'si', 'Otra parcela, según el informe (inventado)');
      const oi2 = await oiFicha(pg), rq2 = await verRequisitos(pg), fila2 = await filaReq(pg, C); await verDatos(pg);
      const otro2 = req(rq2, 'OTROS_INMUEBLES');
      control('«Tiene otro inmueble»: es un indicio «a revisar» (nunca rojo ni «excluye»), con la misma fuente; la pestaña y el cuadradito de la lista coinciden',
        oi2.valor === 'Tiene otro inmueble · Otra parcela, según el informe (inventado)' && otro2.estado === 'a_revisar' && otro2.ev.length === 1 && otro2.ev[0].s === 'en_contra' && otro2.ev[0].f === OIF && fila2.est.split(',')[5] === 'a_revisar'
          && fila2.est === rq2.reqs.map(q => q.estado).join() && !/exclu|cumple|acredit|inelegible/i.test(rq2.texto + oi2.valor), JSON.stringify([oi2.valor, otro2]));
      // El mismo dato vale aunque el expediente venga de la planilla (D) o del disco de SIPO (A): la clave es el expediente canónico.
      await abrirFicha(pg, Dx); await guardarOi(pg, 'si', '');
      const filaD = await filaReq(pg, Dx), oiD = await oiFicha(pg);
      await abrirFicha(pg, A); await guardarOi(pg, 'no', 'Informe inventado de A');
      const oiA = await oiFicha(pg), filaA2 = await filaReq(pg, A), rqA = await verRequisitos(pg); await verDatos(pg);
      control('D (de la planilla) y A (leído en el disco de SIPO): el dato se carga por su expediente y cada ficha lo muestra; en A, a favor de la IA en contra: a revisar con los dos indicios (el de la página y el manual)',
        oiD.valor === 'Tiene otro inmueble' && filaD.est.split(',')[5] === 'a_revisar' && oiA.valor === 'No tiene otro inmueble · Informe inventado de A' && filaA2.est.split(',')[5] === 'a_revisar'
          && req(rqA, 'OTROS_INMUEBLES').ev.some(e => e.f === OIF && e.s === 'a_favor') && req(rqA, 'OTROS_INMUEBLES').ev.some(e => /^IA/.test(e.f)) && filaA2.est === rqA.reqs.map(q => q.estado).join(), JSON.stringify([oiD, oiA, filaA2.est, req(rqA, 'OTROS_INMUEBLES').ev.map(e => e.f)]));
      // La auditoría y lo guardado cifrado (revisiones.enc, con la clave del expediente canónico).
      const aud = await pg.evaluate(() => window.PIERRI_WEB.api('/api/auditoria').then(r => (r.registros || []).filter(x => x.accion === 'otro_inmueble').map(x => x.detalle)));
      control('la auditoría anota cada cambio: quién (la sesión), el expediente, qué quedó y la fuente', aud.length === 4 && aud.some(x => x.includes(C) && x.includes('tiene otro inmueble') && x.includes(OIF)) && aud.some(x => x.includes(Dx))
        && aud.some(x => x.includes(A) && x.includes('no tiene otro inmueble')), JSON.stringify(aud));
      const rb = G.archivoEn('main', 'datos/revisiones.enc');
      control('lo guardado en revisiones.enc va cifrado: no se lee «inmueble», ni el expediente, ni la nota', !!rb && rb.length > 50 && !['inmueble', A, C, 'Otra parcela', 'informe'].some(t => Buffer.from(rb).includes(t)), rb ? rb.length + ' bytes' : 'sin archivo');
      // Borrar: «Sin dato» vuelve al indicio del Padrón y al renglón «sin dato».
      await abrirFicha(pg, Dx); await guardarOi(pg, '', '');
      const oiD2 = await oiFicha(pg), filaD2 = await filaReq(pg, Dx);
      control('«Sin dato» borra lo cargado: el renglón vuelve a «sin dato» y el cuadradito, a como estaba (D no tiene nada del Padrón)', oiD2.sinDato && oiD2.ops.startsWith('Sin dato:true') && filaD2.est.split(',')[5] === 'sin_dato', JSON.stringify([oiD2, filaD2.est]));

      // El filtro «Otro inmueble» en «Filtros» (oi= en la dirección, valores inválidos ignorados), con su etiqueta y sin cambiar el Resumen.
      for (let k = 0; k < 3 && await pg.$('#filas tr.det') && await pg.$('#btnVolver:not(.oculto)'); k++) { await pg.click('#btnVolver'); await pg.waitForTimeout(300); }
      await pg.fill('#buscar', ''); await pg.waitForTimeout(300);
      const oiLista = h => pg.evaluate(async h => { location.hash = h; await new Promise(r => setTimeout(r, 900));
        return { filas: [...document.querySelectorAll('#filas tr.fila .nro')].map(b => b.textContent).sort().join(), valor: document.getElementById('fOi').value, grupo: !document.getElementById('grupoOi').classList.contains('oculto'),
          et: [...document.querySelectorAll('#etiquetasF .etiqueta-f')].map(e => e.textContent.replace('×', '').trim()), hash: location.hash }; }, h);
      const lSI = await oiLista('#expedientes?oi=SI'), lNO = await oiLista('#expedientes?oi=NO'), lSD = await oiLista('#expedientes?oi=SIN_DATO'), lXX = await oiLista('#expedientes?oi=XX');
      control('el filtro «Otro inmueble» (oi= en la dirección): Tiene → C; No tiene → A; Sin dato → los otros tres; con su etiqueta; un valor inválido se ignora (los cinco, sin filtro)',
        lSI.grupo && lSI.filas === C && lSI.valor === 'SI' && lSI.et.includes('Otro inmueble: tiene otro inmueble') && /oi=SI/.test(lSI.hash) && lNO.filas === A && lNO.et.includes('Otro inmueble: no tiene otro inmueble')
          && lSD.filas === [B, Dx, E5].sort().join() && lSD.valor === 'SIN_DATO' && lXX.valor === '' && lXX.filas.split(',').length === 5 && !lXX.et.some(x => /Otro inmueble/.test(x)), JSON.stringify([lSI, lNO, lSD, lXX].map(x => [x.filas, x.valor])));
      await pg.evaluate(() => { location.hash = '#expedientes?oi=SI'; }); await pg.waitForTimeout(500);
      await pg.reload(); await ingresar(pg, USUARIO, CLAVE, '#expedientes?oi=SI'); await pg.waitForTimeout(900);
      const lRec = await listaReq(pg);
      control('al recargar con oi=SI (y volver a ingresar), el filtro vuelve con C', lRec.filas.join() === C && /oi=SI/.test(lRec.hash) && lRec.et.includes('Otro inmueble: tiene otro inmueble'), JSON.stringify(lRec));
      const [bajaOi] = await Promise.all([pg.waitForEvent('download'), pg.click('#expCsv')]);
      const csvOi = fs.readFileSync(await bajaOi.path(), 'utf8').replace(/^\ufeff/, '');
      const cabOi = csvOi.split('\r\n')[0].split(';'), filaOi = (csvOi.split('\r\n')[1] || '').split(';');
      control('el Excel suma la columna «Otro inmueble» con su fuente (y la nota)', cabOi.includes('Otro inmueble') && filaOi[cabOi.indexOf('Otro inmueble')] === `Tiene otro inmueble (${OIF}): Otra parcela, según el informe (inventado)`, filaOi[cabOi.indexOf('Otro inmueble')]);
      // Cambiar el filtro desde la lista: sacarlo con la ×.
      if (await pg.$('#etiquetasF [data-quitar="fOi"]')) { await pg.click('#etiquetasF [data-quitar="fOi"]'); await pg.waitForTimeout(400); }
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(700);
      control('«Otro inmueble» no cambia ninguna cifra del Resumen', (await tarjetas(pg)) === resumenAntes && (await cifrasN(pg)) === cifrasSinDisco);
      await pg.evaluate(() => { location.hash = '#expedientes'; }); await pg.waitForTimeout(400);
      // Claro y oscuro, 1360 y 390: el renglón y su control no se corren de costado; capturas.
      await abrirFicha(pg, C);
      for (const [ancho, oscuro] of [[1360, false], [1360, true], [390, false], [390, true]]) {
        await pg.setViewportSize({ width: ancho, height: 900 }); await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' }); await pg.waitForTimeout(300);
        await pg.$eval('#filas tr.det .oi-dd', e => e.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(150);
        const c = await pg.evaluate(() => { const dd = document.querySelector('#filas tr.det .oi-dd'), b = dd.getBoundingClientRect(), tr = document.querySelector('#filas tr.det').getBoundingClientRect();
          const on = dd.querySelector('.oi-op[aria-pressed="true"]'), off = dd.querySelector('.oi-op[aria-pressed="false"]');
          return { adentro: [...dd.querySelectorAll('button,input')].every(x => { const r = x.getBoundingClientRect(); return r.right <= tr.right + 1 && r.left >= tr.left - 1; }), ancho: b.width,
            on: getComputedStyle(on).backgroundColor, off: getComputedStyle(off).backgroundColor, texto: getComputedStyle(dd.querySelector('.df')).color, tapa: [...dd.querySelectorAll('.oi-op')].every(x => x.getBoundingClientRect().height >= 28) }; });
        control(`«Otro inmueble» a ${ancho} px${oscuro ? ' y en oscuro' : ''}: el control entra en la ficha, sin correrse de costado; el estado elegido se distingue de los otros`,
          c.adentro && (await corrido(pg)) <= 0 && c.on !== c.off && c.tapa, JSON.stringify(c));
        await captura(pg, `inmueble_ficha_${ancho}_${oscuro ? 'oscuro' : 'claro'}`);
      }
      await pg.setViewportSize({ width: 1360, height: 950 }); await pg.emulateMedia({ colorScheme: 'light' });
      // Otra computadora: el mismo administrador, otro navegador, ve lo guardado en el sistema.
      const ctx2 = await contexto(false), pg2 = await ctx2.newPage(); vigilar(pg2, 'otra computadora');
      await ingresar(pg2, USUARIO, CLAVE, '#expedientes'); await pg2.waitForTimeout(600);
      await abrirFicha(pg2, C);
      const oiOtra = await oiFicha(pg2);
      control('otra computadora: C dice «Tiene otro inmueble» con la nota y la fuente, y el control en ese estado', !!oiOtra && oiOtra.valor === 'Tiene otro inmueble · Otra parcela, según el informe (inventado)' && oiOtra.ops === 'Sin dato:false|No tiene otro inmueble:false|Tiene otro inmueble:true', JSON.stringify(oiOtra));
      await ctx2.close();

      // 8. Claro y oscuro, 1360 y 390: no se corre de costado; los colores de la marca, distintos en cada modo; nunca rojo.
      await abrirFicha(pg, A);
      await pg.click('#filas tr.det [data-pest="requisitos"]'); await pg.waitForTimeout(200);
      for (const [ancho, oscuro] of [[1360, false], [1360, true], [390, false], [390, true]]) {
        await pg.setViewportSize({ width: ancho, height: 900 }); await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' }); await pg.waitForTimeout(300);
        const c = await pg.evaluate(() => { const g = s => { const e = document.querySelector('#filas tr.det .ficha-req ' + s); return e ? getComputedStyle(e).backgroundColor : ''; };
          const li = document.querySelector('#filas tr.det .ficha-req li.rq'), est = li.querySelector('.rq-est').getBoundingClientRect(), h = li.querySelector('h4').getBoundingClientRect();
          const tl = document.querySelector('#filas tr.det .fi-tabs');
          return { tabsEntran: tl.scrollWidth <= tl.clientWidth + 1, fav: g('.rq-est.rq-a_favor'), rev: g('.rq-est.rq-a_revisar'), sin: g('.rq-est.rq-sin_dato'), apilado: est.bottom <= h.top + 2, adentro: [...document.querySelectorAll('#filas tr.det .ficha-req *')].every(e => e.getBoundingClientRect().right <= innerWidth + 1) }; });
        const esperado = oscuro ? ['rgb(26, 48, 73)', 'rgb(58, 47, 28)'] : ['rgb(211, 231, 248)', 'rgb(245, 235, 216)'];
        control(`a ${ancho} px${oscuro ? ' y en oscuro' : ''}: no se corre de costado, cada cosa adentro (las tres pestañas también); a favor celeste y a revisar dorado${ancho === 390 ? '; el estado arriba del requisito' : ''}`,
          (await corrido(pg)) <= 0 && c.adentro && c.tabsEntran && c.fav === esperado[0] && c.rev === esperado[1] && c.sin && (ancho === 390 ? c.apilado : !c.apilado), JSON.stringify(c));
        await captura(pg, `requisitos_${ancho}_${oscuro ? 'oscuro' : 'claro'}`);
      }
      // 8b. La lista con los cuadraditos: claro y oscuro, 1360 y 390 (en el teléfono, la fila es una tarjeta y entran sin romperla).
      for (let k = 0; k < 3 && await pg.$('#filas tr.det') && await pg.$('#btnVolver:not(.oculto)'); k++) { await pg.click('#btnVolver'); await pg.waitForTimeout(300); }
      await pg.fill('#buscar', ''); await pg.waitForTimeout(500);
      await esperar(pg, () => document.querySelectorAll('#filas .fila-req .rq-pt[data-estado]').length >= 35, null, 30000).catch(() => {});
      for (const [ancho, oscuro] of [[1360, false], [1360, true], [390, false], [390, true]]) {
        await pg.setViewportSize({ width: ancho, height: 900 }); await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' }); await pg.waitForTimeout(300);
        const c = await pg.evaluate(() => { const fs = [...document.querySelectorAll('#filas tr.fila .fila-req')];
          const col = k => { const e = document.querySelector(`#filas .fila-req .rq-pt.rq-${k}`); return e ? getComputedStyle(e).backgroundColor : ''; };
          return { n: fs.length, adentro: fs.every(f => { const t = f.closest('tr').getBoundingClientRect(), b = f.getBoundingClientRect(); return b.right <= t.right + 1 && b.left >= t.left - 1; }),
            unaLinea: fs.every(f => { const ps = [...f.querySelectorAll('.rq-pt')].map(p => p.getBoundingClientRect().top); return ps.length === 7 && ps.every(y => Math.abs(y - ps[0]) < 2); }),
            fav: col('a_favor'), rev: col('a_revisar'), rojo: [...document.querySelectorAll('#filas .fila-req .rq-pt')].some(p => /rgb\((1[5-9]\d|2\d\d), (\d|[1-6]\d), (\d|[1-6]\d)\)/.test(getComputedStyle(p).backgroundColor)) }; });
        const esperado = oscuro ? ['rgb(26, 48, 73)', 'rgb(58, 47, 28)'] : ['rgb(211, 231, 248)', 'rgb(245, 235, 216)'];
        control(`la lista a ${ancho} px${oscuro ? ' y en oscuro' : ''}: los siete cuadraditos en una línea, dentro de su fila (o tarjeta), a favor celeste, a revisar dorado, nunca rojo, sin correrse de costado`,
          c.n === 5 && c.adentro && c.unaLinea && c.fav === esperado[0] && c.rev === esperado[1] && !c.rojo && (await corrido(pg)) <= 0, JSON.stringify(c));
        await captura(pg, `lista_requisitos_${ancho}_${oscuro ? 'oscuro' : 'claro'}`);
      }
      await pg.setViewportSize({ width: 1360, height: 950 }); await pg.emulateMedia({ colorScheme: 'light' });

      // 9. Consulta: no tiene pestañas ni Requisitos.
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: 'consulta', nombre: 'Consulta de prueba', rol: 'veedor', clave: 'clave-de-consulta-1' }) }));
      const ctxC = await contexto(true), pgC = await ctxC.newPage(); vigilar(pgC, 'Consulta');
      await ingresar(pgC, 'consulta', 'clave-de-consulta-1', '#expedientes?req=REVISAR');
      await pgC.waitForSelector('#buscar', { state: 'visible' }); await pgC.waitForTimeout(600);
      const lC = await pgC.evaluate(() => ({ filas: document.querySelectorAll('#filas tr.fila').length, req: document.querySelectorAll('#filas .fila-req').length, grupo: !document.getElementById('grupoReq').classList.contains('oculto'), et: document.getElementById('etiquetasF').textContent, hash: location.hash }));
      control('Consulta no tiene los cuadraditos ni el filtro «Requisitos» (un enlace con req= no filtra nada)', lC.filas === 5 && !lC.req && !lC.grupo && !/Requisitos/.test(lC.et), JSON.stringify(lC));
      await pgC.fill('#buscar', A); await pgC.waitForTimeout(500);
      await pgC.click('#filas tr.fila >> nth=0');
      await pgC.waitForSelector('#filas tr.det', { timeout: 30000 });
      control('Consulta: el mismo resultado de A (la resolución leída en el disco): falta controlarla, y dónde está; sin botón', /^Falta controlarla contra el documento ?La resolución está en el disco de SIPO, pág\. 5\.$/.test(await loQueSigue(pgC) || ''), await loQueSigue(pgC));
      control('Consulta no tiene la pestaña Requisitos (ni pestañas: ve los datos)', !!(await pgC.$('#filas tr.det .fi-datos')) && !(await pgC.$('#filas tr.det [role="tab"]')) && !(await pgC.$('#filas tr.det .ficha-req')));
      const DtC = await datosFicha(pgC);
      control('Consulta no ve lo del disco: ni el titular registral, ni la afectación', !DtC['Afectación'] && DtC['Matrícula'] && DtC['Matrícula'].v === 'sin dato' && !JSON.stringify(DtC).includes(TITULAR), JSON.stringify(DtC['Matrícula']));
      // «Otro inmueble» en Consulta: el estado y la fuente, sin botones; el filtro sí (es un dato a la vista).
      await pgC.fill('#buscar', C); await pgC.waitForTimeout(500);
      await pgC.click('#filas tr.fila >> nth=0');
      await pgC.waitForSelector('#filas tr.det', { timeout: 30000 });
      const oiC = await pgC.evaluate(() => { const d = document.querySelector('#filas tr.det'), t = x => (x ? x.textContent : '').replace(/\s+/g, ' ').trim();
        const dt = [...d.querySelectorAll('.fi-datos dl.ficha-datos:not(.ficha-mas) > dt')].find(x => /Otro inmueble/.test(x.textContent)); if (!dt) return null; const dd = dt.nextElementSibling;
        return { valor: t(dd.querySelector('.df')), fuente: t(dd.querySelector('.df-pl')), botones: dd.querySelectorAll('button:not(.df):not(.df-ic), input, .oi-ctl').length };
      });
      control('Consulta ve «Otro inmueble» en solo lectura: el estado, la nota y la fuente («informe de titularidad registral (a mano)»), sin botones ni campos',
        !!oiC && oiC.valor === 'Tiene otro inmueble · Otra parcela, según el informe (inventado)' && oiC.fuente.startsWith('Fuente: ' + OIF) && oiC.botones === 0, JSON.stringify(oiC));
      await pgC.evaluate(() => { location.hash = '#expedientes?oi=SI'; }); await pgC.waitForTimeout(900);
      const fC = await pgC.evaluate(() => ({ filas: [...document.querySelectorAll('#filas tr.fila .nro')].map(b => b.textContent).join(), grupo: !document.getElementById('grupoOi').classList.contains('oculto') }));
      control('Consulta: el filtro «Otro inmueble» anda (oi=SI deja C) y el Excel de Consulta trae la columna', fC.grupo && fC.filas === C, JSON.stringify(fC));
      await ctxC.close();
    } catch (e) {
      control('la prueba terminó sin excepciones', false, e.stack || String(e));
      if (o.capturas) { try { fs.mkdirSync(o.capturas, { recursive: true }); await pg.screenshot({ path: path.join(o.capturas, 'falla.png'), fullPage: true }); } catch (x) { /* sin captura */ } }
    }
    control('fuera del sitio solo GitHub, las falsas de la API (el piloto) y de Catastro, y las letras y el mapa', red.every(h => [new URL(BASE).host, 'api.github.com', 'api.anthropic.com', 'idecor-ws.mapascordoba.gob.ar', 'fonts.googleapis.com', 'fonts.gstatic.com', 'wms.ign.gob.ar', 'server.arcgisonline.com', 'cdnjs.cloudflare.com'].includes(h)), [...new Set(red)].join(', '));
    control('sin errores de JavaScript', !errores.length, errores.slice(0, 6).join(' | '));
    const mal = resultados.filter(x => !x.ok);
    console.log(`\n${resultados.length - mal.length} de ${resultados.length} controles bien · Chromium ${nav.version()} · ${Math.round((Date.now() - t0) / 1000)} s`);
    if (mal.length) console.log('Fallaron:\n  ' + mal.map(x => x.nombre).join('\n  '));
    await nav.close();
    return mal.length ? 1 : 0;
  } finally { for (const d of temporales) fs.rmSync(d, { recursive: true, force: true }); }
}

if (require.main === module) {
  const tope = setTimeout(() => { console.error('La prueba pasó los 9 minutos: se corta.'); process.exit(1); }, 9 * 60 * 1000);
  tope.unref();
  main().then(c => process.exit(c)).catch(e => { console.error('No se pudo probar: ' + (e && e.stack || e)); process.exit(1); });
}
