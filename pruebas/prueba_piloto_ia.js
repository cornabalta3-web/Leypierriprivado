#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba del piloto de la lectura con IA en el navegador
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_piloto_ia.js — prueba en Chromium, con el sitio que arma armar_web.js, un GitHub falso y la API de
 * Anthropic FALSA (respuestas inventadas, con usage), el piloto de la lectura con IA (pierri_piloto.js;
 * docs/DISENO_embudo_disco.md §7). Ninguna parte toca la API real: todo lo que no es el sitio, GitHub falso o la API
 * falsa se corta. Los expedientes son inventados (pruebas/generar_expedientes.js).
 *
 * Qué controla:
 *   - sin el navegador: lo que se guarda de una respuesta (fechas, página y tipo, nunca un nombre), el tope de la imagen,
 *     el costo por usage y que el punto 17 pase el control del resumen;
 *   - sin la clave, el recuadro dice dónde cargarla, en una línea, y no se manda nada;
 *   - la muestra fija y repetible (la misma al volver a pedirla, al recargar y en otra computadora), con sus cuatro clases,
 *     y que cada una lleve solo sus páginas (la resolución o la ventana final, las primeras con contenido, las sin texto
 *     útil fuera de la resolución y de la ventana de la declaración, hasta 12);
 *   - el diálogo con las cifras (expedientes, páginas por clase, costo estimado, el tope, el límite de gasto), que
 *     «Cancelar» y Esc no mandan nada;
 *   - a la API llegan solo imágenes JPEG al tope de tokens, con las instrucciones de su clase, y nada más;
 *   - el tope de costo frena, «Pausar» y «Seguir», 429 y 529 con espera sin pagar dos veces, sin crédito pausa con el
 *     motivo, lo que estaba en vuelo al recargar se manda una sola vez más, y al recargar no se vuelve a pagar nada;
 *   - lo guardado va cifrado en IndexedDB y en el sistema (GitHub falso), sin una palabra de los PDF ni un nombre;
 *   - el informe en la caja y el punto 17 del resumen, con su control; el grupo J de «Revisar a ojo»; la ficha con lo
 *     leído rotulado «IA (piloto), sin controlar»; Consulta no ve nada; otra computadora ve lo mismo sin el disco;
 *   - claro y oscuro, 1360 y 390 px (con --capturas), y sin errores de JavaScript.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_piloto_ia.js [--sitio <carpeta>] [--pdf <carpeta>] [--capturas <carpeta>] [--ver]
 * Necesita Playwright con su Chromium, instalado aparte (ver pruebas/prueba_panel_disco.js). Termina con 0 si pasan todos
 * los controles, con 1 si alguno falla, con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const XLSX = require('xlsx');
const D = require('../pierri_disco.js');
const Dc = require('../pierri_documentos.js');
const P = require('../pierri_core.js');
const PP = require('../pierri_piloto.js');
const T = require('../pierri_tomos.js');
const G8 = require('./generar_expedientes.js');
const { githubFalso, ganchos, cargarPlaywright, listarLocal } = require('./prueba_panel_disco.js');

const R = path.resolve(__dirname, '..');
const USUARIO = 'admin', CLAVE = 'clave-de-prueba-1';
const GEN = { cantidad: 40, semilla: 4, primero: 700, porPagina: true, documentos: true };
const CUPOS = { res: 6, control: 4, ddjj: 3, resto: 3 };
const MARCA = 'INSTRUCCIONES-INVENTADAS-DE-PRUEBA';
const LEGIBLE = /PRUEBA|INVENTAD|0535|BOLETA|Resoluci|RESOLUCI|posesi|"fecha|"clase"|EXPEDIENTES|\.pdf/;
// En GitHub los archivos van en base64: ahí no se buscan dígitos sueltos (cuatro seguidos aparecen por azar).
const LEGIBLE_GH = /PRUEBA|INVENTAD|BOLETA|Resoluci|RESOLUCI|posesi|"fecha|"clase"|EXPEDIENTES|\.pdf/;

const resultados = [];
function control(nombre, ok, detalle) {
  resultados.push({ nombre, ok: !!ok, detalle });
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${detalle ? ' — ' + detalle : ''}`);
  return !!ok;
}
function opciones() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) { const c = a[k].replace(/^--/, ''); if (['sitio', 'pdf', 'capturas'].includes(c)) o[c] = path.resolve(a[++k]); else o[c] = true; }
  return o;
}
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

/** Sin el navegador: lo que se guarda de una respuesta, la imagen, el costo y el punto 17. */
function sinNavegador() {
  const deps = { D, Dc, P };
  const item = { clase: 'res', enviar: [10, 11, 12, 13] };
  const resp = t => ({ content: [{ type: 'text', text: t }], stop_reason: 'end_turn' });
  const x = PP.interpretar('res', resp(JSON.stringify({ tipo_documento: 'RESOLUCION_INSCRIPCION', rogantes: [{ apellido_nombre: 'PRUEBA INVENTADA', dni: '12345678' }],
    posesion: { fecha_inicio_declarada: '1990-03-12', frase: 'posee desde el doce de marzo' }, _hay_resolucion: true, _pagina_posesion: 3, _paginas_resolucion: [2, 4] })), item, deps);
  const guardado = JSON.stringify(x);
  control('de una resolución se guarda la fecha, la página y el tipo, y nada del texto (ni el nombre, ni el documento, ni la frase)',
    x.util && x.lectura.fecha === '1990-03-12' && x.lectura.pagina === 12 && x.lectura.paginas_res.join() === '11,13' && x.lectura.tipo === 'INSCRIPCION'
    && !/PRUEBA|12345678|frase|doce/.test(guardado), guardado);
  const sin = PP.interpretar('res', resp('{"_hay_resolucion": false}'), item, deps), mal = PP.interpretar('res', resp('no sé qué es'), item, deps);
  const neg = PP.interpretar('res', { content: [], stop_reason: 'refusal' }, item, deps);
  control('la ventana sin la resolución, la respuesta inválida y la negativa quedan como tales', sin.lectura && sin.lectura.hay_resolucion === false && !sin.util && mal.falla === 'invalida' && neg.falla === 'se_nego');
  const dj = PP.interpretar('ddjj', resp(JSON.stringify({ hay_declaracion: true, pagina: 2, fecha_posesion: null, antiguedad_anios: 15, fecha_declaracion: '2012-03-01', antecesor_desde: '1980' })), { enviar: [0, 1, 2] }, deps);
  control('de la declaración jurada, la antigüedad a la fecha de la declaración (como la planilla) y el antecesor aparte', dj.util && dj.lectura.fecha === '1997-03-01' && dj.lectura.pagina === 1 && dj.lectura.antecesor === '1980-01-01', JSON.stringify(dj.lectura));
  const re = PP.interpretar('resto', resp(JSON.stringify({ paginas: [{ n: 1, tipo: 'BOLETA_TRIBUTO', fechas: [{ fecha: '1998-03-01', precision: 'mes', rol: 'PERIODO' }], menciona_persona: 'sí', menciona_inmueble: 'no_se', nombre: 'PRUEBA' },
    { n: 2, tipo: 'INVENTO', fechas: [{ fecha: 'ayer', rol: 'X' }] }, { n: 9, tipo: 'RECIBO' }] })), { enviar: [20, 21] }, deps);
  control('de las páginas sin texto: el tipo de la lista (si no, «no se sabe»), las fechas válidas con su rol, la mención, y solo las páginas mandadas',
    re.util && re.lectura.paginas.length === 2 && re.lectura.paginas[0].t === 'BOLETA_TRIBUTO' && re.lectura.paginas[0].f[0].join() === '1998-03-01,M,PERIODO' && re.lectura.paginas[0].p === 's'
    && re.lectura.paginas[1].t === 'NO_IDENTIFICADO' && !re.lectura.paginas[1].f.length && !/PRUEBA/.test(JSON.stringify(re)), JSON.stringify(re.lectura));
  const ind = PP.interpretar('resto', resp(JSON.stringify({ paginas: [{ n: 1, tipo: 'RECIBO' }], indicios: [
    { requisito: 'CASA_HABITACION', sentido: 'a_favor', fecha: '1998', pagina: 1, nombre: 'PRUEBA INVENTADA', direccion: 'calle inventada' },
    { requisito: 'REQUISITO_INVENTADO', sentido: 'a_favor', pagina: 1 }, { requisito: 'ANTIGUEDAD', sentido: 'quizas', pagina: 1 }, { requisito: 'OTROS_INMUEBLES', sentido: 'en_contra', pagina: 7 }] })), { enviar: [30, 31] }, deps);
  const conDni = PP.interpretar('resto', resp(JSON.stringify({ paginas: [], indicios: [{ requisito: 'CASA_HABITACION', sentido: 'a_favor', pagina: 1, nota: 'DNI 12.345.678' }] })), { enviar: [30] }, deps);
  const conDniRes = PP.interpretar('res', resp(JSON.stringify({ posesion: { fecha_inicio_declarada: '1990-01-01' }, rogantes: [{ dni: '12345678' }], indicios: [{ requisito: 'ANTIGUEDAD', sentido: 'a_favor', pagina: 1 }] })), { enviar: [30] }, deps);
  control('los indicios: solo el requisito y el sentido de las listas, la fecha y la página (nada más); con un DNI en lo que no lo pide, la respuesta se descarta',
    JSON.stringify(ind.lectura.indicios) === '[{"requisito":"CASA_HABITACION","sentido":"a_favor","pagina":30,"fecha":"1998"}]' && conDni.falla === 'dato_personal' && conDniRes.util
    && PP.REQUISITOS.length === 7 && PP.REQUISITOS.every(r => PP.PEDIDO_INDICIOS.includes(r.k + ':')) && /texto a cotejar con el oficial/.test(PP.PEDIDO_INDICIOS), JSON.stringify(ind.lectura.indicios));
  const cs = T.cuerpoImagenes(['eA=='], PP.MODELO_COMPARA, 's', 'u', 100, { esfuerzo: 'low', pensamiento: 'apagado' });
  control('el pedido de Sonnet 5.5 apaga el pensamiento con between_tools (disabled da 400), con esfuerzo bajo y sin temperature; cuesta 2 y 10 por millón',
    PP.MODELO_COMPARA === 'claude-sonnet-5-5' && JSON.stringify(cs.thinking) === '{"type":"between_tools"}' && cs.output_config.effort === 'low' && !('temperature' in cs)
    && Math.abs(PP.costoDeUso({ input_tokens: 1e6, output_tokens: 1e5 }, PP.MODELO_COMPARA) - 3) < 1e-9);
  const sA4 = PP.escalaImagen(595, 842), w = Math.floor(595 * sA4), h = Math.floor(842 * sA4);
  const sOf = PP.escalaImagen(612, 1008), w2 = Math.floor(612 * sOf), h2 = Math.floor(1008 * sOf);
  control('la imagen de una página no pasa el tope del diseño (1.568 tokens, 1.568 px de lado)', PP.tokensImagen(w, h) <= 1568 && PP.tokensImagen(w2, h2) <= 1568 && Math.max(w, h, w2, h2) <= 1568 && w > 850,
    `A4 ${w}×${h} (${PP.tokensImagen(w, h)} tokens) · oficio ${w2}×${h2}`);
  const u = PP.costoDeUso({ input_tokens: 1e6, output_tokens: 1e5, cache_read_input_tokens: 1e6, cache_creation_input_tokens: 1e6 }, T.MODELO_POR_DEFECTO);
  const u5 = PP.costoDeUso({ input_tokens: 1e5, output_tokens: 1e5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, PP.MODELO_PILOTO);
  const u5l = PP.costoDeUso({ input_tokens: 2e5, output_tokens: 1e5 }, PP.MODELO_PILOTO);
  control('el piloto usa Haiku 5.5 (el mismo que pierri_tomos.js para el disco) y el costo sale del usage: 0,10 y 0,50 por millón (0,50 y 2,50 con más de 100.000 de entrada); Haiku 4.5, 1 y 5',
    PP.MODELO_PILOTO === 'claude-haiku-5-5' && T.MODELO_DISCO === PP.MODELO_PILOTO && Math.abs(u5 - (0.01 + 0.05)) < 1e-12 && Math.abs(u5l - (0.1 + 0.25)) < 1e-12
    && Math.abs(u - (1 + 0.5 + 0.1 + 1.25)) < 1e-9 && PP.costoDeUso({ input_tokens: 5 }, 'modelo-sin-precio') === 0, `${u5} · ${u5l} · ${u}`);
  const c5 = T.cuerpoImagenes(['eA=='], PP.MODELO_PILOTO, 's', 'u', 100, { esfuerzo: 'low', pensamiento: 'apagado' }), c4 = T.cuerpoModelo('eA==', T.MODELO_POR_DEFECTO, 's', 'u');
  control('el pedido de Haiku 5.5 va sin temperature, con esfuerzo bajo y el pensamiento pedido; el de los PDF cargados (Haiku 4.5) sigue igual',
    !('temperature' in c5) && c5.output_config.effort === 'low' && c5.thinking.type === 'disabled' && c4.temperature === 0 && !c4.output_config && !c4.thinking, JSON.stringify(Object.assign({}, c5, { messages: undefined, system: undefined })));
  const inf = PP.informePiloto([{ id: 'res|x', clase: 'res', clave: 'x', enviar: [1, 2] }, { id: 'control|y', clase: 'control', clave: 'y', enviar: [3], textoFecha: '1990-03-12' }],
    { 'res|x': { estado: 'respondido', util: true, lectura: { fecha: '1990-01-01' }, uso: { input_tokens: 3100, output_tokens: 300 }, usd: 0.0046 },
      'control|y': { estado: 'respondido', util: true, lectura: { fecha: '1990-03-12' }, uso: { input_tokens: 1600, output_tokens: 300 }, usd: 0.0031 } },
    { modelo: T.MODELO_POR_DEFECTO, ladoDe: f => (f < '2006-01-01' ? 'ELEGIBLE' : 'NO_ELEGIBLE'), elegibles: { res: 17000 }, escala: 3.5 });
  const lineas = PP.lineasInforme(inf), texto = 'RESUMEN\n\n17. Lectura con IA: el piloto\n' + lineas.join('\n');
  control('el punto 17 lleva solo cifras y pasa el control del resumen; con una fecha, el control lo frena', D.controlResumen(texto).ok && !D.controlResumen(texto + '\n- fecha 12/03/1990').ok
    && /misma fecha de posesión 1/.test(texto) && /Proyectado a la corrida entera/.test(texto), D.controlResumen(texto).problemas.join(' | ') || lineas.slice(0, 3).join(' | '));
}

async function main() {
  const o = opciones();
  sinNavegador();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright: ver el comentario de arriba de pruebas/prueba_panel_disco.js.'); return 2; }
  const temporales = [];
  const tmp = n => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-piloto-' + n + '-')); temporales.push(d); return d; };
  const t0 = Date.now();
  try {
    // ── Los PDF inventados, el sitio y la planilla ──
    const dirPdf = o.pdf || tmp('pdf');
    const dirGen = path.join(dirPdf, 'piloto');
    let man = fs.existsSync(path.join(dirGen, 'manifiesto.json')) ? JSON.parse(fs.readFileSync(path.join(dirGen, 'manifiesto.json'), 'utf8')) : null;
    if (!man || !man.documentos || man.semilla !== GEN.semilla || man.primero !== GEN.primero || man.cantidad !== GEN.cantidad) {
      fs.rmSync(dirGen, { recursive: true, force: true });
      man = await G8.generar(Object.assign({ salida: dirGen }, GEN));
    }
    const locales = listarLocal(dirGen, '', []);
    let sitio = o.sitio;
    if (!sitio) { sitio = path.join(tmp('sitio'), 'sitio'); execFileSync(process.execPath, [path.join(R, 'armar_web.js'), '--salida', sitio], { cwd: R, stdio: 'pipe' }); }
    const { owner: OWNER, repo: REPO } = JSON.parse((fs.readFileSync(path.join(sitio, 'index.html'), 'utf8').match(/window\.PIERRI_WEB_REPO = (\{[^<]*?\});/) || [])[1]);
    const BASE = `https://${OWNER}.github.io/${REPO}/`;
    const G = githubFalso(OWNER, REPO);
    console.log(`Prueba del piloto con IA: ${man.archivos.length} expedientes inventados, ${locales.filter(r => /\.pdf$/i.test(r)).length} PDF · ${BASE}`);
    // La planilla inventada: los que tienen resolución la registran; de los que no, uno de cada tres sin la antigüedad (sin
    // fecha) y el resto a uno o dos años del corte (del borde).
    const filas = [['NRO EXP SUAC', 'FECHA INGRESO', 'ANTIGUEDAD', 'FECHA RESOLUC', 'NUMERO RESOLUCION', 'ESTADO TRAMITE', 'INICIADOR', 'NRO DOC INICIADOR', 'CUENTA', 'DOMICILIO PARCELA']];
    man.archivos.forEach((a, i) => {
      const k = a.conocido || {};
      const ant = a.resolucion ? 6 + (D.fnv1a(a.expediente) % 12) : i % 3 === 0 ? null : 6 + (i % 2);
      filas.push([a.expediente, '01/03/2012', ant, a.resolucion ? a.resolucion.fecha : null, a.resolucion ? a.resolucion.numero : null, 'EN TRAMITE',
        k.nombre, k.dni, k.cuenta, k.calle ? `${k.calle} ${k.numero}` : null]);
    });
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'SIA');
    const rutaSia = path.join(tmp('xlsx'), 'planilla_inventada.xlsx');
    fs.writeFileSync(rutaSia, XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }));

    // ── La API de Anthropic, falsa: respuestas inventadas con usage ──
    const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-expose-headers': '*' };
    const API = { pedidos: [], respuestas: [], fallar: [], demora: 0, modelos: 0, items: [], ctlRes: 0, restoVistos: 0, colgarResto: null, colgado: false, ddjjVistos: 0, sonnetVistos: 0 };
    const SIS_DDJJ = T.PEDIDO_DDJJ.sistema, SIS_RESTO = Dc.pedidoResto().sistema;
    async function rutaAPI(route) {
      const q = route.request(), u = new URL(q.url());
      // La página puede ya no estar (se recargó con el pedido en vuelo): contestar a nadie no es un error de la prueba.
      const json = (status, cuerpo, h) => route.fulfill({ status, headers: Object.assign({ 'content-type': 'application/json' }, CORS, h || {}), body: JSON.stringify(cuerpo) }).catch(() => {});
      if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' }).catch(() => {});
      if (u.pathname === '/v1/models') { API.modelos++; return json(200, { data: [] }); }
      if (u.pathname !== '/v1/messages') return json(404, { type: 'error' });
      const b = JSON.parse(q.postData()), cont = b.messages[0].content, sistema = b.system[0].text;
      const imagenes = cont.filter(c => c.type === 'image'), tipos = [...new Set(cont.map(c => c.type))];
      const clase = b.model === 'claude-sonnet-5-5' ? 'sonnet' : sistema.includes(MARCA) ? 'resctl' : sistema === SIS_DDJJ ? 'ddjj' : sistema === SIS_RESTO ? 'resto' : 'otra';
      const ped = { clase, modelo: b.model, tipos, n: imagenes.length, medias: [...new Set(imagenes.map(c => c.source.media_type))],
        dims: imagenes.map(c => dimsJPEG(Buffer.from(c.source.data, 'base64'))), mensajes: b.messages.map(m => m.role), esfuerzo: b.output_config && b.output_config.effort,
        pensamiento: b.thinking ? b.thinking.type + (b.thinking.budget_tokens != null ? ':presupuesto' : '') : null, muestreo: ['temperature', 'top_p', 'top_k'].filter(k => k in b), usuario: cont.filter(c => c.type === 'text').map(c => c.text).join('\n'), estado: null };
      API.pedidos.push(ped);
      if (API.fallar.length) { const f = API.fallar.shift(); ped.estado = f.status; return json(f.status, f.body, f.headers); }
      let it = null, cuerpo, conIndicio = 0, falla = false, rechazo = false;
      if (clase === 'sonnet') {
        // Sonnet 5.5: solo los de control, en orden; el segundo se niega (refusal), sin contenido.
        it = API.items.filter(x => x.clase === 'control')[API.sonnetVistos++] || {};
        if (API.sonnetVistos === 2) { rechazo = true; falla = true; }
        else cuerpo = { tipo_documento: 'RESOLUCION_INSCRIPCION', posesion: { fecha_inicio_declarada: it.textoFecha || '1999-01-01' }, _hay_resolucion: true, _pagina_posesion: 1, indicios: [] };
      } else if (clase === 'resctl') {
        it = API.items.filter(x => x.clase === 'control' || x.clase === 'res')[API.ctlRes++] || { clase: 'res' };
        const k = API.ctlRes - 1;
        if (it.clase === 'control') cuerpo = { tipo_documento: 'RESOLUCION_INSCRIPCION', posesion: { fecha_inicio_declarada: k % 2 === 0 && it.textoFecha ? it.textoFecha : '1999-01-01' }, _hay_resolucion: true, _pagina_posesion: 1 };
        else if (it.k === 1) cuerpo = { _hay_resolucion: false, indicios: [] };
        else if (it.k === 2) { cuerpo = 'esto no es un JSON'; falla = true; }
        else cuerpo = { tipo_documento: 'RESOLUCION_INSCRIPCION', posesion: { fecha_inicio_declarada: '2001-07-15' }, _hay_resolucion: true, _pagina_posesion: Math.min(2, imagenes.length), _paginas_resolucion: [1, Math.min(2, imagenes.length)] };
        if (cuerpo && typeof cuerpo === 'object' && cuerpo._hay_resolucion) { cuerpo.indicios = [{ requisito: 'ANTIGUEDAD', sentido: 'a_favor', fecha: '2001', pagina: 1 }]; conIndicio = 1; }
      } else if (clase === 'ddjj') {
        // La primera trae un DNI en un indicio: se descarta entera y cuenta como falla. Las demás, un indicio y uno inventado.
        const conDni = API.ddjjVistos++ === 0;
        cuerpo = { hay_declaracion: true, pagina: 1, fecha_posesion: '2005-06-10', antiguedad_anios: null, fecha_declaracion: '2012-03-01', antecesor_desde: null,
          indicios: [{ requisito: 'ANTIGUEDAD', sentido: 'a_favor', fecha: '2005-06-10', pagina: 1 }, { requisito: 'REQUISITO_INVENTADO', sentido: 'a_favor', pagina: 2 },
            conDni ? { requisito: 'CASA_HABITACION', sentido: 'a_favor', pagina: 1, nota: 'DNI 12.345.678' } : { requisito: 'CAUSA_LICITA', sentido: 'de_mas', pagina: 1 }] };
        if (conDni) falla = true; else conIndicio = 1;
      } else {
        cuerpo = { paginas: imagenes.map((_, i) => ({ n: i + 1, tipo: i % 2 ? 'RECIBO' : 'BOLETA_TRIBUTO', fechas: [{ fecha: '1998-03-01', precision: 'mes', rol: 'PERIODO' }], menciona_persona: 'si', menciona_inmueble: 'no_se' })),
          indicios: imagenes.map((_, i) => (i % 2 ? null : { requisito: 'CASA_HABITACION', sentido: 'a_favor', fecha: '1998-03-01', pagina: i + 1, nombre: 'PRUEBA INVENTADA' })).filter(Boolean) };
        conIndicio = Math.ceil(imagenes.length / 2);
      }
      if (clase === 'resto' && API.colgarResto != null && API.restoVistos++ === API.colgarResto) { API.colgado = true; ped.colgado = true; await new Promise(ok => setTimeout(ok, 6000)); }
      if (API.demora) await new Promise(ok => setTimeout(ok, API.demora));
      const usage = { input_tokens: imagenes.length * 1550 + 900, output_tokens: 220, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
      ped.estado = 200; ped.usage = usage; ped.conIndicio = conIndicio; ped.falla = falla;
      API.respuestas.push(ped);
      return json(200, { id: 'msg_prueba', type: 'message', role: 'assistant', model: b.model, stop_reason: rechazo ? 'refusal' : 'end_turn',
        content: rechazo ? [] : [{ type: 'text', text: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }], usage });
    }

    // ── El navegador ──
    const nav = await pw.chromium.launch({ headless: !o.ver });
    const red = [], errores = [];
    const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
    async function contexto(oscuro) {
      const ctx = await nav.newContext({ viewport: { width: 1360, height: 950 }, colorScheme: oscuro ? 'dark' : 'light' });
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
      await ctx.addInitScript(c => { window.__pilotoPrueba = { cupos: c, esperas: [60, 60, 60, 60, 60, 60] }; window.__discoSistemaPrueba = { pilotoMs: 1500 }; }, CUPOS);
      return ctx;
    }
    const vigilar = (pg, quien) => {
      pg.on('pageerror', e => errores.push(`${quien}, página: ${e.message}`));
      pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_ABORTED/.test(m.text())) errores.push(`${quien}, consola: ${m.text()}`); });
      pg.on('dialog', d => d.accept());
    };
    const foto = pg => pg.evaluate(() => window.PIERRI_WEB.disco.foto());
    const esperar = (pg, fn, arg, ms) => pg.waitForFunction(fn, arg, { timeout: ms || 180000, polling: 100 });
    async function ingresar(pg, usuario, clave) {
      await pg.goto(BASE + 'index.html');
      await pg.waitForSelector('#ingForm:not(.oculto)', { timeout: 60000 });
      await pg.fill('#ingUsuario', usuario); await pg.fill('#ingClave', clave);
      if (await pg.$('#ingRecordar')) await pg.setChecked('#ingRecordar', false);
      await pg.click('#btnIngresar');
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
    async function abrirFicha(pg, exp) {
      for (let k = 0; k < 3 && await pg.$('#filas tr.det') && await pg.$('#btnVolver:not(.oculto)'); k++) { await pg.click('#btnVolver'); await pg.waitForTimeout(300); }
      await pg.evaluate(() => { if (location.hash.split('?')[0] !== '#expedientes') location.hash = '#expedientes'; });
      await pg.waitForSelector('#buscar', { state: 'visible' });
      await pg.fill('#buscar', exp); await pg.waitForTimeout(500);
      await pg.click('#filas tr.fila >> nth=0');
      await pg.waitForSelector('#filas tr.det', { timeout: 30000 });
    }
    const ids = items => items.map(x => x.id + ':' + x.enviar.join('.')).join('|');
    const pilotoListo = pg => esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.piloto && f.piloto.listo; }, null, 60000);
    const aviso = pg => pg.$eval('#aviso', e => e.textContent).catch(() => '');
    // Abre el diálogo (como la persona) y toca «Leer».
    async function leerPiloto(pg) {
      await pg.click('#btnIACorrer');
      await pg.waitForSelector('#iaDialogo:not(.oculto)', { timeout: 30000 });
      await pg.click('#btnIALeer');
      await esperar(pg, () => { const p = window.PIERRI_WEB.disco.foto().piloto; return p.corriendo || p.error || /ya está leído/.test(p.mensaje); }, null, 30000);
    }
    const quieto = pg => esperar(pg, () => { const p = window.PIERRI_WEB.disco.foto().piloto; return p && !p.corriendo; }, null, 240000);

    const ctx = await contexto(false);
    const pg = await ctx.newPage(); vigilar(pg, 'computadora A');
    let ctxB = null;
    try {
      // 1. Puesta en marcha: la planilla, la carpeta en el almacenamiento privado, el diagnóstico y los documentos.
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
      control('sin nada mirado, el recuadro del piloto no se ve', await pg.$eval('#discoIA', e => e.classList.contains('oculto')));
      await pg.evaluate(() => { document.getElementById('discoMas').open = true; });
      await pg.click('#btnDiscoCarpeta');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.expedientes > 0; });
      await pg.click('[data-disco-modo="todo"]'); await pg.click('[data-disco-vel="despacio"]');
      await pg.click('#btnDiscoCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && f.total > 0 && f.hechos === f.total && f.resumen; }, null, 300000);
      await pg.click('[data-docs-modo="todo"]');
      await pg.click('#btnDocsCorrer');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.estado === 'listo' && !f.que && f.documentos.hechos === f.documentos.total; }, null, 300000);
      await pilotoListo(pg);
      let f = await foto(pg);
      control('con lo mirado aparece «Leer con IA · piloto»; sin la clave, una línea dice dónde cargarla', await pg.$eval('#discoIA', e => !e.classList.contains('oculto') && e.offsetHeight > 0)
        && (await pg.$eval('#discoIAAyuda', e => e.textContent)) === 'Falta la clave de API de Anthropic: cargala en Configuración.' && !f.piloto.conClave,
        await pg.$eval('#btnIACorrer', b => b.textContent));
      await pg.click('#btnIACorrer'); await pg.waitForTimeout(400);
      control('sin la clave, el botón lo dice y no abre el diálogo ni manda nada', /cargala en Configuración/.test(await aviso(pg)) && await pg.$eval('#iaDialogo', e => e.classList.contains('oculto')) && !API.pedidos.length);

      // 2. La clave (va a la API falsa) y las instrucciones inventadas (cifradas en datos/modelo.enc).
      await pg.evaluate(m => window.PIERRI_WEB.api('/api/web/instrucciones', { method: 'POST', body: JSON.stringify({ prompt_sistema: m + ' Leés una resolución y devolvés JSON. ' + 'Instrucción de relleno. '.repeat(30), prompt_usuario: 'Leé la resolución y contestá con el JSON.' }) }), MARCA);
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/config', { method: 'POST', body: JSON.stringify({ key: 'sk-ant-clave-de-prueba' }) }));
      await esperar(pg, () => window.PIERRI_WEB.disco.foto().piloto.conClave, null, 30000);

      // 3. La muestra: fija, con sus cuatro clases, y cada clase con solo sus páginas.
      const items = await pg.evaluate(() => window.PIERRI_WEB.disco.pilotoMuestra());
      const items2 = await pg.evaluate(() => window.PIERRI_WEB.disco.pilotoMuestra());
      const porClase = k => items.filter(x => x.clase === k);
      control('la muestra tiene las cuatro clases, hasta su cupo, sin repetir expedientes, y es la misma al volver a pedirla',
        PP.CLASES.every(k => porClase(k).length > 0 && porClase(k).length <= CUPOS[k]) && new Set(items.map(x => x.clave)).size === items.length && ids(items) === ids(items2),
        PP.CLASES.map(k => `${k} ${porClase(k).length}`).join(' · '));
      const verificacion = await pg.evaluate(async its => {
        const out = [];
        for (const it of its) {
          const x = await window.PIERRI_WEB.disco.documentos(it.expediente);
          const pags = x.partes.map(p => p.pags).join(''), res = x.partes.map(p => p.res ? [p.desde + p.res.desde, p.desde + p.res.hasta] : null).find(Boolean);
          const llenas = []; for (let i = 0; i < pags.length; i++) if (pags[i] !== 'b') llenas.push(i);
          const dentro = (a, r) => !!r && a.every(i => i >= r[0] && i <= r[1]);
          let ok, por;
          if (it.clase === 'control') { ok = dentro(it.enviar, res); por = 'adentro de la resolución leída'; }
          else if (it.clase === 'res') { ok = it.ventana ? it.enviar.join() === llenas.slice(-8).join() : dentro(it.enviar, res); por = it.ventana ? 'las últimas 8 con contenido' : 'adentro de la resolución ubicada'; }
          else if (it.clase === 'ddjj') { const seis = llenas.slice(0, 6); ok = seis.every(i => it.enviar.includes(i)) && it.enviar.filter(i => !seis.includes(i)).length <= 1 && !res; por = 'las primeras 6 con contenido'; }
          else { const seis = new Set(llenas.slice(0, 6)); ok = it.enviar.length <= 12 && it.enviar.every(i => pags[i] === 's' && !seis.has(i) && !(res && i >= res[0] && i <= res[1])); por = 'sin texto útil, fuera de la resolución y de la ventana de la declaración'; }
          out.push({ id: it.id, ok, por, n: it.enviar.length });
        }
        return out;
      }, items);
      const malas = verificacion.filter(v => !v.ok);
      control('cada expediente de la muestra lleva solo las páginas de su clase', !malas.length, malas.length ? malas.slice(0, 3).map(v => `${v.id}: ${v.por}`).join(' | ') : `${verificacion.length} expedientes, ${verificacion.reduce((a, v) => a + v.n, 0)} páginas`);

      // 4. El diálogo: las cifras, y «Cancelar» y Esc no mandan nada.
      API.items = items.map(x => Object.assign({}, x));
      API.items.filter(x => x.clase === 'res').forEach((x, k) => { x.k = k; });
      const plan = await pg.evaluate(() => window.PIERRI_WEB.disco.pilotoPlan());
      await pg.click('#btnIACorrer');
      await pg.waitForSelector('#iaDialogo:not(.oculto)', { timeout: 30000 });
      const dlg = await pg.$eval('#iaDialogo', e => ({ texto: e.textContent.replace(/\s+/g, ' '), filas: [...e.querySelectorAll('table:not(.ia-modelos) tbody tr')].map(tr => [...tr.cells].map(c => c.textContent)),
        modelos: [...e.querySelectorAll('table.ia-modelos tbody tr')].map(tr => [...tr.cells].map(c => c.textContent)), foco: document.activeElement.id }));
      const paginasTot = items.reduce((a, x) => a + x.enviar.length, 0);
      control('antes de mandar, el diálogo dice cuántos expedientes, cuántas páginas y de qué clase, el costo estimado, el tope y el límite de gasto',
        dlg.texto.includes(`${items.length} expedientes`) && dlg.texto.includes(`${paginasTot.toLocaleString('es-AR')} páginas`) && dlg.filas.length === 4
        && dlg.filas.every(r => Number(r[1]) > 0) && /Costo estimado: entre US\$ \d+,\d{2,4} y US\$ \d+,\d{2,4}, con Haiku 5\.5/.test(dlg.texto) && /Tope del piloto: US\$ 5,00/.test(dlg.texto)
        && /límite de gasto/.test(dlg.texto) && dlg.foco === 'btnIALeer' && plan.usdMax <= 5 && plan.usdMin > 0
        && dlg.modelos.length === 2 && /^Haiku 5\.5/.test(dlg.modelos[0][0]) && /^Sonnet 5\.5 \(solo los de control/.test(dlg.modelos[1][0]) && Number(dlg.modelos[1][1]) === porClase('control').length, `${JSON.stringify(dlg.modelos)} · estimado ${plan.usdMin.toFixed(3)} a ${plan.usdMax.toFixed(3)}`);
      await captura(pg, 'piloto_dialogo_1360_claro', '.ia-dlg');
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
      const cerroEsc = await pg.$eval('#iaDialogo', e => e.classList.contains('oculto'));
      await pg.click('#btnIACorrer'); await pg.waitForSelector('#iaDialogo:not(.oculto)'); await pg.click('#btnIACancelar'); await pg.waitForTimeout(300);
      control('«Cancelar» y Esc cierran el diálogo sin mandar nada', cerroEsc && await pg.$eval('#iaDialogo', e => e.classList.contains('oculto')) && !API.pedidos.length);

      // 5. El tope de costo: con uno chico, se para solo antes de pasarlo.
      await pg.evaluate(() => { window.__pilotoPrueba.tope = 0.1; });
      await leerPiloto(pg); await quieto(pg);
      f = await foto(pg);
      const conTope = f.piloto;
      control('con el tope chico, se para solo antes de pasarlo, y lo dice', /Se llegó al tope del piloto/.test(conTope.error) && conTope.gastado <= 0.1 && conTope.hechos >= 1 && conTope.hechos < items.length
        && API.respuestas.length === conTope.pedidos.hechos, `${conTope.hechos} leídos · gastado US$ ${conTope.gastado.toFixed(4)} · ${conTope.error}`);

      // 6. Pausar y seguir.
      await pg.evaluate(() => { delete window.__pilotoPrueba.tope; });
      API.demora = 500;
      await leerPiloto(pg);
      await esperar(pg, n => window.PIERRI_WEB.disco.foto().piloto.hechos >= n, conTope.hechos + 2, 120000);
      await pg.click('#btnIAPausar');
      await quieto(pg);
      f = await foto(pg);
      const enPausa = f.piloto.hechos;
      control('«Pausar» para a mitad de camino, con lo leído guardado, y el botón pasa a «Seguir»', enPausa < items.length && /En pausa/.test(f.piloto.mensaje) && (await pg.$eval('#btnIACorrer', b => b.textContent)) === 'Seguir',
        `${enPausa} de ${items.length} · ${f.piloto.mensaje}`);
      await captura(pg, 'piloto_pausa_1360_claro', '#discoIA');

      // 7. 429 y 529: se espera y se vuelve a probar, sin anotar otro envío; sin crédito: se pausa con el motivo.
      API.demora = 0;
      API.fallar.push({ status: 429, body: { type: 'error', error: { type: 'rate_limit_error', message: 'Number of request tokens has exceeded your per-minute rate limit' } }, headers: { 'retry-after': '1' } },
        { status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } },
        { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.' } } });
      const antes429 = API.respuestas.length;
      await leerPiloto(pg); await quieto(pg);
      f = await foto(pg);
      const ped = await pg.evaluate(() => window.PIERRI_WEB.disco.pilotoMuestra());
      control('429 y 529 esperan y vuelven a probar; sin crédito, se pausa con el motivo y ese pedido queda sin cobrar', /no tiene crédito/.test(f.piloto.error) && /Seguir/.test(f.piloto.error)
        && API.respuestas.length === antes429 && f.piloto.hechos === enPausa && API.pedidos.slice(-3).map(p => p.estado).join() === '429,529,400' && ids(ped) === ids(items), f.piloto.error);

      // 8. Lo que estaba en vuelo al recargar se manda una sola vez más; el resto, una sola vez.
      const restos = items.filter(x => x.clase === 'resto').length;
      API.colgarResto = restos - 1; API.restoVistos = 0;
      await leerPiloto(pg);
      for (let k = 0; k < 600 && !API.colgado; k++) await pg.waitForTimeout(200);
      const colgadoOk = API.colgado;
      await pg.reload();
      await pg.waitForSelector('#ingForm:not(.oculto)', { timeout: 60000 });
      await pg.waitForTimeout(6500);   // la API falsa contesta a una página que ya no está (ese pedido se cobró y no llegó)
      await ingresar(pg, USUARIO, CLAVE); await aCargar(pg); await pilotoListo(pg);
      f = await foto(pg);
      control('al recargar con un pedido en vuelo, ese queda «enviado» y la muestra es la misma', colgadoOk && f.piloto.hechos === items.length - 1 && ids(await pg.evaluate(() => window.PIERRI_WEB.disco.pilotoMuestra())) === ids(items), `${f.piloto.hechos} de ${items.length}`);
      API.colgarResto = null;
      await leerPiloto(pg); await quieto(pg);
      f = await foto(pg);
      const contadas = new Map();
      for (const p of API.respuestas) contadas.set(p.clase, (contadas.get(p.clase) || 0) + 1);
      const nCtl = items.filter(x => x.clase === 'control').length;
      control('«Seguir» termina: cada pedido se pagó una vez (los de control, una con cada modelo), más una vez el que estaba en vuelo', f.piloto.hechos === items.length && API.respuestas.length === items.length + nCtl + 1
        && /Terminó el piloto/.test(f.piloto.mensaje), `${API.respuestas.length} respuestas para ${items.length} expedientes · ${[...contadas].map(([k, n]) => k + ' ' + n).join(', ')}`);
      const imgs = API.respuestas.filter(p => !p.colgado).map(p => p.n).sort((a, b) => a - b).join(),
        espera = items.concat(items.filter(x => x.clase === 'control')).map(x => x.enviar.length).sort((a, b) => a - b).join();
      const tope = API.pedidos.every(p => p.dims.every(d => d && d.ancho * d.alto / 750 <= 1568 && Math.max(d.ancho, d.alto) <= 1568));
      control('a la API llegaron solo imágenes JPEG, al tope de tokens, con las instrucciones de su clase: tantas como páginas de cada expediente, y nada más',
        imgs === espera && tope && API.pedidos.every(p => p.tipos.every(t => ['text', 'image'].includes(t)) && p.medias.join() === 'image/jpeg' && p.clase !== 'otra')
        && API.pedidos.filter(p => p.clase === 'resctl').every(p => p.usuario.includes('_hay_resolucion')) && API.pedidos.every(p => p.usuario.includes(PP.PEDIDO_INDICIOS)),
        `imágenes por pedido ${imgs} · esperadas ${espera}`);
      const pens = new Set(API.pedidos.map(p => p.pensamiento));
      const hk = API.pedidos.filter(p => p.clase !== 'sonnet'), sn = API.pedidos.filter(p => p.clase === 'sonnet');
      control('cada pedido lleva model claude-haiku-5-5, esfuerzo bajo, el pensamiento apagado o adaptativo (sin presupuesto), sin temperature/top_p/top_k y sin prefill (un solo mensaje, del usuario)',
        hk.every(p => p.modelo === 'claude-haiku-5-5' && p.esfuerzo === 'low' && ['disabled', 'adaptive'].includes(p.pensamiento) && !p.muestreo.length && p.mensajes.join() === 'user')
        && pens.has('disabled') && pens.has('adaptive'), [...pens].join(', '));
      // Sonnet 5.5: solo los de control, cada uno una vez, con sus parámetros (between_tools para apagar el pensamiento) y el
      // mismo pensamiento que Haiku en el mismo expediente.
      const snOk = API.respuestas.filter(p => p.clase === 'sonnet'), hkCtl = API.respuestas.filter(p => p.clase === 'resctl').slice(0, nCtl);
      const parSn = snOk.map(p => p.pensamiento).join(), parHk = hkCtl.map(p => (p.pensamiento === 'disabled' ? 'between_tools' : p.pensamiento)).join();
      control('los de control van también a Sonnet 5.5 (una vez cada uno), con esfuerzo bajo, between_tools o adaptive como Haiku en el mismo expediente, sin temperature ni prefill; ningún otro expediente va a Sonnet',
        snOk.length === nCtl && sn.every(p => p.esfuerzo === 'low' && ['between_tools', 'adaptive'].includes(p.pensamiento) && !p.muestreo.length && p.mensajes.join() === 'user' && p.usuario.includes('_hay_resolucion'))
        && parSn === parHk && snOk.map(p => p.n).sort().join() === items.filter(x => x.clase === 'control').map(x => x.enviar.length).sort().join(), `Sonnet ${snOk.length} de ${nCtl} · ${parSn} · Haiku ${parHk}`);
      const precio = p => (p.clase === 'sonnet' ? [2, 10] : [0.10, 0.50]);
      const sinPrecio = API.respuestas.filter(p => !p.colgado).reduce((a, p) => a + (p.usage.input_tokens * precio(p)[0] + p.usage.output_tokens * precio(p)[1]) / 1e6, 0);
      control('lo gastado es lo que cobró la API por usage: Haiku 5.5 a 0,10 y 0,50 por millón, Sonnet 5.5 a 2 y 10 (sin el pedido que no llegó)', Math.abs(f.piloto.gastado - sinPrecio) < 1e-9, `US$ ${f.piloto.gastado.toFixed(4)} · esperado ${sinPrecio.toFixed(4)}`);
      const sin2 = API.pedidos.length;
      await pg.click('#btnIACorrer'); await pg.waitForTimeout(600);
      control('con todo leído, «Leer el piloto» no manda nada', /ya está leído/.test(await aviso(pg)) && API.pedidos.length === sin2);

      // 9. El informe en la caja y lo guardado cifrado.
      const inf = f.piloto.informe || [];
      control('el informe en la caja: por clase, el total con lo que cobró la API, lo proyectado, la fecha y el control contra el texto, y las fallas',
        await pg.$eval('#discoIAInforme', e => !e.classList.contains('oculto')) && inf.some(l => /^Total: .* US\$ \d/.test(l)) && inf.some(l => /^Proyectado a la corrida entera/.test(l))
        && inf.some(l => /^Resoluciones: con la fecha de posesión \d+ de \d+ · la ventana no tenía la resolución: 1 · .*respuesta inválida: 1/.test(l))
        && inf.some(l => /^Control contra el texto: comparadas \d+ · misma fecha de posesión \d+/.test(l)) && inf.some(l => /^Declaraciones juradas: con la fecha de posesión \d+ de \d+/.test(l))
        && inf.some(l => /^Esfuerzo bajo · pensamiento apagado: \d+ pedidos .* · adaptativo: \d+ pedidos/.test(l)) && inf.some(l => /modelo: Haiku 5\.5/.test(l))
        && inf.some(l => /^Declaraciones juradas: .*trajo un número con forma de documento \(se descartó\): 1/.test(l))
        && inf.some(l => /^Comparación en los de control.*Haiku 5\.5: \d+ pedidos · con la fecha \d+ · misma fecha que el texto \d+ · mismo resultado \d+ .* s por pedido.* · Sonnet 5\.5: \d+ pedidos · con la fecha \d+ .*US\$ .*la IA no quiso leerla: 1/.test(l)),
        inf.slice(0, 4).join(' | '));
      // Los indicios por requisito: cuántos por requisito y sentido, en cuántos expedientes, y las páginas sin ninguno.
      const vale = API.respuestas.filter(p => !p.colgado && !p.falla && p.clase !== 'sonnet');
      const leidas = vale.reduce((a, p) => a + p.n, 0), sinInd = vale.reduce((a, p) => a + p.n - p.conIndicio, 0);
      const nCasa = vale.filter(p => p.clase === 'resto').reduce((a, p) => a + p.conIndicio, 0), nAnt = vale.filter(p => p.clase !== 'resto').reduce((a, p) => a + p.conIndicio, 0);
      const expAnt = vale.filter(p => p.clase !== 'resto' && p.conIndicio).length, expCasa = vale.filter(p => p.clase === 'resto').length;
      const lInd = inf.find(l => /^Indicios por requisito/.test(l)) || '', lSin = inf.find(l => /^Páginas leídas con IA sin ningún indicio/.test(l)) || '';
      control('el informe cuenta los indicios por requisito y sentido, en cuántos expedientes, y las páginas sin ninguno (sin el requisito inventado, el sentido raro ni la respuesta con un DNI)',
        lInd.includes(`Antigüedad: a favor ${nAnt} · en contra 0 · neutro 0 (en ${expAnt} expedientes)`) && lInd.includes(`Casa habitación: a favor ${nCasa} · en contra 0 · neutro 0 (en ${expCasa} expedientes)`)
        && !/Causa lícita|INVENTADO/.test(lInd) && /texto a cotejar con el oficial/.test(lInd) && lSin === `Páginas leídas con IA sin ningún indicio: ${sinInd.toLocaleString('es-AR')} de ${leidas.toLocaleString('es-AR')}`,
        `${lInd} | ${lSin}`);
      await esperar(pg, () => { const s = window.PIERRI_WEB.disco.foto().sistema; return s.estado === 'listo' && !s.otros.includes('piloto'); }, null, 120000);
      const base = await pg.evaluate(() => new Promise((ok, mal) => {
        const q = indexedDB.open('pierri_disco');
        q.onerror = () => mal(q.error);
        q.onsuccess = () => {
          const db = q.result, t = db.transaction(['ajustes'], 'readonly'), v = t.objectStore('ajustes').get('piloto');
          t.oncomplete = () => { const x = v.result; ok({ sobre: !!x && x.iv instanceof Uint8Array && x.datos instanceof Uint8Array && Object.keys(x).length === 2,
            texto: x && x.datos ? Array.from(x.datos, b => String.fromCharCode(b)).join('') : '' }); db.close(); };
        };
      }));
      control('lo leído con IA queda cifrado en esta computadora (IndexedDB), sin nada legible', base.sobre && !LEGIBLE.test(base.texto));
      const arbol = G.arbolDe('disco'), noEnc = [...arbol.keys()].filter(k => !k.endsWith('.enc')), legibles = [...arbol].filter(([, v]) => LEGIBLE_GH.test(String(v))).map(([k]) => k);
      const enMain = [...G.arbolDe('main')].filter(([k, v]) => k.startsWith('datos/') && LEGIBLE_GH.test(String(v))).map(([k]) => k);
      control('y en el sistema (rama «disco» del GitHub falso): todo .enc, sin una palabra de los PDF ni un nombre', arbol.size > 0 && !noEnc.length && !legibles.length && !enMain.length,
        `${arbol.size} archivos · no .enc: ${noEnc.join(', ')} · legibles: ${legibles.concat(enMain).join(', ')}`);

      // 10. El grupo J de «Revisar a ojo»: con su página, y la respuesta guardada.
      await pg.evaluate(() => { document.getElementById('discoOjo').open = true; });
      await esperar(pg, () => !!document.querySelector('#ojoGrupos [data-ojo-g="J"]'), null, 120000);
      const J = await pg.evaluate(() => window.PIERRI_WEB.disco.revision().then(x => x.casos.filter(c => c.g === 'J')));
      const idJ = J[0] && J[0].id;
      await pg.evaluate(id => { const li = [...document.querySelectorAll('#ojoGrupos [data-ojo-id]')].find(x => x.dataset.ojoId === id); li.querySelector('[data-ojo-ver]').click(); }, idJ);
      await esperar(pg, () => !!document.querySelector('#ojoVisor canvas'), null, 60000);
      const visor = await pg.$eval('#ojoVisor', e => ({ arch: e.querySelector('#ojoArch').textContent, preg: e.querySelector('.ojo-preg b').textContent, pag: Number(e.querySelector('canvas').dataset.pagina) }));
      control('el grupo J pregunta si la lectura con IA es la que dice la página, y «Ver la página» muestra la que dijo la IA', J.length > 0 && J.length <= 10
        && /leyó la IA/.test(visor.preg) && /la página que dijo la IA/.test(visor.arch) && visor.pag === J[0].desde + 1, `${J.length} casos · ${visor.preg}`);
      await pg.click('#ojoVisor [data-ojo-r="si"]');
      await esperar(pg, () => /Guardado/.test(document.getElementById('ojoGuardado').textContent), null, 30000);

      // 11. El resumen para el chat: el punto 17 y el J del punto 14, con su control.
      await pg.click('#btnDiscoResumen');
      await esperar(pg, () => { const f = window.PIERRI_WEB.disco.foto(); return f.resumen && f.resumen.firma === f.firma; }, null, 120000);
      const res = (await foto(pg)).resumen;
      control('el resumen suma el punto 17 (solo cifras) y el J en el punto 14, y pasa el control', res.ok && D.controlResumen(res.texto).ok && /\n17\. Lectura con IA: el piloto/.test(res.texto)
        && /- J\. Lectura con IA del piloto: ¿es la que dice la página\?: \d+ casos? \(de \d+\) · sí 1/.test(res.texto) && /Proyectado a la corrida entera/.test(res.texto),
        (res.texto.split('\n17.')[1] || '').split('\n').slice(0, 3).join(' | '));

      // 12. La ficha: lo leído con IA, rotulado, con su página.
      // (la primera declaración trajo un DNI y se descartó: esa no tiene nada que mostrar)
      const conIA = items.filter(x => x.clase === 'ddjj')[1] || items.find(x => x.clase === 'resto');
      await abrirFicha(pg, conIA.expediente);
      await pg.click('#filas tr.det [data-pest="indice"]');
      await esperar(pg, () => !!document.querySelector('#filas tr.det .ix-ia'), null, 60000);
      const ixIA = await pg.$eval('#filas tr.det .ix-ia', e => ({ t: e.textContent, ver: e.querySelectorAll('[data-doc-ver]').length }));
      control('en la ficha, pestaña Índice, lo leído con IA va rotulado «IA (piloto), sin controlar», con su página y «Ver la página»', /IA \(piloto\), sin controlar/.test(ixIA.t) && /pág\. \d+/.test(ixIA.t) && ixIA.ver > 0, ixIA.t.slice(0, 140));
      const conResto = items.find(x => x.clase === 'resto');
      await abrirFicha(pg, conResto.expediente);
      await pg.click('#filas tr.det [data-pest="indice"]');
      await esperar(pg, () => !!document.querySelector('#filas tr.det .ix-ia'), null, 60000);
      const ixR = await pg.$eval('#filas tr.det .ix-ia', e => e.textContent);
      control('en la ficha, cada página leída por IA muestra sus indicios por requisito, rotulados y sin nombres', /IA \(piloto\), sin controlar/.test(ixR) && /Indicios: Casa habitación \(a favor, 01\/03\/1998\)/.test(ixR)
        && /texto a cotejar con el oficial/.test(ixR) && !/PRUEBA|INVENTAD/.test(ixR), ixR.slice(0, 220));
      await pg.click('#btnVolver'); await pg.waitForTimeout(300);

      // 13. Recargar: no se vuelve a pagar nada, la muestra es la misma y la respuesta de J sigue.
      const antesRecarga = API.pedidos.length;
      await pg.reload();
      await ingresar(pg, USUARIO, CLAVE); await aCargar(pg); await pilotoListo(pg);
      f = await foto(pg);
      const Jr = await pg.evaluate(() => window.PIERRI_WEB.disco.revision().then(x => x.casos.filter(c => c.g === 'J')));
      control('al recargar: todo leído, la misma muestra, la respuesta de J guardada y ningún pedido nuevo', f.piloto.hechos === items.length && API.pedidos.length === antesRecarga
        && ids(await pg.evaluate(() => window.PIERRI_WEB.disco.pilotoMuestra())) === ids(items) && Jr.some(c => c.id === idJ && c.respuesta && c.respuesta.r === 'si'));

      // 14. Claro y oscuro, 1360 y 390.
      for (const [ancho, oscuro] of [[1360, false], [1360, true], [390, false], [390, true]]) {
        await pg.setViewportSize({ width: ancho, height: 950 }); await pg.emulateMedia({ colorScheme: oscuro ? 'dark' : 'light' }); await pg.waitForTimeout(250);
        const caja = await pg.$eval('#discoIA', e => ({ cabe: e.scrollWidth <= e.clientWidth + 1, pagina: document.documentElement.scrollWidth <= window.innerWidth + 1, fondo: getComputedStyle(e).borderColor }));
        await captura(pg, `piloto_caja_${ancho}_${oscuro ? 'oscuro' : 'claro'}`, '#discoIA');
        if (ancho === 390) control(`a 390 px${oscuro ? ', en oscuro' : ''}, el recuadro del piloto no se sale de la pantalla`, caja.cabe && caja.pagina);
      }
      await pg.evaluate(() => { document.getElementById('iaDialogo').classList.remove('oculto'); document.getElementById('iaDialogoCuerpo').innerHTML = '<p>Prueba del tamaño del diálogo.</p>'; });
      const dlg390 = await pg.$eval('.ia-dlg', e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; });
      await captura(pg, 'piloto_dialogo_390_oscuro', '.ia-dlg');
      await pg.evaluate(() => document.getElementById('iaDialogo').classList.add('oculto'));
      control('a 390 px, el diálogo entra en la pantalla', dlg390);
      await pg.setViewportSize({ width: 1360, height: 950 }); await pg.emulateMedia({ colorScheme: 'light' });

      // 15. Consulta no ve nada.
      await pg.evaluate(() => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: 'consulta', nombre: 'Consulta de prueba', rol: 'veedor', clave: 'clave-de-consulta-1' }) }));
      const pgC = await ctx.newPage(); vigilar(pgC, 'Consulta');
      await ingresar(pgC, 'consulta', 'clave-de-consulta-1');
      await pgC.evaluate(() => { location.hash = '#expedientes'; }); await pgC.waitForTimeout(600);
      const verC = await pgC.evaluate(async () => ({ caja: !!document.querySelector('#discoIA') && !document.getElementById('cajaDisco').classList.contains('oculto'),
        plan: await window.PIERRI_WEB.disco.pilotoPlan().then(() => 'dio', e => 'no'), muestra: await window.PIERRI_WEB.disco.pilotoMuestra().then(() => 'dio', e => 'no') }));
      await abrirFicha(pgC, conIA.expediente); await pgC.waitForTimeout(600);
      control('Consulta no ve el piloto: ni la caja, ni la muestra, ni el plan, ni lo leído en la ficha', !verC.caja && verC.plan === 'no' && verC.muestra === 'no' && !(await pgC.$('#filas tr.det .ix-ia')), JSON.stringify(verC));
      await pgC.close();

      // 16. Otra computadora de administración, sin el disco: lo mismo, traído del sistema.
      ctxB = await contexto(false);
      const pgB = await ctxB.newPage(); vigilar(pgB, 'computadora B');
      await ingresar(pgB, USUARIO, CLAVE);
      await pgB.evaluate(() => window.PIERRI_WEB.api('/api/web/token', { method: 'POST', body: JSON.stringify({ token: 'token-falso-de-prueba' }) }));
      await aCargar(pgB);
      await esperar(pgB, n => { const f = window.PIERRI_WEB.disco.foto(); return f.piloto && f.piloto.listo && f.piloto.hechos === n && f.sistema.estado === 'listo'; }, items.length, 180000)
        .catch(async e => { const x = await foto(pgB); console.log('      computadora B: ' + JSON.stringify({ estado: x.estado, mirados: x.mirados, piloto: x.piloto && { hechos: x.piloto.hechos, listo: x.piloto.listo }, sistema: x.sistema })); throw e; });
      const fB = await foto(pgB);
      control('otra computadora trae lo leído con IA del sistema: la misma muestra, el mismo informe, y sin el disco no puede leer',
        ids(await pgB.evaluate(() => window.PIERRI_WEB.disco.pilotoMuestra())) === ids(items) && JSON.stringify(fB.piloto.informe) === JSON.stringify(f.piloto.informe)
        && await pgB.$eval('#btnIACorrer', b => b.disabled), `${fB.piloto.hechos} leídos`);
    } catch (e) {
      control('la prueba terminó sin excepciones', false, e.stack || String(e));
      if (o.capturas) { try { fs.mkdirSync(o.capturas, { recursive: true }); await pg.screenshot({ path: path.join(o.capturas, 'falla.png'), fullPage: true }); } catch (x) { /* sin captura */ } }
    }
    if (ctxB) await ctxB.close().catch(() => {});
    control('fuera del sitio, solo GitHub falso y la API falsa (ninguna prueba toca la API real)', red.every(h => [new URL(BASE).host, 'api.github.com', 'api.anthropic.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'wms.ign.gob.ar', 'server.arcgisonline.com'].includes(h)),
      [...new Set(red)].join(', '));
    control('sin errores de JavaScript', !errores.length, errores.slice(0, 6).join(' | '));
    const mal = resultados.filter(x => !x.ok);
    console.log(`\n${resultados.length - mal.length} de ${resultados.length} controles bien · Chromium ${nav.version()} · ${Math.round((Date.now() - t0) / 1000)} s`);
    if (mal.length) console.log('Fallaron:\n  ' + mal.map(x => x.nombre).join('\n  '));
    await nav.close();
    return mal.length ? 1 : 0;
  } finally { for (const d of temporales) fs.rmSync(d, { recursive: true, force: true }); }
}

if (require.main === module) {
  const tope = setTimeout(() => { console.error('La prueba pasó los 15 minutos: se corta.'); process.exit(1); }, 15 * 60 * 1000);
  tope.unref();
  main().then(c => process.exit(c)).catch(e => { console.error('No se pudo probar: ' + (e && e.stack || e)); process.exit(1); });
}
