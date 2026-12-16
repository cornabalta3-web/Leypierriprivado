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
 *   - los tres estados, y cada fuente con su rótulo y su página: el resultado (la estimación de la planilla), el
 *     emplazamiento sin respuesta (disco de SIPO), los documentos leídos por texto, lo leído con IA en el piloto (sin la
 *     lectura de Sonnet, que es para comparar), Catastro y el Padrón; «Ver la página» muestra esa página;
 *   - arriba, cuántos a favor, a revisar y sin dato, y la aclaración; nunca «cumple», «acredita», «aplicable» ni
 *     «posesión acreditada»; la pestaña dice cuántos quedan a revisar;
 *   - el dominio de la resolución leída en el disco (disco-8), en lo estimado: en «Datos», la cuenta (la planilla no la
 *     trae), la matrícula con el titular registral y la afectación, con «disco de SIPO, resolución, pág. N»; en
 *     Requisitos, la afectación como dato neutro en «Características del inmueble» y arriba «Titular registral: …
 *     (matrícula …)»; el filtro «Afectación» (afe= en la dirección) y la columna del Excel; Consulta no ve nada de eso;
 *   - las cifras del Resumen no cambian; Consulta no tiene la pestaña;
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
    const filas = [['NRO EXP SUAC', 'FECHA INGRESO', 'ANTIGUEDAD', 'ESTADO TRAMITE', 'INICIADOR', 'DOMICILIO PARCELA', 'CUENTA']];
    filas.push([A, '01/03/2012', 25, 'EN TRAMITE', NOMBRE, `${CALLE} ${PUERTA}`, null], [B, '01/03/2012', 25, 'EN TRAMITE', NOMBRE, `${CALLE} ${PUERTA}`, null],
      [C, '01/03/2012', null, 'EN TRAMITE', NOMBRE_C, 'Calle Supuesta 10', CUENTA_C], [Dx, '01/03/2024', 1, 'EN TRAMITE', NOMBRE, `${CALLE} ${PUERTA}`, null],
      [E5, '01/03/2012', null, 'EN TRAMITE', 'OTRO NOMBRE CUALQUIERA', null, null]);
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
        iconos: ts.filter(x => x.querySelector('use')).length, visible: !!(s && s.getClientRects().length), texto: t(s), cnt: [...s.querySelectorAll('.rq-cnt .rq-pill')].map(t), aviso: t(s.querySelector('.rq-aviso')),
        uest: t(s.querySelector('.rq-uest')), tit: t(s.querySelector('.rq-tit')), nota: t(s.querySelector('.fd-estado')),
        reqs: [...s.querySelectorAll('li.rq')].map(li => ({ k: li.dataset.req, estado: li.dataset.estado, pill: t(li.querySelector('.rq-est')), nombre: t(li.querySelector('h4')),
          ico: (li.querySelector('.rq-ic use') || { getAttribute: () => '' }).getAttribute('href'),
          ev: [...li.querySelectorAll('li.rq-ev')].map(e => ({ s: e.className.replace(/.*rq-ev-/, ''), t: t(e.querySelector('.rq-t')), f: (e.querySelector('.rq-src') ? [...e.querySelector('.rq-src').childNodes].filter(n => n.nodeName !== 'BUTTON').map(n => n.textContent).join('') : '').replace(/\s+/g, ' ').trim(), marca: (e.querySelector('.ico-r') || { getAttribute: () => '' }).getAttribute('aria-label'),
            ver: (b => b ? { n: Number(b.dataset.n), pag: Number(b.dataset.pag), dis: b.disabled, ojo: !!b.querySelector('use[href="#ic-ojo"]') } : null)(e.querySelector('button')) })) })) };
    });
    const req = (R0, k) => (R0.reqs.find(q => q.k === k) || { ev: [] });
    // Los renglones de «Datos» (los de arriba, sin «Más datos»): el valor y su fuente.
    const datosFicha = pg => pg.evaluate(() => { const out = {}, t = x => (x ? x.textContent : '').replace(/\s+/g, ' ').trim();
      document.querySelectorAll('#filas tr.det .fi-datos dl.ficha-datos:not(.ficha-mas) > dt').forEach(dt => { const dd = dt.nextElementSibling; out[t(dt)] = { v: t(dd.querySelector('.df') || dd), f: t(dd.querySelector('.df-pl')) }; });
      return out; });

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
      const resumenAntes = await tarjetas(pg);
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
      control('arriba: cuántos a favor, a revisar, con datos y sin dato, y la aclaración corta (el resultado sigue siendo el de la estimación; los demás requisitos, en el trámite)',
        Rq.cnt.join(' | ') === '4 a favor | 1 a revisar | 1 con datos | 1 sin dato' && /^Indicios para quien revisa: no deciden nada\. El resultado sigue siendo el de la estimación de la planilla; los demás requisitos se verifican en el trámite\./.test(Rq.aviso),
        Rq.cnt.join(' | ') + ' · ' + Rq.aviso);
      control('los siete requisitos en el orden de la ley, cada uno con su ícono y su estado en palabras', Rq.reqs.map(q => q.k).join() === PP.REQUISITOS.map(r => r.k).join() && Rq.reqs.every(q => q.ico && q.pill === PP.ESTADOS_REQUISITO[q.estado])
        && Rq.reqs.map(q => q.estado).join() === 'a_favor,a_favor,sin_dato,a_favor,a_favor,a_revisar,con_datos', Rq.reqs.map(q => q.k + ':' + q.estado).join(' '));
      const ant = req(Rq, 'ANTIGUEDAD').ev, cau = req(Rq, 'CAUSA_LICITA').ev, casa = req(Rq, 'CASA_HABITACION').ev, car = req(Rq, 'CARACTERISTICAS_INMUEBLE').ev, urb = req(Rq, 'URBANO_EDIFICADO').ev, otros = req(Rq, 'OTROS_INMUEBLES').ev;
      control('antigüedad, a favor: el resultado de siempre con su fuente («planilla SIA (estimado)»), y el documento más antiguo, leído por texto, con su página y el ojo',
        ant[0] && /^Elegible \(estimado\): posee desde 1987, antes (del corte|de la fecha límite) \(\d\d\/\d\d\/\d{4}\)$/.test(ant[0].t) && ant[0].f === 'planilla SIA (estimado)' && !ant[0].ver && ant[0].marca === 'a favor'
        && ant.some(e => /^El documento más antiguo: Boleto de compraventa, de 12\/05\/1997, anterior (al corte|a la fecha límite) \(\d\d\/\d\d\/\d{4}\) \(2 de 2 con fecha, antes\)$/.test(e.t) && e.f === 'documento leído por texto, pág. 2' && e.ver && e.ver.pag === 2 && e.ver.ojo && !e.ver.dis),
        JSON.stringify(ant));
      control('causa lícita, a favor: el boleto, que menciona a quien inició el trámite, «documento leído por texto, pág. 2»; la lectura de Sonnet (en contra) no aparece',
        cau.length === 1 && cau[0].s === 'a_favor' && /^Boleto de compraventa, 12\/05\/1997 · menciona a quien inició el trámite; menciona el inmueble$/.test(cau[0].t) && cau[0].f === 'documento leído por texto, pág. 2', JSON.stringify(cau));
      control('casa habitación, a favor: la factura del servicio a su nombre y en el inmueble, pág. 3', casa.length === 1 && casa[0].s === 'a_favor' && /^Factura o certificado de un servicio, \d\d\/\d\d\/1998 · menciona a quien inició el trámite; menciona el inmueble$/.test(casa[0].t)
        && casa[0].f === 'documento leído por texto, pág. 3' && casa[0].ver.pag === 3, JSON.stringify(casa));
      control('características, con datos: el plano, neutro, y «sin juzgar si alcanzan» una sola vez, debajo del título', car.length === 2 && car[0].s === 'neutro' && /^Plano o croquis/.test(car[0].t) && !/sin juzgar si alcanza/.test(car[0].t) && car[0].marca === 'dato, sin juzgar' && car[0].f === 'documento leído por texto, pág. 4', JSON.stringify(car));
      // El dominio de la resolución leída en el disco (disco-8): la afectación como dato neutro, y el titular registral arriba.
      control('características: la afectación del disco, neutra, con su fuente y su página («Afectación total del inmueble inscripto», disco de SIPO, pág. 5, con el ojo)',
        car[1] && car[1].s === 'neutro' && car[1].t === 'Afectación total del inmueble inscripto' && car[1].marca === 'dato, sin juzgar' && car[1].f === 'disco de SIPO, resolución, pág. 5' && car[1].ver && car[1].ver.pag === 5, JSON.stringify(car[1]));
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

      // 4. B: el emplazamiento sin respuesta (a revisar, con la página) y la oposición; la última pestaña queda elegida.
      await abrirFicha(pg, B);
      Rq = await requisitos(pg);
      const antB = req(Rq, 'ANTIGUEDAD'), pub = req(Rq, 'PUBLICA_PACIFICA_CONTINUA');
      control('el próximo expediente abre en la última pestaña elegida (Requisitos)', Rq.sel.join() === 'requisitos' && Rq.visible, Rq.sel.join());
      control('B: antigüedad a revisar (elegible por la estimación y emplazado sin respuesta: contradictorio), con «disco de SIPO, pág. 4» y el ojo',
        antB.estado === 'a_revisar' && antB.ev[0].s === 'a_favor' && antB.ev.some(e => e.s === 'en_contra' && e.t === 'La UEST emplazó por falta de documentación de la posesión, sin respuesta' && e.f === 'disco de SIPO, pág. 4' && e.ver && e.ver.pag === 4),
        JSON.stringify(antB));
      control('B: pública, pacífica y continua a revisar, por la oposición leída por texto (pág. 2)', pub.estado === 'a_revisar' && pub.ev.some(e => e.s === 'en_contra' && /^Oposición o mediación/.test(e.t) && e.f === 'documento leído por texto, pág. 2'), JSON.stringify(pub));
      control('B: la pestaña dice cuántos a revisar', /^Requisitos2, 2 a revisar$/.test(Rq.tabs[1]) && Rq.cnt[1] === '2 a revisar', Rq.tabs[1]);

      // 5. E: nada → los siete sin dato, sin cifra en la pestaña. D: sin PDF, no elegible → antigüedad a revisar.
      await abrirFicha(pg, E5);
      Rq = await requisitos(pg);
      control('E (sin fecha, sin nada en el disco ni en los registros): los siete «Sin dato», sin indicios, y la pestaña sin cifra', Rq.reqs.every(q => q.estado === 'sin_dato' && !q.ev.length) && Rq.cnt.join(' | ') === '0 a favor | 0 a revisar | 7 sin dato' && Rq.tabs[1] === 'Requisitos', Rq.cnt.join(' | ') + ' · ' + Rq.tabs[1]);
      await abrirFicha(pg, Dx);
      Rq = await requisitos(pg);
      const antD = req(Rq, 'ANTIGUEDAD');
      control('D (no elegible, sin PDF en el disco): antigüedad a revisar con el resultado y su fuente, y una línea dice que no está entre lo mirado',
        antD.estado === 'a_revisar' && /^No elegible \(estimado\): posee desde 2023, después (del corte|de la fecha límite)/.test(antD.ev[0].t) && antD.ev[0].f === 'planilla SIA (estimado)'
        && Rq.nota === 'No está entre lo mirado del disco: solo lo que está en Datos.' && Rq.reqs.filter(q => q.k !== 'ANTIGUEDAD').every(q => q.estado === 'sin_dato'), JSON.stringify(antD) + ' · ' + Rq.nota);

      // 6. Las cifras del Resumen no cambian.
      await pg.evaluate(() => { location.hash = '#resumen'; }); await pg.waitForTimeout(700);
      const resumenDespues = await tarjetas(pg);
      control('las cifras del Resumen son las mismas antes de mirar el disco y después de la pestaña', resumenAntes && resumenAntes === resumenDespues && /5 expedientes/.test(resumenAntes + await pg.evaluate(() => document.getElementById('avisoCorte').textContent)),
        resumenDespues.slice(0, 160));

      // 7. C: Catastro y el Padrón (lo que ya está en Datos).
      await abrirFicha(pg, C);
      Rq = await requisitos(pg);
      const urbC = req(Rq, 'URBANO_EDIFICADO'), carC = req(Rq, 'CARACTERISTICAS_INMUEBLE'), otC = req(Rq, 'OTROS_INMUEBLES');
      control('Catastro: la parcela edificada → urbano y edificado a favor; la superficie → características, neutro (con datos); el Padrón con el nombre y sin resolución → otros inmuebles a revisar',
        urbC.estado === 'a_favor' && urbC.ev[0].t === 'Parcela edificada (62 m² construidos)' && urbC.ev[0].f === 'Catastro' && carC.estado === 'con_datos' && carC.ev[0].t === '410 m² de tierra'
        && otC.estado === 'a_revisar' && otC.ev[0].f === 'Padrón del Registro' && /puede ser un homónimo u otro inmueble$/.test(otC.ev[0].t)
        && Rq.reqs.filter(q => !['URBANO_EDIFICADO', 'CARACTERISTICAS_INMUEBLE', 'OTROS_INMUEBLES'].includes(q.k)).every(q => q.estado === 'sin_dato'), JSON.stringify([urbC, carC, otC]));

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

      // 8. Claro y oscuro, 1360 y 390: no se corre de costado; los colores de la marca, distintos en cada modo; nunca rojo.
      await abrirFicha(pg, A);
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
      await pg.setViewportSize({ width: 1360, height: 950 }); await pg.emulateMedia({ colorScheme: 'light' });

      // 9. Consulta: no tiene pestañas ni Requisitos.
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: 'consulta', nombre: 'Consulta de prueba', rol: 'veedor', clave: 'clave-de-consulta-1' }) }));
      const ctxC = await contexto(true), pgC = await ctxC.newPage(); vigilar(pgC, 'Consulta');
      await ingresar(pgC, 'consulta', 'clave-de-consulta-1', '#expedientes');
      await pgC.waitForSelector('#buscar', { state: 'visible' });
      await pgC.fill('#buscar', A); await pgC.waitForTimeout(500);
      await pgC.click('#filas tr.fila >> nth=0');
      await pgC.waitForSelector('#filas tr.det', { timeout: 30000 });
      control('Consulta no tiene la pestaña Requisitos (ni pestañas: ve los datos)', !!(await pgC.$('#filas tr.det .fi-datos')) && !(await pgC.$('#filas tr.det [role="tab"]')) && !(await pgC.$('#filas tr.det .ficha-req')));
      const DtC = await datosFicha(pgC);
      control('Consulta no ve lo del disco: ni el titular registral, ni la afectación', !DtC['Afectación'] && DtC['Matrícula'] && DtC['Matrícula'].v === 'sin dato' && !JSON.stringify(DtC).includes(TITULAR), JSON.stringify(DtC['Matrícula']));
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
