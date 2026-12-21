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
 *   requisitosDe(indicios)                     la pestaña «Requisitos» de la ficha: los siete con su estado (a favor, a
 *                                              revisar, sin dato); indicioDeDocumento(doc): qué requisito indicia un documento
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
  // La comparación que aprobó Balta (14/12/2026): los expedientes de control (clase 1, leídos enteros por texto) se leen
  // también con Sonnet 5.5, con el mismo esfuerzo y el mismo pensamiento por expediente; ningún otro va a Sonnet. Sin
  // modelo de respaldo: si Sonnet se niega, es una falla de Sonnet (mezclar modelos arruinaría la comparación).
  const MODELO_COMPARA = 'claude-sonnet-5-5';
  const SUFIJO_COMPARA = '|sonnet';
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
    'claude-sonnet-5-5': { nombre: 'Sonnet 5.5', entrada: 2, salida: 10, cache_lectura: 0.10, cache_escritura: 2.50 },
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
  /**
   * Los pedidos del piloto, en el orden en que se mandan: cada expediente con Haiku 5.5 y, los de control, enseguida otra
   * vez con Sonnet 5.5 (id con SUFIJO_COMPARA). El modelo va en cada pedido.
   */
  function pedidosDe(items, modelo) {
    const out = [];
    for (const it of items || []) {
      out.push(Object.assign({}, it, { modelo: modelo || MODELO_PILOTO }));
      if (it.clase === 'control') out.push(Object.assign({}, it, { id: it.id + SUFIJO_COMPARA, compara: true, modelo: MODELO_COMPARA }));
    }
    return out;
  }
  const hechoP = x => !!x && (x.estado === 'respondido' || x.estado === 'falla');
  /**
   * Cuántos expedientes y páginas por clase, y lo que costaría (mínimo y máximo) lo que falta, en total y por modelo (los de
   * control van también a Sonnet 5.5), con lo que ya se sabe de cada pedido.
   */
  function estimarPiloto(items, modelo, instrucciones, pedidos) {
    const P = pedidos || {}, por = {}, porModelo = {};
    let usdMin = 0, usdMax = 0, paginas = 0, faltan = 0, faltanPaginas = 0, conPrecio = true;
    for (const k of CLASES) por[k] = { expedientes: 0, paginas: 0, faltan: 0 };
    for (const it of items) {
      const x = por[it.clase];
      x.expedientes++; x.paginas += it.enviar.length; paginas += it.enviar.length;
      if (!hechoP(P[it.id]) || (it.clase === 'control' && !hechoP(P[it.id + SUFIJO_COMPARA]))) { x.faltan++; faltan++; faltanPaginas += it.enviar.length; }
    }
    for (const q of pedidosDe(items, modelo)) {
      const p = precioDe(q.modelo);
      if (!p) { conPrecio = false; continue; }
      const m = porModelo[q.modelo] || (porModelo[q.modelo] = { nombre: p.nombre, pedidos: 0, paginas: 0, usdMin: 0, usdMax: 0 });
      if (hechoP(P[q.id])) continue;
      const instr = (instrucciones || {})[q.clase] || 3000, sal = SALIDA[q.clase], n = q.enviar.length, porPag = q.clase === 'resto';
      const mn = ((n * TOKENS_IMAGEN * 0.6 + instr) * p.entrada + (porPag ? sal[0] * n : sal[0]) * p.salida) / 1e6;
      const mx = ((n * (TOKENS_IMAGEN + 30) + instr) * Math.max(p.entrada, p.cache_escritura) + (porPag ? sal[1] * n : sal[1]) * p.salida) / 1e6;
      m.pedidos++; m.paginas += n; m.usdMin += mn; m.usdMax += mx; usdMin += mn; usdMax += mx;
    }
    return { por, porModelo, expedientes: items.length, paginas, faltan, faltanPaginas, usdMin, usdMax, conPrecio,
      modelo: (precioDe(modelo || MODELO_PILOTO) || {}).nombre || null, tope: TOPE_USD };
  }
  /** La escala de una página (en puntos de pdf.js) para que su imagen no pase el tope de tokens ni de lado. */
  function escalaImagen(ancho, alto) {
    const a = Math.max(1, ancho), b = Math.max(1, alto);
    return Math.min(Math.sqrt(TOKENS_IMAGEN * 750 / (a * b)), LADO_MAXIMO / Math.max(a, b)) * 0.995;
  }
  const tokensImagen = (ancho, alto) => Math.ceil(ancho * alto / 750);
  /** El pensamiento de cada pedido del piloto: apagado o adaptativo, fijo por expediente (la mitad de cada clase, más o menos). */
  const pensamientoDe = it => (fnv1a('pensamiento|' + String(it.id).replace(SUFIJO_COMPARA, '')) % 2 ? 'adaptativo' : 'apagado');   // el mismo con los dos modelos

  // ───────────────────────────── Los indicios por requisito ─────────────────────────────
  /*
   * Balta (14/12/2026): que la IA diga, de cada página, para qué requisito de la Ley Pierri da un indicio, sin decidir nada.
   * La lista es la de la maqueta aprobada (la pestaña «Requisitos»), de la Ley 24.374, arts. 1 y 4, según reproducciones
   * no oficiales: texto a cotejar con el oficial. No se agregan otros. El plazo lo pone el criterio configurado, la
   * continuidad sale de las fechas y la superficie no tiene umbral (lo fija la reglamentación): la IA no juzga nada de eso.
   */
  const REQUISITOS = [
    { k: 'ANTIGUEDAD', nombre: 'Antigüedad', pide: 'una fecha que muestra que ocupaba o poseía en ese momento (no calcules plazos)' },
    { k: 'CAUSA_LICITA', nombre: 'Causa lícita', pide: 'boleto, cesión de derechos, título o documento sucesorio' },
    { k: 'PUBLICA_PACIFICA_CONTINUA', nombre: 'Pública, pacífica y continua', pide: 'en contra: oposición, mediación, denuncia o desalojo; a favor: actos de posesión a la vista (la continuidad no la juzgues)' },
    { k: 'URBANO_EDIFICADO', nombre: 'Inmueble urbano y edificado', pide: 'constancia de que el inmueble es urbano y tiene construcción' },
    { k: 'CASA_HABITACION', nombre: 'Casa habitación', pide: 'servicios o impuestos a nombre de la persona en ese inmueble, o su documento o constancia de domicilio allí' },
    { k: 'OTROS_INMUEBLES', nombre: 'Otros inmuebles', pide: 'algo que indique que la persona tiene otro inmueble (va en contra)' },
    { k: 'CARACTERISTICAS_INMUEBLE', nombre: 'Características del inmueble', pide: 'superficie u otras características (sin juzgar si alcanzan)' },
  ];
  const REQUISITO = Object.fromEntries(REQUISITOS.map(r => [r.k, r]));
  const SENTIDOS = { a_favor: 'a favor', en_contra: 'en contra', neutro: 'neutro' };
  const MAX_INDICIOS = 30;
  /** Lo que se agrega al final de cada pedido del piloto (las tres clases): los indicios por requisito, sin decidir nada. */
  const PEDIDO_INDICIOS = 'Además, agregá al JSON la clave "indicios": una lista de lo que estas páginas muestran sobre los requisitos de abajo, '
    + 'sin decidir si se cumplen. Cada indicio: {"requisito": uno de los códigos, "sentido": "a_favor" o "en_contra" o "neutro", '
    + '"fecha": "AAAA-MM-DD" o "AAAA" solo si la página la trae, "pagina": número de imagen}. Si no hay ninguno, "indicios": []. '
    + 'No copies nombres, números de documento, direcciones ni texto. Requisitos (texto a cotejar con el oficial): '
    + REQUISITOS.map(r => `${r.k}: ${r.pide}`).join(' · ') + '.';
  /** Los indicios de una respuesta, con solo los campos permitidos: requisito y sentido de las listas, la fecha y la página. */
  function indiciosDe(lista, aPagina) {
    const out = [];
    for (const x of Array.isArray(lista) ? lista : []) {
      if (!x || typeof x !== 'object' || !REQUISITO[x.requisito] || !SENTIDOS[x.sentido]) continue;
      const pagina = aPagina(x.pagina);
      if (pagina == null) continue;
      const f = String(x.fecha == null ? '' : x.fecha).trim(), fecha = /^(1[89]|20)\d{2}$/.test(f) ? f : fechaValida(f) ? f : null;
      const y = { requisito: x.requisito, sentido: x.sentido, pagina };
      if (fecha) y.fecha = fecha;
      if (!out.some(z => z.requisito === y.requisito && z.sentido === y.sentido && z.pagina === y.pagina && z.fecha === y.fecha)) out.push(y);
      if (out.length >= MAX_INDICIOS) break;
    }
    return out;
  }
  // ───────────────────────────── La pestaña «Requisitos» de la ficha ─────────────────────────────
  /*
   * Qué requisito indicia cada tipo de documento leído por texto (pierri_documentos.js, la lista de trabajo del §3). Solo
   * los que encajan sin forzar; los demás (las piezas del trámite, el acta de constatación, los de salud o sociales, «no se
   * sabe») no indician ningún requisito acá: las fechas de los aportes van a la antigüedad por indiciosDe.
   *   a_favor  el boleto, la cesión, el título o el sucesorio que menciona a quien inició el trámite (causa lícita); el
   *            impuesto, el servicio, el recibo o el documento con domicilio que lo menciona a él y al inmueble (casa
   *            habitación). Lo que no se sabe si es suyo o del inmueble va neutro.
   *   en_contra la oposición o la mediación (pública y pacífica).
   *   neutro   el plano o el informe de Catastro (características: sin juzgar si alcanzan).
   */
  const REQUISITO_DE_TIPO = {
    BOLETO_COMPRAVENTA: 'CAUSA_LICITA',
    CESION_POSESORIA: 'CAUSA_LICITA',
    DOC_SUCESORIO: 'CAUSA_LICITA',
    TITULO_ANTECEDENTE: 'CAUSA_LICITA',
    BOLETA_TRIBUTO: 'CASA_HABITACION',
    SERVICIO: 'CASA_HABITACION',
    RECIBO: 'CASA_HABITACION',
    DNI_DOMICILIO: 'CASA_HABITACION',
    OTRO_CON_DOMICILIO: 'CASA_HABITACION',
    OPOSICION_MEDIACION: 'PUBLICA_PACIFICA_CONTINUA',
    PLANO_CROQUIS: 'CARACTERISTICAS_INMUEBLE',
    INFORME_CATASTRO: 'CARACTERISTICAS_INMUEBLE',
  };
  /**
   * El indicio de un documento leído por texto ({ t, p, i, f, d, h }), o null si su tipo no indicia ningún requisito.
   * { requisito, sentido, persona, inmueble }: persona e inmueble, 's' / 'n' / '?' (si lo menciona).
   */
  function indicioDeDocumento(doc) {
    const requisito = doc && REQUISITO_DE_TIPO[doc.t];
    if (!requisito) return null;
    const i = doc.i || {}, persona = doc.p === 's' ? 's' : doc.p === 'n' ? 'n' : '?';
    const inmueble = ['c', 'm', 'd'].some(k => i[k] === 's') ? 's' : ['c', 'm'].some(k => i[k] === 'n') ? 'n' : '?';
    let sentido = 'neutro';
    if (doc.t === 'OPOSICION_MEDIACION') sentido = 'en_contra';
    else if (requisito === 'CAUSA_LICITA') sentido = persona === 's' ? 'a_favor' : 'neutro';
    else if (requisito === 'CASA_HABITACION') sentido = persona === 's' && inmueble === 's' ? 'a_favor' : 'neutro';
    return { requisito, sentido, persona, inmueble };
  }
  /**
   * Los siete requisitos con su estado, para quien revisa: algo en contra (o a favor y en contra a la vez) → 'a_revisar';
   * solo a favor → 'a_favor'; nada, o solo datos neutros → 'sin_dato'. No decide nada ni cambia ningún resultado.
   * @param {{requisito: string, sentido: 'a_favor'|'en_contra'|'neutro'}[]} indicios   de cualquier fuente, en el orden en que se muestran
   * @returns {{k, nombre, estado, indicios}[]}   en el orden de REQUISITOS
   */
  function requisitosDe(indicios) {
    const todos = (indicios || []).filter(y => y && REQUISITO[y.requisito] && SENTIDOS[y.sentido]);
    return REQUISITOS.map(r => {
      const ys = todos.filter(y => y.requisito === r.k);
      // Solo datos neutros (el plano, la superficie): hay datos, sin juzgar; «sin dato» es que no hay nada.
      const estado = ys.some(y => y.sentido === 'en_contra') ? 'a_revisar' : ys.some(y => y.sentido === 'a_favor') ? 'a_favor' : ys.length ? 'con_datos' : 'sin_dato';
      return { k: r.k, nombre: r.nombre, estado, indicios: ys };
    });
  }
  const ESTADOS_REQUISITO = { a_favor: 'A favor', a_revisar: 'A revisar', con_datos: 'Con datos', sin_dato: 'Sin dato' };

  /*
   * Un dato personal en la respuesta: un número con forma de DNI o CUIT (7 u 8 cifras, con o sin puntos; 11 con guiones),
   * en cualquier texto o número. Los pedidos de la declaración y de las páginas sin texto no lo piden; si vuelve, la
   * respuesta entera se descarta y cuenta como falla. (Las fechas aaaa-mm-dd no tienen esa forma.)
   */
  const RE_DOCUMENTO = /(?<![\d.])(?:\d{1,2}\.\d{3}\.\d{3}|\d{7,8}|\d{2}-?\d{8}-?\d)(?![\d.])/;
  function traeDatoPersonal(v) {
    if (v == null) return false;
    if (typeof v === 'number') return Math.abs(v) >= 1e6;
    if (typeof v === 'string') return RE_DOCUMENTO.test(v);
    if (typeof v === 'object') return Object.values(v).some(traeDatoPersonal);
    return false;
  }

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
    // Un DNI o un CUIT en lo que no lo pide (la declaración y las sin texto, enteras; los indicios, en todas): se descarta.
    if ((clase === 'ddjj' || clase === 'resto') ? traeDatoPersonal(j) : traeDatoPersonal(j.indicios)) return { falla: 'dato_personal' };
    const indicios = indiciosDe(j.indicios, aPagina);
    const r = interpretarClase(clase, j, aPagina, D, Dc, P);
    if (r.lectura) r.lectura.indicios = indicios;
    return r;
  }
  function interpretarClase(clase, j, aPagina, D, Dc, P) {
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
    for (const x of Array.isArray(j.paginas) ? j.paginas.slice(0, 200) : []) {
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
  const FALLAS = { invalida: 'respuesta inválida', se_nego: 'la IA no quiso leerla', cortada: 'respuesta cortada', rechazada: 'la API rechazó las páginas', sin_respuesta: 'sin respuesta',
    dato_personal: 'trajo un número con forma de documento (se descartó)' };
  /**
   * Las cifras del piloto, solo conteos: por clase, los expedientes y páginas mandados, los tokens y el costo real; el
   * total y lo proyectado a la corrida entera con lo medido; de las resoluciones, cuántas dieron la fecha y, en las de
   * control, cuántas coinciden con el texto (la fecha y el resultado por el criterio); las fallas.
   * @param {{ modelo, ladoDe?: (fecha) => 'ELEGIBLE'|'NO_ELEGIBLE'|null, escala?: number, elegibles?, paginasResto? }} ctx
   */
  function informePiloto(items, pedidos, ctx) {
    const C = ctx || {}, P = pedidos || {}, por = {};
    const nuevo = () => ({ expedientes: 0, mandados: 0, paginas: 0, entrada: 0, salida: 0, cache_lectura: 0, cache_escritura: 0, usd: 0, utiles: 0, respondidos: 0,
      fallas: { invalida: 0, se_nego: 0, cortada: 0, rechazada: 0, sin_respuesta: 0, dato_personal: 0 } });
    for (const k of CLASES) por[k] = nuevo();
    const tot = nuevo();
    const res = { con_fecha: 0, sin_resolucion: 0, sin_fecha: 0 }, ctl = { comparadas: 0, fecha: 0, resultado: 0, sin_fecha_ia: 0 };
    const pens = { apagado: nuevo(), adaptativo: nuevo() };
    // Los indicios por requisito y sentido (cuántos, y en cuántos expedientes), y las páginas mandadas que no dieron ninguno.
    const ind = {};
    for (const r of REQUISITOS) ind[r.k] = { a_favor: 0, en_contra: 0, neutro: 0, expedientes: new Set() };
    let paginasLeidas = 0, paginasSinIndicio = 0;
    let pendientes = 0;
    // Haiku 5.5 contra Sonnet 5.5 en los de control: por modelo, con fecha, igual al texto (fecha y resultado), tokens,
    // costo y tiempo. Lo de Sonnet suma al total y a lo gastado, no a las clases (que son las de la corrida entera).
    const cmp = {};
    for (const it of (items || []).filter(z => z.clase === 'control')) {
      for (const [mod, id] of [[null, it.id], [MODELO_COMPARA, it.id + SUFIJO_COMPARA]]) {
        const x = P[id];
        if (!hechoP(x)) continue;
        const nombre = (precioDe(x.modelo || mod || C.modelo) || {}).nombre || 'otro';
        const m = cmp[nombre] || (cmp[nombre] = { nombre, mandados: 0, con_fecha: 0, fecha: 0, resultado: 0, entrada: 0, salida: 0, usd: 0, ms: 0, fallas: {} });
        m.mandados++; m.usd += x.usd || 0; m.ms += x.ms || 0;
        const u = x.uso || {}; m.entrada += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0); m.salida += u.output_tokens || 0;
        if (x.estado === 'falla') { m.fallas[x.falla] = (m.fallas[x.falla] || 0) + 1; continue; }
        const L = x.lectura || {}, t = it.textoFecha || null;
        if (!L.fecha) continue;
        m.con_fecha++;
        if (t && t === L.fecha) m.fecha++;
        if (C.ladoDe && t && C.ladoDe(t) && C.ladoDe(t) === C.ladoDe(L.fecha)) m.resultado++;
      }
      const xs = P[it.id + SUFIJO_COMPARA];
      if (hechoP(xs)) for (const o of [tot]) {
        o.mandados++; o.paginas += (xs.paginas || it.enviar).length; const u = xs.uso || {};
        o.entrada += u.input_tokens || 0; o.salida += u.output_tokens || 0; o.cache_lectura += u.cache_read_input_tokens || 0; o.cache_escritura += u.cache_creation_input_tokens || 0;
        o.usd += xs.usd || 0;
        if (xs.estado === 'respondido') { o.respondidos++; if (xs.util) o.utiles++; } else if (o.fallas[xs.falla] != null) o.fallas[xs.falla]++;
      }
    }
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
      const L = x.lectura, conIndicio = new Set();
      for (const y of L.indicios || []) { const q = ind[y.requisito]; if (!q || q[y.sentido] == null) continue; q[y.sentido]++; q.expedientes.add(it.clave); conIndicio.add(y.pagina); }
      const mandadas = x.paginas || it.enviar;
      paginasLeidas += mandadas.length; paginasSinIndicio += mandadas.filter(p => !conIndicio.has(p)).length;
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
    const indicios = REQUISITOS.map(r => ({ requisito: r.k, nombre: r.nombre, a_favor: ind[r.k].a_favor, en_contra: ind[r.k].en_contra, neutro: ind[r.k].neutro, expedientes: ind[r.k].expedientes.size }));
    return { por, total: tot, pensamiento: pens, indicios, comparacion: Object.values(cmp), paginasLeidas, paginasSinIndicio, res, control: ctl, pendientes, proyeccion: proy, proyTotal, escala, modelo: (precioDe(C.modelo) || {}).nombre || null,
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
    if ((inf.comparacion || []).length > 1 || (inf.comparacion || []).some(m => m.nombre === (PRECIOS_MODELO[MODELO_COMPARA] || {}).nombre)) {
      const uno = m => `${m.nombre}: ${milesI(m.mandados)} pedidos · con la fecha ${milesI(m.con_fecha)} · misma fecha que el texto ${milesI(m.fecha)} · mismo resultado ${milesI(m.resultado)}`
        + ` · entrada ${milesI(m.entrada)} tokens · salida ${milesI(m.salida)} · ${usd(m.usd)} · ${String(Math.round(m.ms / Math.max(1, m.mandados) / 100) / 10).replace('.', ',')} s por pedido` + fallasTexto(m.fallas);
      L.push(`- Comparación en los de control, con el mismo esfuerzo y el mismo pensamiento por expediente: ${inf.comparacion.map(uno).join(' · ')}`);
    }
    const pa = (inf.pensamiento || {}).apagado, pd = (inf.pensamiento || {}).adaptativo;
    if (pa && pd && (pa.mandados || pd.mandados)) {
      const uno = (n, c) => `${n}: ${milesI(c.mandados)} pedidos · útiles ${milesI(c.utiles)} · salida ${milesI(c.salida)} tokens · ${usd(c.usd)}`;
      L.push(`- Esfuerzo bajo · ${uno('pensamiento apagado', pa)} · ${uno('adaptativo', pd)}`);
    }
    if (inf.paginasLeidas) {
      const con = (inf.indicios || []).filter(x => x.a_favor + x.en_contra + x.neutro);
      L.push(`- Indicios por requisito (Ley 24.374, arts. 1 y 4: texto a cotejar con el oficial; la IA no decide si se cumplen): `
        + (con.length ? con.map(x => `${x.nombre}: a favor ${milesI(x.a_favor)} · en contra ${milesI(x.en_contra)} · neutro ${milesI(x.neutro)} (en ${milesI(x.expedientes)} ${x.expedientes === 1 ? 'expediente' : 'expedientes'})`).join(' · ') : 'ninguno'));
      L.push(`- Páginas leídas con IA sin ningún indicio: ${milesI(inf.paginasSinIndicio)} de ${milesI(inf.paginasLeidas)}`);
    }
    if (E.revisadas) L.push(`- Revisión a ojo de lo leído con IA: el grupo J, en el punto 14`);
    L.push('- Nada de esto cambia un resultado: es una lectura sin controlar, para medir.');
    return L;
  }
  const fallasTexto = f => { const o = Object.entries(f).filter(([, n]) => n).map(([k, n]) => `${FALLAS[k] || 'otra falla'}: ${milesI(n)}`); return o.length ? ' · ' + o.join(' · ') : ''; };


  // ───────────────────────────── La lectura con IA de las resoluciones del disco ─────────────────────────────
  /*
   * Balta, 21/12/2026: después del piloto, la corrida de las resoluciones ENCONTRADAS en el disco (solo la clase 1 de la
   * autorización: las páginas de la resolución que ubicó el diagnóstico; nada de la ventana final, de la declaración ni del
   * resto). Dos colas:
   *   lee   la resolución ubicada que el texto no leyó entera (lectura incompleta: escaneo malo), que fija la posesión o
   *         cuyo tipo no se sabe; no la que el texto ya da como suspende, desestima, cancela, de trámite o cédula. Lo que lee
   *         la IA da el resultado del expediente (datos/disco_resultados.enc), leído y sin controlar.
   *   ctl   la doble lectura: la resolución que el texto leyó entera, con la fecha guardada (las que ya dan el resultado). Si
   *         la IA lee la misma fecha (año y mes, como compararLecturas) y el mismo resultado por el criterio, queda
   *         controlada con IA; si no, con dudas, hasta que alguien elija en la ficha cuál vale.
   * Haiku 5.5, esfuerzo bajo y el pensamiento APAGADO: el piloto midió las dos maneras y el apagado salió más barato con
   * resultados parecidos (punto 17). Sin los indicios por requisito (no se piden: menos salida). Se guarda solo la fecha, la
   * página, el tipo, los tokens y el costo. Tope duro de US$ 15 para todo.
   */
  const VERSION_IAD = 'iadisco-1';
  const TOPE_USD_IAD = 15;
  const PARALELO_IAD = 3;              // pedidos a la vez: pocos (la API limita por minuto y la página dibuja cada página)
  const MAX_TOKENS_IAD = 3000;         // sin pensamiento alcanza; y baja lo más que puede costar cada pedido (el tope)
  const PENSAMIENTO_IAD = 'apagado';
  const SALIDA_IAD = [250, 1200];      // lo que se espera que conteste cada pedido, sin pensamiento: [mínimo, máximo]
  const TIPOS_SIN_POSESION_IAD = ['SUSPENDE', 'DESESTIMA', 'CANCELA', 'TRAMITE', 'CEDULA'];
  const NOMBRE_IAD = { lee: 'Resoluciones encontradas que el texto no leyó enteras', ctl: 'Doble lectura de las leídas enteras por texto' };
  /**
   * Las dos colas, de lo mirado (sin la planilla: no hace falta para elegir). Cada item: { id ('lee|' o 'ctl|' y el
   * expediente), tipo, clase ('res' o 'control', para interpretar y costoMaximo), clave, expediente, rutas, paginas, enviar
   * (las páginas de la resolución en el expediente entero, desde 0, hasta TOPE_RES), res, textoFecha? }. Primero lee, después
   * ctl; en cada una, la cuenta fija sobre el expediente (como la muestra del piloto: no cambia al recargar).
   */
  function colaIADisco(registros, d) {
    const { D, P } = deps(d), lee = [], ctl = [];
    for (const g of D.porExpediente(registros || [])) {
      const res = g.resolucion;
      if (!g.ok || !res || !g.expediente || !Number.isInteger(res.desde) || !Number.isInteger(res.hasta)) continue;
      const ok = g.archivos.filter(r => r.estado === 'ok');
      const paginas = ok.map(r => r.paginas || 0);
      let antes = 0; for (let k = 0; k < res.archivo; k++) antes += paginas[k];
      const a = antes + res.desde, b = antes + res.hasta;
      const base = { clave: g.expediente, expediente: g.expediente, rutas: ok.map(r => r.ruta), paginas, total: paginas.reduce((x, y) => x + y, 0),
        enviar: rango(a, b, TOPE_RES), res: [a, b], orden: fnv1a('iadisco|' + g.expediente) };
      if (res.lectura === 'completa') {
        if (!D.hEvaluable(res) || !res.posesion) continue;
        const f = D.fechaDeLectura(res.posesion, P); if (!f) continue;
        ctl.push(Object.assign(base, { id: 'ctl|' + g.expediente, tipo: 'ctl', clase: 'control', textoFecha: f.fecha }));
      } else {
        if (res.tipo && TIPOS_SIN_POSESION_IAD.includes(res.tipo)) continue;
        lee.push(Object.assign(base, { id: 'lee|' + g.expediente, tipo: 'lee', clase: 'res', tipoTexto: res.tipo || null }));
      }
    }
    const orden = (x, y) => x.orden - y.orden || (x.id < y.id ? -1 : 1);
    return lee.sort(orden).concat(ctl.sort(orden)).map(it => { delete it.orden; return it; });
  }
  /** Lo más que puede costar un pedido de esta lectura (para el tope): las imágenes al tope, las instrucciones escritas en el caché y la salida entera. */
  function costoMaximoIAD(it, modelo, instrucciones) {
    let p = precioDe(modelo); if (!p) return Infinity;
    const entrada = it.enviar.length * (TOKENS_IMAGEN + 30) + (instrucciones || 3000);
    if (p.largo && entrada > p.largo.desde) p = p.largo;
    return (entrada * Math.max(p.entrada, p.cache_escritura) + MAX_TOKENS_IAD * p.salida) / 1e6;
  }
  /** Cuántos expedientes y páginas de cada cola faltan, y el costo estimado (mínimo y máximo) de lo que falta. */
  function estimarIADisco(items, modelo, instrucciones, pedidos) {
    const P = pedidos || {}, p = precioDe(modelo), por = { lee: { expedientes: 0, paginas: 0, faltan: 0, faltanPaginas: 0 }, ctl: { expedientes: 0, paginas: 0, faltan: 0, faltanPaginas: 0 } };
    let usdMin = 0, usdMax = 0, faltan = 0, faltanPaginas = 0;
    const instr = instrucciones || 3000;
    for (const it of items || []) {
      const x = por[it.tipo], n = it.enviar.length;
      x.expedientes++; x.paginas += n;
      if (hechoP(P[it.id])) continue;
      x.faltan++; x.faltanPaginas += n; faltan++; faltanPaginas += n;
      if (!p) continue;
      // Las instrucciones van en el caché: se escriben una vez y después se leen (a la décima parte).
      usdMin += ((n * TOKENS_IMAGEN * 0.6) * p.entrada + instr * p.cache_lectura + SALIDA_IAD[0] * p.salida) / 1e6;
      usdMax += ((n * (TOKENS_IMAGEN + 30)) * p.entrada + instr * p.cache_escritura + SALIDA_IAD[1] * p.salida) / 1e6;
    }
    return { por, expedientes: (items || []).length, faltan, faltanPaginas, usdMin, usdMax, conPrecio: !!p, modelo: p ? p.nombre : null, tope: TOPE_USD_IAD };
  }
  /**
   * La respuesta de la API → lo que se guarda: { hay, f, p, o, g, r, t } (si la resolución estaba, la fecha de posesión, su
   * precisión y su origen, la página de la fecha y las de la resolución en el expediente entero, el tipo corto). Nunca un
   * nombre, un documento ni texto: las instrucciones de siempre piden también el rogante y el DNI, que acá no se guardan. Lo
   * guardado pasa además por traeDatoPersonal (si algo tuviera la forma de un DNI o un CUIT, se descarta todo).
   * @returns {{ lectura: object, util: boolean } | { falla: string }}
   */
  function interpretarIADisco(data, item, d) {
    const { D, P } = deps(d);
    const x = interpretar('res', data, item, d);
    if (x.falla) return x;
    const L = x.lectura || {};
    if (L.hay_resolucion === false) return { lectura: { hay: false }, util: false };
    const f = L.posesion ? D.fechaDeLectura(L.posesion, P) : null;
    const o = { hay: true, f: L.fecha || null, p: L.precision || null, o: f ? f.origen : null, g: Number.isInteger(L.pagina) ? L.pagina : null, r: L.paginas_res || null, t: L.tipo || null };
    if (traeDatoPersonal(o)) return { falla: 'dato_personal' };
    return { lectura: o, util: !!o.f };
  }
  /**
   * La doble lectura: ¿la IA lee lo mismo que el texto? La misma fecha de posesión (año y mes: la antigüedad viene
   * redondeada, como CAMPOS_CONTROL de pierri_core.js) y el mismo resultado por el criterio. ladoDe: fecha → 'ELEGIBLE' |
   * 'NO_ELEGIBLE' | null. Sin la fecha de la IA, no coincide.
   */
  function coincideIAD(textoFecha, iaFecha, ladoDe) {
    if (!textoFecha || !iaFecha) return false;
    if (String(textoFecha).slice(0, 7) !== String(iaFecha).slice(0, 7)) return false;
    return !ladoDe || ladoDe(textoFecha) === ladoDe(iaFecha);
  }
  /**
   * Las cifras de esta lectura (el punto 19 y la línea de la caja): de cada cola, cuántos, mandados, con la fecha, sin la
   * resolución en las páginas y las fallas; en la doble lectura, cuántas coinciden y cuántas no; tokens y costo real.
   * ctx: { ladoDe, pasaron, cambian } (estas dos las cuenta la página, con la planilla: de estimado a leído y de lado del corte).
   */
  function informeIADisco(items, pedidos, ctx) {
    const C = ctx || {}, P = pedidos || {};
    const nuevo = () => ({ expedientes: 0, mandados: 0, paginas: 0, entrada: 0, salida: 0, usd: 0, con_fecha: 0, sin_resolucion: 0, sin_fecha: 0, coinciden: 0, no_coinciden: 0,
      fallas: { invalida: 0, se_nego: 0, cortada: 0, rechazada: 0, sin_respuesta: 0, dato_personal: 0 } });
    const por = { lee: nuevo(), ctl: nuevo() }, tot = nuevo();
    for (const it of items || []) {
      const c = por[it.tipo], x = P[it.id];
      c.expedientes++; tot.expedientes++;
      if (!hechoP(x)) continue;
      for (const o of [c, tot]) {
        o.mandados++; o.paginas += it.enviar.length; o.usd += Number(x.usd) || 0;
        const u = x.u || [];
        o.entrada += (u[0] || 0) + (u[2] || 0) + (u[3] || 0); o.salida += u[1] || 0;
        if (x.estado === 'falla') { if (o.fallas[x.falla] != null) o.fallas[x.falla]++; continue; }
        const L = x.lectura || {};
        if (L.hay === false) o.sin_resolucion++; else if (L.f) o.con_fecha++; else o.sin_fecha++;
        if (it.tipo === 'ctl' && L.f) { if (coincideIAD(it.textoFecha, L.f, C.ladoDe)) o.coinciden++; else o.no_coinciden++; }
      }
    }
    // Lo pagado de pedidos que ya no están en las colas (lo mirado cambió): suma a lo gastado, no a las cifras.
    const enCola = new Set((items || []).map(it => it.id));
    let fuera = 0; for (const [id, x] of Object.entries(P)) if (!enCola.has(id)) fuera += Number(x && x.usd) || 0;
    return { por, total: tot, gastado: tot.usd + fuera, tope: TOPE_USD_IAD, modelo: (precioDe(C.modelo || MODELO_PILOTO) || {}).nombre || null,
      pasaron: C.pasaron == null ? null : C.pasaron, cambian: C.cambian == null ? null : C.cambian };
  }
  /** Los renglones del punto 19 del resumen para el chat: solo cifras y texto fijo. Pasan por controlResumen. */
  function lineasIADisco(inf) {
    const L = [], l = inf.por.lee, c = inf.por.ctl, t = inf.total;
    L.push(`- Solo las páginas de la resolución encontrada (clase 1 de la autorización) · modelo: ${inf.modelo || 'sin precio'}, esfuerzo bajo, sin pensamiento · tope: ${usd(inf.tope)}`);
    L.push(`- ${NOMBRE_IAD.lee}: ${milesI(l.mandados)} de ${milesI(l.expedientes)} · con la fecha de posesión ${milesI(l.con_fecha)} · la resolución no estaba en esas páginas ${milesI(l.sin_resolucion)} · leída sin fecha ${milesI(l.sin_fecha)}` + fallasTexto(l.fallas));
    L.push(`- ${NOMBRE_IAD.ctl}: ${milesI(c.mandados)} de ${milesI(c.expedientes)} · coinciden con el texto (fecha y resultado por el criterio) ${milesI(c.coinciden)} · no coinciden ${milesI(c.no_coinciden)} · la IA sin fecha ${milesI(c.sin_fecha + c.sin_resolucion)}` + fallasTexto(c.fallas));
    if (inf.pasaron != null) L.push(`- En las cifras: pasaron de estimado a leído con IA ${milesI(inf.pasaron)} · cambiaron de lado del corte ${milesI(inf.cambian || 0)}`);
    L.push(`- Total: ${milesI(t.paginas)} páginas · entrada ${milesI(t.entrada)} tokens · salida ${milesI(t.salida)} · ${usd(inf.gastado)}, con lo que cobró la API`);
    L.push('- Lo leído con IA queda «leído, sin controlar»; lo que coincide en la doble lectura, «controlado con IA»; lo que no, con dudas.');
    return L;
  }

  return { muestraPiloto, ventanaFinal, estimarPiloto, costoMaximo, costoDeUso, escalaImagen, tokensImagen, interpretar, casosJ, informePiloto, lineasInforme,
    precioDe, fechaDeIA, pensamientoDe, indiciosDe, traeDatoPersonal, pedidosDe, indicioDeDocumento, requisitosDe,
    colaIADisco, costoMaximoIAD, estimarIADisco, interpretarIADisco, coincideIAD, informeIADisco, lineasIADisco,
    MODELO_COMPARA,
    SUFIJO_COMPARA,
    REQUISITOS,
    REQUISITO,
    SENTIDOS,
    PEDIDO_INDICIOS,
    REQUISITO_DE_TIPO,
    ESTADOS_REQUISITO,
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
    FALLAS,
    VERSION_IAD,
    TOPE_USD_IAD,
    PARALELO_IAD,
    MAX_TOKENS_IAD,
    PENSAMIENTO_IAD,
    NOMBRE_IAD };
});
