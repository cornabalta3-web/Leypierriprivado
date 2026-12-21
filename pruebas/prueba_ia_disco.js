#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de la lectura con IA de las resoluciones encontradas en el disco
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_ia_disco.js — desde el 21/12/2026 (pedido de Balta) la caja «Disco» lee con IA las resoluciones que el
 * diagnóstico encontró: las que el texto no leyó enteras (lee) dan el resultado del expediente, leído y sin controlar; las
 * leídas enteras por texto con la fecha se vuelven a leer (ctl) y, si coinciden, quedan controladas con IA; si no, con dudas
 * hasta que alguien elija en la ficha cuál vale. Todo inventado: los expedientes de pruebas/generar_expedientes.js (los
 * casos fijos), una planilla armada, un GitHub falso y la API de Anthropic FALSA (respuestas inventadas, con usage). Algunas
 * resoluciones leídas enteras se hacen pasar por incompletas (el escaneo malo) en el mensaje del proceso del disco.
 *
 * Qué controla:
 *   - en Node: las dos colas (colaIADisco), lo que se guarda de una respuesta (interpretarIADisco: nada de nombres ni del
 *     DNI), la doble lectura (coincideIAD), registroDelDisco con lo leído con IA y con el control, planillaEnVista (la
 *     doble lectura que coincide no lleva el borde), el costo y el punto 19 con controlResumen;
 *   - en Chromium: solo las páginas de la resolución ubicada, como JPEG al tope, con Haiku 5.5, esfuerzo bajo, sin
 *     pensamiento y las instrucciones con AGREGADO_UBICADA; el diálogo (tope US$ 15, límite de gasto) y que Cancelar no
 *     manda nada; el tope chico frena; «Pausar» y «Seguir»; 429 y 529 esperan sin pagar dos veces; sin crédito pausa con el
 *     motivo; varios a la vez (no más de tres); al recargar no se vuelve a pagar nada;
 *   - el resultado: lo leído con IA pasa de estimado a leído, la doble lectura que coincide queda controlada con IA, la que
 *     no, con dudas y en la lista para controlar (primero), y «Vale la de la IA» la deja controlada con la fecha de la IA;
 *     se publica cifrado en datos/disco_resultados.enc; lo guardado en la rama «disco», cifrado;
 *   - la lista, la ficha, el Excel; la línea de la caja y el punto 19 del resumen;
 *   - con la declaración jurada leída por texto (datos/disco_ddjj.enc): lo que la tenía pasa de «declarado» a «leído» cuando
 *     la IA lee la resolución (manda la resolución), y la doble lectura nunca va con la declaración;
 *   - Consulta y otra computadora de administración (sin el disco) ven lo mismo;
 *   - claro y oscuro, 1360 y 390 px, sin salirse de la pantalla y sin errores de JavaScript.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_ia_disco.js [--sitio <carpeta>] [--capturas <carpeta>] [--ver]
 * Necesita Playwright con su Chromium, instalado aparte (ver pruebas/prueba_panel_disco.js). Termina con 0 si pasan todos
 * los controles, con 1 si alguno falla, con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const XLSX = require('xlsx');
const P = require('../pierri_core.js');
const D = require('../pierri_disco.js');
const S = require('../pierri_sia.js');
const B = require('../pierri_base.js');
const PP = require('../pierri_piloto.js');
const T = require('../pierri_tomos.js');
const G8 = require('./generar_expedientes.js');
const { githubFalso, ganchos, cargarPlaywright, listarLocal } = require('./prueba_panel_disco.js');

const R = path.resolve(__dirname, '..');
const USUARIO = 'admin', CLAVE = 'clave-de-prueba-1';
const GEN = { semilla: 1, primero: 2504 };
// Los casos cuya resolución se lee entera por texto, con la fecha (como en prueba_resultado_disco.js). De esos, los de
// INCOMPLETAS se hacen pasar por leídos a medias (el escaneo malo): van a la IA para leerlos; los demás, a la doble lectura.
const LEIDOS = ['RES_FINAL', 'RES_MEDIO', 'CEDULA', 'SOLO_RES_OCR', 'CON_TRAMITE', 'RES_TRES_PAGINAS', 'RES_DORSO', 'PARTIDO', 'RES_CORTA', 'RES_CORTA_SIN_DJ'];
const INCOMPLETAS = ['RES_MEDIO', 'CON_TRAMITE', 'RES_TRES_PAGINAS', 'RES_CORTA'];
const ANTIGUEDAD = { RES_FINAL: 25, RES_MEDIO: 30, CEDULA: 21, SOLO_RES_OCR: 4, CON_TRAMITE: 10, RES_TRES_PAGINAS: 22, RES_DORSO: 3, PARTIDO: 2, RES_CORTA: 5, RES_CORTA_SIN_DJ: 15 };
const CORTE = '2006-01-01';
const CFG = { regla: 'CORTE_FIJO', fechaCorte: CORTE, margenBordeMeses: 12 };
const MARCA = 'INSTRUCCIONES-INVENTADAS-DE-PRUEBA';
const LEGIBLE_GH = /PRUEBA|INVENTAD|BOLETA|Resoluci|RESOLUCI|posesi|"fecha|EXPEDIENTES|\.pdf|lee\||ctl\|/;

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
const restar = (dma, n) => { const [d, m, a] = dma.split('/'); return `${Number(a) - n}-${m}-${d}`; };
/** Ancho y alto de un JPEG (el marcador SOF). */
function dimsJPEG(b) {
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xFF) { i++; continue; }
    const m = b[i + 1], largo = b.readUInt16BE(i + 2);
    if (m >= 0xC0 && m <= 0xC3) return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
    i += 2 + largo;
  }
  return null;
}

// ───────────────────────────── En Node ─────────────────────────────
function enNode() {
  const deps = { D, P, Dc: require('../pierri_documentos.js') };
  const res = o => Object.assign({ lectura: 'completa', tipo: 'INSCRIPCION', con_fecha: true, ordena: true, desde: 3, hasta: 4 }, o);
  const regs = [
    { ruta: 'E/0535-000001-2005', estado: 'ok', expediente: '0535-000001/2005', paginas: 10, v: D.VERSION_REGLAS, resolucion: res({ posesion: { fecha_inicio_declarada: '1995-03-10', pagina: 4 } }) },
    { ruta: 'E/0535-000002-2005_1.pdf', estado: 'ok', expediente: '0535-000002/2005', paginas: 7, v: D.VERSION_REGLAS },
    { ruta: 'E/0535-000002-2005_2.pdf', estado: 'ok', expediente: '0535-000002/2005', paginas: 5, v: D.VERSION_REGLAS, resolucion: res({ lectura: 'incompleta', tipo: null, con_fecha: false, desde: 1, hasta: 3 }) },
    { ruta: 'E/0535-000003-2005', estado: 'ok', expediente: '0535-000003/2005', paginas: 9, v: D.VERSION_REGLAS, resolucion: res({ lectura: 'incompleta', tipo: 'SUSPENDE', ordena: false }) },
    { ruta: 'E/0535-000004-2005', estado: 'ok', expediente: '0535-000004/2005', paginas: 30, v: D.VERSION_REGLAS, resolucion: res({ lectura: 'incompleta', tipo: 'INSCRIPCION', desde: 10, hasta: 25 }) },
    { ruta: 'E/0535-000005-2005', estado: 'ok', expediente: '0535-000005/2005', paginas: 9, v: D.VERSION_REGLAS },
  ];
  const c = PP.colaIADisco(regs, deps), id = x => c.find(it => it.id === x);
  const a = id('lee|0535-000002/2005'), b = id('lee|0535-000004/2005'), k = id('ctl|0535-000001/2005');
  control('colaIADisco: primero las que el texto no leyó enteras (sin la que suspende), con las páginas de la resolución en el expediente entero (hasta 8); después la doble lectura con la fecha del texto',
    c.length === 3 && c[0].tipo === 'lee' && c[2].tipo === 'ctl' && a && a.enviar.join() === '8,9,10' && a.clase === 'res' && b && b.enviar.length === 8 && b.enviar[0] === 10
      && k && k.enviar.join() === '3,4' && k.textoFecha === '1995-03-10' && k.clase === 'control' && !id('lee|0535-000003/2005') && JSON.stringify(c) === JSON.stringify(PP.colaIADisco(regs, deps)),
    JSON.stringify(c.map(x => [x.id, x.enviar.join('.')])));
  const resp = t => ({ content: [{ type: 'text', text: t }], stop_reason: 'end_turn' });
  const x = PP.interpretarIADisco(resp(JSON.stringify({ tipo_documento: 'RESOLUCION_INSCRIPCION', rogantes: [{ apellido_nombre: 'PRUEBA INVENTADA', dni: '12345678' }],
    posesion: { fecha_referencia: '2012-05-01', antiguedad_anios: 20, frase: 'veinte años' }, _hay_resolucion: true, _pagina_posesion: 2, _paginas_resolucion: [1, 3] })), a, deps);
  const g = JSON.stringify(x);
  control('lo que se guarda de una respuesta: la fecha, su precisión y su origen, la página, las de la resolución y el tipo; ni el nombre, ni el DNI, ni la frase',
    x.util && x.lectura.f === '1992-05-01' && x.lectura.o === 'antiguedad_y_referencia' && x.lectura.g === 9 && x.lectura.r.join() === '8,10' && x.lectura.t === 'INSCRIPCION' && x.lectura.hay
      && !/PRUEBA|12345678|frase|veinte/.test(g), g);
  const sin = PP.interpretarIADisco(resp('{"_hay_resolucion": false}'), a, deps), mal = PP.interpretarIADisco(resp('no es JSON'), a, deps);
  control('sin la resolución en esas páginas, y la respuesta inválida, quedan como tales', sin.lectura.hay === false && !sin.util && mal.falla === 'invalida');
  const lado = f => (f < CORTE ? 'ELEGIBLE' : 'NO_ELEGIBLE');
  control('la doble lectura: coincide con el mismo año y mes y el mismo resultado; no, con otro mes o del otro lado del corte',
    PP.coincideIAD('1995-03-10', '1995-03-01', lado) && !PP.coincideIAD('1995-03-10', '1995-04-10', lado) && !PP.coincideIAD('2005-12-31', '2006-01-01', lado) && !PP.coincideIAD('1995-03-10', null, lado));
  const f = { expediente: S.canonExpediente('0999-500001/2010'), fecha_ingreso: '2012-03-01', antiguedad: 3, estado: 'EN TRAMITE' };
  const ri = S.registroDelDisco(f, { f: '1990-06-01', p: 'fecha', o: 'fecha_inicio_declarada', t: 'INSCRIPCION', g: 5, d: 4, h: 6, ia: 1, v: PP.VERSION_IAD }, CFG, null, {});
  const ok = S.registroDelDisco(f, { f: '1990-06-01', p: 'fecha', t: 'INSCRIPCION', c: { f: '1990-06-20', p: 'fecha', g: 4, e: '2026-12-21T10:00:00Z' } }, CFG, null, {});
  const no = S.registroDelDisco(f, { f: '1990-06-01', p: 'fecha', t: 'INSCRIPCION', c: { f: '2008-02-01', p: 'fecha', g: 4 } }, CFG, null, {});
  control('registroDelDisco: lo leído con IA va con su criterio y la marca; el control que coincide no deja dudas; el que no, con dudas y las dos lecturas',
    ri && ri.disco.ia && ri.derivado.posesion_criterio === 'DISCO_SIPO_IA' && P.clasificar(ri.derivado) === 'ELEGIBLE' && ri.disco.global === 5
      && ok.control_ia.coincide && !ok.derivado.revisar && no.control_ia && !no.control_ia.coincide && no.derivado.revisar && no.control_ia.ia.posee_desde === '2008-02-01'
      && no.control_ia.diferencias.map(z => z.campo).join() === 'posee_desde,clasificacion' && /^texto e IA no coinciden/.test(no.derivado.motivos_revision[0])
      && S.registroDelDisco(f, { f: '1083-01-01', p: 'fecha', ia: 1 }, CFG, null, {}) === null, JSON.stringify(no.derivado.motivos_revision));
  // planillaEnVista, tomada de pierri_web.js: la doble lectura que coincide no lleva el borde.
  const w = fs.readFileSync(path.join(R, 'web', 'pierri_web.js'), 'utf8'), i = w.indexOf('  function planillaEnVista('), j = w.indexOf('\n  }\n', i) + 4;
  const planillaEnVista = new Function('window', 'ubicarPorLocalidadRapido', w.slice(i, j) + '\nreturn planillaEnVista;')({ PierriCore: P, PierriSIA: S, PierriBase: B }, () => false);
  const ex = [1, 2].map(n => S.canonExpediente(`0999-50002${n}/2010`));
  const pub = { en: '2026-12-21T10:00:00Z', exp: { [ex[0]]: { f: '2005-06-01', p: 'fecha', t: 'INSCRIPCION', c: { f: '2005-06-11', p: 'fecha', g: 2 } }, [ex[1]]: { f: '2005-06-01', p: 'fecha', t: 'INSCRIPCION' } } };
  const v = planillaEnVista([], { filas: ex.map(e => ({ expediente: e, fecha_ingreso: '2012-03-01', antiguedad: 3, estado: 'EN TRAMITE' })) }, CFG, null, {}, null, pub, {});
  const r0 = v.registros.find(r => r.derivado.expediente === ex[0]), r1 = v.registros.find(r => r.derivado.expediente === ex[1]);
  control('planillaEnVista: en el borde, la que coincide en la doble lectura queda sin el «caso borde»; la que no se controló lo lleva',
    r0 && r0.control_ia.coincide && !r0.derivado.revisar && r1 && r1.derivado.revisar && r1.derivado.motivos_revision.some(m => /^caso borde/.test(m)));
  const mx = PP.costoMaximoIAD({ enviar: [1, 2, 3, 4, 5, 6, 7, 8] }, PP.MODELO_PILOTO, 3000);
  const cs = T.cuerpoImagenes(['eA=='], PP.MODELO_PILOTO, 's', 'u', PP.MAX_TOKENS_IAD, { esfuerzo: PP.ESFUERZO_PILOTO, pensamiento: PP.PENSAMIENTO_IAD });
  control('Haiku 5.5, esfuerzo bajo, sin pensamiento, 3.000 de salida como mucho; lo más que puede costar un pedido de 8 páginas, menos de un centavo y medio; tope US$ 15',
    PP.MODELO_PILOTO === T.MODELO_DISCO && cs.output_config.effort === 'low' && cs.thinking.type === 'disabled' && cs.max_tokens === 3000 && mx > 0.002 && mx < 0.015 && PP.TOPE_USD_IAD === 15,
    `máximo por pedido US$ ${mx.toFixed(4)}`);
  const items = [Object.assign({}, a, { id: 'lee|x' }), Object.assign({}, k, { id: 'ctl|y' })];
  const inf = PP.informeIADisco(items, { 'lee|x': { estado: 'respondido', lectura: { hay: true, f: '1992-05-01' }, u: [9000, 300, 0, 0], usd: 0.002 },
    'ctl|y': { estado: 'respondido', lectura: { hay: true, f: '2008-01-01' }, u: [4000, 200, 0, 0], usd: 0.001 } }, { ladoDe: lado, pasaron: 1, cambian: 0 });
  const texto = 'RESUMEN\n\n19. Lectura con IA\n' + PP.lineasIADisco(inf).join('\n');
  control('el punto 19 lleva solo cifras y pasa el control del resumen; con una fecha, el control lo frena', D.controlResumen(texto).ok && !D.controlResumen(texto + '\n- 12/03/1990').ok
    && /no coinciden 1/.test(texto) && /pasaron de estimado a leído con IA 1/.test(texto), PP.lineasIADisco(inf).slice(1, 3).join(' | '));
}

/** La cuenta aparte, como en prueba_resultado_disco.js: de cada expediente de la planilla, qué caso es y lo que estima la planilla. */
function casos(man) {
  const out = { exps: [], porCaso: new Map(), estima: new Map(), desestima: null };
  for (const e of new Set(man.archivos.map(a => a.expediente).filter(Boolean))) {
    const a = man.archivos.find(x => x.expediente === e && LEIDOS.includes(x.caso) && x.posesion) || man.archivos.find(x => x.expediente === e);
    out.exps.push(e); out.estima.set(e, restar('01/03/2012', ANTIGUEDAD[a.caso] || 10));
    if (LEIDOS.includes(a.caso) && a.posesion) out.porCaso.set(a.caso, { e, fecha: restar(a.posesion.al, a.posesion.anios) });
    if (a.caso === 'DESESTIMA') out.desestima = e;
  }
  return out;
}

async function main() {
  const o = opciones();
  enNode();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: ver el comentario de arriba de pruebas/prueba_panel_disco.js.'); return 2; }
  const temporales = [];
  const tmp = n => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-iadisco-' + n + '-')); temporales.push(d); return d; };
  const t0 = Date.now();
  try {
    const dirGen = path.join(tmp('pdf'), 'fijos');
    const man = await G8.generar(Object.assign({ salida: dirGen }, GEN));
    const locales = listarLocal(dirGen, '', []);
    const C = casos(man);
    const incompletas = INCOMPLETAS.map(k => C.porCaso.get(k).e), controladas = LEIDOS.filter(k => !INCOMPLETAS.includes(k)).map(k => C.porCaso.get(k).e);
    let sitio = o.sitio;
    if (!sitio) { sitio = path.join(tmp('sitio'), 'sitio'); execFileSync(process.execPath, [path.join(R, 'armar_web.js'), '--salida', sitio], { cwd: R, stdio: 'pipe' }); }
    const { owner: OWNER, repo: REPO } = JSON.parse((fs.readFileSync(path.join(sitio, 'index.html'), 'utf8').match(/window\.PIERRI_WEB_REPO = (\{[^<]*?\});/) || [])[1]);
    const BASE = `https://${OWNER}.github.io/${REPO}/`;
    const G = githubFalso(OWNER, REPO);
    const filas = [['NRO EXP SUAC', 'FECHA INGRESO', 'ANTIGUEDAD', 'ESTADO TRAMITE', 'INICIADOR', 'LOCALIDAD', 'DEPARTAMENTO']];
    for (const e of C.exps) {
      const a = man.archivos.find(x => x.expediente === e && LEIDOS.includes(x.caso) && x.posesion) || man.archivos.find(x => x.expediente === e);
      filas.push([e, '01/03/2012', ANTIGUEDAD[a.caso] || 10, 'EN TRAMITE', 'PRUEBA INVENTADO', 'COSQUIN', 'PUNILLA']);
    }
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'SIA');
    const rutaSia = path.join(tmp('xlsx'), 'planilla_inventada.xlsx');
    fs.writeFileSync(rutaSia, XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }));
    console.log(`Prueba de la lectura con IA de las resoluciones: ${man.archivos.length} archivos inventados, ${C.exps.length} expedientes · ${BASE}`);

    // ── La API de Anthropic, falsa. Las respuestas dependen de cuál de la cola es (va de a uno, salvo al final). ──
    // lee: 0 → una fecha del otro lado del corte que la planilla; 1 → la resolución no estaba; 2 → el año 1083 (imposible);
    //      3 → una fecha. ctl: 0 a 2 → la misma fecha que el texto; 3 → otra, del otro lado (desacuerdo); 4 y 5 → sin fecha.
    const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-expose-headers': '*' };
    const API = { pedidos: [], respuestas: [], fallar: [], demora: 0, cola: [], hechos: new Set(), enVuelo: 0, maxEnVuelo: 0, pausarTras: null, pausar: null };
    const FECHA_LEE = { 0: null, 3: '1994-08-15' };
    function respuestaPara(it) {
      const pos = f => ({ tipo_documento: 'RESOLUCION_INSCRIPCION', rogantes: [{ apellido_nombre: 'PRUEBA INVENTADA', dni: '12345678' }], posesion: { fecha_inicio_declarada: f }, _hay_resolucion: true, _pagina_posesion: 1, _paginas_resolucion: [1, it.enviar.length] });
      const k = API.cola.filter(x => x.tipo === it.tipo).indexOf(it);
      if (it.tipo === 'lee') {
        if (k === 0) return pos(FECHA_LEE[0]);
        if (k === 1) return { _hay_resolucion: false };
        if (k === 2) return pos('1083-01-01');
        return pos(FECHA_LEE[3]);
      }
      if (k <= 2) return pos(it.textoFecha);
      if (k === 3) return pos(it.textoFecha < CORTE ? '2009-04-01' : '1990-04-01');
      return { tipo_documento: 'RESOLUCION_INSCRIPCION', _hay_resolucion: true, _pagina_posesion: null, posesion: {} };
    }
    async function rutaAPI(route) {
      const q = route.request(), u = new URL(q.url());
      const json = (status, cuerpo, h) => route.fulfill({ status, headers: Object.assign({ 'content-type': 'application/json' }, CORS, h || {}), body: JSON.stringify(cuerpo) }).catch(() => {});
      if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' }).catch(() => {});
      if (u.pathname !== '/v1/messages') return json(404, { type: 'error' });
      const b = JSON.parse(q.postData()), cont = b.messages[0].content, imagenes = cont.filter(c => c.type === 'image');
      const ped = { modelo: b.model, tipos: [...new Set(cont.map(c => c.type))], n: imagenes.length, medias: [...new Set(imagenes.map(c => c.source.media_type))],
        dims: imagenes.map(c => dimsJPEG(Buffer.from(c.source.data, 'base64'))), esfuerzo: b.output_config && b.output_config.effort, pensamiento: b.thinking ? b.thinking.type : null,
        max: b.max_tokens, muestreo: ['temperature', 'top_p', 'top_k'].filter(k => k in b), sistema: b.system[0].text.includes(MARCA), usuario: cont.filter(c => c.type === 'text').map(c => c.text).join('\n'), estado: null };
      API.pedidos.push(ped);
      if (API.fallar.length) { const f = API.fallar.shift(); ped.estado = f.status; return json(f.status, f.body, f.headers); }
      API.enVuelo++; API.maxEnVuelo = Math.max(API.maxEnVuelo, API.enVuelo);
      // El que sigue sin responder, en el orden de la cola (de a uno: el mismo que mandó la página).
      const it = API.cola.find(x => !API.hechos.has(x.id));
      if (it) API.hechos.add(it.id);
      ped.id = it ? it.id : null; ped.esperadas = it ? it.enviar.length : null;
      // «Pausar» justo después de este (de a uno: no se manda el que sigue).
      if (it && it.id === API.pausarTras && API.pausar) { API.pausarTras = null; await API.pausar(); }
      if (API.demora) await new Promise(ok => setTimeout(ok, API.demora));
      API.enVuelo--;
      const usage = { input_tokens: imagenes.length * 1550 + 900, output_tokens: 260, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
      ped.estado = 200; API.respuestas.push(ped);
      return json(200, { id: 'msg_prueba', type: 'message', role: 'assistant', model: b.model, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(it ? respuestaPara(it) : {}) }], usage });
    }

    const nav = await pw.chromium.launch({ headless: !o.ver });
    const red = [], errores = [];
    const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
    async function contexto(oscuro, ancho) {
      const ctx = await nav.newContext({ viewport: { width: ancho || 1360, height: 950 }, colorScheme: oscuro ? 'dark' : 'light', acceptDownloads: true });
      ctx.on('request', q => { if (/^https?:/.test(q.url())) red.push(new URL(q.url()).host); });
      await ctx.route('**/*', r => r.abort());
      await ctx.route(BASE + '**', route => {
        const u = new URL(route.request().url()), rel = decodeURIComponent(u.pathname.slice(`/${REPO}/`.length)) || 'index.html';
        if (rel.startsWith('datos/')) { const b = G.archivoEn('main', rel); return b == null ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }, body: b }); }
        const [raiz, f] = rel.startsWith('__pdf/') ? [dirGen, path.join(dirGen, rel.slice(6))] : [sitio, path.join(sitio, rel)];
        if (!f.startsWith(raiz + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, headers: { 'content-type': TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream' }, body: fs.readFileSync(f) });
      });
      await ctx.route('https://api.github.com/**', G.ruta);
      await ctx.route('https://api.anthropic.com/**', rutaAPI);
      await ctx.addInitScript(ganchos);
      // El escaneo malo, inventado: la resolución de esos expedientes le llega a la página como leída a medias (sin la fecha).
      await ctx.addInitScript(lista => {
        window.__pilotoPrueba = { esperas: [60, 60, 60, 60, 60, 60] };
        window.__iaDiscoPrueba = { paralelo: 1 };
        window.__discoSistemaPrueba = { iaDiscoMs: 1500, pilotoMs: 1500 };
        const W = window.Worker;
        if (W) window.Worker = class extends W {
          constructor(u, op) {
            super(u, op);
            this.addEventListener('message', e => {
              const m = e.data;
              if (!m || m.de !== 'disco' || m.tipo !== 'registro' || !m.registro || !lista.includes(m.registro.expediente) || !m.registro.resolucion) return;
              const r = m.registro.resolucion;
              r.lectura = 'incompleta'; r.con_fecha = false; delete r.posesion; delete r.dominio;
            });
          }
        };
      }, incompletas);
      return ctx;
    }
    const vigilar = (pg, quien) => {
      pg.on('pageerror', e => errores.push(`${quien}, página: ${e.message}`));
      pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_ABORTED/.test(m.text())) errores.push(`${quien}, consola: ${m.text()}`); });
      pg.on('worker', w => w.on('console', m => { if (m.type() === 'error') errores.push(`${quien}, proceso: ${m.text()}`); }));
      pg.on('dialog', d => d.accept());
    };
    const foto = pg => pg.evaluate(() => window.PIERRI_WEB.disco.foto());
    const esperar = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 180000, polling: 100 });
    async function ingresar(pg, usuario, clave) {
      await pg.goto(BASE + 'index.html');
      await pg.waitForSelector('#ingForm:not(.oculto), #pieUsuario:not(.oculto)', { timeout: 60000 });
      if (await pg.$('#ingForm:not(.oculto)')) {
        await pg.fill('#ingUsuario', usuario); await pg.fill('#ingClave', clave);
        if (await pg.$('#ingRecordar')) await pg.setChecked('#ingRecordar', false);
        await pg.click('#btnIngresar');
      }
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
      await esperar(pg, () => document.getElementById('cargandoDatos').classList.contains('oculto') && !document.body.classList.contains('trayendo'));
    }
    async function aCargar(pg) {
      await pg.evaluate(() => { location.hash = '#cargar'; });
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado !== 'cerrado' && f.estado !== 'abriendo'; });
    }
    async function captura(pg, nombre, sel) {
      if (!o.capturas) return;
      fs.mkdirSync(o.capturas, { recursive: true });
      const ruta = path.join(o.capturas, nombre + '.png');
      if (sel) { const e = await pg.$(sel); if (e) { await e.scrollIntoViewIfNeeded(); await e.screenshot({ path: ruta }); return; } }
      await pg.screenshot({ path: ruta, fullPage: false });
    }
    const porExpediente = pg => pg.evaluate(async () => {
      const d = await window.PIERRI_WEB.api('/api/datos'), Pp = window.PierriPasos, o = {};
      for (const r of d.registros || []) { if (!r.derivado || r.repetido_de || r.derivado.sigue_estimada) continue;
        o[r.derivado.expediente] = { fuente: r.fuente, ia: !!(r.disco && r.disco.ia), posee: r.derivado.posee_desde, cert: Pp.certeza(r), paso: Pp.proximoPaso(r), g: r.disco ? r.disco.global : null,
          ctl: r.control_ia ? !!r.control_ia.coincide : null, dudas: !!r.derivado.revisar, crit: r.derivado.posesion_criterio, rev: !!(r.derivado.revision && r.derivado.revision.revisado), dj: !!r.ddjj }; }
      return o;
    });
    async function abrirFicha(pg, e) {
      for (let k = 0; k < 3 && await pg.$('#filas tr.det') && await pg.$('#btnVolver:not(.oculto)'); k++) { await pg.click('#btnVolver'); await pg.waitForTimeout(300); }
      await pg.evaluate(() => { if (location.hash.split('?')[0] !== '#expedientes') location.hash = '#expedientes'; });
      await esperar(pg, () => document.querySelectorAll('#filas tr.fila').length > 0, null, 30000);
      await pg.fill('#buscar', e); await pg.waitForTimeout(500);
      await pg.click('#filas tr.fila >> nth=0');
      await pg.waitForSelector('#filas tr.det', { timeout: 30000 });
    }
    const ficha = pg => pg.evaluate(() => {
      const det = document.querySelector('#filas tr.det'), t = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim();
      const fila = n => [...det.querySelectorAll('.fi-datos dt')].find(x => t(x) === n);
      const dd = n => { const x = fila(n); return x ? x.nextElementSibling : null; };
      return { cert: t(det.querySelector('.rc-cert')), res: t(dd('Resolución')), fecha: t(det.querySelector('.fm-src')), sigue: t(det.querySelector('.lo-que-sigue')),
        modos: [...det.querySelectorAll('.revision .rv-modo')].map(b => t(b)), ancho: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    async function filaFuente(pg, e) {
      await pg.evaluate(() => { if (location.hash.split('?')[0] !== '#expedientes') location.hash = '#expedientes'; });
      await esperar(pg, () => document.querySelectorAll('#filas tr.fila').length > 0, null, 30000);
      await pg.fill('#buscar', e); await pg.waitForTimeout(500);
      const x = await pg.evaluate(() => {
        const f = document.querySelector('#filas tr.fila'), l = f && f.querySelector('.fila-desde'), i = l && l.querySelector('.ico-r'), tg = f && f.querySelector('td.res .tag');
        return l ? { title: i ? i.title : '', texto: l.textContent.replace(/\s+/g, ' ').trim(), tag: tg ? tg.title : '', ancho: document.documentElement.scrollWidth <= innerWidth + 1 } : null;
      });
      await pg.fill('#buscar', ''); await pg.waitForTimeout(300);
      return x;
    }
    async function excel(pg) {
      await pg.evaluate(() => { location.hash = '#expedientes'; }); await pg.fill('#buscar', ''); await pg.waitForTimeout(400);
      // Sin filtros (la lista para controlar, abierta antes, deja afuera lo controlado).
      if (await pg.$('#fLimpiar:visible')) { await pg.click('#fLimpiar'); await pg.waitForTimeout(400); }
      const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 30000 }), pg.evaluate(() => document.getElementById('expCsv').click())]);
      const txt = fs.readFileSync(await dl.path(), 'utf8').replace(/^\uFEFF/, '');
      const leer = l => { const out = []; let c = '', q = false; for (let k = 0; k < l.length; k++) { const ch = l[k]; if (q) { if (ch === '"' && l[k + 1] === '"') { c += '"'; k++; } else if (ch === '"') q = false; else c += ch; } else if (ch === '"') q = true; else if (ch === ';') { out.push(c); c = ''; } else c += ch; } out.push(c); return out; };
      const [cab, ...resto] = txt.split(/\r\n/).filter(Boolean).map(leer);
      return resto.map(f => Object.fromEntries(cab.map((h, k) => [h, f[k]])));
    }
    const iad = pg => pg.evaluate(() => window.PIERRI_WEB.disco.foto().iaDisco);
    const quieto = pg => esperar(pg, () => { const p = window.PIERRI_WEB.disco.foto().iaDisco; return p && !p.corriendo; }, null, 240000);
    // Abre el diálogo (como la persona), toca «Leer» y espera que arranque (o que diga otra cosa que antes).
    async function leer(pg) {
      const antes = await pg.evaluate(() => { const p = window.PIERRI_WEB.disco.foto().iaDisco; return (p.error || '') + '|' + (p.mensaje || ''); });
      await pg.click('#btnIADCorrer');
      const dlg = await pg.waitForSelector('#iaDialogo:not(.oculto)', { timeout: 5000 }).then(() => true, () => false);
      if (dlg) await pg.click('#btnIALeer');
      else return;
      await esperar(pg, a => { const p = window.PIERRI_WEB.disco.foto().iaDisco; return p.corriendo || (p.error || '') + '|' + (p.mensaje || '') !== a; }, antes, 30000);
    }

    const ctx = await contexto(false);
    const pg = await ctx.newPage(); vigilar(pg, 'computadora A');
    let ctxB = null, ctxC = null;
    try {
      // 1. Puesta en marcha, la planilla, el disco y el diagnóstico (con las incompletas inventadas).
      await pg.goto(BASE + 'index.html');
      await pg.waitForSelector('#ingInicial:not(.oculto)', { timeout: 60000 });
      await pg.fill('#iniUsuario', USUARIO); await pg.fill('#iniNombre', 'Administración de prueba');
      await pg.fill('#iniClave', CLAVE); await pg.fill('#iniClave2', CLAVE); await pg.fill('#iniToken', 'token-falso-de-prueba');
      await pg.click('#btnInicial');
      await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
      await pg.evaluate(() => { location.hash = '#planilla'; });
      await pg.setInputFiles('#fileSIA', rutaSia);
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().conPlanilla === true, null, 60000);
      await pg.evaluate(async lista => {
        const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('disco', { create: true });
        for (const r of lista) {
          const partes = r.split('/'); let dir = d;
          for (const p of partes.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
          const bytes = await (await fetch('__pdf/' + r.split('/').map(encodeURIComponent).join('/'))).arrayBuffer();
          const w = await (await dir.getFileHandle(partes[partes.length - 1], { create: true })).createWritable(); await w.write(bytes); await w.close();
        }
      }, locales);
      await aCargar(pg);
      control('sin nada mirado, el recuadro no se ve', await pg.$eval('#discoIAD', e => e.classList.contains('oculto')));
      await pg.evaluate(() => { document.getElementById('discoMas').open = true; });
      await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.expedientes > 0; });
      await pg.click('[data-disco-modo="todo"]'); await pg.click('[data-disco-vel="despacio"]');
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.total > 0 && f.hechos === f.total && f.resumen; }, null, 300000);
      await esperar(pg, n => { const x = window.PIERRI_WEB.disco.foto().resultados; return x && x.n === n && x.alDia === true && x.estado === 'listo'; }, controladas.length, 120000);
      // La declaración jurada leída por texto se publica aparte (datos/disco_ddjj.enc): con ella, lo que no tiene la
      // resolución leída pasa de estimado a declarado.
      await esperar(pg, () => { const x = window.PIERRI_WEB.disco.foto().ddjj; return x && x.alDia === true && x.estado === 'listo'; }, null, 120000);
      await esperar(pg, () => window.PIERRI_WEB.api('/api/datos').then(d => d.registros.some(r => r.derivado && r.derivado.posesion_criterio === 'DDJJ_DISCO')), null, 60000).catch(() => {});
      const A0 = await porExpediente(pg);
      control('antes de la IA: las incompletas siguen con la estimación; las leídas enteras, leídas por texto sin controlar',
        incompletas.every(e => A0[e] && A0[e].fuente === 'planilla') && controladas.every(e => A0[e] && A0[e].fuente === 'disco' && A0[e].cert === 'leido' && !A0[e].ia), JSON.stringify(incompletas.map(e => A0[e] && A0[e].fuente)));
      await esperar(pg, () => { const p = window.PIERRI_WEB.disco.foto().iaDisco; return p && p.listo; }, null, 60000);
      let f = await foto(pg);
      control('con lo mirado aparece «Leer con IA las resoluciones encontradas»; sin la clave, una línea dice dónde cargarla',
        await pg.$eval('#discoIAD', e => !e.classList.contains('oculto') && e.offsetHeight > 0) && (await pg.$eval('#discoIADAyuda', e => e.textContent)) === 'Falta la clave de API de Anthropic: cargala en Configuración.'
          && f.iaDisco.total > 0, await pg.$eval('#btnIADCorrer', b => b.textContent));
      // 2. La clave (va a la API falsa) y las instrucciones inventadas.
      await pg.evaluate(m => window.PIERRI_WEB.api('/api/web/instrucciones', { method: 'POST', body: JSON.stringify({ prompt_sistema: m + ' Leés una resolución y devolvés JSON. ' + 'Instrucción de relleno. '.repeat(30), prompt_usuario: 'Leé la resolución y contestá con el JSON.' }) }), MARCA);
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/config', { method: 'POST', body: JSON.stringify({ key: 'sk-ant-clave-de-prueba' }) }));
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().iaDisco.conClave, null, 30000);

      // 3. Las colas: las incompletas en «lee», las leídas enteras en «ctl», cada una con solo las páginas de su resolución.
      const cola = await pg.evaluate(() => window.PIERRI_WEB.disco.iaDiscoCola());
      API.cola = cola;
      { const e = cola.find(x => x.tipo === 'lee').expediente; FECHA_LEE[0] = C.estima.get(e) < CORTE ? '2009-06-10' : '1991-06-10'; }
      const lee = cola.filter(x => x.tipo === 'lee').map(x => x.expediente).sort(), ctl = cola.filter(x => x.tipo === 'ctl').map(x => x.expediente).sort();
      control('las colas: las resoluciones encontradas que el texto no leyó enteras van a leerse; las leídas enteras con la fecha, a la doble lectura',
        JSON.stringify(lee) === JSON.stringify(incompletas.slice().sort()) && JSON.stringify(ctl) === JSON.stringify(controladas.slice().sort()) && cola[0].tipo === 'lee', `${lee.length} y ${ctl.length}`);
      const verif = await pg.evaluate(async its => {
        const out = [];
        for (const it of its) {
          const x = await window.PIERRI_WEB.disco.documentos(it.expediente);
          const res = x.partes.map(p => p.res ? [p.desde + p.res.desde, p.desde + p.res.hasta] : null).find(Boolean);
          out.push({ id: it.id, ok: !!res && it.enviar.length > 0 && it.enviar.length <= 8 && it.enviar.every(i => i >= res[0] && i <= res[1]) && it.enviar[0] === res[0] });
        }
        return out;
      }, cola);
      control('cada resolución lleva solo sus páginas (las que ubicó el diagnóstico, hasta 8)', verif.every(v => v.ok), JSON.stringify(verif.filter(v => !v.ok)));

      // 4. El diálogo: las cifras, y «Cancelar» no manda nada.
      const plan = await pg.evaluate(() => window.PIERRI_WEB.disco.iaDiscoPlan());
      await pg.click('#btnIADCorrer');
      await pg.waitForSelector('#iaDialogo:not(.oculto)', { timeout: 30000 });
      const dlg = await pg.$eval('#iaDialogo', e => ({ titulo: e.querySelector('h3').textContent, texto: e.textContent.replace(/\s+/g, ' '), filas: [...e.querySelectorAll('tbody tr')].length, foco: document.activeElement.id }));
      const pags = cola.reduce((a, x) => a + x.enviar.length, 0);
      control('antes de mandar, el diálogo dice cuántas resoluciones y páginas, el costo estimado, el tope de US$ 15 y el límite de gasto',
        dlg.titulo === '¿Mandar las resoluciones a la IA?' && dlg.texto.includes(`${cola.length} resoluciones`) && dlg.texto.includes(`${pags} páginas`) && dlg.filas === 2
          && /Costo estimado: entre US\$ \d+,\d{2,4} y US\$ \d+,\d{2,4}, con Haiku 5\.5/.test(dlg.texto) && /Tope: US\$ 15,00/.test(dlg.texto) && /límite de gasto/.test(dlg.texto) && dlg.foco === 'btnIALeer'
          && plan.usdMin > 0 && plan.usdMax < 1, `${plan.usdMin.toFixed(4)} a ${plan.usdMax.toFixed(4)}`);
      await captura(pg, 'iadisco_dialogo_1360_claro', '.ia-dlg');
      await pg.click('#btnIACancelar'); await pg.waitForTimeout(300);
      control('«Cancelar» cierra el diálogo sin mandar nada', await pg.$eval('#iaDialogo', e => e.classList.contains('oculto')) && !API.pedidos.length);

      // 5. El tope: con uno chico, se para solo antes de pasarlo.
      await pg.evaluate(() => { window.__iaDiscoPrueba.tope = 0.004; });
      await leer(pg); await quieto(pg);
      f = await foto(pg);
      control('con el tope chico, se para solo antes de pasarlo, y lo dice', /Se llegó al tope/.test(f.iaDisco.error) && f.iaDisco.gastado <= 0.004 && f.iaDisco.hechos >= 1 && f.iaDisco.hechos < cola.length
        && API.respuestas.length === f.iaDisco.hechos, `${f.iaDisco.hechos} · US$ ${f.iaDisco.gastado.toFixed(4)} · ${f.iaDisco.error}`);
      // 6. Pausar y seguir.
      await pg.evaluate(() => { delete window.__iaDiscoPrueba.tope; });
      API.demora = 600;
      const antesPausa = f.iaDisco.hechos;
      await leer(pg);
      await esperar(pg, n => window.PIERRI_WEB.disco.foto().iaDisco.hechos >= n, antesPausa + 1, 120000);
      await pg.click('#btnIADPausar');
      await quieto(pg);
      f = await foto(pg);
      const enPausa = f.iaDisco.hechos;
      control('«Pausar» para a mitad de camino, con lo leído guardado, y el botón pasa a «Seguir»', enPausa < cola.length && /En pausa/.test(f.iaDisco.mensaje)
        && (await pg.$eval('#btnIADCorrer', b => b.textContent)) === 'Seguir' && API.respuestas.length === enPausa, `${enPausa} de ${cola.length}`);
      await captura(pg, 'iadisco_pausa_1360_claro', '#discoIAD');
      // 7. 429 y 529 esperan; sin crédito, pausa con el motivo y sin cobrar.
      API.demora = 0;
      API.fallar.push({ status: 429, body: { type: 'error', error: { type: 'rate_limit_error', message: 'Number of request tokens has exceeded your per-minute rate limit' } }, headers: { 'retry-after': '1' } },
        { status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } },
        { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.' } } });
      await leer(pg); await quieto(pg);
      f = await foto(pg);
      control('429 y 529 esperan y vuelven a probar; sin crédito, se pausa con el motivo y ese pedido queda sin cobrar', /no tiene crédito/.test(f.iaDisco.error) && f.iaDisco.hechos === enPausa
        && API.respuestas.length === enPausa && API.pedidos.slice(-3).map(p => p.estado).join() === '429,529,400', f.iaDisco.error);
      // 8. Recargar: lo pagado no se vuelve a pagar. Lo que falta, con varios a la vez (no más de tres).
      const gastadoAntes = f.iaDisco.gastado;
      await pg.reload(); await ingresar(pg, USUARIO, CLAVE); await aCargar(pg);
      await esperar(pg, () => { const p = window.PIERRI_WEB.disco.foto().iaDisco; return p && p.listo; }, null, 60000);
      f = await foto(pg);
      control('al recargar, lo leído sigue ahí (sin volver a pagar)', f.iaDisco.hechos === enPausa && Math.abs(f.iaDisco.gastado - gastadoAntes) < 1e-9 && f.iaDisco.gastado > 0, `${f.iaDisco.hechos} · US$ ${f.iaDisco.gastado.toFixed(4)}`);
      // Lo que queda con respuesta sin fecha (ctl 4 y 5): da lo mismo cuál llega primero. Lo de antes, de a uno.
      const quedan = cola.filter(x => !API.hechos.has(x.id));
      const sinFechaDesde = cola.indexOf(cola.filter(x => x.tipo === 'ctl')[4]);
      await pg.evaluate(() => { window.__iaDiscoPrueba.paralelo = 1; });
      API.demora = 50;
      if (quedan.length && cola.indexOf(quedan[0]) < sinFechaDesde) {
        // De a uno hasta la cuarta de la doble lectura (la API falsa toca «Pausar» con ella); después, tres a la vez.
        API.pausarTras = cola[sinFechaDesde - 1].id; API.pausar = () => pg.evaluate(() => window.PIERRI_WEB.disco.iaDiscoPausar()).catch(() => {});
        await leer(pg); await quieto(pg);
      }
      await pg.evaluate(() => { window.__iaDiscoPrueba.paralelo = 3; });
      API.demora = 1500; API.maxEnVuelo = 0;
      await leer(pg); await quieto(pg);
      f = await foto(pg);
      control('lo que falta se lee con varios a la vez (no más de tres) y termina', f.iaDisco.hechos === cola.length && /Terminó/.test(f.iaDisco.mensaje) && API.maxEnVuelo > 1 && API.maxEnVuelo <= 3,
        `en vuelo a la vez: ${API.maxEnVuelo} · ${f.iaDisco.mensaje}`);
      const r200 = API.respuestas;
      control('a la API llegó una vez cada resolución: solo imágenes JPEG al tope, tantas como sus páginas, con Haiku 5.5, esfuerzo bajo, sin pensamiento ni temperatura, y las instrucciones con AGREGADO_UBICADA (sin la ventana ni los indicios)',
        r200.length === cola.length && new Set(r200.map(p => p.id)).size === cola.length && r200.every(p => p.tipos.join() === 'text,image' && p.medias.join() === 'image/jpeg' && p.n === p.esperadas
          && p.dims.every(d => d && Math.ceil(d.ancho * d.alto / 750) <= 1568) && p.modelo === 'claude-haiku-5-5' && p.esfuerzo === 'low' && p.pensamiento === 'disabled' && p.max === 3000 && !p.muestreo.length
          && p.sistema && p.usuario.includes(T.AGREGADO_UBICADA) && !p.usuario.includes(T.AGREGADO_VENTANA) && !p.usuario.includes(PP.PEDIDO_INDICIOS)), `${r200.length} respuestas de ${cola.length}`);
      await leer(pg);
      f = await foto(pg);
      control('con todo leído, «Leer con IA» no manda nada más (no paga dos veces)', API.respuestas.length === cola.length && !f.iaDisco.corriendo, await pg.$eval('#aviso', e => e.textContent).catch(() => ''));

      // 9. La publicación y el resultado.
      const leeIt = k => cola.filter(x => x.tipo === 'lee')[k], ctlIt = k => cola.filter(x => x.tipo === 'ctl')[k];
      const nPub = controladas.length + 2;   // las de texto, y de las leídas con IA, la 0 y la 3 (la 1 no estaba, la 2 es imposible)
      await esperar(pg, n => { const x = window.PIERRI_WEB.disco.foto().resultados; return x && x.n === n && x.alDia === true && x.estado === 'listo'; }, nPub, 120000)
        .catch(async e => { console.log('      publicación: ' + JSON.stringify(await pg.evaluate(() => { const f = window.PIERRI_WEB.disco.foto(); return { r: f.resultados, s: f.sistema }; }))); throw e; });
      const txtCif = Buffer.from(G.archivoEn('main', 'datos/disco_resultados.enc') || '').toString('utf8');
      control('lo leído con IA se publica para todos en datos/disco_resultados.enc, cifrado: ni un expediente, ni una fecha a la vista', txtCif && !/0535|PRUEBA|\d{4}-\d{2}-\d{2}|INSCRIPCION|iadisco/.test(txtCif) && /"iv"/.test(txtCif));
      await esperar(pg, n => window.PIERRI_WEB.api('/api/datos').then(d => d.registros.filter(r => r.fuente === 'disco').length === n), nPub, 60000);
      const A = await porExpediente(pg), estima = e => C.estima.get(e);
      const e0 = leeIt(0).expediente, e3 = leeIt(3).expediente;
      control('lo leído con IA da el resultado: de estimado a leído, «leída con IA», Controlar; la que no estaba y la del año imposible siguen estimadas',
        A[e0].fuente === 'disco' && A[e0].ia && A[e0].posee === FECHA_LEE[0] && A[e0].cert === 'leido' && A[e0].paso === 'CONTROLAR' && A[e0].crit === 'DISCO_SIPO_IA'
          && A[e3].ia && A[e3].posee === FECHA_LEE[3] && A[leeIt(1).expediente].fuente === 'planilla' && A[leeIt(2).expediente].fuente === 'planilla',
        JSON.stringify([A[e0], A[leeIt(1).expediente].fuente, A[leeIt(2).expediente].fuente]));
      // Con la declaración jurada leída y la resolución leída con IA, manda la resolución; y la doble lectura nunca va con la declaración.
      const conDj = [e0, e3].filter(e => A0[e] && A0[e].dj);
      control('con la declaración jurada leída por texto y la resolución leída con IA, manda la resolución (de «declarado» a «leído»); la doble lectura no se mezcla con la declaración',
        conDj.length > 0 && conDj.every(e => A0[e].crit === 'DDJJ_DISCO' && A0[e].cert === 'declarado' && A[e].fuente === 'disco' && A[e].ia && !A[e].dj && A[e].crit === 'DISCO_SIPO_IA' && A[e].cert === 'leido')
          && Object.values(A).every(x => !(x.dj && (x.ctl !== null || x.fuente === 'disco'))),
        JSON.stringify(conDj.map(e => [A0[e], A[e]])));
      const cambianIA = [e0, e3].filter(e => (A[e].posee < CORTE) !== (estima(e) < CORTE)).length;
      const ok3 = [0, 1, 2].map(k => A[ctlIt(k).expediente]), dsc = A[ctlIt(3).expediente], sf = [4, 5].map(k => A[ctlIt(k).expediente]);
      control('la doble lectura: las que coinciden quedan controladas con IA; la que no, con dudas y elegir cuál vale; sin fecha de la IA, como estaban',
        ok3.every(x => x.cert === 'controlado' && x.ctl === true && !x.rev && x.paso !== 'CONTROLAR') && dsc.ctl === false && dsc.dudas && dsc.cert === 'leido' && dsc.paso === 'CONTROLAR'
          && sf.every(x => x.cert === 'leido' && x.ctl === null), JSON.stringify([ok3[0], dsc, sf[0]]));
      // 10. La caja: la línea, los desacuerdos (abren la lista para controlar), el informe; el punto 19.
      await aCargar(pg);
      await esperar(pg, () => !document.getElementById('discoIADCola').classList.contains('oculto'), null, 30000).catch(() => {});
      const caja = await pg.evaluate(() => ({ estado: document.getElementById('discoIADEstado').textContent.replace(/\s+/g, ' '), cola: document.getElementById('discoIADCola').textContent,
        inf: [...document.querySelectorAll('#discoIADInformeL li')].map(l => l.textContent), pill: document.getElementById('discoIADPill').textContent, linea: document.getElementById('discoResultadoT').textContent }));
      control('la caja: «N de M resoluciones · US$ X de US$ 15,00 (tope)», el desacuerdo para elegir cuál vale y el informe; la línea del resultado cuenta las leídas con IA',
        caja.estado.includes(`${cola.length} de ${cola.length} resoluciones`) && /US\$ [\d,]+ de US\$ 15,00 \(tope\)/.test(caja.estado) && /otra fecha que el texto en 1: elegir cuál vale/.test(caja.cola)
          && caja.inf.some(l => /coinciden con el texto \(fecha y resultado por el criterio\) 3 · no coinciden 1/.test(l)) && caja.inf.some(l => new RegExp(`pasaron de estimado a leído con IA 2 · cambiaron de lado del corte ${cambianIA}`).test(l))
          && caja.pill === 'Leídas' && caja.linea.includes(`${controladas.length + 2} pasaron de estimado a leído`), JSON.stringify(caja).slice(0, 500));
      await captura(pg, 'iadisco_caja_1360_claro', '#discoIAD');
      await pg.evaluate(() => window.PIERRI_WEB.disco.armarResumen());
      f = await foto(pg);
      const r19 = f.resumen && f.resumen.texto ? f.resumen.texto.split('\n').filter(l => /^19\./.test(l) || /Doble lectura|no leyó enteras|pasaron de estimado a leído con IA/.test(l)) : [];
      control('el punto 19 del resumen, con solo cifras (pasa el control)', f.resumen && f.resumen.ok && r19.some(l => /^19\. Lectura con IA de las resoluciones encontradas/.test(l)) && r19.length >= 4, r19.join(' | ').slice(0, 300));
      // La cola de desacuerdos: abre la lista para controlar, con el desacuerdo primero.
      await pg.click('#discoIADCola a');
      await esperar(pg, () => location.hash.startsWith('#expedientes') && document.querySelectorAll('#filas tr.fila').length > 0, null, 30000);
      const primero = await pg.evaluate(() => (document.querySelector('#filas tr.fila') || {}).textContent || '');
      control('«elegir cuál vale» abre la lista para controlar, con el desacuerdo primero', primero.includes(ctlIt(3).expediente), primero.slice(0, 80));
      // 11. La lista y la ficha.
      const fl = await filaFuente(pg, e0), pag0 = A[e0].g + 1;
      control('la lista: la leída con IA dice su fuente «disco de SIPO, resolución, pág. N, leída con IA» y su etiqueta lo dice', fl && fl.title === `Fuente: disco de SIPO, resolución, pág. ${pag0}, leída con IA`
        && fl.texto.endsWith(` · pág. ${pag0}`) && /leída con IA en el disco de SIPO/.test(fl.tag), JSON.stringify(fl));
      await abrirFicha(pg, e0);
      const fi = await ficha(pg);
      control('la ficha: «leído con IA en el disco, sin controlar», la Resolución «leída con IA en el disco de SIPO» y la fuente de la fecha con su página',
        fi.cert === 'leído con IA en el disco, sin controlar' && /leída con IA en el disco de SIPO/.test(fi.res) && fi.fecha.includes(`disco de SIPO, resolución, pág. ${pag0}, leída con IA`) && /controlarla contra la página del disco/.test(fi.sigue), JSON.stringify(fi));
      await captura(pg, 'iadisco_ficha_1360_claro');
      const eD = ctlIt(3).expediente;
      await abrirFicha(pg, eD);
      const fd = await ficha(pg);
      control('la ficha del desacuerdo: elegir cuál lectura vale, con «Vale la del texto» y «Vale la de la IA»', /elegir cuál lectura vale/.test(fd.sigue) && fd.modos.includes('Vale la del texto') && fd.modos.includes('Vale la de la IA'), JSON.stringify(fd));
      await pg.click('#filas tr.det .revision .rv-modo[data-modo="ia"]');
      await pg.click('#filas tr.det .revision .rv-guardar');
      await esperar(pg, e => window.PIERRI_WEB.api('/api/datos').then(d => { const r = d.registros.find(x => x.derivado && x.derivado.expediente === e && x.fuente === 'disco'); return !!(r && r.derivado.revision && r.derivado.revision.revisado); }), eD, 60000);
      await pg.waitForTimeout(600);
      const A2 = await porExpediente(pg), fechaIA = ctlIt(3).textoFecha < CORTE ? '2009-04-01' : '1990-04-01';
      control('«Vale la de la IA» la deja controlada con la fecha de la IA', A2[eD].cert === 'controlado' && A2[eD].rev && A2[eD].posee === fechaIA, JSON.stringify(A2[eD]));
      // 12. El Excel.
      const xl = await excel(pg), fx = e => xl.find(r => r.Expediente === e);
      control('el Excel: «Leído con IA en el disco de SIPO, sin controlar» y «Con resolución (leída con IA en el disco de SIPO)»; la doble lectura que coincide, «Controlado con IA»',
        fx(e0) && fx(e0).Certeza === 'Leído con IA en el disco de SIPO, sin controlar' && fx(e0)['Resolución'] === 'Con resolución (leída con IA en el disco de SIPO)'
          && fx(e0)['Cómo se fijó la antigüedad'] === 'leída con IA en la resolución del disco de SIPO' && fx(ctlIt(0).expediente).Certeza === 'Controlado con IA', JSON.stringify(fx(e0)).slice(0, 300));
      // 13. Lo guardado en la rama «disco»: cifrado.
      await esperar(pg, () => { const s = window.PIERRI_WEB.disco.foto().sistema; return s.estado === 'listo' && !s.otros.length; }, null, 60000).catch(() => {});
      const arbol = G.arbolDe('disco'), legibles = [...arbol].filter(([, v]) => LEGIBLE_GH.test(String(v))).map(([k]) => k);
      control('lo leído con IA queda en el sistema (rama «disco»), cifrado: nada legible', arbol.size > 0 && !legibles.length && [...arbol.keys()].every(k => k.endsWith('.enc')), legibles.join(', '));
      for (const [ancho, oscuro] of [[390, false], [390, true]]) {
        await aCargar(pg);
        await pg.setViewportSize({ width: ancho, height: 950 }); await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' }); await pg.waitForTimeout(300);
        control(`a ${ancho} px${oscuro ? ' y en oscuro' : ''}, la caja no se sale de la pantalla`, await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.getElementById('discoIAD').offsetWidth <= innerWidth));
        await captura(pg, `iadisco_caja_${ancho}_${oscuro ? 'oscuro' : 'claro'}`, '#discoIAD');
      }
      await pg.setViewportSize({ width: 1360, height: 950 }); await pg.emulateMedia({ colorScheme: 'light' });

      // 14. Consulta y otra computadora de administración, sin el disco: lo mismo.
      const A3 = await porExpediente(pg);
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: 'consulta', nombre: 'Consulta de prueba', rol: 'veedor', clave: 'clave-de-consulta-1' }) }));
      ctxC = await contexto(true, 390);
      const pgC = await ctxC.newPage(); vigilar(pgC, 'Consulta');
      await ingresar(pgC, 'consulta', 'clave-de-consulta-1');
      const AC = await porExpediente(pgC), resumir = Ax => JSON.stringify(Object.entries(Ax).map(([k, v]) => [k, v.fuente, v.posee, v.cert, v.ia]));
      control('Consulta, en otra computadora: el mismo resultado y la misma certeza de cada expediente', resumir(AC) === resumir(A3));
      await abrirFicha(pgC, e0);
      const fc = await ficha(pgC);
      control('Consulta, a 390 px y en oscuro: la ficha dice «leído con IA en el disco, sin controlar», sin el control, y no se sale', fc.cert === 'leído con IA en el disco, sin controlar' && !fc.modos.length && fc.ancho, JSON.stringify(fc));
      await captura(pgC, 'iadisco_ficha_consulta_390_oscuro');
      ctxB = await contexto(false);
      const pgB = await ctxB.newPage(); vigilar(pgB, 'computadora B');
      await ingresar(pgB, USUARIO, CLAVE);
      const AB = await porExpediente(pgB);
      control('otra computadora de administración, sin el disco: lo mismo', resumir(AB) === resumir(A3));
    } catch (e) {
      control('la prueba terminó sin excepciones', false, e.stack || String(e));
      if (o.capturas) { try { fs.mkdirSync(o.capturas, { recursive: true }); await pg.screenshot({ path: path.join(o.capturas, 'falla.png'), fullPage: true }); } catch (x) { /* sin captura */ } }
    }
    for (const c of [ctxB, ctxC]) if (c) await c.close().catch(() => {});
    control('fuera del sitio, solo GitHub y la API (falsa) de Anthropic (y las letras)', red.every(h => [new URL(BASE).host, 'api.github.com', 'api.anthropic.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'wms.ign.gob.ar', 'server.arcgisonline.com'].includes(h)), [...new Set(red)].join(', '));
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
