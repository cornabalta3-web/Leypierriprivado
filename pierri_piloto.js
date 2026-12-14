/*
 * Relevamiento Ley Pierri — el piloto de la lectura con IA del disco de SIPO
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pierri_piloto.js — el piloto chico de la lectura con IA (docs/DISENO_embudo_disco.md §7): antes de largar la corrida
 * entera, unos 50 expedientes para medir el costo real y el acierto. Lo que no depende del navegador:
 *
 *   muestraPiloto(registros, extra, pagados)   la muestra fija: qué expedientes y qué páginas van, por clase
 *   estimarPiloto(items, modelo, instrucciones) cuántos expedientes y páginas, y el costo estimado (mínimo y máximo)
 *   costoMaximo(item, modelo, instrucciones)   el costo más alto que puede tener un pedido (para el tope duro)
 *   costoDeUso(usage, modelo)                  lo que cobró la API por un pedido, con su usage
 *   escalaImagen(ancho, alto)                  la escala de una página para que la imagen no pase el tope de tokens
 *   interpretar(clase, data, item, deps)       la respuesta de la API → lo que se guarda (solo fechas, tipos y páginas)
 *   casosJ(items, pedidos)                     los casos del grupo J de «Revisar a ojo» (¿la lectura es la que dice la página?)
 *   informePiloto(items, pedidos, ctx)         las cifras del informe; lineasInforme(inf): el punto 17 del resumen
 *
 * Las tres clases de páginas que la autorización escrita de la UEST y de la EGG (informada el 14/12/2026) deja mandar:
 *   res      la resolución que el texto no leyó entera: sus páginas, si se ubicaron, o la ventana final (las últimas 8
 *            páginas con contenido); control: la resolución que el texto SÍ leyó entera, con la fecha guardada, para
 *            comparar la IA contra el texto (son páginas de la clase 1);
 *   ddjj     la declaración jurada, solo del borde y de los sin fecha: las primeras 6 páginas con contenido;
 *   resto    las páginas sin texto útil del resto del expediente (boletas, recibos, boletos), hasta 12 por expediente.
 * Nada fuera de esas tres clases va a la IA. Lo que vuelve no cambia ningún resultado: es para medir.
 *
 * Sin DOM y sin require propios: recibe pierri_disco.js (D), pierri_documentos.js (Dc) y pierri_core.js (P). Node
 * (module.exports) y página (window.PierriPiloto).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PierriPiloto = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const VERSION_PILOTO = 'piloto-1';
  // Cuántos expedientes de cada clase (unos 50). Se cambian acá.
  const CUPOS_PILOTO = { res: 30, control: 10, ddjj: 5, resto: 5 };
  const CLASES = ['control', 'res', 'ddjj', 'resto'];
  const NOMBRE_CLASE = { res: 'Resoluciones que el texto no leyó enteras', control: 'Resoluciones leídas enteras por texto (control)',
    ddjj: 'Declaraciones juradas (borde y sin fecha)', resto: 'Páginas sin texto útil del resto del expediente' };
  const VENTANA_FINAL = 8;          // la ventana final: las últimas 8 páginas con contenido (§3.5)
  const VENTANA_PRINCIPIO = 6;      // la declaración jurada: las primeras 6 páginas con contenido (§3.6)
  const TOPE_RESTO = 12;            // páginas sin texto útil por expediente
  const TOPE_RES = 8;               // páginas de una resolución ubicada (el bloque del modo expediente es de 2 a 10)
  // El tope duro del piloto: no pasa de esto aunque algo falle (se cuenta lo que cobró la API, y antes de cada pedido se
  // suma lo más que puede costar). Y un tope de pedidos cobrados: 50 expedientes, con margen para alguno repetido.
  const TOPE_USD = 5;
  const TOPE_PEDIDOS = 80;
  // La imagen de cada página: tokens ≈ ancho × alto / 750, hasta 1.568 por página (el tope de una página de PDF del
  // diseño, §5.1), y nunca más de 1.568 px de lado. Una hoja A4 queda en unos 912 × 1.290 px.
  const TOKENS_IMAGEN = 1568;
  const LADO_MAXIMO = 1568;
  const CALIDAD_JPEG = 0.8;
  // El modelo del piloto (y de la lectura con IA del disco): Haiku 5.5, el de la proyección del presupuesto (MODELO_DISCO de
  // pierri_tomos.js; la prueba controla que sean el mismo). Con esfuerzo «low»; el pensamiento, apagado en la mitad de la
  // muestra y adaptativo en la otra (pensamientoDe, fijo por expediente), para medir cuál conviene.
  const MODELO_PILOTO = 'claude-haiku-5-5';
  const ESFUERZO_PILOTO = 'low';
  // Con lugar para el pensamiento, que cuenta dentro de max_tokens.
  const MAX_TOKENS = { res: 6000, control: 6000, ddjj: 2000, resto: 4000 };
  // Lo que se espera que conteste cada pedido, con el pensamiento, para estimar (el piloto lo mide): [mínimo, máximo].
  const SALIDA = { res: [300, 3000], control: [300, 3000], ddjj: [100, 1200], resto: [60, 300] };   // resto: por página
  // Precios por millón de tokens, del uso directo de la API (about-claude/pricing; la tabla de modelos de la guía de la
  // API, 03/11/2026). Solo los modelos que ofrece el sistema (MODELOS de pierri_web.js): sin precio, el piloto no arranca
  // (el gasto estimado nunca da cero). Haiku 5.5 cobra otra tarifa a todo el pedido si la entrada pasa de 100.000 tokens
  // (largo); los pedidos del piloto no llegan (12 páginas son unos 20.000).
  const PRECIOS_MODELO = Object.freeze({
    'claude-haiku-5-5': { nombre: 'Haiku 5.5', entrada: 0.10, salida: 0.50, cache_lectura: 0.01, cache_escritura: 0.125,
      largo: { desde: 100000, entrada: 0.50, salida: 2.50, cache_lectura: 0.05, cache_escritura: 0.625 } },
    'claude-haiku-4-5': { nombre: 'Haiku 4.5', entrada: 1, salida: 5, cache_lectura: 0.1, cache_escritura: 1.25 },
    'claude-haiku-4-5-20251001': { nombre: 'Haiku 4.5', entrada: 1, salida: 5, cache_lectura: 0.1, cache_escritura: 1.25 },
    'claude-sonnet-4-6': { nombre: 'Sonnet 4.6', entrada: 3, salida: 15, cache_lectura: 0.3, cache_escritura: 3.75 },
  });

  const fnv1a = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0; } return h; };
  const conContenido = p => !!p && (p.clase !== 'VACIA' || p.sinPerfil) && !p.enBlanco;
  const grupoDe = pl => (pl === undefined ? 'sin_planilla' : pl === null ? 'no_esta' : pl.grupo || 'no_esta');
  const rango = (a, b, max) => { const o = []; for (let i = a; i <= b && o.length < (max || Infinity); i++) o.push(i); return o; };
  const deps = d => ({ D: (d && d.D) || (typeof self !== 'undefined' && self.PierriDisco) || null,
    Dc: (d && d.Dc) || (typeof self !== 'undefined' && self.PierriDocumentos) || null, P: (d && d.P) || (typeof self !== 'undefined' && self.PierriCore) || null });

  // ───────────────────────────── La muestra ─────────────────────────────
  /**
   * La muestra del piloto, fija y repetible: sobre lo mirado (los registros del diagnóstico, cruzados con la planilla como
   * el resumen), los candidatos de cada clase y, de cada una, primero los que ya se pagaron (lo pagado no sale de la
   * muestra porque se miró más) y después, hasta el cupo, los de cuenta más baja sobre el número de expediente (FNV-1a,
   * como enMuestra): no cambia al recargar ni entre computadoras, y no se guarda nada para elegirla. Un expediente va en
   * una sola clase (en el orden control, res, ddjj, resto).
   * @param {object[]} registros   los registros del diagnóstico (lo listado)
   * @param {{ planilla?: Map, listado?, documentos?: object[], cupos? }} extra   documentos: los de la pasada por texto, al día
   * @param {Set<string>|string[]} pagados   ids de los pedidos que ya tienen respuesta o se cobraron
   * @returns {{ items: object[], elegibles: object, paginasResto: number, expedientes: number }}   cada item: { id, clase,
   *   clave, expediente, rutas, paginas, total, enviar (páginas del expediente, desde 0), res?, texto? }
   */
  function muestraPiloto(registros, extra, pagados, d) {
    const { D, P } = deps(d), E = extra || {}, cupos = Object.assign({}, CUPOS_PILOTO, E.cupos || {});
    const ya = new Set(pagados || []);
    const grupos = D.porExpediente(D.cruzarAlArmar(registros || [], E));
    const conPlanilla = grupos.some(g => g.planilla !== undefined);
    const docsPorRuta = new Map((E.documentos || []).filter(x => x && x.estado === 'ok').map(x => [x.ruta, x]));
    const cand = { control: [], res: [], ddjj: [], resto: [] };
    let paginasResto = 0;
    for (const g of grupos) {
      if (!g.ok) continue;
      const ok = g.archivos.filter(r => r.estado === 'ok');
      const paginas = ok.map(r => r.paginas || 0), antes = paginas.map((_, i) => paginas.slice(0, i).reduce((a, b) => a + b, 0));
      const total = paginas.reduce((a, b) => a + b, 0);
      const pags = [];
      ok.forEach((r, i) => { const ps = D.paginasDe(r); for (let j = 0; j < paginas[i]; j++) pags.push(ps[j] || { clase: 'IMAGEN', sinPerfil: true }); });
      const clave = g.expediente || g.clave;
      const base = { clave, expediente: g.expediente || null, rutas: ok.map(r => r.ruta), paginas, total, orden: fnv1a('piloto|' + clave) };
      const res = g.resolucion, resG = res ? [antes[res.archivo] + res.desde, antes[res.archivo] + res.hasta] : null;
      const gr = grupoDe(g.planilla);
      // Las primeras con contenido (la ventana de la declaración) y las cédulas: no van como «resto».
      const primeras = [];
      for (let i = 0; i < pags.length && primeras.length < VENTANA_PRINCIPIO; i++) if (conContenido(pags[i])) primeras.push(i);
      // 1 de control: leída entera por texto, evalúa la posesión, con la fecha guardada (disco-6).
      if (D.hEvaluable(res) && res.posesion) {
        cand.control.push(Object.assign({}, base, { clase: 'control', enviar: rango(resG[0], resG[1], TOPE_RES), res: resG,
          textoFecha: P ? ((D.fechaDeLectura(res.posesion, P) || {}).fecha || null) : null }));
      } else if ((conPlanilla ? gr === 'con_resolucion' : true) && ['incompleta', 'sin_texto', 'no_aparece_con_paginas_sin_texto', 'solo_transcripcion'].includes(g.situacion)) {
        // 1: el texto no la leyó entera. Ubicada: sus páginas; si no, la ventana final.
        const enviar = g.situacion === 'incompleta' ? rango(resG[0], resG[1], TOPE_RES) : ventanaFinal(pags, VENTANA_FINAL);
        if (enviar.length) cand.res.push(Object.assign({}, base, { clase: 'res', enviar, res: resG, ventana: g.situacion !== 'incompleta' }));
      } else if (conPlanilla && gr === 'sin_resolucion' && !res && g.planilla && (g.planilla.borde || g.planilla.sin_fecha)) {
        // 2: la declaración jurada, del borde o sin fecha: las primeras 6 con contenido, y la que marcó el texto si está después.
        const enviar = primeras.slice();
        if (g.ddjj) { const p = antes[g.ddjj.archivo] + g.ddjj.pagina; if (!enviar.includes(p)) enviar.push(p); }
        if (enviar.length) cand.ddjj.push(Object.assign({}, base, { clase: 'ddjj', enviar: enviar.sort((a, b) => a - b), borde: !!g.planilla.borde, sin_fecha: !!g.planilla.sin_fecha }));
      }
      // 3: las páginas sin texto útil que dejó la pasada de los documentos, fuera de la resolución, de las cédulas y de la
      // ventana de la declaración; nunca las en blanco.
      const fuera = new Set(primeras);
      if (resG) for (let i = resG[0]; i <= resG[1]; i++) fuera.add(i);
      ok.forEach((r, k) => { for (const c of r.cedulas || []) for (let i = c[0]; i <= c[1]; i++) fuera.add(antes[k] + i); });
      const sinTexto = [];
      ok.forEach((r, k) => {
        const dd = docsPorRuta.get(r.ruta);
        for (const y of (dd && dd.docs) || []) if (y.t === 'SIN_TEXTO') for (let i = y.d; i <= y.h; i++) {
          const gI = antes[k] + i;
          if (!fuera.has(gI) && conContenido(pags[gI]) && (pags[gI].calidad || 0) < 2 && !sinTexto.includes(gI)) sinTexto.push(gI);
        }
      });
      if (sinTexto.length) {
        paginasResto += sinTexto.length;
        cand.resto.push(Object.assign({}, base, { clase: 'resto', enviar: sinTexto.sort((a, b) => a - b).slice(0, TOPE_RESTO), sinTope: sinTexto.length }));
      }
    }
    // Primero lo pagado (de cualquier clase), después lo de cuenta más baja, sin repetir expedientes.
    const elegidos = new Set(), porClase = { control: [], res: [], ddjj: [], resto: [] };
    for (const k of CLASES) for (const c of cand[k]) { c.id = k + '|' + c.clave; if (ya.has(c.id) && !elegidos.has(c.clave)) { elegidos.add(c.clave); porClase[k].push(c); } }
    for (const k of CLASES) {
      const sin = cand[k].filter(c => !ya.has(c.id)).sort((a, b) => a.orden - b.orden || (a.id < b.id ? -1 : 1));
      for (const c of sin) { if (porClase[k].length >= cupos[k]) break; if (elegidos.has(c.clave)) continue; elegidos.add(c.clave); porClase[k].push(c); }
    }
    const items = [];
    for (const k of CLASES) for (const c of porClase[k].sort((a, b) => a.orden - b.orden)) { delete c.orden; items.push(c); }
    return { items, elegibles: { control: cand.control.length, res: cand.res.length, ddjj: cand.ddjj.length, resto: cand.resto.length },
      paginasResto, expedientes: grupos.length, conPlanilla };
  }
  /** Las últimas k páginas con contenido, en orden. */
  function ventanaFinal(pags, k) {
    const o = [];
    for (let i = pags.length - 1; i >= 0 && o.length < k; i--) if (conContenido(pags[i])) o.unshift(i);
    return o;
  }
  const CAMPOS_POSESION = ['fecha_inicio_declarada', 'fecha_referencia', 'antiguedad_anios', 'antiguedad_meses'];
  const datosPosesion = pos => { const o = {}; for (const k of CAMPOS_POSESION) if (pos && pos[k] != null && pos[k] !== '') o[k] = pos[k]; return o; };

  // ───────────────────────────── Costo ─────────────────────────────
  const precioDe = modelo => PRECIOS_MODELO[modelo] || null;
  /** Lo que cobró la API, en dólares, con su usage (entrada, salida, caché leída y escrita). */
  function costoDeUso(u, modelo) {
    let p = precioDe(modelo); if (!p || !u) return 0;
    if (p.largo && (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) > p.largo.desde) p = p.largo;
    return ((u.input_tokens || 0) * p.entrada + (u.output_tokens || 0) * p.salida + (u.cache_read_input_tokens || 0) * p.cache_lectura
      + (u.cache_creation_input_tokens || 0) * p.cache_escritura) / 1e6;
  }
  /** Lo más que puede costar un pedido: las imágenes al tope, las instrucciones escritas en el caché y la salida entera. */
  function costoMaximo(it, modelo, instrucciones) {
    let p = precioDe(modelo); if (!p) return Infinity;
    const entrada = it.enviar.length * TOKENS_IMAGEN + 30 * it.enviar.length + ((instrucciones || {})[it.clase] || 3000);
    if (p.largo && entrada > p.largo.desde) p = p.largo;
    return (entrada * Math.max(p.entrada, p.cache_escritura) + (MAX_TOKENS[it.clase] || 3000) * p.salida) / 1e6;
  }
  /** Cuántos expedientes y páginas por clase, y lo que costaría (mínimo y máximo) con lo que ya se sabe de cada pedido. */
  function estimarPiloto(items, modelo, instrucciones, pedidos) {
    const p = precioDe(modelo), por = {}, P = pedidos || {};
    let usdMin = 0, usdMax = 0, paginas = 0, faltan = 0, faltanPaginas = 0;
    for (const k of CLASES) por[k] = { expedientes: 0, paginas: 0, faltan: 0 };
    for (const it of items) {
      const x = por[it.clase], hecho = P[it.id] && ['respondido', 'falla'].includes(P[it.id].estado);
      x.expedientes++; x.paginas += it.enviar.length; paginas += it.enviar.length;
      if (hecho) continue;
      x.faltan++; faltan++; faltanPaginas += it.enviar.length;
      if (!p) continue;
      const instr = (instrucciones || {})[it.clase] || 3000, sal = SALIDA[it.clase], n = it.enviar.length, porPag = it.clase === 'resto';
      usdMin += ((n * TOKENS_IMAGEN * 0.6 + instr) * p.entrada + (porPag ? sal[0] * n : sal[0]) * p.salida) / 1e6;
      usdMax += ((n * (TOKENS_IMAGEN + 30) + instr) * Math.max(p.entrada, p.cache_escritura) + (porPag ? sal[1] * n : sal[1]) * p.salida) / 1e6;
    }
    return { por, expedientes: items.length, paginas, faltan, faltanPaginas, usdMin, usdMax, conPrecio: !!p, modelo: p ? p.nombre : null, tope: TOPE_USD };
  }
  /** La escala de una página (en puntos de pdf.js) para que su imagen no pase el tope de tokens ni de lado. */
  function escalaImagen(ancho, alto) {
    const a = Math.max(1, ancho), b = Math.max(1, alto);
    return Math.min(Math.sqrt(TOKENS_IMAGEN * 750 / (a * b)), LADO_MAXIMO / Math.max(a, b)) * 0.995;
  }
  const tokensImagen = (ancho, alto) => Math.ceil(ancho * alto / 750);
  /** El pensamiento de cada pedido del piloto: apagado o adaptativo, fijo por expediente (la mitad de cada clase, más o menos). */
  const pensamientoDe = it => (fnv1a('pensamiento|' + it.id) % 2 ? 'adaptativo' : 'apagado');

  // ───────────────────────────── La respuesta ─────────────────────────────
  const fechaValida = f => /^\d{4}-\d{2}-\d{2}$/.test(String(f || '')) && !Number.isNaN(Date.parse(f));
  /** Una fecha de la respuesta: aaaa-mm-dd o el año solo (queda aaaa-01-01, que calcularPoseeDesde toma como año). */
  const fechaDeIA = v => { const s = String(v == null ? '' : v).trim(); if (fechaValida(s)) return s; if (/^(1[89]|20)\d{2}$/.test(s)) return s + '-01-01'; return null; };
  const entero = (v, max) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= max ? n : null; };
  const numero = v => { const n = Number(v); return Number.isFinite(n) && n > 0 && n < 200 ? n : null; };
  const SN = v => { const s = String(v == null ? '' : v).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); return s === 'si' ? 's' : s === 'no' ? 'n' : '?'; };
  const PRECISION = { dia: 'D', mes: 'M', anio: 'A', año: 'A' };
  const tipoCorto = t => (t ? String(t).replace(/^RESOLUCION_/, '').replace(/^CEDULA_NOTIFICACION$/, 'CEDULA').slice(0, 20) : null);
  /**
   * La respuesta de la API → lo que se guarda: fechas, la página, el tipo; nunca un nombre, un documento ni texto de las
   * páginas. { lectura, util } o { falla: 'invalida' | 'se_nego' | 'cortada' }.
   * @param {string} clase   res, control, ddjj o resto
   * @param {object} data    la respuesta de la API (content, stop_reason)
   * @param {object} item    el item de la muestra (enviar: las páginas mandadas, en el orden de las imágenes)
   */
  function interpretar(clase, data, item, d) {
    const { D, Dc, P } = deps(d);
    if (data && data.stop_reason === 'refusal') return { falla: 'se_nego' };
    const texto = ((data && data.content) || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
    const j = P.parsearJSON(texto);
    if (!j || typeof j !== 'object') return { falla: data && data.stop_reason === 'max_tokens' ? 'cortada' : 'invalida' };
    const n = item.enviar.length, aPagina = v => { const k = entero(v, n); return k ? item.enviar[k - 1] : null; };
    if (clase === 'res' || clase === 'control') {
      if (j._hay_resolucion === false) return { lectura: { hay_resolucion: false }, util: false };
      const pos = datosPosesion(j.posesion || {});
      for (const k of ['fecha_inicio_declarada', 'fecha_referencia']) if (pos[k] != null) { const f = fechaDeIA(pos[k]); if (f) pos[k] = f; else delete pos[k]; }
      for (const k of ['antiguedad_anios', 'antiguedad_meses']) if (pos[k] != null) { const x = numero(pos[k]); if (x) pos[k] = x; else delete pos[k]; }
      const f = D.fechaDeLectura(pos, P);
      const pr = Array.isArray(j._paginas_resolucion) ? j._paginas_resolucion.map(aPagina) : [];
      const lectura = { hay_resolucion: true, posesion: pos, fecha: f ? f.fecha : null, precision: f ? f.precision : null, mostrar: f ? f.mostrar : null,
        pagina: aPagina(j._pagina_posesion), paginas_res: pr[0] != null && pr[1] != null ? [Math.min(pr[0], pr[1]), Math.max(pr[0], pr[1])] : null, tipo: tipoCorto(j.tipo_documento) };
      return { lectura, util: !!lectura.fecha };
    }
    if (clase === 'ddjj') {
      const pos = {};
      const fp = fechaDeIA(j.fecha_posesion), fr = fechaDeIA(j.fecha_declaracion), an = numero(j.antiguedad_anios), me = numero(j.antiguedad_meses);
      if (fp) pos.fecha_inicio_declarada = fp;
      else if (fr && an) Object.assign(pos, { fecha_referencia: fr, antiguedad_anios: an }, me ? { antiguedad_meses: me } : {});
      const f = D.fechaDeLectura(pos, P);
      const lectura = { hay_declaracion: !!j.hay_declaracion, posesion: pos, fecha: f ? f.fecha : null, precision: f ? f.precision : null, mostrar: f ? f.mostrar : null,
        pagina: aPagina(j.pagina), fecha_declaracion: fr, antecesor: fechaDeIA(j.antecesor_desde) };
      return { lectura, util: !!lectura.fecha };
    }
    // resto: por página, el tipo (la lista de trabajo de pierri_documentos.js), las fechas con su rol y si menciona a una
    // persona o un inmueble.
    const paginas = [];
    for (const x of Array.isArray(j.paginas) ? j.paginas.slice(0, n) : []) {
      const pg = aPagina(x && x.n); if (pg == null || paginas.some(y => y.pagina === pg)) continue;
      const t = Dc.TIPO[x.tipo] ? x.tipo : 'NO_IDENTIFICADO';
      const f = (Array.isArray(x.fechas) ? x.fechas : []).map(y => [fechaDeIA(y && y.fecha), PRECISION[String((y && y.precision) || '').toLowerCase()] || 'D', Dc.ROLES[y && y.rol] ? y.rol : 'SIN_ROL'])
        .filter(y => y[0]).slice(0, 6);
      paginas.push({ pagina: pg, t, f, p: SN(x.menciona_persona), i: SN(x.menciona_inmueble) });
    }
    return { lectura: { paginas }, util: paginas.some(y => (y.t !== 'NO_IDENTIFICADO' && y.t !== 'SIN_TEXTO') || y.f.length) };
  }

  // ───────────────────────────── Revisar a ojo: el grupo J ─────────────────────────────
  const CUPO_J = 10;
  /**
   * De lo leído con IA que sirve, una pregunta por expediente: «¿la lectura con IA es la que dice la página?», con la
   * página que dijo la IA (o la primera mandada). Hasta CUPO_J, primero las ya contestadas (respuestas, por id), después
   * las de cuenta más baja. Lo arma la página; pierri_disco.js (muestraDeGrupos) le pone las rutas y las páginas.
   * @returns {object[]} { clave, clase, id, pagina, pregunta, leido }
   */
  function casosJ(items, pedidos, d, respuestas) {
    const { Dc } = deps(d), P = pedidos || {}, R = respuestas || {}, out = [];
    for (const it of items || []) {
      const x = P[it.id];
      if (!x || x.estado !== 'respondido' || !x.util || !x.lectura) continue;
      const L = x.lectura, id = 'J|' + it.clave + '|' + it.clase;
      let pagina = L.pagina != null ? L.pagina : it.enviar[0], pregunta, leido;
      if (it.clase === 'res' || it.clase === 'control') { pregunta = `¿La fecha de posesión que leyó la IA, ${L.mostrar}, es la que dice la resolución?`; leido = L.fecha; }
      else if (it.clase === 'ddjj') { pregunta = `¿La declaración jurada dice poseer desde ${L.mostrar}, como leyó la IA?`; leido = L.fecha; }
      else {
        const y = (L.paginas || []).find(z => z.t !== 'NO_IDENTIFICADO' && z.t !== 'SIN_TEXTO') || (L.paginas || []).find(z => z.f.length);
        if (!y) continue;
        pagina = y.pagina;
        const tipo = Dc.TIPO[y.t] || {}, f = y.f[0], fe = f ? (f[1] === 'A' ? f[0].slice(0, 4) : f[1] === 'M' ? f[0].slice(5, 7) + '/' + f[0].slice(0, 4) : f[0].split('-').reverse().join('/')) : '';
        pregunta = `¿Es ${tipo.art ? tipo.art + ' ' : ''}${String(Dc.nombreTipo(y.t)).replace(/^./, c => c.toLowerCase())}${fe ? ', de ' + fe : ''}, como leyó la IA?`;
        leido = y.t + (f ? ' ' + f[0] : '');
      }
      out.push({ clave: it.clave, clase: it.clase, id, pagina, pregunta, leido, orden: fnv1a('revision|J|' + it.clave), contestado: !!R[id] });
    }
    const con = out.filter(c => c.contestado), sin = out.filter(c => !c.contestado).sort((a, b) => a.orden - b.orden);
    return con.concat(sin.slice(0, Math.max(0, CUPO_J - con.length))).map(c => { delete c.orden; delete c.contestado; return c; });
  }

  // ───────────────────────────── El informe ─────────────────────────────
  const FALLAS = { invalida: 'respuesta inválida', se_nego: 'la IA no quiso leerla', cortada: 'respuesta cortada', rechazada: 'la API rechazó las páginas', sin_respuesta: 'sin respuesta' };
  /**
   * Las cifras del piloto, solo conteos: por clase, los expedientes y páginas mandados, los tokens y el costo real; el
   * total y lo proyectado a la corrida entera con lo medido; de las resoluciones, cuántas dieron la fecha y, en las de
   * control, cuántas coinciden con el texto (la fecha y el resultado por el criterio); las fallas.
   * @param {{ modelo, ladoDe?: (fecha) => 'ELEGIBLE'|'NO_ELEGIBLE'|null, escala?: number, elegibles?, paginasResto? }} ctx
   */
  function informePiloto(items, pedidos, ctx) {
    const C = ctx || {}, P = pedidos || {}, por = {};
    const nuevo = () => ({ expedientes: 0, mandados: 0, paginas: 0, entrada: 0, salida: 0, cache_lectura: 0, cache_escritura: 0, usd: 0, utiles: 0, respondidos: 0,
      fallas: { invalida: 0, se_nego: 0, cortada: 0, rechazada: 0, sin_respuesta: 0 } });
    for (const k of CLASES) por[k] = nuevo();
    const tot = nuevo();
    const res = { con_fecha: 0, sin_resolucion: 0, sin_fecha: 0 }, ctl = { comparadas: 0, fecha: 0, resultado: 0, sin_fecha_ia: 0 };
    const pens = { apagado: nuevo(), adaptativo: nuevo() };
    let pendientes = 0;
    for (const it of items || []) {
      const x = P[it.id], c = por[it.clase];
      c.expedientes++;
      if (!x || !['respondido', 'falla'].includes(x.estado)) { if (!x || x.estado !== 'respondido') pendientes++; continue; }
      for (const o of [c, tot].concat(pens[x.pensamiento] ? [pens[x.pensamiento]] : [])) {
        o.mandados++; o.paginas += (x.paginas || it.enviar).length;
        const u = x.uso || {};
        o.entrada += u.input_tokens || 0; o.salida += u.output_tokens || 0; o.cache_lectura += u.cache_read_input_tokens || 0; o.cache_escritura += u.cache_creation_input_tokens || 0;
        o.usd += x.usd || 0;
        if (x.estado === 'respondido') { o.respondidos++; if (x.util) o.utiles++; }
        else if (o.fallas[x.falla] != null) o.fallas[x.falla]++;
      }
      if (x.estado !== 'respondido' || !x.lectura) continue;
      const L = x.lectura;
      if (it.clase === 'res') { if (L.hay_resolucion === false) res.sin_resolucion++; else if (L.fecha) res.con_fecha++; else res.sin_fecha++; }
      if (it.clase === 'control') {
        ctl.comparadas++;
        const t = it.textoFecha || null;
        if (!L.fecha) { ctl.sin_fecha_ia++; continue; }
        if (t && t === L.fecha) ctl.fecha++;
        if (C.ladoDe && t && C.ladoDe(t) && C.ladoDe(t) === C.ladoDe(L.fecha)) ctl.resultado++;
      }
    }
    // Lo proyectado a la corrida entera: el costo medio por expediente mandado de cada clase (de las páginas, en la
    // tercera) por lo que hay de esa clase en lo mirado, escalado al disco entero. El control no va en la corrida entera.
    const escala = C.escala || 1, el = C.elegibles || {}, proy = {};
    for (const k of ['res', 'ddjj', 'resto']) {
      const c = por[k];
      if (!c.mandados) { proy[k] = null; continue; }
      proy[k] = k === 'resto' ? c.usd / Math.max(1, c.paginas) * (C.paginasResto || 0) * escala : c.usd / c.mandados * (el[k] || 0) * escala;
    }
    const proyTotal = Object.values(proy).some(v => v != null) ? Object.values(proy).reduce((a, b) => a + (b || 0), 0) : null;
    return { por, total: tot, pensamiento: pens, res, control: ctl, pendientes, proyeccion: proy, proyTotal, escala, modelo: (precioDe(C.modelo) || {}).nombre || null,
      tope: TOPE_USD, expedientes: (items || []).length };
  }
  const milesI = n => { const v = Math.round(Number(n) || 0), s = String(Math.abs(v)); return (v < 0 ? '−' : '') + s.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  const usd = n => 'US$ ' + (Number(n) || 0).toFixed(n != null && n < 0.1 ? 4 : 2).replace('.', ',');
  /**
   * Los renglones del punto 17 del resumen para el chat: solo cifras y texto fijo (nunca un expediente, una página ni una
   * fecha). Pasan por controlResumen con el resto del resumen.
   */
  function lineasInforme(inf, extra) {
    const L = [], E = extra || {}, t = inf.total;
    L.push(`- Autorización escrita de la UEST y de la EGG (informada en diciembre de 2026): resoluciones, declaraciones juradas y páginas sin texto útil · modelo: ${inf.modelo || 'sin precio'} · tope del piloto: ${usd(inf.tope)}`);
    L.push(`- Muestra fija: ${milesI(inf.expedientes)} expedientes · mandados: ${milesI(t.mandados)} · sin mandar todavía: ${milesI(inf.pendientes)}`);
    for (const k of CLASES) {
      const c = inf.por[k];
      if (!c.expedientes) continue;
      L.push(`- ${NOMBRE_CLASE[k]}: ${milesI(c.mandados)} de ${milesI(c.expedientes)} ${c.expedientes === 1 ? 'expediente' : 'expedientes'} · ${milesI(c.paginas)} ${c.paginas === 1 ? 'página' : 'páginas'} · entrada ${milesI(c.entrada + c.cache_lectura + c.cache_escritura)} tokens · salida ${milesI(c.salida)} · ${usd(c.usd)}`);
    }
    L.push(`- Total: ${milesI(t.paginas)} páginas · entrada ${milesI(t.entrada)} tokens (más ${milesI(t.cache_lectura)} leídos del caché y ${milesI(t.cache_escritura)} escritos) · salida ${milesI(t.salida)} · ${usd(t.usd)}, con lo que cobró la API`);
    if (inf.proyTotal != null) {
      const p = inf.proyeccion, parte = (k, n) => (p[k] != null ? `${n} ${usd(p[k])}` : `${n} sin medir`);
      L.push(`- Proyectado a la corrida entera con lo medido${inf.escala > 1.0001 ? ` (lo mirado escalado al disco entero, por ${String(Math.round(inf.escala * 10) / 10).replace('.', ',')})` : ''}: ${parte('res', 'resoluciones')} · ${parte('ddjj', 'declaraciones')} · ${parte('resto', 'páginas sin texto')} · total ${usd(inf.proyTotal)}`);
    }
    const r = inf.por.res, cr = inf.res;
    if (r.mandados) L.push(`- Resoluciones: con la fecha de posesión ${milesI(cr.con_fecha)} de ${milesI(r.mandados)} · la ventana no tenía la resolución: ${milesI(cr.sin_resolucion)} · leída sin fecha: ${milesI(cr.sin_fecha)}`
      + fallasTexto(r.fallas));
    const c = inf.control, rc = inf.por.control;
    if (rc.mandados) L.push(`- Control contra el texto: comparadas ${milesI(c.comparadas)} · misma fecha de posesión ${milesI(c.fecha)} · mismo resultado por el criterio ${milesI(c.resultado)} · la IA sin fecha: ${milesI(c.sin_fecha_ia)}` + fallasTexto(rc.fallas));
    const d = inf.por.ddjj;
    if (d.mandados) L.push(`- Declaraciones juradas: con la fecha de posesión ${milesI(d.utiles)} de ${milesI(d.mandados)}` + fallasTexto(d.fallas));
    const s = inf.por.resto;
    if (s.mandados) L.push(`- Páginas sin texto útil: con algo útil (el tipo o una fecha) ${milesI(s.utiles)} de ${milesI(s.mandados)} expedientes` + fallasTexto(s.fallas));
    const pa = (inf.pensamiento || {}).apagado, pd = (inf.pensamiento || {}).adaptativo;
    if (pa && pd && (pa.mandados || pd.mandados)) {
      const uno = (n, c) => `${n}: ${milesI(c.mandados)} pedidos · útiles ${milesI(c.utiles)} · salida ${milesI(c.salida)} tokens · ${usd(c.usd)}`;
      L.push(`- Esfuerzo bajo · ${uno('pensamiento apagado', pa)} · ${uno('adaptativo', pd)}`);
    }
    if (E.revisadas) L.push(`- Revisión a ojo de lo leído con IA: el grupo J, en el punto 14`);
    L.push('- Nada de esto cambia un resultado: es una lectura sin controlar, para medir.');
    return L;
  }
  const fallasTexto = f => { const o = Object.entries(f).filter(([, n]) => n).map(([k, n]) => `${FALLAS[k]}: ${milesI(n)}`); return o.length ? ' · ' + o.join(' · ') : ''; };

  return { muestraPiloto, ventanaFinal, estimarPiloto, costoMaximo, costoDeUso, escalaImagen, tokensImagen, interpretar, casosJ, informePiloto, lineasInforme,
    precioDe, fechaDeIA, pensamientoDe,
    MODELO_PILOTO,
    ESFUERZO_PILOTO,
    // Las constantes, una por renglón (el barrido de armar_web.js).
    VERSION_PILOTO,
    CUPOS_PILOTO,
    CUPO_J,
    CLASES,
    NOMBRE_CLASE,
    VENTANA_FINAL,
    VENTANA_PRINCIPIO,
    TOPE_RESTO,
    TOPE_USD,
    TOPE_PEDIDOS,
    TOKENS_IMAGEN,
    CALIDAD_JPEG,
    MAX_TOKENS,
    PRECIOS_MODELO,
    FALLAS };
});
